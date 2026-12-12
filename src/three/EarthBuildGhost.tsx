import { Edges } from '@react-three/drei'
import * as THREE from 'three'
import { useGame } from '../store/useStore'
import { BUILDING_MAP } from '../game/constants'
import { canBuild, placementOk } from '../game/engine'
import { gridToSphere, surfaceQuaternion, CELL_ANGLE, EARTH_R } from './earthMath'

interface EarthBuildGhostProps {
  hover: { gx: number; gy: number } | null
}

/** 球面上单个网格的弧长（世界单位） */
const CELL_SIZE = EARTH_R * CELL_ANGLE

/**
 * 地球建造 ghost：跟随鼠标在球面经纬度网格上的全息方框。
 * 合法青色 / 非法红色；渲染在自转 EarthRoot 本地坐标系内。
 */
export default function EarthBuildGhost({ hover }: EarthBuildGhostProps) {
  const buildDefId = useGame((s) => s.buildDefId)
  const facilities = useGame((s) => s.facilities)
  if (!buildDefId || !hover) return null
  const def = BUILDING_MAP[buildDefId]
  if (def.planet !== 'earth') return null

  const { gx, gy } = hover
  const pos = gridToSphere(gx, gy)
  const quat = surfaceQuaternion(pos)
  const w = def.size[0] * CELL_SIZE
  const d = def.size[1] * CELL_SIZE

  // placement 约束（极区/赤道/纬度带，统一走 game 层规则）
  const placeOk = placementOk(def, gx, gy).ok
  const overlap = facilities.some(
    (f) =>
      f.planet === 'earth' &&
      Math.abs(f.gx - gx) < (def.size[0] + BUILDING_MAP[f.defId].size[0]) / 2 &&
      Math.abs(f.gy - gy) < (def.size[1] + BUILDING_MAP[f.defId].size[1]) / 2,
  )
  const resourceOk = canBuild(useGame.getState(), def).ok
  const valid = placeOk && !overlap && resourceOk
  const color = valid ? '#35e0ff' : '#ff5a5a'

  return (
    <group position={pos} quaternion={quat}>
      <mesh position={[0, 1.2, 0]}>
        <boxGeometry args={[w, 2.4, d]} />
        <meshBasicMaterial color={color} transparent opacity={0.16} depthWrite={false} />
        <Edges threshold={1} color={color} />
      </mesh>
      {/* 贴地投影框（沿地表法线，在局部 XZ 平面） */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.05, 0]}>
        <planeGeometry args={[w, d]} />
        <meshBasicMaterial color={color} transparent opacity={0.14} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
    </group>
  )
}
