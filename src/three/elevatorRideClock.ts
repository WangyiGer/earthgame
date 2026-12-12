import * as THREE from 'three'

/**
 * 乘梯过场共享时间轴
 * ----------------------------------------------------------------
 * 相机（ElevatorRide）、3D 视觉（ElevatorRideVisuals）、HUD（ElevatorRideHUD）
 * 必须读同一条时间轴。若各自维护 ref/Date.now()，会出现相机已升空而
 * 粒子与字幕还停在起点的错位（参见火箭过场 launchClock 的同类踩坑）。
 *
 * 时间单位为 three.js 的 `state.clock.elapsedTime`（秒，渲染时钟）。
 * HUD 位于 React DOM 层，用 performance.now() 独立计时，误差 < 1 帧，可接受。
 */

/** 乘梯主段时长（秒） */
export const RIDE_DURATION = 14
/** 到站后停留（秒），用于白光/对接收尾 */
export const RIDE_HOLD = 1.2
/** 沿径向的上升距离（场景单位）：距地表 1.2 → 17.2 */
export const RIDE_RISE = 16
/** 起点距地表高度 */
export const RIDE_START = 1.2
/** 缆绳可视总长（含终点站余量） */
export const TETHER_HEIGHT = 24
/** 同步轨道终点站所在的径向高度 */
export const TERMINAL_Y = 22.5

export const rideClock = {
  t0: -1,
  active: false,
}

export function startRideClock(elapsed: number) {
  rideClock.t0 = elapsed
  rideClock.active = true
}

export function stopRideClock() {
  rideClock.active = false
}

/** 归一化进度 0→1（缓动前） */
export function rideProgress(elapsed: number): number {
  if (!rideClock.active) return 0
  return THREE.MathUtils.clamp((elapsed - rideClock.t0) / RIDE_DURATION, 0, 1)
}

/** 与相机一致的缓入缓出高度曲线 */
export function rideAltitude(p: number): number {
  return RIDE_START + THREE.MathUtils.smoothstep(p, 0, 1) * RIDE_RISE
}
