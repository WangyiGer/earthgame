/**
 * MassDriverTrack —— 质量加速器轨道（月面奇观 luna_massdriver 的加装件）
 * =================================================================
 * 原文件丢失。UserHiresBuilding 在 luna_massdriver 且非展示间时挂它：
 *   <MassDriverTrack done={phase.done} />
 * 含义：轨道本体沿建筑局部 +X 铺开，完工后导轨带电（自发光），
 * 未完工只显示土建基床。尺度按"建筑局部单位"给，约 3.4 长。
 */
import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import ArkGlb, { ARK_GLB } from './arkGlb'

const ORANGE = '#d9622c'
const CYAN = '#63e6ff'

export default function MassDriverTrack({ done = false }: { done?: boolean }) {
  const glow = useRef<THREE.MeshStandardMaterial>(null)
  useFrame(({ clock }) => {
    if (glow.current) glow.current.emissiveIntensity = done ? 0.5 + Math.sin(clock.elapsedTime * 3) * 0.18 : 0.05
  })

  return (
    <group name="mass-driver-track">
      <ArkGlb url={ARK_GLB.massDriver} height={1.35} />
      {/* 导轨：一条细长发光带，完工才亮 */}
      <mesh position={[0, 0.62, 0]} rotation={[0, 0, 0]} raycast={() => null}>
        <boxGeometry args={[3.3, 0.045, 0.12]} />
        <meshStandardMaterial
          ref={glow}
          color={CYAN}
          emissive={done ? CYAN : ORANGE}
          emissiveIntensity={0.2}
          roughness={0.35}
          metalness={0.3}
        />
      </mesh>
      {/* 基床：混凝土枕木 */}
      <mesh position={[0, 0.12, 0]} raycast={() => null} receiveShadow>
        <boxGeometry args={[3.4, 0.24, 0.9]} />
        <meshStandardMaterial color="#8d949b" roughness={0.92} metalness={0.05} />
      </mesh>
      {/* 端部配重块 */}
      <mesh position={[-1.75, 0.32, 0]} raycast={() => null} castShadow>
        <boxGeometry args={[0.3, 0.62, 0.9]} />
        <meshStandardMaterial color={ORANGE} roughness={0.6} metalness={0.25} />
      </mesh>
    </group>
  )
}
