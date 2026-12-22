import { describe, it, expect } from 'vitest'
import { tick } from '../engine'
import { placeFacility } from '../engineBuild'
import { toggleBuildTaskPause } from '../buildQueue'
import { BUILD_ALLOY_PER_STAGE } from '../constants'
import {
  PROCURE_BATCH,
  PROCURE_QUOTA_PER_CHAPTER,
  PROCURE_UNIT_PRICE,
  RUSH_COST_BY_TIER,
  RUSH_DAYS,
  dispatchOf,
  normalizeDispatch,
  procure,
  procureQuote,
  rushBuildTask,
  rushQuote,
} from '../dispatch'
import type { BuildTask, GameState } from '../types'
import { fac, mkState } from './helpers'

/** 有工位、有拨款、有材料的月面开局（赶工/采购的通用底座） */
function baseState(over: Partial<GameState> = {}): GameState {
  const s = mkState()
  return mkState({
    facilities: [fac('luna_habitat', 'luna', { uid: 'hab' })],
    resources: { ...s.resources, credits: 5000, alloy: 500, components: 200 },
    ...over,
  })
}

describe('后勤调度 · 采购', () => {
  it('成功：扣拨款、加库存、累计本章配额、写日志，且不改原状态', () => {
    const s = baseState()
    const { state, result } = procure(s, 'alloy')
    expect(result).toEqual({
      ok: true,
      key: 'alloy',
      amount: PROCURE_BATCH.alloy,
      cost: PROCURE_BATCH.alloy * PROCURE_UNIT_PRICE.alloy,
    })
    expect(state.resources.alloy).toBe(s.resources.alloy + PROCURE_BATCH.alloy)
    expect(state.resources.credits).toBe(s.resources.credits - PROCURE_BATCH.alloy * PROCURE_UNIT_PRICE.alloy)
    expect(state.dispatch?.bought.alloy).toBe(PROCURE_BATCH.alloy)
    expect(state.log[0].text).toContain('采购合金')
    // 纯函数：prev 不被改写
    expect(s.resources.alloy).toBe(500)
    expect(s.dispatch).toBeUndefined()
  })

  it('拨款不足 → 失败且状态不变', () => {
    const s = baseState({ resources: { ...baseState().resources, credits: 100 } })
    const { state, result } = procure(s, 'alloy')
    expect(result).toEqual({ ok: false, reason: 'insufficient_credits' })
    expect(state).toBe(s)
  })

  it('配额按章累计：用尽后拒绝，跨章自动重置', () => {
    let s = baseState({ resources: { ...baseState().resources, credits: 20000 } })
    const batches = PROCURE_QUOTA_PER_CHAPTER.alloy / PROCURE_BATCH.alloy
    for (let i = 0; i < batches; i++) {
      const r = procure(s, 'alloy')
      expect(r.result.ok).toBe(true)
      s = r.state
    }
    expect(s.dispatch?.bought.alloy).toBe(PROCURE_QUOTA_PER_CHAPTER.alloy)
    expect(procureQuote(s, 'alloy').reason).toBe('quota_exhausted')

    const nextChapter = { ...s, chapter: s.chapter + 1 }
    expect(dispatchOf(nextChapter).bought.alloy).toBe(0)
    expect(procureQuote(nextChapter, 'alloy').ok).toBe(true)
  })

  it('仓储余量封顶：买不满一批时按余量成交，满仓直接拒绝', () => {
    const tight = baseState({
      resources: { ...baseState().resources, alloy: 100 },
      capacities: { ...baseState().capacities, alloy: 120 },
    })
    const q = procureQuote(tight, 'alloy')
    expect(q.ok).toBe(true)
    expect(q.amount).toBe(20)
    expect(q.cost).toBe(20 * PROCURE_UNIT_PRICE.alloy)

    const full = baseState({
      resources: { ...baseState().resources, alloy: 1500 },
      capacities: { ...baseState().capacities, alloy: 1500 },
    })
    expect(procureQuote(full, 'alloy').reason).toBe('storage_full')
  })

  it('非法批量 → invalid_amount', () => {
    const s = baseState()
    expect(procure(s, 'alloy', 0).result).toEqual({ ok: false, reason: 'invalid_amount' })
    expect(procure(s, 'components', -2).result).toEqual({ ok: false, reason: 'invalid_amount' })
    expect(procure(s, 'components', Number.NaN).result).toEqual({ ok: false, reason: 'invalid_amount' })
  })

  it('沙盒按第 7 章计配额（与建造解锁同口径）', () => {
    const s = baseState({ mode: 'sandbox', chapter: 1 })
    expect(dispatchOf(s).chapter).toBe(7)
    expect(procureQuote(s, 'components').ok).toBe(true)
  })

  it('归一化：脏数据 / 旧档收敛成非负有限数', () => {
    const d = normalizeDispatch(
      { bought: { alloy: -5, components: Number.NaN }, chapter: 'x', rushed: 3 },
      2,
    )
    expect(d).toEqual({ bought: { alloy: 0, components: 0 }, chapter: 2, rushed: 3 })
    expect(normalizeDispatch(undefined, 1).chapter).toBe(1)
  })
})

