import { useGame } from '../store/useStore'
import { BUILDING_MAP } from '../game/constants'
import { buildingInfoOf, type BuildingInfo, type InfoAttribute } from '../game/buildingInfo'
import { staticInfoOf } from '../three/aimStaticTargets'
import { lookupInteract } from './interactCatalog'

/**
 * 准星信息面板（第一人称）
 * ==================================================================
 * 只在步行态、且准星命中目标时显示；准星移开 / 切目标 / 离开交互距离时，
 * `aimInfo` 变为 null 或换成新目标，面板随之隐藏或切换——信息始终与准星所指一致。
 *
 * 三类目标共用同一块面板：
 *   · 设施：BUILDING_MAP 定义 + 当前状态（施工中 / 等级 / 受损）；
 *   · 静态建筑目录（港区 / UEG / 发射工位）：aimStaticTargets；
 *   · 带 interactLabel 的模型（登月火箭、G9、货运底盘…）：interactCatalog 档案，
 *     对准即显示摘要，按 E 仍可打开完整档案卡（WalkInteractLayer）。
 *
 * 面板 `pointer-events: none`，不拦截任何输入，不影响视角与移动。
 */
export default function AimInfoPanel() {
  const aim = useGame((s) => s.aimInfo)
  const playerMode = useGame((s) => s.playerMode)
  const cameraMode = useGame((s) => s.cameraMode)
  const gameState = useGame((s) => s.gameState)
  const cinematic = useGame((s) => s.cinematic)
  const facilities = useGame((s) => s.facilities)

  if (!aim || !playerMode || cameraMode !== 'WALK' || gameState !== 'FPS_ACTIVE' || cinematic) {
    return null
  }

  let info: BuildingInfo | null = null
  let status: string | null = null
  let hint: string | null = null

  if (aim.kind === 'facility') {
    const facility = facilities.find((f) => f.uid === aim.uid)
    if (facility) {
      info = buildingInfoOf(facility.defId)
      const phases = BUILDING_MAP[facility.defId]?.phases ?? 1
      const parts: string[] = []
      if (facility.phase < phases) parts.push(`施工中 ${Math.round(facility.phase * 10) / 10}/${phases}`)
      else parts.push('已完工')
      parts.push(`等级 L${facility.level}`)
      if (facility.damaged) parts.push('受损待维修')
      status = parts.join(' · ')
    }
  } else if (aim.kind === 'static') {
    info = staticInfoOf(aim.id)
  } else {
    const it = lookupInteract(aim.label)
    if (it) {
      const attributes: InfoAttribute[] = it.stats.map((s) => ({ label: s.k, value: s.v }))
      info = {
        key: it.label,
        name: it.title,
        enName: '',
        purpose: it.category,
        desc: it.description,
        tierLabel: '',
        categoryLabel: '场景模型',
        attributes,
      }
      hint = '按 E 查看完整档案'
    }
  }

  if (!info) return null

  return (
    <div
      data-testid="aim-info-panel"
      data-aim-key={info.key}
      className="pointer-events-none absolute left-1/2 top-1/2 z-20 w-[292px] -translate-y-1/2 translate-x-[96px] max-md:translate-x-[24px] holo-panel holo-cut px-3 py-2.5"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="truncate text-[13px] font-bold tracking-[0.06em] text-ink">{info.name}</div>
          {info.enName && (
            <div className="truncate text-[11px] tracking-[0.18em] text-accent-2">{info.enName}</div>
          )}
        </div>
        <span className="shrink-0 rounded border border-accent/27 px-1.5 py-0.5 text-[11px] text-ink-muted">
          {info.tierLabel ? `${info.categoryLabel} · ${info.tierLabel}` : info.categoryLabel}
        </span>
      </div>

      <div className="mt-1.5 text-xs text-ink">
        <span className="text-ink-faint">{aim.kind === 'interact' ? '类别 ' : '用途 '}</span>
        {info.purpose}
      </div>

      <div className="mt-1 text-xs leading-relaxed text-ink-muted">{info.desc}</div>

      {info.attributes.length > 0 && (
        <div className="mt-2 border-t border-accent/13 pt-1.5">
          {info.attributes.map((a) => (
            <div key={a.label} className="flex items-baseline justify-between gap-3 py-0.5 text-xs">
              <span className="shrink-0 text-ink-faint">{a.label}</span>
              <span className="text-right text-ink">{a.value}</span>
            </div>
          ))}
        </div>
      )}

      {status && (
        <div className="mt-1.5 border-t border-accent/13 pt-1.5 text-xs text-gold">{status}</div>
      )}
      {hint && <div className="mt-1.5 border-t border-accent/13 pt-1.5 text-xs text-ink-faint">{hint}</div>}
    </div>
  )
}
