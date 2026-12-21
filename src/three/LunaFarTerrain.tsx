/**
 * LunaFarTerrain —— 细地形之外的连续外圈月面（方形边界 → 圆形远缘的过渡环）
 * =================================================================
 * §BH 重写要点（保留）：
 *  - 内边 = 贴着方形细地形边界内缩 0.5 单位的闭环：r(θ) = HALF / max(|cosθ|, |sinθ|)，
 *    高度取 heightAt（与细地形顶点同源）再沉 0.3 单位藏到细地形下面 → 无裂缝、无 z-fight；
 *  - 环半径从方形边界按 t^2.4 过渡到半径 2400 的圆（近密远疏）；
 *  - 贴图复用 micro 母壤图 lunarMicroMaps(160)，world UV 归一化到 ±1100 → 13.75 单位/铺，
 *    与细地形 220/16 完全同周期，跨接缝颗粒尺度一致；粗糙度图同源；
 *  - 顶点色只做围绕 1.0 的低频明暗调制，不再当绝对反照率乘；
 *  - 外圈中远场（r > CRATER_FADE_END）叠一层确定性陨石坑场（碗 + 坑缘隆起 + 坑内暗/坑缘亮）；
 *    坑场只在 r ≥ 120 之外渐入：细地形边缘重叠带与 EVA 活动半径完全不受影响。
 *  - 高度：内圈 heightAt−0.3；其余 playerGroundLuna + 坑场起伏 —— 行走贴地仍以 playerGroundLuna 为准。
 *
 * §BN 细节层重做（座舱窗外 12 s 滑行段整片柔焦灰斑 → 可读的环形山）：
 *  §BH 的细节法线是 512² CanvasTexture：96 个坑、半径 9–73 单位、深度只有 (0.16–0.24)R、
 *  坑缘高斯 σ=0.27R → 斜率约 0.1（≈6°）；在 39° 太阳角下 N·L 变化 < 10%，等于没画。
 *  且外圈几何在 110–400 单位环带的顶点间距 5–12 单位，半径 < 30 单位的坑立不住 →
 *  屏幕上只剩顶点色插值出来的大块柔焦灰斑。现在：
 *  1) 细节图换成 1024² RGBA DataTexture（384 单位一铺 → 0.375 单位/px，各向异性 16）：
 *     · RGB = 切线空间法线：80 个主坑（半径 2–45 单位，碗 (1−u²)² + 尖缘 smoothstep +
 *       大坑中央峰）+ 420 个小坑（半径 0.75–3.55 单位）+ 两级起伏 + 月壤颗粒抖动；
 *       坑缘（0.30D，支撑宽 0.32R）与碗壁斜率 0.35–0.45 → 阳光下的明暗朝向真正立得住；
 *     · A = 反照率/遮蔽（0.5 = 中性，片元里 ×2 还原）：坑内压暗（−0.17）、坑缘溅射物提亮
 *       （+0.24，小坑新鲜度 0.45–0.8 随机参差避免"气泡膜"）、新鲜大坑的辐射亮纹（直线光栅化
 *       + 抛物线截面）、低频月壤斑驳与颗粒白噪；
 *       全图减去均值 → mip 平均恰为中性 1.0，远看不偏色；
 *  2) 片元里用 onBeforeCompile 在 map_fragment 之后乘 `texture2D(normalMap, vNormalMapUv).a * 2.0`
 *     （复用现成 normalMap 采样器与 uv，不新增 uniform / 贴图单元；自带 customProgramCacheKey）；
 *  3) 环带几何加密：88 环 × 192 段（幂 1.9）→ 112 环 × 224 段（幂 2.4），
 *     110–400 单位环带的径向密度约 1.7×，中等坑（8–38 单位）不再只由 2–4 个顶点撑着；
 *  4) 顶点色坑影略加强（碗 −0.13 / 缘 +0.10，限幅 0.76–1.18），与贴图细节叠成多尺度层次。
 */
import { useMemo } from 'react'
import * as THREE from 'three'
import { TERRAIN_SIZE, colorAt, heightAt, playerGroundLuna } from './terrainMath'
import { lunarMicroMaps } from './rocket/rocketTextures'

const HALF = TERRAIN_SIZE / 2 - 0.5
const OUTER = 2400
const RINGS = 112
const SEGS = 224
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
 *  · 中场 120 个（站心 320–1220、半径 18–64）：给中距离过渡；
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
    shade -= 0.13 * bowl
    shade += 0.10 * rim
  }
  return { h, shade: Math.min(1.18, Math.max(0.76, shade)) }
}

