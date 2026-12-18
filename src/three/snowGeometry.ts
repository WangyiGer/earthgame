/**
 * 程序化雕塑雪堆与雪面 PBR 材质辅助（建模升级 · 2026-12-18）
 * ============================================================================
 * 目的：替代场景里直出 `sphereGeometry` 压扁成的「光滑肥皂块 / 白枕头」与
 *       穹顶侧面水平伸出的「飞碟雪饼」。
 * 方法：
 *   · makeSculptedSnowDriftGeo：极坐标半球网格叠加风吹脊线（迎风缓坡、背风陡坎）、
 *     多频噪声起伏与边缘贴地裙摆（y→0 渐收），消除地面硬切缝；
 *   · makeSnowDomeCapGeo：贴合半球/椭球穹顶曲面的波浪裙边雪帽，带边缘厚度
 *     与风积起伏，不再挂悬浮圆球；
 *   · getSnowDetailMaps：256² 无缝风蚀雪面 normalMap + roughnessMap（模块级缓存）。
 */
import * as THREE from 'three'
import { hash2, heightToNormalTexture, grayToTexture, tileValueNoise } from './pbrTextures'

export type SnowDetailMaps = {
  normalMap: THREE.CanvasTexture
  roughnessMap: THREE.CanvasTexture
}

let cachedSnowMaps: SnowDetailMaps | null = null

/** 共享 256² 无缝风蚀雪壳细节法线 + 粗糙度贴图（测试/SSR 环境安全返回 null） */
export function getSnowDetailMaps(): SnowDetailMaps | null {
  if (cachedSnowMaps) return cachedSnowMaps
  if (typeof document === 'undefined') return null
  const size = 256
  const hc = document.createElement('canvas')
  hc.width = hc.height = size
  const rc = document.createElement('canvas')
  rc.width = rc.height = size
  const hctx = hc.getContext('2d')!
  const rctx = rc.getContext('2d')!
  const himg = hctx.createImageData(size, size)
  const rimg = rctx.createImageData(size, size)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size
      const v = y / size
      const i = (y * size + x) * 4
      const n =
        tileValueNoise(u, v, 6, 6, 0x31a7) * 0.52 +
        tileValueNoise(u, v, 14, 14, 0x31a8) * 0.32 +
        tileValueNoise(u, v, 36, 36, 0x31a9) * 0.16
      // 沿风向压出的风蚀雪棱（sastrugi）
      const sastrugi = 0.5 + 0.5 * Math.sin((v * 16 + n * 3.2) * Math.PI * 2)
      const hv = Math.min(0.95, Math.max(0.05, 0.44 + (n - 0.5) * 0.62 + (sastrugi - 0.5) * 0.2))
      const rv = Math.min(0.99, Math.max(0.74, 0.87 + (n - 0.5) * 0.18 + (hash2(x, y, 0x31b0) - 0.5) * 0.05))
      const h8 = Math.round(hv * 255)
      const r8 = Math.round(rv * 255)
      himg.data[i] = himg.data[i + 1] = himg.data[i + 2] = h8
      himg.data[i + 3] = 255
      rimg.data[i] = rimg.data[i + 1] = rimg.data[i + 2] = r8
      rimg.data[i + 3] = 255
    }
  }
  hctx.putImageData(himg, 0, 0)
  rctx.putImageData(rimg, 0, 0)
  const normalMap = heightToNormalTexture(hc, 1.05, THREE.RepeatWrapping, 4)
  normalMap.repeat.set(2, 2)
  const roughnessMap = grayToTexture(rc, THREE.RepeatWrapping, 4)
  roughnessMap.repeat.set(2, 2)
  cachedSnowMaps = { normalMap, roughnessMap }
  return cachedSnowMaps
}

/**
 * 雕塑感风积雪丘几何（单位半径，底面贴 y=0）：
 * 迎风侧缓坡、背风侧略收陡脊，叠加平滑风吹起伏与边缘贴地裙摆，
 * 避免直接用球体压扁带来的「光滑枕头感」，同时保证无尖锐折痕。
 */
