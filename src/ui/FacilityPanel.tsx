import { useEffect, useState, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { useShallow } from 'zustand/react/shallow'
import { useGame } from '../store/useStore'
import { BUILDING_MAP, RESOURCE_META, TIER_LABEL } from '../game/constants'
import {
  canAfford,
  costShortfall,
  repairCost,
  plannedRepairCostParts,
  plannedRepairDays,
  upgradeCost,
  type CostParts,
} from './hudHelpers'
import { transmissionEff, nearestSourceDist } from '../game/grid'
import { logisticsMult, logisticsDistance } from '../game/logistics'
import { gridToWorld, heightAt } from '../three/terrainMath'
import { gridToSphere } from '../three/earthMath'
import type { Facility, GameState, ResourceKey } from '../game/types'
import { Icon } from './icons'
import { Button, Panel, ProgressBar, SectionLabel, cx } from './primitives'

/** 升级按钮禁用原因（与 BuildMenu 三态 title 范式一致：让不可用可解释） */
function upgradeBlockReason(
  f: Facility,
  complete: boolean,
  queued: boolean,
  uc: CostParts | null,
  resources: Record<ResourceKey, number>,
): string {
  if (queued) return '该设施已在建造队列中'
  if (!complete) return '尚未完工，投产后方可升级'
  if (f.level >= 3) return '已达最高等级 LV.3 MAX'
  if (uc) {
    const miss = costShortfall({ resources } as GameState, uc)
    if (miss) return `升级${miss}`
  }
  return ''
}

function InfoRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-2">
      <span className="shrink-0 text-ink-muted">{label}</span>
      <span className="min-w-0 truncate text-right">{children}</span>
    </div>
  )
}

/**
 * 设施详情面板（重构阶段 3）：选中设施后右下角出现。
 * useShallow 细选状态；Panel / Button / ProgressBar / SectionLabel + SVG Icon；
 * 保留 e2e 契约：facility-grid-eff / facility-logistics-eff / facility-repair-task /
 * facility-emergency-repair / facility-planned-repair / facility-upgrade /
 * facility-demolish / facility-demolish-confirm / facility-demolish-abort。
 */
