import type { SolarBody } from '../../game/solarSystem'

/** 太阳系星图专用的显示尺度，与游戏世界坐标完全解耦。 */
export type SolarDistanceMode = 'compressed' | 'real'
export type SolarSizeMode = 'relative' | 'readable'
export type SolarViewPreset = 'all' | 'inner' | 'outer' | 'top'

/** 真实距离模式：1 AU = 5.2 场景单位。 */
export const REAL_UNITS_PER_AU = 5.2

/** 压缩距离模式：r_display = 3.8 * AU^0.62。 */
export const COMPRESSED_BASE = 3.8
export const COMPRESSED_POWER = 0.62

/** 太阳的视觉半径。真实太阳半径约为地球的 109 倍，按真实比例会吞掉水星轨道。 */
export const SUN_VISUAL_RADIUS = 1.5

/** 相对真实尺寸：地球半径 = 0.09 场景单位。 */
const EARTH_RELATIVE_RADIUS = 0.09

/** 可读放大：对半径比做 0.45 次幂压缩，让小行星也看得见。 */
const READABLE_EARTH_RADIUS = 0.105

/** 太阳系最远天体（冥王星）的显示半径，用于相机预设。 */
export const OUTER_DISPLAY_RADIUS: Record<SolarDistanceMode, number> = {
  compressed: COMPRESSED_BASE * Math.pow(39.482, COMPRESSED_POWER),
  real: 39.482 * REAL_UNITS_PER_AU,
}

export function displayRadius(au: number, mode: SolarDistanceMode): number {
  const safe = Math.max(0, au)
  if (mode === 'real') return safe * REAL_UNITS_PER_AU
  return COMPRESSED_BASE * Math.pow(safe, COMPRESSED_POWER)
}

/** 把日心黄道坐标 [x,y,z] 映射到场景坐标，方向不变，只压缩日心距。 */
export function displayPosition(
  p: [number, number, number],
  mode: SolarDistanceMode,
): [number, number, number] {
  const au = Math.hypot(p[0], p[1], p[2])
  if (au < 1e-9) return [0, 0, 0]
  const radius = displayRadius(au, mode)
  const k = radius / au
  return [p[0] * k, p[1] * k, p[2] * k]
}

/** 行星显示半径。relative 保持行星之间的真实直径比例；readable 便于看清水星/冥王星。 */
export function planetVisualRadius(body: SolarBody, mode: SolarSizeMode): number {
  const ratio = body.radiusKm / 6371
  if (mode === 'relative') return Math.max(0.014, EARTH_RELATIVE_RADIUS * ratio)
  return READABLE_EARTH_RADIUS * Math.pow(ratio, 0.45)
}

export function bodyVisualRadius(body: SolarBody, mode: SolarSizeMode): number {
  if (body.kind === 'star') return SUN_VISUAL_RADIUS
  return planetVisualRadius(body, mode)
}

/** 太阳系星图的相机预设。相机位置以场景单位计，target 恒为太阳。 */
export function presetCamera(
  preset: SolarViewPreset,
  mode: SolarDistanceMode,
): { position: [number, number, number]; target: [number, number, number] } {
  const max = OUTER_DISPLAY_RADIUS[mode]
  if (preset === 'inner') {
    const scale = mode === 'real' ? 9.0 : 5.2
    return { position: [0, scale * 1.55, scale * 2.05], target: [0, 0, 0] }
  }
  if (preset === 'outer') {
    return {
      position: [0, max * 1.7, max * 2.25],
      target: [0, -max * 0.13, 0],
    }
  }
  if (preset === 'top') {
    return {
      position: [0.01, max * 3.6, max * 0.12],
      target: [0, 0, 0],
    }
  }
  return {
    position: [0, max * 1.9, max * 2.5],
    target: [0, -max * 0.15, 0],
  }
}

/** 靠近选中天体时的相机偏移。 */
export function focusCamera(
  body: SolarBody,
  position: [number, number, number],
  radius: number,
): { position: [number, number, number]; target: [number, number, number] } {
  const dist = Math.max(0.6, radius * 7.2)
  if (body.kind === 'star') {
    return { position: [0.3, 2.8, 4.2], target: [0, 0, 0] }
  }
  // 从行星轨道切线方向接近，避免太阳正好位于镜头背后把行星打成一弯黑月，
  // 同时保留约一半受光面，贴图细节与相位都可读。
  const radial = Math.hypot(position[0], position[2]) || 1
  const tangentX = -position[2] / radial
  const tangentZ = position[0] / radial
  return {
    position: [
      position[0] + tangentX * dist * 0.8 + (position[0] / radial) * dist * 0.08,
      position[1] + dist * 0.45,
      position[2] + tangentZ * dist * 0.8 + (position[2] / radial) * dist * 0.08,
    ],
    target: [position[0], position[1], position[2]],
  }
}
