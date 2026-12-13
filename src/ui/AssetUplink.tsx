import { useProgress } from '@react-three/drei'

/**
 * 标题屏资源链路读数（ASSET UPLINK）。
 *
 * 说明：这是对旧版 3px 进度条的可视化替换层。StartScreen 里原来那套
 * `data-testid="asset-progress"` 仍保留，作为 e2e/aria 的稳定契约；
 * 本组件通过 portal 渲染到该节点内部，并在桥接层隐藏旧子节点。
 * 后续重构 StartScreen 时，可把这段 UI 直接内联回收，删除桥接层。
 */
export default function AssetUplink() {
  const { active, progress, total, item, loaded } = useProgress()

  const linkStarted = total > 0
  const syncPct = linkStarted ? Math.max(0, Math.min(100, Math.round(progress))) : 0
  const loadedCount = linkStarted
    ? Math.min(total, Math.max(0, loaded || Math.round((syncPct / 100) * total)))
    : 0
  const assetName = (item || '').split(/[\\/]/).pop()?.split('?')[0] ?? ''
  const syncPhase = !linkStarted
    ? 'STANDBY'
    : active
      ? 'UPLINK'
      : syncPct >= 100
        ? 'VERIFY'
        : 'BUFFER'

  return (
    <div
      data-asset-uplink-root="1"
      data-testid="asset-uplink"
      aria-hidden="true"
      className="pointer-events-none h-[50px] w-full select-none text-left"
    >
      <div className="flex h-[20px] items-end justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2">
          <span className="relative grid h-5 w-5 shrink-0 place-items-center">
            <span className="absolute inset-[1px] rounded-full border border-[#35e0ff2e]" />
            <span className="absolute inset-0 animate-spin rounded-full border border-[#35e0ff] border-r-transparent border-t-transparent [animation-duration:3s]" />
            <span className="h-1 w-1 rounded-full bg-[#35e0ff] shadow-[0_0_7px_#35e0ff]" />
          </span>
          <span className="min-w-0">
            <span className="block text-[9px] font-semibold leading-none tracking-[0.24em] text-[#5fd3ef]">
              ASSET UPLINK
            </span>
            <span className="mt-0.5 block truncate text-[8px] leading-none tracking-[0.12em] text-[#4f7186]">
              地月资源链路 · {linkStarted ? '同步中' : '待建立'}
            </span>
          </span>
        </div>
        <div className="shrink-0 text-right">
          <div className="font-mono-num text-[17px] font-semibold leading-none text-[#dff6ff]">
            {String(syncPct).padStart(2, '0')}
            <span className="ml-0.5 text-[9px] font-normal text-[#5fd3ef]">%</span>
          </div>
          <div className="mt-0.5 font-mono-num text-[8px] leading-none tracking-[0.12em] text-[#4f7186]">
            {String(loadedCount).padStart(3, '0')} / {linkStarted ? String(total).padStart(3, '0') : '---'}{' '}
            PACKETS
          </div>
        </div>
      </div>

      <div className="relative mt-2 h-[10px] w-full overflow-hidden rounded-[2px] border border-[#35e0ff24] bg-[#050e18]">
        <div className="pointer-events-none absolute inset-0 opacity-15 [background-image:repeating-linear-gradient(90deg,transparent_0,transparent_9px,rgba(53,224,255,0.55)_9px,rgba(53,224,255,0.55)_10px)]" />
        <div
          className="absolute inset-y-0 left-0 overflow-hidden rounded-r-[1px] bg-gradient-to-r from-[#0b5f7d] via-[#22b8de] to-[#bff8ff] shadow-[0_0_10px_rgba(53,224,255,0.65)] transition-[width] duration-300"
          style={{ width: `${syncPct}%` }}
        >
          <span className="absolute inset-0 animate-pulse bg-gradient-to-r from-transparent via-[#e8fcff4d] to-transparent" />
          <span className="absolute inset-y-0 right-0 w-px bg-[#e8fcff] shadow-[0_0_8px_#35e0ff]" />
        </div>
        <div className="pointer-events-none absolute inset-0 opacity-55 [background-image:linear-gradient(90deg,rgba(3,5,10,0.78)_1px,transparent_1px)] [background-size:5%_100%]" />
      </div>

      <div className="mt-1 flex items-center justify-between gap-3 text-[8px] leading-none tracking-[0.14em]">
        <span className="min-w-0 truncate text-[#7fb4cc]">
          {assetName || 'SCANNING ASSET INDEX…'}
        </span>
        <span
          className={`shrink-0 font-mono-num ${
            active ? 'text-[#35e0ff]' : 'text-[#ffd9a0]'
          }`}
        >
          {syncPhase}
        </span>
      </div>
    </div>
  )
}
