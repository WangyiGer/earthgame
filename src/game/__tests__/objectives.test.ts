import { describe, it, expect } from 'vitest'
import { CHAPTER_PLANS, PLAN_MAP, completeCount, stepValue, stepSatisfied, missionView, newlySatisfiedSteps, chapterComplete, effectiveChapter } from '../objectives'
import { CRISIS_CHOICE, choiceThrustMult, choiceCrewMult, choiceRadio } from '../choices'
import { RADIO_LINES, pickRadioLine } from '../radio'
import { mkState, fac } from './helpers'

describe('objectives', () => {
  it('章节计划齐全(1-10)', () => {
    expect(CHAPTER_PLANS.length).toBeGreaterThanOrEqual(7)
    expect(PLAN_MAP[1].steps.length).toBeGreaterThan(0)
  })
  it('completeCount/stepValue/stepSatisfied', () => {
    const s = mkState({ facilities: [fac('luna_battery'), fac('luna_battery')] })
    expect(completeCount(s, 'luna_battery')).toBe(2)
    const step = PLAN_MAP[1].steps[0]
    expect(stepValue(s, step)).toBe(2)
    expect(stepSatisfied(s, step)).toBe(true)
  })
  it('CH.1 蓄电池目标 ×2：只建 1 块不算完成（1 块撑不过 14 天月夜）', () => {
    const step = PLAN_MAP[1].steps[0]
    expect(step.defId).toBe('luna_battery')
    expect(step.target).toBe(2)
    expect(stepSatisfied(mkState({ facilities: [fac('luna_battery')] }), step)).toBe(false)
  })
  it('CH.3 引导顺序：地下城（工位）→ 机组（电力）→ 冶炼带 → 组件工厂 → 发动机', () => {
    expect(PLAN_MAP[3].steps.map((s) => s.defId)).toEqual([
      'earth_underground',
      'earth_reactor',
      'earth_smelter',
      'earth_factory',
      'earth_engine',
      undefined, // 总推力检查点
    ])
    // 步骤 id 不重复（missions.done 以 id 记账）
    const ids = CHAPTER_PLANS.flatMap((p) => p.steps.map((s) => s.id))
    expect(new Set(ids).size).toBe(ids.length)
  })
  it('missionView/newlySatisfied/chapterComplete', () => {
    const s = mkState({ facilities: [fac('luna_battery')] })
    const mv = missionView(s)
    expect(mv.total).toBe(PLAN_MAP[1].steps.length)
    expect(newlySatisfiedSteps(s).length).toBeGreaterThan(0)
    expect(chapterComplete(s)).toBe(false)
  })
  it('effectiveChapter 沙盒=7+', () => {
    expect(effectiveChapter(mkState({ mode: 'sandbox' }))).toBeGreaterThanOrEqual(7)
    expect(effectiveChapter(mkState({ mode: 'campaign', chapter: 3 }))).toBe(3)
  })
})

describe('choices', () => {
  it('两选项+牺牲文案', () => {
    expect(CRISIS_CHOICE.options.length).toBe(2)
    expect(CRISIS_CHOICE.options.every((o) => o.sacrifice.length > 0)).toBe(true)
  })
  it('乘数', () => {
    expect(choiceThrustMult('save-city')).toBe(0.75)
    expect(choiceThrustMult('save-engines')).toBe(1.15)
    expect(choiceCrewMult('save-city')).toBe(1.15)
    expect(choiceCrewMult('save-engines')).toBe(0.9)
    expect(choiceThrustMult(null)).toBe(1)
    expect(choiceCrewMult(undefined)).toBe(1)
  })
  it('choiceRadio 两分支', () => {
    expect(choiceRadio('save-city').speaker).toBe('陈屿')
    expect(choiceRadio('save-engines').speaker).toBe('林晚')
  })
})

describe('radio', () => {
  it('台词库≥6+角色≥3', () => {
    expect(RADIO_LINES.length).toBeGreaterThanOrEqual(6)
    expect(new Set(RADIO_LINES.map((l) => l.speaker)).size).toBeGreaterThanOrEqual(3)
  })
  it('pickRadioLine 章节/里程碑', () => {
    expect(pickRadioLine({ chapter: 1, milestones: {} })?.speaker).toBe('林晚')
    expect(pickRadioLine({ chapter: 3, milestones: { firstIgnition: true } })?.trigger).toBe('firstIgnition')
    expect(pickRadioLine({ chapter: 8, milestones: { departed: true } })?.trigger).toBe('departure')
    expect(pickRadioLine({ chapter: 5, milestones: {} })?.speaker).toBe('苏茉')
  })
})