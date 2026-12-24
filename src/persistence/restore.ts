/**
 * 持久化层 · 读档归一（DecodedSave + 新档默认值 → 可开局 GameState）
 * ==================================================================
 * 就是从 useStore.loadInitial 里搬出来的那段合并 / 补默认 / 重算容量 / 离线结算，
 * 行为逐行保持：老档缺字段以 fresh 初始态补齐，缺 savedAt 的 v1 老档不结算离线收益。
 */
import { legacyTasksFromFacilities, workersRequiredFor } from '../game/buildQueue'
import { normalizeDispatch } from '../game/dispatch'
import { effectiveChapter } from '../game/objectives'
import { BUILDING_MAP, EVENT_FIRST_DAY } from '../game/constants'
import { computeCapacities } from '../game/engine'
import { simulateOffline, type OfflineReport } from '../game/offline'
import type { BuildTask, GameState } from '../game/types'
import { sanitizeSavePayload } from './sanitize'
import type { DecodedSave } from './schema'

/**
 * 阶段 CZ：施工队列与未完工设施对账闭环。
 *  - 已有合法任务原样保留（id 重复时保留后续任务本身与投入、仅分配新唯一 id；build 任务的展示工位归一到权威定义）；
 *  - 对所有 0 <= phase < total 且尚无 build 任务覆盖的未完工设施（含 phase===0 刚开工设施），补建等价 build 任务，
 *    覆盖旧档无 buildQueue、显式 buildQueue:[]、脏任务被 sanitizeBuildQueue 剔除后留下孤儿工地三类场景；
 *  - 最后校正 buildSeq，使其不低于队列现有 `b<正整数>` 的最大序号 + 1，杜绝后续入队撞 id。
 */
function reconcileBuildQueue(state: GameState): void {
  const facByUid = new Map(state.facilities.map((f) => [f.uid, f]))
  const usedIds = new Set<string>()
  let seq = Number.isFinite(state.buildSeq) ? Math.max(1, Math.floor(state.buildSeq)) : 1

  const alloc = (): string => {
    while (usedIds.has(`b${seq}`)) seq += 1
    const id = `b${seq}`
    usedIds.add(id)
    seq += 1
    return id
  }

  const queue: BuildTask[] = []
  for (const t of state.buildQueue) {
    const fac = facByUid.get(t.facilityUid)
    const base =
      t.actionType === 'build' && fac ? { ...t, workersRequired: workersRequiredFor(fac.defId) } : t
    if (usedIds.has(t.id)) {
      queue.push({ ...base, id: alloc() })
    } else {
      usedIds.add(t.id)
      queue.push(base)
    }
  }

  // 未完工设施的「建造职责」只看是否已有 actionType==='build' 的任务覆盖（仅有 repair 任务不算覆盖，修好后还需继续施工）
  const coveredBuildUids = new Set(
    queue.filter((t) => t.actionType === 'build').map((t) => t.facilityUid),
  )
  for (const f of state.facilities) {
    if (coveredBuildUids.has(f.uid)) continue
    const def = BUILDING_MAP[f.defId]
    if (!def) continue
    const total = def.phases ?? 1
    if (!Number.isFinite(f.phase) || f.phase < 0 || f.phase >= total) continue
    const generated = legacyTasksFromFacilities({ ...state, facilities: [f] })[0]
    if (!generated) continue
    queue.push({ ...generated, id: alloc() })
    coveredBuildUids.add(f.uid)
  }

  let maxNum = 0
  for (const t of queue) {
    const m = /^b(\d+)$/.exec(t.id)
    if (m) {
      const n = Number(m[1])
      if (Number.isSafeInteger(n) && n > maxNum) maxNum = n
    }
  }
  state.buildQueue = queue
  state.buildSeq = Math.max(
    Number.isFinite(state.buildSeq) ? Math.floor(state.buildSeq) : 1,
    seq,
    maxNum + 1,
    1,
  )
}

export interface RestoreResult {
  state: GameState
  /** 本次读档结算出的离线收益（无 savedAt 或不足阈值时为 null） */
  offlineReport: OfflineReport | null
}

