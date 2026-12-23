/**
 * 阶段 CV · 跨会话瞬态基线（纯数据工厂，不 import DOM / React / three / zustand）
 * ==================================================================
 * 背景：StoreState = GameState & GameActions & SessionState，zustand set 为浅合并。
 * `loadInitial` / `buildState` 只产出 GameState，`...base` 覆盖不到 SessionState 里不进存档的字段；
 * 过去 startNewGame / continueGame / loadSlot / retryPreStop / backToTitle / reset 各自手抄一半字段，导致：
 *   · travel / elevatorRide / moonFlight 残留 → deriveInputOwner 判 'cinematic'/'ship'，键鼠失效、转移遮罩重弹；
 *   · cameraMode==='TRANSITION' / cameraTransitionTo 残留 → deriveInputOwner 判 'none' 且 TRANSITION 收尾器随场景卸载消失，相机永久卡死；
 *   · preSeatMode 残留 → useStore 的 exitSeat 订阅把 cameraMode 又拉回旧值；
 *   · continueGame 漏清 buildGhost / cinematicCamera / cinematicPhase / cameraTarget 等 → 建造幽灵与镜头锁跨局残留。
 *
 * 本补丁只放「所有会话切换路径语义一致」的字段；started / speed / playerMode / view / activeSlot /
 * offlineReport / fxQuality / cameraFocusRevision / bootWarm 刻意留给各 action 显式决定。
 */
import type { StoreState } from './contracts'

export type SessionResetPatch = Pick<
  StoreState,
  | 'cinematic'
  | 'cinematicQueue'
  | 'cinematicPhase'
  | 'cinematicReturn'
  | 'cinematicCamera'
  | 'systemOpen'
  | 'settingsOpen'
  | 'elevatorRide'
  | 'moonFlight'
  | 'playerPrompt'
  | 'doors'
  | 'travel'
  | 'holoPanelOpen'
  | 'cameraTarget'
  | 'gameState'
  | 'buildDefId'
  | 'buildGhost'
  | 'selectedUid'
  | 'rocketRoute'
  | 'rocketStartedAt'
  | 'arrivalPending'
  | 'cameraMode'
  | 'cameraTransitionTo'
  | 'preSeatMode'
  | 'preWalkPose'
  | 'pointerLockDegraded'
  | 'orbitControlsEnabled'
  | 'aimInfo'
>

/** 每次返回全新对象引用（doors / cameraTarget / cinematicQueue 不跨次共享可变引用）。 */
export function sessionResetPatch(): SessionResetPatch {
  return {
    cinematic: null,
    cinematicQueue: [],
    cinematicPhase: 0,
    cinematicReturn: 'FPS_ACTIVE',
    cinematicCamera: false,
    systemOpen: false,
    settingsOpen: false,
    elevatorRide: false,
    moonFlight: false,
    playerPrompt: null,
    doors: {},
    travel: null,
    holoPanelOpen: false,
    cameraTarget: [0, 0, 0],
    gameState: 'FPS_ACTIVE',
    buildDefId: null,
    buildGhost: null,
    selectedUid: null,
    rocketRoute: null,
    rocketStartedAt: 0,
    arrivalPending: false,
    cameraMode: 'ORBIT',
    cameraTransitionTo: null,
    preSeatMode: null,
    preWalkPose: null,
    pointerLockDegraded: false,
    orbitControlsEnabled: true,
    aimInfo: null,
  }
}
