// §179 M1 失败状态（路线图最高优先）：阶梯劣化 + 一个真终局。
// 纯函数，无 DOM/React/three。中性（供电健康/无月尘/沙盒）恒=1/0，保住经济基线与回归资产。
import { isCompletedFacility } from './workforce'
import { BUILDING_MAP } from './constants'
import type { GameState, PlanetId } from './types'

// ---- A 断供链：断供天数 → 降效(0.7) → 停摆(0) → 耐久损毁 ----
export const STRESS_DERATE_DAYS = 0
export const STRESS_STOP_DAYS = 3
export const STRESS_DAMAGE_DAYS = 6
export const DERATE_MULT = 0.7

/** 断供阶梯乘数：0 天=1（健康），>0 天=0.7（降效/预警），≥3 天=0（停摆）。 */
export function supplyLevel(state: GameState, p: PlanetId): number {
  const d = state.stress?.[p] ?? 0
  if (d >= STRESS_STOP_DAYS) return 0
  if (d > STRESS_DERATE_DAYS) return DERATE_MULT
  return 1
}
export const supplyMult = (state: GameState, p: PlanetId): number => supplyLevel(state, p)

/** 耐久损毁是否在本 tick 触发：断供天数「跨越」损毁阈值的那一步，且已过开局保护期
 *  （开局保护与事件系统的 EVENT_FIRST_DAY 同口径：新档第 12 游戏天就入夜，按 CH.1 清单建的储能只够 2 夜，
 *  不设保护的话新玩家开局约 40 秒就会看到采矿场 / 打印站 / 钻机全部「断供损毁」，等于开局即惩罚）。
 *  按跨越触发而不是按状态触发：持续断供期间设施本来就不运转，若每 tick 重复击穿，
 *  玩家花拨款抢修好的设施下一个 tick 又坏，维修就成了无底洞（2026-12-20 模拟台实测）。 */
export const STRESS_DAMAGE_GRACE_DAYS = 28
export function crossesDamageThreshold(prevStress: number, nextStress: number, day: number): boolean {
  return prevStress < STRESS_DAMAGE_DAYS && nextStress >= STRESS_DAMAGE_DAYS && day >= STRESS_DAMAGE_GRACE_DAYS
}

// ---- B 环境·月尘：沉积缓降光伏效率（有下限），吹扫复位 ----
export const DUST_PER_DAY = 0.01
export const DUST_MAX = 1
export const DUST_MIN_EFF = 0.6
export const DUST_EFF = DUST_MIN_EFF
/** 光伏效率乘数（无月尘=1）。 */
export const dustEff = (state: GameState): number =>
  Math.max(DUST_MIN_EFF, 1 - (state.dust ?? 0) * (1 - DUST_MIN_EFF))

// ---- B 环境·辐射期：月面周期 18–21 天 crew 产能降效（窗口外=1 保基线） ----
export const RAD_START = 18
export const RAD_END = 21
export const RAD_MULT = 0.85
export const radiationMult = (state: GameState): number => {
  const d = ((state.day % 28) + 28) % 28
  return d >= RAD_START && d <= RAD_END ? RAD_MULT : 1
}

// ---- B 环境·微陨石：可预报的耐久打击（22–25 天预报，25 天打击，每周期一次） ----
export const METEOR_DAY = 25
export const METEOR_WARN_DAYS = 3
/** 预报：打击前 3 天返回剩余天数，否则 null。 */
export function microMeteorForecast(state: GameState): number | null {
  const d = ((state.day % 28) + 28) % 28
  if (d >= METEOR_DAY - METEOR_WARN_DAYS && d < METEOR_DAY) return +(METEOR_DAY - d).toFixed(2)
  return null
}
/** 打击调度（就地修改，同 shouldDamage 风格）：跨过 25 天且本周期未打击→随机损毁一座月面已完工工业/采矿（沙盒豁免）。 */
export function microMeteorImpact(state: GameState, events: string[]): void {
  const cycle = Math.floor(state.day / 28)
  const d = ((state.day % 28) + 28) % 28
  if (state.mode === 'sandbox' || d < METEOR_DAY || (state.lastImpactCycle ?? -1) >= cycle) return
  state.lastImpactCycle = cycle
  const targets = state.facilities.filter((f) => {
    if (f.planet !== 'luna' || f.damaged || !isCompletedFacility(f)) return false
    const cat = BUILDING_MAP[f.defId]?.category
    return cat === 'industry' || cat === 'mining'
  })
  if (targets.length === 0) return
  const pick = targets[Math.floor(Math.random() * targets.length)]
  state.facilities = state.facilities.map((f) => (f.uid === pick.uid ? { ...f, damaged: true } : f))
  events.push(`☄ 微陨石击中 ${BUILDING_MAP[pick.defId].name}，需紧急维修`)
}

