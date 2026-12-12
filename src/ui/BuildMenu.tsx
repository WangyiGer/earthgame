import { useEffect, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import { useGame } from '../store/useStore'
import { missionView } from '../game/objectives'
import { BUILDINGS, CATEGORY_LABEL, TECH_DEFS, TIER_LABEL } from '../game/constants'
import { canBuild } from '../game/engine'
import { adjacencyHint } from '../game/synergy'
import { LOG_FULL_RADIUS, RELAY_EXTEND } from '../game/logistics'
import { creditShortfall } from './hudHelpers'
import type { BuildingDef, Tier } from '../game/types'

const tierColor = ['#8fb8cc', '#35e0ff', '#ffd9a0']

function CostLine({ def }: { def: BuildingDef }) {
  const parts: string[] = []
  if (def.cost.credits) parts.push(`₵${def.cost.credits}`)
  if (def.cost.alloy) parts.push(`合金${def.cost.alloy}`)
  if (def.cost.components) parts.push(`组件${def.cost.components}`)
  return <span className="text-[10px] text-[#ffd9a0] font-mono-num">{parts.join(' · ')}</span>
}

export default function BuildMenu() {
  const { planet, chapter, buildDefId, setBuildDef, techTree } = useGame()
  const [collapsed, setCollapsed] = useState(false)
  // T2-18 新手引导：当前章节第一个未完成检查点的推荐建筑 → 高亮 + 「任务」角标
  const currentMission = (() => {
    const v = missionView(useGame.getState())
    return v.next ? { title: v.next.step.title, hint: v.next.step.hint, highlight: v.next.step.highlightBuild ?? [] } : null
  })()
  const highlightIds = currentMission?.highlight ?? []
  // C1 教学分步化：推荐建筑变化时自动滚动定位到列表中的该条目（长列表不用手找）
  const recRef = useRef<HTMLButtonElement | null>(null)
  const highlightKey = highlightIds.join(',')
  useEffect(() => {
    if (!highlightKey) return
    const t = window.setTimeout(() => recRef.current?.scrollIntoView({ block: 'center', behavior: 'smooth' }), 300)
    return () => window.clearTimeout(t)
  }, [highlightKey])

  // 蓝图选定后把画面让给 ghost；B 键随时重新展开或收起建造抽屉。
  useEffect(() => {
    if (buildDefId) setCollapsed(true)
  }, [buildDefId])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.code !== 'KeyB' || e.ctrlKey || e.metaKey || e.altKey) return
      const target = e.target as HTMLElement | null
      if (target?.matches('input, textarea, select, [contenteditable="true"]')) return
      const s = useGame.getState()
      if (!s.started || s.view !== 'game' || s.playerMode || s.cinematic) return
      e.preventDefault()
      setCollapsed((value) => !value)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const list = BUILDINGS.filter((b) => b.planet === planet)
  const tiers: Tier[] = [0, 1, 2]
  const selectedName = list.find((b) => b.id === buildDefId)?.name

  if (collapsed) {
    return (
      <motion.div
        initial={{ x: -30, opacity: 0 }}
        animate={{ x: 0, opacity: 1 }}
        data-walk-hide
        data-testid="build-menu-collapsed"
        className="absolute left-4 top-[104px] z-20 w-[var(--panel-w)] max-lg:left-2 max-lg:top-[88px]"
      >
        <button
          type="button"
          data-testid="build-menu-toggle"
          aria-expanded="false"
          onClick={() => setCollapsed(false)}
          className="holo-panel holo-cut flex w-full items-center gap-2 px-3 py-2.5 text-left"
        >
          <span className="text-[13px] font-bold text-[#dff6ff]">建造菜单</span>
          <span className="rounded border border-[#35e0ff44] px-1.5 py-0.5 font-mono-num text-[10px] text-[#7fd8ef]">B</span>
          <span className="ml-auto truncate text-[11px] text-[#ffd9a0]">{selectedName ?? '展开'}</span>
        </button>
        {buildDefId && (
          <div className="holo-panel mt-1.5 px-3 py-2 text-[11px] leading-relaxed text-[#8fb8cc]">
            <div className="text-[#dff6ff]">点击地面放置 · 右键 / ESC 取消</div>
            {adjacencyHint(buildDefId) && (
              <div data-testid="build-synergy-hint" className="mt-1 text-[#7fe8c9]">⬡ {adjacencyHint(buildDefId)}</div>
            )}
            {buildDefId === 'luna_relay' && (
              <div data-testid="build-logistics-hint" className="mt-1 text-[#7fe8c9]">
                ⬡ 货运中继：加速器满吞吐半径 {LOG_FULL_RADIUS}→{LOG_FULL_RADIUS + RELAY_EXTEND} 格；远址弹射不再衰减
              </div>
            )}
          </div>
        )}
      </motion.div>
    )
  }

  return (
    <motion.div
      initial={{ x: -60, opacity: 0 }}
      animate={{ x: 0, opacity: 1 }}
      transition={{ duration: 0.5, delay: 0.15 }}
      data-walk-hide
      className="absolute left-4 top-[104px] bottom-[96px] z-20 w-[var(--panel-w)] holo-panel holo-corner holo-cut scanlines holo-boot flex flex-col max-lg:left-2 max-lg:top-[88px] max-lg:bottom-[88px] max-md:max-h-[46vh] max-md:bottom-auto"
    >
      <div className="border-b border-[#35e0ff22] px-3 pb-2 pt-2.5">
        <div className="flex items-center gap-2">
          <div className="holo-title-block pb-1.5">
            <div className="holo-title">建造菜单 · CONSTRUCTION</div>
          </div>
          <button
            type="button"
            data-testid="build-menu-toggle"
            aria-expanded="true"
            onClick={() => setCollapsed(true)}
            className="holo-btn ml-auto rounded px-2 py-0.5 text-[10px]"
            title="收起建造菜单（B）"
          >
            收起 B
          </button>
        </div>
        <div className="text-[10px] text-[#6f97ab] mt-1.5 flex items-center justify-between">
          <span>{planet === 'luna' ? '月球 LUNA 前哨' : '地球 EARTH 母星'}</span>
          <span className="num-glow text-[#ffb066] text-[9px] tracking-[0.2em]">UEG·APPROVED</span>
        </div>
      </div>

      {currentMission && (
        <div data-testid="build-mission-guide" className="mx-2 mt-2 rounded border border-[#ffb545]/40 bg-[#ffb545]/8 px-2.5 py-1.5">
          <div className="text-[11px] font-bold tracking-[0.14em] text-[#ffb545]">◈ 当前任务 · {currentMission.title}</div>
          <div className="mt-1 text-[10px] leading-snug text-[#e2cba2]">{currentMission.hint}</div>
        </div>
      )}
      <div className="flex-1 min-h-0 overflow-y-auto px-2 py-2 space-y-3">
        {tiers.map((tier) => {
          const items = list.filter((b) => b.tier === tier)
          if (!items.length) return null
          return (
            <div key={tier}>
              <div className="text-[10px] tracking-[0.3em] px-1 mb-1 flex items-center gap-1.5" style={{ color: tierColor[tier] }}>
                <span className="inline-block w-1.5 h-1.5 rotate-45" style={{ background: tierColor[tier], boxShadow: `0 0 6px ${tierColor[tier]}` }} />
                {TIER_LABEL[tier]}
              </div>
              <div className="space-y-1.5">
                {items.map((b) => {
                  const check = canBuild(useGame.getState(), b)
                  const chapterLocked = chapter < b.unlockChapter
                  const techLocked = !!b.requiresTech && !techTree.unlockedTechs.includes(b.requiresTech)
                  const locked = chapterLocked || techLocked
                  const selected = buildDefId === b.id
                  const disabled = locked || !check.ok
                  // 热区悬停提示：锁定原因 / 缺口原因（可建时无提示）
                  const hint = locked
                    ? chapterLocked
                      ? `CH.${b.unlockChapter} 解锁`
                      : `需要科技：${TECH_DEFS[b.requiresTech!].name}`
                    : check.ok
                      ? ''
                      : (creditShortfall(useGame.getState(), b) ?? check.reason ?? '拨款不足')
                  const recommended = highlightIds.includes(b.id) && !locked
                  return (
                    <button
                      key={b.id}
                      ref={(el) => { if (recommended && el) recRef.current = el }}
                      disabled={disabled}
                      title={hint || (recommended ? '当前章节任务推荐' : undefined)}
                      onClick={() => {
                        if (disabled) return
                        setBuildDef(b.id)
                        setCollapsed(true)
                      }}
                      className={`holo-btn holo-cut w-full text-left rounded px-2.5 py-1.5 ${
                        recommended ? 'outline outline-1 outline-[#ffb545] bg-[#ffb545]/10' : ''
                      } ${
                        selected
                          ? 'active'
                          : locked
                            ? 'holo-btn-locked'
                            : check.ok
                              ? 'holo-btn-ready'
                              : 'holo-btn-need'
                      }`}
                      style={selected ? { boxShadow: 'inset 3px 0 0 rgba(255,106,26,0.9), 0 0 14px rgba(53,224,255,0.55)' } : undefined}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[13px] font-bold tracking-wide">{b.name}</span>
                        <span className="shrink-0 text-[10px] text-[#89b5cc]">{CATEGORY_LABEL[b.category]}</span>
                      </div>
                      <div className="flex items-center justify-between mt-1">
                        <CostLine def={b} />
                        <span className="text-[10px] text-[#7fa3b8] font-mono-num text-right">
                          {chapterLocked
                            ? `CH.${b.unlockChapter} 解锁`
                            : techLocked
                              ? `需要科技：${TECH_DEFS[b.requiresTech!].name}`
                              : b.power < 0
                                ? `${-b.power}MW`
                                : b.power
                                  ? `${b.power}MW`
                                  : '—'}
                        </span>
                      </div>
                    </button>
                  )
                })}
              </div>
            </div>
          )
        })}
      </div>

      <div className="px-3 py-2 border-t border-[#35e0ff22] text-[10px] text-[#6f97ab] leading-relaxed">
        {buildDefId ? '点击场景地面放置 · 再次点击菜单取消' : '选择建筑后在月面/地表点击放置'}
        {buildDefId && adjacencyHint(buildDefId) && (
          <div data-testid="build-synergy-hint" className="mt-1 text-[#7fe8c9]">
            ⬡ {adjacencyHint(buildDefId)}
          </div>
        )}
        {buildDefId === 'luna_relay' && (
          <div data-testid="build-logistics-hint" className="mt-1 text-[#7fe8c9]">
            ⬡ 货运中继：加速器满吞吐半径 {LOG_FULL_RADIUS}→{LOG_FULL_RADIUS + RELAY_EXTEND} 格；远址弹射不再衰减
          </div>
        )}
      </div>
    </motion.div>
  )
}
