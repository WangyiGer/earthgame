/**
 * LunaFarTerrain —— 细地形之外的连续外圈月面（方形边界 → 圆形远缘的过渡环）
 * =================================================================
 * §BH 重写。旧版（极坐标圆环 + 十六进制暗色顶点色 + 无贴图）在 720 m–2.3 km 的
 * COCKPIT 滑行窗里暴露出四个问题（screenshots/bh-probe-2、bh-far-1 实测）：
 *  1) 顶点色 #6d6a63 经 THREE.Color 的 sRGB→线性解码后只有 0.15，标准材质再 ÷π 受光，
 *     整片外圈比细地形暗约 4 倍 → 窗外是一团深棕；
 *  2) 内边是半径 107 的圆，与 220×220 方形细地形（对角 155.6）四角重叠 → 共面 z-fight，
 *     接缝处一圈锯齿斑块（bh-far-1/a-far-red.jpg 里细地形上的红斑就是它）；
 *  3) 26 环 × 120 段太粗，远天际线是折线"黑山"；
 *  4) 没有贴图 → 细地形边缘（110 单位外就进入外圈）颗粒细节直接断层。
 *
 * 现在：
 *  - 内边 = 贴着方形细地形边界内缩 0.5 单位的闭环：r(θ) = HALF / max(|cosθ|, |sinθ|)，
 *    高度取 heightAt（与细地形顶点同源）再沉 0.3 单位藏到细地形下面 → 无裂缝、无 z-fight；
 *  - 环半径从方形边界按 t^1.8 过渡到半径 2400 的圆（近密远疏，46 环 × 160 段）；
 *  - 贴图复用 micro 母壤图 lunarMicroMaps(160)，world UV 归一化到 ±1100 → 13.75 单位/铺，
 *    与细地形 220/16 完全同周期，跨接缝颗粒尺度一致；粗糙度图同源；
 *  - 顶点色只做围绕 1.0 的低频明暗调制（0.85–1.08，由 colorAt 亮度推得），不再当绝对反照率乘；
 *  - 外圈中远场（r > CRATER_FADE_END）再叠一层确定性陨石坑场（碗 + 坑缘隆起 + 坑内暗/坑缘亮的
 *    顶点色）——从 1–2 km 高空俯视时月面才有"环形山"可读，而不是一片灰板（bh-probe-3 实测）。
 *    坑场只在 r ≥ 120 之外渐入：细地形边缘 0.5 单位重叠带与 EVA 活动半径（软弹簧 6 单位）完全不受影响。
 *  - 高度：内圈 heightAt−0.3；其余 playerGroundLuna + 坑场起伏 —— 行走贴地仍以 playerGroundLuna 为准。
 */
import { useMemo } from 'react'
import * as THREE from 'three'
import { TERRAIN_SIZE, colorAt, heightAt, playerGroundLuna } from './terrainMath'
import { lunarMicroMaps } from './rocket/rocketTextures'

const HALF = TERRAIN_SIZE / 2 - 0.5
const OUTER = 2400
const RINGS = 88
const SEGS = 192
/** 外圈贴图 uv 归一化半宽：2200 / 160 = 13.75 单位/铺 = 细地形 220 / 16 */
const UV_HALF = 1100
/** 陨石坑场：只在 r ≥ 120 外渐入（不碰细地形接缝与 EVA 活动半径） */
const CRATER_FADE_START = 120
const CRATER_FADE_END = 170
const CRATER_SEED = 0x5eed1a

