/**
 * 视图 / 相机模式纯函数状态机（重构阶段 1）
 * ==================================================================
 * 以前 view / planet / cameraMode / playerMode / gameState 的转移规则
 * 散在 useStore 的 7 个 action 里（enterWalk 18 行、leavePortToEarthOrbit 12 字段重置…），
 * 每条规则只能靠读源码确认、没法单测。这里把它们收成「状态 × 事件 → 补丁」的纯函数：
 *
 *   transitionView(state, { type: 'enterWalk' })  // → 补丁对象 | null（非法转移）
 *
 * 约定：
 *   · 返回 null 表示「这条转移在当前状态下不合法 / 无事可做」，store 不 set；
 *   · 返回 Partial 补丁，由 store 直接 set(patch)；
 *   · 不 import DOM / React / three / zustand，可在 node 单测里穷举转移表；
 *   · 职责边界：只管「看哪儿 / 谁拿鼠标」，不碰资源和剧情（那在 world 切片）。
 */
import type { PlanetId } from './types'
import type {
  CameraMode,
  CameraPose,
  GameFlowState,
  InputOwner,
  TravelRoute,
  View,
} from './viewTypes'

/** 状态机需要读取的最小状态切片（store 满足它即可传入） */
export interface ViewMachineState {
  view: View
  planet: PlanetId
  playerMode: boolean
  gameState: GameFlowState
  cameraMode: CameraMode
  cameraTransitionTo: 'WALK' | 'ORBIT' | null
  orbitControlsEnabled: boolean
  preSeatMode: CameraMode | null
  preWalkPose: CameraPose | null
  pointerLockDegraded: boolean
  playerPrompt: string | null
  buildDefId: string | null
  /** world 切片里的建造幽灵态；状态机只负责「清空」，不读内容 */
  buildGhost: unknown
  selectedUid: string | null
  rocketRoute: TravelRoute | null
  arrivalPending: boolean
}

type MutableKeys = 'buildGhost'

export type ViewMachinePatch = Partial<Omit<ViewMachineState, MutableKeys>> & {
  buildGhost?: null
}

export type ViewEvent =
  | { type: 'setView'; view: View }
  | { type: 'enterWalk' }
  | { type: 'exitWalk' }
  | { type: 'leavePortToEarthOrbit' }
  | { type: 'enterSeat' }
  | { type: 'exitSeat' }
  | { type: 'finishCameraTransition' }

export const VIEW_EVENT_TYPES = [
  'setView',
  'enterWalk',
  'exitWalk',
  'leavePortToEarthOrbit',
  'enterSeat',
  'exitSeat',
  'finishCameraTransition',
] as const satisfies readonly ViewEvent['type'][]

/** 切到这些视图时玩家拿回第一人称所有权（与历史行为一致） */
export const PLAYER_MODE_VIEWS: readonly View[] = ['game', 'station']
/** 切到这些视图时 gameState 落回 FPS_ACTIVE；其余视图（showroom / nasa）保持原状态 */
export const FPS_ON_ENTER_VIEWS: readonly View[] = ['game', 'station', 'polar', 'port']

/** 规则：地球只有轨道视角，不能进 WALK；港区（port）是独立 1:1 场景例外 */
export function canEnterWalk(s: Pick<ViewMachineState, 'cameraMode' | 'planet' | 'view'>): boolean {
  if (s.cameraMode !== 'ORBIT') return false
  if (s.planet === 'earth' && s.view !== 'port') return false
  // 建模展示馆（gallery）是纯观察视图：环形展台上没有可行走的地面
  if (s.view === 'gallery') return false
  return true
}

/** 规则：这些视图不做 ORBIT ↔ WALK 切换（UI 层据此隐藏切换按钮 / 屏蔽 V 键） */
export function allowsCameraToggle(view: View): boolean {
  return view !== 'polar' && view !== 'port' && view !== 'gallery'
}

