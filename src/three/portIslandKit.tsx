/* eslint-disable react-refresh/only-export-components -- 3D 零件/工具模块：组件与常量函数同文件导出，非 HMR 边界 */
/**
 * 港区人工岛 · 共享材质与地面贴花：配色常量 / SHOW_PORT_STATIC_BUILDINGS / PORT_FUNCTIONAL_BUILDINGS / useAlloy / GlowStrip / 停机坪与警示带贴图 / HazardBand
 * 自 EarthPortIsland.tsx 拆出（2026-12-18），对外经 EarthPortIsland.tsx 统一再导出。
 */

import { useMemo } from 'react'
import * as THREE from 'three'
import { grayToTexture, heightToNormalTexture, tileValueNoise } from './pbrTextures'

export const ALLOY = '#3a4550'

export const ALLOY_DARK = '#2b3640'

export const STEEL = '#232d38'

export const CYAN = '#35e0ff'

export const GOLD = '#ffd9a0'

export /**
 * 地球主场景不再放静态建筑群：tank / dome / hangar / tower / shed 只保留在展示间。
 * 仅保留太空电梯气闸与发射工位这些功能设施；港区地面和动态设施不变。
 * 需要回看整组建筑时，把下面开关改回 true。
 *
 * §304：独立的港区观察视图（`?view=port`，PortScene）通过 `full` 开关恢复全部
 * 静态建筑 + UEG 基地核心区——那才是港区原本的完整外观；地球宏观轨道场景仍
 * 维持 §275 的「主场景不放建筑群」。
 */
const SHOW_PORT_STATIC_BUILDINGS = false

export const PORT_FUNCTIONAL_BUILDINGS = new Set(['airlock', 'pad', 'pad-launch'])

export function useAlloy(color: string, metalness = 0.72, roughness = 0.48) {
  return useMemo(
    () => new THREE.MeshStandardMaterial({ color, metalness, roughness }),
    [color, metalness, roughness],
  )
}

export /** 发光窗带/灯带（无光照，加色混合） */
function GlowStrip({
  position,
  size,
  color = CYAN,
  opacity = 0.85,
}: {
  position: [number, number, number]
  size: [number, number, number]
  color?: string
  opacity?: number
}) {
  return (
    <mesh position={position} raycast={() => null}>
      <boxGeometry args={size} />
      <meshBasicMaterial color={color} transparent opacity={opacity} blending={THREE.AdditiveBlending} depthWrite={false} />
    </mesh>
  )
}

/* ---------------- 港区地面层：铺装贴图 / 标线 / 落位坪 / 道具 / 灯塔（2026-11-29） ---------------- */

let apronTex: THREE.CanvasTexture | null = null

export /**
 * 港区混凝土板块铺装（RepeatWrapping 平铺到地面 mesh）。
 * 一整张贴图 = 24m（2×2 板块，单板 12m），带板缝、锚栓、污渍与轮胎磨痕。
 */
