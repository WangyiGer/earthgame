import { Suspense } from 'react'
import * as THREE from 'three'
import { useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { DistantElevator } from './DistantModels'
import ElevatorGround from './ElevatorGround'
import ElevatorTerrain from './ElevatorTerrain'
import { sinkY } from './earthMath'
import {
  BlinkDot,
  GlowRing,
  CityLights,
  AntennaMast,
  WindowRow,
  WindowBand,
  SteamPlume,
  RisingSparks,
  LatticeTower,
  mergedBoxes,
  mergedRods,
  mergedBeams,
  RivetBand,
  brightColor,
  type BoxSpec,
} from './models/Greebles'
import { detailProps } from './models/SurfaceTextures'
import { surface } from './materials/palette'

/**
 * 太空电梯 · 配套建筑群（地球赤道锚地工业城 · v2 巨构化 2026-10-31（锚固环/着陆坪/轻轨/探照灯/管廊桥/比例参照））
 * ----------------------------------------------------------------
 * 在太空电梯赤道锚点（DistantElevator）周边布置电影级配套建筑群，
 * 形成《流浪地球》式「巨构之下工业城」剪影。
 *
 * 布局（本地坐标 +Y 径向朝天，XZ 为球面切平面，锚点 = 原点）：
 *   r0.00-0.50  中央装甲围裙（八角护甲板环绕锚点）
 *   r0.00-0.98  环形基地平台（白甲内盘 + 深金属护圈 + 警示环带 + 板缝）
 *   r0.55-0.72  中环：穹顶居住舱×2 + 天线桅杆 + 运输停机坪
 *   r0.85-1.15  外环 6 座主建筑（聚变电厂/冷却塔×2/地下城/冶炼带/组件工厂/储罐群）
 *   r1.05-1.62  放射栈桥×4（桥面 + 灯带 + 运载车）+ 货舱方舱 + 能源舱
 *
 * 全部程序化（Greebles 零件 + mergedBoxes/mergedRods），无新增 GLB；
 * 灯光动画（脉冲环/航灯/舷窗/火星）提供生命感。
 */

/* ============ 材质与纹理 ============ */

let hazardTex: THREE.CanvasTexture | null = null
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

/* ============ 落地底座 ============ */

function LotPad({ r, az, size, yOffset = 0 }: { r: number; az: number; size: number; yOffset?: number }) {
  const x = Math.cos(az) * r
  const z = Math.sin(az) * r
  return (
    <group position={[x, yOffset, z]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.004, 0]} raycast={() => null}>
        <circleGeometry args={[size, 18]} />
        <meshStandardMaterial {...surface('paintDark', { roughness: 0.9, metalness: 0.08 })} />
      </mesh>
      <mesh position={[0, 0.012, 0]} raycast={() => null}>
        <cylinderGeometry args={[size, size, 0.018, 18, 1, true]} />
        <meshStandardMaterial color="#39434e" roughness={0.7} metalness={0.2} />
      </mesh>
    </group>
  )
}

/* ============ 聚变电厂（放大 + 装甲细节） ============ */

function FusionPlant({ r, az, rotY }: { r: number; az: number; rotY: number }) {
  const body = useMemo(
    () =>
      mergedBoxes([
        { p: [0, 0.1, 0], s: [0.52, 0.19, 0.34] }, // 主厂房
        { p: [0, 0.215, 0], s: [0.46, 0.055, 0.28] }, // 顶盖
        { p: [0.31, 0.175, 0], s: [0.05, 0.36, 0.05] }, // 烟囱
        { p: [0.25, 0.075, -0.2], s: [0.09, 0.14, 0.09] }, // 附楼
        { p: [-0.31, 0.055, 0.12], s: [0.1, 0.1, 0.14] }, // 配电间
        // 装甲板缝条
        { p: [0, 0.1, 0.172], s: [0.525, 0.018, 0.012] },
        { p: [0, 0.1, -0.172], s: [0.525, 0.018, 0.012] },
        { p: [0.262, 0.1, 0], s: [0.012, 0.19, 0.345] },
        // 顶盖通风墩
        ...[0, 1, 2, 3].map(
          (i) =>
            ({ p: [-0.18 + i * 0.12, 0.255, 0], s: [0.06, 0.045, 0.1], r: [0, 0, 0] }) as BoxSpec,
        ),
      ]),
    [],
  )
  const x = Math.cos(az) * r
  const z = Math.sin(az) * r
  return (
    <group position={[x, 0, z]} rotation={[0, rotY, 0]}>
      <mesh geometry={body} raycast={() => null}>
        <meshStandardMaterial {...surface('steelMid')} />
      </mesh>
      <WindowRow count={9} spacing={0.055} y={0.1} z={0.172} w={0.04} h={0.032} color="#bfefff" opacity={0.9} />
      <WindowRow count={9} spacing={0.055} y={0.16} z={0.172} w={0.035} h={0.024} color="#bfefff" opacity={0.65} />
      {/* 冷却罐 */}
      <mesh position={[0.4, 0.09, 0.06]}>
        <cylinderGeometry args={[0.065, 0.072, 0.18, 12]} />
        <meshStandardMaterial {...surface('steelMid')} />
      </mesh>
      <BlinkDot position={[0.31, 0.375, 0]} color="#ff6a1a" size={0.028} speed={1.8} />
    </group>
  )
}

/* ============ 双曲线冷却塔×2（放大 + 蒸汽） ============ */

function CoolingTowers({ r, az, rotY }: { r: number; az: number; rotY: number }) {
  const x = Math.cos(az) * r
  const z = Math.sin(az) * r
  return (
    <group position={[x, 0, z]} rotation={[0, rotY, 0]}>
      {[-0.14, 0.14].map((dx, i) => (
        <group key={i} position={[dx, 0, 0]}>
          {/* 双曲线筒体（开口，内壁可见） */}
          <mesh position={[0, 0.145, 0]}>
            <cylinderGeometry args={[0.052, 0.078, 0.29, 14, 1, true]} />
            <meshStandardMaterial {...surface('steelMid')} side={THREE.DoubleSide} />
          </mesh>
          {/* 筒体环箍 */}
          <mesh position={[0, 0.145, 0]}>
            <torusGeometry args={[0.058, 0.008, 6, 16]} />
            <meshStandardMaterial {...surface('steelMid')} />
          </mesh>
          {/* 基座 */}
          <mesh position={[0, 0.025, 0]}>
            <cylinderGeometry args={[0.082, 0.09, 0.05, 14]} />
            <meshStandardMaterial {...surface('steelMid')} />
          </mesh>
          <SteamPlume origin={[0, 0.29, 0]} rise={0.22} size={0.07} count={5} duration={3.8} color="#dfeaf2" />
        </group>
      ))}
    </group>
  )
}

/* ============ 地下城集结区（放大） ============ */

function UndercityGate({ r, az, rotY }: { r: number; az: number; rotY: number }) {
  const ring = useMemo(
    () =>
      mergedBoxes(
        Array.from({ length: 6 }, (_, i) => {
          const a = (i / 6) * Math.PI * 2
          return { p: [Math.cos(a) * 0.16, 0.075, Math.sin(a) * 0.16], s: [0.045, 0.15, 0.075], r: [0, -a, 0] }
        }),
      ),
    [],
  )
  const x = Math.cos(az) * r
  const z = Math.sin(az) * r
  return (
    <group position={[x, 0, z]} rotation={[0, rotY, 0]}>
      <mesh geometry={ring} raycast={() => null}>
        <meshStandardMaterial {...surface('steelDark')} />
      </mesh>
      <mesh position={[0, 0.03, 0]}>
        <cylinderGeometry args={[0.135, 0.16, 0.06, 6]} />
        <meshStandardMaterial {...surface('rubber')} />
      </mesh>
      {/* 斜井通道 */}
      <mesh position={[0.22, 0.055, 0]} rotation={[0, 0, -0.1]}>
        <boxGeometry args={[0.28, 0.075, 0.11]} />
        <meshStandardMaterial {...surface('steelDark')} />
      </mesh>
      {/* 防爆门框 */}
      <mesh position={[0.36, 0.055, 0]}>
        <boxGeometry args={[0.03, 0.12, 0.13]} />
        <meshStandardMaterial {...surface('steelDark')} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.068, 0]}>
        <circleGeometry args={[0.095, 6]} />
        <meshBasicMaterial color="#ffd9a0" transparent opacity={0.5} blending={THREE.AdditiveBlending} depthWrite={false} />
      </mesh>
      <BlinkDot position={[0, 0.16, 0]} color="#ffd9a0" size={0.026} speed={2.4} />
    </group>
  )
}

/* ============ 合金冶炼带（放大 + 火星） ============ */

