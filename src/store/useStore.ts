import { create } from 'zustand'
import {
  tick as engineTick,
  placeFacility as enginePlace,
  upgradeFacility as engineUpgrade,
  demolishFacility as engineDemolish,
  repairFacility as engineRepair,
  scheduleRepair as engineScheduleRepair,
  computeCapacities,
} from '../game/engine'
import {
  BUILDING_MAP,
  EVENT_FIRST_DAY,
  INITIAL_FACILITIES,
  INITIAL_RESOURCES,
  LUNA_CARGO_ALLOY_CREDITS,
  LUNA_CARGO_COMPONENTS_CREDITS,
  LUNA_CARGO_PER_TECH_POINT,
  LOG_LIMIT,
  RETURN_LAUNCH_COST,
  ROCKET_CARGO_EARTH_CAP,
  ROCKET_CARGO_HE3_CAP,
  ROCKET_LAUNCH_COST,
  STATION_HE3_CREDITS,
  STATION_HE3_PER_TECH_POINT,
} from '../game/constants'
import { INFINITE_RESOURCES_ENABLED, fillInfiniteResources } from '../lib/infiniteResources'
import { adjacencyMult } from '../game/synergy'
import { transmissionEff } from '../game/grid'
import { moraleBranchEffect, MORALE_MAX } from '../game/pressure'
import {
  cancelBuildTask as cancelBuildTaskPure,
  legacyTasksFromFacilities,
  toggleBuildTaskPause as toggleBuildTaskPausePure,
} from '../game/buildQueue'
import { simulateOffline, type OfflineReport } from '../game/offline'
import { choiceRadio } from '../game/choices'
import { applyTechUnlock, canUnlockTech, getLaunchCostMultiplier } from '../game/tech'
import type {
  BuildQueueResult,
  CinematicKind,
  Cost,
  Facility,
  FxQuality,
  GameMode,
  GameState,
  PlanetId,
  ResourceKey,
  Speed,
  TechId,
  TechUnlockResult,
} from '../game/types'

const SAVE_KEY = 'earthgame-save-v2'
/** 停转前检查点：CH.5 完工那一下不可逆，坏结局要给玩家一条回到窗口前的路 */
const PRESTOP_KEY = 'earthgame-save-v2-prestop'
const PRESTOP_SLOT_KEY = 'earthgame-save-v2-prestop-slot'
const LEGACY_SAVE_KEYS = ['earthgame-save-v1']

function slotKey(slot: number) {
  return `earthgame-save-v2-slot${slot}`
}

/** loadInitial 在模块加载时执行，报告先落这里，再由 store 初始状态接管 */
let pendingOfflineReport: OfflineReport | null = null

/** 过场演出（UI 状态，不进存档） */
export interface Cinematic {
  kind: CinematicKind
  chapter?: number
  startedAt: number
}

export type View = 'game' | 'showroom' | 'nasa' | 'station' | 'polar' | 'port'
export type TravelRoute =
  | 'luna-station'
  | 'station-earth'
  /** 地球 → 月球（返航，装合金/组件到月球卸货） */
  | 'earth-luna'
  /** 空间站 → 月球（返航） */
  | 'station-luna'
/**
 * 游戏相机/输入状态机（第一阶段只启用 FPS_ACTIVE / PAUSED）。
 * 后续阶段再启用 FPS_BUILD / MACRO / ROCKET_* / SCENE_TRANSITION / CINEMATIC。
 */
export type GameFlowState =
  | 'FPS_ACTIVE'
  | 'PAUSED'
  | 'FPS_BUILD'
  | 'MACRO'
  | 'ROCKET_BOARDING'
  | 'ROCKET_FLIGHT'
  /** 控制权已移交给玩家：相机挂在舱内锚点上，可用鼠标环视 */
  | 'ROCKET_COCKPIT'
  /** T2-11 舱外行走：相机由 EvaView 接管，输入所有权 'eva' */
  | 'EVA_WALK'
  /** 交会接近：相机仍在舱内，HUD 倒数距离，距离进入窗口后 E 对接 */
  | 'ROCKET_APPROACH'
  /** 对接演出：相机已交回舱外机位，看着站体贴合；结束后进 SCENE_TRANSITION */
  | 'ROCKET_DOCKING'
  | 'SCENE_TRANSITION'
  | 'CINEMATIC'

/**
 * 输入所有权（阶段 D-E 路线图 §5.1）
 * ================================================================
 * 同一时刻只允许一个系统响应鼠标 / 指针锁。现状是四处各写一套监听再靠
 * `gameState !== 'ROCKET_COCKPIT'` 之类逐处打补丁 —— 每加一个视角就要回来
 * 补一次，漏一处就是"两套 mousemove 互相覆盖姿态"或"输入卡死"。
 *
 * 现在改成：**状态变化时由下方 subscribe 统一重算**，各监听器只做一次自检：
 *   if (useGame.getState().inputOwner !== 'cockpit') return
 */
export type InputOwner = 'none' | 'player' | 'walk' | 'cockpit' | 'eva' | 'cinematic' | 'ship'

/**
 * M1 相机模式（PLAYER_VIEW_SPEC.md §2）：叠加在既有 playerMode / gameState 之上的
 * 「模式标签 + 互斥门」，不替换既有视角体系。SEAT 不并入本联合类型（由 gameState 驱动）。
 */
export type CameraMode = 'ORBIT' | 'WALK' | 'TRANSITION'
/** 相机姿态快照：只存数组，store 不依赖 three */
export type CameraPose = {
  position: [number, number, number]
  quaternion: [number, number, number, number]
}
/** 过渡时长集中一处，Controller 与 e2e 共用 */
export const CAMERA_TRANSITION_MS = 600

/** 由当前状态推导"谁该拿到鼠标"；纯函数，方便 e2e 断言与单测 */
export function deriveInputOwner(s: {
  gameState: GameFlowState
  moonFlight: boolean
  elevatorRide: boolean
  travel: TravelRoute | null
  systemOpen: boolean
  offlineReport: OfflineReport | null
  cameraMode?: CameraMode
}): InputOwner {
  if (s.systemOpen) return 'none'
  if (s.offlineReport) return 'none'
  // 交会段玩家还要环视 + 按 E，鼠标仍归座舱；对接演出才交回过场
  if (s.gameState === 'ROCKET_COCKPIT' || s.gameState === 'ROCKET_APPROACH') return 'cockpit'
  // T2-11：EVA 独占鼠标，且优先级高于 cameraMode（出舱瞬间的 TRANSITION 也不接管）
  if (s.gameState === 'EVA_WALK') return 'eva'
  if (
    s.gameState === 'ROCKET_BOARDING' ||
    s.gameState === 'ROCKET_FLIGHT' ||
    s.gameState === 'ROCKET_DOCKING' ||
    s.gameState === 'SCENE_TRANSITION' ||
    s.gameState === 'CINEMATIC'
  ) {
    return 'cinematic'
  }
  // M1 优先级：TRANSITION 期间不接受任何移动输入；WALK 独占鼠标。
  // 默认 ORBIT 时仍回落到 'player'（既有 S1 断言依赖）。
  if (s.cameraMode === 'TRANSITION') return 'none'
  if (s.cameraMode === 'WALK') return 'walk'
  if (s.moonFlight) return 'ship'
  if (s.elevatorRide || s.travel) return 'cinematic'
  if (s.gameState === 'PAUSED') return 'none'
  return 'player'
}

