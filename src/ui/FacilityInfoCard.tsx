/**
 * S0 · WALK 设施档案卡（期 1 样板）
 * ================================================================
 * 纯展示组件：数据由 interactCatalog 提供，开合由 WalkInteractLayer 编排。
 * 不写 zustand、不改玩法状态；显示期间玩家仍可自由行走（走动自动关闭）。
 * 刻意放在右侧中部，避开中央准星 / 交互提示条与顶部模式徽标。
 */
import type { InteractInfo } from './interactCatalog'

export default function FacilityInfoCard({ info }: { info: InteractInfo }) {
  return (
    <div
      data-testid="facility-info-card"
      data-label={info.label}
      className="absolute right-5 top-1/2 w-[340px] max-w-[calc(100vw-40px)] -translate-y-1/2 holo-panel holo-cut border-l-2 border-l-[#35e0ff] bg-surface-2/95 px-4 py-3.5 shadow-[0_10px_44px_rgba(0,0,0,0.7)] backdrop-blur-md"
    >
      <div className="flex items-center justify-between border-b border-accent/20 pb-2">
        <span className="text-xs tracking-[0.34em] text-accent">FACILITY DOSSIER</span>
        <span className="font-mono-num text-xs text-[#7a9bb0]">UEG / ARCHIVE</span>
      </div>

      <div className="mt-2.5 text-[16px] font-semibold tracking-[0.08em] text-[#f2fbff]">
        {info.title}
      </div>
      <div className="mt-0.5 text-xs tracking-[0.12em] text-accent-2">{info.category}</div>

      <p className="mt-2.5 text-[12px] leading-[1.85] tracking-[0.02em] text-[#d4e7f2]">
        {info.description}
      </p>

      <div className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 border-t border-accent/18 pt-2.5">
        {info.stats.map((s) => (
          <div key={s.k} className="flex items-baseline justify-between gap-1.5">
            <span className="shrink-0 text-xs tracking-[0.08em] text-[#8fb0c4]">{s.k}</span>
            <span className="truncate font-mono-num text-xs text-[#eaf9ff]">{s.v}</span>
          </div>
        ))}
      </div>

      <div className="mt-3 flex items-center gap-2 rounded border border-accent-2/33 bg-[#08202c]/90 px-2 py-1.5">
        <span className="rounded bg-ok px-1.5 py-0.5 font-mono-num text-xs leading-none text-surface-2">
          E
        </span>
        <span className="whitespace-nowrap text-xs tracking-[0.06em] text-[#c3dce9]">
          再按 E 关闭 · 走动自动收起
        </span>
      </div>
    </div>
  )
}
