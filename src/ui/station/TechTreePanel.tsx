import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { motion } from 'framer-motion'
import { BUILDING_MAP, TECH_DEFS } from '../../game/constants'
import { getMissingRequires, getMissingTechCost, getMissingTravelCount, getTechNodeStatus, isTechUnlocked } from '../../game/tech'
import { useGame } from '../../store/useStore'
import type { TechCost, TechDef, TechId } from '../../game/types'

const TECH_ORDER: TechId[] = [
  'orbital_ring',
  'efficient_launch',
  'advanced_he3',
  'earth_engine_boost',
  'luna_auto_drone',
  'ark_prototype',
  'stellar_navigation',
]

const STATUS_LABEL = {
  unlocked: '已解锁',
  available: '可研发',
  locked: '前置锁定',
  travel: '物流不足',
  insufficient: '资源不足',
} as const

const STATUS_CLASS = {
  unlocked:
    'border-[#ffd9a0]/80 bg-[#ffd9a0]/10 shadow-[0_0_18px_rgba(255,217,160,0.14)] text-[#ffe9c8]',
  available:
    'border-[#7fd8ef]/80 bg-[#35e0ff]/10 shadow-[0_0_20px_rgba(53,224,255,0.22)] text-[#dff6ff]',
  locked: 'border-[#31566b]/60 bg-[#08131e]/75 text-[#6f97ab] opacity-60',
  travel: 'border-[#c98aff]/60 bg-[#c98aff]/8 text-[#e2c9ff] opacity-85',
  insufficient: 'border-[#ffb066]/60 bg-[#ffb066]/8 text-[#ffd9a0] opacity-80',
}

function CostLine({ cost, missing }: { cost: TechCost; missing?: TechCost }) {
  const parts: string[] = []
  const push = (label: string, value: number | undefined, miss: number | undefined) => {
    if (!value) return
    parts.push(`${label} ${value}${miss ? `（缺${miss}）` : ''}`)
  }
  push('拨款', cost.credits, missing?.credits)
  push('合金', cost.alloy, missing?.alloy)
  push('组件', cost.components, missing?.components)
  push('氦-3', cost.he3, missing?.he3)
  push('科技点', cost.techPoints, missing?.techPoints)
  return <span className="font-mono-num text-[10px] text-[#ffd9a0]">{parts.join(' · ') || '无消耗'}</span>
}

function EffectLine({ def }: { def: TechDef }) {
  const effects: string[] = []
  if (def.unlockBuildings?.length) {
    effects.push(`解锁：${def.unlockBuildings.map((id) => BUILDING_MAP[id]?.name ?? id).join(' / ')}`)
  }
  const multiplier = def.effects?.launchCostMultiplier
  if (multiplier) effects.push(`登舰装货成本降低 ${Math.round((1 - multiplier) * 100)}%`)
  const thrust = def.effects?.thrustMultiplier
  if (thrust) effects.push(`行星发动机推力 ×${thrust}`)
  const mine = def.effects?.mineMultiplier
  if (mine) effects.push(`月面无人采矿 ×${mine}`)
  if (def.effects?.departureRequired) effects.push('解锁启航前置')
  return <span className="block min-h-5 text-[10px] leading-5 text-[#9fd9ef]">{effects.join(' · ') || def.desc}</span>
}

function TechEdge({ from, to }: { from: TechDef; to: TechDef }) {
  const state = useGame.getState()
  const lit =
    isTechUnlocked(state.techTree, from.id) && isTechUnlocked(state.techTree, to.id)
  return (
    <line
      x1={from.ui.x}
      y1={from.ui.y}
      x2={to.ui.x}
      y2={to.ui.y}
      vectorEffect="non-scaling-stroke"
      stroke={lit ? '#ffd9a0' : '#274d62'}
      strokeWidth={lit ? 1.2 : 0.8}
      strokeDasharray={lit ? '0' : '1.2 1.4'}
      opacity={lit ? 0.9 : 0.75}
    />
  )
}

