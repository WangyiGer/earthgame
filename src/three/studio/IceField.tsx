import * as THREE from 'three'
import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { PLATFORM_TOP } from './FitGroup'
import { getIceGroundTexture, getMistTexture } from './studioTextures'
import LightCone from './LightCone'
import { BlinkDot } from '../models/Greebles'

/**
 * 极寒冰原环境（2026-10-25 用户定稿：告别纯黑背景）
 * ----------------------------------------------------------------
 * - 冰裂地面：大半径圆盘（冰裂纹 + 积雪 + 冻结斑块 CanvasTexture）
 * - 体积雾：地表雾片 sprite x4（径向白雾，廉价体积雾替身）
 * - 探照灯塔 x2：灯杆 + 白光大灯 + 大光锥（AimedCone 指向模型）+ 顶端红信标
 * 冰面高度 = 展示台底缘，台子像坐落在冰原上而不是悬空。
 */

export const ICE_GROUND_Y = PLATFORM_TOP - 0.225

/** 指向目标的体积光锥（把 -Y 轴旋到 from→to 方向） */
function AimedCone({
  from,
  to,
  height,
  radius,
  intensity,
}: {
  from: [number, number, number]
  to: [number, number, number]
  height: number
  radius: number
  intensity: number
}) {
  const quat = useMemo(() => {
    const dir = new THREE.Vector3(...to).sub(new THREE.Vector3(...from)).normalize()
    return new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir)
  }, [from, to])
  return (
    <group position={from} quaternion={quat}>
      <LightCone position={[0, 0, 0]} height={height} radius={radius} intensity={intensity} />
    </group>
  )
}

/** 探照灯塔：塔杆 + 横臂灯头 + 体积光锥 + 顶端红色航空信标 */
function SearchlightTower({ position }: { position: [number, number, number] }) {
  const [x, , z] = position
  return (
    <group position={[x, ICE_GROUND_Y, z]}>
      <mesh position={[0, 1.3, 0]} castShadow>
        <cylinderGeometry args={[0.05, 0.08, 2.6, 8]} />
        <meshStandardMaterial color="#3a4450" metalness={0.75} roughness={0.45} />
      </mesh>
      {/* 斜撑底座 */}
      {[0, 1, 2].map((k) => {
        const a = (k / 3) * Math.PI * 2
        return (
          <mesh key={k} position={[Math.cos(a) * 0.28, 0.28, Math.sin(a) * 0.28]} rotation={[Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5]}>
            <cylinderGeometry args={[0.02, 0.03, 0.7, 6]} />
            <meshStandardMaterial color="#333c46" metalness={0.7} roughness={0.5} />
          </mesh>
        )
      })}
      {/* 灯头（朝向模型一侧） */}
      <mesh position={[0.16, 2.5, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.11, 0.14, 0.2, 10]} />
        <meshStandardMaterial color="#2c343e" metalness={0.6} roughness={0.5} />
      </mesh>
      <mesh position={[0.27, 2.5, 0]} rotation={[0, 0, Math.PI / 2]}>
        <circleGeometry args={[0.1, 12]} />
        <meshStandardMaterial color="#fff6e6" emissive={new THREE.Color('#fff2da')} emissiveIntensity={2.6} roughness={0.4} />
      </mesh>
      {/* 体积光锥：大灯直打模型（目标换算到塔局部坐标） */}
      <AimedCone
        from={[0.32, 2.5, 0]}
        to={[-x * 0.82, 1.3, -z * 0.82]}
        height={Math.hypot(x, 1.3) * 0.95}
        radius={Math.hypot(x, 1.3) * 0.36}
        intensity={0.11}
      />
      {/* 顶端红色航空信标 */}
      <BlinkDot position={[0, 2.75, 0]} color="#ff3b30" size={0.035} speed={1.6} />
    </group>
  )
}

/** 暴雪粒子（Points 单绘制调用；下落 + 侧风漂移 + 循环回卷） */
function BlizzardSnow({ count = 520 }: { count?: number }) {
  const ref = useRef<THREE.Points>(null)
  const { positions, speeds } = useMemo(() => {
    const positions = new Float32Array(count * 3)
    const speeds = new Float32Array(count)
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 46
      positions[i * 3 + 1] = ICE_GROUND_Y + Math.random() * 13
      positions[i * 3 + 2] = (Math.random() - 0.5) * 46
      speeds[i] = 0.55 + Math.random() * 1.5
    }
    return { positions, speeds }
  }, [count])

  useFrame((_, delta) => {
    const pts = ref.current
    if (!pts) return
    const dt = Math.min(delta, 0.05)
    const arr = pts.geometry.attributes.position.array as Float32Array
    for (let i = 0; i < count; i++) {
      arr[i * 3 + 1] -= speeds[i] * dt * 2.4        // 下落
      arr[i * 3] += dt * (1.15 + Math.sin(i) * 0.5) // 侧风
      arr[i * 3 + 2] += dt * 0.35 * Math.sin(i * 1.7)
      if (arr[i * 3 + 1] < ICE_GROUND_Y - 0.3) arr[i * 3 + 1] = ICE_GROUND_Y + 13
      if (arr[i * 3] > 23) arr[i * 3] = -23
    }
    pts.geometry.attributes.position.needsUpdate = true
  })

  return (
    <points ref={ref} raycast={() => null}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <pointsMaterial
        color="#dff0fa"
        size={0.075}
        sizeAttenuation
        transparent
        opacity={0.55}
        depthWrite={false}
      />
    </points>
  )
}

export default function IceField() {
  const iceTex = useMemo(() => {
    const tex = getIceGroundTexture()
    tex.repeat.set(7, 7)
    return tex
  }, [])
  const mistTex = useMemo(() => getMistTexture(), [])

  const mists = useMemo(() => {
    const items: { pos: [number, number, number]; scale: [number, number] }[] = []
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2 + 0.6
      const r = 11 + (k % 2) * 4
      items.push({ pos: [Math.cos(a) * r, ICE_GROUND_Y + 1.4, Math.sin(a) * r], scale: [26 + k * 3, 7] })
    }
    return items
  }, [])

  return (
    <group name="ice-field">
      {/* 冰原大地（冰裂纹 + 积雪；Basic 材质自带月夜照明，不受影棚布光影响） */}
      <mesh position={[0, ICE_GROUND_Y, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
        <circleGeometry args={[70, 64]} />
        <meshBasicMaterial map={iceTex} color="#b8c6ce" toneMapped />
      </mesh>
      {/* 地表体积雾（雾片 sprite，始终面向相机） */}
      {mists.map(({ pos, scale }, i) => (
        <sprite key={i} position={pos} scale={[scale[0], scale[1], 1]} raycast={() => null}>
          <spriteMaterial map={mistTex} color="#a9c6d8" transparent opacity={0.12} depthWrite={false} />
        </sprite>
      ))}
      {/* 探照灯塔 x2（比例锚点 + 体积光锥光源） */}
      <SearchlightTower position={[9.5, 0, 4.5]} />
      <SearchlightTower position={[-8.0, 0, -9.0]} />
      {/* 暴雪（末日极寒压迫感） */}
      <BlizzardSnow />
    </group>
  )
}