/** 会接管相机的演出类型：章节横幅/首座点火仍走全屏 DOM 演出，不动相机 */
const isCameraCinematic = (kind: CinematicKind) =>
  kind === 'stop' || kind === 'global' || kind === 'departure'

function seedFacilities(): { facilities: Facility[]; uidSeq: number } {  let seq = 1
  const facilities: Facility[] = INITIAL_FACILITIES.map(({ defId, gx, gy }) => {
    const def = BUILDING_MAP[defId]
    return {
      uid: `f${seq++}`,
      defId,
      planet: def.planet,
      gx,
      gy,
      level: 1,
      phase: def.phases ?? 1,
      active: false,
    }
  })
  return { facilities, uidSeq: 100 }
}

function buildState(mode: GameMode, started: boolean): GameState {
  const { facilities, uidSeq } = seedFacilities()
  const resources: Record<ResourceKey, number> =
    mode === 'sandbox'
      ? { power: 0, powerEarth: 0, he3: 200, water: 200, alloy: 3000, components: 600, crew: 0, credits: 6000 }
      : { ...INITIAL_RESOURCES }
  const base: GameState = {
    resources,
    fxQuality: 'high',
    capacities: { power: 0, powerEarth: 0, he3: 120, water: 100, alloy: 1500, components: 400, crew: 0, credits: 0 },
    facilities,
    day: 1,
    phases: { luna: 0.12, earth: 0.3 },
    uidSeq,
    speed: started ? 1 : 0,
    planet: 'luna',
    chapter: 1,
    thrust: 0,
    escort: 4,
    eventsEnabled: mode === 'campaign',
    labelsEnabled: true,
    buildDefId: null,
    selectedUid: null,
    log: [
      { t: 1, text: '先遣队已着陆月面，等待总工程师指令', level: 'event' },
      { t: 1, text: '任务：让月面亮起来（CH.1 月面第一束光）', level: 'info' },
    ],
    stats: { he3Shipped: 0, builtCount: facilities.length, travelCount: 0 },
    started,
    mode,
    missions: { done: [], emergencyGranted: [] },
    milestones: {
      firstIgnition: false,
      stoppedRotation: false,
      globalIgnition: false,
      departed: false,
      arrived: false,
      prosperityCrew: false,
      prosperityBuilt: false,
      prosperityWealth: false,
      stellarNavBlocked: false,
    },
    activeEvents: [],
    eventWarnings: [],
    nextEventDay: EVENT_FIRST_DAY + 3,
    shipments: [],
    shipBuffer: 0,
    earthSpin: 1,
    starSystem: 'sol',
    techTree: { unlockedTechs: [], points: 0 },
    rocketCargo: null,
    arrivalSettled: true,
    buildQueue: [],
    buildSeq: 1,
    offlineReport: null,
  }
  const result: GameState = base
  result.offlineReport = null
  result.capacities = computeCapacities(result)
  return result
}

function freshInitial(): GameState {
  const base = buildState('campaign', false)
  base.offlineReport = null
  return base
}

/** 启动时读档（v2，兼容 v1 旧档）；若损坏/不匹配回默认。
 *  注意：读档后仍停在标题屏（started=false），由「继续存档」正式开局。 */
function loadInitial(slot?: number): GameState {
  const base = freshInitial()
  pendingOfflineReport = null
  if (typeof window === 'undefined') return base
  try {
    const key = slot ? slotKey(slot) : SAVE_KEY
    const raw = window.localStorage.getItem(key) ??
      (slot ? null : LEGACY_SAVE_KEYS.map((k) => window.localStorage.getItem(k)).find(Boolean))
    if (!raw) return base
    const parsed = JSON.parse(raw) as Partial<GameState> & { phase?: number; savedAt?: number }
    if (!parsed || !Array.isArray(parsed.facilities) || !parsed.resources) return base
    let merged: GameState = {
      ...base,
      ...parsed,
      resources: { ...base.resources, ...parsed.resources },
      capacities: { ...base.capacities, ...(parsed.capacities ?? {}) },
      phases: parsed.phases ?? { luna: parsed.phase ?? 0.12, earth: 0.3 },
      uidSeq: parsed.uidSeq ?? base.uidSeq,
      stats: { ...base.stats, ...(parsed.stats ?? {}) },
      missions: parsed.missions ?? { done: [], emergencyGranted: [] },
      // T3-10：旧档无 arrived 字段时以 base 补默认值，避免迁移丢字段
      milestones: { ...base.milestones, ...(parsed.milestones ?? {}) },
      activeEvents: parsed.activeEvents ?? [],
      eventWarnings: parsed.eventWarnings ?? [],
      shipments: parsed.shipments ?? [],
      shipBuffer: parsed.shipBuffer ?? 0,
      earthSpin: parsed.earthSpin ?? 1,
      starSystem: parsed.starSystem ?? 'sol',
      techTree: {
        unlockedTechs: parsed.techTree?.unlockedTechs ?? [],
        points: parsed.techTree?.points ?? 0,
      },
      rocketCargo: parsed.rocketCargo ?? null,
      arrivalSettled: parsed.arrivalSettled ?? true,
      buildQueue: parsed.buildQueue ?? [],
      buildSeq: parsed.buildSeq ?? 1,
      nextEventDay: parsed.nextEventDay ?? EVENT_FIRST_DAY + 3,
      started: false,
      speed: 0,
      buildDefId: null,
      selectedUid: null,
      mode: parsed.mode ?? 'campaign',
      facilities: parsed.facilities.map((f) => ({ ...f })),
    }
    // 旧存档没有 buildQueue：把半成品设施补成队列任务，避免永久停在施工中。
    if (!parsed.buildQueue) {
      const legacy = legacyTasksFromFacilities(merged).map((t, i) => ({ ...t, id: `b${i + 1}` }))
      merged.buildQueue = legacy
      merged.buildSeq = Math.max(1, legacy.length + 1)
    }

    // T1-06 口径：读档后按设施重算容量。存档里的 capacities 是上次保存时的
    // 缓存，v1 老档干脆没有这个字段；不重算的话标题屏 UI 会显示新档默认容量，
    // 离线结算也会拿错误的容量算产出（tick 里虽然会重算，但那是开局之后）。
    merged.capacities = computeCapacities(merged)

    // 离线结算：只给 30% 产出、最多计 45 分钟；剧情/事件完全不推进。
    // T1-06 口径：**缺 savedAt（v1 老档 / 首次迁移）→ 视为新档，不结算离线**。
    // 之前把「有 phase 字段」当判据、假设 2 小时前离线，等于凭空发收益：
    // 迁移后 phases.luna 被推进（0.42 → 0.88）、还立刻弹离线报告冻结流速，
    // 既违背「老档零丢字段」，也是可刷的假收益。
    const savedAt = typeof parsed.savedAt === 'number' ? parsed.savedAt : null
    if (savedAt) {
      const result = simulateOffline(merged, (Date.now() - savedAt) / 1000)
      merged = result.state
      // 报告有两条消费路径：
      //  1) continueGame() 再调一次 loadInitial()，读 merged.offlineReport；
      //  2) 模块加载时的初始 state 展开 `...loadInitial()` 之后被
      //     `offlineReport: pendingOfflineReport` 覆盖 —— 必须同步写这里，
      //     否则标题屏上的报告恒为 null（e2e-offline 前 4 条就是这么红的）。
      merged.offlineReport = result.report
      pendingOfflineReport = result.report
    }
    return merged
  } catch {
    return base
  }
}

