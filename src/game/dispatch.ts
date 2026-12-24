/**
 * 后勤调度（纯函数，无 DOM / React / three）
 * ==================================================================
 * 下一阶段「后期调度闭环」的两条玩家主动动作：
 *
 *   1. 采购 —— 用拨款向 UEG 采购合金 / 组件。
 *      · 每章有配额（跨章自动重置），按仓储余量封顶，避免「花钱买溢出」；
 *      · 单价刻意高于返航卸货价（LUNA_CARGO_ALLOY_CREDITS / LUNA_CARGO_COMPONENTS_CREDITS），
 *        不存在「买进再运回换钱」的套利。
 *   2. 赶工 —— 付费把**正在施工**的任务立即推进 RUSH_DAYS 游戏天工时。
 *      · 照常消耗当日材料（与 tickBuildQueue 同口径，含打印站折扣）；
 *      · 不绕过工位 / 材料 / 受损约束，也不代替 tick 的完工结算
 *        （进度顶到 workRequired 后由下一 tick 走既有 finish 路径）。
 *
 * 中性原则：两者都是玩家主动发起的一次性动作，不进 tick，不改任何产能与价格基线，
 * 因此既有经济回归（远征模拟、章节节奏）不受影响。
 */
import { hasPrinter, materialNeed, planBuildAssignments, taskWorkersRequired } from './buildQueue'
import { BUILDING_MAP, LOG_LIMIT, PRINTER_DISCOUNT } from './constants'
import { effectiveChapter } from './objectives'
import type { BuildTask, DispatchState, Facility, GameState } from './types'

// ---------------------------------------------------------------- 采购

export type ProcureKey = 'alloy' | 'components'

/** 采购单价（₵）：高于返航卸货价，杜绝「买进 → 运回换钱」套利 */
export const PROCURE_UNIT_PRICE: Record<ProcureKey, number> = { alloy: 9, components: 16 }
/** 单次采购批量（合金吨 / 组件件） */
export const PROCURE_BATCH: Record<ProcureKey, number> = { alloy: 50, components: 25 }
/** 每章采购配额：够救一次卡料，不够替代产线 */
export const PROCURE_QUOTA_PER_CHAPTER: Record<ProcureKey, number> = { alloy: 300, components: 150 }

const PROCURE_NAME: Record<ProcureKey, string> = { alloy: '合金', components: '组件' }

export type ProcureFailReason =
  | 'invalid_amount'
  | 'quota_exhausted'
  | 'storage_full'
  | 'insufficient_credits'

/** 采购报价的最小输入（UI 可用 selector 订阅，不必传整个 GameState） */
export interface ProcureQuoteInput {
  resources: Pick<GameState['resources'], 'credits' | 'alloy' | 'components'>
  capacities: Pick<GameState['capacities'], 'alloy' | 'components'>
  dispatch?: DispatchState
  chapter: number
  mode: GameState['mode']
}

export interface ProcureQuote {
  key: ProcureKey
  unitPrice: number
  /** 本次实际采购量（受配额与仓储余量封顶） */
  amount: number
  cost: number
  quotaLeft: number
  storageLeft: number
  ok: boolean
  reason?: ProcureFailReason
}

// ---------------------------------------------------------------- 赶工

/** 每次赶工推进的工时（游戏天） */
export const RUSH_DAYS = 1
/** 赶工费按设施等级：L0 设施 / L1 巨构 / L2 奇观 */
export const RUSH_COST_BY_TIER: readonly number[] = [60, 160, 360]
/** 剩余工时低于该值视为「已到顶」，不再接受赶工（由 tick 收尾） */
const RUSH_EPS = 1e-6

export type RushFailReason =
  | 'task_not_found'
  | 'paused'
  | 'already_done'
  | 'awaiting_repair'
  | 'awaiting_workers'
  | 'insufficient_materials'
  | 'insufficient_credits'

export interface RushQuoteInput {
  facilities: Facility[]
  buildQueue: BuildTask[]
  resources: Pick<GameState['resources'], 'credits' | 'alloy' | 'components'>
}

