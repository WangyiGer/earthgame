import { useMemo } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { useGame } from '../store/useStore'
import { EVENT_MAP } from '../game/events'

const SEVERITY_COLOR: Record<string, string> = {
  low: '#7cc8ff',
  mid: '#ffb066',
  high: '#ff9a9a',
}

/** 事件日志面板：可折叠，分级筛选，时间倒序 */
export default function EventLog({ onClose }: { onClose?: () => void }) {
  const state = useGame()
  const { log, activeEvents, eventWarnings, day } = state

  // 合并 activeEvents + eventWarnings + log 到统一条目
  const entries = useMemo(() => {
    const items: Array<{
      id: string
      time: number
      text: string
      level: 'info' | 'warn' | 'event'
      category: string
      planet: 'luna' | 'earth' | 'global'
    }> = []

    // 激活事件
    for (const ev of activeEvents) {
      const def = EVENT_MAP[ev.id]
      if (def) {
        items.push({
          id: `active-${ev.id}-${ev.startDay}`,
          time: ev.startDay,
          text: `${def.name} 生效：${def.desc}`,
          level: 'event',
          category: def.category,
          planet: def.planet,
        })
      }
    }

    // 预警
    for (const w of eventWarnings) {
      const def = EVENT_MAP[w.id]
      if (def) {
        items.push({
          id: `warn-${w.id}-${w.atDay}`,
          time: w.atDay,
          text: `⚠ 预警：${def.name} 将在 ${def.warnDays.toFixed(1)}d 后抵达`,
          level: 'warn',
          category: def.category,
          planet: def.planet,
        })
      }
    }

    // 历史日志（key 必须带下标：同一 tick 可能有两条完全相同文本的日志，
    // 例如批量放置两座同类型设施 —— 只有 t+text 会撞 React key）
    for (let i = 0; i < log.length; i++) {
      const entry = log[i]
      items.push({
        id: `log-${i}-${entry.t}-${entry.text}`,
        time: entry.t,
        text: entry.text,
        level: entry.level,
        category: 'log',
        planet: entry.text.includes('月球') ? 'luna' : entry.text.includes('地球') ? 'earth' : 'global',
      })
    }

    // 过热日志（engine 里已 push 到 log，这里不重复）
    return items.sort((a, b) => b.time - a.time) // 倒序：最新在前
  }, [activeEvents, eventWarnings, log])

  const hasContent = entries.length > 0

  if (!hasContent) return null

  return (
    <motion.div
      initial={{ y: 8, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      className="holo-panel holo-corner holo-cut scanlines pointer-events-auto fixed bottom-[92px] left-1/2 z-50 w-[min(680px,calc(100vw-32px))] -translate-x-1/2 overflow-hidden border-[#7cffb23d]"
      data-testid="event-log"
    >
      {/* 头部 */}
      <div className="flex items-center justify-between px-3 py-2 border-b border-[#7cffb21f]">
        <div className="flex items-center gap-2">
          <span className="rounded-sm border border-[#7cffb255] bg-[#7cffb212] px-1.5 py-[1px] font-mono-num text-[10px] font-bold tracking-widest text-[#7cffb2]">
            EVENT LOG
          </span>
          <span className="text-[12px] font-bold tracking-[0.1em] text-white">事件记录</span>
        </div>
        <div className="flex items-center gap-3">
          <span className="font-mono-num text-[10px] text-[#7cffb2]">{entries.length}</span>
          {onClose && (
            <button
              type="button"
              data-testid="event-log-close"
              onClick={onClose}
              className="holo-btn rounded px-2 py-0.5 text-[11px]"
              aria-label="关闭事件记录"
            >
              收起 ▾
            </button>
          )}
        </div>
      </div>

      {/* 列表 */}
      <AnimatePresence initial={false}>
        <motion.div
          key="list"
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: 'auto', opacity: 1 }}
          exit={{ height: 0, opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="max-h-[300px] overflow-y-auto p-2 space-y-1"
        >
          {entries.map((e) => {
            const color = SEVERITY_COLOR[e.level === 'event' ? 'mid' : e.level] ?? '#ffb066'
            const age = day - e.time
            const ageText = age <= 0 ? '此刻' : `${age.toFixed(1)}d 前`

            return (
              <motion.div
                key={e.id}
                initial={{ opacity: 0, x: -12 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 12 }}
                transition={{ duration: 0.15, delay: 0.02 }}
                className="flex items-start gap-2 rounded-sm px-2 py-1.5 bg-black/30 border border-transparent hover:border-[#35e0ff33] transition-colors"
              >
                <div className="flex-shrink-0 mt-[1px]">
                  <span
                    className={`inline-block w-[8px] h-[8px] rounded-full font-mono-num text-[7px] leading-none`}
                    style={{
                      background: color,
                      boxShadow: `0 0 6px ${color}`,
                      border: e.level === 'warn' ? '2px solid #ffb066' : 'none',
                    }}
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <span
                      className={`truncate text-[11px] ${
                        e.level === 'event' ? 'text-[#ffd9a0]' :
                        e.level === 'warn' ? 'text-[#ffb066]' : 'text-[#bfe8ff]'
                      }`}
                    >
                      {e.text}
                    </span>
                    <span className="shrink-0 font-mono-num text-[9px] text-[#6f97ab]">{ageText}</span>
                  </div>
                  <div className="flex items-center gap-1.5 mt-0.5">
                    <span
                      className={`rounded-sm px-1 py-[1px] font-mono-num text-[8px] tracking-[0.14em] ${
                        e.planet === 'luna' ? 'text-[#7cc8ff] border-[#7cc8ff55] bg-[#7cc8ff14]' :
                        e.planet === 'earth' ? 'text-[#ffd9a0] border-[#ffd9a055] bg-[#ffd9a014]' :
                        'text-[#c79bff] border-[#c79bff55] bg-[#c79bff14]'
                      }`}
                    >
                      {e.planet.toUpperCase()}
                    </span>
                    <span
                      className={`rounded-sm px-1 py-[1px] font-mono-num text-[8px] tracking-[0.14em] border bg-black/40`}
                      style={{
                        color,
                        borderColor: `${color}55`,
                        background: `${color}14`,
                      }}
                    >
                      {e.category.toUpperCase()}
                    </span>
                    {e.level === 'warn' && (
                      <span className="holo-pulse text-[9px] text-[#ffb066]">● 预警中</span>
                    )}
                    {e.level === 'event' && (
                      <span className="text-[9px] text-[#7cffb2]">● 进行中</span>
                    )}
                  </div>
                </div>
              </motion.div>
            )
          })}
        </motion.div>
      </AnimatePresence>
    </motion.div>
  )
}