interface Crater {
  x: number
  z: number
  r: number
  d: number
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/**
 * 确定性陨石坑场（三层，允许互相叠压——真实月面就是坑摞坑）：
 *  · 近场 420 个（站心 130–700 单位、半径 8–38）：COCKPIT 窗里真正可见的环带（110–400 单位）
 *    只占近场圆盘 ~2% 的面积，坑少/坑小都填不满这个楔形视野（bh-probe-5/6 实测）；
 *  · 中场 150 个（站心 300–1200、半径 20–80）：给中距离过渡；
 *  · 远场 46 个（站心 420–2000、半径 26–140）：给地平线一带的大尺度地形。
 */
function buildCraters(): Crater[] {
  const rnd = mulberry32(CRATER_SEED)
  const list: Crater[] = []
  const push = (count: number, d0: number, dSpan: number, dPow: number, r0: number, rSpan: number, rPow: number) => {
    for (let i = 0; i < count; i++) {
      const ang = rnd() * Math.PI * 2
      const dist = d0 + dSpan * Math.pow(rnd(), dPow)
      const r = r0 + rSpan * Math.pow(rnd(), rPow)
      const d = r * (0.15 + 0.07 * rnd())
      list.push({ x: Math.cos(ang) * dist, z: Math.sin(ang) * dist, r, d })
    }
  }
  push(420, 130, 570, 0.8, 8, 30, 1.8)
  push(120, 320, 900, 1.2, 18, 46, 2.0)
  push(46, 420, 1580, 1.3, 26, 114, 2.1)
  return list
}

/** 陨石坑对高度/明暗的贡献：h 为高度增量（单位），shade 为顶点色尺度（1.0 附近） */
function craterAt(x: number, z: number, craters: Crater[]): { h: number; shade: number } {
  let h = 0
  let shade = 1
  for (const c of craters) {
    const dx = x - c.x
    const dz = z - c.z
    const reach = c.r * 1.9
    if (Math.abs(dx) > reach || Math.abs(dz) > reach) continue
    const d2 = dx * dx + dz * dz
    if (d2 > reach * reach) continue
    const d = Math.sqrt(d2)
    const bowl = Math.exp(-(d2 / (c.r * c.r)) * 2.6)
    const rim = Math.exp(-(((d - c.r * 1.03) / (c.r * 0.27)) ** 2))
    h += -c.d * bowl + c.d * 0.34 * rim
    // 坑内偏暗（阴影/月壤更暗）、坑缘偏亮（新鲜溅射物）；叠压处限幅，避免黑斑/过曝
    shade -= 0.11 * bowl
    shade += 0.085 * rim
  }
  return { h, shade: Math.min(1.16, Math.max(0.78, shade)) }
}

/**
 * 细节法线贴图（§BH）：256 单位一铺的 512² 程序化陨石坑法线图。
 * 外圈几何在 110–400 单位环带的顶点间距 6–15 单位，半径 < 30 单位的坑在几何上根本立不住
 * （bh-probe-6/7 实测只剩模糊色斑）；改用切线空间法线图来"画"出环形山的明暗朝向，
 * 与顶点级的碗/缘起伏（大坑）叠加。可平铺：所有坑按 3×3 环绕复制绘制。
 */
const DETAIL_SIZE = 512
const DETAIL_TILE_UNITS = 384
function makeCraterNormalTexture(): THREE.Texture | null {
  if (typeof document === 'undefined') return null
  const N = DETAIL_SIZE
  const h = new Float32Array(N * N)
  const rnd = mulberry32(0x9e3779b1)
  const count = 96
  for (let i = 0; i < count; i++) {
    const R = 12 + 86 * Math.pow(rnd(), 2.3) // px（384 单位 / 512 px → 半径 9–73 单位）
    const D = R * (0.16 + 0.08 * rnd())
    const cx = rnd() * N
    const cy = rnd() * N
    const reach = Math.ceil(R * 1.9)
    for (let oy = -1; oy <= 1; oy++) {
      for (let ox = -1; ox <= 1; ox++) {
        const bx = Math.round(cx + ox * N)
        const by = Math.round(cy + oy * N)
        if (bx < -reach || bx > N + reach || by < -reach || by > N + reach) continue
        const x0 = Math.max(0, bx - reach)
        const x1 = Math.min(N - 1, bx + reach)
        const y0 = Math.max(0, by - reach)
        const y1 = Math.min(N - 1, by + reach)
        for (let y = y0; y <= y1; y++) {
          const dy = y - by
          const row = y * N
          for (let x = x0; x <= x1; x++) {
            const dx = x - bx
            const d2 = dx * dx + dy * dy
            if (d2 > reach * reach) continue
            const d = Math.sqrt(d2)
            const bowl = Math.exp(-(d2 / (R * R)) * 2.6)
            const rim = Math.exp(-(((d - R * 1.03) / (R * 0.27)) ** 2))
            h[row + x] += -D * bowl + D * 0.34 * rim
          }
        }
      }
    }
  }
  const canvas = document.createElement('canvas')
  canvas.width = N
  canvas.height = N
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  const img = ctx.createImageData(N, N)
  const data = img.data
  const strength = 1.05 // 斜率略放大：远看成片时环形山阴影更立得住
  for (let y = 0; y < N; y++) {
    const yp = (y + N - 1) % N
    const yn = (y + 1) % N
    for (let x = 0; x < N; x++) {
      const xp = (x + N - 1) % N
      const xn = (x + 1) % N
      const nx = -((h[y * N + xn] - h[y * N + xp]) * 0.5) * strength
      const ny = -((h[yn * N + x] - h[yp * N + x]) * 0.5) * strength
      const inv = 1 / Math.sqrt(nx * nx + ny * ny + 1)
      const o = (y * N + x) * 4
      data[o] = Math.round((nx * inv * 0.5 + 0.5) * 255)
      data[o + 1] = Math.round((ny * inv * 0.5 + 0.5) * 255)
      data[o + 2] = Math.round((inv * 0.5 + 0.5) * 255)
      data[o + 3] = 255
    }
  }
  ctx.putImageData(img, 0, 0)
  const tex = new THREE.CanvasTexture(canvas)
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.colorSpace = THREE.NoColorSpace
  tex.anisotropy = 4
  // 几何 uv 以 ±UV_HALF 归一化 → repeat = 2200 / 256 让一铺正好是 256 单位
  tex.repeat.set((UV_HALF * 2) / DETAIL_TILE_UNITS, (UV_HALF * 2) / DETAIL_TILE_UNITS)
  tex.needsUpdate = true
  return tex
}

export default function LunaFarTerrain() {
  const micro = useMemo(() => lunarMicroMaps(160), [])
  const craters = useMemo(() => buildCraters(), [])
  const craterNormal = useMemo(() => makeCraterNormalTexture(), [])
  const normalScale = useMemo(() => new THREE.Vector2(0.9, 0.9), [])

  const geometry = useMemo(() => {
    const positions: number[] = []
    const colors: number[] = []
    const uvs: number[] = []
    const indices: number[] = []

    for (let r = 0; r <= RINGS; r++) {
      const t = r / RINGS
      const f = Math.pow(t, 1.9)
      for (let s = 0; s < SEGS; s++) {
        const a = (s / SEGS) * Math.PI * 2
        const ca = Math.cos(a)
        const sa = Math.sin(a)
        // 方形边界沿该方向的半径：rSq(θ) = HALF / max(|cosθ|, |sinθ|)
        const rSq = HALF / Math.max(Math.abs(ca), Math.abs(sa))
        const radius = rSq + (OUTER - rSq) * f
        const x = ca * radius
        const z = sa * radius
        let y = r === 0 ? heightAt(x, z) - 0.3 : playerGroundLuna(x, z)
        // 陨石坑场（r ≥ 120 渐入 → 边缘与 EVA 活动区不受影响）
        const fade = THREE.MathUtils.smoothstep(radius, CRATER_FADE_START, CRATER_FADE_END)
        let cShade = 1
        if (fade > 0) {
          const cr = craterAt(x, z, craters)
          y += cr.h * fade
          cShade = 1 + (cr.shade - 1) * fade
        }
        positions.push(x, y, z)
        uvs.push((x + UV_HALF) / (UV_HALF * 2), (z + UV_HALF) / (UV_HALF * 2))
        // 低频明暗调制：细地形材质不吃顶点色（无 vertexColors），外圈也只做 ±10% 的大尺度起伏。
        // 基准 1.02：法线图把平均受光压低 ~20%（bh-probe-8 实测外圈 29–64 vs 细地形 58–112），
        // 先把反照率抬回去，再让环形山阴影自己压出层次
        const [cr, cg, cb] = colorAt(x, z, y)
        const lum = cr * 0.3 + cg * 0.59 + cb * 0.11 // 基准约 0.44
        const k = Math.min(1.22, Math.max(0.92, 1.02 + (lum - 0.36) * 0.85)) * cShade
        colors.push(k, k, k)
      }
    }

    for (let r = 0; r < RINGS; r++) {
      for (let s = 0; s < SEGS; s++) {
        const a = r * SEGS + s
        const b = r * SEGS + ((s + 1) % SEGS)
        const cc = (r + 1) * SEGS + s
        const d = (r + 1) * SEGS + ((s + 1) % SEGS)
        // §BH：绕序修正 —— 旧序 (a, cc, b)/(b, cc, d) 叉积全朝 −Y，法线朝下被背面剔除
        indices.push(a, b, cc, b, d, cc)
      }
    }

    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
    geo.setIndex(indices)
    geo.computeVertexNormals()
    geo.computeBoundingSphere()
    return geo
  }, [craters])

  return (
    <mesh geometry={geometry} receiveShadow raycast={() => null} frustumCulled>
      <meshStandardMaterial
        map={micro.map}
        normalMap={craterNormal ?? micro.normalMap}
        normalScale={normalScale}
        roughnessMap={micro.roughnessMap}
        roughness={1}
        metalness={0}
        vertexColors
      />
    </mesh>
  )
}