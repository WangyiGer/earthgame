import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { useGame } from '../../store/useStore'
import { rocketLiftAt } from '../../three/lunarLaunch'
import { BOARD_DURATION } from '../../three/rocketTimeline'

/**
 * 发射远景渐隐层
 * ------------------------------------------------------------
 * 月面火箭升空时，场景离镜头越来越远。为了压住远景的高频细节、
 * 让"越飞越远"读起来更顺，这里在 Canvas 上方盖一层屏幕空间模糊：
 *   · backdrop-filter 只糊 Canvas（HUD 在同一层之上，保持锐利）；
 *   · 径向 mask 让画面中心的箭体/尾焰保持清晰，只让四周远景逐渐化开；
 *   · 另叠一层极淡的冷色雾气，补足"大气透视"的体积感。
 *
 * 不用 @react-three/postprocessing 的新 pass：项目里 PostFX 已有固定管线，
 * 这里用纯 CSS 叠层即可，不重建 EffectComposer、不影响帧率分档。
 */
export default function LaunchHaze() {
  const gameState = useGame((s) => s.gameState)
  const planet = useGame((s) => s.planet)
  const startedAt = useGame((s) => s.rocketStartedAt)
  /** 每 100ms 触发一次重算；比 rAF 便宜，肉眼也看不出台阶。 */
  const [, setBeat] = useState(0)
  const [flash, setFlash] = useState(0)
  const prevState = useRef(gameState)

  const active =
    planet === 'luna' &&
    (gameState === 'ROCKET_BOARDING' || gameState === 'ROCKET_FLIGHT')

  useEffect(() => {
    if (!active) return
    const timer = window.setInterval(() => setBeat((b) => b + 1), 100)
    return () => window.clearInterval(timer)
  }, [active])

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

  if (!active && flash <= 0) return null

  const ft = Math.max(0, (performance.now() - startedAt) / 1000 - BOARD_DURATION)
  const lift = active ? rocketLiftAt(ft) : 0
  const blur = active ? Math.min(5.5, Math.max(0, (lift - 6) / 60) * 5.5) : 0
  const haze = active ? Math.min(0.55, Math.max(0, (lift - 4) / 60) * 0.55) : 0

  const blurStyle: CSSProperties = {
    backdropFilter: `blur(${blur.toFixed(2)}px) saturate(0.9)`,
    WebkitBackdropFilter: `blur(${blur.toFixed(2)}px) saturate(0.9)`,
  }

  return (
    <div
      className="pointer-events-none absolute inset-0 z-[8] overflow-hidden"
      data-testid="launch-haze"
      aria-hidden
    >
      {/* 径向遮罩：中心透明（箭体锐利），四周逐渐进入模糊 */}
      <div className="absolute inset-0 launch-haze-mask" style={blurStyle} />

      {/* 冷色大气雾：随高度增强，压住远景对比度 */}
      <div
        className="absolute inset-0"
        style={{
          opacity: haze,
          background:
            'radial-gradient(ellipse at 50% 42%, rgba(144,188,214,0) 34%, rgba(126,174,205,0.16) 66%, rgba(174,214,236,0.38) 100%)',
        }}
      />

      {/* 座舱移交白闪 */}
      <div
        className="absolute inset-0 bg-[#eaf7ff]"
        style={{ opacity: flash * 0.82, transition: 'opacity 260ms ease-out' }}
      />
    </div>
  )
}
