import * as THREE from 'three'
import { useRef, useMemo, useLayoutEffect, useState, useEffect, type ReactNode } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { Stars } from '@react-three/drei'
import { modelFor } from './models/Models'
import { InShowroomContext } from './models/GlbArkFactory'
import { BUILDING_MAP } from '../game/constants'
import type { Facility } from '../game/types'
import HiresModel from './HiresModel'
import { HIRES_ASSET_MAP } from './hires-assets'
import { hiresExtrasFor } from './HiresExtras'
import WeaponModel from './models/WeaponModel'
import { WEAPON_ASSET_MAP } from './weapon-assets'
import { useViewMetrics, applyShowroomCamera, SHOWROOM_CAMERA } from './studio/viewMetrics'
import StudioEnvironment from './studio/StudioEnvironment'
import StudioBackdrop from './studio/StudioBackdrop'
import StudioLights from './studio/StudioLights'
import StudioStage from './studio/StudioStage'
import IceField from './studio/IceField'
import LightCone from './studio/LightCone'
import FitGroup, { PLATFORM_TOP, type FitInfo } from './studio/FitGroup'
import { mergedBoxes, type BoxSpec } from './models/Greebles'
import NavigatorStationModel from './models/NavigatorStationModel'

/** 展示台用完工态 facility：phase 置满，精模按完工渲染（光柱/喷流/灯光全亮） */
function deco(defId: string): Facility {
  // demo:* 是展示间的地球建筑群条目，不在 BUILDING_MAP 里；给中性地球落点
  const planet = BUILDING_MAP[defId]?.planet ?? 'earth'
  return { uid: `show-${defId}`, defId, planet, gx: 0, gy: 0, level: 1, phase: 99, active: true }
}

/* ------------------------------------------------------------------ */
/* demo:* 地球建筑群：程序化缩比模型（展示间专用）                        */
/* ------------------------------------------------------------------ */

const DEMO_ARMOR = '#c6ccd3'
const DEMO_ORANGE = '#d9622c'
const DEMO_DARK = '#39424c'

function DemoRing({ radius, height, segments = 24, tube = 0.28 }: { radius: number; height: number; segments?: number; tube?: number }) {
  return (
    <group position={[0, height, 0]}>
      {Array.from({ length: segments }, (_, i) => {
        const a = (i / segments) * Math.PI * 2
        return (
          <mesh key={i} position={[Math.cos(a) * radius, 0, Math.sin(a) * radius]} rotation={[0, -a, 0]}>
            <boxGeometry args={[2 * Math.PI * radius / segments * 1.02, tube * 1.4, tube * 1.8]} />
            <meshStandardMaterial color={DEMO_ARMOR} roughness={0.72} metalness={0.3} />
          </mesh>
        )
      })}
    </group>
  )
}

