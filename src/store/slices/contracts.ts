/**
 * Store 契约：状态形状 + 全部 action 签名 + set/get 类型。
 * 切片工厂（worldSlice / sessionSlice / saveSlice）与 useStore.ts 共用这一份类型，
 * 仅类型导入，不产生运行时依赖。
 */
import type { OfflineReport } from '../../game/offline'
import type { AimTarget } from '../../game/aimShapes'
import type { ProcureKey, ProcureResult, RushResult } from '../../game/dispatch'
import type {
  BuildQueueResult,
  CinematicKind,
  Cost,
  FxQuality,
  GameMode,
  GameState,
  PlanetId,
  Speed,
  TechId,
  TechUnlockResult,
} from '../../game/types'
import type {
  CameraMode,
  CameraPose,
  Cinematic,
  GameFlowState,
  InputOwner,
  TravelRoute,
  View,
} from '../../game/viewTypes'

/** FPS 建造：中心射线命中的网格与合法性（仅格变化时写入） */
export interface BuildGhostState {
  planet: PlanetId
  gx: number
  gy: number
  valid: boolean
}

/** 全部 action（保持历史签名，组件调用点零改动） */
export interface GameActions {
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
  /** 下一阶段 · 后勤调度：用拨款采购合金 / 组件（每章配额 + 仓储余量封顶） */
  procure: (key: ProcureKey, batches?: number) => ProcureResult
  /** 下一阶段 · 后勤调度：赶工 —— 付费把正在施工的任务推进 1 游戏天工时（照常耗料） */
  rushTask: (taskId: string) => RushResult
  chooseMorale: (c: 'overtime' | 'evacuate' | 'sacrifice') => void
  toggleEvents: () => void
  /** 设施名称标签（DOM 投影层）开关 */
  toggleLabels: () => void
  save: (slot?: number, opts?: { ifChanged?: boolean }) => Promise<boolean>
  reset: (slot?: number) => void
  /** 视图：游戏主流程 / 模型展示间 / NASA 展示间 / 空间站 / 极地 / 港区 */
  setView: (v: View) => void
  /** 新开一局（远征 / 沙盒）；slot 指定写入的多槽位存档（0/undefined = 默认自动存档） */
  startNewGame: (mode: GameMode, slot?: number) => void
  /** 从已读入的存档继续；slot 指定读取的多槽位存档（0/undefined = 默认自动存档）。空槽/读取失败返回 false 且不开局不改档 */
  continueGame: (slot?: number) => Promise<boolean>
  /** 阶段 CU：游戏内从指定槽位载入存档并立即开局游玩（支持开局后切槽；空槽/损坏槽返回 false 不动当前局） */
  loadSlot: (slot: number) => Promise<boolean>
  /** §286 坏结局重试：加载 CH.5 停转前检查点；没有检查点返回 false */
  retryPreStop: (slot?: number) => Promise<boolean>
  /** 回到标题屏 */
  backToTitle: () => void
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
  /** 全息科技树面板开关（与系统设置面板 settingsOpen 解耦，避免双窗叠开） */
  setSystemOpen: (open: boolean) => void
  /** 系统设置 / 产量统计 / 调度 / 图鉴面板开关（阶段 CS 独立于 systemOpen） */
  setSettingsOpen: (open: boolean) => void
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

/** 会话 / 相机 / 过场等 UI 瞬态（不进存档） */
export interface SessionState {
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
  /** 系统设置 / 产量统计 / 调度 / 图鉴面板开关（独立于 systemOpen 科技树开关） */
  settingsOpen: boolean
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
  /** 输入所有权：任何一次 set 之后自动重算（见 deriveInputOwner） */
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
  /** 准星当前指向的建筑（步行态；由 AimInfoProbe 写入，null = 没有指向任何建筑） */
  aimInfo: AimTarget | null
}

export type StoreState = GameState & GameActions & SessionState

/** 切片内可用的 set：只接受部分状态或返回部分的更新函数（不使用 replace 重载） */
export type SetState = (partial: Partial<StoreState> | ((s: StoreState) => Partial<StoreState>)) => void
export type GetState = () => StoreState