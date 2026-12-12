import { describe, it, expect } from 'vitest'
import { adjacencyMult, adjacencyHint, ADJ_RANGE, ADJ_BONUS, CLUSTER_BONUS } from '../synergy'
import { mkState, fac } from './helpers'

describe('synergy 邻接加成', () => {
  it('无邻接=1', () => {
    const s = mkState({ facilities: [fac('luna_solar', 'luna', { gx: 0, gy: 0 })] })
    expect(adjacencyMult(s.facilities[0], s.facilities)).toBe(1)
  })
  it('solar 相邻 printer +15%', () => {
    const a = fac('luna_solar', 'luna', { gx: 0, gy: 0 })
    const b = fac('luna_printer', 'luna', { gx: 2, gy: 0 })
    expect(adjacencyMult(a, [a, b])).toBe(1 + ADJ_BONUS)
  })
  it('printer 相邻 excavator +15%', () => {
    const a = fac('luna_printer', 'luna', { gx: 0, gy: 0 })
    const b = fac('luna_excavator', 'luna', { gx: 0, gy: 3 })
    expect(adjacencyMult(a, [a, b])).toBe(1 + ADJ_BONUS)
  })
  it('超距/异星/施工中 不加成', () => {
    const a = fac('luna_solar', 'luna', { gx: 0, gy: 0 })
    expect(adjacencyMult(a, [a, fac('luna_printer', 'luna', { gx: ADJ_RANGE + 1, gy: 0 })])).toBe(1)
    expect(adjacencyMult(a, [a, fac('luna_printer', 'earth', { gx: 0, gy: 0 })])).toBe(1)
    expect(adjacencyMult(a, [a, fac('luna_printer', 'luna', { gx: 1, gy: 0, phase: 0 })])).toBe(1)
  })
  it('产出乘数：相邻 > 孤立（接入 mul）', () => {
    const solarN = fac('luna_solar', 'luna', { gx: 0, gy: 0 })
    const printerN = fac('luna_printer', 'luna', { gx: 2, gy: 0 })
    const solarF = fac('luna_solar', 'luna', { gx: 0, gy: 0 })
    const printerF = fac('luna_printer', 'luna', { gx: 20, gy: 20 })
    // 规则方向：solar 相邻 printer → solar 自身产出 +15%
    expect(adjacencyMult(solarN, [solarN, printerN])).toBeGreaterThan(adjacencyMult(solarF, [solarF, printerF]))
    // 集成（乘数接入 tick 产出）由 economy/4paths e2e 验证；此处隔离断言纯函数，避免 crew/电力/随机耦合。
  })
  it('建造提示同时给出两两规则与三连簇规则', () => {
    const printer = adjacencyHint('luna_printer')
    expect(printer).toContain('邻接加成')
    expect(printer).toContain('簇加成')
    expect(printer).toContain('3 座工业/采矿')
    const solar = adjacencyHint('luna_solar')
    expect(solar).toContain('邻接加成')
    expect(solar).not.toContain('簇加成')
    expect(adjacencyHint('luna_habitat')).toBeNull()
  })
  it('三连互邻 +10%，链式不触发', () => {
    const a = fac('luna_printer', 'luna', { gx: 0, gy: 0 })
    const b = fac('luna_printer', 'luna', { gx: 1, gy: 1 })
    const c = fac('luna_printer', 'luna', { gx: 2, gy: 0 })
    const triangle = [a, b, c]
    for (const f of triangle) expect(adjacencyMult(f, triangle)).toBe(1 + CLUSTER_BONUS)

    const l1 = fac('luna_printer', 'luna', { gx: 0, gy: 0 })
    const l2 = fac('luna_printer', 'luna', { gx: 3, gy: 0 })
    const l3 = fac('luna_printer', 'luna', { gx: 6, gy: 0 })
    const line = [l1, l2, l3]
    for (const f of line) expect(adjacencyMult(f, line)).toBe(1)
  })
})