import { LOG_LIMIT } from './constants'
import { planetModifiers } from './events'
import { tickBuildQueue } from './buildQueue'
import type { CinematicTrigger, Facility, GameState, PlanetId } from './types'
import { settlePlanet, tickEvents } from './engineEvents'
import type { TickResult } from './engineKit'
import { computeCapacities, countComplete, cycleDays, isDaytime, sameRecord, tickShipping, updateThrust } from './engineKit'
import { tickEmergency, tickMilestones, tickMissions } from './engineProgress'

/**
 * 推进游戏。dtDays 为经过的游戏天数。纯函数：返回新 state、新事件文案与过场触发。
 *
 * 经济模型：
 * 1. 人力：工位容量型，habitat/dome/underground 供给，设施 crewUse 占用；缺人全星球线性降载。
 * 2. 施工：放置只扣拨款；之后每游戏天消耗合金+组件推进 phase，材料够才推进。
 * 3. 仓库：基础 STORE_CAP + 仓储建筑 capacity，超出截断（满仓停产）。
 * 4. 地月物流：月球完工 massdriver 将超出保留量的 he3 发射给地球，在途 SHIP_TRAVEL_DAYS 天后
 *    结算拨款与合金；在途货舱进 state.shipments。
 * 5. 事件：预警 → 生效 → 平息；月震/太阳风暴/陨石雨/过热影响产出与设施。
 * 6. 章节：CHAPTER_PLANS 检查点全部完成自动推进，发奖励、触发过场与里程碑。
 *
 * 性能约定（热路径，游戏每 250ms 推进一次；离线模拟会连跑上千步）：
 * - resources / capacities / phases / stats 是小对象，先克隆再在末尾做“内容一致则复用旧引用”
 *   的回填，避免订阅者被无关更新重渲染；
 * - facilities / buildQueue / shipments / activeEvents / eventWarnings / missions / milestones
 *   一律写时复制（COW）：没变化就保持与 prev 同一引用，只有真正写入的元素才新建对象。
 */
export function tick(
  prev: GameState,
  dtDays: number,
  opts?: { offline?: boolean },
): TickResult {
  const offline = opts?.offline ?? false
  const events: string[] = []
  const cinematics: CinematicTrigger[] = []
  const state: GameState = {
    ...prev,
    resources: { ...prev.resources },
    capacities: { ...prev.capacities },
    phases: { ...prev.phases },
    log: prev.log,
    stats: { ...prev.stats },
  }

  // ---- 时间推进：双星球昼夜相位独立推进 ----
  const planet = state.planet
  for (const p of ['luna', 'earth'] as PlanetId[]) {
    const cyc = cycleDays(p)
    let ph = state.phases[p] + dtDays / cyc
    while (ph >= 1) {
      ph -= 1
      if (p === planet && p === 'luna') {
        events.push(isDaytime(p, ph) ? '月昼降临，太阳能毯恢复供电' : '月夜降临，太阳能毯停止供电')
      }
    }
    state.phases[p] = ph
  }
  state.day = state.day + dtDays

  // ---- 上限与倍率 ----
  state.capacities = computeCapacities(state)
  const mods = planetModifiers(state)

  // ---- 每个星球独立结算 ----
  state.resources.crew = 0 // crew 是全局资源，两星球累加
  const activeMap: Record<string, boolean> = {}
  for (const p of ['luna', 'earth'] as PlanetId[]) {
    settlePlanet(state, p, dtDays, events, activeMap, mods[p])
  }

  // ---- 建造队列（按星球工位调度，全局库存结算） ----
  const completed = tickBuildQueue(state, dtDays, events)

  // ---- 地月物流（含在途到货结算） ----
  tickShipping(state, dtDays, events)

  // 离线模拟只结算生产、施工与物流；事件、章节、里程碑、推力一概不推进。
  if (!offline) {
    // ---- 事件系统 ----
    tickEvents(state, events)

    // ---- 推力与里程碑 ----
    tickMilestones(state, completed, events, cinematics)
    updateThrust(state, dtDays, activeMap, events)

    // ---- 章节任务 ----
    tickMissions(state, events, cinematics)

    // ---- 应急补给（防死锁） ----
    tickEmergency(state, events)

    // ---- 护航指数 ----
    const domes = countComplete(state, 'luna_dome')
    const lunaEngines = countComplete(state, 'luna_engine')
    state.escort = Math.min(100, state.thrust * 4 + domes * 6 + lunaEngines * 15)
  }

  // ---- 重建 facilities.active（只在 active 真变化时替换对象，保持引用稳定）----
  {
    let arr: Facility[] | null = null
    for (let i = 0; i < state.facilities.length; i++) {
      const f = state.facilities[i]
      const nextActive = activeMap[f.uid]
      if (nextActive === undefined || nextActive === f.active) continue
      if (!arr) arr = state.facilities.slice()
      arr[i] = { ...f, active: nextActive }
    }
    if (arr) state.facilities = arr
  }

  // ---- 引用稳定：内容没变的小容器复用 prev 引用，避免整树替换 ----
  if (sameRecord(state.resources, prev.resources)) state.resources = prev.resources
  if (sameRecord(state.capacities, prev.capacities)) state.capacities = prev.capacities
  if (sameRecord(state.phases, prev.phases)) state.phases = prev.phases
  if (sameRecord(state.stats, prev.stats)) state.stats = prev.stats

  if (events.length) {
    state.log = [
      ...events.map((text) => ({ t: state.day, text, level: 'event' as const })),
      ...state.log,
    ].slice(0, LOG_LIMIT)
  }
  return { state, events, cinematics }
}

/* ---- 拆出模块统一再导出（外部 from './engine' 导入不变） ---- */
export type { TickResult } from './engineKit'
export { isDaytime, cycleDays, RES_LABEL, sameRecord, grant, computeCapacities, rewardText, countComplete, consumablesOk, tickShipping, updateThrust } from './engineKit'
export { settlePlanet, tickEvents } from './engineEvents'
export { tickMilestones, tickMissions, tickEmergency } from './engineProgress'
export { nextUid, canBuild, placementOk, placeFacility, upgradeFacility, demolishFacility, repairFacility, scheduleRepair } from './engineBuild'
