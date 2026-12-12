// 工位/施工队共用的纯函数，engine 与 buildQueue 都从这里取口径
import { BUILDING_MAP } from './constants'
import type { BuildingDef, Facility, PlanetId } from './types'

/** N-04 统一完工口径：全库唯一的「阶段数 / 单设施判定 / 计数 / 存在性」权威层 */

/** 未知建筑按单阶段兜底（与 UI / 事件 / 章节历史口径一致） */
export const facilityPhases = (f: Facility): number => BUILDING_MAP[f.defId]?.phases ?? 1

/** 单设施是否完工（无需外部传 def） */
export const isCompletedFacility = (f: Facility): boolean => f.phase >= facilityPhases(f)

/**
 * 已完工设施计数。defId / planet 可选过滤；无参即统计全部已完工设施。
 * 口径与 objectives / events / offline / hudHelpers 历史实现一致：未知 defId
 * 不做提前返回（野建筑按单阶段兜底）；engine.countComplete 的「未知 defId → 0」
 * 严格守卫由该调用方自己保留，避免污染其他调用方语义。
 */
export function countCompleted(
  state: CrewInput,
  defId?: string,
  planet?: PlanetId,
): number {
  let n = 0
  for (const f of state.facilities) {
    if (defId && f.defId !== defId) continue
    if (planet && f.planet !== planet) continue
    if (isCompletedFacility(f)) n += 1
  }
  return n
}

/** 是否存在已完工设施（可按星球过滤） */
export function hasCompleted(
  state: CrewInput,
  defId: string,
  planet?: PlanetId,
): boolean {
  return state.facilities.some(
    (f) =>
      f.defId === defId &&
      (!planet || f.planet === planet) &&
      isCompletedFacility(f),
  )
}
/**
 * 人力口径的最小输入：只用 facilities。
 * 放宽后 UI 可以做 selector 订阅，不必把整个 GameState 传给纯函数（N-01）。
 * GameState 结构化兼容本接口，engine.ts 的既有调用不受影响。
 */
export interface CrewInput {
  facilities: Facility[]
}

export const isFacilityComplete = (f: Facility, def: BuildingDef) =>
  f.phase >= (def.phases ?? 1)

export const facilityLevelMul = (level: number) =>
  level === 1 ? 1 : level === 2 ? 1.6 : 2.4

/** 某星球当前人力供给/需求与 staffRatio（纯读；受损设施不供给/不占用） */
export function crewBalance(
  state: CrewInput,
  p: PlanetId,
): { supply: number; demand: number; ratio: number } {
  let supply = 0
  let demand = 0
  for (const f of state.facilities) {
    const def = BUILDING_MAP[f.defId]
    if (!def || f.planet !== p || !isFacilityComplete(f, def) || f.damaged) continue
    const mul = facilityLevelMul(f.level)
    supply += (def.produce?.crew ?? 0) * mul
    demand += (def.crewUse ?? 0) * mul
  }
  return { supply, demand, ratio: demand > 0 ? Math.min(1, supply / demand) : 1 }
}

/** 可调去施工的空闲工位；不写回 resources.crew（那是容量，不是库存） */
export function freeWorkers(state: CrewInput, p: PlanetId): number {
  const b = crewBalance(state, p)
  return Math.max(0, Math.floor(b.supply - b.demand))
}