function TechNodeCard({
  def,
  onSelect,
}: {
  def: TechDef
  onSelect: (id: TechId) => void
}) {
  const state = useGame.getState()
  const status = getTechNodeStatus(state, def.id)
  // 'travel' 也可点开确认框查看物流缺口（确认按钮会被禁用）
  const clickable = status === 'available' || status === 'insufficient' || status === 'travel'
  return (
    <button
      type="button"
      onClick={() => clickable && onSelect(def.id)}
      className={`absolute z-10 w-56 -translate-x-1/2 -translate-y-1/2 border px-3 py-2.5 text-left backdrop-blur-md transition ${STATUS_CLASS[status]} ${
        clickable ? 'cursor-pointer hover:brightness-125' : 'cursor-not-allowed'
      }`}
      style={{ left: `${def.ui.x}%`, top: `${def.ui.y}%`, clipPath: 'polygon(10px 0, 100% 0, 100% calc(100% - 10px), calc(100% - 10px) 100%, 0 100%, 0 10px)' }}
    >
      <div className="flex items-start justify-between gap-2">
        <span className="text-[13px] font-bold tracking-wide">{def.name}</span>
        <span className="text-[8px] tracking-[0.18em] opacity-80">{def.enName}</span>
      </div>
      <div className="mt-1"><CostLine cost={def.cost} /></div>
      <div className="mt-1"><EffectLine def={def} /></div>
      <div className="mt-1.5 flex items-center justify-between text-[9px] tracking-[0.2em]">
        <span>{STATUS_LABEL[status]}</span>
        <span className="opacity-70">{`T${def.ui.tier}`}</span>
      </div>
    </button>
  )
}

