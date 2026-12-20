import { describe, it, expect } from 'vitest'
import { APPROACH_START, DOCK_RANGE } from '../rocket/approach'
import {
  ALIGN_PITCH_START,
  ALIGN_YAW_START,
  HUNT_FADE,
  HUNT_PITCH,
  HUNT_YAW,
  approachAlign,
  makeApproachAlign,
} from '../rocket/approachAlign'

/**
 * §BG（2026-12-20）交会接近段「对准机动」角偏移。
 * 锁住：窗口内严格对正（对接段起拍构图不变）、起始偏角 = 设定值、
 * 主偏移随距离单调收拢、上界（不把站体甩出舷窗）、末段极限环确有漂移且平滑收敛、
 * 输出容器可复用、非法输入安全。
 */
describe('approachAlign · 边界与单调', () => {
  it('range ≤ DOCK_RANGE 严格归零（含 -0 检查）：对接窗口起站体正中对正', () => {
    for (const r of [100, 80, 20, 0, -5]) {
      for (const t of [0, 0.7, 2.5, 9.1]) {
        const a = approachAlign(r, t)
        expect(a).toEqual({ yaw: 0, pitch: 0, yawMain: 0, pitchMain: 0 })
        expect(Object.is(a.yaw, 0) && Object.is(a.pitch, 0)).toBe(true)
      }
    }
  })

  it('起始（12 km）主偏移 = 设定起始角；超过起始距离夹住不再增大', () => {
    const a = approachAlign(APPROACH_START, 0)
    expect(a.yawMain).toBeCloseTo(ALIGN_YAW_START, 12)
    expect(a.pitchMain).toBeCloseTo(ALIGN_PITCH_START, 12)
    expect(approachAlign(APPROACH_START * 3, 1.3)).toEqual(approachAlign(APPROACH_START, 1.3))
  })

  it('主偏移随距离收拢单调递减，且在 500 m 内已 < 1°', () => {
    let prev = Infinity
    for (let r = APPROACH_START; r >= DOCK_RANGE; r -= 50) {
      const a = approachAlign(r, 0)
      const main = Math.hypot(a.yawMain, a.pitchMain)
      expect(main).toBeLessThanOrEqual(prev + 1e-12)
      prev = main
    }
    expect(prev).toBe(0)
    const near = approachAlign(500, 0)
    expect(near.yawMain).toBeLessThan((1 * Math.PI) / 180)
    expect(approachAlign(6000, 0).yawMain).toBeGreaterThan(approachAlign(1500, 0).yawMain + 0.02)
  })

  it('窗口边沿平滑收敛：range 刚过 100 m 时角偏移已可忽略（< 0.004 rad ≈ 0.23°）', () => {
    for (let r = DOCK_RANGE; r <= 180; r += 4) {
      for (const t of [0.4, 1.9, 4.6, 8.8]) {
        const a = approachAlign(r, t)
        expect(Math.abs(a.yaw)).toBeLessThan(0.004)
        expect(Math.abs(a.pitch)).toBeLessThan(0.004)
      }
    }
  })

  it('非数输入安全：NaN range → 归零；NaN t → 有限值', () => {
    expect(approachAlign(Number.NaN, 3)).toEqual({ yaw: 0, pitch: 0, yawMain: 0, pitchMain: 0 })
    const badT = approachAlign(3000, Number.NaN)
    expect(Number.isFinite(badT.yaw) && Number.isFinite(badT.pitch)).toBe(true)
  })
})

describe('approachAlign · 极限环与上界', () => {
  it('全段细采样不超上界：|yaw| ≤ 起始 yaw + HUNT_YAW，|pitch| ≤ 起始 pitch + HUNT_PITCH', () => {
    for (let r = DOCK_RANGE; r <= APPROACH_START * 1.2; r += 120) {
      for (let t = 0; t <= 15; t += 0.1) {
        const a = approachAlign(r, t)
        expect(Math.abs(a.yaw)).toBeLessThanOrEqual(ALIGN_YAW_START + HUNT_YAW + 1e-12)
        expect(Math.abs(a.pitch)).toBeLessThanOrEqual(ALIGN_PITCH_START + HUNT_PITCH + 1e-12)
      }
    }
  })

  it('末段（range=320 m，已进入 HUNT_FADE 内）两轴仍各有可读漂移，且周期不同不共相', () => {
    let yMin = Infinity
    let yMax = -Infinity
    let pMin = Infinity
    let pMax = -Infinity
    for (let t = 0; t <= 12; t += 0.02) {
      const a = approachAlign(320, t)
      yMin = Math.min(yMin, a.yaw)
      yMax = Math.max(yMax, a.yaw)
      pMin = Math.min(pMin, a.pitch)
      pMax = Math.max(pMax, a.pitch)
    }
    // range=320 → env = smoothstep(220/420)≈0.54：yaw 满幅 0.8°×0.54≈0.43° → 峰峰 > 0.014 rad
    expect(yMax - yMin).toBeGreaterThan(0.014)
    expect(pMax - pMin).toBeGreaterThan(0.006)
    // 主偏移此时已 < 1°：末段读作「准星附近的小幅漂移」而不是大甩镜
    expect(approachAlign(320, 2).yawMain).toBeLessThan((1 * Math.PI) / 180)
  })

  it('满幅区（range ≥ DOCK_RANGE + HUNT_FADE）抖动幅值达到设计值', () => {
    let yMax = -Infinity
    for (let t = 0; t <= 31; t += 0.05) {
      const a = approachAlign(DOCK_RANGE + HUNT_FADE, t)
      yMax = Math.max(yMax, a.yaw - a.yawMain)
    }
    expect(yMax).toBeGreaterThan(HUNT_YAW * 0.97)
    expect(yMax).toBeLessThanOrEqual(HUNT_YAW + 1e-9)
  })

  it('输出容器可复用：传入 out 返回同一对象且值正确；缺省每次新建', () => {
    const out = makeApproachAlign()
    const res = approachAlign(4200, 2.2, out)
    expect(res).toBe(out)
    expect(res).toEqual(approachAlign(4200, 2.2))
    expect(approachAlign(4200, 2.2)).not.toBe(approachAlign(4200, 2.2))
  })

  it('常量自洽：起始角在 (0,15°) 内、抖动幅值小于主偏移、淡出跨度为正', () => {
    const deg = (r: number) => (r * 180) / Math.PI
    expect(deg(ALIGN_YAW_START)).toBeGreaterThan(0)
    expect(deg(ALIGN_YAW_START)).toBeLessThan(15)
    expect(deg(ALIGN_PITCH_START)).toBeGreaterThan(0)
    expect(deg(ALIGN_PITCH_START)).toBeLessThan(15)
    expect(HUNT_YAW).toBeLessThan(ALIGN_YAW_START * 0.2)
    expect(HUNT_PITCH).toBeLessThan(ALIGN_PITCH_START * 0.2)
    expect(HUNT_FADE).toBeGreaterThan(0)
    expect(DOCK_RANGE).toBe(100)
    expect(APPROACH_START).toBe(12000)
  })
})