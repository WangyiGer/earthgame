import { Suspense, useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import { clone as skeletonClone } from 'three/examples/jsm/utils/SkeletonUtils.js'
import type { Facility } from '../../game/types'
import type { ModelProps } from './Models'
import { BUILDING_MAP } from '../../game/constants'
import { PlasmaJet, RisingSparks, BlinkDot } from './Greebles'
import EngineBaseKitbash from './EngineBaseKitbash'
import { EngineServiceRing } from './EngineServiceRing'

/**
 * 行星发动机 · 成品模型（earth_engine, L1 巨构）
 * ----------------------------------------------------------------
 * 以「行星发动机模型/SM_PlanetaryEngine.glb」为本体制品（trimesh 参数化复刻电影原型）：
 *   10.8km 山体巨构：倒锥台裙座（底径 9.2km）→ 收腰塔身 → 7 条六棱支撑腿 + 膝部警示环箍
 *   → 腿间双道环撑 → 3 道橙红警示环 → 2 道舷窗发光带 → 喷口平台 + 主喷口环
 *   + 中央钟形喷管 + 8 导向叶片 + 等离子发光盘 + 基座设备舱 x12 + 天线桅杆
 * （12.3k verts / 20.7k tris，材质名 ENG_*，节点名 SM_PlanetaryEngine_*）
 *
 * 本组件做「电影级包装」：
 *   1. 归一化（底面落地 + 缩到游戏尺度，竖直朝向保持）
 *   2. 光效动画（等离子脉冲 / 信标闪烁 / 舷窗呼吸 / 警示环微光）
 *   3. 顶部蓝白等离子光柱 + 上升火星（流浪地球标志性喷流）
 * 材质逐实例克隆（不污染 GLTF 缓存），未完工态半透明 + 压发光。
 */

const GLB_URL = '/models/SM_PlanetaryEngine.glb'
/** 归一化目标高度（与旧程序化发动机 ~5.2 单位塔身同量级，展示间 FitGroup 兼容） */
const TARGET_HEIGHT = 7.6

/** 建造进度（与 Models.phaseInfo 同口径，本地实现避免循环依赖） */
function enginePhase(facility: Facility) {
  const def = BUILDING_MAP[facility.defId]
  const total = def.phases ?? 1
  const raw = facility.phase / total
  return {
    grow: Math.min(1, Math.max(0.08, raw)),
    done: facility.phase >= total,
  }
}

/** 按材质名收集可动画材质 */
interface EngineAnimMats {
  plasma: THREE.MeshStandardMaterial[]
  beacon: THREE.MeshStandardMaterial[]
  windows: THREE.MeshStandardMaterial[]
  hazard: THREE.MeshStandardMaterial[]
  all: THREE.MeshStandardMaterial[]
}

function EngineGlb({ facility }: ModelProps) {
  const animRef = useRef<EngineAnimMats>({ plasma: [], beacon: [], windows: [], hazard: [], all: [] })
  const { done } = enginePhase(facility)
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

    const anim: EngineAnimMats = { plasma: [], beacon: [], windows: [], hazard: [], all: [] }
    cloned.traverse((o) => {
      const mesh = o as THREE.Mesh
      if (!mesh.isMesh) return
      mesh.castShadow = true
      mesh.receiveShadow = true
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
      const next = mats.map((m) => {
        const c = m.clone() as THREE.MeshStandardMaterial
        const n = c.name ?? ''
        if (n.includes('PlasmaGlow')) anim.plasma.push(c)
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

  /** 电影级光效动画：等离子脉动 + 信标闪烁 + 舷窗呼吸 + 警示环微光 */
  useFrame((state) => {
    const anim = animRef.current
    const t = state.clock.elapsedTime
    for (const m of anim.plasma) m.emissiveIntensity = done ? 2.4 + Math.sin(t * 2.0) * 1.0 : 0.3
    for (const m of anim.beacon) m.emissiveIntensity = done ? 1.6 + 2.6 * (0.5 + 0.5 * Math.sin(t * 3.1)) : 0.25
    for (const m of anim.windows) m.emissiveIntensity = done ? 2.4 + Math.sin(t * 1.1) * 0.6 : 0.3
    for (const m of anim.hazard) m.emissiveIntensity = done ? 0.55 + Math.sin(t * 1.6) * 0.15 : 0.12
  })

  return <primitive object={model} />
}

/** GLB 加载中的占位（低多边形山体剪影，避免闪空） */
function EnginePlaceholder() {
  return (
    <group>
      <mesh position={[0, 1.9, 0]}>
        <cylinderGeometry args={[1.1, 2.6, 3.8, 8]} />
        <meshStandardMaterial color="#5a6068" metalness={0.7} roughness={0.5} transparent opacity={0.5} />
      </mesh>
      <mesh position={[0, 4.6, 0]}>
        <cylinderGeometry args={[0.6, 1.0, 1.6, 8]} />
        <meshStandardMaterial color="#5a6068" metalness={0.7} roughness={0.5} transparent opacity={0.5} />
      </mesh>
    </group>
  )
}

/**
 * 成品包装层：GLB 本体 + 顶部蓝白等离子光柱 + 上升火星 + 航灯。
 * 外层 scale=[1,grow,1] 保留建造期纵向生长动画；
 * 光柱从喷口（y≈7.2）向上喷出，与电影"细光柱贯穿天地"一致。
 */
export default function EngineArk({ facility, color, cinematic = false }: ModelProps & { cinematic?: boolean }) {
  const { grow, done } = enginePhase(facility)
  return (
    <group scale={[1, grow, 1]}>
      <Suspense fallback={<EnginePlaceholder />}>
        <EngineGlb facility={facility} color={color} />
      </Suspense>

      {/* 底座机械层：展示间收束为 12 件锚点，游戏视图保留完整工业带 */}
      <EngineBaseKitbash />
      {/* 代码原生双层维修环：把外挂机械收束成统一结构 */}
      <EngineServiceRing />

      {/* 电影级包装（仅完工）：狂暴等离子射流 + 火星 + 航灯（2026-10-29 终极指令） */}
      {done && (
        <>
          <PlasmaJet
            height={14}
            rBottom={cinematic ? 0.22 : 0.52}
            rTop={cinematic ? 0.1 : 0.28}
            origin={[0, 7.25, 0]}
            coreColor="#f4fbff"
            midColor="#8fd0ff"
            haloColor="#3f96e8"
            calm={cinematic}
          />
          <RisingSparks count={cinematic ? 32 : 64} radius={0.5} height={11} color="#cfeeff" origin={[0, 7.3, 0]} />
          {/* 平台航灯 */}
          <BlinkDot position={[1.7, 6.95, 0]} color="#ff3b30" size={0.05} speed={2.2} />
          <BlinkDot position={[-1.7, 6.95, 0]} color="#ff3b30" size={0.05} speed={2.2} />
          <BlinkDot position={[0, 6.95, 1.7]} color="#ff6a1a" size={0.045} speed={1.8} />
          <BlinkDot position={[0, 6.95, -1.7]} color="#ff6a1a" size={0.045} speed={1.8} />
        </>
      )}
    </group>
  )
}

