import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { useGame } from '../store/useStore'
import { BUILDING_MAP, RESOURCE_META, TIER_LABEL } from '../game/constants'
import { canAfford, costShortfall, repairCost, plannedRepairCostParts, plannedRepairDays, upgradeCost, type CostParts } from './hudHelpers'
import { transmissionEff, nearestSourceDist } from '../game/grid'
import { logisticsMult, logisticsDistance } from '../game/logistics'
import { gridToWorld, heightAt } from '../three/terrainMath'
import { gridToSphere } from '../three/earthMath'
import type { Facility, GameState, ResourceKey } from '../game/types'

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

export default function FacilityPanel() {
  const { facilities, selectedUid, select, day, repair, scheduleRepair, upgrade, demolish, resources, focusCamera, buildQueue } = useGame()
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
  const plannedBlocked = !affordPlanned && pc
    ? `计划维修${costShortfall({ resources } as GameState, pc)}`
    : ''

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
          className="absolute right-4 bottom-[96px] z-20 w-[260px] max-lg:right-2 max-lg:bottom-[88px] max-md:bottom-auto max-md:top-[88px] max-md:w-[min(260px,calc(100vw-16px))] holo-panel holo-corner holo-cut scanlines holo-boot px-4 py-3"
        >
          <div className="flex items-start justify-between">
            <div className="holo-title-block">
              <div className="holo-title">{TIER_LABEL[def.tier]} · {def.enName}</div>
              <div className="text-[15px] font-bold text-white mt-0.5 pb-1">{def.name}</div>
            </div>
            <div className="flex gap-1">
              <button onClick={focusSelected} title="镜头聚焦该设施" className="holo-btn rounded px-2 py-0.5 text-[10px]">◎ 聚焦</button>
              <button onClick={() => select(null)} className="holo-btn rounded px-2 py-0.5 text-xs">✕</button>
            </div>
          </div>

          <div className="text-[11px] text-[#8fb8cc] mt-1.5 leading-relaxed">{def.desc}</div>

          {/* 建造进度 */}
          {!complete && (
            <div className="mt-2">
              <div className="flex justify-between text-[10px] text-[#ffd9a0]">
                <span>建造阶段</span>
                <span className="font-mono-num num-glow">
                  {f.phase}/{total}
                </span>
              </div>
              <div className="h-1.5 bg-black/40 rounded mt-0.5 overflow-hidden">
                <div className="h-full bg-[#ffd9a0]" style={{ width: `${(f.phase / total) * 100}%` }} />
              </div>
            </div>
          )}

          {/* 损坏警示（事件系统打伤后显示，修复前持续红色警示） */}
          {complete && damaged && (
            <div className="mt-2 rounded border border-[#ff3b30]/60 bg-[#ff3b30]/10 px-2 py-1.5">
              <div className="text-[11px] font-bold text-[#ff5147] tracking-widest animate-pulse">
                ◆ 设备损坏 · DAMAGED
              </div>
              <div className="text-[10px] text-[#ff9a9a] mt-0.5">产出中断 · 维修后恢复运转</div>
            </div>
          )}

          {complete && (
            <div className="mt-2 space-y-1 text-[11px]">
              <div className="flex justify-between">
                <span className="text-[#7fb4cc]">运行状态</span>
                <span className={f.active ? 'text-[#7CFFB2]' : 'text-[#ff7a7a]'}>
                  {f.active ? '● ONLINE' : '○ 停摆'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#7fb4cc]">等级</span>
                <span className="font-mono-num text-[#dff6ff]">LV.{f.level} / 3</span>
              </div>
              {def.power !== 0 && (
                <div className="flex justify-between">
                  <span className="text-[#7fb4cc]">{def.power < 0 ? '发电' : '耗电'}</span>
                  <span className="font-mono-num" style={{ color: RESOURCE_META.power.color }}>
                    {Math.abs(def.power)} MW
                  </span>
                </div>
              )}
              {def.power > 0 && transmissionEff(f, facilities) < 1 && (
                <div className="flex justify-between" data-testid="facility-grid-eff">
                  <span className="text-[#7fb4cc]">输电效率</span>
                  <span className="font-mono-num text-[#ffb066]">
                    {Math.round(transmissionEff(f, facilities) * 100)}% · 距电源 {nearestSourceDist(f, facilities)} 格
                  </span>
                </div>
              )}
              {f.defId === 'luna_massdriver' && (
                <div className="flex justify-between" data-testid="facility-logistics-eff">
                  <span className="text-[#7fb4cc]">弹射吞吐</span>
                  <span className="font-mono-num" style={{ color: logisticsMult(useGame.getState()) < 1 ? '#ffb066' : '#7cffb2' }}>
                    {Math.round(logisticsMult(useGame.getState()) * 100)}% · 距电源 {logisticsDistance(f, facilities)} 格
                  </span>
                </div>
              )}
              {def.produce &&
                Object.entries(def.produce).map(([k, v]) => (
                  <div key={k} className="flex justify-between">
                    <span className="text-[#7fb4cc]">产出 {RESOURCE_META[k as ResourceKey].name}</span>
                    <span className="font-mono-num" style={{ color: RESOURCE_META[k as ResourceKey].color }}>
                      +{v}/s
                    </span>
                  </div>
                ))}
              {def.consume &&
                Object.entries(def.consume).map(([k, v]) => (
                  <div key={k} className="flex justify-between">
                    <span className="text-[#7fb4cc]">消耗 {RESOURCE_META[k as ResourceKey].name}</span>
                    <span className="font-mono-num text-[#ff9a9a]">
                      −{v}/s
                    </span>
                  </div>
                ))}
              <div className="flex justify-between">
                <span className="text-[#7fb4cc]">坐标</span>
                <span className="font-mono-num text-[#9fd9ef]">
                  ({f.gx}, {f.gy}) · T+{day}d
                </span>
              </div>
            </div>
          )}

          <div className="mt-3 space-y-2">
            {damaged ? (
              repairTask ? (
                <div
                  data-testid="facility-repair-task"
                  className="rounded border border-[#ffd9a0]/40 bg-[#ffd9a0]/10 px-2 py-1.5 text-[10px] text-[#ffd9a0]"
                >
                  <div className="flex justify-between">
                    <span>计划维修中 · {plannedRepairDays(def!)}天工期</span>
                    <span className="font-mono-num">
                      {Math.round((repairTask.workDone / Math.max(repairTask.workRequired, 1e-6)) * 100)}%
                    </span>
                  </div>
                  <div className="mt-1 text-[9px] text-[#b8a07a]">队列任务可在右侧「建造队列」暂停或取消</div>
                </div>
              ) : (
                <>
                  <button
                    data-testid="facility-emergency-repair"
                    onClick={() => f && repair(f.uid)}
                    disabled={!affordRepair}
                    title={rc ? `紧急维修 ${rc.alloy} 合金 + ${rc.credits}₵，立即恢复` : ''}
                    className="holo-btn holo-cut rounded w-full py-1.5 text-[11px] tracking-widest !border-[#ff3b30]/70 !text-[#ff8a80] disabled:opacity-40"
                  >
                    {rc ? `紧急维修 ⚡${rc.alloy} + ₵${rc.credits}` : '紧急维修'}
                  </button>
                  <button
                    data-testid="facility-planned-repair"
                    onClick={() => f && scheduleRepair(f.uid)}
                    disabled={!affordPlanned || Boolean(plannedBlocked)}
                    title={plannedBlocked || (pc ? `计划维修 ${pc.alloy} 合金 + ${pc.credits}₵，占 ${plannedRepairDays(def!)} 天施工队` : '')}
                    className="holo-btn holo-cut rounded w-full py-1.5 text-[11px] tracking-widest !border-[#ffd9a0]/60 !text-[#ffd9a0] disabled:opacity-40"
                  >
                    {pc ? `计划维修 ⚙${pc.alloy} + ₵${pc.credits} · ${plannedRepairDays(def!)}天` : '计划维修'}
                  </button>
                </>
              )
            ) : (
              <button
                data-testid="facility-upgrade"
                onClick={() => f && complete && upgrade(f.uid)}
                disabled={f.level >= 3 || !complete || !affordUpgrade || !!queuedTask}
                title={upgradeBlockReason(f, !!complete, !!queuedTask, uc, resources)}
                className="holo-btn holo-btn-gold holo-cut rounded w-full py-1.5 text-[11px] tracking-widest disabled:opacity-40"
              >
                {queuedTask ? '升级排队中' : f.level >= 3 ? '已满级 MAX' : `升级 LV.${f.level + 1}`}
              </button>
            )}
            <div className="flex gap-2">
              {confirmDemolish ? (
                <span className="flex gap-1">
                  <button
                    data-testid="facility-demolish-confirm"
                    onClick={() => {
                      if (f) demolish(f.uid)
                      setConfirmDemolish(false)
                    }}
                    className="holo-btn holo-btn-danger holo-cut rounded px-2 py-1.5 text-[11px] tracking-widest"
                  >
                    确认拆除
                  </button>
                  <button
                    data-testid="facility-demolish-abort"
                    onClick={() => setConfirmDemolish(false)}
                    title="放弃拆除"
                    className="holo-btn holo-cut rounded px-2 py-1.5 text-[11px]"
                  >
                    ✕
                  </button>
                </span>
              ) : (
                <button
                  data-testid="facility-demolish"
                  onClick={() => setConfirmDemolish(true)}
                  title="拆除该设施（返还 30% 合金，需二次确认）"
                  className="holo-btn holo-btn-danger holo-cut rounded px-3 py-1.5 text-[11px] tracking-widest"
                >
                  拆除
                </button>
              )}
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
