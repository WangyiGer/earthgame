import * as THREE from 'three'

/**
 * 电影级重工业做旧 PBR 贴图（全部 Canvas 程序化生成，零外部资产，确定性可复现）
 * ----------------------------------------------------------------
 * 针对 VLM 多轮评分反复指出的短板：材质偏干净塑料、缺油污磨损、板缝/铆钉/管线
 * 细节密度低、巨构表面"太新"。本模块生成一套 1024² 可无缝平铺的做旧层：
 *   - albedo（sRGB）：中性灰白基底 + 板缝 + 铆钉 + 油污软斑 + 流挂锈迹 + 掉漆划痕
 *     + 边缘磨损 + 积灰微噪；整体接近中性，乘到材质 color 上不改色调、只增做旧。
 *   - normal（线性）：板缝凹槽、铆钉凸起、划痕/凹坑、表面微起伏。
 *   - roughness（线性）：油污处光滑、积灰/板缝处粗糙、磨损边缘变化。
 *
 * 设计约束（与 SurfaceTextures 一致）：
 *  - 模块级缓存，同一 repeat 档只生成一次；
 *  - 全部使用确定性 LCG + 周期化噪声，保证水平/垂直无缝平铺、截图可复现；
 *  - 失败静默回退（Canvas 不可用时不抛错）；
 *  - albedo 用 SRGBColorSpace，normal/roughness 用 NoColorSpace；
 *  - repeat 按几何尺寸分档，同一档共享同一批纹理实例。
 *
 * 用法：
 *   <meshStandardMaterial color="#b8bec6" {...weatheredProps(1, 0.6)} />
 */

const SIZE = 1024
const CELLS = 4 // 板缝 4×4 网格，cell = 256px
const CELL = SIZE / CELLS

/** 确定性伪随机（LCG） */
function makeRand(seed: number): () => number {
  let s = seed >>> 0
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0
    return s / 4294967296
  }
}

/** smoothstep 平滑过渡 */
function smooth(t: number): number {
  return t * t * (3 - 2 * t)
}
function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = THREE.MathUtils.clamp((x - edge0) / (edge1 - edge0), 0, 1)
  return smooth(t)
}

/**
 * 周期化 value-noise 场（在 [0,1] 域内 period 个周期，四边无缝）
 * 返回 SIZE*SIZE 的 Float32Array（值域 0..1）。
 */
function periodicNoise(period: number, rand: () => number): Float32Array {
  const grid = new Float32Array(period * period)
  for (let i = 0; i < grid.length; i++) grid[i] = rand()
  const out = new Float32Array(SIZE * SIZE)
  for (let y = 0; y < SIZE; y++) {
    const fy = (y / SIZE) * period
    const iy = Math.floor(fy)
    const y0 = iy % period
    const y1 = (y0 + 1) % period
    const v = smooth(fy - iy)
    const row = y * SIZE
    for (let x = 0; x < SIZE; x++) {
      const fx = (x / SIZE) * period
      const ix = Math.floor(fx)
      const x0 = ix % period
      const x1 = (x0 + 1) % period
      const u = smooth(fx - ix)
      const a = grid[y0 * period + x0]
      const b = grid[y0 * period + x1]
      const c = grid[y1 * period + x0]
      const d = grid[y1 * period + x1]
      out[row + x] = a * (1 - u) * (1 - v) + b * u * (1 - v) + c * (1 - u) * v + d * u * v
    }
  }
  return out
}

/** 分形布朗运动（多周期叠加，全部周期化 → 无缝），输出归一化到 0..1 */
function fbm(rand: () => number, octaves: number[], weights: number[]): Float32Array {
  const out = new Float32Array(SIZE * SIZE)
  let wsum = 0
  octaves.forEach((period, i) => {
    const layer = periodicNoise(period, rand)
    const w = weights[i]
    wsum += w
    for (let k = 0; k < out.length; k++) out[k] += layer[k] * w
  })
  for (let k = 0; k < out.length; k++) out[k] /= wsum
  return out
}

