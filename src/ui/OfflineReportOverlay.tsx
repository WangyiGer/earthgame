import { useEffect } from 'react'
import { motion } from 'framer-motion'
import { RESOURCE_META } from '../game/constants'
import { useGame } from '../store/useStore'

function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = s % 60
  if (h > 0) return `${h}h ${m}m`
  if (m > 0) return `${m}m ${sec}s`
  return `${sec}s`
}

/**
 * 离线收益报告（阶段 D · 借鉴 SpaceCompany 的 offline gains 模式）
 * 只展示纯函数 offline.ts 算出的结果；关闭后由 store 恢复 1× 流速。
 */
export default function OfflineReportOverlay() {
  const started = useGame((s) => s.started)
  const report = useGame((s) => s.offlineReport)
  const dismiss = useGame((s) => s.dismissOfflineReport)
  const badEnding = useGame((s) => !!s.milestones?.badEnding)

  useEffect(() => {
    if (!report || badEnding) return
    document.exitPointerLock?.()
  }, [report, badEnding])

  // 阶段 CW：坏结局终局屏（z-120）之上绝不再渲染 z-70 的隐形离线报告弹窗（防玩家看不见弹窗但 inputOwner 被吞成 'none'）
  if (!started || !report || badEnding) return null

  const gains = Object.entries(report.gains)

  return (
    <div data-testid="offline-report-overlay" className="absolute inset-0 z-[70] grid place-items-center bg-bg/75 p-4">
      <motion.div
        initial={{ opacity: 0, y: 14, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.28 }}
        className="holo-panel holo-cut scanlines w-[min(94vw,640px)] border-accent/33 p-6"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="holo-title">MISSION CONTROL · OFFLINE REPORT</div>
            <div className="mt-2 text-[20px] font-bold tracking-[0.22em] text-ink">离线运行报告</div>
            <div className="mt-1 text-xs tracking-[0.18em] text-ink-muted">
              LUNA / EARTH AUTOMATION · {new Date(report.at).toLocaleString()}
            </div>
          </div>
          <div className="text-right">
            <div className="text-xs tracking-[0.28em] text-accent-2">OFFLINE</div>
            <div className="font-mono-num text-[22px] text-gold">{formatDuration(report.awaySeconds)}</div>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-3 gap-2 text-center">
          <div className="border border-accent/13 bg-panel/70 px-3 py-2.5">
            <div className="text-xs tracking-[0.2em] text-ink-muted">折算运行</div>
            <div className="font-mono-num mt-1 text-[16px] text-ink">{formatDuration(report.simulatedSeconds)}</div>
          </div>
          <div className="border border-accent/13 bg-panel/70 px-3 py-2.5">
            <div className="text-xs tracking-[0.2em] text-ink-muted">效率</div>
            <div className="font-mono-num mt-1 text-[16px] text-accent-2">{Math.round(report.efficiency * 100)}%</div>
          </div>
          <div className="border border-accent/13 bg-panel/70 px-3 py-2.5">
            <div className="text-xs tracking-[0.2em] text-ink-muted">新完工</div>
            <div className="font-mono-num mt-1 text-[16px] text-gold">{report.completed} 座</div>
          </div>
        </div>

        <div className="mt-4 border-t border-accent/13 pt-3">
          <div className="text-xs tracking-[0.3em] text-accent-2">RESOURCE DELTA</div>
          {gains.length ? (
            <div className="mt-2 grid grid-cols-2 gap-x-6 gap-y-1.5 sm:grid-cols-3">
              {gains.map(([key, value]) => {
                const meta = RESOURCE_META[key as keyof typeof RESOURCE_META]
                const positive = (value ?? 0) >= 0
                return (
                  <div key={key} className="flex items-center justify-between gap-2 border-b border-accent/7 py-1">
                    <span className="text-xs text-ink-dim">{meta?.name ?? key}</span>
                    <span className={`font-mono-num text-[12px] ${positive ? 'text-ok' : 'text-danger'}`}>
                      {positive ? '+' : ''}{value}{meta?.unit ? ` ${meta.unit}` : ''}
                    </span>
                  </div>
                )
              })}
            </div>
          ) : (
            <div className="mt-2 text-xs text-ink-dim">仓储已满，离线期间没有净产出。</div>
          )}
        </div>

        <div className="mt-4 flex items-center justify-between gap-4">
          <div className="text-xs leading-4 text-ink-faint">
            {report.capApplied
              ? '离线时长超过 45 分钟上限，超出部分未计入；设施仍会消耗燃料与原料。'
              : '离线只结算生产、施工与物流，不推进剧情与灾变事件；设施仍会消耗燃料与原料。'}
          </div>
          <button
            type="button"
            onClick={dismiss}
            className="holo-btn holo-cut shrink-0 px-5 py-2 text-xs font-semibold tracking-[0.22em] text-ink"
          >
            确认接收 · RESUME
          </button>
        </div>
      </motion.div>
    </div>
  )
}
