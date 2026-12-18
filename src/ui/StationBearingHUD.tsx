/**
 * StationBearingHUD —— 空间站内常驻方位指引
 * ================================================================
 * 解决的问题：站内 WALK 时左下角原本沿用月面的 ShipBearingHUD（指向月面的登月火箭，
 * 在空间站内毫无意义）。本组件与 PortBearingHUD 同构：读 walkPoseBus 的世界位姿，
 * 对站内三个交互锚点（全息台 / 月球穿梭机舱门 / 气闸门）算相对方位 + 距离。
 *
 * 只在 WALK + view==='station' 显示；纯 DOM、不进 zustand、不 import three。
 */
import { useSyncExternalStore } from 'react'
import { useGame } from '../store/useStore'
import { walkPoseBus } from '../lib/walkPoseBus'
import { STATION_NAV } from '../game/stationLayout'

function sectorOf(angle: number): string {
  const a = Math.abs(angle)
  if (a < 0.35) return '正前方'
  if (a < 1.2) return angle > 0 ? '右前方' : '左前方'
  if (a < 2.2) return angle > 0 ? '右侧' : '左侧'
  return '后方'
}

function BearingRow({
  label,
  dx,
  dz,
  forwardX,
  forwardZ,
  range,
}: {
  label: string
  dx: number
  dz: number
  forwardX: number
  forwardZ: number
  range: number
}) {
  const distance = Math.hypot(dx, dz)
  const right = -forwardZ * dx + forwardX * dz
  const forward = forwardX * dx + forwardZ * dz
  const angle = Math.atan2(right, forward)
  const inRange = distance <= range
  const shown = distance > 999 ? '>999' : distance.toFixed(1)

  return (
    <div className="flex items-center gap-2.5">
      <svg width="24" height="24" viewBox="0 0 32 32" aria-hidden className="shrink-0">
        <circle cx="16" cy="16" r="13" fill="none" stroke="var(--color-accent)" strokeOpacity={0.27} strokeWidth="1" />
        <g transform={`rotate(${(angle * 180) / Math.PI} 16 16)`}>
          <path
            d="M16 6 L19.6 15 L16 13 L12.4 15 Z"
            fill={inRange ? 'var(--color-ok)' : 'var(--color-accent-2)'}
            stroke="var(--color-surface-2)"
            strokeWidth="0.7"
          />
        </g>
        <circle cx="16" cy="16" r="1.5" fill="var(--color-ink)" />
      </svg>
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-xs tracking-[0.08em] text-ink">{label}</span>
          <span className={'font-mono-num text-xs ' + (inRange ? 'text-ok' : 'text-accent-2')}>
            {shown} m
          </span>
        </div>
        <div className="mt-0.5 text-xs tracking-[0.12em] text-ink-muted">
          {sectorOf(angle)}
          {inRange ? ' · 已到范围' : ''}
        </div>
      </div>
    </div>
  )
}

export default function StationBearingHUD() {
  const mode = useGame((s) => s.cameraMode)
  const view = useGame((s) => s.view)
  const pose = useSyncExternalStore(walkPoseBus.subscribe, walkPoseBus.getSnapshot)

  if (mode !== 'WALK' || view !== 'station' || !pose) return null

  return (
    <div
      data-testid="station-bearing-hud"
      className="absolute bottom-6 left-5 w-[248px] holo-panel holo-cut px-3.5 py-2.5"
    >
      <div className="flex items-center justify-between">
        <span className="text-xs tracking-[0.3em] text-accent">STATION BEARING</span>
        <span className="font-mono-num text-xs text-ink-faint">NAVIGATOR / DOCKING BAY</span>
      </div>
      <div className="mt-2 space-y-2">
        <BearingRow
          label={STATION_NAV.holotable.label}
          dx={STATION_NAV.holotable.x - pose.x}
          dz={STATION_NAV.holotable.z - pose.z}
          forwardX={pose.forwardX}
          forwardZ={pose.forwardZ}
          range={STATION_NAV.holotable.range}
        />
        <BearingRow
          label={STATION_NAV.lunaDoor.label}
          dx={STATION_NAV.lunaDoor.x - pose.x}
          dz={STATION_NAV.lunaDoor.z - pose.z}
          forwardX={pose.forwardX}
          forwardZ={pose.forwardZ}
          range={STATION_NAV.lunaDoor.range}
        />
      </div>
    </div>
  )
}