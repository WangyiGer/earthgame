// 灾变事件系统：事件表、可用性、生效倍率（纯函数，禁止 import DOM/React/three）
// 数值口径见 docs/04-玩法设计-v1.0.md §5
import {
  EARTH_STORM_REACTOR_RELIEF,
  EARTH_STORM_REACTOR_RELIEF_CAP,
  EARTH_STORM_SOLAR_MULT,
  PROXIMA_FLARE_ESCALATION,
  PROXIMA_FLARE_SOLAR_MULT,
  PROXIMA_FLARE_WARN_HOURS,
  PROXIMA_FLARE_DURATION_HOURS,
  PROXIMA_FLARE_WEIGHT,
  PROXIMA_FLARE_WEIGHT_CAP,
  PROXIMA_PSYCH_WEIGHT,
  PROXIMA_WIND_MINING_MULT,
  PROXIMA_WIND_WEIGHT,
} from './constants'
import { countCompleted, hasCompleted, isCompletedFacility } from './workforce'
import type { ActiveEvent, EventCategory, GameState, PlanetId } from './types'

export type EventSeverity = 'low' | 'mid' | 'high'

export interface EventDef {
  id: string
  name: string
  en: string
  planet: PlanetId
  minChapter: number
  /** 预警提前量（游戏天）；0 表示无预警瞬间生效 */
  warnDays: number
  /** 持续天数；0 表示瞬时事件 */
  durationDays: number
  weight: number
  severity: EventSeverity
  category: EventCategory
  desc: string
  /** HUD 预警条上的应对建议 */
  advice: string
}

export const EVENTS: EventDef[] = [
  {
    id: 'solar_storm',
    name: '太阳风暴',
    en: 'SOLAR STORM',
    planet: 'luna',
    minChapter: 1,
    warnDays: 1.5,
    durationDays: 1.5,
    weight: 3,
    severity: 'mid',
    category: 'solar',
    desc: '高能粒子流冲击月面，太阳能毯阵列输出骤降。',
    advice: '建「磁层护盾阵列」可将损失压到 30%',
  },
  {
    id: 'solar_storm_earth',
    name: '地磁暴',
    en: 'GEOMAGNETIC STORM',
    planet: 'earth',
    minChapter: 2,
    warnDays: 1.0,
    durationDays: 2.0,
    weight: 2,
    severity: 'mid',
    category: 'solar',
    desc: '太阳日冕物质抛射引发地磁场剧烈扰动，地面电网与太阳能阵列受损。',
    advice: '增建「聚变发电机组」备用电源，每座把损失压回 20%（封顶 70%）',
  },
  {
    id: 'meteor_rain',
    name: '陨石雨',
    en: 'METEOR SHOWER',
    planet: 'luna',
    minChapter: 2,
    warnDays: 7.5,
    durationDays: 0,
    weight: 2,
    severity: 'high',
    category: 'meteor',
    desc: '陨石群掠过月面，可能击毁设施，需合金维修。',
    advice: '「磁层护盾阵列」可拦截陨石群',
  },
  {
    id: 'meteor_rain_earth',
    name: '大气陨石雨',
    en: 'ATMOSPHERIC METEOR SHOWER',
    planet: 'earth',
    minChapter: 3,
    warnDays: 5.0,
    durationDays: 0,
    weight: 1,
    severity: 'high',
    category: 'meteor',
    desc: '大型陨石穿透大气层撞击地表，可能摧毁发动机/散热塔/电网节点。',
    // §153 口径：磁层护盾是月球建筑，不覆盖地球——地球陨石没有拦截手段，建议只能是真的做得到的
    advice: '地球没有护盾覆盖：预留合金与拨款，受损后即时维修（发动机 / 散热塔优先）',
  },
  {
    id: 'moonquake',
    name: '月震',
    en: 'MOONQUAKE',
    planet: 'luna',
    minChapter: 1,
    warnDays: 0.8,
    durationDays: 1.0,
    weight: 2,
    severity: 'low',
    category: 'quake',
    desc: '月壳震动，采矿设备效率下降。',
    advice: '建「减震基座」减轻月震影响',
  },
]

