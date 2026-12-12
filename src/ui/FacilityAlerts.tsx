/**
 * FacilityAlerts —— 设施告警条（受损 / 停摆）
 * =================================================================
 * 原文件丢失。两个调用点给了它两种形态：
 *   - CenterHud：<FacilityAlerts />          完整条，最多 4 条
 *   - App：      <FacilityAlerts compact />   单行摘要，最多 2 条
 *
 * 数据只从 zustand 读已有字段（facilities.damaged / active），不新增状态，
 * 也不做"预测式告警"——没有数据就不显示，避免 HUD 常年挂着假红灯。
 */
import { useMemo } from 'react'
import { useGame } from '../store/useStore'
import { BUILDING_MAP } from '../game/constants'

interface Alert {
  uid: string
  name: string
  kind: 'damaged' | 'offline'
}

export default function FacilityAlerts({ compact = false }: { compact?: boolean }) {
  const facilities = useGame((s) => s.facilities)

  const alerts = useMemo<Alert[]>(() => {
    const out: Alert[] = []
    for (const f of facilities) {
      const def = BUILDING_MAP[f.defId]
      const name = def?.name ?? f.defId
      if (f.damaged) out.push({ uid: f.uid, name, kind: 'damaged' })
      else if (!f.active) out.push({ uid: f.uid, name, kind: 'offline' })
    }
    return out
  }, [facilities])

  if (alerts.length === 0) return null
  const limit = compact ? 2 : 4
  const shown = alerts.slice(0, limit)
  const rest = alerts.length - shown.length

  if (compact) {
    return (
      <div
        className="flex items-center gap-1.5 rounded border border-[#ff8a3c]/45 bg-[#1a0f07]/85 px-2 py-1"
        data-testid="facility-alerts-compact"
      >
        {shown.map((a) => (
          <span
            key={a.uid}
            className={`text-[10px] tracking-wider ${a.kind === 'damaged' ? 'text-[#ff7a4d]' : 'text-[#ffc46b]'}`}
          >
            {a.kind === 'damaged' ? '⚠' : '◌'} {a.name}
          </span>
        ))}
        {rest > 0 && <span className="text-[10px] text-[#ffb066]/70">+{rest}</span>}
      </div>
    )
  }

  return (
    <div className="pointer-events-none flex flex-col gap-1" data-testid="facility-alerts">
      {shown.map((a) => (
        <div
          key={a.uid}
          className={`flex items-center gap-2 rounded border px-2.5 py-1 backdrop-blur-sm ${
            a.kind === 'damaged'
              ? 'border-[#ff6a3c]/60 bg-[#2a0f08]/80'
              : 'border-[#ffb066]/35 bg-[#1a1206]/80'
          }`}
        >
          <span className={`text-[11px] ${a.kind === 'damaged' ? 'text-[#ff8a5c]' : 'text-[#ffcf8a]'}`}>
            {a.kind === 'damaged' ? '⚠' : '◌'}
          </span>
          <span className="text-[11px] font-bold tracking-wider text-[#ffd9a0]">{a.name}</span>
          <span className="text-[10px] text-[#c9a97e]">{a.kind === 'damaged' ? '受损 · 待维修' : '已停摆'}</span>
        </div>
      ))}
      {rest > 0 && <span className="pl-1 text-[10px] text-[#ffb066]/70">另有 {rest} 项异常</span>}
    </div>
  )
}