interface GameActions {
  setPlanet: (p: PlanetId) => void
  setSpeed: (s: Speed) => void
  setBuildDef: (id: string | null) => void
  select: (uid: string | null) => void
  advance: (dtDays: number) => void
  place: (defId: string, gx: number, gy: number) => void
  upgrade: (uid: string) => void
  demolish: (uid: string) => void
  repair: (uid: string) => void
  /** 计划维修：便宜但占队列/施工队，次日推进（紧急维修仍是即时高价） */
  scheduleRepair: (uid: string) => void
  /** §179 M1-B 吹扫月尘：复位光伏效率（消耗合金） */
  sweepDust: () => void
  /** §302 通用一次性扣费：资源不足时不改状态并返回 false（港区巨构基座施工用） */
  spendResources: (cost: Cost) => boolean
  chooseMorale: (c: 'overtime' | 'evacuate' | 'sacrifice') => void
  toggleEvents: () => void
  /** 设施名称标签（DOM 投影层）开关 */
  toggleLabels: () => void
  save: (slot?: number) => void
  reset: (slot?: number) => void
  /** 视图：游戏主流程 / 模型展示间 / NASA 展示间 */
  setView: (v: View) => void
  /** 新开一局（远征 / 沙盒）；slot 指定写入的多槽位存档（0/undefined = 默认自动存档） */
  startNewGame: (mode: GameMode, slot?: number) => void
  /** 从已读入的存档继续；slot 指定读取的多槽位存档（0/undefined = 默认自动存档） */
  continueGame: (slot?: number) => void
  /** §286 坏结局重试：加载 CH.5 停转前检查点；没有检查点返回 false */
  retryPreStop: () => boolean
  /** 回到标题屏 */
  backToTitle: () => void
  /** 结束当前过场（或被跳过），继续播放队列下一场 */
  /** 手动起演：只用于 stop / global / departure（e2e 与调试台也走同一入口） */
  startCinematic: (kind: CinematicKind, chapter?: number) => void
  endCinematic: () => void
  /** 由相机导演在幕切时写入，UI/音效共用同一条时间轴 */
  setCinematicPhase: (index: number) => void
  /** 相机是否被演出接管；true 期间 OrbitControls 必须让位 */
  setCinematicCamera: (on: boolean) => void
  /** 结局后继续沙盒：保留当前进度，关闭事件，不重置 */
  continueSandbox: () => void
  /** §174 停转窗口两难选择（永久后果+牺牲电台反应），仅首次有效 */
  makeChoice: (c: 'save-city' | 'save-engines') => void
  /** 系统菜单开关 */
  setSystemOpen: (open: boolean) => void
  /** 乘坐太空电梯过场：进入（接管相机沿缆绳升空）/ 结束（回俯瞰） */
  startElevatorRide: () => void
  endElevatorRide: () => void
  startMoonFlight: () => void
  endMoonFlight: () => void
  /** 第一人称玩家模式：WASD 移动、鼠标观察、E 互动、B 建造 */
  setPlayerMode: (enabled: boolean) => void
  setPlayerPrompt: (prompt: string | null) => void
  setDoorOpen: (id: string, open: boolean) => void
  /** T2-19/A2 设置菜单：后效画质档（high/medium/low/auto） */
  setFxQuality: (q: FxQuality) => void
  /** 站内全息台面板开关 */
  setHoloPanelOpen: (open: boolean) => void
  /** 玩家主动乘坐的地月航线 */
  startTravel: (route: TravelRoute) => void
  endTravel: () => void
  /** 指挥视角聚焦目标：点击建筑后镜头平滑飞向该世界坐标 */
  focusCamera: (target: [number, number, number]) => void
  /** 相机/输入状态机唯一入口 */
  setGameState: (state: GameFlowState) => void
  /** FPS 建造：中心射线命中的网格与合法性（仅格变化时写入） */
  setBuildGhost: (ghost: BuildGhostState | null) => void
  /**
   * 登舰：ROCKET_BOARDING 起点，解除指针锁并把相机交给过场。
   * @returns 是否接受登舰（false = 装货不足，调用方**不得**解锁指针，
   *          否则 onUnlock 会把"拒绝登舰"误判成玩家暂停）
   */
  startRocket: (route: TravelRoute) => boolean
  /** 飞行结束：切换目的地场景，进入 SCENE_TRANSITION 等待目标场景挂载 */
  commitArrival: (route: TravelRoute) => void
  /** 目标场景安全点校验完成：淡出遮罩并交还 PointerLock 第一人称 */
  releaseArrival: () => void
  /** 解锁科技；UI 根据返回值提示缺前置/缺资源/已解锁 */
  unlockTech: (id: TechId) => TechUnlockResult
  /** 关闭离线收益报告，恢复正常时间流速 */
  dismissOfflineReport: () => void
  /** 取消建造任务（按已投入返还 50%） */
  cancelBuildTask: (taskId: string) => BuildQueueResult
  /** 暂停/继续建造任务，保持队列位置 */
  toggleBuildTaskPause: (taskId: string) => BuildQueueResult
  /** M1 相机模式状态机：所有转移只在 actions 内实现，组件禁止直接 set 这些字段 */
  enterWalk: () => void
  exitWalk: () => void
  /** §306 离开港区回地球轨道：港区只有玩家视角，退出时相机状态机直接收回 ORBIT */
  leavePortToEarthOrbit: () => void
  /** 座舱进出为被动记录钩子：由 subscribe 捕获 gameState 变化后调用，不改 gameState */
  enterSeat: () => void
  exitSeat: () => void
  /** 由 CameraModeController 在 600ms 计时结束时调用 */
  finishCameraTransition: () => void
  /** Controller 采集的进入前姿态（store 不 import three，只存数组）；null = 清空 */
  setCameraPoseSnapshot: (pose: CameraPose | null) => void
  /** pointer lock 请求被拒时的降级标志 */
  setPointerLockDegraded: (v: boolean) => void
  /**
   * §259 开局着色器预热进度。首次按 V 的 1.5s 里有一半是「等预热编完前就切人」
   * 撞出来的现场编译；预热没 ready 之前 V 只登记意图，ready 后自动执行。
   */
  setBootWarm: (v: 'idle' | 'running' | 'ready') => void
}