/* ────────────────────────── §BN 细节图（1024² RGBA DataTexture） ────────────────────────── */

const DETAIL_SIZE = 1024
const DETAIL_TILE_UNITS = 384
const DETAIL_PX_PER_UNIT = DETAIL_SIZE / DETAIL_TILE_UNITS
/** 坑缘 smoothstep 支撑到 u = 1 + RIM_W(0.34)，取 1.38 截断 */
const DETAIL_REACH = 1.38
const DETAIL_RIM_W = 0.32
const DETAIL_PEAK_W = 0.2
/** 坑缘提亮 / 坑内压暗（反照率通道，×2 后为亮度倍率） */
const DETAIL_ALB_RIM = 0.24
const DETAIL_ALB_BOWL = 0.17
/** 写进法线斜率的放大倍数（再乘 normalScale） */
const DETAIL_SLOPE_GAIN = 1.15

function hash2(ix: number, iy: number): number {
  let h = (ix * 374761393 + iy * 668265263) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  h = h ^ (h >>> 16)
  return (h >>> 0) / 4294967295
}

interface DetailCrater {
  cx: number
  cy: number
  /** 像素半径 */
  R: number
  /** 深度（单位） */
  D: number
  /** 中央峰幅度系数（×D）；0 = 无 */
  peak: number
  /** 反照率对比系数：1 = 主坑，0.8 = 小坑 */
  fresh: number
}

/**
 * §CH 模块级缓存：1024² 细节图（噪声 + 500 坑光栅化 + 辐射纹 + Sobel 法线）整块重算
 * 约 0.5s（dev CPU profile：makeCraterDetailTexture self 503ms）。像素数据只依赖固定种子，
 * 与组件实例无关；卸载只 dispose GPU 侧贴图对象，这块 Uint8Array 可跨挂载复用。
 */
let detailDataCache: Uint8Array | null = null

