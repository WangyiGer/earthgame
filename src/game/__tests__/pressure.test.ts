import { describe, it, expect } from 'vitest'
import { tick } from '../engine'
import { supplyLevel, supplyMult, arkCompletion, badEndingAtStop, dustEff, DUST_EFF, DUST_PER_DAY, moraleMult, moraleBranchEffect, pressureLevel, MORALE_MAX, MORALE_CHOICE_COOLDOWN_DAYS, moraleChoiceCooldownLeft, canChooseMorale } from '../pressure'
import { mkState, fac } from './helpers'

// 断供链：月夜+零电池 → 光伏不发电 → powered=false → 工业降效→停摆→损毁
const starved = (over = {}) =>
  mkState({
    phases: { luna: 0.7, earth: 0.3 },
    resources: { ...mkState().resources, power: 0, water: 0 },
    capacities: { ...mkState().capacities, power: 0 },
    facilities: [
      fac('luna_solar'),
      fac('luna_printer', 'luna', { gx: 2, gy: 0 }),
      // 聚变电站耗电140但缺冷却停机→demand>0 而 supply=0（月夜）→真实断供
      fac('luna_fusion', 'luna', { gx: 8, gy: 8 }),
      fac('luna_habitat', 'luna', { gx: 5, gy: 5 }),
    ],
    ...over,
  })

describe('M1 断供链', () => {
  it('供电健康=1（中性不碰基线）', () => {
    const s = mkState({ facilities: [fac('luna_solar'), fac('luna_printer', 'luna', { gx: 2, gy: 0 })] })
    expect(supplyLevel(s, 'luna')).toBe(1)
    expect(supplyMult(s, 'luna')).toBe(1)
  })
  it('断供首 tick 降效 ×0.7', () => {
    const r = tick(starved(), 0.5)
    expect(supplyLevel(r.state, 'luna')).toBe(0.7)
    expect(supplyMult(r.state, 'luna')).toBe(0.7)
  })
  it('持续断供→停摆 ×0', () => {
    let s = starved()
    for (let i = 0; i < 6; i++) s = tick(s, 0.5).state
    expect(supplyLevel(s, 'luna')).toBe(0)
  })
  it('长期断供→工业耐久累积损毁（维修变必需）', () => {
    // 开局保护期（STRESS_DAMAGE_GRACE_DAYS = 28）内不损毁，从第 40 天起算
    let s = { ...starved(), day: 40 }
    for (let i = 0; i < 30; i++) s = tick(s, 0.5).state
    const printer = s.facilities.find((f) => f.defId === 'luna_printer')
    expect(printer?.damaged).toBe(true)
  })
  it('恢复供电→等级回绿', () => {
    let s = starved()
    s = tick(s, 0.5).state
    s = {
      ...s,
      phases: { luna: 0.2, earth: 0.3 },
      resources: { ...s.resources, power: 100, water: 50 },
      capacities: { ...s.capacities, power: 200 },
    }
    s = tick(s, 0.5).state
    expect(supplyLevel(s, 'luna')).toBe(1)
  })
})

describe('M1 环境·月尘', () => {
  it('月尘沉积缓降光伏效率（有下限）', () => {
    let s = mkState({ facilities: [fac('luna_solar'), fac('luna_habitat')] })
    for (let i = 0; i < 40; i++) s = tick(s, 0.5).state
    expect(s.dust).toBeGreaterThan(0)
    expect(s.dust).toBeLessThanOrEqual(1)
    // 光伏效率乘数随月尘单调递减且有下限（接入 solarSupply）
    expect(dustEff(mkState({ dust: 0 }))).toBe(1)
    expect(dustEff(mkState({ dust: 0.5 }))).toBeLessThan(1)
    expect(dustEff(mkState({ dust: 1 }))).toBe(DUST_EFF)
    expect(DUST_EFF).toBeGreaterThan(0.5)
    expect(DUST_PER_DAY).toBeGreaterThan(0)
  })
})

describe('M1 终局·坏结局', () => {
  it('方舟完成度=已完工方舟数/阈值', () => {
    const s = mkState({ facilities: [fac('earth_ark', 'earth')] })
    expect(arkCompletion(s)).toBeGreaterThan(0)
    expect(arkCompletion(mkState())).toBe(0)
  })
  it('停转窗口方舟未开工→坏结局；已开工/完工/沙盒均豁免', () => {
    const none = mkState({ mode: 'campaign', facilities: [] })
    expect(badEndingAtStop(none)).toBe(true)
    const started = mkState({ mode: 'campaign', facilities: [fac('earth_ark', 'earth', { phase: 0 })] })
    expect(arkCompletion(started)).toBe(0)
    expect(badEndingAtStop(started)).toBe(false)
    const ok = mkState({ mode: 'campaign', facilities: [fac('earth_ark', 'earth')] })
    expect(badEndingAtStop(ok)).toBe(false)
    const sandbox = mkState({ mode: 'sandbox', facilities: [] })
    expect(badEndingAtStop(sandbox)).toBe(false)
  })
})

