import { useState } from 'react'
import { useShallow } from 'zustand/react/shallow'
import {
  PROCURE_QUOTA_PER_CHAPTER,
  PROCURE_UNIT_PRICE,
  procureQuote,
  type ProcureFailReason,
  type ProcureKey,
} from '../game/dispatch'
import { useGame } from '../store/useStore'

const ITEMS: { key: ProcureKey; name: string; unit: string }[] = [
  { key: 'alloy', name: '合金', unit: 't' },
  { key: 'components', name: '组件', unit: '件' },
]

const REASON_TEXT: Record<ProcureFailReason, string> = {
  invalid_amount: '数量无效',
  quota_exhausted: '本章配额已用尽',
  storage_full: '仓库已满，先扩建仓储',
  insufficient_credits: '拨款不足',
}

/**
 * 后勤调度 · 采购（下一阶段「后期调度闭环」）
 * ---------------------------------------------------------------
 * 用拨款向 UEG 采购合金 / 组件，解决「后期拨款无去向」与「卡料只能干等」。
 * 约束全部来自 src/game/dispatch 的纯函数：每章配额、仓储余量封顶、
 * 单价高于返航卸货价（无套利）。这里只做展示与点击。
 */
export default function DispatchPanel() {
  const { credits, alloy, components, capAlloy, capComponents, dispatch, chapter, mode } = useGame(
    useShallow((s) => ({
      credits: s.resources.credits,
      alloy: s.resources.alloy,
      components: s.resources.components,
      capAlloy: s.capacities.alloy,
      capComponents: s.capacities.components,
      dispatch: s.dispatch,
      chapter: s.chapter,
      mode: s.mode,
    })),
  )
  const procure = useGame((s) => s.procure)
  const [feedback, setFeedback] = useState<string | null>(null)

  const onBuy = (key: ProcureKey) => {
    const result = procure(key)
    setFeedback(
      result.ok
        ? `已采购 ${result.amount}（−${result.cost}₵）`
        : `采购失败：${REASON_TEXT[result.reason]}`,
    )
    window.setTimeout(() => setFeedback(null), 2600)
  }

  return (
    <div className="space-y-2" data-testid="dispatch-panel">
      <div className="text-xs tracking-[0.12em] text-ink-faint">
        UEG 应急采购 · 拨款 {Math.floor(credits)}₵
      </div>
      {ITEMS.map(({ key, name, unit }) => {
        const q = procureQuote(
          {
            resources: { credits, alloy, components },
            capacities: { alloy: capAlloy, components: capComponents },
            dispatch,
            chapter,
            mode,
          },
          key,
        )
        const quota = PROCURE_QUOTA_PER_CHAPTER[key]
        return (
          <div key={key} className="rounded border border-line px-2 py-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-ink">
                {name}
                <span className="ml-1 text-ink-faint">
                  {PROCURE_UNIT_PRICE[key]}₵/{unit}
                </span>
              </span>
              <button
                type="button"
                data-testid={`procure-${key}`}
                disabled={!q.ok}
                onClick={() => onBuy(key)}
                title={q.ok ? `采购 ${q.amount}${unit}，花费 ${q.cost}₵` : REASON_TEXT[q.reason ?? 'invalid_amount']}
                className="holo-btn rounded px-2 py-1 text-xs disabled:opacity-40"
              >
                采购 +{q.amount}
                {unit}（−{q.cost}₵）
              </button>
            </div>
            <div className="mt-1 flex items-center justify-between text-xs text-ink-muted">
              <span>
                本章配额 {Math.max(0, Math.floor(q.quotaLeft))}/{quota}
                {unit}
              </span>
              <span className={q.storageLeft <= 0 ? 'text-danger' : 'text-ink-faint'}>
                仓储余量 {Math.max(0, Math.floor(q.storageLeft))}
                {unit}
              </span>
            </div>
          </div>
        )
      })}
      <div className="text-xs leading-relaxed text-ink-faint">
        采购价高于返航卸货价，只用于救急；配额每章重置。施工中的任务可在建造队列里「赶工」。
      </div>
      {feedback && <div className="border-t border-line pt-1.5 text-xs text-gold">{feedback}</div>}
    </div>
  )
}
