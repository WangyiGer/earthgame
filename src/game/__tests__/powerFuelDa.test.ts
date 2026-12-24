import { describe, it, expect } from 'vitest'
import { tick } from '../engine'
import { logisticsMult, logisticsDistance } from '../logistics'
import { transmissionEff, nearestSourceDist, GRID_FULL_RADIUS } from '../grid'
import { BUILDING_MAP } from '../constants'
import type { GameState } from '../types'
import { mkState, fac } from './helpers'

const countsActive = (s: GameState, defId: string): number =>
  s.facilities.filter((f) => f.defId === defId && f.active).length

describe('阶段 DA · 耗料聚变发电与冷却水原子结算', () => {
  it('DA-P1 水只够 1 座聚变冷却时，2 座聚变不得发 2 座电只扣 1 座水', () => {
    // 聚变 consume water 0.3/s（rate=dtDays*2），dtDays=0.25 单座需水 0.15；库存 0.2 只够 1 座。
    // habitat 提供 6 工位使 crew.ratio=1，自身耗电 2MW。
    const s = mkState({
      day: 10,
      mode: 'sandbox',
      facilities: [
        fac('luna_fusion', 'luna', { gx: 0, gy: 0 }),
        fac('luna_fusion', 'luna', { gx: 5, gy: 0 }),
        fac('luna_habitat', 'luna', { gx: -8, gy: 0 }),
        fac('luna_battery', 'luna', { gx: 10, gy: 0 }),
        fac('luna_battery', 'luna', { gx: 13, gy: 0 }),
        fac('luna_battery', 'luna', { gx: 16, gy: 0 }),
      ],
      resources: { ...mkState().resources, water: 0.2, power: 0, he3: 0 },
      capacities: { ...mkState().capacities, power: 500 },
    })
    const next = tick(s, 0.25, { offline: true }).state
    // 正确口径：只有 1 座能拿到冷却水发电（140MW），扣水 0.15，电池净充 (140 - 2) * 0.25 = 34.5
    expect(next.resources.water).toBeCloseTo(0.2 - 0.15, 6)
    expect(next.resources.power).toBeCloseTo(34.5, 6)
    expect(countsActive(next, 'luna_fusion')).toBe(1)
  })

  it('DA-P2a 零工位聚变按契约满发，但冷却水必须足额扣除（不得零工位 0 水白嫖发电）', () => {
    // engineEvents.ts 契约：「发电量不随人力降载，输入检查也不能打折，否则零工位时 need=0 会绕过检查、白嫖发电」
    const s = mkState({
      day: 10,
      mode: 'sandbox',
      facilities: [fac('luna_fusion', 'luna', { gx: 0, gy: 0 }), fac('luna_battery', 'luna', { gx: 10, gy: 0 }), fac('luna_battery', 'luna', { gx: 13, gy: 0 })],
      resources: { ...mkState().resources, water: 10, power: 0, he3: 0 },
      capacities: { ...mkState().capacities, power: 500 },
    })
    const next = tick(s, 0.5, { offline: true }).state // rate = 1，满额需水 0.3，发电 140*0.5 = 70
    expect(next.resources.power).toBeCloseTo(70, 6)
    expect(next.resources.water).toBeCloseTo(10 - 0.3, 6)
    expect(next.facilities.find((f) => f.defId === 'luna_fusion')?.active).toBe(true)
  })

  it('DA-P2b 辐射期人力折减（crew.ratio=0.85）时发电不降额，冷却水也不随 crew.ratio 打折', () => {
    // day=18 在辐射窗口 18–21 内：radiationMult=0.85，habitat 供 6 工，fusion 需 1 → crew.ratio=0.85
    const s = mkState({
      day: 18,
      mode: 'sandbox',
      facilities: [fac('luna_fusion', 'luna', { gx: 0, gy: 0 }), fac('luna_habitat', 'luna', { gx: -8, gy: 0 }), fac('luna_battery', 'luna', { gx: 10, gy: 0 }), fac('luna_battery', 'luna', { gx: 13, gy: 0 })],
      resources: { ...mkState().resources, water: 10, power: 0, he3: 0 },
      capacities: { ...mkState().capacities, power: 500 },
    })
    const next = tick(s, 0.5, { offline: true }).state
    // 发电按满额 140MW（habitat 耗 2MW 随既有 crew.ratio=0.85 负荷降载为 1.7MW）→ 电池净充 (140-1.7)*0.5 = 69.15；
    // 核心缺陷断言：冷却水必须按发电满额口径足额扣 0.3，不随 crew.ratio 打折（旧代码只扣 0.255 水导致该项红）
    expect(next.resources.water).toBeCloseTo(10 - 0.3, 6)
    expect(next.resources.power).toBeCloseTo(69.15, 6)
  })

  it('DA-P3 库存水够打折后用量但不够满额发电用量时：不发电也绝不倒扣水', () => {
    // dtDays=0.25 → rate=0.5，满额需水 0.15，0.85 折需水 0.1275；库存 0.14 落在两者之间
    const s = mkState({
      day: 18,
      mode: 'sandbox',
      facilities: [fac('luna_fusion', 'luna', { gx: 0, gy: 0 }), fac('luna_habitat', 'luna', { gx: -8, gy: 0 }), fac('luna_battery', 'luna', { gx: 10, gy: 0 }), fac('luna_battery', 'luna', { gx: 13, gy: 0 })],
      resources: { ...mkState().resources, water: 0.14, power: 50, he3: 0 },
      capacities: { ...mkState().capacities, power: 500 },
    })
    const next = tick(s, 0.25, { offline: true }).state
    expect(next.resources.water).toBeCloseTo(0.14, 6)
    expect(next.facilities.find((f) => f.defId === 'luna_fusion')?.active).toBe(false)
  })

  it('DA-P4 基线守护：冷却水充足且满工位时，聚变发电与扣水与既有基线完全一致', () => {
    const s = mkState({
      day: 10,
      mode: 'sandbox',
      facilities: [fac('luna_fusion', 'luna', { gx: 0, gy: 0 }), fac('luna_habitat', 'luna', { gx: -8, gy: 0 }), fac('luna_battery', 'luna', { gx: 10, gy: 0 }), fac('luna_battery', 'luna', { gx: 13, gy: 0 })],
      resources: { ...mkState().resources, water: 50, power: 0, he3: 0 },
      capacities: { ...mkState().capacities, power: 500 },
    })
    const next = tick(s, 0.5, { offline: true }).state
    expect(next.resources.power).toBeCloseTo(69, 6)
    expect(next.resources.water).toBeCloseTo(50 - 0.3, 6)
    expect(next.facilities.find((f) => f.defId === 'luna_fusion')?.active).toBe(true)
  })
})

