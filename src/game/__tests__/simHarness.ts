// 无头模拟台（纯逻辑回归工具）：用真实引擎 tick 驱动一个脚本玩家跑完整远征。
// 用途：① 死锁 / 坏结局 / 卡章节回归 ② 经济与压力链数值体检 ③ 事件频度统计。
// 不是单测本身——断言写在 sim.*.test.ts 里。禁止 import DOM / React / three。
import { vi } from 'vitest'
import { buildState } from '../../store/initial'
import { applyTechUnlock, canUnlockTech } from '../tech'
import { missionView, PLAN_MAP } from '../objectives'
import type { ChapterStep } from '../objectives'
import { countCompleted, crewBalance, freeWorkers } from '../workforce'
import { emergencyRepairCost, plannedRepairCost } from '../repair'
import {
  BUILDING_MAP,
  LUNA_CARGO_ALLOY_CREDITS,
  LUNA_CARGO_COMPONENTS_CREDITS,
  LUNA_CARGO_PER_TECH_POINT,
  LOG_LIMIT,
  RETURN_LAUNCH_COST,
  ROCKET_CARGO_EARTH_CAP,
  ROCKET_CARGO_HE3_CAP,
  ROCKET_LAUNCH_COST,
  STATION_HE3_CREDITS,
  STATION_HE3_PER_TECH_POINT,
  TECH_DEFS,
} from '../constants'
import { placeFacility, repairFacility, scheduleRepair, tick } from '../engine'
import type { BuildingDef, Facility, GameState, PlanetId, ResourceKey, TechId } from '../types'

export type SimAction =
  | { kind: 'build'; defId: string }
  | { kind: 'repair'; uid: string }
  | { kind: 'plan'; uid: string }
  | { kind: 'tech'; id: TechId }
  | { kind: 'trip' }

export interface SimOptions {
  seed?: number
  /** 模拟步长（游戏天） */
  dt?: number
  maxDays?: number
  /** 一次地月往返占用的游戏天（旅程中脚本玩家不操作） */
  tripDays?: number
  /** 关闭随机事件（隔离经济基线） */
  events?: boolean
}

export interface SimSample {
  day: number
  chapter: number
  credits: number
  alloy: number
  components: number
  he3: number
  power: number
  stressLuna: number
  damaged: number
  morale: number
}

export interface SimResult {
  state: GameState
  /** 首次到达各章节的游戏天 */
  chapterDay: Record<number, number>
  finalChapter: number
  arrived: boolean
  badEnding: boolean
  /** 地月往返次数 */
  trips: number
  /** 每 28 游戏天采样一次 */
  samples: SimSample[]
  /** tick 事件文案分类计数 */
  counts: Record<string, number>
  /** 脚本玩家决策分布 */
  actions: Record<string, number>
  /** 逐日不变量校验命中的违规（去重；空 = 整局存档始终合法） */
  violations: string[]
}

const TECH_ORDER: TechId[] = [
  'orbital_ring',
  'efficient_launch',
  'advanced_he3',
  'earth_engine_boost',
  'luna_auto_drone',
  'ark_prototype',
  'stellar_navigation',
]

const EVENT_PATTERNS: [RegExp, string][] = [
  [/坏结局/, '坏结局'],
  [/断供损毁/, '断供损毁'],
  [/电网亏电/, '电网亏电'],
  [/微陨石击中/, '微陨石击中'],
  [/陨石击中/, '陨石击中'],
  [/太阳风暴击穿/, '太阳风暴击穿'],
  [/耀斑高能/, '耀斑击穿'],
  [/恒星风冲蚀/, '恒星风冲蚀'],
  [/人手不足/, '人手不足'],
  [/原料不足/, '原料不足'],
  [/仓储已满/, '仓储已满'],
  [/应急补给/, '应急补给'],
  [/章节推进/, '章节推进'],
  [/预警：/, '事件预警'],
  [/任务完成/, '任务完成'],
]

/** mulberry32：可复现的 Math.random 替身（引擎内部用 Math.random 掷骰） */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function withSeed<T>(seed: number, fn: () => T): T {
  const spy = vi.spyOn(Math, 'random').mockImplementation(seededRandom(seed))
  try {
    return fn()
  } finally {
    spy.mockRestore()
  }
}