describe('M1-C 人事·士气', () => {
  it('满士气=1（中性不碰基线），低士气降效有下限', () => {
    expect(moraleMult(mkState())).toBe(1)
    expect(moraleMult(mkState({ morale: 0 }))).toBe(0.8)
    expect(moraleMult(mkState({ morale: 50 }))).toBeGreaterThan(0.8)
    expect(moraleMult(mkState({ morale: 50 }))).toBeLessThan(1)
  })
  it('分支效果：加班+工位−士气 / 撤离−工位+士气 / 牺牲+₵', () => {
    expect(moraleBranchEffect('overtime').crew).toBeGreaterThan(0)
    expect(moraleBranchEffect('overtime').morale).toBeLessThan(0)
    expect(moraleBranchEffect('evacuate').crew).toBeLessThan(0)
    expect(moraleBranchEffect('evacuate').morale).toBeGreaterThan(0)
    expect(moraleBranchEffect('sacrifice').credits).toBeGreaterThan(0)
  })
  it('缺员 tick 士气缓降、满员恢复', () => {
    // 无居住舱→crew.supply=0 而 printer 需工位→缺员
    const under = mkState({ facilities: [fac('luna_solar'), fac('luna_printer', 'luna', { gx: 2, gy: 0 })] })
    const r = tick(under, 1)
    expect(r.state.morale ?? MORALE_MAX).toBeLessThan(MORALE_MAX)
    const full = mkState({ facilities: [fac('luna_solar'), fac('luna_habitat')] })
    const r2 = tick({ ...full, morale: 50 }, 1)
    expect(r2.state.morale ?? 0).toBeGreaterThan(50)
  })
  it('分支冷却：从未抉择=立即可选；冷却期内不可；满一个昼夜周期后可再抉择', () => {
    expect(moraleChoiceCooldownLeft({ day: 10 })).toBe(0)
    expect(canChooseMorale({ day: 10 })).toBe(true)
    // 旧档只有 moraleChoice 没有 moraleChoiceDay → 视为可重新抉择（不再是一次性）
    expect(canChooseMorale({ day: 10, moraleChoiceDay: undefined })).toBe(true)

    expect(moraleChoiceCooldownLeft({ moraleChoiceDay: 10, day: 20 })).toBe(
      MORALE_CHOICE_COOLDOWN_DAYS - 10,
    )
    expect(canChooseMorale({ moraleChoiceDay: 10, day: 20 })).toBe(false)
    expect(canChooseMorale({ moraleChoiceDay: 10, day: 10 + MORALE_CHOICE_COOLDOWN_DAYS })).toBe(true)
    expect(moraleChoiceCooldownLeft({ moraleChoiceDay: 10, day: 999 })).toBe(0)
  })
})

describe('M1 三级预警', () => {
  it('green/amber/red 分级', () => {
    expect(pressureLevel(mkState(), 'luna')).toBe('green')
    expect(pressureLevel(mkState({ stress: { luna: 1, earth: 0 } }), 'luna')).toBe('amber')
    expect(pressureLevel(mkState({ stress: { luna: 3, earth: 0 } }), 'luna')).toBe('red')
    expect(pressureLevel(mkState({ dust: 0.8 }), 'luna')).toBe('amber')
    expect(pressureLevel(mkState({ morale: 30 }), 'luna')).toBe('amber')
  })
})

describe('M1 存档迁移（旧档缺省=中性）', () => {
  it('v1 夹具无 M1 字段→中性乘数=1', async () => {
    const fixture = (await import('../../../tests/fixtures/save-v1.json', { with: { type: 'json' } })).default as Record<string, unknown>
    // 旧档不含 M1 字段：剥离运行时可能写入的 stress/dust/morale，模拟 v1 存档
    const { stress: _s, dust: _d, morale: _m, moraleChoice: _mc, ...old } = fixture
    const loaded = { ...mkState(), ...old } as ReturnType<typeof mkState>
    expect(supplyMult(loaded, 'luna')).toBe(1)
    expect(moraleMult(loaded)).toBe(1)
    expect(dustEff(loaded)).toBe(1)
  })
})