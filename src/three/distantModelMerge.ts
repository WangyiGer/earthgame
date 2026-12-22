/**
 * 阶段 CD：远景模型（DistantModels）静态件合并（纯几何工具，无 React 组件 → 独立成文件避免 react-refresh 告警）。
 *
 * 12 台远景发动机 + 4 台远景转向机的地表挂载点由 EarthScene 给出（EarthRoot 局部系位姿），
 * 这里把各自的静态几何（发动机喷口基座、转向机基座、转向机常亮光环）按挂载矩阵烘焙后合成 1 个几何；
 * 逐帧改 opacity / scale 的动态件（辉光环、等离子光柱、待命光点、切向喷流）仍由组件渲染。
 */
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

export type DistantPlacement = { pos: [number, number, number]; quat: THREE.Quaternion; rotY: number }

/** 复刻场景图链：SurfacePlaced(pos, quat) → 组件 <group rotation=[0,rotY,0]> → mesh(position, rotation) */
function placementMatrix(p: DistantPlacement, local: [number, number, number], euler?: [number, number, number]) {
  const m = new THREE.Matrix4().compose(new THREE.Vector3(p.pos[0], p.pos[1], p.pos[2]), p.quat, new THREE.Vector3(1, 1, 1))
  m.multiply(new THREE.Matrix4().makeRotationY(p.rotY))
  m.multiply(new THREE.Matrix4().makeTranslation(local[0], local[1], local[2]))
  if (euler) m.multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(euler[0], euler[1], euler[2])))
  return m
}

function mergeBaked(parts: { geo: THREE.BufferGeometry; m: THREE.Matrix4 }[]): THREE.BufferGeometry {
  const baked = parts.map(({ geo, m }) => geo.applyMatrix4(m))
  const merged = mergeGeometries(baked, false)
  baked.forEach((g) => g.dispose())
  return merged ?? new THREE.BufferGeometry()
}

/** 远景发动机静态喷口基座 ×N → 1（原每台 1 个 CylinderGeometry(0.055, 0.085, 0.06, 8)，position [0, 0.035, 0]） */
export function buildDistantEngineBases(placements: DistantPlacement[]): THREE.BufferGeometry {
  return mergeBaked(placements.map((p) => ({ geo: new THREE.CylinderGeometry(0.055, 0.085, 0.06, 8), m: placementMatrix(p, [0, 0.035, 0]) })))
}

/** 远景转向机静态件：喷口基座 ×N → 1、常亮光环 ×N → 1（光环原为 RingGeometry(0.05, 0.067, 20) + rotation [-π/2, 0, 0]） */
export function buildDistantSteeringStatics(placements: DistantPlacement[]): { bases: THREE.BufferGeometry; rings: THREE.BufferGeometry } {
  return {
    bases: mergeBaked(placements.map((p) => ({ geo: new THREE.CylinderGeometry(0.07, 0.1, 0.055, 10), m: placementMatrix(p, [0, 0.03, 0]) }))),
    rings: mergeBaked(placements.map((p) => ({ geo: new THREE.RingGeometry(0.05, 0.067, 20), m: placementMatrix(p, [0, 0.065, 0], [-Math.PI / 2, 0, 0]) }))),
  }
}