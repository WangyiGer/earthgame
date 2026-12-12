/**
 * portLaunchBus —— 港区发射序列的轻量时钟（不进 zustand）
 * =================================================================
 * 原文件丢失。PortLaunchSite 只用它的 `elapsed()` 来驱动塔架/摆杆/喷流的
 * 时序，因此这里只需承担"发射开始后过了多少秒"这一件事：
 *   - start()：从 0 开始计时
 *   - stop()：复位（abort / 返回机库）
 *   - elapsed()：未发射时返回 0
 * 不放到 store 是为了避免每帧 setState 触发整棵 UI 树重渲染。
 */

let startedAt = 0
let running = false

type Listener = (active: boolean) => void
const listeners = new Set<Listener>()

function emit(): void {
  for (const cb of listeners) cb(running)
}

export const portLaunchBus = {
  start(): void {
    startedAt = performance.now()
    running = true
    emit()
  },
  stop(): void {
    running = false
    startedAt = 0
    emit()
  },
  /** 发射进行中 */
  get active(): boolean {
    return running
  },
  /** 发射开始后的秒数；未发射返回 0 */
  elapsed(): number {
    return running ? (performance.now() - startedAt) / 1000 : 0
  },
  subscribe(cb: Listener): () => void {
    listeners.add(cb)
    return () => {
      listeners.delete(cb)
    }
  },
}
