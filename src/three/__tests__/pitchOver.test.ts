import { describe, it, expect } from 'vitest'
import * as THREE from 'three'
import {
  DOWNRANGE_AT_PITCH_END,
  PITCH_AXIS,
  PITCH_DIR,
  PITCH_END,
  PITCH_MAX,
  PITCH_START,
  downrangeAt,
  pitchAt,
  riseSpeedAt,
} from '../rocket/pitchOver'
import { rocketLiftAt } from '../lunarLaunch'
import { SEP_CLEAR, SEP_FIRE, SEP_IGNITE, SEP_PREP } from '../rocket/separation'

const DEG = 180 / Math.PI

/**
 * §BD（2026-12-20）升空段俯仰程序（重力转弯）。
 * 锁住：时间边界、smoothstep 单调、关键时间点的俯仰角与下程位移、
 * 旋转轴确实把 +Y 倒向 PITCH_DIR、PITCH_END 之后解析外推与积分表连续、
 * 竖直速度 = d(rocketLiftAt)/dt（位移积分与高度曲线同口径）。
 */
describe('pitchOver · pitchAt', () => {
  it('边界：起点前为 0，到位后恒为 PITCH_MAX，非数输入安全返回 0', () => {
    expect(pitchAt(0)).toBe(0)
    expect(pitchAt(PITCH_START)).toBe(0)
    expect(pitchAt(-3)).toBe(0)
    expect(pitchAt(Number.NaN)).toBe(0)
    expect(pitchAt(PITCH_END)).toBe(PITCH_MAX)
    expect(pitchAt(PITCH_END + 50)).toBe(PITCH_MAX)
  })

  it('单调不减且不超过 PITCH_MAX（0–12s 细采样）', () => {
    let prev = -1
    for (let t = 0; t <= 12; t += 0.01) {
      const p = pitchAt(t)
      expect(p).toBeGreaterThanOrEqual(prev - 1e-12)
      expect(p).toBeLessThanOrEqual(PITCH_MAX + 1e-12)
      prev = p
    }
  })

  it('起收都是缓入缓出：起止附近一阶增量趋近 0', () => {
    const h = 0.02
    const startDelta = pitchAt(PITCH_START + h) - pitchAt(PITCH_START)
    const endDelta = pitchAt(PITCH_END) - pitchAt(PITCH_END - h)
    const midDelta = pitchAt((PITCH_START + PITCH_END) / 2 + h) - pitchAt((PITCH_START + PITCH_END) / 2)
    expect(startDelta).toBeLessThan(midDelta * 0.1)
    expect(endDelta).toBeLessThan(midDelta * 0.1)
    // 中点是 smoothstep 拐点：正好一半
    expect(pitchAt((PITCH_START + PITCH_END) / 2)).toBeCloseTo(PITCH_MAX / 2, 10)
  })

  it('关键时间点（与 separation.ts 同一时间轴）', () => {
    // 宽景段结束（切侧位机位）时已经开始倾倒，但还读得出"上升中"：15°–21°
    expect(pitchAt(SEP_PREP) * DEG).toBeGreaterThan(15)
    expect(pitchAt(SEP_PREP) * DEG).toBeLessThan(21)
    // MECO 时已明显倾斜：40°–45°
    expect(pitchAt(SEP_FIRE) * DEG).toBeGreaterThan(40)
    expect(pitchAt(SEP_FIRE) * DEG).toBeLessThan(45)
    // 二级点火到分离清空之间到达 PITCH_MAX
    expect(pitchAt(SEP_IGNITE)).toBeLessThan(PITCH_MAX)
    expect(pitchAt(SEP_CLEAR)).toBe(PITCH_MAX)
    // 最大俯仰角 50°
    expect(PITCH_MAX * DEG).toBeCloseTo(50, 9)
  })
})

