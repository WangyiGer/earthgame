/**
 * IdleDeferred —— 进局错峰加载（2026-12-12 重写）
 * 首帧先不挂载重资产，等浏览器空闲（或 1.4s 兜底）后再挂，
 * 避免开局同时 decode 大量 GLB 把首帧拖到几百毫秒。
 */
import { useEffect, useState, type ReactNode } from 'react'

export interface IdleDeferredProps {
  enabled?: boolean
  delayMs?: number
  children: ReactNode
}

export default function IdleDeferred({ enabled = true, delayMs = 1400, children }: IdleDeferredProps) {
  const [show, setShow] = useState(!enabled || delayMs <= 0)

  useEffect(() => {
    if (!enabled || delayMs <= 0) {
      setShow(true)
      return
    }
    let cancelled = false
    const fire = () => {
      if (!cancelled) setShow(true)
    }
    const w = window as unknown as { requestIdleCallback?: (cb: () => void, opt?: { timeout: number }) => number }
    let timer: number | undefined
    if (typeof w.requestIdleCallback === 'function') {
      w.requestIdleCallback(fire, { timeout: delayMs })
    } else {
      timer = window.setTimeout(fire, delayMs)
    }
    return () => {
      cancelled = true
      if (timer) window.clearTimeout(timer)
    }
  }, [enabled, delayMs])

  return <>{show ? children : null}</>
}
