/**
 * FacilityAlerts —— 设施告警条（受损 / 停摆）
 * =================================================================
 * 两个调用点给了它两种形态：
 *   - CenterHud：<FacilityAlerts />          完整条，最多 4 条
 *   - App：      <FacilityAlerts compact />   单行摘要，最多 2 条
 *
 * 数据只从 zustand 读已有字段（facilities.damaged / active），不新增状态，
 * 也不做"预测式告警"——没有数据就不显示，避免 HUD 常年挂着假红灯。
 * 重构阶段 3：⚠ / ◌ 字符图标改 SVG Icon，hex 面色改语义 token。
 */
import { useMemo } from 'react'
import { useGame } from '../store/useStore'
import { BUILDING_MAP } from '../game/constants'
import { Icon } from './icons'
import { cx } from './primitives'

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
        className="flex items-center gap-2 rounded border border-amber/45 bg-amber/10 px-2 py-1"
        data-testid="facility-alerts-compact"
      >
        {shown.map((a) => (
          <span
            key={a.uid}
            className={cx(
              'flex items-center gap-1 text-xs tracking-wider',
              a.kind === 'damaged' ? 'text-danger' : 'text-amber',
            )}
          >
            {a.kind === 'damaged' ? (
              <Icon name="warning" className="h-3.5 w-3.5" />
            ) : (
              <span className="inline-block h-2 w-2 rounded-full border border-current" />
            )}
            {a.name}
          </span>
        ))}
        {rest > 0 && <span className="text-xs text-amber/70">+{rest}</span>}
      </div>
    )
  }

  return (
    <div className="pointer-events-none flex flex-col gap-1" data-testid="facility-alerts">
      {shown.map((a) => (
        <div
          key={a.uid}
          className={cx(
            'flex items-center gap-2 rounded border px-2.5 py-1 backdrop-blur-sm',
            a.kind === 'damaged' ? 'border-danger/60 bg-danger/10' : 'border-amber/35 bg-amber/10',
          )}
        >
          {a.kind === 'damaged' ? (
            <Icon name="warning" className="h-3.5 w-3.5 text-danger" />
          ) : (
            <span className="inline-block h-2.5 w-2.5 rounded-full border border-amber" />
          )}
          <span className="text-xs font-bold tracking-wider text-gold">{a.name}</span>
          <span className="text-xs text-gold-2/70">{a.kind === 'damaged' ? '受损 · 待维修' : '已停摆'}</span>
        </div>
      ))}
      {rest > 0 && <span className="pl-1 text-xs text-amber/70">另有 {rest} 项异常</span>}
    </div>
  )
}