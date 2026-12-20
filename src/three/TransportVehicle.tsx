import { useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { surface } from './materials/palette'
import DustTrail from './luna/DustTrail'
import { mergedBoxes, type BoxSpec } from './models/Greebles'
import { heightAt } from './terrainMath'

interface Props {
  /** 巡航圆半径（无 path 时生效） */
  radius?: number
  /** 角速度（无 path 时生效） */
  speed?: number
  scale?: number
  color?: string
  /** 起始相位（无 path 时 = 角度；path 模式下 = 弧长占比 phase/2π 的初始偏移） */
  phase?: number
  /**
   * AZ 总平面：闭环路径（世界坐标 [x,z] 折线，末点自动连回起点）。
   * 给出后沿路径按 `pathSpeed`（m/s）匀速巡航（环道含绕行段，弧长不均匀 → 必须按弧长参数化），
   * 忽略 radius/speed。数组引用须稳定（模块常量或 useMemo）。
   */
  path?: [number, number][]
  /** 路径巡航速度（m/s，默认 3.6） */
  pathSpeed?: number
}

/* ---------------- 母版静态几何（模块级共享：同材质合并成单 draw call） ---------------- */

/** 4 轴 × 2 侧 = 8 轮 */
const AXLES = [-1.12, -0.42, 0.34, 1.14]
const WHEEL_Z = [-0.65, 0.65]
const WHEEL_R = 0.34
const WHEEL_Y = WHEEL_R
const WHEEL_SPECS: [number, number][] = AXLES.flatMap((x) => WHEEL_Z.map((z) => [x, z] as [number, number]))

const DARK_SPECS: BoxSpec[] = [
  // 大梁 + 底部裙边
  { p: [0, 0.5, 0], s: [3.06, 0.16, 1.16] },
  { p: [0, 0.34, -0.44], s: [2.78, 0.12, 0.14] },
  { p: [0, 0.34, 0.44], s: [2.78, 0.12, 0.14] },
  // 货柜主体（-X 为车尾）
  { p: [-0.35, 1.28, 0], s: [1.92, 1.06, 1.26] },
  // 驾驶舱顶檐 / 遮阳板
  { p: [1.56, 1.72, 0], s: [0.22, 0.05, 1.08] },
  // 尾部工具箱
  { p: [-1.45, 0.68, 0.34], s: [0.26, 0.28, 0.34] },
  { p: [-1.45, 0.68, -0.34], s: [0.26, 0.28, 0.34] },
]

const STEEL_SPECS: BoxSpec[] = [
  // 前后保险杠 + 侧踏板
  { p: [1.64, 0.5, 0], s: [0.18, 0.34, 1.3] },
  { p: [-1.62, 0.5, 0], s: [0.16, 0.3, 1.3] },
  { p: [0.9, 0.42, 0.7], s: [0.5, 0.06, 0.16] },
  { p: [0.9, 0.42, -0.7], s: [0.5, 0.06, 0.16] },
  // 货柜底架 / 顶盖 / 加强筋
  { p: [-0.35, 0.68, 0], s: [2.02, 0.18, 1.04] },
  { p: [-0.35, 1.84, 0], s: [1.98, 0.08, 1.32] },
  ...[-1.22, -0.86, -0.5, -0.14, 0.22, 0.58].flatMap((x) => [
    { p: [x, 1.28, 0.645] as [number, number, number], s: [0.07, 1.02, 0.04] as [number, number, number] },
    { p: [x, 1.28, -0.645] as [number, number, number], s: [0.07, 1.02, 0.04] as [number, number, number] },
  ]),
  // 货柜尾门 + 门闩
  { p: [-1.325, 1.28, 0], s: [0.05, 0.94, 1.1] },
  { p: [-1.355, 1.28, -0.26], s: [0.03, 0.86, 0.04] },
  { p: [-1.355, 1.28, 0.26], s: [0.03, 0.86, 0.04] },
  // 车顶行李架横梁
  { p: [-0.92, 1.9, 0.48], s: [0.05, 0.05, 0.32] },
  { p: [-0.92, 1.9, -0.48], s: [0.05, 0.05, 0.32] },
  { p: [-0.18, 1.9, 0.48], s: [0.05, 0.05, 0.32] },
  { p: [-0.18, 1.9, -0.48], s: [0.05, 0.05, 0.32] },
  { p: [-0.55, 1.9, 0.48], s: [0.9, 0.05, 0.05] },
  { p: [-0.55, 1.9, -0.48], s: [0.9, 0.05, 0.05] },
  // 车顶设备箱
  { p: [-0.9, 2.04, 0.28], s: [0.5, 0.26, 0.4] },
  { p: [-0.18, 2.02, -0.28], s: [0.68, 0.24, 0.36] },
  // 天线桅杆
  { p: [-1.02, 2.24, -0.42], s: [0.03, 0.62, 0.03] },
  // 驾驶舱下车体 / 上车体 / 格栅
  { p: [1.3, 1.0, 0], s: [0.84, 0.7, 1.12] },
  { p: [1.24, 1.52, 0], s: [0.68, 0.36, 1.02] },
  { p: [1.735, 0.98, 0], s: [0.04, 0.3, 0.68] },
  // 排气管（驾驶舱后侧两根）
  { p: [0.88, 1.62, 0.4], s: [0.08, 0.74, 0.08] },
  { p: [0.88, 1.62, -0.4], s: [0.08, 0.74, 0.08] },
  { p: [0.88, 2.0, 0.4], s: [0.12, 0.06, 0.12] },
  { p: [0.88, 2.0, -0.4], s: [0.12, 0.06, 0.12] },
  // 轮眉（4 轴 × 2 侧）
  ...AXLES.flatMap((x) => [
    { p: [x, 0.66, 0.68] as [number, number, number], s: [0.78, 0.09, 0.18] as [number, number, number] },
    { p: [x, 0.66, -0.68] as [number, number, number], s: [0.78, 0.09, 0.18] as [number, number, number] },
  ]),
  // 侧置燃油罐
  { p: [0.36, 0.66, 0.72], s: [0.62, 0.2, 0.2] },
  { p: [0.36, 0.66, -0.72], s: [0.62, 0.2, 0.2] },
]

const WARN_SPECS: BoxSpec[] = [
  // 前后保险杠警示条
  { p: [1.735, 0.48, 0], s: [0.035, 0.1, 1.2] },
  { p: [-1.705, 0.48, 0], s: [0.03, 0.09, 1.18] },
  // 货柜两侧橙色工程警示块
  ...[-1.08, 0.36].flatMap((x) => [
    { p: [x, 1.04, 0.665] as [number, number, number], s: [0.26, 0.14, 0.025] as [number, number, number] },
    { p: [x, 1.04, -0.665] as [number, number, number], s: [0.26, 0.14, 0.025] as [number, number, number] },
  ]),
  // 车顶警示灯条 + 排气管警示环
  { p: [1.2, 1.8, 0], s: [0.14, 0.06, 0.52] },
  { p: [0.88, 1.4, 0.4], s: [0.11, 0.08, 0.11] },
  { p: [0.88, 1.4, -0.4], s: [0.11, 0.08, 0.11] },
]

const SNOW_SPECS: BoxSpec[] = [
  // 车顶设备箱积雪
  { p: [-0.9, 2.19, 0.28], s: [0.52, 0.06, 0.42] },
  { p: [-0.18, 2.16, -0.28], s: [0.7, 0.06, 0.38] },
  // 货柜顶沿残雪
  { p: [-0.55, 1.9, 0.52], s: [1.5, 0.05, 0.18] },
  { p: [-0.55, 1.9, -0.52], s: [1.5, 0.05, 0.18] },
  // 驾驶舱顶残雪
  { p: [1.08, 1.74, 0], s: [0.34, 0.045, 0.78] },
]

const GLASS_SPECS: BoxSpec[] = [
  // 前挡风玻璃（前倾）
  { p: [1.6, 1.5, 0], s: [0.05, 0.36, 0.88], r: [0, 0, -0.2] },
  // 侧窗
  { p: [1.3, 1.5, 0.525], s: [0.44, 0.24, 0.03] },
  { p: [1.3, 1.5, -0.525], s: [0.44, 0.24, 0.03] },
]

const GEO_DARK = mergedBoxes(DARK_SPECS)
const GEO_STEEL = mergedBoxes(STEEL_SPECS)
const GEO_WARN = mergedBoxes(WARN_SPECS)
const GEO_SNOW = mergedBoxes(SNOW_SPECS)
const GEO_GLASS = mergedBoxes(GLASS_SPECS)

/** 轮组几何：圆柱轴预旋转到 Z 轴，实例矩阵只需绕 Z 轴滚动 */
const TIRE_GEO = new THREE.CylinderGeometry(WHEEL_R, WHEEL_R, 0.26, 16).rotateX(Math.PI / 2)
const RIM_GEO = new THREE.CylinderGeometry(0.18, 0.18, 0.272, 12).rotateX(Math.PI / 2)
const HUB_GEO = new THREE.CylinderGeometry(0.065, 0.065, 0.288, 8).rotateX(Math.PI / 2)

const HEAD_SPECS: BoxSpec[] = [
  { p: [1.757, 1.0, 0.38], s: [0.025, 0.14, 0.16] },
  { p: [1.757, 1.0, -0.38], s: [0.025, 0.14, 0.16] },
]
const TAIL_SPECS: BoxSpec[] = [
  { p: [-1.65, 0.88, 0.44], s: [0.025, 0.1, 0.14] },
  { p: [-1.65, 0.88, -0.44], s: [0.025, 0.1, 0.14] },
]
const GEO_HEAD = mergedBoxes(HEAD_SPECS)
const GEO_TAIL = mergedBoxes(TAIL_SPECS)

/**
 * UEG 重型运载车母版（移动单位，非 facility）：
 * 多轴巨型车头（4 轴 8 轮）+ 货柜加强筋/尾门 + 车顶设备箱与残雪 + 橙色工程警示条 +
 * 头灯/尾灯 + 车顶灯条。静态件按材质合并几何；轮组用 InstancedMesh 并随行驶滚动。
 * useFrame 沿圆路径巡航（地表/月表），车头始终朝前进方向。参考《流浪地球》运载车。
 */
export default function TransportVehicle({
  radius = 4,
  speed = 0.3,
  scale = 0.6,
  color = '#ffd9a0',
  phase = 0,
  path,
  pathSpeed = 3.6,
}: Props) {
  const ref = useRef<THREE.Group>(null)
  const tireRef = useRef<THREE.InstancedMesh>(null)
  const rimRef = useRef<THREE.InstancedMesh>(null)
  const hubRef = useRef<THREE.InstancedMesh>(null)
  const dummy = useMemo(() => new THREE.Object3D(), [])

  /** 闭环路径累计弧长表（cum[i] = 第 i 个顶点处的累计里程；cum[n] = 总长） */
  const track = useMemo(() => {
    if (!path || path.length < 2) return null
    const cum: number[] = [0]
    for (let i = 0; i < path.length; i++) {
      const a = path[i]
      const b = path[(i + 1) % path.length]
      cum.push(cum[i] + Math.hypot(b[0] - a[0], b[1] - a[1]))
    }
    return { cum, total: cum[path.length] }
  }, [path])

  /** 初始化轮组矩阵，避免首帧前轮子堆在原点 */
  useLayoutEffect(() => {
    WHEEL_SPECS.forEach(([x, z], i) => {
      dummy.position.set(x, WHEEL_Y, z)
      dummy.rotation.set(0, 0, 0)
      dummy.updateMatrix()
      tireRef.current?.setMatrixAt(i, dummy.matrix)
      rimRef.current?.setMatrixAt(i, dummy.matrix)
      hubRef.current?.setMatrixAt(i, dummy.matrix)
    })
    if (tireRef.current) tireRef.current.instanceMatrix.needsUpdate = true
    if (rimRef.current) rimRef.current.instanceMatrix.needsUpdate = true
    if (hubRef.current) hubRef.current.instanceMatrix.needsUpdate = true
  }, [dummy])

  useFrame((state) => {
    if (!ref.current) return
    const elapsed = state.clock.elapsedTime
    let x: number
    let z: number
    let heading: number
    let travel: number
    if (track && path) {
      // 路径模式（AZ 环道）：按弧长匀速——绕行段是折线，等角速度会让车在直段忽快忽慢
      const total = track.total || 1
      const dist = (((elapsed * pathSpeed + (phase / (Math.PI * 2)) * total) % total) + total) % total
      let i = 0
      while (i < path.length - 1 && track.cum[i + 1] <= dist) i++
      const a = path[i]
      const b = path[(i + 1) % path.length]
      const seg = track.cum[i + 1] - track.cum[i] || 1
      const lt = (dist - track.cum[i]) / seg
      x = a[0] + (b[0] - a[0]) * lt
      z = a[1] + (b[1] - a[1]) * lt
      // 车头 +X 指向行驶方向 (dx,dz)：Y 轴旋转 θ 后 +X → (cosθ, -sinθ) ⇒ θ = atan2(-dz, dx)
      heading = Math.atan2(-(b[1] - a[1]), b[0] - a[0])
      travel = elapsed * pathSpeed
    } else {
      const t = elapsed * speed + phase
      x = Math.cos(t) * radius
      z = Math.sin(t) * radius
      heading = Math.atan2(-Math.cos(t), -Math.sin(t))
      travel = elapsed * speed * radius
    }
    ref.current.position.set(x, heightAt(x, z), z)
    ref.current.rotation.y = heading

    // 轮组滚动：行驶里程 / 轮半径（视觉上轮毂转动即可）
    const spin = -travel / WHEEL_R
    WHEEL_SPECS.forEach(([x, z], i) => {
      dummy.position.set(x, WHEEL_Y, z)
      dummy.rotation.set(0, 0, spin)
      dummy.updateMatrix()
      tireRef.current?.setMatrixAt(i, dummy.matrix)
      rimRef.current?.setMatrixAt(i, dummy.matrix)
      hubRef.current?.setMatrixAt(i, dummy.matrix)
    })
    if (tireRef.current) tireRef.current.instanceMatrix.needsUpdate = true
    if (rimRef.current) rimRef.current.instanceMatrix.needsUpdate = true
    if (hubRef.current) hubRef.current.instanceMatrix.needsUpdate = true
  })

  return (
    <group ref={ref} scale={scale}>
      {/* 深色结构 / 货柜主体 */}
      <mesh geometry={GEO_DARK} castShadow receiveShadow>
        <meshStandardMaterial {...surface('paintDark')} flatShading />
      </mesh>
      {/* 钢构件：保险杠 / 加强筋 / 驾驶舱 / 设备箱 / 轮眉 */}
      <mesh geometry={GEO_STEEL} castShadow receiveShadow>
        <meshStandardMaterial {...surface('steelMid')} />
      </mesh>
      {/* 橙色工程警示条 */}
      <mesh geometry={GEO_WARN}>
        <meshStandardMaterial color="#ff6a1a" emissive="#ff5a10" emissiveIntensity={0.55} roughness={0.5} metalness={0.35} />
      </mesh>
      {/* 车顶与顶沿积雪 */}
      <mesh geometry={GEO_SNOW}>
        <meshStandardMaterial color="#dfeaf4" roughness={0.92} metalness={0.02} />
      </mesh>
      {/* 车窗玻璃 */}
      <mesh geometry={GEO_GLASS}>
        <meshStandardMaterial color="#16344a" roughness={0.16} metalness={0.55} emissive="#0a2233" emissiveIntensity={0.4} />
      </mesh>
      {/* 头灯 / 尾灯 */}
      <mesh geometry={GEO_HEAD}>
        <meshBasicMaterial color={color} />
      </mesh>
      <mesh geometry={GEO_TAIL}>
        <meshBasicMaterial color="#ff3b30" />
      </mesh>
      {/* 车顶红色航灯 */}
      <mesh position={[-1.02, 2.58, -0.42]}>
        <boxGeometry args={[0.05, 0.05, 0.05]} />
        <meshBasicMaterial color="#ff4a3a" />
      </mesh>

      {/* 8 轮：轮胎 + 金属轮毂 + 橙色轮心（InstancedMesh，3 draw calls） */}
      <instancedMesh ref={tireRef} args={[TIRE_GEO, undefined, WHEEL_SPECS.length]} castShadow raycast={() => null}>
        <meshStandardMaterial {...surface('rubber')} />
      </instancedMesh>
      <instancedMesh ref={rimRef} args={[RIM_GEO, undefined, WHEEL_SPECS.length]} raycast={() => null}>
        <meshStandardMaterial {...surface('metal')} />
      </instancedMesh>
      <instancedMesh ref={hubRef} args={[HUB_GEO, undefined, WHEEL_SPECS.length]} raycast={() => null}>
        <meshStandardMaterial color="#ff7a22" emissive="#ff5a10" emissiveIntensity={0.3} roughness={0.5} metalness={0.4} />
      </instancedMesh>

      {/* G13 运输车扬尘：车尾（-X）低速尾迹，随车速变透明，远距隐藏 */}
      <DustTrail anchor={[-1.72, 0.22, 0]} drift={[-1, 0, 0]} label="transport-dust" />
    </group>
  )
}