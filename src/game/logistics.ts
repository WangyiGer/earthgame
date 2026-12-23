// §190 M2 物流距离吞吐衰减：质量加速器距最近电源/中继越远，弹射吞吐越低。
// 纯函数，无 DOM/React/three。软约束：近址=1 保基线；货运中继站=可投资解法（复用变电站模式）。
// 阶段 CT：复用按数组引用缓存的空间索引，只在已完工电源/中继节点中找最近距离。
import {
  anyRelayBuilt,
  logNodeIndicesFor,
  massDriverIndices,
  trackNodeCandidateVisited,
} from './spatialIndex'
import type { Facility, GameState } from './types'

export const LOG_FULL_RADIUS = 8
export const LOG_LOSS_PER_CELL = 0.03
export const LOG_MIN_EFF = 0.7
export const RELAY_EXTEND = 8

/** 加速器到最近已完工电源/中继的曼哈顿距离；无节点=Infinity。 */
export function logisticsDistance(driver: Facility, all: readonly Facility[]): number {
  let best = Infinity
  const nodes = logNodeIndicesFor(driver.planet, all)
  for (let i = 0; i < nodes.length; i++) {
    trackNodeCandidateVisited()
    const o = all[nodes[i]]
    if (o.uid === driver.uid) continue
    const d = Math.abs(o.gx - driver.gx) + Math.abs(o.gy - driver.gy)
    if (d < best) best = d
  }
  return best
}

/** 物流吞吐乘数：取全部已完工加速器的最优值（多 driver 不互相拖累）；无 driver=1。 */
export function logisticsMult(state: GameState): number {
  const facilities = state.facilities
  const driverIdx = massDriverIndices(facilities)
  if (!driverIdx.length) return 1
  // 与原实现一致：anyRelay 为全局已完工中继 some（不区分星球），索引缓存保持同一口径
  const hasRelay = anyRelayBuilt(facilities)
  const radius = LOG_FULL_RADIUS + (hasRelay ? RELAY_EXTEND : 0)
  let best = LOG_MIN_EFF
  for (let i = 0; i < driverIdx.length; i++) {
    const d = facilities[driverIdx[i]]
    const dist = logisticsDistance(d, facilities)
    const eff = dist <= radius ? 1 : Math.max(LOG_MIN_EFF, 1 - (dist - radius) * LOG_LOSS_PER_CELL)
    if (eff > best) best = eff
  }
  return best
}
