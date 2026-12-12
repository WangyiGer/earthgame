/**
 * §174 叙事DoD · 停转窗口两难选择（牺牲场景）。
 * CH.5 停转后弹出一次：保地下城 vs 保发动机，永久后果（store.makeChoice）。
 * 选择后收起；后果乘数在 engine 生效，电台播牺牲反应。
 */
import { AnimatePresence, motion } from 'framer-motion'
import { useGame } from '../store/useStore'
import { CRISIS_CHOICE } from '../game/choices'

export default function ChoicePanel() {
  const chapter = useGame((s) => s.chapter)
  const stopped = useGame((s) => s.milestones.stoppedRotation)
  const choice = useGame((s) => s.milestones.choice)
  const started = useGame((s) => s.started)
  const view = useGame((s) => s.view)
  const makeChoice = useGame((s) => s.makeChoice)
  const departed = useGame((s) => s.milestones.departed)
  const cinematic = useGame((s) => s.cinematic)

  // 停转窗口已过（启航）或正有过场演出时收起，避免遮挡结局/过场交互
  const show = started && view === 'game' && stopped && chapter >= 5 && !choice && !departed && !cinematic
  return (
    <AnimatePresence>
      {show && (
        <motion.div
          data-testid="choice-panel"
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0 }}
          className="pointer-events-auto fixed inset-x-0 bottom-24 z-[70] mx-auto w-[560px] max-w-[92vw] rounded-lg border border-[#ff6a1a]/60 bg-[#0a121c]/95 p-5 backdrop-blur"
        >
          <div className="text-[10px] tracking-[0.4em] text-[#ff6a1a]">CRISIS DECISION · 停转窗口</div>
          <div className="mt-1 text-[14px] font-bold text-[#ffe7c4]">{CRISIS_CHOICE.prompt}</div>
          <div className="mt-3 grid grid-cols-2 gap-3">
            {CRISIS_CHOICE.options.map((o) => (
              <button
                key={o.id}
                data-testid={`choice-${o.id}`}
                onClick={() => makeChoice(o.id)}
                className="holo-btn holo-cut rounded border border-[#2c4356] p-3 text-left transition-colors hover:border-[#ffb545]"
              >
                <div className="text-[13px] font-bold text-[#dff6ff]">{o.title}</div>
                <div className="mt-1 text-[10px] text-[#7cffc4]">{o.desc}</div>
                <div className="mt-1 text-[10px] text-[#ff8a80]">牺牲：{o.sacrifice}</div>
              </button>
            ))}
          </div>
          <div className="mt-2 text-[9px] tracking-[0.14em] text-[#5c7a92]">此决定造成永久后果，无法撤销。</div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}