export interface BuildGhostState {
  planet: PlanetId
  gx: number
  gy: number
  valid: boolean
}

export const useGame = create<
  GameState &
    GameActions & {
      view: View
      cinematic: Cinematic | null
      cinematicQueue: Cinematic[]
      /** 演出分幕（0-based）；与相机、音效共用同一时间轴 */
      cinematicPhase: number
      /** 演出结束后要恢复的游戏状态；避免从 MACRO 进去却回到 FPS */
      cinematicReturn: GameFlowState
      /** 相机被演出接管中（UI 层据此禁用 OrbitControls） */
      cinematicCamera: boolean
      systemOpen: boolean
      elevatorRide: boolean
      /** 地月航线：空间站乘穿梭飞船去月球基地（第一视角演出） */
      moonFlight: boolean
      playerMode: boolean
      playerPrompt: string | null
      doors: Record<string, boolean>
      travel: TravelRoute | null
      /** 站内全息台面板开关（E 交互触发） */
      holoPanelOpen: boolean
      cameraTarget: [number, number, number]
      cameraFocusRevision: number
      gameState: GameFlowState
      buildGhost: BuildGhostState | null
      /** 当前登舰航线（ROCKET_BOARDING / ROCKET_FLIGHT / SCENE_TRANSITION 期间有效） */
      rocketRoute: TravelRoute | null
      /** 序列起始时刻（performance.now），供 HUD 显示 T+ */
      rocketStartedAt: number
      /** 已切到目标场景，等待安全点校验后释出玩家 */
      arrivalPending: boolean
      /** 当前生效的存档槽位：0 = 默认自动存档键，1..3 = 多槽位键（T1-06） */
      activeSlot: number
      /** 输入所有权：任何一次 set 之后自动重算（见文件头部 deriveInputOwner） */
      inputOwner: InputOwner
      /** M1 相机模式层（见 PLAYER_VIEW_SPEC.md §2 / §0.3） */
      cameraMode: CameraMode
      /** TRANSITION 结束后的目标态；null 表示当前不在过渡 */
      cameraTransitionTo: 'WALK' | 'ORBIT' | null
      /** 进入座舱前的 mode，退出时恢复 */
      preSeatMode: CameraMode | null
      /** 进入 WALK 前的相机世界姿态，退出 WALK 时复位 */
      preWalkPose: CameraPose | null
      /** pointer lock 被拒/不支持时置 true，不阻塞 WALK */
      pointerLockDegraded: boolean
      /** 与 cinematicCamera 取「与」后驱动 SceneCanvas 的 OrbitControls.enabled */
      orbitControlsEnabled: boolean
      /** §259 开局着色器预热：idle → running → ready（ready 前 V 排队） */
      bootWarm: 'idle' | 'running' | 'ready'
      /** 本次启动从存档结算出的离线收益（关闭即清空） */
      offlineReport: OfflineReport | null
    }
