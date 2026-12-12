import {
  BUILDING_MAP,
  LUNA_HALF,
  STORE_CAP,
  SHIP_HE3_PER_DRIVER_PER_DAY,
  SHIP_HE3_RESERVE,
  SHIP_CREDITS_PER_HE3,
  SHIP_ALLOY_PER_HE3,
  SHIP_TRAVEL_DAYS,
  THRUST_PER_ENGINE,
  THRUST_SPOOL_RATE,
  EVENT_FIRST_DAY,
  EVENT_GAP_MIN,
  EVENT_GAP_MAX,
  EMERGENCY_CREDITS,
  EMERGENCY_ALLOY,
  EMERGENCY_CREDITS_BELOW,
  EMERGENCY_ALLOY_BELOW,
  LUNA_POLAR_MIN_GY,
  EARTH_EQUATOR_MAX_GY,
  EARTH_LAT_MAX_GY,
  EARTH_GRID_BUFFER,
  UPGRADE_CREDITS_MULTIPLIER,
  UPGRADE_ALLOY_MULTIPLIER,
  UPGRADE_COMPONENTS_MULTIPLIER,
  LOG_LIMIT,
  PROXIMA_PSYCH_CREW_MULT,
  PROXIMA_PSYCH_WONDER_RELIEF,
  PROXIMA_WIND_DAILY_ERODE_PCT,
  PROXIMA_WIND_ERODE_PCT,
  PROXIMA_WIND_STORAGE_ERODE_MULT,
} from './constants'
import { PLAN_MAP, chapterComplete, effectiveChapter, missionView } from './objectives'
import { choiceCrewMult, choiceThrustMult } from './choices'
import { adjacencyMult } from './synergy'
import { transmissionEff } from './grid'
import { noBuildCheck } from './zones'
import { logisticsMult } from './logistics'
import { supplyMult, shouldDamage, dustEff, badEndingAtStop, DUST_PER_DAY, DUST_MAX, moraleMult, MORALE_MAX, radiationMult, microMeteorImpact } from './pressure'
import { emergencyRepairCost, plannedRepairCost, plannedRepairDays, plannedRepairWorkers } from './repair'
import {
  EVENT_MAP,
  activeEventIds,
  availableEvents,
  overheatStatus,
  pickEvent,
  planetModifiers,
  shieldActive,
  windStorageActive,
} from './events'
import { pickMeteorClass, pickMeteorTarget, pickSolarDamageTarget, resolveMeteorShower } from './defense'
import {
  countCompleted,
  crewBalance,
  facilityLevelMul as levelMul,
  isFacilityComplete as isComplete,
} from './workforce'
import { findTaskForFacility, tickBuildQueue, workersRequiredFor } from './buildQueue'
import type {
  BuildingDef,
  CinematicTrigger,
  EventWarning,
  Facility,
  GameState,
  PlanetId,
  ResourceKey,
  Shipment,
} from './types'

/** 质量加速器货舱批量（吨）：凑满一批才生成一个在途货舱，避免每帧一个 */
const SHIP_BATCH = 3

/** 从给定 seq 生成 uid 并返回下一个 seq（uidSeq 持久化在 GameState，避免读档冲突） */
export function nextUid(seq: number): { uid: string; next: number } {
  return { uid: `f${seq}`, next: seq + 1 }
}

/** 当前是否白昼。月球 phase 0~0.5 月昼；地球 0~0.5 昼。 */
export function isDaytime(_planet: PlanetId, phase: number): boolean {
  return phase < 0.5
}

/** 周期长度（游戏天）：月球 28 天，地球 1 天（压缩） */
export function cycleDays(planet: PlanetId): number {
  return planet === 'luna' ? LUNA_HALF * 2 : 1
}


export interface TickResult {
  state: GameState
  events: string[]
  cinematics: CinematicTrigger[]
}

const RES_LABEL: Record<string, string> = {
  he3: '氦-3',
  water: '水冰',
  alloy: '合金',
  components: '组件',
  power: '电力',
  powerEarth: '地球电力',
  credits: '拨款',
  crew: '工位',
}

/** 浅比较两个同形小对象（键值均为基元）；内容一致返回 true */
function sameRecord<T extends object>(a: T, b: T): boolean {
  const keys = Object.keys(a) as (keyof T)[]
  if (keys.length !== Object.keys(b).length) return false
  for (const k of keys) if (a[k] !== b[k]) return false
  return true
}

/**
 * 给资源加值（遵守库存上限；拨款/工位不设上限）。
 * 返回**实际生效增量**（截断后真正入账的部分）——供调用方按实记日志，避免满仓吞货虚报。
 * N-11：货舱抵地球的合金/拨款走本函数截断到仓库上限，日志若按原值记会静默丢货（评审 §③-9）。
 */
function grant(state: GameState, reward: Partial<Record<ResourceKey, number>>): Partial<Record<ResourceKey, number>> {
  const applied: Partial<Record<ResourceKey, number>> = {}
  for (const [k, v] of Object.entries(reward)) {
    if (!v) continue
    const key = k as ResourceKey
    const before = state.resources[key] ?? 0
    let next = before + v
    const cap = state.capacities[key]
    if (key !== 'credits' && key !== 'crew' && cap !== undefined && next > cap) next = cap
    state.resources[key] = Math.max(0, next)
    const delta = state.resources[key] - before
    if (delta > 0) applied[key] = delta
  }
  return applied
}

/** 仓库/储能上限：基础 STORE_CAP + 已完工建筑的 capacity
 *  N-02：power = 月球蓄电池组容量；powerEarth = 地球电网缓冲（基荷常数 + 未来地球电池建筑） */
