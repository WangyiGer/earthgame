/**
 * 游戏引擎 · 建造 / 升级 / 拆除 / 维修纯操作：nextUid / canBuild / placementOk / placeFacility / upgradeFacility / demolishFacility / repairFacility / scheduleRepair
 * 自 engine.tsx 拆出（2026-12-18），对外经 engine.tsx 统一再导出。
 */

import { BUILDING_MAP, LUNA_POLAR_MIN_GY, EARTH_EQUATOR_MAX_GY, EARTH_LAT_MAX_GY, UPGRADE_CREDITS_MULTIPLIER, UPGRADE_ALLOY_MULTIPLIER, UPGRADE_COMPONENTS_MULTIPLIER, LOG_LIMIT } from './constants'
import { effectiveChapter } from './objectives'
import { noBuildCheck } from './zones'
import { emergencyRepairCost, plannedRepairCost, plannedRepairDays, plannedRepairWorkers } from './repair'
import { isFacilityComplete as isComplete } from './workforce'
import { findTaskForFacility, nextFreeTaskId, workersRequiredFor } from './buildQueue'
import type { BuildingDef, BuildSpend, Facility, GameState } from './types'

/** 与 buildQueue 取消任务同口径的单任务 50% 退款（先逐任务向下取整，保证「逐条取消再拆」与「直接拆」分毫不差） */
const halfRefund = (spent: BuildSpend): BuildSpend => ({
  credits: Math.floor(spent.credits * 0.5),
  alloy: Math.floor(spent.alloy * 0.5),
  components: Math.floor(spent.components * 0.5),
})

/** 从给定 seq 生成 uid 并返回下一个 seq（uidSeq 持久化在 GameState，避免读档冲突） */
export function nextUid(seq: number): { uid: string; next: number } {
  return { uid: `f${seq}`, next: seq + 1 }
}

/** 是否可建造：章节解锁 + 拨款足够（合金/组件随施工阶段消耗，不要求一次付清） */
export function canBuild(state: GameState, def: BuildingDef): { ok: boolean; reason?: string } {
  if (def.requiresTech && !state.techTree.unlockedTechs.includes(def.requiresTech)) {
    return { ok: false, reason: '科技未解锁' }
  }
  if (effectiveChapter(state) < def.unlockChapter) return { ok: false, reason: `CH.${def.unlockChapter} 解锁` }
  if ((def.cost.credits ?? 0) > state.resources.credits) return { ok: false, reason: '拨款不足' }
  return { ok: true }
}

/** placement 约束校验：纯函数，仅用网格坐标语义判定，不依赖 three。
 *  地球地表设施一律限可建纬度带（±60°）；polar/equator 为建筑自带字段的细化约束。
 *  land 暂以纬度带粗略代替陆地，后续接地球地形高度图再细化海陆。
 *  gx 当前未参与判定（polar/equator/纬度带均只看 gy），保留参数位以备 land 接入经度地形。 */
export function placementOk(def: BuildingDef, gx: number, gy: number): { ok: boolean; reason?: string } {
  const zone = noBuildCheck(def, gx, gy)
  if (!zone.ok) return zone
  if (def.planet === 'earth' && Math.abs(gy) > EARTH_LAT_MAX_GY) {
    return { ok: false, reason: '极区不可建地表设施' }
  }
  if (!def.placement) return { ok: true }
  switch (def.placement) {
    case 'polar':
      return Math.abs(gy) >= LUNA_POLAR_MIN_GY ? { ok: true } : { ok: false, reason: '仅极区可建' }
    case 'equator':
      return Math.abs(gy) <= EARTH_EQUATOR_MAX_GY ? { ok: true } : { ok: false, reason: '仅赤道可建' }
    case 'land':
      return { ok: true }
    default:
      return { ok: true }
  }
}

