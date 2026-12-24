import { describe, expect, it } from 'vitest'
import {
  buildTaskViews,
  cancelBuildTask,
  planBuildAssignments,
  toggleBuildTaskPause,
  tickBuildQueue,
  workersRequiredFor,
} from '../buildQueue'
import { placeFacility, upgradeFacility } from '../engineBuild'
import { rushBuildTask } from '../dispatch'
import { freeWorkers } from '../workforce'
import type { BuildTask, GameState } from '../types'
import { fac, mkState } from './helpers'

/**
 * 阶段 CZ：建造队列调度优先级、工位口径统一与任务 ID 一致性防毁。
 * 纯逻辑断言，不依赖 DOM / Three / UI。
 */

const task = (over: Partial<BuildTask>): BuildTask => ({
  id: 'b1',
  facilityUid: 'u-x',
  planet: 'luna',
  actionType: 'build',
  targetLevel: null,
  workDone: 0,
  workRequired: 2,
  workersRequired: 1,
  status: 'queued',
  spent: { credits: 100, alloy: 10, components: 0 },
  queuedDay: 1,
  ...over,
})

/** 精确构造月球空闲工位为 targetFree 的基线：1 座完工居住舱（+6）+ 若干完工打印站（各 -1 crewUse）。 */
function lunaWithFree(targetFree: number, extra: ReturnType<typeof fac>[]): GameState {
  const n = Math.max(0, 6 - targetFree)
  const printers = Array.from({ length: n }, (_, i) =>
    fac('luna_printer', 'luna', { uid: `load-p-${i}`, phase: 1, gx: i * 5, gy: 20 }),
  )
  const s = mkState({
    facilities: [fac('luna_habitat', 'luna', { uid: 'hab-1', phase: 1, gx: -20, gy: -20 }), ...printers, ...extra],
  })
  s.resources.alloy = 20000
  s.resources.components = 10000
  s.resources.credits = 50000
  return s
}

