import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { Instance, Instances } from '@react-three/drei'
import {
  UEG_BASE_BUILDINGS,
  type UegBaseBuilding,
} from './earthPortLayout'
import { collisionRegistry } from './collisionRegistry'
import { BlinkDot } from './models/Greebles'
import { StaticMerge, box, cyl, sphere, type Part } from './port/StaticMerge'
import type { OBB } from '../game/physics'

/**
 * UEG 地球基地核心区（港区南侧）
 * ----------------------------------------------------------------
 * 视觉依据：MOREVFX《流浪地球2》UEG 基地视效解析公开资料 + 张勃行星发动机
 * 概念设计访谈。转译要点：
 *   · 海岸工业基地：灰白预制建筑、深色横窗、红/白警示带、桁架、雷达、泛光灯
 *   · 职能分区：检查站 / 指挥-军营 / 机库 / 机场 / 燃料储备 / 仓库 / 码头
 *   · 母题：低层长条建筑、圆形场坪、7 条放射线（呼应行星发动机七腿）
 *   · 尺度：88m 港区内做“可步行核心区”，真实 3km 电梯基座只保留剪影语义
 * 不导入任何电影截图/模型；全部为程序化原语 + Instances。
 */

const MAT = {
  concrete: new THREE.MeshStandardMaterial({ color: '#7b837f', roughness: 0.93, metalness: 0.08 }),
  concreteLight: new THREE.MeshStandardMaterial({ color: '#b1b4aa', roughness: 0.88, metalness: 0.06 }),
  concreteDark: new THREE.MeshStandardMaterial({ color: '#535b5a', roughness: 0.94, metalness: 0.08 }),
  asphalt: new THREE.MeshStandardMaterial({ color: '#343c42', roughness: 0.97, metalness: 0.04 }),
  steel: new THREE.MeshStandardMaterial({ color: '#39444b', roughness: 0.62, metalness: 0.58 }),
  steelDark: new THREE.MeshStandardMaterial({ color: '#242d33', roughness: 0.72, metalness: 0.52 }),
  white: new THREE.MeshStandardMaterial({ color: '#d6d9d1', roughness: 0.7, metalness: 0.16 }),
  red: new THREE.MeshStandardMaterial({ color: '#a73a2e', roughness: 0.72, metalness: 0.18 }),
  olive: new THREE.MeshStandardMaterial({ color: '#4b564a', roughness: 0.86, metalness: 0.1 }),
  glass: new THREE.MeshStandardMaterial({
    color: '#17313c',
    roughness: 0.24,
    metalness: 0.4,
    emissive: '#0a1c24',
    emissiveIntensity: 0.3,
  }),
  lineYellow: new THREE.MeshBasicMaterial({ color: '#b99b4b', transparent: true, opacity: 0.85 }),
  lineWhite: new THREE.MeshBasicMaterial({ color: '#cdd4cf', transparent: true, opacity: 0.8 }),
  glowWarm: new THREE.MeshBasicMaterial({
    color: '#ffd59a',
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  }),
  glowRed: new THREE.MeshBasicMaterial({
    color: '#ff4a36',
    transparent: true,
    opacity: 0.9,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  }),
  glowCyan: new THREE.MeshBasicMaterial({
    color: '#7fe9ff',
    transparent: true,
    opacity: 0.78,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  }),
}

/* ---------------- 共享纹理（懒创建，避免每个建筑重复 canvas） ---------------- */

let hazardTexture: THREE.CanvasTexture | null = null
let hazardMaterial: THREE.MeshStandardMaterial | null = null
function getHazardMaterial(): THREE.MeshStandardMaterial {
  if (hazardMaterial) return hazardMaterial
  if (!hazardTexture) {
    const c = document.createElement('canvas')
    c.width = 128
    c.height = 32
    const ctx = c.getContext('2d')!
    ctx.fillStyle = '#d9d9cf'
    ctx.fillRect(0, 0, 128, 32)
    ctx.fillStyle = '#a43b2f'
    for (let x = -16; x < 144; x += 32) {
      ctx.beginPath()
      ctx.moveTo(x, 0)
      ctx.lineTo(x + 16, 0)
      ctx.lineTo(x + 32, 32)
      ctx.lineTo(x + 16, 32)
      ctx.closePath()
      ctx.fill()
    }
    hazardTexture = new THREE.CanvasTexture(c)
    hazardTexture.wrapS = hazardTexture.wrapT = THREE.RepeatWrapping
    hazardTexture.repeat.set(3, 1)
    hazardTexture.colorSpace = THREE.SRGBColorSpace
    hazardTexture.anisotropy = 4
  }
  hazardMaterial = new THREE.MeshStandardMaterial({
    map: hazardTexture,
    roughness: 0.8,
    metalness: 0.15,
  })
  return hazardMaterial
}

let signTexture: THREE.CanvasTexture | null = null
function getSignTexture(): THREE.CanvasTexture {
  if (signTexture) return signTexture
  const c = document.createElement('canvas')
  c.width = 1024
  c.height = 256
  const ctx = c.getContext('2d')!
  ctx.clearRect(0, 0, 1024, 256)
  ctx.fillStyle = '#e5e8e1'
  ctx.font = 'bold 116px Arial, sans-serif'
  ctx.textBaseline = 'middle'
  ctx.fillText('UEG', 28, 116)
  ctx.fillStyle = '#ad3b2e'
  ctx.fillRect(268, 36, 9, 128)
  ctx.fillStyle = '#e5e8e1'
  ctx.font = 'bold 48px "Microsoft YaHei", "PingFang SC", sans-serif'
  ctx.fillText('加蓬联合实验基地', 302, 94)
  ctx.fillStyle = '#97a4a0'
  ctx.font = '24px Arial, sans-serif'
  ctx.fillText('JOINT EXPERIMENTAL BASE  ·  LIBREVILLE', 304, 144)
  ctx.fillStyle = '#c7a75a'
  ctx.font = '22px "Microsoft YaHei", sans-serif'
  ctx.fillText('地球联合政府 · 太空电梯 / 行星发动机一号机', 304, 188)
  signTexture = new THREE.CanvasTexture(c)
  signTexture.colorSpace = THREE.SRGBColorSpace
  signTexture.anisotropy = 8
  return signTexture
}

let emblemTexture: THREE.CanvasTexture | null = null
function getEmblemTexture(): THREE.CanvasTexture {
  if (emblemTexture) return emblemTexture
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 512
  const ctx = c.getContext('2d')!
  ctx.clearRect(0, 0, 512, 512)
  ctx.strokeStyle = '#d9ded4'
  ctx.lineWidth = 10
  ctx.beginPath()
  ctx.arc(256, 256, 190, 0, Math.PI * 2)
  ctx.stroke()
  ctx.lineWidth = 4
  ctx.beginPath()
  ctx.ellipse(256, 256, 190, 74, 0, 0, Math.PI * 2)
  ctx.stroke()
  ctx.beginPath()
  ctx.ellipse(256, 256, 74, 190, 0, 0, Math.PI * 2)
  ctx.stroke()
  ctx.beginPath()
  ctx.moveTo(256, 66)
  ctx.lineTo(256, 446)
  ctx.moveTo(66, 256)
  ctx.lineTo(446, 256)
  ctx.stroke()
  ctx.fillStyle = '#e5e8e1'
  ctx.font = 'bold 88px Arial, sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText('UEG', 256, 256)
  ctx.font = 'bold 28px "Microsoft YaHei", "PingFang SC", sans-serif'
  ctx.fillStyle = '#b23e31'
  ctx.fillText('地球联合政府', 256, 352)
  emblemTexture = new THREE.CanvasTexture(c)
  emblemTexture.colorSpace = THREE.SRGBColorSpace
  emblemTexture.anisotropy = 8
  return emblemTexture
}