function SmelterRow({ r, az, rotY }: { r: number; az: number; rotY: number }) {
  const body = useMemo(
    () =>
      mergedBoxes([
        { p: [0, 0.085, 0], s: [0.58, 0.16, 0.24] }, // 主厂房长条
        { p: [-0.19, 0.19, 0], s: [0.07, 0.25, 0.07] }, // 烟囱 A
        { p: [0.19, 0.175, 0], s: [0.058, 0.22, 0.058] }, // 烟囱 B
        { p: [0.09, 0.03, -0.155], s: [0.2, 0.055, 0.085] }, // 附属
        // 装甲压条
        { p: [0, 0.085, 0.122], s: [0.585, 0.02, 0.012] },
        { p: [0, 0.085, -0.122], s: [0.585, 0.02, 0.012] },
      ]),
    [],
  )
  const x = Math.cos(az) * r
  const z = Math.sin(az) * r
  return (
    <group position={[x, 0, z]} rotation={[0, rotY, 0]}>
      <mesh geometry={body} raycast={() => null}>
        <meshStandardMaterial {...surface('steelMid')} />
      </mesh>
      <WindowRow count={11} spacing={0.05} y={0.075} z={0.122} w={0.034} h={0.028} color="#ffb066" opacity={0.9} />
      <RisingSparks count={12} radius={0.035} height={0.3} color="#ff9a4d" speed={0.9} origin={[-0.19, 0.31, 0]} />
      <RisingSparks count={9} radius={0.03} height={0.26} color="#ffb066" speed={0.8} origin={[0.19, 0.28, 0]} />
      <BlinkDot position={[-0.19, 0.335, 0]} color="#ff3b30" size={0.025} speed={2.2} />
      <BlinkDot position={[0.19, 0.3, 0]} color="#ff6a1a" size={0.022} speed={1.9} />
    </group>
  )
}

/* ============ 组件工厂（放大 + 穹顶 + 龙门吊） ============ */

function ComponentPlant({ r, az, rotY }: { r: number; az: number; rotY: number }) {
  const x = Math.cos(az) * r
  const z = Math.sin(az) * r
  return (
    <group position={[x, 0, z]} rotation={[0, rotY, 0]}>
      <mesh position={[0, 0.085, 0]}>
        <boxGeometry args={[0.46, 0.16, 0.3]} />
        <meshStandardMaterial {...surface('steelMid')} />
      </mesh>
      {/* 穹顶 */}
      <mesh position={[0.09, 0.185, 0]}>
        <sphereGeometry args={[0.095, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshStandardMaterial {...surface('steelMid')} />
      </mesh>
      {/* 装甲压条 */}
      <mesh position={[0, 0.085, 0.152]}>
        <boxGeometry args={[0.465, 0.02, 0.012]} />
        <meshStandardMaterial {...surface('steelDark')} />
      </mesh>
      <WindowRow count={8} spacing={0.055} y={0.085} z={0.153} w={0.038} h={0.03} color="#bfefff" opacity={0.85} />
      {/* 龙门吊 */}
      <mesh position={[0, 0.235, 0]}>
        <boxGeometry args={[0.52, 0.02, 0.042]} />
        <meshStandardMaterial {...surface('steelDark')} />
      </mesh>
      {[-0.25, 0.25].map((dx) => (
        <mesh key={dx} position={[dx, 0.115, 0]}>
          <boxGeometry args={[0.022, 0.23, 0.03]} />
          <meshStandardMaterial {...surface('steelDark')} />
        </mesh>
      ))}
      <BlinkDot position={[0, 0.255, 0]} color="#7fe9ff" size={0.022} speed={1.7} />
    </group>
  )
}

/* ============ 储罐群（放大 + 4 罐） ============ */

function TankFarm({ r, az, rotY }: { r: number; az: number; rotY: number }) {
  const x = Math.cos(az) * r
  const z = Math.sin(az) * r
  const tanks = [
    { dx: -0.15, dz: 0, h: 0.24, rad: 0.072 },
    { dx: 0.03, dz: 0.08, h: 0.3, rad: 0.08 },
    { dx: 0.15, dz: -0.06, h: 0.2, rad: 0.065 },
    { dx: -0.04, dz: -0.11, h: 0.17, rad: 0.058 },
  ]
  return (
    <group position={[x, 0, z]} rotation={[0, rotY, 0]}>
      {tanks.map((t, i) => (
        <group key={i} position={[t.dx, 0, t.dz]}>
          <mesh position={[0, t.h / 2, 0]}>
            <cylinderGeometry args={[t.rad, t.rad, t.h, 12]} />
            <meshStandardMaterial {...surface('steelMid')} />
          </mesh>
          <mesh position={[0, t.h, 0]}>
            <cylinderGeometry args={[t.rad * 0.8, t.rad, 0.028, 12]} />
            <meshStandardMaterial {...surface('steelMid')} />
          </mesh>
          <mesh position={[0, t.h * 0.4, 0]}>
            <cylinderGeometry args={[t.rad + 0.008, t.rad + 0.008, 0.018, 12, 1, true]} />
            <meshStandardMaterial color="#6a5a3a" metalness={0.5} roughness={0.6} />
          </mesh>
          <mesh position={[0, t.h * 0.72, 0]}>
            <cylinderGeometry args={[t.rad + 0.008, t.rad + 0.008, 0.018, 12, 1, true]} />
            <meshStandardMaterial color="#6a5a3a" metalness={0.5} roughness={0.6} />
          </mesh>
        </group>
      ))}
      <BlinkDot position={[0.03, 0.325, 0.08]} color="#7fe9ff" size={0.025} speed={1.6} />
    </group>
  )
}

/* ============ 穹顶居住舱（新增） ============ */

function HabitatDome({
  position,
  rotY = 0,
  r = 0.24,
  glassColor = '#7fe9ff',
}: {
  position: [number, number, number]
  rotY?: number
  r?: number
  glassColor?: string
}) {
  const ribs = useMemo(() => {
    const specs: BoxSpec[] = []
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2
      specs.push({
        p: [Math.cos(a) * r * 0.72, r * 0.52, Math.sin(a) * r * 0.72],
        s: [0.02, r * 0.6, 0.02],
        r: [Math.sin(a) * 0.55, -a, -Math.cos(a) * 0.55],
      })
    }
    return mergedBoxes(specs)
  }, [r])
  return (
    <group position={position} rotation={[0, rotY, 0]}>
      <mesh position={[0, 0.055, 0]}>
        <cylinderGeometry args={[r * 1.12, r * 1.2, 0.11, 14]} />
        <meshStandardMaterial {...surface('steelDark')} />
      </mesh>
      <mesh position={[0, 0.09, 0]}>
        <sphereGeometry args={[r, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshStandardMaterial
          color={glassColor}
          metalness={0.25}
          roughness={0.18}
          transparent
          opacity={0.32}
          emissive={new THREE.Color(glassColor)}
          emissiveIntensity={0.3}
        />
      </mesh>
      <mesh geometry={ribs} position={[0, 0.015, 0]}>
        <meshStandardMaterial {...surface('steelDark')} />
      </mesh>
      <group position={[0, 0.09, 0]}>
        <CityLights count={22} radius={r * 0.7} yMin={0.02} yMax={r * 0.55} color="#ffd9a0" size={0.026} />
      </group>
      <BlinkDot position={[0, 0.09 + r * 0.97, 0]} color="#ff3b30" size={0.024} speed={2.2} />
      <WindowBand radius={r * 1.16} y={0.068} count={10} w={0.06} h={0.032} color="#ffd9a0" opacity={0.85} />
    </group>
  )
}

/* ============ 货舱方舱（新增） ============ */

function CargoCluster({
  position,
  rotY = 0,
  variant = 0,
}: {
  position: [number, number, number]
  rotY?: number
  variant?: number
}) {
  const geo = useMemo(() => {
    const s: BoxSpec[] = []
    s.push({ p: [0, 0.085, 0], s: [0.3, 0.15, 0.2] })
    s.push({ p: [0.02, 0.23, 0], s: [0.27, 0.13, 0.18] })
    s.push({ p: [0, 0.085, 0.102], s: [0.31, 0.028, 0.011] })
    s.push({ p: [0.02, 0.23, 0.093], s: [0.28, 0.025, 0.011] })
    for (const dx of [-0.15, 0.15]) for (const dz of [-0.1, 0.1]) s.push({ p: [dx, 0.17, dz], s: [0.032, 0.17, 0.032] })
    return mergedBoxes(s)
  }, [])
  const glowGeo = useMemo(
    () =>
      mergedBoxes([
        { p: [0, 0.164, 0.103], s: [0.29, 0.012, 0.007] },
        { p: [0.02, 0.3, 0.094], s: [0.26, 0.011, 0.007] },
      ]),
    [],
  )
  return (
    <group position={position} rotation={[0, rotY, 0]}>
      <mesh geometry={geo}>
        <meshStandardMaterial {...surface(variant % 2 ? 'steelMid' : 'steelDark')} />
      </mesh>
      <mesh geometry={glowGeo}>
        <meshBasicMaterial color={brightColor('#7fe9ff', 1.7)} transparent opacity={0.8} blending={THREE.AdditiveBlending} depthWrite={false} />
      </mesh>
      <mesh position={[0.152, 0.085, 0]}>
        <planeGeometry args={[0.11, 0.09]} />
        <meshStandardMaterial map={getHazardTex()} roughness={0.75} metalness={0.1} />
      </mesh>
    </group>
  )
}

/* ============ 运输停机坪（放大） ============ */

function TransportPad({ r, az, rotY, yOffset = 0 }: { r: number; az: number; rotY: number; yOffset?: number }) {
  const x = Math.cos(az) * r
  const z = Math.sin(az) * r
  const truck = useMemo<BoxSpec[]>(
    () => [
      { p: [0, 0.016, 0], s: [0.19, 0.017, 0.048] },
      { p: [0.06, 0.027, 0], s: [0.054, 0.022, 0.042] },
      { p: [-0.04, 0.025, 0], s: [0.095, 0.019, 0.044] },
      { p: [0.067, 0.045, 0], s: [0.008, 0.008, 0.028] },
    ],
    [],
  )
  return (
    <group position={[x, yOffset, z]} rotation={[0, rotY, 0]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.012, 0]}>
        <circleGeometry args={[0.21, 22]} />
        <meshStandardMaterial {...surface('paintDark', { roughness: 0.9, metalness: 0.08 })} />
      </mesh>
      <mesh position={[0, 0.018, 0]}>
        <cylinderGeometry args={[0.21, 0.21, 0.022, 22, 1, true]} />
        <meshStandardMaterial map={getHazardTex()} roughness={0.78} metalness={0.12} side={THREE.DoubleSide} />
      </mesh>
      <GlowRing radius={0.185} tube={0.01} color="#ffd9a0" y={0.03} opacity={0.5} />
      <mesh geometry={mergedBoxes(truck)} position={[0, 0, 0.085]} raycast={() => null}>
        <meshStandardMaterial {...surface('steelDark')} />
      </mesh>
    </group>
  )
}

/* ============ 放射栈桥（新增） ============ */

function Causeway({ angle, idx }: { angle: number; idx: number }) {
  const { deck, glow } = useMemo(() => {
    const dir = [Math.cos(angle), Math.sin(angle)] as const
    const d: BoxSpec[] = []
    const g: BoxSpec[] = []
    const r0 = 0.95
    const r1 = 1.58
    const mid = (r0 + r1) / 2
    const len = r1 - r0
    d.push({ p: [dir[0] * mid, 0.052, dir[1] * mid], s: [len, 0.048, 0.15], r: [0, -angle, 0] })
    for (const side of [-0.082, 0.082]) {
      d.push({
        p: [dir[0] * mid + Math.cos(angle + Math.PI / 2) * side, 0.095, dir[1] * mid + Math.sin(angle + Math.PI / 2) * side],
        s: [len, 0.04, 0.02],
        r: [0, -angle, 0],
      })
      g.push({
        p: [dir[0] * mid + Math.cos(angle + Math.PI / 2) * side, 0.116, dir[1] * mid + Math.sin(angle + Math.PI / 2) * side],
        s: [len * 0.92, 0.011, 0.007],
        r: [0, -angle, 0],
      })
    }
    for (let i = 0; i < 3; i++) {
      const rr = r0 + 0.15 + (i / 2) * (len - 0.3)
      d.push({ p: [dir[0] * rr, 0.02, dir[1] * rr], s: [0.05, 0.04, 0.12], r: [0, -angle, 0] })
    }
    return { deck: mergedBoxes(d), glow: mergedBoxes(g) }
  }, [angle])

  const truckPos: [number, number, number] = [Math.cos(angle) * 1.22, 0.075, Math.sin(angle) * 1.22]
  return (
    <group>
      <mesh geometry={deck} raycast={() => null}>
        <meshStandardMaterial {...surface('steelDark')} />
      </mesh>
      <mesh geometry={glow} raycast={() => null}>
        <meshBasicMaterial color={brightColor('#7fe9ff', 1.8)} transparent opacity={0.75} blending={THREE.AdditiveBlending} depthWrite={false} />
      </mesh>
      <BlinkDot position={[Math.cos(angle) * 1.58, 0.125, Math.sin(angle) * 1.58]} color="#ff3b30" size={0.022} speed={1.5 + idx * 0.2} />
      {/* 运载车 */}
      <group position={truckPos} rotation={[0, -angle + (idx % 2 ? Math.PI : 0), 0]}>
        <mesh raycast={() => null}>
          <boxGeometry args={[0.115, 0.016, 0.042]} />
          <meshStandardMaterial {...surface('steelDark')} />
        </mesh>
        <mesh position={[0.035, 0.022, 0]} raycast={() => null}>
          <boxGeometry args={[0.036, 0.022, 0.04]} />
          <meshStandardMaterial {...surface('steelDark')} />
        </mesh>
      </group>
    </group>
  )
}

/* ============ 能源舱（新增） ============ */

function PowerModule({ position, rotY = 0 }: { position: [number, number, number]; rotY?: number }) {
  const pipeGeo = useMemo(
    () =>
      mergedRods([
        { from: [-0.26, 0.1, 0], to: [-0.04, 0.1, 0], radius: 0.02 },
        { from: [-0.04, 0.1, 0], to: [-0.04, 0.18, 0], radius: 0.02 },
        { from: [0.26, 0.1, 0], to: [0.04, 0.1, 0], radius: 0.02 },
        { from: [0.04, 0.1, 0], to: [0.04, 0.18, 0], radius: 0.02 },
      ]),
    [],
  )
  return (
    <group position={position} rotation={[0, rotY, 0]}>
      {[-0.115, 0.115].map((z, i) => (
        <group key={i} position={[0, 0, z]}>
          <mesh position={[0, 0.105, 0]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.088, 0.088, 0.46, 12]} />
            <meshStandardMaterial {...surface('steelMid')} />
          </mesh>
          <mesh position={[0.232, 0.105, 0]} rotation={[0, 0, Math.PI / 2]}>
            <sphereGeometry args={[0.088, 10, 8]} />
            <meshStandardMaterial {...surface('steelMid')} />
          </mesh>
        </group>
      ))}
      <mesh geometry={pipeGeo}>
        <meshStandardMaterial {...surface('steelMid')} />
      </mesh>
      <BlinkDot position={[0, 0.21, 0.115]} color="#ff6a1a" size={0.018} speed={1.6} />
    </group>
  )
}

/* ============ 球冠地基（弯曲地壳，贴合地球曲率） ============ */

/**
 * 把平面建筑群"托"在弯曲球面上的地基。
 * 球心放在锚点下方 R 处（局部 (0,-R,0)），北极对准锚点方向，
 * 表面是凸球冠——建筑群按 sinkY 下沉后正好坐在球冠上，
 * 边缘不再悬空。覆盖锚地半径 coverR（含 ElevatorPort 港区）。
 */
function SphericalFoundation({ R = 8.04, coverR = 4.2, color = '#1e262e' }: { R?: number; coverR?: number; color?: string }) {
  const theta = Math.asin(Math.min(0.999, coverR / R))
  return (
    <group position={[0, -R, 0]}>
      <mesh raycast={() => null}>
        <sphereGeometry args={[R, 72, 28, 0, Math.PI * 2, 0, theta]} />
        <meshStandardMaterial {...surface('paintDark', { roughness: 0.9, metalness: 0.08 })} color={color} side={THREE.DoubleSide} />
      </mesh>
      {/* 环缘压边（外圈一圈深金属箍，盖住球冠边缘与地表交接） */}
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, R * Math.cos(theta), 0]}>
        <torusGeometry args={[R * Math.sin(theta), 0.06, 8, 48]} />
        <meshStandardMaterial {...surface('steelDark')} />
      </mesh>
    </group>
  )
}

