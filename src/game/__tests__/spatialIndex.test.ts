import { describe, expect, it } from 'vitest'
import { BUILDING_MAP } from '../constants'
import { isCompletedFacility } from '../workforce'
import {
  GRID_FREE_POWER,
  GRID_FULL_RADIUS,
  GRID_LOSS_PER_CELL,
  GRID_MIN_EFF,
  SUBSTATION_EXTEND,
  nearestSourceDist,
  transmissionEff,
} from '../grid'
import {
  ADJ_BONUS,
  ADJ_RANGE,
  CLUSTER_BONUS,
  CLUSTER_MIN,
  adjacencyMult,
  clusterMult,
} from '../synergy'
import {
  LOG_FULL_RADIUS,
  LOG_LOSS_PER_CELL,
  LOG_MIN_EFF,
  RELAY_EXTEND,
  logisticsDistance,
  logisticsMult,
} from '../logistics'
import { resetSpatialIndexStats, spatialIndexStats } from '../spatialIndex'
import type { Facility, GameState } from '../types'
import { fac, mkState } from './helpers'

// ── 改造前朴素 O(N²) 原版参考实现（独立照抄原版数学，绝不调用被优化后的实现，用于逐位对拍）──
const refIsGridNode = (defId: string) => (BUILDING_MAP[defId]?.power ?? 0) < 0 || defId === 'luna_substation'
const refIsLogNode = (defId: string) => (BUILDING_MAP[defId]?.power ?? 0) < 0 || defId === 'luna_relay'

function refNearestSourceDist(f: Facility, all: readonly Facility[]): number {
  let best = Infinity
  for (const o of all) {
    if (o.uid === f.uid || o.planet !== f.planet || !isCompletedFacility(o)) continue
    if (!refIsGridNode(o.defId)) continue
    const d = Math.abs(o.gx - f.gx) + Math.abs(o.gy - f.gy)
    if (d < best) best = d
  }
  return best
}

function refTransmissionEff(f: Facility, all: readonly Facility[]): number {
  const def = BUILDING_MAP[f.defId]
  if (!def || def.power <= 0) return 1
  const heavy = def.category === 'industry' || def.category === 'mining' || def.power > GRID_FREE_POWER
  if (!heavy) return 1
  const d = refNearestSourceDist(f, all)
  const hasSub = all.some((o) => o.planet === f.planet && o.defId === 'luna_substation' && isCompletedFacility(o))
  const radius = GRID_FULL_RADIUS + (hasSub ? SUBSTATION_EXTEND : 0)
  if (d <= radius) return 1
  return Math.max(GRID_MIN_EFF, 1 - (d - radius) * GRID_LOSS_PER_CELL)
}

const refPowerToIndustry: Record<string, string[]> = { luna_solar: ['luna_printer', 'earth_smelter'] }
const refIndustryToMining: Record<string, string[]> = {
  luna_printer: ['luna_excavator', 'luna_drill'],
  earth_smelter: ['luna_excavator', 'luna_drill'],
}
const refClusterCats = new Set(['industry', 'mining'])
const refNear = (a: Facility, b: Facility) =>
  a.planet === b.planet && Math.abs(a.gx - b.gx) + Math.abs(a.gy - b.gy) <= ADJ_RANGE

function refClusterMult(f: Facility, all: readonly Facility[]): number {
  const cat = BUILDING_MAP[f.defId]?.category
  if (!cat || !refClusterCats.has(cat)) return 1
  const peers = all.filter(
    (o) =>
      o.uid !== f.uid &&
      o.planet === f.planet &&
      isCompletedFacility(o) &&
      refClusterCats.has(BUILDING_MAP[o.defId]?.category ?? '') &&
      refNear(f, o),
  )
  if (peers.length < CLUSTER_MIN - 1) return 1
  const linked = peers.some((a, i) => peers.slice(i + 1).some((b) => refNear(a, b)))
  return linked ? 1 + CLUSTER_BONUS : 1
}

function refAdjacencyMult(f: Facility, all: readonly Facility[]): number {
  let bonus = 0
  const industryTargets = refPowerToIndustry[f.defId]
  const miningTargets = refIndustryToMining[f.defId]
  for (const o of all) {
    if (o.uid === f.uid || !isCompletedFacility(o) || !refNear(f, o)) continue
    if (industryTargets?.includes(o.defId)) bonus += ADJ_BONUS
    else if (miningTargets?.includes(o.defId)) bonus += ADJ_BONUS
  }
  return (1 + bonus) * refClusterMult(f, all)
}

