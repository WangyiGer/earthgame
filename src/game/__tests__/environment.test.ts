import { describe, it, expect } from 'vitest'
import { radiationMult, microMeteorImpact, microMeteorForecast } from '../pressure'
import { tick } from '../engine'
import { mkState, fac } from './helpers'
import type { GameState } from '../types'

describe('M1-B 辐射期（crew 产能窗口）', () => {
  it('窗口外=1（中性保基线）', () => {
    expect(radiationMult(mkState({ day: 5 }))).toBe(1)
    expect(radiationMult(mkState({ day: 25 }))).toBe(1)
  })
  it('窗口内（18–21天）降效 0.85', () => {
    expect(radiationMult(mkState({ day: 19 }))).toBe(0.85)
    expect(radiationMult(mkState({ day: 21 }))).toBe(0.85)
  })
  it('tick 接入：辐射期月面工位供给低于平静期', () => {
    const mk = (day: number) => mkState({ day, facilities: [fac('luna_solar'), fac('luna_habitat'), fac('luna_printer', 'luna', { gx: 2, gy: 0 })] })
    const calm = tick(mk(5), 0.01).state.resources.crew
    const storm = tick(mk(19), 0.01).state.resources.crew
    expect(storm).toBeLessThan(calm)
  })
})

describe('N-02 地球电网：地磁暴按聚变机组降额', () => {
  const gridState = (activeEvents: GameState['activeEvents'] = []) =>
    mkState({
      facilities: [
        fac('earth_underground', 'earth'),
        fac('earth_underground', 'earth'),
        fac('earth_underground', 'earth'),
        fac('earth_reactor', 'earth'),
        ...Array.from({ length: 16 }, () => fac('earth_smelter', 'earth')),
      ],
      resources: { ...mkState().resources, powerEarth: 60 },
      eventsEnabled: true,
      activeEvents,
    })

  it('平静期够电；地磁暴期间净出力 66MW 撑不住 128MW 负荷，电池被抽干', () => {
    const calm = tick(gridState(), 0.5).state
    const storm = tick(gridState([{ id: 'solar_storm_earth', startDay: 0, endDay: 5 }]), 0.5).state
    expect(calm.resources.powerEarth).toBe(60)
    expect(storm.resources.powerEarth).toBeLessThan(calm.resources.powerEarth)
  })
})

describe('M1-B 微陨石（可预报的耐久打击）', () => {
  it('预报：22–25天可见，其余=null', () => {
    expect(microMeteorForecast(mkState({ day: 23 }))).not.toBeNull()
    expect(microMeteorForecast(mkState({ day: 23 }))).toBeLessThanOrEqual(2)
    expect(microMeteorForecast(mkState({ day: 5 }))).toBeNull()
    expect(microMeteorForecast(mkState({ day: 26 }))).toBeNull()
  })
  it('25天打击恰一座已完工工业/采矿（不碰生活/地球/施工中）', () => {
    const s = mkState({
      day: 24.99,
      facilities: [
        fac('luna_printer'), fac('luna_excavator', 'luna', { gx: 3, gy: 0 }),
        fac('luna_habitat', 'luna', { gx: 6, gy: 0 }),
        fac('earth_smelter', 'earth'),
        fac('luna_drill', 'luna', { gx: 9, gy: 0, phase: 0 }),
      ],
    })
    const r = tick(s, 0.02) // 跨过 25 天
    const damaged = r.state.facilities.filter((f) => f.damaged)
    expect(damaged.length).toBe(1)
    expect(['luna_printer', 'luna_excavator']).toContain(damaged[0].defId)
  })
  it('每周期只打击一次（lastImpactCycle 守卫）', () => {
    const s = mkState({ day: 25.2, lastImpactCycle: 0, facilities: [fac('luna_printer')] })
    const ev: string[] = []
    microMeteorImpact(s, ev)
    expect(s.facilities.filter((f) => f.damaged).length).toBe(0)
    expect(ev.length).toBe(0)
  })
  it('跨周期重新武装（day 53 = 周期1）', () => {
    const s = mkState({ day: 52.99, lastImpactCycle: 0, facilities: [fac('luna_printer')] })
    const r = tick(s, 0.02)
    expect(r.state.facilities.filter((f) => f.damaged).length).toBe(1)
    expect(r.state.lastImpactCycle).toBe(1)
  })
  it('沙盒豁免（纯沙盒不失败）', () => {
    const s = mkState({ mode: 'sandbox', day: 24.99, facilities: [fac('luna_printer')] })
    const r = tick(s, 0.02)
    expect(r.state.facilities.filter((f) => f.damaged).length).toBe(0)
  })
})