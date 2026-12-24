import { describe, it, expect } from 'vitest'
import { demolishFacility, repairFacility, tick } from '../engine'
import {
  cancelBuildTask,
  planBuildAssignments,
  taskWorkersRequired,
  tickBuildQueue,
  buildTaskViews,
} from '../buildQueue'
import { emergencyRepairCost } from '../repair'
import { BUILDING_MAP } from '../constants'
import { freeWorkers } from '../workforce'
import type { BuildTask, BuildSpend, GameState } from '../types'
import { mkState, fac } from './helpers'

const task = (over: Partial<BuildTask> & Pick<BuildTask, 'id' | 'facilityUid' | 'actionType'>): BuildTask => ({
  planet: 'luna',
  targetLevel: null,
  workDone: 0,
  workRequired: 2,
  workersRequired: 1,
  status: 'queued',
  spent: { credits: 0, alloy: 0, components: 0 },
  queuedDay: 1,
  ...over,
})

const sumRefund = (list: BuildTask[]) =>
  list.reduce(
    (acc, t) => ({
      credits: acc.credits + Math.floor(t.spent.credits * 0.5),
      alloy: acc.alloy + Math.floor(t.spent.alloy * 0.5),
      components: acc.components + Math.floor(t.spent.components * 0.5),
    }),
    { credits: 0, alloy: 0, components: 0 } as BuildSpend,
  )

