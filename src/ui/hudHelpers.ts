// UI 只读派生工具：容量、费用、奖励文案、存档元信息（不改游戏状态）
import {
  BUILDING_MAP,
  RESOURCE_META,
  STORE_CAP,
} from '../game/constants'
import { emergencyRepairCost, plannedRepairCost, plannedRepairDays } from '../game/repair'
import type { BuildingDef, Facility, GameState, PlanetId, ResourceKey } from '../game/types'
import type { ChapterStep } from '../game/objectives'
import { countCompleted, isCompletedFacility } from '../game/workforce'

export const SAVE_KEY = 'earthgame-save-v2'

export interface CostParts {
  credits: number
  alloy: number
  components: number
}

/** N-04：统一委托 workforce 权威层，行为不变 */
export const isCompleted = isCompletedFacility

/** 某建筑已完工数量（可按星球过滤；N-04 统一委托 workforce.countCompleted） */
export const countComplete = (
  state: GameState,
  defId: string,
  planet?: PlanetId,
): number => countCompleted(state, defId, planet)

/** 仓储类建筑提供的额外容量（已完工才计入） */
export function storageBonus(state: GameState, key: ResourceKey): number {
  let bonus = 0
  for (const f of state.facilities) {
    const def = BUILDING_MAP[f.defId]
    if (!def || !isCompleted(f)) continue
    bonus += def.capacity?.[key] ?? 0
  }
  return bonus
}

/** 库存上限：store.capacities 为总计（engine 每 tick 计算），缺失时用 STORE_CAP+仓储舱兜底 */
export function storeCap(state: GameState, key: ResourceKey): number {
  if (key === 'power') return powerCap(state)
  if (key === 'credits' || key === 'crew') return 0
  const base = STORE_CAP[key as keyof typeof STORE_CAP] ?? 0
  const declared = state.capacities?.[key] ?? 0
  return declared > 0 ? declared : base + storageBonus(state, key)
}

/** 电力储能上限（蓄电池组） */
export function powerCap(state: GameState): number {
  const declared = state.capacities?.power ?? 0
  if (declared > 0) return declared
  let cap = 0
  for (const f of state.facilities) {
    const def = BUILDING_MAP[f.defId]
    if (!def || !isCompleted(f)) continue
    const c = def.capacity?.power ?? 0
    if (c > 0) cap += c * (f.level === 1 ? 1 : f.level === 2 ? 1.6 : 2.4)
  }
  return cap
}

/** 是否可仓储（有容量概念的资源） */
export const hasStoreCap = (key: ResourceKey): boolean =>
  key === 'he3' || key === 'water' || key === 'alloy' || key === 'components'

/** 紧急维修费用（与 engine.repairFacility 同口径） */
export function repairCost(def: BuildingDef): CostParts {
  const { alloy, credits } = emergencyRepairCost(def)
  return { credits, alloy, components: 0 }
}

/** 计划维修费用（与 engine.scheduleRepair 同口径；工期随建筑等级 1+tier 天） */
export function plannedRepairCostParts(def: BuildingDef): CostParts {
  const { alloy, credits } = plannedRepairCost(def)
  return { credits, alloy, components: 0 }
}

export { plannedRepairDays }

/** 升级费用（与 engine.upgradeFacility 口径一致） */
export function upgradeCost(def: BuildingDef, level: number): CostParts {
  return {
    credits: Math.floor((def.cost.credits ?? 0) * 0.5 * level),
    alloy: Math.floor((def.cost.alloy ?? 0) * 0.3 * level),
    components: Math.floor((def.cost.components ?? 0) * 0.4 * level),
  }
}

export function canAfford(state: GameState, cost: CostParts): boolean {
  const r = state.resources
  return r.credits >= cost.credits && r.alloy >= cost.alloy && r.components >= cost.components
}

/** 差多少（用于按钮不可用原因） */
export function costShortfall(state: GameState, cost: CostParts): string | null {
  const r = state.resources
  const miss: string[] = []
  if (cost.credits > r.credits) miss.push(`₵${Math.ceil(cost.credits - r.credits)}`)
  if (cost.alloy > r.alloy) miss.push(`合金 ${Math.ceil(cost.alloy - r.alloy)}`)
  if (cost.components > r.components) miss.push(`组件 ${Math.ceil(cost.components - r.components)}`)
  return miss.length ? `还差 ${miss.join(' · ')}` : null
}

/** 建造拨款缺口文案（canBuild 只校验章节+拨款；合金/组件随施工分期消耗） */
export function creditShortfall(state: GameState, def: BuildingDef): string | null {
  const need = def.cost.credits ?? 0
  if (need <= state.resources.credits) return null
  return `差 ₵${Math.ceil(need - state.resources.credits)}`
}

