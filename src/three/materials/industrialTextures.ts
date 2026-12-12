import * as THREE from 'three'

/**
 * 程序化 PBR 贴图 · 工业表面（四通道版）
 * ------------------------------------------------------------
 * 这轮不再给新建筑刷「纯色 StandardMaterial」——用 Three.js CanvasTexture
 * 在运行时画：板缝、铆钉排、油污、锈迹、混凝土裂纹、集装箱瓦楞、警示斜纹。
 * 四张图共享同一套板缝/铆钉图案，保证贴图之间不会各画各的：
 *   albedo     ：板底色差、板缝、铆钉、油污/锈迹/裂纹/瓦楞/警示条
 *   normal     ：从高度场生成的板缝凹槽、铆钉凸起、划痕、凹坑
 *   ao         ：板缝、铆钉根部、凹坑处的遮蔽，补足 N8AO 读不到的微缝隙
 *   roughness  ：油污处更光滑、积灰/板缝/磕碰处更粗糙
 *
 * 颜色图 sRGB；法线/AO/粗糙度都是线性数据（NoColorSpace）。
 * 贴图默认 repeat=2，按 kind+color 缓存，不新增 public 贴图文件。
 */

export type IndustrialKind = 'steel' | 'armor' | 'concrete' | 'hazard' | 'cargo'

export interface IndustrialMaps {
  map: THREE.CanvasTexture
  normalMap: THREE.CanvasTexture
  roughnessMap: THREE.CanvasTexture
  aoMap: THREE.CanvasTexture
}

const CACHE = new Map<string, IndustrialMaps>()
const SIZE = 512

function hash(s: string): number {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

function makeCanvas(): CanvasRenderingContext2D {
  const canvas = document.createElement('canvas')
  canvas.width = SIZE
  canvas.height = SIZE
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('CanvasTexture: 2D context unavailable')
  return ctx
}

function toTexture(canvas: HTMLCanvasElement, colorSpace: THREE.ColorSpace, repeat = 2): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(canvas)
  t.wrapS = THREE.RepeatWrapping
  t.wrapT = THREE.RepeatWrapping
  t.repeat.set(repeat, repeat)
  t.anisotropy = 4
  t.channel = 0
  t.colorSpace = colorSpace
  t.needsUpdate = true
  return t
}

function baseTone(kind: IndustrialKind, color: string): string {
  if (kind === 'hazard') return '#15191d'
  if (kind === 'concrete') return color || '#6b6b64'
  if (kind === 'cargo') return color || '#59686d'
  return color || '#8997a1'
}

function shade(hex: string, amount: number): string {
  const c = new THREE.Color(hex)
  c.offsetHSL(0, 0, amount)
  return `#${c.getHexString()}`
}

