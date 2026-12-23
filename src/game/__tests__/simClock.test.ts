import { describe, expect, it } from 'vitest'
import { SIM_BASE_STEP_REAL_MS, SIM_MAX_CATCHUP_STEPS, stepSimClock } from '../simClock'

function mulberry32(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

describe('simClock · 墙钟精确模拟时钟纯函数', () => {
  it('随机抖动帧间隔下累计 120 现实秒 = 60 游戏天（无固定 setInterval 丢步漂移），守恒无余量丢失', () => {
    const rand = mulberry32(20261224)
    let accMs = 0
    let totalSteps = 0
    let elapsedSum = 0
    let days = 0
    const speed = 1
    while (elapsedSum < 120_000) {
      const elapsed = 3 + rand() * 160 // 模拟 6ms~160ms 不等的渲染帧间隔（软渲染低帧率也覆盖）
      const r = stepSimClock(accMs, elapsed)
      accMs = r.nextAccMs
      totalSteps += r.steps
      elapsedSum += elapsed
      for (let i = 0; i < r.steps; i++) days += (0.25 / 2) * speed
    }
    // 积分量子守恒：执行步数*250 + 余量 === 累计真实墙钟
    expect(totalSteps * SIM_BASE_STEP_REAL_MS + accMs).toBeCloseTo(elapsedSum, 8)
    // 120 现实秒 / 2 秒每天 = 60 游戏天（含帧余量误差不超过一步 0.125 天）
    expect(Math.abs(days - 60)).toBeLessThan(0.125 + 1e-9)
    expect(totalSteps).toBe(Math.floor(elapsedSum / SIM_BASE_STEP_REAL_MS))
  })

  it('4× 倍速保持与原实现相同的每次 tick 量子 (0.25/2)*4 = 0.5 天', () => {
    let acc = 0
    let steps = 0
    for (let i = 0; i < 1000; i++) {
      // 固定 250ms 步进
      const r = stepSimClock(acc, 250)
      acc = r.nextAccMs
      steps += r.steps
    }
    expect(steps).toBe(1000)
    expect(acc).toBe(0)
    expect(steps * ((0.25 / 2) * 4)).toBe(500) // 250 现实秒 × (1 游戏天/0.5 现实秒) = 500 游戏天
  })

  it('非法输入（负数 / NaN / Infinity）安全归零，不产生 NaN 步数', () => {
    expect(stepSimClock(-100, 250)).toEqual({ steps: 1, nextAccMs: 0 })
    expect(stepSimClock(50, Number.NaN)).toEqual({ steps: 0, nextAccMs: 50 })
    expect(stepSimClock(Number.NaN, 100)).toEqual({ steps: 0, nextAccMs: 100 })
    expect(stepSimClock(0, -999)).toEqual({ steps: 0, nextAccMs: 0 })
    // elapsedMs = Infinity 视为无效输入，不输出无限步数
    const inf = stepSimClock(0, Number.POSITIVE_INFINITY)
    expect(inf.steps).toBe(0)
  })

  it('长卡顿恢复防爆补：单次最多 maxSteps 步且截断整步积压，余量留在 [0, 250)', () => {
    const r = stepSimClock(120, 60_000) // 1 分钟主线程冻结
    expect(r.steps).toBe(SIM_MAX_CATCHUP_STEPS)
    expect(r.nextAccMs).toBeGreaterThanOrEqual(0)
    expect(r.nextAccMs).toBeLessThan(SIM_BASE_STEP_REAL_MS)

    const custom = stepSimClock(0, 10_000, { maxSteps: 3 })
    expect(custom.steps).toBe(3)
    expect(custom.nextAccMs).toBeLessThan(SIM_BASE_STEP_REAL_MS)
  })

  it('模拟后台挂起锚点重置：hidden 期间不推进，切回前台不把挂起时间补算进游戏', () => {
    // 复刻 App.tsx 时钟锚点逻辑：last 在 visibilitychange 时重置为 performance.now()，accMs=0
    let last = 0
    let acc = 0
    let totalDays = 0
    const stepAt = (now: number, hidden: boolean) => {
      const elapsed = now - last
      last = now
      if (!hidden) {
        const r = stepSimClock(acc, elapsed)
        acc = r.nextAccMs
        for (let i = 0; i < r.steps; i++) totalDays += 0.125
      } else {
        acc = 0
      }
    }
    // 前 5 秒正常游戏（200 帧 × 25ms）
    for (let f = 1; f <= 200; f++) stepAt(f * 25, false)
    expect(totalDays).toBeCloseTo(2.5, 9) // 5 现实秒 = 2.5 游戏天
    // 切后台：visibilitychange 触发 resetAnchor()
    last = 5000
    acc = 0
    // 后台停留 600 秒（期间不执行 rAF 或 hidden=true 被跳过）
    // 回前台 visibilitychange 再次 resetAnchor()
    last = 605_000
    acc = 0
    for (let f = 1; f <= 200; f++) stepAt(605_000 + f * 25, false)
    expect(totalDays).toBeCloseTo(5.0, 9) // 又只推进了前台的 5 秒，后台 600 秒零推进
  })
})