// ---- D 终局：停转窗口方舟完成度不足 → 坏结局 ----
export const ARK_TARGET = 1
export function arkCompletion(state: GameState): number {
  const n = state.facilities.filter((f) => f.defId === 'earth_ark' && isCompletedFacility(f)).length
  return Math.min(1, n / ARK_TARGET)
}
/** 仅战役模式判定；沙盒豁免（纯沙盒不失败）。
 * §286 口径修正：停转时「已开工」即可活下来，未开工才是坏结局。
 * 原口径要求停转瞬间已完工，但方舟 `unlockChapter=6`、停转发生在 CH.5→6，
 * 且 CH.7 才要求建成——正常流程下永远不可能满足，等于强制坏结局。
 * 现在的取舍：CH.4 解锁方舟，玩家必须在停转前至少铺下龙骨；
 * 未完工的部分留到 CH.6/7 继续总装。 */
export const badEndingAtStop = (state: GameState): boolean =>
  state.mode === 'campaign' && !state.facilities.some((f) => f.defId === 'earth_ark')

// ---- C 人事：士气（缺员缓降）+ 分支取舍（加班/撤离/牺牲） ----
export const MORALE_MAX = 100
export const MORALE_MIN_MULT = 0.8
/**
 * 人事分支的冷却（游戏天）：与月昼月夜周期同口径。
 * 原实现是「整局一次性」，长局里这条线在第一次抉择后就形同虚设；
 * 改成每个昼夜周期可再决策一次后，士气/工位/拨款的三向取舍才成为持续循环。
 */
export const MORALE_CHOICE_COOLDOWN_DAYS = 28
/** 距离可再次抉择还剩多少天（0 = 现在就可以抉择；从未抉择过也为 0） */
export function moraleChoiceCooldownLeft(
  state: Pick<GameState, 'moraleChoiceDay' | 'day'>,
): number {
  const last = state.moraleChoiceDay
  if (typeof last !== 'number' || !Number.isFinite(last)) return 0
  return Math.max(0, MORALE_CHOICE_COOLDOWN_DAYS - (state.day - last))
}
/** 人事分支现在是否可选（冷却结束或从未抉择过） */
export function canChooseMorale(state: Pick<GameState, 'moraleChoiceDay' | 'day'>): boolean {
  return moraleChoiceCooldownLeft(state) <= 0
}
/** 士气→产能乘数（满士气=1，最低0.8；未初始化=1 保基线）。 */
export function moraleMult(state: GameState): number {
  const m = state.morale ?? MORALE_MAX
  return MORALE_MIN_MULT + (1 - MORALE_MIN_MULT) * (Math.max(0, Math.min(MORALE_MAX, m)) / MORALE_MAX)
}
/** 分支即时效果（纯函数，返回增量；中性 null=无）。 */
export function moraleBranchEffect(choice: 'overtime' | 'evacuate' | 'sacrifice'): {
  morale: number
  crew: number
  credits: number
} {
  switch (choice) {
    case 'overtime':
      return { morale: -15, crew: 4, credits: 0 }
    case 'evacuate':
      return { morale: +10, crew: -4, credits: 0 }
    case 'sacrifice':
      return { morale: +5, crew: -2, credits: +500 }
  }
}
/** 三级预警分级：green 健康 / amber 降效·尘沉积·士气低 / red 停摆·损毁·坏结局。 */
export function pressureLevel(state: GameState, p: PlanetId): 'green' | 'amber' | 'red' {
  const lvl = supplyLevel(state, p)
  if (lvl <= 0 || state.milestones.badEnding) return 'red'
  if (lvl < 1 || (state.dust ?? 0) > 0.5 || (state.morale ?? MORALE_MAX) < 50) return 'amber'
  return 'green'
}