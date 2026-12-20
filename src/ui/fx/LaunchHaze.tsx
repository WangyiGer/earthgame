import { useEffect, useRef, useState } from 'react'
import { useGame } from '../../store/useStore'

/**
 * 发射过场叠层（阶段 BQ 之后只剩「座舱移交白闪」）
 * ------------------------------------------------------------
 * 月面火箭升空时的「四周模糊 + 轻去饱和 + 径向冷雾」远景渐隐，原先由本组件用
 * DOM 叠层实现（`backdrop-filter: blur(Xpx) saturate(0.9)` + 径向 mask + 渐变色 div）。
 * BQ 取证（`.tmp/bq-haze.mjs` 对照实验：整层 display:none / 仅去掉 backdrop-filter，
 * FLIGHT 两处 110–125 ms 长帧都消失、主线程 JS 全程空闲）证明：
 *   · 每 100ms 随 lift 改 `backdrop-filter` 的 blur 半径 → 合成器 GPU 进程在 blur
 *     起变与跨档时重做整屏遮罩模糊，主线程等帧 110–125 ms（两处长帧的根因）；
 *   · 去掉 backdrop-filter 后，冷雾 div 首次从 opacity 0 → 非 0（lift 越过 4）又要
 *     一次性光栅化整屏 radial-gradient（实测 +46–50 ms）。
 * 所以两层视觉效果已整体迁进 WebGL —— `src/three/effects/FlightHazeEffect.ts`
 * （合在 luna 现有 EffectPass 里，uniform 由 PostFX 逐帧连续写入，不重建管线、
 * 不碰 DOM 合成器）。本组件只保留座舱移交那一下白闪：opacity 过渡是合成器零成本属性，
 * 且只在状态切到 ROCKET_COCKPIT 时触发一次。
 */
export default function LaunchHaze() {
  const gameState = useGame((s) => s.gameState)
  const [flash, setFlash] = useState(0)
  const prevState = useRef(gameState)

  // 座舱移交是一次镜头硬切：闪 0.42s 白场，盖住"远景 → 舱内"的切换帧。
  useEffect(() => {
    if (prevState.current !== 'ROCKET_COCKPIT' && gameState === 'ROCKET_COCKPIT') {
      setFlash(1)
      const timer = window.setTimeout(() => setFlash(0), 420)
      prevState.current = gameState
      return () => window.clearTimeout(timer)
    }
    prevState.current = gameState
  }, [gameState])

  if (flash <= 0) return null

  return (
    <div
      className="pointer-events-none absolute inset-0 z-[8] overflow-hidden"
      data-testid="launch-haze"
      aria-hidden
    >
      {/* 座舱移交白闪 */}
      <div
        className="absolute inset-0 bg-ink"
        style={{ opacity: flash * 0.82, transition: 'opacity 260ms ease-out' }}
      />
    </div>
  )
}