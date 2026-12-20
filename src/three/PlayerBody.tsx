/**
 * PlayerBody —— 第一人称"自己的身体"（低头能看到腿/手）
 * =================================================================
 * 原文件丢失。SceneCanvas 在 playerMode 时挂载它；注释写明"改成进局即挂载
 * （隐藏态 useFrame 首行就 return），让 PlayerBody 在空闲期预热"。
 *
 * 本版按这个契约重建：跟随相机、按区域眼高换算身高、只做深色舱外服 +
 * 橙色反光条。地球港区/站内是缩尺场景，直接用 WALK_EYE 的比例换算，
 * 不做第二套骨骼。头部不建（相机就在头部位置，建了会糊住视野）。
 */
import { useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { useGame } from '../store/useStore'
import { WALK_EYE } from './camera/groundHeight'

/** §BE 导出给 StationPrewarm 的预热替身（到站前编译宇航服材质的 program；颜色变化不改 program key） */
export const PLAYER_BODY_SUIT = '#2b3846'
export const PLAYER_BODY_SUIT_DARK = '#141d26'
export const PLAYER_BODY_ACCENT = '#d9622c'
const SUIT = PLAYER_BODY_SUIT
const SUIT_DARK = PLAYER_BODY_SUIT_DARK
const ACCENT = PLAYER_BODY_ACCENT

export default function PlayerBody() {
  const camera = useThree((s) => s.camera)
  const root = useRef<THREE.Group>(null)
  const cameraMode = useGame((s) => s.cameraMode)
  const planet = useGame((s) => s.planet)
  const gameState = useGame((s) => s.gameState)

  useFrame(() => {
    const g = root.current
    if (!g) return
    const walk = cameraMode === 'WALK' && gameState === 'FPS_ACTIVE'
    g.visible = walk
    if (!walk) return

    // 身高换算：眼高 1.65 是 1:1 米；站内 0.54 / 港区 0.22 是缩尺
    const eye = planet === 'luna' ? WALK_EYE.luna : planet === 'earth' ? WALK_EYE.earth : WALK_EYE.station
    const k = eye / WALK_EYE.luna
    g.scale.setScalar(k)

    const p = camera.getWorldPosition(new THREE.Vector3())
    g.position.set(p.x, p.y - eye, p.z)
    // 只取水平朝向：pitch 时不把身体跟着仰俯，否则低头会看到自己的大腿
    const q = camera.getWorldQuaternion(new THREE.Quaternion())
    const e = new THREE.Euler().setFromQuaternion(q, 'YXZ')
    g.rotation.set(0, e.y, 0)
  })

  return (
    <group ref={root} visible={false} name="player-body">
      {/* 骨盆 + 躯干（胶囊） */}
      <mesh position={[0, 0.92, 0]} castShadow raycast={() => null}>
        <capsuleGeometry args={[0.19, 0.42, 6, 12]} />
        <meshStandardMaterial color={SUIT} roughness={0.72} metalness={0.18} />
      </mesh>
      {/* 胸口反光条 */}
      <mesh position={[0, 1.03, -0.185]} castShadow={false} raycast={() => null}>
        <boxGeometry args={[0.22, 0.045, 0.02]} />
        <meshStandardMaterial color={ACCENT} emissive={ACCENT} emissiveIntensity={0.25} roughness={0.5} />
      </mesh>
      {/* 双肩 */}
      <mesh position={[0.19, 1.14, 0]} rotation={[0, 0, -0.35]} castShadow raycast={() => null}>
        <capsuleGeometry args={[0.075, 0.16, 4, 8]} />
        <meshStandardMaterial color={SUIT_DARK} roughness={0.8} metalness={0.1} />
      </mesh>
      <mesh position={[-0.19, 1.14, 0]} rotation={[0, 0, 0.35]} castShadow raycast={() => null}>
        <capsuleGeometry args={[0.075, 0.16, 4, 8]} />
        <meshStandardMaterial color={SUIT_DARK} roughness={0.8} metalness={0.1} />
      </mesh>
      {/* 手臂：自然下垂，略微离开躯干 */}
      <mesh position={[0.25, 0.9, 0]} rotation={[0, 0, -0.08]} castShadow raycast={() => null}>
        <capsuleGeometry args={[0.062, 0.42, 4, 8]} />
        <meshStandardMaterial color={SUIT} roughness={0.72} metalness={0.15} />
      </mesh>
      <mesh position={[-0.25, 0.9, 0]} rotation={[0, 0, 0.08]} castShadow raycast={() => null}>
        <capsuleGeometry args={[0.062, 0.42, 4, 8]} />
        <meshStandardMaterial color={SUIT} roughness={0.72} metalness={0.15} />
      </mesh>
      {/* 双腿 */}
      <mesh position={[0.105, 0.42, 0]} castShadow raycast={() => null}>
        <capsuleGeometry args={[0.082, 0.5, 4, 8]} />
        <meshStandardMaterial color={SUIT} roughness={0.75} metalness={0.12} />
      </mesh>
      <mesh position={[-0.105, 0.42, 0]} castShadow raycast={() => null}>
        <capsuleGeometry args={[0.082, 0.5, 4, 8]} />
        <meshStandardMaterial color={SUIT} roughness={0.75} metalness={0.12} />
      </mesh>
      {/* 靴子：月面靴的厚底是原片的辨识点 */}
      <mesh position={[0.105, 0.08, -0.03]} castShadow raycast={() => null}>
        <boxGeometry args={[0.16, 0.16, 0.28]} />
        <meshStandardMaterial color={SUIT_DARK} roughness={0.9} metalness={0.05} />
      </mesh>
      <mesh position={[-0.105, 0.08, -0.03]} castShadow raycast={() => null}>
        <boxGeometry args={[0.16, 0.16, 0.28]} />
        <meshStandardMaterial color={SUIT_DARK} roughness={0.9} metalness={0.05} />
      </mesh>
    </group>
  )
}
