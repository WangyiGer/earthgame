import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { useGame } from '../store/useStore'
import { missionView } from '../game/objectives'
import type { MissionStepView } from '../game/objectives'
import type { ResourceKey } from '../game/types'
import {
  fmtThrust,
  rewardChips,
  stepProgressText,
  stepRatio,
} from './hudHelpers'

const REWARD_COLOR: Record<string, string> = {
  credits: '#ffd9a0',
  alloy: '#ffb066',
  water: '#7cc8ff',
  he3: '#35e0ff',
  components: '#c79bff',
  power: '#d7f566',
  crew: '#eafcff',
}

function RewardChips({ reward, label }: { reward: Partial<Record<ResourceKey, number>>; label?: string }) {
  const chips = rewardChips(reward)
  if (!chips.length) return null
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      {label && <span className="text-[9px] tracking-[0.18em] text-[#6f97ab]">{label}</span>}
      {chips.map((c) => (
        <span
          key={c.key}
          className="rounded-sm border px-1 py-[1px] font-mono-num text-[9px] leading-none"
          style={{
            color: REWARD_COLOR[c.key] ?? c.color,
            borderColor: `${REWARD_COLOR[c.key] ?? c.color}55`,
            background: `${REWARD_COLOR[c.key] ?? c.color}14`,
          }}
        >
          {c.text}
        </span>
      ))}
    </span>
  )
}

function StepRow({ item, index, isNext }: { item: MissionStepView; index: number; isNext: boolean }) {
  const { step, value, done } = item
  const satisfiedNotDone = !done && value >= step.target
  const doneEffective = done || satisfiedNotDone
  const ratio = stepRatio(step, value)
  const showProgress = !doneEffective && ratio > 0

  return (
    <div
      className={`relative flex items-start gap-2 rounded-sm px-1.5 py-1 transition-colors ${
        doneEffective
          ? 'opacity-55'
          : isNext
            ? 'bg-[#ffd9a010] shadow-[inset_2px_0_0_rgba(255,217,160,0.75)]'
            : 'opacity-80'
      }`}
    >
      {/* 序号/状态 */}
      <span
        className={`mt-[1px] flex h-[15px] w-[15px] shrink-0 items-center justify-center rounded-full border text-[9px] font-mono-num ${
          doneEffective
            ? 'border-[#7cffb255] text-[#7cffb2]'
            : isNext
              ? 'border-[#ffd9a0] text-[#ffd9a0]'
              : 'border-[#5f829966] text-[#8fb8cc]'
        }`}
      >
        {doneEffective ? '✓' : index + 1}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-2">
          <span
            className={`truncate text-[11px] ${
              doneEffective
                ? 'text-[#9fc4d4] line-through decoration-[#7cffb244]'
                : isNext
                  ? 'font-semibold text-[#ffe7c4]'
                  : 'text-[#bfe8ff]'
            }`}
          >
            {step.title}
            {!doneEffective && step.kind === 'thrust' && (
              <span className="ml-1 font-mono-num text-[10px] text-[#35e0ff]">{fmtThrust(value)}%</span>
            )}
          </span>
          {!doneEffective && (
            <span className="shrink-0 font-mono-num text-[10px] text-[#8fb8cc]">{stepProgressText(step, value)}</span>
          )}
          {doneEffective && !done && <span className="shrink-0 text-[9px] tracking-widest text-[#ffd9a0]">待结算</span>}
        </div>
        {showProgress && (
          <div className="mt-1 h-[3px] w-full overflow-hidden rounded bg-black/50">
            <div
              className="h-full rounded bg-gradient-to-r from-[#35e0ff] to-[#ffd9a0]"
              style={{ width: `${Math.round(ratio * 100)}%` }}
            />
          </div>
        )}
        {isNext && step.hint && (
          <div className="mt-0.5 hidden text-[9px] leading-snug text-[#7fb4cc] sm:block">{step.hint}</div>
        )}
      </div>
      <RewardChips reward={step.reward} />
    </div>
  )
}

