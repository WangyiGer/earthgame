/**
 * 程序化 PBR 贴图辅助（贴图级细节补全 · 2026-12-18）
 * ==================================================
 * 不新增依赖、不新增 draw call，只把已有程序化乘色画布/噪声场转成标准 PBR 贴图：
 *   · heightCanvasToNormal：灰度高度画布 → 切线空间法线贴图（OpenGL +Y，3×3 Sobel，自动回绕平铺）；
 *   · canvasToNormalTexture / grayCanvasToTexture：统一 NoColorSpace、wrap、anisotropy；
 *   · tileValueNoise / hash2：无缝可平铺 value-noise，用于雪面霜壳、车漆霜污等细节高度场。
 * 所有贴图在标准材质上通过 normalMap / normalScale / roughnessMap 生效。
 */
import * as THREE from 'three'

/** 整数哈希 → [0,1) */
export function hash2(ix: number, iy: number, seed: number): number {
  let h = Math.imul(ix | 0, 374761393) ^ Math.imul(iy | 0, 668265263) ^ Math.imul(seed | 0, 1442695041)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  h ^= h >>> 16
  return (h >>> 0) / 4294967296
}

/**
 * 无缝平铺 value-noise：u,v ∈ [0,1)，freqX/freqY 为格点数（整数），输出在 0..1 周期连续。
 */
export function tileValueNoise(u: number, v: number, freqX: number, freqY: number, seed: number): number {
  const x = u * freqX
  const y = v * freqY
  const x0 = Math.floor(x)
  const y0 = Math.floor(y)
  const fx = x - x0
  const fy = y - y0
  const sx = fx * fx * (3 - 2 * fx)
  const sy = fy * fy * (3 - 2 * fy)
  const w = (ix: number, iy: number) =>
    hash2(((ix % freqX) + freqX) % freqX, ((iy % freqY) + freqY) % freqY, seed)
  const a = w(x0, y0) * (1 - sx) + w(x0 + 1, y0) * sx
  const b = w(x0, y0 + 1) * (1 - sx) + w(x0 + 1, y0 + 1) * sx
  return a * (1 - sy) + b * sy
}

/**
 * 灰度高度画布 → 切线空间法线贴图（输出新画布，RGB 编码 n*0.5+0.5）。
 * 高度取样按画布尺寸回绕，保证 RepeatWrapping 贴图接缝处法线连续。
 * 画布 y 向下，Three 默认 flipY 对应 v 向上，因此 ny = +dy（OpenGL 法线贴图绿通道向上）。
 */
export function heightCanvasToNormal(height: HTMLCanvasElement, strength = 1.2): HTMLCanvasElement {
  const w = height.width
  const h = height.height
  const src = height.getContext('2d')!.getImageData(0, 0, w, h).data
  const out = document.createElement('canvas')
  out.width = w
  out.height = h
  const octx = out.getContext('2d')!
  const img = octx.createImageData(w, h)
  const H = (x: number, y: number) => src[(((y + h) % h) * w + ((x + w) % w)) * 4] / 255
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = H(x - 1, y - 1)
      const t = H(x, y - 1)
      const tr = H(x + 1, y - 1)
      const l = H(x - 1, y)
      const r = H(x + 1, y)
      const bl = H(x - 1, y + 1)
      const b = H(x, y + 1)
      const br = H(x + 1, y + 1)
      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength
      let nx = -dx
      let ny = dy
      let nz = 1
      const inv = 1 / Math.hypot(nx, ny, nz)
      nx *= inv
      ny *= inv
      nz *= inv
      const i = (y * w + x) * 4
      img.data[i] = Math.round((nx * 0.5 + 0.5) * 255)
      img.data[i + 1] = Math.round((ny * 0.5 + 0.5) * 255)
      img.data[i + 2] = Math.round((nz * 0.5 + 0.5) * 255)
      img.data[i + 3] = 255
    }
  }
  octx.putImageData(img, 0, 0)
  return out
}

/** 高度画布 → 法线 CanvasTexture（NoColorSpace） */
export function heightToNormalTexture(
  height: HTMLCanvasElement,
  strength: number,
  wrap: THREE.Wrapping = THREE.RepeatWrapping,
  anisotropy = 4,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(heightCanvasToNormal(height, strength))
  tex.colorSpace = THREE.NoColorSpace
  tex.wrapS = tex.wrapT = wrap
  tex.anisotropy = anisotropy
  return tex
}

/** 灰度画布（粗糙度等数据贴图）→ CanvasTexture（NoColorSpace） */
export function grayToTexture(
  gray: HTMLCanvasElement,
  wrap: THREE.Wrapping = THREE.RepeatWrapping,
  anisotropy = 4,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(gray)
  tex.colorSpace = THREE.NoColorSpace
  tex.wrapS = tex.wrapT = wrap
  tex.anisotropy = anisotropy
  return tex
}