function buildCraterDetailData(): Uint8Array {
  const N = DETAIL_SIZE
  const px = DETAIL_PX_PER_UNIT
  const rnd = mulberry32(0x51c2a7)
  const hgt = new Float32Array(N * N)
  const alb = new Float32Array(N * N)

  // 1) 起伏噪声 + 月壤斑驳：两张周期 value-noise 粗网格（64 / 256 格）双线性上采样 + 颗粒白噪
  const fillGrid = (cells: number, off: number): Float32Array => {
    const g = new Float32Array(cells * cells)
    for (let j = 0; j < cells; j++) for (let i = 0; i < cells; i++) g[j * cells + i] = hash2(i + off, j - off)
    return g
  }
  const sampleGrid = (g: Float32Array, cells: number, x: number, y: number): number => {
    const fx = (x * cells) / N
    const fy = (y * cells) / N
    const ix = Math.floor(fx)
    const iy = Math.floor(fy)
    const tx = fx - ix
    const ty = fy - iy
    const u = tx * tx * (3 - 2 * tx)
    const v = ty * ty * (3 - 2 * ty)
    const x0 = ((ix % cells) + cells) % cells
    const y0 = ((iy % cells) + cells) % cells
    const x1 = (x0 + 1) % cells
    const y1 = (y0 + 1) % cells
    const a = g[y0 * cells + x0]
    const b = g[y0 * cells + x1]
    const c = g[y1 * cells + x0]
    const d = g[y1 * cells + x1]
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v
  }
  const g64 = fillGrid(64, 101)
  const g256 = fillGrid(256, 977)
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const o = y * N + x
      const n64 = sampleGrid(g64, 64, x, y)
      const n256 = sampleGrid(g256, 256, x, y)
      // 起伏：6 单位波长 ±0.5 单位 + 1.5 单位波长 ±0.07 单位 + 颗粒 ±0.025 单位
      hgt[o] += (n64 - 0.5) * 1.0 + (n256 - 0.5) * 0.14 + (hash2(x + 7919, y + 104729) - 0.5) * 0.05
      // 反照率：低频斑驳 ±0.05 + 颗粒白噪 ±0.035（坑体贡献在后两步叠加）
      alb[o] += (n64 - 0.5) * 0.10 + (hash2(x + 31, y + 57) - 0.5) * 0.07
    }
  }

  // 2) 坑表：80 个主坑（半径 2–45 单位）+ 420 个小坑（半径 0.75–3.55 单位）
  const craters: DetailCrater[] = []
  for (let i = 0; i < 80; i++) {
    const Ru = 2 + 43 * Math.pow(rnd(), 2.2)
    craters.push({
      cx: rnd() * N,
      cy: rnd() * N,
      R: Ru * px,
      D: Ru * (0.2 + 0.12 * rnd()),
      peak: Ru > 22 ? 0.12 : 0,
      fresh: 1,
    })
  }
  for (let i = 0; i < 420; i++) {
    const Ru = Math.max(0.75, 0.75 + 2.8 * Math.pow(rnd(), 2.2))
    craters.push({
      cx: rnd() * N,
      cy: rnd() * N,
      R: Ru * px,
      D: Ru * (0.22 + 0.12 * rnd()),
      peak: 0,
      // 小坑的新鲜度参差（0.45–0.8）：避免几百个同样亮度的白圈糊成"气泡膜"
      fresh: 0.45 + 0.35 * rnd(),
    })
  }

  // 3) 坑体光栅化（3×3 环绕复制保证可平铺）：碗 (1−u²)² + 尖缘 smoothstep + 大坑中央峰
  const reach2 = DETAIL_REACH * DETAIL_REACH
  for (const c of craters) {
    const R = c.R
    const reachPx = Math.ceil(R * DETAIL_REACH)
    const invR2 = 1 / (R * R)
    const bx0 = Math.round(c.cx)
    const by0 = Math.round(c.cy)
    for (let oy = -1; oy <= 1; oy++) {
      const by = by0 + oy * N
      if (by + reachPx < 0 || by - reachPx >= N) continue
      for (let ox = -1; ox <= 1; ox++) {
        const bx = bx0 + ox * N
        if (bx + reachPx < 0 || bx - reachPx >= N) continue
        const x0 = Math.max(0, bx - reachPx)
        const x1 = Math.min(N - 1, bx + reachPx)
        const y0 = Math.max(0, by - reachPx)
        const y1 = Math.min(N - 1, by + reachPx)
        for (let y = y0; y <= y1; y++) {
          const dy = y - by
          const dy2 = dy * dy
          const row = y * N
          for (let x = x0; x <= x1; x++) {
            const dx = x - bx
            const u2 = (dx * dx + dy2) * invR2
            if (u2 > reach2) continue
            const u = Math.sqrt(u2)
            const bowl = u < 1 ? (1 - u2) * (1 - u2) : 0
            let rim = 0
            const ad = u > 1 ? u - 1 : 1 - u
            if (ad < DETAIL_RIM_W) {
              const t = 1 - ad / DETAIL_RIM_W
              rim = t * t * (3 - 2 * t)
            }
            let peak = 0
            if (c.peak > 0 && u < DETAIL_PEAK_W) {
              const t = 1 - u2 / (DETAIL_PEAK_W * DETAIL_PEAK_W)
              peak = t * t
            }
            const o = row + x
            hgt[o] += c.D * (-bowl + 0.3 * rim + c.peak * peak)
            alb[o] += c.fresh * (-DETAIL_ALB_BOWL * bowl + DETAIL_ALB_RIM * rim)
          }
        }
      }
    }
  }

  // 4) 新鲜大坑的辐射亮纹（半径 > 24 单位）：沿中线步进，逐点画抛物线截面亮带
  const rayRnd = mulberry32(0x7a15)
  for (const c of craters) {
    if (c.peak <= 0) continue
    const Ru = c.R / px
    if (Ru < 24) continue
    const rays = 5 + Math.floor(rayRnd() * 4)
    const base = rayRnd() * Math.PI * 2
    for (let k = 0; k < rays; k++) {
      const ang = base + (k / rays) * Math.PI * 2 + (rayRnd() - 0.5) * 0.7
      const len = Ru * (2.2 + 2.8 * rayRnd())
      const wid = 0.035 + 0.05 * rayRnd()
      const amp = 0.11 + 0.11 * rayRnd()
      const ca = Math.cos(ang)
      const sa = Math.sin(ang)
      const r0 = Ru * 0.95
      const step = 0.3 // 单位
      for (let d = r0; d < r0 + len; d += step) {
        const t = (d - r0) / len
        const fall = Math.exp(-2.6 * t) * (1 - t * t)
        const hw = d * wid * 1.8 + 0.4
        const wStep = 0.35
        for (let w = -hw; w <= hw; w += wStep) {
          const g = 1 - (w / hw) * (w / hw)
          const val = amp * fall * g * g * (wStep / hw)
          const xi = (((Math.round(c.cx + ca * d * px - sa * w * px) % N) + N) % N)
          const yi = (((Math.round(c.cy + sa * d * px + ca * w * px) % N) + N) % N)
          alb[yi * N + xi] += val
        }
      }
    }
  }

  // 5) 反照率去均值（mip 平均 = 中性 0.5 → ×2 = 1.0）+ 法线中心差分（环绕取样 → 可平铺）
  let mean = 0
  for (let i = 0; i < N * N; i++) mean += alb[i]
  mean /= N * N

  const data = new Uint8Array(N * N * 4)
  const g = 0.5 * px * DETAIL_SLOPE_GAIN
  for (let y = 0; y < N; y++) {
    const yp = (y + N - 1) % N
    const yn = (y + 1) % N
    const row = y * N
    const rowP = yp * N
    const rowN = yn * N
    for (let x = 0; x < N; x++) {
      const xp = (x + N - 1) % N
      const xn = (x + 1) % N
      const nx = -(hgt[row + xn] - hgt[row + xp]) * g
      const ny = -(hgt[rowN + x] - hgt[rowP + x]) * g
      const inv = 1 / Math.sqrt(nx * nx + ny * ny + 1)
      const o = (row + x) * 4
      data[o] = Math.round((nx * inv * 0.5 + 0.5) * 255)
      data[o + 1] = Math.round((ny * inv * 0.5 + 0.5) * 255)
      data[o + 2] = Math.round((inv * 0.5 + 0.5) * 255)
      const a = Math.min(0.96, Math.max(0.04, 0.5 + alb[row + x] - mean))
      data[o + 3] = Math.round(a * 255)
    }
  }

  return data
}

