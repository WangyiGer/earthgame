import { describe, it, expect } from 'vitest'
import { scheduleRepair } from '../engine'
import { planBuildAssignments, tickBuildQueue } from '../buildQueue'
import { BUILDING_MAP } from '../constants'
import { emergencyRepairCost, plannedRepairCost, plannedRepairDays, plannedRepairWorkers } from '../repair'
import { mkState, fac } from './helpers'

const printer = BUILDING_MAP.luna_printer

describe('计划维修 · 成本与工期', () => {
  it('计划维修比紧急维修便宜，但按等级占工期/施工队', () => {
    const planned = plannedRepairCost(printer)
    const emergency = emergencyRepairCost(printer)
    expect(planned.alloy).toBeLessThan(emergency.alloy)
    expect(planned.credits).toBeLessThan(emergency.credits)
    expect(plannedRepairDays(printer)).toBe(1)
    expect(plannedRepairWorkers(printer)).toBe(1)
    expect(plannedRepairDays(BUILDING_MAP.luna_fusion)).toBe(2)
    expect(plannedRepairWorkers(BUILDING_MAP.luna_engine)).toBe(3)
  })
})

describe('计划维修 · 入队与完工', () => {
  it('受损设施可入队，扣计划维修费，不立即修复', () => {
    const f = fac('luna_printer', 'luna', { damaged: true })
    const s = mkState({
      facilities: [f, fac('luna_habitat')],
      resources: { ...mkState().resources, credits: 9999, alloy: 9999, components: 9999 },
    })
    const next = scheduleRepair(s, f.uid)
    const task = next.buildQueue.find((t) => t.facilityUid === f.uid)
    expect(task?.actionType).toBe('repair')
    expect(task?.workRequired).toBe(1)
    expect(task?.workersRequired).toBe(1)
    expect(next.resources.credits).toBeLessThan(s.resources.credits)
    expect(next.facilities.find((x) => x.uid === f.uid)?.damaged).toBe(true)
  })

  it('维修任务在队列中推进，完工后 damaged=false 并移除任务', () => {
    const f = fac('luna_printer', 'luna', { damaged: true })
    const s = mkState({
      facilities: [f, fac('luna_habitat')],
      resources: { ...mkState().resources, credits: 9999, alloy: 9999 },
      buildQueue: [{ id: 'b1', facilityUid: f.uid, planet: 'luna', actionType: 'repair', targetLevel: null, workDone: 0, workRequired: 1, workersRequired: 1, status: 'queued', spent: { credits: 60, alloy: 12, components: 0 }, queuedDay: 1 }],
    })
    const events: string[] = []
    const completed = tickBuildQueue(s, 1, events)
    expect(completed).toEqual([])
    expect(s.facilities.find((x) => x.uid === f.uid)?.damaged).toBe(false)
    expect(s.buildQueue).toHaveLength(0)
    expect(events.some((e) => e.includes('计划维修完成'))).toBe(true)
  })

  it('已有维修任务时拒绝重复入队', () => {
    const f = fac('luna_printer', 'luna', { damaged: true })
    const s = mkState({
      facilities: [f, fac('luna_habitat')],
      buildQueue: [{ id: 'b1', facilityUid: f.uid, planet: 'luna', actionType: 'repair', targetLevel: null, workDone: 0, workRequired: 1, workersRequired: 1, status: 'queued', spent: { credits: 60, alloy: 12, components: 0 }, queuedDay: 1 }],
    })
    const next = scheduleRepair(s, f.uid)
    expect(next.buildQueue).toHaveLength(1)
    expect(next.log[0]?.text).toContain('已在计划维修队列中')
  })

  it('未受损设施不能计划维修', () => {
    const f = fac('luna_printer')
    const s = mkState({ facilities: [f] })
    expect(scheduleRepair(s, f.uid)).toBe(s)
  })

  it('已有建造任务时仍可加维修，维修队优先、建造任务保留', () => {
    const f = fac('luna_printer', 'luna', { phase: 0, damaged: true })
    const s = mkState({
      facilities: [f, fac('luna_habitat')],
      resources: { ...mkState().resources, credits: 9999, alloy: 9999 },
      buildQueue: [{ id: 'b1', facilityUid: f.uid, planet: 'luna', actionType: 'build', targetLevel: null, workDone: 0, workRequired: 1, workersRequired: 1, status: 'queued', spent: { credits: 10, alloy: 10, components: 0 }, queuedDay: 1 }],
    })
    const next = scheduleRepair(s, f.uid)
    expect(next.buildQueue).toHaveLength(2)
    const repair = next.buildQueue.find((t) => t.actionType === 'repair')
    const assignments = planBuildAssignments(next)
    expect(repair && assignments[repair.id]).toBe(1)
    expect(assignments.b1).toBeUndefined()
  })
})