export function computeCapacities(state: GameState): Record<ResourceKey, number> {
  const caps: Record<ResourceKey, number> = {
    power: 0,
    powerEarth: EARTH_GRID_BUFFER,
    he3: STORE_CAP.he3,
    water: STORE_CAP.water,
    alloy: STORE_CAP.alloy,
    components: STORE_CAP.components,
    crew: 0,
    credits: 0,
  }
  for (const f of state.facilities) {
    const def = BUILDING_MAP[f.defId]
    if (!def?.capacity || !isComplete(f, def)) continue
    const mul = levelMul(f.level)
    for (const [k, v] of Object.entries(def.capacity)) {
      const key = k as ResourceKey
      caps[key] = (caps[key] ?? 0) + (v as number) * mul
    }
  }
  return caps
}

/** 资源奖励文案（日志用） */
function rewardText(reward: Partial<Record<ResourceKey, number>>): string {
  return Object.entries(reward)
    .filter(([, v]) => v)
    .map(([k, v]) => `+${Math.round(v as number)}${RES_LABEL[k] ?? k}`)
    .join(' ')
}

/**
 * 推进游戏。dtDays 为经过的游戏天数。纯函数：返回新 state、新事件文案与过场触发。
 *
 * 经济模型：
 * 1. 人力：工位容量型，habitat/dome/underground 供给，设施 crewUse 占用；缺人全星球线性降载。
 * 2. 施工：放置只扣拨款；之后每游戏天消耗合金+组件推进 phase，材料够才推进。
 * 3. 仓库：基础 STORE_CAP + 仓储建筑 capacity，超出截断（满仓停产）。
 * 4. 地月物流：月球完工 massdriver 将超出保留量的 he3 发射给地球，在途 SHIP_TRAVEL_DAYS 天后
 *    结算拨款与合金；在途货舱进 state.shipments。
 * 5. 事件：预警 → 生效 → 平息；月震/太阳风暴/陨石雨/过热影响产出与设施。
 * 6. 章节：CHAPTER_PLANS 检查点全部完成自动推进，发奖励、触发过场与里程碑。
 *
 * 性能约定（热路径，游戏每 250ms 推进一次；离线模拟会连跑上千步）：
 * - resources / capacities / phases / stats 是小对象，先克隆再在末尾做“内容一致则复用旧引用”
 *   的回填，避免订阅者被无关更新重渲染；
 * - facilities / buildQueue / shipments / activeEvents / eventWarnings / missions / milestones
 *   一律写时复制（COW）：没变化就保持与 prev 同一引用，只有真正写入的元素才新建对象。
 */
export function tick(
  prev: GameState,
  dtDays: number,
  opts?: { offline?: boolean },
): TickResult {
  const offline = opts?.offline ?? false
  const events: string[] = []
  const cinematics: CinematicTrigger[] = []
  const state: GameState = {
    ...prev,
    resources: { ...prev.resources },
    capacities: { ...prev.capacities },
    phases: { ...prev.phases },
    log: prev.log,
    stats: { ...prev.stats },
  }

  // ---- 时间推进：双星球昼夜相位独立推进 ----
  const planet = state.planet
  for (const p of ['luna', 'earth'] as PlanetId[]) {
    const cyc = cycleDays(p)
    let ph = state.phases[p] + dtDays / cyc
    while (ph >= 1) {
      ph -= 1
      if (p === planet && p === 'luna') {
        events.push(isDaytime(p, ph) ? '月昼降临，太阳能毯恢复供电' : '月夜降临，太阳能毯停止供电')
      }
    }
    state.phases[p] = ph
  }
  state.day = state.day + dtDays

  // ---- 上限与倍率 ----
  state.capacities = computeCapacities(state)
  const mods = planetModifiers(state)

  // ---- 每个星球独立结算 ----
  state.resources.crew = 0 // crew 是全局资源，两星球累加
  const activeMap: Record<string, boolean> = {}
  for (const p of ['luna', 'earth'] as PlanetId[]) {
    settlePlanet(state, p, dtDays, events, activeMap, mods[p])
  }

  // ---- 建造队列（按星球工位调度，全局库存结算） ----
  const completed = tickBuildQueue(state, dtDays, events)

  // ---- 地月物流（含在途到货结算） ----
  tickShipping(state, dtDays, events)

  // 离线模拟只结算生产、施工与物流；事件、章节、里程碑、推力一概不推进。
  if (!offline) {
    // ---- 事件系统 ----
    tickEvents(state, events)

    // ---- 推力与里程碑 ----
    tickMilestones(state, completed, events, cinematics)
    updateThrust(state, dtDays, activeMap, events)

    // ---- 章节任务 ----
    tickMissions(state, events, cinematics)

    // ---- 应急补给（防死锁） ----
    tickEmergency(state, events)

    // ---- 护航指数 ----
    const domes = countComplete(state, 'luna_dome')
    const lunaEngines = countComplete(state, 'luna_engine')
    state.escort = Math.min(100, state.thrust * 4 + domes * 6 + lunaEngines * 15)
  }

  // ---- 重建 facilities.active（只在 active 真变化时替换对象，保持引用稳定）----
  {
    let arr: Facility[] | null = null
    for (let i = 0; i < state.facilities.length; i++) {
      const f = state.facilities[i]
      const nextActive = activeMap[f.uid]
      if (nextActive === undefined || nextActive === f.active) continue
      if (!arr) arr = state.facilities.slice()
      arr[i] = { ...f, active: nextActive }
    }
    if (arr) state.facilities = arr
  }

  // ---- 引用稳定：内容没变的小容器复用 prev 引用，避免整树替换 ----
  if (sameRecord(state.resources, prev.resources)) state.resources = prev.resources
  if (sameRecord(state.capacities, prev.capacities)) state.capacities = prev.capacities
  if (sameRecord(state.phases, prev.phases)) state.phases = prev.phases
  if (sameRecord(state.stats, prev.stats)) state.stats = prev.stats

  if (events.length) {
    state.log = [
      ...events.map((text) => ({ t: state.day, text, level: 'event' as const })),
      ...state.log,
    ].slice(0, LOG_LIMIT)
  }
  return { state, events, cinematics }
}

