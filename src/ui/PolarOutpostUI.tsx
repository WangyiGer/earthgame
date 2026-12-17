import { useEffect, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import { useGame } from '../store/useStore'
import { BUILDING_MAP } from '../game/constants'
import { USER_HIRES_ASSETS } from '../three/user-hires-assets'
import { polarCounts, polarPhase, usePolar } from '../three/polar/polarState'

/**
 * 极地前哨 HUD：把 7 座原型机并网 + 4 座等离子塔重启做成一条可点击的演示关卡。
 * 样式复用项目现有 holo-panel / holo-btn / 金色强调，不新造一整套 UI 语言。
 */
export default function PolarOutpostUI() {
  const view = useGame((s) => s.view)
  const backToTitle = useGame((s) => s.backToTitle)
  const links = usePolar((s) => s.links)
  const pylons = usePolar((s) => s.pylons)
  const connectModel = usePolar((s) => s.connectModel)
  const togglePylon = usePolar((s) => s.togglePylon)
  const reset = usePolar((s) => s.reset)
  const counts = polarCounts(links, pylons)
  const phase = polarPhase(links, pylons)
  const [banner, setBanner] = useState(false)
  const [demoRunning, setDemoRunning] = useState(false)
  const demoTimers = useRef<number[]>([])

  const clearDemo = () => {
    demoTimers.current.forEach((t) => window.clearTimeout(t))
    demoTimers.current = []
  }

  useEffect(() => () => clearDemo(), [])

  const runDemo = () => {
    if (demoRunning) return
    setDemoRunning(true)
    USER_HIRES_ASSETS.forEach((a, i) => {
      demoTimers.current.push(window.setTimeout(() => connectModel(a.id), 420 + i * 430))
    })
    pylons.forEach((_, i) => {
      demoTimers.current.push(
        window.setTimeout(() => togglePylon(i), 420 + USER_HIRES_ASSETS.length * 430 + i * 460),
      )
    })
    demoTimers.current.push(window.setTimeout(() => setDemoRunning(false), 5400))
  }

  useEffect(() => {
    if (!counts.complete) {
      setBanner(false)
      return
    }
    setBanner(true)
    const t = window.setTimeout(() => setBanner(false), 5600)
    return () => window.clearTimeout(t)
  }, [counts.complete])

  if (view !== 'polar') return null

  const phaseLabel =
    phase === 'online' ? '阵列在线' : phase === 'charging' ? '同步中' : phase === 'linking' ? '并网中' : '阵列离线'
  const phaseColor =
    phase === 'online' ? 'var(--color-ok)' : phase === 'charging' ? 'var(--color-gold)' : 'var(--color-ink-muted)'

  return (
    <div
      className="pointer-events-none absolute inset-0 z-30"
      data-testid="polar-ui"
      data-polar-phase={phase}
      data-polar-linked={counts.linked}
      data-polar-active={counts.active}
    >
      {/* 左上：任务面板 */}
      <div className="pointer-events-auto absolute left-5 top-4 w-[318px] max-h-[calc(100vh-32px)] overflow-auto holo-panel holo-corner p-4">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="holo-title text-xs tracking-[0.3em] text-accent">UEG · POLAR OUTPOST</div>
            <div className="mt-1 text-[22px] font-bold tracking-[0.14em] text-white [text-shadow:0_0_18px_rgba(116,231,255,0.38)]">
              极地前哨
            </div>
            <div className="mt-0.5 text-xs tracking-[0.22em] text-ink-muted">AURORA OUTPOST · SITE 07</div>
          </div>
          <span className="mt-1 h-2 w-2 shrink-0 rounded-full" style={{ background: phaseColor, boxShadow: `0 0 10px ${phaseColor}` }} />
        </div>

        <div className="mt-4 border-y border-accent/20 py-2">
          <div className="flex items-center justify-between">
            <span className="text-xs tracking-[0.24em] text-accent/70">MISSION · 唤醒前哨</span>
            <span className="text-xs tracking-[0.18em]" style={{ color: phaseColor }}>
              {phaseLabel}
            </span>
          </div>
          <div className="mt-1.5 text-xs leading-relaxed text-ink-dim">
            将 7 座原型机接入环冠阵列，重启 4 座等离子塔，打开冰层隧道。
          </div>
        </div>

        {/* 原型机 */}
        <div className="mt-3">
          <div className="flex items-center justify-between text-xs tracking-[0.2em]">
            <span className="text-ink-2">01 · 原型机并网</span>
            <span className="font-mono-num text-gold">{counts.linked}/{counts.totalModels}</span>
          </div>
          <div className="mt-1.5 h-1 w-full overflow-hidden rounded bg-surface">
            <div
              className="h-full rounded-full bg-gradient-to-r from-amber to-gold transition-[width] duration-500"
              style={{ width: `${(counts.linked / counts.totalModels) * 100}%` }}
            />
          </div>
          <div className="mt-2 space-y-1">
            {USER_HIRES_ASSETS.map((a) => {
              const on = !!links[a.id]
              const building = BUILDING_MAP[a.buildingId]
              return (
                <button
                  key={a.id}
                  type="button"
                  data-testid={`polar-link-${a.id}`}
                  data-building-id={a.buildingId}
                  title={a.mappingNote}
                  onClick={() => connectModel(a.id)}
                  disabled={on}
                  className={`group flex w-full items-center gap-2 rounded-sm border px-2 py-1 text-left transition-colors ${
                    on
                      ? 'border-ok/20 bg-ok/5 text-ok'
                      : 'border-accent/15 bg-surface/55 text-ink-dim hover:border-accent/40 hover:bg-accent/5'
                  }`}
                >
                  <span className={`h-1.5 w-1.5 rounded-full ${on ? 'bg-ok' : 'bg-line-strong'}`} />
                  <span className="w-7 shrink-0 font-mono-num text-xs text-accent/75">{a.id.toUpperCase()}</span>
                  <span className="min-w-0 flex-1 truncate text-xs tracking-[0.08em]">{building?.name ?? a.name.replace('高模 ', '')}</span>
                  <span className="text-xs tracking-[0.14em] opacity-60">{on ? 'LINKED' : 'LINK'}</span>
                </button>
              )
            })}
          </div>
        </div>

        {/* 等离子塔 */}
        <div className="mt-3">
          <div className="flex items-center justify-between text-xs tracking-[0.2em]">
            <span className="text-ink-2">02 · 等离子塔重启</span>
            <span className="font-mono-num text-gold">{counts.active}/{counts.totalPylons}</span>
          </div>
          <div className="mt-2 grid grid-cols-4 gap-1">
            {pylons.map((on, i) => (
              <button
                key={i}
                type="button"
                data-testid={`polar-pylon-${i + 1}`}
                onClick={() => togglePylon(i)}
                className={`rounded-sm border px-1 py-2 text-center transition-colors ${
                  on
                    ? 'border-accent/50 bg-accent/10 text-ink shadow-[0_0_10px_rgba(116,231,255,0.25)]'
                    : 'border-accent/20 bg-surface/55 text-ink-faint hover:border-accent/40'
                }`}
              >
                <span className="block font-mono-num text-[12px]">T{i + 1}</span>
                <span className="mt-0.5 block text-xs tracking-[0.12em]">{on ? 'ON' : 'OFF'}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="mt-3 grid grid-cols-2 gap-1.5">
          <button
            type="button"
            data-testid="polar-auto"
            onClick={runDemo}
            disabled={demoRunning}
            className="holo-btn holo-btn-gold holo-cut rounded px-2 py-2 text-xs tracking-[0.16em] disabled:opacity-55"
          >
            {demoRunning ? '演示中…' : '自动演示'}
          </button>
          <button
            type="button"
            data-testid="polar-reset"
            onClick={() => {
              clearDemo()
              setDemoRunning(false)
              reset()
            }}
            className="holo-btn holo-cut rounded px-2 py-2 text-xs tracking-[0.16em] text-ink-dim"
          >
            重置阵列
          </button>
        </div>
        <div className="mt-2 text-xs leading-relaxed text-ink-faint">
          近景会自动切到 7 座高模中的最多 2 座；离开即回低模代理。
        </div>
      </div>

      {/* 右上：遥测 */}
      <div className="pointer-events-auto absolute right-5 top-4 w-[232px] holo-panel holo-corner p-4">
        <div className="flex items-center justify-between">
          <div className="text-xs tracking-[0.3em] text-accent">OUTPOST TELEMETRY</div>
          <button
            type="button"
            onClick={backToTitle}
            className="holo-btn holo-cut whitespace-nowrap px-2 py-0.5 text-xs tracking-[0.16em] text-ink-dim"
          >
            返回标题
          </button>
        </div>
        <div className="mt-4 space-y-2">
          {[
            ['电网负载', `${Math.round((counts.linked / counts.totalModels) * 100)}%`, 'var(--color-gold)'],
            ['塔阵列', `${counts.active} / ${counts.totalPylons} BEAM`, 'var(--color-accent)'],
            ['冰层隧道', counts.complete ? 'OPEN' : 'SEALED', counts.complete ? 'var(--color-ok)' : 'var(--color-amber)'],
            ['环境', '−54°C · AURORA / CLEAR', 'var(--tx-secondary)'],
          ].map(([label, value, color]) => (
            <div key={label} className="flex items-center justify-between border-b border-accent/10 pb-1.5">
              <span className="text-xs tracking-[0.12em] text-ink-muted">{label}</span>
              <span className="font-mono-num text-xs" style={{ color }}>
                {value}
              </span>
            </div>
          ))}
        </div>
        <div className="mt-3 border border-amber/13 bg-amber/5 px-2 py-2 text-xs leading-relaxed text-gold-2/80">
          <span className="text-gold">提示：</span>点击雪地上的高模原型机，或点击塔基，完成同步。
        </div>
        <div className="mt-3 text-xs tracking-[0.16em] text-ink-faint">
          UEG · ICE SHELF DIVISION / 2026
        </div>
      </div>

      {/* 底部操作提示 */}
      <div className="absolute bottom-4 left-1/2 -translate-x-1/2 text-center text-xs tracking-[0.18em] text-ink-muted">
        <div className="flex items-center justify-center gap-3">
          <span><kbd className="rounded border border-accent/25 bg-accent/5 px-1.5 py-0.5 text-xs text-ink-2">点击</kbd> 原型机 / 塔基</span>
          <span><kbd className="rounded border border-accent/25 bg-accent/5 px-1.5 py-0.5 text-xs text-ink-2">拖动</kbd> 旋转视角</span>
          <span><kbd className="rounded border border-accent/25 bg-accent/5 px-1.5 py-0.5 text-xs text-ink-2">滚轮</kbd> 缩放</span>
        </div>
      </div>

      {/* 完成横幅 */}
      {banner && (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="pointer-events-none absolute left-1/2 top-[18%] -translate-x-1/2 text-center"
        >
          <div className="text-xs tracking-[0.55em] text-ok [text-shadow:0_0_16px_rgba(124,255,178,0.7)]">
            AURORA SYNC COMPLETE
          </div>
          <div className="mt-2 text-[26px] font-bold tracking-[0.24em] text-white [text-shadow:0_0_22px_rgba(116,231,255,0.55)]">
            极光已点亮
          </div>
          <div className="mt-1 text-xs tracking-[0.22em] text-ink-2/80">7 座原型机与 4 座等离子塔已并入同一电网</div>
        </motion.div>
      )}
    </div>
  )
}
