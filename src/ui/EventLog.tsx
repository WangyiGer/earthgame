import { useMemo } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { useShallow } from 'zustand/react/shallow'
import { useGame } from '../store/useStore'
import { EVENT_MAP } from '../game/events'
import { Icon } from './icons'
import { Button, Panel, Tag, cx } from './primitives'

/** 危险等级 → 语义色（CSS 变量，随设计系统 token 走） */
const SEVERITY_COLOR: Record<string, string> = {
  low: 'var(--color-accent-2)',
  mid: 'var(--color-amber)',
  high: 'var(--color-danger)',
}

/**
 * 事件日志面板（重构阶段 3）：可折叠，时间倒序，分级筛选。
 * 保留 e2e 契约：data-testid="event-log" / "event-log-close"。
 */
export default function EventLog({ onClose }: { onClose?: () => void }) {
  const { log, activeEvents, eventWarnings, day } = useGame(
    useShallow((s) => ({
      log: s.log,
      activeEvents: s.activeEvents,
      eventWarnings: s.eventWarnings,
      day: s.day,
    })),
  )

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
          text: `预警：${def.name} 将在 ${def.warnDays.toFixed(1)}d 后抵达`,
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
      data-testid="event-log"
      className="pointer-events-auto fixed bottom-[92px] left-1/2 z-50 w-[min(680px,calc(100vw-32px))] -translate-x-1/2"
    >
      <Panel cut corner scanlines className="overflow-hidden">
        {/* 头部 */}
        <div className="flex items-center justify-between border-b border-line/70 px-3 py-2">
          <div className="flex items-center gap-2">
            <Icon name="info" className="h-3.5 w-3.5 text-ok" />
            <span className="text-[13px] font-bold tracking-[0.1em] text-ink">事件记录</span>
            <Tag tone="ok">{entries.length}</Tag>
          </div>
          {onClose && (
            <Button
              size="sm"
              variant="ghost"
              data-testid="event-log-close"
              onClick={onClose}
              aria-label="关闭事件记录"
              className="px-2"
            >
              收起
              <Icon name="chevron-down" className="h-3.5 w-3.5" />
            </Button>
          )}
        </div>

        {/* 列表 */}
        <AnimatePresence initial={false}>
          <motion.div
            key="list"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="max-h-[300px] space-y-1 overflow-y-auto p-2"
          >
            {entries.map((e) => {
              const color = SEVERITY_COLOR[e.level === 'event' ? 'mid' : e.level] ?? 'var(--color-amber)'
              const age = day - e.time
              const ageText = age <= 0 ? '此刻' : `${age.toFixed(1)}d 前`

              return (
                <motion.div
                  key={e.id}
                  initial={{ opacity: 0, x: -12 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 12 }}
                  transition={{ duration: 0.15, delay: 0.02 }}
                  className="flex items-start gap-2 rounded-sm border border-transparent bg-black/30 px-2 py-1.5 transition-colors hover:border-accent/20"
                >
                  <span className="mt-[5px] flex-shrink-0">
                    <span
                      className={cx('inline-block h-2 w-2 rounded-full')}
                      style={{
                        background: e.level === 'warn' ? 'transparent' : color,
                        boxShadow: `0 0 6px ${color}`,
                        border: e.level === 'warn' ? `2px solid ${color}` : 'none',
                      }}
                    />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <span
                        className={cx(
                          'truncate text-xs',
                          e.level === 'event' ? 'text-gold' : e.level === 'warn' ? 'text-amber' : 'text-ink-2',
                        )}
                      >
                        {e.text}
                      </span>
                      <span className="shrink-0 font-mono-num text-xs text-ink-faint">{ageText}</span>
                    </div>
                    <div className="mt-1 flex items-center gap-1.5">
                      <Tag tone={e.planet === 'luna' ? 'accent' : e.planet === 'earth' ? 'gold' : 'neutral'}>
                        {e.planet === 'luna' ? '月球' : e.planet === 'earth' ? '地球' : '全局'}
                      </Tag>
                      <span
                        className="rounded-sm border px-1.5 py-0.5 font-mono-num text-xs leading-none tracking-[0.1em]"
                        style={{ color, borderColor: `${color}55`, background: `${color}14` }}
                      >
                        {e.category.toUpperCase()}
                      </span>
                      {e.level === 'warn' && (
                        <span className="holo-pulse flex items-center gap-1 text-xs text-amber">
                          <span className="h-1 w-1 rounded-full bg-current" />
                          预警中
                        </span>
                      )}
                      {e.level === 'event' && (
                        <span className="flex items-center gap-1 text-xs text-ok">
                          <span className="h-1 w-1 rounded-full bg-current" />
                          进行中
                        </span>
                      )}
                    </div>
                  </div>
                </motion.div>
              )
            })}
          </motion.div>
        </AnimatePresence>
      </Panel>
    </motion.div>
  )
}