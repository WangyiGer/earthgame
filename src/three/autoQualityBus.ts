import { useSyncExternalStore } from 'react'

export type AutoQualityLevel = 'high' | 'medium' | 'low'

let currentLevel: AutoQualityLevel = 'high'
const listeners = new Set<() => void>()

export function getAutoQualityLevel(): AutoQualityLevel {
  return currentLevel
}

/** 仅当档位真正变化时更新并广播（避免 PostFX 重渲染循环或多余订阅通知） */
export function publishAutoQualityLevel(next: AutoQualityLevel): void {
  if (next === currentLevel) return
  currentLevel = next
  for (const cb of Array.from(listeners)) cb()
}

export function subscribeAutoQualityLevel(cb: () => void): () => void {
  listeners.add(cb)
  return () => {
    listeners.delete(cb)
  }
}

export function useAutoQualityLevel(): AutoQualityLevel {
  return useSyncExternalStore(subscribeAutoQualityLevel, getAutoQualityLevel, getAutoQualityLevel)
}