export function placeFacility(prev: GameState, defId: string, gx: number, gy: number): GameState {
  const def = BUILDING_MAP[defId]
  if (!def) return prev
  // 阶段 CZ：非有限坐标（NaN/Infinity）会让 overlap/noBuildCheck/纬度判断全部穿透并扣掉拨款生成幽灵建筑
  if (!Number.isFinite(gx) || !Number.isFinite(gy)) return prev
  const check = canBuild(prev, def)
  if (!check.ok) return prev
  const overlap = prev.facilities.some((f) => {
    const other = BUILDING_MAP[f.defId]
    if (!other) return false // 坏存档里的未知建筑不参与重叠判定
    return (
      f.planet === def.planet &&
      Math.abs(f.gx - gx) < (def.size[0] + other.size[0]) / 2 &&
      Math.abs(f.gy - gy) < (def.size[1] + other.size[1]) / 2
    )
  })
  if (overlap) {
    return {
      ...prev,
      buildDefId: null,
      log: [
        { t: prev.day, text: `${def.name} 放置失败：与现有设施重叠`, level: 'warn' as const },
        ...prev.log,
      ].slice(0, LOG_LIMIT),
    }
  }

  const place = placementOk(def, gx, gy)
  if (!place.ok) {
    return {
      ...prev,
      buildDefId: null,
      log: [
        { t: prev.day, text: `${def.name} 放置失败：${place.reason}`, level: 'warn' as const },
        ...prev.log,
      ].slice(0, LOG_LIMIT),
    }
  }

  // 放置只扣拨款；合金/组件随施工阶段逐步消耗
  const resources = { ...prev.resources }
  resources.credits -= def.cost.credits ?? 0

  const { uid, next } = nextUid(prev.uidSeq)
  const facility: Facility = {
    uid,
    defId,
    planet: def.planet,
    gx,
    gy,
    level: 1,
    phase: 0, // 0 = 施工中，由建造队列推进
    active: false,
  }
  const { id: taskId, seq } = nextFreeTaskId(prev.buildQueue, prev.buildSeq)
  const task = {
    id: taskId,
    facilityUid: uid,
    planet: def.planet,
    actionType: 'build' as const,
    targetLevel: null,
    workDone: 0,
    workRequired: def.phases ?? 1,
    workersRequired: workersRequiredFor(defId),
    status: 'queued' as const,
    spent: {
      credits: def.cost.credits ?? 0,
      alloy: 0,
      components: 0,
    },
    queuedDay: prev.day,
  }
  return {
    ...prev,
    uidSeq: next,
    buildSeq: seq + 1,
    resources,
    facilities: [...prev.facilities, facility],
    buildQueue: [...prev.buildQueue, task],
    buildDefId: null,
    selectedUid: facility.uid,
    log: [{ t: prev.day, text: `开工：${def.name}（已加入建造队列）`, level: 'info' as const }, ...prev.log].slice(0, LOG_LIMIT),
  }
}

/** 升级：全额扣费后加入建造队列，完工时才提升等级 */
export function upgradeFacility(prev: GameState, uid: string): GameState {
  const f = prev.facilities.find((x) => x.uid === uid)
  if (!f || f.level >= 3) return prev
  const def = BUILDING_MAP[f.defId]
  if (!isComplete(f, def)) return prev
  if (f.damaged) {
    return {
      ...prev,
      log: [{ t: prev.day, text: `${def.name} 受损，无法升级`, level: 'warn' as const }, ...prev.log].slice(0, LOG_LIMIT),
    }
  }
  if (findTaskForFacility(prev, uid)) {
    return {
      ...prev,
      log: [{ t: prev.day, text: `${def.name} 已在建造队列中`, level: 'warn' as const }, ...prev.log].slice(0, LOG_LIMIT),
    }
  }
  const lvl = f.level
  const credits = Math.floor((def.cost.credits ?? 0) * UPGRADE_CREDITS_MULTIPLIER * lvl)
  const alloy = Math.floor((def.cost.alloy ?? 0) * UPGRADE_ALLOY_MULTIPLIER * lvl)
  const components = Math.floor((def.cost.components ?? 0) * UPGRADE_COMPONENTS_MULTIPLIER * lvl)
  if (prev.resources.credits < credits || prev.resources.alloy < alloy || prev.resources.components < components) {
    return {
      ...prev,
      log: [{ t: prev.day, text: `${def.name} 升级材料不足`, level: 'warn' as const }, ...prev.log].slice(0, LOG_LIMIT),
    }
  }
  const resources = {
    ...prev.resources,
    credits: prev.resources.credits - credits,
    alloy: prev.resources.alloy - alloy,
    components: prev.resources.components - components,
  }
  const { id: taskId, seq } = nextFreeTaskId(prev.buildQueue, prev.buildSeq)
  return {
    ...prev,
    resources,
    buildSeq: seq + 1,
    buildQueue: [
      ...prev.buildQueue,
      {
        id: taskId,
        facilityUid: uid,
        planet: f.planet,
        actionType: 'upgrade' as const,
        targetLevel: (lvl + 1) as 2 | 3,
        workDone: 0,
        workRequired: Math.max(2, Math.round((def.phases ?? 1) * 0.75)),
        workersRequired: workersRequiredFor(f.defId),
        status: 'queued' as const,
        spent: { credits, alloy, components },
        queuedDay: prev.day,
      },
    ],
    log: [{ t: prev.day, text: `${def.name} 升级 L${lvl + 1} 已加入建造队列`, level: 'info' as const }, ...prev.log].slice(0, LOG_LIMIT),
  }
}

