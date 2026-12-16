import { Suspense, useEffect, useLayoutEffect, useMemo, useRef, type ReactNode } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { Grid } from '@react-three/drei'
import {
  PORT_BUILDINGS,
  PORT_GRID,
  PORT_LAUNCH_PAD_LOCAL,
  PORT_RADIUS,
  type PortBuilding,
} from './earthPortLayout'
import { collisionRegistry } from './collisionRegistry'
import PortArk from './PortArk'
import PortEnvironment from './PortEnvironment'
import PortLaunchSite from './PortLaunchSite'
import PortUegBase from './PortUegBase'
import PortVegetation from './PortVegetation'
import { SUN_POSITION } from './earth/EarthSun'
import { ENABLE_PORT_1TO1_BUILDINGS, PORT_BUILDING_MODELS } from './portBuildingModels'
import { beatPort } from './portReady'
import { portOriginBus } from '../lib/portOriginBus'
import EarthPortStreets from './earth/EarthPortStreets'
import type { OBB } from '../game/physics'

/**
 * 地球 1:1 港区岛（S2）—— 水平平面范式
 * ----------------------------------------------------------------
 * 局部米制坐标系（1u=1m），整体 group 由 EarthScene 定位到世界落点；
 * 内部 +Y 即世界竖直、XZ 为水平地面，不做任何球面 quaternion 旋转。
 *
 * 挂载时把 10 栋建筑足迹注册进 collisionRegistry（id 前缀 'port:'），
 * PlayerController（buildArea="port"）据此做分轴滑墙；卸载时幂等注销。
 * 同时暴露 window.__portActive 供 e2e-port-island 探针读取。
 */

/* ---------------- 材质常量（重工业写实合金） ---------------- */

const ALLOY = '#3a4550'
const ALLOY_DARK = '#2b3640'
const STEEL = '#232d38'
const CYAN = '#35e0ff'
const GOLD = '#ffd9a0'

/**
 * 地球主场景不再放静态建筑群：tank / dome / hangar / tower / shed 只保留在展示间。
 * 仅保留太空电梯气闸与发射工位这些功能设施；港区地面和动态设施不变。
 * 需要回看整组建筑时，把下面开关改回 true。
 *
 * §304：独立的港区观察视图（`?view=port`，PortScene）通过 `full` 开关恢复全部
 * 静态建筑 + UEG 基地核心区——那才是港区原本的完整外观；地球宏观轨道场景仍
 * 维持 §275 的「主场景不放建筑群」。
 */
const SHOW_PORT_STATIC_BUILDINGS = false
const PORT_FUNCTIONAL_BUILDINGS = new Set(['airlock', 'pad', 'pad-launch'])

function useAlloy(color: string, metalness = 0.72, roughness = 0.48) {
  return useMemo(
    () => new THREE.MeshStandardMaterial({ color, metalness, roughness }),
    [color, metalness, roughness],
  )
}

/** 发光窗带/灯带（无光照，加色混合） */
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
/**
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

let hazardTex: THREE.CanvasTexture | null = null
/** 黄黑斜纹警示带（条带 UV 全跨拉伸：12.4m 带约 8 组斜纹） */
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
/** 电梯落位坪标线：外实线圈 + 虚线环 + 内圈 + 四向刻度 + 「E-01」编号 + 四角角标 */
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

/** 黄黑警示条带（贴地薄盒；rep = 纹理沿长度重复组数，正反馈抗锯齿无） */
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

/**
 * 电梯落位坪（落地坪仪式感）：E-01 双圈标线 + 四角引导灯柱 + 黄黑警示框
 * + 主路停止线。玩家出生在坪中心（岛局部 [0,0,0]），面朝 -Z 气闸。
 */
