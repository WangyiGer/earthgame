import { describe, it, expect } from 'vitest'
import { adjacencyMult, clusterMult, CLUSTER_BONUS } from '../synergy'
import { transmissionEff, GRID_MIN_EFF, SUBSTATION_EXTEND, GRID_FULL_RADIUS } from '../grid'
import { noBuildCheck, LUNA_NO_BUILD } from '../zones'
import { BUILDING_MAP } from '../constants'
import { fac } from './helpers'

describe('M2 簇加成', () => {
  it('两两邻接无簇=原加成；三连互邻簇=+10%', () => {
    const a = fac('luna_printer', 'luna', { gx: 0, gy: 0 })
    const b = fac('luna_printer', 'luna', { gx: 2, gy: 0 })
    const c = fac('luna_excavator', 'luna', { gx: 1, gy: 1 })
    // a,b 互邻但无第三→无簇
    expect(clusterMult(a, [a, b])).toBe(1)
    // a,b,c 互邻成簇
    expect(clusterMult(a, [a, b, c])).toBe(1 + CLUSTER_BONUS)
    // 簇乘数并入 adjacencyMult
    expect(adjacencyMult(a, [a, b, c])).toBeGreaterThan(adjacencyMult(a, [a, b]))
  })
  it('非工业/采矿无簇', () => {
    const h = fac('luna_habitat', 'luna', { gx: 0, gy: 0 })
    expect(clusterMult(h, [h, fac('luna_habitat', 'luna', { gx: 1, gy: 0 }), fac('luna_habitat', 'luna', { gx: 0, gy: 1 })])).toBe(1)
  })
})

describe('M2 电网可投资·变电站', () => {
  it('远距工业无变电站=衰减；有变电站延伸半径=1', () => {
    const p = fac('luna_printer', 'luna', { gx: 0, gy: 0 })
    const src = fac('luna_solar', 'luna', { gx: GRID_FULL_RADIUS + 2, gy: 0 })
    expect(transmissionEff(p, [p, src])).toBeLessThan(1)
    const sub = fac('luna_substation', 'luna', { gx: GRID_FULL_RADIUS + 2, gy: 0 })
    // 变电站在 p 的延伸半径内（dist=8 ≤ 6+6）→=1
    expect(transmissionEff(p, [p, src, sub])).toBe(1)
    expect(SUBSTATION_EXTEND).toBeGreaterThan(0)
  })
  it('极远即使有变电站仍下限', () => {
    const p = fac('luna_printer', 'luna', { gx: 0, gy: 0 })
    const sub = fac('luna_substation', 'luna', { gx: 100, gy: 0 })
    expect(transmissionEff(p, [p, sub])).toBe(GRID_MIN_EFF)
  })
})

describe('M2 硬约束·禁建区', () => {
  it('禁建区内拒绝/区外允许/地球不受影响', () => {
    const def = BUILDING_MAP['luna_printer']
    const z = LUNA_NO_BUILD[0]
    expect(noBuildCheck(def, z.cx, z.cy).ok).toBe(false)
    expect(noBuildCheck(def, z.cx + z.r + 1, z.cy).ok).toBe(true)
    expect(noBuildCheck(BUILDING_MAP['earth_smelter'], z.cx, z.cy).ok).toBe(true)
  })
  it('种子/常用坐标不在禁建区（基线安全）', () => {
    const def = BUILDING_MAP['luna_printer']
    for (const [gx, gy] of [[-6, -4], [-3, -4], [0, 0], [-2, -4], [1, -4], [14, 8], [-14, 8], [12, 12], [20, 20]]) {
      expect(noBuildCheck(def, gx, gy).ok).toBe(true)
    }
  })
})