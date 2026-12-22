/**
 * 建筑信息视图模型（纯函数，无 DOM / React / three）
 * ==================================================================
 * 准星信息面板的「名称 / 用途 / 描述 / 预设属性」全部由这里从权威定义派生，
 * 组件不自己拼字段，避免两处口径漂移。
 *
 * 数据源：`constants.BUILDING_MAP`（设施）与 `staticBuildingInfo`（静态建筑目录）。
 */
import { BUILDING_MAP, RESOURCE_META } from './constants'
import type { BuildingDef, ResourceKey } from './types'

export interface InfoAttribute {
  label: string
  value: string
}

export interface BuildingInfo {
  /** 稳定 key：设施为 defId，静态建筑为目录 id */
  key: string
  name: string
  enName: string
  /** 用途：一句话说明它干什么（由类别 + 主要效果派生） */
  purpose: string
  /** 描述：定义里的完整说明 */
  desc: string
  tierLabel: string
  categoryLabel: string
  /** 预设属性（造价 / 电力 / 工位 / 产出 / 消耗 / 容量 / 占地 …） */
  attributes: InfoAttribute[]
}

export const CATEGORY_LABEL: Record<BuildingDef['category'], string> = {
  power: '供能',
  mining: '采集',
  habitat: '居住',
  industry: '制造',
  megastructure: '巨构',
}

export const TIER_LABEL: readonly string[] = ['L0 设施', 'L1 巨构', 'L2 奇观']

const fmt = (n: number): string => {
  const r = Math.round(n * 100) / 100
  return Number.isInteger(r) ? String(r) : r.toFixed(2).replace(/0+$/, '').replace(/\.$/, '')
}

const resName = (key: ResourceKey): string => RESOURCE_META[key]?.name ?? key
const resUnit = (key: ResourceKey): string => RESOURCE_META[key]?.unit ?? ''

function effectText(map: Partial<Record<ResourceKey, number>> | undefined, sign: '+' | '-'): string {
  if (!map) return ''
  const parts: string[] = []
  for (const key of Object.keys(map) as ResourceKey[]) {
    const v = map[key]
    if (!v) continue
    parts.push(`${resName(key)} ${sign}${fmt(v)}${resUnit(key) ? ` ${resUnit(key)}` : ''}/s`)
  }
  return parts.join(' · ')
}

function capacityText(map: Partial<Record<ResourceKey, number>> | undefined): string {
  if (!map) return ''
  const parts: string[] = []
  for (const key of Object.keys(map) as ResourceKey[]) {
    const v = map[key]
    if (!v) continue
    parts.push(`${resName(key)}上限 +${fmt(v)}`)
  }
  return parts.join(' · ')
}

/** 用途：类别 + 最主要的效果，控制在两三个短句内 */
function purposeOf(def: BuildingDef): string {
  const parts: string[] = [`${CATEGORY_LABEL[def.category]}设施`]
  if (def.power < 0) parts.push(`发电 ${fmt(-def.power)} MW`)
  else if (def.power > 0) parts.push(`耗电 ${fmt(def.power)} MW`)
  if (def.produce?.crew) parts.push(`提供 ${fmt(def.produce.crew)} 工位`)
  else if (def.crewUse > 0) parts.push(`占用 ${def.crewUse} 工位`)
  const out = effectText(def.produce, '+')
  if (out) parts.push(`产出 ${out}`)
  if (def.capacity?.power) parts.push(`储能 ${fmt(def.capacity.power)} MW`)
  if (def.intercept) parts.push(`拦截 ${def.intercept}`)
  return parts.join(' · ')
}

function attributesOf(def: BuildingDef): InfoAttribute[] {
  const attrs: InfoAttribute[] = []
  const cost: string[] = []
  if (def.cost.credits) cost.push(`${fmt(def.cost.credits)}₵`)
  if (def.cost.alloy) cost.push(`合金 ${fmt(def.cost.alloy)}`)
  if (def.cost.components) cost.push(`组件 ${fmt(def.cost.components)}`)
  if (cost.length) attrs.push({ label: '造价', value: cost.join(' · ') })

  if (def.power < 0) attrs.push({ label: '电力', value: `发电 ${fmt(-def.power)} MW` })
  else if (def.power > 0) attrs.push({ label: '电力', value: `耗电 ${fmt(def.power)} MW` })

  if (def.produce?.crew) attrs.push({ label: '工位', value: `提供 ${fmt(def.produce.crew)}` })
  if (def.crewUse > 0) attrs.push({ label: '工位', value: `占用 ${def.crewUse}` })

  const produce = effectText(def.produce, '+')
  if (produce) attrs.push({ label: '产出', value: produce })
  const consume = effectText(def.consume, '-')
  if (consume) attrs.push({ label: '消耗', value: consume })
  const cap = capacityText(def.capacity)
  if (cap) attrs.push({ label: '容量', value: cap })

  attrs.push({ label: '占地', value: `${def.size[0]} × ${def.size[1]} 格` })
  if ((def.phases ?? 1) > 1) attrs.push({ label: '建造', value: `${def.phases} 阶段` })
  if (def.intercept) attrs.push({ label: '拦截', value: String(def.intercept) })
  if (def.placement) {
    attrs.push({
      label: '选址',
      value: def.placement === 'polar' ? '仅极区' : def.placement === 'equator' ? '仅赤道' : '仅陆地',
    })
  }
  attrs.push({ label: '解锁', value: `CH.${def.unlockChapter}` })
  return attrs
}

/** 设施定义 → 信息视图模型；未知 defId 返回 null（坏存档里的野建筑不显示面板） */
export function buildingInfoOf(defId: string): BuildingInfo | null {
  const def = BUILDING_MAP[defId]
  if (!def) return null
  return {
    key: def.id,
    name: def.name,
    enName: def.enName,
    purpose: purposeOf(def),
    desc: def.desc,
    tierLabel: TIER_LABEL[def.tier] ?? TIER_LABEL[0],
    categoryLabel: CATEGORY_LABEL[def.category],
    attributes: attributesOf(def),
  }
}
