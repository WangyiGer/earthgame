import { Suspense, useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import { clone as skeletonClone } from 'three/examples/jsm/utils/SkeletonUtils.js'
import type { Facility } from '../../game/types'
import type { ModelProps } from './Models'
import { BUILDING_MAP } from '../../game/constants'
import { PlumeColumn, RisingSparks, BlinkDot } from './Greebles'

/**
 * 赤道转向发动机 · 成品模型（earth_steering, L1 巨构）
 * ----------------------------------------------------------------
 * 以「转向发动机模型/SM_SteeringEngine.glb」为本体制品（trimesh 参数化复刻电影原型）：
 *   7.9km 巨构：环形基座（双环 + 中央圆盘 + 设备舱 x8）→ 八棱收腰斜塔（倾角 0.3rad
 *   顶偏 -X，棱线肋条 + 6 组发光环带/警示带 + 3 道舷窗）→ 大型侧喷口（-X 水平，
 *   钟形喷管 + 等离子喉盘 + 警示环 + 承载法兰）→ 塔肩副喷口 → 冷却管路 → 塔顶天线
 * （6.7k verts / 12.3k tris，材质名 STE_*，节点名 SM_SteeringEngine_*）
 *
 * 本组件做「电影级包装」：
 *   1. 归一化（底面落地 + 缩到游戏尺度 ~5.2 单位，与旧程序化转向机同槽位）
 *   2. 光效动画（等离子喉盘脉动 / 信标闪烁 / 舷窗呼吸 / 警示环微光）
 *   3. 水平切向喷流（-X，驱动地球停转的标志性喷流）+ 上升火星 + 地面光晕
 * 材质逐实例克隆（不污染 GLTF 缓存），未完工态半透明 + 压发光。
 */

const GLB_URL = '/models/SM_SteeringEngine.glb'
/** 归一化目标高度（与旧程序化转向机 ~5.4 单位同量级，MODEL_LABEL_Y=6 兼容） */
const TARGET_HEIGHT = 5.2
/** 切向喷流起点（归一化坐标：GLB 喷口喉部 world(−1575,4340) × 5.2/7918） */
const JET_ORIGIN: [number, number, number] = [-1.05, 2.85, 0]

/** 建造进度（与 Models.phaseInfo 同口径，本地实现避免循环依赖） */
function steeringPhase(facility: Facility) {
  const def = BUILDING_MAP[facility.defId]
  const total = def.phases ?? 1
  const raw = facility.phase / total
  return {
    grow: Math.min(1, Math.max(0.08, raw)),
    done: facility.phase >= total,
  }
}

/** 按材质名收集可动画材质 */
interface SteeringAnimMats {
  plasma: THREE.MeshStandardMaterial[]
  beacon: THREE.MeshStandardMaterial[]
  windows: THREE.MeshStandardMaterial[]
  hazard: THREE.MeshStandardMaterial[]
  all: THREE.MeshStandardMaterial[]
}

function SteeringGlb({ facility }: ModelProps) {
  const animRef = useRef<SteeringAnimMats>({ plasma: [], beacon: [], windows: [], hazard: [], all: [] })
  const { done } = steeringPhase(facility)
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

    const anim: SteeringAnimMats = { plasma: [], beacon: [], windows: [], hazard: [], all: [] }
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

/** GLB 加载中的占位（低多边形斜塔 + 侧喷口剪影，避免闪空） */
function SteeringPlaceholder() {
  return (
    <group>
      <mesh position={[0.1, 1.7, 0]} rotation={[0, 0, 0.3]}>
        <cylinderGeometry args={[0.35, 0.75, 3.2, 8]} />
        <meshStandardMaterial color="#5a6068" metalness={0.7} roughness={0.5} transparent opacity={0.5} />
      </mesh>
      <mesh position={[-0.6, 2.15, 0]} rotation={[0, 0, -Math.PI / 2]}>
        <cylinderGeometry args={[0.25, 0.35, 0.4, 10]} />
        <meshStandardMaterial color="#5a6068" metalness={0.7} roughness={0.5} transparent opacity={0.5} />
      </mesh>
    </group>
  )
}

/**
 * 成品包装层：GLB 本体 + 水平切向喷流（-X）+ 火星 + 地面光晕 + 航灯。
 * 外层 rotation-y 0.35 与旧程序化版朝向一致；scale=[1,grow,1] 保留建造期纵向生长。
 */
export default function SteeringArk({ facility, color }: ModelProps) {
  const { grow, done } = steeringPhase(facility)
  return (
    <group rotation={[0, 0.35, 0]} scale={[1, grow, 1]}>
      <Suspense fallback={<SteeringPlaceholder />}>
        <SteeringGlb facility={facility} color={color} />
      </Suspense>

      {/* 电影级包装（仅完工）：-X 水平切向喷流 + 火星 + 地面光晕 + 航灯 */}
      {done && (
        <>
          <group position={JET_ORIGIN} rotation={[0, 0, Math.PI / 2]}>
            <PlumeColumn
              height={4.6}
              rBottom={0.68}
              rTop={0.3}
              origin={[0, 0, 0]}
              coreColor="#e8f6ff"
              midColor="#80c8ff"
              haloColor="#4aa8e8"
            />
            <RisingSparks count={36} radius={0.42} height={4.0} color="#cfeeff" speed={2.2} origin={[0, 0.1, 0]} />
          </group>
          {/* 地面反照光晕 */}
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.06, 0]}>
            <ringGeometry args={[1.1, 2.0, 28]} />
            <meshBasicMaterial color={color} transparent opacity={0.2} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} />
          </mesh>
          {/* 塔顶信标 + 基座环航灯 */}
          <BlinkDot position={[-0.6, 5.08, 0]} color="#ff3b30" size={0.05} speed={2.2} />
          <BlinkDot position={[1.16, 0.32, 0.44]} color="#ff6a1a" size={0.04} speed={1.6} />
          <BlinkDot position={[-1.16, 0.32, -0.44]} color="#ff6a1a" size={0.04} speed={1.6} />
        </>
      )}
    </group>
  )
}

