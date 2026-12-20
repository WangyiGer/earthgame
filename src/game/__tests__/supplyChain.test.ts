// 断供链 × 电池缓冲（2026-12-20 模拟台修复回归）。
// 修复前 stress 按 supply<demand 累计：光伏基地一入夜就进降效 / 损毁链，蓄电池形同虚设；
// 损毁又是电平触发，持续断供期间抢修好的设施下一个 tick 再坏。
import { describe, it, expect } from 'vitest'
import { tick, repairFacility } from '../engine'
import { supplyMult, crossesDamageThreshold, STRESS_DAMAGE_GRACE_DAYS } from '../pressure'
import type { GameState } from '../types'
import { mkState, fac } from './helpers'

/** 月夜（phase 0.6）光伏基地：居住舱 + 打印站 + 采矿场，夜间需求 16MW；储能由 resources/capacities.power 给定。
 *  起始第 30 天：避开开局保护期（<28）、微陨石日（每周期第 25 天）与辐射期（第 18–21 天）。 */
const night = (over: Partial<GameState> = {}): GameState =>
  mkState({
    day: 30,
    phases: { luna: 0.6, earth: 0.3 },
    eventsEnabled: false,
    facilities: [
      fac('luna_solar'),
      fac('luna_habitat'),
      fac('luna_printer', 'luna', { gx: 3, gy: 0 }),
      fac('luna_excavator', 'luna', { gx: 5, gy: 0 }),
    ],
    resources: { ...mkState().resources, power: 500, he3: 0 },
    capacities: { ...mkState().capacities, power: 500 },
    ...over,
  })

const noBattery = { resources: { ...mkState().resources, power: 0, he3: 0 }, capacities: { ...mkState().capacities, power: 0 } }
const uidOf = (s: GameState, defId: string): string => s.facilities.find((f) => f.defId === defId)?.uid ?? ''
const damagedIds = (s: GameState): string[] => s.facilities.filter((f) => f.damaged).map((f) => f.defId).sort()
const run = (s: GameState, days: number): GameState => {
  for (let i = 0; i < days; i++) s = tick(s, 1).state
  return s
}

describe('断供链 · 电池缓冲期不算断供', () => {
  it('储能够用：整夜满产，stress 恒 0，不降效不损毁', () => {
    const s = run(night(), 8)
    expect(s.stress?.luna).toBe(0)
    expect(supplyMult(s, 'luna')).toBe(1)
    // 满产：采矿场 2/s × 2s/天 × 8 天 = 32t（降效 ×0.7 只剩 22.4）
    expect(s.resources.he3).toBeCloseTo(32, 5)
    expect(damagedIds(s)).toEqual([])
  })

  it('储能耗尽才开始计时：降效 → 停摆 → 跨越阈值时击穿一次', () => {
    let s = night({ resources: { ...mkState().resources, power: 10, he3: 0 } })
    s = run(s, 1)
    expect(s.stress?.luna).toBeCloseTo(1, 5)
    expect(supplyMult(s, 'luna')).toBe(0.7)
    // 断供首日 ×0.7：1 天只出 2 × 2 × 0.7 = 2.8t
    expect(s.resources.he3).toBeCloseTo(2.8, 5)
    s = run(s, 2)
    expect(supplyMult(s, 'luna')).toBe(0)
    expect(damagedIds(s)).toEqual([])
    s = run(s, 2)
    expect(damagedIds(s)).toEqual([])
    s = run(s, 1)
    expect(damagedIds(s)).toEqual(['luna_excavator', 'luna_printer'])
  })

  it('持续断供期间抢修好的设施不会原地再坏', () => {
    let s = run(night(noBattery), 6)
    expect(damagedIds(s)).toHaveLength(2)
    s = repairFacility(s, uidOf(s, 'luna_printer'))
    s = run(s, 10)
    expect(s.facilities.find((f) => f.defId === 'luna_printer')?.damaged).toBe(false)
    expect(s.facilities.find((f) => f.defId === 'luna_excavator')?.damaged).toBe(true)
  })

  it('开局保护期（首个昼夜周期）内只降效 / 停摆，不损毁', () => {
    const s = run(night({ ...noBattery, day: 5 }), 10)
    expect(s.stress?.luna).toBe(10)
    expect(supplyMult(s, 'luna')).toBe(0)
    expect(damagedIds(s)).toEqual([])
    expect(crossesDamageThreshold(5, 6, STRESS_DAMAGE_GRACE_DAYS)).toBe(true)
    // 已在阈值之上不重复触发；保护期内不触发
    expect(crossesDamageThreshold(6, 7, STRESS_DAMAGE_GRACE_DAYS)).toBe(false)
    expect(crossesDamageThreshold(5, 6, STRESS_DAMAGE_GRACE_DAYS - 1)).toBe(false)
  })

  it('沙盒不失败：真实断供只停摆，不损毁', () => {
    const s = run(night({ ...noBattery, mode: 'sandbox' }), 9)
    expect(s.stress?.luna).toBe(9)
    expect(supplyMult(s, 'luna')).toBe(0)
    expect(damagedIds(s)).toEqual([])
  })

  it('白天恢复供电后 stress 归零、产能回满', () => {
    let s = run(night({ resources: { ...mkState().resources, power: 10, he3: 0 } }), 2)
    expect(supplyMult(s, 'luna')).toBe(0.7)
    // 天亮 + 补一块太阳能毯（单块 12MW 带不动 16MW 需求）
    s = run({ ...s, phases: { luna: 0.2, earth: 0.3 }, facilities: [...s.facilities, fac('luna_solar', 'luna', { gx: -6, gy: -6 })] }, 1)
    expect(s.stress?.luna).toBe(0)
    expect(supplyMult(s, 'luna')).toBe(1)
  })
})
