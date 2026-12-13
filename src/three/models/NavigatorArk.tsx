import { Suspense, useLayoutEffect, useMemo, useRef, useState, useContext } from 'react'
import * as THREE from 'three'
import { useFrame, useThree } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import { clone as skeletonClone } from 'three/examples/jsm/utils/SkeletonUtils.js'
import type { Facility } from '../../game/types'
import type { ModelProps } from './Models'
import { BUILDING_MAP } from '../../game/constants'
import { InShowroomContext } from './GlbArkFactory'
import NavigatorStationModel from './NavigatorStationModel'

/**
 * 领航员号方舟 · 成品模型（earth_ark, L2 奇观）
 * ----------------------------------------------------------------
 * 完工态使用 NavigatorStationModel：按本轮三张 Seedream 参考图重建
 * 48 段主环、内环、开放桁架、中央控制舱、长脊柱与太阳翼，主环独立缓转。
 * 建造中沿用既有 GLB 作为半透明施工轮廓，完工后立即切换为完整新站体。
 */

const GLB_URL = '/models/SM_NavigatorStation.glb'
/** 归一化目标直径（与旧程序化方舟 ~7 单位同量级，FacilityMarkers/展示间尺度兼容） */
const TARGET_SIZE = 7.0

/** 建造进度（与 Models.phaseInfo 同口径，本地实现避免循环依赖） */
function arkPhase(facility: Facility) {
  const def = BUILDING_MAP[facility.defId]
  const total = def.phases ?? 1
  const raw = facility.phase / total
  return {
    grow: Math.min(1, Math.max(0.08, raw)),
    done: facility.phase >= total,
  }
}

/** 按材质名收集可动画材质（辉光/信标/舷窗） */
interface ArkAnimMats {
  glow: THREE.MeshStandardMaterial[]
  beacon: THREE.MeshStandardMaterial[]
  window: THREE.MeshStandardMaterial[]
  solar: THREE.MeshStandardMaterial[]
  all: THREE.MeshStandardMaterial[]
}

function ArkGlb({ facility }: ModelProps) {
  const spinRef = useRef<THREE.Group>(null)
  const animRef = useRef<ArkAnimMats>({ glow: [], beacon: [], window: [], solar: [], all: [] })
  const { done } = arkPhase(facility)
  const { scene } = useGLTF(GLB_URL)

  /** 归一化 + 材质克隆（一次性） */
  const model = useMemo(() => {
    const cloned = skeletonClone(scene)
    cloned.updateMatrixWorld(true)

    const box = new THREE.Box3().setFromObject(cloned)
    const size = new THREE.Vector3()
    const center = new THREE.Vector3()
    box.getSize(size)
    box.getCenter(center)
    const s = TARGET_SIZE / (Math.max(size.x, size.y, size.z) || 1)

    // 几何中心对齐原点（空间站悬浮基准）
    cloned.position.set(-center.x, -center.y, -center.z)

    const wrap = new THREE.Group()
    wrap.scale.setScalar(s)
    wrap.add(cloned)

    const anim: ArkAnimMats = { glow: [], beacon: [], window: [], solar: [], all: [] }
    cloned.traverse((o) => {
      const mesh = o as THREE.Mesh
      if (!mesh.isMesh) return
      mesh.castShadow = true
      mesh.receiveShadow = true
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
      const next = mats.map((m) => {
        const c = m.clone() as THREE.MeshStandardMaterial
        const n = c.name ?? ''
        if (n.includes('ThrusterGlow') || n.includes('PlasmaGlow')) anim.glow.push(c)
        else if (n.includes('Beacon')) anim.beacon.push(c)
        else if (n.includes('Window')) anim.window.push(c)
        else if (n.includes('Solar')) {
          // §152 太阳翼扫光：设冷蓝自发光基色，强度由 useFrame 扫掠
          c.emissive = new THREE.Color('#1a4a6e')
          anim.solar.push(c)
        }
        anim.all.push(c)
        return c
      })
      mesh.material = Array.isArray(mesh.material) ? next : next[0]
    })
    animRef.current = anim
    return wrap
  }, [scene])

  /** 完工态：环面转到 XY 竖直面（+Y 圆环法线 → +Z 朝相机，兼容 FaceCamera/展示间） */
  useLayoutEffect(() => {
    if (!model) return
    model.rotation.set(Math.PI / 2, 0, 0)
  }, [model])

  /** 未完工：半透明 + 压发光；完工：发光基调 */
  useLayoutEffect(() => {
    const anim = animRef.current
    for (const m of anim.all) {
      m.transparent = !done
      m.opacity = done ? 1 : 0.5
      m.needsUpdate = true
    }
  }, [done, model])

  /** 电影级光效动画：整环缓转 + 推进器脉冲 + 信标 + 舷窗呼吸 */
  useFrame((state, delta) => {
    const anim = animRef.current
    if (spinRef.current) spinRef.current.rotation.z += delta * 0.08
    const t = state.clock.elapsedTime
    for (const m of anim.glow) m.emissiveIntensity = done ? 2.2 + Math.sin(t * 2.3) * 1.1 : 0.3
    for (const m of anim.beacon) m.emissiveIntensity = done ? 1.6 + 2.6 * (0.5 + 0.5 * Math.sin(t * 3.1)) : 0.25
    for (const m of anim.window) m.emissiveIntensity = done ? 2.6 + Math.sin(t * 1.1) * 0.7 : 0.3
    // §152 太阳翼扫光：冷蓝高光沿翼面缓慢扫掠（逐材质相位错开）
    anim.solar.forEach((m, i) => {
      m.emissiveIntensity = done ? 0.25 + 0.55 * (0.5 + 0.5 * Math.sin(t * 0.9 + i * 0.7)) : 0.1
    })
  })

  return (
    <group ref={spinRef}>
      <primitive object={model} />
    </group>
  )
}