/** 已完工建筑数量（N-04 阶段二：计数委托 workforce 权威层；未知 defId 仍按本调用方历史口径返回 0） */
export function countComplete(state: GameState, defId: string): number {
  if (!BUILDING_MAP[defId]) return 0
  return countCompleted(state, defId)
}

/**
 * 耗料设施本 tick 的原料是否够运行（pending 为同 tick 内先行设施的净产出）。
 * 缺料 → 整机停摆：不产出、不消耗，也不发电（防止“缺料反而白嫖产出/发电”）。
 */
function consumablesOk(
  state: GameState,
  def: BuildingDef,
  mul: number,
  rate: number,
  pending: Partial<Record<ResourceKey, number>>,
): boolean {
  if (!def.consume) return true
  for (const [k, v] of Object.entries(def.consume)) {
    const have = state.resources[k as ResourceKey] ?? 0
    const need = (v as number) * mul * rate
    if (have + (pending[k as ResourceKey] ?? 0) < need) return false
  }
  return true
}

function settlePlanet(
  state: GameState,
  p: PlanetId,
  dtDays: number,
  events: string[],
  activeMap: Record<string, boolean>,
  mod: { solar: number; mining: number },
) {
  const phase = state.phases[p]
  const daytime = isDaytime(p, phase)
  // 建筑表里的 produce/consume 都是「每秒」口径（UI 也显示 +x/s）；
  // dtDays 是游戏天，1 游戏天 = 2 现实秒，所以乘 2 折回秒。电力侧走 MW·天，不乘这个系数。
  const rate = dtDays * 2

  // ---- 人力 ----
  const crew = crewBalance(state, p)
  // T3-10 深空孤独症：殖民地面（earth）出勤折损 10%，事件平息自动恢复。
  // C3 二轮正反馈：每座完工比邻星奇观（万家灯火塔/比邻星之门）安抚 +0.035（封顶 0.97）
  if (p === 'earth' && activeEventIds(state).has('proxima_psych')) {
    let wonders = 0
    for (const f of state.facilities) {
      if (f.planet !== 'earth') continue
      if (f.defId !== 'proxima_pantheon' && f.defId !== 'proxima_gateway') continue
      if (isComplete(f, BUILDING_MAP[f.defId])) wonders += 1
    }
    const mult = Math.min(0.97, PROXIMA_PSYCH_CREW_MULT + wonders * PROXIMA_PSYCH_WONDER_RELIEF)
    crew.supply *= mult
    crew.ratio = Math.min(crew.ratio, mult)
  }
  // C3 二轮：恒星风活跃期间每天持续冲蚀库存氦-3/水冰（在地球面结算一次，软性衰减不进日志）
  // §153 红牌9：地下储罐（earth_underground）完工后冲蚀减半——advice 承诺的真实效果
  if (p === 'earth' && activeEventIds(state).has('proxima_wind')) {
    const erode = PROXIMA_WIND_DAILY_ERODE_PCT * (windStorageActive(state) ? PROXIMA_WIND_STORAGE_ERODE_MULT : 1)
    state.resources.he3 = Math.max(0, state.resources.he3 * (1 - erode))
    state.resources.water = Math.max(0, state.resources.water * (1 - erode))
  }
  // §174 停转窗口选择的永久后果：保地下城+15% / 保发动机−10%（未选择=1）
  if (p === 'earth') {
    const cm = choiceCrewMult(state.milestones.choice)
    crew.supply *= cm
    crew.ratio = Math.min(crew.ratio, cm)
  }
  // §180 M1-C 人事：士气→产能乘数（满士气=1，不碰基线）
  const mm = moraleMult(state)
  crew.supply *= mm
  crew.ratio = Math.min(crew.ratio, mm)
  // §189 M1-B 辐射期：月面 18–21 天 crew 产能×0.85（窗口外=1）
  if (p === 'luna') {
    const rm = radiationMult(state)
    crew.supply *= rm
    crew.ratio = Math.min(crew.ratio, rm)
  }
  state.resources.crew += crew.supply
  if (crew.demand > crew.supply && state.eventsEnabled && Math.random() < dtDays * 0.08) {
    events.push(
      `${p === 'luna' ? '月球' : '地球'}人手不足（${Math.floor(crew.supply)}/${Math.ceil(crew.demand)}），设施降载`,
    )
  }

  // ---- 电力总平衡（受损/未完工设施不发电也不耗电；耗料电厂缺料时停机） ----
  let solarSupply = 0
  let steadySupply = 0
  let demand = 0
  for (const f of state.facilities) {
    if (f.planet !== p) continue
    const def = BUILDING_MAP[f.defId]
    if (!isComplete(f, def) || f.damaged) continue
    const mul = levelMul(f.level)
    if (def.power < 0) {
      // 聚变等耗料电厂：缺冷却剂就停机，不再“缺料反而白嫖发电”。
      // 电力结算发生在产出之前，此处 pending 为空（同 tick 产出不喂电厂）；
      // 检查按满速率（不含 crew.ratio）计：发电量不随人力降载，输入检查也不能打折，
      // 否则零工位时 need=0 会绕过检查、白嫖发电。
      if (!consumablesOk(state, def, mul, rate, {})) continue
      if (def.id.includes('solar')) {
        if (daytime) solarSupply += -def.power * mul * mod.solar * dustEff(state)
      } else {
        // 地球基荷（聚变机组）吃电网冲击：地磁暴 / 比邻星耀斑按 mod.solar 降额，
        // 多建机组把损失压回来（events.planetModifiers 的 advice 承诺在这里兑现）。
        // 月球基荷不受该乘数影响（月面事件已有独立机制）。
        const gridMul = p === 'earth' ? mod.solar : 1
        steadySupply += -def.power * mul * gridMul
      }
    } else if (def.power > 0) {
      // N-12 需求侧降载：无工位（ratio=0）或按有效工位缺料的工厂整机停摆，
      // 不计入电网需求；有人但降载时，需求随实际开工率下降。
      if (crew.ratio <= 0) continue
      const effMul = mul * crew.ratio
      if (!consumablesOk(state, def, effMul, rate, {})) continue
      demand += def.power * effMul
    }
  }

  // N-02 地月电池解耦：power = 月球蓄电池组，powerEarth = 地球电网缓冲；
  // 两库独立结算，月球月夜耗尽不再误判成地球停电，地球缺口也不再透支月球电池。
  const powerKey: ResourceKey = p === 'luna' ? 'power' : 'powerEarth'
  const batteryCap = state.capacities[powerKey]
  const supply = steadySupply + solarSupply
  let powered = true
  if (supply >= demand) {
    const charge = (supply - demand) * dtDays
    state.resources[powerKey] = Math.min(batteryCap, state.resources[powerKey] + charge)
  } else {
    const gap = (demand - supply) * dtDays
    if (state.resources[powerKey] >= gap) {
      state.resources[powerKey] -= gap
    } else {
      state.resources[powerKey] = 0
      powered = false
      if (state.eventsEnabled && Math.random() < dtDays * 0.1) {
        events.push(`${p === 'luna' ? '月球' : '地球'}电网亏电，生产设施停摆`)
      }
    }
  }

  // §179 M1 断供链：累积断供天（供电健康归零）；月尘沉积；长期断供工业耐久损毁
  const stress = { ...(state.stress ?? { luna: 0, earth: 0 }) }
  const starved = supply < demand
  stress[p] = starved ? (stress[p] ?? 0) + dtDays : 0
  state.stress = stress
  if (p === 'luna') {
    state.dust = Math.min(DUST_MAX, (state.dust ?? 0) + dtDays * DUST_PER_DAY)
    // §180 M1-C 士气动态：缺员缓降、满员恢复（月球面结算一次）
    const understaffed = crew.demand > crew.supply
    state.morale = Math.max(0, Math.min(MORALE_MAX, (state.morale ?? MORALE_MAX) + (understaffed ? -2 : +1) * dtDays))
    // §189 M1-B 微陨石：可预报的耐久打击（25 天，每周期一次）
    microMeteorImpact(state, events)
  }
  if (shouldDamage(state, p)) {
    for (const f of state.facilities) {
      if (f.planet !== p || f.damaged || !isComplete(f, BUILDING_MAP[f.defId])) continue
      const cat = BUILDING_MAP[f.defId]?.category
      if (cat === 'industry' || cat === 'mining') {
        f.damaged = true
        events.push(`⚠ ${BUILDING_MAP[f.defId].name} 断供损毁，需紧急维修`)
      }
    }
  }

  // ---- 资源产出 / 消耗（rate=每游戏天的倍率；1 游戏天=2 现实秒） ----
  const delta: Partial<Record<ResourceKey, number>> = {}
  for (const f of state.facilities) {
    if (f.planet !== p) continue
    const def = BUILDING_MAP[f.defId]
    if (!isComplete(f, def)) continue
    activeMap[f.uid] = false
    if (f.damaged) continue
    // §179 断供阶梯：亏电时按 0.7→0 降效/停摆（电池缓冲期内 powered=true 不降效）
    if (!powered && supplyMult(state, p) <= 0) continue
    // §176 邻接加成 + §177 电网半径：位置成为真实决策（无匹配邻接/近电源=1，不碰基线）
    const baseMul = levelMul(f.level) * crew.ratio * adjacencyMult(f, state.facilities) * transmissionEff(f, state.facilities)
    // 电厂（power<0）满发不随断供降效；工业/采矿随断供阶梯 0.7→0
    const mul = def.power < 0 ? baseMul : baseMul * supplyMult(state, p)
    const miningMul = def.category === 'mining' ? mod.mining : 1
    if (def.consume) {
      // 原料检查前置：缺料整机停摆，产出不再照常入账（否则白嫖产出）
      if (!consumablesOk(state, def, mul, rate, delta)) {
        if (state.eventsEnabled && Math.random() < dtDays * 0.06) {
          events.push(`${def.name} 原料不足，已降载`)
        }
        continue
      }
      activeMap[f.uid] = true
      for (const [k, v] of Object.entries(def.consume)) {
        delta[k as ResourceKey] = (delta[k as ResourceKey] ?? 0) - (v as number) * mul * rate
      }
    } else {
      activeMap[f.uid] = true
    }
    if (def.produce) {
      for (const [k, v] of Object.entries(def.produce)) {
        if (k === 'crew') continue // crew 是容量型，已在 crewBalance 汇总
        delta[k as ResourceKey] = (delta[k as ResourceKey] ?? 0) + (v as number) * mul * rate * miningMul
      }
    }
  }

  for (const [k, v] of Object.entries(delta)) {
    const key = k as ResourceKey
    let next = (state.resources[key] ?? 0) + (v as number)
    const cap = state.capacities[key]
    if (key !== 'credits' && key !== 'crew' && cap !== undefined && next > cap) {
      if ((v as number) > 0 && state.eventsEnabled && Math.random() < dtDays * 0.02) {
        events.push(`${RES_LABEL[key] ?? key}仓储已满，产出暂存不下`)
      }
      next = cap
    }
    state.resources[key] = Math.max(0, next)
  }
}


