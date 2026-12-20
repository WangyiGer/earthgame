/**
 * ArchiveProxy —— 高模档案馆的远景低模代理（2026-12-12 重写）
 * 位置/尺度对齐 LunaHighArchive 的 7 座馆体，远距时给一个轮廓。
 *
 * 阶段 BY（远景代理渲染热点）· 合并为 3 mesh / 1 共享材质
 * ------------------------------------------------------------
 * 原实现每次渲染都 `new MeshStandardMaterial`（且 7 座 ×（圆柱 + 半球）= 14 mesh + 地面圆 1 = 15 mesh、
 * 14 份 Cylinder/Sphere 几何每次挂载重建）。位置 / 尺寸全是模块常量 `LAYOUT` → 模块级一次性合并：
 *   · 7 座圆柱 → 1 个几何（1 mesh）
 *   · 7 座半球穹顶 → 1 个几何（1 mesh）
 *   · 两个 mesh 共用 1 个模块级材质；地面参考圆保留 1 mesh
 * 15 mesh / 14 geometry → 3 mesh / 2 geometry，外观逐件等价。
 */
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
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

/** 馆体共享材质（模块级唯一实例：原实现每次渲染都会 new 一个） */
const PROXY_MAT = new THREE.MeshStandardMaterial({ color: '#d2d5d8', roughness: 0.78, metalness: 0.12 })

function mergeBucket(list: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const merged = mergeGeometries(list, false)
  list.forEach((g) => g.dispose())
  return merged ?? new THREE.BufferGeometry()
}

let proxyCache: { cyl: THREE.BufferGeometry; dome: THREE.BufferGeometry } | null = null
/** 7 座馆体烘焙到世界坐标：圆柱 1 几何 + 半球穹顶 1 几何（位置/尺寸与逐座 JSX 一一对应） */
function getProxyGeos() {
  if (proxyCache) return proxyCache
  const cyl: THREE.BufferGeometry[] = []
  const dome: THREE.BufferGeometry[] = []
  for (const b of LAYOUT) {
    const y = walkGroundLuna(b.x, b.z)
    cyl.push(new THREE.CylinderGeometry(b.r * 0.82, b.r, b.h, 12).translate(b.x, y + b.h / 2, b.z))
    dome.push(new THREE.SphereGeometry(b.r * 0.86, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2).translate(b.x, y + b.h + 0.6, b.z))
  }
  proxyCache = { cyl: mergeBucket(cyl), dome: mergeBucket(dome) }
  return proxyCache
}

const noRay = () => null

export default function ArchiveProxy({ center = [72, -112] }: ArchiveProxyProps) {
  const cy = walkGroundLuna(center[0], center[1])
  const geos = getProxyGeos()

  return (
    <group name="archive-proxy">
      <mesh geometry={geos.cyl} material={PROXY_MAT} raycast={noRay} receiveShadow />
      <mesh geometry={geos.dome} material={PROXY_MAT} raycast={noRay} receiveShadow />
      {/* 中心参考：确保 center 处有落点，避免空组被视锥剔除时整体消失 */}
      <mesh position={[center[0], cy + 0.04, center[1]]} rotation={[-Math.PI / 2, 0, 0]} raycast={noRay}>
        <circleGeometry args={[22, 24]} />
        <meshStandardMaterial color="#b8bbbe" roughness={0.95} />
      </mesh>
    </group>
  )
}