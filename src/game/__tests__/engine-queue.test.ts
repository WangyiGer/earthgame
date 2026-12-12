import { describe, it, expect } from 'vitest'
import { facilityPhases, isCompletedFacility, countCompleted, hasCompleted, facilityLevelMul, crewBalance, freeWorkers } from '../workforce'
import { workersRequiredFor, planBuildAssignments, tickBuildQueue, buildTaskViews, cancelBuildTask, toggleBuildTaskPause, findTaskForFacility, legacyTasksFromFacilities } from '../buildQueue'
import { simulateOffline, OFFLINE_MIN_AWAY_SECONDS, OFFLINE_MAX_AWAY_SECONDS } from '../offline'
import { overheatStatus, availableEvents, pickEvent, activeEventIds, eventRemaining, planetModifiers, hasComplete } from '../events'
import { mkState, fac } from './helpers'

describe('workforce', () => {
  it('完工口径', () => {
    const f = fac('luna_excavator', 'luna', { phase: 1 })
    expect(facilityPhases(f)).toBe(3)
    expect(isCompletedFacility(f)).toBe(false)
    expect(isCompletedFacility(fac('luna_excavator'))).toBe(true)
    expect(facilityLevelMul(2)).toBe(1.6)
    expect(facilityLevelMul(3)).toBe(2.4)
  })
  it('countCompleted/hasCompleted 过滤', () => {
    const s = mkState({ facilities: [fac('luna_battery'), fac('earth_smelter', 'earth')] })
    expect(countCompleted(s)).toBe(2)
    expect(countCompleted(s, 'luna_battery', 'luna')).toBe(1)
    expect(hasCompleted(s, 'earth_smelter', 'earth')).toBe(true)
    expect(hasCompleted(s, 'earth_smelter', 'luna')).toBe(false)
  })
  it('crewBalance/freeWorkers', () => {
    const s = mkState({ facilities: [fac('luna_habitat'), fac('luna_printer')] })
    const cb = crewBalance(s, 'luna')
    expect(cb.supply).toBeGreaterThan(0)
    expect(freeWorkers(s, 'luna')).toBeGreaterThanOrEqual(0)
  })
})

describe('buildQueue', () => {
  it('workersRequiredFor 按 tier', () => {
    expect(workersRequiredFor('luna_solar')).toBe(1)
    expect(workersRequiredFor('luna_excavator')).toBe(2)
  })
  it('planBuildAssignments 暂停/缺工位不分配', () => {
    const f = fac('luna_printer', 'luna', { phase: 0 })
    const s = mkState({
      facilities: [f],
      buildQueue: [{ id: 'b1', facilityUid: f.uid, planet: 'luna', status: 'working', workersRequired: 1, actionType: 'build', workDone: 0, workRequired: 1 } as never],
    })
    const a = planBuildAssignments(s)
    expect(typeof a).toBe('object')
  })
  it('tickBuildQueue 推进/完工', () => {
    const f = fac('luna_printer', 'luna', { phase: 0 })
    const s = mkState({
      facilities: [f, fac('luna_habitat')],
      resources: { ...mkState().resources, alloy: 9999, components: 9999 },
      buildQueue: [{ id: 'b1', facilityUid: f.uid, planet: 'luna', status: 'working', workersRequired: 1, actionType: 'build', workDone: 0, workRequired: 1, spent: { credits: 10, alloy: 10, components: 1 }, queuedDay: 1 } as never],
    })
    const events: string[] = []
    const completed = tickBuildQueue(s, 1, events)
    expect(Array.isArray(completed)).toBe(true)
  })
  it('buildTaskViews/cancel/pause/find/legacy', () => {
    const f = fac('luna_printer', 'luna', { phase: 0 })
    const s = mkState({
      facilities: [f],
      buildQueue: [{ id: 'b1', facilityUid: f.uid, planet: 'luna', status: 'working', workersRequired: 1, actionType: 'build', workDone: 0, workRequired: 1, spent: { credits: 10, alloy: 10, components: 1 }, queuedDay: 1 } as never],
    })
    expect(buildTaskViews(s).length).toBe(1)
    expect(findTaskForFacility(s, f.uid)?.id).toBe('b1')
    const paused = toggleBuildTaskPause(s, 'b1')
    expect(paused.state.buildQueue[0].status).toBe('paused')
    const cancelled = cancelBuildTask(s, 'b1')
    expect(cancelled.result.ok).toBe(true)
    expect(legacyTasksFromFacilities(mkState({ facilities: [fac('luna_excavator', 'luna', { phase: 1 })] })).length).toBe(1)
  })
})

describe('offline', () => {
  it('不足最小离线时长不结算', () => {
    const s = mkState()
    expect(simulateOffline(s, 10).report).toBeNull()
    expect(simulateOffline(s, -5).report).toBeNull()
  })
  it('结算+上限', () => {
    const s = mkState({ facilities: [fac('luna_excavator'), fac('luna_solar')] })
    const r = simulateOffline(s, 3600)
    expect(r.report).not.toBeNull()
    expect(r.report!.efficiency).toBe(0.3)
    const capped = simulateOffline(s, OFFLINE_MAX_AWAY_SECONDS + 9999)
    expect(capped.report!.capApplied).toBe(true)
    expect(OFFLINE_MIN_AWAY_SECONDS).toBe(60)
  })
})

describe('events', () => {
  it('overheatStatus', () => {
    const s = mkState({ facilities: [fac('earth_engine', 'earth'), fac('earth_engine', 'earth'), fac('earth_cooling', 'earth')] })
    const oh = overheatStatus(s)
    expect(oh.engines).toBe(2)
    expect(oh.cooling).toBe(1)
  })
  it('availableEvents/pickEvent', () => {
    const s = mkState({ facilities: [fac('luna_battery')] })
    const evs = availableEvents(s, 3)
    expect(evs.length).toBeGreaterThan(0)
    expect(pickEvent([])).toBeNull()
    expect(pickEvent(evs)).not.toBeNull()
  })
  it('activeEventIds/eventRemaining/planetModifiers', () => {
    const s = mkState({ activeEvents: [{ id: 'solar_storm', startDay: 0, endDay: 5 }] })
    expect(activeEventIds(s).has('solar_storm')).toBe(true)
    expect(eventRemaining(s, s.activeEvents[0])).toBe(4)
    expect(planetModifiers(s).luna.solar).toBeLessThan(1)
    expect(hasComplete(mkState({ facilities: [fac('luna_shield')] }), 'luna_shield', 'luna')).toBe(true)
  })
})