/** 拆除：完工设施返还 30% 合金；未完工设施按队列已投入返还 50% */
export function demolishFacility(prev: GameState, uid: string): GameState {
  const f = prev.facilities.find((x) => x.uid === uid)
  if (!f) return prev
  const def = BUILDING_MAP[f.defId]
  const complete = isComplete(f, def)
  // 阶段 DA：同一设施可合法并存多条队列任务（如 upgrade/build + repair，含读档补齐任务）；
  // 拆除会清掉该设施全部任务，退款也必须逐任务结算 50% 后求和，绝不只退 find 到的首条而吞掉其余预付款。
  const relatedTasks = prev.buildQueue.filter((t) => t.facilityUid === uid)
  const taskRefund = relatedTasks.reduce(
    (acc, t) => {
      const r = halfRefund(t.spent)
      return {
        credits: acc.credits + r.credits,
        alloy: acc.alloy + r.alloy,
        components: acc.components + r.components,
      }
    },
    { credits: 0, alloy: 0, components: 0 },
  )
  const scrapAlloy = complete ? Math.floor((def.cost.alloy ?? 0) * 0.3) : 0
  const refundAlloy = scrapAlloy + taskRefund.alloy
  const refundCredits = taskRefund.credits
  const refundComponents = taskRefund.components
  return {
    ...prev,
    resources: {
      ...prev.resources,
      alloy: prev.resources.alloy + refundAlloy,
      credits: prev.resources.credits + refundCredits,
      components: prev.resources.components + refundComponents,
    },
    facilities: prev.facilities.filter((x) => x.uid !== uid),
    buildQueue: prev.buildQueue.filter((t) => t.facilityUid !== uid),
    // 只清被拆设施的选中态，不动其他选中
    selectedUid: prev.selectedUid === uid ? null : prev.selectedUid,
    log: [
      {
        t: prev.day,
        text: `拆除：${def.name}（回收 ${refundAlloy} 合金 / ${refundCredits}₵ / ${refundComponents} 组件）`,
        level: 'warn' as const,
      },
      ...prev.log,
    ].slice(0, LOG_LIMIT),
  }
}

