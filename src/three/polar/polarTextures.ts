import * as THREE from 'three'

/**
 * 极地前哨 · 程序化雪原贴图
 * ----------------------------------------------------------------
 * 不用外部素材，避免又把 8K 原图直接塞进 GPU：1024² 颜色 + 512² 凹凸，
 * 颜色偏冷蓝灰，叠加风蚀条纹、雪脊和几道履带痕；近看有细节，远看仍是干净雪原。
 */
let snowColor: THREE.CanvasTexture | null = null
let snowBump: THREE.CanvasTexture | null = null

function makeRand(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  }
}

export function getPolarSnowTexture(): THREE.CanvasTexture {
  if (snowColor) return snowColor
  const size = 1024
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')!
  const rand = makeRand(20261127)

  // 冷蓝积雪底：中间略亮，四周略暗，模拟风吹雪堆的明暗
  const bg = ctx.createRadialGradient(size * 0.42, size * 0.38, 20, size * 0.5, size * 0.5, size * 0.8)
  bg.addColorStop(0, '#f2f9ff')
  bg.addColorStop(0.52, '#cfdfeb')
  bg.addColorStop(1, '#a6bbcc')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, size, size)

  // 大幅雪堆明暗：先用模糊的冷蓝椭圆铺低频起伏，避免纯色平面
  ctx.save()
  ctx.filter = 'blur(16px)'
  for (let i = 0; i < 34; i++) {
    const x = rand() * size
    const y = rand() * size
    const rx = 50 + rand() * 180
    const ry = 24 + rand() * 100
    ctx.fillStyle = rand() > 0.5 ? `rgba(120,152,176,${0.04 + rand() * 0.08})` : `rgba(255,255,255,${0.06 + rand() * 0.1})`
    ctx.beginPath()
    ctx.ellipse(x, y, rx, ry, (rand() - 0.5) * 0.6, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.restore()

  // 细颗粒雪面
  const img = ctx.getImageData(0, 0, size, size)
  const data = img.data
  for (let i = 0; i < data.length; i += 4) {
    const n = (rand() - 0.5) * 16
    data[i] = Math.max(0, Math.min(255, data[i] + n))
    data[i + 1] = Math.max(0, Math.min(255, data[i + 1] + n))
    data[i + 2] = Math.max(0, Math.min(255, data[i + 2] + n * 0.9))
  }
  ctx.putImageData(img, 0, 0)

  // 长条风蚀雪脊（sastrugi）：以同一风向为主，短、弯、断续；不要横竖交叉成网格
  for (let i = 0; i < 170; i++) {
    const x = rand() * size
    const y = rand() * size
    const len = 34 + rand() * 150
    const ang = -0.16 + (rand() - 0.5) * 0.22
    const bend = (rand() - 0.5) * 16
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(ang)
    ctx.strokeStyle = `rgba(64,96,124,${0.025 + rand() * 0.055})`
    ctx.lineWidth = 2 + rand() * 4.5
    ctx.beginPath()
    ctx.moveTo(-len / 2, 2.5)
    ctx.bezierCurveTo(-len * 0.18, 2.5 + bend, len * 0.18, 2.5 - bend, len / 2, 2.5)
    ctx.stroke()
    ctx.strokeStyle = `rgba(255,255,255,${0.08 + rand() * 0.16})`
    ctx.lineWidth = 1 + rand() * 2.2
    ctx.beginPath()
    ctx.moveTo(-len / 2, 0)
    ctx.bezierCurveTo(-len * 0.18, bend, len * 0.18, -bend, len / 2, 0)
    ctx.stroke()
    ctx.restore()
  }

  // 少量短弧雪纹，打破平行感，但不要形成十字网格
  for (let i = 0; i < 40; i++) {
    const x = rand() * size
    const y = rand() * size
    const r = 8 + rand() * 22
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(rand() * Math.PI * 2)
    ctx.strokeStyle = `rgba(255,255,255,${0.08 + rand() * 0.14})`
    ctx.lineWidth = 1 + rand() * 1.8
    ctx.beginPath()
    ctx.arc(0, 0, r, 0.15 * Math.PI, 0.84 * Math.PI)
    ctx.stroke()
    ctx.restore()
  }

  // 少量冰裂纹（极地冰层露头）
  for (let i = 0; i < 12; i++) {
    ctx.strokeStyle = `rgba(60,84,105,${0.025 + rand() * 0.04})`
    ctx.lineWidth = 1
    ctx.beginPath()
    let x = rand() * size
    let y = rand() * size
    ctx.moveTo(x, y)
    for (let k = 0; k < 5; k++) {
      x += (rand() - 0.5) * 50
      y += (rand() - 0.5) * 30
      ctx.lineTo(x, y)
    }
    ctx.stroke()
  }

  const tex = new THREE.CanvasTexture(canvas)
  tex.wrapS = tex.wrapT = THREE.MirroredRepeatWrapping
  tex.repeat.set(2, 2)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 8
  snowColor = tex
  return tex
}

export function getPolarSnowBumpTexture(): THREE.CanvasTexture {
  if (snowBump) return snowBump
  const size = 512
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')!
  const rand = makeRand(20261127 + 7)
  // 平坦中性灰，保证贴图边缘一致；之前用对角渐变会在 2×2 平铺处留下十字接缝
  ctx.fillStyle = '#808080'
  ctx.fillRect(0, 0, size, size)

  // 大尺度雪包：软椭圆，只负责低频法线起伏
  ctx.save()
  ctx.filter = 'blur(10px)'
  for (let i = 0; i < 26; i++) {
    const x = 24 + rand() * (size - 48)
    const y = 24 + rand() * (size - 48)
    const r = 24 + rand() * 60
    ctx.fillStyle = rand() > 0.5 ? `rgba(205,205,205,${0.15 + rand() * 0.2})` : `rgba(58,58,58,${0.12 + rand() * 0.18})`
    ctx.beginPath()
    ctx.ellipse(x, y, r, r * (0.6 + rand() * 0.7), (rand() - 0.5) * 0.5, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.restore()

  // 短、弯、不接触画布边缘的风蚀脊；避免平铺接缝变成规则网格
  for (let i = 0; i < 260; i++) {
    const x = 20 + rand() * (size - 40)
    const y = 20 + rand() * (size - 40)
    const len = 18 + rand() * 90
    const ang = -0.16 + (rand() - 0.5) * 0.42
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(ang)
    ctx.strokeStyle = `rgba(235,235,235,${0.16 + rand() * 0.24})`
    ctx.lineWidth = 1 + rand() * 3
    ctx.beginPath()
    ctx.moveTo(-len / 2, 0)
    ctx.bezierCurveTo(-len * 0.2, (rand() - 0.5) * 8, len * 0.2, (rand() - 0.5) * 8, len / 2, 0)
    ctx.stroke()
    ctx.strokeStyle = `rgba(48,48,48,${0.14 + rand() * 0.22})`
    ctx.lineWidth = 1 + rand() * 2.4
    ctx.beginPath()
    ctx.moveTo(-len / 2, 3)
    ctx.bezierCurveTo(-len * 0.2, 3 + (rand() - 0.5) * 8, len * 0.2, 3 + (rand() - 0.5) * 8, len / 2, 3)
    ctx.stroke()
    ctx.restore()
  }

  const tex = new THREE.CanvasTexture(canvas)
  tex.wrapS = tex.wrapT = THREE.MirroredRepeatWrapping
  tex.repeat.set(2, 2)
  tex.colorSpace = THREE.NoColorSpace
  snowBump = tex
  return tex
}
