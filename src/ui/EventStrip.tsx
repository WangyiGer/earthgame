import { AnimatePresence, motion } from 'framer-motion'
import { useGame } from '../store/useStore'
import { EVENT_MAP, overheatStatus, planetModifiers } from '../game/events'
import { BUILDING_MAP, METEOR_CLASSES } from '../game/constants'
import { defenseStatus } from '../game/defense'

const SEVERITY_COLOR: Record<string, string> = {
  low: '#7cc8ff',
  mid: '#ffb066',
  high: '#ff9a9a',
}

function fmtRemain(day: number, atDay: number, speed: number): string {
  // 1 游戏天 = 2 现实秒；暂停时速度按 1 计算，倒计时冻结在 UI 上
  const seconds = Math.max(0, atDay - day) * 2 / Math.max(1, speed)
  if (seconds >= 60) return `T-${Math.floor(seconds / 60)}m${Math.round(seconds % 60)}s`
  return `T-${Math.ceil(seconds)}s`
}

/** 事件预警条：预警倒计时（琥珀脉冲）/ 激活事件 / 过热告警；无内容时隐藏 */
export default function EventStrip() {
  const state = useGame()
  const { started, view, eventsEnabled, day, speed, eventWarnings, activeEvents, facilities } = state

  if (!started || view !== 'game') return null

  const warnings = eventsEnabled
    ? eventWarnings
        .map((w) => ({ w, def: EVENT_MAP[w.id] }))
        .filter((x) => !!x.def)
    : []
  const active = eventsEnabled
    ? activeEvents
        .map((ev) => ({ ev, def: EVENT_MAP[ev.id] }))
        .filter((x) => !!x.def)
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
          const target = w.meta?.targetUid
            ? facilities.find((f) => f.uid === w.meta!.targetUid)
            : null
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
              className={`holo-cut overflow-hidden rounded border px-3 py-1.5 backdrop-blur-md ${
                isMeteor
                  ? 'holo-pulse border-[#ff5a5a99] bg-[#2a0808f0]'
                  : 'holo-pulse-amber border-[#ffb06666] bg-[#2a1608e6]'
              }`}
            >
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                <span
                  className={`font-mono-num text-[10px] font-bold tracking-[0.16em] ${
                    isMeteor ? 'text-[#ff6b6b]' : 'text-[#ffb066]'
                  }`}
                >
                  {isMeteor ? '◆ 高危预警' : '⚠ 预警'} · {fmtRemain(day, w.atDay, speed)}
                </span>
                <span className="text-[11px] font-bold tracking-[0.1em] text-[#ffe0b8]">
                  {def.name}
                  <span className="ml-1 text-[9px] tracking-[0.2em] text-[#b89a72]">{def.en}</span>
                </span>
                {cls && <span className="text-[9px] text-[#ffb0a0]">{cls.name}陨石群</span>}
                {targetName && <span className="text-[9px] text-[#ffd9a0]">锁定：{targetName}</span>}
                {chance !== null && (
                  <span className={`font-mono-num text-[9px] ${chance >= 0.8 ? 'text-[#7cffb2]' : 'text-[#ffb066]'}`}>
                    {defense.shieldReady
                      ? `磁层护盾就绪 · 100%（−${defense.shieldPowerCost}MW）`
                      : `拦截率 ${Math.round(chance * 100)}% (${defense.cappedScore}/${cls!.threat})`}
                  </span>
                )}
                <span className="flex-1 truncate text-[10px] text-[#d7b98f]">{def.desc}</span>
                <span className="rounded-sm border border-[#ffb06644] bg-[#ffb06614] px-1.5 py-[1px] text-[9px] text-[#ffd9a0]">
                  建议：{def.advice}
                </span>
              </div>
            </motion.div>
          )
        })}

        {/* 激活事件 */}
        {active.map(({ ev, def }) => {
          const remain = Math.max(0, ev.endDay - day)
          const color = SEVERITY_COLOR[def.severity] ?? '#ffb066'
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
              className="holo-cut overflow-hidden rounded border bg-[#2a0a0ae6] px-3 py-1.5 backdrop-blur-md"
              style={{ borderColor: `${color}77` }}
            >
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                <span className="holo-pulse font-mono-num text-[10px] font-bold tracking-[0.16em]" style={{ color }}>
                  ● 灾变生效
                </span>
                <span className="text-[11px] font-bold tracking-[0.1em] text-white">
                  {def.name}
                  <span className="ml-1 text-[9px] tracking-[0.2em] text-[#c99]">{def.en}</span>
                </span>
                <span className="rounded-sm px-1.5 py-[1px] font-mono-num text-[9px]" style={{ color, border: `1px solid ${color}55`, background: `${color}14` }}>
                  {remain > 0 ? `剩余 ${remain.toFixed(1)}d` : '瞬时事件'}
                </span>
                <span className="flex-1 truncate text-[10px]" style={{ color: `${color}dd` }}>
                  {effect}
                </span>
                <span className="text-[9px] text-[#ffb066]">应对：{def.advice}</span>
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
            className="holo-pulse-amber holo-cut overflow-hidden rounded border border-[#ff5a5a88] bg-[#2a0a0ae6] px-3 py-1.5 backdrop-blur-md"
          >
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
              <span className="font-mono-num text-[10px] font-bold tracking-[0.16em] text-[#ff9a9a]">
                🔥 发动机过热 OVERHEAT
              </span>
              <span className="font-mono-num text-[10px] text-[#ffc9c9]">
                发动机 {overheat.engines} / 散热塔 {overheat.cooling} · 推力增速 ×0.5
              </span>
              <span className="flex-1" />
              <span className="text-[9px] text-[#ffd9a0]">建议：建「散热塔阵列」（2 座承载 4 台）</span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
