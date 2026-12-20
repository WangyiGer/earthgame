/**
 * AirlockBulkhead —— 气闸舱壁（圆形舱门 + 门框 + 警示环）
 * =================================================================
 * 原文件丢失。尺寸取 stationLayout 的单一事实源：
 *   STATION_AIRLOCK = { x: 0.62, halfDepth: 0.42, range: 1.3 }
 *   STATION_LINK_TUNNEL_HALF_Z = 0.93（连接隧道半宽）
 * 舱门是"开着的"：两片门板收在两侧，圆形门框留在原位 —— 站内行走域
 * 由 stationAllows 判定，这里不做碰撞，只保证视觉上能读出一个门。
 *
 * 阶段 CC：左右两片收起门板（同尺寸同材质，仅 z 相反）合并为 1 mesh（7 → 6）。
 */
import { useMemo } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { STATION_AIRLOCK, STATION_RING, STATION_LINK_TUNNEL_HALF_Z } from '../../game/stationLayout'
import { useDisposeOnUnmount } from '../useDisposeOnUnmount'
import { ASTRO, FLOOR_TOP } from './StationAstroneerKit'

const HATCH_R = 0.55
const HATCH_Y = FLOOR_TOP + 0.72
const WALL_H = 1.62

export default function AirlockBulkhead() {
  const x = STATION_AIRLOCK.x
  const hz = STATION_LINK_TUNNEL_HALF_Z
  const doorGeo = useMemo(() => {
    const gs = [hz * 0.62, -hz * 0.62].map((z) => new THREE.BoxGeometry(0.03, HATCH_R * 1.7, hz * 0.62).translate(x, HATCH_Y, z))
    const merged = mergeGeometries(gs, false)
    gs.forEach((g) => g.dispose())
    return merged ?? new THREE.BufferGeometry()
  }, [x, hz])
  useDisposeOnUnmount(doorGeo)

  return (
    <group name="airlock-bulkhead" position={[STATION_RING.cx, 0, STATION_RING.cz]}>
      {/* 门框墙：上下两块，中间留圆窗 */}
      <mesh position={[x, FLOOR_TOP + WALL_H * 0.5 + HATCH_R * 0.35, 0]} raycast={() => null}>
        <boxGeometry args={[0.08, WALL_H - HATCH_R * 0.9, hz * 2]} />
        <meshStandardMaterial color={ASTRO.warmWhite} roughness={0.86} metalness={0.2} />
      </mesh>

      {/* 圆形门框：两圈 torus（外橙内钢），正面朝 ±X */}
      <mesh position={[x, HATCH_Y, 0]} rotation={[0, Math.PI / 2, 0]} raycast={() => null}>
        <torusGeometry args={[HATCH_R, 0.06, 8, 40]} />
        <meshStandardMaterial color={ASTRO.orange} roughness={0.55} metalness={0.35} />
      </mesh>
      <mesh position={[x, HATCH_Y, 0]} rotation={[0, Math.PI / 2, 0]} raycast={() => null}>
        <torusGeometry args={[HATCH_R - 0.09, 0.022, 6, 40]} />
        <meshStandardMaterial color={ASTRO.softGrey} roughness={0.5} metalness={0.6} />
      </mesh>

      {/* 收起的门板：左右各一片（厚度 0.03），同参并成 1 mesh */}
      <mesh name="airlock-bulkhead-doors" geometry={doorGeo} raycast={() => null} castShadow>
        <meshStandardMaterial color={ASTRO.warmWhite} roughness={0.8} metalness={0.25} />
      </mesh>

      {/* 门槛 + 警示条 */}
      <mesh position={[x, FLOOR_TOP + 0.02, 0]} raycast={() => null}>
        <boxGeometry args={[0.26, 0.04, hz * 1.9]} />
        <meshStandardMaterial color={ASTRO.softGrey} roughness={0.7} metalness={0.4} />
      </mesh>
      <mesh position={[x + 0.06, FLOOR_TOP + 0.1, hz * 0.98]} raycast={() => null}>
        <boxGeometry args={[0.02, 0.08, hz * 1.9]} />
        <meshStandardMaterial color={ASTRO.orange} roughness={0.5} metalness={0.3} />
      </mesh>
    </group>
  )
}