describe('阶段 DA · 断供损毁写时复制（COW）与订阅引用完整性', () => {
  const blackoutState = (over: Partial<GameState> = {}): GameState =>
    mkState({
      day: 40, // 过 28 天保护期，且远离微陨石 25 天
      mode: 'campaign',
      eventsEnabled: false,
      phases: { luna: 0.6, earth: 0.3 }, // 月夜，无光伏
      stress: { luna: 5.95, earth: 0 }, // dt=0.1 → 6.05 跨过 6 天阈值
      facilities: [
        fac('luna_habitat', 'luna', { gx: -8, gy: 0 }),
        fac('luna_printer', 'luna', { gx: 0, gy: 0, active: false }), // active 已 false，旧代码不会替换数组
        fac('luna_battery', 'luna', { gx: 6, gy: 0, active: false }),
      ],
      resources: { ...mkState().resources, power: 0, he3: 0 },
      capacities: { ...mkState().capacities, power: 100 },
      ...over,
    })

  it('DA-C1 断供击穿设施不得原地篡改传入 prev 的设施对象，且必须返回新 facilities 数组引用', () => {
    const s = blackoutState()
    const prevArr = s.facilities
    const prevPrinter = s.facilities.find((f) => f.defId === 'luna_printer')!
    const prevBattery = s.facilities.find((f) => f.defId === 'luna_battery')!
    expect(prevPrinter.damaged).toBeFalsy()

    const r = tick(s, 0.1, { offline: true })
    const nextPrinter = r.state.facilities.find((f) => f.defId === 'luna_printer')!

    expect(nextPrinter.damaged).toBe(true)
    // 核心：prev 快照不被污染，返回新数组引用让 zustand / React 订阅立即感知
    expect(prevPrinter.damaged ?? false).toBe(false)
    expect(s.facilities).toBe(prevArr)
    expect(s.facilities.every((f) => !f.damaged)).toBe(true)
    expect(r.state.facilities).not.toBe(prevArr)
    // 未受损且属性未变的设施保持原对象引用（memo 友好）
    expect(r.state.facilities.find((f) => f.defId === 'luna_battery')).toBe(prevBattery)
    expect(prevBattery.damaged).toBeFalsy()
  })

  it('DA-C2 已对非 campaign/沙盒或已受损设施不重复损毁，日志只对本次新击穿设施推送', () => {
    const s = blackoutState({
      facilities: [
        fac('luna_habitat', 'luna', { gx: -8, gy: 0 }),
        fac('luna_printer', 'luna', { gx: 0, gy: 0, active: false }),
        fac('luna_excavator', 'luna', { gx: 6, gy: 0, damaged: true, active: false }), // 已受损，不重复报
      ],
    })
    const r = tick(s, 0.1, { offline: true })
    const damageLogs = r.events.filter((e) => e.includes('断供损毁'))
    expect(damageLogs).toHaveLength(1)
    expect(damageLogs[0]).toContain(BUILDING_MAP.luna_printer.name)
    expect(r.state.facilities.find((f) => f.defId === 'luna_excavator')?.damaged).toBe(true)
  })

  it('DA-C3 沙盒模式断供不损毁（保护沙盒契约），且 active 无翻转时不替换 facilities 引用', () => {
    const base = blackoutState({ mode: 'sandbox' })
    const s = { ...base, facilities: base.facilities.map((f) => ({ ...f, active: false })) }
    const prevArr = s.facilities
    const r = tick(s, 0.1, { offline: true })
    expect(r.state.facilities.some((f) => f.damaged)).toBe(false)
    expect(r.state.facilities).toBe(prevArr)
    expect(s.facilities.some((f) => f.damaged)).toBe(false)
  })
})

