// §176 玩法空间博弈（AAA 红牌8）：邻接加成让「位置」成为真实决策。
// 纯函数，无 DOM/React/three。加成是纯增量乘数：无匹配邻接=1，不碰既有经济基线。
// 规则（同星球、已完工、曼哈顿距离≤ADJ_RANGE）：
//   太阳能毯 → 相邻打印站/冶炼带 产出 +15%（光伏直供工业）
//   打印站/冶炼带 → 相邻斗轮采矿场/水冰钻机 产出 +15%（就地取材）
//   聚变电站 → 相邻行星发动机 推力效率 +10%（冷却/供电就近，体现在产出乘数）
import { BUILDING_MAP } from './constants'
import { isCompletedFacility } from './workforce'
import type { Facility } from './types'

export const ADJ_RANGE = 3
export const ADJ_BONUS = 0.15

const POWER_TO_INDUSTRY: Record<string, string[]> = {
  luna_solar: ['luna_printer', 'earth_smelter'],
}
const INDUSTRY_TO_MINING: Record<string, string[]> = {
  luna_printer: ['luna_excavator', 'luna_drill'],
  earth_smelter: ['luna_excavator', 'luna_drill'],
}

function near(a: Facility, b: Facility): boolean {
  return a.planet === b.planet && Math.abs(a.gx - b.gx) + Math.abs(a.gy - b.gy) <= ADJ_RANGE
}

/** §181 M2 三连簇二阶加成：同星球≥3座已完工工业/采矿互相邻接→额外+10%。 */
export const CLUSTER_MIN = 3
export const CLUSTER_BONUS = 0.1
const CLUSTER_CATS = new Set(['industry', 'mining'])

/** 建造菜单用：该建筑的邻接加成规则文案（无规则返回 null）。 */
export function adjacencyHint(defId: string): string | null {
  const parts: string[] = []
  const targets = POWER_TO_INDUSTRY[defId] ?? INDUSTRY_TO_MINING[defId]
  if (targets) {
    const names = targets.map((id) => BUILDING_MAP[id]?.name).filter(Boolean)
    parts.push(`邻接加成：贴 ${names.join(' / ')} ≤${ADJ_RANGE} 格，自身产出 +${Math.round(ADJ_BONUS * 100)}%`)
  }
  if (CLUSTER_CATS.has(BUILDING_MAP[defId]?.category ?? '')) {
    parts.push(
      `簇加成：同星球 ${CLUSTER_MIN} 座工业/采矿互邻 ≤${ADJ_RANGE} 格，各自 +${Math.round(CLUSTER_BONUS * 100)}%`,
    )
  }
  return parts.length ? parts.join('；') : null
}

export function clusterMult(f: Facility, all: readonly Facility[]): number {
  const cat = BUILDING_MAP[f.defId]?.category
  if (!cat || !CLUSTER_CATS.has(cat)) return 1
  const peers = all.filter(
    (o) => o.uid !== f.uid && o.planet === f.planet && isCompletedFacility(o) && CLUSTER_CATS.has(BUILDING_MAP[o.defId]?.category ?? '') && near(f, o),
  )
  // 需要 f + ≥2 邻居 且邻居间也互邻（成簇而非链）
  if (peers.length < CLUSTER_MIN - 1) return 1
  const linked = peers.some((a, i) => peers.slice(i + 1).some((b) => near(a, b)))
  return linked ? 1 + CLUSTER_BONUS : 1
}

/** 设施的邻接产出乘数（≥1）。只数已完工邻居，避免施工中设施白嫖加成。 */
export function adjacencyMult(f: Facility, all: readonly Facility[]): number {
  let bonus = 0
  const industryTargets = POWER_TO_INDUSTRY[f.defId]
  const miningTargets = INDUSTRY_TO_MINING[f.defId]
  for (const o of all) {
    if (o.uid === f.uid || !isCompletedFacility(o) || !near(f, o)) continue
    if (industryTargets?.includes(o.defId)) bonus += ADJ_BONUS
    else if (miningTargets?.includes(o.defId)) bonus += ADJ_BONUS
  }
  return (1 + bonus) * clusterMult(f, all)
}