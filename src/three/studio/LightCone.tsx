import * as THREE from 'three'
import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { getLightConeTexture } from './studioTextures'

/**
 * 伪体积光锥（Volumetric Light Cone）
 * ----------------------------------------------------------------
 * 加色渐变圆锥：顶点在灯具处、向下展开，透明度沿长度衰减 + 轻微闪烁。
 * 2026-10-25 用户定稿：灯光电影化——探照灯必须光锥可见、有穿透感，
 * 不允许"贴片发光"。几何体 24 段、无实时阴影，成本可忽略。
 */
interface LightConeProps {
  /** 光锥顶点（灯具）位置 */
  position?: [number, number, number]
  /** 锥长 / 底面半径 */
  height?: number
  radius?: number
  color?: string
  /** 基础不透明度（会随闪烁微抖） */
  intensity?: number
}

export default function LightCone({
  position = [0, 0, 0],
  height = 1.6,
  radius = 0.4,
  color = '#fff3da',
  intensity = 0.14,
}: LightConeProps) {
  const tex = useMemo(() => getLightConeTexture(), [])
  const mat = useRef<THREE.MeshBasicMaterial>(null)

  useFrame((state) => {
    if (mat.current) {
      mat.current.opacity = intensity * (0.88 + 0.12 * Math.sin(state.clock.elapsedTime * 12.7))
    }
  })

  return (
    <mesh position={[position[0], position[1] - height / 2, position[2]]} raycast={() => null}>
      <coneGeometry args={[radius, height, 24, 1, true]} />
      <meshBasicMaterial
        ref={mat}
        map={tex}
        color={color}
        transparent
        opacity={intensity}
        blending={THREE.AdditiveBlending}
        depthWrite={false}
        side={THREE.DoubleSide}
        toneMapped={false}
      />
    </mesh>
  )
}