describe('阶段 CZ · 建造队列调度与任务一致性', () => {
  it('CZ-1a 后置紧急维修优先于前置普通建造：工位不足时维修先分、不被先行施工占死', () => {
    const buildTarget = fac('luna_excavator', 'luna', { uid: 'u-build', phase: 0 })
    const damagedTarget = fac('luna_fusion', 'luna', { uid: 'u-dmg', phase: 3, damaged: true })
    // luna_fusion tier=1 → 维修需 2 工位；luna_excavator tier=1 → 建造也需 2 工位；空闲工位恰好 2
    const s = lunaWithFree(2, [buildTarget, damagedTarget])
    expect(freeWorkers(s, 'luna')).toBe(2)
    s.buildQueue = [
      task({ id: 'b1', facilityUid: buildTarget.uid, actionType: 'build', workRequired: 3, workersRequired: 2 }),
      task({ id: 'r1', facilityUid: damagedTarget.uid, actionType: 'repair', workRequired: 4, workersRequired: 2, spent: { credits: 0, alloy: 0, components: 0 } }),
    ]

    const a = planBuildAssignments(s)
    expect(a.r1).toBe(2)
    expect(a.b1 ?? 0).toBe(0)

    const ev: string[] = []
    tickBuildQueue(s, 0.5, ev)
    const rAfter = s.buildQueue.find((t) => t.id === 'r1')
    const bAfter = s.buildQueue.find((t) => t.id === 'b1')
    expect(rAfter?.workDone ?? 0).toBeGreaterThan(0)
    expect(bAfter?.workDone ?? 0).toBe(0)
  })

  it('CZ-1b 多个维修任务之间保持原相对顺序，暂停的维修任务不占优先名额', () => {
    const d1 = fac('luna_solar', 'luna', { uid: 'd1', phase: 1, damaged: true })
    const d2 = fac('luna_solar', 'luna', { uid: 'd2', phase: 1, damaged: true })
    const d3 = fac('luna_solar', 'luna', { uid: 'd3', phase: 1, damaged: true })
    // solar 维修 plannedRepairWorkers = 1；这里给 2 个空闲工位，队列顺序 r1 在 r2 前，暂停的 r0 排最前
    const s = lunaWithFree(2, [d1, d2, d3])
    s.buildQueue = [
      task({ id: 'r0', facilityUid: d3.uid, actionType: 'repair', status: 'paused', workersRequired: 1 }),
      task({ id: 'r1', facilityUid: d1.uid, actionType: 'repair', workersRequired: 1 }),
      task({ id: 'r2', facilityUid: d2.uid, actionType: 'repair', workersRequired: 1 }),
    ]
    const a = planBuildAssignments(s)
    expect(a.r0).toBeUndefined()
    expect(a.r1).toBe(1)
    expect(a.r2).toBe(1)
  })

  it('CZ-2a 存量 build 任务 workersRequired 偏小（旧值 1）时按 def 重算需求 2，有空闲工位绝不卡死且 UI 分母一致', () => {
    const target = fac('luna_excavator', 'luna', { uid: 'u-ex', phase: 0 })
    const s = lunaWithFree(3, [target])
    s.buildQueue = [task({ id: 'b1', facilityUid: target.uid, workDone: 0, workRequired: 3, workersRequired: 1 })]

    expect(workersRequiredFor('luna_excavator')).toBe(2)
    expect(planBuildAssignments(s).b1).toBe(2)

    const v = buildTaskViews(s)[0]!
    expect(v.missingWorkers).toBe(0)
    expect(v.task.workersRequired).toBe(2)
    expect(v.status).not.toBe('awaiting_workers')

    tickBuildQueue(s, 0.5, [])
    expect(s.buildQueue[0]!.workDone).toBeCloseTo(0.5, 6)
  })

  it('CZ-2b 非 build 任务 workersRequired=0（如居住类升级）在无空闲工位时不得白嫖推进，门槛统一 Math.max(1,...)', () => {
    // hab 自身 supply=6，再放 6 座 printer（各 crewUse=1）使 freeWorkers=0
    const hab = fac('luna_habitat', 'luna', { uid: 'hab-up', phase: 1 })
    const s = mkState({
      facilities: [
        hab,
        ...Array.from({ length: 6 }, (_, i) => fac('luna_printer', 'luna', { uid: `p-${i}`, phase: 1, gx: i * 5, gy: -20 })),
      ],
    })
    expect(freeWorkers(s, 'luna')).toBe(0)
    s.buildQueue = [
      task({
        id: 'u1',
        facilityUid: hab.uid,
        actionType: 'upgrade',
        targetLevel: 2,
        workDone: 0,
        workRequired: 2,
        workersRequired: 0,
      }),
    ]

    expect(planBuildAssignments(s).u1 ?? 0).toBe(0)
    const v = buildTaskViews(s)[0]!
    expect(v.missingWorkers).toBe(1)
    expect(v.status).toBe('awaiting_workers')

    tickBuildQueue(s, 1, [])
    expect(s.buildQueue[0]!.workDone).toBe(0)
  })

  it('CZ-2c 存量 build 任务 workersRequired 虚高（5）时不多占工位饿死后续任务', () => {
    const t1 = fac('luna_storage', 'luna', { uid: 'st1', phase: 0 })
    const t2 = fac('luna_storage', 'luna', { uid: 'st2', phase: 0 })
    const s = lunaWithFree(5, [t1, t2])
    s.buildQueue = [
      task({ id: 'b1', facilityUid: t1.uid, workersRequired: 5, workRequired: 2 }),
      task({ id: 'b2', facilityUid: t2.uid, workersRequired: 1, workRequired: 2 }),
    ]
    // luna_storage tier 0 → workersRequiredFor = 1；两者都应只按 1 分配并同时开工
    expect(planBuildAssignments(s)).toMatchObject({ b1: 1, b2: 1 })
  })

  it('CZ-3a 队列存在重复任务 id 时，取消/暂停只精准作用于首个匹配任务，绝不连坐误删另一个工地', () => {
    const fa = fac('luna_printer', 'luna', { uid: 'fa', phase: 0 })
    const fb = fac('luna_storage', 'luna', { uid: 'fb', phase: 0 })
    const base = mkState({
      facilities: [fa, fb],
      buildQueue: [
        task({ id: 'b1', facilityUid: fa.uid, spent: { credits: 100, alloy: 20, components: 0 } }),
        task({ id: 'b1', facilityUid: fb.uid, spent: { credits: 200, alloy: 40, components: 0 } }),
      ],
    })

    const r = cancelBuildTask(base, 'b1')
    expect(r.result.ok).toBe(true)
    if (!r.result.ok) throw new Error('expected cancel to succeed')
    expect(r.result.refund?.credits).toBe(50)
    expect(r.state.buildQueue).toHaveLength(1)
    expect(r.state.buildQueue[0]!.facilityUid).toBe(fb.uid)
    expect(r.state.facilities.some((f) => f.uid === fa.uid)).toBe(false)
    expect(r.state.facilities.some((f) => f.uid === fb.uid)).toBe(true)

    const p = toggleBuildTaskPause(base, 'b1')
    expect(p.state.buildQueue[0]!.status).toBe('paused')
    expect(p.state.buildQueue[1]!.status).toBe('queued')
  })

  it('CZ-3b 队列存在重复任务 id 时，其中一个完工只移除自己，绝不连带删除未完成的同 id 任务', () => {
    const fa = fac('luna_printer', 'luna', { uid: 'fa', phase: 0 })
    const fb = fac('luna_storage', 'luna', { uid: 'fb', phase: 0 })
    const s = mkState({
      facilities: [fac('luna_habitat', 'luna', { uid: 'h', phase: 1 }), fa, fb],
      buildQueue: [
        task({ id: 'b1', facilityUid: fa.uid, workDone: 0.9, workRequired: 1, workersRequired: 1 }),
        task({ id: 'b1', facilityUid: fb.uid, workDone: 0, workRequired: 2, workersRequired: 1 }),
      ],
    })
    s.resources.alloy = 20000
    s.resources.components = 10000
    expect(freeWorkers(s, 'luna')).toBe(6)

    const completed = tickBuildQueue(s, 0.2, [])
    expect(completed).toHaveLength(1)
    expect(s.buildQueue).toHaveLength(1)
    expect(s.buildQueue[0]!.facilityUid).toBe(fb.uid)
    expect(s.buildQueue[0]!.workDone).toBeCloseTo(0.2, 6)
  })

  it('CZ-3c 队列存在重复任务 id 时，赶工只推进一个任务，第二个同 id 任务绝不免费加速', () => {
    const fa = fac('luna_printer', 'luna', { uid: 'fa', phase: 0 })
    const fb = fac('luna_storage', 'luna', { uid: 'fb', phase: 0 })
    const s = mkState({
      facilities: [fac('luna_habitat', 'luna', { uid: 'h', phase: 1 }), fa, fb],
      buildQueue: [
        task({ id: 'b2', facilityUid: fa.uid, workDone: 0, workRequired: 5, workersRequired: 1 }),
        task({ id: 'b2', facilityUid: fb.uid, workDone: 0, workRequired: 5, workersRequired: 1 }),
      ],
    })
    s.resources.credits = 50000
    const r = rushBuildTask(s, 'b2')
    expect(r.result.ok).toBe(true)
    expect(r.state.buildQueue[0]!.workDone).toBeGreaterThan(0)
    expect(r.state.buildQueue[1]!.workDone).toBe(0)
  })

  it('CZ-3d placeFacility / upgradeFacility 在 buildSeq 撞车既有任务 id 时自动顺延，绝不生成重复 id', () => {
    const other = fac('luna_solar', 'luna', { uid: 'other-fac', phase: 1, gx: -20, gy: 10 })
    const occupiedB1 = task({ id: 'b1', facilityUid: other.uid, actionType: 'upgrade' })
    const s1 = mkState({
      facilities: [other],
      buildQueue: [occupiedB1],
      buildSeq: 1,
      chapter: 2,
    })
    s1.resources.credits = 50000
    const placed = placeFacility(s1, 'luna_printer', 15, -5)
    const ids = placed.buildQueue.map((t) => t.id)
    expect(placed.buildQueue).toHaveLength(2)
    expect(new Set(ids).size).toBe(ids.length)
    expect(ids).not.toContain(occupiedB1.id + '-dup')
    expect(placed.buildQueue[0]!.id).toBe('b1')

    // upgradeFacility：目标设施本身无任务，但队列里别的任务已占用 b1
    const upTarget = fac('luna_printer', 'luna', { uid: 'up-target', phase: 1, gx: 30, gy: 10 })
    const s2 = mkState({
      facilities: [upTarget, other],
      buildQueue: [occupiedB1],
      buildSeq: 1,
      chapter: 2,
    })
    s2.resources.credits = 50000
    s2.resources.alloy = 20000
    const upgraded = upgradeFacility(s2, upTarget.uid)
    const newUp = upgraded.buildQueue.find((t) => t.facilityUid === upTarget.uid)
    expect(newUp).toBeDefined()
    expect(newUp!.id).not.toBe('b1')
    expect(new Set(upgraded.buildQueue.map((t) => t.id)).size).toBe(upgraded.buildQueue.length)
  })

  it('CZ-5 placeFacility 拒绝 NaN / Infinity 坐标：原状态引用返回、不扣拨款、不产生幽灵建筑', () => {
    const s = mkState()
    for (const [gx, gy] of [[NaN, 0], [0, Infinity], [-Infinity, -Infinity], [NaN, NaN]] as const) {
      const out = placeFacility(s, 'luna_printer', gx, gy)
      expect(out).toBe(s)
      expect(out.resources.credits).toBe(s.resources.credits)
      expect(out.facilities).toHaveLength(s.facilities.length)
      expect(out.buildQueue).toHaveLength(0)
    }
  })
})