/** 维修受损设施（紧急维修，瞬时口径）：报价见 repair.ts（下限 30 合金 / 120₵，且不超过建筑自身造价） */
export function repairFacility(prev: GameState, uid: string): GameState {
  const f = prev.facilities.find((x) => x.uid === uid)
  if (!f || !f.damaged) return prev
  const def = BUILDING_MAP[f.defId]
  const { alloy, credits } = emergencyRepairCost(def)
  if (prev.resources.alloy < alloy || prev.resources.credits < credits) {
    return {
      ...prev,
      log: [{ t: prev.day, text: `${def.name} 紧急维修材料不足（需 ${alloy} 合金 / ${credits}₵）`, level: 'warn' as const }, ...prev.log].slice(0, LOG_LIMIT),
    }
  }
  // 阶段 DA：紧急维修修好后，该设施队列中已预付的计划维修任务同步退订，并按取消规则退还 50% 预付款；
  // 否则任务残留会在已完好的建筑上继续占用队列/工位或弹出「恢复运转」假日志，玩家也会双倍付费。
  const repairTasks = prev.buildQueue.filter((t) => t.facilityUid === uid && t.actionType === 'repair')
  let rebateCredits = 0
  let rebateAlloy = 0
  let rebateComponents = 0
  for (const t of repairTasks) {
    const r = halfRefund(t.spent)
    rebateCredits += r.credits
    rebateAlloy += r.alloy
    rebateComponents += r.components
  }
  const rebateNote = repairTasks.length
    ? `；退订计划维修返还 ${rebateAlloy} 合金 / ${rebateCredits}₵${rebateComponents > 0 ? ` / ${rebateComponents} 组件` : ''}`
    : ''
  return {
    ...prev,
    resources: {
      ...prev.resources,
      alloy: prev.resources.alloy - alloy + rebateAlloy,
      credits: prev.resources.credits - credits + rebateCredits,
      components: prev.resources.components + rebateComponents,
    },
    facilities: prev.facilities.map((x) => (x.uid === uid ? { ...x, damaged: false } : x)),
    buildQueue: repairTasks.length
      ? prev.buildQueue.filter((t) => !(t.facilityUid === uid && t.actionType === 'repair'))
      : prev.buildQueue,
    log: [
      { t: prev.day, text: `紧急维修完成：${def.name}（−${alloy} 合金 / −${credits}₵）${rebateNote}`, level: 'info' as const },
      ...prev.log,
    ].slice(0, LOG_LIMIT),
  }
}

/**
 * 计划维修：便宜但慢，占用一条建造队列与施工队；紧急维修仍是即时高价备选。
 * 与建造/升级任务共用 buildQueue，因此会参与工位调度、取消退款和队列 UI。
 */
export function scheduleRepair(prev: GameState, uid: string): GameState {
  const f = prev.facilities.find((x) => x.uid === uid)
  if (!f || !f.damaged) return prev
  const def = BUILDING_MAP[f.defId]
  if (prev.buildQueue.some((t) => t.facilityUid === uid && t.actionType === 'repair')) {
    return {
      ...prev,
      log: [{ t: prev.day, text: `${def.name} 已在计划维修队列中，无需重复入队`, level: 'warn' as const }, ...prev.log].slice(0, LOG_LIMIT),
    }
  }
  const { alloy, credits } = plannedRepairCost(def)
  if (prev.resources.alloy < alloy || prev.resources.credits < credits) {
    return {
      ...prev,
      log: [{ t: prev.day, text: `${def.name} 计划维修材料不足（需 ${alloy} 合金 / ${credits}₵）`, level: 'warn' as const }, ...prev.log].slice(0, LOG_LIMIT),
    }
  }
  const { id: taskId, seq } = nextFreeTaskId(prev.buildQueue, prev.buildSeq)
  return {
    ...prev,
    resources: {
      ...prev.resources,
      alloy: prev.resources.alloy - alloy,
      credits: prev.resources.credits - credits,
    },
    buildSeq: seq + 1,
    buildQueue: [
      ...prev.buildQueue,
      {
        id: taskId,
        facilityUid: uid,
        planet: f.planet,
        actionType: 'repair' as const,
        targetLevel: null,
        workDone: 0,
        workRequired: plannedRepairDays(def),
        workersRequired: plannedRepairWorkers(def),
        status: 'queued' as const,
        spent: { credits, alloy, components: 0 },
        queuedDay: prev.day,
      },
    ],
    log: [
      {
        t: prev.day,
        text: `计划维修入队：${def.name}（${plannedRepairDays(def)}天 · −${alloy} 合金 / −${credits}₵）`,
        level: 'info' as const,
      },
      ...prev.log,
    ].slice(0, LOG_LIMIT),
  }
}