/** 地月物流：先在途到货，再把超出保留量的 he3 弹射给地球 */
function tickShipping(state: GameState, dtDays: number, events: string[]) {
  // 到货结算（没有到期货舱时不新建数组）
  if (state.shipments.length && state.shipments.some((s) => state.day >= s.arriveDay)) {
    const remain: Shipment[] = []
    for (const s of state.shipments) {
      if (state.day >= s.arriveDay) {
        // N-11：grant 按仓库上限截断，日志必须按**实际入账**记，否则满仓时虚报（评审 §③-9 静默丢货）
        const got = grant(state, { credits: s.amount * SHIP_CREDITS_PER_HE3, alloy: s.amount * SHIP_ALLOY_PER_HE3 })
        const gotC = Math.round(got.credits ?? 0)
        const gotA = Math.round(got.alloy ?? 0)
        const wantC = Math.round(s.amount * SHIP_CREDITS_PER_HE3)
        const lostC = wantC - gotC
        const lostNote = lostC > 0 ? `（地球仓库满，${lostC}₵ 溢出未入账）` : ''
        events.push(`货舱抵达地球：${s.amount.toFixed(1)}t 氦-3 入账 +${gotC}₵ +${gotA}合金${lostNote}`)
      } else {
        remain.push(s)
      }
    }
    state.shipments = remain
  }

  // 弹射出货
  const drivers = countComplete(state, 'luna_massdriver')
  if (!drivers) return
  const exportable = state.resources.he3 - SHIP_HE3_RESERVE
  // §190 M2 物流距离吞吐衰减：远址加速器降吞吐，货运中继站可投资解法（近址=1）
  const want = drivers * SHIP_HE3_PER_DRIVER_PER_DAY * dtDays * logisticsMult(state)
  const sold = Math.max(0, Math.min(exportable, want))
  if (sold <= 0) return
  state.resources.he3 -= sold
  state.stats.he3Shipped += sold
  state.shipBuffer += sold
  if (state.shipBuffer >= SHIP_BATCH) {
    const amount = state.shipBuffer
    state.shipBuffer = 0
    const { uid, next } = nextUid(state.uidSeq)
    state.uidSeq = next
    state.shipments = [
      ...state.shipments,
      {
        id: uid,
        amount,
        departDay: state.day,
        arriveDay: state.day + SHIP_TRAVEL_DAYS,
      },
    ]
    if (state.eventsEnabled && Math.random() < 0.5) {
      events.push(`质量加速器弹射货舱：${amount.toFixed(1)}t 氦-3 正在飞向地球`)
    }
  }
}


