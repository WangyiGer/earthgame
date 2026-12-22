import { useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { useShallow } from 'zustand/react/shallow'
import { buildTaskViews, type BuildTaskUiStatus } from '../game/buildQueue'
import { rushQuote, type RushFailReason } from '../game/dispatch'
import { useGame } from '../store/useStore'

/** DEV 渲染计数：e2e-n01 用它验证「无关状态变化不触发重渲染」 */
let renderCount = 0

const STATUS_META: Record<
  BuildTaskUiStatus,
  { label: string; className: string; bar: string }
> = {
  active: {
    label: '施工中',
    className: 'text-ok border-ok/27 bg-ok/5',
    bar: 'bg-ok',
  },
  awaiting_workers: {
    label: '工位已满',
    className: 'text-gold border-gold/27 bg-gold/5',
    bar: 'bg-gold',
  },
  awaiting_materials: {
    label: '缺料',
    className: 'text-danger border-danger/27 bg-danger/5',
    bar: 'bg-danger',
  },
  awaiting_repair: {
    label: '设施损坏',
    className: 'text-danger border-danger/40 bg-danger/10',
    bar: 'bg-danger',
  },
  repairing: {
    label: '维修中',
    className: 'text-gold border-gold/27 bg-gold/5',
    bar: 'bg-gold',
  },
  paused: {
    label: '已暂停',
    className: 'text-ink-muted border-ink-muted/27 bg-ink-muted/5',
    bar: 'bg-ink-muted',
  },
}

/** 赶工不可用原因（与 dispatch.rushQuote 的 reason 一一对应） */
const RUSH_REASON: Record<RushFailReason, string> = {
  task_not_found: '任务已不存在',
  paused: '任务已暂停',
  already_done: '进度已到顶，等结算',
  awaiting_repair: '设施受损，先维修',
  awaiting_workers: '施工队不足，赶工不绕过工位',
  insufficient_materials: '缺料，先补料',
  insufficient_credits: '拨款不足',
}

/**
 * 工业建造队列（阶段 E · E1）
 * 全局一条队列；调度按星球工位在 buildQueue.ts 内完成。
 * 进度只读 task.workDone / workRequired，不读 facility.phase。
 */
export default function BuildQueuePanel() {
  // N-01：只订阅派生视图真正用到的 4 个值。原先 `useGame()` 全量订阅会让
  // 每次 set（day / log / speed / cinematicPhase…）都重渲染整个队列面板。
  const { facilities, buildQueue, alloy, components, credits } = useGame(
    useShallow((s) => ({
      facilities: s.facilities,
      buildQueue: s.buildQueue,
      alloy: s.resources.alloy,
      components: s.resources.components,
      credits: s.resources.credits,
    })),
  )
  const cancel = useGame((s) => s.cancelBuildTask)
  const toggle = useGame((s) => s.toggleBuildTaskPause)
  const rush = useGame((s) => s.rushTask)
  const [confirmId, setConfirmId] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<string | null>(null)
  const views = buildTaskViews({ facilities, buildQueue, resources: { alloy, components } })

  if (import.meta.env.DEV) {
    renderCount += 1
    ;(window as unknown as { __bqRenders?: number }).__bqRenders = renderCount
  }

  if (!views.length) return null

  const onCancel = (id: string) => {
    const result = cancel(id)
    setConfirmId(null)
    if (result.ok && result.refund) {
      setFeedback(`已取消，返还 ${result.refund.credits}₵ / ${result.refund.alloy} 合金 / ${result.refund.components} 组件`)
    } else if (!result.ok) {
      setFeedback(`取消失败：${result.reason}`)
    }
    window.setTimeout(() => setFeedback(null), 2600)
  }

  const onRush = (id: string) => {
    const result = rush(id)
    setFeedback(result.ok ? `赶工完成：推进 ${result.days} 天工时（−${result.cost}₵）` : `赶工失败：${RUSH_REASON[result.reason]}`)
    window.setTimeout(() => setFeedback(null), 2600)
  }

  return (
    <motion.div
      initial={{ x: 30, opacity: 0 }}
      animate={{ x: 0, opacity: 1 }}
      data-walk-hide
      data-testid="build-queue-panel"
      className="absolute right-4 top-[104px] z-20 w-[292px] max-lg:right-2 max-lg:top-[88px] max-md:w-[min(292px,calc(100vw-16px))] holo-panel holo-cut scanlines px-3 py-2.5"
    >
      <div className="flex items-center justify-between">
        <div>
          <div className="holo-title">INDUSTRIAL QUEUE</div>
          <div className="mt-1 text-[13px] font-bold tracking-[0.15em] text-ink">建造队列</div>
        </div>
        <span className="font-mono-num text-xs text-accent-2">{views.length} JOBS</span>
      </div>

      <div className="mt-2 max-h-[36vh] space-y-1.5 overflow-y-auto pr-0.5">
        <AnimatePresence initial={false}>
          {views.map((v) => {
            const meta = STATUS_META[v.status]
            const isConfirm = confirmId === v.task.id
            const quote = rushQuote(
              { facilities, buildQueue, resources: { credits, alloy, components } },
              v.task.id,
            )
            const rushHint = quote.ok
              ? `赶工：立即推进 ${quote.days} 天工时，耗 ${quote.cost}₵` +
                (quote.alloy > 0 ? ` + 合金 ${quote.alloy.toFixed(1)}` : '') +
                (quote.components > 0 ? ` + 组件 ${quote.components.toFixed(1)}` : '')
              : RUSH_REASON[quote.reason ?? 'task_not_found']
            return (
              <motion.div
                key={v.task.id}
                layout
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, x: 16 }}
                className="rounded border border-accent/13 bg-surface/80 px-2 py-1.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="truncate text-xs font-semibold text-ink">{v.name}</div>
                    <div className="mt-0.5 text-xs text-ink-muted">
                      {v.task.actionType === 'build'
                        ? '新建'
                        : v.task.actionType === 'repair'
                          ? '计划维修'
                          : `升级 → L${v.task.targetLevel ?? 2}`}
                      <span className="mx-1 opacity-40">·</span>
                      {Math.round(v.progress * 100)}%
                    </div>
                  </div>
                  <span className={`shrink-0 rounded border px-1.5 py-0.5 text-xs tracking-[0.08em] ${meta.className}`}>
                    {meta.label}
                  </span>
                </div>

                <div className="mt-1.5 h-1 overflow-hidden rounded bg-black/50">
                  <div className={`h-full transition-[width] ${meta.bar}`} style={{ width: `${Math.round(v.progress * 100)}%` }} />
                </div>

                <div className="mt-1 flex items-center justify-between gap-2">
                  <span className={`text-xs ${v.missingWorkers ? 'text-gold' : 'text-ink-muted'}`}>
                    工位 {v.assignedWorkers}/{v.task.workersRequired}
                    {v.missingWorkers ? ` · 缺 ${v.missingWorkers}` : ''}
                  </span>
                  <span className="flex gap-1">
                    <button
                      type="button"
                      data-testid={`rush-${v.task.id}`}
                      disabled={!quote.ok}
                      onClick={() => onRush(v.task.id)}
                      title={rushHint}
                      className="holo-btn rounded px-1.5 py-0.5 text-xs text-ink-dim disabled:opacity-40"
                    >
                      赶工 {quote.cost}₵
                    </button>
                    <button
                      type="button"
                      onClick={() => toggle(v.task.id)}
                      className="holo-btn rounded px-1.5 py-0.5 text-xs text-ink-dim"
                    >
                      {v.status === 'paused' ? '继续' : '暂停'}
                    </button>
                    {isConfirm ? (
                      <>
                        <button
                          type="button"
                          onClick={() => onCancel(v.task.id)}
                          className="holo-btn rounded border-danger/40 px-1.5 py-0.5 text-xs text-danger"
                        >
                          确认取消
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmId(null)}
                          className="holo-btn rounded px-1.5 py-0.5 text-xs text-ink-muted"
                        >
                          ✕
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmId(v.task.id)}
                        className="holo-btn rounded px-1.5 py-0.5 text-xs text-ink-dim"
                      >
                        取消
                      </button>
                    )}
                  </span>
                </div>

                {(v.missingAlloy > 0 || v.missingComponents > 0) && (
                  <div className="mt-1 text-xs text-danger">
                    缺料：{v.missingAlloy > 0 ? `合金 ${v.missingAlloy.toFixed(1)}` : ''}
                    {v.missingAlloy > 0 && v.missingComponents > 0 ? ' · ' : ''}
                    {v.missingComponents > 0 ? `组件 ${v.missingComponents.toFixed(1)}` : ''}
                  </div>
                )}
              </motion.div>
            )
          })}
        </AnimatePresence>
      </div>

      {feedback && <div className="mt-2 border-t border-accent/13 pt-1.5 text-xs text-gold">{feedback}</div>}
    </motion.div>
  )
}