export function restoreGameState(
  decoded: DecodedSave,
  base: GameState,
  now: number = Date.now(),
): RestoreResult {
  // 阶段 CU 双保险：即便磁盘里的旧档曾被混入 UI 瞬态 / 非白名单脏字段，还原进 GameState 前一律白名单清洗
  const parsed = (sanitizeSavePayload(decoded.payload) ?? {}) as Partial<GameState>
  let merged: GameState = {
    ...base,
    ...parsed,
    resources: { ...base.resources, ...parsed.resources },
    capacities: { ...base.capacities, ...(parsed.capacities ?? {}) },
    phases: parsed.phases ?? { luna: 0.12, earth: 0.3 },
    uidSeq: parsed.uidSeq ?? base.uidSeq,
    stats: { ...base.stats, ...(parsed.stats ?? {}) },
    missions: parsed.missions ?? { done: [], emergencyGranted: [] },
    // 旧档无 arrived 字段时以 base 补默认值，避免迁移丢字段
    milestones: { ...base.milestones, ...(parsed.milestones ?? {}) },
    activeEvents: parsed.activeEvents ?? [],
    eventWarnings: parsed.eventWarnings ?? [],
    shipments: parsed.shipments ?? [],
    shipBuffer: parsed.shipBuffer ?? 0,
    earthSpin: parsed.earthSpin ?? 1,
    starSystem: parsed.starSystem ?? 'sol',
    techTree: {
      unlockedTechs: parsed.techTree?.unlockedTechs ?? [],
      points: parsed.techTree?.points ?? 0,
    },
    rocketCargo: parsed.rocketCargo ?? null,
    arrivalSettled: parsed.arrivalSettled ?? true,
    buildQueue: parsed.buildQueue ?? [],
    buildSeq: parsed.buildSeq ?? 1,
    nextEventDay: parsed.nextEventDay ?? EVENT_FIRST_DAY + 3,
    // 读档后仍停在标题屏（started=false），由「继续存档」正式开局
    started: false,
    speed: 0,
    buildDefId: null,
    selectedUid: null,
    mode: parsed.mode ?? 'campaign',
    // 阶段 CX：在进入可运行 GameState 前剔除 BUILDING_MAP 未注册的野建筑（sanitize 层只做结构健全以兼容 CU 契约）；
    // 野 defId 会使 settlePlanet 的 isFacilityComplete(f, BUILDING_MAP[f.defId]) 访问 def.phases 抛 TypeError，或污染 3D 场景。
    facilities: (parsed.facilities ?? []).filter((f) => !!BUILDING_MAP[f.defId]).map((f) => ({ ...f })),
  }
  // 施工队列与未完工设施全量对账（旧档缺失、空队列、部分清洗剔除、重复 id 统一闭环）
  reconcileBuildQueue(merged)

  // 后勤调度：旧档无该字段 / 坏档里的脏数据都收敛成可用状态（配额按当前章节重算）
  merged.dispatch = normalizeDispatch(parsed.dispatch, effectiveChapter(merged))

  // T1-06 口径：读档后按设施重算容量（存档里的 capacities 只是上次保存时的缓存）
  merged.capacities = computeCapacities(merged)

  // 离线结算：只给 30% 产出、最多计 45 分钟；剧情/事件完全不推进。
  // 缺 savedAt（v1 老档 / 首次迁移）→ 视为新档，不结算离线，避免假收益。
  let offlineReport: OfflineReport | null = null
  const savedAt = decoded.savedAt
  // 阶段 CW：坏结局终局档双保险跳过离线结算（offline.ts 内部亦有短路守卫），并显式清空可能随 payload 残留的旧离线报告
  if (savedAt && !merged.milestones?.badEnding) {
    const dayBeforeOffline = merged.day
    const result = simulateOffline(merged, (now - savedAt) / 1000)
    merged = result.state
    // 阶段 CY：离线只结算生产/施工/物流，不推进灾变时间表。simulateOffline 按 CW 契约原样还原离线前
    // 的 activeEvents / eventWarnings，而 day 已净推进最多 405 游戏天——若不平移时间锚点，恢复后关闭离线报告
    // 第一帧就会因 day >= atDay 跳过剩余预警期瞬间原地引爆、因 day >= endDay 瞬间平息活动事件、nextEventDay
    // 过期立即连抽新事件。这里把灾变日程整体平移离线净推进天数 Δday，精确保留相对 day 的倒计时与剩余持续时长。
    const deltaDay = merged.day - dayBeforeOffline
    if (result.report && Number.isFinite(deltaDay) && deltaDay > 0) {
      merged = {
        ...merged,
        activeEvents: merged.activeEvents.map((ev) => ({
          ...ev,
          startDay: ev.startDay + deltaDay,
          endDay: ev.endDay + deltaDay,
        })),
        eventWarnings: merged.eventWarnings.map((w) => ({
          ...w,
          atDay: w.atDay + deltaDay,
        })),
        nextEventDay: Number.isFinite(merged.nextEventDay) ? merged.nextEventDay + deltaDay : merged.nextEventDay,
      }
    }
    merged.offlineReport = result.report
    offlineReport = result.report
  } else if (merged.milestones?.badEnding) {
    merged.offlineReport = null
    offlineReport = null
  }
  return { state: merged, offlineReport }
}