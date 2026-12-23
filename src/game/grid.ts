import { BUILDING_MAP } from './constants'
import type { Facility } from './types'
import {
  gridNodeIndicesFor,
  hasSubstationFor,
  trackNodeCandidateVisited,
} from './spatialIndex'

export const GRID_FREE_POWER = 10
export const GRID_FULL_RADIUS = 6
export const GRID_LOSS_PER_CELL = 0.03
export const GRID_MIN_EFF = 0.75
/** §181 M2 变电站/中继额外延伸半径（可投资解法）。 */
export const SUBSTATION_EXTEND = 6

/** 到最近已完工电网节点（电源/变电站）的曼哈顿距离；无节点返回 Infinity。 */
export function nearestSourceDist(f: Facility, all: readonly Facility[]): number {
  let best = Infinity
  // 索引预过滤「本星球 + 已完工 + 电网节点」候选，避免每次查询全表扫描所有生活/工业设施
  const nodes = gridNodeIndicesFor(f.planet, all)
  for (let i = 0; i < nodes.length; i++) {
    trackNodeCandidateVisited()
    const o = all[nodes[i]]
    if (o.uid === f.uid) continue
    const d = Math.abs(o.gx - f.gx) + Math.abs(o.gy - f.gy)
    if (d < best) best = d
  }
  return best
}

/** 输电效率（0.75–1）。生活/小设施豁免=1；工业/采矿或大耗电（>10MW）远距软衰减。 */
export function transmissionEff(f: Facility, all: readonly Facility[]): number {
  const def = BUILDING_MAP[f.defId]
  if (!def || def.power <= 0) return 1
  const heavy = def.category === 'industry' || def.category === 'mining' || def.power > GRID_FREE_POWER
  if (!heavy) return 1
  const d = nearestSourceDist(f, all)
  const hasSub = hasSubstationFor(f.planet, all)
  const radius = GRID_FULL_RADIUS + (hasSub ? SUBSTATION_EXTEND : 0)
  if (d <= radius) return 1
  return Math.max(GRID_MIN_EFF, 1 - (d - radius) * GRID_LOSS_PER_CELL)
}