function drawPanels(ctx: CanvasRenderingContext2D, kind: IndustrialKind, color: string, rnd: () => number) {
  const isHazard = kind === 'hazard'
  const isCargo = kind === 'cargo'
  const panel = isCargo ? 64 : 82 + Math.floor(rnd() * 18)

  ctx.save()
  if (isHazard) {
    ctx.fillStyle = '#161a1e'
    ctx.fillRect(0, 0, SIZE, SIZE)
    ctx.translate(SIZE / 2, SIZE / 2)
    ctx.rotate(-Math.PI / 4)
    for (let x = -SIZE; x < SIZE; x += 62) {
      ctx.fillStyle = '#e8641c'
      ctx.fillRect(x, -SIZE, 32, SIZE * 2)
    }
    ctx.globalAlpha = 0.28
    ctx.fillStyle = '#ffd28a'
    for (let x = -SIZE; x < SIZE; x += 62) ctx.fillRect(x + 30, -SIZE, 2, SIZE * 2)
    ctx.restore()
    return
  }

  ctx.fillStyle = baseTone(kind, color)
  ctx.fillRect(0, 0, SIZE, SIZE)
  // 大板底色轻微色差，避免一面墙一个死平色
  const patches = isCargo ? 4 : 7
  for (let i = 0; i < patches; i++) {
    ctx.globalAlpha = 0.07 + rnd() * 0.1
    ctx.fillStyle = rnd() > 0.5 ? shade(color, 0.08) : shade(color, -0.08)
    const x = rnd() * SIZE
    const y = rnd() * SIZE
    ctx.fillRect(x, y, 30 + rnd() * 150, 20 + rnd() * 100)
  }
  ctx.globalAlpha = 1

  if (isCargo) {
    // 集装箱瓦楞：竖条纹 + 顶部横梁
    for (let x = 0; x < SIZE; x += 16) {
      ctx.fillStyle = x % 32 === 0 ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.16)'
      ctx.fillRect(x, 0, 5, SIZE)
    }
  }

  // 板缝网格：深色缝 + 上沿反光，工业钣金的关键细节
  for (let x = 0; x <= SIZE; x += panel) {
    ctx.fillStyle = 'rgba(0,0,0,0.38)'
    ctx.fillRect(x - 1, 0, 2, SIZE)
    ctx.fillStyle = 'rgba(255,255,255,0.10)'
    ctx.fillRect(x + 1, 0, 1, SIZE)
  }
  for (let y = 0; y <= SIZE; y += panel) {
    ctx.fillStyle = 'rgba(0,0,0,0.32)'
    ctx.fillRect(0, y - 1, SIZE, 2)
    ctx.fillStyle = 'rgba(255,255,255,0.09)'
    ctx.fillRect(0, y + 1, SIZE, 1)
  }

  // 随机铆钉：只在钢板/装甲上，小点不抢形
  if (!isCargo) {
    for (let x = 10; x < SIZE; x += panel) {
      for (let y = 10; y < SIZE; y += panel) {
        if (rnd() < 0.4) {
          ctx.fillStyle = 'rgba(0,0,0,0.45)'
          ctx.beginPath()
          ctx.arc(x + 5, y + 5, 2.2, 0, Math.PI * 2)
          ctx.fill()
          ctx.fillStyle = 'rgba(255,255,255,0.18)'
          ctx.beginPath()
          ctx.arc(x + 4.4, y + 4.4, 1.1, 0, Math.PI * 2)
          ctx.fill()
        }
      }
    }
  }

  // 油污/锈迹：装甲和钢构件才有；混凝土走裂纹
  if (kind === 'armor' || kind === 'steel') {
    for (let i = 0; i < (kind === 'armor' ? 9 : 5); i++) {
      const x = rnd() * SIZE
      const y = rnd() * SIZE
      const len = 20 + rnd() * 100
      const grad = ctx.createLinearGradient(x, y, x + 2, y + len)
      grad.addColorStop(0, 'rgba(120,70,38,0.0)')
      grad.addColorStop(0.35, 'rgba(120,70,38,0.25)')
      grad.addColorStop(1, 'rgba(70,40,24,0.0)')
      ctx.fillStyle = grad
      ctx.fillRect(x - 2, y, 4 + rnd() * 4, len)
    }
  }
  if (kind === 'concrete') {
    for (let i = 0; i < 12; i++) {
      ctx.strokeStyle = `rgba(20,20,18,${0.18 + rnd() * 0.15})`
      ctx.lineWidth = 1 + rnd() * 1.4
      ctx.beginPath()
      let x = rnd() * SIZE
      let y = rnd() * SIZE
      ctx.moveTo(x, y)
      for (let j = 0; j < 4; j++) {
        x += (rnd() - 0.5) * 40
        y += (rnd() - 0.5) * 40
        ctx.lineTo(x, y)
      }
      ctx.stroke()
    }
  }

  // 细噪点：金属表面颗粒
  for (let i = 0; i < 1600; i++) {
    ctx.globalAlpha = 0.025 + rnd() * 0.04
    ctx.fillStyle = rnd() > 0.5 ? '#ffffff' : '#000000'
    const s = 1 + rnd() * 1.6
    ctx.fillRect(rnd() * SIZE, rnd() * SIZE, s, s)
  }
  ctx.restore()
}

function drawRoughness(ctx: CanvasRenderingContext2D, kind: IndustrialKind, color: string, rnd: () => number) {
  if (kind === 'hazard') {
    ctx.fillStyle = '#5a5a5a'
    ctx.fillRect(0, 0, SIZE, SIZE)
    return
  }
  ctx.fillStyle = kind === 'concrete' ? '#d0d0d0' : kind === 'cargo' ? '#888888' : '#777777'
  ctx.fillRect(0, 0, SIZE, SIZE)
  const panel = kind === 'cargo' ? 64 : 84
  for (let x = 0; x <= SIZE; x += panel) {
    ctx.fillStyle = 'rgba(245,245,245,0.6)'
    ctx.fillRect(x - 1, 0, 2, SIZE)
  }
  for (let y = 0; y <= SIZE; y += panel) {
    ctx.fillStyle = 'rgba(245,245,245,0.6)'
    ctx.fillRect(0, y - 1, SIZE, 2)
  }
  for (let i = 0; i < 50; i++) {
    ctx.globalAlpha = 0.1 + rnd() * 0.15
    ctx.fillStyle = rnd() > 0.5 ? '#ffffff' : '#2a2a2a'
    ctx.fillRect(rnd() * SIZE, rnd() * SIZE, 4 + rnd() * 26, 2 + rnd() * 14)
  }
  ctx.globalAlpha = 1
  void color
}