/* ============ 中央环形基地平台 ============ */

function BasePlatform() {
  const deckSpecs = useMemo(() => {
    const s: BoxSpec[] = []
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2
      s.push({ p: [Math.cos(a) * 0.78, 0.078, Math.sin(a) * 0.78], s: [0.28, 0.012, 0.018], r: [0, -a, 0] })
    }
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8
      s.push({ p: [Math.cos(a) * 0.4, 0.072, Math.sin(a) * 0.4], s: [0.2, 0.08, 0.042], r: [0, -a, 0] })
    }
    return mergedBoxes(s)
  }, [])
  const rimPosts = useMemo(() => {
    const s: BoxSpec[] = []
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2
      s.push({ p: [Math.cos(a) * 0.98, 0.1, Math.sin(a) * 0.98], s: [0.032, 0.125, 0.032], r: [0, -a, 0] })
    }
    return mergedBoxes(s)
  }, [])
  return (
    <group>
      {/* 主甲板 */}
      <mesh position={[0, 0.045, 0]}>
        <cylinderGeometry args={[0.98, 1.03, 0.09, 36]} />
        <meshStandardMaterial {...surface('paintDark', { roughness: 0.9, metalness: 0.08 })} {...detailProps(3, 0.35)} />
      </mesh>
      {/* 白甲内盘 */}
      <mesh position={[0, 0.096, 0]}>
        <cylinderGeometry args={[0.76, 0.8, 0.035, 32]} />
        <meshStandardMaterial color="#7f8e99" metalness={0.4} roughness={0.68} {...detailProps(2.2, 0.4)} />
      </mesh>
      {/* 深金属护圈 */}
      <mesh position={[0, 0.1, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.98, 0.052, 8, 40]} />
        <meshStandardMaterial {...surface('steelDark')} />
      </mesh>
      {/* 警示环带 */}
      <mesh position={[0, 0.055, 0]}>
        <cylinderGeometry args={[0.982, 0.982, 0.036, 40, 1, true]} />
        <meshStandardMaterial map={getHazardTex()} roughness={0.78} metalness={0.12} side={THREE.DoubleSide} />
      </mesh>
      <mesh geometry={deckSpecs} raycast={() => null}>
        <meshStandardMaterial {...surface('steelDark')} />
      </mesh>
      <mesh geometry={rimPosts} raycast={() => null}>
        <meshStandardMaterial {...surface('steelDark')} />
      </mesh>
      <GlowRing radius={0.945} tube={0.02} color="#35e0ff" y={0.114} opacity={0.55} />
      <GlowRing radius={0.78} tube={0.015} color="#7fe9ff" y={0.112} opacity={0.32} />
      <WindowBand radius={0.982} y={0.088} count={26} w={0.05} h={0.02} color="#7fe9ff" opacity={0.8} />
    </group>
  )
}


