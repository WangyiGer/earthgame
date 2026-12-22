/**
 * 准星信息面板 · 纯解析器（无 React / DOM / three 场景）
 * ==================================================================
 * AimInfoPanel（渲染面板）与 WalkReticle（提示条避让）共用同一份「准星当前是否有
 * 面板可显示」的判定，避免两处各写一套条件导致面板与提示条显隐不一致。
 *
 * 三类目标共用同一块面板：
 *   · 设施：BUILDING_MAP 定义 + 当前状态（施工中 / 等级 / 受损）；
 *   · 静态建筑目录（港区 / UEG / 发射工位 / 站内设施）：aimStaticTargets；
 *   · 带 interactLabel 的模型（登月火箭、G9、货运底盘…）：interactCatalog 档案。
 */
import type { AimTarget } from '../game/aimShapes'
import { BUILDING_MAP } from '../game/constants'
import { buildingInfoOf, type BuildingInfo, type InfoAttribute } from '../game/buildingInfo'
import type { Facility } from '../game/types'
import { staticInfoOf } from '../three/aimStaticTargets'
import { lookupInteract } from './interactCatalog'

/** 解析只需要设施的这几个字段；store 里的 Facility 结构上满足 */
export type AimInfoFacility = Pick<Facility, 'uid' | 'defId' | 'phase' | 'level' | 'damaged'>

export interface AimInfoView {
  info: BuildingInfo
  /** 设施当前状态行（施工中 / 已完工 · 等级 · 受损）；静态目录与场景模型为 null */
  status: string | null
  /** 底部操作提示（场景模型：按 E 查看完整档案）；其余为 null */
  hint: string | null
}

/**
 * 准星目标 → 面板视图模型；目标无信息（未知 id / 设施已不存在 / 未登记标签）返回 null。
 * 纯函数，不读 store、不碰 DOM。
 */
export function resolveAimInfo(
  aim: AimTarget | null | undefined,
  facilities: ReadonlyArray<AimInfoFacility>,
): AimInfoView | null {
  if (!aim) return null

  if (aim.kind === 'facility') {
    const facility = facilities.find((f) => f.uid === aim.uid)
    if (!facility) return null
    const info = buildingInfoOf(facility.defId)
    if (!info) return null
    const phases = BUILDING_MAP[facility.defId]?.phases ?? 1
    const parts: string[] = []
    if (facility.phase < phases) parts.push(`施工中 ${Math.round(facility.phase * 10) / 10}/${phases}`)
    else parts.push('已完工')
    parts.push(`等级 L${facility.level}`)
    if (facility.damaged) parts.push('受损待维修')
    return { info, status: parts.join(' · '), hint: null }
  }

  if (aim.kind === 'static') {
    const info = staticInfoOf(aim.id)
    return info ? { info, status: null, hint: null } : null
  }

  const it = lookupInteract(aim.label)
  if (!it) return null
  const attributes: InfoAttribute[] = it.stats.map((s) => ({ label: s.k, value: s.v }))
  return {
    info: {
      key: it.label,
      name: it.title,
      enName: '',
      purpose: it.category,
      desc: it.description,
      tierLabel: '',
      categoryLabel: '场景模型',
      attributes,
    },
    status: null,
    hint: '按 E 查看完整档案',
  }
}