/**
 * 高度场：只画会真正改变法线的结构（板缝、铆钉、划痕、凹坑）。
 * 灰度 0=凹、128=平、255=凸；后续用 Sobel 生成法线、用凹陷量生成 AO。
 */
function drawHeight(ctx: CanvasRenderingContext2D, kind: IndustrialKind, _color: string, rnd: () => number) {
  ctx.fillStyle = '#808080'
  ctx.fillRect(0, 0, SIZE, SIZE)
  if (kind === 'hazard') {
    // 警示条纹本身是涂装，不做深浮雕；只给边缘一点漆面起伏
    for (let i = 0; i < 60; i++) {
      ctx.globalAlpha = 0.05 + rnd() * 0.05
      ctx.fillStyle = rnd() > 0.5 ? '#ffffff' : '#000000'
      ctx.fillRect(rnd() * SIZE, rnd() * SIZE, 2 + rnd() * 18, 1 + rnd() * 2)
    }
    ctx.globalAlpha = 1
    return
  }

  const isCargo = kind === 'cargo'
  const panel = isCargo ? 64 : 84
  // 板缝：深凹 + 一侧微凸的钣金翻边
  for (let x = 0; x <= SIZE; x += panel) {
    ctx.fillStyle = '#303030'
    ctx.fillRect(x - 2, 0, 4, SIZE)
    ctx.fillStyle = '#a8a8a8'
    ctx.fillRect(x + 2, 0, 1, SIZE)
  }
  for (let y = 0; y <= SIZE; y += panel) {
    ctx.fillStyle = '#303030'
    ctx.fillRect(0, y - 2, SIZE, 4)
    ctx.fillStyle = '#a8a8a8'
    ctx.fillRect(0, y + 2, SIZE, 1)
  }

  if (isCargo) {
    for (let x = 0; x < SIZE; x += 16) {
      ctx.fillStyle = x % 32 === 0 ? '#9a9a9a' : '#666666'
      ctx.fillRect(x, 0, 5, SIZE)
    }
  } else {
    // 铆钉：凸起圆帽 + 中心高光
    for (let x = 10; x < SIZE; x += panel) {
      for (let y = 10; y < SIZE; y += panel) {
        if (rnd() < 0.42) {
          ctx.fillStyle = '#d8d8d8'
          ctx.beginPath()
          ctx.arc(x + 5, y + 5, 2.6, 0, Math.PI * 2)
          ctx.fill()
          ctx.fillStyle = '#f2f2f2'
          ctx.beginPath()
          ctx.arc(x + 4.4, y + 4.4, 1.2, 0, Math.PI * 2)
          ctx.fill()
        }
      }
    }
    // 划痕：细长浅凹
    for (let i = 0; i < 18; i++) {
      const x = rnd() * SIZE
      const y = rnd() * SIZE
      const len = 8 + rnd() * 34
      const ang = rnd() * Math.PI * 2
      ctx.strokeStyle = 'rgba(40,40,40,0.35)'
      ctx.lineWidth = 0.8 + rnd() * 1.4
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len)
      ctx.stroke()
    }
  }

  // 细颗粒：只做低强度起伏，避免法线看起来像砂纸
  for (let i = 0; i < 900; i++) {
    ctx.globalAlpha = 0.03 + rnd() * 0.05
    ctx.fillStyle = rnd() > 0.5 ? '#f0f0f0' : '#404040'
    ctx.fillRect(rnd() * SIZE, rnd() * SIZE, 1 + rnd() * 2, 1 + rnd() * 2)
  }
  ctx.globalAlpha = 1
}

