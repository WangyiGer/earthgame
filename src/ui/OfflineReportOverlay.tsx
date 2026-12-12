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

  useEffect(() => {
    if (!report) return
    document.exitPointerLock?.()
  }, [report])

  if (!started || !report) return null

  const gains = Object.entries(report.gains)

  return (
    <div className="absolute inset-0 z-[70] grid place-items-center bg-[#02070d]/75 p-4">
      <motion.div
        initial={{ opacity: 0, y: 14, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.28 }}
        className="holo-panel holo-cut scanlines w-[min(94vw,640px)] border-[#35e0ff55] p-6"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="holo-title">MISSION CONTROL · OFFLINE REPORT</div>
            <div className="mt-2 text-[20px] font-bold tracking-[0.22em] text-[#dff6ff]">离线运行报告</div>
            <div className="mt-1 text-[10px] tracking-[0.18em] text-[#7f9fb2]">
              LUNA / EARTH AUTOMATION · {new Date(report.at).toLocaleString()}
            </div>
          </div>
          <div className="text-right">
            <div className="text-[9px] tracking-[0.28em] text-[#7fd8ef]">OFFLINE</div>
            <div className="font-mono-num text-[22px] text-[#ffd9a0]">{formatDuration(report.awaySeconds)}</div>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-3 gap-2 text-center">
          <div className="border border-[#35e0ff22] bg-[#07131f]/70 px-3 py-2.5">
            <div className="text-[9px] tracking-[0.2em] text-[#7f9fb2]">折算运行</div>
            <div className="font-mono-num mt-1 text-[16px] text-[#dff6ff]">{formatDuration(report.simulatedSeconds)}</div>
          </div>
          <div className="border border-[#35e0ff22] bg-[#07131f]/70 px-3 py-2.5">
            <div className="text-[9px] tracking-[0.2em] text-[#7f9fb2]">效率</div>
            <div className="font-mono-num mt-1 text-[16px] text-[#7fd8ef]">{Math.round(report.efficiency * 100)}%</div>
          </div>
          <div className="border border-[#35e0ff22] bg-[#07131f]/70 px-3 py-2.5">
            <div className="text-[9px] tracking-[0.2em] text-[#7f9fb2]">新完工</div>
            <div className="font-mono-num mt-1 text-[16px] text-[#ffd9a0]">{report.completed} 座</div>
          </div>
        </div>

        <div className="mt-4 border-t border-[#35e0ff22] pt-3">
          <div className="text-[9px] tracking-[0.3em] text-[#7fd8ef]">RESOURCE DELTA</div>
          {gains.length ? (
            <div className="mt-2 grid grid-cols-2 gap-x-6 gap-y-1.5 sm:grid-cols-3">
              {gains.map(([key, value]) => {
                const meta = RESOURCE_META[key as keyof typeof RESOURCE_META]
                const positive = (value ?? 0) >= 0
                return (
                  <div key={key} className="flex items-center justify-between gap-2 border-b border-[#35e0ff12] py-1">
                    <span className="text-[11px] text-[#9fb8cc]">{meta?.name ?? key}</span>
                    <span className={`font-mono-num text-[12px] ${positive ? 'text-[#7cffb2]' : 'text-[#ff8a8a]'}`}>
                      {positive ? '+' : ''}{value}{meta?.unit ? ` ${meta.unit}` : ''}
                    </span>
                  </div>
                )
              })}
            </div>
          ) : (
            <div className="mt-2 text-[11px] text-[#9fb8cc]">仓储已满，离线期间没有净产出。</div>
          )}
        </div>

        <div className="mt-4 flex items-center justify-between gap-4">
          <div className="text-[9px] leading-4 text-[#6f97ab]">
            {report.capApplied
              ? '离线时长超过 45 分钟上限，超出部分未计入；设施仍会消耗燃料与原料。'
              : '离线只结算生产、施工与物流，不推进剧情与灾变事件；设施仍会消耗燃料与原料。'}
          </div>
          <button
            type="button"
            onClick={dismiss}
            className="holo-btn holo-cut shrink-0 px-5 py-2 text-[11px] font-semibold tracking-[0.22em] text-[#dff6ff]"
          >
            确认接收 · RESUME
          </button>
        </div>
      </motion.div>
    </div>
  )
}
