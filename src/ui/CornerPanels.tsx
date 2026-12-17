import { useState } from 'react'
import { motion } from 'framer-motion'
import { useShallow } from 'zustand/react/shallow'
import { useGame } from '../store/useStore'
import { BUILDING_MAP, LUNA_HALF, SHIP_CREDITS_PER_HE3, SHIP_TRAVEL_DAYS } from '../game/constants'
import { isDaytime } from '../game/engine'

function Panel({
  title,
  children,
  delay,
  gold,
}: {
  title: string
  children: React.ReactNode
  delay: number
  gold?: boolean
}) {
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.96 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.3, delay }}
      className={`holo-panel holo-corner holo-cut w-[var(--panel-w-sm)] px-3.5 py-2.5 ${gold ? 'holo-panel-gold' : ''}`}
    >
      <div className="holo-title" style={gold ? { color: 'var(--color-gold)' } : undefined}>{title}</div>
      <div className="mt-1.5 space-y-1 text-[12px]">{children}</div>
    </motion.div>
  )
}

const Row = ({ k, v, color }: { k: string; v: string; color?: string }) => (
  <div className="flex items-center justify-between gap-3">
    <span className="text-ink-muted tracking-wide">{k}</span>
    <span className={`font-mono-num font-bold ${color ?? 'text-ink'}`}>{v}</span>
  </div>
)

export default function CornerPanels() {
  const { planet, phases, earthSpin, facilities, shipments, shipBuffer, buildQueue } = useGame(
    useShallow((s) => ({
      planet: s.planet,
      phases: s.phases,
      earthSpin: s.earthSpin,
      facilities: s.facilities,
      shipments: s.shipments,
      shipBuffer: s.shipBuffer,
      buildQueue: s.buildQueue,
    })),
  )
  const [expanded, setExpanded] = useState(false)
  const phase = phases[planet]
  const daytime = isDaytime(planet, phase)
  const remain = planet === 'luna' ? Math.ceil((daytime ? 0.5 - phase : 1 - phase) * LUNA_HALF * 2) : 0
  const spinDeg = (earthSpin * 360.3).toFixed(2)
  const massDriverBuilt = facilities.some(
    (f) => f.defId === 'luna_massdriver' && f.phase >= (BUILDING_MAP.luna_massdriver.phases ?? 1),
  )
  const elevatorBuilt = facilities.some(
    (f) => f.defId === 'earth_elevator' && f.phase >= (BUILDING_MAP.earth_elevator.phases ?? 1),
  )
  const transitCount = shipments.length
  const pendingHe3 = shipBuffer.toFixed(1)

  // 建造队列出现时让位，避免两块右上面板互相覆盖。
  if (buildQueue.length > 0) return null

  const summary = planet === 'luna'
    ? `${daytime ? '月昼' : '月夜'} · ${massDriverBuilt ? `${transitCount} 艘在途` : '加速器未建成'}`
    : `自转 ${spinDeg}°/d · 电梯${elevatorBuilt ? '在线' : '未建成'}`

  return (
    <div data-walk-hide className="absolute right-4 top-[108px] z-10 space-y-2 max-lg:right-2 max-lg:top-[88px] max-md:hidden">
      <button
        type="button"
        data-testid="situation-toggle"
        aria-expanded={expanded}
        onClick={() => setExpanded((value) => !value)}
        className="holo-panel holo-cut w-[var(--panel-w-sm)] px-3.5 py-2.5 text-left"
      >
        <span className="flex items-center justify-between gap-3">
          <span className="text-[12px] font-bold text-ink">{planet === 'luna' ? '月面态势' : '地球态势'}</span>
          <span className="text-xs text-accent-2">{expanded ? '收起' : '详情'}</span>
        </span>
        {!expanded && <span className="mt-1 block truncate text-xs text-ink-muted">{summary}</span>}
      </button>

      {expanded && (
        <>
          {planet === 'earth' ? (
            <Panel title="轨道位置" delay={0.05}>
              <Row k="日心距" v="1.0316 AU" />
              <Row k="公转速度" v="29.78 km/s" />
              <Row k="黄经 / 黄纬" v="0.83° / 0.02°" />
              <Row
                k="地球自转"
                v={earthSpin < 0.01 ? '0.00°/d 已停转' : `${spinDeg}°/d`}
                color={earthSpin < 0.99 ? 'text-gold' : undefined}
              />
            </Panel>
          ) : (
            <Panel title="月面周期" delay={0.05}>
              <Row k="当前相位" v={daytime ? '月昼' : '月夜'} color={daytime ? 'text-ok' : 'text-accent-2'} />
              <Row k={daytime ? '距月夜' : '距月昼'} v={`${remain} 天`} />
              <Row k="月面温度" v={daytime ? '+118 ℃' : '−173 ℃'} />
              <Row k="太阳高度角" v={`${(Math.sin(phase * Math.PI * 2) * 90).toFixed(1)}°`} />
            </Panel>
          )}

          {planet === 'earth' ? (
            <Panel title="太空电梯" delay={0.1} gold>
              <Row k="赤道锚点" v={elevatorBuilt ? '已锁定' : '未建成'} color={elevatorBuilt ? 'text-gold' : 'text-ink-faint'} />
              <Row k="天枢站" v={elevatorBuilt ? '同步轨道已锁定' : '未建成'} color={elevatorBuilt ? 'text-gold' : 'text-ink-faint'} />
              <Row k="状态来源" v={elevatorBuilt ? '结构遥测' : '等待基站完工'} />
            </Panel>
          ) : (
            <Panel title="质量加速器" delay={0.1} gold>
              <Row k="轨道状态" v={massDriverBuilt ? '在线' : '未建成'} color={massDriverBuilt ? 'text-gold' : 'text-ink-faint'} />
              <Row k="在途货舱" v={massDriverBuilt ? `${transitCount} 艘` : '—'} />
              <Row k="航程" v={`${SHIP_TRAVEL_DAYS} 天`} />
              <Row k="氦-3 运价" v={`${SHIP_CREDITS_PER_HE3} ₵/t`} />
              <Row k="待发缓冲" v={massDriverBuilt ? `${pendingHe3} t` : '—'} />
            </Panel>
          )}
        </>
      )}
    </div>
  )
}
