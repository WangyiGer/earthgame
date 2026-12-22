import { useLayoutEffect, useMemo, type ReactNode } from 'react'
import * as THREE from 'three'
import {
  BERTH_CABIN,
  CONTROL_CABIN,
  STATION_CABIN_PROPS,
  STATION_HOLO_TABLE_U,
  cabinToWorld,
  type CabinDef,
} from '../../game/stationLayout'
import { collisionRegistry } from '../collisionRegistry'
import { useDisposeOnUnmount } from '../useDisposeOnUnmount'
import { ASTRO, RBox, frosted, mergedColoredRods, mergedRBoxes, resin } from './StationAstroneerKit'
import { mergedBeveledBoxes } from '../models/Greebles'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { registerAimTarget } from '../facility/aimTargetRegistry'
import { STATION_CONTROL_HOLO_KEY } from '../aimStaticTargets'

/**
 * P1-1 站内新增舱室（WP-6 · 审计 G1）
 * ================================================================================
 * 控制舱（120°）+ 泊位舱（240°）：自环形回廊外筒壁向外凸出的封闭小室，
 * 行走域 / 道具碰撞的单一事实源在 `src/game/stationLayout.ts`（纯函数），
 * 本文件只负责几何 / 材质 / 灯光 / 碰撞注册。
 *
 * 局部坐标（每组 group 原点 = 舱门内缘 u=r0、v=0，rotation.y = -方位角）：
 *   本地 +X = 径向向外（u - r0），本地 +Z = 切向（v）。
 * 纪律沿用站内既有约定：raycast 全关、暗舱深色调、自发光仅小面积局部点缀；
 * 舱内道具同时进 stationLayout 纯函数碰撞与 collisionRegistry（双保险）。
 */

const RAYCAST_OFF = () => null
const WALL_H = 1.62

type V3 = [number, number, number]

/** 阶段 CC：把若干带旋转 / 平移的平面（PlaneGeometry）烘焙进同一几何 —— 同材质灯板 / 屏面 / 铭牌并成 1 个 mesh */
function mergedPlanes(specs: { w: number; h: number; p: V3; rot?: V3 }[]): THREE.BufferGeometry {
  const geos = specs.map(({ w, h, p, rot }) => {
    const g = new THREE.PlaneGeometry(w, h)
    if (rot) g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rot[0], rot[1], rot[2])))
    g.translate(p[0], p[1], p[2])
    return g
  })
  const merged = mergeGeometries(geos, false)
  geos.forEach((g) => g.dispose())
  return merged ?? new THREE.BufferGeometry()
}

/** 控制舱控制台 ×4 的静态落位（模块级常量：形状/位置单一事实源，避免每帧 filter 新数组） */
const CONTROL_CONSOLES = STATION_CABIN_PROPS.filter((p) => p.cabin.id === 'control' && p.id.includes('console'))
const BERTH_BUNKS = STATION_CABIN_PROPS.filter((p) => p.id.includes('bunk'))
const BERTH_CRATES = STATION_CABIN_PROPS.filter((p) => p.id.includes('crate'))

// §223 Astroneer Token：壳体暖白 / 地板柔灰 / 框架亮橙 / 点缀青绿（废弃暗舱深灰系）
const HULL = ASTRO.warmWhite
const FLOOR = '#e4dfd5'
const FRAME = ASTRO.orange
const ACCENT = ASTRO.orange
const CYAN = ASTRO.teal

/** 舱区铭牌（标题 + 英文副标，琥珀边框） */
function makeZonePlate(title: string, sub: string, accent: string): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 96
  const ctx = c.getContext('2d')!
  ctx.fillStyle = ASTRO.navy
  ctx.fillRect(0, 0, 256, 96)
  ctx.strokeStyle = accent
  ctx.lineWidth = 5
  ctx.strokeRect(6, 6, 244, 84)
  ctx.fillStyle = accent
  ctx.font = 'bold 34px Arial'
  ctx.textAlign = 'center'
  ctx.fillText(title, 128, 44)
  ctx.fillStyle = '#8fa3b8'
  ctx.font = '22px Arial'
  ctx.fillText(sub, 128, 76)
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

/** 控制舱大屏：轨道 / 姿态 / 方舟状态遥测（复用站内遥测屏语言，近黑底 + 青蓝收敛） */
function makeControlScreenTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 288
  const ctx = c.getContext('2d')!
  ctx.fillStyle = '#132437'
  ctx.fillRect(0, 0, 512, 288)
  ctx.strokeStyle = '#1f3a52'
  ctx.lineWidth = 6
  ctx.strokeRect(8, 8, 496, 272)
  ctx.fillStyle = '#7fe0d4'
  ctx.font = 'bold 28px monospace'
  ctx.fillText('ARK CONTROL', 28, 46)
  ctx.strokeStyle = 'rgba(95,224,208,0.4)'
  ctx.lineWidth = 2
  ctx.beginPath(); ctx.moveTo(24, 60); ctx.lineTo(488, 60); ctx.stroke()
  ctx.font = '20px monospace'
  ctx.fillStyle = '#bfe9ff'
  const rows = [
    'RING  SPIN 0.28 rpm   ▸ NOMINAL',
    'HABITAT  48 SEGMENTS  ▸ PRESSURE OK',
    'DOCK  PORT B ▸ STANDBY',
    'O2    20.9%   PWR BUS 96%',
    'EARTH RELAY  ▸ LOCKED',
    'CREW  06 ON SHIFT',
  ]
  rows.forEach((r, i) => ctx.fillText(r, 28, 100 + i * 30))
  ctx.fillStyle = ACCENT
  ctx.fillText('UEG · NAVIGATOR ARK', 28, 272)
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

