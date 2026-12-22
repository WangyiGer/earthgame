/* eslint-disable react-refresh/only-export-components -- 3D 零件/工具模块：组件与常量函数同文件导出，非 HMR 边界 */
import { useMemo } from 'react'
import * as THREE from 'three'
import { heightAt } from './terrainMath'
import { padGroundMaps } from './rocket/rocketTextures'
import { useDisposeOnUnmount } from './useDisposeOnUnmount'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

/**
 * 月面基地核心区 · 圆形场坪铺装（用户「圆形图」原型，2026-11-06）
 * ----------------------------------------------------------------
 * 视觉分工（隔离实验后的诊断结论）：
 *   · 外围 LunaTerrain 220 单位：industrial_* 平铺工业场坪，repeat=16；
 *   · 核心区本层 56 单位：pad_* 单张俯视圆形场坪，repeat=1。
 *   两层图案不同、相位无关，避免早先「同一张图、不同 repeat + 不同 UV 原点」
 *   错相位叠加把近景糊成均匀细纹；同时真正还原 ground_plan.png 的中央
 *   圆形基座 / X 形黄黑虚线车道 / 环形跑道 / 停机位 / 矩形装卸平台构图。
 *
 * 本层仍是**纯视觉叠加**，不替代地形材质、不改 heightAt / 地形几何 / 碰撞：
 *   · 几何顶点 y = heightAt(x,z) + 0.016（仅 1.6cm 抬升，避免 z-fighting）
 *   · raycast 关闭 → 不干扰建造射线（只命中 build-ground-luna）
 *   · 不在 layer 2 → 不影响 FpsBuildGhost
 *   · 边缘用 alphaMap 径向渐隐，与外围工业场坪自然过渡，无硬切边
 *
 * makePadMaps() 的 albedo/normal/rough 生成逻辑保留作一键回退，当前仅用 alpha。
 */

const S = 1024
/** 铺装覆盖的世界尺寸（覆盖核心可建区） */
const PAD_SIZE = 56
/** 中心：略微偏 -Z，对齐玩家可建矩形 x∈[-28,28], z∈[-28,16] 的中心 */
export const PAD_CENTER: [number, number] = [0, -6]
const PAD_SEG = 96
const Y_OFFSET = 0.016

/**
 * 场坪视觉边缘半径（米）：alpha 渐隐从 0.34→0.49（画布 uv）线性铺到 56m 上。
 * PadBerm 的内趾必须落在这条线之外，否则土坡会从场坪金属面上「长出来」，
 * 把渐隐带整条遮掉，边缘反而变成硬切。
 */
export const PAD_EDGE_R = 0.49 * PAD_SIZE

/**
 * 圆形场坪边界半径（世界单位）。
 * 由 ground_plan.png 结构方差剖面测得：中央结构化圆形场坪延伸到约
 * r≈300/1024（1024 画布）→ 世界半径 ≈ 16.4；圆形黄黑警示环带约在 17.9。
 * 引导灯放在这条边界上，勾勒停机坪轮廓。
 */
const GUIDE_RADIUS = 16.5
/** 边缘引导灯数量（8 盏 = 均匀八角轮廓） */
const GUIDE_COUNT = 8
/** 贴地发光贴片略微高于铺装层，避免 z-fighting */
const GUIDE_Y = Y_OFFSET + 0.02

