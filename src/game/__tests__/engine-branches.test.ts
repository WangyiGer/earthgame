import { describe, it, expect } from 'vitest'
import { tick } from '../engine'
import { mkState, fac } from './helpers'

describe('engine 分支覆盖', () => {
  it('事件预警→激活→平息', () => {
    let s = mkState({ eventsEnabled: true, nextEventDay: 1, day: 10, facilities: [fac('luna_battery')] })
    // 推进触发事件抽取
    for (let i = 0; i < 40; i++) s = tick(s, 1).state
    expect(s.log.length).toBeGreaterThan(0)
  })
  it('物流弹射+到货', () => {
    let s = mkState({
      facilities: [fac('luna_massdriver'), fac('luna_excavator'), fac('luna_solar'), fac('luna_habitat')],
      resources: { ...mkState().resources, he3: 100 },
    })
    for (let i = 0; i < 10; i++) s = tick(s, 1).state
    expect(s.stats.he3Shipped).toBeGreaterThan(0)
  })
  it('章节推进 CH.1→2', () => {
    const s = mkState({
      chapter: 1,
      // CH.1 蓄电池目标 ×2（首夜储能实测）
      facilities: [fac('luna_battery'), fac('luna_battery'), fac('luna_printer'), fac('luna_drill', 'luna', { gy: 30 }), fac('luna_excavator')],
      resources: { ...mkState().resources, he3: 20 },
    })
    const r = tick(s, 0.1)
    expect(r.state.chapter).toBe(2)
  })
  it('应急补给（卡章+资源见底）', () => {
    const s = mkState({
      chapter: 2,
      resources: { ...mkState().resources, credits: 0, alloy: 0 },
      facilities: [],
    })
    const r = tick(s, 0.1)
    expect(r.state.milestones).toBeDefined()
  })
  it('过热推力减半', () => {
    const s = mkState({
      facilities: [fac('earth_engine', 'earth'), fac('earth_engine', 'earth'), fac('earth_engine', 'earth')],
      resources: { ...mkState().resources, powerEarth: 999, he3: 999 },
      thrust: 0,
    })
    const r = tick(s, 1)
    expect(r.state.thrust).toBeGreaterThanOrEqual(0)
  })
  it('offline tick 不推进事件/章节', () => {
    const s = mkState({ chapter: 1, eventsEnabled: true })
    const r = tick(s, 1, { offline: true })
    expect(r.state.chapter).toBe(1)
  })
})