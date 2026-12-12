import { describe, it, expect } from 'vitest'
import { defenseStatus, pickMeteorClass, pickMeteorTarget, resolveMeteorShower, pickSolarDamageTarget, shieldPowerBank } from '../defense'
import { cinematicScript, cinematicElapsed, cinematicPhaseIndex, sampleCinematicCamera, cinematicSpinFactor, cinematicWarpFactor, CINEMATIC_SCRIPTS } from '../cinematics'
import { LUNA_BOARD_NAV } from '../walkNav'
import { mkState, fac } from './helpers'

describe('defense', () => {
  it('defenseStatus 统计炮塔/无人机/护盾', () => {
    const s = mkState({ facilities: [fac('luna_turret'), fac('luna_drone'), fac('luna_shield')], resources: { ...mkState().resources, power: 999 } })
    const d = defenseStatus(s, 'luna')
    expect(d.turrets).toBe(1)
    expect(d.drones).toBe(1)
    expect(d.rawScore).toBeGreaterThan(0)
    expect(d.shieldReady).toBe(true)
  })
  it('pickMeteorClass 注入 roll', () => {
    expect(pickMeteorClass(0)).toBe('small')
    expect(['small', 'medium', 'large']).toContain(pickMeteorClass(0.99))
  })
  it('pickMeteorTarget 无目标 null', () => {
    expect(pickMeteorTarget(mkState(), 'luna', 0)).toBeNull()
    const s = mkState({ facilities: [fac('luna_battery')] })
    expect(pickMeteorTarget(s, 'luna', 0)).toBe(s.facilities[0].uid)
  })
  it('resolveMeteorShower 护盾拦截', () => {
    const s = mkState({ facilities: [fac('luna_shield'), fac('luna_battery')], resources: { ...mkState().resources, power: 999 } })
    const r = resolveMeteorShower(s, s.facilities[1].uid, 'medium', 'luna', 0.5)
    expect(r.shieldUsed).toBe(true)
    expect(r.intercepted).toBe(true)
    expect(r.powerBank).toBe('power')
  })
  it('地球陨石雨的补位命中只落在地球设施上', () => {
    const s = mkState({
      facilities: [
        fac('earth_reactor', 'earth'),
        fac('earth_smelter', 'earth'),
        fac('earth_factory', 'earth'),
        fac('luna_battery', 'luna'),
      ],
    })
    const earthUids = new Set(s.facilities.filter((f) => f.planet === 'earth').map((f) => f.uid))
    const r = resolveMeteorShower(s, s.facilities[0].uid, 'large', 'earth', 0.99)
    expect(r.intercepted).toBe(false)
    expect(r.hits.length).toBe(2)
    expect(r.hits.every((uid) => earthUids.has(uid))).toBe(true)
    expect(r.powerBank).toBe('powerEarth')
  })
  it('地球陨石不吃月球护盾，月盾也不扣月球电池', () => {
    const s = mkState({
      facilities: [fac('luna_shield', 'luna'), fac('earth_smelter', 'earth')],
      resources: { ...mkState().resources, power: 999, powerEarth: 0 },
    })
    const d = defenseStatus(s, 'earth')
    expect(d.shieldReady).toBe(false)
    const r = resolveMeteorShower(s, s.facilities[1].uid, 'medium', 'earth', 0.99)
    expect(r.shieldUsed).toBe(false)
    expect(r.hits.length).toBeGreaterThan(0)
    expect(shieldPowerBank('earth')).toBe('powerEarth')
  })
  it('resolveMeteorShower 无护盾命中/无人区', () => {
    const s = mkState({ facilities: [fac('luna_battery')] })
    const hit = resolveMeteorShower(s, s.facilities[0].uid, 'large', 'luna', 0.99)
    expect(hit.intercepted).toBe(false)
    expect(hit.hits.length).toBeGreaterThan(0)
    const empty = resolveMeteorShower(mkState(), '', 'small', 'luna', 0.99)
    expect(empty.hits.length).toBe(0)
    expect(empty.resourceLoss).toBe(0)
  })
  it('pickSolarDamageTarget', () => {
    const s = mkState({ facilities: [fac('luna_solar')] })
    expect(pickSolarDamageTarget(s, 'luna', 0)).toBe(s.facilities[0].uid)
    const shielded = mkState({ facilities: [fac('luna_solar'), fac('luna_shield')] })
    expect(pickSolarDamageTarget(shielded, 'luna', 0)).toBeNull()
  })
})

describe('cinematics', () => {
  it('cinematicScript 有/无脚本', () => {
    expect(cinematicScript('stop')).not.toBeNull()
    expect(cinematicScript('chapter')).toBeNull()
    expect(cinematicScript('heroEarth')).toBeNull()
    expect(cinematicScript(null)).toBeNull()
  })
  it('elapsed/phaseIndex', () => {
    expect(cinematicElapsed(0)).toBeGreaterThanOrEqual(0)
    expect(cinematicElapsed(null)).toBe(0)
    const sc = CINEMATIC_SCRIPTS.stop
    expect(cinematicPhaseIndex(sc, 0)).toBe(0)
    expect(cinematicPhaseIndex(sc, 99)).toBe(sc.phases.length - 1)
  })
  it('sampleCinematicCamera 插值', () => {
    const sc = CINEMATIC_SCRIPTS.departure
    const pos: [number, number, number] = [0, 0, 0]
    const look: [number, number, number] = [0, 0, 0]
    const fov = sampleCinematicCamera(sc, 5, pos, look)
    expect(fov).toBeGreaterThan(0)
    expect(pos.some((v) => v !== 0)).toBe(true)
  })
  it('spin/warp factor', () => {
    expect(cinematicSpinFactor('stop', 0)).toBe(1)
    expect(cinematicSpinFactor('stop', 99)).toBe(0)
    expect(cinematicSpinFactor('global', 0)).toBe(1)
    expect(cinematicWarpFactor('departure', 0)).toBe(0)
    expect(cinematicWarpFactor('departure', 99)).toBe(1)
  })
})

describe('walkNav', () => {
  it('登舰导航锚常量', () => {
    expect(LUNA_BOARD_NAV.x).toBe(8)
    expect(LUNA_BOARD_NAV.range).toBe(2.5)
    expect(LUNA_BOARD_NAV.label).toBe('登月火箭')
  })
})