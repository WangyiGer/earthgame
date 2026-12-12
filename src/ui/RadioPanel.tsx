/**
 * §167 电台字幕条（AAA 红牌7：叙事要有人物）。左下角电影字幕：角色名+身份+台词。
 * 纯 CSS/Tailwind + framer-motion；data-walk-hide 使 WALK/Hero Shot 时让位。
 */
import { AnimatePresence, motion } from 'framer-motion'
import { useGame } from '../store/useStore'

export default function RadioPanel() {
  const radio = useGame((s) => s.radio)
  const started = useGame((s) => s.started)
  const view = useGame((s) => s.view)
  if (!started || view !== 'game' || !radio) return null
  return (
    <AnimatePresence>
      <motion.div
        key={radio.text}
        data-walk-hide
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.5 }}
        className="pointer-events-none absolute left-4 bottom-[190px] z-20 max-w-[420px] max-lg:hidden"
      >
        <div className="holo-panel holo-cut scanlines px-3.5 py-2.5 border-l-2 border-l-[#ffd9a0]">
          <div className="flex items-baseline gap-2">
            <span className="text-[12px] font-bold tracking-[0.14em] text-[#ffd9a0]">{radio.speaker}</span>
            <span className="text-[9px] tracking-[0.2em] text-[#7fb4cc]">{radio.role} · 电台</span>
          </div>
          <div className="mt-1 text-[11px] leading-relaxed text-[#dff6ff]">{radio.text}</div>
        </div>
      </motion.div>
    </AnimatePresence>
  )
}