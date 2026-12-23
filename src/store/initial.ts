/**
 * 初始状态 / 读档（从 useStore.ts 拆出，行为逐行保持）
 * ==================================================================
 * · buildState / freshInitial：新档默认值（新游戏 / 重置 / 读档底座）
 * · loadInitial：读槽位 → 持久化解码迁移 → restoreGameState（合并 + 离线结算）
 *   读档后仍停在标题屏（started=false），由「继续存档」正式开局。
 */
import { computeCapacities } from '../game/engine'
import { emptyDispatch } from '../game/dispatch'
import { MORALE_MAX } from '../game/pressure'
import {
  BUILDING_MAP,
  EVENT_FIRST_DAY,
  INITIAL_FACILITIES,
  INITIAL_RESOURCES,
} from '../game/constants'
import type { Facility, GameMode, GameState, ResourceKey } from '../game/types'
import type { OfflineReport } from '../game/offline'
import { restoreGameState, saveRepo, type DecodedSave } from '../persistence'
import { readFxQuality, readLabelsEnabled } from '../persistence/prefs'

/** loadInitial 在模块加载时执行，报告先落这里，再由 store 初始状态接管 */
export let pendingOfflineReport: OfflineReport | null = null

/** 清掉模块级挂起的离线报告（reset / 检查点重试等路径用） */
export function clearPendingOfflineReport(): void {
  pendingOfflineReport = null
}

function seedFacilities(): { facilities: Facility[]; uidSeq: number } {
  let seq = 1
  const facilities: Facility[] = INITIAL_FACILITIES.map(({ defId, gx, gy }) => {
    const def = BUILDING_MAP[defId]
    return {
      uid: `f${seq++}`,
      defId,
      planet: def.planet,
      gx,
      gy,
      level: 1,
      phase: def.phases ?? 1,
      active: false,
    }
  })
  return { facilities, uidSeq: 100 }
}

export function buildState(mode: GameMode, started: boolean): GameState {
  const { facilities, uidSeq } = seedFacilities()
  const resources: Record<ResourceKey, number> =
    mode === 'sandbox'
      ? { power: 0, powerEarth: 0, he3: 200, water: 200, alloy: 3000, components: 600, crew: 0, credits: 6000 }
      : { ...INITIAL_RESOURCES }
  const base: GameState = {
    resources,
    fxQuality: readFxQuality('high'),
    capacities: { power: 0, powerEarth: 0, he3: 120, water: 100, alloy: 1500, components: 400, crew: 0, credits: 0 },
    facilities,
    day: 1,
    phases: { luna: 0.12, earth: 0.3 },
    uidSeq,
    speed: started ? 1 : 0,
    planet: 'luna',
    chapter: 1,
    thrust: 0,
    escort: 4,
    eventsEnabled: mode === 'campaign',
    labelsEnabled: readLabelsEnabled(true),
    buildDefId: null,
    selectedUid: null,
    log: [
      { t: 1, text: '先遣队已着陆月面，等待总工程师指令', level: 'event' },
      { t: 1, text: '任务：让月面亮起来（CH.1 月面第一束光）', level: 'info' },
    ],
    stats: { he3Shipped: 0, builtCount: facilities.length, travelCount: 0 },
    started,
    mode,
    missions: { done: [], emergencyGranted: [] },
    milestones: {
      firstIgnition: false,
      stoppedRotation: false,
      globalIgnition: false,
      departed: false,
      arrived: false,
      prosperityCrew: false,
      prosperityBuilt: false,
      prosperityWealth: false,
      stellarNavBlocked: false,
    },
    activeEvents: [],
    eventWarnings: [],
    nextEventDay: EVENT_FIRST_DAY + 3,
    shipments: [],
    shipBuffer: 0,
    earthSpin: 1,
    starSystem: 'sol',
    techTree: { unlockedTechs: [], points: 0 },
    rocketCargo: null,
    arrivalSettled: true,
    buildQueue: [],
    buildSeq: 1,
    offlineReport: null,
    // 下一阶段 · 后勤调度：采购配额按章重置（新档从第 1 章起算）
    dispatch: emptyDispatch(1),
    // 阶段 CX：显式写出可选压力/叙事字段的中性健康初值！
    // zustand set 为浅合并——若这些 key 不在 base 中，开新局或读无这些字段的老档时，上一局的
    // 断供停摆（stress≥3→产能×0）、高月尘、低士气、抉择冷却、微陨石周期去重标记与旧电台台词会原样残留进新会话！
    // 值为 undefined 的键经对象展开后仍是 own property，浅合并时同样能覆盖清除 store 旧值（JSON.stringify 落盘自动忽略 undefined）。
    stress: { luna: 0, earth: 0 },
    dust: 0,
    morale: MORALE_MAX,
    moraleChoice: null,
    moraleChoiceDay: undefined,
    lastImpactCycle: undefined,
    radio: null,
  }
  const result: GameState = base
  result.offlineReport = null
  result.capacities = computeCapacities(result)
  return result
}

export function freshInitial(): GameState {
  const base = buildState('campaign', false)
  base.offlineReport = null
  return base
}

/**
 * 启动 / 切槽读档：持久化层解码迁移 → restoreGameState 合并 + 离线结算。
 * 损坏 / 缺失 / 不匹配 → 回默认新档；pendingOfflineReport 同步写入模块级变量。
 */
export interface LoadInitialResult {
  state: GameState
  /** 是否真实从存储/给定信封恢复成功（false 表示空槽、读取失败、解码失败或恢复异常——state 只是安全底座，绝不能当读档成功直接开局写盘！） */
  loaded: boolean
}

/**
 * 阶段 CX：带明确成败标志的读档底座。与旧 loadInitial 的区别是绝不把「回退 fresh 新档」伪装成「读档成功」。
 * opts.decoded 显式传入（含 null）时直接复用调用方已读出的信封，消除二次读盘的 TOCTOU 竞态。
 * skipOffline=true（检查点恢复）时令离线时间差为 0，精确回到快照天数与资源。
 */
export async function loadInitialChecked(
  slot?: number,
  opts?: { skipOffline?: boolean; decoded?: DecodedSave | null },
): Promise<LoadInitialResult> {
  const base = freshInitial()
  pendingOfflineReport = null
  if (typeof window === 'undefined') return { state: base, loaded: false }
  try {
    const decoded = opts && 'decoded' in opts ? (opts.decoded ?? null) : await saveRepo.read(slot ?? 0)
    if (!decoded) return { state: base, loaded: false }
    const now = opts?.skipOffline ? (decoded.savedAt ?? Date.now()) : Date.now()
    const { state, offlineReport } = restoreGameState(decoded, base, now)
    if (offlineReport) pendingOfflineReport = offlineReport
    return { state, loaded: true }
  } catch {
    return { state: base, loaded: false }
  }
}

export async function loadInitial(slot?: number, opts?: { skipOffline?: boolean }): Promise<GameState> {
  return (await loadInitialChecked(slot, opts)).state
}