function UnlockConfirm({ id, onClose }: { id: TechId; onClose: () => void }) {
  const unlockTech = useGame((s) => s.unlockTech)
  const state = useGame.getState()
  const def = TECH_DEFS[id]
  const status = getTechNodeStatus(state, id)
  const missingCost = status === 'insufficient' ? getMissingTechCost(state, def.cost) : undefined
  const missingRequires = getMissingRequires(state.techTree, def)
  const missingTravel = getMissingTravelCount(state, def)
  const [failure, setFailure] = useState<string | null>(null)

  const confirm = () => {
    const result = unlockTech(id)
    if (result.ok) onClose()
    else if (result.reason === 'missing_prereq') setFailure('前置科技未完成')
    else if (result.reason === 'missing_travel') {
      setFailure(`物流航次不足：还需 ${result.missingTravel ?? missingTravel} 航次`)
    } else if (result.reason === 'insufficient_resources') setFailure('资源不足')
    else setFailure('无法解锁')
  }

  return (
    <div className="absolute inset-0 z-30 grid place-items-center bg-[#02070d]/72 p-4">
      <motion.div
        initial={{ scale: 0.96, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ duration: 0.18 }}
        className="holo-panel holo-cut w-[min(92vw,520px)] border-[#ffd9a0]/45 p-5"
      >
        <div className="flex items-start justify-between">
          <div>
            <div className="holo-title">RESEARCH CONFIRM</div>
            <div className="mt-2 text-[18px] font-bold tracking-wide text-[#ffe9c8]">{def.name}</div>
            <div className="text-[9px] tracking-[0.25em] text-[#9fb8cc]">{def.enName}</div>
          </div>
          <button type="button" onClick={onClose} className="text-[#7fd8ef] hover:text-white">✕</button>
        </div>

        <p className="mt-4 text-[12px] leading-6 text-[#dff6ff]">{def.desc}</p>
        <div className="mt-3 text-[11px] text-[#9fd9ef]"><EffectLine def={def} /></div>

        <div className="mt-5 border-t border-[#35e0ff22] pt-3">
          <div className="text-[9px] tracking-[0.3em] text-[#7fd8ef]">REQUIRED COST</div>
          <div className="mt-1.5"><CostLine cost={def.cost} missing={missingCost} /></div>
        </div>

        {missingRequires.length > 0 && (
          <div className="mt-3 text-[11px] text-[#ffb066]">
            前置未完成：{missingRequires.map((req) => TECH_DEFS[req].name).join(' / ')}
          </div>
        )}
        {def.requiresTravelCount ? (
          <div className={`mt-3 text-[11px] ${missingTravel > 0 ? 'text-[#c98aff]' : 'text-[#9fd9ef]'}`}>
            物流要求：累计 {def.requiresTravelCount} 航次地月物流（当前 {state.stats.travelCount ?? 0}
            {missingTravel > 0 ? `，还差 ${missingTravel}` : '，已满足'}）
          </div>
        ) : null}
        {failure && <div className="mt-3 text-[11px] text-[#ff8a8a]">{failure}</div>}

        <div className="mt-6 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="holo-btn holo-cut px-4 py-2 text-[11px] tracking-[0.2em] text-[#9fb8cc]"
          >
            取消
          </button>
          <button
            type="button"
            disabled={status !== 'available'}
            onClick={confirm}
            className="holo-btn holo-cut px-5 py-2 text-[11px] tracking-[0.2em] text-[#ffe9c8] disabled:opacity-35 disabled:cursor-not-allowed"
          >
            确认研发
          </button>
        </div>
      </motion.div>
    </div>
  )
}

/** 视图缩放极值（G2）：过小文字看不清，过大像素锯齿 */
const ZOOM_MIN = 0.8
const ZOOM_MAX = 1.5

export default function TechTreePanel() {
  const open = useGame((s) => s.systemOpen)
  const setSystemOpen = useGame((s) => s.setSystemOpen)
  const resources = useGame((s) => s.resources)
  const techTree = useGame((s) => s.techTree)
  const [selected, setSelected] = useState<TechId | null>(null)
  /** Pan/Zoom 视图：x/y 像素平移，scale 0.8–1.5；探针挂在 data-zoom / data-pan-* */
  const [view, setView] = useState({ x: 0, y: 0, scale: 1 })
  const viewportRef = useRef<HTMLDivElement>(null)
  const dragRef = useRef<{ px: number; py: number; vx: number; vy: number; moved: boolean; id: number } | null>(null)
  /** 拖拽刚结束时吞掉节点 click，否则从节点上拖完松手会误开确认框 */
  const suppressClick = useRef(false)

  /** 平移夹紧：视口的 60%，树永远有一角留在画面里（还有重置按钮兜底） */
  const clampView = (x: number, y: number, scale: number) => {
    const el = viewportRef.current
    const maxX = (el?.clientWidth ?? 960) * 0.6
    const maxY = (el?.clientHeight ?? 620) * 0.6
    return {
      x: Math.max(-maxX, Math.min(maxX, x)),
      y: Math.max(-maxY, Math.min(maxY, y)),
      scale,
    }
  }

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSystemOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, setSystemOpen])

  // 滚轮缩放：必须用 passive:false 的原生监听才能 preventDefault，
  // 否则滚轮会先滚面板/页面，科技树缩放被"吃掉"。
  useEffect(() => {
    const el = viewportRef.current
    if (!open || !el) return
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      const rect = el.getBoundingClientRect()
      const mx = e.clientX - rect.left
      const my = e.clientY - rect.top
      setView((v) => {
        const next = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, v.scale * Math.exp(-e.deltaY * 0.0016)))
        const k = next / v.scale
        // 锚点跟随光标：光标下的内容点缩放前后不动，体验才不"飘"
        return clampView(mx - (mx - v.x) * k, my - (my - v.y) * k, next)
      })
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const onPointerDown = (e: ReactPointerEvent) => {
    if (e.button !== 0) return
    suppressClick.current = false
    dragRef.current = { px: e.clientX, py: e.clientY, vx: view.x, vy: view.y, moved: false, id: e.pointerId }
  }
  const onPointerMove = (e: ReactPointerEvent) => {
    const d = dragRef.current
    if (!d) return
    const dx = e.clientX - d.px
    const dy = e.clientY - d.py
    // 4px 阈值：点击不平移，拖拽才动手
    if (!d.moved && Math.hypot(dx, dy) < 4) return
    if (!d.moved) {
      d.moved = true
      // 指针捕获必须等拖拽越过阈值后再设：pointerdown 就 capture 会把
      // click 的目标重定向到视口，节点按钮 / 重置按钮全部点不开（实测坑）。
      try {
        ;(e.currentTarget as HTMLElement).setPointerCapture(d.id)
      } catch {
        /* 某些无头环境没有 pointer capture，丢捕获只是拖出面板时会断，不致命 */
      }
    }
    setView((v) => clampView(d.vx + dx, d.vy + dy, v.scale))
  }
  const endDrag = () => {
    const d = dragRef.current
    dragRef.current = null
    if (d?.moved) suppressClick.current = true
  }

  const handleSelect = (id: TechId) => {
    if (suppressClick.current) return
    setSelected(id)
  }

  if (!open) return null

  const tech = selected ? TECH_DEFS[selected] : null

  return (
    <div className="absolute inset-0 z-50 grid place-items-center bg-[#02070d]/55 p-4" onClick={() => setSystemOpen(false)}>
      <motion.div
        initial={{ opacity: 0, scale: 0.98, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.22 }}
        onClick={(e) => e.stopPropagation()}
        className="holo-panel holo-cut scanlines relative aspect-[1000/760] w-[min(94vw,1120px)] border-[#35e0ff44] overflow-hidden"
      >
        <div className="relative z-10 flex h-full flex-col">
          <div className="flex items-center justify-between border-b border-[#35e0ff22] px-5 py-3">
            <div>
              <div className="holo-title">STATION RESEARCH NETWORK</div>
              <div className="mt-1 text-[16px] font-bold tracking-[0.28em] text-[#dff6ff]">全息科技树 · UEG RESEARCH</div>
            </div>
            <div className="text-right">
              <div className="text-[9px] tracking-[0.3em] text-[#7fd8ef]">TECH POINTS</div>
              <div className="font-mono-num text-[20px] leading-none text-[#ffd9a0]">{techTree.points}</div>
              <div className="mt-1 text-[9px] text-[#9fb8cc]">
                ₵{Math.floor(resources.credits)} · AL{Math.floor(resources.alloy)} · CMP{Math.floor(resources.components)}
              </div>
            </div>
          </div>

          {/* Pan/Zoom 视口：拖拽平移 / 滚轮缩放（0.8x–1.5x）/ 重置视图 */}
          <div
            ref={viewportRef}
            data-tech-viewport=""
            data-zoom={view.scale.toFixed(3)}
            data-pan-x={Math.round(view.x)}
            data-pan-y={Math.round(view.y)}
            className="relative flex-1 cursor-grab select-none overflow-hidden active:cursor-grabbing"
            style={{ touchAction: 'none' }}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
          >
            <div
              className="absolute inset-0 origin-top-left"
              style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.scale})` }}
            >
              <svg className="absolute inset-0 h-full w-full" viewBox="0 0 100 76" preserveAspectRatio="none" aria-hidden>
                {TECH_ORDER.flatMap((to) =>
                  TECH_DEFS[to].requires.map((from) => (
                    <TechEdge key={`${from}-${to}`} from={TECH_DEFS[from]} to={TECH_DEFS[to]} />
                  )),
                )}
              </svg>

              {TECH_ORDER.map((id) => (
                <TechNodeCard key={id} def={TECH_DEFS[id]} onSelect={handleSelect} />
              ))}
            </div>

            <div className="absolute right-3 top-3 z-20 flex items-center gap-2">
              <span className="font-mono-num border border-[#35e0ff33] bg-[#08131e]/80 px-2 py-1 text-[10px] text-[#7fd8ef]">
                {Math.round(view.scale * 100)}%
              </span>
              <button
                type="button"
                data-tech-reset=""
                onClick={() => setView({ x: 0, y: 0, scale: 1 })}
                className="holo-btn holo-cut border-[#35e0ff44] bg-[#08131e]/80 px-2.5 py-1 text-[10px] tracking-[0.2em] text-[#dff6ff] hover:brightness-125"
              >
                重置视图
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between border-t border-[#35e0ff22] px-5 py-2.5 text-[9px] tracking-[0.2em] text-[#6f97ab]">
            <span>DRAG TO PAN · SCROLL TO ZOOM · CLICK NODE TO RESEARCH</span>
            <span className="text-[#ffd9a0]">SPACE STATION → TECHNOLOGY → LAUNCH EFFICIENCY</span>
          </div>
        </div>

        {tech && <UnlockConfirm id={tech.id} onClose={() => setSelected(null)} />}
      </motion.div>
    </div>
  )
}
