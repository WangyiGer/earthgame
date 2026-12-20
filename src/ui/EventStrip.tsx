import { AnimatePresence, motion } from 'framer-motion'
import { useShallow } from 'zustand/react/shallow'
import { useGame } from '../store/useStore'
import { EVENT_MAP, overheatStatus, planetModifiers } from '../game/events'
import { BUILDING_MAP, METEOR_CLASSES } from '../game/constants'
import { defenseStatus } from '../game/defense'
import { inRocketSequence } from '../game/viewMachine'
import { Icon } from './icons'
import { Tag, cx } from './primitives'

/** 危险等级 → 语义色 token */
const SEVERITY_COLOR: Record<string, string> = {
  low: 'var(--color-accent-2)',
  mid: 'var(--color-amber)',
  high: 'var(--color-danger)',
}

function fmtRemain(day: number, atDay: number, speed: number): string {
  // 1 游戏天 = 2 现实秒；暂停时速度按 1 计算，倒计时冻结在 UI 上
  const seconds = (Math.max(0, atDay - day) * 2) / Math.max(1, speed)
  if (seconds >= 60) return `T-${Math.floor(seconds / 60)}m${Math.round(seconds % 60)}s`
  return `T-${Math.ceil(seconds)}s`
}

/**
 * 事件预警条（重构阶段 3）：预警倒计时 / 激活事件 / 过热告警；无内容时隐藏。
 * 订阅改 useShallow 细选；字符与 emoji（◆ ⚠ ● 🔥）改 SVG Icon；hex 面色改语义 token。
 */
