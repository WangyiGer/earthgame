/**
 * 游戏引擎 · 引擎共享工具与子系统 tick：时段/天数/资源标签、grant/rewardText/sameRecord、computeCapacities、countComplete、updateThrust、tickShipping
 * 自 engine.tsx 拆出（2026-12-18），对外经 engine.tsx 统一再导出。
 */

import { BUILDING_MAP, LUNA_HALF, STORE_CAP, SHIP_HE3_PER_DRIVER_PER_DAY, SHIP_HE3_RESERVE, SHIP_CREDITS_PER_HE3, SHIP_ALLOY_PER_HE3, SHIP_TRAVEL_DAYS, THRUST_PER_ENGINE, THRUST_SPOOL_RATE, EARTH_GRID_BUFFER } from './constants'
import { getThrustMultiplier } from './tech'
import { choiceThrustMult } from './choices'
import { logisticsMult } from './logistics'
import { overheatStatus } from './events'
import { countCompleted, facilityLevelMul as levelMul, isFacilityComplete as isComplete } from './workforce'
import type { BuildingDef, CinematicTrigger, GameState, PlanetId, ResourceKey, Shipment } from './types'
import { nextUid } from './engineBuild'

/** 质量加速器货舱批量（吨）：凑满一批才生成一个在途货舱，避免每帧一个 */
const SHIP_BATCH = 3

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

export const RES_LABEL: Record<string, string> = {
  he3: '氦-3',
  water: '水冰',
  alloy: '合金',
  components: '组件',
  power: '电力',
  powerEarth: '地球电力',
  credits: '拨款',
  crew: '工位',
}

export /** 浅比较两个同形小对象（键值均为基元）；内容一致返回 true */
function sameRecord<T extends object>(a: T, b: T): boolean {
  const keys = Object.keys(a) as (keyof T)[]
  if (keys.length !== Object.keys(b).length) return false
  for (const k of keys) if (a[k] !== b[k]) return false
  return true
}

export /**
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

export /** 资源奖励文案（日志用） */
function rewardText(reward: Partial<Record<ResourceKey, number>>): string {
  return Object.entries(reward)
    .filter(([, v]) => v)
    .map(([k, v]) => `+${Math.round(v as number)}${RES_LABEL[k] ?? k}`)
    .join(' ')
}

/** 已完工建筑数量（N-04 阶段二：计数委托 workforce 权威层；未知 defId 仍按本调用方历史口径返回 0） */
export function countComplete(state: GameState, defId: string): number {
  if (!BUILDING_MAP[defId]) return 0
  return countCompleted(state, defId)
}

export /**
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

export /** 推力：目标 = 活跃发动机/转向机数量 × THRUST_PER_ENGINE，向目标平滑爬升；过热减半 */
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
  // T3 earth_engine_boost：行星发动机推力输出 +25%，推力上限同步提高（仍封顶 100）
  const target = activeEngines * THRUST_PER_ENGINE * getThrustMultiplier(state.techTree)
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

export /** 地月物流：先在途到货，再把超出保留量的 he3 弹射给地球 */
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

  // 弹射出货（阶段 DA：只统计已完工且未受损的质量加速器——受损设施不耗电不占人力，也不得继续弹射出货）
  let drivers = 0
  for (const f of state.facilities) {
    if (f.defId !== 'luna_massdriver' || f.damaged) continue
    const def = BUILDING_MAP[f.defId]
    if (def && isComplete(f, def)) drivers += 1
  }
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
