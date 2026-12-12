import * as THREE from 'three'

/**
 * 地球球面网格数学
 * ----------------------------------------------------------------
 * 地球是 R=EARTH_R 的球体；地表建筑用经纬度网格：
 *   - gx 经度方向网格，gx ∈ [-HALF_LON, HALF_LON)，覆盖一圈 360°
 *   - gy 纬度方向网格，gy ∈ [-HALF_LAT, HALF_LAT]，覆盖约 ±60°
 *     （电影里发动机集中在温带与赤道，极区不建地表设施）
 * 每格角 = 360° / LON_SEGMENTS（7.5°）。
 */

export const EARTH_R = 8

/** 经度方向一圈的网格数（每格 7.5°） */
export const LON_SEGMENTS = 48
/** 纬度方向从 -60° 到 +60° 的网格数 */
export const LAT_SEGMENTS = 32
/** 每格对应的弧度 */
export const CELL_ANGLE = (Math.PI * 2) / LON_SEGMENTS

export const HALF_LON = LON_SEGMENTS / 2 // 24
export const HALF_LAT = Math.floor(LAT_SEGMENTS / 2) // 16

/** 纬度范围（弧度），约 ±60° */
export const LAT_LIMIT = Math.PI / 3

/** 网格 (gx, gy) → 经纬度（弧度）。经度 0 取在 +X 轴，纬度 0 为赤道。 */
export function gridToLonLat(gx: number, gy: number): { lon: number; lat: number } {
  const lon = gx * CELL_ANGLE
  const lat = (gy / HALF_LAT) * LAT_LIMIT
  return { lon, lat }
}

/** 经纬度 → 地球表面三维坐标（半径 r） */
export function lonLatToPos(lon: number, lat: number, r = EARTH_R): [number, number, number] {
  const y = Math.sin(lat)
  const c = Math.cos(lat)
  return [r * c * Math.cos(lon), r * y, r * c * Math.sin(lon)]
}

/**
 * 球面下沉修正（贴合地球曲率）。
 * 平面切点（锚点）在球面最高处，距锚点水平距离 d 处的球面会下沉
 * ≈ d²/(2R)（凸球面）。放在切平面上的平面建筑群若不下沉，
 * 边缘会悬空（跨度越大越明显，视觉上"浮在地球上方"）。
 * 传入建筑中心到锚点的距离 d，返回应下沉的 y 偏移（负值）。
 */
export function sinkY(d: number, R = EARTH_R): number {
  return -(d * d) / (2 * R)
}

/** 网格 → 球面坐标（便捷封装） */
export function gridToSphere(gx: number, gy: number, r = EARTH_R): [number, number, number] {
  const { lon, lat } = gridToLonLat(gx, gy)
  return lonLatToPos(lon, lat, r)
}

const UP = new THREE.Vector3(0, 1, 0)
const NORTH = new THREE.Vector3(0, 0, 1)

/**
 * 让模型在球面上"贴地"：
 * 局部 +Y 对齐径向法线（竖直向上）；局部 +Z 指向经线的北方（沿纬度增大方向）。
 */
export function surfaceQuaternion(pos: [number, number, number]): THREE.Quaternion {
  const normal = new THREE.Vector3(pos[0], pos[1], pos[2]).normalize()
  const q = new THREE.Quaternion().setFromUnitVectors(UP, normal)
  // 世界北极（+Y）在该点切平面上的投影 = 朝向北方的切线
  const worldNorth = new THREE.Vector3(0, 1, 0)
  const tangentNorth = worldNorth
    .clone()
    .sub(normal.clone().multiplyScalar(worldNorth.dot(normal)))
    .normalize()
  // 补偿绕法线扭转，使局部 +Z 朝北
  const localZ = NORTH.clone().applyQuaternion(q)
  const twist = new THREE.Quaternion().setFromUnitVectors(localZ, tangentNorth)
  return twist.multiply(q)
}

/**
 * 球面交点（世界坐标）→ 反算网格 (gx, gy)。
 * 与放置点击配合：射线命中地球球面上的点，反推最近网格。
 */
export function posToGrid(x: number, y: number, z: number): { gx: number; gy: number; lon: number; lat: number } {
  const v = new THREE.Vector3(x, y, z).normalize()
  const lon = Math.atan2(v.z, v.x)
  const lat = Math.asin(THREE.MathUtils.clamp(v.y, -1, 1))
  let gx = Math.round(lon / CELL_ANGLE)
  if (gx <= -HALF_LON) gx = HALF_LON - 1
  const gy = THREE.MathUtils.clamp(Math.round((lat / LAT_LIMIT) * HALF_LAT), -HALF_LAT, HALF_LAT)
  return { gx, gy, lon, lat }
}

/** 该网格是否在可建造纬度带内（±60°） */
export function latBuildable(gy: number): boolean {
  const { lat } = gridToLonLat(0, gy)
  return Math.abs(lat) <= LAT_LIMIT + CELL_ANGLE * 0.5
}
