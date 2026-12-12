import { describe, it, expect } from 'vitest'
import { RADIO_LINES, linesForChapter, pressureLine, echoLine } from '../radio'
import { CHAPTER_PLANS } from '../objectives'

describe('M5 叙事密度', () => {
  it('台词总数≥60', () => {
    expect(RADIO_LINES.length).toBeGreaterThanOrEqual(60)
  })
  it('每章(1-10)每角色≥2句', () => {
    const speakers = ['林晚', '陈屿', '苏茉']
    for (let ch = 1; ch <= 10; ch++) {
      const lines = linesForChapter(ch)
      for (const sp of speakers) {
        expect(lines.filter((l) => l.speaker === sp).length).toBeGreaterThanOrEqual(2)
      }
    }
  })
  it('章节计划覆盖1-10', () => {
    for (let ch = 1; ch <= 10; ch++) {
      expect(CHAPTER_PLANS.some((p) => p.id === ch)).toBe(true)
    }
  })
  it('压力第二拍三角色反应', () => {
    expect(pressureLine('starve')?.speaker).toBe('陈屿')
    expect(pressureLine('damage')?.speaker).toBe('陈屿')
    expect(pressureLine('bad')?.speaker).toBe('苏茉')
  })
  it('回响第二拍按选择轮换', () => {
    const a = echoLine('save-city', 0)
    const b = echoLine('save-city', 1)
    expect(a?.id).not.toBe(b?.id)
    expect(echoLine('save-engines', 0)?.id.startsWith('e-eng')).toBe(true)
  })
})