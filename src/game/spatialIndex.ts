// 阶段 CT · 空间查询索引（纯函数模块，无 DOM/React/three）
// 目的：把电网半径(grid.ts)、邻接与成簇(synergy.ts)、物流距离(logistics.ts) 每次查询
// 都要全表扫描 O(N) 的做法，优化为按 `all` 数组引用缓存的 O(1) 索引 + 局部桶候选查询。
//
// 正确性前提（已核实仓库源码）：
//   store 与 engine 对 facilities 一律采用写时复制（buildQueue.ts patchFacility 先 slice 再替换对象；
//   engine.ts 完成度/active 变化用 map/slice 替换），引用不变即内容未变。
//   因此以 `all` 数组引用作为 WeakMap key 缓存索引，旧数组被替换后由 GC 自然回收、互不污染。
import { BUILDING_MAP } from './constants'
import { isCompletedFacility } from './workforce'

/** 邻接查询半径（与 synergy.ts ADJ_RANGE 保持一致，分桶内做精确曼哈顿复核） */
const NEAR_RADIUS = 3
/** 空间桶边长：取 4（>= NEAR_RADIUS=3，单次查询只覆盖 2~3×2~3 个桶） */
const BUCKET_CELL = 4

export interface SpatialIndexStats {
  /** 邻接/簇查询累计考察的局部候选元素数（用于确定性复杂度验证，非计时） */
  neighborCandidatesVisited: number
  /** 最近电网/物流节点累计考察的节点数 */
  gridOrLogNodeCandidatesVisited: number
  /** 缓存未命中触发的索引重建次数 */
  indexBuilds: number
}

export const spatialIndexStats: SpatialIndexStats = {
  neighborCandidatesVisited: 0,
  gridOrLogNodeCandidatesVisited: 0,
  indexBuilds: 0,
}

export function resetSpatialIndexStats(): void {
  spatialIndexStats.neighborCandidatesVisited = 0
  spatialIndexStats.gridOrLogNodeCandidatesVisited = 0
  spatialIndexStats.indexBuilds = 0
}

export const isGridNodeDef = (defId: string): boolean =>
  (BUILDING_MAP[defId]?.power ?? 0) < 0 || defId === 'luna_substation'

export const isLogNodeDef = (defId: string): boolean =>
  (BUILDING_MAP[defId]?.power ?? 0) < 0 || defId === 'luna_relay'

interface PlanetSpatial {
  gridNodeIndices: number[]
  logNodeIndices: number[]
  /** 本星球是否存在已完工变电站（与 grid.ts 原 all.some 条件等价） */
  hasSubstation: boolean
  /** 已完工设施的局部桶：key = `${floor(gx/CELL)},${floor(gy/CELL)}`，桶内为升序数组下标 */
  buckets: Map<string, number[]>
}

export interface SpatialIndex {
  length: number
  planets: Map<string, PlanetSpatial>
  driverIndices: number[]
  hasAnyRelay: boolean
}

const cache = new WeakMap<readonly unknown[], SpatialIndex>()

function bucketKey(cx: number, cy: number): string {
  return `${cx},${cy}`
}

