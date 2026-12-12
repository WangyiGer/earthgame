/**
 * §153 AAA 批判报告 · 可信度红牌回归单测（vitest，纯函数零 DOM）
 * ---------------------------------------------------------------------------
 * 红牌9：地球/比邻星事件不再误用月球护盾；advice 指向真实可建建筑且有真实效果。
 * 红牌12：核心纯函数（events/stationLayout）纳入单测门禁。
 */
import { describe, it, expect } from 'vitest'
import {
  planetModifiers,
  earthReactorCount,
  windStorageActive,
  shieldActive,
  EVENT_MAP,
} from '../events'
import {
  EARTH_STORM_SOLAR_MULT,
  EARTH_STORM_REACTOR_RELIEF,
  EARTH_STORM_REACTOR_RELIEF_CAP,
  PROXIMA_FLARE_SOLAR_MULT,
} from '../constants'
import { stationAllows, STATION_HALL, STATION_AIRLOCK, STATION_COLUMNS } from '../stationLayout'
import type { Facility, GameState, PlanetId } from '../types'

const fac = (defId: string, planet: PlanetId): Facility =>
  ({ defId, planet, phase: 9, level: 1, uid: defId + planet }) as unknown as Facility

const mkState = (over: Partial<GameState> = {}): GameState =>
  ({
    facilities: [],
    activeEvents: [],
    starSystem: 'sol',
    resources: { he3: 100, water: 100 },
    day: 10,
    ...over,
  }) as unknown as GameState

const act = (id: string) => [{ id, startDay: 0, endDay: 99 }]

describe('红牌9 · 地磁暴不再误用月球护盾', () => {
  it('月球护盾对地球地磁暴无影响（月盾不护地球）', () => {
    const s = mkState({ activeEvents: act('solar_storm_earth'), facilities: [fac('luna_shield', 'luna')] })
    expect(shieldActive(s)).toBe(true) // 月盾确实存在
    expect(planetModifiers(s).earth.solar).toBeCloseTo(EARTH_STORM_SOLAR_MULT, 5) // 但地球不受其保护
  })

  it('聚变发电机组提供真实备用 relief（每座 +0.2，封顶 0.7）', () => {
    const base = mkState({ activeEvents: act('solar_storm_earth') })
    expect(planetModifiers(base).earth.solar).toBeCloseTo(EARTH_STORM_SOLAR_MULT, 5)
    const one = mkState({ activeEvents: act('solar_storm_earth'), facilities: [fac('earth_reactor', 'earth')] })
    expect(earthReactorCount(one)).toBe(1)
    expect(planetModifiers(one).earth.solar).toBeCloseTo(EARTH_STORM_SOLAR_MULT + EARTH_STORM_REACTOR_RELIEF, 5)
    const many = mkState({
      activeEvents: act('solar_storm_earth'),
      facilities: [1, 2, 3, 4].map((i) => ({ ...fac('earth_reactor', 'earth'), uid: 'r' + i })),
    })
    expect(planetModifiers(many).earth.solar).toBeCloseTo(EARTH_STORM_REACTOR_RELIEF_CAP, 5)
  })
})

describe('红牌9 · 比邻星耀斑不再误用月球护盾', () => {
  it('耀斑按基线掉电，月盾无效', () => {
    const s = mkState({
      starSystem: 'proxima',
      activeEvents: act('proxima_flare'),
      facilities: [fac('luna_shield', 'luna'), fac('earth_proxima_base', 'earth')],
    })
    expect(planetModifiers(s).earth.solar).toBeCloseTo(PROXIMA_FLARE_SOLAR_MULT, 5)
  })
})

describe('红牌9 · 恒星风地下储罐真实减免', () => {
  it('windStorageActive 仅认地球地下城集结区', () => {
    expect(windStorageActive(mkState({ facilities: [fac('earth_underground', 'earth')] }))).toBe(true)
    expect(windStorageActive(mkState({ facilities: [fac('luna_storage', 'luna')] }))).toBe(false)
    expect(windStorageActive(mkState())).toBe(false)
  })
})

describe('红牌9 · advice 指向真实可建建筑（不再空头支票）', () => {
  it('地磁暴/耀斑/恒星风/孤独症 advice 不再承诺不存在的护盾/娱乐设施', () => {
    expect(EVENT_MAP.solar_storm_earth.advice).toContain('聚变发电机组')
    expect(EVENT_MAP.proxima_flare.advice).toContain('聚变收集阵列')
    expect(EVENT_MAP.proxima_wind.advice).toContain('地下城集结区')
    expect(EVENT_MAP.proxima_psych.advice).toContain('万家灯火塔')
    for (const id of ['solar_storm_earth', 'proxima_flare', 'proxima_wind', 'proxima_psych']) {
      expect(EVENT_MAP[id].advice).not.toContain('磁层护盾')
    }
  })
})

describe('红牌12 · 空间站行走域边界', () => {
  it('到站厅中心可行走', () => {
    const cx = (STATION_HALL.x0 + STATION_HALL.x1) / 2
    expect(stationAllows(cx, 0, true)).toBe(true)
  })
  it('域外不可行走', () => {
    expect(stationAllows(100, 100, true)).toBe(false)
  })
  it('气闸关闭时横断带为墙，开启后放行', () => {
    expect(stationAllows(STATION_AIRLOCK.x, 0, false)).toBe(false)
    expect(stationAllows(STATION_AIRLOCK.x, 0, true)).toBe(true)
  })
  it('立柱位置被实体碰撞阻挡（0° 立柱为气闸出口让位，改测 30° 位）', () => {
    const c = STATION_COLUMNS[1]
    expect(stationAllows(c.x, c.z, true)).toBe(false)
  })
  it('气闸正对轴线不再被立柱堵死', () => {
    const c = STATION_COLUMNS[0]
    expect(stationAllows(c.x, 0, true)).toBe(true)
  })
  it('到站厅蜂腰段不能走进墙/柜体里', () => {
    // x=2.6 处墙线 ≈1.23，减身体半径 0.45 → 可行走半宽 ≈0.78
    expect(stationAllows(2.6, 1.3, true)).toBe(false)
    expect(stationAllows(2.6, 0.6, true)).toBe(true)
    // x=2.9 处墙线 ≈1.61 → 半宽 ≈1.16，1.05 可以站
    expect(stationAllows(2.9, 1.05, true)).toBe(true)
  })
  it('电梯井隔墙前后不可穿行（x≈3.50）', () => {
    expect(stationAllows(3.4, 0, true)).toBe(false)
    expect(stationAllows(3.0, 0, true)).toBe(true)
  })
})