// 建造队列纯逻辑：调度、推进、取消/暂停、UI 派生视图
import {
  BUILDING_MAP,
  BUILD_ALLOY_PER_STAGE,
  BUILD_COMPONENTS_PER_STAGE,
  PRINTER_DISCOUNT,
  LOG_LIMIT,
} from './constants'
import { freeWorkers, isFacilityComplete } from './workforce'
import type {
  BuildQueueResult,
  BuildSpend,
  BuildTask,
  BuildingDef,
  Facility,
  GameState,
  PlanetId,
} from './types'

export type BuildTaskUiStatus =
  | 'active'
  | 'awaiting_workers'
  | 'awaiting_materials'
  | 'awaiting_repair'
  | 'repairing'
  | 'paused'

export interface BuildTaskView {
  task: BuildTask
  name: string
  enName: string
  progress: number
  assignedWorkers: number
  missingWorkers: number
  status: BuildTaskUiStatus
  missingAlloy: number
  missingComponents: number
}

/**
 * UI 派生视图的最小输入（N-01）：BuildQueuePanel 只需订阅这三个切片，
 * 不必 `useGame()` 全量订阅导致每个 tick / 每次无关状态变化都重渲染。
 * GameState 结构化兼容本接口，engine / tickBuildQueue 的既有调用不受影响。
 */
export interface BuildTaskViewInput {
  facilities: Facility[]
  buildQueue: BuildTask[]
  resources: Pick<GameState['resources'], 'alloy' | 'components'>
}

/** 居住类设施（产出工位）由入驻者自建，不占施工队 */
export const isCrewProvider = (def: BuildingDef | undefined): boolean => (def?.produce?.crew ?? 0) > 0

/** 施工队需求：L0=1 / L1=2 / L2=3；居住类设施 = 0。
 *  没有这条豁免会出两处死锁（2026-12-20 模拟台实测）：
 *  ① 地球开局没有任何设施 → 工位 0 → 第一座「地下城集结区」自己也要工位，地球上永远建不了东西，战役卡死在 CH.3；
 *  ② 工位刚好满员（供给 = 需求）时，排队中的居住舱拿不到工位，越建越死。 */
export function workersRequiredFor(defId: string): number {
  const def = BUILDING_MAP[defId]
  if (isCrewProvider(def)) return 0
  return 1 + (def?.tier ?? 0)
}

/**
 * 任务执行工位需求的唯一权威口径（调度分配 / tick 门槛 / UI 派生 / 赶工报价四处共用，阶段 CZ）：
 * - build：按当前建筑定义重算 workersRequiredFor，杜绝旧档/脏档 workersRequired 字段偏差导致「分了工位却不够门槛」永久卡死或虚高多占；
 * - repair / upgrade：Math.max(1, task.workersRequired)，杜绝 0 工位白嫖施工与「分配按 1、门槛按 0」分裂。
 */
export function taskWorkersRequired(
  task: Pick<BuildTask, 'actionType' | 'workersRequired'>,
  defId: string | undefined,
): number {
  if (task.actionType === 'build' && defId) return workersRequiredFor(defId)
  return Math.max(1, task.workersRequired)
}

/** 从给定 seq 起分配一个未被队列占用的 `b<seq>` 任务 id，返回可用 id 与占用后的 seq（入队三入口与读档共用） */
export function nextFreeTaskId(
  buildQueue: readonly Pick<BuildTask, 'id'>[],
  startSeq: number,
): { id: string; seq: number } {
  let seq = Number.isFinite(startSeq) ? Math.max(1, Math.floor(startSeq)) : 1
  while (buildQueue.some((t) => t.id === `b${seq}`)) seq += 1
  return { id: `b${seq}`, seq }
}