function makeCraterDetailTexture(): THREE.DataTexture {
  const N = DETAIL_SIZE
  // §CH：第二次及以后挂载直接复用缓存像素（只新建 DataTexture 包装，首帧上传）
  const data = (detailDataCache ??= buildCraterDetailData())
  const tex = new THREE.DataTexture(data, N, N, THREE.RGBAFormat)
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.magFilter = THREE.LinearFilter
  tex.minFilter = THREE.LinearMipmapLinearFilter
  tex.generateMipmaps = true
  tex.colorSpace = THREE.NoColorSpace
  tex.anisotropy = 16
  // 几何 uv 以 ±UV_HALF 归一化 → repeat = 2200 / 384 = 5.73 铺
  tex.repeat.set((UV_HALF * 2) / DETAIL_TILE_UNITS, (UV_HALF * 2) / DETAIL_TILE_UNITS)
  tex.needsUpdate = true
  return tex
}

export default function LunaFarTerrain() {
  const micro = useMemo(() => lunarMicroMaps(160), [])
  const craters = useMemo(() => buildCraters(), [])
  const detail = useMemo(() => {
    const t0 = typeof performance !== 'undefined' ? performance.now() : 0
    const tex = makeCraterDetailTexture()
    if (import.meta.env.DEV) {
      ;(window as unknown as Record<string, unknown>).__lunaFarDetail = {
        buildMs: Math.round((performance.now() - t0) * 10) / 10,
        size: DETAIL_SIZE,
        tileUnits: DETAIL_TILE_UNITS,
      }
    }
    return tex
  }, [])
  const normalScale = useMemo(() => new THREE.Vector2(1.25, 1.25), [])
  // 细节图 alpha 通道当反照率/遮蔽用：复用 three 已绑定的 normalMap 采样器与 vNormalMapUv，
  // 不新增纹理单元；必须给 customProgramCacheKey，避免与标准材质共用已编译程序（同 LunaTerrain）。
  const onBeforeCompile = useMemo(
    () => (shader: THREE.WebGLProgramParametersWithUniforms) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <map_fragment>',
        /* glsl */ `
        #include <map_fragment>
        #if defined( USE_NORMALMAP_TANGENTSPACE )
          // §BN：alpha 0.5 = 中性 → ×2 = 1.0；坑内 <1 压暗、坑缘/辐射纹 >1 提亮
          diffuseColor.rgb *= texture2D( normalMap, vNormalMapUv ).a * 2.0;
        #endif
        `,
      )
    },
    [],
  )

  const geometry = useMemo(() => {
    const positions: number[] = []
    const colors: number[] = []
    const uvs: number[] = []
    const indices: number[] = []

    for (let r = 0; r <= RINGS; r++) {
      const t = r / RINGS
      const f = Math.pow(t, 2.4)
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
        normalMap={detail}
        normalScale={normalScale}
        roughnessMap={micro.roughnessMap}
        roughness={1}
        metalness={0}
        vertexColors
        onBeforeCompile={onBeforeCompile}
        customProgramCacheKey={() => 'luna-far-crater-detail-v1'}
      />
    </mesh>
  )
}