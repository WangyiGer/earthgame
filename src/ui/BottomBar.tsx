import { useState } from 'react'
import { motion } from 'framer-motion'
import { useGame } from '../store/useStore'
import type { Speed } from '../game/types'
import EventLog from './EventLog'

const SPEEDS: { v: Speed; label: string }[] = [
  { v: 0, label: '❚❚' },
  { v: 1, label: '1×' },
  { v: 2, label: '2×' },
  { v: 4, label: '4×' },
]

export default function BottomBar() {
  const { speed, setSpeed, log, eventsEnabled, toggleEvents } = useGame()
  const [logOpen, setLogOpen] = useState(false)
  const latest = log[0]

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
        <div className="flex items-end gap-3 max-lg:gap-2">
          <div className="holo-panel holo-corner holo-cut flex shrink-0 items-center gap-2 px-3 py-2">
            <span className="holo-title mr-1 max-md:hidden">时间</span>
            {SPEEDS.map((s) => (
              <button
                key={s.v}
                onClick={() => setSpeed(s.v)}
                className={`holo-btn holo-cut rounded w-11 py-1.5 text-xs font-mono-num num-glow max-md:w-9 ${speed === s.v ? 'active' : ''}`}
              >
                {s.label}
              </button>
            ))}
            <button
              onClick={toggleEvents}
              className={`holo-btn ml-2 rounded px-3 py-1.5 text-[11px] tracking-widest max-lg:ml-0 max-lg:px-2 ${eventsEnabled ? 'active' : ''}`}
              title="切换灾变事件"
            >
              事件 {eventsEnabled ? '开' : '关'}
            </button>
          </div>

          <button
            type="button"
            data-testid="event-log-toggle"
            onClick={() => setLogOpen(true)}
            className="holo-panel holo-cut flex h-[54px] min-w-0 flex-1 items-center gap-3 px-4 text-left"
            title={latest ? latest.text : '展开事件记录'}
          >
            <span className="holo-title shrink-0">事件记录</span>
            {latest ? (
              <span className="min-w-0 flex-1 truncate text-[12px] text-[#bfe8ff]">
                <span className="mr-2 font-mono-num text-[#7fb4cc]">T+{latest.t}d</span>
                {latest.text}
              </span>
            ) : (
              <span className="flex-1 text-[12px] text-[#7fb4cc]">暂无记录</span>
            )}
            <span className="shrink-0 text-[12px] text-[#7fd8ef]">展开 ▴</span>
          </button>
        </div>
      </motion.div>
    </>
  )
}
