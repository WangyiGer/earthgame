/**
 * ModuleProxy —— 远景聚落低模代理（2026-12-12 重写）
 * 用十几块 box/cylinder 拼出"连片模块群"的轮廓，供 FarCull 在远距替换真模型。
 */
import { useMemo } from 'react'
import * as THREE from 'three'
import { playerGroundLuna } from '../terrainMath'

export interface ModuleProxyProps {
  position: [number, number]
  rotY?: number
  scale?: number
}

export default function ModuleProxy({ position, rotY = 0, scale = 1.6 }: ModuleProxyProps) {
  // 外围前哨位于细地形 ±110 之外：与远景月面同用 playerGroundLuna 贴地（AZ）
  const y = playerGroundLuna(position[0], position[1])
  const boxes = useMemo(() => {
    const rnd = (i: number) => Math.abs(Math.sin(i * 12.9898) * 43758.5453) % 1
    return Array.from({ length: 9 }, (_, i) => {
      const a = (i / 9) * Math.PI * 2
      const r = 6 + rnd(i) * 10
      return {
        x: Math.cos(a) * r,
        z: Math.sin(a) * r,
        w: 3 + rnd(i + 3) * 4,
        h: 2 + rnd(i + 7) * 5,
        d: 3 + rnd(i + 11) * 3,
      }
    })
  }, [])

  return (
    <group position={[position[0], y, position[1]]} rotation={[0, rotY, 0]} scale={scale} name="module-proxy">
      {boxes.map((b, i) => (
        <mesh key={i} position={[b.x, b.h / 2, b.z]} raycast={() => null} castShadow={false} receiveShadow>
          <boxGeometry args={[b.w, b.h, b.d]} />
          <meshStandardMaterial color="#c9cccf" roughness={0.82} metalness={0.08} />
        </mesh>
      ))}
      <mesh position={[0, 0.06, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow raycast={() => null}>
        <circleGeometry args={[16, 24]} />
        <meshStandardMaterial color="#b9bcc0" roughness={0.95} metalness={0} />
      </mesh>
    </group>
  )
}

export const moduleProxyMaterial = () =>
  new THREE.MeshStandardMaterial({ color: '#c9cccf', roughness: 0.82, metalness: 0.08 })
