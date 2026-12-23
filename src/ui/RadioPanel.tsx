/**
 * §167 电台字幕条（AAA 红牌7：叙事要有人物）。角色名+身份+台词。
 * 阶段 CS 移至右下角（与左下小地图对称，避开左下小地图、底部中央 PlayerHUD 提示与「进入行走 · V」按钮）。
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
    // 阶段 CV：mode="wait" 保证上一条字幕完全退出后下一条才进入——
    // 旧默认 sync 模式下连续切章/读档会同时挂载多个 fixed bottom-28 right-4 节点，同坐标叠字重影。
    <AnimatePresence mode="wait">
      <motion.div
        key={radio.text}
        data-radio-line="1"
        data-walk-hide
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.5 }}
        className="pointer-events-none fixed bottom-28 right-4 z-20 w-[340px] max-w-[calc(100vw-360px)] max-lg:hidden"
      >
        <div className="holo-panel holo-cut scanlines px-3.5 py-2.5 border-l-2 border-l-gold">
          <div className="flex items-baseline gap-2">
            <span className="text-[12px] font-bold tracking-[0.14em] text-gold">{radio.speaker}</span>
            <span className="text-xs tracking-[0.2em] text-ink-muted">{radio.role} · 电台</span>
          </div>
          <div className="mt-1 text-xs leading-relaxed text-ink">{radio.text}</div>
        </div>
      </motion.div>
    </AnimatePresence>
  )
}