/* ============ v2 巨构化增补（VLM 审计 45% → 冲 70%+） ============ */

/** 巨型锚固环：六棱厚环平台 + 四锚固墩 + 螺栓环（治"锚固环体量单薄"） */
function AnchorRing() {
  const bolts = useMemo(() => {
    const s: BoxSpec[] = []
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2
      s.push({ p: [Math.cos(a) * 0.4, 0.075, Math.sin(a) * 0.4], s: [0.026, 0.036, 0.026], r: [0, -a, 0] })
    }
    return mergedBoxes(s)
  }, [])
  return (
    <group>
      {/* 六棱厚环体 */}
      <mesh position={[0, 0.065, 0]} rotation={[0, Math.PI / 6, 0]}>
        <cylinderGeometry args={[0.46, 0.52, 0.11, 6]} />
        <meshStandardMaterial {...surface('steelDark')} {...detailProps(2.2, 0.35)} />
      </mesh>
      <mesh position={[0, 0.13, 0]} rotation={[0, Math.PI / 6, 0]}>
        <cylinderGeometry args={[0.36, 0.46, 0.036, 6]} />
        <meshStandardMaterial {...surface('steelMid')} />
      </mesh>
      {/* 警示封边 */}
      <mesh position={[0, 0.02, 0]} rotation={[0, Math.PI / 6, 0]}>
        <cylinderGeometry args={[0.525, 0.53, 0.032, 6, 1, true]} />
        <meshStandardMaterial map={getHazardTex()} roughness={0.8} metalness={0.1} side={THREE.DoubleSide} />
      </mesh>
      {/* 四锚固墩（斜拉索导向） */}
      {[0, 1, 2, 3].map((k) => {
        const a = (k / 4) * Math.PI * 2 + Math.PI / 4
        const px = Math.cos(a) * 0.43
        const pz = Math.sin(a) * 0.43
        return (
          <group key={k} position={[px, 0.1, pz]} rotation={[0, -a, 0]}>
            <mesh position={[0, 0.055, 0]}>
              <boxGeometry args={[0.095, 0.11, 0.14]} />
              <meshStandardMaterial {...surface('steelDark')} />
            </mesh>
            <mesh position={[0, 0.125, 0]} rotation={[Math.PI / 2, 0, 0]}>
              <torusGeometry args={[0.034, 0.011, 6, 12]} />
              <meshStandardMaterial {...surface('steelDark')} />
            </mesh>
            <mesh position={[0, 0.018, 0]}>
              <boxGeometry args={[0.12, 0.024, 0.16]} />
              <meshStandardMaterial map={getHazardTex()} roughness={0.78} />
            </mesh>
          </group>
        )
      })}
      <mesh geometry={bolts} raycast={() => null}>
        <meshStandardMaterial {...surface('steelDark')} />
      </mesh>
      <BlinkDot position={[0.43, 0.26, 0.43]} color="#ff6a1a" size={0.014} speed={1.7} />
      <BlinkDot position={[-0.43, 0.26, -0.43]} color="#ff3b30" size={0.014} speed={2.3} />
    </group>
  )
}

/** 重型着陆坪：同心圆标线 + 危险带边框 + 四灯柱 */
function LandingPad({ r, az, rotY = 0 }: { r: number; az: number; rotY?: number }) {
  const px = Math.cos(az) * r
  const pz = Math.sin(az) * r
  const y = sinkY(r) + 0.02
  return (
    <group position={[px, y, pz]} rotation={[0, rotY, 0]}>
      <mesh position={[0, 0.008, 0]}>
        <cylinderGeometry args={[0.24, 0.24, 0.016, 24]} />
        <meshStandardMaterial {...surface('paintDark', { roughness: 0.9, metalness: 0.08 })} {...detailProps(1.8, 0.3)} />
      </mesh>
      <mesh position={[0, 0.017, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.19, 0.235, 32]} />
        <meshBasicMaterial color="#e8d24a" transparent opacity={0.85} />
      </mesh>
      <mesh position={[0, 0.017, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.09, 0.118, 24]} />
        <meshBasicMaterial color="#e8d24a" transparent opacity={0.7} />
      </mesh>
      {[0, 1, 2, 3].map((k) => (
        <mesh key={k} position={[0, 0.017, 0]} rotation={[-Math.PI / 2, 0, (k * Math.PI) / 2]}>
          <planeGeometry args={[0.032, 0.2]} />
          <meshBasicMaterial color="#cfd6dc" transparent opacity={0.55} />
        </mesh>
      ))}
      <mesh position={[0, 0.012, 0]}>
        <cylinderGeometry args={[0.242, 0.242, 0.008, 24, 1, true]} />
        <meshStandardMaterial map={getHazardTex()} roughness={0.85} side={THREE.DoubleSide} />
      </mesh>
      {[0, 1, 2, 3].map((k) => {
        const a = (k / 4) * Math.PI * 2 + Math.PI / 4
        return (
          <group key={k} position={[Math.cos(a) * 0.25, 0.01, Math.sin(a) * 0.25]}>
            <mesh position={[0, 0.035, 0]}>
              <cylinderGeometry args={[0.006, 0.008, 0.07, 6]} />
              <meshStandardMaterial {...surface('steelDark')} />
            </mesh>
            <mesh position={[0, 0.075, 0]}>
              <sphereGeometry args={[0.014, 8, 8]} />
              <meshBasicMaterial color="#ffb040" />
            </mesh>
          </group>
        )
      })}
      <BlinkDot position={[0, 0.05, 0.25]} color="#ff3b30" size={0.01} speed={2.0} />
    </group>
  )
}

/** 探照灯塔：格构杆 + 双头灯 + 半透明光锥 */
function LightTower({ position, rotY = 0 }: { position: [number, number, number]; rotY?: number }) {
  const beamMat = useMemo(
    () => new THREE.MeshBasicMaterial({ color: '#ffe9c8', transparent: true, opacity: 0.13, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
    [],
  )
  return (
    <group position={position} rotation={[0, rotY, 0]}>
      <mesh position={[0, 0.13, 0]}>
        <cylinderGeometry args={[0.013, 0.02, 0.26, 6]} />
        <meshStandardMaterial {...surface('steelDark')} />
      </mesh>
      <mesh position={[0, 0.3, 0]}>
        <cylinderGeometry args={[0.009, 0.013, 0.12, 6]} />
        <meshStandardMaterial {...surface('steelDark')} />
      </mesh>
      <mesh position={[0, 0.368, 0]}>
        <boxGeometry args={[0.06, 0.014, 0.06]} />
        <meshStandardMaterial {...surface('steelDark')} />
      </mesh>
      {[-1, 1].map((s) => (
        <group key={s} position={[s * 0.02, 0.385, 0]} rotation={[0, 0, s * -0.5]}>
          <mesh position={[0, 0.014, 0]}>
            <boxGeometry args={[0.024, 0.03, 0.024]} />
            <meshStandardMaterial {...surface('steelDark')} />
          </mesh>
          <mesh position={[0, -0.004, 0.012]} rotation={[Math.PI / 2, 0, 0]}>
            <circleGeometry args={[0.011, 10]} />
            <meshBasicMaterial color="#ffe9c8" />
          </mesh>
          <mesh position={[0.005, -0.13, 0.1]} rotation={[Math.PI / 2.6, 0, -s * 0.35]}>
            <cylinderGeometry args={[0.014, 0.1, 0.3, 10, 1, true]} />
            <primitive object={beamMat} attach="material" />
          </mesh>
        </group>
      ))}
      <BlinkDot position={[0, 0.42, 0]} color="#ff3b30" size={0.01} speed={2.6} />
    </group>
  )
}

/** 环形轻轨 + 两台穿梭车反向巡航（运输系统） */
function ShuttleRing() {
  const R = 1.3
  const y = sinkY(R) + 0.028
  const piers = useMemo(() => {
    const s: BoxSpec[] = []
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2
      s.push({ p: [Math.cos(a) * R, 0, Math.sin(a) * R], s: [0.03, 0.05, 0.03], r: [0, -a, 0] })
    }
    return mergedBoxes(s)
  }, [])
  const podA = useRef<THREE.Group>(null)
  const podB = useRef<THREE.Group>(null)
  useFrame((st: { clock: { elapsedTime: number } }) => {
    const t = st.clock.elapsedTime
    if (podA.current) {
      const a = t * 0.22
      podA.current.position.set(Math.cos(a) * R, 0.028, Math.sin(a) * R)
      podA.current.rotation.y = -a
    }
    if (podB.current) {
      const a = -t * 0.17 + 2.4
      podB.current.position.set(Math.cos(a) * R, 0.028, Math.sin(a) * R)
      podB.current.rotation.y = -a
    }
  })
  return (
    <group position={[0, y, 0]}>
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[R, 0.004, 6, 64]} />
        <meshStandardMaterial {...surface('steelDark')} />
      </mesh>
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}>
        <torusGeometry args={[R + 0.024, 0.003, 6, 64]} />
        <meshStandardMaterial {...surface('steelDark')} />
      </mesh>
      <mesh geometry={piers} raycast={() => null}>
        <meshStandardMaterial {...surface('steelDark')} />
      </mesh>
      <group ref={podA} position={[R, 0.028, 0]}>
        <mesh position={[0, 0.012, 0]}>
          <boxGeometry args={[0.1, 0.02, 0.036]} />
          <meshStandardMaterial {...surface('metal')} />
        </mesh>
        <mesh position={[-0.02, 0.03, 0]}>
          <boxGeometry args={[0.045, 0.018, 0.03]} />
          <meshStandardMaterial {...surface('steelDark')} />
        </mesh>
        <BlinkDot position={[0, 0.048, 0]} color="#ffb040" size={0.008} speed={2.2} />
      </group>
      <group ref={podB} position={[-R * 0.75, 0.028, R * 0.66]}>
        <mesh position={[0, 0.012, 0]}>
          <boxGeometry args={[0.1, 0.02, 0.036]} />
          <meshStandardMaterial {...surface('metal')} />
        </mesh>
        <mesh position={[-0.02, 0.03, 0]}>
          <boxGeometry args={[0.045, 0.018, 0.03]} />
          <meshStandardMaterial {...surface('steelDark')} />
        </mesh>
        <BlinkDot position={[0, 0.048, 0]} color="#ffb040" size={0.008} speed={2.2} />
      </group>
    </group>
  )
}