/** 事件：切换顶层视图（App.tsx 换 SceneCanvas 树时调用） */
export function setViewPatch(_s: ViewMachineState, view: View): ViewMachinePatch {
  return {
    view,
    // 展示间属于独立观察视图；回到游戏/空间站时恢复第一人称所有权。
    playerMode: PLAYER_MODE_VIEWS.includes(view),
    // 只有进入即进入 FPS 的视图才重置 gameState；观察类视图保留现状（例如从过场切回）。
    ...(FPS_ON_ENTER_VIEWS.includes(view) ? { gameState: 'FPS_ACTIVE' as const } : {}),
    playerPrompt: null,
    // 手动切换视图即放弃未完成的登舰序列，避免残留遮罩/航线。
    rocketRoute: null,
    arrivalPending: false,
  }
}

/** 事件：ORBIT → TRANSITION(WALK)；合法条件见 canEnterWalk */
export function enterWalkPatch(s: ViewMachineState): ViewMachinePatch | null {
  if (!canEnterWalk(s)) return null
  // §BO 坐火箭过场（登舰 → 座舱 → 交会 → 对接 → 换景）：镜头归导演，不接受 ORBIT↔WALK 切换。
  // 过场里 cameraMode 仍是登舰前的 WALK，若被 V/ESC 等入口改成 TRANSITION/ORBIT，
  // body.walk-mode 会摘掉（月面 HUD 叠回电影画面）且相机归属和过场导演抢控制权。
  if (inRocketSequence(s.gameState)) return null
  return {
    cameraMode: 'TRANSITION',
    cameraTransitionTo: 'WALK',
    orbitControlsEnabled: false,
    pointerLockDegraded: false,
    // 建造模式互斥：先退出建造，再进 TRANSITION
    buildDefId: null,
    buildGhost: null,
    selectedUid: null,
    ...(s.gameState === 'FPS_BUILD' ? { gameState: 'FPS_ACTIVE' as const } : {}),
  }
}

/** 事件：WALK → TRANSITION(ORBIT) */
export function exitWalkPatch(s: ViewMachineState): ViewMachinePatch | null {
  if (s.cameraMode !== 'WALK') return null
  // §BO 过场期间（含 EVA_WALK）WALK 只是「登舰前的遗留模式」，不是可退出的行走态：
  // 退出会把 cameraMode 打到 TRANSITION→ORBIT（600ms 后落位 ORBIT 并打开轨道控制），
  // 同时 body.walk-mode 被摘掉 → 小地图 / 电台字幕条等 data-walk-hide HUD 叠回座舱画面。
  if (inRocketSequence(s.gameState)) return null
  return { cameraMode: 'TRANSITION', cameraTransitionTo: 'ORBIT', orbitControlsEnabled: false }
}

/**
 * 事件：离开港区 → 直接回地球轨道（§306 港区只有玩家视角，没有港区轨道视角）。
 * 港区 SceneCanvas 与地球分支是两棵独立的树，切 view 时整块卸载重建，
 * 新 Canvas 的机位不依赖 600ms 过渡插值——因此这里直接把状态收回一致态。
 */
export function leavePortPatch(): ViewMachinePatch {
  return {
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
  }
}

/** 事件：进入座舱（被动钩子：只记录 mode，不碰 gameState / 不重复请求指针锁） */
export function enterSeatPatch(s: ViewMachineState): ViewMachinePatch | null {
  if (s.preSeatMode) return null
  return { preSeatMode: s.cameraMode }
}

/** 事件：离开座舱，恢复进舱前的相机模式 */
export function exitSeatPatch(s: ViewMachineState): ViewMachinePatch | null {
  if (!s.preSeatMode) return null
  return {
    preSeatMode: null,
    cameraMode: s.preSeatMode === 'TRANSITION' ? 'ORBIT' : s.preSeatMode,
    cameraTransitionTo: null,
    orbitControlsEnabled: s.preSeatMode !== 'WALK',
  }
}

