import { describe, it, expect } from 'vitest'
import { tick } from '../engine'
import { mkState, fac } from './helpers'

describe('M1 压力下的 active 语义（停摆可恢复，维修变必需）', () => {
  it('断供≥3天工业停摆 active=false', () => {
    const s = mkState({
      stress: { luna: 4, earth: 0 },
      phases: { luna: 0.75, earth: 0.3 }, // 月夜：光伏零输出
      facilities: [fac('luna_solar'), fac('luna_habitat', 'luna', { gx: 5, gy: 5 }), fac('luna_printer', 'luna', { gx: 2, gy: 0 })],
      resources: { ...mkState().resources, power: 0, crew: 20 },
    })
    const r = tick(s, 0.01)
    const printer = r.state.facilities.find((f) => f.defId === 'luna_printer')!
    expect(printer.active).toBe(false)
  })
  it('供电恢复后 active 回 true（非永久损坏）', () => {
    const s = mkState({
      stress: { luna: 0, earth: 0 },
      facilities: [fac('luna_solar'), fac('luna_printer', 'luna', { gx: 2, gy: 0 })],
      resources: { ...mkState().resources, power: 100 },
    })
    const r = tick(s, 0.01)
    const printer = r.state.facilities.find((f) => f.defId === 'luna_printer')!
    expect(printer.active).toBe(true)
  })
  it('损毁设施即使供电也 active=false（维修必需）', () => {
    const s = mkState({
      facilities: [fac('luna_solar'), fac('luna_printer', 'luna', { gx: 2, gy: 0, damaged: true })],
      resources: { ...mkState().resources, power: 100 },
    })
    const r = tick(s, 0.01)
    const printer = r.state.facilities.find((f) => f.defId === 'luna_printer')!
    expect(printer.active).toBe(false)
  })
})