export default function EventStrip() {
  const { started, view, gameState, eventsEnabled, day, speed, eventWarnings, activeEvents, facilities } = useGame(
    useShallow((s) => ({
      started: s.started,
      view: s.view,
      gameState: s.gameState,
      eventsEnabled: s.eventsEnabled,
      day: s.day,
      speed: s.speed,
      eventWarnings: s.eventWarnings,
      activeEvents: s.activeEvents,
      facilities: s.facilities,
    })),
  )

  if (!started || view !== 'game') return null
  // §BI 坐火箭过场（登舰 → 座舱 → EVA → 交会 → 对接 → 换景）：电影镜头期间不叠经营预警条，
  // 否则「⚠ 太阳能舱阵列」会压住座舱 T+ 计时（实拍 bh-verify s2/s4）。回到月面后状态未变会自动重新出现。
  if (inRocketSequence(gameState)) return null

  const state = useGame.getState()
  const warnings = eventsEnabled
    ? eventWarnings.map((w) => ({ w, def: EVENT_MAP[w.id] })).filter((x) => !!x.def)
    : []
  const active = eventsEnabled
    ? activeEvents.map((ev) => ({ ev, def: EVENT_MAP[ev.id] })).filter((x) => !!x.def)
    : []
  const overheat = overheatStatus(state)
  const mods = planetModifiers(state)

  const hasAny = warnings.length > 0 || active.length > 0 || (eventsEnabled && overheat.active)
  if (!hasAny) return null

  const lunaShield = facilities.some(
    (f) => f.defId === 'luna_shield' && f.phase >= (BUILDING_MAP.luna_shield?.phases ?? 2),
  )
  const defense = defenseStatus(state, 'luna')

  return (
    <div className="pointer-events-auto flex flex-col gap-1.5">
      <AnimatePresence initial={false}>
        {/* 预警 */}
        {warnings.map(({ w, def }) => {
          const isMeteor = def.category === 'meteor'
          const target = w.meta?.targetUid ? facilities.find((f) => f.uid === w.meta!.targetUid) : null
          const targetName = target ? BUILDING_MAP[target.defId]?.name : null
          const cls = w.meta?.meteorClass ? METEOR_CLASSES[w.meta.meteorClass] : null
          const chance = cls
            ? defense.shieldReady
              ? 1
              : Math.min(1, defense.cappedScore / cls.threat)
            : null
          return (
            <motion.div
              key={`warn-${w.id}`}
              initial={{ opacity: 0, y: -8, height: 0 }}
              animate={{ opacity: 1, y: 0, height: 'auto' }}
              exit={{ opacity: 0, y: -8, height: 0 }}
              transition={{ duration: 0.25 }}
              className={cx(
                'holo-cut overflow-hidden rounded border px-3 py-1.5 backdrop-blur-md',
                isMeteor
                  ? 'holo-pulse border-danger/50 bg-danger/12'
                  : 'holo-pulse-amber border-amber/40 bg-amber/12',
              )}
            >
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                <span
                  className={cx(
                    'flex items-center gap-1.5 font-mono-num text-xs font-bold tracking-[0.12em]',
                    isMeteor ? 'text-danger' : 'text-amber',
                  )}
                >
                  <Icon name="warning" className="h-3.5 w-3.5" />
                  {isMeteor ? '高危预警' : '预警'} · {fmtRemain(day, w.atDay, speed)}
                </span>
                <span className="text-xs font-bold tracking-[0.1em] text-ink">
                  {def.name}
                  <span className="ml-1 font-mono-num text-xs tracking-[0.16em] text-ink-muted">{def.en}</span>
                </span>
                {cls && <span className="text-xs text-danger/85">{cls.name}陨石群</span>}
                {targetName && <span className="text-xs text-gold">锁定：{targetName}</span>}
                {chance !== null && (
                  <span className={cx('font-mono-num text-xs', chance >= 0.8 ? 'text-ok' : 'text-amber')}>
                    {defense.shieldReady
                      ? `磁层护盾就绪 · 100%（−${defense.shieldPowerCost}MW）`
                      : `拦截率 ${Math.round(chance * 100)}% (${defense.cappedScore}/${cls!.threat})`}
                  </span>
                )}
                <span className="flex-1 truncate text-xs text-ink-2/80">{def.desc}</span>
                <Tag tone="gold">建议：{def.advice}</Tag>
              </div>
            </motion.div>
          )
        })}

        {/* 激活事件 */}
        {active.map(({ ev, def }) => {
          const remain = Math.max(0, ev.endDay - day)
          const color = SEVERITY_COLOR[def.severity] ?? 'var(--color-amber)'
          const solar = mods.luna.solar
          const mining = mods.luna.mining
          // C3 二轮：比邻星三事件效果文案（奇观安抚 = 完工万家灯火塔/比邻星之门数量）
          const proximaWonders = facilities.filter(
            (f) =>
              f.planet === 'earth' &&
              (f.defId === 'proxima_pantheon' || f.defId === 'proxima_gateway') &&
              f.phase >= (BUILDING_MAP[f.defId]?.phases ?? 2),
          ).length
          const psychMult = Math.min(0.97, 0.9 + proximaWonders * 0.035)
          const effect =
            def.id === 'solar_storm'
              ? `太阳能发电 ×${solar.toFixed(2)}${lunaShield ? '（护盾生效）' : ''}`
              : def.id === 'moonquake'
                ? `采矿产出 ×${mining.toFixed(2)}`
                : def.id === 'meteor_rain'
                  ? `设施受损风险${lunaShield ? ' · 护盾已拦截' : ' · 需维修'}`
                  : def.id === 'proxima_flare'
                    ? `光伏/聚变输出 ×${mods.earth.solar.toFixed(2)}${mods.earth.solar > 0.5 ? '（护盾生效）' : ''}`
                    : def.id === 'proxima_wind'
                      ? `氦-3/水冰持续冲蚀 −0.6%/天 · 采矿 ×${mods.earth.mining.toFixed(2)}`
                      : def.id === 'proxima_psych'
                        ? `殖民地面出勤 ×${psychMult.toFixed(2)}${proximaWonders ? ` · 奇观安抚 ×${proximaWonders}` : ''}`
                        : def.desc
          return (
            <motion.div
              key={`active-${ev.id}`}
              initial={{ opacity: 0, y: -8, height: 0 }}
              animate={{ opacity: 1, y: 0, height: 'auto' }}
              exit={{ opacity: 0, y: -8, height: 0 }}
              transition={{ duration: 0.25 }}
              className="holo-cut overflow-hidden rounded border bg-surface/90 px-3 py-1.5 backdrop-blur-md"
              style={{ borderColor: `${color}77` }}
            >
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                <span
                  className="holo-pulse flex items-center gap-1.5 font-mono-num text-xs font-bold tracking-[0.12em]"
                  style={{ color }}
                >
                  <span className="h-1.5 w-1.5 rounded-full bg-current" />
                  灾变生效
                </span>
                <span className="text-xs font-bold tracking-[0.1em] text-ink">
                  {def.name}
                  <span className="ml-1 font-mono-num text-xs tracking-[0.16em] text-ink-muted">{def.en}</span>
                </span>
                <span
                  className="rounded-sm px-1.5 py-0.5 font-mono-num text-xs leading-none"
                  style={{ color, border: `1px solid ${color}55`, background: `${color}14` }}
                >
                  {remain > 0 ? `剩余 ${remain.toFixed(1)}d` : '瞬时事件'}
                </span>
                <span className="flex-1 truncate text-xs" style={{ color }}>
                  {effect}
                </span>
                <span className="text-xs text-amber">应对：{def.advice}</span>
              </div>
            </motion.div>
          )
        })}

        {/* 发动机过热 */}
        {eventsEnabled && overheat.active && (
          <motion.div
            key="overheat"
            initial={{ opacity: 0, y: -8, height: 0 }}
            animate={{ opacity: 1, y: 0, height: 'auto' }}
            exit={{ opacity: 0, y: -8, height: 0 }}
            transition={{ duration: 0.25 }}
            className="holo-pulse-amber holo-cut overflow-hidden rounded border border-danger/45 bg-danger/12 px-3 py-1.5 backdrop-blur-md"
          >
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
              <span className="flex items-center gap-1.5 font-mono-num text-xs font-bold tracking-[0.12em] text-danger">
                <Icon name="warning" className="h-3.5 w-3.5" />
                发动机过热 OVERHEAT
              </span>
              <span className="font-mono-num text-xs text-danger/90">
                发动机 {overheat.engines} / 散热塔 {overheat.cooling} · 推力增速 ×0.5
              </span>
              <span className="flex-1" />
              <span className="text-xs text-gold">建议：建「散热塔阵列」（2 座承载 4 台）</span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}