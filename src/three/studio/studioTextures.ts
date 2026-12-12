import * as THREE from 'three'

/**
 * 展示间影棚程序化贴图（全部 Canvas 生成，零外部资产）
 * ----------------------------------------------------------------
 * 模块级缓存：同一个贴图只生成一次，多个展示模型复用。
 * 全部使用确定性伪随机，保证截图可复现。
 */

let hazardBand: THREE.CanvasTexture | null = null
let barrierStripe: THREE.CanvasTexture | null = null
let lightCone: THREE.CanvasTexture | null = null
let iceGround: THREE.CanvasTexture | null = null
let mist: THREE.CanvasTexture | null = null
let shadow: THREE.CanvasTexture | null = null
let detailNormal: THREE.CanvasTexture | null = null

/** 确定性伪随机（LCG） */
function makeRand(seed: number): () => number {
  let s = seed >>> 0
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0
    return s / 4294967296
  }
}

function canvas2d(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  return [canvas, canvas.getContext('2d')!]
}

function finish(canvas: HTMLCanvasElement, srgb: boolean): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace
  tex.anisotropy = 4
  tex.needsUpdate = true
  return tex
}

/** 平台边缘警示条纹：黄黑斜纹（重复平铺到圆柱环带），工业实用主义涂装 */
export function getHazardBandTexture(): THREE.CanvasTexture {
  if (hazardBand) return hazardBand
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 64
  const c = canvas.getContext('2d')!
  c.fillStyle = '#d8a012'
  c.fillRect(0, 0, 512, 64)
  c.fillStyle = '#151312'
  const stripeW = 64
  for (let x = -stripeW; x < 512 + stripeW; x += stripeW * 2) {
    c.beginPath()
    c.moveTo(x, 64)
    c.lineTo(x + stripeW, 0)
    c.lineTo(x + stripeW * 2, 0)
    c.lineTo(x + stripeW, 64)
    c.closePath()
    c.fill()
  }
  // 轻微磨损：随机刮出的小斑（确定性 LCG，保证截图可复现）
  const rand = makeRand(20261024)
  for (let i = 0; i < 90; i++) {
    c.fillStyle = rand() < 0.5 ? 'rgba(90,84,74,0.5)' : 'rgba(216,160,18,0.4)'
    c.fillRect(rand() * 512, rand() * 64, 1 + rand() * 5, 1 + rand() * 3)
  }
  const tex = finish(canvas, true)
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.ClampToEdgeWrapping
  hazardBand = tex
  return tex
}

/** 红白防撞隔离墩条纹（斜纹，重复平铺），工业场地涂装 */
export function getBarrierStripeTexture(): THREE.CanvasTexture {
  if (barrierStripe) return barrierStripe
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 64
  const c = canvas.getContext('2d')!
  c.fillStyle = '#c8c9c4'
  c.fillRect(0, 0, 256, 64)
  c.fillStyle = '#b3342c'
  const w = 64
  for (let x = -w; x < 256 + w; x += w * 2) {
    c.beginPath()
    c.moveTo(x, 64)
    c.lineTo(x + w, 0)
    c.lineTo(x + w * 2, 0)
    c.lineTo(x + w, 64)
    c.closePath()
    c.fill()
  }
  const rand = makeRand(20261025)
  for (let i = 0; i < 60; i++) {
    c.fillStyle = rand() < 0.5 ? 'rgba(60,58,54,0.45)' : 'rgba(220,220,214,0.4)'
    c.fillRect(rand() * 256, rand() * 64, 1 + rand() * 6, 1 + rand() * 4)
  }
  const tex = finish(canvas, true)
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.ClampToEdgeWrapping
  barrierStripe = tex
  return tex
}

/** 体积光锥渐变（顶端亮 → 底端透明），配加色圆锥材质做伪体积光 */
export function getLightConeTexture(): THREE.CanvasTexture {
  if (lightCone) return lightCone
  const canvas = document.createElement('canvas')
  canvas.width = 64
  canvas.height = 256
  const c = canvas.getContext('2d')!
  const g = c.createLinearGradient(0, 0, 0, 256)
  g.addColorStop(0, 'rgba(255,255,255,0.85)')
  g.addColorStop(0.35, 'rgba(255,255,255,0.32)')
  g.addColorStop(1, 'rgba(255,255,255,0)')
  c.fillStyle = g
  c.fillRect(0, 0, 64, 256)
  lightCone = finish(canvas, true)
  return lightCone
}

