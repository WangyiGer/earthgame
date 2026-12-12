import { useEffect, useState } from 'react'
import { useGame } from '../store/useStore'

/** 玩家航线的座舱 HUD：航线字幕、自动驾驶状态与快进。 */
export default function TravelOverlay() {
  const travel = useGame((s) => s.travel)
  const view = useGame((s) => s.view)
  const [t, setT] = useState(0)

  useEffect(() => {
    if (!travel) return
    const iv = window.setInterval(() => {
      setT((window as unknown as { __playerTravelT?: number }).__playerTravelT ?? 0)
    }, 100)
    return () => window.clearInterval(iv)
  }, [travel])

  if (!travel) return null
  const toStation = travel === 'luna-station'
  const descending = travel === 'station-earth' && view === 'game'
  const title = toStation ? 'LUNA → NAVIGATOR STATION' : descending ? 'ORBIT → EARTH ELEVATOR BASE' : 'STATION → ORBITAL ELEVATOR'
  const caption = toStation
    ? t < 2.2 ? '登月火箭 · 主发动机点火' : t < 6.5 ? '火箭离地 · 地月转移轨道' : '领航员号空间站 · 交会对接'
    : descending
      ? t < 5.5 ? '太空电梯下降 · 穿越大气层' : '赤道锚地接近 · 准备开启气闸'
      : '空间站气闸关闭 · 前往轨道电梯上站'

  return (
    <div data-testid="travel-overlay" className="absolute inset-0 z-40 pointer-events-none select-none">
      <div className="absolute inset-4 border border-[#7fd8ef]/25" />
      <div className="absolute top-7 left-1/2 -translate-x-1/2 holo-panel holo-cut px-6 py-2.5 text-center min-w-[360px]">
        <div className="text-[9px] tracking-[0.35em] text-[#7fd8ef]">{title}</div>
        <div className="text-[14px] font-semibold tracking-[0.16em] text-white mt-1">{caption}</div>
      </div>
      <div className="absolute left-7 bottom-8 holo-panel holo-cut px-4 py-2 text-[10px] tracking-[0.18em] text-[#9fd9ef]">
        <div>MODE <span className="text-[#ffd9a0]">AUTO-PILOT · CABIN FPV</span></div>
        <div className="mt-1">T+ <span className="num-glow text-white">{t.toFixed(1)}s</span> · CABIN PRESSURE <span className="text-[#7cffb2]">NOMINAL</span></div>
      </div>
      <button
        onClick={() => (window as unknown as { __travelSeek?: (seconds: number) => void }).__travelSeek?.(99)}
        className="holo-btn holo-cut pointer-events-auto absolute right-7 bottom-8 px-4 py-2 text-[11px]"
      >
        快进过场 »
      </button>
    </div>
  )
}
