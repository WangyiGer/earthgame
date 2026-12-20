// 防死锁回归（2026-12-20 模拟台修复）：
// · 应急补给看「链路是否在流动」而不是「设施是否存在」，同章 28 天冷却，补到付得起最便宜的前进路径，含组件轴；
// · 居住类设施不占施工队——否则地球冷启动（工位 0）永远建不出第一座地下城，战役卡死在 CH.3；月面满员同理。
import { describe, it, expect } from 'vitest'
import { placeFacility, tick } from '../engine'
import { buildTaskViews, planBuildAssignments, workersRequiredFor } from '../buildQueue'
import { freeWorkers } from '../workforce'
import { BUILDING_MAP, EMERGENCY_COMPONENTS, EMERGENCY_COOLDOWN_DAYS } from '../constants'
import type { BuildTask, GameState } from '../types'
import { mkState, fac } from './helpers'

const base = (over: Partial<GameState> = {}): GameState =>
  mkState({
    chapter: 2,
    day: 40,
    eventsEnabled: false,
    resources: { ...mkState().resources, credits: 20, alloy: 40, components: 10 },
    ...over,
  })
const gotAid = (s: GameState): boolean => tick(s, 0.1).events.some((e) => e.includes('应急补给'))
const withCredits = (s: GameState, credits: number): GameState => ({ ...s, resources: { ...s.resources, credits } })

describe('应急补给 · 链路在流动才算有收入', () => {
  it('加速器在但采矿场受损（收入是 0）→ 仍发补给', () => {
    const s = base({ facilities: [fac('luna_massdriver'), fac('luna_excavator', 'luna', { damaged: true })] })
    expect(gotAid(s)).toBe(true)
  })
  it('链路完好时不发（有收入就自己恢复）', () => {
    const s = base({ facilities: [fac('luna_massdriver'), fac('luna_excavator')] })
    expect(gotAid(s)).toBe(false)
  })
  it('拨款付得起最便宜的修复路径（计划维修）就不发', () => {
    // 计划维修采矿场 60₵；110₵ ≥ 基线 100 也 ≥ 60 → 不发。旧口径同样不发，但理由是「有加速器」
    const s = base({
      facilities: [fac('luna_massdriver'), fac('luna_excavator', 'luna', { damaged: true })],
      resources: { ...mkState().resources, credits: 110, alloy: 200 },
    })
    expect(gotAid(s)).toBe(false)
  })
  it('链路断了：拨款低于修复费合计（加速器 150 + 采矿场 60）就补到够修', () => {
    const s = withCredits(
      base({ facilities: [fac('luna_massdriver', 'luna', { damaged: true }), fac('luna_excavator', 'luna', { damaged: true })] }),
      180,
    )
    const r = tick(s, 0.1)
    expect(r.events.some((e) => e.includes('应急补给'))).toBe(true)
    expect(r.state.resources.credits).toBeGreaterThanOrEqual(210)
  })
})