/** 控制舱单台控制台屏：小面积遥测行，避免四块纯色发光片 */
function makeConsoleTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 160
  const ctx = c.getContext('2d')!
  ctx.fillStyle = '#0a1a24'
  ctx.fillRect(0, 0, 256, 160)
  ctx.strokeStyle = '#1f4652'
  ctx.lineWidth = 3
  ctx.strokeRect(4, 4, 248, 152)
  ctx.fillStyle = '#7fe0d4'
  ctx.font = 'bold 14px monospace'
  ctx.fillText('CONSOLE 03 · ATTITUDE', 12, 24)
  ctx.strokeStyle = 'rgba(95,224,208,0.35)'
  ctx.beginPath(); ctx.moveTo(12, 32); ctx.lineTo(244, 32); ctx.stroke()
  const rows = ['YAW   +00.42°', 'PITCH -01.08°', 'ROLL  +00.17°', 'RCS   AUTO', 'BUS A 96%  BUS B 94%']
  ctx.font = '12px monospace'
  ctx.fillStyle = '#bfe9ff'
  rows.forEach((r, i) => ctx.fillText(r, 14, 56 + i * 18))
  ctx.fillStyle = '#ffb066'
  ctx.fillRect(178, 118, 58, 24)
  ctx.fillStyle = '#0a1a24'
  ctx.font = 'bold 11px monospace'
  ctx.fillText('ARM', 194, 134)
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

/** 泊位舱舷窗：真实轨道景（深空 + 地球弧 + 太阳），替代透明发光片叠色造成的摩尔纹 */
function makeBerthWindowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 768
  c.height = 384
  const ctx = c.getContext('2d')!
  const sky = ctx.createLinearGradient(0, 0, 0, 384)
  sky.addColorStop(0, '#06131f')
  sky.addColorStop(0.65, '#0a2436')
  sky.addColorStop(1, '#071722')
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, 768, 384)
  // 星点：固定序列，保证每次加载同一张图
  const stars = [[50,60,1.2],[110,120,0.8],[190,44,1.0],[260,92,0.7],[330,36,1.1],[410,112,0.8],[470,58,1.3],[540,140,0.7],[610,48,1.0],[690,96,0.9],[730,180,0.7],[80,210,0.8],[720,250,1.1]]
  for (const [x, y, s] of stars) {
    ctx.fillStyle = `rgba(210,238,255,${0.35 + s * 0.35})`
    ctx.beginPath(); ctx.arc(x, y, s, 0, Math.PI * 2); ctx.fill()
  }
  // 太阳斜射
  const sun = ctx.createRadialGradient(640, 92, 2, 640, 92, 72)
  sun.addColorStop(0, 'rgba(255,244,214,0.95)')
  sun.addColorStop(0.18, 'rgba(255,214,150,0.45)')
  sun.addColorStop(1, 'rgba(255,190,120,0)')
  ctx.fillStyle = sun
  ctx.fillRect(540, 0, 228, 220)
  // 地球弧：从画面左下压进来，占窗约 40%
  const earth = ctx.createRadialGradient(130, 440, 100, 130, 440, 300)
  earth.addColorStop(0, '#2f7fb8')
  earth.addColorStop(0.55, '#1d5f8e')
  earth.addColorStop(0.86, '#143d5c')
  earth.addColorStop(1, '#0a2333')
  ctx.fillStyle = earth
  ctx.beginPath(); ctx.arc(140, 440, 300, 0, Math.PI * 2); ctx.fill()
  // 云带
  ctx.strokeStyle = 'rgba(225,240,248,0.55)'
  ctx.lineWidth = 8
  for (let i = 0; i < 4; i++) {
    ctx.beginPath()
    ctx.ellipse(40 + i * 55, 215 + i * 18, 72, 16, -0.15, 0, Math.PI * 1.1)
    ctx.stroke()
  }
  // 大气辉光
  ctx.strokeStyle = 'rgba(120,200,255,0.7)'
  ctx.lineWidth = 5
  ctx.beginPath(); ctx.arc(140, 440, 300, 0, Math.PI * 2); ctx.stroke()
  // 舷窗冷凝霜边：四角与上下缘结霜，中心保持通透
  const frostSeed = (n: number) => {
    let s = n >>> 0
    return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296 }
  }
  const fr = frostSeed(20261218)
  const corners: Array<[number, number, number]> = [[0, 0, 190], [768, 0, 210], [0, 384, 175], [768, 384, 160]]
  for (const [cx, cy, rad] of corners) {
    const g = ctx.createRadialGradient(cx, cy, 8, cx, cy, rad)
    g.addColorStop(0, 'rgba(226,242,252,0.5)')
    g.addColorStop(0.35, 'rgba(198,226,244,0.22)')
    g.addColorStop(1, 'rgba(170,210,235,0)')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, 768, 384)
  }
  const topFrost = ctx.createLinearGradient(0, 0, 0, 46)
  topFrost.addColorStop(0, 'rgba(222,240,252,0.3)')
  topFrost.addColorStop(1, 'rgba(222,240,252,0)')
  ctx.fillStyle = topFrost
  ctx.fillRect(0, 0, 768, 46)
  // 细碎霜晶：沿边缘密集、向内稀疏
  for (let i = 0; i < 150; i++) {
    const x = fr() * 768
    const edgeY = fr() < 0.82 ? (fr() < 0.5 ? fr() * 30 : 384 - fr() * 26) : fr() * 384
    const edgeX = Math.min(x, 768 - x)
    if (edgeX > 70 && i > 24) continue
    const r = 0.5 + fr() * 1.5
    ctx.fillStyle = `rgba(232,246,255,${0.1 + fr() * 0.28})`
    ctx.beginPath(); ctx.arc(x, edgeY, r, 0, Math.PI * 2); ctx.fill()
  }
  // 冷凝流痕：自上缘垂落的细亮水线
  for (let i = 0; i < 8; i++) {
    const x0 = 34 + i * 96 + (fr() - 0.5) * 44
    const len = 38 + fr() * 92
    const lg = ctx.createLinearGradient(0, 0, 0, len)
    lg.addColorStop(0, 'rgba(222,240,252,0.26)')
    lg.addColorStop(0.7, 'rgba(210,234,248,0.09)')
    lg.addColorStop(1, 'rgba(210,234,248,0)')
    ctx.strokeStyle = lg
    ctx.lineWidth = 1 + fr() * 1.3
    ctx.beginPath(); ctx.moveTo(x0, 0)
    ctx.quadraticCurveTo(x0 + (fr() - 0.5) * 16, len * 0.5, x0 + (fr() - 0.5) * 10, len)
    ctx.stroke()
    ctx.fillStyle = 'rgba(228,245,255,0.22)'
    ctx.beginPath(); ctx.ellipse(x0 + (fr() - 0.5) * 10, len, 1.6, 2.6, 0, 0, Math.PI * 2); ctx.fill()
  }
  // 薄膜脏迹：低对比擦痕与指纹晕，模拟长期驻留后的舷窗油膜
  for (let i = 0; i < 4; i++) {
    const sx = 120 + fr() * 520
    const sy = 90 + fr() * 200
    const sm = ctx.createRadialGradient(sx, sy, 2, sx, sy, 34 + fr() * 46)
    sm.addColorStop(0, 'rgba(196,214,224,0.055)')
    sm.addColorStop(1, 'rgba(196,214,224,0)')
    ctx.fillStyle = sm
    ctx.fillRect(sx - 90, sy - 90, 180, 180)
  }
  ctx.strokeStyle = 'rgba(204,224,236,0.06)'
  ctx.lineWidth = 2
  for (let i = 0; i < 5; i++) {
    const sx = 90 + fr() * 560
    const sy = 70 + fr() * 230
    ctx.beginPath()
    ctx.arc(sx, sy, 26 + fr() * 30, 0.2 + fr(), 0.9 + fr())
    ctx.stroke()
  }
  ctx.fillStyle = 'rgba(210,238,255,0.65)'
  ctx.font = '13px monospace'
  ctx.fillText('LOW ORBIT · UEG ARK', 22, 356)
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

