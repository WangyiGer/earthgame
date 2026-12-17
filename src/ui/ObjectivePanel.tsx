import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { useShallow } from 'zustand/react/shallow'
import { useGame } from '../store/useStore'
import { missionView } from '../game/objectives'
import type { MissionStepView } from '../game/objectives'
import type { ResourceKey } from '../game/types'
import { fmtThrust, rewardChips, stepProgressText, stepRatio } from './hudHelpers'
import { Icon } from './icons'
import { ProgressBar, Tag, cx } from './primitives'

/** 资源奖励 chip 颜色 → 语义 token */
const REWARD_COLOR: Record<string, string> = {
  credits: 'var(--color-gold)',
  alloy: 'var(--color-amber)',
  water: 'var(--color-accent-2)',
  he3: 'var(--color-accent)',
  components: 'var(--color-violet)',
  power: 'var(--color-ok)',
  crew: 'var(--color-ink)',
}

function RewardChips({ reward, label }: { reward: Partial<Record<ResourceKey, number>>; label?: string }) {
  const chips = rewardChips(reward)
  if (!chips.length) return null
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      {label && <span className="text-xs tracking-[0.16em] text-ink-faint">{label}</span>}
      {chips.map((c) => {
        const color = REWARD_COLOR[c.key] ?? c.color
        return (
          <span
            key={c.key}
            className="rounded-sm border px-1.5 py-0.5 font-mono-num text-xs leading-none"
            style={{ color, borderColor: `${color}55`, background: `${color}14` }}
          >
            {c.text}
          </span>
        )
      })}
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
      className={cx(
        'relative flex items-start gap-2 rounded-sm px-1.5 py-1 transition-colors',
        doneEffective
          ? 'opacity-55'
          : isNext
            ? 'bg-gold/6 shadow-[inset_2px_0_0_rgba(255,217,160,0.75)]'
            : 'opacity-80',
      )}
    >
      {/* 序号 / 完成状态 */}
      <span
        className={cx(
          'mt-[1px] flex h-4 w-4 shrink-0 items-center justify-center rounded-full border font-mono-num text-xs leading-none',
          doneEffective
            ? 'border-ok/40 text-ok'
            : isNext
              ? 'border-gold text-gold'
              : 'border-ink-faint/40 text-ink-muted',
        )}
      >
        {doneEffective ? <Icon name="check" className="h-2.5 w-2.5" /> : index + 1}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-2">
          <span
            className={cx(
              'truncate text-xs',
              doneEffective
                ? 'text-ink-dim line-through decoration-ok/30'
                : isNext
                  ? 'font-semibold text-gold-2'
                  : 'text-ink-2',
            )}
          >
            {step.title}
            {!doneEffective && step.kind === 'thrust' && (
              <span className="ml-1 font-mono-num text-xs text-accent">{fmtThrust(value)}%</span>
            )}
          </span>
          {!doneEffective && (
            <span className="shrink-0 font-mono-num text-xs text-ink-muted">{stepProgressText(step, value)}</span>
          )}
          {doneEffective && !done && <span className="shrink-0 text-xs tracking-widest text-gold">待结算</span>}
        </div>
        {showProgress && (
          <ProgressBar className="mt-1" trackClassName="h-[3px] bg-bg/60" value={ratio} />
        )}
        {isNext && step.hint && (
          <div className="mt-0.5 hidden text-xs leading-snug text-ink-muted sm:block">{step.hint}</div>
        )}
      </div>
      <RewardChips reward={step.reward} />
    </div>
  )
}

/**
 * 当前指令面板（重构阶段 3）：章节进度条 + 可折叠步骤列表 + 停转窗口硬提醒。
 * useShallow 细选状态；字符图标（✓ ▾ ⚠ ▸ ◆ ◇）改 SVG Icon；hex 面色改语义 token。
 * 保留 e2e 契约：data-testid="objective-toggle" / "stop-window-warning"。
 */