/** 已完工建筑是否存在（可按星球过滤；N-04 阶段二：委托 workforce 权威层） */
export function hasComplete(state: GameState, defId: string, planet?: PlanetId): boolean {
  return hasCompleted(state, defId, planet)
}

export const shieldActive = (state: GameState): boolean => hasComplete(state, 'luna_shield', 'luna')
export const dampenerActive = (state: GameState): boolean => hasComplete(state, 'luna_dampener', 'luna')

/** §153 红牌9：地球/比邻星无磁层护盾建筑，聚变发电机组作为真实可建的备用电源计数 */
export const earthReactorCount = (state: GameState): number => countCompleted(state, 'earth_reactor', 'earth')
/** §153 红牌9：地下储罐（earth_underground）是否完工——恒星风冲蚀减免依据 */
export const windStorageActive = (state: GameState): boolean => hasComplete(state, 'earth_underground', 'earth')

/** 当前激活事件 id 集合 */
export function activeEventIds(state: GameState): Set<string> {
  return new Set(state.activeEvents.map((e) => e.id))
}

/** 事件剩余天数（未激活返回 0） */
export function eventRemaining(state: GameState, ev: ActiveEvent): number {
  return Math.max(0, ev.endDay - state.day)
}

export interface PlanetModifiers {
  /** 太阳能发电倍率 */
  solar: number
  /** 采矿产出倍率 */
  mining: number
}

/** 双星球当前受事件影响的倍率 */
export function planetModifiers(state: GameState): Record<PlanetId, PlanetModifiers> {
  const ids = activeEventIds(state)
  const mods: Record<PlanetId, PlanetModifiers> = {
    luna: { solar: 1, mining: 1 },
    earth: { solar: 1, mining: 1 },
  }
  if (ids.has('solar_storm')) mods.luna.solar = shieldActive(state) ? 0.7 : 0.2
  // §153 红牌9：地球无磁层护盾建筑，地磁暴改用真实可建的聚变备用电源 relief（不再误用月盾）
  if (ids.has('solar_storm_earth')) {
    mods.earth.solar = Math.min(
      EARTH_STORM_REACTOR_RELIEF_CAP,
      EARTH_STORM_SOLAR_MULT + earthReactorCount(state) * EARTH_STORM_REACTOR_RELIEF,
    )
  }
  if (ids.has('moonquake')) mods.luna.mining = dampenerActive(state) ? 0.85 : 0.5
  // §153 红牌9：比邻星耀斑同样无护盾建筑，按基线掉电（聚变收集阵列是产出而非护盾，advice 已改）
  if (ids.has('proxima_flare')) {
    mods.earth.solar = PROXIMA_FLARE_SOLAR_MULT
  }
  if (ids.has('proxima_wind')) mods.earth.mining = PROXIMA_WIND_MINING_MULT
  return mods
}

export interface OverheatStatus {
  active: boolean
  engines: number
  cooling: number
  /** 发动机/散热塔 冗余比（>1 过热） */
  ratio: number
}

/** 地球发动机过热：发动机数量超过散热塔承载时推力增速减半 */
export function overheatStatus(state: GameState): OverheatStatus {
  let engines = 0
  let cooling = 0
  for (const f of state.facilities) {
    if (f.planet !== 'earth' || !isCompletedFacility(f)) continue
    if (f.defId === 'earth_engine') engines += 1
    if (f.defId === 'earth_cooling') cooling += 1
  }
  const ratio = cooling > 0 ? engines / (cooling * 2) : engines > 0 ? 99 : 0
  return { active: engines > 0 && ratio > 1, engines, cooling, ratio }
}

/** C3 二轮：耀发权重随章节深入红矮星活动带逐章升级（CH.8 基准 → 每章 ×(1+0.5)，封顶） */
function proximaDynamicWeight(e: EventDef, chapter: number): number {
  if (e.id !== 'proxima_flare') return e.weight
  const w = PROXIMA_FLARE_WEIGHT * (1 + PROXIMA_FLARE_ESCALATION * Math.max(0, chapter - 8))
  return Math.min(PROXIMA_FLARE_WEIGHT_CAP, Math.round(w))
}

