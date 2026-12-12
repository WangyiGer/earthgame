import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { surface } from './materials/palette'
import DustTrail from './luna/DustTrail'

const COL_WIRE = '#c8b89a'

interface Props {
  /** 巡航圆半径 */
  radius?: number
  /** 角速度 */
  speed?: number
  scale?: number
  color?: string
  /** 起始相位 */
  phase?: number
}

/**
 * 运输车 / 工程车（移动单位，非 facility）：
 * 大型多轮运输车 — 车头驾驶舱 + 车身货舱 + 6 轮 + 货舱发光条 + 驾驶舱窗灯。
 * useFrame 沿圆路径巡航（地表/月表），车头始终朝前进方向。
 * 参考《流浪地球》运载车。
 */
export default function TransportVehicle({
  radius = 4,
  speed = 0.3,
  scale = 0.6,
  color = '#ffd9a0',
  phase = 0,
}: Props) {
  const ref = useRef<THREE.Group>(null)

  useFrame((state) => {
    if (!ref.current) return
    const t = state.clock.elapsedTime * speed + phase
    ref.current.position.x = Math.cos(t) * radius
    ref.current.position.z = Math.sin(t) * radius
    ref.current.rotation.y = -t + Math.PI / 2
  })

  return (
    <group ref={ref} scale={scale}>
      {/* 车身货舱 */}
      <mesh position={[0, 0.8, 0]} castShadow receiveShadow>
        <boxGeometry args={[2.2, 1, 1.2]} />
        <meshStandardMaterial {...surface('paintDark')} flatShading />
      </mesh>
      <lineSegments position={[0, 0.8, 0]}>
        <edgesGeometry args={[new THREE.BoxGeometry(2.2, 1, 1.2)]} />
        <lineBasicMaterial color={COL_WIRE} transparent opacity={0.5} />
      </lineSegments>

      {/* 驾驶舱（车头） */}
      <mesh position={[1.3, 0.9, 0]} castShadow>
        <boxGeometry args={[0.8, 0.8, 1.1]} />
        <meshStandardMaterial {...surface('steelMid')} />
      </mesh>
      {/* 驾驶舱窗灯 */}
      <mesh position={[1.71, 1, 0]}>
        <boxGeometry args={[0.02, 0.3, 0.8]} />
        <meshBasicMaterial color={color} />
      </mesh>

      {/* 货舱发光条 */}
      <mesh position={[0, 1.31, 0]}>
        <boxGeometry args={[2, 0.04, 0.04]} />
        <meshBasicMaterial color={color} />
      </mesh>

      {/* 6 轮 */}
      {[-0.8, 0, 0.8].flatMap((x) =>
        [-0.55, 0.55].map((z) => (
          <mesh key={`${x}-${z}`} position={[x, 0.25, z]} rotation={[0, 0, Math.PI / 2]} castShadow>
            <cylinderGeometry args={[0.25, 0.25, 0.2, 12]} />
            <meshStandardMaterial {...surface('rubber')} />
          </mesh>
        ))
      )}

      {/* G13 运输车扬尘：车尾（-X）低速尾迹，随车速变透明，远距隐藏 */}
      <DustTrail anchor={[-1.25, 0.18, 0]} drift={[-1, 0, 0]} label="transport-dust" />
    </group>
  )
}