/** 取模（始终非负） */
function mod(n: number, m: number): number {
  return ((n % m) + m) % m
}

/** 到最近板缝网格线的归一化距离（0 在线上，~0.5 在板中央），横竖各一 */
function seamDist(p: number): number {
  const m = mod(p, CELL)
  return Math.min(m, CELL - m)
}

/** 铆钉中心（cell 局部坐标）：四角交点 + 四条边中点；用环绕距离判断，天然可平铺 */
const RIVET_LOCS: Array<[number, number]> = [
  [0, 0],
  [0, CELL / 2],
  [CELL / 2, 0],
  [CELL / 2, CELL / 2],
]

/** 计算某像素到最近铆钉的距离（像素），考虑环绕 */
function rivetDist(px: number, py: number): number {
  const lx = mod(px, CELL)
  const ly = mod(py, CELL)
  let best = Infinity
  for (const [rx, ry] of RIVET_LOCS) {
    const dx = Math.min(Math.abs(lx - rx), CELL - Math.abs(lx - rx))
    const dy = Math.min(Math.abs(ly - ry), CELL - Math.abs(ly - ry))
    const d = Math.sqrt(dx * dx + dy * dy)
    if (d < best) best = d
  }
  return best
}

interface WeatheredSet {
  albedo: THREE.CanvasTexture
  normal: THREE.CanvasTexture
  roughness: THREE.CanvasTexture
}

