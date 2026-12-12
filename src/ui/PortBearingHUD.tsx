/**
 * PortBearingHUD —— 港区常驻方位指引（§261）
 * ================================================================
 * 解决的问题：出生在 1:1 港区里，玩家不知道"回轨道的升降梯在哪、
 * 发射工位往哪走"。与 ShipBearingHUD 同构：读 walkPoseBus 的世界位姿，
 * 用 portOriginBus 换算到岛局部坐标，再对两个锚点算相对方位 + 距离。
 *
 * 只在 WALK + planet==='earth' 显示；纯 DOM、不进 zustand、不 import three。
 */
import { useSyncExternalStore } from 'react'
import { useGame } from '../store/useStore'
import { walkPoseBus } from '../lib/walkPoseBus'
import { portOriginBus } from '../lib/portOriginBus'
import { PORT_NAV } from '../game/portNav'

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
  const shown = distance > 999 ? '>999' : distance.toFixed(0)

  return (
    <div className="flex items-center gap-2.5">
      <svg width="26" height="26" viewBox="0 0 32 32" aria-hidden className="shrink-0">
        <circle cx="16" cy="16" r="13" fill="none" stroke="#35e0ff44" strokeWidth="1" />
        <g transform={`rotate(${(angle * 180) / Math.PI} 16 16)`}>
          <path
            d="M16 6 L19.6 15 L16 13 L12.4 15 Z"
            fill={inRange ? '#7cffb2' : '#7fe9ff'}
            stroke="#04121a"
            strokeWidth="0.7"
          />
        </g>
        <circle cx="16" cy="16" r="1.5" fill="#dff6ff" />
      </svg>
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-[11px] tracking-[0.08em] text-[#dff6ff]">{label}</span>
          <span className={'font-mono-num text-[11px] ' + (inRange ? 'text-[#7cffb2]' : 'text-[#7fd8ef]')}>
            {shown} m
          </span>
        </div>
        <div className="mt-0.5 text-[9px] tracking-[0.12em] text-[#7fa4b8]">
          {sectorOf(angle)}
          {inRange ? ' · 已到范围' : ''}
        </div>
      </div>
    </div>
  )
}

export default function PortBearingHUD() {
  const mode = useGame((s) => s.cameraMode)
  const planet = useGame((s) => s.planet)
  const pose = useSyncExternalStore(walkPoseBus.subscribe, walkPoseBus.getSnapshot)
  const origin = useSyncExternalStore(portOriginBus.subscribe, portOriginBus.getSnapshot)

  if (mode !== 'WALK' || planet !== 'earth' || !pose || !origin) return null

  // 玩家在岛局部坐标里的位置（岛 group 只做平移，无 yaw）
  const lx = pose.x - origin.x
  const lz = pose.z - origin.z

  return (
    <div
      data-testid="port-bearing-hud"
      className="absolute bottom-6 left-5 w-[236px] holo-panel holo-cut px-3.5 py-2.5"
    >
      <div className="flex items-center justify-between">
        <span className="text-[9px] tracking-[0.3em] text-[#35e0ff]">PORT BEARING</span>
        <span className="font-mono-num text-[9px] text-[#5f8299]">EARTH / PORT</span>
      </div>
      <div className="mt-2 space-y-2">
        <BearingRow
          label={PORT_NAV.elevator.label}
          dx={PORT_NAV.elevator.x - lx}
          dz={PORT_NAV.elevator.z - lz}
          forwardX={pose.forwardX}
          forwardZ={pose.forwardZ}
          range={PORT_NAV.elevator.range}
        />
        <BearingRow
          label={PORT_NAV.launchPad.label}
          dx={PORT_NAV.launchPad.x - lx}
          dz={PORT_NAV.launchPad.z - lz}
          forwardX={pose.forwardX}
          forwardZ={pose.forwardZ}
          range={PORT_NAV.launchPad.range}
        />
      </div>
    </div>
  )
}