/** 月壤打印站是否完工（施工合金折扣的判据；赶工与 tick 共用同一口径） */
export function hasPrinter(state: BuildTaskViewInput): boolean {
  return state.facilities.some((f) => {
    const def = BUILDING_MAP[f.defId]
    return f.defId === 'luna_printer' && !!def && isFacilityComplete(f, def)
  })
}

/** uid → 设施下标；每轮调用建一次，替代每任务一次 O(n) find */
function facilityIndex(state: BuildTaskViewInput): Map<string, number> {
  const index = new Map<string, number>()
  for (let i = 0; i < state.facilities.length; i++) index.set(state.facilities[i].uid, i)
  return index
}

/**
 * 按队列槽位下标返回分配工位数（不落库）：
 * -1 = 未分配/跳过（与历史 Record 不写 key 等价），0 = 0 工位需求已处理，>0 = 实际分配工位数。
 * 执行端按下标读取，杜绝异常同 id 任务在 Record 里互相覆盖后「两条任务同时借同一份工位」。
 */
function computeAssignmentsByIndex(state: BuildTaskViewInput): number[] {
  const byIndex = new Array<number>(state.buildQueue.length).fill(-1)
  const free: Record<PlanetId, number> = {
    luna: freeWorkers(state, 'luna'),
    earth: freeWorkers(state, 'earth'),
  }

  const facilityByUid = new Map(state.facilities.map((f) => [f.uid, f]))
  // 阶段 CZ 两阶段分配：维修队全局优先，组内保持原相对顺序。
  const indices = state.buildQueue.map((_, i) => i)
  const ordered = [
    ...indices.filter((i) => state.buildQueue[i].status !== 'paused' && state.buildQueue[i].actionType === 'repair'),
    ...indices.filter((i) => state.buildQueue[i].status !== 'paused' && state.buildQueue[i].actionType !== 'repair'),
  ]
  for (const i of ordered) {
    const task = state.buildQueue[i]
    const facility = facilityByUid.get(task.facilityUid)
    if (!facility) continue
    // 受损设施的建造/升级任务先让位给维修队；否则会把工位占住，维修永远排不上。
    if (facility.damaged && task.actionType !== 'repair') continue
    // 阶段 DA：目标已修好的 repair 任务在视图层为 'paused'、赶工层为 'already_done'，此处同步不分配（assigned=0 < crewNeed 由执行端同一门槛拦截，三端同口径）
    if (!facility.damaged && task.actionType === 'repair') continue
    // 工位需求统一走 taskWorkersRequired（居住类建造返回 0，与执行端门槛严格一致）
    const need = taskWorkersRequired(task, facility.defId)
    if (need === 0) {
      byIndex[i] = 0
      continue
    }
    if (free[task.planet] < need) continue
    byIndex[i] = need
    free[task.planet] -= need
  }
  return byIndex
}

/** 当前队列的工位分配（维修队优先 + 分星球空闲工位推导，不落库） */
export function planBuildAssignments(state: BuildTaskViewInput): Record<string, number> {
  const byIndex = computeAssignmentsByIndex(state)
  const assigned: Record<string, number> = {}
  for (let i = 0; i < state.buildQueue.length; i++) {
    if (byIndex[i] >= 0) assigned[state.buildQueue[i].id] = byIndex[i]
  }
  return assigned
}

/** 每推进 days 天需投入的材料（build 任务才消耗；upgrade 完工时才改等级，不耗料） */
export function materialNeed(def: BuildingDef, task: BuildTask, days: number, discount: number) {
  if (task.actionType !== 'build') return { alloy: 0, components: 0 }
  return {
    alloy: (def.cost.alloy ?? 0) * BUILD_ALLOY_PER_STAGE * discount * days,
    components: (def.cost.components ?? 0) * BUILD_COMPONENTS_PER_STAGE * days,
  }
}

/**
 * 队列推进。state 为 tick 传入的工作副本：
 * facilities / buildQueue 采用写时复制（COW），只在真正写入时替换数组元素或任务对象，
 * 未变化时保持与调用方 prev 同一引用。resources / stats 可直接写（tick 已克隆）。
 */
