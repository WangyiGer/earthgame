import { describe, it, expect } from 'vitest'
import {
  getTechDef, getTechCost, isTechUnlocked, getMissingRequires,
  getMissingTechCost, hasMissingCost, canUnlockTech, applyTechUnlock,
  getLaunchCostMultiplier, getThrustMultiplier, getMineMultiplier, isDepartureReady, getTechNodeStatus,
} from '../tech'
import { mkState } from './helpers'

const reason = (r: ReturnType<typeof canUnlockTech>): string | undefined =>
  r.ok ? undefined : (r as { reason?: string }).reason

describe('tech 纯逻辑', () => {
  it('getTechDef/getTechCost', () => {
    expect(getTechDef('efficient_launch').id).toBe('efficient_launch')
    expect(getTechCost('efficient_launch').credits).toBeGreaterThan(0)
  })
  it('isTechUnlocked/getMissingRequires', () => {
    const s = mkState()
    expect(isTechUnlocked(s.techTree, 'efficient_launch')).toBe(false)
    const def = getTechDef('earth_engine_boost')
    expect(getMissingRequires(s.techTree, def).length).toBe(def.requires.length)
  })
  it('校验顺序：unknown→already→prereq→travel→resources', () => {
    const s = mkState()
    expect(reason(canUnlockTech(s, 'nope' as never))).toBe('unknown_tech')
    const unlocked = mkState({ techTree: { unlockedTechs: ['efficient_launch'], points: 0 } })
    expect(reason(canUnlockTech(unlocked, 'efficient_launch'))).toBe('already_unlocked')
    expect(reason(canUnlockTech(s, 'earth_engine_boost'))).toBe('missing_prereq')
  })
  it('物流门槛优先于资源', () => {
    const s = mkState({ techTree: { unlockedTechs: ['luna_auto_drone'], points: 999 }, resources: { ...mkState().resources, credits: 99999, alloy: 99999, components: 99999 } })
    const r = canUnlockTech(s, 'stellar_navigation')
    expect(reason(r)).toBe('missing_travel')
  })
  it('资源不足', () => {
    const s = mkState({ techTree: { unlockedTechs: [], points: 0 } })
    const r = canUnlockTech(s, 'efficient_launch')
    expect(['insufficient_resources', 'missing_prereq', 'missing_travel']).toContain(reason(r))
  })
  it('满足条件可解锁+应用扣费', () => {
    const base = mkState()
    const def = getTechDef('efficient_launch')
    const s = mkState({
      techTree: { unlockedTechs: [...def.requires], points: 999 },
      resources: { ...base.resources, credits: 99999, alloy: 99999, components: 99999 },
      stats: { ...base.stats, travelCount: 999 },
    })
    const r = canUnlockTech(s, 'efficient_launch')
    expect(r.ok).toBe(true)
    const applied = applyTechUnlock(s, 'efficient_launch')
    expect(applied.techTree!.unlockedTechs).toContain('efficient_launch')
    expect(applied.resources!.credits).toBeLessThan(s.resources.credits)
  })
  it('getMissingTechCost/hasMissingCost', () => {
    const s = mkState()
    const miss = getMissingTechCost(s, { credits: 99999 })
    expect(miss.credits).toBeGreaterThan(0)
    expect(hasMissingCost(miss)).toBe(true)
    expect(hasMissingCost({})).toBe(false)
  })
  it('乘数与启航前置', () => {
    const s = mkState()
    expect(getLaunchCostMultiplier(s.techTree)).toBe(1)
    expect(getThrustMultiplier(s.techTree)).toBe(1)
    expect(getMineMultiplier(s.techTree)).toBe(1)
    expect(isDepartureReady(s.techTree)).toBe(false)
    const t = { unlockedTechs: ['efficient_launch', 'earth_engine_boost', 'luna_auto_drone', 'stellar_navigation'] as never[], points: 0 }
    expect(getLaunchCostMultiplier(t)).toBeLessThan(1)
    expect(isDepartureReady(t)).toBe(true)
  })
  it('getTechNodeStatus', () => {
    const s = mkState()
    expect(getTechNodeStatus(s, 'earth_engine_boost')).toBe('locked')
    const u = mkState({ techTree: { unlockedTechs: ['efficient_launch'], points: 0 } })
    expect(getTechNodeStatus(u, 'efficient_launch')).toBe('unlocked')
  })
})