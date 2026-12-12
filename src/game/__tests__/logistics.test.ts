import { describe, it, expect } from 'vitest'
import { logisticsMult, logisticsDistance, LOG_MIN_EFF } from '../logistics'
import { tick } from '../engine'
import { mkState, fac } from './helpers'

describe('M2 物流距离吞吐衰减（软约束，中性=1）', () => {
  it('无加速器=1', () => {
    expect(logisticsMult(mkState())).toBe(1)
  })
  it('近电源≤8格=1（基线安全）', () => {
    const s = mkState({ facilities: [fac('luna_massdriver', 'luna', { gx: 0, gy: 0 }), fac('luna_solar', 'luna', { gx: 8, gy: 0 })] })
    expect(logisticsMult(s)).toBe(1)
  })
  it('远距衰减且有下限', () => {
    const mid = mkState({ facilities: [fac('luna_massdriver', 'luna', { gx: 0, gy: 0 }), fac('luna_solar', 'luna', { gx: 12, gy: 0 })] })
    const far = mkState({ facilities: [fac('luna_massdriver', 'luna', { gx: 0, gy: 0 }), fac('luna_solar', 'luna', { gx: 100, gy: 0 })] })
    const m = logisticsMult(mid)
    expect(m).toBeLessThan(1)
    expect(m).toBeGreaterThan(LOG_MIN_EFF)
    expect(logisticsMult(far)).toBe(LOG_MIN_EFF)
  })
  it('货运中继站扩半径（可投资解法）', () => {
    const base = [fac('luna_massdriver', 'luna', { gx: 0, gy: 0 }), fac('luna_solar', 'luna', { gx: 12, gy: 0 })]
    const withRelay = [...base, fac('luna_relay', 'luna', { gx: 12, gy: 0 })]
    expect(logisticsMult(mkState({ facilities: withRelay }))).toBe(1)
    expect(logisticsMult(mkState({ facilities: base }))).toBeLessThan(1)
  })
  it('取最近加速器（多driver不互相拖累）', () => {
    const s = mkState({
      facilities: [
        fac('luna_massdriver', 'luna', { gx: 0, gy: 0 }),
        fac('luna_massdriver', 'luna', { gx: 40, gy: 40 }),
        fac('luna_solar', 'luna', { gx: 0, gy: 4 }),
      ],
    })
    expect(logisticsMult(s)).toBe(1)
    expect(logisticsDistance(s.facilities[0], s.facilities)).toBe(4)
  })
  it('tick 接入：近址出货 > 远址出货', () => {
    const mk = (gx: number) => mkState({
      facilities: [fac('luna_massdriver', 'luna', { gx, gy: 0 }), fac('luna_solar', 'luna', { gx: 0, gy: 0 }), fac('luna_habitat', 'luna', { gx: 5, gy: 5 })],
      resources: { ...mkState().resources, he3: 200, power: 100 },
    })
    const near = tick(mk(4), 1).state.stats.he3Shipped
    const far = tick(mk(40), 1).state.stats.he3Shipped
    expect(near).toBeGreaterThan(far)
    expect(far).toBeGreaterThan(0)
  })
})