let flagTexture: THREE.CanvasTexture | null = null
function getFlagTexture(): THREE.CanvasTexture {
  if (flagTexture) return flagTexture
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 256
  const ctx = c.getContext('2d')!
  ctx.fillStyle = '#e7e9e2'
  ctx.fillRect(0, 0, 512, 256)
  ctx.fillStyle = '#a93a2e'
  ctx.fillRect(0, 184, 512, 72)
  ctx.fillStyle = '#2b3c44'
  ctx.font = 'bold 96px Arial, sans-serif'
  ctx.fillText('UEG', 38, 126)
  ctx.fillStyle = '#2b3c44'
  ctx.font = 'bold 26px "Microsoft YaHei", "PingFang SC", sans-serif'
  ctx.fillText('地球联合政府', 300, 92)
  ctx.fillStyle = '#67756f'
  ctx.font = '18px Arial, sans-serif'
  ctx.fillText('UNITED EARTH GOVERNMENT', 302, 126)
  flagTexture = new THREE.CanvasTexture(c)
  flagTexture.colorSpace = THREE.SRGBColorSpace
  flagTexture.anisotropy = 4
  return flagTexture
}

function UegEmblemMaterial() {
  const tex = useMemo(() => getEmblemTexture(), [])
  const mat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        map: tex,
        transparent: true,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    [tex],
  )
  useEffect(() => () => mat.dispose(), [mat])
  return <primitive object={mat} attach="material" />
}

function FlagMaterial() {
  const tex = useMemo(() => getFlagTexture(), [])
  const mat = useMemo(
    () => new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide, toneMapped: false }),
    [tex],
  )
  useEffect(() => () => mat.dispose(), [mat])
  return <primitive object={mat} attach="material" />
}

function SignMaterial() {
  const tex = useMemo(() => getSignTexture(), [])
  const mat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        map: tex,
        transparent: true,
        side: THREE.DoubleSide,
        toneMapped: false,
      }),
    [tex],
  )
  useEffect(() => () => mat.dispose(), [mat])
  return <primitive object={mat} attach="material" />
}

/* ---------------- 小部件 ---------------- */

function GlowStrip({
  position,
  size,
  material = MAT.glowWarm,
}: {
  position: [number, number, number]
  size: [number, number, number]
  material?: THREE.Material
}) {
  return (
    <mesh position={position} material={material} raycast={() => null}>
      <boxGeometry args={size} />
    </mesh>
  )
}

function HazardBand({
  position,
  size,
}: {
  position: [number, number, number]
  size: [number, number, number]
}) {
  const mat = useMemo(() => getHazardMaterial(), [])
  return (
    <mesh position={position} material={mat} raycast={() => null}>
      <boxGeometry args={size} />
    </mesh>
  )
}

function Floodlight({
  position,
  height = 9,
  light = true,
}: {
  position: [number, number, number]
  height?: number
  light?: boolean
}) {
  return (
    <group position={position}>
      <mesh position={[0, height / 2, 0]} castShadow>
        <cylinderGeometry args={[0.08, 0.14, height, 6]} />
        <primitive object={MAT.steelDark} attach="material" />
      </mesh>
      <mesh position={[0, height + 0.15, 0]} rotation={[0, 0.55, 0]}>
        <boxGeometry args={[1.2, 0.32, 0.45]} />
        <primitive object={MAT.steelDark} attach="material" />
      </mesh>
      {light && (
        <mesh position={[0, height + 0.18, 0.24]} rotation={[0, 0.55, 0]} material={MAT.glowWarm} raycast={() => null}>
          <boxGeometry args={[0.98, 0.1, 0.08]} />
        </mesh>
      )}
      <BlinkDot position={[0, height + 0.36, 0]} color="#ff3b30" size={0.08} speed={2.4} />
    </group>
  )
}

function WindowStrip({
  position,
  size,
}: {
  position: [number, number, number]
  size: [number, number, number]
}) {
  return (
    <mesh position={position} material={MAT.glass} raycast={() => null}>
      <boxGeometry args={size} />
    </mesh>
  )
}

function Antenna({
  position,
  height = 5,
}: {
  position: [number, number, number]
  height?: number
}) {
  return (
    <group position={position}>
      <mesh position={[0, height / 2, 0]} raycast={() => null}>
        <cylinderGeometry args={[0.06, 0.1, height, 6]} />
        <primitive object={MAT.steelDark} attach="material" />
      </mesh>
      <mesh position={[0, height * 0.72, 0]} rotation={[0.35, 0, 0]} raycast={() => null}>
        <cylinderGeometry args={[0.35, 0.05, 0.3, 10]} />
        <primitive object={MAT.steel} attach="material" />
      </mesh>
      <BlinkDot position={[0, height, 0]} color="#ff3b30" size={0.1} speed={2.8} />
    </group>
  )
}

function SatelliteDish({
  position,
  radius = 1.2,
  yaw = 0,
}: {
  position: [number, number, number]
  radius?: number
  yaw?: number
}) {
  return (
    <group position={position} rotation={[0, yaw, 0]}>
      <mesh position={[0, 1.1, 0]} rotation={[0, 0, -0.28]} castShadow>
        <cylinderGeometry args={[0.08, 0.12, 2.2, 6]} />
        <primitive object={MAT.steelDark} attach="material" />
      </mesh>
      <group position={[0, 2.2, 0]} rotation={[-0.45, 0, 0]}>
        <mesh rotation={[-Math.PI / 2, 0, 0]} castShadow>
          <sphereGeometry args={[radius, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2]} />
          <meshStandardMaterial color="#d6d9d1" roughness={0.55} metalness={0.25} side={THREE.DoubleSide} />
        </mesh>
        <mesh position={[0, 0.08, 0.9]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.05, 0.05, 1.9, 6]} />
          <primitive object={MAT.steelDark} attach="material" />
        </mesh>
      </group>
      <BlinkDot position={[0, 3.1, 0]} color="#ff4a36" size={0.1} speed={2.6} />
    </group>
  )
}

function SearchBeam({
  position,
  rotation,
  height = 20,
  radius = 2.4,
  color = '#dff6ff',
  opacity = 0.07,
}: {
  position: [number, number, number]
  rotation: [number, number, number]
  height?: number
  radius?: number
  color?: string
  opacity?: number
}) {
  return (
    <group position={position} rotation={rotation}>
      <mesh position={[0, height / 2, 0]} raycast={() => null}>
        <cylinderGeometry args={[radius, 0.12, height, 16, 1, true]} />
        <meshBasicMaterial
          color={color}
          transparent
          opacity={opacity}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          side={THREE.DoubleSide}
        />
      </mesh>
    </group>
  )
}

/* ---------------- 地面：场坪 / 道路 / 七向母题 ---------------- */

const RADIAL_LINES = Array.from({ length: 7 }, (_, i) => {
  const a = (i / 7) * Math.PI * 2
  const r = 7.4
  return { x: Math.cos(a) * r, z: Math.sin(a) * r, yaw: -a }
})

