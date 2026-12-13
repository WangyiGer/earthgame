/**
 * MiningHauler —— 自动运矿车（代码原生，非 GLB）
 * =================================================================
 * 原文件丢失。LunaMiningDistrict 每帧把车放到 CARRIER_PATH 上，
 * 车体局部 +Z 为车头方向，矿斗挂在 z ≈ -1.55（由调用方另加），
 * 因此本组件只造"底盘 + 驾驶室 + 六轮 + 灯"。
 *
 * 世界尺度按月面 1:1 米制：车长 ~5.2 m、宽 ~2.6 m、轮径 1.5 m。
 * rolling 为 true 时按 rollSpeed 转轮；静止时轮子不动但转向灯仍闪。
 */
import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'

const ARMOR = '#c6ccd3'
const DARK = '#2b3640'
const ORANGE = '#d9622c'
const GLASS = '#9fd9ef'

export default function MiningHauler({
  rolling = true,
  rollSpeed = 2.2,
}: {
  rolling?: boolean
  rollSpeed?: number
}) {
  const wheels = useRef<(THREE.Mesh | null)[]>([])
  const beacon = useRef<THREE.MeshStandardMaterial>(null)
  const chassis = useRef<THREE.Group>(null)
  const wheelGeo = useMemo(() => new THREE.CylinderGeometry(0.75, 0.75, 0.42, 14), [])

  useFrame((state, dt) => {
    if (rolling) {
      const step = rollSpeed * dt
      for (const w of wheels.current) if (w) w.rotation.x += step
    }
    if (beacon.current) {
      beacon.current.emissiveIntensity = 0.4 + Math.sin(state.clock.elapsedTime * 3.2) * 0.3
    }
    // 悬挂轻微颠簸，让车"有重量"
    if (chassis.current) {
      chassis.current.position.y = 0.06 + Math.sin(state.clock.elapsedTime * 2.1) * 0.012
    }
  })

  const wheelZ = [-1.65, 0, 1.65]

  return (
    <group name="mining-hauler">
      <group ref={chassis}>
        {/* 底盘大梁 */}
        <mesh position={[0, 0.78, 0]} castShadow raycast={() => null}>
          <boxGeometry args={[2.3, 0.28, 4.4]} />
          <meshStandardMaterial color={DARK} roughness={0.6} metalness={0.55} />
        </mesh>

        {/* 驾驶室（车头 +Z 一侧） */}
        <mesh position={[0, 1.55, 1.5]} castShadow raycast={() => null}>
          <boxGeometry args={[2.2, 1.25, 1.5]} />
          <meshStandardMaterial color={ARMOR} roughness={0.72} metalness={0.28} />
        </mesh>
        {/* 前风挡 */}
        <mesh position={[0, 1.72, 2.26]} raycast={() => null}>
          <planeGeometry args={[1.9, 0.66]} />
          <meshStandardMaterial color={GLASS} roughness={0.18} metalness={0.15} transparent opacity={0.65} />
        </mesh>
        {/* 橙色腰线（整圈） */}
        <mesh position={[0, 1.05, 1.5]} raycast={() => null}>
          <boxGeometry args={[2.24, 0.12, 1.54]} />
          <meshStandardMaterial color={ORANGE} roughness={0.55} metalness={0.3} />
        </mesh>

        {/* 矿斗框：后段承载结构（矿石本体由调用方挂） */}
        <mesh position={[0, 1.28, -1.35]} castShadow raycast={() => null}>
          <boxGeometry args={[2.4, 0.5, 2.0]} />
          <meshStandardMaterial color={ARMOR} roughness={0.8} metalness={0.2} />
        </mesh>
        <mesh position={[0, 1.06, -1.35]} raycast={() => null}>
          <boxGeometry args={[2.44, 0.1, 2.04]} />
          <meshStandardMaterial color={ORANGE} roughness={0.6} metalness={0.25} />
        </mesh>

        {/* 前灯 ×2 + 车顶信标 */}
        <mesh position={[0.78, 1.62, 2.28]} raycast={() => null}>
          <boxGeometry args={[0.24, 0.14, 0.06]} />
          <meshStandardMaterial color="#fff6dd" emissive="#ffedc2" emissiveIntensity={0.9} />
        </mesh>
        <mesh position={[-0.78, 1.62, 2.28]} raycast={() => null}>
          <boxGeometry args={[0.24, 0.14, 0.06]} />
          <meshStandardMaterial color="#fff6dd" emissive="#ffedc2" emissiveIntensity={0.9} />
        </mesh>
        <mesh position={[0, 2.24, 1.5]} raycast={() => null}>
          <cylinderGeometry args={[0.1, 0.1, 0.12, 10]} />
          <meshStandardMaterial ref={beacon} color={ORANGE} emissive={ORANGE} emissiveIntensity={0.6} />
        </mesh>

        {/* 天线 */}
        <mesh position={[-0.9, 2.1, 1.1]} rotation={[0, 0, 0.18]} raycast={() => null}>
          <cylinderGeometry args={[0.025, 0.04, 1.1, 6]} />
          <meshStandardMaterial color={DARK} roughness={0.5} metalness={0.7} />
        </mesh>
      </group>

      {/* 六轮：三轴 × 双侧，轮轴沿 X */}
      {wheelZ.map((z, row) =>
        [-1.18, 1.18].map((x, side) => (
          <mesh
            key={`${row}-${side}`}
            ref={(m) => {
              wheels.current[row * 2 + side] = m
            }}
            geometry={wheelGeo}
            position={[x, 0.75, z]}
            rotation={[0, 0, Math.PI / 2]}
            castShadow
            raycast={() => null}
          >
            <meshStandardMaterial color="#1b2229" roughness={0.9} metalness={0.1} />
          </mesh>
        )),
      )}
    </group>
  )
}