describe('阶段 DA · 受损设施在弹射物流与电网/物流节点中的一致性', () => {
  it('DA-S1 已完工但受损的质量加速器不得弹射氦-3（0 电耗 0 人力却出货的漏洞）', () => {
    const s = mkState({
      day: 10,
      mode: 'sandbox',
      facilities: [
        fac('luna_massdriver', 'luna', { gx: 0, gy: 0, damaged: true, active: false }),
        fac('luna_habitat', 'luna', { gx: -12, gy: 0 }),
        fac('luna_battery', 'luna', { gx: 12, gy: 8 }),
      ],
      resources: { ...mkState().resources, he3: 120, power: 200, water: 50 },
      capacities: { ...mkState().capacities, power: 300 },
      shipments: [],
      shipBuffer: 0,
    })
    const next = tick(s, 1, { offline: true }).state
    expect(next.stats.he3Shipped).toBe(0)
    expect(next.shipments).toHaveLength(0)
    expect(next.shipBuffer).toBe(0)
    expect(next.resources.he3).toBe(120)
  })

  it('DA-S5 未完工（施工中）的质量加速器不计入弹射台数、不出货', () => {
    const s = mkState({
      day: 10,
      mode: 'sandbox',
      facilities: [
        fac('luna_massdriver', 'luna', { gx: 0, gy: 0, phase: 1, active: false }), // phases=4，仅 1/4 施工中
        fac('luna_habitat', 'luna', { gx: -12, gy: 0 }),
      ],
      resources: { ...mkState().resources, he3: 120, power: 200 },
      shipments: [],
      shipBuffer: 0,
    })
    const next = tick(s, 1, { offline: true }).state
    expect(next.stats.he3Shipped).toBe(0)
    expect(next.shipBuffer).toBe(0)
  })

  it('DA-S2 两座加速器一坏一好时，出货量严格等于只有一座健康加速器出货', () => {
    const mk = (damagedSecond: boolean) =>
      mkState({
        day: 10,
        mode: 'sandbox',
        facilities: [
          fac('luna_massdriver', 'luna', { uid: 'm1', gx: 0, gy: 0 }),
          fac('luna_massdriver', 'luna', { uid: 'm2', gx: 0, gy: 10, damaged: damagedSecond }),
          fac('luna_habitat', 'luna', { gx: -12, gy: 0 }),
          fac('luna_habitat', 'luna', { gx: -12, gy: 6 }),
          fac('luna_battery', 'luna', { gx: 12, gy: 8 }),
        ],
        resources: { ...mkState().resources, he3: 200, power: 200, water: 50 },
        capacities: { ...mkState().capacities, power: 300 },
      })
    const bothHealthy = tick(mk(false), 0.5, { offline: true }).state.stats.he3Shipped
    const oneDamaged = tick(mk(true), 0.5, { offline: true }).state.stats.he3Shipped
    const onlyOne = tick(
      mkState({
        ...mk(false),
        facilities: mk(false).facilities.filter((f) => f.uid !== 'm2'),
      }),
      0.5,
      { offline: true },
    ).state.stats.he3Shipped

    expect(bothHealthy).toBeGreaterThan(0)
    expect(oneDamaged).toBeCloseTo(onlyOne, 8)
    expect(oneDamaged).toBeLessThan(bothHealthy)
  })

  it('DA-S3 受损的近址加速器不再拉满全局物流吞吐，吞吐只由健康加速器决定', () => {
    const nearDmg = fac('luna_massdriver', 'luna', { uid: 'near', gx: 0, gy: 0, damaged: true })
    const farOk = fac('luna_massdriver', 'luna', { uid: 'far', gx: 40, gy: 0 })
    const power = fac('luna_solar', 'luna', { gx: 0, gy: 0 })
    const withDmg = mkState({ facilities: [nearDmg, farOk, power] })
    const onlyFar = mkState({ facilities: [farOk, power] })

    const expected = logisticsMult(onlyFar)
    expect(expected).toBeLessThan(1)
    expect(logisticsMult(withDmg)).toBeCloseTo(expected, 10)
  })

  it('DA-S4 受损电源/受损中继站不再提供物流距离或扩半径加成', () => {
    const driver = fac('luna_massdriver', 'luna', { gx: 0, gy: 0 })
    const farSolar = fac('luna_solar', 'luna', { gx: 12, gy: 0 })
    const nearDmgSolar = fac('luna_solar', 'luna', { gx: 2, gy: 0, damaged: true })
    const dmgRelay = fac('luna_relay', 'luna', { gx: 12, gy: 0, damaged: true })

    // 距离忽略 2 格处的受损电源
    expect(logisticsDistance(driver, [driver, farSolar, nearDmgSolar])).toBe(12)

    // 中继在 12 格处：健康时 8+8=16 半径内吞吐=1；受损中继不能扩半径，12 格处吞吐降到 <1
    const healthyRelay = { ...dmgRelay, damaged: false }
    expect(logisticsMult(mkState({ facilities: [driver, farSolar, healthyRelay] }))).toBe(1)
    expect(logisticsMult(mkState({ facilities: [driver, farSolar, dmgRelay] }))).toBeLessThan(1)
  })

  it('DA-G1 受损电源不再给周边工厂提供近电源输电效率（FacilityPanel 输电效率同源）', () => {
    const plant = fac('luna_excavator', 'luna', { gx: 0, gy: 0 })
    const farPower = fac('luna_solar', 'luna', { gx: 20, gy: 0 })
    const nearDmgPower = fac('luna_solar', 'luna', { gx: 2, gy: 0, damaged: true })

    expect(nearestSourceDist(plant, [plant, farPower, nearDmgPower])).toBe(20)
    const effWithoutDmg = transmissionEff(plant, [plant, farPower])
    expect(effWithoutDmg).toBeLessThan(1)
    expect(Object.is(transmissionEff(plant, [plant, farPower, nearDmgPower]), effWithoutDmg)).toBe(true)
  })

  it('DA-G2 受损变电站不再延伸输电半径，修复后立即恢复延伸效果', () => {
    const p = fac('luna_printer', 'luna', { gx: 0, gy: 0 })
    const src = fac('luna_solar', 'luna', { gx: GRID_FULL_RADIUS + 2, gy: 0 })
    const subDmg = fac('luna_substation', 'luna', { gx: GRID_FULL_RADIUS + 2, gy: 0, damaged: true })

    const effDmg = transmissionEff(p, [p, src, subDmg])
    expect(effDmg).toBeLessThan(1)
    expect(Object.is(effDmg, transmissionEff(p, [p, src]))).toBe(true)
    // 修复变电站后恢复扩半径 = 1
    const subOk = { ...subDmg, damaged: false }
    expect(transmissionEff(p, [p, src, subOk])).toBe(1)
  })
})

