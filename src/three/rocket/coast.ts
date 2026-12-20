/**
 * 阶段 BH · 座舱滑行段（MECO → 交会）月面弹道滑行
 * ================================================================
 * BG 之后座舱段（ROCKET_COCKPIT，12 s）的箭体被 `liftTime()` 钉在 MECO 时刻：
 * 窗外月面一动不动（只有 2.9°/s 的缓滚），HUD 的 ALT 恒 721 m 而 VEL 还写着
 * 142 → 133 m/s ——「速度不为零、高度不动」读起来像悬停。
 *
 * 这里补上真实弹道：主机关机（MECO）后二级以关机瞬间的速度做无动力抛体运动，
 * 竖直方向受月面重力（g = 1.62 m/s²）减速，高度继续爬升（Δ = 12 s 时
 * 720 m → 2.3 km，速度 143 → 123 m/s）；水平沿用俯仰程序后的下程分量
 * （斜率 sin(PITCH_MAX) 与 `pitchOver.downrangeAt` 同一条，位置连续、无折角）。
 *
 * 口径：
 *   · `coastAt(cut, dt)` 是纯函数：cut = MECO 飞行秒（`rocketTimeline.launchClock.cut`），
 *     dt = MECO 之后经过的滑行秒数；位移用世界单位（1 单位 = 10 m），读数用米、米每秒。
 *   · `coastClock` 是唯一可变累积器：`LunarRocket` 每帧只在座舱态推进
 *     （EVA / 交会 / 对接 / 白幕冻结 → 回舱后从原处续上，不跳变）；
 *     `CockpitView` 读同一份数值写 HUD 遥测 —— 窗外位移与仪表读数天然同源。
 */
import { PITCH_MAX, riseSpeedAt } from './pitchOver'
import { rocketLiftAt } from '../lunarLaunch'
import { UNIT_METERS } from './cockpit'

/** 月面重力加速度（m/s²） */
export const LUNAR_G = 1.62
/** 同一重力换算到世界单位（单位/秒²）：1 单位 = 10 m */
export const LUNAR_G_UNITS = LUNAR_G / UNIT_METERS

/**
 * 滑行累积器（唯一可变状态）。
 * · cut：这份读数对应的 MECO 飞行秒；cut 变化（新一次发射）自动归零
 * · t  ：MECO 之后已在座舱态累计的滑行秒数（只在 ROCKET_COCKPIT 推进）
 */
export const coastClock: { cut: number | null; t: number } = { cut: null, t: 0 }

/** 归零（飞行序列卸载 / 新一次发射开始 / 已采样的 cut 清空时调用） */
export function resetCoast(): void {
  coastClock.cut = null
  coastClock.t = 0
}

/**
 * 推进滑行时钟（dt 由调用方夹到 ≤0.25，与 `CockpitView` / `stepApproach` 同口径）。
 * 只在 `ROCKET_COCKPIT` 调用；cut 为 null（尚未 MECO）直接复位；
 * cut 变了（另一次发射）从 0 重新计。
 */
export function advanceCoast(cut: number | null, dt: number): void {
  if (cut === null) {
    resetCoast()
    return
  }
  if (coastClock.cut !== cut) {
    coastClock.cut = cut
    coastClock.t = 0
  }
  if (dt > 0) coastClock.t += dt
}

export interface CoastSample {
  /** 滑行秒数（已夹到 ≥ 0） */
  dt: number
  /** 滑行带来的额外竖直位移（世界单位；远点后转负 = 回落） */
  lift: number
  /** 滑行带来的额外下程位移（世界单位，沿 PITCH_DIR 正向） */
  downrange: number
  /** 总高度（米，含 MECO 时刻高度） */
  altitude: number
  /** 速度（米/秒，沿弹道切向；过远点后夹到 0） */
  speed: number
}

/**
 * 滑行弹道采样。
 *   v(Δ) = v0 − g·Δ                （v0 = 关机瞬间 riseSpeedAt(cut)，单位/秒）
 *   Δlift(Δ) = v0·Δ − ½·g·Δ²       （竖直位移，单位）
 *   dr(Δ)    = sin(PITCH_MAX)·Δlift （与 `downrangeAt(t ≥ PITCH_END)` 同一斜率）
 *   alt(Δ)   = (rocketLiftAt(cut) + Δlift)·UNIT_METERS
 *   speed(Δ) = max(0, v(Δ))·UNIT_METERS
 * cut 为 null（未 MECO / 非飞行态）返回全零。
 */
export function coastAt(cut: number | null, dt: number): CoastSample {
  if (cut === null) return { dt: 0, lift: 0, downrange: 0, altitude: 0, speed: 0 }
  const d = Number.isFinite(dt) && dt > 0 ? dt : 0
  const v0 = riseSpeedAt(cut)
  const lift = v0 * d - 0.5 * LUNAR_G_UNITS * d * d
  const speed = Math.max(0, v0 - LUNAR_G_UNITS * d)
  return {
    dt: d,
    lift,
    downrange: Math.sin(PITCH_MAX) * lift,
    altitude: (rocketLiftAt(cut) + lift) * UNIT_METERS,
    speed: speed * UNIT_METERS,
  }
}