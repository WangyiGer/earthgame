/**
 * T4-10 射线交互探测总线（轻量，不进 zustand）
 * ================================================================
 * 射线每 ~120ms 打一次，但只有「命中目标的名称」变化时才通知订阅者，
 * 避免高频 set 触发整棵 UI 重渲染。UI 线只依赖本模块，不从 three/ import。
 */
export type WalkInteractHit = { label: string; distance: number } | null

let current: WalkInteractHit = null
const listeners = new Set<() => void>()

export const walkInteractBus = {
  getSnapshot: (): WalkInteractHit => current,
  subscribe(cb: () => void) {
    listeners.add(cb)
    return () => {
      listeners.delete(cb)
    }
  },
  publish(next: WalkInteractHit) {
    const a = current?.label ?? null
    const b = next?.label ?? null
    if (a === b) return
    current = next
    for (const cb of listeners) cb()
  },
}
