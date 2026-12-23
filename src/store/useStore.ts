/**
 * 单一事实源：useGame（zustand store）
 * ==================================================================
 * 重构阶段 1 后本文件只做「组装 + 订阅」，不再堆 1000+ 行业务 action：
 *   · 初始状态 / 读档 ── src/store/initial.ts（内部走 src/persistence 解码迁移）
 *   · 玩法 / 经济 action ── src/store/slices/worldSlice.ts（委托 src/game/* 纯函数）
 *   · 视图 / 相机 / 过场 ── src/store/slices/sessionSlice.ts（转移规则在 src/game/viewMachine.ts）
 *   · 存档 / 开局 / 读档 ── src/store/slices/saveSlice.ts
 * 对外导出保持兼容：useGame / deriveInputOwner / CAMERA_TRANSITION_MS / 各类型。
 */
import { create } from 'zustand'
import { BUILDING_MAP } from '../game/constants'
import { transmissionEff } from '../game/grid'
import { adjacencyMult } from '../game/synergy'
import { deriveInputOwner } from '../game/viewMachine'
import { INFINITE_RESOURCES_ENABLED, fillInfiniteResources } from '../lib/infiniteResources'
import { freshInitial } from './initial'
import type { StoreState } from './slices/contracts'
import { createSaveSlice } from './slices/saveSlice'
import { createSessionSlice } from './slices/sessionSlice'
import { createWorldSlice } from './slices/worldSlice'

export type {
  BuildGhostState,
  GameActions,
  SessionState,
  StoreState,
} from './slices/contracts'
export type {
  CameraMode,
  CameraPose,
  Cinematic,
  GameFlowState,
  InputOwner,
  TravelRoute,
  View,
} from '../game/viewTypes'
export { CAMERA_TRANSITION_MS } from '../game/viewTypes'
export { deriveInputOwner } from '../game/viewMachine'

export const useGame = create<StoreState>()((set, get) => ({
  // 启动先以干净新档落标题屏（started=false）；读档由 continueGame 异步完成后一次性 set，
  // 避免异步存储尚未返回时玩家已点「开始远征」又被迟到读档覆盖。
  ...freshInitial(),
  offlineReport: null,
  view: 'game',
  cinematic: null,
  cinematicQueue: [],
  cinematicPhase: 0,
  cinematicReturn: 'FPS_ACTIVE',
  cinematicCamera: false,
  systemOpen: false,
  settingsOpen: false,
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
  aimInfo: null,

  ...createWorldSlice(set, get),
  ...createSessionSlice(set, get),
  ...createSaveSlice(set, get),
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

// 每 5 秒自动存档（仅开局后；ifChanged 去重：内容未变化不写盘/不触发 IPC，手动 save() 仍每次必写）
if (typeof window !== 'undefined') {
  setInterval(() => {
    const st = useGame.getState()
    if (st.started) void st.save(undefined, { ifChanged: true })
  }, 5000)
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