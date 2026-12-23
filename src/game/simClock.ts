// 阶段 CT · 游戏模拟时钟纯函数（墙钟时间积分 → 固定 250ms 节拍步数）
// 纯函数模块：不 import DOM / React / three，可注入数值做单测。
//
// 与旧 setInterval 实现的区别：
//   旧实现每 250ms 定时器触发时无条件推进 1 步，主线程卡顿 600ms 也只补 1 步 → 游戏时间慢于现实；
//   新实现按墙钟累计真实毫秒 `accMs + elapsedMs`，折算成应执行的 250ms 整数倍节拍数。
//   每次节拍调用方仍传 `advance((0.25 / 2) * speed)`（固定积分量子），因此逐 tick 的离散事件/施工
//   结算粒度与旧版 100% 一致，只是触发节拍严格对齐墙钟不再漂移。
//
// 防雪崩：单次最多补 `maxSteps` 步（默认 8 步 = 2 秒墙钟时间），超出的整步积压直接丢弃、
// 只保留不足一个节拍的余量，避免长时间切后台/编译卡顿恢复后主线程陷入数十秒的连续追帧。

export const SIM_BASE_STEP_REAL_MS = 250
export const SIM_MAX_CATCHUP_STEPS = 8

export interface SimClockStepResult {
  steps: number
  nextAccMs: number
}

export function stepSimClock(
  accMs: number,
  elapsedMs: number,
  opts?: { maxSteps?: number },
): SimClockStepResult {
  const maxStepsRaw = opts?.maxSteps ?? SIM_MAX_CATCHUP_STEPS
  const maxSteps = Number.isFinite(maxStepsRaw) ? Math.max(1, Math.floor(maxStepsRaw)) : SIM_MAX_CATCHUP_STEPS
  const safeAcc = Number.isFinite(accMs) && accMs > 0 ? accMs : 0
  const safeElapsed = Number.isFinite(elapsedMs) && elapsedMs > 0 ? elapsedMs : 0
  const total = safeAcc + safeElapsed
  const rawSteps = Math.floor(total / SIM_BASE_STEP_REAL_MS)
  if (rawSteps > maxSteps) {
    return { steps: maxSteps, nextAccMs: total % SIM_BASE_STEP_REAL_MS }
  }
  return { steps: rawSteps, nextAccMs: total - rawSteps * SIM_BASE_STEP_REAL_MS }
}
