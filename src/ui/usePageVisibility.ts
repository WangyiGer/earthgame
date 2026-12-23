import { useSyncExternalStore } from 'react'

/**
 * 页面可见性 hook：浏览器切后台 / 最小化 / 切标签页时 document.hidden 变为 true，
 * 驱动 SceneCanvas 把 R3F frameloop 切到 'never' 停掉 WebGL 空渲染。
 * 服务端或非浏览器环境恒返回 true（降级安全）。
 */
export function resolvePageVisible(docLike: { hidden: boolean; visibilityState?: string } | undefined): boolean {
  if (!docLike) return true
  if (docLike.hidden === true || docLike.visibilityState === 'hidden') return false
  return true
}

function subscribe(callback: () => void): () => void {
  if (typeof document === 'undefined') return () => {}
  document.addEventListener('visibilitychange', callback)
  return () => document.removeEventListener('visibilitychange', callback)
}

function getSnapshot(): boolean {
  if (typeof document === 'undefined') return true
  return resolvePageVisible({ hidden: document.hidden, visibilityState: document.visibilityState })
}

function getServerSnapshot(): boolean {
  return true
}

export function usePageVisibility(): boolean {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)
}
