// 防空/陨石纯逻辑：不依赖 DOM / React / three
import { BUILDING_MAP, DEFENSE_CAP, METEOR_CLASSES, METEOR_RESOURCE_LOSS_RATIO, SHIELD_METEOR_POWER_COST } from './constants'
import { shieldActive } from './events'
import type { GameState, MeteorClassId, PlanetId, ResourceKey } from './types'

/**
 * 该星球护盾储能从哪个库扣（N-02 地月电池解耦）：
 * 月球 = 蓄电池组 power，地球 = 电网缓冲 powerEarth。
 * 之前统一扣月球电池，会出现「地球挨陨石、月球掉电」的错位。
 */
export const shieldPowerBank = (planet: PlanetId): ResourceKey => (planet === 'earth' ? 'powerEarth' : 'power')

/** 磁层护盾是月球建筑，只覆盖月球——地球没有护盾建筑（§153），不能白蹭月盾 */
const shieldCovers = (planet: PlanetId): boolean => planet === 'luna'

export interface DefenseStatus {
  turrets: number
  drones: number
  rawScore: number
  cappedScore: number
  cap: number
  shieldReady: boolean
  shieldPowerCost: number
}

export interface MeteorResolution {
  shieldUsed: boolean
  /** 护盾扣电所属库（power=月球 / powerEarth=地球），供调用方按库扣款 */
  powerBank: ResourceKey
  powerCost: number
  defenseScore: number
  rawScore: number
  threat: number
  interceptChance: number
  roll: number
  intercepted: boolean
  hits: string[]
  resourceLoss: number
  logs: string[]
}

function completeFacilities(state: GameState, planet: PlanetId) {
  return state.facilities.filter((f) => {
    if (f.planet !== planet) return false
    const def = BUILDING_MAP[f.defId]
    return !!def && !f.damaged && f.phase >= (def.phases ?? 1)
  })
}

export function defenseStatus(state: GameState, planet: PlanetId): DefenseStatus {
  let turrets = 0
  let drones = 0
  let rawScore = 0
  for (const f of completeFacilities(state, planet)) {
    const def = BUILDING_MAP[f.defId]
    const value = def?.intercept ?? 0
    if (value <= 0) continue
    rawScore += value
    if (f.defId === 'luna_turret') turrets += 1
    else if (f.defId === 'luna_drone') drones += 1
  }
  // 护盾只覆盖月球；地球上没有护盾建筑，储能多少都不能替地球挡陨石（§153）
  const shieldReady = shieldCovers(planet) && shieldActive(state) && state.resources[shieldPowerBank(planet)] >= SHIELD_METEOR_POWER_COST
  return {
    turrets,
    drones,
    rawScore,
    cappedScore: Math.min(DEFENSE_CAP, rawScore),
    cap: DEFENSE_CAP,
    shieldReady,
    shieldPowerCost: SHIELD_METEOR_POWER_COST,
  }
}

/** 按权重抽陨石等级；随机源可注入，方便测试 */
export function pickMeteorClass(roll = Math.random()): MeteorClassId {
  const entries = Object.entries(METEOR_CLASSES) as [MeteorClassId, (typeof METEOR_CLASSES)[MeteorClassId]][]
  const total = entries.reduce((sum, [, c]) => sum + c.weight, 0)
  let left = roll * total
  for (const [id, c] of entries) {
    left -= c.weight
    if (left <= 0) return id
  }
  return 'small'
}

/** 锁定一个已完工、未损坏的设施；没有目标返回 null */
export function pickMeteorTarget(
  state: GameState,
  planet: PlanetId = 'luna',
  roll = Math.random(),
): string | null {
  const candidates = completeFacilities(state, planet)
  if (!candidates.length) return null
  const idx = Math.min(candidates.length - 1, Math.floor(roll * candidates.length))
  return candidates[idx].uid
}

/**
 * 陨石结算纯函数：只返回结果，不修改 state。
 * 拦截率 = min(1, 防御值 / 威胁值)，防御值上限 80。
 */
