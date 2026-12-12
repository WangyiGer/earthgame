/**
 * 月面特性开关（2026-12-12 重写）
 * ---------------------------------------------------------------
 * 原文件丢失。用途：低配机器 / 无头截图时通过 URL 参数关掉重负载特性。
 *   ?nofar     关掉远距剔除（FarCull 全量渲染）
 *   ?nostagger 关掉分批加载（IdleDeferred 立即全量）
 */

const params = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null
const off = (key: string) => (params ? params.has(key) : false)

/** 远距剔除总开关 */
export const lunaFarOn = !off('nofar')
/** 分批延迟加载总开关 */
export const lunaStaggerOn = !off('nostagger')
