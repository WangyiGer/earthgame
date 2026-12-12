/**
 * 正式 HUD 的调试入口门禁。
 * ------------------------------------------------------------
 * 报告 §10 指出「模型 / NASA / 关于」不应常驻在玩家 HUD。
 * 这里把工具入口收束为：
 *   · dev 构建：保留，方便开发；
 *   · 正式构建：只有显式 `?tools=1` 才显示；
 *   · `?infinite=1` 也不再单独生效，避免正式包被启动器自动加参后白送资源。
 */
export const TOOLS_ENABLED = (() => {
  if (typeof window === 'undefined') return false
  if (import.meta.env.DEV) return true
  return new URLSearchParams(window.location.search).get('tools') === '1'
})()

/** HUD 工具入口更严格：即使 dev 构建也默认隐藏，只有显式 `?tools=1` 才显示。 */
export const HUD_TOOLS_ENABLED = (() => {
  if (typeof window === 'undefined') return false
  return new URLSearchParams(window.location.search).get('tools') === '1'
})()
