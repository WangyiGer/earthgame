import { Edges } from '@react-three/drei'
import * as THREE from 'three'
import { useGame } from '../store/useStore'
import { BUILDING_MAP } from '../game/constants'
import { GRID, gridToWorld, heightAt } from './terrainMath'
import { CELL_ANGLE, EARTH_R, gridToSphere, surfaceQuaternion } from './earthMath'

/**
 * FPS 建造 Ghost：只读取 store 中的网格坐标，与鼠标/准星渲染解耦。
 * 绿色 = 可建造；红色 = 被章节、资源、占地或 placement 规则拒绝。
 */
export default function FpsBuildGhost() {
  const buildDefId = useGame((s) => s.buildDefId)
  const ghost = useGame((s) => s.buildGhost)
  if (!buildDefId || !ghost) return null
  const def = BUILDING_MAP[buildDefId]
  if (!def || def.planet !== ghost.planet) return null

  const color = ghost.valid ? '#7cffb2' : '#ff5a5a'
  if (ghost.planet === 'luna') {
    const [wx, wz] = gridToWorld(ghost.gx, ghost.gy)
    const wy = heightAt(wx, wz)
    const w = def.size[0] * GRID
    const d = def.size[1] * GRID
    return (
      <group position={[wx, wy + 0.05, wz]}>
        <mesh position={[0, 1, 0]} raycast={() => null}>
          <boxGeometry args={[w, 2, d]} />
          <meshBasicMaterial color={color} transparent opacity={0.16} depthWrite={false} />
          <Edges threshold={1} color={color} />
        </mesh>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 0]} raycast={() => null}>
          <planeGeometry args={[w, d]} />
          <meshBasicMaterial color={color} transparent opacity={0.16} depthWrite={false} />
        </mesh>
      </group>
    )
  }

  const pos = gridToSphere(ghost.gx, ghost.gy)
  const quat = surfaceQuaternion(pos)
  const cell = EARTH_R * CELL_ANGLE
  return (
    <group position={pos} quaternion={quat}>
      <mesh position={[0, 1.2, 0]} raycast={() => null}>
        <boxGeometry args={[def.size[0] * cell, 2.4, def.size[1] * cell]} />
        <meshBasicMaterial color={color} transparent opacity={0.16} depthWrite={false} side={THREE.DoubleSide} />
        <Edges threshold={1} color={color} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.04, 0]} raycast={() => null}>
        <planeGeometry args={[def.size[0] * cell, def.size[1] * cell]} />
        <meshBasicMaterial color={color} transparent opacity={0.16} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
    </group>
  )
}