export function getSpatialIndex(all: readonly unknown[]): SpatialIndex {
  const hit = cache.get(all)
  if (hit && hit.length === all.length) return hit

  spatialIndexStats.indexBuilds++
  const planets = new Map<string, PlanetSpatial>()
  const driverIndices: number[] = []
  let hasAnyRelay = false

  for (let i = 0; i < all.length; i++) {
    const o = all[i] as {
      defId: string
      planet: string
      gx: number
      gy: number
      phase: number
    }
    const completed = isCompletedFacility(o as Parameters<typeof isCompletedFacility>[0])
    const p = planets.get(o.planet) ?? {
      gridNodeIndices: [] as number[],
      logNodeIndices: [] as number[],
      hasSubstation: false,
      buckets: new Map<string, number[]>(),
    }

    if (completed) {
      if (isGridNodeDef(o.defId)) p.gridNodeIndices.push(i)
      if (isLogNodeDef(o.defId)) p.logNodeIndices.push(i)
      if (o.defId === 'luna_substation') p.hasSubstation = true
      if (Number.isFinite(o.gx) && Number.isFinite(o.gy)) {
        const key = bucketKey(Math.floor(o.gx / BUCKET_CELL), Math.floor(o.gy / BUCKET_CELL))
        const arr = p.buckets.get(key)
        if (arr) arr.push(i)
        else p.buckets.set(key, [i])
      }
      if (o.defId === 'luna_massdriver') driverIndices.push(i)
    }
    if (o.defId === 'luna_relay' && completed) hasAnyRelay = true
    planets.set(o.planet, p)
  }

  const built: SpatialIndex = { length: all.length, planets, driverIndices, hasAnyRelay }
  cache.set(all, built)
  return built
}

/** 到最近已完工电网节点的最小曼哈顿距离所需的候选下标（本星球 + 已完工 + 电网节点，升序） */
export function gridNodeIndicesFor(planet: string, all: readonly unknown[]): number[] {
  return getSpatialIndex(all).planets.get(planet)?.gridNodeIndices ?? []
}

/** 本星球是否存在已完工变电站（原 grid.ts hasSub 语义） */
export function hasSubstationFor(planet: string, all: readonly unknown[]): boolean {
  return getSpatialIndex(all).planets.get(planet)?.hasSubstation ?? false
}

export function logNodeIndicesFor(planet: string, all: readonly unknown[]): number[] {
  return getSpatialIndex(all).planets.get(planet)?.logNodeIndices ?? []
}

export function massDriverIndices(all: readonly unknown[]): number[] {
  return getSpatialIndex(all).driverIndices
}

export function anyRelayBuilt(all: readonly unknown[]): boolean {
  return getSpatialIndex(all).hasAnyRelay
}

/**
 * 返回本星球上距离 `(f.gx, f.gy)` 曼哈顿距离 ≤ NEAR_RADIUS 的已完工候选元素在原 `all` 中的下标。
 * 保证：① 下标严格升序（浮点 bonus 累加顺序与原 `for (const o of all)` 完全一致）；
 *       ② 每个元素至多出现一次（空间桶是互不重叠的划分）；
 *       ③ 仅排除 `isCompletedFacility(o)` 为 false 的元素（与邻接/簇原过滤条件一致，非完工节点永不加成效）。
 */
export function completedNeighborIndices(
  f: { planet: string; gx: number; gy: number },
  all: readonly unknown[],
): number[] {
  if (!Number.isFinite(f.gx) || !Number.isFinite(f.gy)) return []
  const p = getSpatialIndex(all).planets.get(f.planet)
  if (!p || p.buckets.size === 0) return []

  const cx0 = Math.floor((f.gx - NEAR_RADIUS) / BUCKET_CELL)
  const cx1 = Math.floor((f.gx + NEAR_RADIUS) / BUCKET_CELL)
  const cy0 = Math.floor((f.gy - NEAR_RADIUS) / BUCKET_CELL)
  const cy1 = Math.floor((f.gy + NEAR_RADIUS) / BUCKET_CELL)

  const cand: number[] = []
  for (let cx = cx0; cx <= cx1; cx++) {
    for (let cy = cy0; cy <= cy1; cy++) {
      const arr = p.buckets.get(bucketKey(cx, cy))
      if (arr) for (let k = 0; k < arr.length; k++) cand.push(arr[k])
    }
  }
  spatialIndexStats.neighborCandidatesVisited += cand.length
  if (cand.length > 1) cand.sort((a, b) => a - b)
  return cand
}

export function trackNodeCandidateVisited(): void {
  spatialIndexStats.gridOrLogNodeCandidatesVisited++
}