describe('pitchOver · 方向与旋转轴', () => {
  it('PITCH_DIR 是单位向量', () => {
    expect(Math.hypot(PITCH_DIR[0], PITCH_DIR[1])).toBeCloseTo(1, 12)
  })

  it('绕 PITCH_AXIS 转 pitchAt(t) 把 +Y 倒向 PITCH_DIR（Rodrigues 数值验证）', () => {
    const axis = new THREE.Vector3(PITCH_AXIS[0], PITCH_AXIS[1], PITCH_AXIS[2]).normalize()
    const nose = new THREE.Vector3(0, 1, 0)
    for (const t of [2.5, 3.8, 5.8, 7.2, 10]) {
      const theta = pitchAt(t)
      nose.set(0, 1, 0).applyAxisAngle(axis, theta)
      // 水平分量沿 PITCH_DIR、大小 sinθ；竖直分量 cosθ
      expect(nose.x).toBeCloseTo(PITCH_DIR[0] * Math.sin(theta), 10)
      expect(nose.z).toBeCloseTo(PITCH_DIR[1] * Math.sin(theta), 10)
      expect(nose.y).toBeCloseTo(Math.cos(theta), 10)
    }
  })

  it('纯俯仰轴：水平且与 PITCH_DIR 垂直（座舱无滚转 → 月平线保持水平）', () => {
    expect(PITCH_AXIS[1]).toBe(0)
    expect(PITCH_AXIS[0] * PITCH_DIR[0] + PITCH_AXIS[2] * PITCH_DIR[1]).toBeCloseTo(0, 12)
    // 本阶段航向 −Z → 绕世界 −X 轴
    expect(PITCH_AXIS[0]).toBeCloseTo(-1, 12)
    expect(PITCH_AXIS[2]).toBeCloseTo(0, 12)
  })
})

describe('pitchOver · downrangeAt', () => {
  it('竖直速度与 rocketLiftAt 的数值导数一致', () => {
    const h = 1e-4
    for (const t of [1.3, 2.0, 4.5, 7.2, 10.5]) {
      const num = (rocketLiftAt(t + h) - rocketLiftAt(t - h)) / (2 * h)
      expect(riseSpeedAt(t)).toBeCloseTo(num, 5)
    }
    expect(riseSpeedAt(0)).toBe(0)
    expect(riseSpeedAt(1.25)).toBeCloseTo(1.3, 12)
  })

  it('起点前恒为 0；离地前（低头角也为 0）无水平位移', () => {
    expect(downrangeAt(0)).toBe(0)
    expect(downrangeAt(PITCH_START)).toBe(0)
    expect(downrangeAt(Number.NaN)).toBe(0)
    expect(downrangeAt(1.24)).toBe(0)
  })

  it('单调递增，且宽景段内位移很小（只读作"倾斜"不读作"瞬移"）', () => {
    let prev = -1
    for (let t = 0; t <= 12; t += 0.01) {
      const d = downrangeAt(t)
      expect(d).toBeGreaterThanOrEqual(prev - 1e-12)
      expect(d).toBeLessThanOrEqual(Math.max(0, rocketLiftAt(t)) + 1e-9)
      prev = d
    }
    expect(downrangeAt(SEP_PREP)).toBeGreaterThan(0.5)
    expect(downrangeAt(SEP_PREP)).toBeLessThan(1.6)
  })

  it('关键量级：MECO ≈ 7.5、进舱（lift≈72 → t≈10.5）≈ 46.6 单位', () => {
    expect(downrangeAt(SEP_FIRE)).toBeCloseTo(7.56, 1)
    expect(downrangeAt(10.5)).toBeCloseTo(46.66, 1)
    // 水平位移 / 高度 ≈ tan(有效平均倾角)，落在 25°–45° 的合理航线角
    const slope = downrangeAt(10.5) / rocketLiftAt(10.5)
    const routeDeg = Math.atan(slope) * DEG
    expect(routeDeg).toBeGreaterThan(25)
    expect(routeDeg).toBeLessThan(45)
  })

  it('PITCH_END 处积分表与解析外推连续（无跳变）', () => {
    const eps = 1e-6
    const left = downrangeAt(PITCH_END - eps)
    const right = downrangeAt(PITCH_END + eps)
    expect(right - left).toBeLessThan(1e-3)
    expect(downrangeAt(PITCH_END)).toBeCloseTo(DOWNRANGE_AT_PITCH_END, 9)
    // PITCH_END 之后：每升高 Δh，水平位移增量 = Δh·sin(PITCH_MAX)
    const a = downrangeAt(PITCH_END + 1.3)
    const b = downrangeAt(PITCH_END + 2.1)
    const dh = rocketLiftAt(PITCH_END + 2.1) - rocketLiftAt(PITCH_END + 1.3)
    expect(b - a).toBeCloseTo(dh * Math.sin(PITCH_MAX), 9)
  })

  it('冻结口径：以 cut 封顶取 t 时俯仰与下程位移都不再变化', () => {
    const cut = 10.5
    const clamped = (t: number) => Math.min(t, cut)
    expect(pitchAt(clamped(12))).toBe(pitchAt(cut))
    expect(downrangeAt(clamped(12))).toBe(downrangeAt(cut))
  })
})