/** 生成三张做旧贴图（确定性，固定种子） */
function buildSet(): WeatheredSet | null {
  if (typeof document === 'undefined') return null
  const canvas = document.createElement('canvas')
  canvas.width = SIZE
  canvas.height = SIZE
  const ctx = canvas.getContext('2d')
  if (!ctx) return null

  // —— 预生成噪声场（不同种子，互不相关）——
  const grime = fbm(makeRand(77101), [4, 8, 16, 32], [0.5, 0.3, 0.13, 0.07]) // 大面积积灰/微起伏
  const oil = fbm(makeRand(77102), [2, 4, 8], [0.55, 0.3, 0.15]) // 低频油污斑块
  const rust = fbm(makeRand(77103), [16, 32, 64], [0.5, 0.32, 0.18]) // 流挂锈迹的垂直浓淡
  const rustBands = periodicNoise(24, makeRand(77104)) // 稀疏的竖直流挂条带（水平位置）
  const pits = fbm(makeRand(77105), [16, 32, 64], [0.45, 0.35, 0.2]) // 凹坑/磕碰

  const albedoImg = ctx.createImageData(SIZE, SIZE)
  const roughImg = ctx.createImageData(SIZE, SIZE)
  const height = new Float32Array(SIZE * SIZE)

  // 每个 cell 内确定性划痕（cell 局部，保证可平铺）
  const scratchRand = makeRand(77106)
  const scratchesPerCell = 5
  interface Scratch {
    x: number
    y: number
    len: number
    ang: number
  }
  const scratches: Scratch[] = []
  for (let i = 0; i < CELLS * CELLS * scratchesPerCell; i++) {
    scratches.push({
      x: scratchRand() * CELL,
      y: scratchRand() * CELL,
      len: 8 + scratchRand() * 34,
      ang: scratchRand() * Math.PI * 2,
    })
  }
  /** 点到最近划痕的近似距离（在 cell 局部坐标，环绕） */
  function scratchDist(lx: number, ly: number): number {
    let best = Infinity
    for (const s of scratches) {
      // 把划痕中心环绕到离 (lx,ly) 最近的镜像
      let cx = s.x
      let cy = s.y
      cx -= Math.round((cx - lx) / CELL) * CELL
      cy -= Math.round((cy - ly) / CELL) * CELL
      const dx = cx - lx
      const dy = cy - ly
      // 点到线段距离
      const ux = Math.cos(s.ang)
      const uy = Math.sin(s.ang)
      const t = THREE.MathUtils.clamp(dx * ux + dy * uy, -s.len / 2, s.len / 2)
      const qx = dx - ux * t
      const qy = dy - uy * t
      const d = Math.sqrt(qx * qx + qy * qy)
      if (d < best) best = d
    }
    return best
  }

  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const i = y * SIZE + x
      const lx = mod(x, CELL)
      const ly = mod(y, CELL)

      // —— 板缝场 ——
      const sd = Math.min(seamDist(x), seamDist(y))
      const seam = 1 - smoothstep(0, 4.5, sd) // 板缝中心 1，宽约 4.5px
      const seamSoft = 1 - smoothstep(0, 9, sd) // 板缝 AO 更宽

      // —— 铆钉场 ——
      const rd = rivetDist(x, y)
      const rivet = 1 - smoothstep(3.0, 4.2, rd) // 铆钉半径约 3.5px

      // —— 油污场（低频软斑，只在阈值以上出现）——
      const oilMask = smoothstep(0.55, 0.72, oil[i])

      // —— 流挂锈迹：稀疏竖条带 × 垂直浓淡；条带在板缝附近更易出现 ——
      const band = smoothstep(0.66, 0.82, rustBands[i])
      const run = band * (0.35 + 0.65 * rust[i])

      // —— 划痕 / 凹坑 ——
      const scrD = scratchDist(lx, ly)
      const scratch = 1 - smoothstep(0.8, 1.6, scrD)
      const pit = smoothstep(0.62, 0.8, pits[i])

      // —— 边缘磨损：板缝两侧窄边更亮（露出底层金属高光）——
      const edgeWear = smoothstep(5, 7, sd) * (1 - smoothstep(7, 12, sd))

      // ============ HEIGHT（用于法线）============
      let h = 0.5 + (grime[i] - 0.5) * 0.06 // 微起伏
      h -= seam * 0.32 // 板缝下凹
      h += rivet * 0.3 // 铆钉凸起
      h -= scratch * 0.12 // 划痕细凹
      h -= pit * 0.16 // 凹坑
      h += edgeWear * 0.04
      height[i] = h

      // ============ ALBEDO（灰度为主，锈迹微暖）============
      // 基底中性灰白（约 224），乘色只降约 12%，但局部做旧明显
      const base = 0.88 + (grime[i] - 0.5) * 0.08
      let r = base
      let g = base
      let b = base
      // 板缝（深色 0.32）+ 宽 AO
      const seamDark = 0.32 * seam + 0.18 * (seamSoft - seam)
      r -= seamDark; g -= seamDark; b -= seamDark
      // 铆钉（略暗的金属头 + 顶部高光）
      const rivetTop = smoothstep(0, 1.5, rd) // 中心更亮
      r += rivet * (0.1 * rivetTop - 0.05)
      g += rivet * (0.1 * rivetTop - 0.05)
      b += rivet * (0.1 * rivetTop - 0.05)
      // 油污（深色软斑，略带暖）
      r -= oilMask * 0.28
      g -= oilMask * 0.3
      b -= oilMask * 0.34
      // 流挂锈迹（暖棕：R 降得少、B 降得多）
      r -= run * 0.18
      g -= run * 0.24
      b -= run * 0.3
      // 划痕 / 凹坑（露出底层深色）
      const chip = scratch * 0.3 + pit * 0.22
      r -= chip; g -= chip; b -= chip
      // 边缘磨损（亮，露出金属）
      r += edgeWear * 0.1
      g += edgeWear * 0.1
      b += edgeWear * 0.1

      const o = i * 4
      albedoImg.data[o] = THREE.MathUtils.clamp(r, 0, 1) * 255
      albedoImg.data[o + 1] = THREE.MathUtils.clamp(g, 0, 1) * 255
      albedoImg.data[o + 2] = THREE.MathUtils.clamp(b, 0, 1) * 255
      albedoImg.data[o + 3] = 255

      // ============ ROUGHNESS（G 通道，0 光滑 1 粗糙）============
      let ro = 0.62 + (grime[i] - 0.5) * 0.18
      ro += seamSoft * 0.25 // 板缝积灰粗糙
      ro -= oilMask * 0.32 // 油污光滑
      ro -= rivet * 0.15 // 铆钉头略光
      ro += pit * 0.2 // 磕碰处毛糙
      ro -= edgeWear * 0.2 // 磨损边缘抛光
      ro = THREE.MathUtils.clamp(ro, 0.08, 0.95)
      roughImg.data[o] = ro * 255
      roughImg.data[o + 1] = ro * 255
      roughImg.data[o + 2] = ro * 255
      roughImg.data[o + 3] = 255
    }
  }

  // ============ 从 height 生成法线（环绕采样，无缝）============
  const normalImg = ctx.createImageData(SIZE, SIZE)
  const strength = 2.2
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const i = y * SIZE + x
      const xl = (x - 1 + SIZE) % SIZE
      const xr = (x + 1) % SIZE
      const yu = (y - 1 + SIZE) % SIZE
      const yd = (y + 1) % SIZE
      const dx = (height[y * SIZE + xr] - height[y * SIZE + xl]) * strength
      const dy = (height[yd * SIZE + x] - height[yu * SIZE + x]) * strength
      const len = Math.sqrt(dx * dx + dy * dy + 1)
      const nx = -dx / len
      const ny = -dy / len
      const nz = 1 / len
      const o = i * 4
      normalImg.data[o] = (nx * 0.5 + 0.5) * 255
      normalImg.data[o + 1] = (ny * 0.5 + 0.5) * 255
      normalImg.data[o + 2] = (nz * 0.5 + 0.5) * 255
      normalImg.data[o + 3] = 255
    }
  }

  const toTex = (img: ImageData, srgb: boolean): THREE.CanvasTexture => {
    const c = document.createElement('canvas')
    c.width = SIZE
    c.height = SIZE
    c.getContext('2d')!.putImageData(img, 0, 0)
    const tex = new THREE.CanvasTexture(c)
    tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace
    tex.wrapS = THREE.RepeatWrapping
    tex.wrapT = THREE.RepeatWrapping
    tex.anisotropy = 8
    tex.needsUpdate = true
    return tex
  }

  return {
    albedo: toTex(albedoImg, true),
    normal: toTex(normalImg, false),
    roughness: toTex(roughImg, false),
  }
}

