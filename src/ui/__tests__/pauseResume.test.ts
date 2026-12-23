import { afterEach, describe, expect, it, vi } from 'vitest'
import { requestPointerResume } from '../pauseResume'

function mockDom(opts: {
  alreadyLocked?: boolean
  lockMode: 'resolve' | 'reject' | 'sync-void'
  canvasMissing?: boolean
}) {
  const listeners = new Set<() => void>()
  let lockEl: unknown = null
  const fakeCanvas = {
    requestPointerLock: vi.fn(() => {
      if (opts.lockMode === 'resolve') {
        lockEl = fakeCanvas
        queueMicrotask(() => listeners.forEach((fn) => fn()))
        return Promise.resolve()
      }
      if (opts.lockMode === 'reject') {
        return Promise.reject(new Error('cooldown'))
      }
      return undefined
    }),
  }
  if (opts.alreadyLocked) lockEl = fakeCanvas
  const doc = {
    get pointerLockElement() {
      return lockEl
    },
    querySelector: () => (opts.canvasMissing ? null : fakeCanvas),
    addEventListener: (_t: string, fn: () => void) => listeners.add(fn),
    removeEventListener: (_t: string, fn: () => void) => listeners.delete(fn),
  }
  vi.stubGlobal('document', doc)
  return {
    listeners,
    getLockEl: () => lockEl,
    setLockEl: (v: unknown) => {
      lockEl = v
    },
    fakeCanvas,
  }
}

describe('requestPointerResume · 点击恢复指针锁与 FPS_ACTIVE 的一致性', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('已锁定时立即恢复 FPS_ACTIVE，不重复请求指针锁', () => {
    const d = mockDom({ alreadyLocked: true, lockMode: 'resolve' })
    const set = vi.fn()
    requestPointerResume(set)
    expect(set).toHaveBeenCalledWith('FPS_ACTIVE')
    expect(d.fakeCanvas.requestPointerLock).not.toHaveBeenCalled()
  })

  it('点击手势触发锁定成功后，才通过 pointerlockchange / promise 切回 FPS_ACTIVE，且监听自动清理', async () => {
    const d = mockDom({ lockMode: 'resolve' })
    const set = vi.fn()
    requestPointerResume(set)
    expect(set).not.toHaveBeenCalled() // 未确认锁定前绝不提前改状态
    await Promise.resolve()
    expect(d.fakeCanvas.requestPointerLock).toHaveBeenCalledTimes(1)
    expect(set).toHaveBeenCalledWith('FPS_ACTIVE')
    expect(d.listeners.size).toBe(0)
  })

  it('锁定请求被拒绝（ESC 冷却期）时保持 PAUSED，不改状态、清理监听器', async () => {
    const d = mockDom({ lockMode: 'reject' })
    const set = vi.fn()
    requestPointerResume(set)
    await new Promise((r) => setTimeout(r, 10))
    expect(set).not.toHaveBeenCalled()
    expect(d.listeners.size).toBe(0)
  })

  it('兼容返回 void 的旧式 requestPointerLock：依靠 pointerlockchange 恢复', () => {
    const d = mockDom({ lockMode: 'sync-void' })
    const set = vi.fn()
    requestPointerResume(set)
    d.setLockEl(d.fakeCanvas)
    d.listeners.forEach((fn) => fn())
    expect(set).toHaveBeenCalledWith('FPS_ACTIVE')
    expect(d.listeners.size).toBe(0)
  })

  it('没有 canvas 时不抛异常、不改状态', () => {
    mockDom({ canvasMissing: true, lockMode: 'resolve' })
    const set = vi.fn()
    expect(() => requestPointerResume(set)).not.toThrow()
    expect(set).not.toHaveBeenCalled()
  })
})