function UegGround() {
  return (
    <group name="ueg-ground">
      {/* 南侧 UEG 场坪；比港区地面高 0.05，避免 z-fight */}
      <mesh position={[0, 0.05, -47]} receiveShadow>
        <boxGeometry args={[126, 0.1, 52]} />
        <primitive object={MAT.asphalt} attach="material" />
      </mesh>

      {/* 中央进场道路：贯穿检查站，通向发射工位方向 */}
      <mesh position={[0, 0.115, -44]} receiveShadow>
        <boxGeometry args={[13, 0.02, 58]} />
        <primitive object={MAT.concreteDark} attach="material" />
      </mesh>
      {[-5.3, 5.3].map((x) => (
        <mesh key={x} position={[x, 0.13, -44]} material={MAT.lineYellow} raycast={() => null}>
          <boxGeometry args={[0.16, 0.012, 56]} />
        </mesh>
      ))}

      {/* 检查站前的横向警示带 */}
      <mesh position={[0, 0.135, -37.2]} rotation={[0, 0, 0]} material={MAT.lineWhite} raycast={() => null}>
        <boxGeometry args={[26, 0.012, 0.34]} />
      </mesh>

      {/* UEG 圆形场坪 + 七条放射线（行星发动机七腿的平面转译） */}
      <mesh position={[0, 0.14, -54]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
        <ringGeometry args={[8.9, 9.6, 64]} />
        <primitive object={MAT.lineWhite} attach="material" />
      </mesh>
      <mesh position={[0, 0.14, -54]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
        <ringGeometry args={[6.7, 6.9, 64]} />
        <primitive object={MAT.lineYellow} attach="material" />
      </mesh>
      {RADIAL_LINES.map((r, i) => (
        <mesh
          key={i}
          position={[r.x, 0.145, -54 + r.z]}
          rotation={[0, r.yaw, 0]}
          material={MAT.lineYellow}
          raycast={() => null}
        >
          <boxGeometry args={[7.8, 0.012, 0.14]} />
        </mesh>
      ))}

      {/* 左侧营区/机库前场坪（向西扩展覆盖医疗站） */}
      <mesh position={[-56, 0.1, -44]} receiveShadow>
        <boxGeometry args={[44, 0.08, 68]} />
        <primitive object={MAT.concreteDark} attach="material" />
      </mesh>
      {/* 右侧机场/仓库前场坪 */}
      <mesh position={[54, 0.1, -28]} receiveShadow>
        <boxGeometry args={[36, 0.08, 42]} />
        <primitive object={MAT.concreteDark} attach="material" />
      </mesh>
      {/* 北侧营房独立场坪（让东营房落在混凝土上，而不是草地上） */}
      <mesh position={[54, 0.08, 6]} receiveShadow>
        <boxGeometry args={[28, 0.08, 20]} />
        <primitive object={MAT.concreteDark} attach="material" />
      </mesh>
      {/* 西侧水塔/后勤角场坪 */}
      <mesh position={[-78, 0.1, -26]} receiveShadow>
        <boxGeometry args={[12, 0.08, 12]} />
        <primitive object={MAT.concreteDark} attach="material" />
      </mesh>
    </group>
  )
}

/* ---------------- 检查站 ---------------- */

function Checkpoint({
  west,
  east,
}: {
  west: UegBaseBuilding
  east: UegBaseBuilding
}) {
  /** §260 合批：两个岗亭各 6 件 → 3 件；门架立柱/横梁/标识背板各并 1 件 */
  const booths = useMemo(
    () =>
      [west, east].map((b) => ({
        b,
        parts: [
          box([0, 0.3, 0], [b.size[0] + 1.2, 0.6, b.size[2] + 1.2], MAT.concreteDark, 'recv'),
          box([0, b.size[1] / 2 + 0.6, 0], b.size, MAT.concreteLight, 'both'),
          box([0, b.size[1] * 0.66, b.size[2] / 2 + 0.02], [b.size[0] * 0.76, 0.65, 0.08], MAT.glass),
          box([b.size[0] / 2 + 0.02, b.size[1] * 0.66, 0], [0.08, 0.5, b.size[2] * 0.62], MAT.glass),
          box([0, b.size[1] + 0.82, 0], [b.size[0] * 0.94, 0.42, b.size[2] * 0.9], MAT.steelDark, 'cast'),
          box([0, b.size[1] * 0.3, b.size[2] / 2 + 0.045], [b.size[0] * 0.85, 0.28, 0.02], MAT.red),
        ] as Part[],
      })),
    [west, east],
  )
  const gateParts = useMemo<Part[]>(() => {
    const out: Part[] = []
    for (const x of [-10.6, 10.6]) {
      out.push(box([x, 5.4, -38], [1.15, 10.8, 1.15], MAT.steel, 'cast'))
      out.push(box([x, 10.9, -38], [1.3, 0.55, 1.3], MAT.steelDark, 'cast'))
    }
    out.push(box([0, 10.2, -38], [22.4, 0.42, 0.42], MAT.steel, 'cast'))
    out.push(box([0, 8.45, -37.78], [21.2, 4.3, 0.12], MAT.steelDark))
    for (const x of [-5.5, 5.5]) {
      out.push(cyl([x, 0.8, -35.6], 0.28, 0.34, 0.22, 10, MAT.steelDark))
    }
    return out
  }, [])
  return (
    <group name="ueg-checkpoint">
      {booths.map(({ b, parts }, i) => (
        <group key={b.id} position={[b.x, 0, b.z]} rotation={[0, b.yaw, 0]}>
          <StaticMerge parts={parts} />
          <Floodlight position={[i === 0 ? 1.4 : -1.4, b.size[1] + 0.15, 0]} height={2.7} />
          <BlinkDot position={[0, b.size[1] + 1.28, 0]} color="#ff3b30" size={0.12} speed={2.7} />
        </group>
      ))}

      <StaticMerge parts={gateParts} />
      <mesh position={[0, 8.45, -37.7]}>
        <planeGeometry args={[20.4, 5.1]} />
        <SignMaterial />
      </mesh>

      {/* 红白拦车杆（竖起时代表放行姿态，不封路） */}
      {[-5.5, 5.5].map((x) => (
        <group key={x} position={[x, 0.7, -35.6]}>
          <mesh position={[0, 2.5, 0]} rotation={[0, 0, 0.06]} material={getHazardMaterial()} raycast={() => null}>
            <boxGeometry args={[0.28, 5, 0.28]} />
          </mesh>
          <BlinkDot position={[0, 5.05, 0]} color="#ff4a36" size={0.12} speed={3.1} />
        </group>
      ))}

      {/* 两侧泛光灯 + 顶灯 */}
      <Floodlight position={[-13.2, 0, -35.4]} height={8.8} />
      <Floodlight position={[13.2, 0, -35.4]} height={8.8} />
      <SearchBeam position={[-13.2, 9.0, -35.4]} rotation={[0.34, 0, -0.18]} height={18} radius={2.2} opacity={0.05} />
      <SearchBeam position={[13.2, 9.0, -35.4]} rotation={[0.34, 0, 0.18]} height={18} radius={2.2} opacity={0.05} />
      <GlowStrip position={[0, 10.55, -37.9]} size={[20.5, 0.1, 0.15]} material={MAT.glowCyan} />
    </group>
  )
}

/* ---------------- 指挥楼 ---------------- */

function CommandCenter({ b }: { b: UegBaseBuilding }) {
  const w = b.size[0]
  const h = b.size[1]
  const d = b.size[2]
  const glassRows = [2.4, 4.2, 5.9]
  /** §260 合批：主体/窗带/腰带/雨棚/屋顶设备 从 15 件并到 6 件 */
  const parts = useMemo<Part[]>(() => {
    const out: Part[] = [
      box([0, 0.25, 0], [w + 3, 0.5, d + 3], MAT.concreteDark, 'recv'),
      box([0, h / 2 + 0.5, 0], [w, h, d], MAT.concreteLight, 'both'),
      box([0, h * 0.42, d / 2 + 0.04], [w * 0.9, 0.34, 0.03], MAT.red),
      box([0, 1.2, d / 2 + 0.1], [4.4, 2.4, 0.22], MAT.glass),
      box([0, 2.7, d / 2 + 1.0], [7.2, 0.26, 2.2], MAT.steel, 'cast'),
      box([0, h + 0.82, 0], [w * 0.96, 0.42, d * 0.9], MAT.steelDark, 'cast'),
    ]
    for (const y of glassRows) out.push(box([0, y, d / 2 + 0.03], [w * 0.84, 0.58, 0.08], MAT.glass))
    out.push(box([w / 2 + 0.03, h * 0.62, 0], [0.08, 0.62, d * 0.72], MAT.glass))
    ;[-6.4, 0, 6.4].forEach((x, i) => {
      out.push(box([x, h + 1.45, i === 1 ? 2.5 : -2.5], [2.2, 1.1, 1.6], MAT.steel, 'cast'))
    })
    return out
  }, [w, h, d])
  return (
    <group name="ueg-command" position={[b.x, 0, b.z]} rotation={[0, b.yaw, 0]}>
      <StaticMerge parts={parts} />
      <mesh position={[0, 3.4, d / 2 + 1.28]}>
        <planeGeometry args={[6.4, 1.6]} />
        <SignMaterial />
      </mesh>
      <Antenna position={[w * 0.38, h + 0.9, 0]} height={6.4} />
      <Floodlight position={[-w * 0.4, 0, d / 2 + 0.3]} height={7.4} />
      <BlinkDot position={[-w / 2 + 0.4, h + 1.1, d / 2]} color="#ff3b30" size={0.12} speed={2.2} />
    </group>
  )
}

/* ---------------- 营房 ---------------- */

function Barracks({ b, label }: { b: UegBaseBuilding; label?: string }) {
  const w = b.size[0]
  const h = b.size[1]
  const d = b.size[2]
  return (
    <group name={label ?? 'ueg-barracks'} position={[b.x, 0, b.z]} rotation={[0, b.yaw, 0]}>
      <mesh position={[0, 0.2, 0]} receiveShadow>
        <boxGeometry args={[w + 2, 0.4, d + 2]} />
        <primitive object={MAT.concreteDark} attach="material" />
      </mesh>
      <mesh position={[0, h / 2 + 0.4, 0]} castShadow receiveShadow>
        <boxGeometry args={[w, h, d]} />
        <primitive object={MAT.concreteLight} attach="material" />
      </mesh>
      {[1.8, 3.4].map((y) => (
        <WindowStrip key={y} position={[0, y, d / 2 + 0.03]} size={[w * 0.86, 0.5, 0.07]} />
      ))}
      <mesh position={[0, h - 0.1, 0]} material={MAT.red} raycast={() => null}>
        <boxGeometry args={[w * 0.98, 0.22, d * 0.98]} />
      </mesh>
      <mesh position={[0, h + 0.22, 0]} castShadow>
        <boxGeometry args={[w * 0.86, 0.3, d * 0.82]} />
        <primitive object={MAT.steelDark} attach="material" />
      </mesh>
      {[-5.5, 0, 5.5].map((x) => (
        <mesh key={x} position={[x, h + 0.6, 0]} castShadow>
          <boxGeometry args={[1.4, 0.7, 1.0]} />
          <primitive object={MAT.steel} attach="material" />
        </mesh>
      ))}
      <BlinkDot position={[w * 0.42, h + 0.75, d / 2]} color="#ff3b30" size={0.1} speed={2.4} />
    </group>
  )
}

/* ---------------- 基地医疗站 ---------------- */

function FieldHospital({ b }: { b: UegBaseBuilding }) {
  const w = b.size[0]
  const h = b.size[1]
  const d = b.size[2]
  return (
    <group name="ueg-hospital" position={[b.x, 0, b.z]} rotation={[0, b.yaw, 0]}>
      <mesh position={[0, 0.2, 0]} receiveShadow>
        <boxGeometry args={[w + 2.2, 0.4, d + 2.2]} />
        <primitive object={MAT.concreteDark} attach="material" />
      </mesh>
      <mesh position={[0, h / 2 + 0.4, 0]} castShadow receiveShadow>
        <boxGeometry args={[w, h, d]} />
        <primitive object={MAT.white} attach="material" />
      </mesh>
      {/* 正面红十字 + 屋顶航空识别十字 */}
      <mesh position={[0, 2.9, d / 2 + 0.05]} material={MAT.red} raycast={() => null}>
        <boxGeometry args={[2.6, 0.34, 0.04]} />
      </mesh>
      <mesh position={[0, 2.9, d / 2 + 0.06]} material={MAT.red} raycast={() => null}>
        <boxGeometry args={[0.34, 2.6, 0.04]} />
      </mesh>
      <mesh position={[0, h + 0.46, 0]} rotation={[-Math.PI / 2, 0, 0]} material={MAT.red} raycast={() => null}>
        <planeGeometry args={[5.2, 0.8]} />
      </mesh>
      <mesh position={[0, h + 0.47, 0]} rotation={[-Math.PI / 2, 0, 0]} material={MAT.red} raycast={() => null}>
        <planeGeometry args={[0.8, 5.2]} />
      </mesh>
      <WindowStrip position={[0, 1.55, d / 2 + 0.03]} size={[w * 0.58, 0.7, 0.07]} />
      {/* 入口雨棚与担架坡道 */}
      <mesh position={[0, 2.2, d / 2 + 1.05]} castShadow>
        <boxGeometry args={[5.2, 0.24, 1.9]} />
        <primitive object={MAT.steel} attach="material" />
      </mesh>
      <mesh position={[0, 1.0, d / 2 + 0.12]} material={MAT.glass} raycast={() => null}>
        <boxGeometry args={[3.6, 2.0, 0.18]} />
      </mesh>
      <mesh position={[0, 0.55, d / 2 + 1.8]} rotation={[0.22, 0, 0]} castShadow>
        <boxGeometry args={[4.4, 0.12, 2.4]} />
        <primitive object={MAT.concreteLight} attach="material" />
      </mesh>
      <BlinkDot position={[w * 0.42, h + 0.9, d / 2]} color="#ff5a48" size={0.1} speed={2.0} />
    </group>
  )
}

/* ---------------- 指挥楼附属 / 后勤 ---------------- */

function OperationsAnnex({ b }: { b: UegBaseBuilding }) {
  const w = b.size[0]
  const h = b.size[1]
  const d = b.size[2]
  /** §260 合批：基座/主体/窗带/腰带/门洞/雨棚/屋顶 10 件 → 5 件 */
  const parts = useMemo<Part[]>(() => {
    const out: Part[] = [
      box([0, 0.2, 0], [w + 2.4, 0.4, d + 2.4], MAT.concreteDark, 'recv'),
      box([0, h / 2 + 0.4, 0], [w, h, d], MAT.concreteLight, 'both'),
      box([0, h * 0.38, d / 2 + 0.04], [w * 0.86, 0.3, 0.03], MAT.red),
      box([0, 1.15, d / 2 + 0.1], [3.8, 2.2, 0.18], MAT.glass),
      box([0, 2.5, d / 2 + 0.9], [5.8, 0.22, 1.8], MAT.steel, 'cast'),
      box([0, h + 0.38, 0], [w * 0.9, 0.35, d * 0.86], MAT.steelDark, 'cast'),
    ]
    for (const y of [2.0, 4.1]) out.push(box([0, y, d / 2 + 0.03], [w * 0.82, 0.55, 0.07], MAT.glass))
    out.push(box([w / 2 + 0.03, h * 0.62, 0], [0.07, 0.58, d * 0.7], MAT.glass))
    return out
  }, [w, h, d])
  return (
    <group name="ueg-operations" position={[b.x, 0, b.z]} rotation={[0, b.yaw, 0]}>
      <StaticMerge parts={parts} />
      <SatelliteDish position={[2.9, h + 0.5, -2.2]} radius={0.85} yaw={-0.7} />
      <Antenna position={[-3.6, h + 0.5, 2.0]} height={4.2} />
      <Floodlight position={[-w * 0.4, 0, d / 2 + 0.5]} height={5.8} />
      <HazardBand position={[0, 0.8, d / 2 + 0.08]} size={[w * 0.55, 0.3, 0.04]} />
      <BlinkDot position={[w * 0.4, h + 0.85, d / 2]} color="#ff3b30" size={0.1} speed={2.5} />
    </group>
  )
}

function Armory({ b }: { b: UegBaseBuilding }) {
  const w = b.size[0]
  const h = b.size[1]
  const d = b.size[2]
  const sandbags = useMemo(
    () =>
      Array.from({ length: 10 }, (_, i) => ({
        x: -w / 2 - 1.0 + (i % 5) * 1.15,
        y: 0.28 + Math.floor(i / 5) * 0.36,
        z: d / 2 + 1.4,
      })),
    [w, d],
  )
  return (
    <group name="ueg-armory" position={[b.x, 0, b.z]} rotation={[0, b.yaw, 0]}>
      <mesh position={[0, 0.2, 0]} receiveShadow>
        <boxGeometry args={[w + 2, 0.4, d + 2]} />
        <primitive object={MAT.concreteDark} attach="material" />
      </mesh>
      <mesh position={[0, h / 2 + 0.4, 0]} castShadow receiveShadow>
        <boxGeometry args={[w, h, d]} />
        <primitive object={MAT.concrete} attach="material" />
      </mesh>
      <mesh position={[0, h + 0.28, 0]} castShadow>
        <boxGeometry args={[w * 0.94, 0.35, d * 0.9]} />
        <primitive object={MAT.olive} attach="material" />
      </mesh>
      <HazardBand position={[0, 1.05, d / 2 + 0.06]} size={[w * 0.72, 0.32, 0.04]} />
      <mesh position={[0, 2.25, d / 2 + 0.05]} material={MAT.glass} raycast={() => null}>
        <boxGeometry args={[2.4, 0.5, 0.06]} />
      </mesh>
      <Instances limit={sandbags.length} frustumCulled={false}>
        <boxGeometry args={[0.94, 0.28, 0.42]} />
        <meshStandardMaterial color="#8a8164" roughness={0.96} metalness={0.02} />
        {sandbags.map((s, i) => (
          <Instance key={i} position={[s.x, s.y, s.z]} rotation={[0, i * 0.12, 0]} />
        ))}
      </Instances>
      {[-w * 0.35, w * 0.35].map((x) => (
        <Floodlight key={x} position={[x, 0, d / 2 + 0.3]} height={4.5} light={false} />
      ))}
      <BlinkDot position={[w * 0.3, h + 0.55, d / 2]} color="#ff3b30" size={0.09} speed={2.2} />
    </group>
  )
}

function GuardTower({ b }: { b: UegBaseBuilding }) {
  const h = b.size[1]
  return (
    <group name={`ueg-${b.id}`} position={[b.x, 0, b.z]}>
      <mesh position={[0, 0.3, 0]} receiveShadow>
        <cylinderGeometry args={[2.4, 2.8, 0.6, 12]} />
        <primitive object={MAT.concreteDark} attach="material" />
      </mesh>
      <mesh position={[0, h / 2, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[1.35, 1.8, h, 10]} />
        <primitive object={MAT.concrete} attach="material" />
      </mesh>
      <mesh position={[0, h + 1.0, 0]} castShadow>
        <boxGeometry args={[3.8, 1.9, 3.8]} />
        <primitive object={MAT.concreteLight} attach="material" />
      </mesh>
      <mesh position={[0, h + 1.0, 1.92]} material={MAT.glass} raycast={() => null}>
        <boxGeometry args={[1.8, 0.7, 0.08]} />
      </mesh>
      <mesh position={[0, h + 2.15, 0]} castShadow>
        <boxGeometry args={[4.4, 0.3, 4.4]} />
        <primitive object={MAT.steelDark} attach="material" />
      </mesh>
      <Floodlight position={[0, h + 2.2, 0]} height={2.2} />
      <SearchBeam position={[0, h + 2.4, 0]} rotation={[0.42, 0, 0]} height={16} radius={1.8} opacity={0.055} />
      <HazardBand position={[0, h * 0.55, 1.72]} size={[2.1, 0.3, 0.04]} />
      <BlinkDot position={[0, h + 2.35, 0]} color="#ff3b30" size={0.1} speed={2.6} />
    </group>
  )
}

function WaterTower({ b }: { b: UegBaseBuilding }) {
  const h = b.size[1]
  const r = 2.9
  /** §260 合批：基座/四组支腿/环盘/水球/避雷针 13 件 → 钢 1 + 暗钢 1 + 混凝土 1 + 白球 1 */
  const parts = useMemo<Part[]>(() => {
    const out: Part[] = [cyl([0, 0.22, 0], 3.6, 4.0, 0.44, 16, MAT.concreteDark, 'recv')]
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4
      const x = Math.cos(a) * 2.2
      const z = Math.sin(a) * 2.2
      out.push(box([x, h / 2, z], [0.34, h, 0.34], MAT.steel, 'cast', [Math.sin(a) * 0.08, 0, -Math.cos(a) * 0.08]))
      out.push(
        box(
          [x * 0.55, h * 0.45, z * 0.55],
          [0.14, h * 0.55, 0.14],
          MAT.steelDark,
          'none',
          [Math.sin(a) * 0.4, 0, -Math.cos(a) * 0.4],
        ),
      )
    }
    out.push(cyl([0, h + 0.4, 0], 1.6, 2.4, 1.0, 12, MAT.steel, 'cast'))
    out.push(sphere([0, h + 1.4 + r * 0.55, 0], r, MAT.white, 'both', 20, 14))
    out.push(box([0, h + 1.2, 2.1], [0.16, 8.4, 0.16], MAT.steelDark, 'none', [0.5, 0, 0]))
    return out
  }, [h, r])
  return (
    <group name="ueg-water-tower" position={[b.x, 0, b.z]}>
      <StaticMerge parts={parts} />
      <mesh
        position={[0, h + 1.4 + r * 0.55, 0]}
        rotation={[Math.PI / 2, 0, 0]}
        material={getHazardMaterial()}
        raycast={() => null}
      >
        <torusGeometry args={[r + 0.03, 0.1, 6, 24]} />
      </mesh>
      <Antenna position={[0, h + 2.1 + r, 0]} height={3.2} />
      <BlinkDot position={[0, h + 2.7 + r, 0]} color="#ff3b30" size={0.12} speed={2.2} />
    </group>
  )
}

function CommsMast({ b }: { b: UegBaseBuilding }) {
  const h = b.size[1]
  return (
    <group name="ueg-comms" position={[b.x, 0, b.z]}>
      <mesh position={[0, 0.22, 0]} receiveShadow>
        <boxGeometry args={[4.6, 0.44, 4.6]} />
        <primitive object={MAT.concreteDark} attach="material" />
      </mesh>
      <mesh position={[0, h / 2, 0]} castShadow>
        <boxGeometry args={[0.62, h, 0.62]} />
        <primitive object={MAT.steel} attach="material" />
      </mesh>
      {[0.45, 0.68, 0.88].map((t) => (
        <mesh key={t} position={[0, h * t, 0]} castShadow>
          <boxGeometry args={[3.2, 0.12, 0.12]} />
          <primitive object={MAT.steelDark} attach="material" />
        </mesh>
      ))}
      <SatelliteDish position={[1.4, h * 0.62, 0.7]} radius={1.1} yaw={0.8} />
      <SatelliteDish position={[-1.3, h * 0.45, -0.6]} radius={0.8} yaw={-1.4} />
      <Antenna position={[0, h * 0.78, 0]} height={5.2} />
      <SearchBeam position={[0, h + 2.2, 0]} rotation={[0.18, 0, 0]} height={24} radius={2.8} opacity={0.045} />
      <HazardBand position={[0, 1.0, 2.28]} size={[3.4, 0.28, 0.04]} />
      <BlinkDot position={[0, h + 0.2, 0]} color="#ff4a36" size={0.14} speed={2.8} />
    </group>
  )
}

function UegPlaza() {
  return (
    <group name="ueg-plaza">
      <mesh position={[0, 0.17, -54]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
        <planeGeometry args={[13, 13]} />
        <UegEmblemMaterial />
      </mesh>
      <mesh position={[-14, 0.2, -54]} receiveShadow>
        <cylinderGeometry args={[1.5, 1.8, 0.4, 12]} />
        <primitive object={MAT.concreteDark} attach="material" />
      </mesh>
      <mesh position={[-14, 5.4, -54]} castShadow>
        <cylinderGeometry args={[0.1, 0.16, 10, 8]} />
        <primitive object={MAT.steelDark} attach="material" />
      </mesh>
      <mesh position={[-12.65, 8.0, -54]} rotation={[0, 0.12, 0]}>
        <planeGeometry args={[2.8, 1.55]} />
        <FlagMaterial />
      </mesh>
      <mesh position={[-12.65, 6.2, -54]} rotation={[0, 0.12, 0]}>
        <planeGeometry args={[1.9, 0.9]} />
        <meshStandardMaterial color="#a93a2e" roughness={0.8} side={THREE.DoubleSide} />
      </mesh>
      <Floodlight position={[-10.2, 0, -50.4]} height={6.5} />
      <BlinkDot position={[-14, 10.2, -54]} color="#ff3b30" size={0.12} speed={2.4} />
    </group>
  )
}

/* ---------------- 机库 / 拱顶 ---------------- */

function HangarBlock({ b, name, big = false }: { b: UegBaseBuilding; name: string; big?: boolean }) {
  const w = b.size[0]
  const h = b.size[1]
  const d = b.size[2]
  /** §260 合批：基座/主体/屋脊/檐口/机库门/门肋/红带 13 件 → 6 件 */
  const parts = useMemo<Part[]>(() => {
    const out: Part[] = [
      box([0, 0.25, 0], [w + 3, 0.5, d + 3], MAT.concreteDark, 'recv'),
      box([0, h / 2 + 0.5, 0], [w, h, d], MAT.concrete, 'both'),
      box([0, h + 0.5 + d / 2 - 0.12, 0], [w + 0.6, 0.14, 0.14], MAT.steelDark, 'cast'),
      box([0, h * 0.58, d / 2 + 0.04], [w * 0.74, h * 0.72, 0.14], MAT.glass),
      box([0, h * 0.88, d / 2 + 0.05], [w * 0.84, 0.32, 0.03], MAT.red),
    ]
    for (const z of [-d / 2 + 0.18, d / 2 - 0.18]) out.push(box([0, h + 0.68, z], [w + 0.4, 0.16, 0.16], MAT.steel, 'cast'))
    for (const x of [-5.4, -1.8, 1.8, 5.4]) out.push(box([x, h * 0.55, d / 2 + 0.13], [0.16, h * 0.58, 0.08], MAT.steelDark))
    return out
  }, [w, h, d])
  return (
    <group name={name} position={[b.x, 0, b.z]} rotation={[0, b.yaw, 0]}>
      <StaticMerge parts={parts} />
      {/* 拱形屋盖：半圆柱沿 X 轴（双面材质单独一件，避免与单面构件混批） */}
      <mesh position={[0, h + 0.5, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[d / 2, d / 2, w, 20, 1, true, 0, Math.PI]} />
        <meshStandardMaterial color="#606965" metalness={0.35} roughness={0.7} side={THREE.DoubleSide} />
      </mesh>
      <HazardBand position={[0, h * 0.18, d / 2 + 0.12]} size={[w * 0.78, 0.45, 0.05]} />
      <mesh position={[0, h * 0.74, d / 2 + 0.18]}>
        <planeGeometry args={[big ? 9 : 7, big ? 2.2 : 1.8]} />
        <SignMaterial />
      </mesh>
      <Floodlight position={[-w * 0.36, 0, d / 2 + 0.4]} height={8.2} />
      <Floodlight position={[w * 0.36, 0, d / 2 + 0.4]} height={8.2} />
      <BlinkDot position={[w * 0.3, h + 0.85, d / 2]} color="#ff3b30" size={0.1} speed={2.4} />
    </group>
  )
}

/* ---------------- 燃料场 ---------------- */

function FuelTank({ b }: { b: UegBaseBuilding }) {
  const r = b.size[0] / 2
  const h = b.size[1]
  return (
    <group name={b.id} position={[b.x, 0, b.z]}>
      <mesh position={[0, 0.3, 0]} receiveShadow>
        <cylinderGeometry args={[r + 0.35, r + 0.5, 0.6, 16]} />
        <primitive object={MAT.concreteDark} attach="material" />
      </mesh>
      <mesh position={[0, h * 0.5 + 0.6, 0]} castShadow receiveShadow>
        <sphereGeometry args={[r, 18, 12]} />
        <primitive object={MAT.white} attach="material" />
      </mesh>
      <mesh position={[0, h * 0.5 + 0.6, 0]} rotation={[Math.PI / 2, 0, 0]} material={getHazardMaterial()} raycast={() => null}>
        <torusGeometry args={[r + 0.02, 0.08, 6, 24]} />
      </mesh>
      <BlinkDot position={[0, h * 0.9, 0]} color="#ff4a36" size={0.12} speed={2.2} />
      {/* 竖向支撑腿 */}
      {Array.from({ length: 4 }, (_, i) => {
        const a = (i / 4) * Math.PI * 2 + Math.PI / 4
        return (
          <mesh key={i} position={[Math.cos(a) * (r + 0.12), 0.3, Math.sin(a) * (r + 0.12)]} castShadow>
            <boxGeometry args={[0.22, 0.6, 0.22]} />
            <primitive object={MAT.steelDark} attach="material" />
          </mesh>
        )
      })}
    </group>
  )
}

function FuelFarm({ a, b }: { a: UegBaseBuilding; b: UegBaseBuilding }) {
  return (
    <group name="ueg-fuel-farm">
      <FuelTank b={a} />
      <FuelTank b={b} />
      {/* 连接管廊 / 泵房 */}
      <mesh position={[-59.3, 0.65, -42]} rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[0.26, 0.26, 12, 10]} />
        <primitive object={MAT.steel} attach="material" />
      </mesh>
      <mesh position={[-58, 0, -42]} castShadow receiveShadow>
        <boxGeometry args={[7, 3.2, 5]} />
        <primitive object={MAT.concreteLight} attach="material" />
      </mesh>
      <mesh position={[-58, 3.4, -42]} castShadow>
        <boxGeometry args={[7.4, 0.4, 5.4]} />
        <primitive object={MAT.steelDark} attach="material" />
      </mesh>
      <HazardBand position={[-58, 1.1, -39.45]} size={[5.8, 0.35, 0.04]} />
      <BlinkDot position={[-58, 3.8, -42]} color="#ff3b30" size={0.1} speed={2.6} />
    </group>
  )
}

/* ---------------- 雷达 / 塔台 ---------------- */

function RadarSweep() {
  const ref = useRef<THREE.Group>(null)
  useFrame((_, delta) => {
    if (ref.current) ref.current.rotation.y += delta * 0.55
  })
  return (
    <group ref={ref} position={[0, 19.2, 0]}>
      <mesh position={[0, 0.5, 0]} castShadow>
        <cylinderGeometry args={[0.12, 0.2, 1.1, 6]} />
        <primitive object={MAT.steelDark} attach="material" />
      </mesh>
      <mesh position={[0, 1.1, 0]} rotation={[0.3, 0, 0]} castShadow>
        <cylinderGeometry args={[1.25, 0.18, 0.6, 16]} />
        <primitive object={MAT.steel} attach="material" />
      </mesh>
      <BlinkDot position={[0, 1.45, 0]} color="#ff3b30" size={0.12} speed={2.8} />
    </group>
  )
}

function ControlTower({ b }: { b: UegBaseBuilding }) {
  const h = b.size[1]
  /** §260 合批：基座/塔身/玻璃塔台/顶盖/红条 6 件 → 4 件 */
  const parts = useMemo<Part[]>(
    () => [
      box([0, 0.3, 0], [b.size[0] + 2, 0.6, b.size[2] + 2], MAT.concreteDark, 'recv'),
      box([0, h * 0.52, 0], [3.6, h, 3.6], MAT.concrete, 'both'),
      box([0, h + 1.1, 0], [7.4, 2.2, 7.4], MAT.glass, 'cast'),
      box([0, h + 2.35, 0], [8.4, 0.35, 8.4], MAT.steelDark, 'cast'),
      box([0, h * 0.32, 1.83], [3.1, 0.3, 0.02], MAT.red),
    ],
    [b.size, h],
  )
  return (
    <group name="ueg-control-tower" position={[b.x, 0, b.z]} rotation={[0, b.yaw, 0]}>
      <StaticMerge parts={parts} />
      <HazardBand position={[0, 2.4, 1.83]} size={[5.2, 0.38, 0.05]} />
      <RadarSweep />
      <Antenna position={[2.8, h + 2.6, 1.8]} height={4.5} />
      <Floodlight position={[-3.4, 0, 1.0]} height={h + 1.8} />
      <SearchBeam position={[0, h + 2.6, 0]} rotation={[0.28, 0, 0]} height={22} radius={2.6} opacity={0.045} />
      <BlinkDot position={[-3.4, h + 3.4, 0]} color="#ff4a36" size={0.12} speed={2.2} />
    </group>
  )
}

/* ---------------- 机库 / 仓库 ---------------- */

function Warehouse({ b }: { b: UegBaseBuilding }) {
  const w = b.size[0]
  const h = b.size[1]
  const d = b.size[2]
  return (
    <group name="ueg-warehouse" position={[b.x, 0, b.z]} rotation={[0, b.yaw, 0]}>
      <mesh position={[0, 0.2, 0]} receiveShadow>
        <boxGeometry args={[w + 2, 0.4, d + 2]} />
        <primitive object={MAT.concreteDark} attach="material" />
      </mesh>
      <mesh position={[0, h / 2 + 0.4, 0]} castShadow receiveShadow>
        <boxGeometry args={[w, h, d]} />
        <primitive object={MAT.concreteLight} attach="material" />
      </mesh>
      {[1.7, 3.3, 4.9].map((y) => (
        <WindowStrip key={y} position={[0, y, d / 2 + 0.03]} size={[w * 0.8, 0.5, 0.06]} />
      ))}
      <mesh position={[0, h - 0.08, 0]} material={MAT.olive} raycast={() => null}>
        <boxGeometry args={[w * 0.98, 0.2, d * 0.98]} />
      </mesh>
      <HazardBand position={[0, 1.0, d / 2 + 0.1]} size={[w * 0.7, 0.35, 0.04]} />
      <mesh position={[0, h + 0.5, 0]} castShadow>
        <boxGeometry args={[w * 0.7, 0.55, d * 0.55]} />
        <primitive object={MAT.steel} attach="material" />
      </mesh>
      <BlinkDot position={[w * 0.3, h + 0.85, d / 2]} color="#ff3b30" size={0.1} speed={2.5} />
    </group>
  )
}

/* ---------------- 机场 / VTOL ---------------- */

function Vtol({ position }: { position: [number, number, number] }) {
  return (
    <group name="ueg-vtol" position={position}>
      <mesh position={[0, 1.4, 0]} castShadow>
        <boxGeometry args={[7, 1.15, 3.5]} />
        <primitive object={MAT.white} attach="material" />
      </mesh>
      <mesh position={[0, 2.1, 0]} castShadow>
        <boxGeometry args={[3.2, 0.6, 2.9]} />
        <primitive object={MAT.steelDark} attach="material" />
      </mesh>
      <mesh position={[0, 2.1, 1.35]} material={MAT.glass} raycast={() => null}>
        <boxGeometry args={[2.2, 0.42, 0.16]} />
      </mesh>
      <mesh position={[0, 1.9, -2.0]} material={MAT.red} raycast={() => null}>
        <boxGeometry args={[1.3, 0.2, 0.8]} />
      </mesh>
      {/* 四旋翼环 */}
      {[-2.2, 2.2].map((x) =>
        [-1.05, 1.05].map((z) => (
          <group key={`${x}-${z}`} position={[x, 2.5, z]}>
            <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
              <torusGeometry args={[0.7, 0.08, 6, 18]} />
              <primitive object={MAT.steelDark} attach="material" />
            </mesh>
            <mesh position={[0, 0.02, 0]} material={MAT.glowCyan} raycast={() => null}>
              <cylinderGeometry args={[0.2, 0.2, 0.03, 12]} />
            </mesh>
          </group>
        )),
      )}
      {/* 起落架 */}
      {[-2.4, 2.4].map((x) => (
        <mesh key={x} position={[x, 0.55, 0]} castShadow>
          <boxGeometry args={[0.16, 1.0, 0.16]} />
          <primitive object={MAT.steelDark} attach="material" />
        </mesh>
      ))}
    </group>
  )
}

function Windsock({ position }: { position: [number, number, number] }) {
  return (
    <group name="ueg-windsock" position={position}>
      <mesh position={[0, 3.2, 0]} castShadow>
        <cylinderGeometry args={[0.08, 0.12, 6.4, 6]} />
        <primitive object={MAT.steelDark} attach="material" />
      </mesh>
      <mesh position={[0.95, 5.9, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
        <coneGeometry args={[0.36, 1.8, 12, 1, true]} />
        <meshStandardMaterial color="#ff7a2f" roughness={0.8} side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[0.25, 5.9, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.37, 0.37, 0.32, 12, 1, true]} />
        <meshStandardMaterial color="#e5e8e1" roughness={0.8} side={THREE.DoubleSide} />
      </mesh>
      <BlinkDot position={[0, 6.5, 0]} color="#ff3b30" size={0.09} speed={2.3} />
    </group>
  )
}

function Airfield() {
  const lights = useMemo(
    () =>
      Array.from({ length: 14 }, (_, i) => ({
        x: -9 + (i % 7) * 3.0,
        z: i < 7 ? -8.0 : 8.0,
      })),
    [],
  )
  return (
    <group name="ueg-airfield" position={[46, 0, -24]}>
      <mesh position={[0, 0.18, 0]} receiveShadow>
        <boxGeometry args={[28, 0.16, 20]} />
        <primitive object={MAT.concreteDark} attach="material" />
      </mesh>
      <mesh position={[0, 0.28, 0]} material={MAT.lineYellow} raycast={() => null}>
        <boxGeometry args={[0.22, 0.012, 17]} />
      </mesh>
      <mesh position={[-7, 0.28, 0]} material={MAT.lineWhite} raycast={() => null}>
        <boxGeometry args={[0.18, 0.012, 17]} />
      </mesh>
      {/* 停机坪 H */}
      <group position={[-3.5, 0.29, 0]}>
        <mesh rotation={[-Math.PI / 2, 0, 0]} material={MAT.lineWhite} raycast={() => null}>
          <ringGeometry args={[3.2, 3.55, 40]} />
        </mesh>
        <mesh position={[-1.1, 0, 0]} material={MAT.lineWhite} raycast={() => null}>
          <boxGeometry args={[0.4, 0.012, 4.6]} />
        </mesh>
        <mesh position={[1.1, 0, 0]} material={MAT.lineWhite} raycast={() => null}>
          <boxGeometry args={[0.4, 0.012, 4.6]} />
        </mesh>
        <mesh material={MAT.lineWhite} raycast={() => null}>
          <boxGeometry args={[2.2, 0.012, 0.4]} />
        </mesh>
      </group>
      <Instances limit={lights.length} frustumCulled={false}>
        <sphereGeometry args={[0.16, 8, 6]} />
        <primitive object={MAT.glowCyan} attach="material" />
        {lights.map((p, i) => (
          <Instance key={i} position={[p.x, 0.3, p.z]} />
        ))}
      </Instances>
      <Vtol position={[4.6, 0.22, 2.0]} />
      <Windsock position={[13, 0, -9]} />
      {[
        [-12.5, -8.5],
        [12.5, -8.5],
        [-12.5, 8.5],
        [12.5, 8.5],
      ].map(([x, z], i) => (
        <group key={i} position={[x, 0, z]}>
          <mesh position={[0, 2.4, 0]} castShadow>
            <cylinderGeometry args={[0.08, 0.12, 4.8, 6]} />
            <primitive object={MAT.steelDark} attach="material" />
          </mesh>
          <BlinkDot position={[0, 4.9, 0]} color={i % 2 === 0 ? '#ff3b30' : '#dff6ff'} size={0.12} speed={2.2} />
        </group>
      ))}
    </group>
  )
}

/* ---------------- 集装箱 / 码头 ---------------- */

const CONTAINERS = [
  { p: [44.0, 1.45, -4.5] as [number, number, number], s: [6, 2.6, 2.5] as [number, number, number], c: '#52685f' },
  { p: [44.0, 4.1, -4.5] as [number, number, number], s: [6, 2.6, 2.5] as [number, number, number], c: '#7a5b49' },
  { p: [44.0, 1.45, -7.3] as [number, number, number], s: [6, 2.6, 2.5] as [number, number, number], c: '#3e5c72' },
  { p: [51.0, 1.45, -4.5] as [number, number, number], s: [6, 2.6, 2.5] as [number, number, number], c: '#6c6b58' },
  { p: [51.0, 4.1, -4.5] as [number, number, number], s: [6, 2.6, 2.5] as [number, number, number], c: '#5d665e' },
  { p: [80.0, 1.55, -18.5] as [number, number, number], s: [6, 2.6, 2.5] as [number, number, number], c: '#4d5d70' },
  { p: [80.0, 4.2, -18.5] as [number, number, number], s: [6, 2.6, 2.5] as [number, number, number], c: '#75614c' },
  { p: [80.0, 1.55, -21.3] as [number, number, number], s: [6, 2.6, 2.5] as [number, number, number], c: '#5f6d5e' },
]

function ContainerYard() {
  return (
    <group name="ueg-container-yard">
      <Instances limit={CONTAINERS.length} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#56645f" metalness={0.45} roughness={0.62} />
        {CONTAINERS.map((c, i) => (
          <Instance key={i} position={c.p} scale={c.s} color={c.c} />
        ))}
      </Instances>
    </group>
  )
}

function GantryCrane({ position, yaw }: { position: [number, number, number]; yaw: number }) {
  return (
    <group name="ueg-gantry-crane" position={position} rotation={[0, yaw, 0]}>
      {[-4.6, 4.6].map((x) => (
        <group key={x} position={[x, 0, 0]}>
          <mesh position={[0, 12, 0]} castShadow>
            <boxGeometry args={[0.55, 24, 0.55]} />
            <primitive object={MAT.steel} attach="material" />
          </mesh>
          <mesh position={[0, 1.2, 0]} castShadow>
            <boxGeometry args={[1.2, 0.6, 5.4]} />
            <primitive object={MAT.steelDark} attach="material" />
          </mesh>
        </group>
      ))}
      <mesh position={[0, 24.2, 0]} castShadow>
        <boxGeometry args={[10, 0.75, 1.1]} />
        <primitive object={MAT.steel} attach="material" />
      </mesh>
      <mesh position={[0, 20.4, 0]} castShadow>
        <boxGeometry args={[8.4, 0.24, 0.8]} />
        <primitive object={MAT.steelDark} attach="material" />
      </mesh>
      <mesh position={[0, 18.2, 0]} castShadow>
        <boxGeometry args={[1.7, 3.2, 1.6]} />
        <primitive object={MAT.concreteLight} attach="material" />
      </mesh>
      <mesh position={[0, 15.8, 0]} castShadow>
        <boxGeometry args={[0.18, 3.4, 0.18]} />
        <primitive object={MAT.steelDark} attach="material" />
      </mesh>
      <mesh position={[0, 13.9, 0]} castShadow>
        <boxGeometry args={[2.6, 0.28, 2.6]} />
        <primitive object={MAT.steel} attach="material" />
      </mesh>
      <HazardBand position={[6.8, 2.1, 0]} size={[3.2, 0.4, 0.05]} />
      <BlinkDot position={[0, 25.0, 0]} color="#ff4a36" size={0.16} speed={2.8} />
    </group>
  )
}

function Quay() {
  return (
    <group name="ueg-quay">
      <mesh position={[84, 0.22, -12]} receiveShadow>
        <boxGeometry args={[10, 0.28, 34]} />
        <primitive object={MAT.concrete} attach="material" />
      </mesh>
      <HazardBand position={[84, 0.38, -12]} size={[9.4, 0.3, 0.05]} />
      <GantryCrane position={[80.5, 0, -18]} yaw={Math.PI / 2} />
      <GantryCrane position={[80.5, 0, -2]} yaw={Math.PI / 2} />
      <BlinkDot position={[78, 1.2, 8]} color="#ff3b30" size={0.16} speed={2.2} />
    </group>
  )
}

/* ---------------- 安全围栏 ---------------- */

function FenceLine({
  from,
  to,
  height = 1.8,
}: {
  from: [number, number]
  to: [number, number]
  height?: number
}) {
  const { posts, len, mid, yaw } = useMemo(() => {
    const dx = to[0] - from[0]
    const dz = to[1] - from[1]
    const length = Math.hypot(dx, dz)
    const count = Math.max(2, Math.floor(length / 2.6) + 1)
    const p = Array.from({ length: count }, (_, i) => {
      const t = i / (count - 1)
      return [from[0] + dx * t, from[1] + dz * t] as [number, number]
    })
    return {
      posts: p,
      len: length,
      mid: [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2] as [number, number],
      yaw: Math.atan2(dz, dx),
    }
  }, [from, to])

  return (
    <group name="ueg-fence">
      <Instances limit={posts.length} frustumCulled={false}>
        <boxGeometry args={[0.1, 1, 0.1]} />
        <meshStandardMaterial color="#3d474b" metalness={0.62} roughness={0.54} />
        {posts.map((p, i) => (
          <Instance key={i} position={[p[0], height / 2, p[1]]} scale={[1, height, 1]} />
        ))}
      </Instances>
      <mesh position={[mid[0], height * 0.65, mid[1]]} rotation={[0, -yaw, 0]} castShadow>
        <boxGeometry args={[len, 0.06, 0.06]} />
        <primitive object={MAT.steel} attach="material" />
      </mesh>
      <mesh position={[mid[0], height * 0.32, mid[1]]} rotation={[0, -yaw, 0]}>
        <boxGeometry args={[len, 0.04, 0.04]} />
        <primitive object={MAT.steelDark} attach="material" />
      </mesh>
    </group>
  )
}

/* ---------------- 碰撞注册 / 探针 ---------------- */

function useUegCollisions(origin: [number, number, number]) {
  const ox = origin[0]
  const oz = origin[2]
  useLayoutEffect(() => {
    for (const b of UEG_BASE_BUILDINGS) {
      const id = `ueg:${b.id}`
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
      for (const b of UEG_BASE_BUILDINGS) collisionRegistry.unregister(`ueg:${b.id}`)
    }
  }, [ox, oz])
}

function useUegProbe() {
  useLayoutEffect(() => {
    if (!import.meta.env.DEV) return
    ;(window as unknown as { __portUeg?: { buildings: number; present: boolean } }).__portUeg = {
      buildings: UEG_BASE_BUILDINGS.length,
      present: true,
    }
    return () => {
      delete (window as unknown as { __portUeg?: unknown }).__portUeg
    }
  }, [])
}

function find(id: string): UegBaseBuilding {
  const b = UEG_BASE_BUILDINGS.find((x) => x.id === id)
  if (!b) throw new Error(`UEG 基地缺少布局 ${id}`)
  return b
}

/* ---------------- 主组件 ---------------- */

export default function PortUegBase({ origin = [0, 0, 0] }: { origin?: [number, number, number] }) {
  useUegCollisions(origin)
  useUegProbe()

  return (
    <group name="port-ueg-base">
      <UegGround />
      <Checkpoint west={find('checkpoint-west')} east={find('checkpoint-east')} />
      <CommandCenter b={find('command')} />
      <Barracks b={find('barracks')} />
      <FieldHospital b={find('hospital')} />
      <OperationsAnnex b={find('operations')} />
      <Armory b={find('armory')} />
      <GuardTower b={find('guard-west')} />
      <GuardTower b={find('guard-east')} />
      <WaterTower b={find('water-tower')} />
      <CommsMast b={find('comms')} />
      <UegPlaza />
      <HangarBlock b={find('hangar-left')} name="ueg-hangar" big />
      <FuelFarm a={find('fuel-a')} b={find('fuel-b')} />
      <HangarBlock b={find('air-hangar')} name="ueg-air-hangar" />
      <ControlTower b={find('control-tower')} />
      <Warehouse b={find('warehouse')} />
      <Barracks b={find('barracks-right')} label="ueg-barracks-east" />
      <Airfield />
      <ContainerYard />
      <Quay />
      <FenceLine from={[-17, -34]} to={[-30, -34]} />
      <FenceLine from={[17, -34]} to={[31, -34]} />
      <FenceLine from={[32, -34]} to={[60, -34]} />
      <FenceLine from={[32, -34]} to={[32, -14]} />
    </group>
  )
}
