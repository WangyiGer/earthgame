import { Suspense, useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import { clone as skeletonClone } from 'three/examples/jsm/utils/SkeletonUtils.js'
import type { Facility } from '../../game/types'
import type { ModelProps } from './Models'
import { BUILDING_MAP } from '../../game/constants'
import { BlinkDot } from './Greebles'
import { DomeServiceRing } from './DomeServiceRing'

/**
 * 永昼穹顶城市 · 成品模型（luna_dome, L2 奇观）
 * ----------------------------------------------------------------
 * 以「电影还原工坊/产出/SM_DomeCity.glb」为本体制品（Blender 电影级建模）：
 *   圆台甲板（护圈 + 警示环 + 12 板缝 + 4 气闸舱）→ 六面透明玻璃穹顶
 *   （6×5 平面分瓣 + 金属纬线环 + 6 根经线弦杆 + 裙边警示环）→ 内部暖光城市
 *   （中央阶梯塔 + 24 栋装甲楼舷窗 + 环形步道 + 中央广场光斑）→ 顶部极光环
 * （5.3k verts / 7.8k faces，材质名 DOM_*，节点名 SM_DomeCity_*）
 *
 * 本组件做「电影级包装」：
 *   1. 归一化（穹顶半径对齐旧程序化版 ~2.1 单位）
 *   2. 光效动画（城市暖光呼吸 / 信标闪烁 / 舷窗呼吸 / 警示环微光）
 * 材质逐实例克隆（不污染 GLTF 缓存），未完工态半透明 + 压发光。
 */

const GLB_URL = '/models/SM_DomeCity.glb'
/** 归一化目标高度（GLB 高 1,169m → 2.36 单位，穹顶半径 ≈2.12 与旧程序化版 2.1 对齐） */
const TARGET_HEIGHT = 2.36

/** 建造进度（与 Models.phaseInfo 同口径，本地实现避免循环依赖） */
function domePhase(facility: Facility) {
  const def = BUILDING_MAP[facility.defId]
  const total = def.phases ?? 1
  const raw = facility.phase / total
  return {
    grow: Math.min(1, Math.max(0.08, raw)),
    done: facility.phase >= total,
  }
}

/** 按材质名收集可动画材质 */
interface DomeAnimMats {
  city: THREE.MeshStandardMaterial[]
  beacon: THREE.MeshStandardMaterial[]
  windows: THREE.MeshStandardMaterial[]
  hazard: THREE.MeshStandardMaterial[]
  all: THREE.MeshStandardMaterial[]
}

function DomeGlb({ facility }: ModelProps) {
  const animRef = useRef<DomeAnimMats>({ city: [], beacon: [], windows: [], hazard: [], all: [] })
  const { done } = domePhase(facility)
  const { scene } = useGLTF(GLB_URL)

  /** 归一化 + 材质克隆（一次性）：底面落地、XZ 居中、等高缩放 */
  const model = useMemo(() => {
    const cloned = skeletonClone(scene)
    cloned.updateMatrixWorld(true)

    const box = new THREE.Box3().setFromObject(cloned)
    const size = new THREE.Vector3()
    const center = new THREE.Vector3()
    box.getSize(size)
    box.getCenter(center)
    const s = TARGET_HEIGHT / (size.y || 1)

    cloned.position.set(-center.x, -box.min.y, -center.z)

    const wrap = new THREE.Group()
    wrap.scale.setScalar(s)
    wrap.add(cloned)

    const anim: DomeAnimMats = { city: [], beacon: [], windows: [], hazard: [], all: [] }
    cloned.traverse((o) => {
      const mesh = o as THREE.Mesh
      if (!mesh.isMesh) return
      mesh.castShadow = true
      mesh.receiveShadow = true
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
      const next = mats.map((m) => {
        const c = m.clone() as THREE.MeshStandardMaterial
        const n = c.name ?? ''
        if (n.includes('CityGlow')) anim.city.push(c)
        else if (n.includes('Beacon')) anim.beacon.push(c)
        else if (n.includes('WindowBands')) anim.windows.push(c)
        else if (n.includes('WarningHazard')) anim.hazard.push(c)
        anim.all.push(c)
        return c
      })
      mesh.material = Array.isArray(mesh.material) ? next : next[0]
    })
    animRef.current = anim
    return wrap
  }, [scene])

  /** 未完工：半透明 + 压发光；完工：发光基调 */
  useLayoutEffect(() => {
    const anim = animRef.current
    for (const m of anim.all) {
      m.transparent = !done
      m.opacity = done ? 1 : 0.5
      m.needsUpdate = true
    }
  }, [done, model])

  /** 电影级光效动画：城市暖光呼吸 + 信标闪烁 + 舷窗呼吸 + 警示环微光 */
  useFrame((state) => {
    const anim = animRef.current
    const t = state.clock.elapsedTime
    for (const m of anim.city) m.emissiveIntensity = done ? 1.2 + Math.sin(t * 1.3) * 0.35 : 0.25
    for (const m of anim.beacon) m.emissiveIntensity = done ? 1.6 + 2.6 * (0.5 + 0.5 * Math.sin(t * 3.1)) : 0.25
    for (const m of anim.windows) m.emissiveIntensity = done ? 2.6 + Math.sin(t * 0.9) * 0.6 : 0.3
    for (const m of anim.hazard) m.emissiveIntensity = done ? 0.55 + Math.sin(t * 1.6) * 0.12 : 0.12
  })

  return <primitive object={model} />
}

/** GLB 加载中的占位（低多边形穹顶剪影，避免闪空） */
function DomePlaceholder() {
  return (
    <group>
      <mesh position={[0, 0.08, 0]}>
        <cylinderGeometry args={[1.15, 1.2, 0.16, 16]} />
        <meshStandardMaterial color="#5a6068" metalness={0.7} roughness={0.5} transparent opacity={0.5} />
      </mesh>
      <mesh position={[0, 0.9, 0]}>
        <sphereGeometry args={[1.0, 6, 4, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshStandardMaterial color="#4a6a78" transparent opacity={0.4} side={THREE.DoubleSide} />
      </mesh>
    </group>
  )
}

/**
 * 成品包装层：GLB 本体 + 顶部信标。
 * 外层 scale=[1,grow,1] 保留建造期纵向生长动画。
 */
export default function DomeArk({ facility, color }: ModelProps) {
  const { grow, done } = domePhase(facility)
  return (
    <group scale={[1, grow, 1]}>
      <Suspense fallback={<DomePlaceholder />}>
        <DomeGlb facility={facility} color={color} />
      </Suspense>
      <DomeServiceRing />
      {done && <BlinkDot position={[0, 2.42, 0]} color="#ff6a1a" size={0.045} speed={1.4} />}
    </group>
  )
}