/** 事件系统：预警→生效→平息 + 陨石损坏 */
function tickEvents(state: GameState, events: string[]) {
  if (!state.eventsEnabled || state.mode === 'sandbox' || !state.started) {
    if (state.activeEvents.length || state.eventWarnings.length) {
      state.activeEvents = []
      state.eventWarnings = []
    }
    return
  }

  // 预警到点 → 激活
  if (state.eventWarnings.length) {
    const stillWarn: EventWarning[] = []
    for (const w of state.eventWarnings) {
      if (state.day < w.atDay) {
        stillWarn.push(w)
        continue
      }
      const def = EVENT_MAP[w.id]
      if (!def) continue
      const meta = w.meta ? { ...w.meta } : undefined

      // N-03 日志时序：先记「已抵达」，再记其造成的损坏 / 损失，
      // 避免「陨石击中…」排在「⚠ 已抵达」之前（评审 §④-3）。
      events.push(`⚠ ${def.name} 已抵达：${def.desc}`)

      if (def.category === 'meteor') {
        const meteorClass = meta?.meteorClass ?? pickMeteorClass()
        // 预警期锁定的目标可能已被拆除：失效时重新锁定，避免“幽灵命中”
        const locked = meta?.targetUid
        const targetPlanet = def.planet
        const targetUid =
          locked && state.facilities.some((f) => f.uid === locked)
            ? locked
            : pickMeteorTarget(state, targetPlanet)
        if (meta && targetUid && meta.targetUid !== targetUid) meta.targetUid = targetUid
        if (targetUid) {
          const res = resolveMeteorShower(state, targetUid, meteorClass, targetPlanet)
          // 护盾按星球扣电：地球陨石不再白扣月球蓄电池（N-02 地月解耦）
          if (res.shieldUsed) state.resources[res.powerBank] = Math.max(0, state.resources[res.powerBank] - res.powerCost)
          if (res.resourceLoss > 0) {
            state.resources.alloy = Math.max(0, state.resources.alloy - res.resourceLoss)
          }
          for (const uid of res.hits) {
            const idx = state.facilities.findIndex((f) => f.uid === uid)
            if (idx === -1) continue
            const hit = state.facilities[idx]
            state.facilities = state.facilities.map((f, i) => (i === idx ? { ...f, damaged: true } : f))
            events.push(`陨石击中 ${BUILDING_MAP[hit.defId]?.name ?? uid}，设施损坏待维修`)
          }
          events.push(...res.logs)
        } else {
          events.push('陨石群坠入无人区，暂无设施损失')
        }
      } else if (def.category === 'solar') {
        const targetPlanet = def.planet
        const targetUid = pickSolarDamageTarget(state, targetPlanet)
        if (targetUid) {
          const idx = state.facilities.findIndex((f) => f.uid === targetUid)
          if (idx !== -1) {
            const hit = state.facilities[idx]
            state.facilities = state.facilities.map((f, i) => (i === idx ? { ...f, damaged: true } : f))
            const planetName = targetPlanet === 'luna' ? '月球' : '地球'
            events.push(`${planetName}太阳风暴击穿未防护光伏阵列：${BUILDING_MAP[hit.defId]?.name ?? targetUid} 受损`)
          }
        }
      } else if (def.category === 'flare') {
        // T3-10 红矮星耀斑：无护盾时击穿 1 座已完工设施（柔性损失，维修即恢复）；有护盾则偏转。
        // 持续期间的输出倍率由 planetModifiers 按 PROXIMA_FLARE_SOLAR_MULT[_SHIELD] 结算。
        if (shieldActive(state)) {
          events.push('磁层护盾偏转了耀斑高能辐射，设施无损')
        } else {
          const targetUid = pickMeteorTarget(state, def.planet)
          if (targetUid) {
            const idx = state.facilities.findIndex((f) => f.uid === targetUid)
            if (idx !== -1) {
              const hit = state.facilities[idx]
              state.facilities = state.facilities.map((f, i) => (i === idx ? { ...f, damaged: true } : f))
              events.push(
                `耀斑高能辐射击穿未防护设施：${BUILDING_MAP[hit.defId]?.name ?? targetUid} 受损待维修`,
              )
            }
          }
        }
      } else if (def.category === 'wind') {
        // T3-10 恒星风冲蚀：抵达瞬间一次性冲蚀库存氦-3 / 水冰（柔性损失，可再生产补回）；
        // 持续期间采矿减产由 planetModifiers 按 PROXIMA_WIND_MINING_MULT 结算。
        const he3Loss = Math.floor(state.resources.he3 * PROXIMA_WIND_ERODE_PCT)
        const waterLoss = Math.floor(state.resources.water * PROXIMA_WIND_ERODE_PCT)
        if (he3Loss > 0 || waterLoss > 0) {
          state.resources.he3 = Math.max(0, state.resources.he3 - he3Loss)
          state.resources.water = Math.max(0, state.resources.water - waterLoss)
          events.push(`恒星风冲蚀地表储罐：氦-3 −${he3Loss}t、水冰 −${waterLoss}t`)
        } else {
          events.push('恒星风掠过空储罐，几无损失')
        }
      }
      // 'psych' 无抵达效果：持续期间殖民地面出勤按 PROXIMA_PSYCH_CREW_MULT 折损（settlePlanet），
      // 平息自动恢复——柔性损失，不扣建筑不锁档（用户裁决：可持续经营）。

      state.activeEvents = [
        ...state.activeEvents,
        {
          id: def.id,
          startDay: state.day,
          endDay: state.day + def.durationDays,
          meta,
        },
      ]
    }
    state.eventWarnings = stillWarn
  }

  // 到期平息（没有到期事件时不新建数组）
  // 瞬时事件（durationDays=0）在同一 tick 抵达即到期，「已抵达」日志已足够，
  // 不再推「已平息」避免两条噪音（评审 §③-11）。
  if (state.activeEvents.some((ev) => state.day >= ev.endDay)) {
    state.activeEvents = state.activeEvents.filter((ev) => {
      if (state.day < ev.endDay) return true
      const def = EVENT_MAP[ev.id]
      if (def && def.durationDays > 0) events.push(`${def.name} 已平息`)
      return false
    })
  }

  // 新事件抽取
  if (state.day >= state.nextEventDay && !state.eventWarnings.length && !state.activeEvents.length) {
    state.nextEventDay = state.day + EVENT_GAP_MIN + Math.random() * (EVENT_GAP_MAX - EVENT_GAP_MIN)
    if (state.day >= EVENT_FIRST_DAY) {
      const def = pickEvent(availableEvents(state, effectiveChapter(state)))
      if (def) {
        const meta =
          def.category === 'meteor'
            ? {
                meteorClass: pickMeteorClass(),
                targetUid: pickMeteorTarget(state, def.planet) ?? undefined,
              }
            : undefined
        if (def.warnDays > 0) {
          state.eventWarnings = [
            ...state.eventWarnings,
            { id: def.id, atDay: state.day + def.warnDays, meta },
          ]
          const targetName = meta?.targetUid
            ? BUILDING_MAP[state.facilities.find((f) => f.uid === meta.targetUid)?.defId ?? '']?.name
            : null
          events.push(
            `⚠ 预警：${def.name} 将在 ${def.warnDays.toFixed(1)} 天后抵达 — ${def.advice}` +
              (targetName ? `（锁定：${targetName}）` : ''),
          )
        } else {
          state.activeEvents = [
            ...state.activeEvents,
            { id: def.id, startDay: state.day, endDay: state.day + def.durationDays, meta },
          ]
          events.push(`⚠ ${def.name} 已抵达：${def.desc}`)
        }
      }
    }
  }
}


