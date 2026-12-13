/**
 * LunaPadDeflector —— 月面发射台中央楔形挡焰偏转器 + 导流槽
 * =================================================================
 * 原文件丢失。LunarRocket 在台面中心直接挂它（局部坐标、不抬高台面），
 * 原注释：P1-4 导流槽 + 中央楔形挡焰偏转器。
 *
 * 结构：中央三棱楔（把尾焰劈向两侧）→ 两侧导流槽（深色内壁）→
 * 槽口橙警示边。全部贴地，顶面低于台面 0.02，不挡火箭喷口。
 */

const STEEL = '#4a555f'
const DARK = '#222b33'
const ORANGE = '#d9622c'

export default function LunaPadDeflector() {
  return (
    <group name="luna-pad-deflector">
      {/* 中央楔：三棱柱，沿 X 轴躺倒，尖端朝上 */}
      <mesh position={[0, 0.16, 0]} rotation={[Math.PI / 2, 0, Math.PI / 6]} castShadow raycast={() => null}>
        <cylinderGeometry args={[0.62, 0.62, 1.5, 3]} />
        <meshStandardMaterial color={STEEL} roughness={0.55} metalness={0.6} />
      </mesh>
      {/* 楔面水冷筋：三条细管 */}
      {[-0.4, 0, 0.4].map((z) => (
        <mesh key={z} position={[0, 0.3, z]} rotation={[0, 0, Math.PI / 2]} raycast={() => null}>
          <cylinderGeometry args={[0.03, 0.03, 1.1, 6]} />
          <meshStandardMaterial color={DARK} roughness={0.5} metalness={0.65} />
        </mesh>
      ))}

      {/* 两侧导流槽：内壁深色，槽口一圈橙边 */}
      {[-1, 1].map((s) => (
        <group key={s} position={[s * 1.55, 0.04, 0]}>
          <mesh raycast={() => null} receiveShadow>
            <boxGeometry args={[1.9, 0.16, 1.7]} />
            <meshStandardMaterial color={DARK} roughness={0.88} metalness={0.12} />
          </mesh>
          <mesh position={[0, 0.09, 0.86]} raycast={() => null}>
            <boxGeometry args={[1.94, 0.05, 0.08]} />
            <meshStandardMaterial color={ORANGE} roughness={0.6} metalness={0.3} />
          </mesh>
          <mesh position={[0, 0.09, -0.86]} raycast={() => null}>
            <boxGeometry args={[1.94, 0.05, 0.08]} />
            <meshStandardMaterial color={ORANGE} roughness={0.6} metalness={0.3} />
          </mesh>
        </group>
      ))}

      {/* 槽底积水/烧蚀痕迹：一块低反照平面，让槽"有深度" */}
      <mesh position={[0, 0.005, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
        <planeGeometry args={[4.6, 1.5]} />
        <meshStandardMaterial color="#151a1f" roughness={0.95} metalness={0} />
      </mesh>
    </group>
  )
}
