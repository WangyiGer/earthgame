import { describe, it, expect } from 'vitest'
import { transmissionEff, nearestSourceDist, GRID_FULL_RADIUS, GRID_MIN_EFF } from '../grid'
import { mkState, fac } from './helpers'

describe('grid 电网半径', () => {
  it('小设施豁免=1', () => {
    const s = mkState({ facilities: [fac('luna_habitat', 'luna', { gx: 0, gy: 0 })] })
    expect(transmissionEff(s.facilities[0], s.facilities)).toBe(1)
  })
  it('大工业近电源=1', () => {
    const p = fac('luna_printer', 'luna', { gx: 0, gy: 0 })
    const src = fac('luna_solar', 'luna', { gx: GRID_FULL_RADIUS, gy: 0 })
    expect(transmissionEff(p, [p, src])).toBe(1)
  })
  it('远距软衰减且有下限', () => {
    const p = fac('luna_printer', 'luna', { gx: 0, gy: 0 })
    const mid = fac('luna_solar', 'luna', { gx: GRID_FULL_RADIUS + 2, gy: 0 })
    const far = fac('luna_solar', 'luna', { gx: 100, gy: 0 })
    const eMid = transmissionEff(p, [p, mid])
    expect(eMid).toBeLessThan(1)
    expect(eMid).toBeGreaterThan(GRID_MIN_EFF)
    expect(transmissionEff(p, [p, far])).toBe(GRID_MIN_EFF)
  })
  it('无电源=下限；异星电源不计', () => {
    const p = fac('luna_printer', 'luna', { gx: 0, gy: 0 })
    expect(transmissionEff(p, [p])).toBe(GRID_MIN_EFF)
    const earthSrc = fac('luna_solar', 'earth', { gx: 0, gy: 0 })
    expect(transmissionEff(p, [p, earthSrc])).toBe(GRID_MIN_EFF)
  })
  it('nearestSourceDist 取最近已完工电源', () => {
    const p = fac('luna_printer', 'luna', { gx: 0, gy: 0 })
    const a = fac('luna_solar', 'luna', { gx: 8, gy: 0 })
    const b = fac('luna_fusion', 'luna', { gx: 3, gy: 0 })
    const building = fac('luna_solar', 'luna', { gx: 1, gy: 0, phase: 0 })
    expect(nearestSourceDist(p, [p, a, b, building])).toBe(3)
  })
})