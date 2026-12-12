import { describe, it, expect } from 'vitest'
import { tick, countComplete, canBuild, placementOk, placeFacility, upgradeFacility, demolishFacility, repairFacility, computeCapacities, nextUid } from '../engine'
import { BUILDING_MAP } from '../constants'
import { mkState, fac } from './helpers'

describe('engine', () => {
  it('nextUid 单调', () => {
    expect(nextUid(5)).toEqual({ uid: 'f5', next: 6 })
  })
  it('tick 推进天数/相位', () => {
    const s = mkState()
    const r = tick(s, 1)
    expect(r.state.day).toBe(2)
    expect(r.state.phases.luna).not.toBe(s.phases.luna)
  })
  it('tick 生产 he3（斗轮采矿场）', () => {
    const s = mkState({ facilities: [fac('luna_excavator'), fac('luna_solar'), fac('luna_habitat')], resources: { ...mkState().resources, he3: 0 } })
    const r = tick(s, 1)
    expect(r.state.resources.he3).toBeGreaterThan(0)
  })
  it('countComplete/canBuild/placementOk', () => {
    const s = mkState({ facilities: [fac('luna_battery')] })
    expect(countComplete(s, 'luna_battery')).toBe(1)
    expect(canBuild(s, BUILDING_MAP.luna_solar).ok).toBe(true)
    expect(placementOk(BUILDING_MAP.luna_drill, 0, 30).ok).toBe(true)
    expect(placementOk(BUILDING_MAP.luna_drill, 0, 0).ok).toBe(false)
  })
  it('placeFacility 入队+扣拨款', () => {
    const s = mkState()
    const r = placeFacility(s, 'luna_printer', 5, 5)
    expect(r.facilities.length).toBe(1)
    expect(r.buildQueue.length).toBe(1)
    expect(r.resources.credits).toBeLessThan(s.resources.credits)
  })
  it('upgrade/demolish/repair', () => {
    const f = fac('luna_printer')
    const s = mkState({ facilities: [f], resources: { ...mkState().resources, credits: 99999, alloy: 99999, components: 99999 } })
    const up = upgradeFacility(s, f.uid)
    expect(up.buildQueue.some((t) => t.actionType === 'upgrade' && t.facilityUid === f.uid)).toBe(true)
    const dem = demolishFacility(s, f.uid)
    expect(dem.facilities.length).toBe(0)
    const dmg = mkState({ facilities: [fac('luna_printer', 'luna', { damaged: true })], resources: { ...mkState().resources, credits: 99999, alloy: 99999 } })
    const rep = repairFacility(dmg, dmg.facilities[0].uid)
    expect(rep.facilities[0].damaged).toBe(false)
  })
  it('computeCapacities 仓储加成', () => {
    const s = mkState({ facilities: [fac('luna_storage')] })
    const caps = computeCapacities(s)
    expect(caps.he3).toBeGreaterThan(120)
  })
  it('tick 章节推进（CH.1 全检查点）', () => {
    const s = mkState({
      chapter: 1,
      facilities: [fac('luna_battery'), fac('luna_printer'), fac('luna_drill', 'luna', { gy: 30 }), fac('luna_excavator')],
      resources: { ...mkState().resources, he3: 20 },
    })
    const r = tick(s, 0.1)
    expect(r.state.chapter).toBeGreaterThanOrEqual(1)
  })
})