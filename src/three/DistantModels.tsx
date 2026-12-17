import * as THREE from 'three'
import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { choreo } from './ignitionChoreo'

/**
 * 远景发动机 / 转向机（太空俯瞰专用）：
 * 只保留"金属喷口 + 点火辉光圈 + 一截短光柱"，完整巨塔（七腿、Lathe 塔体、
 * 16 高冲天光柱）只在模型展示间 / 近景出现。地表全球布点、以及玩家设施在
 * 俯瞰视角下都复用它，确保任何角度都只在地表形成短芒，不会横切构图。
 *
 * lit=false → 未点火：只留金属喷口，光柱/辉光圈平滑熄灭（供 thrust 递增点亮）。
 * role：'hero'=首座点火（choreo.heroBoost 过冲）/ 'waveN'=万机点火第 N 波 / 'normal'。
 */
export function DistantEngine({ rotY = 0, color = '#80c8ff', lit = true, role = 'normal' }: { rotY?: number; color?: string; lit?: boolean; role?: 'normal' | 'hero' | 'wave0' | 'wave1' | 'wave2' }) {
  const glowRef = useRef<THREE.MeshBasicMaterial>(null)
  const haloRef = useRef<THREE.MeshBasicMaterial>(null)
  const coreRef = useRef<THREE.MeshBasicMaterial>(null)
  const beamRef = useRef<THREE.Group>(null)
  const kRef = useRef(lit ? 1 : 0)

  useFrame((_, delta) => {
    let boost = 1
    if (role === 'hero') boost = choreo.heroBoost
    else if (role.startsWith('wave')) boost = choreo.waveBoost[Number(role.slice(4))] ?? 1
    const target = lit ? boost : 0
    kRef.current += (target - kRef.current) * Math.min(1, delta * 3.2)
    const k = kRef.current
    const kc = Math.min(k, 1) // 不透明度不超 1
    // 未点火时保留 20% 待命指示灯，避免俯瞰视角下只剩一坨黑色金属
    if (glowRef.current) glowRef.current.opacity = 0.16 * Math.max(kc, 0.2)
    if (haloRef.current) haloRef.current.opacity = 0.26 * kc
    if (coreRef.current) coreRef.current.opacity = 0.62 * kc
    // 光柱随增益过冲拉伸（0→全高暴涨 → 过冲 1.3 → 回落）
    if (beamRef.current) beamRef.current.scale.y = 0.12 + 0.88 * Math.min(k, 1.35)
  })

  return (
    <group rotation={[0, rotY, 0]}>
      {/* 喷口基座：冷灰蓝金属 + 微弱冷色自发光，远景里读作"冰原上的发动机基座"而非黑块 */}
      <mesh position={[0, 0.1, 0]}>
        <cylinderGeometry args={[0.2, 0.3, 0.14, 8]} />
        <meshStandardMaterial color="#7b93a6" metalness={0.65} roughness={0.38} emissive={new THREE.Color('#2c6f9e')} emissiveIntensity={0.22} />
      </mesh>
      {/* 点火辉光圈：压成一道极细冷光圈，避免俯瞰时读成「圆形图标」 */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.18, 0]}>
        <ringGeometry args={[0.2, 0.25, 20]} />
        <meshBasicMaterial ref={glowRef} color={color} transparent opacity={lit ? 0.16 : 0} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
      {/* 细长等离子光柱（外柔晕 + 内亮芯），电影里是细芒而非白色粗钉 */}
      <group ref={beamRef} position={[0, 0.18, 0]}>
        <mesh position={[0, 0.95, 0]}>
          <cylinderGeometry args={[0.055, 0.13, 1.9, 10, 1, true]} />
          <meshBasicMaterial ref={haloRef} color={color} transparent opacity={lit ? 0.26 : 0} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} />
        </mesh>
        <mesh position={[0, 0.95, 0]}>
          <cylinderGeometry args={[0.016, 0.04, 1.9, 8, 1, true]} />
          <meshBasicMaterial ref={coreRef} color="#dff2ff" transparent opacity={lit ? 0.62 : 0} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} />
        </mesh>
      </group>
    </group>
  )
}

