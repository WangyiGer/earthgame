/**
 * StationHallCeilFloor —— 回廊地板 / 天花板
 * =================================================================
 * 原文件丢失。站内几何的单一事实源在 `src/game/stationLayout.ts`：
 *   STATION_RING = { cx: -7.38, cz: 0 }，STATION_ANNULUS = { rIn: 4.05, rOut: 6.98 }
 *   FLOOR_TOP = 0.15（StationAstroneerKit）
 * 这里只铺两片环面：地板朝上、天花板朝下，边缘各留 2 cm 收口，
 * 不与舱壁/立柱抢空间；raycast 全关（站内碰撞由 stationAllows 负责）。
 */
import { useMemo } from 'react'
import * as THREE from 'three'
import { STATION_ANNULUS, STATION_RING } from '../../game/stationLayout'
import { ASTRO, FLOOR_TOP } from './StationAstroneerKit'

const WALL_H = 1.62

export default function StationHallCeilFloor() {
  const floorGeo = useMemo(() => {
    const g = new THREE.RingGeometry(STATION_ANNULUS.rIn - 0.02, STATION_ANNULUS.rOut + 0.02, 72, 1)
    g.rotateX(-Math.PI / 2)
    return g
  }, [])

  return (
    <group name="station-hall-ceil-floor" position={[STATION_RING.cx, 0, STATION_RING.cz]}>
      <mesh geometry={floorGeo} position={[0, FLOOR_TOP, 0]} receiveShadow raycast={() => null}>
        <meshStandardMaterial color={ASTRO.softGrey} roughness={0.82} metalness={0.18} />
      </mesh>
      {/* 天花板：同一环面翻过来，稍暗一档，给顶灯留对比 */}
      <mesh geometry={floorGeo} position={[0, WALL_H, 0]} rotation={[Math.PI, 0, 0]} raycast={() => null}>
        <meshStandardMaterial color={ASTRO.warmWhite} roughness={0.9} metalness={0.1} />
      </mesh>
      {/* 内沿踢脚：一圈细环，压住地板与内筒壁的接缝 */}
      <mesh position={[0, FLOOR_TOP + 0.035, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
        <ringGeometry args={[STATION_ANNULUS.rIn - 0.05, STATION_ANNULUS.rIn + 0.01, 72]} />
        <meshStandardMaterial color={ASTRO.orange} roughness={0.6} metalness={0.3} />
      </mesh>
    </group>
  )
}
