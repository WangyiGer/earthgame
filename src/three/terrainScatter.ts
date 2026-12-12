/**
 * terrainScatter —— 碎石散布采样器（几何/高度场两种源）
 * =================================================================
 * 原文件丢失。LunaScatter 的调用契约是唯一权威：
 *   const src = source ? fromGeometry(source) : fromHeightGrid()
 *   scatter(src, kinds, { seed, maxSlope, exclude })
 *   → { byKind: Record<kindId, ScatterInstance[]>, stats }
 *
 * 三条拒绝线（与 LunaScatter 的注释一致）：
 *   ① exclude(x,z)       建设区/出生点/火箭/试验块
 *   ② 坡度 > kind.maxSlope（也受 opts.maxSlope 全局上限约束）
 *   ③ 与已收实例的平面距离 < kind.minDistance
 * 采样失败不是错误，只是没撒上；stats 会记录每类拒绝数供 E2E 断言。
 */
import * as THREE from 'three'
import { heightAt } from './terrainMath'

export interface ScatterKind {
  id: string
  count: number
  minDistance: number
  minScale: number
  maxScale: number
  maxSlope: number
  /** 埋入地表的比例（scale 的倍数）：0.52 = 一半埋进土里 */
  sink: number
  /** 最大倾角（弧度） */
  maxTilt: number
}

export interface ScatterInstance {
  position: THREE.Vector3
  quaternion: THREE.Quaternion
  scale: THREE.Vector3
  /** 0–1 的随机明度差，由 InstancedMesh 的 instanceColor 消费 */
  tint: number
}

export interface ScatterSource {
  heightAt(x: number, z: number): number
  /** 坡度模长（dy/dx, dy/dz 的合矢量长度） */
  slopeAt(x: number, z: number): number
  /** 可采样的平面半边长（米） */
  extent: number
}

export interface ScatterOptions {
  seed?: number
  /** 全局坡度上限，取与 kind.maxSlope 的较小值 */
  maxSlope?: number
  exclude?: (x: number, z: number) => boolean
}

export interface ScatterStats {
  total: number
  attempted: number
  rejectedSlope: number
  rejectedDistance: number
  rejectedExcluded: number
  ms: number
}

export interface ScatterResult {
  byKind: Record<string, ScatterInstance[]>
  stats: ScatterStats
}

/** mulberry32：可复现、够快、无依赖 */
export function createSeededRandom(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a += 0x6d2b79f5
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** 默认源：直接读 heightAt 高度场（细地形 220m） */
export function fromHeightGrid(): ScatterSource {
  const e = 0.45
  return {
    heightAt,
    slopeAt(x, z) {
      const dx = (heightAt(x + e, z) - heightAt(x - e, z)) / (2 * e)
      const dz = (heightAt(x, z + e) - heightAt(x, z - e)) / (2 * e)
      return Math.hypot(dx, dz)
    },
    extent: 106,
  }
}

/**
 * 几何源：对传入的地形 Mesh/Geometry 做向下射线求高。
 * 只在调用方显式传 source 时走这条路（LunaScene 默认不传）。
 */
export function fromGeometry(source: THREE.BufferGeometry | THREE.Mesh): ScatterSource {
  const isMesh = (source as THREE.Mesh).isMesh === true
  const geometry = isMesh ? (source as THREE.Mesh).geometry : (source as THREE.BufferGeometry)
  const mesh = isMesh
    ? (source as THREE.Mesh)
    : new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }))
  mesh.updateMatrixWorld(true)

  const box = new THREE.Box3().setFromObject(mesh)
  const top = box.max.y + 12
  const raycaster = new THREE.Raycaster()
  const origin = new THREE.Vector3()
  const dir = new THREE.Vector3(0, -1, 0)

  const sample = (x: number, z: number): number => {
    origin.set(x, top, z)
    raycaster.set(origin, dir)
    raycaster.far = top - box.min.y + 24
    const hit = raycaster.intersectObject(mesh, false)[0]
    return hit ? hit.point.y : box.min.y
  }

  const e = 0.45
  const extent = Math.max(Math.abs(box.min.x), Math.abs(box.max.x), Math.abs(box.min.z), Math.abs(box.max.z))
  return {
    heightAt: sample,
    slopeAt(x, z) {
      const dx = (sample(x + e, z) - sample(x - e, z)) / (2 * e)
      const dz = (sample(x, z + e) - sample(x, z - e)) / (2 * e)
      return Math.hypot(dx, dz)
    },
    extent: Math.max(4, extent),
  }
}

export function scatter(
  source: ScatterSource,
  kinds: ScatterKind[],
  opts: ScatterOptions = {},
): ScatterResult {
  const t0 = performance.now()
  const rnd = createSeededRandom(opts.seed ?? 0x5eed1234)
  const globalSlope = opts.maxSlope ?? Number.POSITIVE_INFINITY
  const exclude = opts.exclude
  const stats: ScatterStats = {
    total: 0,
    attempted: 0,
    rejectedSlope: 0,
    rejectedDistance: 0,
    rejectedExcluded: 0,
    ms: 0,
  }

  const byKind: Record<string, ScatterInstance[]> = {}
  const accepted: { x: number; z: number; d: number }[] = []

  for (const kind of kinds) {
    const list: ScatterInstance[] = []
    let distanceLevel = kind.minDistance
    const maxTries = Math.max(1, kind.count) * 24
    for (let tries = 0; tries < maxTries && list.length < kind.count; tries++) {
      stats.attempted++
      // 环形均匀采样：半径 sqrt(u) 让面积密度均匀
      const ang = rnd() * Math.PI * 2
      const rad = Math.sqrt(rnd()) * source.extent
      const x = Math.cos(ang) * rad
      const z = Math.sin(ang) * rad

      if (exclude?.(x, z)) {
        stats.rejectedExcluded++
        continue
      }
      const slope = source.slopeAt(x, z)
      if (slope > Math.min(kind.maxSlope, globalSlope)) {
        stats.rejectedSlope++
        continue
      }
      // 距离闸门：连续失败就逐步放宽，保证 count 能填满（原实现同策略）
      let tooClose = false
      for (const a of accepted) {
        if (Math.hypot(a.x - x, a.z - z) < distanceLevel) {
          tooClose = true
          break
        }
      }
      if (tooClose) {
        stats.rejectedDistance++
        if (stats.rejectedDistance % 40 === 0) distanceLevel = Math.max(0.6, distanceLevel * 0.82)
        continue
      }

      const s = kind.minScale + rnd() * Math.max(0, kind.maxScale - kind.minScale)
      const y = source.heightAt(x, z) - kind.sink * s
      const scale = new THREE.Vector3(s * (0.85 + rnd() * 0.3), s * (0.7 + rnd() * 0.45), s * (0.85 + rnd() * 0.3))

      const tiltAxis = new THREE.Vector3(rnd() * 2 - 1, 0, rnd() * 2 - 1)
      if (tiltAxis.lengthSq() < 1e-6) tiltAxis.set(1, 0, 0)
      tiltAxis.normalize()
      const tilt = rnd() * kind.maxTilt
      const qTilt = new THREE.Quaternion().setFromAxisAngle(tiltAxis, tilt)
      const qYaw = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rnd() * Math.PI * 2)

      list.push({
        position: new THREE.Vector3(x, y, z),
        quaternion: qTilt.multiply(qYaw),
        scale,
        tint: rnd(),
      })
      accepted.push({ x, z, d: kind.minDistance })
      stats.total++
    }
    byKind[kind.id] = list
  }

  stats.ms = performance.now() - t0
  return { byKind, stats }
}
