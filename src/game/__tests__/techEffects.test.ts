// 科技效果必须真的进引擎（2026-12-20 修复回归）。
// 修复前 getThrustMultiplier / getMineMultiplier 只有科技面板在展示，引擎从不调用：
// 玩家花 900₵ + 4 科技点买的「发动机磁约束增压」「月面自动无人机群」在实际结算里没有任何效果。
import { describe, it, expect } from 'vitest'
import { tick } from '../engine'
import { mkState, fac } from './helpers'

describe('科技效果 · 引擎结算', () => {
  it('earth_engine_boost：行星发动机推力目标 ×1.25', () => {
    const thrustAfter = (boost: boolean): number => {
      let s = mkState({
        phases: { luna: 0.2, earth: 0.2 },
        resources: { ...mkState().resources, he3: 100 },
        facilities: [fac('earth_underground', 'earth'), fac('earth_reactor', 'earth'), fac('earth_engine', 'earth')],
        techTree: { unlockedTechs: boost ? ['orbital_ring', 'efficient_launch', 'advanced_he3', 'earth_engine_boost'] : [], points: 0 },
      })
      for (let i = 0; i < 80; i++) s = tick(s, 1).state
      return s.thrust
    }
    expect(thrustAfter(false)).toBeCloseTo(1, 5)
    expect(thrustAfter(true)).toBeCloseTo(1.25, 5)
  })
  it('luna_auto_drone：月面氦-3 / 水冰 / 合金采掘产出 ×1.25，地球侧不受益', () => {
    const yieldOver = (drone: boolean, planet: 'luna' | 'earth'): { he3: number; alloy: number } => {
      const isLuna = planet === 'luna'
      let s = mkState({
        phases: { luna: 0.2, earth: 0.2 },
        eventsEnabled: false,
        facilities: isLuna
          ? [fac('luna_solar'), fac('luna_habitat'), fac('luna_excavator', 'luna', { gx: 8, gy: 0 }), fac('luna_printer', 'luna', { gx: 3, gy: 0 })]
          : [fac('earth_underground', 'earth'), fac('earth_reactor', 'earth'), fac('earth_smelter', 'earth')],
        resources: { ...mkState().resources, he3: 0, alloy: 0 },
        capacities: { ...mkState().capacities, he3: 1000 },
        techTree: { unlockedTechs: drone ? ['orbital_ring', 'efficient_launch', 'advanced_he3', 'luna_auto_drone'] : [], points: 0 },
      })
      for (let i = 0; i < 5; i++) s = tick(s, 1).state
      return { he3: s.resources.he3, alloy: s.resources.alloy }
    }
    const plain = yieldOver(false, 'luna')
    const boosted = yieldOver(true, 'luna')
    expect(boosted.he3 / plain.he3).toBeCloseTo(1.25, 3)
    expect(boosted.alloy / plain.alloy).toBeCloseTo(1.25, 3)
    // 地球冶炼带不吃月面无人机加成
    expect(yieldOver(true, 'earth').alloy).toBeCloseTo(yieldOver(false, 'earth').alloy, 5)
  })
})
