import * as THREE from 'three'

/**
 * 程序化贴图工厂（尾焰 / 软圆点）
 * ------------------------------------------------------------
 * 抽出来是因为一级海平面尾焰（LaunchPlume）与二级真空尾焰（VacuumPlume）
 * 必须共用同一张"水滴"形状，只靠颜色、缩放与透明度区分 —— 两种贴图不同源，
 * 分离瞬间画面会出现"换了一团火"的割裂感。
 */

/** 软圆点：烟雾、光晕、火花共用，避免额外网络请求 */
export function makeSoftTexture(soft: number): THREE.Texture {
  const size = 64
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  if (ctx) {
    const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2)
    g.addColorStop(0, 'rgba(255,255,255,1)')
    g.addColorStop(soft, 'rgba(255,255,255,0.5)')
    g.addColorStop(1, 'rgba(255,255,255,0)')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, size, size)
  }
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.wrapS = THREE.ClampToEdgeWrapping
  tex.wrapT = THREE.ClampToEdgeWrapping
  return tex
}

/**
 * 火焰形贴图：横向余弦收边 + 纵向衰减，得到"喷口粗、尾端细"的水滴。
 * 用 sprite 而不是锥体：锥体的 UV 沿高度方向只有 1 段，
 * 渐变一旦做软，尖端 70% 的长度会被 alpha 吃掉，画面上只剩喷口处一小撮。
 */
export function makeFlameTexture(): THREE.CanvasTexture {
  const w = 128
  const h = 512
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (ctx) {
    const img = ctx.createImageData(w, h)
    for (let y = 0; y < h; y++) {
      const v = y / (h - 1)
      // 纵向：前 40% 保持全亮，之后才衰减 —— 一旦全程线性衰减，
      // 火焰的实际可见长度只有设定长度的 1/3，画面上就是"喷口下一小撮"。
      const vy = v < 0.32 ? 1 : Math.pow(1 - (v - 0.32) / 0.68, 2.1)
      // 横向：中心亮、边缘余弦收束，越往下越窄。
      // 尖端必须收成一个"点"而不是一道"横边"：加法混合下 alpha=0.02 的整行
      // 在纯黑背景上仍然是约 8/255 的可见亮度，读作一条截止线。
      const taper = Math.pow(1 - v * 0.34, 1.4)
      for (let x = 0; x < w; x++) {
        const u = (x / (w - 1)) * 2 - 1
        const halfW = (0.5 + 0.5 * Math.pow(1 - v, 0.8)) * taper
        const edge = Math.max(0, 1 - Math.abs(u) / halfW)
        const a = Math.pow(edge, 1.7) * vy
        const i = (y * w + x) * 4
        img.data[i] = 255
        img.data[i + 1] = 255
        img.data[i + 2] = 255
        img.data[i + 3] = Math.round(Math.min(1, a * 1.25) * 255)
      }
    }
    ctx.putImageData(img, 0, 0)
  }
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.minFilter = THREE.LinearFilter
  // 贴图本身两端就是 0，再显式钳边，避免缩放后采到对侧像素形成硬边
  tex.wrapS = THREE.ClampToEdgeWrapping
  tex.wrapT = THREE.ClampToEdgeWrapping
  tex.generateMipmaps = false
  return tex
}