export interface RushQuote {
  taskId: string
  name: string
  cost: number
  /** 本次实际推进的工时（不超过剩余工时） */
  days: number
  alloy: number
  components: number
  ok: boolean
  reason?: RushFailReason
}

// ---------------------------------------------------------------- 状态归一

export function emptyDispatch(chapter = 1): DispatchState {
  return { bought: { alloy: 0, components: 0 }, chapter, rushed: 0 }
}

/** 坏档 / 旧档 / 脏数据都收敛成可用状态；数值一律夹到非负有限数 */
export function normalizeDispatch(raw: unknown, fallbackChapter: number): DispatchState {
  const src = (raw ?? {}) as Partial<DispatchState>
  const num = (v: unknown): number =>
    typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0
  const bought = (src.bought ?? {}) as Partial<DispatchState['bought']>
  const chapter =
    typeof src.chapter === 'number' && Number.isFinite(src.chapter) ? src.chapter : fallbackChapter
  return {
    bought: { alloy: num(bought.alloy), components: num(bought.components) },
    chapter,
    rushed: num(src.rushed),
  }
}

/** 当前有效的调度状态：跨章自动清空已采购量（配额按章重置） */
export function dispatchOf(state: Pick<GameState, 'dispatch' | 'mode' | 'chapter'>): DispatchState {
  const chapter = effectiveChapter(state)
  const d = normalizeDispatch(state.dispatch, chapter)
  return d.chapter === chapter ? d : { ...d, bought: { alloy: 0, components: 0 }, chapter }
}

// ---------------------------------------------------------------- 采购实现

export function procureQuote(
  state: ProcureQuoteInput,
  key: ProcureKey,
  batches = 1,
): ProcureQuote {
  const d = dispatchOf(state)
  const unitPrice = PROCURE_UNIT_PRICE[key]
  const validBatches = Number.isFinite(batches) && batches > 0 ? Math.floor(batches) : 0
  const want = PROCURE_BATCH[key] * validBatches
  const quotaLeft = Math.max(0, PROCURE_QUOTA_PER_CHAPTER[key] - d.bought[key])
  const storageLeft = Math.max(0, state.capacities[key] - state.resources[key])
  const amount = Math.max(0, Math.min(want, quotaLeft, storageLeft))
  const cost = Math.ceil(amount * unitPrice)

  let reason: ProcureFailReason | undefined
  if (validBatches === 0) reason = 'invalid_amount'
  else if (quotaLeft <= 0) reason = 'quota_exhausted'
  else if (storageLeft <= 0) reason = 'storage_full'
  else if (state.resources.credits < cost) reason = 'insufficient_credits'

  return { key, unitPrice, amount, cost, quotaLeft, storageLeft, ok: !reason, reason }
}

export type ProcureResult =
  | { ok: true; key: ProcureKey; amount: number; cost: number }
  | { ok: false; reason: ProcureFailReason }

/** 采购：扣拨款、加库存、累计本章配额；失败时原样返回 prev（不改状态） */
export function procure(
  prev: GameState,
  key: ProcureKey,
  batches = 1,
): { state: GameState; result: ProcureResult } {
  const q = procureQuote(prev, key, batches)
  if (!q.ok) return { state: prev, result: { ok: false, reason: q.reason ?? 'invalid_amount' } }
  const d = dispatchOf(prev)
  return {
    state: {
      ...prev,
      resources: {
        ...prev.resources,
        credits: prev.resources.credits - q.cost,
        [key]: prev.resources[key] + q.amount,
      },
      dispatch: { ...d, bought: { ...d.bought, [key]: d.bought[key] + q.amount } },
      log: [
        {
          t: prev.day,
          text: `采购${PROCURE_NAME[key]} +${q.amount}（−${q.cost}₵）`,
          level: 'info' as const,
        },
        ...prev.log,
      ].slice(0, LOG_LIMIT),
    },
    result: { ok: true, key, amount: q.amount, cost: q.cost },
  }
}

// ---------------------------------------------------------------- 赶工实现