function refLogisticsDistance(driver: Facility, all: readonly Facility[]): number {
  let best = Infinity
  for (const o of all) {
    if (o.uid === driver.uid || o.planet !== driver.planet || !isCompletedFacility(o)) continue
    if (!refIsLogNode(o.defId)) continue
    const d = Math.abs(o.gx - driver.gx) + Math.abs(o.gy - driver.gy)
    if (d < best) best = d
  }
  return best
}

function refLogisticsMult(state: GameState): number {
  const drivers = state.facilities.filter((f) => f.defId === 'luna_massdriver' && isCompletedFacility(f))
  if (!drivers.length) return 1
  const hasRelay = state.facilities.some((f) => f.defId === 'luna_relay' && isCompletedFacility(f))
  const radius = LOG_FULL_RADIUS + (hasRelay ? RELAY_EXTEND : 0)
  let best = LOG_MIN_EFF
  for (const d of drivers) {
    const dist = refLogisticsDistance(d, state.facilities)
    const eff = dist <= radius ? 1 : Math.max(LOG_MIN_EFF, 1 - (dist - radius) * LOG_LOSS_PER_CELL)
    if (eff > best) best = eff
  }
  return best
}

function mulberry32(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function assertAllEquivalent(facilities: Facility[], label: string) {
  for (const f of facilities) {
    expect(Object.is(nearestSourceDist(f, facilities), refNearestSourceDist(f, facilities)), `${label} nearestSourceDist`).toBe(true)
    expect(Object.is(transmissionEff(f, facilities), refTransmissionEff(f, facilities)), `${label} transmissionEff`).toBe(true)
    expect(Object.is(clusterMult(f, facilities), refClusterMult(f, facilities)), `${label} clusterMult`).toBe(true)
    expect(Object.is(adjacencyMult(f, facilities), refAdjacencyMult(f, facilities)), `${label} adjacencyMult`).toBe(true)
    expect(Object.is(logisticsDistance(f, facilities), refLogisticsDistance(f, facilities)), `${label} logisticsDistance`).toBe(true)
  }
  expect(Object.is(logisticsMult(mkState({ facilities })), refLogisticsMult(mkState({ facilities })))).toBe(true)
}

const DEF_POOL = [
  'luna_solar',
  'luna_fusion',
  'luna_substation',
  'luna_battery',
  'luna_printer',
  'earth_smelter',
  'luna_excavator',
  'luna_drill',
  'luna_massdriver',
  'luna_relay',
  'luna_habitat',
  'luna_dome',
  'earth_engine',
  'earth_cooling',
]

describe('spatialIndex · 空间索引优化与原朴素实现逐位等价', () => {
  it('测试用建筑池全部存在于 BUILDING_MAP（确保覆盖真实分支而非未知键）', () => {
    for (const id of DEF_POOL) expect(BUILDING_MAP[id], id).toBeTruthy()
  })

  it('边界半径（ADJ=3/4、GRID=6/7、变电站后 12/13、LOG=8/9、中继后 16/17）与重复 uid 精确一致', () => {
    for (const d of [3, 4, 6, 7, 8, 9, 12, 13, 16, 17]) {
      const base = [
        fac('luna_printer', 'luna', { uid: 'p1', gx: 0, gy: 0, phase: 2 }),
        fac('luna_printer', 'luna', { uid: 'p2', gx: d, gy: 0, phase: 2 }),
        fac('luna_solar', 'luna', { uid: 's1', gx: 0, gy: d, phase: 1 }),
        fac('luna_solar', 'luna', { uid: 's2', gx: -d, gy: 0, phase: 1 }),
        fac('luna_excavator', 'luna', { uid: 'e1', gx: 1, gy: 1, phase: 1 }),
        fac('luna_massdriver', 'luna', { uid: 'm1', gx: 0, gy: 0, phase: 1 }),
      ]
      assertAllEquivalent(base, `d=${d} no-sub`)
      assertAllEquivalent(
        [...base, fac('luna_substation', 'luna', { uid: 'sub', gx: 50, gy: 50, phase: 2 }), fac('luna_relay', 'luna', { uid: 'rel', gx: -50, gy: 10, phase: 1 })],
        `d=${d} with-sub-relay`,
      )
    }
    // 重复 uid（如坏档或手工构造）时按 uid 自跳语义与原 for 循环一致
    const dup = [
      fac('luna_solar', 'luna', { uid: 'dup', gx: 0, gy: 0, phase: 1 }),
      fac('luna_solar', 'luna', { uid: 'dup', gx: 1, gy: 0, phase: 1 }),
      fac('luna_printer', 'luna', { uid: 'dup', gx: 2, gy: 0, phase: 2 }),
      fac('luna_printer', 'luna', { uid: 'other', gx: 2, gy: 1, phase: 2 }),
    ]
    assertAllEquivalent(dup, 'duplicate uid')
  })

  it('空数组 / 外部探针 f 不在 all 中 / 负数与非整数坐标 / 变电站放在 earth 等边角一致', () => {
    expect(nearestSourceDist(fac('luna_printer'), [])).toBe(Infinity)
    expect(logisticsDistance(fac('luna_massdriver'), [])).toBe(Infinity)
    expect(adjacencyMult(fac('luna_solar'), [])).toBe(1)
    expect(clusterMult(fac('luna_printer'), [])).toBe(1)

    const list = [
      fac('luna_substation', 'earth', { uid: 'earth-sub', gx: -3.5, gy: 2.25, phase: 2 }),
      fac('luna_printer', 'earth', { uid: 'ep1', gx: -3, gy: 2, phase: 2 }),
      fac('earth_smelter', 'earth', { uid: 'es1', gx: -2, gy: 2, phase: 3 }),
      fac('luna_solar', 'earth', { uid: 'esolar', gx: -5.5, gy: 2.5, phase: 1 }),
      fac('luna_relay', 'earth', { uid: 'erelay', gx: 2.5, gy: -4.5, phase: 1 }),
      fac('luna_massdriver', 'earth', { uid: 'em', gx: 8.25, gy: -4.25, phase: 1 }),
    ]
    assertAllEquivalent(list, 'negative/float coords + substation on earth')
    // f 是 all 之外的设施（不共享对象引用）也一致
    const external = fac('luna_solar', 'earth', { uid: 'external', gx: -3.2, gy: 2.1, phase: 1 })
    expect(Object.is(adjacencyMult(external, list), refAdjacencyMult(external, list))).toBe(true)
    expect(Object.is(transmissionEff(external, list), refTransmissionEff(external, list))).toBe(true)
    expect(Object.is(nearestSourceDist(external, list), refNearestSourceDist(external, list))).toBe(true)
  })

  it('300 组确定性随机场景（密集簇/稀疏网格/跨星球/施工中/多阶段）全部 Object.is 相等', () => {
    const rand = mulberry32(0x50c1a1)
    for (let iter = 0; iter < 300; iter++) {
      const n = Math.floor(rand() * 260)
      const dense = iter % 2 === 0
      const cx0 = Math.floor(rand() * 40 - 20)
      const cy0 = Math.floor(rand() * 40 - 20)
      const all: Facility[] = []
      for (let i = 0; i < n; i++) {
        const defId = DEF_POOL[Math.floor(rand() * DEF_POOL.length)]
        const planet = rand() < 0.62 ? 'luna' : 'earth'
        const def = BUILDING_MAP[defId]
        const phases = def?.phases ?? 1
        const rPhase = rand()
        const phase = rPhase < 0.18 ? 0 : rPhase < 0.3 ? Math.max(0, phases - 1) : phases
        const gx = dense
          ? cx0 + Math.floor(rand() * 10 - 5)
          : Math.floor(rand() * 160 - 80)
        const gy = dense
          ? cy0 + Math.floor(rand() * 10 - 5)
          : Math.floor(rand() * 160 - 80)
        const uid = rand() < 0.03 ? 'shared-uid' : `u-${iter}-${i}`
        all.push(fac(defId, planet, { uid, gx, gy, phase, level: ((i % 3) + 1) as 1 | 2 | 3 }))
      }
      // 抽取前若干 + 随机抽样元素作为查询 f（控制对拍总耗时）
      const probes = all.slice(0, Math.min(all.length, 60))
      for (const f of probes) {
        expect(Object.is(nearestSourceDist(f, all), refNearestSourceDist(f, all))).toBe(true)
        expect(Object.is(transmissionEff(f, all), refTransmissionEff(f, all))).toBe(true)
        expect(Object.is(clusterMult(f, all), refClusterMult(f, all))).toBe(true)
        expect(Object.is(adjacencyMult(f, all), refAdjacencyMult(f, all))).toBe(true)
        expect(Object.is(logisticsDistance(f, all), refLogisticsDistance(f, all))).toBe(true)
      }
      expect(Object.is(logisticsMult(mkState({ facilities: all })), refLogisticsMult(mkState({ facilities: all })))).toBe(true)
    }
  })

  it('不可变更新产生新数组引用后缓存自动失效，不会读到旧完工状态', () => {
    const base = [
      fac('luna_solar', 'luna', { uid: 's', gx: 20, gy: 0, phase: 1 }),
      fac('luna_printer', 'luna', { uid: 'p', gx: 0, gy: 0, phase: 2 }),
      fac('luna_printer', 'luna', { uid: 'p2', gx: 1, gy: 1, phase: 2 }),
    ]
    const beforeEff = transmissionEff(base[1], base)
    expect(beforeEff).toBeLessThan(1) // 最近电源 20 格远
    const next = [...base]
    next[0] = { ...next[0], gx: 1, gy: 0 } // COW 新元素、新数组
    expect(nearestSourceDist(next[1], next)).toBe(1)
    expect(transmissionEff(next[1], next)).toBe(1)
    expect(transmissionEff(next[1], next)).toBe(refTransmissionEff(next[1], next))
    expect(nearestSourceDist(base[1], base)).toBe(20) // 旧数组结果不受污染
  })

  it('确定性复杂度验证（无墙钟 flaky）：2000 稀疏设施下候选检查数远低于 O(N²)', () => {
    const rand = mulberry32(2000)
    const all: Facility[] = []
    for (let i = 0; i < 2000; i++) {
      const defId = i % 12 === 0 ? 'luna_solar' : i % 17 === 0 ? 'luna_massdriver' : DEF_POOL[(i * 7) % DEF_POOL.length]
      const planet = i % 2 === 0 ? 'luna' : 'earth'
      all.push(
        fac(defId, planet, {
          uid: `b-${i}`,
          gx: Math.floor(rand() * 1200 - 600),
          gy: Math.floor(rand() * 1200 - 600),
          phase: BUILDING_MAP[defId]?.phases ?? 1,
        }),
      )
    }
    resetSpatialIndexStats()
    const contrib = (v: number) => (Number.isFinite(v) ? v : -1000)
    const tOpt0 = performance.now()
    let sink = 0
    for (const f of all) {
      sink += contrib(transmissionEff(f, all)) + contrib(adjacencyMult(f, all)) + contrib(logisticsDistance(f, all))
    }
    const optMs = performance.now() - tOpt0
    const stats = { ...spatialIndexStats }

    const tNaive0 = performance.now()
    let sinkNaive = 0
    for (const f of all) {
      sinkNaive += contrib(refTransmissionEff(f, all)) + contrib(refAdjacencyMult(f, all)) + contrib(refLogisticsDistance(f, all))
    }
    const naiveMs = performance.now() - tNaive0
    expect(Math.abs(sink - sinkNaive)).toBeLessThan(1e-9)

    const naiveOpsPerPass = 2000 * 2000
    // 邻接候选检查远小于全表 N² 的 1/20（稀疏场景实际 < 1/100）
    expect(stats.neighborCandidatesVisited).toBeLessThan(naiveOpsPerPass / 20)
    // 电网/物流节点检查（只扫电源/中继等节点，不扫全部设施）远小于 N²
    expect(stats.gridOrLogNodeCandidatesVisited).toBeLessThan(naiveOpsPerPass / 4)
    console.info(
      `[spatialIndex benchmark N=2000] indexed=${optMs.toFixed(2)}ms vs naive=${naiveMs.toFixed(2)}ms (speedup ${(naiveMs / Math.max(optMs, 0.01)).toFixed(1)}x); ` +
        `neighborCandidates=${stats.neighborCandidatesVisited} (vs naive ${naiveOpsPerPass}), nodeCandidates=${stats.gridOrLogNodeCandidatesVisited}`,
    )
  })
})
