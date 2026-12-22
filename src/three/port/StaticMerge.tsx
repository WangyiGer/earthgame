/* eslint-disable react-refresh/only-export-components -- 3D 零件/工具模块：组件与常量函数同文件导出，非 HMR 边界 */
/**
 * StaticMerge —— 港区静态几何合批（2026-12-12 重写）
 * ---------------------------------------------------------------
 * 原文件丢失。这里按 PortLaunchSite / PortUegBase 的调用契约重写：
 *   const parts: Part[] = [ box(...), cyl(...), cone(...), sphere(...), torus(...) ]
 *   <StaticMerge parts={parts} />
 *
 * 每个 helper 直接把变换烘进几何体（rotate → translate），
 * 然后按材质分组用 mergeGeometries 合成一件 mesh，避免上百个 draw call。
 */
import { useMemo } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

export type V3 = [number, number, number]
export type ShadowMode = 'cast' | 'recv' | 'both' | 'none'

export interface Part {
  geometry: THREE.BufferGeometry
  material: THREE.Material
  castShadow: boolean
  receiveShadow: boolean
}

const bake = (geo: THREE.BufferGeometry, pos: V3, rot?: V3) => {
  if (rot) {
    geo.rotateX(rot[0])
    geo.rotateY(rot[1])
    geo.rotateZ(rot[2])
  }
  geo.translate(pos[0], pos[1], pos[2])
  return geo
}

const flags = (mode: ShadowMode = 'both') => ({
  castShadow: mode === 'cast' || mode === 'both',
  receiveShadow: mode === 'recv' || mode === 'both',
})

export function box(pos: V3, size: V3, material: THREE.Material, shadow: ShadowMode = 'both', rot?: V3): Part {
  const geo = bake(new THREE.BoxGeometry(size[0], size[1], size[2]), pos, rot)
  return { geometry: geo, material, ...flags(shadow) }
}

export function cyl(
  pos: V3,
  rTop: number,
  rBottom: number,
  height: number,
  seg: number,
  material: THREE.Material,
  shadow: ShadowMode = 'both',
  rot?: V3,
  openEnded = false,
): Part {
  const geo = bake(new THREE.CylinderGeometry(rTop, rBottom, height, seg, 1, openEnded), pos, rot)
  return { geometry: geo, material, ...flags(shadow) }
}

export function cone(
  pos: V3,
  r: number,
  height: number,
  seg: number,
  material: THREE.Material,
  shadow: ShadowMode = 'both',
  rot?: V3,
): Part {
  const geo = bake(new THREE.ConeGeometry(r, height, seg), pos, rot)
  return { geometry: geo, material, ...flags(shadow) }
}

export function sphere(
  pos: V3,
  r: number,
  material: THREE.Material,
  shadow: ShadowMode = 'both',
  widthSeg = 16,
  heightSeg = 12,
  rot?: V3,
): Part {
  const geo = bake(new THREE.SphereGeometry(r, widthSeg, heightSeg), pos, rot)
  return { geometry: geo, material, ...flags(shadow) }
}

export function torus(
  pos: V3,
  R: number,
  tube: number,
  material: THREE.Material,
  shadow: ShadowMode = 'both',
  radialSeg = 12,
  tubularSeg = 48,
  rot?: V3,
): Part {
  const geo = bake(new THREE.TorusGeometry(R, tube, radialSeg, tubularSeg), pos, rot)
  return { geometry: geo, material, ...flags(shadow) }
}

export function StaticMerge({ parts }: { parts: Part[] }) {
  /** 按材质分组合批；同组几何属性必须一致，这里统一转非索引并只保留 position/normal/uv */
  const groups = useMemo(() => {
    const byMat = new Map<THREE.Material, Part[]>()
    for (const p of parts) {
      const arr = byMat.get(p.material) ?? []
      arr.push(p)
      byMat.set(p.material, arr)
    }
    const out: { geometry: THREE.BufferGeometry; material: THREE.Material; castShadow: boolean; receiveShadow: boolean }[] = []
    for (const [material, list] of byMat) {
      const cleaned = list.map(({ geometry }) => {
        const g = geometry.index ? geometry.toNonIndexed() : geometry.clone()
        const attrs: Record<string, THREE.BufferAttribute> = {}
        if (g.getAttribute('position')) attrs.position = g.getAttribute('position') as THREE.BufferAttribute
        if (g.getAttribute('normal')) attrs.normal = g.getAttribute('normal') as THREE.BufferAttribute
        if (g.getAttribute('uv')) attrs.uv = g.getAttribute('uv') as THREE.BufferAttribute
        const out = new THREE.BufferGeometry()
        for (const [k, v] of Object.entries(attrs)) out.setAttribute(k, v)
        return out
      })
      const merged = mergeGeometries(cleaned, false)
      if (!merged) continue
      out.push({
        geometry: merged,
        material,
        castShadow: list.some((p) => p.castShadow),
        receiveShadow: list.some((p) => p.receiveShadow),
      })
    }
    return out
  }, [parts])

  return (
    <group name="static-merge">
      {groups.map((g, i) => (
        <mesh
          key={i}
          geometry={g.geometry}
          material={g.material}
          castShadow={g.castShadow}
          receiveShadow={g.receiveShadow}
          raycast={() => null}
        />
      ))}
    </group>
  )
}

export default StaticMerge