/** 双层管廊桥：跨接中央平台（管线交错层次） */
function PipeBridge({ az, rotY = 0 }: { az: number; rotY?: number }) {
  const L = 0.56
  return (
    <group position={[Math.cos(az) * 0.31, sinkY(0.42) + 0.028, Math.sin(az) * 0.31]} rotation={[0, rotY, 0]}>
      <mesh>
        <boxGeometry args={[L, 0.014, 0.03]} />
        <meshStandardMaterial {...surface('steelDark')} />
      </mesh>
      {[-0.009, 0, 0.009].map((z, k) => (
        <mesh key={k} position={[0, 0.022, z]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.005, 0.005, L - 0.03, 8]} />
          <meshStandardMaterial {...(k === 1 ? { color: '#7a6a52', metalness: 0.6, roughness: 0.55 } : surface('steelMid'))} />
        </mesh>
      ))}
      {[-1, 0, 1].map((s) => (
        <mesh key={s} position={[s * (L / 2 - 0.06), -0.02, 0]}>
          <boxGeometry args={[0.012, 0.05, 0.012]} />
          <meshStandardMaterial {...surface('steelDark')} />
        </mesh>
      ))}
      {[-0.14, 0.14].map((x, k) => (
        <mesh key={k} position={[x, 0.034, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.008, 0.0025, 6, 10]} />
          <meshStandardMaterial color="#8a4a1e" roughness={0.7} metalness={0.3} />
        </mesh>
      ))}
    </group>
  )
}


/* ================================================================
 * v3 落地段精修（2026-11-29 · 对齐《流浪地球》太空电梯地面基站）
 * ----------------------------------------------------------------
 * 电影地面基站的视觉语言：巨型阶梯锚塔裙边压住"插在地上"的悬浮感、
 * 缆绳束入地段的夹持门架（缆绳穿过结构而非凭空消失）、塔身四面青蓝
 * 导轨灯带、地面黄黑警示标线/检修平台/管线桥架、夜景泛光。
 * 面数纪律：全部合并几何（mergedBoxes/mergedRods/mergedBeams），
 * 新增 ≈5.4k tri，材质复用 surface()/brightColor() 既有 helper。
 * ================================================================ */

/**
 * AnchorSkirt —— 塔基三层加固裙边（渐宽阶梯锚塔座）。
 * 坐在 AnchorRing 顶板（y≈0.148）上，把 DistantElevator 的金字塔锚点
 * 整体包进阶梯台体：缆绳从台顶孔位穿出，四周斜撑肋板 + 铆钉线 +
 * 警示封边，底部再压一圈黄黑警示带。
 */
function AnchorSkirt() {
  const ribs = useMemo(() => {
    const s: BoxSpec[] = []
    // 一级→二级 斜撑肋板 ×10（底端宽、顶端窄，外倾收分）
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2
      s.push({
        p: [Math.cos(a) * 0.302, 0.261, Math.sin(a) * 0.302],
        s: [0.026, 0.239, 0.05],
        r: [-Math.atan2(0.115, 0.222), Math.PI / 2 - a, 0],
      })
    }
    // 二级→三级 斜撑肋板 ×10（错半步距，避免与下层肋对齐显得呆板）
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 + Math.PI / 10
      s.push({
        p: [Math.cos(a) * 0.233, 0.38, Math.sin(a) * 0.233],
        s: [0.022, 0.224, 0.042],
        r: [-Math.atan2(0.1, 0.2), Math.PI / 2 - a, 0],
      })
    }
    return mergedBoxes(s)
  }, [])
  // 裙边四面导轨灯带（3 层 ×4 向，青蓝 HDR：toneMapped=false 过 Bloom 阈值 0.92）
  const railGlows = useMemo(() => {
    const s: BoxSpec[] = []
    const tiers = [
      { r: 0.345, y: 0.203, h: 0.104 },
      { r: 0.275, y: 0.324, h: 0.096 },
      { r: 0.21, y: 0.439, h: 0.096 },
    ]
    for (let k = 0; k < 4; k++) {
      const a = Math.PI / 4 + (k / 4) * Math.PI * 2
      for (const t of tiers) {
        s.push({
          p: [Math.cos(a) * t.r, t.y, Math.sin(a) * t.r],
          s: [0.013, t.h, 0.013],
        })
      }
    }
    return mergedBoxes(s)
  }, [])
  return (
    <group raycast={() => null}>
      {/* 三层阶梯井筒（开口筒壁 + 实心台阶盖板） */}
      <mesh position={[0, 0.203, 0]}>
        <cylinderGeometry args={[0.3, 0.365, 0.11, 24, 1, true]} />
        <meshStandardMaterial {...surface('steelDark')} {...detailProps(2.2, 0.35)} />
      </mesh>
      <mesh position={[0, 0.266, 0]}>
        <cylinderGeometry args={[0.3, 0.3, 0.016, 24]} />
        <meshStandardMaterial {...surface('steelMid')} />
      </mesh>
      <mesh position={[0, 0.324, 0]}>
        <cylinderGeometry args={[0.235, 0.29, 0.1, 20, 1, true]} />
        <meshStandardMaterial {...surface('steelDark')} {...detailProps(2.2, 0.35)} />
      </mesh>
      <mesh position={[0, 0.381, 0]}>
        <cylinderGeometry args={[0.235, 0.235, 0.014, 20]} />
        <meshStandardMaterial {...surface('steelMid')} />
      </mesh>
      <mesh position={[0, 0.439, 0]}>
        <cylinderGeometry args={[0.17, 0.225, 0.1, 16, 1, true]} />
        <meshStandardMaterial {...surface('steelDark')} {...detailProps(2.2, 0.35)} />
      </mesh>
      {/* 台顶盖板（缆绳穿出孔位周边，加一圈缆绳出口护环） */}
      <mesh position={[0, 0.496, 0]}>
        <cylinderGeometry args={[0.17, 0.17, 0.014, 16]} />
        <meshStandardMaterial {...surface('steelMid')} />
      </mesh>
      <mesh position={[0, 0.502, 0]}>
        <cylinderGeometry args={[0.058, 0.07, 0.024, 12, 1, true]} />
        <meshStandardMaterial map={getHazardTex()} roughness={0.8} metalness={0.15} side={THREE.DoubleSide} />
      </mesh>
      {/* 斜撑肋板 */}
      <mesh geometry={ribs} raycast={() => null}>
        <meshStandardMaterial {...surface('steelMid')} />
      </mesh>
      {/* 底部警示封边（与 AnchorRing 警示裙同一纹理语言） */}
      <mesh position={[0, 0.165, 0]}>
        <cylinderGeometry args={[0.373, 0.373, 0.034, 24, 1, true]} />
        <meshStandardMaterial map={getHazardTex()} roughness={0.8} metalness={0.12} side={THREE.DoubleSide} />
      </mesh>
      {/* 铆钉线（台阶沿口） */}
      <RivetBand radius={0.3} y={0.274} count={22} size={0.012} />
      <RivetBand radius={0.235} y={0.389} count={18} size={0.011} />
      {/* 台阶沿口辉光 */}
      <GlowRing radius={0.302} tube={0.008} color="#35e0ff" y={0.272} opacity={0.5} />
      <GlowRing radius={0.237} tube={0.007} color="#7fe9ff" y={0.387} opacity={0.42} />
      {/* 导轨灯带 */}
      <mesh geometry={railGlows} raycast={() => null}>
        <meshBasicMaterial color={brightColor('#7fe9ff', 1.9)} toneMapped={false} />
      </mesh>
    </group>
  )
}

