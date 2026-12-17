/**
 * 空间音频参数与纯数学（自 sound.ts 拆出 2026-12-18）
 * ---------------------------------------------------------------------------
 * 与 AudioContext 无关的距离衰减 / 方位投影（inverse 距离模型 + equalpower 方位），
 * 可在 node 单测直接验证；对外仍由 sound.ts 统一再导出。
 */
import type { SpatialListener, Vec3 } from '../lib/audioSpatialBus'

/**
 * T5-04 · 空间音频参数（WALK 模式）
 * ---------------------------------------------------------------------------
 * - 距离模型 inverse：近处增益饱和在 1，远处按 1/d 衰减，符合「走近才听得清」。
 * - panningModel 用 equalpower 而非 HRTF：HRTF 需要卷积，3D 场景每帧已经很重，
 *   双声道能量守恒的方位感足够且 CPU 开销可忽略（§5.4 性能口径）。
 * - 只有 `world` 总线参与空间化；`ui` / `alert` 是界面与全局警报，
 *   必须始终 2D 满音量，否则点按钮、预警音都会随玩家走位忽大忽小。
 */
export const SPATIAL = {
  distanceModel: 'inverse' as DistanceModelType,
  panningModel: 'equalpower' as PanningModelType,
  /** 该距离内增益恒为 1（米） */
  refDistance: 6,
  /** 超过该距离不再继续衰减（米），避免远处音源彻底消失 */
  maxDistance: 220,
  rolloffFactor: 1.1,
} as const

/** inverse 距离模型的解析增益（与 PannerNode 同公式，供数值验收 / 单测） */
export function spatialGainAt(distance: number): number {
  const d = Math.max(SPATIAL.refDistance, Math.min(distance, SPATIAL.maxDistance))
  return SPATIAL.refDistance / (SPATIAL.refDistance + SPATIAL.rolloffFactor * (d - SPATIAL.refDistance))
}

/** 监听者到音源的世界距离（米） */
export function spatialDistanceAt(listener: SpatialListener, source: Vec3): number {
  return Math.hypot(
    source[0] - listener.position[0],
    source[1] - listener.position[1],
    source[2] - listener.position[2],
  )
}

/**
 * 方位系数：right = normalize(forward × up)，返回音源方向在右轴上的投影 [-1, 1]。
 * 右为正、左为负。纯数学、不依赖 AudioContext —— e2e 断言的是「方位被算出」，
 * 与本项目「断言音效被请求而非扬声器发声」的既有口径一致。
 */
export function spatialPanAt(listener: SpatialListener, source: Vec3): number {
  const f = listener.forward
  const u = listener.up
  const rx = f[1] * u[2] - f[2] * u[1]
  const ry = f[2] * u[0] - f[0] * u[2]
  const rz = f[0] * u[1] - f[1] * u[0]
  const rLen = Math.hypot(rx, ry, rz) || 1
  const dx = source[0] - listener.position[0]
  const dy = source[1] - listener.position[1]
  const dz = source[2] - listener.position[2]
  const dLen = Math.hypot(dx, dy, dz) || 1
  return Math.max(-1, Math.min(1, (dx * rx + dy * ry + dz * rz) / (rLen * dLen)))
}