export default function FacilityPanel() {
  const { facilities, selectedUid, select, day, repair, scheduleRepair, upgrade, demolish, resources, focusCamera, buildQueue } =
    useGame(
      useShallow((s) => ({
        facilities: s.facilities,
        selectedUid: s.selectedUid,
        select: s.select,
        day: s.day,
        repair: s.repair,
        scheduleRepair: s.scheduleRepair,
        upgrade: s.upgrade,
        demolish: s.demolish,
        resources: s.resources,
        focusCamera: s.focusCamera,
        buildQueue: s.buildQueue,
      })),
    )
  // 拆除二次确认：误点「拆除」不再立即拆毁（与 BuildQueuePanel 取消确认流一致）
  const [confirmDemolish, setConfirmDemolish] = useState(false)
  const f = facilities.find((x) => x.uid === selectedUid)
  // 切换选中设施时重置确认态，避免把上一座的「确认拆除」带到新设施
  useEffect(() => {
    setConfirmDemolish(false)
  }, [selectedUid])
  const queuedTask = f ? buildQueue.find((t) => t.facilityUid === f.uid) : undefined
  const repairTask = f
    ? buildQueue.find((t) => t.facilityUid === f.uid && t.actionType === 'repair')
    : undefined
  const def = f ? BUILDING_MAP[f.defId] : null
  const total = def?.phases ?? 1
  const complete = f && def && f.phase >= total
  const damaged = Boolean(f?.damaged)
  const rc: CostParts | null = def ? repairCost(def) : null
  const pc: CostParts | null = def ? plannedRepairCostParts(def) : null
  const uc = def && f ? upgradeCost(def, f.level) : null
  const affordRepair = !!(rc && canAfford({ resources } as GameState, rc))
  const affordPlanned = !!(pc && canAfford({ resources } as GameState, pc))
  const affordUpgrade = !!(uc && canAfford({ resources } as GameState, uc))
  const plannedBlocked = !affordPlanned && pc ? `计划维修${costShortfall({ resources } as GameState, pc)}` : ''

  const focusSelected = () => {
    if (!f) return
    if (f.planet === 'luna') {
      const [x, z] = gridToWorld(f.gx, f.gy)
      focusCamera([x, heightAt(x, z) + 1.2, z])
    } else {
      const [x, y, z] = gridToSphere(f.gx, f.gy)
      focusCamera([x, y + 0.3, z])
    }
  }

  return (
    <AnimatePresence>
      {f && def && (
        <motion.div
          initial={{ x: 60, opacity: 0 }}
          animate={{ x: 0, opacity: 1 }}
          exit={{ x: 60, opacity: 0 }}
          transition={{ duration: 0.3 }}
          data-walk-hide
          className="absolute right-4 bottom-[96px] z-20 w-[268px] max-lg:right-2 max-lg:bottom-[88px] max-md:bottom-auto max-md:top-[88px] max-md:w-[min(268px,calc(100vw-16px))]"
        >
          <Panel cut corner scanlines className="holo-boot px-4 py-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="text-xs tracking-[0.14em] text-accent-2">
                  {TIER_LABEL[def.tier]} · {def.enName}
                </div>
                <div className="mt-0.5 truncate text-[15px] font-bold text-ink">{def.name}</div>
              </div>
              <div className="flex shrink-0 gap-1">
                <Button size="sm" variant="ghost" onClick={focusSelected} title="镜头聚焦该设施" className="px-2">
                  <Icon name="target" className="h-3.5 w-3.5" />
                  聚焦
                </Button>
                <Button size="sm" variant="ghost" onClick={() => select(null)} aria-label="关闭设施面板" className="px-1.5">
                  <Icon name="close" className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>

            <div className="mt-1.5 text-xs leading-relaxed text-ink-muted">{def.desc}</div>

            {/* 建造进度 */}
            {!complete && (
              <div className="mt-2">
                <div className="flex justify-between text-xs text-gold">
                  <span>建造阶段</span>
                  <span className="font-mono-num num-glow">
                    {f.phase}/{total}
                  </span>
                </div>
                <ProgressBar
                  className="mt-1"
                  trackClassName="h-1.5 bg-bg/60"
                  tone="gold"
                  value={f.phase / total}
                  label="建造进度"
                />
              </div>
            )}

            {/* 损坏警示（事件系统打伤后显示，修复前持续红色警示） */}
            {complete && damaged && (
              <div className="mt-2 rounded border border-danger/60 bg-danger/10 px-2 py-1.5">
                <div className="holo-pulse flex items-center gap-1.5 text-xs font-bold tracking-[0.12em] text-danger">
                  <Icon name="warning" className="h-3.5 w-3.5" />
                  设备损坏 · DAMAGED
                </div>
                <div className="mt-0.5 text-xs text-danger/90">产出中断 · 维修后恢复运转</div>
              </div>
            )}

            {complete && (
              <div className="mt-2 space-y-1 text-xs">
                <InfoRow label="运行状态">
                  <span className={cx('inline-flex items-center gap-1.5', f.active ? 'text-ok' : 'text-danger')}>
                    <span
                      className={cx(
                        'inline-block h-1.5 w-1.5 rounded-full',
                        f.active ? 'bg-ok' : 'border border-danger bg-transparent',
                      )}
                    />
                    {f.active ? 'ONLINE' : '停摆'}
                  </span>
                </InfoRow>
                <InfoRow label="等级">
                  <span className="font-mono-num text-ink">LV.{f.level} / 3</span>
                </InfoRow>
                {def.power !== 0 && (
                  <InfoRow label={def.power < 0 ? '发电' : '耗电'}>
                    <span className="font-mono-num" style={{ color: RESOURCE_META.power.color }}>
                      {Math.abs(def.power)} MW
                    </span>
                  </InfoRow>
                )}
                {def.power > 0 && transmissionEff(f, facilities) < 1 && (
                  <div data-testid="facility-grid-eff">
                    <InfoRow label="输电效率">
                      <span className="font-mono-num text-amber">
                        {Math.round(transmissionEff(f, facilities) * 100)}% · 距电源 {nearestSourceDist(f, facilities)} 格
                      </span>
                    </InfoRow>
                  </div>
                )}
                {f.defId === 'luna_massdriver' && (
                  <div data-testid="facility-logistics-eff">
                    <InfoRow label="弹射吞吐">
                      <span
                        className="font-mono-num"
                        style={{ color: logisticsMult(useGame.getState()) < 1 ? 'var(--color-amber)' : 'var(--color-ok)' }}
                      >
                        {Math.round(logisticsMult(useGame.getState()) * 100)}% · 距电源 {logisticsDistance(f, facilities)} 格
                      </span>
                    </InfoRow>
                  </div>
                )}
                {def.produce &&
                  Object.entries(def.produce).map(([k, v]) => (
                    <InfoRow key={k} label={`产出 ${RESOURCE_META[k as ResourceKey].name}`}>
                      <span className="font-mono-num" style={{ color: RESOURCE_META[k as ResourceKey].color }}>
                        +{v}/s
                      </span>
                    </InfoRow>
                  ))}
                {def.consume &&
                  Object.entries(def.consume).map(([k, v]) => (
                    <InfoRow key={k} label={`消耗 ${RESOURCE_META[k as ResourceKey].name}`}>
                      <span className="font-mono-num text-danger">−{v}/s</span>
                    </InfoRow>
                  ))}
                <InfoRow label="坐标">
                  <span className="font-mono-num text-ink-dim">
                    ({f.gx}, {f.gy}) · T+{day}d
                  </span>
                </InfoRow>
              </div>
            )}

            <div className="mt-3 space-y-2">
              {damaged ? (
                repairTask ? (
                  <div
                    data-testid="facility-repair-task"
                    className="rounded border border-gold/40 bg-gold/10 px-2 py-1.5 text-xs text-gold"
                  >
                    <div className="flex justify-between">
                      <span>计划维修中 · {plannedRepairDays(def!)}天工期</span>
                      <span className="font-mono-num">
                        {Math.round((repairTask.workDone / Math.max(repairTask.workRequired, 1e-6)) * 100)}%
                      </span>
                    </div>
                    <div className="mt-1 text-xs text-gold-2/70">队列任务可在右侧「建造队列」暂停或取消</div>
                  </div>
                ) : (
                  <>
                    <Button
                      variant="danger"
                      data-testid="facility-emergency-repair"
                      onClick={() => f && repair(f.uid)}
                      disabled={!affordRepair}
                      title={rc ? `紧急维修 ${rc.alloy} 合金 + ${rc.credits}₵，立即恢复` : ''}
                      className="holo-cut w-full py-1.5 tracking-[0.12em] disabled:opacity-40"
                    >
                      <Icon name="warning" className="h-3.5 w-3.5" />
                      {rc ? `紧急维修 · 合金 ${rc.alloy} + ₵${rc.credits}` : '紧急维修'}
                    </Button>
                    <Button
                      variant="gold"
                      data-testid="facility-planned-repair"
                      onClick={() => f && scheduleRepair(f.uid)}
                      disabled={!affordPlanned || Boolean(plannedBlocked)}
                      title={
                        plannedBlocked ||
                        (pc ? `计划维修 ${pc.alloy} 合金 + ${pc.credits}₵，占 ${plannedRepairDays(def!)} 天施工队` : '')
                      }
                      className="holo-cut w-full py-1.5 tracking-[0.12em] disabled:opacity-40"
                    >
                      <Icon name="settings" className="h-3.5 w-3.5" />
                      {pc ? `计划维修 · 合金 ${pc.alloy} + ₵${pc.credits} · ${plannedRepairDays(def!)}天` : '计划维修'}
                    </Button>
                  </>
                )
              ) : (
                <Button
                  variant="gold"
                  data-testid="facility-upgrade"
                  onClick={() => f && complete && upgrade(f.uid)}
                  disabled={f.level >= 3 || !complete || !affordUpgrade || !!queuedTask}
                  title={upgradeBlockReason(f, !!complete, !!queuedTask, uc, resources)}
                  className="holo-cut w-full py-1.5 tracking-[0.12em] disabled:opacity-40"
                >
                  <Icon name="arrow-up-right" className="h-3.5 w-3.5" />
                  {queuedTask ? '升级排队中' : f.level >= 3 ? '已满级 MAX' : `升级 LV.${f.level + 1}`}
                </Button>
              )}
              <div className="flex gap-2 border-t border-line/70 pt-2">
                {confirmDemolish ? (
                  <span className="flex flex-1 gap-1.5">
                    <Button
                      variant="danger"
                      size="sm"
                      data-testid="facility-demolish-confirm"
                      onClick={() => {
                        if (f) demolish(f.uid)
                        setConfirmDemolish(false)
                      }}
                      className="holo-cut flex-1 py-1.5 tracking-[0.12em]"
                    >
                      确认拆除
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      data-testid="facility-demolish-abort"
                      onClick={() => setConfirmDemolish(false)}
                      title="放弃拆除"
                      aria-label="放弃拆除"
                      className="px-2.5"
                    >
                      <Icon name="close" className="h-3.5 w-3.5" />
                    </Button>
                  </span>
                ) : (
                  <>
                    <Button
                      variant="danger"
                      size="sm"
                      data-testid="facility-demolish"
                      onClick={() => setConfirmDemolish(true)}
                      title="拆除该设施（返还 30% 合金，需二次确认）"
                      className="holo-cut px-3 py-1.5 tracking-[0.12em]"
                    >
                      拆除
                    </Button>
                    <SectionLabel tone="ink" className="flex-1 justify-end self-center text-ink-faint">
                      UEG 设施档案
                    </SectionLabel>
                  </>
                )}
              </div>
            </div>
          </Panel>
        </motion.div>
      )}
    </AnimatePresence>
  )
}