export function tickBuildQueue(
  state: GameState,
  dtDays: number,
  events: string[],
): string[] {
  const completed: string[] = []
  const index = facilityIndex(state)

  // 清理指向已拆除设施的僵尸任务（不返还，设施拆除时已单独结算）
  if (state.buildQueue.some((task) => !index.has(task.facilityUid))) {
    state.buildQueue = state.buildQueue.filter((task) => index.has(task.facilityUid))
  }

  // 打印站折扣每轮算一次，不再每任务扫一遍设施表
  const discount = hasPrinter(state) ? PRINTER_DISCOUNT : 1
  // 阶段 DA：执行端按下标取分配结果，异常重复 id 任务不会共享同一份工位名额
  const assignmentsByIndex = computeAssignmentsByIndex(state)

  // 写时复制句柄
  let facilities = state.facilities
  const patchFacility = (uid: string, patch: Partial<Facility>) => {
    const i = index.get(uid)
    if (i === undefined) return
    if (facilities === state.facilities) facilities = state.facilities.slice()
    facilities[i] = { ...facilities[i], ...patch }
  }
  let queue = state.buildQueue
  const commitTask = (i: number, task: BuildTask) => {
    if (queue === state.buildQueue) queue = state.buildQueue.slice()
    queue[i] = task
  }

  // 按队列槽位下标记完工（阶段 CZ：防止异常同 id 任务在完工一个时被连带删除另一个）
  const removeIndices = new Set<number>()

  for (let i = 0; i < queue.length; i++) {
    const task = queue[i]
    if (task.status === 'paused') continue

    const fi = index.get(task.facilityUid)
    if (fi === undefined) continue
    const facility = facilities[fi]
    const def = BUILDING_MAP[facility.defId]
    if (!def) continue
    // 工位门槛：与 planBuildAssignments / buildTaskViews / rushQuote 统一走 taskWorkersRequired
    const assigned = assignmentsByIndex[i] > 0 ? assignmentsByIndex[i] : 0
    const crewNeed = taskWorkersRequired(task, def.id)
    if (assigned < crewNeed) continue
    // 建造/升级：目标设施受损 → 任务留在原位暂停，维修后下一帧自动恢复。
    // 维修任务：必须允许在 damaged=true 的设施上推进，这正是它的工作对象。
    if (facility.damaged && task.actionType !== 'repair') continue

    const remain = task.workRequired - task.workDone

    // 完工结算（含“进度已达标”的兜底路径：坏存档/浮点边界不再吞掉已投入）
    const finish = () => {
      if (task.actionType === 'build') {
        patchFacility(task.facilityUid, { phase: def.phases ?? 1 })
        state.stats.builtCount += 1
        completed.push(def.id)
        events.push(`${def.name} 完工投产`)
      } else if (task.actionType === 'repair') {
        patchFacility(task.facilityUid, { damaged: false })
        events.push(`计划维修完成：${def.name} 恢复运转`)
      } else {
        const level = task.targetLevel ?? ((facility.level + 1) as 2 | 3)
        patchFacility(task.facilityUid, { level })
        events.push(`${def.name} 升级 L${level}`)
      }
      removeIndices.add(i)
    }

    if (remain <= 1e-6) {
      finish()
      continue
    }

    const advance = Math.min(dtDays, remain)
    let spent = task.spent
    if (task.actionType === 'build') {
      const need = materialNeed(def, task, advance, discount)
      if (state.resources.alloy < need.alloy || state.resources.components < need.components) {
        continue
      }
      state.resources.alloy = Math.max(0, state.resources.alloy - need.alloy)
      state.resources.components = Math.max(0, state.resources.components - need.components)
      spent = {
        credits: spent.credits,
        alloy: spent.alloy + need.alloy,
        components: spent.components + need.components,
      }
    }

    const workDone = Math.min(task.workRequired, task.workDone + advance)
    if (workDone >= task.workRequired - 1e-6) {
      finish()
    } else {
      if (workDone !== task.workDone || spent !== task.spent) {
        commitTask(i, { ...task, workDone, spent })
      }
      if (task.actionType === 'build') {
        patchFacility(task.facilityUid, { phase: workDone })
      }
    }
  }

  if (removeIndices.size) {
    queue = queue.filter((_, idx) => !removeIndices.has(idx))
    state.buildQueue = queue
  } else if (queue !== state.buildQueue) {
    state.buildQueue = queue
  }
  if (facilities !== state.facilities) {
    state.facilities = facilities
  }
  return completed
}