export function makeSculptedSnowDriftGeo(segU = 24, segV = 12, seed = 1): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(1, segU, segV, 0, Math.PI * 2, 0, Math.PI / 2)
  const pos = geo.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const y = pos.getY(i)
    const z = pos.getZ(i)
    const r = Math.hypot(x, z)
    const a = Math.atan2(z, x)
    // 风向不对称：迎风缓坡拉长，背风微收束
    const windSkew = 1 + 0.12 * Math.cos(a + seed * 0.7) - 0.05 * Math.sin(a * 2 + seed)
    const ripple =
      0.045 * Math.sin(a * 3 + seed * 1.3 + r * 2.6) +
      0.028 * Math.cos(a * 5 - seed * 0.9 + r * 4.2) +
      0.022 * Math.sin(x * 4.2 + z * 3.6 + seed * 2.1)
    // 边缘平缓贴地（r→1 时光滑落回 0，无折角）
    const skirt = Math.max(0, 1 - r * r)
    const nx = x * windSkew
    const nz = z * windSkew
    const crest = Math.pow(skirt, 1.05) * (1 + ripple * 1.5)
    // 柔和偏心风脊（用 smooth 平方衰减替代 abs 折痕）
    const dRidge = z * 1.1 - 0.16 * Math.sin(x * 2.2 + seed)
    const ridge = Math.exp(-dRidge * dRidge * 3.2) * 0.12 * skirt
    const ny = Math.max(0, (crest + ridge) * (y > 0.001 ? 1 : 0))
    pos.setXYZ(i, nx, ny, nz)
  }
  pos.needsUpdate = true
  geo.computeVertexNormals()
  return geo
}

/**
 * 贴合穹顶外壳的波浪裙边雪帽：
 * 沿方位角给出随风起伏的覆盖角 cap(θ) 与雪层厚度，
 * 外缘平滑贴回穹顶表面，消除旧版水平球体伸出的「飞碟圈」。
 */
export function makeSnowDomeCapGeo(
  rx: number,
  ry: number,
  cap = 0.27,
  segU = 40,
  segV = 12,
  seed = 1,
): THREE.BufferGeometry {
  const positions: number[] = []
  const uvs: number[] = []
  const indices: number[] = []
  const baseCap = Math.PI * cap
  for (let iv = 0; iv <= segV; iv++) {
    const v = iv / segV // 0=顶点, 1=雪帽下缘
    for (let iu = 0; iu <= segU; iu++) {
      const u = iu / segU
      const a = u * Math.PI * 2
      // 下缘波浪起伏：模拟风雪沿着穹壳滑落形成的自然雪线
      const lobe =
        0.042 * Math.sin(a * 5 + seed * 1.7) +
        0.026 * Math.cos(a * 9 - seed * 0.8) +
        0.015 * Math.sin(a * 14 + seed * 2.3)
      const capA = Math.max(0.18, baseCap + lobe * v)
      const theta = v * capA
      // 雪层在中部微隆起，下缘平滑收薄贴回穹壳
      const edgeFade = Math.sin(Math.min(1, (1 - v) * 3.5) * (Math.PI / 2))
      const driftBump = 0.04 + 0.06 * (0.5 + 0.5 * Math.sin(a * 4 + v * 3.0 + seed))
      const thick = (0.04 + driftBump) * edgeFade
      const sinT = Math.sin(theta)
      const cosT = Math.cos(theta)
      const px = sinT * Math.cos(a) * (rx + thick)
      const pz = sinT * Math.sin(a) * (rx + thick)
      const py = cosT * (ry + thick)
      positions.push(px, py, pz)
      uvs.push(u * 2, v)
    }
  }
  const stride = segU + 1
  for (let iv = 0; iv < segV; iv++) {
    for (let iu = 0; iu < segU; iu++) {
      const a = iv * stride + iu
      const b = a + 1
      const c = a + stride
      const d = c + 1
      indices.push(a, c, b, b, c, d)
    }
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}