>((set, get) => ({
  ...loadInitial(),
  offlineReport: pendingOfflineReport,
  view: 'game',
  cinematic: null,
  cinematicQueue: [],
  cinematicPhase: 0,
  cinematicReturn: 'FPS_ACTIVE',
  cinematicCamera: false,
  systemOpen: false,
  elevatorRide: false,
  moonFlight: false,
  playerMode: false,
  playerPrompt: null,
  doors: {},
  holoPanelOpen: false,
  travel: null,
  cameraTarget: [0, 0, 0],
  cameraFocusRevision: 0,
  gameState: 'FPS_ACTIVE',
  buildGhost: null,
  rocketRoute: null,
  rocketStartedAt: 0,
  arrivalPending: false,
  activeSlot: 0,
  inputOwner: 'player',
  cameraMode: 'ORBIT',
  cameraTransitionTo: null,
  preSeatMode: null,
  preWalkPose: null,
  pointerLockDegraded: false,
  orbitControlsEnabled: true,
  bootWarm: 'idle',

  /**
   * §248 修复「换星后俯瞰视角整屏全黑」：
   * preWalkPose 是**上一颗星球**的相机局部姿态（相机挂在 player Group 下，
   * 月面与地球港区的局部坐标系完全不同）。换星时不清掉它，
   * CameraModeController 回到 ORBIT 会把这份异世界姿态写回相机，
   * 相机被埋进地球球体/港区几何里 → 玩家看到一整屏黑。
   * 换星必然作废跨世界的相机快照，这里连同选择态一起清。
   */
  setPlanet: (p) =>
    set({ planet: p, buildDefId: null, selectedUid: null, playerPrompt: null, preWalkPose: null }),
  setSpeed: (s) => set({ speed: s }),
  setBuildDef: (id) => set((s) => ({ buildDefId: s.buildDefId === id ? null : id })),
  select: (uid) => set({ selectedUid: uid }),

  advance: (dtDays) =>
    set((s) => {
      if (!s.started) return {}
      const result = engineTick(s, dtDays)
      const patch: Partial<
        GameState & {
          cinematic: Cinematic | null
          cinematicQueue: Cinematic[]
          cinematicPhase: number
          cinematicReturn: GameFlowState
          systemOpen: boolean
          buildDefId: string | null
          selectedUid: string | null
          gameState: GameFlowState
        }
      > = {
        ...result.state,
      }
      if (result.cinematics.length) {
        const items: Cinematic[] = result.cinematics.map((c) => ({
          kind: c.kind,
          chapter: c.chapter,
          startedAt: Date.now(),
        }))
        const merged = [...(s.cinematic ? [s.cinematic] : []), ...s.cinematicQueue, ...items]
        patch.cinematic = merged[0] ?? null
        patch.cinematicQueue = merged.slice(1)
        // 没有正在播放的演出时，非章节类演出立刻接管相机与输入。
        if (!s.cinematic && merged[0] && isCameraCinematic(merged[0].kind)) {
          patch.cinematicPhase = 0
          patch.cinematicReturn = s.gameState
          patch.gameState = 'CINEMATIC'
          patch.systemOpen = false
          patch.buildDefId = null
          patch.selectedUid = null
        }
      }
      return patch
    }),

  place: (defId, gx, gy) => set((s) => enginePlace(s, defId, gx, gy)),
  upgrade: (uid) => set((s) => engineUpgrade(s, uid)),
  demolish: (uid) => set((s) => engineDemolish(s, uid)),
  repair: (uid) => set((s) => engineRepair(s, uid)),
  scheduleRepair: (uid) => set((s) => engineScheduleRepair(s, uid)),
  sweepDust: () =>
    set((s) =>
      (s.resources.alloy ?? 0) >= 20
        ? { dust: 0, resources: { ...s.resources, alloy: s.resources.alloy - 20 } }
        : {},
    ),
  // §302 通用一次性扣费：资源不足不改状态、返回 false；成功则扣减并返回 true
  spendResources: (cost) => {
    const r = get().resources
    const credits = cost.credits ?? 0
    const alloy = cost.alloy ?? 0
    const components = cost.components ?? 0
    if (r.credits < credits || r.alloy < alloy || r.components < components) return false
    set({
      resources: {
        ...r,
        credits: r.credits - credits,
        alloy: r.alloy - alloy,
        components: r.components - components,
      },
    })
    return true
  },
  // §180 M1-C 人事分支：加班/撤离/牺牲，一次性永久后果
  chooseMorale: (c) =>
    set((s) => {
      if (s.moraleChoice) return {}
      const e = moraleBranchEffect(c)
      return {
        moraleChoice: c,
        morale: Math.max(0, Math.min(MORALE_MAX, (s.morale ?? MORALE_MAX) + e.morale)),
        resources: {
          ...s.resources,
          crew: Math.max(0, s.resources.crew + e.crew),
          credits: s.resources.credits + e.credits,
        },
      }
    }),

  toggleEvents: () => set((s) => ({ eventsEnabled: !s.eventsEnabled })),
  toggleLabels: () => set((s) => ({ labelsEnabled: !s.labelsEnabled })),

  save: (slot?: number) => {
    if (typeof window === 'undefined') return
    const s = get()
    if (!s.started) return
    try {
      const {
        facilities, resources, capacities, day, phases, uidSeq, speed, planet, chapter, thrust, escort,
        eventsEnabled, log, stats, mode, missions, milestones, activeEvents, eventWarnings,
        nextEventDay, shipments, shipBuffer, earthSpin,
        techTree, rocketCargo, arrivalSettled, buildQueue, buildSeq, starSystem,
        stress, dust, morale, moraleChoice,
      } = s
      // T1-06：未显式指定槽位时跟随当前会话 activeSlot，使 5s 自动存档写入所选槽。
      // activeSlot=0 保持旧语义（写默认键 earthgame-save-v2），e2e-save 全量兼容。
      const effectiveSlot = slot ?? get().activeSlot ?? 0
      const key = effectiveSlot ? slotKey(effectiveSlot) : SAVE_KEY
      const raw = JSON.stringify({
        facilities, resources, capacities, day, phases, uidSeq, speed, planet, chapter, thrust, escort,
        eventsEnabled, log: log.slice(0, LOG_LIMIT), stats, mode, missions, milestones, activeEvents,
        eventWarnings, nextEventDay, shipments, shipBuffer, earthSpin,
        techTree, rocketCargo, arrivalSettled, buildQueue, buildSeq, starSystem,
        stress, dust, morale, moraleChoice,
        savedAt: Date.now(),
      })
      window.localStorage.setItem(key, raw)
      // §286：CH.5 停转前持续刷新检查点。停转一旦发生就不可逆，坏结局必须能回到窗口前；
      // 条件里排除 stoppedRotation/badEnding，确保检查点永远停在「还能补方舟」的时间线。
      if (mode === 'campaign' && chapter === 5 && !milestones.stoppedRotation && !milestones.badEnding) {
        window.localStorage.setItem(PRESTOP_KEY, raw)
        window.localStorage.setItem(PRESTOP_SLOT_KEY, String(effectiveSlot))
      }
    } catch {
      /* 存储失败静默 */
    }
  },

  reset: (slot?: number) => {
    try {
      const key = slot ? slotKey(slot) : SAVE_KEY
      window.localStorage.removeItem(key)
      window.localStorage.removeItem(PRESTOP_KEY)
      window.localStorage.removeItem(PRESTOP_SLOT_KEY)
      if (!slot) LEGACY_SAVE_KEYS.forEach((k) => window.localStorage.removeItem(k))
    } catch {
      /* ignore */
    }
    const fresh = freshInitial()
    set({
      ...fresh,
      view: 'game',
      cinematic: null,
      cinematicQueue: [],
      systemOpen: false,
      playerMode: false,
      gameState: 'FPS_ACTIVE',
      rocketRoute: null,
      arrivalPending: false,
      offlineReport: null,
    })
  },

  setView: (v) => set((s) => ({
    view: v,
    // 展示间属于独立观察视图；回到游戏/空间站时恢复第一人称所有权。
    playerMode: v === 'game' || v === 'station' ? true : false,
    gameState: v === 'game' || v === 'station' || v === 'polar' || v === 'port' ? 'FPS_ACTIVE' : s.gameState,
    playerPrompt: null,
    // 手动切换视图即放弃未完成的登舰序列，避免残留遮罩/航线。
    rocketRoute: null,
    arrivalPending: false,
  })),

  startNewGame: (mode, slot) => {
    const fresh = buildState(mode, true)
    const activeSlot = slot ?? 0
    try {
      window.localStorage.removeItem(PRESTOP_KEY)
      window.localStorage.removeItem(PRESTOP_SLOT_KEY)
    } catch {
      /* 存储失败静默 */
    }
    set({
      ...fresh,
      activeSlot,
      speed: 1,
      view: 'game',
      playerMode: true,
      playerPrompt: null,
      systemOpen: false,
      gameState: 'FPS_ACTIVE',
      buildGhost: null,
      rocketRoute: null,
      arrivalPending: false,
      cameraTarget: [0, 0, 0],
      fxQuality: 'high',
      cameraFocusRevision: 0,
      // 开局直接落地第一人称；章节目标由 CenterHud 常驻显示，不用全屏过场挡住操作。
      cinematic: null,
      cinematicQueue: [],
      offlineReport: null,
    })
  },

  continueGame: (slot?: number) => {
    if (get().started) return
    const base = loadInitial(slot)
    const hasOfflineReport = !!base.offlineReport
    set({
      ...base,
      activeSlot: slot ?? 0,
      started: true,
      speed: hasOfflineReport ? 0 : 1,
      view: 'game',
      playerMode: true,
      gameState: 'FPS_ACTIVE',
      // systemOpen 是 boolean，用归一化后的标志而非对象本身
      systemOpen: hasOfflineReport,
      cinematic: null,
      cinematicQueue: [],
      rocketRoute: null,
      arrivalPending: false,
    })
  },

  backToTitle: () => set({ started: false, activeSlot: 0, speed: 0, cinematic: null, cinematicQueue: [], cinematicPhase: 0, cinematicCamera: false, cinematicReturn: 'FPS_ACTIVE', systemOpen: false, view: 'game', playerMode: false, gameState: 'FPS_ACTIVE', rocketRoute: null, arrivalPending: false }),

  retryPreStop: () => {
    if (typeof window === 'undefined') return false
    try {
      const raw = window.localStorage.getItem(PRESTOP_KEY)
      if (!raw) return false
      const slotRaw = window.localStorage.getItem(PRESTOP_SLOT_KEY)
      const slot = slotRaw === null ? get().activeSlot ?? 0 : Number(slotRaw) || 0
      const saveKey = slot ? slotKey(slot) : SAVE_KEY
      // 把检查点写回当前槽位再走既有 loadInitial 迁移/离线结算，避免复制一套反序列化逻辑。
      window.localStorage.setItem(saveKey, raw)
      const base = loadInitial(slot)
      if (!base.facilities.length) return false
      pendingOfflineReport = null
      set({
        ...base,
        started: true,
        activeSlot: slot,
        speed: 1,
        view: 'game',
        playerMode: true,
        playerPrompt: null,
        systemOpen: false,
        gameState: 'FPS_ACTIVE',
        buildDefId: null,
        selectedUid: null,
        cameraTarget: [0, 0, 0],
        cinematic: null,
        cinematicQueue: [],
        cinematicPhase: 0,
        cinematicCamera: false,
        rocketRoute: null,
        arrivalPending: false,
        offlineReport: null,
      })
      return true
    } catch {
      return false
    }
  },

  startCinematic: (kind, chapter) =>
    set((s) => {
      const takeover = isCameraCinematic(kind)
      return {
        cinematic: { kind, chapter, startedAt: Date.now() },
        cinematicQueue: [],
        cinematicPhase: 0,
        cinematicReturn: takeover
          ? s.gameState === 'CINEMATIC'
            ? s.cinematicReturn
            : s.gameState
          : s.gameState,
        gameState: takeover ? 'CINEMATIC' : s.gameState,
        cinematicCamera: false,
        systemOpen: false,
        buildDefId: null,
        buildGhost: null,
        selectedUid: null,
      }
    }),

  endCinematic: () =>
    set((s) => {
      const [next, ...rest] = s.cinematicQueue
      const takeover = next ? isCameraCinematic(next.kind) : false
      return {
        cinematic: next ?? null,
        cinematicQueue: rest,
        cinematicPhase: 0,
        // 队列里还有接管类演出：保持 CINEMATIC；否则回到进入演出前的状态。
        gameState: next
          ? takeover
            ? 'CINEMATIC'
            : s.gameState
          : s.cinematicReturn,
        // cinematicCamera 由相机导演在归位动画结束后释放，这里不抢。
      }
    }),

  setCinematicPhase: (index) => {
    if (get().cinematicPhase !== index) set({ cinematicPhase: index })
  },

  setCinematicCamera: (on) => {
    if (get().cinematicCamera !== on) set({ cinematicCamera: on })
  },

  continueSandbox: () =>
    set((s) => ({
      // 启航结局后继续沙盒：地球坐标迁到比邻星系，解锁星际殖民建筑
      starSystem: s.milestones.departed ? 'proxima' : s.starSystem,
      mode: 'sandbox',
      eventsEnabled: false,
      activeEvents: [],
      eventWarnings: [],
      started: true,
      speed: 1,
      playerMode: true,
      cinematic: null,
      cinematicQueue: [],
      cinematicPhase: 0,
      cinematicCamera: false,
      cinematicReturn: 'FPS_ACTIVE',
      systemOpen: false,
      view: 'game',
    })),

  setSystemOpen: (open) => set({ systemOpen: open }),

  // §174 两难选择：仅首次有效（永久后果），并触发电台牺牲反应
  makeChoice: (c) =>
    set((s) => {
      if (s.milestones.choice) return {}
      return {
        milestones: { ...s.milestones, choice: c },
        radio: choiceRadio(c),
      }
    }),

  startElevatorRide: () => set({ elevatorRide: true, selectedUid: null, buildDefId: null, playerPrompt: null }),
  startMoonFlight: () => set({ moonFlight: true, selectedUid: null, buildDefId: null, playerPrompt: null }),
  endMoonFlight: () => set({ moonFlight: false }),
  endElevatorRide: () => set({ elevatorRide: false }),
  setPlayerMode: (enabled) => set({ playerMode: enabled, playerPrompt: null, buildDefId: null, selectedUid: null }),
  setPlayerPrompt: (prompt) => set((s) => (s.playerPrompt === prompt ? s : { playerPrompt: prompt })),
  setDoorOpen: (id, open) => set((s) => ({ doors: { ...s.doors, [id]: open } })),
  setFxQuality: (q) => set({ fxQuality: q }),
  setHoloPanelOpen: (open) => set({ holoPanelOpen: open }),
  startTravel: (route) => {
    // 地球地表空间已删除：站内 Earth 电梯路线不再接受任何入口触发。
    if (route === 'station-earth') return
    set({ travel: route, playerMode: true, playerPrompt: null, buildDefId: null, selectedUid: null })
  },
  endTravel: () => set({ travel: null, playerPrompt: null }),
  focusCamera: (target) => set((s) => ({
    cameraTarget: target,
    cameraFocusRevision: s.cameraFocusRevision + 1,
  })),
  setGameState: (gameState) => set({ gameState }),
  setBuildGhost: (buildGhost) => set({ buildGhost }),

  // ---- M1 相机模式状态机：所有转移集中于此（PLAYER_VIEW_SPEC.md §2）----
  enterWalk: () => {
    const s = get()
    if (s.cameraMode !== 'ORBIT') return
    // 地球只保留轨道/行星视角，地表空间已删除；禁止进入第一人称。
    // 例外：view='port' 是独立的 1:1 港区场景，地面网格 build-ground-port 就在脚下。
    if (s.planet === 'earth' && s.view !== 'port') return
    // 建造模式互斥：先退出建造，再进 TRANSITION（断言 6）
    set({
      cameraMode: 'TRANSITION',
      cameraTransitionTo: 'WALK',
      orbitControlsEnabled: false,
      pointerLockDegraded: false,
      buildDefId: null,
      buildGhost: null,
      selectedUid: null,
      ...(s.gameState === 'FPS_BUILD' ? { gameState: 'FPS_ACTIVE' as const } : {}),
    })
  },
  exitWalk: () => {
    const s = get()
    if (s.cameraMode !== 'WALK') return
    set({ cameraMode: 'TRANSITION', cameraTransitionTo: 'ORBIT', orbitControlsEnabled: false })
  },
  /**
   * §306 港区只有玩家视角：离开港区（返回按钮 / 升降梯 E）一律直接回地球轨道，
   * 不再经过港区轨道（上帝）视角。港区 SceneCanvas 与地球分支在 App 里是两棵
   * 独立的树，切 view 时整块卸载重建，新 Canvas 的 cameraPosition=[0,15,46]
   * 会重新给到标准地球轨道机位；这里只负责把 store 收回一致状态，不依赖
   * 600ms 过渡插值（否则在入港过渡中途离开会把 cameraMode 留在 WALK）。
   */
  leavePortToEarthOrbit: () => {
    set({
      view: 'game',
      planet: 'earth',
      playerMode: true,
      gameState: 'FPS_ACTIVE',
      playerPrompt: null,
      buildDefId: null,
      selectedUid: null,
      rocketRoute: null,
      arrivalPending: false,
      cameraMode: 'ORBIT',
      cameraTransitionTo: null,
      orbitControlsEnabled: true,
      preWalkPose: null,
      pointerLockDegraded: false,
    })
  },
  /** 被动钩子：只记录 mode，不碰 gameState / 不重复请求指针锁（§0.1 裁决） */
  enterSeat: () => {
    const s = get()
    if (s.preSeatMode) return
    set({ preSeatMode: s.cameraMode })
  },
  exitSeat: () => {
    const s = get()
    if (!s.preSeatMode) return
    set({
      preSeatMode: null,
      cameraMode: s.preSeatMode === 'TRANSITION' ? 'ORBIT' : s.preSeatMode,
      cameraTransitionTo: null,
      orbitControlsEnabled: s.preSeatMode !== 'WALK',
    })
  },
  finishCameraTransition: () => {
    const s = get()
    if (s.cameraMode !== 'TRANSITION') return
    if (s.cameraTransitionTo === 'WALK') {
      set({ cameraMode: 'WALK', cameraTransitionTo: null })
    } else {
      set({ cameraMode: 'ORBIT', cameraTransitionTo: null, orbitControlsEnabled: true })
    }
  },
  setCameraPoseSnapshot: (pose) => set({ preWalkPose: pose }),
  setPointerLockDegraded: (v) => set({ pointerLockDegraded: v }),
  setBootWarm: (v) => set({ bootWarm: v }),

  /**
   * 登舰发射（阶段 D · D1：装货扣费）
   * ----------------------------------------------------------------
   * 判据顺序很重要：**先查货、再切状态**。
   * 一旦先 `set({ gameState: 'ROCKET_BOARDING' })` 再回头判定不足，
   * 过场遮罩已经开始推、指针锁已释放，玩家会被卡在一个"半登舰"的状态里。
   *
   * 拒绝分支必须显式把 gameState 写回 FPS_ACTIVE：
   * PlayerController 的 E 键处理只在 FPS_ACTIVE 下生效，写错就再也按不出第二次登舰。
   */
  startRocket: (route) => {
    const s = get()
    const multiplier = getLaunchCostMultiplier(s.techTree)
    // 返航（回月球）成本比去程贵 40%：双向物流必须有真实的代价差。
    const toLuna = route === 'earth-luna' || route === 'station-luna'
    const base = toLuna ? RETURN_LAUNCH_COST : ROCKET_LAUNCH_COST
    // ceil 避免任何乘法误差导致小数库存；当前有效倍率只有 1 与 0.75。
    const cost = {
      components: Math.ceil(base.components * multiplier),
      alloy: Math.ceil(base.alloy * multiplier),
    }
    const lackComponents = Math.max(0, cost.components - Math.floor(s.resources.components))
    const lackAlloy = Math.max(0, cost.alloy - Math.floor(s.resources.alloy))

    if (lackComponents > 0 || lackAlloy > 0) {
      set({
        gameState: 'FPS_ACTIVE',
        playerPrompt: `装货不足：缺 ${lackComponents} 部件 / ${lackAlloy} 合金`,
        log: [
          {
            t: s.day,
            text: `发射取消：装货不足（缺 ${lackComponents} 部件 / ${lackAlloy} 合金）`,
            level: 'warn' as const,
          },
          ...s.log,
        ].slice(0, LOG_LIMIT),
      })
      return false
    }

    // 装货（发射成本扣完后的余量才进舱）：
    //   月 → 站：装氦-3；  地球/站 → 月球：装合金 + 组件。
    const cargoHe3 =
      route === 'luna-station' ? Math.min(ROCKET_CARGO_HE3_CAP, Math.floor(s.resources.he3)) : 0
    const cargoAlloy = toLuna
      ? Math.min(ROCKET_CARGO_EARTH_CAP, Math.max(0, Math.floor(s.resources.alloy - cost.alloy)))
      : 0
    const cargoComp = toLuna
      ? Math.min(ROCKET_CARGO_EARTH_CAP, Math.max(0, Math.floor(s.resources.components - cost.components)))
      : 0
    const cargoLine = cargoHe3 > 0
      ? `；货舱氦-3 ${cargoHe3}t`
      : cargoAlloy > 0 || cargoComp > 0
        ? `；货舱合金 ${cargoAlloy}t / 组件 ${cargoComp}`
        : ''

    set({
      resources: {
        ...s.resources,
        components: s.resources.components - cost.components - cargoComp,
        alloy: s.resources.alloy - cost.alloy - cargoAlloy,
        he3: Math.max(0, s.resources.he3 - cargoHe3),
      },
      rocketCargo:
        route === 'luna-station'
          ? { he3: cargoHe3, components: cost.components, alloy: cost.alloy }
          : toLuna
            ? { he3: 0, alloy: cargoAlloy, components: cargoComp }
            : null,
      arrivalSettled: false,
      log: [
        {
          t: s.day,
          text: `发射成本：部件 −${cost.components}，合金 −${cost.alloy}${cargoLine}`,
          level: 'info' as const,
        },
        ...s.log,
      ].slice(0, LOG_LIMIT),
      rocketRoute: route,
      rocketStartedAt: typeof performance !== 'undefined' ? performance.now() : Date.now(),
      gameState: 'ROCKET_BOARDING',
      arrivalPending: false,
      playerMode: true,
      // 登舰即结束建造会话，避免过场后残留 ghost / 蓝图。
      buildGhost: null,
      buildDefId: null,
      selectedUid: null,
      playerPrompt: null,
      travel: null,
    })
    return true
  },

  commitArrival: (route) => {
    const toStation = route === 'luna-station'
    const toLuna = route === 'earth-luna' || route === 'station-luna'
    set((s) => {
      const firstArrival = !s.arrivalSettled
      let resources = s.resources
      let techTree = s.techTree
      let log = s.log
      let rocketCargo = s.rocketCargo
      // G2：物流航次 = 首次到站结算次数（幂等：重放/刷新路径不重复计数）
      const stats = firstArrival
        ? { ...s.stats, travelCount: (s.stats.travelCount ?? 0) + 1 }
        : s.stats

      // 到站结算只跑一次：重复切换/刷新/重放路径不会重复领奖。
      if (toStation && firstArrival) {
        const cargoHe3 = Math.floor(rocketCargo?.he3 ?? 0)
        if (cargoHe3 > 0) {
          const creditsGain = cargoHe3 * STATION_HE3_CREDITS
          const techGain = Math.floor(cargoHe3 / STATION_HE3_PER_TECH_POINT)
          resources = { ...s.resources, credits: s.resources.credits + creditsGain }
          techTree = { ...s.techTree, points: s.techTree.points + techGain }
          log = [
            {
              t: s.day,
              text: `空间站卸货：氦-3 ${cargoHe3}t → 拨款 +${creditsGain}，科技点 +${techGain}`,
              level: 'event' as const,
            },
            ...s.log,
          ].slice(0, LOG_LIMIT)
        }
        rocketCargo = null
      } else if (toLuna && firstArrival) {
        // 返航卸货：地球特产（合金/组件）在月球换成拨款与科技点，形成双向物流。
        const cargoAlloy = Math.floor(rocketCargo?.alloy ?? 0)
        const cargoComp = Math.floor(rocketCargo?.components ?? 0)
        const creditsGain =
          cargoAlloy * LUNA_CARGO_ALLOY_CREDITS + cargoComp * LUNA_CARGO_COMPONENTS_CREDITS
        const techGain = Math.floor((cargoAlloy + cargoComp) / LUNA_CARGO_PER_TECH_POINT)
        if (creditsGain > 0 || techGain > 0) {
          resources = { ...s.resources, credits: s.resources.credits + creditsGain }
          techTree = { ...s.techTree, points: s.techTree.points + techGain }
          log = [
            {
              t: s.day,
              text: `月球卸货：合金 ${cargoAlloy}t / 组件 ${cargoComp} → 拨款 +${creditsGain}，科技点 +${techGain}`,
              level: 'event' as const,
            },
            ...s.log,
          ].slice(0, LOG_LIMIT)
        }
        rocketCargo = null
      }

      return {
        resources,
        techTree,
        log,
        stats,
        rocketCargo,
        arrivalSettled: true,
        rocketRoute: route,
        arrivalPending: true,
        // 停在 SCENE_TRANSITION：遮罩保持全白，直到目标场景安全点校验完成。
        gameState: 'SCENE_TRANSITION',
        playerMode: true,
        travel: null,
        buildGhost: null,
        buildDefId: null,
        selectedUid: null,
        playerPrompt: null,
        view: toStation ? ('station' as const) : ('game' as const),
        ...(toStation ? {} : { planet: (toLuna ? 'luna' : 'earth') as PlanetId }),
      }
    })
  },

  releaseArrival: () => set({ arrivalPending: false, rocketRoute: null, gameState: 'FPS_ACTIVE' }),

  unlockTech: (id) => {
    const result = canUnlockTech(get(), id)
    if (result.ok) set((s) => applyTechUnlock(s, id))
    return result
  },

  dismissOfflineReport: () => set({ offlineReport: null, systemOpen: false, speed: 1 }),

  cancelBuildTask: (taskId) => {
    const { state, result } = cancelBuildTaskPure(get(), taskId)
    if (result.ok) set(state)
    return result
  },

  toggleBuildTaskPause: (taskId) => {
    const { state, result } = toggleBuildTaskPausePure(get(), taskId)
    if (result.ok) set(state)
    return result
  },
}))