function EarthClusterShow({ defId }: { defId: string }) {
  switch (defId) {
    case 'demo:earth_four_ring':
      return (
        <group>
          {Array.from({ length: 4 }, (_, i) => {
            const a = (i / 4) * Math.PI * 2 + Math.PI / 4
            return (
              <group key={i} position={[Math.cos(a) * 1.6, 0, Math.sin(a) * 1.6]}>
                <mesh position={[0, 0.7, 0]}>
                  <cylinderGeometry args={[0.42, 0.5, 1.4, 12]} />
                  <meshStandardMaterial color={DEMO_ARMOR} roughness={0.75} metalness={0.25} />
                </mesh>
                <DemoRing radius={0.62} height={1.45} segments={16} tube={0.1} />
              </group>
            )
          })}
          <mesh position={[0, 0.25, 0]}>
            <cylinderGeometry args={[1.9, 2.0, 0.5, 24]} />
            <meshStandardMaterial color={DEMO_DARK} roughness={0.85} metalness={0.15} />
          </mesh>
        </group>
      )
    case 'demo:earth_twin_ring':
      return (
        <group>
          <mesh position={[0, 1.0, 0]}>
            <cylinderGeometry args={[0.8, 1.1, 2.0, 16]} />
            <meshStandardMaterial color={DEMO_ARMOR} roughness={0.75} metalness={0.25} />
          </mesh>
          <DemoRing radius={1.35} height={1.5} segments={28} />
          <DemoRing radius={1.75} height={0.6} segments={32} tube={0.22} />
          <mesh position={[0, 2.3, 0]}>
            <sphereGeometry args={[0.7, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
            <meshStandardMaterial color={DEMO_ARMOR} roughness={0.6} metalness={0.35} />
          </mesh>
        </group>
      )
    case 'demo:earth_orbital_port':
      return (
        <group rotation={[Math.PI / 2, 0, 0]}>
          <DemoRing radius={1.5} height={0} segments={36} tube={0.24} />
          {Array.from({ length: 6 }, (_, i) => {
            const a = (i / 6) * Math.PI * 2
            return (
              <mesh key={i} position={[Math.cos(a) * 0.8, 0, Math.sin(a) * 0.8]} rotation={[0, -a, 0]}>
                <boxGeometry args={[0.9, 0.12, 0.18]} />
                <meshStandardMaterial color={DEMO_ORANGE} roughness={0.6} metalness={0.3} />
              </mesh>
            )
          })}
          <mesh>
            <cylinderGeometry args={[0.3, 0.3, 1.4, 12]} />
            <meshStandardMaterial color={DEMO_ARMOR} roughness={0.7} metalness={0.3} />
          </mesh>
        </group>
      )
    case 'demo:earth_launch_base':
      return (
        <group>
          {/* 发射台 + 塔架 + 火箭 */}
          <mesh position={[0, 0.12, 0]}>
            <cylinderGeometry args={[1.5, 1.6, 0.24, 24]} />
            <meshStandardMaterial color={DEMO_DARK} roughness={0.9} />
          </mesh>
          <mesh position={[0.55, 1.1, 0]}>
            <boxGeometry args={[0.12, 2.0, 0.12]} />
            <meshStandardMaterial color={DEMO_DARK} roughness={0.55} metalness={0.5} />
          </mesh>
          <mesh position={[0, 1.35, 0]}>
            <cylinderGeometry args={[0.22, 0.28, 2.2, 14]} />
            <meshStandardMaterial color="#e8eef4" roughness={0.5} metalness={0.2} />
          </mesh>
          <mesh position={[0, 2.55, 0]}>
            <coneGeometry args={[0.22, 0.5, 14]} />
            <meshStandardMaterial color={DEMO_ORANGE} roughness={0.55} metalness={0.3} />
          </mesh>
        </group>
      )
    case 'demo:earth_industrial_base':
      return (
        <group rotation={[Math.PI / 2, 0, 0]}>
          <DemoRing radius={1.8} height={0} segments={40} tube={0.34} />
          <DemoRing radius={1.1} height={0.35} segments={24} tube={0.16} />
          <mesh>
            <cylinderGeometry args={[0.45, 0.45, 1.6, 14]} />
            <meshStandardMaterial color={DEMO_ARMOR} roughness={0.7} metalness={0.3} />
          </mesh>
          {/* 光伏帆：两片 */}
          {[-1, 1].map((s) => (
            <mesh key={s} position={[s * 1.9, 0.25, 0]}>
              <boxGeometry args={[1.2, 0.02, 0.9]} />
              <meshStandardMaterial color="#22303c" roughness={0.35} metalness={0.6} />
            </mesh>
          ))}
        </group>
      )
    case 'demo:station_base':
      return <NavigatorStationModel compact />
    default:
      return null
  }
}

/**
 * 比例参照 · 工人剪影（1.75m）
 * ----------------------------------------------------------------
 * 用微小的人影对比凸显模型的巨大（电影里的实用主义构图：建筑旁边总有
 * 小如蚂蚁的工人）。整个剪影 merge 成单 mesh（深色哑光），头盔上一粒
 * 常亮琥珀色警示灯（照明/警示用途）。
 */
const FIGURE_SPECS: BoxSpec[] = [
  { p: [-0.06, 0.40, 0], s: [0.10, 0.80, 0.13], r: [0, 0, 0] },
  { p: [0.06, 0.40, 0], s: [0.10, 0.80, 0.13], r: [0, 0, 0] },
  { p: [0, 0.86, 0], s: [0.22, 0.12, 0.14], r: [0, 0, 0] },
  { p: [0, 1.13, 0], s: [0.24, 0.44, 0.15], r: [0, 0, 0] },
  { p: [-0.16, 1.10, 0], s: [0.07, 0.42, 0.10], r: [0, 0, 0] },
  { p: [0.16, 1.10, 0], s: [0.07, 0.42, 0.10], r: [0, 0, 0] },
  { p: [0, 1.45, 0], s: [0.13, 0.15, 0.14], r: [0, 0, 0] },
]

function WorkerFigure({ position, rotationY }: { position: [number, number, number]; rotationY: number }) {
  const geo = useMemo(() => mergedBoxes(FIGURE_SPECS), [])
  useEffect(() => () => geo.dispose(), [geo])
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh geometry={geo} castShadow>
        <meshStandardMaterial color="#1b242c" metalness={0.2} roughness={0.85} />
      </mesh>
      {/* 头盔探照灯（琥珀点 + 白光小光锥，照明用途） */}
      <mesh position={[0, 1.54, 0]}>
        <boxGeometry args={[0.05, 0.03, 0.05]} />
        <meshStandardMaterial color="#4a3210" emissive={new THREE.Color('#ffb43c')} emissiveIntensity={1.6} />
      </mesh>
      <LightCone position={[0, 1.52, 0.05]} height={0.55} radius={0.13} intensity={0.09} />
    </group>
  )
}

/**
 * 屏幕空间构图偏移组
 * ----------------------------------------------------------------
 * 展示间 HUD 常驻：右侧目录约 380px / 顶部标题约 100px / 底部说明约 90px。
 * 把「模型 + 展示台 + 光晕」整体偏到扣除右侧目录后的可用区域中心（略偏左、
 * 略偏上），避免主体被 UI 压住；偏移沿相机屏幕轴计算，环绕视角时始终成立。
 */
function ScreenOffsetGroup({ children }: { children: ReactNode }) {
  const ref = useRef<THREE.Group>(null)
  const camera = useThree((s) => s.camera)
  const size = useThree((s) => s.size)
  const view = useViewMetrics()
  const right = useMemo(() => new THREE.Vector3(), [])
  const up = useMemo(() => new THREE.Vector3(), [])

  useFrame(() => {
    const g = ref.current
    if (!g) return
    right.setFromMatrixColumn(camera.matrixWorld, 0).normalize()
    up.setFromMatrixColumn(camera.matrixWorld, 1).normalize()
    const worldPerPx = view.visibleH / Math.max(1, size.height)
    // 右侧目录 ~380px → 视觉中心左移 12% 视口宽；再上移 0.5% 视高（底部说明条）
    const offsetX = -size.width * 0.12 * worldPerPx
    const offsetY = view.visibleH * 0.005
    g.position.copy(right).multiplyScalar(offsetX).addScaledVector(up, offsetY)
  })

  return <group ref={ref}>{children}</group>
}

/**
 * 模型展示间（v3 工业实用主义影棚）
 * ----------------------------------------------------------------
 * 每次切换模型：FitGroup 自动测量包围盒 → 相机取景框拟合（占屏高 ~58%）
 * → 展示台/灯光/阴影随模型尺寸缩放；RoomEnvironment 提供 PBR 环境反射。
 * 展台为工业风：黄黑警示条纹 + 四角红色警示灯 + 白色工作灯；灯只做照明
 * 与警示，不做装饰光轨；模型旁立 1.75m 工人剪影做比例参照。
 */
export interface ModelShowroomProps {
  defId: string
  /** 拆解视图：把顶层部件沿各自方向推开 */
  exploded?: boolean
  /** 由 ShowroomUI 的按钮触发；组件内部不消费，只保留契约 */
  onToggleExplode?: () => void
  /** 上报模型网格数（ShowroomUI 的"零件 N 件"） */
  onPartCount?: (count: number) => void
}

export default function ModelShowroom({ defId, exploded = false, onPartCount }: ModelShowroomProps) {
  const turnRef = useRef<THREE.Group>(null)
  const modelRef = useRef<THREE.Group>(null)
  const partsRef = useRef<{ obj: THREE.Object3D; base: THREE.Vector3; dir: THREE.Vector3 }[]>([])
  const extentRef = useRef(1)
  const camera = useThree((s) => s.camera)
  const view = useViewMetrics()
  const [fit, setFit] = useState<FitInfo | null>(null)
  const isHires = defId.startsWith('hires:')
  const hires = isHires ? HIRES_ASSET_MAP[defId.slice(6)] : undefined
  const isWeapon = defId.startsWith('weapon:')
  const weapon = isWeapon ? WEAPON_ASSET_MAP[defId.slice(7)] : undefined
  const isDemo = defId.startsWith('demo:')
  const Model = isHires || isWeapon || isDemo ? undefined : modelFor(deco(defId))

  // 展示间自管相机：App 的 <Canvas> 在视图切换时会被复用，cameraPosition 只在
  // 创建时生效，切进来会停在上一视图的机位。这里在布局阶段把相机锁到影棚机位
  // （先于 OrbitControls 的初始化），保证每次进入展示间构图一致。
  useLayoutEffect(() => {
    const cam = camera as THREE.PerspectiveCamera
    applyShowroomCamera(cam)
    if (cam.isPerspectiveCamera && cam.fov !== SHOWROOM_CAMERA.fov) {
      cam.fov = SHOWROOM_CAMERA.fov
      cam.updateProjectionMatrix()
    }
  }, [camera])

  // 切换模型时重置转盘到该模型的初始角度（hires/weapon 用每模型配置的 3/4 视角）
  useLayoutEffect(() => {
    if (!turnRef.current) return
    turnRef.current.rotation.y = (isHires ? hires?.initialSpinY : isWeapon ? weapon?.initialSpinY : 0) ?? 0
    // dev 下把转盘暴露给截图脚本，便于精确控制截图角度
    if (import.meta.env.DEV) {
      ;(window as unknown as { __turnRef?: THREE.Group }).__turnRef = turnRef.current
    }
  }, [defId, isHires, hires, isWeapon, weapon])

  useFrame((state) => {
    if (!turnRef.current) return
    turnRef.current.rotation.y += state.clock.getDelta() * 0.32
  })

  // 拆解视图：把顶层部件记录成"基位 + 方向"，按 exploded 推开/收回。
  // 只动顶层 child（模型作者就是按部件分组的），不做逐网格爆炸——
  // 逐网格会把焊在一起的板筋拆成碎片，读起来像故障而不是装配图。
  useLayoutEffect(() => {
    const root = modelRef.current
    if (!root) return
    root.updateMatrixWorld(true)
    const box = new THREE.Box3().setFromObject(root)
    const center = new THREE.Vector3()
    box.getCenter(center)
    let meshes = 0
    root.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) meshes++
    })
    onPartCount?.(meshes)

    const world = new THREE.Vector3()
    const list: { obj: THREE.Object3D; base: THREE.Vector3; dir: THREE.Vector3 }[] = []
    let extent = 0.001
    for (const child of root.children) {
      child.getWorldPosition(world)
      const base = child.position.clone()
      const dx = world.x - center.x
      const dz = world.z - center.z
      const len = Math.hypot(dx, dz)
      extent = Math.max(extent, len)
      list.push({
        obj: child,
        base,
        dir: len > 1e-4 ? new THREE.Vector3(dx / len, 0, dz / len) : new THREE.Vector3(0, 0, 0),
      })
    }
    partsRef.current = list
    extentRef.current = Math.max(0.4, extent)
  }, [defId, onPartCount])

  useEffect(() => {
    const k = exploded ? 0.38 * extentRef.current : 0
    for (const p of partsRef.current) {
      p.obj.position.copy(p.base).addScaledVector(p.dir, k)
      p.obj.updateMatrix()
    }
  }, [exploded])

  // 比例参照：人影站在模型脚边（贴当前模型的未拟合宽度外沿）
  const refHalfW = fit && fit.defId === defId ? fit.rawW / 2 : 1.0

  return (
    <>
      {/* 影棚：环境反射（RoomEnvironment PMREM） + 冰原环境 + 近黑夜空背景 */}
      <StudioEnvironment intensity={0.42} />
      <StudioBackdrop />
      <StudioLights fit={fit} />

      {/* 模型 + 展示台 + 冰原 + 比例参照：整体偏左/偏上避开 UI */}
      <ScreenOffsetGroup>
        <IceField />
        <StudioStage fit={fit} view={view} />
        {/* 转盘：模型底部落在台面之上；FitGroup 负责缩放/居中/落底 */}
        <group position={[0, PLATFORM_TOP, 0]}>
          <group ref={turnRef}>
            <FitGroup defId={defId} view={view} onFit={setFit}>
              {isDemo ? (
                <EarthClusterShow defId={defId} />
              ) : isWeapon && weapon ? (
                <WeaponModel asset={weapon} />
              ) : isHires && hires ? (
                <HiresModel asset={hires} extras={hiresExtrasFor(hires.id)} />
              ) : Model ? (
                <InShowroomContext.Provider value={true}>
                  <group ref={modelRef}>
                    <Model facility={deco(defId)} color="#ffd9a0" />
                  </group>
                </InShowroomContext.Provider>
              ) : null}
              {/* 1.75m 工人剪影 x2：用大小对比凸显建筑/装备的巨大 */}
              <WorkerFigure position={[refHalfW + 0.55, 0, 0.45]} rotationY={Math.PI / 2 + 0.4} />
              <WorkerFigure position={[refHalfW + 1.0, 0, -0.5]} rotationY={Math.PI / 2 - 0.5} />
            </FitGroup>
          </group>
        </group>
      </ScreenOffsetGroup>

      {/* 深空星点（在夜空球内壁之前） */}
      <Stars radius={140} depth={60} count={1400} factor={1.1} saturation={0} fade speed={0.25} />
    </>
  )
}