export function newCampaign(events = true): GameState {
  const base = buildState('campaign', true)
  return { ...base, speed: 1, eventsEnabled: events, labelsEnabled: true }
}

const levelMul = (level: number): number => (level === 1 ? 1 : level === 2 ? 1.6 : 2.4)

function candidates(defId: string): [number, number][] {
  const def = BUILDING_MAP[defId]
  const out: [number, number][] = []
  if (!def) return out
  if (def.placement === 'polar') {
    for (const gy of [30, -30]) for (let gx = -24; gx <= 24; gx += 3) out.push([gx, gy])
    return out
  }
  if (def.placement === 'equator') {
    for (let gx = -60; gx <= 60; gx += 4) for (const gy of [0, 1, -1]) out.push([gx, gy])
    return out
  }
  const span = def.planet === 'earth' ? 60 : 24
  const latMax = def.planet === 'earth' ? 14 : 24
  for (let d = 0; d <= latMax; d += 2) {
    for (let gx = -span; gx <= span; gx += 4) {
      for (const gy of d === 0 ? [0] : [d, -d]) out.push([gx, gy])
    }
  }
  return out
}

/** 队列里是否已有同款建筑的施工任务（避免目标建筑被重复下单） */
const queuedBuildOf = (s: GameState, defId: string): boolean =>
  s.buildQueue.some((t) => {
    if (t.actionType !== 'build') return false
    return s.facilities.find((x) => x.uid === t.facilityUid)?.defId === defId
  })

/** 在第一个合法空位放置；放不下（未解锁 / 没钱 / 已在施工 / 没空位）返回 null */
export function tryBuild(s: GameState, defId: string): GameState | null {
  if (queuedBuildOf(s, defId)) return null
  for (const [gx, gy] of candidates(defId)) {
    const next = placeFacility(s, defId, gx, gy)
    if (next.facilities.length > s.facilities.length) return next
  }
  return null
}

function buildable(s: GameState, defId: string): boolean {
  const def = BUILDING_MAP[defId]
  if (!def) return false
  const ch = s.mode === 'sandbox' ? 7 : s.chapter
  if (ch < def.unlockChapter) return false
  if (def.requiresTech && !s.techTree.unlockedTechs.includes(def.requiresTech)) return false
  if (queuedBuildOf(s, defId)) return false
  return (def.cost.credits ?? 0) <= s.resources.credits
}

/**
 * 一次地月往返的账面口径（照 store sessionSlice.startRocket / commitArrival）：
 * 去程带氦-3 到站换拨款 + 科技点；返程带合金 + 组件回月球换拨款 + 科技点；两次到站各计 1 航次。
 * 资源不够付两次发射成本时返回 null。
 */
export function simulateRoundTrip(s: GameState): GameState | null {
  const mult = s.techTree.unlockedTechs.includes('efficient_launch') ? 0.75 : 1
  const out = { components: Math.ceil(ROCKET_LAUNCH_COST.components * mult), alloy: Math.ceil(ROCKET_LAUNCH_COST.alloy * mult) }
  const back = { components: Math.ceil(RETURN_LAUNCH_COST.components * mult), alloy: Math.ceil(RETURN_LAUNCH_COST.alloy * mult) }
  const payC = out.components + back.components
  const payA = out.alloy + back.alloy
  if (s.resources.components < payC || s.resources.alloy < payA) return null
  const he3 = Math.min(ROCKET_CARGO_HE3_CAP, Math.floor(s.resources.he3))
  const alloy = Math.min(ROCKET_CARGO_EARTH_CAP, Math.max(0, Math.floor(s.resources.alloy) - payA))
  const comp = Math.min(ROCKET_CARGO_EARTH_CAP, Math.max(0, Math.floor(s.resources.components) - payC))
  const points = Math.floor(he3 / STATION_HE3_PER_TECH_POINT) + Math.floor((alloy + comp) / LUNA_CARGO_PER_TECH_POINT)
  const credits = he3 * STATION_HE3_CREDITS + alloy * LUNA_CARGO_ALLOY_CREDITS + comp * LUNA_CARGO_COMPONENTS_CREDITS
  return {
    ...s,
    resources: {
      ...s.resources,
      he3: s.resources.he3 - he3,
      alloy: s.resources.alloy - payA - alloy,
      components: s.resources.components - payC - comp,
      credits: s.resources.credits + credits,
    },
    techTree: { ...s.techTree, points: s.techTree.points + points },
    stats: { ...s.stats, travelCount: (s.stats.travelCount ?? 0) + 2 },
  }
}

