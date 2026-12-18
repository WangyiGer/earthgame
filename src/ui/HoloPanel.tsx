import { useEffect, useRef } from 'react'
import { useGame } from '../store/useStore'
import { INFINITE_RESOURCES_ENABLED } from '../lib/infiniteResources'

/**
 * H2 · 站内全息台面板（E 交互触发）
 * ----------------------------------------------------------------
 * 全息投影风格的轨道管理面板：资源总览 + 科技点 + 建造队列。
 * 只在 view=station 且 holoPanelOpen=true 时渲染。
 * 可访问性：遮罩用原生按钮（可 Tab 聚焦）、面板 role=dialog + 打开时聚焦、Esc 关闭。
 */

export default function HoloPanel() {
  const open = useGame((s) => s.holoPanelOpen)
  const view = useGame((s) => s.view)
  const setOpen = useGame((s) => s.setHoloPanelOpen)
  const resources = useGame((s) => s.resources)
  const techTree = useGame((s) => s.techTree)
  const facilities = useGame((s) => s.facilities)
  const day = useGame((s) => s.day)
  const panelRef = useRef<HTMLDivElement>(null)
  const isOpen = open && view === 'station'

  useEffect(() => {
    if (!isOpen) return
    panelRef.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        setOpen(false)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [isOpen, setOpen])

  if (!isOpen) return null

  // 资源是浮点累加（0.05 步进），直接模板串会打出 11.154999999999998 —— 统一取 1 位小数
  const fmt = (n: number) => String(Math.round(n * 10) / 10)
  const resRows: [string, string, string][] = [
    ['氦-3', INFINITE_RESOURCES_ENABLED ? '∞' : fmt(resources.he3), 'var(--color-accent-2)'],
    ['合金', INFINITE_RESOURCES_ENABLED ? '∞' : fmt(resources.alloy), 'var(--color-ink-2)'],
    ['组件', INFINITE_RESOURCES_ENABLED ? '∞' : fmt(resources.components), 'var(--color-gold)'],
    ['电力', INFINITE_RESOURCES_ENABLED ? '∞' : fmt(resources.power), 'var(--color-ok)'],
    ['水', INFINITE_RESOURCES_ENABLED ? '∞' : fmt(resources.water), 'var(--color-ink-dim)'],
    ['拨款', INFINITE_RESOURCES_ENABLED ? '∞' : fmt(resources.credits), 'var(--color-gold)'],
    ['人员', INFINITE_RESOURCES_ENABLED ? '∞' : fmt(resources.crew), 'var(--color-violet)'],
  ]

  const earthFacilities = facilities.filter((f) => f.planet === 'earth')
  const lunaFacilities = facilities.filter((f) => f.planet === 'luna')

  return (
    <div
      className="absolute inset-0 z-50 flex items-center justify-center"
      data-testid="holo-panel"
      data-walk-hide
    >
      {/* 遮罩：原生 button 可键盘聚焦/触发；点击关闭 */}
      <button
        type="button"
        aria-label="关闭轨道管理台"
        className="absolute inset-0 cursor-pointer bg-bg/70"
        onClick={() => setOpen(false)}
      />
      {/* 面板主体 */}
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="holo-panel-title"
        tabIndex={-1}
        className="relative w-[520px] max-h-[80vh] overflow-auto holo-panel holo-cut p-6 pointer-events-auto outline-none focus-visible:ring-1 focus-visible:ring-accent"
      >
        {/* 标题栏 */}
        <div className="flex items-center justify-between mb-4">
          <div>
            <div className="text-xs tracking-[0.35em] text-accent-2">NAVIGATOR STATION</div>
            <div id="holo-panel-title" className="text-[18px] font-bold tracking-[0.12em] text-white mt-0.5">轨道管理台</div>
          </div>
          <button
            onClick={() => setOpen(false)}
            className="holo-btn holo-cut px-3 py-1 text-xs text-ink-dim"
          >
            关闭 [E]
          </button>
        </div>

        {/* 资源总览 */}
        <div className="mb-5">
          <div className="text-xs tracking-[0.25em] text-accent-2/70 mb-2">资源总览 · DAY {day}</div>
          <div className="grid grid-cols-2 gap-1.5">
            {resRows.map(([label, val, color]) => (
              <div key={label} className="flex items-center justify-between bg-surface/60 px-3 py-1.5 rounded-sm border border-accent-2/10">
                <span className="text-xs text-ink-muted">{label}</span>
                <span className="text-[13px] font-mono font-semibold" style={{ color }}>{val}</span>
              </div>
            ))}
          </div>
        </div>

        {/* 科技点 */}
        <div className="mb-5">
          <div className="text-xs tracking-[0.25em] text-accent-2/70 mb-2">科技进度</div>
          <div className="flex items-center gap-3 bg-surface/60 px-3 py-2 rounded-sm border border-accent-2/10">
            <span className="text-xs text-ink-muted">科技点</span>
            <span className="text-[16px] font-mono font-bold text-ok">{techTree.points}</span>
            <span className="text-xs text-ink-muted/60 ml-auto">已解锁 {techTree.unlockedTechs.length} 项</span>
          </div>
        </div>

        {/* 设施概览 */}
        <div className="mb-3">
          <div className="text-xs tracking-[0.25em] text-accent-2/70 mb-2">设施概览</div>
          <div className="flex items-center gap-4 text-xs text-ink-muted">
            <span>地球基地设施：{earthFacilities.length} 座</span>
            <span>月球基地设施：{lunaFacilities.length} 座</span>
          </div>
        </div>

        {/* 底部提示 */}
        <div className="text-xs text-ink-muted/40 text-center mt-4">
          按 E 或点击遮罩关闭 · 数据每帧同步
        </div>
      </div>
    </div>
  )
}
