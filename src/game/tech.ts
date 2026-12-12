// 科技树纯逻辑（D3）：不依赖 DOM / React / three.js
import { LOG_LIMIT, TECH_DEFS } from './constants'
import type { GameState, ResourceKey, TechCost, TechDef, TechId, TechTreeState, TechUnlockResult } from './types'

const RESOURCE_KEYS: ResourceKey[] = ['power', 'powerEarth', 'he3', 'water', 'alloy', 'components', 'crew', 'credits']

export function getTechDef(id: TechId): TechDef {
  return TECH_DEFS[id]
}

export function getTechCost(id: TechId): TechCost {
  return { ...TECH_DEFS[id].cost }
}

export function isTechUnlocked(techTree: TechTreeState, id: TechId): boolean {
  return techTree.unlockedTechs.includes(id)
}

export function getMissingRequires(techTree: TechTreeState, def: TechDef): TechId[] {
  return def.requires.filter((id) => !isTechUnlocked(techTree, id))
}

/** 物流航次缺口：0 表示已满足（或该科技无此门槛） */
export function getMissingTravelCount(state: GameState, def: TechDef): number {
  const need = def.requiresTravelCount ?? 0
  return Math.max(0, need - (state.stats.travelCount ?? 0))
}

/** 返回缺口；没有缺口时是空对象。科技点单独取 techTree.points。 */
export function getMissingTechCost(state: GameState, cost: TechCost): TechCost {
  const missing: TechCost = {}
  for (const key of RESOURCE_KEYS) {
    const need = cost[key] ?? 0
    if (need <= 0) continue
    const lack = need - Math.floor(state.resources[key])
    if (lack > 0) missing[key] = lack
  }
  const techNeed = cost.techPoints ?? 0
  const techLack = techNeed - state.techTree.points
  if (techLack > 0) missing.techPoints = techLack
  return missing
}

export function hasMissingCost(cost: TechCost): boolean {
  return Object.values(cost).some((v) => (v ?? 0) > 0)
}

/** 校验顺序固定：存在性 → 已解锁 → 前置 → 物流航次 → 资源。e2e 依赖这个顺序。 */
export function canUnlockTech(state: GameState, id: TechId): TechUnlockResult {
  const tech = TECH_DEFS[id]
  if (!tech) return { ok: false, reason: 'unknown_tech' }
  if (isTechUnlocked(state.techTree, id)) return { ok: false, reason: 'already_unlocked', tech }

  const missingRequires = getMissingRequires(state.techTree, tech)
  if (missingRequires.length) {
    return { ok: false, reason: 'missing_prereq', tech, missingRequires }
  }

  // G2 长线门槛：物流航次必须先于资源判定（"跑不够航次"比"缺钱"更硬）
  const missingTravel = getMissingTravelCount(state, tech)
  if (missingTravel > 0) {
    return { ok: false, reason: 'missing_travel', tech, missingTravel }
  }

  const missingCost = getMissingTechCost(state, tech.cost)
  if (hasMissingCost(missingCost)) {
    return { ok: false, reason: 'insufficient_resources', tech, missingCost }
  }

  return { ok: true, tech }
}

/** 应用解锁。调用前必须先过 canUnlockTech。 */
export function applyTechUnlock(state: GameState, id: TechId): Partial<GameState> {
  const tech = TECH_DEFS[id]
  const resources = { ...state.resources }

  for (const key of RESOURCE_KEYS) {
    const need = tech.cost[key] ?? 0
    if (need > 0) resources[key] = Math.max(0, resources[key] - need)
  }

  return {
    resources,
    techTree: {
      unlockedTechs: [...state.techTree.unlockedTechs, id],
      points: Math.max(0, state.techTree.points - (tech.cost.techPoints ?? 0)),
    },
    log: [
      {
        t: state.day,
        text: `科技研发完成：${tech.name}`,
        level: 'event' as const,
      },
      ...state.log,
    ].slice(0, LOG_LIMIT),
  }
}

export function getLaunchCostMultiplier(techTree: TechTreeState): number {
  return isTechUnlocked(techTree, 'efficient_launch')
    ? (TECH_DEFS.efficient_launch.effects?.launchCostMultiplier ?? 1)
    : 1
}

/** 行星发动机推力倍率（含推力上限），未解锁为 1 */
export function getThrustMultiplier(techTree: TechTreeState): number {
  return isTechUnlocked(techTree, 'earth_engine_boost')
    ? (TECH_DEFS.earth_engine_boost.effects?.thrustMultiplier ?? 1)
    : 1
}

/** 月球无人采矿产出倍率，未解锁为 1 */
export function getMineMultiplier(techTree: TechTreeState): number {
  return isTechUnlocked(techTree, 'luna_auto_drone')
    ? (TECH_DEFS.luna_auto_drone.effects?.mineMultiplier ?? 1)
    : 1
}

/** 启航前置：恒星际导航未解锁时 CH.7 不能触发结局 */
export function isDepartureReady(techTree: TechTreeState): boolean {
  return isTechUnlocked(techTree, 'stellar_navigation')
}

export type TechNodeStatus = 'unlocked' | 'available' | 'locked' | 'travel' | 'insufficient'

/** UI 唯一的节点状态口径：不要在组件里重复拼前置/资源判断。 */
export function getTechNodeStatus(state: GameState, techId: TechId): TechNodeStatus {
  const def = TECH_DEFS[techId]
  if (!def) return 'locked'
  if (isTechUnlocked(state.techTree, techId)) return 'unlocked'
  if (getMissingRequires(state.techTree, def).length > 0) return 'locked'
  // 物流门槛优先于资源：航次不够时显示"物流不足"，让玩家先跑航线
  if (getMissingTravelCount(state, def) > 0) return 'travel'
  if (hasMissingCost(getMissingTechCost(state, def.cost))) return 'insufficient'
  return 'available'
}