export default function ObjectivePanel() {
  const { started, view, mode, chapter, day, milestones, facilities } = useGame(
    useShallow((s) => ({
      started: s.started,
      view: s.view,
      mode: s.mode,
      chapter: s.chapter,
      day: s.day,
      milestones: s.milestones,
      facilities: s.facilities,
    })),
  )
  const [collapsed, setCollapsed] = useState(true)
  const navBlocked = mode === 'campaign' && chapter >= 7 && milestones.stellarNavBlocked
  const mv = missionView(useGame.getState())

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
        className="pointer-events-auto mx-auto flex w-fit items-center gap-3 rounded border border-violet/27 bg-violet/10 px-3.5 py-1.5 backdrop-blur-md"
      >
        <span className="flex items-center gap-1.5 text-xs tracking-[0.16em] text-violet">
          <Icon name="cube" className="h-3.5 w-3.5" />
          沙盒模式
        </span>
        <span className="h-3 w-px bg-violet/20" />
        <span className="text-xs tracking-[0.1em] text-ink-muted">全章节解锁 · 事件关闭 · 自由建造</span>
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
    !milestones.stoppedRotation &&
    !milestones.badEnding &&
    (chapter === 4 || chapter === 5) &&
    !facilities.some((f) => f.defId === 'earth_ark')
  return (
    <motion.div
      initial={{ y: -14, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ duration: 0.35 }}
      className="holo-panel holo-corner holo-cut scanlines pointer-events-auto w-full overflow-hidden border-accent/24"
    >
      {/* 头部（点击折叠） */}
      <button
        data-testid="objective-toggle"
        onClick={() => setCollapsed((c) => !c)}
        className="flex w-full items-center gap-2.5 px-3 py-1.5 text-left transition-colors hover:bg-accent/5"
        aria-expanded={!collapsed}
        title={collapsed ? '展开当前指令' : '折叠当前指令'}
      >
        <span className="rounded-sm border border-accent/33 bg-accent/7 px-1.5 py-0.5 font-mono-num text-xs font-bold leading-none tracking-[0.12em] text-accent">
          CH.{String(chapter).padStart(2, '0')}
        </span>
        <span className="text-[13px] font-bold tracking-[0.08em] text-ink">{plan.name}</span>
        <span className="hidden font-mono-num text-xs tracking-[0.16em] text-ink-faint sm:inline">{plan.en}</span>
        <span className="ml-auto flex items-center gap-2">
          <span className="font-mono-num text-xs text-gold">
            {mv.doneCount}/{mv.total}
          </span>
          <ProgressBar
            className="hidden w-[74px] sm:block"
            trackClassName="h-[3px] bg-bg/60"
            value={pct / 100}
            label="章节进度"
          />
          <Icon
            name="chevron-down"
            className={cx('h-3.5 w-3.5 text-ink-muted transition-transform', !collapsed && 'rotate-180')}
          />
        </span>
      </button>

      {stopRisk && (
        <div
          data-testid="stop-window-warning"
          className="flex items-start gap-2 border-t border-danger/25 bg-danger/10 px-3 py-1.5"
        >
          <Icon name="warning" className="mt-0.5 h-3.5 w-3.5 shrink-0 text-danger" />
          <span className="flex-1 text-xs leading-relaxed text-danger/90">
            <b className="font-semibold text-ink">停转窗口：</b>领航员号方舟尚未开工。 CH.5
            结束前必须放下龙骨，否则战役失败。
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
            <div className="space-y-[3px] border-t border-accent/12 px-2 pb-1.5 pt-1">
              {mv.steps.map((item, i) => (
                <StepRow key={item.step.id} item={item} index={i} isNext={next?.step.id === item.step.id} />
              ))}
            </div>

            {/* 当前步骤提示 + 章节奖励 */}
            <div className="space-y-1 border-t border-accent/12 bg-black/20 px-3 py-1.5">
              {next ? (
                <div className="flex items-start gap-1.5">
                  <span className="mt-[1px] flex shrink-0 items-center gap-1 text-xs text-gold">
                    <Icon name="chevron-right" className="h-3.5 w-3.5" />
                    当前指令
                  </span>
                  <span className="flex-1 text-xs leading-relaxed text-ink-2">{next.step.tip ?? next.step.hint}</span>
                  <span className="shrink-0 font-mono-num text-xs text-ink-faint">T+{Math.floor(day)}d</span>
                </div>
              ) : navBlocked ? (
                <div className="flex items-start gap-1.5">
                  <span className="mt-[1px] flex shrink-0 items-center gap-1 text-xs text-danger">
                    <Icon name="warning" className="h-3.5 w-3.5" />
                    启航前置
                  </span>
                  <span className="flex-1 text-xs leading-relaxed text-danger/90">
                    需要先研发恒星际导航科技，方可点燃启航结局。
                  </span>
                  <span className="shrink-0 font-mono-num text-xs text-ink-faint">T+{Math.floor(day)}d</span>
                </div>
              ) : (
                <div className="flex items-center gap-1.5 text-xs tracking-[0.1em] text-ok">
                  <Icon name="check" className="h-3.5 w-3.5" />
                  本章目标全部达成，结算中…
                </div>
              )}
              <div className="flex items-center justify-between gap-2">
                <RewardChips reward={plan.reward} label="章节奖励" />
                {mv.allDone && <Tag tone="ok">READY TO ADVANCE</Tag>}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 折叠态：单行下一步 */}
      {collapsed && next && (
        <div className="flex items-center gap-1.5 border-t border-accent/12 bg-black/15 px-3 py-1">
          <Icon name="chevron-right" className="h-3.5 w-3.5 shrink-0 text-gold" />
          <span className="truncate text-xs text-ink-2">{next.step.title}</span>
          <span className="ml-auto shrink-0 font-mono-num text-xs text-ink-muted">
            {stepProgressText(next.step, next.value)}
          </span>
        </div>
      )}
    </motion.div>
  )
}