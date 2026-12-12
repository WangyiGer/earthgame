/**
 * digTerrain —— SDF 试验块的运行时查询层（行走 / 碰撞 / 天花板）
 * =================================================================
 * 原文件丢失，本版按 FirstPersonController 的调用契约重建：
 *   - digBodyBlockedAt(x, z, footY, moveX?, moveZ?)  地下实体挡人
 *   - digCeilingLimitY(x, z, probeY)                 隧道顶限制跳跃高度
 *   - setWalkProbeY(y | null)                        每帧武装"当前视高"探针
 *
 * 三个函数都只在试验块矩形内生效，块外一律返回"无 SDF"（null / false），
 * 保证地表行走仍由 heightAt + 设施碰撞负责，不被 1/3 m 体素误判成墙。
 */
import {
  DIG_ORIGIN_X,
  DIG_ORIGIN_Z,
  DIG_SITE,
  DIG_SITE_BOUNDS,
  DIG_VOXEL,
  type DigChunk,
} from './digSite'

/** 站立人体的采样高度（相对脚底，米） */
const BODY_SAMPLES = [0.35, 0.95, 1.5]
/** 侧向探针半径（米），防止贴着隧道壁滑进去 */
const BODY_RADIUS = 0.24
/** sdf 小于该值即视为实体（负为实、正为空） */
const SOLID_EPS = 0.02

interface Runtime {
  chunk: DigChunk | null
  baseY: number
  /** 每列顶面高度（chunk 局部体素 y），长度 res² */
  heights: Float32Array | null
  res: number
}

const rt: Runtime = { chunk: null, baseY: 0, heights: null, res: DIG_SITE.resolution }

let walkProbeY: number | null = null

/** DestructibleChunk 挂载后登记；卸载时注销 */
export function registerDigChunk(chunk: DigChunk, meta: { baseY: number; heights: Float32Array }): void {
  rt.chunk = chunk
  rt.baseY = meta.baseY
  rt.heights = meta.heights
  rt.res = DIG_SITE.resolution
}

export function unregisterDigChunk(): void {
  rt.chunk = null
  rt.heights = null
  walkProbeY = null
}

/** 挖穿后刷新逐列顶面高度（chunk 局部体素 y，与 Rust mesh() 的 heights 同口径） */
export function setDigHeightsLocal(localHeights: Float32Array): void {
  if (!rt.chunk) return
  rt.heights = localHeights
}

export function hasDigChunk(): boolean {
  return rt.chunk !== null
}

export function digBaseY(): number {
  return rt.baseY
}

/** 每帧由 FirstPersonController 写入的"上一帧视高"，null 表示回到地表口径 */
export function setWalkProbeY(y: number | null): void {
  walkProbeY = y
}

export function insideDigSite(x: number, z: number): boolean {
  const b = DIG_SITE_BOUNDS
  return x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1
}

/** 世界坐标 → 局部体素坐标 */
function toLocalX(x: number): number {
  return (x - DIG_ORIGIN_X) / DIG_VOXEL
}
function toLocalZ(z: number): number {
  return (z - DIG_ORIGIN_Z) / DIG_VOXEL
}
function toLocalY(y: number): number {
  return (y - rt.baseY) / DIG_VOXEL
}

/** 世界坐标采样；块外或未就绪返回 null（= 空气，不参与判定） */
export function digSdfAtWorld(x: number, y: number, z: number): number | null {
  const chunk = rt.chunk
  if (!chunk || !insideDigSite(x, z)) return null
  const ly = toLocalY(y)
  if (ly < 0 || ly > chunk.height) return null
  return chunk.sdfAt(toLocalX(x), ly, toLocalZ(z))
}

/** 某列顶面世界高度（无网格数据时返回 null） */
export function digColumnTop(x: number, z: number): number | null {
  const heights = rt.heights
  if (!rt.chunk || !heights) return null
  if (!insideDigSite(x, z)) return null
  const ix = Math.round(toLocalX(x))
  const iz = Math.round(toLocalZ(z))
  const res = rt.res
  if (ix < 0 || ix >= res || iz < 0 || iz >= res) return null
  return rt.baseY + heights[iz * res + ix] * DIG_VOXEL
}

