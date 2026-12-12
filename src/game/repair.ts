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

/** 紧急维修：即时，价格高；不占施工队。 */
export function emergencyRepairCost(def: BuildingDef): RepairCost {
  return {
    alloy: Math.max(EMERGENCY_REPAIR_ALLOY_MIN, Math.floor((def.cost.alloy ?? 0) * EMERGENCY_REPAIR_ALLOY_RATIO)),
    credits: Math.max(EMERGENCY_REPAIR_CREDITS_MIN, Math.floor((def.cost.credits ?? 0) * EMERGENCY_REPAIR_CREDITS_RATIO)),
  }
}

/** 计划维修：价格低，但要排队、占工位，工期随建筑等级增加。 */
export function plannedRepairCost(def: BuildingDef): RepairCost {
  return {
    alloy: Math.max(PLANNED_REPAIR_ALLOY_MIN, Math.floor((def.cost.alloy ?? 0) * PLANNED_REPAIR_ALLOY_RATIO)),
    credits: Math.max(PLANNED_REPAIR_CREDITS_MIN, Math.floor((def.cost.credits ?? 0) * PLANNED_REPAIR_CREDITS_RATIO)),
  }
}

/** 计划维修工期（游戏天）：L0=1 / L1=2 / L2=3。 */
export const plannedRepairDays = (def: BuildingDef): number => 1 + def.tier

/** 计划维修占用施工队：L0=1 / L1=2 / L2=3。 */
export const plannedRepairWorkers = (def: BuildingDef): number => 1 + def.tier
