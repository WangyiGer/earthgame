/**
 * 游戏引擎 · 里程碑 / 任务 / 应急补贴：tickMilestones / tickMissions / tickEmergency
 * 自 engine.tsx 拆出（2026-12-18），对外经 engine.tsx 统一再导出。
 */

import { BUILDING_MAP, EMERGENCY_CREDITS, EMERGENCY_ALLOY, EMERGENCY_CREDITS_BELOW, EMERGENCY_ALLOY_BELOW } from './constants'
import { PLAN_MAP, chapterComplete, missionView } from './objectives'
import { badEndingAtStop } from './pressure'
import { crewBalance, isFacilityComplete as isComplete } from './workforce'
import type { CinematicTrigger, GameState, ResourceKey } from './types'
import { countComplete, grant, rewardText } from './engineKit'

export /** 里程碑：首座发动机点火 / 章节级停转与万机旗标 */
function tickMilestones(
  state: GameState,
  completed: string[],
  events: string[],
  cinematics: CinematicTrigger[],
) {
  // §188：点火里程碑看「现存已完工发动机」而非仅本 tick 新建——
  // 读档恢复/直接注入的已完工发动机同样应触发（旗标幂等，只触发一次）。
  const engineAlive =
    completed.includes('earth_engine') ||
    state.facilities.some((f) => f.defId === 'earth_engine' && isComplete(f, BUILDING_MAP[f.defId]))
  if (!state.milestones.firstIgnition && engineAlive) {
    state.milestones = { ...state.milestones, firstIgnition: true }
    events.push('◆ 首座行星发动机点火成功，等离子光柱直刺太空')
    cinematics.push({ kind: 'ignition' })
  }
}