/** 推力：目标 = 活跃发动机/转向机数量 × THRUST_PER_ENGINE，向目标平滑爬升；过热减半 */
function updateThrust(
  state: GameState,
  dtDays: number,
  activeMap: Record<string, boolean>,
  events: string[],
) {
  let activeEngines = 0
  for (const f of state.facilities) {
    if (f.planet !== 'earth') continue
    if (f.defId !== 'earth_engine' && f.defId !== 'earth_steering') continue
    if (activeMap[f.uid]) activeEngines += 1
  }
  const target = activeEngines * THRUST_PER_ENGINE
  const oh = overheatStatus(state)
  // §174 停转窗口选择的永久后果：保发动机+15% / 保地下城−25%（未选择=1）
  const rate = THRUST_SPOOL_RATE * (oh.active ? 0.5 : 1) * choiceThrustMult(state.milestones.choice)
  const diff = target - state.thrust
  const step = Math.min(Math.abs(diff), rate * dtDays)
  state.thrust = Math.max(0, Math.min(100, state.thrust + Math.sign(diff) * step))
  if (oh.active && state.eventsEnabled && Math.random() < dtDays * 0.2) {
    events.push('⚠ 发动机群过热：推力增速减半，补建散热塔阵列')
  }
}

/** 里程碑：首座发动机点火 / 章节级停转与万机旗标 */
function tickMilestones(
  state: GameState,
  completed: string[],
  events: string[],
  cinematics: CinematicTrigger[],
) {
  // §188：点火里程碑看「现存已完工发动机」而非仅本 tick 新建——
  // 读档恢复/直接注入的已完工发动机同样应触发（旗标幂等，只触发一次）。
  const engineAlive =
    completed.includes('earth_engine') ||
    state.facilities.some((f) => f.defId === 'earth_engine' && isComplete(f, BUILDING_MAP[f.defId]))
  if (!state.milestones.firstIgnition && engineAlive) {
    state.milestones = { ...state.milestones, firstIgnition: true }
    events.push('◆ 首座行星发动机点火成功，等离子光柱直刺太空')
    cinematics.push({ kind: 'ignition' })
  }
}