/** UI 唯一状态口径：进度、工位、缺料都从这里派生 */
export function buildTaskViews(state: BuildTaskViewInput): BuildTaskView[] {
  const assignments = planBuildAssignments(state)
  const index = facilityIndex(state)
  const discount = hasPrinter(state) ? PRINTER_DISCOUNT : 1
  return state.buildQueue.flatMap((task) => {
    const fi = index.get(task.facilityUid)
    const facility = fi === undefined ? undefined : state.facilities[fi]
    if (!facility) return []
    const def = BUILDING_MAP[facility.defId]
    if (!def) return []
    const need = materialNeed(def, task, Math.min(1, task.workRequired - task.workDone), discount)
    const missingAlloy = Math.max(0, need.alloy - state.resources.alloy)
    const missingComponents = Math.max(0, need.components - state.resources.components)
    const assigned = assignments[task.id] ?? 0
    const crewNeed = taskWorkersRequired(task, def.id)
    let status: BuildTaskUiStatus = 'active'
    if (task.status === 'paused') status = 'paused'
    else if (task.actionType === 'repair') {
      if (!facility.damaged) status = 'paused'
      else if (assigned < crewNeed) status = 'awaiting_workers'
      else status = 'repairing'
    } else if (facility.damaged) status = 'awaiting_repair'
    else if (assigned < crewNeed) status = 'awaiting_workers'
    else if (missingAlloy > 0 || missingComponents > 0) status = 'awaiting_materials'

    return [
      {
        // 正常任务保持原引用（不破坏 memo）；仅当存量 workersRequired 与权威口径不一致时返回视图层副本，
        // 使 UI 的「工位 assigned/task.workersRequired」分母与实际门槛一致（不改 state）。
        task: task.workersRequired === crewNeed ? task : { ...task, workersRequired: crewNeed },
        name: def.name,
        enName: def.enName,
        progress: Math.min(1, task.workDone / Math.max(task.workRequired, 1e-6)),
        assignedWorkers: assigned,
        missingWorkers: Math.max(0, crewNeed - assigned),
        status,
        missingAlloy,
        missingComponents,
      },
    ]
  })
}

function refundOf(spent: BuildSpend): BuildSpend {
  return {
    credits: Math.floor(spent.credits * 0.5),
    alloy: Math.floor(spent.alloy * 0.5),
    components: Math.floor(spent.components * 0.5),
  }
}

