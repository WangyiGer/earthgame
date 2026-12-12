// 月面地形数学：确定性 value noise + 陨石坑。
// 纯函数模块，供 LunaTerrain（顶点位移/顶点色）与 FacilityMarkers（设施贴地）共用。

export const TERRAIN_SIZE = 220
export const TERRAIN_SEG = 220
/** 游戏网格 1 格对应的世界尺寸 */
export const GRID = 2
/** 游戏网格 gy=0 对应的世界 Z（把开局设施群摆到视野前方） */
export const GRID_Z_OFFSET = -6

export interface Crater {
  x: number
  z: number
  r: number
  d: number
}

/** 确定性整数 hash → 0~1 */
function hash(ix: number, iz: number): number {
  let h = (ix * 374761393 + iz * 668265263) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  h = h ^ (h >>> 16)
  return (h >>> 0) / 4294967295
}

const smooth = (t: number) => t * t * (3 - 2 * t)

function valueNoise(x: number, z: number): number {
  const ix = Math.floor(x)
  const iz = Math.floor(z)
  const fx = x - ix
  const fz = z - iz
  const a = hash(ix, iz)
  const b = hash(ix + 1, iz)
  const c = hash(ix, iz + 1)
  const d = hash(ix + 1, iz + 1)
  const u = smooth(fx)
  const v = smooth(fz)
  return a * (1 - u) * (1 - v) + b * u * (1 - v) + c * (1 - u) * v + d * u * v
}

/** 分形噪声 0~1 */
function fbm(x: number, z: number): number {
  return (
    valueNoise(x, z) * 0.62 +
    valueNoise(x * 2.3 + 17.1, z * 2.3 + 9.7) * 0.26 +
    valueNoise(x * 5.1 + 41.3, z * 5.1 + 23.9) * 0.12
  )
}

/** 固定种子陨石坑：开局建设区（|x|<28 且 |z+6|<22）保持平坦 */
function makeCraters(count = 78): Crater[] {
  const list: Crater[] = []
  const half = TERRAIN_SIZE / 2 - 12
  for (let i = 0; list.length < count && i < count * 6; i++) {
    const x = (hash(i, 11) - 0.5) * 2 * half
    const z = (hash(i, 23) - 0.5) * 2 * half
    if (Math.abs(x) < 28 && Math.abs(z - GRID_Z_OFFSET) < 22) continue
    const r = 2 + hash(i, 37) * 8
    list.push({ x, z, r, d: r * (0.1 + hash(i, 51) * 0.12) })
  }
  return list
}

export const CRATERS: Crater[] = makeCraters()

/** 月面海拔（世界 Y） */
export function heightAt(x: number, z: number): number {
  // 大尺度起伏 + 中频粗糙
  let h = (fbm(x * 0.012 + 3.7, z * 0.012 + 7.3) - 0.5) * 4.2
  h += (fbm(x * 0.055 + 31, z * 0.055 + 17) - 0.5) * 0.9

  // 陨石坑：高斯凹坑 + 坑缘隆起环
  for (const c of CRATERS) {
    const dx = x - c.x
    const dz = z - c.z
    const d2 = dx * dx + dz * dz
    const R = c.r
    if (d2 > (R * 1.7) * (R * 1.7)) continue
    const d = Math.sqrt(d2)
    const bowl = -c.d * Math.exp(-(d2 / (R * R)) * 2.6)
    const rim = c.d * 0.5 * Math.exp(-(((d - R * 1.04) / (R * 0.26)) ** 2))
    h += bowl + rim
  }
  return h
}

/** 月面顶点色：月尘灰 + 坑内变暗/坑缘发亮 + 极区冰盖 + 高频明暗 */
export function colorAt(x: number, z: number, h: number): [number, number, number] {
  // 月壤反照率只有 ~0.12：基色压到 0.42 上下，再由 albedo 贴图提供碎石颗粒。
  // 旧值 0.58 在 ACES + 2.2 强度的日光下会被顶成雪白，这是"月面像雪地"的根因。
  const grain = (fbm(x * 0.18 + 5, z * 0.18 + 9) - 0.5) * 26
  // 基色偏中性微冷：暖色日光（#fff2dd，强度 2.2）打在暖灰上会被 ACES 推成沙棕色，
  // 一眼看过去像湿地/沙丘而不是月壤。冷一点的底子压住这个偏色。
  let r = 112 + grain
  let g = 116 + grain
  let b = 120 + grain

  // 坑内/低洼偏暗
  const low = Math.max(0, -h)
  r -= low * 2.4
  g -= low * 2.4
  b -= low * 2.2

  // 极区永久冰盖（南北边缘渐变）
  const polar = Math.abs(z) / (TERRAIN_SIZE / 2)
  if (polar > 0.46) {
    const k = Math.min(1, (polar - 0.46) / 0.12)
    r = r * (1 - k) + 176 * k
    g = g * (1 - k) + 190 * k
    b = b * (1 - k) + 202 * k
  }
  return [r / 255, g / 255, b / 255]
}

/** 游戏网格坐标 → 世界 XZ */
export function gridToWorld(gx: number, gy: number): [number, number] {
  return [gx * GRID, gy * GRID + GRID_Z_OFFSET]
}

/** 世界 XZ → 游戏网格坐标 */
export function worldToGrid(x: number, z: number): { gx: number; gy: number } {
  return { gx: Math.round(x / GRID), gy: Math.round((z - GRID_Z_OFFSET) / GRID) }
}

/** 原始基岩高度（不含任何人工垫层）：用于判断玩家是否已钻进地下 */
export function baseHeightAt(x: number, z: number): number {
  return heightAt(x, z)
}

/** 可行走地面高度：基地周边若铺了垫层，以垫层为准；此处暂无垫层，等同 heightAt */
export function walkGroundLuna(x: number, z: number): number {
  return heightAt(x, z)
}

/**
 * 玩家贴地高度（M2 契约 / §265）
 * 内圈用精细地形；越过地形边界后 60 单位内平滑过渡到外圈月面的低频起伏，
 * 避免玩家走到边缘撞上"空气墙"，同时不会因为坑表函数在外圈继续采样而出现尖刺。
 */
export function playerGroundLuna(x: number, z: number): number {
  const half = TERRAIN_SIZE / 2 - 4
  const out = Math.max(Math.abs(x) - half, Math.abs(z) - half)
  if (out <= 0) return heightAt(x, z)
  const t = Math.min(1, out / 60)
  const far = (fbm(x * 0.008 + 3.7, z * 0.008 + 7.3) - 0.5) * 5.9
  return heightAt(x, z) * (1 - t) + far * t
}
