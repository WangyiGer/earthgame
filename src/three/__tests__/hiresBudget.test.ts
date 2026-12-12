import { describe, it, expect } from 'vitest'
import {
  planHiresBudget,
  HIRES_HIGH_TRIS,
  type HiresBudgetCandidate,
  type HiresBudgetConfig,
} from '../hiresBudget'

const unlimited: HiresBudgetConfig = { maxActiveHigh: 0, triBudgetHigh: 0 }

function cand(uid: string, distance: number, opts: Partial<HiresBudgetCandidate> = {}): HiresBudgetCandidate {
  return {
    uid,
    defId: `def-${uid}`,
    distance,
    highTris: 1_000_000,
    wantsHigh: true,
    currentlyHigh: false,
    ...opts,
  }
}

describe('hiresBudget 全局高模预算裁决', () => {
  it('空候选：无高模、无升降级', () => {
    const v = planHiresBudget([], unlimited)
    expect(v.activeHigh).toEqual([])
    expect(v.promote).toEqual([])
    expect(v.demote).toEqual([])
    expect(v.activeHighCount).toBe(0)
    expect(v.activeHighTris).toBe(0)
    expect(v.reasons).toEqual({})
  })

  it('超数量上限：只留最近的 N 座，最远者 count-cap 降级', () => {
    const list = [cand('a', 10), cand('b', 20), cand('c', 30), cand('d', 40)]
    const v = planHiresBudget(list, { maxActiveHigh: 2, triBudgetHigh: 0 })
    expect(v.activeHigh).toEqual(['a', 'b'])
    expect(v.activeHighCount).toBe(2)
    expect(v.reasons.c).toBe('count-cap')
    expect(v.reasons.d).toBe('count-cap')
    expect(v.demote).toEqual([])
  })

  it('超面预算：按距离依次占用，装不下面的队尾 tri-budget', () => {
    const list = [cand('a', 10), cand('b', 20), cand('c', 30)]
    const v = planHiresBudget(list, { maxActiveHigh: 0, triBudgetHigh: 1_500_000 })
    // 最近一座无条件放行（1M）；第二座 1M 合计 2M 超 1.5M → 拒；第三座同样拒
    expect(v.activeHigh).toEqual(['a'])
    expect(v.activeHighTris).toBe(1_000_000)
    expect(v.reasons.b).toBe('tri-budget')
    expect(v.reasons.c).toBe('tri-budget')
  })

  it('距离优先：更近的新候选挤掉更远的在高模座', () => {
    const list = [
      cand('far', 50, { currentlyHigh: true }),
      cand('near', 5, { currentlyHigh: true }),
      cand('mid', 25),
    ]
    const v = planHiresBudget(list, { maxActiveHigh: 2, triBudgetHigh: 0 })
    expect(v.activeHigh).toEqual(['near', 'mid'])
    expect(v.demote).toEqual(['far'])
    expect(v.reasons.far).toBe('count-cap')
  })

  it('迟滞边界不抖动：同输入重复裁决，第二次无升降级', () => {
    const first = [cand('a', 10), cand('b', 20), cand('c', 30)]
    const v1 = planHiresBudget(first, { maxActiveHigh: 2, triBudgetHigh: 0 })
    expect(v1.activeHigh).toEqual(['a', 'b'])

    // 以第一次裁决后的在高模状态作为 currentlyHigh，再裁一次
    const second = first.map((x) => ({ ...x, currentlyHigh: v1.activeHigh.includes(x.uid) }))
    const v2 = planHiresBudget(second, { maxActiveHigh: 2, triBudgetHigh: 0 })
    expect(v2.activeHigh).toEqual(v1.activeHigh)
    expect(v2.promote).toEqual([])
    expect(v2.demote).toEqual([])
  })

  it('释放后补位：一座退出迟滞带，下一座按距离补进预算', () => {
    // 第一轮：a/b 占满 2 座
    const round1 = [cand('a', 10), cand('b', 20), cand('c', 30)]
    const v1 = planHiresBudget(round1, { maxActiveHigh: 2, triBudgetHigh: 0 })
    expect(v1.activeHigh).toEqual(['a', 'b'])

    // 第二轮：a 走远退出迟滞带，c 补位
    const round2 = [
      cand('a', 60, { wantsHigh: false, currentlyHigh: true }),
      cand('b', 20, { currentlyHigh: true }),
      cand('c', 30),
    ]
    const v2 = planHiresBudget(round2, { maxActiveHigh: 2, triBudgetHigh: 0 })
    expect(v2.activeHigh).toEqual(['b', 'c'])
    expect(v2.promote).toEqual(['c'])
    expect(v2.demote).toEqual(['a'])
    expect(v2.reasons.a).toBe('out-of-range')
  })

  it('预算为 0（哨兵=不限）：全部想升高的候选放行', () => {
    const list = [cand('a', 10), cand('b', 20), cand('c', 30)]
    const v = planHiresBudget(list, unlimited)
    expect(v.activeHigh).toEqual(['a', 'b', 'c'])
    expect(v.activeHighCount).toBe(3)
    expect(v.reasons).toEqual({})
  })

  it('预算极大：全部放行且面数合计正确', () => {
    const list = [
      cand('a', 10, { highTris: 1_490_168 }),
      cand('b', 20, { highTris: 492_884 }),
      cand('c', 30, { highTris: 1_976_816 }),
    ]
    const v = planHiresBudget(list, { maxActiveHigh: 999, triBudgetHigh: 99_000_000 })
    expect(v.activeHighCount).toBe(3)
    expect(v.activeHighTris).toBe(1_490_168 + 492_884 + 1_976_816)
  })

  it('最近一座即使单体超面预算也不被拒', () => {
    const list = [cand('a', 10, { highTris: 2_500_000 }), cand('b', 20)]
    const v = planHiresBudget(list, { maxActiveHigh: 0, triBudgetHigh: 1_000_000 })
    expect(v.activeHigh).toEqual(['a'])
    expect(v.reasons.b).toBe('tri-budget')
  })

  it('同距离用 uid 字典序兜底，排序稳定', () => {
    const list = [cand('b', 15), cand('a', 15), cand('c', 15)]
    const v = planHiresBudget(list, { maxActiveHigh: 2, triBudgetHigh: 0 })
    expect(v.activeHigh).toEqual(['a', 'b'])
    const again = planHiresBudget(list, { maxActiveHigh: 2, triBudgetHigh: 0 })
    expect(again.activeHigh).toEqual(v.activeHigh)
  })

  it('视角权重：同距离时权重大者优先', () => {
    const list = [cand('low', 15, { viewWeight: 1 }), cand('high', 15, { viewWeight: 3 })]
    const v = planHiresBudget(list, { maxActiveHigh: 1, triBudgetHigh: 0 })
    expect(v.activeHigh).toEqual(['high'])
  })

  it('退出迟滞带的在高模座判 out-of-range 并进入 demote', () => {
    const list = [cand('gone', 50, { wantsHigh: false, currentlyHigh: true })]
    const v = planHiresBudget(list, unlimited)
    expect(v.activeHigh).toEqual([])
    expect(v.demote).toEqual(['gone'])
    expect(v.reasons.gone).toBe('out-of-range')
  })

  it('七座面数表与绑定登记一致（回归守卫）', () => {
    expect(HIRES_HIGH_TRIS.luna_shield).toBe(1_499_456)
    expect(HIRES_HIGH_TRIS.luna_superconductor).toBe(1_988_503)
    expect(Object.keys(HIRES_HIGH_TRIS)).toHaveLength(7)
  })
})
