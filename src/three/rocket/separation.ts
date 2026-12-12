/**
 * 一二级分离 · 时间轴与刚体位移（Phase 5 前哨）
 * ================================================================
 * 全部函数以「飞行秒数 t」为唯一自变量（t = 点火那一刻的 0），
 * 由箭体与相机导演共用同一份时间轴 —— 与 `rocketTimeline.ts` 的公共时钟同一口径，
 * 避免位移与运镜各算各的而互相甩开。
 *
 * 三个关键时刻（用户给的 A/B/C 三段式）：
 *   T-2s  SEP_PREP   相机切到级间段侧位，交代分离结构
 *   T-0   SEP_FIRE   爆炸螺栓断开 / 推冲器弹出 → 震屏 + 冷气环 + 火花 + 一级反推
 *   T+0.5 SEP_IGNITE 二级真空发动机点火，一级开始掉队
 *
 * 位移不用真实弹道积分：真实分离的相对速度在 1 秒内只有亚米级，
 * 画面上几乎看不出变化。这里用"戏剧化系数"（0.55/0.9/1.4）把相对位移
 * 拉到 1 秒 ≈ 2-3 单位（约 1/4 个箭体），既读得出分离，又不至于瞬移。
 */

/** T-2s：进入分离准备（相机切侧位） */
export const SEP_PREP = 3.8
/** T-0：级间断开 */
export const SEP_FIRE = 5.8
/** T+0.5s：二级主发点火 */
export const SEP_IGNITE = 6.3
/** 分离完成的观感终点（一级基本离开画面） */
export const SEP_CLEAR = 7.6

/** 分离后经过的秒数（未分离为 0） */
export function sinceFire(t: number): number {
  return Math.max(0, t - SEP_FIRE)
}

/** 一级相对基准轨迹的下坠量（单位，向上为正 → 取负即下坠） */
export function stage1Drop(t: number): number {
  const dt = sinceFire(t)
  return 0.55 * dt * dt + 0.9 * dt
}

/** 二级相对基准轨迹的额外抬升量（二级瞬间获得更大加速度） */
export function stage2Boost(t: number): number {
  const dt = sinceFire(t)
  return 1.4 * dt * dt
}

/**
 * 震屏包络：断开瞬间 1.0，约 0.45s 衰减到 0。
 * 分两段（高频抖动 + 低频余震），单段指数衰减会显得"啪"一下就没了。
 */
export function sepShake(t: number): number {
  const dt = t - SEP_FIRE
  if (dt < 0 || dt > 0.9) return 0
  const fast = Math.exp(-dt * 9)
  const slow = Math.exp(-dt * 3.2) * 0.45
  return Math.min(1, fast + slow)
}

/** 冷气环 / 火花的喷射强度（0.5s 内从 1 衰减到 0） */
export function sepBurst(t: number): number {
  const dt = sinceFire(t)
  if (dt < 0 || dt > 0.75) return 0
  return Math.max(0, 1 - dt / 0.75)
}

/** 二级真空发动机推力建立（点火后 0.35s 到满推） */
export function vacuumThrust(t: number): number {
  const dt = t - SEP_IGNITE
  if (dt <= 0) return 0
  return Math.min(1, dt / 0.35)
}

/** 一级反推：断开后 1.2s 内可见（0.7s 烧完读作"闪了一下"，1.2s 才读得出反推减速） */
export function retroThrust(t: number): number {
  const dt = sinceFire(t)
  if (dt < 0.03 || dt > 1.2) return 0
  return Math.min(1, (dt - 0.03) / 0.12) * Math.max(0, 1 - (dt - 0.03) / 1.17)
}
