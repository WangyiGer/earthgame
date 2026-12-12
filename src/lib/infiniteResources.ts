import type { ResourceKey } from '../game/types'
import { TOOLS_ENABLED } from './devTools'

/**
 * 无限资源测试模式
 * ----------------------------------------------------------------
 * 只在地址栏带 `?infinite=1` 且通过工具入口门禁时启用；
 * 正式构建需要 `?tools=1&infinite=1`，避免桌面启动器自动附加的测试参数
 * 把正式包变成「资源永远满」。
 */
export const INFINITE_RESOURCES_ENABLED = (() => {
  if (typeof window === 'undefined' || !TOOLS_ENABLED) return false
  const value = new URLSearchParams(window.location.search).get('infinite')
  return value === '1' || value === 'true'
})()

export const INFINITE_RESOURCE_STOCK = 999_000_000

export const INFINITE_RESOURCE_KEYS: ResourceKey[] = [
  'power',
  'powerEarth',
  'he3',
  'water',
  'alloy',
  'components',
  'crew',
  'credits',
]

/** 把所有资源补到测试库存；内容已满时复用原对象，避免无意义的状态更新。 */
export function fillInfiniteResources(
  resources: Record<ResourceKey, number>,
): Record<ResourceKey, number> {
  if (!INFINITE_RESOURCES_ENABLED) return resources
  let changed = false
  const next = { ...resources }
  for (const key of INFINITE_RESOURCE_KEYS) {
    if (next[key] !== INFINITE_RESOURCE_STOCK) {
      next[key] = INFINITE_RESOURCE_STOCK
      changed = true
    }
  }
  return changed ? next : resources
}
