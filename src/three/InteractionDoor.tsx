import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { useGame } from '../store/useStore'
import { mergedBoxes } from './models/Greebles'
import { useDisposeOnUnmount } from './useDisposeOnUnmount'

/** 可互动的双开气闸门：E 开门，再次 E 使用门后的交通工具。 */
export default function InteractionDoor({
  id,
  position,
  rotation = [0, 0, 0],
  width,
  height,
  color = '#7fe9ff',
  pad = false,
  leafColor = '#526879',
  leafMetalness = 0.78,
  leafRoughness = 0.32,
  lightColor,
}: {
  id: string
  position: [number, number, number]
  rotation?: [number, number, number]
  width: number
  height: number
  color?: string
  pad?: boolean
  /** 门叶固有色（§223 站内传暖白，Astroneer 口径；默认沿用港区蓝灰） */
  leafColor?: string
  /** 门叶金属度/粗糙度（默认沿用港区高金属；站内暗角里 0.78 会把暖白门叶压成黑板，可调低） */
  leafMetalness?: number
  leafRoughness?: number
  /** 门灯/点光颜色（默认跟随 color；站内橙色门只想让灯条是橙的、光仍是暖白时单独传） */
  lightColor?: string
}) {
  const open = useGame((s) => !!s.doors[id])
  const left = useRef<THREE.Mesh>(null)
  const right = useRef<THREE.Mesh>(null)
  const lamp = useRef<THREE.MeshStandardMaterial>(null)

  // 阶段 CD：门框（两立柱 + 门楣，同材质 #263847）3 → 1 mesh
  const frameGeo = useMemo(
    () =>
      mergedBoxes([
        { p: [-width * 0.54, height / 2, 0], s: [width * 0.085, height * 1.08, width * 0.13] },
        { p: [width * 0.54, height / 2, 0], s: [width * 0.085, height * 1.08, width * 0.13] },
        { p: [0, height * 1.02, 0], s: [width * 1.15, height * 0.09, width * 0.13] },
      ]),
    [width, height],
  )
  useDisposeOnUnmount(frameGeo)

  useFrame((_, delta) => {
    const target = open ? width * 0.72 : width * 0.245
    if (left.current) left.current.position.x = THREE.MathUtils.damp(left.current.position.x, -target, 8, delta)
    if (right.current) right.current.position.x = THREE.MathUtils.damp(right.current.position.x, target, 8, delta)
    if (lamp.current) {
      lamp.current.emissive.set(open ? '#7cffb2' : color)
      lamp.current.color.set(open ? '#7cffb2' : color)
    }
  })

  return (
    <group position={position} rotation={rotation}>
      {pad && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.015, width * 0.35]} raycast={() => null}>
          <ringGeometry args={[width * 0.72, width * 0.78, 40]} />
          <meshBasicMaterial color={color} transparent opacity={0.42} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} />
        </mesh>
      )}
      {/* 门后的深色通道 */}
      <mesh position={[0, height / 2, -width * 0.055]} raycast={() => null}>
        <boxGeometry args={[width * 0.94, height, width * 0.08]} />
        <meshStandardMaterial color="#071019" roughness={0.86} metalness={0.35} />
      </mesh>
      {/* 左右滑动门叶 */}
      <mesh ref={left} position={[-width * 0.245, height / 2, 0]} raycast={() => null}>
        <boxGeometry args={[width * 0.47, height * 0.91, width * 0.065]} />
        <meshStandardMaterial color={leafColor} metalness={leafMetalness} roughness={leafRoughness} envMapIntensity={0.9} />
      </mesh>
      <mesh ref={right} position={[width * 0.245, height / 2, 0]} raycast={() => null}>
        <boxGeometry args={[width * 0.47, height * 0.91, width * 0.065]} />
        <meshStandardMaterial color={leafColor} metalness={leafMetalness} roughness={leafRoughness} envMapIntensity={0.9} />
      </mesh>
      {/* 门框：阶段 CD 两立柱 + 门楣合 1 mesh */}
      <mesh geometry={frameGeo} raycast={() => null}>
        <meshStandardMaterial color="#263847" metalness={0.8} roughness={0.36} />
      </mesh>
      {/* 门中央舷窗与状态灯 */}
      <mesh position={[0, height * 0.63, width * 0.045]} raycast={() => null}>
        <boxGeometry args={[width * 0.3, height * 0.16, width * 0.018]} />
        <meshBasicMaterial color="#9fd9ef" transparent opacity={0.42} />
      </mesh>
      <mesh position={[width * 0.66, height * 0.74, width * 0.04]} raycast={() => null}>
        <boxGeometry args={[width * 0.07, height * 0.18, width * 0.025]} />
        <meshStandardMaterial ref={lamp} color={color} emissive={color} emissiveIntensity={2.2} toneMapped={false} />
      </mesh>
      <pointLight position={[0, height * 0.65, width * 0.65]} color={open ? '#7cffb2' : (lightColor ?? color)} intensity={open ? 0.7 : 0.3} distance={width * 4} />
    </group>
  )
}
