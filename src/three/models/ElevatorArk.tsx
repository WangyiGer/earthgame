import { Suspense, useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import { clone as skeletonClone } from 'three/examples/jsm/utils/SkeletonUtils.js'
import type { Facility } from '../../game/types'
import type { ModelProps } from './Models'
import { BUILDING_MAP } from '../../game/constants'
import { GlowRing, BlinkDot } from './Greebles'

/**
 * 太空电梯 · 成品模型（earth_elevator, L2 奇观）
 * ----------------------------------------------------------------
 * 以「电影还原工坊/产出/SM_SpaceElevator.glb」为本体制品（Blender bmesh 参数化
 * 复刻电影原型 v2，2026-10-24）：
 *   10.8km 巨构：环形岛式基地（白甲圆盘 + 深金属护圈 + 放射栈桥 x8 + 穹顶/方舱
 *   建筑群）→ 6 座八棱白甲塔柱环列 r1150（内面舷窗竖带 + 3 道警示箍 + 四角桁架肋
 *   + X 斜撑 + 双层连桥 + 塔顶信标帽 + 4 外张稳定缆）→ 中央核心井（收分 + 双舷窗带）
 *   → 缆束（6 周边缆 + 中央主缆，深色缆体 + 青蓝能量光丝包覆 + 4 警示环箍）
 *   → 顶端天枢双环站（过渡领 + 双结构环 + 青/金发光环 + 18 肋条 + 6 对接舱
 *   + 天线信标）
 * （12.7k verts / 21.0k tris，材质名 ELV_*，节点名 SM_SpaceElevator_*）
 *
 * 本组件做「电影级包装」：
 *   1. 归一化（底面落地 + 缩到游戏尺度，等高 14 单位槽位）
 *   2. 光效动画（能量光丝脉冲 / 信标闪烁 / 舷窗呼吸 / 警示条微光）
 *   3. 攀升舱双台往复巡航 + 环形平台脉冲光环 + 塔顶/天枢航灯
 * 材质逐实例克隆（不污染 GLTF 缓存），未完工态半透明 + 压发光。
 */

const GLB_URL = '/models/SM_SpaceElevator.glb'
/** 归一化目标高度（v2 Blender 重制高 10,812m，与旧程序化电梯 ~14.3 单位同槽位） */
const TARGET_HEIGHT = 14.0
/** 攀升舱巡航区间（归一化坐标，s=14/10812）：缆束 z4050→9700 → 5.24→12.56 */
const POD_Y0 = 5.4
const POD_Y1 = 12.3
/** 缆束半径（归一化坐标，随高度渐细：r420→300，发光套管外侧） */
const CABLE_R0 = 0.56
const CABLE_R1 = 0.4

/** 建造进度（与 Models.phaseInfo 同口径，本地实现避免循环依赖） */
function elevatorPhase(facility: Facility) {
  const def = BUILDING_MAP[facility.defId]
  const total = def.phases ?? 1
  const raw = facility.phase / total
  return {
    grow: Math.min(1, Math.max(0.08, raw)),
    done: facility.phase >= total,
  }
}

/** 按材质名收集可动画材质 */
interface ElevatorAnimMats {
  tether: THREE.MeshStandardMaterial[]
  beacon: THREE.MeshStandardMaterial[]
  windows: THREE.MeshStandardMaterial[]
  hazard: THREE.MeshStandardMaterial[]
  all: THREE.MeshStandardMaterial[]
}

/** 攀升舱（沿缆绳往复巡航，两端淡入淡出） */
function ClimberPod({ color, angle, phase }: { color: string; angle: number; phase: number }) {
  const ref = useRef<THREE.Group>(null)
  useFrame((s) => {
    if (!ref.current) return
    const t = ((s.clock.elapsedTime * 0.05 + phase) % 1 + 1) % 1
    const y = POD_Y0 + t * (POD_Y1 - POD_Y0)
    const r = CABLE_R0 + (CABLE_R1 - CABLE_R0) * ((y - POD_Y0) / (POD_Y1 - POD_Y0))
    ref.current.position.set(Math.cos(angle) * r, y, Math.sin(angle) * r)
    const fade = Math.min(1, Math.sin(t * Math.PI) * 3)
    ref.current.visible = fade > 0.02
    ref.current.scale.setScalar(0.85 + fade * 0.25)
  })
  return (
    <group ref={ref}>
      <mesh>
        <boxGeometry args={[0.16, 0.36, 0.16]} />
        <meshStandardMaterial
          color="#243243"
          metalness={0.7}
          roughness={0.4}
          emissive={new THREE.Color(color)}
          emissiveIntensity={0.6}
        />
      </mesh>
      <mesh position={[0, 0, 0.09]}>
        <boxGeometry args={[0.1, 0.18, 0.02]} />
        <meshBasicMaterial color="#bfefff" />
      </mesh>
    </group>
  )
}

function ElevatorGlb({ facility }: ModelProps) {
  const animRef = useRef<ElevatorAnimMats>({ tether: [], beacon: [], windows: [], hazard: [], all: [] })
  const { done } = elevatorPhase(facility)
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

    const anim: ElevatorAnimMats = { tether: [], beacon: [], windows: [], hazard: [], all: [] }
    cloned.traverse((o) => {
      const mesh = o as THREE.Mesh
      if (!mesh.isMesh) return
      mesh.castShadow = true
      mesh.receiveShadow = true
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
      const next = mats.map((m) => {
        const c = m.clone() as THREE.MeshStandardMaterial
        const n = c.name ?? ''
        if (n.includes('TetherGlow')) anim.tether.push(c)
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

  /** 电影级光效动画：能量光丝脉冲 + 信标闪烁 + 舷窗呼吸 + 警示条微光 */
  useFrame((state) => {
    const anim = animRef.current
    const t = state.clock.elapsedTime
    for (const m of anim.tether) m.emissiveIntensity = done ? 2.2 + Math.sin(t * 2.6) * 0.9 : 0.25
    for (const m of anim.beacon) m.emissiveIntensity = done ? 1.6 + 2.6 * (0.5 + 0.5 * Math.sin(t * 3.1)) : 0.25
    for (const m of anim.windows) m.emissiveIntensity = done ? 2.2 + Math.sin(t * 1.1) * 0.5 : 0.3
    for (const m of anim.hazard) m.emissiveIntensity = done ? 0.55 + Math.sin(t * 1.6) * 0.12 : 0.12
  })

  return <primitive object={model} />
}

/** GLB 加载中的占位（低多边形金字塔 + 缆绳剪影，避免闪空） */
function ElevatorPlaceholder() {
  return (
    <group>
      <mesh position={[0, 0.55, 0]}>
        <cylinderGeometry args={[0.5, 1.5, 1.1, 4]} />
        <meshStandardMaterial color="#5a6068" metalness={0.7} roughness={0.5} transparent opacity={0.5} />
      </mesh>
      <mesh position={[0, 7.6, 0]}>
        <cylinderGeometry args={[0.03, 0.05, 11, 5]} />
        <meshStandardMaterial color="#5a6068" metalness={0.7} roughness={0.5} transparent opacity={0.4} />
      </mesh>
    </group>
  )
}

/**
 * 成品包装层：GLB 本体 + 攀升舱双台巡航 + 锚固台脉冲光环 + 航灯。
 * 外层 scale=[1,grow,1] 保留建造期纵向生长动画；
 * 巡航区间与缆绳归一化几何对齐（POD_Y0/Y1、CABLE_R0/R1）。
 */
export default function ElevatorArk({ facility, color }: ModelProps) {
  const { grow, done } = elevatorPhase(facility)
  return (
    <group scale={[1, grow, 1]}>
      <Suspense fallback={<ElevatorPlaceholder />}>
        <ElevatorGlb facility={facility} color={color} />
      </Suspense>

      {/* 电影级包装（仅完工）：攀升舱 + 环形平台脉冲光环 + 塔顶/天枢航灯 */}
      {done && (
        <>
          <ClimberPod color={color} angle={Math.PI / 6} phase={0} />
          <ClimberPod color={color} angle={Math.PI / 6 + Math.PI} phase={0.5} />
          {/* 上层环形平台外缘脉冲光环（GLB 平台 z3320/r1450 → 4.30/1.88） */}
          <GlowRing radius={1.9} tube={0.035} color={color} y={4.32} opacity={0.55} />
          {/* 塔顶信标（塔柱 r1150→1.49，顶 4160→5.39，取两座对角塔位） */}
          <BlinkDot position={[1.49, 5.39, 0]} color="#ff6a1a" size={0.04} speed={1.8} />
          <BlinkDot position={[-1.49, 5.39, 0]} color="#ff6a1a" size={0.04} speed={1.8} />
          {/* 天枢环站航灯（外环四向，R1750→2.27） */}
          <BlinkDot position={[2.27, 13.14, 0]} color="#ff3b30" size={0.05} speed={2.0} />
          <BlinkDot position={[-2.27, 13.14, 0]} color="#ff3b30" size={0.05} speed={2.0} />
          <BlinkDot position={[0, 13.14, 2.27]} color="#ff6a1a" size={0.045} speed={1.6} />
          <BlinkDot position={[0, 13.14, -2.27]} color="#ff6a1a" size={0.045} speed={1.6} />
        </>
      )}
    </group>
  )
}

