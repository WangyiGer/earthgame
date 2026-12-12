/**
 * S0 · 常驻登舰方位指引（期 1 样板）
 * ================================================================
 * 用户实玩反馈「没有办法找到飞船到太空中」：火箭在出生点被灰色巨柱遮挡、
 * 初始 yaw=-0.3 偏开、交互半径 2.5m 却全程无任何方位提示。
 *
 * 本组件在 WALK + 月面时常驻显示「目标相对方位 + 距离 + 箭头」，
 * 玩家不必转一整圈找火箭。数据源 `walkPoseBus`（相机世界位姿，120ms 节流）
 * 与目标锚 `game/walkNav.ts`（与 `lunarLaunch.ts` 同一真相源）。
 *
 * 纯 DOM，不 import three；不写 zustand；不改任何既有 e2e 判据。
 */
import { useSyncExternalStore } from 'react'
import { useGame } from '../store/useStore'
import { walkPoseBus } from '../lib/walkPoseBus'
import { LUNA_BOARD_NAV } from '../game/walkNav'

/** 相对方位扇区：angle>0 表示目标在视线右侧（右手系 y-up 下 right=(-fz,fx)） */
function sectorOf(angle: number): string {
  const a = Math.abs(angle)
  if (a < 0.35) return '正前方'
  if (a < 1.2) return angle > 0 ? '右前方' : '左前方'
  if (a < 2.2) return angle > 0 ? '右侧' : '左侧'
  return '后方'
}

export default function ShipBearingHUD() {
  const mode = useGame((s) => s.cameraMode)
  const planet = useGame((s) => s.planet)
  const pose = useSyncExternalStore(walkPoseBus.subscribe, walkPoseBus.getSnapshot)

  if (mode !== 'WALK' || planet !== 'luna' || !pose) return null

  const dx = LUNA_BOARD_NAV.x - pose.x
  const dz = LUNA_BOARD_NAV.z - pose.z
  const distance = Math.hypot(dx, dz)
  // dotRight = (-fz)*dx + fx*dz；dotForward = fx*dx + fz*dz
  const right = -pose.forwardZ * dx + pose.forwardX * dz
  const forward = pose.forwardX * dx + pose.forwardZ * dz
  const angle = Math.atan2(right, forward)
  const sector = sectorOf(angle)
  const inRange = distance <= LUNA_BOARD_NAV.range
  const shown = distance > 999 ? '>999' : distance.toFixed(1)

  return (
    <div
      data-testid="ship-bearing-hud"
      data-bearing={sector}
      data-distance={shown}
      data-in-range={inRange ? 'true' : 'false'}
      className="absolute bottom-6 left-5 w-[236px] holo-panel holo-cut px-3.5 py-2.5"
    >
      <div className="flex items-center justify-between">
        <span className="text-[9px] tracking-[0.3em] text-[#35e0ff]">SHIP BEARING</span>
        <span className="font-mono-num text-[9px] text-[#5f8299]">LUNA / BOARD</span>
      </div>

      <div className="mt-1.5 flex items-center gap-3">
        <svg width="38" height="38" viewBox="0 0 32 32" aria-hidden className="shrink-0">
          <circle cx="16" cy="16" r="14" fill="none" stroke="#35e0ff44" strokeWidth="1" />
          <circle cx="16" cy="2.5" r="1.4" fill="#35e0ff66" />
          <g transform={`rotate(${(angle * 180) / Math.PI} 16 16)`}>
            <path
              d="M16 5 L20.5 15 L16 12.8 L11.5 15 Z"
              fill={inRange ? '#7cffb2' : '#7fe9ff'}
              stroke="#04121a"
              strokeWidth="0.7"
            />
            <line x1="16" y1="15" x2="16" y2="24" stroke={inRange ? '#7cffb2' : '#7fe9ff88'} strokeWidth="1.4" />
          </g>
          <circle cx="16" cy="16" r="1.8" fill="#dff6ff" />
        </svg>

        <div className="min-w-0">
          <div className="font-mono-num text-[19px] leading-none text-[#eaf9ff]">
            {shown}<span className="ml-1 text-[10px] text-[#7fd8ef]">m</span>
          </div>
          <div className="mt-1 text-[12px] tracking-[0.1em] text-[#dff6ff]">
            {sector} · {LUNA_BOARD_NAV.label}
          </div>
        </div>
      </div>

      <div
        className={
          'mt-2 rounded border px-2 py-1.5 text-[10px] tracking-[0.08em] ' +
          (inRange
            ? 'border-[#7cffb266] bg-[#7cffb214] text-[#7cffb2]'
            : 'border-[#7fe9ff33] bg-[#04121a]/70 text-[#9fb8cc]')
        }
      >
        {inRange ? '已到登舰范围 · 按 E 登舰' : '沿箭头前往 · 靠近后按 E 登舰'}
      </div>
    </div>
  )
}
