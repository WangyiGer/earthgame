/**
 * portOriginBus —— 港区岛在世界坐标里的落点（轻量总线）
 * ================================================================
 * 港区的方位/距离 HUD 用的是 `walkPoseBus` 的**世界坐标**，而港区建筑坐标
 * 是岛局部坐标（PORT_SPAWN 为原点）。EarthPortIsland 挂载时把岛 group 的
 * 世界位置 publish 到这里，DOM 层就能把两者换算到同一坐标系。
 *
 * 与 walkPoseBus 同构：不进 zustand、不触发 R3F 重渲染。
 */
export type PortOrigin = { x: number; z: number } | null

let current: PortOrigin = null
const listeners = new Set<() => void>()

export const portOriginBus = {
  getSnapshot: (): PortOrigin => current,
  subscribe(cb: () => void): () => void {
    listeners.add(cb)
    return () => {
      listeners.delete(cb)
    }
  },
  publish(next: PortOrigin): void {
    if (current === next) return
    if (current && next && Math.abs(current.x - next.x) < 0.01 && Math.abs(current.z - next.z) < 0.01) return
    current = next
    for (const cb of listeners) cb()
  },
}