/** 泊位舱状态面板：泊位 / 系留 / 货舱清单 */
function makeBerthPanelTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 384
  c.height = 224
  const ctx = c.getContext('2d')!
  ctx.fillStyle = '#132437'
  ctx.fillRect(0, 0, 384, 224)
  ctx.strokeStyle = '#1f3a52'
  ctx.lineWidth = 5
  ctx.strokeRect(6, 6, 372, 212)
  ctx.fillStyle = '#ffd166'
  ctx.font = 'bold 26px Arial'
  ctx.fillText('DOCK BAY', 24, 44)
  ctx.font = '18px monospace'
  ctx.fillStyle = '#bfe9ff'
  const rows = ['BERTH 1 ▸ VACANT', 'BERTH 2 ▸ SECURED', 'MAG-LOCK ▸ ARMED', 'CARGO  ▸ 12 CRATES']
  rows.forEach((r, i) => ctx.fillText(r, 24, 92 + i * 32))
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

/** 舱室外壳：地板 / 顶板 / 远端墙 / 双侧墙 / 门楣 Bulkhead（留门洞） */
function CabinShell({ def }: { def: CabinDef }) {
  const D = def.r1 - def.r0
  const halfW = def.roomHalfV
  const door = def.doorHalfV
  const seg = halfW - door
  // 阶段 CC：远端墙 + 双侧墙 + 内侧 bulkhead ×2 同为暖白圆角 —— 5 mesh 并成 1 mesh（每舱 −4）
  const hullGeo = useMemo(
    () =>
      mergedRBoxes([
        { p: [D - 0.06, WALL_H / 2, 0], s: [0.12, WALL_H, halfW * 2], rad: 0.04 },
        { p: [D / 2, WALL_H / 2, halfW - 0.06], s: [D, WALL_H, 0.12], rad: 0.04 },
        { p: [D / 2, WALL_H / 2, -(halfW - 0.06)], s: [D, WALL_H, 0.12], rad: 0.04 },
        { p: [0.06, WALL_H / 2, door + seg / 2], s: [0.12, WALL_H, seg], rad: 0.04 },
        { p: [0.06, WALL_H / 2, -(door + seg / 2)], s: [0.12, WALL_H, seg], rad: 0.04 },
      ]),
    [D, halfW, door, seg],
  )
  useDisposeOnUnmount(hullGeo)
  return (
    <group name={`station-${def.id}-shell`}>
      {/* 地板（柔灰圆角） */}
      <RBox size={[D, 0.04, halfW * 2 + 0.12]} radius={0.015} position={[D / 2, 0.02, 0]}>
        <meshStandardMaterial {...frosted(FLOOR, { metalness: 0.05, roughness: 0.7 })} />
      </RBox>
      {/* 顶板（柔灰） */}
      <RBox size={[D, 0.06, halfW * 2 + 0.12]} radius={0.025} position={[D / 2, WALL_H, 0]}>
        <meshStandardMaterial {...frosted(ASTRO.softGrey, { metalness: 0.1, roughness: 0.7 })} />
      </RBox>
      {/* 远端墙 + 双侧墙（满深，门洞只在内侧 bulkhead 留口）+ 内侧 bulkhead 两段（暖白圆角，合并为 1 mesh） */}
      <mesh geometry={hullGeo} raycast={RAYCAST_OFF}>
        <meshStandardMaterial {...frosted(HULL)} />
      </mesh>
      {/* 门楣（门洞上方封板，亮橙框） */}
      <RBox size={[0.12, WALL_H - 1.5, door * 2]} radius={0.03} position={[0.06, (WALL_H + 1.5) / 2, 0]}>
        <meshStandardMaterial {...frosted(FRAME, { metalness: 0.25, roughness: 0.5 })} />
      </RBox>
      {/* 门洞地面警示条 */}
      <mesh position={[0.12, 0.045, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={RAYCAST_OFF}>
        <planeGeometry args={[0.24, door * 2]} />
        <meshBasicMaterial color={ASTRO.orange} transparent opacity={0.7} toneMapped={false} />
      </mesh>
    </group>
  )
}

/** 控制舱静态细节：屏幕边框、侧墙设备柜、天花肋、电缆桥架 */
function ControlCabinDressing({ def }: { def: CabinDef }) {
  const D = def.r1 - def.r0
  const halfW = def.roomHalfV
  const frameGeo = useMemo(() => {
    const specs: { p: [number, number, number]; s: [number, number, number] }[] = []
    // 主屏外框
    specs.push(
      { p: [D - 0.16, 1.52, 0], s: [0.06, 0.06, 1.7] },
      { p: [D - 0.16, 0.84, 0], s: [0.06, 0.06, 1.7] },
      { p: [D - 0.16, 1.18, 0.84], s: [0.06, 0.72, 0.06] },
      { p: [D - 0.16, 1.18, -0.84], s: [0.06, 0.72, 0.06] },
    )
    // 两侧设备柜：上下横梁 + 立柱 + 中间分隔
    for (const s of [1, -1]) {
      const z = s * (halfW - 0.11)
      specs.push(
        { p: [8.3, 1.27, z], s: [1.28, 0.06, 0.18] },
        { p: [8.3, 0.62, z], s: [1.28, 0.06, 0.18] },
        { p: [7.68, 0.95, z], s: [0.06, 0.7, 0.18] },
        { p: [8.92, 0.95, z], s: [0.06, 0.7, 0.18] },
        { p: [8.3, 0.95, z], s: [0.035, 0.62, 0.16] },
      )
    }
    // 天花横向肋：把顶板切成三跨
    for (const x of [7.68, 8.22, 8.76]) {
      specs.push({ p: [x, 1.57, 0], s: [0.05, 0.05, 2.6] })
    }
    // 远端墙竖向壁柱
    for (const v of [-1.22, 1.22]) specs.push({ p: [D - 0.13, 0.82, v], s: [0.05, 1.25, 0.05] })
    return mergedBeveledBoxes(specs, 0.008)
  }, [D, halfW])
  useDisposeOnUnmount(frameGeo)

  const darkGeo = useMemo(() => {
    const specs: { p: [number, number, number]; s: [number, number, number] }[] = [
      { p: [D - 0.105, 1.18, 0], s: [0.02, 0.8, 1.6] },
    ]
    for (const s of [1, -1]) {
      const z = s * (halfW - 0.215)
      for (const x of [8.02, 8.58]) specs.push({ p: [x, 0.95, z], s: [0.5, 0.54, 0.012] })
    }
    return mergedBeveledBoxes(specs, 0.004)
  }, [D, halfW])
  useDisposeOnUnmount(darkGeo)

  const rodGeo = useMemo(() => {
    const specs: { from: [number, number, number]; to: [number, number, number]; r: number; color: string }[] = []
    const z = halfW - 0.16
    specs.push(
      { from: [7.4, 1.44, z], to: [9.0, 1.44, z], r: 0.022, color: ASTRO.orange },
      { from: [7.4, 1.49, z], to: [9.0, 1.49, z], r: 0.018, color: ASTRO.teal },
    )
    for (const x of [7.6, 8.2, 8.8]) {
      specs.push({ from: [x, 1.49, z], to: [x, 1.57, z], r: 0.012, color: '#8f9ba5' })
    }
    // 侧墙扶手
    for (const s of [1, -1]) {
      specs.push({ from: [7.45, 0.75, s * (halfW - 0.04)], to: [9.0, 0.75, s * (halfW - 0.04)], r: 0.018, color: '#9aa3ac' })
    }
    return mergedColoredRods(specs)
  }, [halfW])
  useDisposeOnUnmount(rodGeo)

  // 阶段 CC：两块天花灯板（同色同尺寸）并成 1 mesh
  const lightGeo = useMemo(
    () =>
      mergedPlanes([
        { w: 0.5, h: 0.28, p: [7.85, 1.585, 0], rot: [Math.PI / 2, 0, 0] },
        { w: 0.5, h: 0.28, p: [8.45, 1.585, 0], rot: [Math.PI / 2, 0, 0] },
      ]),
    [],
  )
  useDisposeOnUnmount(lightGeo)

  return (
    <group name="station-control-dressing">
      <mesh geometry={frameGeo} raycast={RAYCAST_OFF}>
        <meshStandardMaterial {...frosted('#a9b2bb', { metalness: 0.45, roughness: 0.48 })} />
      </mesh>
      <mesh geometry={darkGeo} raycast={RAYCAST_OFF}>
        <meshStandardMaterial {...frosted('#25313a', { metalness: 0.35, roughness: 0.55 })} />
      </mesh>
      <mesh geometry={rodGeo} raycast={RAYCAST_OFF}>
        <meshStandardMaterial vertexColors metalness={0.5} roughness={0.45} />
      </mesh>
      <mesh geometry={lightGeo} raycast={RAYCAST_OFF}>
        <meshBasicMaterial color="#fff1d6" toneMapped={false} />
      </mesh>
    </group>
  )
}

/** 泊位舱静态细节：舷窗框/竖梃、头顶储物柜、天花灯、氧气/隐私管 */
function BerthCabinDressing({ def }: { def: CabinDef }) {
  const D = def.r1 - def.r0
  const halfW = def.roomHalfV
  const frameGeo = useMemo(() => {
    const specs: { p: [number, number, number]; s: [number, number, number] }[] = [
      // 舷窗外框（四根橙框，不再用整块橙板垫底）
      { p: [D - 0.16, 1.51, 0.35], s: [0.06, 0.06, 1.2] },
      { p: [D - 0.16, 0.99, 0.35], s: [0.06, 0.06, 1.2] },
      { p: [D - 0.16, 1.25, -0.25], s: [0.06, 0.58, 0.06] },
      { p: [D - 0.16, 1.25, 0.95], s: [0.06, 0.58, 0.06] },
      // 窗台
      { p: [D - 0.2, 0.93, 0.35], s: [0.24, 0.055, 1.26] },
      // 窗下设备搁板 + 支架
      { p: [D - 0.32, 0.72, 0.35], s: [0.22, 0.05, 1.0] },
      { p: [D - 0.24, 0.62, -0.05], s: [0.04, 0.18, 0.04] },
      { p: [D - 0.24, 0.62, 0.75], s: [0.04, 0.18, 0.04] },
      // 远端墙竖向壁柱
      { p: [D - 0.13, 0.8, -1.08], s: [0.05, 1.2, 0.05] },
      { p: [D - 0.13, 0.8, 1.08], s: [0.05, 1.2, 0.05] },
      // 通风格栅横条
      { p: [D - 0.14, 0.48, 0.35], s: [0.018, 0.012, 0.9] },
      { p: [D - 0.14, 0.53, 0.35], s: [0.018, 0.012, 0.9] },
      { p: [D - 0.14, 0.58, 0.35], s: [0.018, 0.012, 0.9] },
      { p: [D - 0.14, 0.63, 0.35], s: [0.018, 0.012, 0.9] },
      // 头顶储物柜：底板 + 三格
      { p: [8.2, 1.44, -(halfW - 0.13)], s: [1.2, 0.05, 0.2] },
      { p: [8.2, 1.16, -(halfW - 0.13)], s: [1.2, 0.05, 0.2] },
    ]
    for (const x of [7.65, 8.2, 8.75]) specs.push({ p: [x, 1.3, -(halfW - 0.13)], s: [0.05, 0.3, 0.2] })
    // 天花板灯框
    for (const x of [7.85, 8.45]) specs.push({ p: [x, 1.59, 0], s: [0.58, 0.03, 0.34] })
    return mergedBeveledBoxes(specs, 0.006)
  }, [D, halfW])
  useDisposeOnUnmount(frameGeo)

  const darkGeo = useMemo(() => {
    const specs: { p: [number, number, number]; s: [number, number, number] }[] = []
    // 舷窗内竖梃 / 横梃：细梃，避免把舷窗读成笼子
    for (const z of [0.2, 0.35, 0.5]) specs.push({ p: [D - 0.205, 1.25, z], s: [0.018, 0.5, 0.016] })
    specs.push({ p: [D - 0.205, 1.25, 0.35], s: [0.018, 0.016, 1.1] })
    // 窗下通风格栅
    specs.push({ p: [D - 0.125, 0.55, 0.35], s: [0.012, 0.2, 0.9] })
    // 储物柜深色门板
    for (const x of [7.9, 8.2, 8.5]) specs.push({ p: [x, 1.3, -(halfW - 0.225)], s: [0.26, 0.24, 0.012] })
    return mergedBeveledBoxes(specs, 0.004)
  }, [D, halfW])
  useDisposeOnUnmount(darkGeo)

  const rodGeo = useMemo(() => {
    const specs: { from: [number, number, number]; to: [number, number, number]; r: number; color: string }[] = []
    // 储物柜橙色拉手
    for (const x of [7.9, 8.2, 8.5]) {
      specs.push({ from: [x - 0.07, 1.31, -(halfW - 0.235)], to: [x + 0.07, 1.31, -(halfW - 0.235)], r: 0.012, color: ASTRO.orange })
    }
    // 铺位隐私帘杆（沿 x）
    specs.push({ from: [7.55, 1.46, halfW - 0.36], to: [8.75, 1.46, halfW - 0.36], r: 0.018, color: '#9aa3ac' })
    for (const x of [7.7, 8.6]) specs.push({ from: [x, 1.46, halfW - 0.36], to: [x, 1.58, halfW - 0.08], r: 0.012, color: '#7d8992' })
    // 远端墙氧气总管
    specs.push(
      { from: [D - 0.22, 0.55, -0.9], to: [D - 0.22, 0.55, 1.0], r: 0.022, color: ASTRO.orange },
      { from: [D - 0.22, 0.62, -0.9], to: [D - 0.22, 0.62, 1.0], r: 0.016, color: ASTRO.teal },
    )
    return mergedColoredRods(specs)
  }, [D, halfW])
  useDisposeOnUnmount(rodGeo)

  // 阶段 CC：两块天花灯板（同色同尺寸）并成 1 mesh
  const lightGeo = useMemo(
    () =>
      mergedPlanes([
        { w: 0.5, h: 0.27, p: [7.85, 1.575, 0], rot: [Math.PI / 2, 0, 0] },
        { w: 0.5, h: 0.27, p: [8.45, 1.575, 0], rot: [Math.PI / 2, 0, 0] },
      ]),
    [],
  )
  useDisposeOnUnmount(lightGeo)

  return (
    <group name="station-berth-dressing">
      <mesh geometry={frameGeo} raycast={RAYCAST_OFF}>
        <meshStandardMaterial {...frosted('#b7bfc5', { metalness: 0.45, roughness: 0.48 })} />
      </mesh>
      <mesh geometry={darkGeo} raycast={RAYCAST_OFF}>
        <meshStandardMaterial {...frosted('#26323a', { metalness: 0.35, roughness: 0.55 })} />
      </mesh>
      <mesh geometry={rodGeo} raycast={RAYCAST_OFF}>
        <meshStandardMaterial vertexColors metalness={0.5} roughness={0.45} />
      </mesh>
      <mesh geometry={lightGeo} raycast={RAYCAST_OFF}>
        <meshBasicMaterial color="#fff1d6" toneMapped={false} />
      </mesh>
    </group>
  )
}


function ControlCabin() {
  const def = CONTROL_CABIN
  const D = def.r1 - def.r0
  const screenTex = useMemo(makeControlScreenTexture, [])
  const consoleTex = useMemo(makeConsoleTexture, [])
  const plateTex = useMemo(() => makeZonePlate('控制舱', 'CONTROL DECK', CYAN), [])
  useDisposeOnUnmount(screenTex, consoleTex, plateTex)

  // 阶段 CC：控制台 ×4 按材质分桶合并（5 mesh/台 ×4 → 5 mesh），台位 / 参数与逐台摆放逐项一致
  const consoleGeos = useMemo(() => {
    const bodies: { p: V3; s: V3; rad?: number }[] = []
    const housings: { p: V3; s: V3; rad?: number }[] = []
    const accents: { p: V3; s: V3; rad?: number }[] = []
    const screens: { w: number; h: number; p: V3; rot: V3 }[] = []
    const plates: { w: number; h: number; p: V3; rot: V3 }[] = []
    for (const p of CONTROL_CONSOLES) {
      const lx = p.u - def.r0
      const v = p.v
      bodies.push({ p: [lx, 0.1, v], s: [0.34, 0.2, 0.46], rad: 0.04 })
      housings.push({ p: [lx - 0.12, 0.28, v], s: [0.05, 0.28, 0.36], rad: 0.012 })
      accents.push({ p: [lx + 0.05, 0.21, v], s: [0.18, 0.02, 0.3], rad: 0.008 })
      screens.push({ w: 0.26, h: 0.17, p: [lx - 0.15, 0.28, v], rot: [0, -Math.PI / 2, -0.28] })
      plates.push({ w: 0.12, h: 0.07, p: [lx - 0.18, 0.12, v], rot: [0, -Math.PI / 2, 0] })
    }
    return {
      bodies: mergedRBoxes(bodies),
      housings: mergedRBoxes(housings),
      accents: mergedRBoxes(accents),
      screens: mergedPlanes(screens),
      plates: mergedPlanes(plates),
    }
  }, [def.r0])
  useDisposeOnUnmount(consoleGeos.bodies, consoleGeos.housings, consoleGeos.accents, consoleGeos.screens, consoleGeos.plates)

  // 阶段 CC：全息球外 3 道同参光环（仅绕 Y 差 45°）并成 1 mesh
  const holoRingGeo = useMemo(() => {
    const geos = [0, Math.PI / 2, Math.PI / 4].map((ry) => {
      const g = new THREE.TorusGeometry(0.15, 0.005, 6, 24)
      g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(Math.PI / 2, ry, 0)))
      return g
    })
    const merged = mergeGeometries(geos, false)
    geos.forEach((g) => g.dispose())
    return merged ?? new THREE.BufferGeometry()
  }, [])
  useDisposeOnUnmount(holoRingGeo)

  return (
    <group name="station-control-cabin">
      <CabinShell def={def} />
      <ControlCabinDressing def={def} />
      {/* 远端墙大屏（面朝舱内 -X） */}
      <mesh
        name="station-control-main-screen"
        position={[D - 0.14, 1.18, 0]}
        rotation={[0, -Math.PI / 2, 0]}
        raycast={RAYCAST_OFF}
      >
        <planeGeometry args={[1.5, 0.62]} />
        <meshBasicMaterial map={screenTex} toneMapped={false} />
      </mesh>
      {/* 控制台 ×4（沿远端墙列开，屏面朝向舱内；暖白圆角 + 青绿发光屏；按材质分桶合并为 5 mesh） */}
      <group name="station-control-consoles">
        <mesh geometry={consoleGeos.bodies} raycast={RAYCAST_OFF}>
          <meshStandardMaterial {...frosted(HULL)} />
        </mesh>
        <mesh geometry={consoleGeos.housings} raycast={RAYCAST_OFF}>
          <meshStandardMaterial {...frosted('#18242c', { metalness: 0.3, roughness: 0.6 })} />
        </mesh>
        <mesh geometry={consoleGeos.screens} raycast={RAYCAST_OFF}>
          <meshBasicMaterial map={consoleTex} toneMapped={false} />
        </mesh>
        <mesh geometry={consoleGeos.accents} raycast={RAYCAST_OFF}>
          <meshStandardMaterial {...resin(ACCENT, 0.9)} />
        </mesh>
        {/* 控制台编号小铭牌 ×4 */}
        <mesh geometry={consoleGeos.plates} raycast={RAYCAST_OFF}>
          <meshBasicMaterial color={ASTRO.navy} toneMapped={false} />
        </mesh>
      </group>
      {/* 中央可达全息台座（替代中庭域外全息台的可达件） */}
      <group ref={(g) => registerAimTarget(STATION_CONTROL_HOLO_KEY, g)} name="station-control-holo" position={[STATION_HOLO_TABLE_U - def.r0, 0, 0]}>
        <mesh position={[0, 0.08, 0]} raycast={RAYCAST_OFF}>
          <cylinderGeometry args={[0.16, 0.19, 0.16, 20]} />
          <meshStandardMaterial {...frosted(ASTRO.softGrey, { metalness: 0.4, roughness: 0.5 })} />
        </mesh>
        <mesh position={[0, 0.34, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={RAYCAST_OFF}>
          <ringGeometry args={[0.18, 0.22, 28]} />
          <meshBasicMaterial color={CYAN} transparent opacity={0.6} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
        </mesh>
        <mesh position={[0, 0.42, 0]} raycast={RAYCAST_OFF}>
          <sphereGeometry args={[0.12, 12, 8]} />
          <meshBasicMaterial color={CYAN} wireframe transparent opacity={0.32} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
        </mesh>
        <mesh geometry={holoRingGeo} position={[0, 0.42, 0]} raycast={RAYCAST_OFF}>
          <meshBasicMaterial color={CYAN} transparent opacity={0.38} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
        </mesh>
        <pointLight position={[0, 0.5, 0]} color={CYAN} intensity={0.4} distance={1.8} decay={1.8} />
      </group>
      {/* 舱区铭牌（门洞上方，朝环廊 +X） */}
      <mesh position={[0.1, 1.28, 0]} rotation={[0, Math.PI / 2, 0]} raycast={RAYCAST_OFF}>
        <planeGeometry args={[0.62, 0.23]} />
        <meshBasicMaterial map={plateTex} toneMapped={false} />
      </mesh>
      {/* 舱内照明（暖白 + 蜜黄） */}
      <pointLight position={[D / 2, 1.5, 0]} intensity={1.1} distance={5} decay={1.7} color="#fff1dc" />
      <pointLight position={[D - 0.3, 1.2, 0]} intensity={0.5} distance={2.4} decay={1.8} color="#ffd9a0" />
    </group>
  )
}

/** 泊位舱：侧墙铺位 ×2 + 货箱 ×2 + 远端泊位窗 + 状态面板 */
function BerthCabin() {
  const def = BERTH_CABIN
  const D = def.r1 - def.r0
  const panelTex = useMemo(makeBerthPanelTexture, [])
  const windowTex = useMemo(makeBerthWindowTexture, [])
  const shelfTex = useMemo(makeConsoleTexture, [])
  const plateTex = useMemo(() => makeZonePlate('泊位舱', 'DOCK BAY', '#ffd9a0'), [])
  useDisposeOnUnmount(panelTex, windowTex, shelfTex, plateTex)

  // 阶段 CC：铺位 ×2 按材质分桶（6 类部件 ×2 → 6 mesh）；货箱 ×2 同参 → 1 mesh
  const bunkGeos = useMemo(() => {
    const hull: { p: V3; s: V3; rad?: number }[] = []
    const pillow: { p: V3; s: V3; rad?: number }[] = []
    const blanket: { p: V3; s: V3; rad?: number }[] = []
    const fold: { p: V3; s: V3; rad?: number }[] = []
    const strap: { p: V3; s: V3; rad?: number }[] = []
    const board: { p: V3; s: V3; rad?: number }[] = []
    for (const p of BERTH_BUNKS) {
      const lx = p.u - def.r0
      const v = p.v
      hull.push({ p: [lx, 0.12, v], s: [0.55, 0.12, 0.85], rad: 0.04 })
      pillow.push({ p: [lx, 0.19, v - 0.28], s: [0.4, 0.06, 0.18], rad: 0.025 })
      blanket.push({ p: [lx, 0.195, v + 0.06], s: [0.48, 0.035, 0.42], rad: 0.018 })
      fold.push({ p: [lx, 0.215, v + 0.24], s: [0.46, 0.012, 0.07], rad: 0.006 })
      strap.push({ p: [lx, 0.218, v - 0.08], s: [0.52, 0.012, 0.025], rad: 0.006 })
      board.push({ p: [lx, 0.28, v + 0.36], s: [0.55, 0.3, 0.06], rad: 0.03 })
    }
    return {
      hull: mergedRBoxes(hull),
      pillow: mergedRBoxes(pillow),
      blanket: mergedRBoxes(blanket),
      fold: mergedRBoxes(fold),
      strap: mergedRBoxes(strap),
      board: mergedRBoxes(board),
    }
  }, [def.r0])
  const crateGeo = useMemo(
    () => mergedRBoxes(BERTH_CRATES.map((p) => ({ p: [p.u - def.r0, 0.16, p.v] as V3, s: [0.4, 0.32, 0.42] as V3, rad: 0.05 }))),
    [def.r0],
  )
  useDisposeOnUnmount(
    bunkGeos.hull,
    bunkGeos.pillow,
    bunkGeos.blanket,
    bunkGeos.fold,
    bunkGeos.strap,
    bunkGeos.board,
    crateGeo,
  )

  return (
    <group name="station-berth-cabin">
      <CabinShell def={def} />
      <BerthCabinDressing def={def} />
      {/* 远端泊位窗：真实轨道景贴图 + 独立橙框，避免透明发光片叠色的摩尔纹 */}
      <group name="station-berth-window" position={[D - 0.14, 1.25, 0.35]} rotation={[0, -Math.PI / 2, 0]}>
        <mesh raycast={RAYCAST_OFF}>
          <planeGeometry args={[1.1, 0.5]} />
          <meshBasicMaterial map={windowTex} toneMapped={false} />
        </mesh>
      </group>
      {/* 状态面板（远端墙另一侧） */}
      <mesh
        name="station-berth-panel"
        position={[D - 0.14, 1.15, -0.55]}
        rotation={[0, -Math.PI / 2, 0]}
        raycast={RAYCAST_OFF}
      >
        <planeGeometry args={[0.72, 0.42]} />
        <meshBasicMaterial map={panelTex} toneMapped={false} />
      </mesh>
      {/* 窗下设备搁板上的值更屏：给泊位舱一个可读的工作位 */}
      <group name="station-berth-shelf-console" position={[D - 0.38, 0.82, 0.35]}>
        <RBox size={[0.22, 0.16, 0.36]} radius={0.02} position={[0, 0, 0]}>
          <meshStandardMaterial {...frosted('#25313a', { metalness: 0.3, roughness: 0.55 })} />
        </RBox>
        <mesh position={[-0.115, 0.02, 0]} rotation={[0, -Math.PI / 2, 0]} raycast={RAYCAST_OFF}>
          <planeGeometry args={[0.24, 0.1]} />
          <meshBasicMaterial map={shelfTex} toneMapped={false} />
        </mesh>
        <RBox size={[0.14, 0.02, 0.24]} radius={0.006} position={[0.02, 0.09, 0]}>
          <meshStandardMaterial {...resin(ACCENT, 0.45)} />
        </RBox>
      </group>
      {/* 铺位 ×2（+Z 侧墙；暖白圆角 + 柔灰垫）—— 按材质分桶合并为 6 mesh */}
      <group name="station-berth-bunks">
        <mesh geometry={bunkGeos.hull} raycast={RAYCAST_OFF}>
          <meshStandardMaterial {...frosted(HULL)} />
        </mesh>
        <mesh geometry={bunkGeos.pillow} raycast={RAYCAST_OFF}>
          <meshStandardMaterial {...frosted(ASTRO.teal, { metalness: 0.1, roughness: 0.85 })} />
        </mesh>
        {/* 毯子 / 折边 / 约束带：铺位不再是三块空盒子 */}
        <mesh geometry={bunkGeos.blanket} raycast={RAYCAST_OFF}>
          <meshStandardMaterial {...frosted('#778b97', { metalness: 0.05, roughness: 0.9 })} />
        </mesh>
        <mesh geometry={bunkGeos.fold} raycast={RAYCAST_OFF}>
          <meshStandardMaterial {...frosted(ASTRO.teal, { metalness: 0.05, roughness: 0.85 })} />
        </mesh>
        <mesh geometry={bunkGeos.strap} raycast={RAYCAST_OFF}>
          <meshStandardMaterial {...resin(ACCENT, 0.5)} />
        </mesh>
        <mesh geometry={bunkGeos.board} raycast={RAYCAST_OFF}>
          <meshStandardMaterial {...frosted(ASTRO.softGrey)} />
        </mesh>
      </group>
      {/* 货箱 ×2（-Z 侧墙；亮橙圆角箱，同参并成 1 mesh） */}
      <mesh name="station-berth-crates" geometry={crateGeo} raycast={RAYCAST_OFF}>
        <meshStandardMaterial {...frosted(ASTRO.orange, { metalness: 0.15, roughness: 0.7 })} />
      </mesh>
      {/* 舱区铭牌 */}
      <mesh position={[0.1, 1.28, 0]} rotation={[0, Math.PI / 2, 0]} raycast={RAYCAST_OFF}>
        <planeGeometry args={[0.62, 0.23]} />
        <meshBasicMaterial map={plateTex} toneMapped={false} />
      </mesh>
      <pointLight position={[D / 2, 1.5, 0]} intensity={0.9} distance={4.5} decay={1.7} color="#fff1dc" />
    </group>
  )
}

/** 舱体组：按方位角摆到环廊外筒壁；道具碰撞双保险注册进 registry */
function CabinMount({ def, children }: { def: CabinDef; children: ReactNode }) {
  const anchor = cabinToWorld(def, def.r0, 0)
  const rotY = -(def.angleDeg * Math.PI) / 180

  useLayoutEffect(() => {
    const props = STATION_CABIN_PROPS.filter((p) => p.cabin.id === def.id)
    for (const p of props) {
      const w = cabinToWorld(p.cabin, p.u, p.v)
      collisionRegistry.register({ id: p.id, x: w.x, z: w.z, r: p.r })
    }
    return () => {
      for (const p of props) collisionRegistry.unregister(p.id)
    }
  }, [def.id])

  return (
    <group position={[anchor.x, 0, anchor.z]} rotation={[0, rotY, 0]}>
      {children}
    </group>
  )
}

export default function StationCabins() {
  return (
    <>
      <CabinMount def={CONTROL_CABIN}>
        <ControlCabin />
      </CabinMount>
      <CabinMount def={BERTH_CABIN}>
        <BerthCabin />
      </CabinMount>
    </>
  )
}