/** 章节任务：检查点奖励 + 章节推进 + 过场触发 */
function tickMissions(state: GameState, events: string[], cinematics: CinematicTrigger[]) {
  if (!state.started) return
  // 沙盒模式：章节全解锁自由玩，不按 state.chapter 推进章节/弹横幅/触发过场（与 tickEmergency 口径一致）
  if (state.mode === 'sandbox') return
  const plan = PLAN_MAP[state.chapter]
  if (!plan) return

  // 新完成的检查点：发奖励、记账（missionView 只算一次，避免每 tick 重复扫设施表）
  const view = missionView(state)
  let done = state.missions.done
  for (const item of view.steps) {
    if (item.done || !item.satisfied) continue
    done = [...done, item.step.id]
    state.missions = { ...state.missions, done }
    // N-11：日志按 grant 的实际入账量记，满仓截断时不虚报
    const applied = grant(state, item.step.reward)
    events.push(
      `✓ 任务完成：${item.step.title}（${rewardText(applied) || '仓储已满，奖励未入账'}）`,
    )
  }

  // 章节完成 = 本章每个检查点均已记账（与 chapterComplete 口径一致）
  if (view.steps.length === 0 || !view.steps.every((s) => s.satisfied || s.done)) return

  // CH.7：启航前置门——必须先研发「恒星际导航」科技（constants.ts 的 effects.departureRequired）。
  // 未解锁则阻塞启航，仅在状态翻转时推一次提示事件，避免每 tick 刷屏；研发后落到下方通用推进（T3-10）。
  if (plan.id === 7 && !state.milestones.departed) {
    if (!state.techTree.unlockedTechs.includes('stellar_navigation')) {
      if (!state.milestones.stellarNavBlocked) {
        state.milestones = { ...state.milestones, stellarNavBlocked: true }
        events.push('⚠ 启航前置：需要先研发「恒星际导航」科技')
      }
      return
    }
    state.milestones = { ...state.milestones, departed: true, stellarNavBlocked: false }
    state.earthSpin = 0
    events.push('◆ 启航：地球脱离太阳轨道，航向比邻星')
  }

  // CH.10：新家园纪元——发章节奖励 + arrival 过场；章节停在 10 转入持续经营，不锁档（T3-10）。
  // 幂等：arrived 里程碑只触发一次，此后每 tick 照常结算（事件/建造/经济继续运转）。
  if (plan.id === 10) {
    if (!state.milestones.arrived) {
      const appliedPlan = grant(state, plan.reward)
      state.milestones = { ...state.milestones, arrived: true }
      events.push(
        `◆ 新家园纪元：比邻星殖民地进入持续发展阶段（${rewardText(appliedPlan) || '仓储已满，奖励未入账'}）`,
      )
      cinematics.push({ kind: 'arrival', chapter: 10 })
    }
    // T2-23 结局后繁荣度里程碑（工位 100 / 设施 60 / 信用点 50000，各奖 3000₵）
    const ms = state.milestones
    const prosperity: [keyof typeof ms, boolean, string, string][] = [
      // crew 是每 tick 清零重算的库存——此处若在 settle 之前读会恒为 0，改用 crewBalance 汇总
      ['prosperityCrew', crewBalance(state, 'luna').supply + crewBalance(state, 'earth').supply >= 100, '繁荣聚居：工位突破 100', '比邻星的城市灯火第一次连成了星河'],
      ['prosperityBuilt', state.stats.builtCount >= 60, '基建成网：完工设施突破 60 座', '从母港到聚变阵列，殖民地的骨架已经长成'],
      ['prosperityWealth', state.resources.credits >= 50000, '资金充沛：信用点储备突破 50000', '新文明的 treasury 足以支撑下一次远征'],
    ]
    for (const [key, ok, title, flavor] of prosperity) {
      if (!ms[key] && ok) {
        grant(state, { credits: 3000 })
        state.milestones = { ...state.milestones, [key]: true }
        events.push(`◆ ${title} —— ${flavor}（+3000₵）`)
      }
    }
    return
  }

  // CH.1–9：通用推进——发章节奖励、章号+1、推过场。
  // CH.7 完成推进到 CH.8 时同步把 starSystem 切到比邻星系（旧档 departed+CH.7 停留也会在此补切）。
  const appliedPlan = grant(state, plan.reward)
  const next = plan.id + 1
  state.chapter = next
  if (next === 8) state.starSystem = 'proxima'
  const nextPlan = PLAN_MAP[next]
  events.push(
    `◆ 章节推进：CH.${next} ${nextPlan?.name ?? ''}（${rewardText(appliedPlan) || '仓储已满，奖励未入账'}）`,
  )
  cinematics.push({ kind: plan.cinematic, chapter: next })
  if (plan.cinematic === 'stop') {
    state.milestones = { ...state.milestones, stoppedRotation: true }
    state.earthSpin = 0
    events.push('◆ 地球停转：晨昏线固定，永昼与永夜半球成形')
    // §179 M1-D：停转窗口方舟完成度不足→坏结局（一次性，复用片尾管线）
    if (badEndingAtStop(state) && !state.milestones.badEnding) {
      state.milestones = { ...state.milestones, badEnding: true }
      cinematics.push({ kind: 'badEnd', chapter: next })
      events.push('◆ 方舟未能在停转窗口前开工：地下城灯火渐次熄灭……（坏结局，可读档重来）')
    }
  }
  if (plan.cinematic === 'global') {
    state.milestones = { ...state.milestones, globalIgnition: true }
    events.push('◆ 万机点火：全球行星发动机阵列依次点亮')
  }
}

