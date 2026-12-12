// §190 M2 物流距离吞吐衰减：质量加速器距最近电源/中继越远，弹射吞吐越低。
// 纯函数，无 DOM/React/three。软约束：近址=1 保基线；货运中继站=可投资解法（复用变电站模式）。
import { isCompletedFacility } from './workforce'
import { BUILDING_MAP } from './constants'
import type { Facility, GameState } from './types'

export const LOG_FULL_RADIUS = 8
export const LOG_LOSS_PER_CELL = 0.03
export const LOG_MIN_EFF = 0.7
export const RELAY_EXTEND = 8

const isLogNode = (defId: string): boolean =>
  (BUILDING_MAP[defId]?.power ?? 0) < 0 || defId === 'luna_relay'

/** 加速器到最近已完工电源/中继的曼哈顿距离；无节点=Infinity。 */
export function logisticsDistance(driver: Facility, all: readonly Facility[]): number {
  let best = Infinity
  for (const o of all) {
    if (o.uid === driver.uid || o.planet !== driver.planet || !isCompletedFacility(o)) continue
    if (!isLogNode(o.defId)) continue
    const d = Math.abs(o.gx - driver.gx) + Math.abs(o.gy - driver.gy)
    if (d < best) best = d
  }
  return best
}

/** 物流吞吐乘数：取全部已完工加速器的最优值（多 driver 不互相拖累）；无 driver=1。 */
export function logisticsMult(state: GameState): number {
  const drivers = state.facilities.filter((f) => f.defId === 'luna_massdriver' && isCompletedFacility(f))
  if (!drivers.length) return 1
  const hasRelay = state.facilities.some((f) => f.defId === 'luna_relay' && isCompletedFacility(f))
  const radius = LOG_FULL_RADIUS + (hasRelay ? RELAY_EXTEND : 0)
  let best = LOG_MIN_EFF
  for (const d of drivers) {
    const dist = logisticsDistance(d, state.facilities)
    const eff = dist <= radius ? 1 : Math.max(LOG_MIN_EFF, 1 - (dist - radius) * LOG_LOSS_PER_CELL)
    if (eff > best) best = eff
  }
  return best
}