/**
 * 远景太空电梯（俯瞰专用）：赤道锚点 + 一根极细的径向长缆绳 + 顶端天枢环。
 * 关键：缆绳要"细长"（不是粗金属塔），从赤道伸向太空，放在地球轮廓边缘时
 * 是一条优雅的径向细线，不会像粗模型那样在边缘糊成横切的金属塔。
 * 完整基站/桁架/多缆索见模型展示间的 SpaceElevator。
 */
export function DistantElevator({ color = '#7fe9ff' }: { color?: string }) {
  const cableH = 5.5
  const cableY = cableH / 2 + 0.45
  return (
    <group>
      {/* 赤道锚点：方形底座 + 小金字塔 */}
      <mesh position={[0, 0.1, 0]} rotation={[0, Math.PI / 4, 0]}>
        <boxGeometry args={[0.5, 0.18, 0.5]} />
        <meshStandardMaterial color="#2a3540" metalness={0.8} roughness={0.4} />
      </mesh>
      <mesh position={[0, 0.32, 0]}>
        <coneGeometry args={[0.22, 0.4, 4]} />
        <meshStandardMaterial color="#3a4a55" metalness={0.7} roughness={0.4} emissive={new THREE.Color(color)} emissiveIntensity={0.35} />
      </mesh>
      {/* 锚点辉光环 */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.06, 0]}>
        <ringGeometry args={[0.34, 0.4, 24]} />
        <meshBasicMaterial color={color} transparent opacity={0.35} blending={THREE.AdditiveBlending} side={THREE.DoubleSide} depthWrite={false} />
      </mesh>
      {/* 缆绳：实体细线 + 极淡光晕 */}
      <mesh position={[0, cableY, 0]}>
        <cylinderGeometry args={[0.012, 0.012, cableH, 6]} />
        <meshBasicMaterial color="#bfefff" transparent opacity={0.6} />
      </mesh>
      <mesh position={[0, cableY, 0]}>
        <cylinderGeometry args={[0.03, 0.03, cableH, 6, 1, true]} />
        <meshBasicMaterial color={color} transparent opacity={0.12} blending={THREE.AdditiveBlending} side={THREE.DoubleSide} depthWrite={false} />
      </mesh>
      {/* 顶端天枢环站 */}
      <group position={[0, cableH + 0.55, 0]}>
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.28, 0.035, 8, 32]} />
          <meshBasicMaterial color={color} transparent opacity={0.9} blending={THREE.AdditiveBlending} depthWrite={false} />
        </mesh>
        <mesh>
          <sphereGeometry args={[0.09, 12, 12]} />
          <meshBasicMaterial color="#ffd9a0" />
        </mesh>
      </group>
    </group>
  )
}

/**
 * 远景转向发动机：低矮圆盘 + 一截切向短喷流。
 */
export function DistantSteering({ rotY = 0, color = '#80c8ff' }: { rotY?: number; color?: string }) {
  return (
    <group rotation={[0, rotY, 0]}>
      <mesh position={[0, 0.08, 0]}>
        <cylinderGeometry args={[0.26, 0.32, 0.14, 10]} />
        <meshStandardMaterial color="#7b93a6" metalness={0.65} roughness={0.4} emissive={new THREE.Color('#2c6f9e')} emissiveIntensity={0.5} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.18, 0]}>
        <ringGeometry args={[0.22, 0.27, 20]} />
        <meshBasicMaterial color={color} transparent opacity={0.14} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
      {/* 切向短喷流（沿局部 -X）：细长柔晕而非粗白钉 */}
      <mesh position={[-0.72, 0.26, 0]} rotation={[0, 0, -Math.PI / 2]}>
        <cylinderGeometry args={[0.03, 0.09, 1.1, 8, 1, true]} />
        <meshBasicMaterial color="#bfefff" transparent opacity={0.34} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
    </group>
  )
}