describe('阶段 DA · repair 任务三端口径一致（视图/赶工/执行）与紧急维修退订', () => {
  it('DA-R1 目标已未受损的 repair 任务与 UI「paused」一致：不占工位、不推进、不弹假完工日志', () => {
    const fixed = fac('luna_battery', 'luna', { uid: 'a-fixed' }) // 未受损，crewUse=0 不占工位
    // 6 供给 - 5 占用（excavator 2 + massdriver 2 + drill 1）= 仅 1 个空闲施工工位
    const occ1 = fac('luna_excavator', 'luna', { gx: 10, gy: 0 })
    const occ2 = fac('luna_massdriver', 'luna', { gx: 20, gy: 0 })
    const occ3 = fac('luna_drill', 'luna', { gx: 30, gy: 20 })
    const buildTarget = fac('luna_printer', 'luna', { uid: 'b-build', gx: -10, gy: 0, phase: 0 })

    const s = mkState({
      facilities: [fixed, occ1, occ2, occ3, fac('luna_habitat', 'luna', { gx: -20, gy: 0 }), buildTarget],
      buildQueue: [
        task({ id: 'r-ghost', facilityUid: fixed.uid, actionType: 'repair', workRequired: 2, workersRequired: 1, spent: { credits: 60, alloy: 12, components: 0 } }),
        task({ id: 'b-real', facilityUid: buildTarget.uid, actionType: 'build', workRequired: 4, workersRequired: taskWorkersRequired({ actionType: 'build', workersRequired: 1 }, buildTarget.defId), spent: { credits: 100, alloy: 0, components: 0 } }),
      ],
    })
    expect(freeWorkers(s, 'luna')).toBe(1)

    const views = buildTaskViews(s)
    const ghostView = views.find((v) => v.task.id === 'r-ghost')
    expect(ghostView?.status).toBe('paused')
    expect(ghostView?.assignedWorkers).toBe(0)
    const realView = views.find((v) => v.task.id === 'b-real')
    expect(realView?.status).toBe('active')
    expect(realView?.assignedWorkers).toBe(1)

    const assign = planBuildAssignments(s)
    // 修复后：幽灵 repair 不占这唯一工位，工位让给真实建造任务
    expect(assign['r-ghost'] ?? 0).toBe(0)
    const realNeed = taskWorkersRequired(s.buildQueue[1], buildTarget.defId)
    expect(realNeed).toBe(1)
    expect(assign['b-real']).toBe(1)

    const work = s
    const ev: string[] = []
    tickBuildQueue(work, 0.5, ev)
    expect(ev.some((line) => line.includes('维修完成'))).toBe(false)
    const ghostAfter = work.buildQueue.find((t) => t.id === 'r-ghost')
    const realAfter = work.buildQueue.find((t) => t.id === 'b-real')
    expect(ghostAfter?.workDone).toBe(0) // 与 paused 一致，后台不得偷跑
    expect(realAfter?.workDone).toBeCloseTo(0.5, 8) // 省出来的工位真实推进了工程
  })

  it('DA-R2 未受损设施上残留的 repair 任务可被玩家取消并按 50% 拿回预付款', () => {
    const f = fac('luna_printer', 'luna', { uid: 'p1' })
    const s = mkState({
      facilities: [f],
      resources: { ...mkState().resources, credits: 1000, alloy: 100 },
      buildQueue: [task({ id: 'r-cancel', facilityUid: f.uid, actionType: 'repair', spent: { credits: 61, alloy: 13, components: 0 } })],
    })
    const { state: next, result } = cancelBuildTask(s, 'r-cancel')
    expect(result.ok).toBe(true)
    expect(next.buildQueue).toHaveLength(0)
    expect(next.facilities.some((x) => x.uid === f.uid)).toBe(true)
    expect(next.resources.credits).toBe(1000 + Math.floor(61 * 0.5))
    expect(next.resources.alloy).toBe(100 + Math.floor(13 * 0.5))
  })

  it('DA-R3 紧急维修修好时自动退订该设施残留的计划维修任务并返还 50% 预付款（不动其它任务/设施）', () => {
    const a = fac('luna_massdriver', 'luna', { uid: 'ma', damaged: true })
    const b = fac('luna_printer', 'luna', { uid: 'pb', damaged: true })
    const repA = task({ id: 'r-a', facilityUid: a.uid, actionType: 'repair', spent: { credits: 151, alloy: 31, components: 0 } })
    const buildA = task({ id: 'b-a', facilityUid: a.uid, actionType: 'upgrade', spent: { credits: 300, alloy: 40, components: 10 } })
    const repB = task({ id: 'r-b', facilityUid: b.uid, actionType: 'repair', spent: { credits: 50, alloy: 10, components: 0 } })

    const s = mkState({
      facilities: [a, b],
      resources: { ...mkState().resources, credits: 2000, alloy: 500, components: 100 },
      buildQueue: [repA, buildA, repB],
    })
    const rc = emergencyRepairCost(BUILDING_MAP.luna_massdriver)
    const expectedCredits = s.resources.credits - rc.credits + Math.floor(151 * 0.5)
    const expectedAlloy = s.resources.alloy - rc.alloy + Math.floor(31 * 0.5)

    const next = repairFacility(s, a.uid)
    expect(next.facilities.find((x) => x.uid === a.uid)?.damaged).toBe(false)
    // r-a 已退订移除；非 repair 任务 buildA 和另一设施 repB 原样保留
    expect(next.buildQueue.map((t) => t.id)).toEqual(['b-a', 'r-b'])
    expect(next.resources.credits).toBe(expectedCredits)
    expect(next.resources.alloy).toBe(expectedAlloy)
    expect(next.log[0]?.text).toContain('紧急维修完成')
    expect(next.log[0]?.text).toContain('退订计划维修')
    // 后续 tick 不会再弹出这条已退订维修的「计划维修完成」假日志
    const afterTick = tick({ ...next, mode: 'sandbox' }, 3, { offline: true })
    expect(afterTick.events.some((e) => e.includes('计划维修完成') && e.includes(BUILDING_MAP.luna_massdriver.name))).toBe(false)
  })

  it('DA-R4 无待退订 repair 任务时，紧急维修扣费与日志文案与历史契约逐字一致', () => {
    const f = fac('luna_printer', 'luna', { damaged: true })
    const s = mkState({
      facilities: [f],
      resources: { ...mkState().resources, credits: 999, alloy: 99 },
      buildQueue: [],
    })
    const rc = emergencyRepairCost(BUILDING_MAP.luna_printer)
    const next = repairFacility(s, f.uid)
    expect(next.resources.credits).toBe(999 - rc.credits)
    expect(next.resources.alloy).toBe(99 - rc.alloy)
    expect(next.log[0]?.text).toBe(`紧急维修完成：${BUILDING_MAP.luna_printer.name}（−${rc.alloy} 合金 / −${rc.credits}₵）`)
    expect(f.damaged).toBe(true) // COW：不原地改 prev
  })

  it('DA-Q1 异常同 id 建造任务绝不共用分配结果借工位：总推进不超过空闲工位 × 时间', () => {
    // 6 供给 - 5 占用 = 1 空闲工位
    const occ = [
      fac('luna_excavator', 'luna', { gx: 10, gy: 0 }),
      fac('luna_massdriver', 'luna', { gx: 20, gy: 0 }),
      fac('luna_drill', 'luna', { gx: 30, gy: 20 }),
    ]
    const t1 = fac('luna_printer', 'luna', { uid: 't1', gx: -10, gy: 0, phase: 0 })
    const t2 = fac('luna_printer', 'luna', { uid: 't2', gx: -20, gy: 0, phase: 0 })
    const s = mkState({
      resources: { ...mkState().resources, alloy: 1000, components: 1000 },
      facilities: [...occ, fac('luna_habitat', 'luna', { gx: -30, gy: 10 }), t1, t2],
      buildQueue: [
        task({ id: 'dup', facilityUid: t1.uid, actionType: 'build', workRequired: 4, workersRequired: 1 }),
        task({ id: 'dup', facilityUid: t2.uid, actionType: 'build', workRequired: 4, workersRequired: 1 }),
      ],
    })
    expect(freeWorkers(s, 'luna')).toBe(1)
    const work = {
      ...s,
      resources: { ...s.resources },
      facilities: s.facilities.map((f) => ({ ...f })),
      buildQueue: s.buildQueue.map((t) => ({ ...t, spent: { ...t.spent } })),
    } as GameState
    const events: string[] = []
    tickBuildQueue(work, 0.5, events)
    const progressed = [t1.uid, t2.uid].map(
      (uid) => work.buildQueue.find((t) => t.facilityUid === uid)?.workDone ?? 0,
    )
    // 两条同 id 任务合计推进不得超过 1 个工位 × 0.5 天 = 0.5（旧代码两条都拿 assignments['dup']=1 各推 0.5 → 合计 1.0）
    expect(progressed[0] + progressed[1]).toBeCloseTo(0.5, 8)
  })
})