interface PowerSummary {
  solar: number
  steady: number
  demand: number
  fusion: number
  reactors: number
  drills: number
}

function powerSummary(s: GameState, p: PlanetId): PowerSummary {
  const out: PowerSummary = { solar: 0, steady: 0, demand: 0, fusion: 0, reactors: 0, drills: 0 }
  for (const f of s.facilities) {
    if (f.planet !== p || f.damaged) continue
    const def = BUILDING_MAP[f.defId]
    if (!def || f.phase < (def.phases ?? 1)) continue
    const mul = levelMul(f.level)
    if (def.power < 0) {
      if (def.id.includes('solar')) out.solar += -def.power * mul
      else out.steady += -def.power * mul
    } else if (def.power > 0) out.demand += def.power * mul
    if (f.defId === 'luna_fusion') out.fusion += 1
    if (f.defId === 'earth_reactor') out.reactors += 1
    if (f.defId === 'luna_drill') out.drills += 1
  }
  return out
}

/** 前置已满足、但航次或科技点还差着的科技是否存在（存在 = 该跑船了） */
function needsTrip(s: GameState): boolean {
  return TECH_ORDER.some((id) => {
    if (s.techTree.unlockedTechs.includes(id)) return false
    const def = TECH_DEFS[id]
    if (def.requires.some((r) => !s.techTree.unlockedTechs.includes(r))) return false
    const missTravel = Math.max(0, (def.requiresTravelCount ?? 0) - (s.stats.travelCount ?? 0))
    return missTravel > 0 || (def.cost.techPoints ?? 0) - s.techTree.points > 0
  })
}

const arkPlaced = (s: GameState): boolean => s.facilities.some((f) => f.defId === 'earth_ark')

/** 居住类设施（产出工位）由入驻者自建，不占施工队 */
const isCrewProvider = (def: BuildingDef | undefined): boolean => (def?.produce?.crew ?? 0) > 0

/** 该星球是否有排队任务因工位不够开不了工（差 1 个也算：L1 / L2 要 2–3 个施工队） */
function crewStarved(s: GameState, p: PlanetId): boolean {
  const free = freeWorkers(s, p)
  return s.buildQueue.some((t) => {
    if (t.planet !== p || t.status === 'paused') return false
    const facility = s.facilities.find((f) => f.uid === t.facilityUid)
    if (facility?.damaged && t.actionType !== 'repair') return false
    if (t.actionType === 'build' && isCrewProvider(BUILDING_MAP[facility?.defId ?? ''])) return false
    return free < Math.max(1, t.workersRequired)
  })
}

/** 从当前步骤往后的待建目标（本章未达成，否则下一章首个建造目标；最多 2 个）：给科技消费设预算上限 */
function pendingBuildGoals(s: GameState): BuildingDef[] {
  const isPending = (step: ChapterStep): boolean =>
    step.kind === 'complete' && !!step.defId && countCompleted(s, step.defId) < step.target
  const steps = PLAN_MAP[s.chapter]?.steps ?? []
  const startIdx = steps.findIndex((step) => !s.missions.done.includes(step.id))
  const out = steps.slice(Math.max(0, startIdx)).filter(isPending)
  if (!out.length) {
    const nxt = (PLAN_MAP[s.chapter + 1]?.steps ?? []).find(isPending)
    if (nxt) out.push(nxt)
  }
  return out.slice(0, 2).flatMap((step) => (step.defId ? [BUILDING_MAP[step.defId]] : []))
}

/** 非关键建造的维修浮动金：真人不会把拨款花到修不起设施 */
const REPAIR_FLOAT = 150
/** 组件死锁敏感量：质量加速器施工 32 + 首条组件产线（船坞）施工 18 */
const PARTS_BOOTSTRAP = { driver: 32, producer: 18 }