/** 极寒冰原地面：深色冰基底 + 冰裂纹折线 + 冻结斑块 + 积雪（2026-10-25 环境定稿） */
export function getIceGroundTexture(): THREE.CanvasTexture {
  if (iceGround) return iceGround
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 1024
  const c = canvas.getContext('2d')!
  const rand = makeRand(20261026)
  c.fillStyle = '#46565f'
  c.fillRect(0, 0, 1024, 1024)
  // 冻结斑块（稍亮的冰面起伏）
  for (let i = 0; i < 46; i++) {
    c.fillStyle = `rgba(108, 130, 142, ${0.25 + rand() * 0.3})`
    c.beginPath()
    c.ellipse(rand() * 1024, rand() * 1024, 20 + rand() * 90, 14 + rand() * 60, rand() * Math.PI, 0, Math.PI * 2)
    c.fill()
  }
  // 冰裂纹：折线主干 + 分叉（深色缝）
  const crack = (x: number, y: number, segs: number, width: number, alpha: number) => {
    c.strokeStyle = `rgba(26, 36, 46, ${alpha})`
    c.lineWidth = width
    c.beginPath()
    c.moveTo(x, y)
    let ang = rand() * Math.PI * 2
    for (let k = 0; k < segs; k++) {
      ang += (rand() - 0.5) * 1.5
      x += Math.cos(ang) * (26 + rand() * 60)
      y += Math.sin(ang) * (26 + rand() * 60)
      c.lineTo(x, y)
    }
    c.stroke()
  }
  for (let i = 0; i < 26; i++) crack(rand() * 1024, rand() * 1024, 7 + Math.floor(rand() * 8), 1 + rand() * 1.6, 0.8)
  for (let i = 0; i < 30; i++) crack(rand() * 1024, rand() * 1024, 3 + Math.floor(rand() * 4), 0.6 + rand() * 0.8, 0.55)
  // 积雪斑块（风堆积在缝边）
  for (let i = 0; i < 30; i++) {
    c.fillStyle = `rgba(205, 218, 226, ${0.2 + rand() * 0.32})`
    c.beginPath()
    c.ellipse(rand() * 1024, rand() * 1024, 10 + rand() * 46, 8 + rand() * 26, rand() * Math.PI, 0, Math.PI * 2)
    c.fill()
  }
  // 细碎噪点
  for (let i = 0; i < 900; i++) {
    c.fillStyle = rand() < 0.5 ? 'rgba(30,40,50,0.4)' : 'rgba(170,186,196,0.25)'
    c.fillRect(rand() * 1024, rand() * 1024, 1 + rand() * 2, 1 + rand() * 2)
  }
  const tex = finish(canvas, true)
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  iceGround = tex
  return tex
}

/** 地表雾片（径向白雾，sprite 用，体积雾的廉价替身） */
export function getMistTexture(): THREE.CanvasTexture {
  if (mist) return mist
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 128
  const c = canvas.getContext('2d')!
  const g = c.createRadialGradient(128, 64, 6, 128, 64, 120)
  g.addColorStop(0, 'rgba(190, 212, 224, 0.5)')
  g.addColorStop(0.55, 'rgba(150, 176, 192, 0.22)')
  g.addColorStop(1, 'rgba(120, 150, 170, 0)')
  c.fillStyle = g
  c.fillRect(0, 0, 256, 128)
  mist = finish(canvas, true)
  return mist
}

/** 接地假阴影：径向黑渐变（比实时 ContactShadows 便宜且不会被发光体污染） */
export function getShadowTexture(): THREE.CanvasTexture {
  if (shadow) return shadow
  const [canvas, ctx] = canvas2d(512)
  const g = ctx.createRadialGradient(256, 256, 10, 256, 256, 250)
  g.addColorStop(0, 'rgba(0,0,0,0.72)')
  g.addColorStop(0.45, 'rgba(0,0,0,0.34)')
  g.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 512, 512)
  shadow = finish(canvas, true)
  return shadow
}

/** 周期性 value noise（可无缝平铺） */
function hash2(ix: number, iy: number, period: number): number {
  const x = ((ix % period) + period) % period
  const y = ((iy % period) + period) % period
  let h = (x * 374761393 + y * 668265263) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295
}

function periodicNoise(x: number, y: number, period: number): number {
  const ix = Math.floor(x)
  const iy = Math.floor(y)
  const fx = x - ix
  const fy = y - iy
  const u = fx * fx * (3 - 2 * fx)
  const v = fy * fy * (3 - 2 * fy)
  const a = hash2(ix, iy, period)
  const b = hash2(ix + 1, iy, period)
  const c = hash2(ix, iy + 1, period)
  const d = hash2(ix + 1, iy + 1, period)
  return a * (1 - u) * (1 - v) + b * u * (1 - v) + c * (1 - u) * v + d * u * v
}

/**
 * 共享细节法线：低频无缝噪声法线（线性空间）。
 * 只给「缺 normalMap」的材质补一点点微观表面起伏，避免大面积塑料感；
 * 法线强度由材质 normalScale 控制（约 0.1），不会改变整体造型。
 */
export function getDetailNormalTexture(): THREE.CanvasTexture {
  if (detailNormal) return detailNormal
  const size = 256
  const [canvas, ctx] = canvas2d(size)
  const img = ctx.createImageData(size, size)
  const heightAt = (x: number, y: number): number => {
    // 三个周期倍频叠加（周期 8/16/32 个像素格，保证 256px 平铺无缝）
    return (
      periodicNoise((x / size) * 8, (y / size) * 8, 8) * 0.55 +
      periodicNoise((x / size) * 16 + 3, (y / size) * 16 + 5, 16) * 0.3 +
      periodicNoise((x / size) * 32 + 7, (y / size) * 32 + 11, 32) * 0.15
    )
  }
  const strength = 2.4
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      // 环绕采样，接缝处不出现法线断裂
      const xl = (x - 1 + size) % size
      const xr = (x + 1) % size
      const yu = (y - 1 + size) % size
      const yd = (y + 1) % size
      const dx = (heightAt(xr, y) - heightAt(xl, y)) * strength
      const dy = (heightAt(x, yd) - heightAt(x, yu)) * strength
      // 归一化切线空间法线 → RGB
      const len = Math.sqrt(dx * dx + dy * dy + 1)
      const nx = -dx / len
      const ny = -dy / len
      const nz = 1 / len
      const o = (y * size + x) * 4
      img.data[o] = Math.round((nx * 0.5 + 0.5) * 255)
      img.data[o + 1] = Math.round((ny * 0.5 + 0.5) * 255)
      img.data[o + 2] = Math.round((nz * 0.5 + 0.5) * 255)
      img.data[o + 3] = 255
    }
  }
  ctx.putImageData(img, 0, 0)
  const tex = finish(canvas, false)
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(2, 2)
  detailNormal = tex
  return tex
}