/** 生成一张柔和的径向发光贴片（琥珀色），用于月夜勾勒场坪边界 */
function makeGlowTexture(): THREE.Texture {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const ctx = c.getContext('2d')!
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
  // 中心实、外缘透明，柔和光晕
  g.addColorStop(0.0, 'rgba(255,224,150,1.0)')
  g.addColorStop(0.25, 'rgba(255,200,110,0.85)')
  g.addColorStop(0.55, 'rgba(255,170,70,0.35)')
  g.addColorStop(1.0, 'rgba(255,150,50,0.0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 128, 128)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 4
  return t
}

/** 圆形场坪边缘引导地灯：8 盏贴地发光的琥珀色光斑 + 一圈低亮发光环，月夜可见、勾勒停机坪轮廓
 *  §BV：8 张光斑面片烘焙进同一几何 → 1 mesh / 1 材质（原来 8 个 mesh 各带一个内联材质实例） */
function PadGuideLights({ glow }: { glow: THREE.Texture }) {
  const ringGeo = useMemo(
    () => new THREE.RingGeometry(GUIDE_RADIUS - 0.9, GUIDE_RADIUS + 0.9, 96),
    [],
  )
  // 8 盏光斑合并：面片先绕 X 躺平（与逐盏 mesh 的 rotation=[-π/2,0,0] 等价）再平移到各自贴地位置
  const discGeo = useMemo(() => {
    const geos: THREE.BufferGeometry[] = []
    for (let i = 0; i < GUIDE_COUNT; i++) {
      const a = (i / GUIDE_COUNT) * Math.PI * 2
      const x = Math.cos(a) * GUIDE_RADIUS
      const z = Math.sin(a) * GUIDE_RADIUS
      // 世界坐标（本 group 已偏移 PAD_CENTER）
      const wx = x + PAD_CENTER[0]
      const wz = z + PAD_CENTER[1]
      geos.push(new THREE.PlaneGeometry(4.6, 4.6).rotateX(-Math.PI / 2).translate(x, heightAt(wx, wz) + GUIDE_Y, z))
    }
    const merged = mergeGeometries(geos, false)
    geos.forEach((g) => g.dispose())
    return merged ?? new THREE.PlaneGeometry(4.6, 4.6)
  }, [])
  useDisposeOnUnmount(discGeo, ringGeo)
  // 发光环贴合场坪中心地面（group 已偏移 PAD_CENTER，y 用世界地面高度）
  const ringY = useMemo(() => heightAt(PAD_CENTER[0], PAD_CENTER[1]) + GUIDE_Y, [])

  return (
    <group name="pad-guide-lights" position={[PAD_CENTER[0], 0, PAD_CENTER[1]]}>
      {/* 低亮发光环：一眼勾勒出圆形停机坪边界 */}
      <mesh
        geometry={ringGeo}
        position={[0, ringY, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        raycast={() => null}
      >
        <meshBasicMaterial
          color={'#ffcf80'}
          transparent
          opacity={0.5}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
          side={THREE.DoubleSide}
        />
      </mesh>
      {/* 8 盏边缘光斑（合并为单 mesh）：细节点缀 */}
      <mesh geometry={discGeo} raycast={() => null}>
        <meshBasicMaterial
          map={glow}
          transparent
          opacity={0.95}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
    </group>
  )
}


interface PadMaps {
  albedo: THREE.CanvasTexture
  normal: THREE.CanvasTexture
  roughness: THREE.CanvasTexture
  alpha: THREE.CanvasTexture
}

/**
 * §CH 模块级缓存：返航/重挂 LunaScene 时场坪 4 张画布（1024² × 4，含 4.2 万颗颗粒与
 * 1024² 高度→法线 Sobel）整块重算约 340ms（makePadMaps 165 + hv 174）。画布内容只依赖
 * 固定种子的程序化绘制，与组件实例无关，且卸载时只 dispose 贴图（GPU 侧），画布本身可复用。
 */
interface PadCanvases {
  albedo: HTMLCanvasElement
  normal: HTMLCanvasElement
  rough: HTMLCanvasElement
  alpha: HTMLCanvasElement
}
let padCanvasCache: PadCanvases | null = null

function newCanvas(): HTMLCanvasElement {
  const c = document.createElement('canvas')
  c.width = c.height = S
  return c
}

function ctxOf(c: HTMLCanvasElement): CanvasRenderingContext2D {
  return c.getContext('2d')!
}

function toTexture(c: HTMLCanvasElement, srgb = false): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c)
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping
  t.anisotropy = 8
  if (srgb) t.colorSpace = THREE.SRGBColorSpace
  return t
}

/** §CH：每次挂载只从缓存画布新建 CanvasTexture（GPU 上传在首帧按需发生），画布内容全局只算一次 */
function makePadMaps(): PadMaps {
  if (!padCanvasCache) padCanvasCache = buildPadCanvases()
  const c = padCanvasCache
  return {
    albedo: toTexture(c.albedo, true),
    normal: toTexture(c.normal),
    roughness: toTexture(c.rough),
    alpha: toTexture(c.alpha),
  }
}

/** 程序化生成四张对齐的 PBR 贴图画布（结果由 padCanvasCache 持有） */
function buildPadCanvases(): PadCanvases {
  const albedo = newCanvas()
  const height = newCanvas()
  const rough = newCanvas()
  const alpha = newCanvas()
  const a = ctxOf(albedo)
  const h = ctxOf(height)
  const r = ctxOf(rough)
  const m = ctxOf(alpha)

  // ---- 1. 底色：被压实的灰暗混凝土 / 月壤 ----
  a.fillStyle = '#3a4047'; a.fillRect(0, 0, S, S)
  h.fillStyle = '#808080'; h.fillRect(0, 0, S, S) // 中灰 = 零高度
  r.fillStyle = '#e0e0e0'; r.fillRect(0, 0, S, S) // 0.88
  m.fillStyle = '#000000'; m.fillRect(0, 0, S, S) // 默认透明

  // 低频斑驳（浇筑批次 / 积水痕）
  let seed = 20261106
  const rand = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  for (let i = 0; i < 46; i++) {
    const x = rand() * S, y = rand() * S, rad = 40 + rand() * 150
    const g = a.createRadialGradient(x, y, 0, x, y, rad)
    const dark = rand() > 0.5
    g.addColorStop(0, dark ? 'rgba(18,22,26,0.20)' : 'rgba(120,130,140,0.10)')
    g.addColorStop(1, 'rgba(0,0,0,0)')
    a.fillStyle = g
    a.beginPath(); a.arc(x, y, rad, 0, Math.PI * 2); a.fill()
  }

  // 细颗粒（压实月壤 / 混凝土骨料）
  for (let i = 0; i < 42000; i++) {
    const x = rand() * S, y = rand() * S
    const v = rand()
    a.fillStyle = v > 0.5 ? 'rgba(150,158,166,0.10)' : 'rgba(12,16,20,0.14)'
    a.fillRect(x, y, 1 + rand() * 1.6, 1 + rand() * 1.6)
    h.fillStyle = v > 0.5 ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.12)'
    h.fillRect(x, y, 1.6, 1.6)
  }

  // ---- 2. 轮胎压痕：两条贯穿场坪的重车车辙 + 横向胎纹 ----
  const trackYs = [S * 0.30, S * 0.70]
  for (const ty of trackYs) {
    a.fillStyle = 'rgba(20,24,28,0.42)'
    a.fillRect(0, ty - 19, S, 38)
    h.fillStyle = 'rgba(0,0,0,0.34)' // 凹陷
    h.fillRect(0, ty - 19, S, 38)
    r.fillStyle = 'rgba(255,255,255,0.10)' // 压实后更粗糙
    r.fillRect(0, ty - 19, S, 38)
    // 胎面横纹
    for (let x = 0; x < S; x += 26) {
      a.fillStyle = 'rgba(10,13,16,0.30)'
      a.fillRect(x, ty - 17, 9, 34)
      h.fillStyle = 'rgba(0,0,0,0.16)'
      h.fillRect(x, ty - 17, 9, 34)
    }
  }

  // ---- 3. 中心停机坪：菱形防滑钢板网格 ----
  const cx = S / 2, cy = S / 2, padR = S * 0.27
  a.save(); h.save(); r.save()
  a.beginPath(); a.arc(cx, cy, padR, 0, Math.PI * 2); a.clip()
  h.beginPath(); h.arc(cx, cy, padR, 0, Math.PI * 2); h.clip()
  r.beginPath(); r.arc(cx, cy, padR, 0, Math.PI * 2); r.clip()
  a.fillStyle = '#434b54'; a.fillRect(cx - padR, cy - padR, padR * 2, padR * 2)
  h.fillStyle = '#8c8c8c'; h.fillRect(cx - padR, cy - padR, padR * 2, padR * 2)
  r.fillStyle = '#949494'; r.fillRect(cx - padR, cy - padR, padR * 2, padR * 2) // 钢板更光滑
  // 菱形防滑纹（两组 ±45° 交叉线）
  a.lineWidth = 2
  for (let d = -S; d < S * 2; d += 22) {
    a.strokeStyle = 'rgba(150,160,170,0.30)'
    h.strokeStyle = 'rgba(255,255,255,0.34)' // 凸纹
    a.beginPath(); a.moveTo(d, 0); a.lineTo(d + S, S); a.stroke()
    h.beginPath(); h.moveTo(d, 0); h.lineTo(d + S, S); h.stroke()
    a.strokeStyle = 'rgba(14,18,22,0.28)'
    h.strokeStyle = 'rgba(0,0,0,0.18)'
    a.beginPath(); a.moveTo(d, S); a.lineTo(d + S, 0); a.stroke()
    h.beginPath(); h.moveTo(d, S); h.lineTo(d + S, 0); h.stroke()
  }
  // 拼接板缝 + 铆钉
  a.strokeStyle = 'rgba(10,14,18,0.55)'; a.lineWidth = 4
  h.strokeStyle = 'rgba(0,0,0,0.40)'; h.lineWidth = 4
  for (const q of [-padR / 2, 0, padR / 2]) {
    a.beginPath(); a.moveTo(cx + q, cy - padR); a.lineTo(cx + q, cy + padR); a.stroke()
    a.beginPath(); a.moveTo(cx - padR, cy + q); a.lineTo(cx + padR, cy + q); a.stroke()
    h.beginPath(); h.moveTo(cx + q, cy - padR); h.lineTo(cx + q, cy + padR); h.stroke()
    h.beginPath(); h.moveTo(cx - padR, cy + q); h.lineTo(cx + padR, cy + q); h.stroke()
  }
  for (let gx = -2; gx <= 2; gx++) {
    for (let gy = -2; gy <= 2; gy++) {
      const px = cx + gx * (padR / 2), py = cy + gy * (padR / 2)
      a.fillStyle = 'rgba(170,178,186,0.55)'
      a.beginPath(); a.arc(px, py, 3, 0, Math.PI * 2); a.fill()
      h.fillStyle = 'rgba(255,255,255,0.5)'
      h.beginPath(); h.arc(px, py, 3, 0, Math.PI * 2); h.fill()
    }
  }
  a.restore(); h.restore(); r.restore()

  // ---- 4. 黄黑 45° 警示环带（只描「环」，不能裁成实心圆盘） ----
  // 踩坑：早先用 arc(bandR1).clip() 后铺满斜纹，会把整块停机坪刷成亮黄，
  // 完全盖掉防滑网格/车辙，也违背「灰暗压实混凝土」的底色目标。
  const bandR0 = S * 0.285, bandR1 = S * 0.355
  const stripe = document.createElement('canvas')
  stripe.width = stripe.height = 40
  const sc = stripe.getContext('2d')!
  sc.fillStyle = '#e0b62f'; sc.fillRect(0, 0, 40, 40)
  sc.fillStyle = '#12161b'
  for (let d = -40; d < 80; d += 40) {
    sc.beginPath()
    sc.moveTo(d, 40); sc.lineTo(d + 20, 0); sc.lineTo(d + 40, 0); sc.lineTo(d + 20, 40)
    sc.closePath(); sc.fill()
  }
  const pattern = a.createPattern(stripe, 'repeat')
  const bandMid = (bandR0 + bandR1) / 2
  const bandW = bandR1 - bandR0
  if (pattern) {
    a.save()
    a.strokeStyle = pattern
    a.lineWidth = bandW
    a.beginPath(); a.arc(cx, cy, bandMid, 0, Math.PI * 2); a.stroke()
    a.restore()
  }
  h.strokeStyle = 'rgba(255,255,255,0.20)'; h.lineWidth = bandW
  h.beginPath(); h.arc(cx, cy, bandMid, 0, Math.PI * 2); h.stroke()
  r.strokeStyle = 'rgba(150,150,150,0.60)'; r.lineWidth = bandW
  r.beginPath(); r.arc(cx, cy, bandMid, 0, Math.PI * 2); r.stroke()
  // 环带内外各一道细金属压边，强化「工程场坪」而非「油漆地毯」
  a.strokeStyle = 'rgba(190,202,212,0.55)'; a.lineWidth = 3
  for (const rr of [bandR0 - 4, bandR1 + 4]) {
    a.beginPath(); a.arc(cx, cy, rr, 0, Math.PI * 2); a.stroke()
  }

  // ---- 5. 停机坪标记：圆环 / H / 冷光车道虚线 / 工程刻度 ----
  a.strokeStyle = 'rgba(196,232,246,0.78)'; a.lineWidth = 7
  a.beginPath(); a.arc(cx, cy, padR * 0.72, 0, Math.PI * 2); a.stroke()
  a.font = 'bold 210px Arial'; a.textAlign = 'center'; a.textBaseline = 'middle'
  a.fillStyle = 'rgba(224,246,255,0.88)'; a.fillText('H', cx, cy + 6)
  // 冷光车道虚线（沿压痕带中线）
  a.strokeStyle = 'rgba(110,214,255,0.62)'; a.lineWidth = 5
  a.setLineDash([34, 30])
  for (const ty of trackYs) {
    a.beginPath(); a.moveTo(20, ty); a.lineTo(S - 20, ty); a.stroke()
  }
  a.setLineDash([])
  // 工程刻度尺
  a.strokeStyle = 'rgba(160,180,190,0.42)'; a.lineWidth = 3
  for (let x = 40; x < S - 40; x += 32) {
    const long = (x / 32) % 5 === 0
    a.beginPath(); a.moveTo(x, 16); a.lineTo(x, long ? 42 : 28); a.stroke()
    a.beginPath(); a.moveTo(x, S - 16); a.lineTo(x, long ? S - 42 : S - 28); a.stroke()
  }

  // ---- 6. alpha 渐隐：圆形场坪，边缘柔和过渡到外围工业场坪 ----
  // 0.34：X 形放射车道端点约在半径 0.31 处，必须完整落在白色不透明区内，
  //       否则车道尖端会被渐隐吃掉，圆形构图读不完整。
  const grad = m.createRadialGradient(cx, cy, S * 0.34, cx, cy, S * 0.49)
  grad.addColorStop(0, '#ffffff')
  grad.addColorStop(0.72, '#ffffff')
  grad.addColorStop(1, '#000000')
  m.fillStyle = grad
  m.fillRect(0, 0, S, S)

  // ---- 7. 高度图 → 切线空间法线图（Sobel） ----
  const src = h.getImageData(0, 0, S, S).data
  const normal = newCanvas()
  const nctx = ctxOf(normal)
  const out = nctx.createImageData(S, S)
  const dst = out.data
  const hv = (x: number, y: number) => {
    const xx = x < 0 ? 0 : x >= S ? S - 1 : x
    const yy = y < 0 ? 0 : y >= S ? S - 1 : y
    return src[(yy * S + xx) * 4] / 255
  }
  const strength = 3.2
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const dx =
        hv(x - 1, y - 1) + 2 * hv(x - 1, y) + hv(x - 1, y + 1) -
        hv(x + 1, y - 1) - 2 * hv(x + 1, y) - hv(x + 1, y + 1)
      const dy =
        hv(x - 1, y - 1) + 2 * hv(x, y - 1) + hv(x + 1, y - 1) -
        hv(x - 1, y + 1) - 2 * hv(x, y + 1) - hv(x + 1, y + 1)
      let nx = dx * strength, ny = dy * strength, nz = 1
      const len = Math.hypot(nx, ny, nz) || 1
      nx /= len; ny /= len; nz /= len
      const i = (y * S + x) * 4
      dst[i] = (nx * 0.5 + 0.5) * 255
      dst[i + 1] = (ny * 0.5 + 0.5) * 255
      dst[i + 2] = (nz * 0.5 + 0.5) * 255
      dst[i + 3] = 255
    }
  }
  nctx.putImageData(out, 0, 0)

  return { albedo, normal, rough, alpha }
}

