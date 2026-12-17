import * as THREE from 'three'
import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { choreo } from './ignitionChoreo'
import { radialGlowTexture } from './earth/glowTexture'

/** 复用临时向量：远景淡入淡出计算零分配 */
const TMP_WORLD = new THREE.Vector3()
const TMP_RADIAL = new THREE.Vector3()
const TMP_VIEW = new THREE.Vector3()
const TMP_QUAT = new THREE.Quaternion()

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
  const standbyRef = useRef<THREE.SpriteMaterial>(null)
  const kRef = useRef(lit ? 1 : 0)
  const glow = radialGlowTexture()

  useFrame((_, delta) => {
    let boost = 1
    if (role === 'hero') boost = choreo.heroBoost
    else if (role.startsWith('wave')) boost = choreo.waveBoost[Number(role.slice(4))] ?? 1
    const target = lit ? boost : 0
    kRef.current += (target - kRef.current) * Math.min(1, delta * 3.2)
    const k = kRef.current
    const kc = Math.min(k, 1) // 不透明度不超 1
    // 未点火时保留冷白待命喷口辉光：旧版只剩一坨黑色金属，白天正射地球上
    // 读成「地球表面的黑点」；现在始终是一粒冰蓝灯芯，点火后再叠等离子短芒。
    if (glowRef.current) glowRef.current.opacity = 0.34 + 0.18 * Math.max(kc, 0)
    if (haloRef.current) haloRef.current.opacity = 0.26 * kc
    if (coreRef.current) coreRef.current.opacity = 0.62 * kc
    if (standbyRef.current) standbyRef.current.opacity = 0.24 + 0.26 * kc
    // 光柱随增益过冲拉伸（0→全高暴涨 → 过冲 1.3 → 回落）
    if (beamRef.current) beamRef.current.scale.y = 0.12 + 0.88 * Math.min(k, 1.35)
  })

  return (
    <group rotation={[0, rotY, 0]}>
      {/* 喷口基座：缩小到半径 0.055/0.085，材质改成自发光冷白钢，
          白天在云层/大陆上只留一粒亮芯，不再出现黑色实心圆斑。 */}
      <mesh position={[0, 0.035, 0]}>
        <cylinderGeometry args={[0.055, 0.085, 0.06, 8]} />
        <meshStandardMaterial color="#c9e2f0" metalness={0.35} roughness={0.35} emissive="#8fd0f0" emissiveIntensity={0.85} />
      </mesh>
      {/* 待命辉光：柔边径向 Sprite，白天也保有冰蓝光点，夜间与点火环叠成灯芯 */}
      <sprite position={[0, 0.09, 0]} scale={[0.4, 0.4, 1]} raycast={() => null}>
        <spriteMaterial
          ref={standbyRef}
          map={glow}
          color={color}
          transparent
          opacity={0.24}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </sprite>
      {/* 点火辉光圈：极细冷光圈 */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.075, 0]}>
        <ringGeometry args={[0.052, 0.07, 20]} />
        <meshBasicMaterial ref={glowRef} color={color} transparent opacity={0.34} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
      {/* 细长等离子光柱（外柔晕 + 内亮芯）：俯瞰视角读作细小光点 + 短芒 */}
      <group ref={beamRef} position={[0, 0.08, 0]}>
        <mesh position={[0, 0.85, 0]}>
          <cylinderGeometry args={[0.024, 0.045, 1.7, 10, 1, true]} />
          <meshBasicMaterial ref={haloRef} color={color} transparent opacity={lit ? 0.26 : 0} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} />
        </mesh>
        <mesh position={[0, 0.85, 0]}>
          <cylinderGeometry args={[0.007, 0.016, 1.7, 8, 1, true]} />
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
  const rootRef = useRef<THREE.Group>(null)
  const cableRef = useRef<THREE.MeshBasicMaterial>(null)
  const cableHaloRef = useRef<THREE.MeshBasicMaterial>(null)
  const ringRef = useRef<THREE.MeshBasicMaterial>(null)
  const headRef = useRef<THREE.MeshBasicMaterial>(null)

  /*
   * 缆绳朝向淡出：相机几乎正对锚点（视线 ∥ 径向）时，5.5 长的缆索被完全
   * 透视压缩成地球正面一根突兀的「白斜杠」；只有在地球边缘（视线 ⊥ 径向）
   * 时才保留完整剪影。按 |viewDir·radial| 平滑压掉正面缆索，保留锚点与环站光点。
   */
  useFrame((state) => {
    const g = rootRef.current
    if (!g) return
    g.getWorldPosition(TMP_WORLD)
    g.getWorldQuaternion(TMP_QUAT)
    TMP_RADIAL.set(0, 1, 0).applyQuaternion(TMP_QUAT).normalize()
    TMP_VIEW.copy(state.camera.position).sub(TMP_WORLD).normalize()
    const facing = Math.abs(TMP_VIEW.dot(TMP_RADIAL))
    const t = Math.min(1, Math.max(0, (facing - 0.3) / 0.5))
    const faceFade = 1 - t * t * (3 - 2 * t) // 1=边缘完整，0=正面收掉
    if (cableRef.current) cableRef.current.opacity = 0.6 * (0.08 + 0.92 * faceFade)
    if (cableHaloRef.current) cableHaloRef.current.opacity = 0.12 * (0.06 + 0.94 * faceFade)
    if (ringRef.current) ringRef.current.opacity = 0.25 + 0.65 * faceFade
    if (headRef.current) headRef.current.opacity = 0.35 + 0.65 * faceFade
  })

  return (
    <group ref={rootRef}>
      {/* 赤道锚点：方形底座 + 小金字塔（改冷白自发光钢，白昼不读成黑块） */}
      <mesh position={[0, 0.07, 0]} rotation={[0, Math.PI / 4, 0]}>
        <boxGeometry args={[0.34, 0.12, 0.34]} />
        <meshStandardMaterial color="#a9c6d8" metalness={0.45} roughness={0.4} emissive="#7fc4e4" emissiveIntensity={0.45} />
      </mesh>
      <mesh position={[0, 0.24, 0]}>
        <coneGeometry args={[0.16, 0.28, 4]} />
        <meshStandardMaterial color="#bcd8e6" metalness={0.4} roughness={0.38} emissive={new THREE.Color(color)} emissiveIntensity={0.55} />
      </mesh>
      {/* 锚点辉光环 */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.05, 0]}>
        <ringGeometry args={[0.24, 0.29, 24]} />
        <meshBasicMaterial ref={ringRef} color={color} transparent opacity={0.35} blending={THREE.AdditiveBlending} side={THREE.DoubleSide} depthWrite={false} />
      </mesh>
      {/* 缆绳：实体细线 + 极淡光晕（正面视角自动收掉，边缘保留完整径向细线） */}
      <mesh position={[0, cableY, 0]}>
        <cylinderGeometry args={[0.01, 0.01, cableH, 6]} />
        <meshBasicMaterial ref={cableRef} color="#bfefff" transparent opacity={0.6} depthWrite={false} />
      </mesh>
      <mesh position={[0, cableY, 0]}>
        <cylinderGeometry args={[0.026, 0.026, cableH, 6, 1, true]} />
        <meshBasicMaterial ref={cableHaloRef} color={color} transparent opacity={0.12} blending={THREE.AdditiveBlending} side={THREE.DoubleSide} depthWrite={false} />
      </mesh>
      {/* 顶端天枢环站 */}
      <group position={[0, cableH + 0.55, 0]}>
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.28, 0.035, 8, 32]} />
          <meshBasicMaterial ref={headRef} color={color} transparent opacity={0.9} blending={THREE.AdditiveBlending} depthWrite={false} />
        </mesh>
        <mesh>
          <sphereGeometry args={[0.08, 12, 12]} />
          <meshBasicMaterial color="#ffd9a0" />
        </mesh>
      </group>
    </group>
  )
}