function LandingZone() {
  const decal = useMemo(() => getPadDecalTex(), [])
  const posts: [number, number][] = [
    [5.9, 5.9],
    [-5.9, 5.9],
    [5.9, -5.9],
    [-5.9, -5.9],
  ]
  return (
    <group name="port-landing-zone">
      {/* E-01 双圈标线（15m 贴图平面，含四角角标） */}
      <mesh position={[0, 0.045, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
        <planeGeometry args={[15, 15]} />
        <meshBasicMaterial
          map={decal}
          transparent
          opacity={0.92}
          toneMapped={false}
          depthWrite={false}
          polygonOffset
          polygonOffsetFactor={-2}
        />
      </mesh>
      {/* 警示框（±12.6m，避开 ±7.6m 草坪带；北侧留主路豁口） */}
      <HazardBand position={[0, 0.03, 12.6]} size={[25.6, 0.012, 0.36]} rep={16} />
      <HazardBand position={[-12.6, 0.03, 0]} size={[25.2, 0.012, 0.36]} rotY={Math.PI / 2} rep={15} />
      <HazardBand position={[12.6, 0.03, 0]} size={[25.2, 0.012, 0.36]} rotY={Math.PI / 2} rep={15} />
      <HazardBand position={[-8.2, 0.03, -12.6]} size={[9.2, 0.012, 0.36]} rep={6} />
      <HazardBand position={[8.2, 0.03, -12.6]} size={[9.2, 0.012, 0.36]} rep={6} />
      {/* 主路进入落位坪的停止线（x ∈ [-3.8,3.8] 路口） */}
      <HazardBand position={[0, 0.03, -8.9]} size={[7.6, 0.012, 0.3]} rep={4} />
      {/* 四角引导灯柱：暖琥珀灯头 + 顶置光晕 */}
      {posts.map(([x, z], i) => (
        <group key={i} position={[x, 0, z]}>
          <mesh position={[0, 0.55, 0]} castShadow raycast={() => null}>
            <cylinderGeometry args={[0.06, 0.09, 1.1, 8]} />
            <meshStandardMaterial color="#39454f" metalness={0.7} roughness={0.45} />
          </mesh>
          <mesh position={[0, 1.16, 0]} raycast={() => null}>
            <cylinderGeometry args={[0.09, 0.09, 0.16, 10]} />
            <meshBasicMaterial color="#ffb040" toneMapped={false} />
          </mesh>
          <mesh position={[0, 1.27, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
            <circleGeometry args={[0.32, 12]} />
            <meshBasicMaterial color="#ffb040" transparent opacity={0.25} blending={THREE.AdditiveBlending} depthWrite={false} />
          </mesh>
        </group>
      ))}
    </group>
  )
}

/** 泛光灯塔：混凝土基座 + 双段锥杆 + 检修平台 + 三联灯头（自发光），可选 SpotLight 照落位坪 */
function FloodlightTower({
  x,
  z,
  rotY = 0,
  withLight = false,
  lightTarget,
}: {
  x: number
  z: number
  rotY?: number
  withLight?: boolean
  lightTarget?: THREE.Object3D
}) {
  return (
    <group position={[x, 0, z]} rotation={[0, rotY, 0]}>
      {/* 基座 + 警示护边 */}
      <mesh position={[0, 0.25, 0]} castShadow receiveShadow raycast={() => null}>
        <boxGeometry args={[2.2, 0.5, 2.2]} />
        <meshStandardMaterial color="#414c56" roughness={0.9} metalness={0.06} />
      </mesh>
      <mesh position={[0, 0.52, 0]} raycast={() => null}>
        <boxGeometry args={[1.3, 0.08, 1.3]} />
        <meshStandardMaterial map={getHazardTex()} roughness={0.8} metalness={0.1} />
      </mesh>
      {/* 双段锥杆 */}
      <mesh position={[0, 4.4, 0]} castShadow raycast={() => null}>
        <cylinderGeometry args={[0.13, 0.2, 8, 8]} />
        <meshStandardMaterial color="#39454f" metalness={0.7} roughness={0.45} />
      </mesh>
      <mesh position={[0, 10.6, 0]} castShadow raycast={() => null}>
        <cylinderGeometry args={[0.09, 0.13, 5.2, 8]} />
        <meshStandardMaterial color="#39454f" metalness={0.7} roughness={0.45} />
      </mesh>
      {/* 检修平台 */}
      <mesh position={[0, 13.4, 0]} raycast={() => null}>
        <cylinderGeometry args={[0.52, 0.52, 0.08, 10]} />
        <meshStandardMaterial color="#2c363f" metalness={0.7} roughness={0.5} />
      </mesh>
      {/* 灯头横臂 + 三灯面板（面板朝局部 -Z，rotY 转向落位坪） */}
      <mesh position={[0, 14.1, -0.35]} castShadow raycast={() => null}>
        <boxGeometry args={[1.9, 0.55, 0.5]} />
        <meshStandardMaterial color="#2c363f" metalness={0.72} roughness={0.48} />
      </mesh>
      {[-0.62, 0, 0.62].map((dx) => (
        <mesh key={dx} position={[dx, 14.1, -0.62]} raycast={() => null}>
          <planeGeometry args={[0.5, 0.36]} />
          <meshBasicMaterial color="#ffe9c0" toneMapped={false} />
        </mesh>
      ))}
      {/* 顶部航标 */}
      <mesh position={[0, 14.9, 0]} raycast={() => null}>
        <sphereGeometry args={[0.1, 8, 6]} />
        <meshBasicMaterial color="#ff3b30" toneMapped={false} />
      </mesh>
      {withLight && lightTarget && (
        <spotLight
          position={[0, 14.0, -0.6]}
          target={lightTarget}
          angle={0.62}
          penumbra={0.55}
          intensity={1200}
          distance={48}
          decay={2}
          color="#ffe2b0"
        />
      )}
    </group>
  )
}

/** 港口灯塔：红白条带塔身 + 灯室（地平剪影级装饰） */
function BeaconLighthouse({ x, z }: { x: number; z: number }) {
  const bands = [
    { y: 4.0, h: 6, r0: 1.5, r1: 1.2, col: '#c8ccd0' },
    { y: 9.5, h: 5, r0: 1.2, r1: 0.95, col: '#b23a2c' },
    { y: 13.3, h: 3.6, r0: 0.95, r1: 0.8, col: '#c8ccd0' },
  ]
  return (
    <group position={[x, 0, z]}>
      <mesh position={[0, 0.5, 0]} castShadow receiveShadow raycast={() => null}>
        <cylinderGeometry args={[2.2, 2.6, 1, 14]} />
        <meshStandardMaterial color="#3d474f" roughness={0.9} metalness={0.08} />
      </mesh>
      {bands.map((s, i) => (
        <mesh key={i} position={[0, s.y, 0]} castShadow raycast={() => null}>
          <cylinderGeometry args={[s.r1, s.r0, s.h, 14]} />
          <meshStandardMaterial color={s.col} roughness={0.82} metalness={0.05} />
        </mesh>
      ))}
      {/* 灯室 + 暖光灯芯 + 顶盖 */}
      <mesh position={[0, 15.5, 0]} raycast={() => null}>
        <cylinderGeometry args={[0.85, 0.85, 1.5, 12]} />
        <meshStandardMaterial color="#1c2830" metalness={0.6} roughness={0.35} />
      </mesh>
      <mesh position={[0, 15.5, 0]} raycast={() => null}>
        <cylinderGeometry args={[0.62, 0.62, 1.56, 10]} />
        <meshBasicMaterial color="#ffd9a0" toneMapped={false} />
      </mesh>
      <mesh position={[0, 16.5, 0]} raycast={() => null}>
        <coneGeometry args={[0.95, 0.7, 12]} />
        <meshStandardMaterial color="#b23a2c" roughness={0.7} metalness={0.2} />
      </mesh>
      <mesh position={[0, 17.1, 0]} raycast={() => null}>
        <sphereGeometry args={[0.1, 8, 6]} />
        <meshBasicMaterial color="#ff3b30" toneMapped={false} />
      </mesh>
    </group>
  )
}

/** 货箱堆：集装箱（6.1×2.6×2.5m）+ 木箱组合，确定性错位（工业生活感主道具） */
function CargoStack({
  x,
  z,
  rotY = 0,
  variant = 0,
}: {
  x: number
  z: number
  rotY?: number
  variant?: number
}) {
  const items = useMemo(() => {
    const COLORS = ['#3a5a72', '#7a4a30', '#3a6a52', '#5a4a6a', '#6a6a72']
    type Item = { p: [number, number, number]; s: [number, number, number]; ry: number; col: string }
    const out: Item[] = []
    let seed = 77 + variant * 131
    const rnd = () => {
      seed = (seed * 16807) % 2147483647
      return seed / 2147483647
    }
    const L = 6.1
    const W = 2.5
    const H = 2.6
    // 底层 3 箱（长边沿 X）
    for (let i = 0; i < 3; i++) {
      out.push({
        p: [(i - 1) * (L + 0.35) + (rnd() - 0.5) * 0.5, 0, (rnd() - 0.5) * 0.6],
        s: [L, H, W],
        ry: (rnd() - 0.5) * 0.16,
        col: COLORS[(variant * 3 + i) % COLORS.length],
      })
    }
    // 二层 2 箱
    for (let i = 0; i < 2; i++) {
      out.push({
        p: [(i - 0.5) * (L + 0.3) + (rnd() - 0.5) * 0.4, H, (rnd() - 0.5) * 0.5],
        s: [L, H, W],
        ry: (rnd() - 0.5) * 0.2,
        col: COLORS[(variant * 2 + i + 2) % COLORS.length],
      })
    }
    // 木箱托盘 2 只
    for (let i = 0; i < 2; i++) {
      const s = 1.1 + rnd() * 0.5
      out.push({
        p: [(rnd() - 0.5) * 12, 0, 2.4 + rnd() * 1.2],
        s: [s, s * 0.8, s],
        ry: rnd() * Math.PI,
        col: '#8a6a42',
      })
    }
    return out
  }, [variant])
  return (
    <group position={[x, 0, z]} rotation={[0, rotY, 0]}>
      {items.map((b, i) => (
        <group key={i} position={b.p} rotation={[0, b.ry, 0]}>
          <mesh position={[0, b.s[1] / 2 + 0.02, 0]} castShadow receiveShadow raycast={() => null}>
            <boxGeometry args={b.s} />
            <meshStandardMaterial color={b.col} metalness={0.5} roughness={0.62} />
          </mesh>
          {/* 门端竖缝（识别度） */}
          <mesh position={[b.s[0] / 2 + 0.02, b.s[1] / 2 + 0.02, 0]} raycast={() => null}>
            <boxGeometry args={[0.05, b.s[1] * 0.84, 0.09]} />
            <meshStandardMaterial color="#2c363f" metalness={0.6} roughness={0.5} />
          </mesh>
        </group>
      ))}
    </group>
  )
}

/** 电缆桥架 / 管线槽：地面长槽 + 盖板横筋（InstancedMesh）+ 接线箱 + 通风立管 */
function CableTrayRun({ x, z0, z1 }: { x: number; z0: number; z1: number }) {
  const len = Math.abs(z1 - z0)
  const mid = (z0 + z1) / 2
  const n = Math.max(2, Math.floor(len / 2))
  const ribs = useRef<THREE.InstancedMesh>(null)
  useLayoutEffect(() => {
    const d = new THREE.Object3D()
    for (let i = 0; i < n; i++) {
      d.position.set(x, 0.33, z0 + ((i + 0.5) / n) * len)
      d.rotation.set(0, 0, 0)
      d.updateMatrix()
      ribs.current?.setMatrixAt(i, d.matrix)
    }
    if (ribs.current) ribs.current.instanceMatrix.needsUpdate = true
  }, [n, x, z0, len])
  return (
    <group name="port-cable-tray">
      {/* 槽体 + 内槽暗缘 */}
      <mesh position={[x, 0.16, mid]} castShadow receiveShadow raycast={() => null}>
        <boxGeometry args={[0.72, 0.28, len]} />
        <meshStandardMaterial color="#3c4854" metalness={0.6} roughness={0.55} />
      </mesh>
      <mesh position={[x, 0.315, mid]} raycast={() => null}>
        <boxGeometry args={[0.62, 0.05, len - 0.2]} />
        <meshStandardMaterial color="#1f2933" roughness={0.9} metalness={0.2} />
      </mesh>
      {/* 盖板横筋 */}
      <instancedMesh ref={ribs} args={[undefined, undefined, n]} raycast={() => null}>
        <boxGeometry args={[0.8, 0.06, 0.14]} />
        <meshStandardMaterial color="#2f3a44" metalness={0.7} roughness={0.5} />
      </instancedMesh>
      {/* 接线箱 ×2 */}
      {[0.25, 0.75].map((t, i) => (
        <mesh key={i} position={[x, 0.42, z0 + t * len]} castShadow raycast={() => null}>
          <boxGeometry args={[0.9, 0.36, 0.7]} />
          <meshStandardMaterial color="#46525e" metalness={0.55} roughness={0.6} />
        </mesh>
      ))}
      {/* 端头通风立管 */}
      <mesh position={[x + 0.85, 0.55, z1]} castShadow raycast={() => null}>
        <cylinderGeometry args={[0.12, 0.12, 1.1, 8]} />
        <meshStandardMaterial color="#55636f" metalness={0.7} roughness={0.45} />
      </mesh>
    </group>
  )
}

/** 小型风机：白塔杆 + 机舱 + 三叶缓慢旋转（生命感，纯视觉） */
function WindTurbine({ x, z, phase = 0 }: { x: number; z: number; phase?: number }) {
  const blades = useRef<THREE.Group>(null)
  useFrame((st) => {
    if (blades.current) blades.current.rotation.z = st.clock.elapsedTime * 0.9 + phase
  })
  return (
    <group position={[x, 0, z]}>
      <mesh position={[0, 4.5, 0]} castShadow raycast={() => null}>
        <cylinderGeometry args={[0.12, 0.24, 9, 8]} />
        <meshStandardMaterial color="#cdd3d8" roughness={0.6} metalness={0.2} />
      </mesh>
      <mesh position={[0, 9.15, 0]} castShadow raycast={() => null}>
        <boxGeometry args={[0.5, 0.42, 1.4]} />
        <meshStandardMaterial color="#dde2e6" roughness={0.5} metalness={0.3} />
      </mesh>
      <group ref={blades} position={[0, 9.15, 0.72]}>
        {[0, 1, 2].map((i) => (
          <group key={i} rotation={[0, 0, (i / 3) * Math.PI * 2]}>
            <mesh position={[0, 1.75, 0]} raycast={() => null}>
              <boxGeometry args={[0.36, 3.3, 0.06]} />
              <meshStandardMaterial color="#e8ecef" roughness={0.55} metalness={0.1} />
            </mesh>
          </group>
        ))}
        <mesh raycast={() => null}>
          <sphereGeometry args={[0.18, 8, 8]} />
          <meshStandardMaterial color="#39454f" metalness={0.7} roughness={0.4} />
        </mesh>
      </group>
      {/* 机舱警示灯 */}
      <mesh position={[0, 9.5, 0]} raycast={() => null}>
        <sphereGeometry args={[0.07, 6, 6]} />
        <meshBasicMaterial color="#ff3b30" toneMapped={false} />
      </mesh>
    </group>
  )
}

/** 地面服务车：橙色拖头 + 平板拖车（剪影级） */
function ServiceVehicle({ x, z, rotY = 0 }: { x: number; z: number; rotY?: number }) {
  return (
    <group position={[x, 0, z]} rotation={[0, rotY, 0]}>
      <mesh position={[0, 0.5, -2.2]} castShadow raycast={() => null}>
        <boxGeometry args={[1.4, 0.7, 2.2]} />
        <meshStandardMaterial color="#c96a1e" roughness={0.6} metalness={0.3} />
      </mesh>
      <mesh position={[0, 1.12, -1.6]} castShadow raycast={() => null}>
        <boxGeometry args={[1.3, 0.62, 1.0]} />
        <meshStandardMaterial color="#2c363f" metalness={0.5} roughness={0.5} />
      </mesh>
      {/* 平板拖车 + 载箱 */}
      <mesh position={[0, 0.55, 1.6]} castShadow raycast={() => null}>
        <boxGeometry args={[1.5, 0.25, 4.2]} />
        <meshStandardMaterial color="#39454f" metalness={0.6} roughness={0.55} />
      </mesh>
      <mesh position={[0, 1.02, 1.9]} castShadow raycast={() => null}>
        <boxGeometry args={[1.3, 0.68, 1.6]} />
        <meshStandardMaterial color="#3a5a72" metalness={0.5} roughness={0.6} />
      </mesh>
      {/* 轮组 */}
      {[-2.2, -0.6, 0.8, 2.4].map((dz, i) => (
        <mesh key={i} position={[0, 0.26, dz]} raycast={() => null}>
          <boxGeometry args={[0.3, 0.52, 0.52]} />
          <meshStandardMaterial color="#141a20" roughness={0.9} />
        </mesh>
      ))}
      {/* 车顶警灯 */}
      <mesh position={[0, 1.5, -1.6]} raycast={() => null}>
        <boxGeometry args={[0.5, 0.12, 0.3]} />
        <meshBasicMaterial color="#ffb040" toneMapped={false} />
      </mesh>
    </group>
  )
}

/** 通信天线杆：杆 + 双横臂 + 抛物面 + 顶灯 */
function AntennaPost({ x, z }: { x: number; z: number }) {
  return (
    <group position={[x, 0, z]}>
      <mesh position={[0, 3.2, 0]} castShadow raycast={() => null}>
        <cylinderGeometry args={[0.07, 0.12, 6.4, 8]} />
        <meshStandardMaterial color="#46525e" metalness={0.7} roughness={0.45} />
      </mesh>
      {[
        [2.6, 1.1],
        [3.8, 0.9],
      ].map(([y, w], i) => (
        <mesh key={i} position={[0, y, 0]} raycast={() => null}>
          <boxGeometry args={[w, 0.08, 0.08]} />
          <meshStandardMaterial color="#46525e" metalness={0.7} roughness={0.45} />
        </mesh>
      ))}
      <mesh position={[0.5, 5.0, 0]} rotation={[0, 0, -0.6]} castShadow raycast={() => null}>
        <cylinderGeometry args={[0.55, 0.55, 0.12, 14]} />
        <meshStandardMaterial color="#d6dbdf" roughness={0.5} metalness={0.3} />
      </mesh>
      <mesh position={[0, 6.5, 0]} raycast={() => null}>
        <sphereGeometry args={[0.07, 6, 6]} />
        <meshBasicMaterial color="#ff3b30" toneMapped={false} />
      </mesh>
    </group>
  )
}

/**
 * 港区地面层总成（纯视觉零碰撞，建筑足迹/草坪带/主路全部避让）：
 * 落位坪 + 3 泛光灯塔（2 座带 SpotLight 照落位坪）+ 灯塔 + 货箱堆×3
 * + 电缆桥架×3 + 风机×2 + 服务车×2 + 天线杆。
 */
function PortGroundLayer() {
  const lightTarget = useMemo(() => new THREE.Object3D(), [])
  return (
    <group name="port-ground-layer">
      <primitive object={lightTarget} position={[0, 0, -2]} />
      <LandingZone />
      {/* 泛光灯塔：西南 / 东南（带灯），东北（纯剪影） */}
      <FloodlightTower x={-12.5} z={9} rotY={0.5} withLight lightTarget={lightTarget} />
      <FloodlightTower x={14} z={6} rotY={-0.45} withLight lightTarget={lightTarget} />
      <FloodlightTower x={12} z={-18} rotY={2.6} />
      {/* 港口灯塔（东侧码头缘） */}
      <BeaconLighthouse x={64} z={-30} />
      {/* 货箱堆：机库前坪 / 东侧穹顶间 / 西南罐区旁 */}
      <CargoStack x={-20} z={10} rotY={0.1} variant={0} />
      <CargoStack x={34} z={12} rotY={-0.35} variant={1} />
      <CargoStack x={-34} z={-14} rotY={0.55} variant={2} />
      {/* 电缆桥架：主路两侧（气闸门楼前后分段避让） */}
      <CableTrayRun x={-5.6} z0={-2} z1={-7.5} />
      <CableTrayRun x={-5.6} z0={-16.5} z1={-34} />
      <CableTrayRun x={6.8} z0={-4} z1={-30} />
      {/* 风机（岛缘，生命感） */}
      <WindTurbine x={-44} z={30} phase={0.7} />
      <WindTurbine x={46} z={26} phase={2.1} />
      {/* 地面服务车 ×2 */}
      <ServiceVehicle x={-19} z={10.5} rotY={0.3} />
      <ServiceVehicle x={14} z={22} rotY={-1.2} />
      {/* 通信天线杆 */}
      <AntennaPost x={-10} z={-30} />
    </group>
  )
}

/* ---------------- 各建筑渲染（视觉足迹 ≤ 碰撞足迹） ---------------- */

/** 高耸指挥塔 */
function Tower({ b }: { b: PortBuilding }) {
  const [w, h, d] = b.size
  const mat = useAlloy(ALLOY)
  const dark = useAlloy(STEEL, 0.75, 0.45)
  return (
    <group position={[b.x, 0, b.z]} rotation={[0, b.yaw, 0]}>
      <mesh material={mat} position={[0, h / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[w, h, d]} />
      </mesh>
      {/* 顶部玻璃控制舱 */}
      <mesh material={dark} position={[0, h + 0.8, 0]}>
        <boxGeometry args={[w * 1.3, 1.6, d * 1.3]} />
      </mesh>
      <GlowStrip position={[0, h + 0.8, d * 0.66]} size={[w * 1.1, 0.7, 0.06]} />
      {/* 天线桅杆 */}
      <mesh position={[0, h + 3.2, 0]} raycast={() => null}>
        <cylinderGeometry args={[0.08, 0.12, 4, 6]} />
        <meshStandardMaterial color={ALLOY_DARK} metalness={0.8} roughness={0.4} />
      </mesh>
      {/* 竖向窗带 */}
      <GlowStrip position={[0, h * 0.55, d / 2 + 0.02]} size={[w * 0.4, h * 0.7, 0.05]} opacity={0.55} />
    </group>
  )
}

/** 半球穹顶建筑 */
function Dome({ b }: { b: PortBuilding }) {
  const [w, h] = b.size
  const r = w / 2
  const mat = useAlloy(ALLOY, 0.68, 0.52)
  const base = useAlloy(STEEL, 0.75, 0.45)
  return (
    <group position={[b.x, 0, b.z]} rotation={[0, b.yaw, 0]}>
      {/* 圆柱底座 */}
      <mesh material={base} position={[0, h * 0.32, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[r, r, h * 0.64, 20]} />
      </mesh>
      {/* 半球穹顶 */}
      <mesh material={mat} position={[0, h * 0.32, 0]} castShadow>
        <sphereGeometry args={[r, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
      </mesh>
      {/* 顶部环带灯 */}
      <mesh position={[0, h * 0.32 + r * 0.55, 0]} rotation={[Math.PI / 2, 0, 0]} raycast={() => null}>
        <torusGeometry args={[r * 0.7, 0.08, 6, 24]} />
        <meshBasicMaterial color={CYAN} transparent opacity={0.7} blending={THREE.AdditiveBlending} />
      </mesh>
      {/* 入口门灯 */}
      <GlowStrip position={[0, 1.2, r]} size={[w * 0.28, 2.2, 0.06]} color={GOLD} opacity={0.7} />
    </group>
  )
}

/** 大机库 */
function Hangar({ b }: { b: PortBuilding }) {
  const [w, h, d] = b.size
  const mat = useAlloy(ALLOY_DARK, 0.74, 0.5)
  return (
    <group position={[b.x, 0, b.z]} rotation={[0, b.yaw, 0]}>
      <mesh material={mat} position={[0, h / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[w, h, d]} />
      </mesh>
      {/* 拱形屋顶（半圆柱） */}
      <mesh position={[0, h, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[d / 2, d / 2, w, 16, 1, true, 0, Math.PI]} />
        <meshStandardMaterial color={ALLOY} metalness={0.7} roughness={0.5} side={THREE.DoubleSide} />
      </mesh>
      {/* 正面大门（分扇 + 中缝灯） */}
      <GlowStrip position={[0, h * 0.4, d / 2 + 0.03]} size={[w * 0.85, h * 0.75, 0.05]} opacity={0.18} />
      <GlowStrip position={[0, h * 0.4, d / 2 + 0.05]} size={[0.12, h * 0.7, 0.06]} />
      <GlowStrip position={[-w * 0.3, h - 0.4, d / 2 + 0.05]} size={[w * 0.25, 0.18, 0.06]} color={GOLD} />
    </group>
  )
}

/** 立式储罐 */
function Tank({ b }: { b: PortBuilding }) {
  const [w, h] = b.size
  const r = w / 2
  const mat = useAlloy(ALLOY, 0.72, 0.42)
  return (
    <group position={[b.x, 0, b.z]} rotation={[0, b.yaw, 0]}>
      <mesh material={mat} position={[0, h / 2, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[r, r, h, 16]} />
      </mesh>
      {/* 球顶 */}
      <mesh material={mat} position={[0, h, 0]}>
        <sphereGeometry args={[r, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2]} />
      </mesh>
      {/* 警示箍 */}
      <mesh position={[0, h * 0.6, 0]} rotation={[Math.PI / 2, 0, 0]} raycast={() => null}>
        <torusGeometry args={[r * 1.01, 0.06, 6, 20]} />
        <meshStandardMaterial color="#8a6a32" metalness={0.5} roughness={0.6} />
      </mesh>
    </group>
  )
}

/** 仓储棚屋 */
function Shed({ b }: { b: PortBuilding }) {
  const [w, h, d] = b.size
  const mat = useAlloy(ALLOY, 0.7, 0.5)
  return (
    <group position={[b.x, 0, b.z]} rotation={[0, b.yaw, 0]}>
      <mesh material={mat} position={[0, h / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[w, h, d]} />
      </mesh>
      {/* 双坡屋顶 */}
      <mesh position={[0, h + 0.6, 0]} rotation={[0, 0, 0]} castShadow>
        <boxGeometry args={[w * 1.08, 1.2, d * 1.08]} />
        <meshStandardMaterial color={ALLOY_DARK} metalness={0.72} roughness={0.48} />
      </mesh>
      <GlowStrip position={[0, h * 0.5, d / 2 + 0.03]} size={[w * 0.7, 0.5, 0.05]} opacity={0.5} />
      {/* 侧墙高窗灯带（生活区夜灯氛围） */}
      <GlowStrip position={[w / 2 + 0.03, h * 0.62, 0]} size={[0.05, 0.4, d * 0.62]} color={GOLD} opacity={0.42} />
      <GlowStrip position={[-w / 2 - 0.03, h * 0.62, 0]} size={[0.05, 0.4, d * 0.62]} color={GOLD} opacity={0.42} />
    </group>
  )
}

/** 停机坪（低矮圆盘 + 发光环） */
function Pad({ b }: { b: PortBuilding }) {
  const [w] = b.size
  const r = w / 2
  const mat = useAlloy('#2c3842', 0.5, 0.7)
  return (
    <group name={`port-${b.id}`} position={[b.x, 0, b.z]} rotation={[0, b.yaw, 0]}>
      <mesh material={mat} position={[0, 0.08, 0]} receiveShadow>
        <cylinderGeometry args={[r, r, 0.16, 28]} />
      </mesh>
      <mesh position={[0, 0.18, 0]} rotation={[Math.PI / 2, 0, 0]} raycast={() => null}>
        <torusGeometry args={[r * 0.85, 0.12, 6, 28]} />
        <meshBasicMaterial color={CYAN} transparent opacity={0.65} blending={THREE.AdditiveBlending} />
      </mesh>
      <GlowStrip position={[0, 0.2, 0]} size={[r * 1.4, 0.05, 0.18]} opacity={0.5} />
    </group>
  )
}

/** 太空电梯气闸：门楼式（两侧塔柱 + 横梁，中央留通道，不封死路径） */
function Airlock({ b }: { b: PortBuilding }) {
  const [w, h, d] = b.size
  const mat = useAlloy(ALLOY_DARK, 0.76, 0.44)
  const postW = w * 0.22
  return (
    <group name="port-airlock" position={[b.x, 0, b.z]} rotation={[0, b.yaw, 0]}>
      {[-1, 1].map((sx) => (
        <mesh key={sx} material={mat} position={[sx * (w / 2 - postW / 2), h / 2, 0]} castShadow receiveShadow>
          <boxGeometry args={[postW, h, d]} />
        </mesh>
      ))}
      {/* 顶部横梁 */}
      <mesh material={mat} position={[0, h - 0.6, 0]} castShadow>
        <boxGeometry args={[w, 1.2, d]} />
      </mesh>
      {/* 门柱内侧灯 + 横梁标识灯 */}
      {[-1, 1].map((sx) => (
        <GlowStrip key={sx} position={[sx * (w / 2 - postW), h * 0.5, d / 2 + 0.03]} size={[0.08, h * 0.6, 0.06]} />
      ))}
      <GlowStrip position={[0, h - 0.6, d / 2 + 0.04]} size={[w * 0.5, 0.3, 0.06]} color={GOLD} />
    </group>
  )
}

/** 程序化原语（GLB 缺位时的回退渲染；ENABLE_PORT_1TO1_BUILDINGS=false 时全量回退） */
function BuildingPrimitive({ b }: { b: PortBuilding }): ReactNode {
  switch (b.kind) {
    case 'tower':
      return <Tower b={b} />
    case 'dome':
      return <Dome b={b} />
    case 'hangar':
      return <Hangar b={b} />
    case 'tank':
      return <Tank b={b} />
    case 'shed':
      return <Shed b={b} />
    case 'pad':
      return <Pad b={b} />
    case 'airlock':
      return <Airlock b={b} />
    default:
      return null
  }
}

/**
 * 建筑节点：有 GLB 的走 1:1 模型，其余保持原语。
 * 加载期间用同款原语兜底（Suspense fallback），避免出现空地；加载完成后原语卸载。
 */
function BuildingNode({ b }: { b: PortBuilding }): ReactNode {
  const model = ENABLE_PORT_1TO1_BUILDINGS ? PORT_BUILDING_MODELS[b.id] : undefined
  if (model) {
    return (
      <Suspense fallback={<BuildingPrimitive b={b} />}>
        <PortArk b={b} model={model} />
      </Suspense>
    )
  }
  return <BuildingPrimitive b={b} />
}

/* ---------------- 碰撞注册 / 探针 ---------------- */

/**
 * 碰撞足迹必须注册在「世界坐标」：collisionRegistry.blockedAt(x, z) 收到的是
 * PlayerController 的 player.position（scene 世界系），ModelWrapper 也用 centerW
 * 注册。岛 group 由 EarthScene 定位到 earthSpawn.position（球面锚点，非世界原点），
 * 若直接用局部 b.x/b.z 注册，查询与注册会错位：气闸挡不住、远处建筑反而误挡。
 * 故把局部足迹平移 origin 后再注册；渲染仍使用局部坐标（group 已完成定位）。
 */
function usePortCollisions(origin: [number, number, number], full = false) {
  const ox = origin[0]
  const oz = origin[2]
  useLayoutEffect(() => {
    for (const b of PORT_BUILDINGS) {
      if (!SHOW_PORT_STATIC_BUILDINGS && !full && !PORT_FUNCTIONAL_BUILDINGS.has(b.id)) continue
      const id = `port:${b.id}`
      const wx = ox + b.x
      const wz = oz + b.z
      if (b.shape === 'circle') {
        collisionRegistry.register({ id, x: wx, z: wz, r: b.size[0] / 2 })
      } else {
        const obb: OBB = {
          cx: wx,
          cz: wz,
          hw: b.size[0] / 2,
          hd: b.size[2] / 2,
          rot: b.yaw,
        }
        collisionRegistry.register({ id, x: wx, z: wz, r: b.size[0] / 2, obb })
      }
    }
    return () => {
      for (const b of PORT_BUILDINGS) collisionRegistry.unregister(`port:${b.id}`)
    }
  }, [ox, oz, full])
}

function usePortActiveProbe() {
  useLayoutEffect(() => {
    if (!import.meta.env.DEV) return
    ;(window as unknown as { __portActive?: boolean }).__portActive = true
    return () => {
      delete (window as unknown as { __portActive?: boolean }).__portActive
    }
  }, [])
}

/* ---------------- 主组件 ---------------- */

/**
 * 港区渲染心跳（§254）：岛体真的在出帧时每帧 beat 一次。
 * 加载期整棵岛体会被 Suspense 反复挂载—卸载，effect cleanup 的时序不可靠，
 * 用「500ms 内有没有心跳」判断它是否还在画面上，给 LoadingOverlay 兜提示。
 */
function PortHeartbeat() {
  useFrame(() => beatPort())
  return null
}

/** @param origin 岛 group 的世界坐标（EarthScene 传入 earthSpawn.position），用于碰撞足迹平移
 *  @param full §304 完整港区外观：渲染全部静态建筑（tank/dome/hangar/tower/shed）与 UEG 基地核心区；
 *              `?view=port`（PortScene）传 true，地球宏观场景沿用默认 false。 */
const PORT_ISLAND_ORIGIN: [number, number, number] = [0, 0, 0]
export default function EarthPortIsland({
  origin = PORT_ISLAND_ORIGIN,
  full = false,
}: { origin?: [number, number, number]; full?: boolean } = {}) {
  usePortCollisions(origin, full)
  usePortActiveProbe()
  // §261 港区方位 HUD：把岛的世界落点发布给 DOM 层（纯平移，无 yaw）
  // 依赖必须拆成标量：origin 默认值是字面量数组时每次渲染都是新引用，
  // 用 [origin] 会让 publish/cleanup 每帧成对触发，DOM 侧读到的常是 null。
  useEffect(() => {
    portOriginBus.publish({ x: origin[0], z: origin[2] })
    return () => portOriginBus.publish(null)
  }, [origin[0], origin[2]])
  // 港区铺装：混凝土板块贴图（板块拼缝 + 污渍 + 轮胎痕），一整张贴图 = 24m
  const groundMat = useMemo(() => {
    const tex = getApronTex()
    const tile = 24
    tex.repeat.set((PORT_RADIUS * 2) / tile, (PORT_RADIUS * 2) / tile)
    return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.88, metalness: 0.1 })
  }, [])
  const sunDir = useMemo<[number, number, number]>(() => {
    const v = new THREE.Vector3(...SUN_POSITION).sub(new THREE.Vector3(...origin)).normalize()
    return [v.x, v.y, v.z]
  }, [origin])

  return (
    <group name="earth-port-island">
      <PortHeartbeat />
      {/* 环境壳：天空穹顶 / 海面 / 海堤 / 远景剪影（M2，见 PortEnvironment.tsx） */}
      <PortEnvironment sunDir={sunDir} />

      {/* 岛地面：以出生点为中心、覆盖软墙的水平铺装。
          顶面降到 y≈0.01（原 0.08 会埋住街道层 0.02-0.05 的标线/网格贴地元素） */}
      <mesh name="build-ground-port" material={groundMat} position={[0, -0.09, 0]} receiveShadow>
        <boxGeometry args={[PORT_RADIUS * 2, 0.2, PORT_RADIUS * 2]} />
      </mesh>

      {/* 港区地面层：落位坪标线 / 泛光灯塔 / 灯塔 / 货箱堆 / 桥架 / 风机 / 服务车（纯视觉） */}
      <PortGroundLayer />

      {/* §202e 港区街道氛围层：灯柱/引导标线/指示牌/指挥中心门头/停机坪（纯视觉零碰撞） */}
      <EarthPortStreets />
      {/* 建造网格（仅建造态由外部条件控制时可见；这里常驻淡网格作地面肌理，
          配合板块铺装降饱和，只保留若隐若现的工业划线感） */}
      <Grid
        position={[0, 0.02, 0]}
        cellSize={PORT_GRID}
        sectionSize={PORT_GRID * 5}
        cellColor="#182a34"
        sectionColor="#1e4653"
        cellThickness={0.35}
        sectionThickness={0.65}
        fadeDistance={70}
        fadeStrength={1.5}
        infiniteGrid
      />

      {/* 港区边缘生态：树列 / 绿篱，给硬质码头一条宜居边界 */}
      <PortVegetation />

      {PORT_BUILDINGS.filter((b) => full || SHOW_PORT_STATIC_BUILDINGS || PORT_FUNCTIONAL_BUILDINGS.has(b.id)).map((b) => (
        <BuildingNode key={b.id} b={b} />
      ))}

      {/* 南侧轨道发射工位：发射台 / 火箭 / 脐带塔 / 泛光灯 / 燃料与水塔 / 运输车 */}
      <PortLaunchSite position={[PORT_LAUNCH_PAD_LOCAL[0], 0, PORT_LAUNCH_PAD_LOCAL[1]]} />

      {/* UEG 地球基地核心区：地球宏观场景不渲染（§275）；§304 起 `?view=port` 完整港区恢复 */}
      {(full || SHOW_PORT_STATIC_BUILDINGS) && <PortUegBase origin={origin} />}
    </group>
  )
}
