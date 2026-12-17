import { useEffect, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import { useShallow } from 'zustand/react/shallow'
import { useGame } from '../store/useStore'
import { missionView } from '../game/objectives'
import { BUILDINGS, CATEGORY_LABEL, TECH_DEFS, TIER_LABEL } from '../game/constants'
import { canBuild } from '../game/engine'
import { adjacencyHint } from '../game/synergy'
import { LOG_FULL_RADIUS, RELAY_EXTEND } from '../game/logistics'
import { creditShortfall } from './hudHelpers'
import type { BuildingDef, Tier } from '../game/types'
import { Icon } from './icons'
import { Button, Panel, SectionLabel, Tag, cx } from './primitives'

const TIER_META: Record<Tier, { text: string; dot: string }> = {
  0: { text: 'text-ink-muted', dot: 'bg-ink-muted' },
  1: { text: 'text-accent', dot: 'bg-accent' },
  2: { text: 'text-gold', dot: 'bg-gold' },
}

function CostLine({ def }: { def: BuildingDef }) {
  const parts: string[] = []
  if (def.cost.credits) parts.push(`₵${def.cost.credits}`)
  if (def.cost.alloy) parts.push(`合金${def.cost.alloy}`)
  if (def.cost.components) parts.push(`组件${def.cost.components}`)
  return <span className="font-mono-num text-xs text-gold">{parts.join(' · ')}</span>
}

/**
 * 建造菜单（重构阶段 3）
 * · useShallow 细选状态，原语 Panel / Button / SectionLabel / Tag / Stat + SVG Icon
 * · 去掉 hex 字面色（#ffb545 等）改走语义 token；字符图标 ⬡ / ◈ 换成 Icon
 * · 保留 e2e 契约：build-menu-collapsed / build-menu-toggle / build-mission-guide /
 *   build-synergy-hint / build-logistics-hint / data-walk-hide / 按钮文本「收起 B」
 */
export default function BuildMenu() {
  const { planet, chapter, buildDefId, setBuildDef, techTree } = useGame(
    useShallow((s) => ({
      planet: s.planet,
      chapter: s.chapter,
      buildDefId: s.buildDefId,
      setBuildDef: s.setBuildDef,
      techTree: s.techTree,
    })),
  )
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

  const extraHints = buildDefId ? (
    <>
      {adjacencyHint(buildDefId) && (
        <div data-testid="build-synergy-hint" className="mt-1 flex items-start gap-1.5 text-ok">
          <Icon name="target" className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>{adjacencyHint(buildDefId)}</span>
        </div>
      )}
      {buildDefId === 'luna_relay' && (
        <div data-testid="build-logistics-hint" className="mt-1 flex items-start gap-1.5 text-ok">
          <Icon name="target" className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>
            货运中继：加速器满吞吐半径 {LOG_FULL_RADIUS}→{LOG_FULL_RADIUS + RELAY_EXTEND} 格；远址弹射不再衰减
          </span>
        </div>
      )}
    </>
  ) : null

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
          className="holo-panel holo-cut flex w-full items-center gap-2 px-3 py-2.5 text-left transition-colors hover:border-accent/35"
        >
          <Icon name="build" className="h-4 w-4 shrink-0 text-accent-2" />
          <span className="text-[13px] font-bold tracking-[0.08em] text-ink">建造菜单</span>
          <span className="rounded border border-accent/27 px-1.5 py-0.5 font-mono-num text-xs text-accent-2">B</span>
          <span className="ml-auto truncate text-xs text-gold">{selectedName ?? '展开'}</span>
        </button>
        {buildDefId && (
          <Panel cut className="mt-1.5 px-3 py-2 text-xs leading-relaxed text-ink-muted">
            <div className="text-ink">点击地面放置 · 右键 / ESC 取消</div>
            {extraHints}
          </Panel>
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
      className="absolute left-4 top-[104px] bottom-[96px] z-20 w-[var(--panel-w)] max-lg:left-2 max-lg:top-[88px] max-lg:bottom-[88px] max-md:max-h-[46vh] max-md:bottom-auto"
    >
      <Panel
        cut
        corner
        scanlines
        className="holo-boot flex h-full flex-col max-md:max-h-[46vh]"
      >
        <div className="border-b border-line/70 px-3 pb-2 pt-2.5">
          <div className="flex items-center gap-2">
            <SectionLabel hint="CONSTRUCTION" className="flex-1">建造菜单</SectionLabel>
            <Button
              size="sm"
              variant="ghost"
              data-testid="build-menu-toggle"
              aria-expanded="true"
              onClick={() => setCollapsed(true)}
              title="收起建造菜单（B）"
              className="ml-auto px-2"
            >
              收起 B
            </Button>
          </div>
          <div className="mt-1.5 flex items-center justify-between text-xs text-ink-faint">
            <span className="flex items-center gap-1.5">
              <Icon name={planet === 'luna' ? 'moon' : 'earth'} className="h-3.5 w-3.5" />
              {planet === 'luna' ? '月球 LUNA 前哨' : '地球 EARTH 母星'}
            </span>
            <span className="font-mono-num tracking-[0.18em] text-amber">UEG·APPROVED</span>
          </div>
        </div>

        {currentMission && (
          <div
            data-testid="build-mission-guide"
            className="mx-2 mt-2 rounded border border-amber/40 bg-amber/8 px-2.5 py-1.5"
          >
            <div className="flex items-center gap-1.5 text-xs font-bold tracking-[0.12em] text-amber">
              <Icon name="target" className="h-3.5 w-3.5 shrink-0" />
              当前任务 · {currentMission.title}
            </div>
            <div className="mt-1 text-xs leading-snug text-gold-2/80">{currentMission.hint}</div>
          </div>
        )}

        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-2 py-2">
          {tiers.map((tier) => {
            const items = list.filter((b) => b.tier === tier)
            if (!items.length) return null
            const meta = TIER_META[tier]
            return (
              <div key={tier}>
                <div className={cx('mb-1 flex items-center gap-1.5 px-1 text-xs tracking-[0.22em]', meta.text)}>
                  <span className={cx('inline-block h-1.5 w-1.5 rotate-45', meta.dot)} />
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
                        ref={(el) => {
                          if (recommended && el) recRef.current = el
                        }}
                        disabled={disabled}
                        title={hint || (recommended ? '当前章节任务推荐' : undefined)}
                        onClick={() => {
                          if (disabled) return
                          setBuildDef(b.id)
                          setCollapsed(true)
                        }}
                        className={cx(
                          'holo-btn holo-cut w-full rounded px-2.5 py-1.5 text-left',
                          recommended && 'bg-amber/10 outline outline-1 outline-amber',
                          selected ? 'active' : locked ? 'holo-btn-locked' : check.ok ? 'holo-btn-ready' : 'holo-btn-need',
                        )}
                        style={
                          selected
                            ? { boxShadow: 'inset 3px 0 0 rgba(255,106,26,0.9), 0 0 14px rgba(53,224,255,0.55)' }
                            : undefined
                        }
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[13px] font-bold tracking-wide">{b.name}</span>
                          <span className="shrink-0 text-xs text-ink-muted">{CATEGORY_LABEL[b.category]}</span>
                        </div>
                        <div className="mt-1 flex items-center justify-between gap-2">
                          <CostLine def={b} />
                          <span className="shrink-0 text-right font-mono-num text-xs text-ink-faint">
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
                        {recommended && (
                          <Tag tone="warn" className="mt-1.5">
                            <Icon name="sparkle" className="h-3 w-3" />
                            推荐
                          </Tag>
                        )}
                      </button>
                    )
                  })}
                </div>
              </div>
            )
          })}
        </div>

        <div className="border-t border-line/70 px-3 py-2 text-xs leading-relaxed text-ink-faint">
          {buildDefId ? '点击场景地面放置 · 再次点击菜单取消' : '选择建筑后在月面/地表点击放置'}
          {extraHints}
        </div>
      </Panel>
    </motion.div>
  )
}