/**
 * 脚本玩家：每游戏天最多下一个建造单。优先级 = 维修 > 科技 > 跑船 > 章节目标 > 方舟 > 基础设施 > 防御 > 经济扩张。
 * repairBudget.left = 本轮还能连修几座（真人会一口气点完告警）。
 */
export function decide(s: GameState, repairBudget = { left: 3 }): SimAction | null {
  if (s.milestones.arrived) return null
  const ch = s.chapter
  const n = (defId: string): number => countCompleted(s, defId)
  // buffer = 下单后至少还留多少拨款（章节目标 / 保命设施不留，其余留维修浮动金）
  const build = (defId: string, buffer = 0): SimAction | null =>
    buildable(s, defId) && s.resources.credits - (BUILDING_MAP[defId]?.cost.credits ?? 0) >= buffer
      ? { kind: 'build', defId }
      : null

  // 1 维修：电源 > 居住 > 采矿/工业 > 其它
  const damaged = s.facilities.filter((f) => f.damaged)
  if (damaged.length) {
    const rank = (f: Facility): number => {
      const def = BUILDING_MAP[f.defId]
      if (def?.power < 0) return 0
      if ((def?.produce?.crew ?? 0) > 0) return 1
      return 2
    }
    damaged.sort((a, b) => rank(a) - rank(b))
    for (const f of damaged) {
      const cost = emergencyRepairCost(BUILDING_MAP[f.defId])
      if (repairBudget.left > 0 && s.resources.alloy >= cost.alloy && s.resources.credits >= cost.credits) {
        repairBudget.left -= 1
        return { kind: 'repair', uid: f.uid }
      }
    }
    // 紧急维修付不起就排计划维修（便宜、慢、占施工队）
    for (const f of damaged) {
      const cost = plannedRepairCost(BUILDING_MAP[f.defId])
      const already = s.buildQueue.some((t) => t.facilityUid === f.uid && t.actionType === 'repair')
      if (!already && s.resources.alloy >= cost.alloy && s.resources.credits >= cost.credits) return { kind: 'plan', uid: f.uid }
    }
  }

  // 组件是死锁敏感资源（开局 60）：质量加速器与首条组件产线没着落前，不把组件花在科技 / 跑船上
  const driverOk = n('luna_massdriver') > 0 || queuedBuildOf(s, 'luna_massdriver')
  const producerOk =
    n('luna_shipyard') > 0 || n('earth_factory') > 0 || queuedBuildOf(s, 'luna_shipyard') || queuedBuildOf(s, 'earth_factory')
  const reserveParts = (driverOk ? 0 : PARTS_BOOTSTRAP.driver) + (producerOk ? 0 : PARTS_BOOTSTRAP.producer)

  // 2 科技：能研就研，但先给待建目标留足预算（别把买加速器 / 发动机的钱砸进科技树）
  const goals = pendingBuildGoals(s)
  const keepC = goals.reduce((sum, d) => sum + (d?.cost.credits ?? 0), 0)
  const keepParts = goals.reduce((sum, d) => sum + Math.ceil((d?.cost.components ?? 0) * 0.8), 0)
  for (const id of TECH_ORDER) {
    if (!canUnlockTech(s, id).ok) continue
    const cost = TECH_DEFS[id].cost
    if (s.resources.credits - (cost.credits ?? 0) < keepC) continue
    if (s.resources.components - (cost.components ?? 0) < Math.max(keepParts, reserveParts)) continue
    return { kind: 'tech', id }
  }

  // 3 航次：科技点 / 航次不够就跑一趟往返（往返发射成本 48 组件）
  if (needsTrip(s) && s.resources.components - 48 >= reserveParts && simulateRoundTrip(s)) return { kind: 'trip' }

  // 3.5 保命基建（先于章节目标）：月面工位 → 首座聚变（月夜的底气）→ 地球工位 → 地球首台机组
  const L = powerSummary(s, 'luna')
  const E = powerSummary(s, 'earth')
  const queued = (p: PlanetId): boolean => s.buildQueue.some((t) => t.planet === p && t.status === 'queued')
  const LC = crewBalance(s, 'luna')
  // 缺员会让全星球线性降载并拖低士气，先补工位再谈别的
  if (LC.demand > LC.supply || crewStarved(s, 'luna')) {
    const a = build('luna_habitat')
    if (a) return a
  }
  // 月夜的底气：稳态供电（聚变）盖不住需求就再补一座，工业扩张后单座 140MW 不够用
  const needFusion = ch >= 2 && L.steady < L.demand * 1.1
  if (needFusion) {
    const a = build('luna_fusion')
    if (a) return a
  }
  let needReactor = false
  if (ch >= 3) {
    const EC = crewBalance(s, 'earth')
    if (EC.demand > EC.supply || crewStarved(s, 'earth')) {
      const a = build('earth_underground')
      if (a) return a
    }
    // 地球没有太阳能：首台机组没并网前，工业放了也是白放（断电 6 天还会被击穿一次）
    needReactor = E.reactors === 0 && (E.demand > 0 || queued('earth'))
    if (needReactor) {
      const a = build('earth_reactor')
      if (a) return a
    }
  }
  // 攒钱期：首座聚变 / 首台机组还没着落时，不把钱花在防御和扩张上
  const saving = needFusion || needReactor

  // 4 章节目标
  const step = missionView(s).next?.step
  if (step) {
    if (step.kind === 'complete' && step.defId) {
      const defId = step.defId
      // 停转窗口：第 3 座转向机一完工就停转，方舟必须先铺龙骨，否则坏结局
      const holdForArk =
        defId === 'earth_steering' && countCompleted(s, 'earth_steering') >= 2 && !arkPlaced(s)
      if (!holdForArk) {
        const a = build(defId)
        if (a) return a
      }
    } else if (step.kind === 'thrust') {
      const active = countCompleted(s, 'earth_engine') + countCompleted(s, 'earth_steering')
      const need = Math.ceil(step.target / (s.techTree.unlockedTechs.includes('earth_engine_boost') ? 1.25 : 1))
      const coolingOk = countCompleted(s, 'earth_cooling') * 2 >= active + 1
      if (!coolingOk) {
        const a = build('earth_cooling', REPAIR_FLOAT)
        if (a) return a
      }
      if (active < need) {
        const a = build('earth_engine')
        if (a) return a
      }
    } else if (step.kind === 'resource' && step.resource === 'crew') {
      // 工位 ≥ N：地球地下城 16 工位/座最划算
      const a = build('earth_underground')
      if (a) return a
    } else if (step.kind === 'stat' || (step.kind === 'resource' && step.resource === 'he3')) {
      if (!countCompleted(s, 'luna_massdriver')) {
        const a = build('luna_massdriver')
        if (a) return a
      }
    } else if (step.kind === 'resource' && step.resource === 'water') {
      if (countCompleted(s, 'earth_proxima_base') < 2) {
        const a = build('earth_proxima_base')
        if (a) return a
      }
    }
  }

  // 5 方舟（停转窗口前必须开工）
  if (ch >= 4 && !arkPlaced(s)) {
    const a = build('earth_ark')
    if (a) return a
  }

  // 6 基础设施补位（攒钱期只保命、不锦上添花）
  // 聚变要水冷：钻机日产 3t，每座聚变日耗 0.6t
  if (L.drills * 3 < L.fusion * 0.6 || (needFusion && L.drills === 0)) {
    const a = build('luna_drill')
    if (a) return a
  }
  if (!saving && L.steady < L.demand) {
    const nightNeed = L.demand * 14 * 1.15
    if (L.solar + L.steady < L.demand * 1.2) {
      const a = build('luna_solar', REPAIR_FLOAT)
      if (a) return a
    }
    if (s.capacities.power + L.steady * 14 < nightNeed) {
      const a = build('luna_battery', REPAIR_FLOAT)
      if (a) return a
    }
  }
  if (!saving && ch >= 3) {
    // 地磁暴把机组出力压到 0.3 + 0.2/座（封顶 0.7）——按风暴口径留冗余
    const stormKeep = E.reactors >= 2 ? 0.7 : 0.5
    if (E.steady * stormKeep < E.demand) {
      const a = build('earth_reactor', REPAIR_FLOAT)
      if (a) return a
    }
  }

  // 7 防御：磁层护盾挡太阳风暴 + 陨石；近防炮塔 ×4 到 80 上限
  if (!saving && ch >= 2) {
    if (n('luna_shield') === 0) {
      const a = build('luna_shield', REPAIR_FLOAT)
      if (a) return a
    }
    if (n('luna_turret') < 4) {
      const a = build('luna_turret', REPAIR_FLOAT)
      if (a) return a
    }
  }

  // 8 经济扩张：看下一目标缺什么就补什么产线（攒钱期不做）
  if (!saving) {
  const target = step?.defId ? BUILDING_MAP[step.defId] : undefined
  const wantC = Math.max(target?.cost.credits ?? 0, ch >= 4 && !arkPlaced(s) ? 4200 : 0)
  const lackCredits = s.resources.credits < wantC + 200
  const lackAlloy = s.resources.alloy < (target?.cost.alloy ?? 0) + 300
  const lackComp = s.resources.components < (target?.cost.components ?? 0) + 100
  if (lackCredits) {
    // 氦-3 → 质量加速器出货：保持弹射运力 ≥ 采矿产出
    if (n('luna_massdriver') * 3 < n('luna_excavator') * 4 + 3 && n('luna_massdriver') < 5) {
      const a = build('luna_massdriver', REPAIR_FLOAT)
      if (a) return a
    }
    if (n('luna_excavator') < 5) {
      const a = build('luna_excavator', REPAIR_FLOAT)
      if (a) return a
    }
  }
  if (lackAlloy) {
    if (ch >= 3 && n('earth_smelter') < 8) {
      const a = build('earth_smelter', REPAIR_FLOAT)
      if (a) return a
    }
    if (n('luna_printer') < 3) {
      const a = build('luna_printer', REPAIR_FLOAT)
      if (a) return a
    }
  }
  if (lackComp) {
    if (ch >= 3 && n('earth_factory') < 8) {
      const a = build('earth_factory', REPAIR_FLOAT)
      if (a) return a
    }
    if (ch >= 2 && n('luna_shipyard') < 2) {
      const a = build('luna_shipyard', REPAIR_FLOAT)
      if (a) return a
    }
  }
  }
  return null
}

