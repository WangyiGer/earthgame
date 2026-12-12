/**
 * S0 · WALK 玩家位姿轻量总线（不进 zustand）
 * ================================================================
 * 方位指引是 DOM 层组件，拿不到 R3F 相机；而 WALK 相机由
 * FirstPersonController 每帧驱动，不适合塞进 zustand（会触发整棵树重渲染）。
 * 与 `walkInteractBus` 同构：`WalkInteractProbe` 在其既有的 120ms 探测周期
 * 顺带发布一次位姿，DOM 用 useSyncExternalStore 订阅。
 *
 * 去重：位移 <0.15m 且朝向变化 <0.02 时不通知，静止站着不会反复重渲染。
 */
export type WalkPose = {
  /** 相机世界坐标（只用平面分量） */
  x: number
  z: number
  /** 相机 forward 在世界 XZ 平面的分量（已归一化） */
  forwardX: number
  forwardZ: number
} | null

let current: WalkPose = null
const listeners = new Set<() => void>()

function notify() {
  for (const cb of listeners) cb()
}

export const walkPoseBus = {
  getSnapshot: (): WalkPose => current,
  subscribe(cb: () => void) {
    listeners.add(cb)
    return () => {
      listeners.delete(cb)
    }
  },
  publish(next: WalkPose) {
    if (next === null) {
      if (current === null) return
      current = null
      notify()
      return
    }
    if (current) {
      const moved = Math.hypot(next.x - current.x, next.z - current.z)
      const turned =
        Math.abs(next.forwardX - current.forwardX) + Math.abs(next.forwardZ - current.forwardZ)
      if (moved < 0.15 && turned < 0.02) return
    }
    current = next
    notify()
  },
}