export function rushQuote(state: RushQuoteInput, taskId: string): RushQuote {
  const base: RushQuote = {
    taskId,
    name: '',
    cost: 0,
    days: 0,
    alloy: 0,
    components: 0,
    ok: false,
  }
  const task = state.buildQueue.find((t) => t.id === taskId)
  if (!task) return { ...base, reason: 'task_not_found' }
  const facility = state.facilities.find((f) => f.uid === task.facilityUid)
  const def = facility ? BUILDING_MAP[facility.defId] : undefined
  if (!facility || !def) return { ...base, reason: 'task_not_found' }

  const remain = task.workRequired - task.workDone
  const days = Math.max(0, Math.min(RUSH_DAYS, remain))
  const cost = Math.ceil((RUSH_COST_BY_TIER[def.tier] ?? RUSH_COST_BY_TIER[0]) * days)
  const discount = hasPrinter(state) ? PRINTER_DISCOUNT : 1
  const need = materialNeed(def, task, days, discount)
  const quote: RushQuote = {
    taskId,
    name: def.name,
    cost,
    days,
    alloy: need.alloy,
    components: need.components,
    ok: false,
  }

  if (task.status === 'paused') return { ...quote, reason: 'paused' }
  // 维修任务的对象必须仍处于受损态；建造/升级任务在设施受损时让位给维修队（与 tick 同口径）
  if (task.actionType === 'repair' ? !facility.damaged : !!facility.damaged) {
    return { ...quote, reason: task.actionType === 'repair' ? 'already_done' : 'awaiting_repair' }
  }
  if (remain <= RUSH_EPS) return { ...quote, reason: 'already_done' }
  const assigned = planBuildAssignments(state)[task.id] ?? 0
  const crewNeed = taskWorkersRequired(task, def.id)
  if (assigned < crewNeed) return { ...quote, reason: 'awaiting_workers' }
  if (state.resources.alloy < need.alloy || state.resources.components < need.components) {
    return { ...quote, reason: 'insufficient_materials' }
  }
  if (state.resources.credits < cost) return { ...quote, reason: 'insufficient_credits' }
  return { ...quote, ok: true }
}

export type RushResult =
  | { ok: true; cost: number; days: number }
  | { ok: false; reason: RushFailReason }

/**
 * 赶工：任务进度 +RUSH_DAYS（不超过剩余工时），扣拨款与当日材料。
 * 不改 facility.phase，也不直接完工 —— 顶到 workRequired 后由下一 tick 的 finish 收尾，
 * 避免在这里复制一套完工副作用（builtCount / 事件 / 阶段投影）。
 */
export function rushBuildTask(
  prev: GameState,
  taskId: string,
): { state: GameState; result: RushResult } {
  const q = rushQuote(prev, taskId)
  if (!q.ok) return { state: prev, result: { ok: false, reason: q.reason ?? 'task_not_found' } }
  // 阶段 CZ：只加速首个匹配槽位，异常重复 id 下不让第二个同 id 任务免费蹭进度
  const taskIndex = prev.buildQueue.findIndex((t) => t.id === taskId)
  const task = taskIndex >= 0 ? prev.buildQueue[taskIndex] : undefined
  if (!task) return { state: prev, result: { ok: false, reason: 'task_not_found' } }
  const workDone = Math.min(task.workRequired, task.workDone + q.days)
  const d = dispatchOf(prev)
  return {
    state: {
      ...prev,
      resources: {
        ...prev.resources,
        credits: prev.resources.credits - q.cost,
        alloy: prev.resources.alloy - q.alloy,
        components: prev.resources.components - q.components,
      },
      buildQueue: prev.buildQueue.map((t, i) =>
        i === taskIndex
          ? {
              ...t,
              workDone,
              spent: {
                credits: t.spent.credits,
                alloy: t.spent.alloy + q.alloy,
                components: t.spent.components + q.components,
              },
            }
          : t,
      ),
      dispatch: { ...d, rushed: d.rushed + 1 },
      log: [
        {
          t: prev.day,
          text: `赶工：${q.name} 推进 ${q.days} 天工时（−${q.cost}₵）`,
          level: 'info' as const,
        },
        ...prev.log,
      ].slice(0, LOG_LIMIT),
    },
    result: { ok: true, cost: q.cost, days: q.days },
  }
}
