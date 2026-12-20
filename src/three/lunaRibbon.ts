/**
 * 贴地带状网格（道路 / 标线 / 履带）工具 · 纯 three 数学（不依赖 React）
 * 阶段 AZ 总平面：环道与运矿公路从「半埋圆管」升级为真正贴地的带状三角网。
 *
 * 做法：沿折线（可闭环）每 ≤maxSeg 加密一个断面，断面横向按 cols 列采样
 * `heightAt(x,z)`（各自独立取高 → 横坡自动贴合），再按统一缠绕顺序三角化
 * （法线朝 +Y）。`wear: true` 时写顶点色：双车道轮迹磨耗 + 路缘浮尘提亮。
 */
import * as THREE from 'three'

export interface RibbonOptions {
  /** 半宽（m） */
  halfWidth: number
  /** 横向偏移（沿左法线为正，m；边线 / 中线用） */
  offset?: number
  /** 相对 heightAt 的抬高（m） */
  yOffset: number
  /** 是否闭环（末点自动连回起点） */
  closed?: boolean
  /** 沿折线加密的最大段长（m；默认 2，与地形网格 GRID=2 对齐） */
  maxSeg?: number
  /** 横向列数（默认 1；wear 时自动升到 ≥6 才能表现轮迹） */
  cols?: number
  /** 顶点色：双车道轮迹磨耗（路面用） */
  wear?: boolean
}

/** 折线加密（闭环时不含重复的终点；开放时保留终点） */
export function densifyPolyline(points: [number, number][], closed: boolean, maxSeg: number): [number, number][] {
  const out: [number, number][] = []
  const n = points.length
  if (n < 2) return out
  const segCount = closed ? n : n - 1
  for (let i = 0; i < segCount; i++) {
    const a = points[i]
    const b = points[(i + 1) % n]
    const len = Math.hypot(b[0] - a[0], b[1] - a[1])
    const k = Math.max(1, Math.ceil(len / maxSeg))
    for (let j = 0; j < k; j++) out.push([a[0] + ((b[0] - a[0]) * j) / k, a[1] + ((b[1] - a[1]) * j) / k])
  }
  if (!closed) out.push(points[n - 1])
  return out
}

/** 双车道轮迹磨耗系数（lateral 归一化到 [-1,1]：0 中线，±0.5 车道中心，±1 路缘） */
export function laneWearShade(lat: number): number {
  const al = Math.abs(lat)
  const rut = Math.exp(-Math.pow((al - 0.5) / 0.22, 2))
  const edge = Math.exp(-Math.pow((al - 1) / 0.12, 2))
  return 1 - 0.16 * rut + 0.1 * edge
}

export function buildRibbonGeometry(
  points: [number, number][],
  heightAt: (x: number, z: number) => number,
  opts: RibbonOptions,
): THREE.BufferGeometry {
  const { halfWidth, offset = 0, yOffset, closed = false, maxSeg = 2, wear = false } = opts
  const cols = Math.max(1, opts.cols ?? (wear ? 6 : 1))
  const pts = densifyPolyline(points, closed, maxSeg)
  const m = pts.length
  const rowVerts = cols + 1

  const positions = new Float32Array(m * rowVerts * 3)
  const uvs = new Float32Array(m * rowVerts * 2)
  const colors = wear ? new Float32Array(m * rowVerts * 3) : null

  let arc = 0
  for (let i = 0; i < m; i++) {
    const prev = closed ? pts[(i - 1 + m) % m] : pts[Math.max(0, i - 1)]
    const next = closed ? pts[(i + 1) % m] : pts[Math.min(m - 1, i + 1)]
    if (i > 0) arc += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])
    let tx = next[0] - prev[0]
    let tz = next[1] - prev[1]
    const tl = Math.hypot(tx, tz) || 1
    tx /= tl
    tz /= tl
    // 左法线（XZ 平面）：n = (-tz, tx)
    const nx = -tz
    const nz = tx
    for (let c = 0; c < rowVerts; c++) {
      const u = c / cols // 0 → 右侧（-n），1 → 左侧（+n）
      const lateral = offset - halfWidth + 2 * halfWidth * u
      const x = pts[i][0] + nx * lateral
      const z = pts[i][1] + nz * lateral
      const vi = i * rowVerts + c
      positions[vi * 3] = x
      positions[vi * 3 + 1] = heightAt(x, z) + yOffset
      positions[vi * 3 + 2] = z
      uvs[vi * 2] = u
      uvs[vi * 2 + 1] = arc / 4
      if (colors) {
        const shade = laneWearShade(lateral / halfWidth)
        colors[vi * 3] = shade
        colors[vi * 3 + 1] = shade
        colors[vi * 3 + 2] = shade
      }
    }
  }

  const rowCount = closed ? m : m - 1
  const indices: number[] = []
  for (let i = 0; i < rowCount; i++) {
    const j = (i + 1) % m
    for (let c = 0; c < cols; c++) {
      const a = i * rowVerts + c
      const b = i * rowVerts + c + 1
      const c2 = j * rowVerts + c
      const d = j * rowVerts + c + 1
      indices.push(a, b, d, a, d, c2)
    }
  }

  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2))
  if (colors) geo.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}