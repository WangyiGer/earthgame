import { describe, it, expect, beforeEach } from 'vitest'
import {
  LUNAR_G,
  LUNAR_G_UNITS,
  advanceCoast,
  coastAt,
  coastClock,
  resetCoast,
} from '../rocket/coast'
import { PITCH_MAX, riseSpeedAt } from '../rocket/pitchOver'
import { rocketLiftAt } from '../lunarLaunch'
import { COCKPIT_HOLD, UNIT_METERS } from '../rocket/cockpit'

/**
 * §BH（2026-12-20）座舱滑行段弹道。
 * 锁住：关机瞬间与动力段严丝合缝（位移 0、速度/高度 = 关机值的继续）、
 * 速度按月面重力线性衰减、高度导数 = 速度、12 s 末的读数（720 → 2.3 km / 143 → 123 m/s）、
 * 下程与俯仰程序同斜率、远点后回落且速度不为负、累积器的推进 / 冻结 / 复位口径。
 */

/** 本阶段验收用的 MECO 飞行秒（RocketSequence 在 lift=72 触发：ft≈10.508） */
const CUT = 10.5083

describe('coastAt · 与动力段的连续性', () => {
  it('cut = null 返回全零（未 MECO / 非飞行态）', () => {
    expect(coastAt(null, 3)).toEqual({ dt: 0, lift: 0, downrange: 0, altitude: 0, speed: 0 })
  })

  it('Δ = 0 时位移为 0，高度与速度正好等于关机瞬间（rocketLiftAt / riseSpeedAt）', () => {
    const c = coastAt(CUT, 0)
    expect(c.lift).toBe(0)
    expect(c.downrange).toBe(0)
    expect(c.altitude).toBeCloseTo(rocketLiftAt(CUT) * UNIT_METERS, 9)
    expect(c.speed).toBeCloseTo(riseSpeedAt(CUT) * UNIT_METERS, 9)
  })

  it('加速度恒为 −g：相邻采样差分 = LUNAR_G', () => {
    const h = 1e-3
    for (const d of [0, 2, 6, 11.9]) {
      const a = (coastAt(CUT, d + h).speed - coastAt(CUT, d).speed) / h
      expect(a).toBeCloseTo(-LUNAR_G, 3)
    }
  })

  it('高度导数 = 速度（ALT 与 VEL 同源，不会出现"读数涨、速度不动"）', () => {
    const h = 1e-4
    for (const d of [0, 1.5, 5, 9, 12]) {
      const dAlt = (coastAt(CUT, d + h).altitude - coastAt(CUT, d).altitude) / h
      expect(dAlt).toBeCloseTo(coastAt(CUT, d).speed, 3)
    }
  })

  it('下程位移与俯仰程序同斜率：downrange = sin(PITCH_MAX) · lift', () => {
    for (const d of [0.5, 4, 12]) {
      const c = coastAt(CUT, d)
      expect(c.downrange).toBeCloseTo(Math.sin(PITCH_MAX) * c.lift, 12)
    }
  })
})

describe('coastAt · 12 s 滑行段读数', () => {
  it('Δ = 12 s（COCKPIT_HOLD）：720 m → 约 2.31 km，143 → 123 m/s', () => {
    const c0 = coastAt(CUT, 0)
    const c1 = coastAt(CUT, COCKPIT_HOLD)
    expect(c0.altitude).toBeGreaterThan(715)
    expect(c0.altitude).toBeLessThan(725)
    expect(c1.altitude).toBeGreaterThan(2290)
    expect(c1.altitude).toBeLessThan(2340)
    expect(Math.round(c0.speed)).toBe(143)
    expect(Math.round(c1.speed)).toBe(123)
    // 位移增量约 1.6 km（159 单位），下程约 122 单位
    expect(c1.lift - c0.lift).toBeGreaterThan(155)
    expect(c1.lift - c0.lift).toBeLessThan(163)
    expect(c1.downrange).toBeGreaterThan(120)
    expect(c1.downrange).toBeLessThan(125)
  })

  it('速度单调递减（12 s 内仍 > 0，不会掉成负数）', () => {
    let prev = Infinity
    for (let d = 0; d <= COCKPIT_HOLD + 0.001; d += 0.25) {
      const s = coastAt(CUT, d).speed
      expect(s).toBeGreaterThan(0)
      expect(s).toBeLessThan(prev)
      prev = s
    }
  })

  it('远点：速度归零、高度达到最大后回落；速度夹到 0 不为负', () => {
    const apex = riseSpeedAt(CUT) / LUNAR_G_UNITS
    const a = coastAt(CUT, apex)
    expect(a.speed).toBe(0)
    expect(coastAt(CUT, apex + 5).speed).toBe(0)
    expect(coastAt(CUT, apex + 5).altitude).toBeLessThan(a.altitude)
    expect(coastAt(CUT, apex).lift).toBeGreaterThan(600)
  })

  it('非法 dt（负 / NaN / ±Infinity）按 0 处理', () => {
    for (const bad of [-3, Number.NaN, -Infinity, Infinity]) {
      expect(coastAt(CUT, bad)).toEqual(coastAt(CUT, 0))
    }
  })
})

describe('coastClock · 推进 / 冻结 / 复位', () => {
  beforeEach(() => resetCoast())

  it('只按传入 dt 累积；cut 变了从 0 重计；负 dt 不倒退', () => {
    advanceCoast(10.5, 0.1)
    advanceCoast(10.5, 0.2)
    expect(coastClock.cut).toBe(10.5)
    expect(coastClock.t).toBeCloseTo(0.3, 12)
    advanceCoast(10.5, -1)
    expect(coastClock.t).toBeCloseTo(0.3, 12)
    advanceCoast(11.2, 0.05)
    expect(coastClock.cut).toBe(11.2)
    expect(coastClock.t).toBeCloseTo(0.05, 12)
  })

  it('cut = null 直接复位（未 MECO / 新发射清空）', () => {
    advanceCoast(10.5, 2)
    advanceCoast(null, 0.016)
    expect(coastClock).toEqual({ cut: null, t: 0 })
    expect(resetCoast).toBeTypeOf('function')
  })
})