function sample(s: GameState): SimSample {
  return {
    day: Math.round(s.day),
    chapter: s.chapter,
    credits: Math.round(s.resources.credits),
    alloy: Math.round(s.resources.alloy),
    components: Math.round(s.resources.components),
    he3: Math.round(s.resources.he3),
    power: Math.round(s.resources.power),
    stressLuna: Math.round((s.stress?.luna ?? 0) * 10) / 10,
    damaged: s.facilities.filter((f) => f.damaged).length,
    morale: Math.round(s.morale ?? 100),
  }
}

/** 跑完整远征（到 CH.10 新家园或 maxDays 用尽） */
export function runCampaign(opts: SimOptions = {}): SimResult {
  const dt = opts.dt ?? 0.25
  const maxDays = opts.maxDays ?? 4000
  const tripDays = opts.tripDays ?? 20
  let s = newCampaign(opts.events ?? true)
  const chapterDay: Record<number, number> = { 1: s.day }
  const counts: Record<string, number> = {}
  const actions: Record<string, number> = {}
  const samples: SimSample[] = [sample(s)]
  const violations: string[] = []
  let trips = 0
  let lastActDay = -1
  let busyUntil = -1
  let nextSample = 28

  const bump = (map: Record<string, number>, key: string): void => {
    map[key] = (map[key] ?? 0) + 1
  }

  while (s.day < maxDays) {
    // 脚本玩家：每个整游戏天决策一次；跑船途中不操作
    if (s.day >= busyUntil && Math.floor(s.day) > lastActDay) {
      lastActDay = Math.floor(s.day)
      const action = decide(s)
      if (action) {
        bump(actions, action.kind === 'build' || action.kind === 'tech' ? `${action.kind}:${'defId' in action ? action.defId : action.id}` : action.kind)
        if (action.kind === 'build') s = tryBuild(s, action.defId) ?? s
        else if (action.kind === 'plan') s = scheduleRepair(s, action.uid)
        else if (action.kind === 'repair') {
          // 维修不占「每天一个动作」额度：连修到预算用完或修不起为止
          const budget = { left: 2 }
          s = repairFacility(s, action.uid)
          for (let guard = 0; guard < 8; guard++) {
            const again = decide(s, budget)
            if (!again || again.kind !== 'repair') break
            bump(actions, 'repair')
            s = repairFacility(s, again.uid)
          }
        } else if (action.kind === 'tech') s = { ...s, ...applyTechUnlock(s, action.id) }
        else {
          s = simulateRoundTrip(s) ?? s
          trips += 1
          busyUntil = s.day + tripDays
        }
      }
    }

    const r = tick(s, dt)
    s = r.state
    for (const text of r.events) {
      const hit = EVENT_PATTERNS.find(([re]) => re.test(text))
      if (hit) bump(counts, hit[1])
    }
    if (chapterDay[s.chapter] === undefined) chapterDay[s.chapter] = s.day
    // 逐日校验存档不变量（去重后留前 20 条）
    if (Math.floor(s.day) > lastActDay) {
      for (const v of invariantViolations(s)) {
        if (violations.length < 20 && !violations.includes(v)) violations.push(`day ${Math.round(s.day)}: ${v}`)
      }
    }
    if (s.day >= nextSample) {
      samples.push(sample(s))
      nextSample += 28
    }
    if (s.milestones.arrived) break
  }

  return {
    state: s,
    chapterDay,
    finalChapter: s.chapter,
    arrived: s.milestones.arrived,
    badEnding: !!s.milestones.badEnding,
    trips,
    samples,
    counts,
    actions,
    violations,
  }
}