function heightToNormal(heightCanvas: HTMLCanvasElement): HTMLCanvasElement {
  const src = heightCanvas.getContext('2d')!.getImageData(0, 0, SIZE, SIZE).data
  const out = makeCanvas()
  const img = out.createImageData(SIZE, SIZE)
  const strength = 1.35
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const i = y * SIZE + x
      const xl = (x - 1 + SIZE) % SIZE
      const xr = (x + 1) % SIZE
      const yu = (y - 1 + SIZE) % SIZE
      const yd = (y + 1) % SIZE
      const dx = ((src[(y * SIZE + xr) * 4] - src[(y * SIZE + xl) * 4]) / 255) * strength
      const dy = ((src[(yd * SIZE + x) * 4] - src[(yu * SIZE + x) * 4]) / 255) * strength
      const nx = -dx
      const ny = -dy
      const nz = 1
      const len = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1
      const o = i * 4
      img.data[o] = (nx / len * 0.5 + 0.5) * 255
      img.data[o + 1] = (ny / len * 0.5 + 0.5) * 255
      img.data[o + 2] = (nz / len * 0.5 + 0.5) * 255
      img.data[o + 3] = 255
    }
  }
  out.putImageData(img, 0, 0)
  return out.canvas
}

function heightToAO(heightCanvas: HTMLCanvasElement): HTMLCanvasElement {
  const src = heightCanvas.getContext('2d')!.getImageData(0, 0, SIZE, SIZE).data
  const out = makeCanvas()
  const img = out.createImageData(SIZE, SIZE)
  for (let i = 0; i < SIZE * SIZE; i++) {
    const h = src[i * 4] / 255
    // 板缝/铆钉根部的低高度 → 更暗；普通平面保持在 0.8 左右
    const ao = THREE.MathUtils.clamp(0.52 + h * 0.48, 0.25, 1)
    const o = i * 4
    img.data[o] = ao * 255
    img.data[o + 1] = ao * 255
    img.data[o + 2] = ao * 255
    img.data[o + 3] = 255
  }
  out.putImageData(img, 0, 0)
  return out.canvas
}

function build(kind: IndustrialKind, color: string): IndustrialMaps {
  const key = `${kind}:${color}`
  const cached = CACHE.get(key)
  if (cached) return cached

  const seed = hash(key)
  const mkRand = (salt: number) => {
    let s = (seed ^ salt) >>> 0
    return () => {
      s = (s * 1664525 + 1013904223) >>> 0
      return s / 4294967296
    }
  }

  const colorCtx = makeCanvas()
  drawPanels(colorCtx, kind, color, mkRand(0x9e3779b9))
  const colorCanvas = colorCtx.canvas

  const roughCtx = makeCanvas()
  drawRoughness(roughCtx, kind, color, mkRand(0x85ebca6b))
  const roughCanvas = roughCtx.canvas

  const heightCtx = makeCanvas()
  drawHeight(heightCtx, kind, color, mkRand(0xc2b2ae35))
  const heightCanvas = heightCtx.canvas

  const maps: IndustrialMaps = {
    map: toTexture(colorCanvas, THREE.SRGBColorSpace),
    normalMap: toTexture(heightToNormal(heightCanvas), THREE.NoColorSpace),
    aoMap: toTexture(heightToAO(heightCanvas), THREE.NoColorSpace),
    roughnessMap: toTexture(roughCanvas, THREE.NoColorSpace),
  }
  CACHE.set(key, maps)
  return maps
}

/** 取一套可复用的工业表面四通道贴图；同 kind+color 共享 GPU 纹理。 */
export function industrialMaps(kind: IndustrialKind, color = '#8997a1'): IndustrialMaps {
  return build(kind, color)
}

/**
 * 四通道材质 props：直接展开进 <meshStandardMaterial>。
 * metalness 固定 0.6 左右，roughness 由贴图控制，避免整块镜面塑料感。
 */
export function hardSurfaceProps(
  kind: IndustrialKind,
  color = '#8997a1',
  opts: { normalScale?: number; aoIntensity?: number; metalness?: number; envMapIntensity?: number } = {},
): {
  map: THREE.Texture
  normalMap: THREE.Texture
  normalScale: THREE.Vector2
  aoMap: THREE.Texture
  aoMapIntensity: number
  roughnessMap: THREE.Texture
  roughness: number
  metalness: number
  color: string
  envMapIntensity: number
} {
  const maps = industrialMaps(kind, color)
  return {
    map: maps.map,
    normalMap: maps.normalMap,
    normalScale: new THREE.Vector2(opts.normalScale ?? 0.8, opts.normalScale ?? 0.8),
    aoMap: maps.aoMap,
    aoMapIntensity: opts.aoIntensity ?? 0.9,
    roughnessMap: maps.roughnessMap,
    roughness: 1,
    metalness: opts.metalness ?? 0.6,
    color: '#ffffff',
    envMapIntensity: opts.envMapIntensity ?? 0.55,
  }
}
