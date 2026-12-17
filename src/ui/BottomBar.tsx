import { useState } from 'react'
import { motion } from 'framer-motion'
import { useShallow } from 'zustand/react/shallow'
import { useGame } from '../store/useStore'
import type { Speed } from '../game/types'
import EventLog from './EventLog'
import { Icon } from './icons'
import { Button, Panel, Tag, cx } from './primitives'

const SPEEDS: { v: Speed; label: string; aria: string }[] = [
  { v: 0, label: '', aria: '暂停' },
  { v: 1, label: '1×', aria: '1 倍速' },
  { v: 2, label: '2×', aria: '2 倍速' },
  { v: 4, label: '4×', aria: '4 倍速' },
]

/**
 * 底栏 HUD（重构阶段 3）
 * · 订阅改为 useShallow 细选，避免整 store 订阅随 tick 重渲
 * · 字符图标（❚❚ / ▴）改为 SVG Icon；时间档 / 事件开关 / 事件记录条走原语 + 语义 token
 * · 保留 e2e 契约：data-walk-hide、data-testid="event-log-toggle"、按钮中文「事件 开/关」「事件记录」
 */
export default function BottomBar() {
  const { speed, setSpeed, latest, logCount, eventsEnabled, toggleEvents } = useGame(
    useShallow((s) => ({
      speed: s.speed,
      setSpeed: s.setSpeed,
      latest: s.log[0],
      logCount: s.log.length,
      eventsEnabled: s.eventsEnabled,
      toggleEvents: s.toggleEvents,
    })),
  )
  const [logOpen, setLogOpen] = useState(false)

  return (
    <>
      {logOpen && <EventLog onClose={() => setLogOpen(false)} />}
      <motion.div
        initial={{ y: 50, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.5, delay: 0.25 }}
        data-walk-hide
        className="absolute bottom-0 left-0 right-0 z-20 px-4 pb-3 max-lg:px-2 max-lg:pb-2"
      >
        <div className="flex items-end gap-2.5 max-lg:gap-2">
          {/* 时间控制组：时钟图标 + 暂停/1×/2×/4× 分段按钮 + 事件开关 */}
          <Panel cut corner className="flex shrink-0 items-center gap-1.5 px-3 py-2">
            <span className="mr-1 flex items-center gap-1.5 text-xs tracking-[0.16em] text-ink-muted max-md:hidden">
              <Icon name="clock" className="h-3.5 w-3.5" />
              时间
            </span>
            <div className="flex items-center gap-1" role="group" aria-label="时间流速">
              {SPEEDS.map((s) => {
                const active = speed === s.v
                return (
                  <Button
                    key={s.v}
                    size="sm"
                    variant="ghost"
                    active={active}
                    aria-pressed={active}
                    aria-label={s.aria}
                    title={s.aria}
                    onClick={() => setSpeed(s.v)}
                    className={cx(
                      'px-0 font-mono-num',
                      s.label ? 'w-10 max-md:w-9' : 'w-9 max-md:w-8',
                      active && 'num-glow',
                    )}
                  >
                    {s.label ? (
                      s.label
                    ) : (
                      <Icon name="pause" className="h-3.5 w-3.5" />
                    )}
                  </Button>
                )
              })}
            </div>
            <span className="mx-1 h-4 w-px bg-line" />
            <Button
              size="sm"
              variant={eventsEnabled ? 'primary' : 'ghost'}
              active={eventsEnabled}
              onClick={toggleEvents}
              title="切换灾变事件"
              aria-pressed={eventsEnabled}
              aria-label={`事件${eventsEnabled ? '开' : '关'}`}
              className="gap-1.5"
            >
              <Icon name="warning" className="h-3.5 w-3.5" />
              事件 {eventsEnabled ? '开' : '关'}
            </Button>
          </Panel>

          {/* 事件记录条：最新一条 + 条数徽标 + 展开 */}
          <button
            type="button"
            data-testid="event-log-toggle"
            onClick={() => setLogOpen(true)}
            title={latest ? latest.text : '展开事件记录'}
            className="holo-panel holo-cut group flex h-[54px] min-w-0 flex-1 items-center gap-3 px-4 text-left transition-colors hover:border-accent/35 focus-visible:outline focus-visible:outline-1 focus-visible:outline-offset-1 focus-visible:outline-accent"
          >
            <span className="flex shrink-0 items-center gap-2 text-xs tracking-[0.16em] text-accent-2">
              <Icon name="info" className="h-3.5 w-3.5" />
              事件记录
            </span>
            {logCount > 0 && <Tag tone="neutral">{logCount}</Tag>}
            {latest ? (
              <span className="min-w-0 flex-1 truncate text-xs text-ink-2">
                <span className="mr-2 font-mono-num text-ink-muted">T+{latest.t}d</span>
                {latest.text}
              </span>
            ) : (
              <span className="flex-1 text-xs text-ink-muted">暂无记录</span>
            )}
            <span className="flex shrink-0 items-center gap-1 text-xs tracking-[0.12em] text-accent-2">
              展开
              <Icon
                name="chevron-down"
                className="h-3.5 w-3.5 rotate-180 transition-transform group-hover:-translate-y-0.5"
              />
            </span>
          </button>
        </div>
      </motion.div>
    </>
  )
}