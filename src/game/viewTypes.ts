/**
 * 视图 / 相机 / 输入所有权的纯类型与常量（零 DOM / React / three 依赖）
 * 原先散在 src/store/useStore.ts，重构阶段 1 抽到 game 层，
 * 让纯函数状态机 src/game/viewMachine.ts 可独立单测；store 继续 re-export 保持兼容。
 */
import type { CinematicKind, PlanetId } from './types'

/** 顶层视图：决定 App.tsx 渲染哪一棵 SceneCanvas */
export type View = 'game' | 'showroom' | 'nasa' | 'gallery' | 'station' | 'polar' | 'port'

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
 * 同一时刻只允许一个系统响应鼠标 / 指针锁。状态变化时由 store 订阅统一重算
 * （deriveInputOwner），各监听器只做一次自检：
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

/** 过场演出（UI 状态，不进存档） */
export interface Cinematic {
  kind: CinematicKind
  chapter?: number
  startedAt: number
}

/** 会接管相机的演出类型：章节横幅/首座点火仍走全屏 DOM 演出，不动相机 */
export const isCameraCinematic = (kind: CinematicKind): boolean =>
  kind === 'stop' || kind === 'global' || kind === 'departure'

export type { PlanetId }