export /** 章节任务：检查点奖励 + 章节推进 + 过场触发 */
function tickMissions(state: GameState, events: string[], cinematics: CinematicTrigger[]) {
  if (!state.started) return
  // 沙盒模式：章节全解锁自由玩，不按 state.chapter 推进章节/弹横幅/触发过场（与 tickEmergency 口径一致）
  if (state.mode === 'sandbox') return
  const plan = PLAN_MAP[state.chapter]
  if (!plan) return

  // 新完成的检查点：发奖励、记账（missionView 只算一次，避免每 tick 重复扫设施表）
  const view = missionView(state)
  let done = state.missions.done
  for (const item of view.steps) {
    if (item.done || !item.satisfied) continue
    done = [...done, item.step.id]
    state.missions = { ...state.missions, done }
    // N-11：日志按 grant 的实际入账量记，满仓截断时不虚报
    const applied = grant(state, item.step.reward)
    events.push(
      `✓ 任务完成：${item.step.title}（${rewardText(applied) || '仓储已满，奖励未入账'}）`,
    )
  }

  // 章节完成 = 本章每个检查点均已记账（与 chapterComplete 口径一致）
  if (view.steps.length === 0 || !view.steps.every((s) => s.satisfied || s.done)) return

  // CH.7：启航前置门——必须先研发「恒星际导航」科技（constants.ts 的 effects.departureRequired）。
  // 未解锁则阻塞启航，仅在状态翻转时推一次提示事件，避免每 tick 刷屏；研发后落到下方通用推进（T3-10）。
  if (plan.id === 7 && !state.milestones.departed) {
    if (!state.techTree.unlockedTechs.includes('stellar_navigation')) {
      if (!state.milestones.stellarNavBlocked) {
        state.milestones = { ...state.milestones, stellarNavBlocked: true }
        events.push('⚠ 启航前置：需要先研发「恒星际导航」科技')
      }
      return
    }
    state.milestones = { ...state.milestones, departed: true, stellarNavBlocked: false }
    state.earthSpin = 0
    events.push('◆ 启航：地球脱离太阳轨道，航向比邻星')
  }

  // CH.10：新家园纪元——发章节奖励 + arrival 过场；章节停在 10 转入持续经营，不锁档（T3-10）。
  // 幂等：arrived 里程碑只触发一次，此后每 tick 照常结算（事件/建造/经济继续运转）。
  if (plan.id === 10) {
    if (!state.milestones.arrived) {
      const appliedPlan = grant(state, plan.reward)
      state.milestones = { ...state.milestones, arrived: true }
      events.push(
        `◆ 新家园纪元：比邻星殖民地进入持续发展阶段（${rewardText(appliedPlan) || '仓储已满，奖励未入账'}）`,
      )
      cinematics.push({ kind: 'arrival', chapter: 10 })
    }
    // T2-23 结局后繁荣度里程碑（工位 100 / 设施 60 / 信用点 50000，各奖 3000₵）
    const ms = state.milestones
    const prosperity: [keyof typeof ms, boolean, string, string][] = [
      // crew 是每 tick 清零重算的库存——此处若在 settle 之前读会恒为 0，改用 crewBalance 汇总
      ['prosperityCrew', crewBalance(state, 'luna').supply + crewBalance(state, 'earth').supply >= 100, '繁荣聚居：工位突破 100', '比邻星的城市灯火第一次连成了星河'],
      ['prosperityBuilt', state.stats.builtCount >= 60, '基建成网：完工设施突破 60 座', '从母港到聚变阵列，殖民地的骨架已经长成'],
      ['prosperityWealth', state.resources.credits >= 50000, '资金充沛：信用点储备突破 50000', '新文明的 treasury 足以支撑下一次远征'],
    ]
    for (const [key, ok, title, flavor] of prosperity) {
      if (!ms[key] && ok) {
        grant(state, { credits: 3000 })
        state.milestones = { ...state.milestones, [key]: true }
        events.push(`◆ ${title} —— ${flavor}（+3000₵）`)
      }
    }
    return
  }

  // CH.1–9：通用推进——发章节奖励、章号+1、推过场。
  // CH.7 完成推进到 CH.8 时同步把 starSystem 切到比邻星系（旧档 departed+CH.7 停留也会在此补切）。
  const appliedPlan = grant(state, plan.reward)
  const next = plan.id + 1
  state.chapter = next
  if (next === 8) state.starSystem = 'proxima'
  const nextPlan = PLAN_MAP[next]
  events.push(
    `◆ 章节推进：CH.${next} ${nextPlan?.name ?? ''}（${rewardText(appliedPlan) || '仓储已满，奖励未入账'}）`,
  )
  cinematics.push({ kind: plan.cinematic, chapter: next })
  if (plan.cinematic === 'stop') {
    state.milestones = { ...state.milestones, stoppedRotation: true }
    state.earthSpin = 0
    events.push('◆ 地球停转：晨昏线固定，永昼与永夜半球成形')
    // §179 M1-D：停转窗口方舟完成度不足→坏结局（一次性，复用片尾管线）
    if (badEndingAtStop(state) && !state.milestones.badEnding) {
      state.milestones = { ...state.milestones, badEnding: true }
      cinematics.push({ kind: 'badEnd', chapter: next })
      events.push('◆ 方舟未能在停转窗口前开工：地下城灯火渐次熄灭……（坏结局，可读档重来）')
    }
  }
  if (plan.cinematic === 'global') {
    state.milestones = { ...state.milestones, globalIgnition: true }
    events.push('◆ 万机点火：全球行星发动机阵列依次点亮')
  }
}

export /** 防死锁：章节卡住且资源见底、又没有收入设施时发放一次应急补给 */
function tickEmergency(state: GameState, events: string[]) {
  if (state.mode === 'sandbox' || !state.started) return
  const plan = PLAN_MAP[state.chapter]
  if (!plan) return
  if (state.missions.emergencyGranted.includes(state.chapter)) return
  if (chapterComplete(state)) return

  const hasIncome = countComplete(state, 'luna_massdriver') > 0
  const hasAlloyMaker =
    countComplete(state, 'luna_printer') > 0 ||
    countComplete(state, 'earth_smelter') > 0 ||
    countComplete(state, 'luna_shipyard') > 0
  const creditsLow = state.resources.credits < EMERGENCY_CREDITS_BELOW && !hasIncome
  const alloyLow = state.resources.alloy < EMERGENCY_ALLOY_BELOW && !hasAlloyMaker && !hasIncome
  if (!creditsLow && !alloyLow) return

  state.missions = {
    ...state.missions,
    emergencyGranted: [...state.missions.emergencyGranted, state.chapter],
  }
  const reward: Partial<Record<ResourceKey, number>> = {}
  if (creditsLow) reward.credits = EMERGENCY_CREDITS
  if (alloyLow) reward.alloy = EMERGENCY_ALLOY
  const applied = grant(state, reward)
  events.push(`UEG 应急补给已空投：${rewardText(applied) || '仓储已满，补给未入账'}（本章仅一次）`)
}