/**
 * 远景转向发动机：低矮圆盘 + 一截切向短喷流。
 */
export function DistantSteering({ rotY = 0, color = '#80c8ff', active = false }: { rotY?: number; color?: string; active?: boolean }) {
  const jetRef = useRef<THREE.MeshBasicMaterial>(null)
  const haloRef = useRef<THREE.MeshBasicMaterial>(null)
  const kRef = useRef(active ? 1 : 0)
  const glow = radialGlowTexture()

  useFrame((_, delta) => {
    const target = active ? 1 : 0
    kRef.current += (target - kRef.current) * Math.min(1, delta * 2.2)
    const k = Math.min(1, kRef.current)
    // 未点火时切向喷流完全收掉：过去 0.62 长的常驻白喷流在正射地球上读成
    // 一根根「白色斜杠」；改为停转/万机点火后才喷出的切向短芒。
    if (jetRef.current) jetRef.current.opacity = 0.42 * k
    if (haloRef.current) haloRef.current.opacity = 0.2 + 0.3 * k
  })

  return (
    <group rotation={[0, rotY, 0]}>
      <mesh position={[0, 0.03, 0]}>
        <cylinderGeometry args={[0.07, 0.1, 0.055, 10]} />
        <meshStandardMaterial color="#c9e2f0" metalness={0.35} roughness={0.35} emissive="#8fd0f0" emissiveIntensity={0.8} />
      </mesh>
      {/* 待命冷光点：与行星发动机同一套冰蓝灯芯语言 */}
      <sprite position={[0, 0.07, 0]} scale={[0.34, 0.34, 1]} raycast={() => null}>
        <spriteMaterial
          ref={haloRef}
          map={glow}
          color={color}
          transparent
          opacity={0.2}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </sprite>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.065, 0]}>
        <ringGeometry args={[0.05, 0.067, 20]} />
        <meshBasicMaterial color={color} transparent opacity={0.3} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
      {/* 切向短喷流（沿局部 -X）：仅停转/启航阶段可见 */}
      <mesh position={[-0.34, 0.09, 0]} rotation={[0, 0, -Math.PI / 2]}>
        <cylinderGeometry args={[0.01, 0.028, 0.56, 8, 1, true]} />
        <meshBasicMaterial ref={jetRef} color="#bfefff" transparent opacity={active ? 0.42 : 0} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
    </group>
  )
}
