import { Edges } from '@react-three/drei'
import * as THREE from 'three'
import { useGame } from '../store/useStore'
import { BUILDING_MAP } from '../game/constants'
import { canBuild, placementOk } from '../game/engine'
import { GRID, TERRAIN_SIZE, gridToWorld, heightAt, worldToGrid } from './terrainMath'

interface BuildGhostProps {
  hover: THREE.Vector3 | null
}

/** 建造模式下跟随鼠标的全息 ghost 方框：合法青色 / 非法红色 */
export default function BuildGhost({ hover }: BuildGhostProps) {
  const buildDefId = useGame((s) => s.buildDefId)
  const facilities = useGame((s) => s.facilities)
  if (!buildDefId || !hover) return null
  const def = BUILDING_MAP[buildDefId]

  const { gx, gy } = worldToGrid(hover.x, hover.z)
  const [wx, wz] = gridToWorld(gx, gy)
  const wy = heightAt(wx, wz)
  const w = def.size[0] * GRID
  const d = def.size[1] * GRID

  const inBounds = Math.abs(wx) < TERRAIN_SIZE / 2 - 6 && Math.abs(wz) < TERRAIN_SIZE / 2 - 6
  const overlap = facilities.some(
    (f) =>
      f.planet === 'luna' &&
      Math.abs(f.gx - gx) < (def.size[0] + BUILDING_MAP[f.defId].size[0]) / 2 &&
      Math.abs(f.gy - gy) < (def.size[1] + BUILDING_MAP[f.defId].size[1]) / 2,
  )
  const resourceOk = canBuild(useGame.getState(), def).ok
  const placeOk = placementOk(def, gx, gy).ok
  const valid = inBounds && !overlap && resourceOk && placeOk
  const color = valid ? '#35e0ff' : '#ff5a5a'

  return (
    <group position={[wx, wy + 0.05, wz]}>
      <mesh position={[0, 1, 0]}>
        <boxGeometry args={[w, 2, d]} />
        <meshBasicMaterial color={color} transparent opacity={0.14} depthWrite={false} />
        <Edges threshold={1} color={color} />
      </mesh>
      {/* 地面投影框 */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}>
        <planeGeometry args={[w, d]} />
        <meshBasicMaterial color={color} transparent opacity={0.12} depthWrite={false} />
      </mesh>
    </group>
  )
}