/**
 * CableGantry —— 缆绳夹持门架（缆绳束入地段 ×3，沿缆绳等距上排）。
 * 4 根内收立柱 + 顶层框梁 + 夹辊轮组（4 辊夹住缆绳光晕），中部一道
 * 青蓝发光导轨（导轨灯带的"塔身"载体）；缆绳从辊组中心穿过不再悬空。
 */
function CableGantry({ headY, legX, legZ }: { headY: number; legX: number; legZ: number }) {
  const baseY = 0.148
  const frame = useMemo(() => {
    const b: { from: [number, number, number]; to: [number, number, number]; width: number }[] = []
    // 4 根内收立柱
    for (const sx of [-1, 1])
      for (const sz of [-1, 1])
        b.push({ from: [sx * legX, baseY, sz * legZ], to: [sx * 0.055, headY - 0.02, sz * 0.038], width: 0.026 })
    // 0.38 高度水平联系梁（4 向，钢）
    {
      const f = 0.38
      const y = baseY + (headY - baseY) * f
      const lx = legX + (0.055 - legX) * f
      const lz = legZ + (0.038 - legZ) * f
      for (const sz of [-1, 1]) b.push({ from: [-lx, y, sz * lz], to: [lx, y, sz * lz], width: 0.014 })
      for (const sx of [-1, 1]) b.push({ from: [sx * lx, y, -lz], to: [sx * lx, y, lz], width: 0.014 })
    }
    // 0.72 高度 Z 向钢梁（X 向那对留给发光导轨）
    {
      const f = 0.72
      const y = baseY + (headY - baseY) * f
      const lx = legX + (0.055 - legX) * f
      const lz = legZ + (0.038 - legZ) * f
      for (const sx of [-1, 1]) b.push({ from: [sx * lx, y, -lz], to: [sx * lx, y, lz], width: 0.014 })
    }
    // 顶层框梁
    for (const sz of [-1, 1]) b.push({ from: [-0.062, headY - 0.02, sz * 0.038], to: [0.062, headY - 0.02, sz * 0.038], width: 0.02 })
    for (const sx of [-1, 1]) b.push({ from: [sx * 0.055, headY - 0.02, -0.044], to: [sx * 0.055, headY - 0.02, 0.044], width: 0.02 })
    return mergedBeams(b)
  }, [headY, legX, legZ])
  // 0.72 高度 X 向导轨灯带（发光横梁）
  const glowRail = useMemo(() => {
    const f = 0.72
    const y = baseY + (headY - baseY) * f
    const lx = legX + (0.055 - legX) * f
    const lz = legZ + (0.038 - legZ) * f
    return mergedBoxes([
      { p: [0, y, lz], s: [lx * 2 + 0.03, 0.012, 0.012] },
      { p: [0, y, -lz], s: [lx * 2 + 0.03, 0.012, 0.012] },
    ])
  }, [headY, legX, legZ])
  // 夹辊轮组（4 辊夹缆绳）+ 头梁 + 辊组电机座
  const head = useMemo(
    () =>
      mergedRods([
        { from: [-0.04, headY + 0.03, 0.042], to: [0.04, headY + 0.03, 0.042], radius: 0.018 },
        { from: [-0.04, headY + 0.03, -0.042], to: [0.04, headY + 0.03, -0.042], radius: 0.018 },
        { from: [0.042, headY + 0.03, -0.04], to: [0.042, headY + 0.03, 0.04], radius: 0.018 },
        { from: [-0.042, headY + 0.03, -0.04], to: [-0.042, headY + 0.03, 0.04], radius: 0.018 },
      ]),
    [headY],
  )
  const headBoxes = useMemo(
    () =>
      mergedBoxes([
        { p: [0, headY, 0], s: [0.16, 0.02, 0.034] }, // 头梁
        { p: [0.052, headY + 0.058, 0], s: [0.045, 0.026, 0.062] }, // 辊组电机座 ×2
        { p: [-0.052, headY + 0.058, 0], s: [0.045, 0.026, 0.062] },
      ]),
    [headY],
  )
  return (
    <group raycast={() => null}>
      <mesh geometry={frame} raycast={() => null}>
        <meshStandardMaterial {...surface('steelDark')} />
      </mesh>
      <mesh geometry={glowRail} raycast={() => null}>
        <meshBasicMaterial color={brightColor('#7fe9ff', 1.9)} toneMapped={false} />
      </mesh>
      <mesh geometry={head} raycast={() => null}>
        <meshStandardMaterial {...surface('steelMid')} />
      </mesh>
      <mesh geometry={headBoxes} raycast={() => null}>
        <meshStandardMaterial {...surface('steelMid')} />
      </mesh>
      <BlinkDot position={[0.1, headY + 0.088, 0]} color="#ff3b30" size={0.011} speed={2.1} />
    </group>
  )
}

/**
 * GroundDetail —— 中央白盘地面细节：黄黑放射警示标线（几何面片非贴图）、
 * 检修平台 ×2（带栏杆 + 爬梯 + 沿口灯带）、管线桥架 ×2、警戒桩环。
 * 整组下沉 sinkY(0.6) 与 BasePlatform 甲板同面。
 */
function GroundDetail() {
  const stripes = useMemo(() => {
    const yellow: BoxSpec[] = []
    const dark: BoxSpec[] = []
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8
      for (let j = 0; j < 4; j++) {
        const rr = 0.586 + j * 0.056
        const spec: BoxSpec = { p: [Math.cos(a) * rr, 0.1185, Math.sin(a) * rr], s: [0.052, 0.004, 0.032], r: [0, -a, 0] }
        ;(j % 2 ? dark : yellow).push(spec)
      }
    }
    return { yellow: mergedBoxes(yellow), dark: mergedBoxes(dark) }
  }, [])
  const platform = useMemo(() => {
    const s: BoxSpec[] = [
      { p: [0, 0.1705, 0], s: [0.17, 0.014, 0.13] }, // 格栅甲板
      { p: [0, 0.176, 0.068], s: [0.17, 0.008, 0.012] }, // 沿口灯带底条
    ]
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) s.push({ p: [sx * 0.072, 0.1435, sz * 0.05], s: [0.014, 0.05, 0.014] })
    // 栏杆：6 柱 + 4 横杆
    for (const [px, pz] of [
      [-0.08, -0.06], [-0.08, 0.06], [0.08, -0.06], [0.08, 0.06], [0, -0.062], [0, 0.062],
    ])
      s.push({ p: [px, 0.2, pz], s: [0.008, 0.052, 0.008] })
    s.push({ p: [-0.08, 0.222, 0], s: [0.008, 0.008, 0.128] })
    s.push({ p: [0.08, 0.222, 0], s: [0.008, 0.008, 0.128] })
    s.push({ p: [0, 0.222, -0.06], s: [0.168, 0.008, 0.008] })
    s.push({ p: [0, 0.222, 0.06], s: [0.168, 0.008, 0.008] })
    return mergedBoxes(s)
  }, [])
  const pipes = useMemo(() => {
    const s: BoxSpec[] = []
    for (let k = 0; k < 5; k++) s.push({ p: [0.54 + k * 0.085, 0.105, 0], s: [0.03, 0.03, 0.085] })
    return mergedBoxes(s)
  }, [])
  const pipeRuns = useMemo(() => {
    const segs: { from: [number, number, number]; to: [number, number, number]; radius: number }[] = []
    for (const off of [-0.02, 0, 0.02]) {
      segs.push({ from: [0.5, 0.132, off], to: [0.92, 0.132, off], radius: 0.009 })
    }
    return mergedRods(segs)
  }, [])
  const bollards = useMemo(() => {
    const s: BoxSpec[] = []
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 + Math.PI / 10
      s.push({ p: [Math.cos(a) * 0.9, 0.1175, Math.sin(a) * 0.9], s: [0.016, 0.055, 0.016], r: [0, -a, 0] })
    }
    return mergedBoxes(s)
  }, [])
  const bollardCaps = useMemo(() => {
    const s: BoxSpec[] = []
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 + Math.PI / 10
      s.push({ p: [Math.cos(a) * 0.9, 0.15, Math.sin(a) * 0.9], s: [0.022, 0.014, 0.022], r: [0, -a, 0] })
    }
    return mergedBoxes(s)
  }, [])
  // 中管（琥珀色标识管，横穿两座桥架的径向亮色）
  const pipeAmber = useMemo(() => {
    const g = new THREE.CylinderGeometry(0.006, 0.006, 0.42, 6)
    g.rotateZ(Math.PI / 2)
    g.translate(0.71, 0.132, 0)
    return g
  }, [])
  return (
    <group position={[0, sinkY(0.6), 0]}>
      {/* 黄黑放射警示标线（几何面片，压在白甲内盘上） */}
      <mesh geometry={stripes.yellow} raycast={() => null}>
        <meshStandardMaterial color="#e8d24a" roughness={0.82} metalness={0.05} />
      </mesh>
      <mesh geometry={stripes.dark} raycast={() => null}>
        <meshStandardMaterial color="#1d2126" roughness={0.9} metalness={0.1} />
      </mesh>
      {/* 检修平台 ×2 */}
      {[1.0, 4.2].map((az, i) => (
        <group key={i} position={[Math.cos(az) * 0.62, 0, Math.sin(az) * 0.62]} rotation={[0, -az, 0]}>
          <mesh geometry={platform} raycast={() => null}>
            <meshStandardMaterial {...surface('steelMid')} />
          </mesh>
          <mesh position={[0, 0.176, 0.068]} raycast={() => null}>
            <boxGeometry args={[0.165, 0.006, 0.01]} />
            <meshBasicMaterial color={brightColor('#7fe9ff', 1.7)} toneMapped={false} />
          </mesh>
        </group>
      ))}
      {/* 管线桥架 ×2（枕木 + 三管桥，中管琥珀色） */}
      {[2.2, 5.3].map((az, i) => (
        <group key={i} position={[0, 0, 0]} rotation={[0, -az, 0]}>
          <mesh geometry={pipes} raycast={() => null}>
            <meshStandardMaterial {...surface('steelDark')} />
          </mesh>
          <mesh geometry={pipeRuns} raycast={() => null}>
            <meshStandardMaterial {...surface('steelMid')} />
          </mesh>
        </group>
      ))}
      {/* 中管琥珀色（叠在 steelMid 管上方的细管，视觉分区） */}
      {[2.2, 5.3].map((az, i) => (
        <mesh key={i} geometry={pipeAmber} rotation={[0, -az, 0]} raycast={() => null}>
          <meshStandardMaterial color="#7a5a38" metalness={0.55} roughness={0.55} />
        </mesh>
      ))}
      {/* 警戒桩环（柱 merged + 琥珀灯帽 merged） */}
      <mesh geometry={bollards} raycast={() => null}>
        <meshStandardMaterial {...surface('steelDark')} />
      </mesh>
      <mesh geometry={bollardCaps} raycast={() => null}>
        <meshBasicMaterial color={brightColor('#ffb040', 1.5)} toneMapped={false} />
      </mesh>
    </group>
  )
}