/** GLB 加载中的占位（低多边形环剪影，避免闪空） */
function ArkPlaceholder({ grow }: { grow: number }) {
  return (
    <group scale={[1, grow, 1]}>
      <mesh>
        <torusGeometry args={[3.0, 0.42, 12, 48]} />
        <meshStandardMaterial color="#5a6068" metalness={0.7} roughness={0.5} transparent opacity={0.5} />
      </mesh>
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.5, 0.5, 3.2, 12]} />
        <meshStandardMaterial color="#4a5560" metalness={0.7} roughness={0.5} transparent opacity={0.5} />
      </mesh>
    </group>
  )
}

/**
 * 电影级高模站体（2026-11-28）：AI 生成 199.7 万三角面 GLB，Draco 压缩 16.4MB，
 * 贴图 2048²（baseColor JPEG / metalRough+normal PNG）。面数原样保留（用户要求不降面）。
 * 挂载条件 = 展示间 或 相机距离足够近（见 ArkDoneLod），远景仍用程序化站体。
 */
const HIGH_GLB_URL = '/models/SM_NavigatorStationHigh.glb'
/** 近景阈值（世界单位）：地球场景相机 minDistance=20，45 足够近才挂 2M 面高模 */
const HIGH_DIST = 45

function ArkGlbHigh() {
  const spinRef = useRef<THREE.Group>(null)
  const { scene } = useGLTF(HIGH_GLB_URL, '/draco/')

  const model = useMemo(() => {
    const cloned = skeletonClone(scene)
    cloned.updateMatrixWorld(true)
    const box = new THREE.Box3().setFromObject(cloned)
    const size = new THREE.Vector3()
    const center = new THREE.Vector3()
    box.getSize(size)
    box.getCenter(center)
    const s = TARGET_SIZE / (Math.max(size.x, size.y, size.z) || 1)
    // 几何中心对齐原点（空间站悬浮基准；new GLB 环面法线已是 +Z，与程序化站体同向）
    cloned.position.set(-center.x, -center.y, -center.z)
    const wrap = new THREE.Group()
    wrap.scale.setScalar(s)
    wrap.add(cloned)
    // 环面竖起：GLB 的圆环法线是 +Y（平躺），与旧 ArkGlb 同约定 → 转 X+π/2 使法线朝 +Z（FaceCamera/展示间正对）
    wrap.rotation.set(Math.PI / 2, 0, 0)
    cloned.traverse((o) => {
      const mesh = o as THREE.Mesh
      if (!mesh.isMesh) return
      // 太空中的站体不参与地面阴影：省掉 2M 面的 shadow pass
      mesh.castShadow = false
      mesh.receiveShadow = false
    })
    return wrap
  }, [scene])

  useFrame((_, delta) => {
    if (spinRef.current) spinRef.current.rotation.z += delta * 0.08
  })

  return (
    <group ref={spinRef}>
      <primitive object={model} />
    </group>
  )
}

/** 完工态距离 LOD：近景/展示间挂 2M 高模，远景用程序化站体（MovieArks 同款模式） */
function ArkDoneLod(_props: ModelProps) {
  const inShowroom = useContext(InShowroomContext)
  const group = useRef<THREE.Group>(null)
  const camera = useThree((s) => s.camera)
  const [near, setNear] = useState(inShowroom)
  const scratch = useRef(new THREE.Vector3())

  useFrame(() => {
    if (inShowroom) {
      if (!near) setNear(true)
      return
    }
    const obj = group.current
    if (!obj) return
    obj.getWorldPosition(scratch.current)
    const d2 = camera.position.distanceToSquared(scratch.current)
    const want = d2 <= HIGH_DIST * HIGH_DIST
    if (want !== near) setNear(want)
  })

  return (
    <group ref={group}>
      {near ? (
        <Suspense fallback={<NavigatorStationModel />}>
          <ArkGlbHigh />
        </Suspense>
      ) : (
        <NavigatorStationModel />
      )}
    </group>
  )
}

/** 建造期沿用旧 GLB 轮廓；完工后按距离切换高模 / 程序化站体。 */
export default function NavigatorArk(props: ModelProps) {
  const { grow, done } = arkPhase(props.facility)
  return (
    <group scale={[1, grow, 1]}>
      <Suspense fallback={<ArkPlaceholder grow={1} />}>
        {done ? <ArkDoneLod {...props} /> : <ArkGlb {...props} />}
      </Suspense>
    </group>
  )
}