/** 把采样压成一张紧凑表（探索期打印用） */
export function formatSamples(samples: SimSample[]): string {
  const head = 'day   ch  credits  alloy   comp   he3   power stress dmg morale'
  const rows = samples.map(
    (x) =>
      `${String(x.day).padStart(4)}  ${String(x.chapter).padStart(2)}  ${String(x.credits).padStart(7)}  ${String(x.alloy).padStart(5)}  ${String(x.components).padStart(5)}  ${String(x.he3).padStart(5)}  ${String(x.power).padStart(5)}  ${String(x.stressLuna).padStart(6)}  ${String(x.damaged).padStart(3)}  ${String(x.morale).padStart(6)}`,
  )
  return [head, ...rows].join('\n')
}

/** 资源键中文短名（打印用） */
export const SIM_RES_LABEL: Record<ResourceKey, string> = {
  power: '电',
  powerEarth: '地电',
  he3: '氦',
  water: '水',
  alloy: '合金',
  components: '组件',
  crew: '工位',
  credits: '拨款',
}

/** 受仓库上限约束的资源键（拨款 / 工位不设上限） */
const CAPPED: ResourceKey[] = ['power', 'powerEarth', 'he3', 'water', 'alloy', 'components']

/** 存档不变量：任何一次 tick / 操作之后都必须成立（模拟台逐日校验，回归测试断言为空） */
export function invariantViolations(s: GameState): string[] {
  const bad: string[] = []
  for (const [k, v] of Object.entries(s.resources)) {
    if (!Number.isFinite(v) || v < -1e-9) bad.push(`资源 ${k}=${v}`)
  }
  for (const k of CAPPED) {
    if (s.resources[k] > s.capacities[k] + 1e-6) bad.push(`${k} 超上限 ${s.resources[k].toFixed(2)}>${s.capacities[k]}`)
  }
  const uids = new Set<string>()
  for (const f of s.facilities) {
    if (uids.has(f.uid)) bad.push(`uid 重复 ${f.uid}`)
    uids.add(f.uid)
    const def = BUILDING_MAP[f.defId]
    if (def && (f.phase < -1e-9 || f.phase > (def.phases ?? 1) + 1e-6)) bad.push(`${f.defId} 阶段越界 ${f.phase}`)
  }
  if (s.facilities.some((f) => !BUILDING_MAP[f.defId])) bad.push('存在未知建筑 defId')
  for (const t of s.buildQueue) if (!uids.has(t.facilityUid)) bad.push(`任务 ${t.id} 指向不存在的设施`)
  if (!Number.isFinite(s.thrust) || s.thrust < 0 || s.thrust > 100 + 1e-6) bad.push(`推力越界 ${s.thrust}`)
  if (s.log.length > LOG_LIMIT) bad.push(`日志超限 ${s.log.length}`)
  return bad
}
