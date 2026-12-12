/**
 * ArchiveProxy —— 高模档案馆的远景低模代理（2026-12-12 重写）
 * 位置/尺度对齐 LunaHighArchive 的 7 座馆体，远距时给一个轮廓。
 */
import * as THREE from 'three'
import { walkGroundLuna } from '../terrainMath'

export interface ArchiveProxyProps {
  center?: [number, number]
}

const LAYOUT: { x: number; z: number; r: number; h: number }[] = [
  { x: 72, z: -112, r: 6, h: 12 },
  { x: 86, z: -104, r: 4.4, h: 9 },
  { x: 60, z: -100, r: 4, h: 8 },
  { x: 78, z: -128, r: 3.4, h: 7 },
  { x: 54, z: -124, r: 3.2, h: 6.4 },
  { x: 92, z: -122, r: 2.6, h: 5.4 },
  { x: 66, z: -136, r: 2.4, h: 5 },
]

export default function ArchiveProxy({ center = [72, -112] }: ArchiveProxyProps) {
  const cy = walkGroundLuna(center[0], center[1])
  const mat = new THREE.MeshStandardMaterial({ color: '#d2d5d8', roughness: 0.78, metalness: 0.12 })

  return (
    <group name="archive-proxy">
      {LAYOUT.map((b, i) => {
        const y = walkGroundLuna(b.x, b.z)
        return (
          <group key={i} position={[b.x, y, b.z]}>
            <mesh position={[0, b.h / 2, 0]} material={mat} raycast={() => null} castShadow={false} receiveShadow>
              <cylinderGeometry args={[b.r * 0.82, b.r, b.h, 12]} />
            </mesh>
            <mesh position={[0, b.h + 0.6, 0]} material={mat} raycast={() => null} castShadow={false} receiveShadow>
              <sphereGeometry args={[b.r * 0.86, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2]} />
            </mesh>
          </group>
        )
      })}
      {/* 中心参考：确保 center 处有落点，避免空组被视锥剔除时整体消失 */}
      <mesh position={[center[0], cy + 0.04, center[1]]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
        <circleGeometry args={[22, 24]} />
        <meshStandardMaterial color="#b8bbbe" roughness={0.95} />
      </mesh>
    </group>
  )
}
