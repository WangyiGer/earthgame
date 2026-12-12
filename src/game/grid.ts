// §177 玩法空间博弈（AAA 红牌8）：电网半径——耗电设施距电源越远，输电效率越低。
// 纯函数，无 DOM/React/three。软衰减+下限：不造成硬停电，基线安全。
// 规则：小设施（耗电≤GRID_FREE_POWER）豁免；大工业设施距最近已完工电源
//   ≤GRID_FULL_RADIUS 格效率=1；超出后每格 -GRID_LOSS_PER_CELL，下限 GRID_MIN_EFF。
import { BUILDING_MAP } from './constants'
import { isCompletedFacility } from './workforce'
import type { Facility } from './types'

export const GRID_FREE_POWER = 10
export const GRID_FULL_RADIUS = 6
export const GRID_LOSS_PER_CELL = 0.03
export const GRID_MIN_EFF = 0.75
/** §181 M2 变电站/中继额外延伸半径（可投资解法）。 */
export const SUBSTATION_EXTEND = 6

const isGridNode = (defId: string): boolean =>
  (BUILDING_MAP[defId]?.power ?? 0) < 0 || defId === 'luna_substation'

/** 到最近已完工电网节点（电源/变电站）的曼哈顿距离；无节点返回 Infinity。 */
export function nearestSourceDist(f: Facility, all: readonly Facility[]): number {
  let best = Infinity
  for (const o of all) {
    if (o.uid === f.uid || o.planet !== f.planet || !isCompletedFacility(o)) continue
    if (!isGridNode(o.defId)) continue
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
  const hasSub = all.some((o) => o.planet === f.planet && o.defId === 'luna_substation' && isCompletedFacility(o))
  const radius = GRID_FULL_RADIUS + (hasSub ? SUBSTATION_EXTEND : 0)
  if (d <= radius) return 1
  return Math.max(GRID_MIN_EFF, 1 - (d - radius) * GRID_LOSS_PER_CELL)
}