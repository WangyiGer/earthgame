import { describe, it, expect } from 'vitest'
import { FLIGHT_HAZE_BLUR_MAX, flightHazeAt } from '../rocket/flightHaze'

/**
 * §BQ（2026-12-20）升空远景渐隐参数（从旧 LaunchHaze CSS 公式原样迁移）。
 * 锁住：起变门槛（blur 从 lift 6 起、veil 从 lift 4 起）、满档值（5.5 px / 1）、
 * 单调不回退、非法输入按 0 处理。
 */
describe('flightHazeAt · 与旧 LaunchHaze CSS 同口径', () => {
  it('起变门槛以下为 0：lift ≤ 4 → {0,0}；lift 6 → blur 0、veil = 2/60', () => {
    expect(flightHazeAt(0)).toEqual({ blur: 0, veil: 0 })
    expect(flightHazeAt(4)).toEqual({ blur: 0, veil: 0 })
    expect(flightHazeAt(6).blur).toBe(0)
    expect(flightHazeAt(6).veil).toBeCloseTo(2 / 60, 12)
  })

  it('两处 BQ 长帧时点（lift 6.7 / 10.2）的取值不变', () => {
    const a = flightHazeAt(6.7)
    expect(a.blur).toBeCloseTo(0.7 / 60 * FLIGHT_HAZE_BLUR_MAX, 12)
    expect(a.veil).toBeCloseTo(2.7 / 60, 12)
    const b = flightHazeAt(10.2)
    expect(b.blur).toBeCloseTo(4.2 / 60 * FLIGHT_HAZE_BLUR_MAX, 12)
    expect(b.veil).toBeCloseTo(6.2 / 60, 12)
  })

  it('满档：lift 66 → blur 5.5、veil 1；更高高度/超大值保持钳制', () => {
    expect(flightHazeAt(66)).toEqual({ blur: FLIGHT_HAZE_BLUR_MAX, veil: 1 })
    expect(flightHazeAt(72)).toEqual({ blur: FLIGHT_HAZE_BLUR_MAX, veil: 1 })
    expect(flightHazeAt(1e6)).toEqual({ blur: FLIGHT_HAZE_BLUR_MAX, veil: 1 })
  })

  it('线性段斜率：blur 每单位 lift 增 5.5/60，veil 每单位 lift 增 1/60', () => {
    const a = flightHazeAt(20)
    const b = flightHazeAt(30)
    expect(b.blur - a.blur).toBeCloseTo(10 * (FLIGHT_HAZE_BLUR_MAX / 60), 12)
    expect(b.veil - a.veil).toBeCloseTo(10 / 60, 12)
  })

  it('0..80 全程单调不回退', () => {
    let prev = flightHazeAt(0)
    for (let l = 0.5; l <= 80; l += 0.5) {
      const cur = flightHazeAt(l)
      expect(cur.blur).toBeGreaterThanOrEqual(prev.blur)
      expect(cur.veil).toBeGreaterThanOrEqual(prev.veil)
      prev = cur
    }
  })

  it('非法输入（负数 / NaN / ±Infinity）按 0 处理', () => {
    for (const bad of [-3, Number.NaN, -Infinity, Infinity]) {
      expect(flightHazeAt(bad)).toEqual({ blur: 0, veil: 0 })
    }
  })
})