// 无限资源测试模式（?infinite=1）：所有资源写入后统一补满。
// 放在输入所有权订阅之前：登舰、建造、科技扣费无论走哪条 action，
// 最终落盘状态都不会低于测试库存；资源已满时不 setState，不会自激循环。
if (INFINITE_RESOURCES_ENABLED) {
  const ensureInfiniteResources = () => {
    const s = useGame.getState()
    const resources = fillInfiniteResources(s.resources)
    if (resources !== s.resources) useGame.setState({ resources })
  }
  ensureInfiniteResources()
  useGame.subscribe(ensureInfiniteResources)
}

// 输入所有权的唯一维护点：任何一次 set 之后重算，禁止各处自行改 inputOwner。
// 自触发是安全的：第二次进入时 next === s.inputOwner，不会再 set，不存在循环。
// M1：同一订阅里被动捕获座舱进出（SEAT 优先级最高，但不改写 gameState）。
let prevInSeat = false
useGame.subscribe((s) => {
  // EVA 期间视为仍在「舱位序列」内：否则 exitSeat 会把 cameraMode 复位成 ORBIT
  // 并重新启用 OrbitControls，与 EvaView 的相机接管抢所有权。座椅节点解耦由
  // CockpitView.exit()（scene.attach(camera)）负责，与这里的 store 状态无关。
  const inSeat = s.gameState === 'ROCKET_COCKPIT' || s.gameState === 'ROCKET_APPROACH' || s.gameState === 'EVA_WALK'
  if (inSeat !== prevInSeat) {
    prevInSeat = inSeat
    if (inSeat) useGame.getState().enterSeat()
    else useGame.getState().exitSeat()
  }
  const next = deriveInputOwner(s)
  if (s.inputOwner !== next) useGame.setState({ inputOwner: next })
})

// 每 5 秒自动存档（仅开局后）
if (typeof window !== 'undefined') {
  setInterval(() => useGame.getState().save(), 5000)
}

// §202b 无条件挂载（桌面诊断需要；只读引用零开销）
{
  ;(window as unknown as { __game?: typeof useGame }).__game = useGame
  ;(window as unknown as { __BUILDING_MAP?: typeof BUILDING_MAP }).__BUILDING_MAP = BUILDING_MAP
  // §176 邻接加成探针：按 uid 查当前设施的邻接产出乘数（e2e 断言用）
  ;(window as unknown as { __synergy?: (uid: string) => number | null }).__synergy = (uid) => {
    const s = useGame.getState()
    const f = s.facilities.find((x) => x.uid === uid)
    return f ? adjacencyMult(f, s.facilities) : null
  }
  // §177 电网半径探针：按 uid 查当前设施的输电效率（e2e 断言用）
  ;(window as unknown as { __grid?: (uid: string) => number | null }).__grid = (uid) => {
    const s = useGame.getState()
    const f = s.facilities.find((x) => x.uid === uid)
    return f ? transmissionEff(f, s.facilities) : null
  }
}
