import { describe, expect, it } from 'vitest'
import { restoreGameState } from '../restore'
import { placeFacility } from '../../game/engineBuild'
import { workersRequiredFor } from '../../game/buildQueue'
import { tick } from '../../game/engine'
import { BUILDING_MAP } from '../../game/constants'
import type { DecodedSave, SavePayload } from '../schema'
import type { GameState } from '../../game/types'
import { fac, mkState } from '../../game/__tests__/helpers'

/**
 * 阶段 CZ：读档后施工队列与未完工设施对账闭环。
 * savedAt 一律传 null（不触发离线收益结算，专注验证恢复本身的对账与任务序列一致性）。
 */

function mkDecoded(payload: unknown): DecodedSave {
  return {
    payload: payload as SavePayload,
    savedAt: null,
    schemaVersion: 3,
    source: 'envelope',
    slot: 0,
    mode: 'campaign',
    migrated: false,
  }
}

const baseState = (): GameState => mkState()

describe('阶段 CZ · 读档施工队列与未完工设施对账闭环', () => {
  it('CZ-4a 旧档缺 buildQueue 时，phase=0（刚开工未推进）的设施也必须补入队列并能推进', () => {
    const f0 = fac('luna_excavator', 'luna', { uid: 'f-zero', phase: 0, gx: 0, gy: 0 })
    const { state } = restoreGameState(
      mkDecoded({
        facilities: [f0],
        resources: { ...mkState().resources, alloy: 5000, components: 2000 },
        mode: 'campaign',
      }),
      baseState(),
    )
    const q = state.buildQueue.filter((t) => t.facilityUid === f0.uid)
    expect(q).toHaveLength(1)
    expect(q[0]!.actionType).toBe('build')
    expect(q[0]!.workDone).toBe(0)
    expect(q[0]!.workRequired).toBe(BUILDING_MAP.luna_excavator.phases)
    expect(q[0]!.workersRequired).toBe(workersRequiredFor('luna_excavator'))

    // 补入的任务具备真实推进能力（配上工位设施）
    const withCrew: GameState = {
      ...state,
      speed: 1,
      started: true,
      facilities: [...state.facilities, fac('luna_habitat', 'luna', { uid: 'hab-aid', phase: 1 })],
    }
    const after = tick(withCrew, 1).state
    const facAfter = after.facilities.find((f) => f.uid === f0.uid)!
    expect(facAfter.phase).toBeGreaterThan(0)
  })

  it('CZ-4b 存档带 buildQueue:[]（或清洗后队列缺项）但仍有未完工设施时，恢复对账补全缺失任务且不重复已有任务、不碰完工设施', () => {
    const fa = fac('luna_excavator', 'luna', { uid: 'fa', phase: 0, gx: 0, gy: 0 })
    const fb = fac('luna_excavator', 'luna', { uid: 'fb', phase: 1.2, gx: 10, gy: 0 })
    const fc = fac('luna_excavator', 'luna', { uid: 'fc-done', phase: 3, gx: 20, gy: 0 })
    const fd = fac('luna_storage', 'luna', { uid: 'fd-covered', phase: 0.5, gx: 30, gy: 0 })
    const existingTask = {
      id: 'b1',
      facilityUid: fd.uid,
      planet: 'luna',
      actionType: 'build',
      targetLevel: null,
      workDone: 0.5,
      workRequired: 2,
      workersRequired: 1,
      status: 'queued',
      spent: { credits: 180, alloy: 10, components: 0 },
      queuedDay: 2,
    }

    // 场景 1：buildQueue 显式为空数组
    const r1 = restoreGameState(
      mkDecoded({
        facilities: [fa, fb, fc, fd],
        buildQueue: [],
        resources: { ...mkState().resources },
        mode: 'campaign',
      }),
      baseState(),
    ).state
    expect(r1.buildQueue.filter((t) => t.facilityUid === fa.uid)).toHaveLength(1)
    expect(r1.buildQueue.filter((t) => t.facilityUid === fb.uid)).toHaveLength(1)
    expect(r1.buildQueue.filter((t) => t.facilityUid === fc.uid)).toHaveLength(0)
    expect(r1.buildQueue.filter((t) => t.facilityUid === fd.uid)).toHaveLength(1)
    const fbTask = r1.buildQueue.find((t) => t.facilityUid === fb.uid)!
    expect(fbTask.workDone).toBeCloseTo(1.2, 6)
    expect(fbTask.workRequired).toBe(3)
    // 原有任务只在确实传入队列时原样保留；场景 1 的 fd 与 fa/fb 一样由对账补建，但绝不重复、id 唯一
    expect(r1.buildQueue.find((t) => t.facilityUid === fd.uid)!.id).toMatch(/^b\d+$/)
    expect(new Set(r1.buildQueue.map((t) => t.id)).size).toBe(r1.buildQueue.length)

    // 场景 2：队列里只有部分未完工设施的任务（模拟清洗剔除脏任务后剩下的部分队列）
    const r2 = restoreGameState(
      mkDecoded({
        facilities: [fa, fb, fc, fd],
        buildQueue: [existingTask],
        resources: { ...mkState().resources },
        mode: 'campaign',
      }),
      baseState(),
    ).state
    expect(r2.buildQueue).toHaveLength(3)
    expect(r2.buildQueue.filter((t) => t.facilityUid === fd.uid)).toHaveLength(1)
    expect(r2.buildQueue.find((t) => t.facilityUid === fd.uid)!.id).toBe('b1')
    expect(r2.buildQueue.some((t) => t.facilityUid === fc.uid)).toBe(false)
    expect(new Set(r2.buildQueue.map((t) => t.id)).size).toBe(r2.buildQueue.length)
  })

  it('CZ-4c 补入的任务不得越界（phase>=total 不补）、工位与投入字段健康且可被取消返还合理投入', async () => {
    const { cancelBuildTask } = await import('../../game/buildQueue')
    const fa = fac('luna_storage', 'luna', { uid: 'st-half', phase: 1, gx: 0, gy: 0 })
    const over = fac('luna_storage', 'luna', { uid: 'st-over', phase: 2, gx: 10, gy: 0 })
    const beforeCredits = 4000
    const { state } = restoreGameState(
      mkDecoded({
        facilities: [fa, over],
        buildQueue: [],
        resources: { ...mkState().resources, credits: beforeCredits },
        mode: 'campaign',
      }),
      baseState(),
    )
    expect(state.buildQueue.some((t) => t.facilityUid === over.uid)).toBe(false)
    const t = state.buildQueue.find((x) => x.facilityUid === fa.uid)!
    expect(t).toBeDefined()
    expect(t.workersRequired).toBe(workersRequiredFor('luna_storage'))
    expect(Number.isFinite(t.spent.credits)).toBe(true)
    expect(t.spent.credits).toBeGreaterThan(0)
    expect(t.spent.alloy).toBeGreaterThanOrEqual(0)

    // 救援任务若真补出也能正常取消拿回 50% 投入（spending 只随未完工任务推进累加，不超原造价口径）
    const c = cancelBuildTask(state, t.id)
    expect(c.result.ok).toBe(true)
    expect(c.state.facilities.some((f) => f.uid === fa.uid)).toBe(false)
  })

  it('CZ-3e 读档 buildSeq 缺失/偏小时自动提升到高于现有 b<N> 最大序号；重复 id 保留任务但重编号为唯一 id', () => {
    const fa = fac('luna_solar', 'luna', { uid: 'fa', phase: 1, gx: 0, gy: 0 })
    const fb = fac('luna_solar', 'luna', { uid: 'fb', phase: 1, gx: 10, gy: 0 })
    const baseTask = {
      facilityUid: fa.uid,
      planet: 'luna',
      actionType: 'upgrade',
      targetLevel: 2,
      workDone: 1,
      workRequired: 5,
      workersRequired: 1,
      status: 'queued',
      spent: { credits: 100, alloy: 10, components: 0 },
      queuedDay: 1,
    }
    // 场景 A：队列已有 b3/b5 但缺 buildSeq（或 buildSeq=1）
    const rA = restoreGameState(
      mkDecoded({
        facilities: [fa, fb],
        buildQueue: [
          { ...baseTask, id: 'b3', facilityUid: fa.uid },
          { ...baseTask, id: 'b5', facilityUid: fb.uid },
        ],
        buildSeq: 1,
        resources: { ...mkState().resources, credits: 50000 },
      }),
      baseState(),
    ).state
    expect(rA.buildSeq).toBeGreaterThanOrEqual(6)
    expect(rA.buildQueue).toHaveLength(2)

    // 场景 B：磁盘脏档里本身出现两条同 id 任务——上游 sanitizeBuildQueue 去重保留首条；
    // 第二条指向的若未完工设施，则由 reconcileBuildQueue 补回唯一任务，工地绝不因此丢失
    const fbHalf = { ...fb, phase: 0.5 }
    const rB = restoreGameState(
      mkDecoded({
        facilities: [fa, fbHalf],
        buildQueue: [
          { ...baseTask, id: 'b2', facilityUid: fa.uid },
          { ...baseTask, id: 'b2', facilityUid: fbHalf.uid },
        ],
        buildSeq: 3,
        resources: { ...mkState().resources, credits: 50000 },
      }),
      baseState(),
    ).state
    // fa 是 upgrade 任务 b2（保留）；fbHalf 是 phase=0.5 未完工太阳能阵列，补入 build 任务且 id 不与 b2 冲突
    expect(rB.buildQueue).toHaveLength(2)
    const ids = rB.buildQueue.map((t) => t.id)
    expect(new Set(ids).size).toBe(2)
    expect(rB.buildQueue.some((t) => t.id === 'b2' && t.facilityUid === fa.uid)).toBe(true)
    expect(rB.buildQueue.some((t) => t.facilityUid === fbHalf.uid && t.actionType === 'build')).toBe(true)
    expect(rB.buildSeq).toBeGreaterThan(2)
    // 此后放新建筑也绝不与恢复出的任何任务撞 id
    const placed = placeFacility({ ...rB, chapter: 3 }, 'luna_printer', -30, -15)
    const allIds = placed.buildQueue.map((t) => t.id)
    expect(new Set(allIds).size).toBe(allIds.length)
  })

  it('CZ-4d 未完工受损设施仅有 repair 任务覆盖时，建造职责不被误判已覆盖：补建独立 build 任务，修好后继续施工', () => {
    const fa = fac('luna_excavator', 'luna', { uid: 'fa-dmg-half', phase: 0.5, damaged: true, gx: 0, gy: 0 })
    const repairTask = {
      id: 'r-rep',
      facilityUid: fa.uid,
      planet: 'luna',
      actionType: 'repair',
      targetLevel: null,
      workDone: 0,
      workRequired: 3,
      workersRequired: 2,
      status: 'queued',
      spent: { credits: 80, alloy: 10, components: 0 },
      queuedDay: 1,
    }
    const { state } = restoreGameState(
      mkDecoded({
        facilities: [fa],
        buildQueue: [repairTask],
        resources: { ...mkState().resources, alloy: 5000, components: 2000 },
        mode: 'campaign',
      }),
      baseState(),
    )
    const reps = state.buildQueue.filter((t) => t.actionType === 'repair' && t.facilityUid === fa.uid)
    const builds = state.buildQueue.filter((t) => t.actionType === 'build' && t.facilityUid === fa.uid)
    expect(reps).toHaveLength(1)
    expect(builds).toHaveLength(1)
    expect(new Set(state.buildQueue.map((t) => t.id)).size).toBe(state.buildQueue.length)

    // 模拟维修完成后推进：build 任务接着把 phase 从 0.5 继续往上推
    const next = tick(
      {
        ...state,
        speed: 1,
        facilities: [
          ...state.facilities.map((f) => (f.uid === fa.uid ? { ...f, damaged: false } : f)),
          fac('luna_habitat', 'luna', { uid: 'hab-cz4d', phase: 1 }),
        ],
      },
      1,
    ).state
    expect(next.facilities.find((f) => f.uid === fa.uid)!.phase).toBeGreaterThan(0.5)
  })

  it('契约守护：队列已完整且任务 id 唯一时，读档不新增任务、不篡改正常任务的 id/序号语义', () => {
    const fa = fac('luna_solar', 'luna', { uid: 'fa', phase: 1, gx: 0, gy: 0 })
    const fc = fac('luna_printer', 'luna', { uid: 'fc-half', phase: 0.4, gx: 10, gy: 0 })
    const validTask = {
      id: 'b4',
      facilityUid: fc.uid,
      planet: 'luna',
      actionType: 'build',
      targetLevel: null,
      workDone: 0.4,
      workRequired: 1,
      workersRequired: 1,
      status: 'queued',
      spent: { credits: 140, alloy: 5, components: 0 },
      queuedDay: 2,
    }
    const { state } = restoreGameState(
      mkDecoded({
        facilities: [fa, fc],
        buildQueue: [validTask],
        buildSeq: 7,
        resources: { ...mkState().resources },
      }),
      baseState(),
    )
    expect(state.buildQueue).toHaveLength(1)
    expect(state.buildQueue[0]!.id).toBe('b4')
    expect(state.buildQueue[0]!.workDone).toBeCloseTo(0.4, 6)
    expect(state.buildSeq).toBe(7)
  })
})
