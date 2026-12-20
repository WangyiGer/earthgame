import { describe, expect, it } from 'vitest'
import { APPROACH_START, approach, resetApproach, startApproach, stepApproach } from '../rocket/approach'

describe('§BK resetApproach（新一趟飞行交会状态机复位）', () => {
  it('复位后回到 idle：距离归 12 km，stepApproach 不再推进（交会冻结）', () => {
    startApproach() // ENABLE_TRANSFER=false → 直接 closing
    expect(approach.mode).not.toBe('idle')
    stepApproach(0.1)
    expect(approach.range).toBeLessThan(APPROACH_START)
    resetApproach()
    expect(approach.mode).toBe('idle')
    expect(approach.range).toBe(APPROACH_START)
    const r = approach.range
    stepApproach(0.5)
    expect(approach.range).toBe(r)
  })

  it('模拟上一趟对接完成（docked）后复位：不会把旧状态带进下一趟座舱段', () => {
    startApproach()
    approach.mode = 'docked'
    approach.range = 20
    approach.progress = 1
    resetApproach()
    expect(approach.mode).toBe('idle')
    expect(approach.range).toBe(APPROACH_START)
    expect(approach.progress).toBe(0)
  })
})