export function resolveMeteorShower(
  state: GameState,
  targetUid: string,
  meteorClass: MeteorClassId,
  planet: PlanetId = 'luna',
  roll = Math.random(),
): MeteorResolution {
  const cls = METEOR_CLASSES[meteorClass] ?? METEOR_CLASSES.small
  const defense = defenseStatus(state, planet)
  const logs: string[] = []

  if (defense.shieldReady) {
    logs.push(`磁层护盾拦截陨石群，消耗 ${SHIELD_METEOR_POWER_COST}MW 储能`)
    return {
      shieldUsed: true,
      powerBank: shieldPowerBank(planet),
      powerCost: SHIELD_METEOR_POWER_COST,
      defenseScore: defense.cappedScore,
      rawScore: defense.rawScore,
      threat: cls.threat,
      interceptChance: 1,
      roll,
      intercepted: true,
      hits: [],
      resourceLoss: 0,
      logs,
    }
  }

  const interceptChance = Math.min(1, defense.cappedScore / cls.threat)
  const intercepted = roll < interceptChance

  if (intercepted) {
    logs.push(
      `防空火力拦截${cls.name}陨石群（${defense.cappedScore}/${cls.threat}，判定 ${(interceptChance * 100).toFixed(0)}%）`,
    )
    return {
      shieldUsed: false,
      powerBank: shieldPowerBank(planet),
      powerCost: 0,
      defenseScore: defense.cappedScore,
      rawScore: defense.rawScore,
      threat: cls.threat,
      interceptChance,
      roll,
      intercepted: true,
      hits: [],
      resourceLoss: 0,
      logs,
    }
  }

  // 主目标可能在预警期内被拆除/失效：幽灵目标不计入命中，缺口由候补设施补足，
  // 保证 damageCount 座“真实存在”的设施受灾，而不是打出幽灵命中。
  const target = targetUid ? state.facilities.find((f) => f.uid === targetUid) : undefined
  const hits: string[] = target ? [target.uid] : []
  const extras = completeFacilities(state, planet).filter((f) => f.uid !== target?.uid)
  for (let i = hits.length; i < cls.damageCount && extras.length; i++) {
    const idx = Math.floor((((roll * 977 + i * 131) % 1000) / 1000) * extras.length)
    const uid = extras.splice(idx, 1)[0]?.uid
    if (uid) hits.push(uid)
  }

  // 没有真实命中时不烧合金：日志说“暂无设施损失”就得是真的没有损失
  const resourceLoss = hits.length > 0 ? Math.floor(state.resources.alloy * METEOR_RESOURCE_LOSS_RATIO) : 0
  if (hits.length === 0) logs.push('陨石群坠入无人区，暂无设施损失')
  else {
    logs.push(
      `防空拦截失败（${defense.cappedScore}/${cls.threat}），${hits.length} 座设施被击中` +
        (resourceLoss > 0 ? `，储罐破裂损失 ${resourceLoss} 合金` : ''),
    )
  }

  return {
    shieldUsed: false,
    powerBank: shieldPowerBank(planet),
    powerCost: 0,
    defenseScore: defense.cappedScore,
    rawScore: defense.rawScore,
    threat: cls.threat,
    interceptChance,
    roll,
    intercepted: false,
    hits,
    resourceLoss,
    logs,
  }
}

/** 太阳风暴：无护盾时随机击伤一座太阳能设施（月盾只保护月球，地球不享受） */
export function pickSolarDamageTarget(state: GameState, planet: PlanetId = 'luna', roll = Math.random()): string | null {
  if (shieldCovers(planet) && shieldActive(state)) return null
  const candidates = completeFacilities(state, planet).filter((f) =>
    f.defId.includes('solar'),
  )
  if (!candidates.length) return null
  return candidates[Math.min(candidates.length - 1, Math.floor(roll * candidates.length))]?.uid ?? null
}