/** 贴地网格：顶点严格采样 heightAt，仅做 1.6cm 视觉抬升 */
function makePadGeometry(): THREE.PlaneGeometry {
  const geo = new THREE.PlaneGeometry(PAD_SIZE, PAD_SIZE, PAD_SEG, PAD_SEG)
  geo.rotateX(-Math.PI / 2)
  const pos = geo.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < pos.count; i++) {
    const wx = pos.getX(i) + PAD_CENTER[0]
    const wz = pos.getZ(i) + PAD_CENTER[1]
    pos.setY(i, heightAt(wx, wz) + Y_OFFSET)
  }
  pos.needsUpdate = true
  geo.computeVertexNormals()
  return geo
}

export default function LunaLandingPad() {
  const maps = useMemo(makePadMaps, [])
  const geometry = useMemo(makePadGeometry, [])
  const glow = useMemo(makeGlowTexture, [])
  // T6-09：4 张 PBR 贴图 + 场坪几何 + 光晕贴图均为组件私有，卸载时显式释放。
  // pbr（padGroundMaps）来自 rocketTextures 模块级缓存，属于共享单例，禁止 dispose。
  useDisposeOnUnmount(
    [maps.albedo, maps.normal, maps.roughness, maps.alpha],
    geometry,
    glow,
  )
  // 单张圆形场坪，repeat=1：整张 2048² 图正好覆盖 PAD_SIZE=56 的核心区，
  // 中央圆盘 / X 形车道 / 环 / 停机位 / 装卸平台都以真实工程尺度呈现，不重复平铺。
  const pbr = useMemo(() => padGroundMaps(), [])
  // 0.6：防滑纹 / 板缝 / 铆钉读得出，但不会在低太阳角下把每个三角面打成明暗块
  const normalScale = useMemo(() => new THREE.Vector2(0.6, 0.6), [])

  return (
    <>
      <mesh
        name="luna-landing-pad"
        geometry={geometry}
        position={[PAD_CENTER[0], 0, PAD_CENTER[1]]}
        receiveShadow
        raycast={() => null}
      >
        <meshStandardMaterial
          map={pbr.map}
          normalMap={pbr.normalMap}
          normalScale={normalScale}
          roughnessMap={pbr.roughnessMap}
          roughness={1}
          metalnessMap={pbr.metalnessMap}
          metalness={0.18}
          alphaMap={maps.alpha}
          transparent
          depthWrite={false}
          polygonOffset
          polygonOffsetFactor={-2}
          polygonOffsetUnits={-2}
        />
      </mesh>
      <PadGuideLights glow={glow} />
    </>
  )
}
