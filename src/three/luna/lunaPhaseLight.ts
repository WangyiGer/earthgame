/**
 * 月相光照（2026-12-12 重写）
 * ---------------------------------------------------------------
 * 原文件丢失。这里只保留两处调用点需要的两个纯函数：
 *   lunaNightFactor(phase) —— 新月 1（最黑）→ 满月 0（最亮）
 *   damp(current, target, lambda, dt) —— 指数趋近，帧率无关
 */

/** 月相 0~1（0 = 新月，0.5 = 满月）→ 夜色因子 0~1 */
export function lunaNightFactor(phase: number): number {
  const p = ((phase % 1) + 1) % 1
  // 新月在 0/1 处最黑，满月在 0.5 处最亮
  return 0.5 + 0.5 * Math.cos(p * Math.PI * 2)
}

/** 指数阻尼：target + (current - target) * e^(-lambda*dt) */
export function damp(current: number, target: number, lambda: number, dt: number): number {
  return target + (current - target) * Math.exp(-lambda * dt)
}

/** 月光冷色温：夜色越深越偏蓝 */
export function lunaMoonlight(phase: number): { color: string; intensity: number } {
  const night = lunaNightFactor(phase)
  return { color: night > 0.5 ? '#8fb6d9' : '#cfe0f2', intensity: 0.35 + night * 0.5 }
}