/** 在给定章节下可触发的事件 */
export function availableEvents(state: GameState, chapter: number): EventDef[] {
  // T3-10：启航后（starSystem=proxima）事件表整体切到比邻星系，太阳系事件不再抽中；
  // 章节过滤沿用同口径（比邻星事件均为 minChapter 8，CH.8 前不会抽中）
  if (state.starSystem === 'proxima') {
    return availableProximaEvents(state)
      .filter((e) => e.minChapter <= chapter)
      .map((e) => ({ ...e, weight: proximaDynamicWeight(e, chapter) }))
  }
  return EVENTS.filter((e) => {
    if (e.minChapter > chapter) return false
    // 月球事件需要月球至少有一座**已完工**设施（N-07；N-04 阶段二委托 workforce 权威层）
    if (e.planet === 'luna' && countCompleted(state, undefined, 'luna') === 0) return false
    return true
  })
}

/** 加权随机抽取一个事件（engine 调用；无候选返回 null） */
export function pickEvent(candidates: EventDef[]): EventDef | null {
  if (!candidates.length) return null
  const total = candidates.reduce((s, e) => s + e.weight, 0)
  let roll = Math.random() * total
  for (const e of candidates) {
    roll -= e.weight
    if (roll <= 0) return e
  }
  return candidates[candidates.length - 1]
}

// ===== 比邻星事件（starSystem === proxima） =====

const PROXIMA_EVENTS: EventDef[] = [
  {
    id: 'proxima_flare',
    name: '红矮星耀斑',
    en: 'PROXIMA FLARE',
    planet: 'earth',
    minChapter: 8,
    warnDays: PROXIMA_FLARE_WARN_HOURS / 24,
    durationDays: PROXIMA_FLARE_DURATION_HOURS / 24,
    weight: PROXIMA_FLARE_WEIGHT,
    severity: 'high',
    category: 'flare',
    desc: '比邻星剧烈耀斑爆发，高能辐射瞬间扫过行星，太阳能/聚变输出大幅掉电。',
    advice: '增建「聚变收集阵列」保障掉电期间供电，并预留聚变备用电源',
  },
  {
    id: 'proxima_wind',
    name: '恒星风冲蚀',
    en: 'STELLAR WIND EROSION',
    planet: 'earth',
    minChapter: 8,
    warnDays: 2,
    durationDays: 10,
    weight: PROXIMA_WIND_WEIGHT,
    severity: 'mid',
    category: 'wind',
    desc: '持续恒星风剥蚀大气层与表面设施，氦-3/水冰自然损耗加速。',
    advice: '建设「地下城集结区」地下储罐，可将每日物资冲蚀减半',
  },
  {
    id: 'proxima_psych',
    name: '深空孤独症',
    en: 'DEEP SPACE SYNDROME',
    planet: 'earth',
    minChapter: 8,
    warnDays: 0,
    durationDays: 30,
    weight: PROXIMA_PSYCH_WEIGHT,
    severity: 'low',
    category: 'psych',
    desc: '无主星昼夜、通讯延迟 4.2 年，人员心理压力积累导致工位微量流失。',
    advice: '建成「万家灯火塔」/「比邻星之门」奇观，每座安抚出勤折损 +3.5%',
  },
]

export function availableProximaEvents(state: GameState): EventDef[] {
  return PROXIMA_EVENTS.filter(() => {
    // 比邻星事件需要比邻星至少有一座完工设施
    return state.facilities.some((f) => f.planet === 'earth' && f.defId.startsWith('earth_proxima'))
  })
}

// T3-10：availableProximaEvents 由 availableEvents 在 starSystem==='proxima' 时统一路由调用
// （此前为孤立导出，比邻星事件永不触发；章节过滤由调用方按 minChapter 完成）

/** 全事件表（太阳系 + 比邻星系）id → 定义；比邻星事件声明在上方，故 EVENT_MAP 置于其后 */
export const EVENT_MAP: Record<string, EventDef> = Object.fromEntries(
  [...EVENTS, ...PROXIMA_EVENTS].map((e) => [e.id, e]),
)