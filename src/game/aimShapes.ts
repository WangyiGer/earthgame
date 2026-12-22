/**
 * 准星命中检测（纯函数，无 DOM / React / three）
 * ==================================================================
 * 两类目标共用同一套「射线 + 交互距离」判定：
 *   · 设施模型：在 three 层用真实网格 raycast（精确到三角面），由 AimInfoProbe 调用；
 *   · 静态建筑：直接用布局包围体（OBB / 竖直圆柱）做解析求交，零场景图开销。
 *
 * 这里只放数学与数据结构，保证可单测、且不与渲染层耦合。
 */

export interface AimRay {
  ox: number
  oy: number
  oz: number
  /** 方向需已归一化 */
  dx: number
  dy: number
  dz: number
}

export interface AimShape {
  id: string
  kind: 'box' | 'cylinder'
  /** 底面中心（世界/场景坐标） */
  x: number
  z: number
  /** 绕 Y 轴旋转（弧度），仅 box 使用 */
  yaw: number
  /** box：半宽 / 半深 */
  halfW?: number
  halfD?: number
  /** cylinder：半径 */
  radius?: number
  y0: number
  y1: number
}

/** 准星面板当前指向的目标 */
export type AimTarget =
  | { kind: 'facility'; uid: string }
  | { kind: 'static'; id: string }
  /** 挂了 interactLabel 的静态模型（登月火箭、G9、货运底盘…）；信息查 interactCatalog */
  | { kind: 'interact'; label: string }

/** 默认交互距离（米）：准星命中点在此距离内才显示信息 */
export const AIM_INFO_RANGE = 30
/** 大型建筑的交互距离上限（按包围半径放大后封顶） */
export const AIM_INFO_MAX_RANGE = 90

/** 交互距离 = max(默认距离, 包围半径 × 2.5)，并封顶；半径未知时用默认距离 */
export function aimRangeFor(radius: number | null | undefined): number {
  if (!radius || !Number.isFinite(radius) || radius <= 0) return AIM_INFO_RANGE
  return Math.min(AIM_INFO_MAX_RANGE, Math.max(AIM_INFO_RANGE, radius * 2.5))
}

const EPS = 1e-9

/** 射线与轴对齐盒（已转到局部系）求交，返回最近进入距离；未命中返回 null */
function rayBox(
  ray: AimRay,
  minX: number,
  maxX: number,
  minY: number,
  maxY: number,
  minZ: number,
  maxZ: number,
): number | null {
  let tMin = 0
  let tMax = Number.POSITIVE_INFINITY
  const axes: [number, number, number, number][] = [
    [ray.ox, ray.dx, minX, maxX],
    [ray.oy, ray.dy, minY, maxY],
    [ray.oz, ray.dz, minZ, maxZ],
  ]
  for (const [o, d, lo, hi] of axes) {
    if (Math.abs(d) < EPS) {
      if (o < lo || o > hi) return null
      continue
    }
    let t1 = (lo - o) / d
    let t2 = (hi - o) / d
    if (t1 > t2) {
      const tmp = t1
      t1 = t2
      t2 = tmp
    }
    tMin = Math.max(tMin, t1)
    tMax = Math.min(tMax, t2)
    if (tMin > tMax) return null
  }
  return tMin
}

/**
 * 射线与静态建筑包围体求交，返回命中距离 t（≥0）；未命中返回 null。
 * box 按 yaw 转到局部系再求交；cylinder 覆盖侧面与上下盖。
 */
export function rayHitShape(ray: AimRay, s: AimShape): number | null {
  if (s.kind === 'box') {
    const halfW = s.halfW ?? 0
    const halfD = s.halfD ?? 0
    if (halfW <= 0 || halfD <= 0) return null
    // 世界 → 局部（绕 Y 轴逆旋转 yaw）
    const cos = Math.cos(s.yaw)
    const sin = Math.sin(s.yaw)
    const rx = ray.ox - s.x
    const rz = ray.oz - s.z
    const local: AimRay = {
      ox: rx * cos - rz * sin,
      oy: ray.oy,
      oz: rx * sin + rz * cos,
      dx: ray.dx * cos - ray.dz * sin,
      dy: ray.dy,
      dz: ray.dx * sin + ray.dz * cos,
    }
    return rayBox(local, -halfW, halfW, s.y0, s.y1, -halfD, halfD)
  }

  const r = s.radius ?? 0
  if (r <= 0) return null
  const rx = ray.ox - s.x
  const rz = ray.oz - s.z
  const a = ray.dx * ray.dx + ray.dz * ray.dz
  let best: number | null = null

  // 侧面
  if (a > EPS) {
    const b = 2 * (rx * ray.dx + rz * ray.dz)
    const c = rx * rx + rz * rz - r * r
    const disc = b * b - 4 * a * c
    if (disc >= 0) {
      const sq = Math.sqrt(disc)
      const t = (-b - sq) / (2 * a)
      if (t >= 0) {
        const y = ray.oy + ray.dy * t
        if (y >= s.y0 && y <= s.y1) best = t
      }
    }
  }
  // 上下盖（相机在柱体正上方/正下方俯视时侧面求交会漏）
  if (Math.abs(ray.dy) > EPS) {
    for (const plane of [s.y1, s.y0]) {
      const t = (plane - ray.oy) / ray.dy
      if (t < 0 || (best !== null && t >= best)) continue
      const px = rx + ray.dx * t
      const pz = rz + ray.dz * t
      if (px * px + pz * pz <= r * r) best = t
    }
  }
  return best
}

export interface ShapeHit {
  id: string
  t: number
}

/** 在一组形状里取最近命中；距离超过各自交互距离的形状视为未命中 */
export function pickShape(ray: AimRay, shapes: readonly AimShape[]): ShapeHit | null {
  let best: ShapeHit | null = null
  for (const s of shapes) {
    const t = rayHitShape(ray, s)
    if (t === null) continue
    const radius = s.kind === 'cylinder' ? (s.radius ?? 0) : Math.hypot(s.halfW ?? 0, s.halfD ?? 0)
    if (t > aimRangeFor(radius)) continue
    if (!best || t < best.t) best = { id: s.id, t }
  }
  return best
}

/** 两个目标是否相同（面板只在目标变化时改写 store） */
export function sameAimTarget(a: AimTarget | null, b: AimTarget | null): boolean {
  if (a === b) return true
  if (!a || !b) return false
  if (a.kind !== b.kind) return false
  switch (a.kind) {
    case 'facility':
      return a.uid === (b as { uid: string }).uid
    case 'static':
      return a.id === (b as { id: string }).id
    case 'interact':
      return a.label === (b as { label: string }).label
  }
}
