/**
 * StationHallEndWall —— 回廊尽端隔墙（带舷窗/门洞）
 * =================================================================
 * 原文件丢失。回廊沿 x 方向延伸到 STATION_HALL.x1 = 3.04 处封头，
 * 这里按 stationLayout 的走廊截面（z ∈ [-1.56, 1.56]、高 1.62）建一片
 * 隔墙 + 中央舷窗 + 两侧警示带。raycast 全关，碰撞仍由 stationAllows 负责。
 */
import { STATION_HALL, STATION_RING } from '../../game/stationLayout'
import { ASTRO, FLOOR_TOP } from './StationAstroneerKit'

const WALL_H = 1.62

export default function StationHallEndWall() {
  const x = STATION_HALL.x1 + 0.03
  const zc = (STATION_HALL.z0 + STATION_HALL.z1) / 2
  const halfZ = (STATION_HALL.z1 - STATION_HALL.z0) / 2

  return (
    <group name="station-hall-end-wall" position={[STATION_RING.cx, 0, STATION_RING.cz]}>
      {/* 主墙板 */}
      <mesh position={[x, FLOOR_TOP + WALL_H / 2, zc]} raycast={() => null} receiveShadow>
        <boxGeometry args={[0.06, WALL_H, halfZ * 2]} />
        <meshStandardMaterial color={ASTRO.warmWhite} roughness={0.9} metalness={0.12} />
      </mesh>

      {/* 中央舷窗：外框 + 玻璃（玻璃只做低强度自发光，月夜读得出轮廓） */}
      <mesh position={[x - 0.045, FLOOR_TOP + 1.05, zc]} raycast={() => null}>
        <boxGeometry args={[0.02, 0.46, 1.1]} />
        <meshStandardMaterial color={ASTRO.navy} roughness={0.5} metalness={0.5} />
      </mesh>
      <mesh position={[x - 0.06, FLOOR_TOP + 1.05, zc]} raycast={() => null}>
        <planeGeometry args={[1.04, 0.4]} />
        <meshStandardMaterial
          color={ASTRO.glass}
          emissive={ASTRO.teal}
          emissiveIntensity={0.22}
          transparent
          opacity={0.5}
          roughness={0.15}
          metalness={0.1}
          side={2}
        />
      </mesh>

      {/* 两侧橙色警示带：贴在墙脚，提示"尽头" */}
      <mesh position={[x - 0.02, FLOOR_TOP + 0.08, zc - halfZ * 0.52]} raycast={() => null}>
        <boxGeometry args={[0.03, 0.12, halfZ * 0.7]} />
        <meshStandardMaterial color={ASTRO.orange} roughness={0.6} metalness={0.3} />
      </mesh>
      <mesh position={[x - 0.02, FLOOR_TOP + 0.08, zc + halfZ * 0.52]} raycast={() => null}>
        <boxGeometry args={[0.03, 0.12, halfZ * 0.7]} />
        <meshStandardMaterial color={ASTRO.orange} roughness={0.6} metalness={0.3} />
      </mesh>
    </group>
  )
}