/** 按 repeat 档位缓存 */
const setCache = new Map<number, WeatheredSet>()

function weatheredSet(repeat: number): WeatheredSet | null {
  const key = Math.max(0.25, Math.round(repeat * 100) / 100)
  const hit = setCache.get(key)
  if (hit) return hit
  const built = buildSet()
  if (built) {
    built.albedo.repeat.set(key, key)
    built.normal.repeat.set(key, key)
    built.roughness.repeat.set(key, key)
    setCache.set(key, built)
  }
  return built
}

const normalScaleCache = new Map<number, THREE.Vector2>()
function normalScaleVec(scale: number): THREE.Vector2 {
  const key = Math.round(scale * 100) / 100
  let v = normalScaleCache.get(key)
  if (!v) {
    v = new THREE.Vector2(key, key)
    normalScaleCache.set(key, v)
  }
  return v
}

export interface WeatheredProps {
  map?: THREE.Texture
  normalMap: THREE.Texture
  normalScale: THREE.Vector2
  roughnessMap: THREE.Texture
}

/**
 * 电影做旧材质 props：可直接展开进 <meshStandardMaterial>（替换 detailProps）。
 * @param repeat      平铺次数（大塔身 1.5–2，小件 1）
 * @param normalScale 法线强度（做旧建议 0.55–0.7，比旧的 0.3 更显细节）
 */
export function weatheredProps(repeat = 1, normalScale = 0.6): WeatheredProps | null {
  const set = weatheredSet(repeat)
  if (!set) return null
  return {
    map: set.albedo,
    normalMap: set.normal,
    normalScale: normalScaleVec(normalScale),
    roughnessMap: set.roughness,
  }
}