function getApronTex(): THREE.CanvasTexture {
  if (apronTex) return apronTex
  const c = document.createElement('canvas')
  c.width = c.height = 512
  const ctx = c.getContext('2d')!
  ctx.fillStyle = '#313c46'
  ctx.fillRect(0, 0, 512, 512)
  // 2×2 板块轻微色差（湿混凝土灰蓝基调，压暗以抵消港区的强日照）
  for (let gx = 0; gx < 2; gx++) {
    for (let gy = 0; gy < 2; gy++) {
      const t = ((gx * 7 + gy * 13) % 4) * 4
      ctx.fillStyle = `rgb(${50 + t},${60 + t},${70 + t})`
      ctx.fillRect(gx * 256 + 2, gy * 256 + 2, 252, 252)
    }
  }
  // 板缝
  ctx.strokeStyle = '#28323b'
  ctx.lineWidth = 4
  ctx.beginPath()
  for (let i = 0; i <= 2; i++) {
    ctx.moveTo(i * 256 + 0.5, 0)
    ctx.lineTo(i * 256 + 0.5, 512)
    ctx.moveTo(0, i * 256 + 0.5)
    ctx.lineTo(512, i * 256 + 0.5)
  }
  ctx.stroke()
  // 角部锚栓
  ctx.fillStyle = '#56646f'
  for (let gx = 0; gx < 2; gx++) {
    for (let gy = 0; gy < 2; gy++) ctx.fillRect(gx * 256 + 12, gy * 256 + 12, 8, 8)
  }
  // 确定性污渍（油渍/锈渍晕）
  let seed = 20261129
  const rnd = () => {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
  for (let i = 0; i < 30; i++) {
    const x = rnd() * 512
    const y = rnd() * 512
    const r = 6 + rnd() * 52
    const g = ctx.createRadialGradient(x, y, 0, x, y, r)
    g.addColorStop(0, `rgba(16,22,28,${(0.04 + rnd() * 0.09).toFixed(3)})`)
    g.addColorStop(1, 'rgba(16,22,28,0)')
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.fill()
  }
  // 轮胎磨痕（浅色擦线）
  for (let i = 0; i < 8; i++) {
    ctx.strokeStyle = `rgba(148,160,170,${(0.05 + rnd() * 0.06).toFixed(3)})`
    ctx.lineWidth = 3 + rnd() * 5
    ctx.beginPath()
    const x0 = rnd() * 512
    const y0 = rnd() * 512
    ctx.moveTo(x0, y0)
    ctx.lineTo(x0 + (rnd() - 0.5) * 260, y0 + (rnd() - 0.5) * 260)
    ctx.stroke()
  }
  apronTex = new THREE.CanvasTexture(c)
  apronTex.wrapS = apronTex.wrapT = THREE.RepeatWrapping
  apronTex.colorSpace = THREE.SRGBColorSpace
  return apronTex
}

let apronPbr: { normalMap: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture } | null = null

export /**
 * 港区混凝土铺装 PBR 贴图组（512² 独立法线 + 粗糙度，复用 getApronTex 画布派生）：
 *   · 高度：板缝/暗污渍下沉、锚栓与浅擦痕略抬、混凝土表面高频浆面起伏；
 *   · 粗糙度：常态混凝土 0.86±0.06，低频 value-noise 生成的薄霜/结冰斑块降到 0.46，
 *     暗油渍/水渍压到 0.50，让大片地坪在斜光与太阳高光下出现干湿/霜冻反光差。
 * 贴图随地面 mesh 平铺，repeat 由调用方按 24m 板块口径同步为 map.repeat。
 */
function getApronPbrMaps(): { normalMap: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture } {
  if (apronPbr) return apronPbr
  const src = getApronTex().image as HTMLCanvasElement
  const W = 512
  const H = 512
  const data = src.getContext('2d')!.getImageData(0, 0, W, H).data
  const hc = document.createElement('canvas')
  hc.width = W
  hc.height = H
  const rc = document.createElement('canvas')
  rc.width = W
  rc.height = H
  const hctx = hc.getContext('2d')!
  const rctx = rc.getContext('2d')!
  const himg = hctx.createImageData(W, H)
  const rimg = rctx.createImageData(W, H)
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const u = x / W
      const v = y / H
      const i = (y * W + x) * 4
      const l = (0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]) / 255
      const micro = tileValueNoise(u, v, 48, 48, 0x2a71)
      const macro = tileValueNoise(u, v, 4, 4, 0x9f13)
      let hv = 0.48 + (l - 0.245) * 1.1 + (micro - 0.5) * 0.08
      if (l < 0.18) hv -= 0.12
      hv = Math.min(0.95, Math.max(0.05, hv))
      const ft = Math.min(1, Math.max(0, (macro - 0.56) / 0.2))
      const frost = ft * ft * (3 - 2 * ft)
      let rv = (0.86 + (micro - 0.5) * 0.12) * (1 - frost) + 0.46 * frost
      if (l < 0.17) rv = Math.min(rv, 0.5)
      rv = Math.min(0.98, Math.max(0.32, rv))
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
  apronPbr = {
    normalMap: heightToNormalTexture(hc, 1.2, THREE.RepeatWrapping, 4),
    roughnessMap: grayToTexture(rc, THREE.RepeatWrapping, 4),
  }
  return apronPbr
}

let hazardTex: THREE.CanvasTexture | null = null