export default function ObjectivePanel() {
  const state = useGame()
  const { started, view, mode, chapter, day } = state
  const [collapsed, setCollapsed] = useState(true)
  const navBlocked =
    state.mode === 'campaign' && state.chapter >= 7 && state.milestones.stellarNavBlocked
  const mv = missionView(state)

  // 窄屏自动折叠
  useEffect(() => {
    if (typeof window === 'undefined') return
    const mq = window.matchMedia('(max-width: 1100px)')
    const onChange = (e: MediaQueryListEvent) => {
      if (e.matches) setCollapsed(true)
    }
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])

  // 每章默认只展示下一步；启航阻塞等关键异常自动展开，避免玩家漏看前置条件。
  useEffect(() => {
    setCollapsed(!navBlocked)
  }, [chapter, navBlocked])

  if (!started || view !== 'game') return null
  if (mode === 'sandbox') {
    return (
      <motion.div
        initial={{ y: -12, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        className="pointer-events-auto mx-auto flex w-fit items-center gap-3 rounded border border-[#c79bff44] bg-[#160c26cc] px-3.5 py-1.5 backdrop-blur-md"
      >
        <span className="text-[11px] tracking-[0.24em] text-[#c79bff]">◇ 沙盒模式</span>
        <span className="h-3 w-px bg-[#c79bff33]" />
        <span className="text-[10px] tracking-[0.14em] text-[#8fb8cc]">全章节解锁 · 事件关闭 · 自由建造</span>
      </motion.div>
    )
  }

  const plan = mv.plan
  if (!plan) return null
  const next = mv.next
  const pct = mv.total > 0 ? Math.round((mv.doneCount / mv.total) * 100) : 0
  // §286 停转窗口硬提醒：方舟 CH.4 解锁，CH.5 结束前未开工 → 坏结局。
  // 放在折叠头之外，折叠态也必须看见，避免玩家把「先推主线」当成安全策略。
  const stopRisk =
    mode === 'campaign' &&
    !state.milestones.stoppedRotation &&
    !state.milestones.badEnding &&
    (chapter === 4 || chapter === 5) &&
    !state.facilities.some((f) => f.defId === 'earth_ark')
  return (
    <motion.div
      initial={{ y: -14, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ duration: 0.35 }}
      className="holo-panel holo-corner holo-cut scanlines pointer-events-auto w-full overflow-hidden border-[#35e0ff3d]"
    >
      {/* 头部（点击折叠） */}
      <button
        data-testid="objective-toggle"
        onClick={() => setCollapsed((c) => !c)}
        className="flex w-full items-center gap-2.5 px-3 py-1.5 text-left transition-colors hover:bg-[#35e0ff0a]"
        aria-expanded={!collapsed}
        title={collapsed ? '展开当前指令' : '折叠当前指令'}
      >
        <span className="rounded-sm border border-[#35e0ff55] bg-[#35e0ff12] px-1.5 py-[1px] font-mono-num text-[10px] font-bold tracking-widest text-[#35e0ff]">
          CH.{String(chapter).padStart(2, '0')}
        </span>
        <span className="text-[12px] font-bold tracking-[0.1em] text-white">{plan.name}</span>
        <span className="hidden text-[9px] tracking-[0.22em] text-[#5f8299] sm:inline">{plan.en}</span>
        <span className="ml-auto flex items-center gap-2">
          <span className="font-mono-num text-[11px] text-[#ffd9a0]">
            {mv.doneCount}/{mv.total}
          </span>
          <span className="hidden h-[3px] w-[74px] overflow-hidden rounded bg-black/50 sm:block">
            <motion.span
              className="block h-full bg-gradient-to-r from-[#35e0ff] to-[#7cffb2]"
              animate={{ width: `${pct}%` }}
              transition={{ duration: 0.5 }}
            />
          </span>
          <span className={`text-[9px] text-[#7fb4cc] transition-transform ${collapsed ? '' : 'rotate-180'}`}>▾</span>
        </span>
      </button>

      {stopRisk && (
        <div
          data-testid="stop-window-warning"
          className="flex items-start gap-2 border-t border-[#ff6a5f3d] bg-[#2a0806]/80 px-3 py-1.5"
        >
          <span className="mt-[1px] text-[10px] text-[#ff8a7f]">⚠</span>
          <span className="flex-1 text-[10px] leading-relaxed text-[#ffb4ac]">
            <b className="font-semibold text-[#ffd9d5]">停转窗口：</b>领航员号方舟尚未开工。
            CH.5 结束前必须放下龙骨，否则战役失败。
          </span>
        </div>
      )}

      <AnimatePresence initial={false}>
        {!collapsed && (
          <motion.div
            key="body"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.22 }}
            className="overflow-hidden"
          >
            <div className="space-y-[3px] border-t border-[#35e0ff1f] px-2 pb-1.5 pt-1">
              {mv.steps.map((item, i) => (
                <StepRow key={item.step.id} item={item} index={i} isNext={next?.step.id === item.step.id} />
              ))}
            </div>

            {/* 当前步骤提示 + 章节奖励 */}
            <div className="space-y-1 border-t border-[#35e0ff1f] bg-black/20 px-3 py-1.5">
              {next ? (
                <div className="flex items-start gap-1.5">
                  <span className="mt-[1px] text-[9px] text-[#ffd9a0]">▸ 当前指令</span>
                  <span className="flex-1 text-[10px] leading-relaxed text-[#bfe8ff]">{next.step.tip ?? next.step.hint}</span>
                  <span className="shrink-0 font-mono-num text-[9px] text-[#6f97ab]">T+{Math.floor(day)}d</span>
                </div>
              ) : navBlocked ? (
                <div className="flex items-start gap-1.5">
                  <span className="mt-[1px] text-[9px] text-[#ff8a8a]">⚠ 启航前置</span>
                  <span className="flex-1 text-[10px] leading-relaxed text-[#ffb4b4]">需要先研发恒星际导航科技，方可点燃启航结局。</span>
                  <span className="shrink-0 font-mono-num text-[9px] text-[#6f97ab]">T+{Math.floor(day)}d</span>
                </div>
              ) : (
                <div className="text-[10px] tracking-[0.16em] text-[#7cffb2]">◆ 本章目标全部达成，结算中…</div>
              )}
              <div className="flex items-center justify-between gap-2">
                <RewardChips reward={plan.reward} label="章节奖励" />
                {mv.allDone && <span className="text-[9px] text-[#7cffb2]">READY TO ADVANCE</span>}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 折叠态：单行下一步 */}
      {collapsed && next && (
        <div className="flex items-center gap-1.5 border-t border-[#35e0ff1f] bg-black/15 px-3 py-1">
          <span className="text-[9px] text-[#ffd9a0]">▸</span>
          <span className="truncate text-[12px] text-[#bfe8ff]">{next.step.title}</span>
          <span className="ml-auto shrink-0 font-mono-num text-[9px] text-[#8fb8cc]">{stepProgressText(next.step, next.value)}</span>
        </div>
      )}
    </motion.div>
  )
}
