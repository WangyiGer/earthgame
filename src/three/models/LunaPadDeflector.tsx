/**
 * LunaPadDeflector —— 月面发射台中央楔形挡焰偏转器 + 导流槽
 * =================================================================
 * 原文件丢失。LunarRocket 在台面中心直接挂它（局部坐标、不抬高台面），
 * 原注释：P1-4 导流槽 + 中央楔形挡焰偏转器。
 *
 * 结构：中央三棱楔（把尾焰劈向两侧）→ 两侧导流槽（深色内壁）→
 * 槽口橙警示边。全部贴地，顶面低于台面 0.02，不挡火箭喷口。
 *
 * 阶段 BU：纯静态 11 mesh / 11 材质 → 按材质分桶合并 5 mesh：
 *   楔体 1 · 水冷筋 ×3→1 · 两侧槽壁 ×2→1 · 橙警示边 ×4→1 · 槽底烧蚀面 1
 * 合并几何模块级缓存（确定性常量，全场唯一实例但重挂不重建）。
 */
import * as THREE from 'three'
import { mergedBoxes, mergedRods, type BoxSpec } from './Greebles'

const STEEL = '#4a555f'
const DARK = '#222b33'
const ORANGE = '#d9622c'

let geos: { tubes: THREE.BufferGeometry; slots: THREE.BufferGeometry; strips: THREE.BufferGeometry } | null = null

function getGeos() {
  if (geos) return geos
  // 楔面水冷筋：三条沿 X 的细管
  const tubes = mergedRods([-0.4, 0, 0.4].map((z) => ({ from: [-0.55, 0.3, z] as [number, number, number], to: [0.55, 0.3, z] as [number, number, number], radius: 0.03 })))
  // 两侧导流槽内壁
  const slotSpecs: BoxSpec[] = [-1, 1].map((s) => ({ p: [s * 1.55, 0.04, 0] as [number, number, number], s: [1.9, 0.16, 1.7] as [number, number, number] }))
  const slots = mergedBoxes(slotSpecs)
  // 槽口橙警示边（每侧前后各一条）
  const stripSpecs: BoxSpec[] = []
  for (const s of [-1, 1]) {
    for (const z of [-0.86, 0.86]) {
      stripSpecs.push({ p: [s * 1.55, 0.04 + 0.09, z], s: [1.94, 0.05, 0.08] })
    }
  }
  const strips = mergedBoxes(stripSpecs)
  geos = { tubes, slots, strips }
  return geos
}

export default function LunaPadDeflector() {
  const g = getGeos()
  return (
    <group name="luna-pad-deflector">
      {/* 中央楔：三棱柱，沿 X 轴躺倒，尖端朝上 */}
      <mesh position={[0, 0.16, 0]} rotation={[Math.PI / 2, 0, Math.PI / 6]} castShadow raycast={() => null}>
        <cylinderGeometry args={[0.62, 0.62, 1.5, 3]} />
        <meshStandardMaterial color={STEEL} roughness={0.55} metalness={0.6} />
      </mesh>
      {/* 楔面水冷筋：三条细管（合并 1 mesh） */}
      <mesh geometry={g.tubes} raycast={() => null}>
        <meshStandardMaterial color={DARK} roughness={0.5} metalness={0.65} />
      </mesh>

      {/* 两侧导流槽内壁（合并 1 mesh） */}
      <mesh geometry={g.slots} raycast={() => null} receiveShadow>
        <meshStandardMaterial color={DARK} roughness={0.88} metalness={0.12} />
      </mesh>
      {/* 槽口一圈橙边（合并 1 mesh） */}
      <mesh geometry={g.strips} raycast={() => null}>
        <meshStandardMaterial color={ORANGE} roughness={0.6} metalness={0.3} />
      </mesh>

      {/* 槽底积水/烧蚀痕迹：一块低反照平面，让槽"有深度" */}
      <mesh position={[0, 0.005, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
        <planeGeometry args={[4.6, 1.5]} />
        <meshStandardMaterial color="#151a1f" roughness={0.95} metalness={0} />
      </mesh>
    </group>
  )
}