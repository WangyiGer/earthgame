// 维修成本/工期的唯一口径：engine、store 与 UI 共用，避免面板报价和实际扣料漂移。
import {
  EMERGENCY_REPAIR_ALLOY_MIN,
  EMERGENCY_REPAIR_ALLOY_RATIO,
  EMERGENCY_REPAIR_CREDITS_MIN,
  EMERGENCY_REPAIR_CREDITS_RATIO,
  PLANNED_REPAIR_ALLOY_MIN,
  PLANNED_REPAIR_ALLOY_RATIO,
  PLANNED_REPAIR_CREDITS_MIN,
  PLANNED_REPAIR_CREDITS_RATIO,
} from './constants'
import type { BuildingDef } from './types'

export interface RepairCost {
  alloy: number
  credits: number
}

/**
 * 维修报价 = max(下限, 造价 × 比例)，再按「造价 × capShare」封顶。
 * 上限永远不超过建筑自身造价：维修不该比拆除重建还贵，也不该要求建筑本身不需要的材料。
 * （修复前太阳能毯 50₵，紧急维修却要 120₵ + 30 合金，拆除重建反而便宜——维修按钮对便宜建筑是个陷阱。）
 */
function repairCost(
  def: BuildingDef,
  creditsRatio: number,
  creditsMin: number,
  alloyRatio: number,
  alloyMin: number,
  capShare: number,
): RepairCost {
  const credits = def.cost.credits ?? 0
  const alloy = def.cost.alloy ?? 0
  return {
    credits: Math.min(Math.ceil(credits * capShare), Math.max(creditsMin, Math.floor(credits * creditsRatio))),
    alloy: Math.min(Math.ceil(alloy * capShare), Math.max(alloyMin, Math.floor(alloy * alloyRatio))),
  }
}

/** 紧急维修：即时，价格高（最多 = 造价）；不占施工队。 */
export function emergencyRepairCost(def: BuildingDef): RepairCost {
  return repairCost(
    def,
    EMERGENCY_REPAIR_CREDITS_RATIO,
    EMERGENCY_REPAIR_CREDITS_MIN,
    EMERGENCY_REPAIR_ALLOY_RATIO,
    EMERGENCY_REPAIR_ALLOY_MIN,
    1,
  )
}

/** 计划维修：价格低（最多 = 造价的一半），但要排队、占工位，工期随建筑等级增加。 */
export function plannedRepairCost(def: BuildingDef): RepairCost {
  return repairCost(
    def,
    PLANNED_REPAIR_CREDITS_RATIO,
    PLANNED_REPAIR_CREDITS_MIN,
    PLANNED_REPAIR_ALLOY_RATIO,
    PLANNED_REPAIR_ALLOY_MIN,
    0.5,
  )
}

/** 计划维修工期（游戏天）：L0=1 / L1=2 / L2=3。 */
export const plannedRepairDays = (def: BuildingDef): number => 1 + def.tier

/** 计划维修占用施工队：L0=1 / L1=2 / L2=3。 */
export const plannedRepairWorkers = (def: BuildingDef): number => 1 + def.tier