describe('应急补给 · 首台加速器 / 冷却 / 组件', () => {
  it('CH.2 起加速器从未开建：补到够下单，而不是定额 300', () => {
    const cost = BUILDING_MAP.luna_massdriver.cost.credits ?? 0
    const r = tick(
      base({ facilities: [fac('luna_excavator')], resources: { ...mkState().resources, credits: 340, alloy: 300, components: 60 } }),
      0.1,
    )
    expect(r.events.some((e) => e.includes('应急补给'))).toBe(true)
    expect(r.state.resources.credits).toBeGreaterThanOrEqual(cost)
  })
  it('CH.1 不适用「补到够下单」（加速器尚未解锁）', () => {
    const s = base({ chapter: 1, facilities: [fac('luna_excavator')], resources: { ...mkState().resources, credits: 340 } })
    expect(gotAid(s)).toBe(false)
  })
  it('同章冷却期后再见底 → 再发一次', () => {
    const s = tick(base({ facilities: [] }), 0.1).state
    expect(s.missions.emergencyGranted).toEqual([2])
    const grantedDay = s.missions.emergencyDay ?? 0
    expect(grantedDay).toBeGreaterThan(0)
    expect(gotAid(withCredits({ ...s, day: grantedDay + 5 }, 0))).toBe(false)
    expect(gotAid(withCredits({ ...s, day: grantedDay + EMERGENCY_COOLDOWN_DAYS }, 0))).toBe(true)
  })
  it('旧档（已记章节、无 emergencyDay）沿用旧口径：本章已发过就不再发', () => {
    const s = base({
      facilities: [],
      missions: { done: [], emergencyGranted: [2] },
      resources: { ...mkState().resources, credits: 0 },
    })
    expect(gotAid(s)).toBe(false)
  })
  it('组件轴：没有任何组件产线、施工因缺组件停摆 → 补组件', () => {
    const driver = { uid: 'f1', defId: 'luna_massdriver', planet: 'luna', gx: 0, gy: 0, level: 1, phase: 0, active: false } as const
    const task: BuildTask = {
      id: 'b1',
      facilityUid: 'f1',
      planet: 'luna',
      actionType: 'build',
      targetLevel: null,
      workDone: 0,
      workRequired: 4,
      workersRequired: 2,
      status: 'queued',
      spent: { credits: 600, alloy: 0, components: 0 },
      queuedDay: 40,
    }
    const r = tick(
      base({
        facilities: [{ ...driver, level: 1 }, fac('luna_excavator', 'luna', { gx: 8, gy: 0 })],
        resources: { ...mkState().resources, credits: 5000, alloy: 5000, components: 0 },
        buildQueue: [task],
      }),
      0.1,
    )
    expect(r.events.some((e) => e.includes('应急补给') && e.includes('组件'))).toBe(true)
    expect(r.state.resources.components).toBe(EMERGENCY_COMPONENTS)
  })
})

describe('施工队 · 居住类设施不占施工队', () => {
  it('需求量：居住类 = 0，其余 1 + 等级', () => {
    expect(workersRequiredFor('luna_habitat')).toBe(0)
    expect(workersRequiredFor('earth_underground')).toBe(0)
    expect(workersRequiredFor('luna_dome')).toBe(0)
    expect(workersRequiredFor('luna_printer')).toBe(1)
    expect(workersRequiredFor('luna_fusion')).toBe(2)
    expect(workersRequiredFor('earth_ark')).toBe(3)
  })
  it('地球冷启动：零工位也建得出第一座地下城（战役 CH.3 的入口）', () => {
    let s = placeFacility(base({ chapter: 3, planet: 'earth', facilities: [], resources: { ...mkState().resources, credits: 5000 } }), 'earth_underground', 0, 4)
    const view = buildTaskViews(s)
    expect(view[0]?.status).toBe('active')
    expect(view[0]?.missingWorkers).toBe(0)
    s = tick(s, 1).state
    expect(s.facilities[0]?.phase).toBe(1)
    expect(s.buildQueue).toHaveLength(0)
  })
  it('月面满员：排队中的居住舱照样开工，非居住设施仍要等工位', () => {
    let s = base({
      resources: { ...mkState().resources, credits: 5000 },
      facilities: [
        fac('luna_solar'),
        fac('luna_habitat'),
        fac('luna_printer'),
        fac('luna_fusion', 'luna', { gx: 5, gy: 0 }),
        fac('luna_massdriver', 'luna', { gx: 12, gy: 0 }),
        fac('luna_excavator', 'luna', { gx: 20, gy: 0 }),
      ],
    })
    expect(freeWorkers(s, 'luna')).toBe(0)
    s = placeFacility(s, 'luna_habitat', -10, -10)
    s = placeFacility(s, 'luna_drill', 0, 30)
    const views = buildTaskViews(s)
    expect(views.find((v) => v.name === BUILDING_MAP.luna_habitat.name)?.status).toBe('active')
    expect(views.find((v) => v.name === BUILDING_MAP.luna_drill.name)?.status).toBe('awaiting_workers')
    const habitatTask = s.buildQueue.find((t) => s.facilities.find((f) => f.uid === t.facilityUid)?.defId === 'luna_habitat')
    expect(habitatTask && planBuildAssignments(s)[habitatTask.id]).toBe(0)
  })
})