/** 事件：TRANSITION 过渡结束，落位到目标模式 */
export function finishCameraTransitionPatch(s: ViewMachineState): ViewMachinePatch | null {
  if (s.cameraMode !== 'TRANSITION') return null
  if (s.cameraTransitionTo === 'WALK') {
    return { cameraMode: 'WALK', cameraTransitionTo: null }
  }
  return { cameraMode: 'ORBIT', cameraTransitionTo: null, orbitControlsEnabled: true }
}

/** 唯一事件入口：把任意 ViewEvent 派发到对应规则 */
export function transitionView(s: ViewMachineState, event: ViewEvent): ViewMachinePatch | null {
  switch (event.type) {
    case 'setView':
      return setViewPatch(s, event.view)
    case 'enterWalk':
      return enterWalkPatch(s)
    case 'exitWalk':
      return exitWalkPatch(s)
    case 'leavePortToEarthOrbit':
      return leavePortPatch()
    case 'enterSeat':
      return enterSeatPatch(s)
    case 'exitSeat':
      return exitSeatPatch(s)
    case 'finishCameraTransition':
      return finishCameraTransitionPatch(s)
  }
}

/** 合法转移表（文档 + 单测遍历用）：事件 → 合法前置 cameraMode（setView / leavePort 不限） */
export const VIEW_TRANSITION_TABLE: Readonly<Record<ViewEvent['type'], string>> = {
  setView: 'any',
  enterWalk: 'cameraMode=ORBIT && !(planet=earth && view!=port) && !inRocketSequence(gameState)',
  exitWalk: 'cameraMode=WALK && !inRocketSequence(gameState)',
  leavePortToEarthOrbit: 'any (港区专用)',
  enterSeat: 'preSeatMode==null',
  exitSeat: 'preSeatMode!=null',
  finishCameraTransition: 'cameraMode=TRANSITION',
}

/**
 * §BI 坐火箭过场序列（登舰 → 飞行 → 座舱 → 舱外行走 → 交会 → 对接 → 换景）。
 * 这段是电影化镜头：不该叠着月面基地的经营 HUD / 事件预警条 / 危险染色，
 * 事件预警与教程也延后到回到月面再出现（由 UI 与事件特效各处统一调用本函数）。
 * 纯函数，不依赖 DOM / three。
 */
export function inRocketSequence(gs: GameFlowState): boolean {
  return (
    gs === 'ROCKET_BOARDING' ||
    gs === 'ROCKET_FLIGHT' ||
    gs === 'ROCKET_COCKPIT' ||
    gs === 'EVA_WALK' ||
    gs === 'ROCKET_APPROACH' ||
    gs === 'ROCKET_DOCKING' ||
    gs === 'SCENE_TRANSITION'
  )
}

/**
 * §BM：WALK 中心射线交互探测（WalkInteractProbe）此刻该不该跑。
 * 火箭过场序列里（登舰 → 飞行 → 座舱 → EVA → 交会 → 对接 → 换景）`cameraMode` 仍是 WALK，
 * 但相机已经不跟着玩家脚下走、交互提示也被 inRocketSequence 统一屏蔽 —— 探测每 120ms
 * 的全量 traverse + 按名查找 + 射线求交纯属空转（实测 APPROACH 段单次 0.16s 长任务，
 * 把 0.25s 的单帧卡顿打进取景框里）。过场里一律暂停，回到月面 / 站内 WALK 自动恢复。
 */
export function walkProbeActive(cameraMode: CameraMode, gs: GameFlowState): boolean {
  return cameraMode === 'WALK' && !inRocketSequence(gs)
}

/**
 * 由当前状态推导「谁该拿到鼠标」；唯一维护点在 store 订阅里。
 * 优先级：弹窗/离线报告 → 火箭舱内 → EVA → 过场序列 → 相机过渡 → WALK → 飞船/电梯 → 暂停 → 玩家。
 */
export function deriveInputOwner(s: {
  gameState: GameFlowState
  moonFlight: boolean
  elevatorRide: boolean
  travel: TravelRoute | null
  systemOpen: boolean
  settingsOpen?: boolean
  offlineReport: unknown
  cameraMode?: CameraMode
}): InputOwner {
  if (s.systemOpen || s.settingsOpen) return 'none'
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