/** 防死锁：章节卡住且资源见底、又没有收入设施时发放一次应急补给 */
function tickEmergency(state: GameState, events: string[]) {
  if (state.mode === 'sandbox' || !state.started) return
  const plan = PLAN_MAP[state.chapter]
  if (!plan) return
  if (state.missions.emergencyGranted.includes(state.chapter)) return
  if (chapterComplete(state)) return

  const hasIncome = countComplete(state, 'luna_massdriver') > 0
  const hasAlloyMaker =
    countComplete(state, 'luna_printer') > 0 ||
    countComplete(state, 'earth_smelter') > 0 ||
    countComplete(state, 'luna_shipyard') > 0
  const creditsLow = state.resources.credits < EMERGENCY_CREDITS_BELOW && !hasIncome
  const alloyLow = state.resources.alloy < EMERGENCY_ALLOY_BELOW && !hasAlloyMaker && !hasIncome
  if (!creditsLow && !alloyLow) return

  state.missions = {
    ...state.missions,
    emergencyGranted: [...state.missions.emergencyGranted, state.chapter],
  }
  const reward: Partial<Record<ResourceKey, number>> = {}
  if (creditsLow) reward.credits = EMERGENCY_CREDITS
  if (alloyLow) reward.alloy = EMERGENCY_ALLOY
  const applied = grant(state, reward)
  events.push(`UEG 应急补给已空投：${rewardText(applied) || '仓储已满，补给未入账'}（本章仅一次）`)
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
  const seq = Number.isFinite(prev.buildSeq) ? prev.buildSeq : 1
  const task = {
    id: `b${seq}`,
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
  const seq = Number.isFinite(prev.buildSeq) ? prev.buildSeq : 1
  return {
    ...prev,
    resources,
    buildSeq: seq + 1,
    buildQueue: [
      ...prev.buildQueue,
      {
        id: `b${seq}`,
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
  const task = prev.buildQueue.find((t) => t.facilityUid === uid)
  const scrapAlloy = complete ? Math.floor((def.cost.alloy ?? 0) * 0.3) : 0
  const refundAlloy = scrapAlloy + Math.floor((task?.spent.alloy ?? 0) * 0.5)
  const refundCredits = Math.floor((task?.spent.credits ?? 0) * 0.5)
  const refundComponents = Math.floor((task?.spent.components ?? 0) * 0.5)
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

/** 维修受损设施（紧急维修，瞬时口径）：耗 max(30, 造价合金35%) + max(120₵, 拨款50%) */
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
  return {
    ...prev,
    resources: {
      ...prev.resources,
      alloy: prev.resources.alloy - alloy,
      credits: prev.resources.credits - credits,
    },
    facilities: prev.facilities.map((x) => (x.uid === uid ? { ...x, damaged: false } : x)),
    log: [{ t: prev.day, text: `紧急维修完成：${def.name}（−${alloy} 合金 / −${credits}₵）`, level: 'info' as const }, ...prev.log].slice(0, LOG_LIMIT),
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
  let seq = Number.isFinite(prev.buildSeq) ? prev.buildSeq : 1
  while (prev.buildQueue.some((t) => t.id === `b${seq}`)) seq += 1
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
        id: `b${seq}`,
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
