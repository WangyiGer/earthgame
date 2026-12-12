import { useEffect, useState } from 'react'

/**
 * 地月航线 · 第一视角 HUD 覆盖层（DOM，App 挂载）
 * ----------------------------------------------------------------
 * 座舱边框 + 分段字幕 + 落月白闪 + 到站横幅；点击任意处快进（跳过）。
 * 时间轴从 window.__moonFlightT（MoonFlight 每帧写）读取，10Hz 刷新。
 */

const CAPTIONS: [number, string, string][] = [
  [0, 'DEPARTURE', '天枢站 · 分离对接泊位'],
  [2.6, 'BURN', '穿梭飞船 · 点火出发'],
  [5.4, 'TRANS-LUNA', '地月转移轨道 · 巡航'],
  [12.7, 'APPROACH', '月球接近 · 准备降落'],
  [17.2, 'LANDING', '静海工业区 · 着陆程序'],
]

export default function MoonFlightOverlay() {
  const [t, setT] = useState(0)
  const [landed, setLanded] = useState(false)

  useEffect(() => {
    const iv = window.setInterval(() => {
      setT((window as unknown as { __moonFlightT?: number }).__moonFlightT ?? 0)
      setLanded(!!(window as unknown as { __moonLanded?: boolean }).__moonLanded)
    }, 100)
    return () => window.clearInterval(iv)
  }, [])

  const cap = [...CAPTIONS].reverse().find(([tt]) => t >= tt) ?? CAPTIONS[0]
  // 落月白闪（T 18.6 后 0.9s 内全白淡出）
  const flash = t >= 18.4 && !landed ? Math.min(1, (t - 18.4) / 0.9) : 0

  return (
    <div className="absolute inset-0 z-20 pointer-events-none select-none">
      {/* 座舱边框（四角括号 + 顶部信息条） */}
      <div className="absolute inset-3 border-x-2 border-t-2 border-[#7fd8ef]/25" />
      <div className="absolute inset-3 border-x-2 border-b-2 border-[#7fd8ef]/25" />
      <div className="absolute top-5 left-1/2 -translate-x-1/2 holo-panel holo-cut px-5 py-1.5 text-center">
        <div className="text-[9px] tracking-[0.4em] text-[#7fd8ef]">{cap[1]}</div>
        <div className="text-[13px] font-bold tracking-[0.25em] text-white">{cap[2]}</div>
      </div>
      {/* 左下速度/姿态读数（电影 HUD 语言） */}
      <div className="absolute left-6 bottom-24 holo-panel holo-cut px-3.5 py-2 text-[10px] tracking-[0.2em] text-[#9fd9ef] leading-relaxed">
        <div>VEL <span className="num-glow text-[#dff6ff]">{(7.8 + Math.sin(t * 0.7) * 0.4).toFixed(1)} KM/S</span></div>
        <div>ALT <span className="num-glow text-[#dff6ff]">{Math.max(0, Math.round(384 - t * 20))} KM</span></div>
        <div>MODE <span className="text-[#ffd9a0]">AUTO-PILOT · FPV</span></div>
      </div>
      {/* 点击快进提示 */}
      <div className="absolute bottom-8 left-1/2 -translate-x-1/2 text-[10px] tracking-[0.35em] text-[#9fd9ef]/70">
        CLICK TO FAST-FORWARD · 移动鼠标环视
      </div>
      {/* 落月白闪 */}
      {flash > 0 && <div className="absolute inset-0 bg-white" style={{ opacity: flash }} />}
      {/* 到站横幅 */}
      {landed && (
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="holo-panel holo-cut px-8 py-4 text-center holo-flicker">
            <div className="text-[10px] tracking-[0.45em] text-[#ffd9a0]">LUNA BASE · TOUCHDOWN</div>
            <div className="text-[17px] font-bold tracking-[0.3em] text-white mt-1">已抵达月球基地 · 静海工业区</div>
          </div>
        </div>
      )}
    </div>
  )
}