/**
 * 行走落地高度。
 * - 站在地表：直接取该列顶面（含挖出的坑）
 * - 视高已经在顶面以下（进了隧道/洞）：从视高向下找第一块实体，返回其表面
 */
export function digGroundY(x: number, z: number): number | null {
  const top = digColumnTop(x, z)
  if (top === null) return null
  if (walkProbeY === null) return top
  if (walkProbeY >= top - 0.05) return top

  const probe = walkProbeY
  // 视高本身埋在实体里（掉进地形）：先向上顶出实体，再返回顶出点
  const here = digSdfAtWorld(x, probe, z)
  if (here !== null && here < 0) {
    for (let y = probe; y <= top + 3; y += 0.15) {
      const s = digSdfAtWorld(x, y, z)
      if (s !== null && s >= 0) return y
    }
    return top
  }
  // 正常情况：向下找实体表面
  for (let y = probe; y >= rt.baseY; y -= 0.2) {
    const s = digSdfAtWorld(x, y, z)
    if (s === null) break
    if (s < SOLID_EPS) return y
  }
  return top
}

/**
 * 地下实体是否挡人。
 * footY 为脚底世界高度；moveX / moveZ 是本次位移增量（非零时按落点再测一次）。
 */
export function digBodyBlockedAt(
  x: number,
  z: number,
  footY: number,
  moveX = 0,
  moveZ = 0,
): boolean {
  const chunk = rt.chunk
  if (!chunk) return false
  const hits = (px: number, pz: number): boolean => {
    if (!insideDigSite(px, pz)) return false
    for (const dy of BODY_SAMPLES) {
      const s = digSdfAtWorld(px, footY + dy, pz)
      if (s !== null && s < SOLID_EPS) return true
      // 侧向四点：只测躯干中段，避免脚踝被碎石卡住
      if (dy === BODY_SAMPLES[1]) {
        for (let k = 0; k < 4; k++) {
          const a = (k * Math.PI) / 2
          const sx = digSdfAtWorld(px + Math.cos(a) * BODY_RADIUS, footY + dy, pz + Math.sin(a) * BODY_RADIUS)
          if (sx !== null && sx < SOLID_EPS) return true
        }
      }
    }
    return false
  }
  if (hits(x, z)) return true
  if ((moveX !== 0 || moveZ !== 0) && hits(x + moveX, z + moveZ)) return true
  return false
}

/**
 * 隧道天花板限制：跳跃时眼高不能顶穿岩顶。
 * 返回允许的最高世界 y；null 表示头顶无岩层（地表跳跃不受影响）。
 */
export function digCeilingLimitY(x: number, z: number, probeY: number): number | null {
  const chunk = rt.chunk
  if (!chunk) return null
  if (!insideDigSite(x, z)) return null
  const top = digColumnTop(x, z)
  if (top === null) return null
  // 只有已经处在顶面以下（即身处洞内）才找天花板
  if (probeY >= top - 0.08) return null
  const from = probeY
  const to = Math.min(probeY + 3.2, rt.baseY + chunk.height * DIG_VOXEL)
  for (let y = from; y <= to; y += 0.1) {
    const s = digSdfAtWorld(x, y, z)
    if (s === null) break
    if (s < SOLID_EPS) return Math.max(from, y - 0.12)
  }
  return null
}

/** 调试快照：无头验收脚本读这个，不要再自己猜坐标 */
export const digDebug = {
  get ready() {
    return rt.chunk !== null
  },
  get baseY() {
    return rt.baseY
  },
  get topAtCenter() {
    return digColumnTop(DIG_SITE.centerX, DIG_SITE.centerZ)
  },
  get groundAtCenter() {
    return digGroundY(DIG_SITE.centerX, DIG_SITE.centerZ)
  },
  sdf: (x: number, y: number, z: number) => digSdfAtWorld(x, y, z),
}
