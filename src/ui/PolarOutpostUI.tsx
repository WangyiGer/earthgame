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
  const phaseColor = phase === 'online' ? '#7cffb2' : phase === 'charging' ? '#ffd9a0' : '#7fb4cc'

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
            <div className="holo-title text-[9px] tracking-[0.3em] text-[#74e7ff]">UEG · POLAR OUTPOST</div>
            <div className="mt-1 text-[22px] font-bold tracking-[0.14em] text-white [text-shadow:0_0_18px_rgba(116,231,255,0.38)]">
              极地前哨
            </div>
            <div className="mt-0.5 text-[9px] tracking-[0.22em] text-[#7f9bad]">AURORA OUTPOST · SITE 07</div>
          </div>
          <span className="mt-1 h-2 w-2 shrink-0 rounded-full" style={{ background: phaseColor, boxShadow: `0 0 10px ${phaseColor}` }} />
        </div>

        <div className="mt-4 border-y border-[#74e7ff26] py-2">
          <div className="flex items-center justify-between">
            <span className="text-[9px] tracking-[0.24em] text-[#74e7ff]/70">MISSION · 唤醒前哨</span>
            <span className="text-[9px] tracking-[0.18em]" style={{ color: phaseColor }}>
              ● {phaseLabel}
            </span>
          </div>
          <div className="mt-1.5 text-[11px] leading-relaxed text-[#9fc4d4]">
            将 7 座原型机接入环冠阵列，重启 4 座等离子塔，打开冰层隧道。
          </div>
        </div>

        {/* 原型机 */}
        <div className="mt-3">
          <div className="flex items-center justify-between text-[9px] tracking-[0.2em]">
            <span className="text-[#bfeaff]">01 · 原型机并网</span>
            <span className="font-mono-num text-[#ffd9a0]">{counts.linked}/{counts.totalModels}</span>
          </div>
          <div className="mt-1.5 h-1 w-full overflow-hidden rounded bg-[#0b1622]">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#b96b2f] to-[#ffd9a0] transition-[width] duration-500"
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
                      ? 'border-[#7cffb233] bg-[#7cffb20a] text-[#b6e9ce]'
                      : 'border-[#74e7ff18] bg-[#0a121e]/55 text-[#9fc4d4] hover:border-[#74e7ff66] hover:bg-[#74e7ff0d]'
                  }`}
                >
                  <span className={`h-1.5 w-1.5 rounded-full ${on ? 'bg-[#7cffb2]' : 'bg-[#4d6a7f]'}`} />
                  <span className="w-7 shrink-0 font-mono-num text-[9px] text-[#74e7ff]/75">{a.id.toUpperCase()}</span>
                  <span className="min-w-0 flex-1 truncate text-[10px] tracking-[0.08em]">{building?.name ?? a.name.replace('高模 ', '')}</span>
                  <span className="text-[8px] tracking-[0.14em] opacity-60">{on ? 'LINKED' : 'LINK ▸'}</span>
                </button>
              )
            })}
          </div>
        </div>

        {/* 等离子塔 */}
        <div className="mt-3">
          <div className="flex items-center justify-between text-[9px] tracking-[0.2em]">
            <span className="text-[#bfeaff]">02 · 等离子塔重启</span>
            <span className="font-mono-num text-[#ffd9a0]">{counts.active}/{counts.totalPylons}</span>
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
                    ? 'border-[#74e7ff88] bg-[#74e7ff1a] text-[#d7fbff] shadow-[0_0_10px_rgba(116,231,255,0.25)]'
                    : 'border-[#74e7ff22] bg-[#0a121e]/55 text-[#6f97ab] hover:border-[#74e7ff66]'
                }`}
              >
                <span className="block font-mono-num text-[12px]">T{i + 1}</span>
                <span className="mt-0.5 block text-[8px] tracking-[0.12em]">{on ? 'ON' : 'OFF'}</span>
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
            className="holo-btn holo-btn-gold holo-cut rounded px-2 py-2 text-[9px] tracking-[0.16em] disabled:opacity-55"
          >
            {demoRunning ? '演示中…' : '自动演示 ▸'}
          </button>
          <button
            type="button"
            data-testid="polar-reset"
            onClick={() => {
              clearDemo()
              setDemoRunning(false)
              reset()
            }}
            className="holo-btn holo-cut rounded px-2 py-2 text-[9px] tracking-[0.16em] text-[#9fd9ef]"
          >
            重置阵列
          </button>
        </div>
        <div className="mt-2 text-[9px] leading-relaxed text-[#6f97ab]">
          近景会自动切到 7 座高模中的最多 2 座；离开即回低模代理。
        </div>
      </div>

      {/* 右上：遥测 */}
      <div className="pointer-events-auto absolute right-5 top-4 w-[232px] holo-panel holo-corner p-4">
        <div className="flex items-center justify-between">
          <div className="text-[9px] tracking-[0.3em] text-[#74e7ff]">OUTPOST TELEMETRY</div>
          <button
            type="button"
            onClick={backToTitle}
            className="holo-btn holo-cut px-2 py-0.5 text-[9px] tracking-[0.16em] text-[#9fd9ef]"
          >
            返回标题
          </button>
        </div>
        <div className="mt-4 space-y-2">
          {[
            ['电网负载', `${Math.round((counts.linked / counts.totalModels) * 100)}%`, '#ffd9a0'],
            ['塔阵列', `${counts.active} / ${counts.totalPylons} BEAM`, '#74e7ff'],
            ['冰层隧道', counts.complete ? 'OPEN' : 'SEALED', counts.complete ? '#7cffb2' : '#ffb066'],
            ['环境', '−54°C · AURORA / CLEAR', '#9fc4d4'],
          ].map(([label, value, color]) => (
            <div key={label} className="flex items-center justify-between border-b border-[#74e7ff12] pb-1.5">
              <span className="text-[9px] tracking-[0.12em] text-[#7f9bad]">{label}</span>
              <span className="font-mono-num text-[10px]" style={{ color }}>
                {value}
              </span>
            </div>
          ))}
        </div>
        <div className="mt-3 border border-[#ffb06622] bg-[#ffb06608] px-2 py-2 text-[9px] leading-relaxed text-[#d7b394]">
          <span className="text-[#ffd9a0]">提示：</span>点击雪地上的高模原型机，或点击塔基，完成同步。
        </div>
        <div className="mt-3 text-[8px] tracking-[0.16em] text-[#4f7186]">
          UEG · ICE SHELF DIVISION / 2026
        </div>
      </div>

      {/* 底部操作提示 */}
      <div className="absolute bottom-4 left-1/2 -translate-x-1/2 text-center text-[9px] tracking-[0.18em] text-[#7f9bad]">
        <div className="flex items-center justify-center gap-3">
          <span><kbd className="rounded border border-[#74e7ff33] bg-[#74e7ff0d] px-1.5 py-0.5 text-[8px] text-[#bfeaff]">点击</kbd> 原型机 / 塔基</span>
          <span><kbd className="rounded border border-[#74e7ff33] bg-[#74e7ff0d] px-1.5 py-0.5 text-[8px] text-[#bfeaff]">拖动</kbd> 旋转视角</span>
          <span><kbd className="rounded border border-[#74e7ff33] bg-[#74e7ff0d] px-1.5 py-0.5 text-[8px] text-[#bfeaff]">滚轮</kbd> 缩放</span>
        </div>
      </div>

      {/* 完成横幅 */}
      {banner && (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="pointer-events-none absolute left-1/2 top-[18%] -translate-x-1/2 text-center"
        >
          <div className="text-[9px] tracking-[0.55em] text-[#7cffb2] [text-shadow:0_0_16px_rgba(124,255,178,0.7)]">
            AURORA SYNC COMPLETE
          </div>
          <div className="mt-2 text-[26px] font-bold tracking-[0.24em] text-white [text-shadow:0_0_22px_rgba(116,231,255,0.55)]">
            极光已点亮
          </div>
          <div className="mt-1 text-[10px] tracking-[0.22em] text-[#bfeaff]/80">7 座原型机与 4 座等离子塔已并入同一电网</div>
        </motion.div>
      )}
    </div>
  )
}
