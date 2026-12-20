/**
 * 阶段 BQ：升空远景渐隐参数（纯函数）
 * =================================================================
 * 原实现（LaunchHaze.tsx）在 DOM 层用 `backdrop-filter: blur(Xpx) saturate(0.9)` +
 * 径向 mask + 一层 radial-gradient 冷雾。BQ 取证（`.tmp/bq-haze.mjs` 对照实验）
 * 证明：**动态改 backdrop-filter 的 blur 半径会让合成器 GPU 进程停顿 110–125 ms**
 * （FLIGHT 段 ft≈3.55 / ft≈4.24 两处长帧，主线程 JS 全程空闲）；
 * 去掉 backdrop-filter 后，冷雾层第一次从 opacity 0 → 非 0（lift 越过 4）又要
 * 一次性光栅化整屏 radial-gradient（实测 +46–50 ms）。
 *
 * 现在两层效果整体搬进 PostFX 的 FlightHazeEffect（WebGL），本模块只保留
 * 与原 CSS 完全同口径的两个 lift→参数映射，便于单测锁住数值：
 *   · blur：外围模糊半径（900p 设计像素），lift 6 起线性升到 lift 66 的 5.5px；
 *   · veil：冷雾层总强度 0..1（对应旧 div 的 opacity = veil * 0.55），
 *           lift 4 起线性升到 lift 64 的 1。
 */
export const FLIGHT_HAZE_BLUR_MAX = 5.5

export interface FlightHazeParams {
  /** 外围模糊半径（900p 设计像素） */
  blur: number
  /** 冷雾总强度 0..1（×0.55 为最终叠色 alpha 上限） */
  veil: number
}

export function flightHazeAt(lift: number): FlightHazeParams {
  const l = Number.isFinite(lift) ? Math.max(0, lift) : 0
  const blur = Math.min(FLIGHT_HAZE_BLUR_MAX, Math.max(0, (l - 6) / 60) * FLIGHT_HAZE_BLUR_MAX)
  const veil = Math.min(1, Math.max(0, (l - 4) / 60))
  return { blur, veil }
}