/** 夜景泛光：塔基 3 盏小型泛光灯（低强度小半径，白天只做轻微补光不抢主光） */
function FloodLights() {
  return (
    <>
      {/* 主泛光：冷白，从检修平台侧打向裙边 + 门架 */}
      <pointLight position={[1.35, 2.1, 0.95]} color="#bfe8ff" intensity={0.55} distance={2.2} decay={2} />
      {/* 补光：暖色，反侧低位，把裙边阴影托一层暖灰 */}
      <pointLight position={[-1.15, 1.4, -0.8]} color="#ffd2a0" intensity={0.35} distance={1.8} decay={2} />
      {/* 顶光：青色，罩住缆绳与上部门架 */}
      <pointLight position={[0, 4.6, 0.3]} color="#7fe9ff" intensity={0.7} distance={2.6} decay={2} />
    </>
  )
}

/** 锈渍贴片：平台环带确定性撒布（做旧，单 mesh） */
function RustPatches() {
  const specs = useMemo(() => {
    let seed = 424242
    const rnd = () => {
      seed = (seed * 16807) % 2147483647
      return seed / 2147483647
    }
    const s: BoxSpec[] = []
    const tones = ['#5a4632', '#6b4a2e', '#4a3c30', '#63502f']
    for (let i = 0; i < 150; i++) {
      const a = rnd() * Math.PI * 2
      const rr = 0.34 + rnd() * 0.64
      const sz = 0.07 + rnd() * 0.2
      s.push({
        p: [Math.cos(a) * rr, 0.115 + sinkY(rr), Math.sin(a) * rr],
        s: [sz, 0.002, sz * (0.5 + rnd() * 0.8)],
        r: [0, -a, 0],
      })
    }
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.2
      s.push({ p: [Math.cos(a) * 0.44, 0.148, Math.sin(a) * 0.44], s: [0.12 + rnd() * 0.16, 0.002, 0.07 + rnd() * 0.12], r: [0, -a, 0] })
    }
    void tones
    return mergedBoxes(s)
  }, [])
  return (
    <mesh geometry={specs} raycast={() => null}>
      <meshStandardMaterial color="#5a4227" roughness={0.95} metalness={0.12} polygonOffset polygonOffsetFactor={-2} />
    </mesh>
  )
}

/** 外环内侧小方舱排 ×9（工业集群密度） */
function HutRow() {
  const specs = useMemo(() => {
    const s: BoxSpec[] = []
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + 0.35
      const rr = 0.55
      const w = 0.05 + (i % 3) * 0.012
      const h = 0.035 + (i % 2) * 0.02
      s.push({
        p: [Math.cos(a) * rr, 0.1 + h / 2 + sinkY(rr), Math.sin(a) * rr],
        s: [w, h, w * 0.7],
        r: [0, -a, 0],
      })
      s.push({
        p: [Math.cos(a) * (rr + 0.045), 0.1 + 0.012 + sinkY(rr + 0.045), Math.sin(a) * (rr + 0.045)],
        s: [w * 0.6, 0.024, w * 0.45],
        r: [0, -a + 0.5, 0],
      })
    }
    return mergedBoxes(s)
  }, [])
  return (
    <group>
      <mesh geometry={specs} raycast={() => null}>
        <meshStandardMaterial {...surface('steelMid')} {...detailProps(1.6, 0.35)} />
      </mesh>
      {/* 方舱排顶部警示灯 ×2 */}
      <BlinkDot position={[Math.cos(0.35) * 0.55, 0.155 + sinkY(0.55), Math.sin(0.35) * 0.55]} color="#ff6a1a" size={0.007} speed={1.9} />
      <BlinkDot position={[Math.cos(0.35 + 4.2) * 0.55, 0.16 + sinkY(0.55), Math.sin(0.35 + 4.2) * 0.55]} color="#ffb040" size={0.007} speed={2.5} />
    </group>
  )
}

/** 比例参照：工人剪影 ×10 + 微型运载车 ×3 */
function ScaleFigures() {
  const specs = useMemo(() => {
    const s: BoxSpec[] = []
    const spots: [number, number][] = [
      [0.42, 0.3], [0.45, 0.36], [0.38, -0.5], [0.52, -0.44], [-0.47, 0.55],
      [-0.5, 0.62], [0.72, 0.62], [0.75, 0.7], [-0.72, -0.58], [0.9, -1.02],
    ]
    for (const [x, z] of spots) {
      const rr = Math.hypot(x, z)
      const y = 0.1 + sinkY(rr)
      s.push({ p: [x, y + 0.008, z], s: [0.004, 0.014, 0.0035] })
      s.push({ p: [x, y + 0.017, z], s: [0.0026, 0.004, 0.0026] })
    }
    return mergedBoxes(s)
  }, [])
  return (
    <group>
      <mesh geometry={specs} raycast={() => null}>
        <meshStandardMaterial color="#d8732e" roughness={0.85} />
      </mesh>
      {[ [0.58, 0.1, 0.4], [-0.36, 0.72, -1.2], [1.02, -0.52, 2.1] ].map(([px, pz, rot], i) => (
        <group key={i} position={[px, 0.1 + sinkY(Math.hypot(px, pz)), pz]} rotation={[0, rot, 0]}>
          <mesh position={[0, 0.007, 0]}>
            <boxGeometry args={[0.03, 0.008, 0.014]} />
            <meshStandardMaterial color="#55452e" metalness={0.55} roughness={0.7} />
          </mesh>
          <mesh position={[-0.011, 0.013, 0]}>
            <boxGeometry args={[0.008, 0.008, 0.012]} />
            <meshStandardMaterial {...surface('steelDark')} />
          </mesh>
          <BlinkDot position={[-0.015, 0.019, 0]} color="#ffb040" size={0.004} speed={2.4} />
        </group>
      ))}
    </group>
  )
}

/* ============ 主组件 ============ */

const CAUSEWAY_ANGLES = [Math.PI / 4, (Math.PI * 3) / 4, (Math.PI * 5) / 4, (Math.PI * 7) / 4]

/**
 * 太空电梯配套建筑群（地球赤道锚地工业城 · 完整版）。
 * 内部渲染 DistantElevator（电梯本体）+ 中央环形平台 + 环绕建筑群
 * + 放射栈桥 + 管线 + 城市灯点。
 * 在 <SurfacePlaced lon={π*0.88} lat={0.02}> 本地坐标系内使用。
 */
