import { useEffect, useRef, useState } from 'react'
import { useGame } from '../store/useStore'

/**
 * §201 交会白闪：COCKPIT → APPROACH 边沿一次性白幕。
 * 叙事：座舱段结束 = 已离开月球（12 km 交会发生在地球轨道）——
 * 白幕盖住「月面地形隐藏 + 地球弧形出现」的切换帧，900ms 淡出。
 * 独立于 SceneTransitionOverlay（那是跨 Canvas 换景用的；这里是同 Canvas 内的航段转场）。
 */
export default function ApproachFlash() {
  const gs = useGame((s) => s.gameState)
  const prev = useRef(gs)
  const [opaque, setOpaque] = useState(false)
  const [mounted, setMounted] = useState(false)

  useEffect(() => {
    if (prev.current === 'ROCKET_COCKPIT' && gs === 'ROCKET_APPROACH') {
      setOpaque(true)
      setMounted(true)
      // 先以全白挂载一帧（遮住地形消失/地球出现的切换），再触发 900ms 淡出
      const t = window.setTimeout(() => setOpaque(false), 80)
      prev.current = gs
      return () => window.clearTimeout(t)
    }
    prev.current = gs
  }, [gs])

  useEffect(() => {
    if (!opaque && mounted) {
      const t = window.setTimeout(() => setMounted(false), 980)
      return () => window.clearTimeout(t)
    }
  }, [opaque, mounted])

  if (!mounted) return null
  return (
    <div
      className="pointer-events-none fixed inset-0 z-40 bg-white transition-opacity duration-[900ms] ease-out"
      style={{ opacity: opaque ? 1 : 0 }}
      aria-hidden
    />
  )
}