describe('阶段 DA · 拆除设施退还全部并存任务预付款（demolishFacility）', () => {
  it('DA-D1 未完工受损设施 build + repair 并存时拆除：两条任务预付款均按 50% 退还，分文不吞', () => {
    const f = fac('luna_printer', 'luna', { uid: 'dem1', phase: 0.4, damaged: true })
    const tBuild = task({ id: 't-b', facilityUid: f.uid, actionType: 'build', spent: { credits: 141, alloy: 33.7, components: 2.5 } })
    const tRep = task({ id: 't-r', facilityUid: f.uid, actionType: 'repair', spent: { credits: 61, alloy: 13, components: 0 } })
    const s = mkState({
      facilities: [f],
      resources: { ...mkState().resources, credits: 500, alloy: 100, components: 50 },
      buildQueue: [tBuild, tRep],
      selectedUid: f.uid,
    })
    const refund = sumRefund([tBuild, tRep])
    const next = demolishFacility(s, f.uid)
    expect(next.facilities).toHaveLength(0)
    expect(next.buildQueue).toHaveLength(0)
    expect(next.selectedUid).toBeNull()
    expect(next.resources.credits).toBe(500 + refund.credits)
    expect(next.resources.alloy).toBe(100 + refund.alloy)
    expect(next.resources.components).toBe(50 + refund.components)
    // prev 未被污染
    expect(s.resources.credits).toBe(500)
    expect(s.buildQueue).toHaveLength(2)
  })

  it('DA-D2 完工设施 upgrade + repair 并存：直接拆除 ≡ 逐条取消任务后再拆除（资金恒等式）', () => {
    const f = fac('luna_fusion', 'luna', { uid: 'dem2', phase: 3, damaged: true })
    const tUp = task({ id: 't-u', facilityUid: f.uid, actionType: 'upgrade', targetLevel: 2, spent: { credits: 701, alloy: 37.9, components: 11.3 } })
    const tRep = task({ id: 't-r2', facilityUid: f.uid, actionType: 'repair', spent: { credits: 89, alloy: 13.9, components: 0 } })
    const baseRes = { ...mkState().resources, credits: 3000, alloy: 800, components: 200 }
    const s = mkState({ facilities: [f], resources: baseRes, buildQueue: [tUp, tRep] })

    // 路径 1：一次性拆除整座设施
    const oneShot = demolishFacility(s, f.uid)

    // 路径 2：玩家逐条取消这两条非 build 任务（各拿 50%），再拆除无任务完工设施
    const afterCancel1 = cancelBuildTask(s, 't-u').state
    const afterCancel2 = cancelBuildTask(afterCancel1, 't-r2').state
    const stepwise = demolishFacility(afterCancel2, f.uid)

    expect(oneShot.resources.credits).toBe(stepwise.resources.credits)
    expect(oneShot.resources.alloy).toBe(stepwise.resources.alloy)
    expect(oneShot.resources.components).toBe(stepwise.resources.components)
    expect(oneShot.facilities).toHaveLength(0)
    expect(oneShot.buildQueue).toHaveLength(0)
  })

  it('DA-D3 基线守护：单任务未完工拆除与无任务完工拆除仍严格按 50% 投入 / 30% 废合金返还', () => {
    const f1 = fac('luna_excavator', 'luna', { uid: 'x1', phase: 1 }) // 未完工（phases=3）
    const tb = task({ id: 'tb', facilityUid: f1.uid, actionType: 'build', spent: { credits: 200, alloy: 40, components: 4 } })
    const s1 = mkState({ facilities: [f1], resources: { ...mkState().resources, credits: 100, alloy: 10, components: 0 }, buildQueue: [tb] })
    const n1 = demolishFacility(s1, f1.uid)
    expect(n1.resources.credits).toBe(100 + 100)
    expect(n1.resources.alloy).toBe(10 + 20)
    expect(n1.resources.components).toBe(0 + 2)

    const f2 = fac('luna_excavator', 'luna', { uid: 'x2', phase: 3 })
    const n2 = demolishFacility(mkState({ facilities: [f2], resources: { ...mkState().resources, alloy: 10 } }), f2.uid)
    expect(n2.resources.alloy).toBe(10 + Math.floor((BUILDING_MAP.luna_excavator.cost.alloy ?? 0) * 0.3))
  })
})