export /** 黄黑斜纹警示带（条带 UV 全跨拉伸：12.4m 带约 8 组斜纹） */
function getHazardTex(): THREE.CanvasTexture {
  if (hazardTex) return hazardTex
  const c = document.createElement('canvas')
  c.width = 128
  c.height = 16
  const ctx = c.getContext('2d')!
  for (let x = 0; x < 8; x++) {
    ctx.fillStyle = x % 2 ? '#1c2228' : '#d98a1c'
    ctx.beginPath()
    ctx.moveTo(x * 16, 0)
    ctx.lineTo(x * 16 + 16, 0)
    ctx.lineTo(x * 16 + 8, 16)
    ctx.lineTo(x * 16 - 8, 16)
    ctx.closePath()
    ctx.fill()
  }
  hazardTex = new THREE.CanvasTexture(c)
  hazardTex.wrapS = hazardTex.wrapT = THREE.RepeatWrapping
  hazardTex.colorSpace = THREE.SRGBColorSpace
  return hazardTex
}

let padDecalTex: THREE.CanvasTexture | null = null

export /** 电梯落位坪标线：外实线圈 + 虚线环 + 内圈 + 四向刻度 + 「E-01」编号 + 四角角标 */
function getPadDecalTex(): THREE.CanvasTexture {
  if (padDecalTex) return padDecalTex
  const c = document.createElement('canvas')
  c.width = c.height = 1024
  const ctx = c.getContext('2d')!
  ctx.clearRect(0, 0, 1024, 1024)
  const cx = 512
  ctx.strokeStyle = '#dfe8ee'
  // 外实线双圈
  ctx.lineWidth = 20
  ctx.beginPath()
  ctx.arc(cx, cx, 452, 0, Math.PI * 2)
  ctx.stroke()
  ctx.lineWidth = 12
  ctx.beginPath()
  ctx.arc(cx, cx, 300, 0, Math.PI * 2)
  ctx.stroke()
  // 中虚线环
  ctx.setLineDash([34, 26])
  ctx.lineWidth = 10
  ctx.beginPath()
  ctx.arc(cx, cx, 386, 0, Math.PI * 2)
  ctx.stroke()
  ctx.setLineDash([])
  // 四向刻度短线
  ctx.lineWidth = 14
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2
    ctx.beginPath()
    ctx.moveTo(cx + Math.cos(a) * 306, cx + Math.sin(a) * 306)
    ctx.lineTo(cx + Math.cos(a) * 262, cx + Math.sin(a) * 262)
    ctx.stroke()
  }
  // 中央编号
  ctx.fillStyle = '#e8eef4'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = 'bold 190px Arial'
  ctx.fillText('E-01', cx, cx - 30)
  ctx.font = '44px Arial'
  ctx.fillStyle = '#9fb4c4'
  ctx.fillText('ELEVATOR GROUND STATION', cx, cx + 102)
  // 四角 L 形角标
  const L = 120
  const o = 26
  ctx.lineWidth = 16
  for (const [sx, sy] of [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ] as const) {
    const x = sx > 0 ? 1024 - o : o
    const y = sy > 0 ? 1024 - o : o
    ctx.beginPath()
    ctx.moveTo(x, y + sy * L)
    ctx.lineTo(x, y)
    ctx.lineTo(x + sx * L, y)
    ctx.stroke()
  }
  padDecalTex = new THREE.CanvasTexture(c)
  padDecalTex.colorSpace = THREE.SRGBColorSpace
  return padDecalTex
}

export /** 黄黑警示条带（贴地薄盒；rep = 纹理沿长度重复组数，正反馈抗锯齿无） */
function HazardBand({
  position,
  size,
  rotY = 0,
  rep = 8,
}: {
  position: [number, number, number]
  size: [number, number, number]
  rotY?: number
  rep?: number
}) {
  const tex = useMemo(() => {
    const t = getHazardTex().clone()
    t.needsUpdate = true
    t.repeat.set(Math.max(0.25, rep), 1)
    return t
  }, [rep])
  return (
    <mesh position={position} rotation={[0, rotY, 0]} raycast={() => null}>
      <boxGeometry args={size} />
      <meshStandardMaterial map={tex} roughness={0.82} metalness={0.08} polygonOffset polygonOffsetFactor={-1} />
    </mesh>
  )
}