describe('阶段 DA · 扩半径节点「已完工且未受损」组合边界加固', () => {
  it('DA-G3 已完工受损变电站使 hasSubstation 缓存为真时，未完工变电站不得被混入误判为可扩半径', () => {
    const excavator = fac('luna_excavator', 'luna', { gx: 0, gy: 0, phase: 3 })
    const solar = fac('luna_solar', 'luna', { gx: 10, gy: 0 }) // 10 格外健康电源：无扩半径时 eff = 1-(10-6)*0.03 = 0.88
    const subDamaged = fac('luna_substation', 'luna', { gx: -10, gy: 0, phase: 1, damaged: true })
    const subWip = fac('luna_substation', 'luna', { gx: 0, gy: -10, phase: 0 }) // 未完工（默认 phases=1），未受损

    const eff = transmissionEff(excavator, [excavator, solar, subDamaged, subWip])
    expect(nearestSourceDist(excavator, [excavator, solar, subDamaged, subWip])).toBe(10)
    expect(eff).toBeCloseTo(0.88, 8)

    // 对照：未完工变电站完工且健康后，扩半径立即生效（eff=1）
    const effAfterBuilt = transmissionEff(excavator, [
      excavator,
      solar,
      subDamaged,
      { ...subWip, phase: 1 },
    ])
    expect(effAfterBuilt).toBe(1)
  })

  it('DA-S6 已完工受损中继使场上有中继时，未完工健康中继不得扩展物流满吞吐半径（对称守护）', () => {
    const driver = fac('luna_massdriver', 'luna', { gx: 0, gy: 0, phase: 4 })
    const solar = fac('luna_solar', 'luna', { gx: 12, gy: 0 }) // 12 格外健康电源：无中继扩半径时 eff = 1-(12-8)*0.03 = 0.88
    const relayDamaged = fac('luna_relay', 'luna', { gx: -12, gy: 0, phase: 1, damaged: true })
    const relayWip = fac('luna_relay', 'luna', { gx: 0, gy: -12, phase: 0, damaged: false })

    const s = mkState({ facilities: [driver, solar, relayDamaged, relayWip] })
    expect(logisticsDistance(driver, s.facilities)).toBe(12)
    expect(logisticsMult(s)).toBeCloseTo(0.88, 8)

    // 对照：中继完工健康后，radius=16 覆盖 12 格 → 满吞吐 1
    const s2 = mkState({ facilities: [driver, solar, relayDamaged, { ...relayWip, phase: 1 }] })
    expect(logisticsMult(s2)).toBe(1)
  })
})