/** 费用文案：₵120 · 合金80 · 组件10 */
export function costText(cost: Partial<Record<ResourceKey, number>>): string {
  const parts: string[] = []
  if (cost.credits) parts.push(`₵${cost.credits}`)
  if (cost.alloy) parts.push(`合金${cost.alloy}`)
  if (cost.components) parts.push(`组件${cost.components}`)
  if (cost.water) parts.push(`水${cost.water}`)
  if (cost.he3) parts.push(`氦-3 ${cost.he3}`)
  if (cost.power) parts.push(`电力${cost.power}`)
  return parts.join(' · ') || '免费'
}

export interface RewardChip {
  key: ResourceKey
  text: string
  color: string
}

/** 奖励 chip 文案 */
export function rewardChips(reward: Partial<Record<ResourceKey, number>>): RewardChip[] {
  return (Object.entries(reward) as [ResourceKey, number][])
    .filter(([, v]) => v > 0)
    .map(([k, v]) => {
      const meta = RESOURCE_META[k]
      const text =
        k === 'credits' ? `₵${v}` : k === 'components' ? `组件${v}` : `${meta.name}${v}`
      return { key: k, text, color: meta.color }
    })
}

/** 任务步骤进度文案（如 2/4、8.3/10t、0.42%/0.5%） */
export function stepProgressText(step: ChapterStep, value: number): string {
  const t = step.target
  switch (step.kind) {
    case 'thrust':
      return `${value.toFixed(2)}% / ${t}%`
    case 'resource': {
      const unit = RESOURCE_META[step.resource ?? 'he3'].unit
      return `${Math.floor(value)} / ${t} ${unit}`
    }
    case 'stat':
      return `${Math.floor(value)} / ${t}`
    default:
      return `${Math.min(Math.floor(value), t)} / ${t}`
  }
}

/** 步骤当前值（0~target 区间的进度比例） */
export function stepRatio(step: ChapterStep, value: number): number {
  if (step.target <= 0) return 1
  return Math.max(0, Math.min(1, value / step.target))
}

export function fmtDay(day: number): string {
  return `T+${Math.floor(day)}d`
}

export function fmtThrust(v: number): string {
  return v >= 10 ? v.toFixed(1) : v.toFixed(2)
}

/** 精简数字：1234 → 1.2k */
export function fmtCompact(n: number): string {
  if (Math.abs(n) >= 1000000) return `${(n / 1000000).toFixed(1)}M`
  if (Math.abs(n) >= 10000) return `${(n / 1000).toFixed(1)}k`
  return Math.floor(n).toString()
}

export interface SaveMeta {
  exists: boolean
  chapter?: number
  day?: number
  mode?: 'campaign' | 'sandbox'
  started?: boolean
  slot?: number
  /** 最近一次保存时间戳（v1 老档可能没有），标题屏用于「2 小时前」提示 */
  savedAt?: number
}

/** 读取 v2/v1 存档元信息（仅标题屏/系统菜单展示用，失败静默） */
export function readSaveMeta(slot?: number): SaveMeta {
  if (typeof window === 'undefined') return { exists: false, slot }
  try {
    const key = slot ? `earthgame-save-v2-slot${slot}` : 'earthgame-save-v2'
    const raw = window.localStorage.getItem(key) ?? (slot ? null : window.localStorage.getItem('earthgame-save-v1'))
    if (!raw) return { exists: false, slot }
    const p = JSON.parse(raw) as Partial<GameState> & { mode?: 'campaign' | 'sandbox'; savedAt?: number }
    if (!p || !Array.isArray(p.facilities)) return { exists: false, slot }
    return {
      exists: true,
      slot,
      chapter: typeof p.chapter === 'number' ? p.chapter : 1,
      day: typeof p.day === 'number' ? p.day : 1,
      mode: p.mode === 'sandbox' ? 'sandbox' : 'campaign',
      started: p.started !== false,
      savedAt: typeof p.savedAt === 'number' ? p.savedAt : undefined,
    }
  } catch {
    return { exists: false, slot }
  }
}

/** 当前设施停摆原因（UI 推断，engine 无直接字段） */
export function stallReason(state: GameState, f: Facility): string | null {
  const def = BUILDING_MAP[f.defId]
  if (!def) return null
  if (f.damaged) return '受损：设施停产待修'
  if (!isCompleted(f)) return '施工中：尚未投产'
  if (f.active) return null
  if (def.consume) {
    for (const [k, v] of Object.entries(def.consume)) {
      const need = (v as number) * (f.level === 1 ? 1 : f.level === 2 ? 1.6 : 2.4) * 2
      if ((state.resources[k as ResourceKey] ?? 0) < need) {
        return `原料不足：${RESOURCE_META[k as ResourceKey].name}`
      }
    }
  }
  if (def.crewUse > 0) return '电力或工位不足，设施降载'
  return '电力不足或月夜停发'
}