export default function ElevatorComplex({ color = '#7fe9ff' }: { color?: string }) {
  const pipes = useMemo(() => {
    const hubs = [
      { az: Math.PI * (10 / 180), r: 0.95 },
      { az: Math.PI * (70 / 180), r: 0.92 },
      { az: Math.PI * (130 / 180), r: 0.98 },
      { az: Math.PI * (190 / 180), r: 1.02 },
      { az: Math.PI * (250 / 180), r: 0.98 },
      { az: Math.PI * (310 / 180), r: 0.88 },
    ]
    return mergedRods(
      hubs.map((h) => ({
        from: [Math.cos(h.az) * h.r * 0.5, 0.02, Math.sin(h.az) * h.r * 0.5],
        to: [Math.cos(h.az) * h.r, 0.02, Math.sin(h.az) * h.r],
        radius: 0.007,
      })),
    )
  }, [])

  const areaRef = useRef<THREE.Group>(null)
  useLayoutEffect(() => {
    if (import.meta.env.DEV) {
      ;(window as unknown as { __elevatorArea?: THREE.Group }).__elevatorArea = areaRef.current ?? undefined
    }
  }, [])

  return (
    <group ref={areaRef}>
      {/* 冰原工业场坪（成品 GLB：道路网/场坪/车辙/碎石，sinkY 曲率一致）；程序化球冠作加载兜底 */}
      <Suspense fallback={<SphericalFoundation />}>
        <ElevatorGround />
      </Suspense>

      {/* ===== 大地形：PUBG 式山群/弯路/台地/冰湖（r1.5-4.5 环带） ===== */}
      <Suspense fallback={null}>
        <ElevatorTerrain />
      </Suspense>
      {/* 电梯本体（细长缆绳 + 锚点 + 天枢环） */}
      <DistantElevator color={color} />

      {/* ===== v2：巨型锚固环（六棱厚环 + 锚固墩） ===== */}
      <AnchorRing />

      {/* ===== v3 落地段精修：塔基三层加固裙边 + 缆绳夹持门架 ×3（缆绳束入地段） ===== */}
      <AnchorSkirt />
      <CableGantry headY={0.95} legX={0.24} legZ={0.085} />
      <CableGantry headY={1.55} legX={0.19} legZ={0.07} />
      <CableGantry headY={2.2} legX={0.15} legZ={0.055} />

      {/* ===== 中央环形基地平台（下沉到球面，中心贴地） ===== */}
      <group position={[0, sinkY(0.6), 0]}>
        <BasePlatform />
      </group>

      {/* ===== 外环 6 座主建筑（各按半径下沉贴合球面） ===== */}
      <group position={[0, sinkY(0.95), 0]}>
        <FusionPlant r={0.95} az={Math.PI * (10 / 180)} rotY={0.3} />
      </group>
      <group position={[0, sinkY(0.92), 0]}>
        <CoolingTowers r={0.92} az={Math.PI * (70 / 180)} rotY={-0.5} />
      </group>
      <group position={[0, sinkY(0.98), 0]}>
        <UndercityGate r={0.98} az={Math.PI * (130 / 180)} rotY={0.8} />
      </group>
      <group position={[0, sinkY(1.02), 0]}>
        <SmelterRow r={1.02} az={Math.PI * (190 / 180)} rotY={Math.PI / 2 + 0.2} />
      </group>
      <group position={[0, sinkY(0.98), 0]}>
        <ComponentPlant r={0.98} az={Math.PI * (250 / 180)} rotY={-0.6} />
      </group>
      <group position={[0, sinkY(0.88), 0]}>
        <TankFarm r={0.88} az={Math.PI * (310 / 180)} rotY={0.4} />
      </group>

      {/* ===== 中环：穹顶居住舱 + 天线 + 停机坪（下沉贴合） ===== */}
      <HabitatDome position={[Math.cos(Math.PI * 0.25) * 0.62, sinkY(0.62), Math.sin(Math.PI * 0.25) * 0.62]} rotY={-0.6} r={0.24} />
      <HabitatDome position={[Math.cos(Math.PI * 1.25) * 0.6, sinkY(0.6), Math.sin(Math.PI * 1.25) * 0.6]} rotY={2.3} r={0.19} glassColor="#8fe8ff" />
      <group position={[Math.cos(Math.PI * (45 / 180)) * 0.58, sinkY(0.58), Math.sin(Math.PI * (45 / 180)) * 0.58]}>
        <LatticeTower height={0.4} baseR={0.05} topR={0.022} color="#39454f" />
        <AntennaMast position={[0, 0.4, 0]} height={0.2} dishes={1} color="#8fa0b4" />
      </group>
      <TransportPad r={0.58} az={Math.PI * (225 / 180)} rotY={0.5} yOffset={sinkY(0.58)} />

      {/* ===== 放射栈桥×4（整体下沉，两端曲率差异较小） ===== */}
      <group position={[0, sinkY(1.27), 0]}>
        {CAUSEWAY_ANGLES.map((a, i) => (
          <Causeway key={i} angle={a} idx={i} />
        ))}
      </group>

      {/* ===== 货舱方舱（栈桥间隙，下沉贴合） ===== */}
      <CargoCluster position={[Math.cos(0.15) * 1.15, 0.07 + sinkY(1.15), Math.sin(0.15) * 1.15]} rotY={-0.3} variant={0} />
      <CargoCluster position={[Math.cos(1.9) * 1.2, 0.07 + sinkY(1.2), Math.sin(1.9) * 1.2]} rotY={0.8} variant={1} />
      <CargoCluster position={[Math.cos(3.6) * 1.12, 0.07 + sinkY(1.12), Math.sin(3.6) * 1.12]} rotY={-1.1} variant={2} />
      <CargoCluster position={[Math.cos(5.2) * 1.18, 0.07 + sinkY(1.18), Math.sin(5.2) * 1.18]} rotY={2.0} variant={3} />

      {/* ===== 能源舱×2（下沉贴合） ===== */}
      <PowerModule position={[Math.cos(0.85) * 1.35, 0.07 + sinkY(1.35), Math.sin(0.85) * 1.35]} rotY={-0.75} />
      <PowerModule position={[Math.cos(0.85 + Math.PI) * 1.35, 0.07 + sinkY(1.35), Math.sin(0.85 + Math.PI) * 1.35]} rotY={-0.75 + Math.PI} />

      {/* ===== v2：着陆坪 / 环形轻轨 / 探照灯塔 / 管廊桥 / 比例参照 ===== */}
      <LandingPad r={1.42} az={Math.PI * (135 / 180)} rotY={-0.7} />
      <LandingPad r={1.4} az={Math.PI * (315 / 180)} rotY={1.2} />
      <ShuttleRing />
      {/* ===== v3 落地段精修：地面警示标线/检修平台/管线桥架/警戒桩 + 夜景泛光 ===== */}
      <GroundDetail />
      <FloodLights />
      <LightTower position={[Math.cos(0.26) * 0.7, sinkY(0.7), Math.sin(0.26) * 0.7]} rotY={2.4} />
      <LightTower position={[Math.cos(2.4) * 0.68, sinkY(0.68), Math.sin(2.4) * 0.68]} rotY={-1.1} />
      <LightTower position={[Math.cos(4.3) * 0.71, sinkY(0.71), Math.sin(4.3) * 0.71]} rotY={0.6} />
      <RustPatches />
      <HutRow />
      <PipeBridge az={0.9} rotY={0.9} />
      <PipeBridge az={0.9 + Math.PI} rotY={-0.6} />
      <ScaleFigures />

      {/* ===== 落地底座（下沉贴合） ===== */}
      <LotPad r={0.95} az={Math.PI * (10 / 180)} size={0.3} yOffset={sinkY(0.95)} />
      <LotPad r={0.92} az={Math.PI * (70 / 180)} size={0.24} yOffset={sinkY(0.92)} />
      <LotPad r={0.98} az={Math.PI * (130 / 180)} size={0.22} yOffset={sinkY(0.98)} />
      <LotPad r={1.02} az={Math.PI * (190 / 180)} size={0.32} yOffset={sinkY(1.02)} />
      <LotPad r={0.98} az={Math.PI * (250 / 180)} size={0.26} yOffset={sinkY(0.98)} />
      <LotPad r={0.88} az={Math.PI * (310 / 180)} size={0.26} yOffset={sinkY(0.88)} />

      {/* ===== 管线网络（下沉贴合） ===== */}
      <mesh geometry={pipes} raycast={() => null}>
        <meshStandardMaterial {...surface('steelDark')} />
      </mesh>

      {/* ===== 城市灯点 + 信标（灯点贴地，下沉随半径） ===== */}
      <CityLights count={52} radius={1.35} yMin={0.02} yMax={0.12} color="#ffd9a0" size={0.052} />
      <BlinkDot position={[0, 0.52, 0]} color="#ff6a1a" size={0.032} speed={2.0} />
      <BlinkDot position={[0.62, 0.06, 0.62]} color={color} size={0.024} speed={1.6} />
      <BlinkDot position={[-0.62, 0.06, -0.62]} color={color} size={0.024} speed={1.6} />
    </group>
  )
}
