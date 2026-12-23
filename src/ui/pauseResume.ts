/**
 * 暂停恢复统一入口（必须在用户点击手势的同步调用栈中调用）：
 * ---------------------------------------------------------------------------
 * 浏览器安全策略：玩家按 ESC 释放指针锁后有约 1.25 秒冷却期，冷却内调用
 * requestPointerLock 会 reject（The user has exited the lock before this request was completed）。
 * 因此「ESC 只负责暂停与关弹窗，恢复锁定由点击遮罩 / 继续游戏按钮完成」。
 *
 * 只有确认指针已锁定才切回 FPS_ACTIVE（绝不伪造未锁定的 FPS_ACTIVE，
 * 否则 PlayerController 的 600ms 锁看门狗会立刻把状态打回 PAUSED）。
 */
export function requestPointerResume(setGameState: (state: 'FPS_ACTIVE') => void): void {
  if (typeof document === 'undefined') return
  const canvas = document.querySelector('canvas')
  if (!canvas) return
  if (document.pointerLockElement === canvas) {
    setGameState('FPS_ACTIVE')
    return
  }

  const cleanup = () => {
    document.removeEventListener('pointerlockchange', onLock)
    clearTimeout(timer)
  }
  const onLock = () => {
    if (document.pointerLockElement === canvas) {
      cleanup()
      setGameState('FPS_ACTIVE')
    }
  }

  document.addEventListener('pointerlockchange', onLock)
  const timer = setTimeout(cleanup, 2000)
  try {
    const result = canvas.requestPointerLock() as unknown
    if (result && typeof (result as Promise<void>).then === 'function') {
      ;(result as Promise<void>).then(onLock).catch(() => {
        cleanup()
        // 请求被拒绝（如刚按过 ESC 处于冷却期）：保持 PAUSED，玩家再次点击即可
      })
    }
  } catch {
    cleanup()
  }
}
