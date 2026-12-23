// 离线收益（纯函数）：只结算生产/施工/物流，不推进剧情与事件
import { LOG_LIMIT } from './constants'
import { tick } from './engine'
import { countCompleted } from './workforce'
import type { GameState, ResourceKey } from './types'

/** 少于 1 分钟不结算，避免切标签页也弹报告 */
export const OFFLINE_MIN_AWAY_SECONDS = 60
/** 离线累计上限：45 分钟，超出部分不再计入 */
export const OFFLINE_MAX_AWAY_SECONDS = 45 * 60
/** 离线效率：不是挂机游戏，离线只给 30% 产出 */
export const OFFLINE_EFFICIENCY = 0.3
/** 模拟步长（游戏天）：拆小步让昼夜、电力、库存截断按顺序生效 */
const OFFLINE_STEP_DAYS = 0.5

export interface OfflineReport {
  awaySeconds: number
  simulatedSeconds: number
  efficiency: number
  capApplied: boolean
  gains: Partial<Record<ResourceKey, number>>
  completed: number
  at: number
}

function completeCount(state: GameState): number {
  // N-04 阶段二：委托 workforce 权威层（未知 defId 按单阶段兜底，保持离线历史口径）
  return countCompleted(state)
}

/**
 * @param awaySeconds 现实离线秒数
 * @returns 新状态与报告；不足最小离线时长时原样返回，报告为 null
 */
export function simulateOffline(
  state: GameState,
  awaySeconds: number,
  now = Date.now(),
): { state: GameState; report: OfflineReport | null } {
  // 阶段 CW：坏结局（终局锁死，设定「停转后 · 不可逆、不再自动推进时间」）绝不进行任何离线收益/天数结算
  if (state.milestones?.badEnding) {
    return { state, report: null }
  }
  // 时钟回拨/坏时间戳：awaySeconds 为负或非有限值时直接放弃结算，绝不倒扣资源
  if (!Number.isFinite(awaySeconds) || awaySeconds < OFFLINE_MIN_AWAY_SECONDS) {
    return { state, report: null }
  }

  const capApplied = awaySeconds > OFFLINE_MAX_AWAY_SECONDS
  const countedSeconds = Math.min(awaySeconds, OFFLINE_MAX_AWAY_SECONDS)
  const simulatedSeconds = countedSeconds * OFFLINE_EFFICIENCY
  let remaining = simulatedSeconds * 0.5 // 1 游戏天 = 2 现实秒

  const before = { ...state.resources }
  const completedBefore = completeCount(state)
  let sim: GameState = {
    ...state,
    speed: 0,
    eventsEnabled: false,
    activeEvents: [],
    eventWarnings: [],
    milestones: state.milestones,
  }

  while (remaining > 1e-6) {
    const step = Math.min(OFFLINE_STEP_DAYS, remaining)
    sim = tick(sim, step, { offline: true }).state
    remaining -= step
  }

  const gains: Partial<Record<ResourceKey, number>> = {}
  for (const key of Object.keys(before) as ResourceKey[]) {
    const delta = sim.resources[key] - before[key]
    if (Math.abs(delta) >= 0.05) gains[key] = Math.round(delta * 10) / 10
  }

  const summary =
    `离线结算 ${Math.round(simulatedSeconds)}s：` +
    (Object.keys(gains).length
      ? Object.entries(gains)
          .map(([k, v]) => `${k} ${v! > 0 ? '+' : ''}${v}`)
          .join('，')
      : '仓储已满，无净产出')

  // 汇总日志置顶，但要保留模拟期间的施工/到货日志（不能丢掉 sim.log 换成旧日志）
  sim = {
    ...sim,
    log: [
      { t: sim.day, text: summary, level: 'event' as const },
      ...sim.log,
    ].slice(0, LOG_LIMIT),
  }

  return {
    // 阶段 CW：离线循环开始时临时把 sim 置为 eventsEnabled=false 并清空活动事件/预警（仅为离线期不掷新事件），
    // 旧代码直接把 sim 作为返回状态带出，导致任何离线 >60s 的战役档读档后 eventsEnabled 永久变 false 并随自动存档落盘、
    // 离线前正在进行的 activeEvents / eventWarnings 被抹掉。此处恢复全部原事件状态（数组浅拷贝防共享引用）。
    state: {
      ...sim,
      eventsEnabled: state.eventsEnabled,
      activeEvents: [...state.activeEvents],
      eventWarnings: [...state.eventWarnings],
    },
    report: {
      awaySeconds: Math.floor(awaySeconds),
      simulatedSeconds: Math.round(simulatedSeconds),
      efficiency: OFFLINE_EFFICIENCY,
      capApplied,
      gains,
      completed: Math.max(0, completeCount(sim) - completedBefore),
      at: now,
    },
  }
}