/** 取消任务：按“已实际投入”返还 50%；build 同时删除设施 */
export function cancelBuildTask(
  prev: GameState,
  taskId: string,
): { state: GameState; result: BuildQueueResult } {
  // 阶段 CZ：只定位并移除首个匹配槽位，异常重复 id 下绝不连带删除其它未完成任务
  const taskIndex = prev.buildQueue.findIndex((t) => t.id === taskId)
  if (taskIndex < 0) return { state: prev, result: { ok: false, reason: 'task_not_found' } }
  const task = prev.buildQueue[taskIndex]
  const facility = prev.facilities.find((f) => f.uid === task.facilityUid)
  if (!facility) return { state: prev, result: { ok: false, reason: 'facility_missing' } }
  const def = BUILDING_MAP[facility.defId]
  const refund = refundOf(task.spent)
  const resources = {
    ...prev.resources,
    credits: prev.resources.credits + refund.credits,
    alloy: prev.resources.alloy + refund.alloy,
    components: prev.resources.components + refund.components,
  }
  const facilities =
    task.actionType === 'build'
      ? prev.facilities.filter((f) => f.uid !== task.facilityUid)
      : prev.facilities
  const queue = prev.buildQueue.filter((_, i) => i !== taskIndex)
  return {
    state: {
      ...prev,
      resources,
      facilities,
      buildQueue: queue,
      selectedUid:
        task.actionType === 'build' && prev.selectedUid === task.facilityUid ? null : prev.selectedUid,
      log: [
        {
          t: prev.day,
          text: `取消施工：${def?.name ?? task.facilityUid}（返还 ${refund.credits}₵ / ${refund.alloy} 合金 / ${refund.components} 组件）`,
          level: 'warn' as const,
        },
        ...prev.log,
      ].slice(0, LOG_LIMIT),
    },
    result: { ok: true, refund },
  }
}

/** 暂停/继续：保持原队列位置，恢复后由调度器重新分配工位 */
export function toggleBuildTaskPause(
  prev: GameState,
  taskId: string,
): { state: GameState; result: BuildQueueResult } {
  const taskIndex = prev.buildQueue.findIndex((t) => t.id === taskId)
  if (taskIndex < 0) return { state: prev, result: { ok: false, reason: 'task_not_found' } }
  const task = prev.buildQueue[taskIndex]
  const facility = prev.facilities.find((f) => f.uid === task.facilityUid)
  if (!facility) return { state: prev, result: { ok: false, reason: 'facility_missing' } }
  const def = BUILDING_MAP[facility.defId]
  const nextStatus = task.status === 'paused' ? 'queued' : 'paused'
  return {
    state: {
      ...prev,
      buildQueue: prev.buildQueue.map((t, i) => (i === taskIndex ? { ...t, status: nextStatus } : t)),
      log: [
        {
          t: prev.day,
          text: `${nextStatus === 'paused' ? '暂停' : '继续'}施工：${def?.name ?? task.facilityUid}`,
          level: 'info' as const,
        },
        ...prev.log,
      ].slice(0, LOG_LIMIT),
    },
    result: { ok: true },
  }
}

/** 找出某设施正在排队的任务（用于升级防重复/拆除联动） */
export function findTaskForFacility(state: GameState, uid: string): BuildTask | undefined {
  return state.buildQueue.find((t) => t.facilityUid === uid)
}

/** 兼容旧存档：把已开工未完工的设施（含 phase=0 刚开工）补成队列任务 */
export function legacyTasksFromFacilities(state: GameState): BuildTask[] {
  const out: BuildTask[] = []
  for (const f of state.facilities) {
    const def = BUILDING_MAP[f.defId]
    if (!def) continue
    const total = def.phases ?? 1
    // 阶段 CZ：placeFacility 初始 phase=0 即施工中；原先 f.phase <= 0 把刚开工设施全部漏掉导致永久烂尾
    if (!Number.isFinite(f.phase) || f.phase < 0 || f.phase >= total) continue
    out.push({
      id: `b${out.length + 1}`,
      facilityUid: f.uid,
      planet: f.planet,
      actionType: 'build',
      targetLevel: null,
      workDone: f.phase,
      workRequired: total,
      workersRequired: workersRequiredFor(f.defId),
      status: 'queued',
      spent: {
        credits: def.cost.credits ?? 0,
        alloy: (def.cost.alloy ?? 0) * BUILD_ALLOY_PER_STAGE * f.phase,
        components: (def.cost.components ?? 0) * BUILD_COMPONENTS_PER_STAGE * f.phase,
      },
      queuedDay: state.day,
    })
  }
  return out
}