describe('后勤调度 · 赶工', () => {
  /** 开工一座月壤仓储舱（tier0 / 2 阶段 / 造价含合金），任务 id = b1 */
  const withTask = (over: Partial<GameState> = {}) => placeFacility(baseState(over), 'luna_storage', 10, 10)

  it('施工中任务：进度 +1 天、扣赶工费与当日材料、累计 spent 与统计', () => {
    const s = withTask()
    const q = rushQuote(s, 'b1')
    expect(q.ok).toBe(true)
    expect(q.days).toBe(RUSH_DAYS)
    expect(q.cost).toBe(RUSH_COST_BY_TIER[0])
    // 无打印站 → 不打折；仓储舱造价 alloy 40
    expect(q.alloy).toBeCloseTo(40 * BUILD_ALLOY_PER_STAGE * RUSH_DAYS, 6)
    expect(q.components).toBe(0)

    const { state, result } = rushBuildTask(s, 'b1')
    expect(result).toEqual({ ok: true, cost: q.cost, days: RUSH_DAYS })
    expect(state.buildQueue[0].workDone).toBe(RUSH_DAYS)
    expect(state.buildQueue[0].spent.alloy).toBeCloseTo(q.alloy, 6)
    expect(state.resources.credits).toBe(s.resources.credits - q.cost)
    expect(state.resources.alloy).toBeCloseTo(s.resources.alloy - q.alloy, 6)
    expect(state.dispatch?.rushed).toBe(1)
    // 纯函数：prev 不被改写；赶工不代替完工（phase 仍由 tick 投影）
    expect(s.buildQueue[0].workDone).toBe(0)
    expect(state.facilities.find((f) => f.defId === 'luna_storage')?.phase).toBe(0)
  })

  it('工位不足 → awaiting_workers（赶工不绕过人力约束）', () => {
    const s = placeFacility(mkState(), 'luna_storage', 10, 10)
    expect(rushQuote(s, 'b1').reason).toBe('awaiting_workers')
    expect(rushBuildTask(s, 'b1').state).toBe(s)
  })

  it('缺料 → insufficient_materials；缺钱 → insufficient_credits', () => {
    const noAlloy = withTask({ resources: { ...baseState().resources, alloy: 0 } })
    expect(rushQuote(noAlloy, 'b1').reason).toBe('insufficient_materials')

    const poor = withTask({ resources: { ...baseState().resources, credits: 200 } })
    expect(poor.buildQueue.length).toBe(1)
    expect(rushQuote(poor, 'b1').reason).toBe('insufficient_credits')
  })

  it('暂停 / 设施受损 / 任务不存在 → 各自拒绝', () => {
    const s = withTask()
    const paused = toggleBuildTaskPause(s, 'b1').state
    expect(rushQuote(paused, 'b1').reason).toBe('paused')

    const damaged: GameState = {
      ...s,
      facilities: s.facilities.map((f) => (f.defId === 'luna_storage' ? { ...f, damaged: true } : f)),
    }
    expect(rushQuote(damaged, 'b1').reason).toBe('awaiting_repair')

    expect(rushQuote(s, 'nope').reason).toBe('task_not_found')
  })

  it('维修任务：设施已修好 → already_done；仍受损 → 可赶工', () => {
    const repairTask: BuildTask = {
      id: 'b9',
      facilityUid: 'p1',
      planet: 'luna',
      actionType: 'repair',
      targetLevel: null,
      workDone: 0,
      workRequired: 1,
      workersRequired: 1,
      status: 'queued',
      spent: { credits: 0, alloy: 0, components: 0 },
      queuedDay: 1,
    }
    const healthy = baseState({
      facilities: [fac('luna_habitat', 'luna', { uid: 'hab' }), fac('luna_printer', 'luna', { uid: 'p1' })],
      buildQueue: [repairTask],
    })
    expect(rushQuote(healthy, 'b9').reason).toBe('already_done')

    const broken: GameState = {
      ...healthy,
      facilities: healthy.facilities.map((f) => (f.uid === 'p1' ? { ...f, damaged: true } : f)),
    }
    expect(rushQuote(broken, 'b9').ok).toBe(true)
    // 维修不耗材料
    expect(rushQuote(broken, 'b9').alloy).toBe(0)
  })

  it('进度封顶：剩余不足一天只推进剩余量，到顶后拒绝，完工仍由 tick 结算', () => {
    const s = withTask()
    const half: GameState = {
      ...s,
      buildQueue: s.buildQueue.map((t) => ({ ...t, workDone: t.workRequired - 0.4 })),
    }
    const q = rushQuote(half, 'b1')
    expect(q.days).toBeCloseTo(0.4, 6)
    expect(q.cost).toBe(Math.ceil(RUSH_COST_BY_TIER[0] * 0.4))

    const topped = rushBuildTask(half, 'b1').state
    expect(topped.buildQueue[0].workDone).toBeCloseTo(topped.buildQueue[0].workRequired, 6)
    expect(rushQuote(topped, 'b1').reason).toBe('already_done')

    const after = tick(topped, 0.5).state
    expect(after.buildQueue.find((t) => t.id === 'b1')).toBeUndefined()
    expect(after.facilities.find((f) => f.defId === 'luna_storage')?.phase).toBe(2)
  })

  it('打印站完工 → 赶工材料同享 75 折（与 tick 同口径）', () => {
    const s = withTask({
      facilities: [fac('luna_habitat', 'luna', { uid: 'hab' }), fac('luna_printer', 'luna', { uid: 'pr' })],
    })
    expect(rushQuote(s, 'b1').alloy).toBeCloseTo(40 * BUILD_ALLOY_PER_STAGE * 0.75, 6)
  })
})
