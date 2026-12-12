import { useGame } from '../store/useStore'
import { INFINITE_RESOURCES_ENABLED } from '../lib/infiniteResources'

/**
 * H2 · 站内全息台面板（E 交互触发）
 * ----------------------------------------------------------------
 * 全息投影风格的轨道管理面板：资源总览 + 科技点 + 建造队列。
 * 只在 view=station 且 holoPanelOpen=true 时渲染。
 */

export default function HoloPanel() {
  const open = useGame((s) => s.holoPanelOpen)
  const view = useGame((s) => s.view)
  const setOpen = useGame((s) => s.setHoloPanelOpen)
  const resources = useGame((s) => s.resources)
  const techTree = useGame((s) => s.techTree)
  const facilities = useGame((s) => s.facilities)
  const day = useGame((s) => s.day)

  if (!open || view !== 'station') return null

  const resRows: [string, string, string][] = [
    ['氦-3', INFINITE_RESOURCES_ENABLED ? '∞' : `${resources.he3}`, '#7fe9ff'],
    ['合金', INFINITE_RESOURCES_ENABLED ? '∞' : `${resources.alloy}`, '#c8d8e8'],
    ['组件', INFINITE_RESOURCES_ENABLED ? '∞' : `${resources.components}`, '#ffd9a0'],
    ['电力', INFINITE_RESOURCES_ENABLED ? '∞' : `${resources.power}`, '#7cffb2'],
    ['水', INFINITE_RESOURCES_ENABLED ? '∞' : `${resources.water}`, '#9fd9ef'],
    ['拨款', INFINITE_RESOURCES_ENABLED ? '∞' : `${resources.credits}`, '#ffd700'],
    ['人员', INFINITE_RESOURCES_ENABLED ? '∞' : `${resources.crew}`, '#e8c8ff'],
  ]

  const stationFacilities = facilities.filter((f) => f.planet === 'earth')

  return (
    <div
      className="absolute inset-0 z-50 flex items-center justify-center"
      data-testid="holo-panel"
      data-walk-hide
    >
      {/* 遮罩 */}
      <div className="absolute inset-0 bg-[#04060c]/70" onClick={() => setOpen(false)} />
      {/* 面板主体 */}
      <div className="relative w-[520px] max-h-[80vh] overflow-auto holo-panel holo-cut p-6 pointer-events-auto">
        {/* 标题栏 */}
        <div className="flex items-center justify-between mb-4">
          <div>
            <div className="text-[9px] tracking-[0.35em] text-[#7fe9ff]">NAVIGATOR STATION</div>
            <div className="text-[18px] font-bold tracking-[0.12em] text-white mt-0.5">轨道管理台</div>
          </div>
          <button
            onClick={() => setOpen(false)}
            className="holo-btn holo-cut px-3 py-1 text-[11px] text-[#9fd9ef]"
          >
            关闭 [E]
          </button>
        </div>

        {/* 资源总览 */}
        <div className="mb-5">
          <div className="text-[10px] tracking-[0.25em] text-[#7fe9ff]/70 mb-2">资源总览 · DAY {day}</div>
          <div className="grid grid-cols-2 gap-1.5">
            {resRows.map(([label, val, color]) => (
              <div key={label} className="flex items-center justify-between bg-[#0a121e]/60 px-3 py-1.5 rounded-sm border border-[#7fe9ff]/10">
                <span className="text-[11px] text-[#8fa3b8]">{label}</span>
                <span className="text-[13px] font-mono font-semibold" style={{ color }}>{val}</span>
              </div>
            ))}
          </div>
        </div>

        {/* 科技点 */}
        <div className="mb-5">
          <div className="text-[10px] tracking-[0.25em] text-[#7fe9ff]/70 mb-2">科技进度</div>
          <div className="flex items-center gap-3 bg-[#0a121e]/60 px-3 py-2 rounded-sm border border-[#7fe9ff]/10">
            <span className="text-[11px] text-[#8fa3b8]">科技点</span>
            <span className="text-[16px] font-mono font-bold text-[#7cffb2]">{techTree.points}</span>
            <span className="text-[10px] text-[#8fa3b8]/60 ml-auto">已解锁 {techTree.unlockedTechs.length} 项</span>
          </div>
        </div>

        {/* 设施概览 */}
        <div className="mb-3">
          <div className="text-[10px] tracking-[0.25em] text-[#7fe9ff]/70 mb-2">设施概览</div>
          <div className="text-[11px] text-[#8fa3b8]">
            地球基地设施：{stationFacilities.length} 座
          </div>
        </div>

        {/* 底部提示 */}
        <div className="text-[9px] text-[#8fa3b8]/40 text-center mt-4">
          按 E 或点击遮罩关闭 · 数据每帧同步
        </div>
      </div>
    </div>
  )
}
