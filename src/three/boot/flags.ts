/**
 * P1-12 进局空窗收尾 · 回滚开关（硬约定）
 * ------------------------------------------------------------
 * URL 带 `?slowBoot=1` 时：不预热 chunk、不分帧挂载、重件按旧顺序同步挂载，
 * 回到 §237 的现状行为。另外两个 agent 用这个 flag 取稳定对照截图，
 * flag 名字与行为口径不得改动。
 */
export function isSlowBoot(): boolean {
  try {
    return new URLSearchParams(window.location.search).get('slowBoot') === '1'
  } catch {
    return false
  }
}
