import { Suspense, useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import { clone as skeletonClone } from 'three/examples/jsm/utils/SkeletonUtils.js'
import type { Facility } from '../../game/types'
import type { ModelProps } from './Models'
import { BUILDING_MAP } from '../../game/constants'
import { BlinkDot } from './Greebles'

/**
 * 月面居住舱 · 成品模型（luna_habitat, L0 设施）——电影还原工坊标准样板
 * ----------------------------------------------------------------
 * 以「电影还原工坊/产出/SM_HabitatModule.glb」为本体（Blender 电影级建模）：
 *   着陆垫（前缘警示条 + 系留环 x4）→ 四液压支腿 + 鞍座托架 x3 → 三段筒身
 *   （法兰环 x4 + 环向装甲板列 5x9 含橙警示板/青通风板/暖光检修口）→
 *   双排舷窗 x14（暖光 + 金属框圈）→ 顶部线槽/双管路/阀轮/双外挂气瓶 →
 *   两端八角对接舱盖（警示环 + 对接机构）→ -Y 侧气闸门厅（双门 + 舷梯 +
 *   门廊灯）→ 天线桅杆 + 碟形天线 + 红信标 + 双色端部航灯
 * （7.2k verts / 10.8k faces，材质名 HAB_*，节点名 SM_HabitatModule_*）
 *
 * 本组件做「电影级包装」：
 *   1. 归一化（等高 ~1.9 单位，与旧程序化居住舱同槽位，长度贴合 2x1 格）
 *   2. 光效动画（舷窗呼吸 / 暖光检修口呼吸 / 信标闪烁 / 警示环微光）
 * 材质逐实例克隆（不污染 GLTF 缓存），未完工态半透明 + 压发光。
 */

const GLB_URL = '/models/SM_HabitatModule.glb'
/** 归一化目标高度（GLB 高 12.2m；1.9 单位 → 筒长 ~4.05 贴合 2x1 格） */
const TARGET_HEIGHT = 1.9

/** 建造进度（与 Models.phaseInfo 同口径，本地实现避免循环依赖） */
function habitatPhase(facility: Facility) {
  const def = BUILDING_MAP[facility.defId]
  const total = def.phases ?? 1
  const raw = facility.phase / total
  return {
    grow: Math.min(1, Math.max(0.08, raw)),
    done: facility.phase >= total,
  }
}

/** 按材质名收集可动画材质 */
interface HabitatAnimMats {
  windows: THREE.MeshStandardMaterial[]
  warm: THREE.MeshStandardMaterial[]
  beacon: THREE.MeshStandardMaterial[]
  hazard: THREE.MeshStandardMaterial[]
  all: THREE.MeshStandardMaterial[]
}

function HabitatGlb({ facility }: ModelProps) {
  const animRef = useRef<HabitatAnimMats>({ windows: [], warm: [], beacon: [], hazard: [], all: [] })
  const { done } = habitatPhase(facility)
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

    const anim: HabitatAnimMats = { windows: [], warm: [], beacon: [], hazard: [], all: [] }
    cloned.traverse((o) => {
      const mesh = o as THREE.Mesh
      if (!mesh.isMesh) return
      mesh.castShadow = true
      mesh.receiveShadow = true
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
      const next = mats.map((m) => {
        const c = m.clone() as THREE.MeshStandardMaterial
        const n = c.name ?? ''
        if (n.includes('WindowBands')) anim.windows.push(c)
        else if (n.includes('WarmGlow')) anim.warm.push(c)
        else if (n.includes('Beacon')) anim.beacon.push(c)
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

  /** 电影级光效动画：舷窗呼吸 + 暖光检修口呼吸 + 信标闪烁 + 警示环微光 */
  useFrame((state) => {
    const anim = animRef.current
    const t = state.clock.elapsedTime
    for (const m of anim.windows) m.emissiveIntensity = done ? 2.6 + Math.sin(t * 0.9) * 0.5 : 0.3
    for (const m of anim.warm) m.emissiveIntensity = done ? 1.6 + Math.sin(t * 1.4) * 0.4 : 0.25
    for (const m of anim.beacon) m.emissiveIntensity = done ? 1.6 + 2.6 * (0.5 + 0.5 * Math.sin(t * 3.1)) : 0.25
    for (const m of anim.hazard) m.emissiveIntensity = done ? 0.55 + Math.sin(t * 1.6) * 0.12 : 0.12
  })

  return <primitive object={model} />
}

/** GLB 加载中的占位（低多边形圆筒剪影，避免闪空） */
function HabitatPlaceholder() {
  return (
    <group>
      <mesh position={[0, 0.5, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.52, 0.52, 2.4, 12]} />
        <meshStandardMaterial color="#5a6068" metalness={0.7} roughness={0.5} transparent opacity={0.5} />
      </mesh>
    </group>
  )
}

/**
 * 成品包装层：GLB 本体 + 端部航灯闪烁。
 * 外层 scale=[1,grow,1] 保留建造期纵向生长动画。
 */
export default function HabitatArk({ facility, color }: ModelProps) {
  const { grow, done } = habitatPhase(facility)
  return (
    <group scale={[1, grow, 1]}>
      <Suspense fallback={<HabitatPlaceholder />}>
        <HabitatGlb facility={facility} color={color} />
      </Suspense>
      {done && (
        <>
          <BlinkDot position={[-2.08, 1.02, 0]} color="#9fd8ff" size={0.035} speed={1.2} />
          <BlinkDot position={[2.08, 1.02, 0]} color="#ff6a1a" size={0.035} speed={1.8} />
        </>
      )}
    </group>
  )
}

