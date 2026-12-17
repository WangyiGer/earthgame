import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { useGame } from '../store/useStore'
import { STORAGE_KEYS } from '../persistence'

/**
 * 新家园纪元 · 结算画面（T2-18 · 用户：结局结算画面）
 * arrived 里程碑翻转后弹出一次：天数 / 完工设施 / 工位 / 信用点 / 里程碑链。
 * 「继续经营」收起（store.arrived 不动，游戏照常持续运行——T3-10 不锁档口径）。
 */
export default function EndingPanel() {
  const arrived = useGame((s) => s.milestones.arrived)
  const cinematic = useGame((s) => s.cinematic)
  const cinematicQueue = useGame((s) => s.cinematicQueue)
  const day = useGame((s) => s.day)
  const builtCount = useGame((s) => s.stats.builtCount)
  const crew = useGame((s) => s.resources.crew)
  const credits = useGame((s) => s.resources.credits)
  const he3Shipped = useGame((s) => s.stats.he3Shipped)
  const milestones = useGame((s) => s.milestones)
  const [dismissed, setDismissed] = useState(false)
  // T2-24 硬核成绩榜：到达即记录（本地 JSON），面板展示历史最快
  const [board, setBoard] = useState<{ days: number; crew: number; credits: number; at: string }[]>([])

  // arrival 过场播完再弹出（cinematic 全清）
  const ready = arrived && !cinematic && cinematicQueue.length === 0
  useEffect(() => {
    if (!arrived) setDismissed(false)
  }, [arrived])
  useEffect(() => {
    if (!ready || dismissed) return
    try {
      const raw = JSON.parse(localStorage.getItem(STORAGE_KEYS.campaignBoard) ?? '[]') as { days: number; crew: number; credits: number; at: string }[]
      const entry = { days: Math.floor(day), crew: Math.floor(crew), credits: Math.floor(credits), at: new Date().toISOString().slice(0, 10) }
      const next = [...raw.filter((e) => e.at !== entry.at), entry].sort((a, b) => a.days - b.days).slice(0, 5)
      localStorage.setItem(STORAGE_KEYS.campaignBoard, JSON.stringify(next))
      setBoard(next)
    } catch { /* 存储异常不阻塞结算画面 */ }
  }, [ready, dismissed, day, crew, credits])

  if (!ready || dismissed) return null

  const rows: [string, string][] = [
    ['远征天数', `T+${Math.floor(day)}d`],
    ['完工设施', `${builtCount} 座`],
    ['殖民地工位', `${Math.floor(crew)} 人`],
    ['信用点储备', `${Math.floor(credits)} ₵`],
    ['累计氦-3 出货', `${Math.floor(he3Shipped)} t`],
  ]
  const ms: [string, boolean][] = [
    ['首座行星发动机点火', milestones.firstIgnition],
    ['地球停转', milestones.stoppedRotation],
    ['万机点火', milestones.globalIgnition],
    ['脱离太阳轨道', milestones.departed],
    ['新家园纪元', milestones.arrived],
  ]
  return (
    <motion.div
      data-testid="ending-panel"
      initial={{ opacity: 0, y: 24 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.8 }}
      className="pointer-events-auto fixed inset-x-0 top-16 z-[80] mx-auto w-[520px] rounded-lg border border-[#ffb545]/50 bg-[#0a121c]/92 p-5 backdrop-blur"
    >
      <div className="text-center">
        <div className="text-[10px] tracking-[0.4em] text-[#ffb545]">NEW HOME ERA</div>
        <div className="mt-1 text-[22px] font-bold tracking-[0.2em] text-[#ffe7c4]">新家园纪元</div>
        <div className="mt-1 text-[11px] text-[#8fa3b8]">比邻星殖民地进入持续发展阶段 —— 往后每一天，都是人类文明的新一页。</div>
      </div>
      <div className="mt-4 space-y-1.5">
        {rows.map(([k, v]) => (
          <div key={k} className="flex items-center justify-between border-b border-[#1d3242] pb-1 text-[12px]">
            <span className="text-[#7fb4cc]">{k}</span>
            <span className="num-glow font-bold text-[#dff6ff]">{v}</span>
          </div>
        ))}
      </div>
      <div className="mt-3 space-y-1">
        {ms.map(([k, ok]) => (
          <div key={k} className="flex items-center gap-2 text-[11px]">
            <span className={ok ? 'text-[#7cffc4]' : 'text-[#3a4a5c]'}>{ok ? '✓' : '○'}</span>
            <span className="text-[#b8d4e8]">{k}</span>
          </div>
        ))}
      </div>
      {board.length > 1 && (
        <div className="mt-3 rounded border border-[#1d3242] p-2">
          <div className="text-[9px] tracking-[0.2em] text-[#5c7a92]">远征记录（按天数排序 · 本地存档）</div>
          {board.map((e) => (
            <div key={e.at} className="flex items-center justify-between py-0.5 text-[10px] text-[#7fb4cc]">
              <span>{e.at}</span>
              <span className="num-glow text-[#dff6ff]">T+{e.days}d · {e.crew}人 · {e.credits}₵</span>
            </div>
          ))}
        </div>
      )}
      <button
        onClick={() => setDismissed(true)}
        className="holo-btn holo-btn-gold mt-4 w-full rounded px-4 py-2 text-[13px] font-bold tracking-[0.2em]"
      >
        继续经营 · CONTINUE
      </button>
    </motion.div>
  )
}
