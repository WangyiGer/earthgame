import { describe, it, expect } from 'vitest'
import { PORT_BUILDINGS, UEG_BASE_BUILDINGS } from '../earthPortLayout'
import { BUILDING_MAP } from '../../game/constants'
import {
  LUNA_AIM_SHAPES,
  LUNA_ROCKET_KEY,
  LUNA_STATIC_INFO,
  PORT_AIM_SHAPES,
  PORT_LAUNCH_TOWER_KEY,
  PORT_LAUNCH_VEHICLE_KEY,
  PORT_STATIC_INFO,
  STATION_AIRLOCK_KEY,
  STATION_ATRIUM_HOLO_KEY,
  STATION_CONTROL_HOLO_KEY,
  STATION_DINING_KEY,
  STATION_EARTH_DOOR_KEY,
  STATION_EXERCISE_KEY,
  STATION_GALLEY_KEY,
  STATION_LUNA_DOOR_KEY,
  STATION_MEDCARGO_KEY,
  STATION_MOSS_KEY,
  STATION_OBSERVATORY_KEY,
  STATION_SLEEP_BAY_KEY,
  STATION_SLEEP_POD_KEY,
  STATION_STATIC_INFO,
  staticInfoOf,
} from '../aimStaticTargets'

describe('静态建筑目录与包围体', () => {
  it('港区 + UEG 每栋建筑都有唯一 id 的包围体与信息（一一对应，不混淆）', () => {
    const ids = PORT_AIM_SHAPES.map((s) => s.id)
    expect(new Set(ids).size).toBe(ids.length)
    expect(ids.length).toBe(PORT_BUILDINGS.length + UEG_BASE_BUILDINGS.length)
    for (const id of ids) {
      const info = PORT_STATIC_INFO[id]
      expect(info, id).toBeDefined()
      expect(info.name.length).toBeGreaterThan(0)
      expect(info.purpose.length).toBeGreaterThan(0)
      expect(info.desc.length).toBeGreaterThan(0)
      expect(info.attributes.some((a) => a.label === '尺寸')).toBe(true)
    }
  })

  it('包围体尺寸取自布局：box 用半宽/半深，circle 用半径', () => {
    const airlock = PORT_AIM_SHAPES.find((s) => s.id === 'port:airlock')!
    expect(airlock.kind).toBe('box')
    expect(airlock.halfW).toBe(12 / 2)
    expect(airlock.halfD).toBe(8 / 2)
    expect(airlock.y1).toBe(9)

    const tank = PORT_AIM_SHAPES.find((s) => s.id === 'port:tank-1')!
    expect(tank.kind).toBe('cylinder')
    expect(tank.radius).toBe(5)
  })

  it('发射工位火箭 / 脐带塔有信息（走登记对象的运行时包围体，不进包围体表）', () => {
    expect(staticInfoOf(PORT_LAUNCH_VEHICLE_KEY)?.name).toBe('轨道运载火箭')
    expect(staticInfoOf(PORT_LAUNCH_TOWER_KEY)?.name).toBe('脐带塔')
    // 它们由 aimTargetRefs 登记，不应重复出现在解析包围体里
    expect(PORT_AIM_SHAPES.some((s) => s.id === PORT_LAUNCH_VEHICLE_KEY)).toBe(false)
    expect(PORT_AIM_SHAPES.some((s) => s.id === PORT_LAUNCH_TOWER_KEY)).toBe(false)
  })

  it('月面登月火箭有信息与解析包围体（箭体网格禁用了 raycast）', () => {
    expect(LUNA_AIM_SHAPES.length).toBe(1)
    expect(LUNA_AIM_SHAPES[0].id).toBe(LUNA_ROCKET_KEY)
    expect(LUNA_AIM_SHAPES[0].kind).toBe('cylinder')
    expect(staticInfoOf(LUNA_ROCKET_KEY)?.name).toBe('登月火箭')
  })

  it('站内主要结构都有准星信息（station:* 前缀，字段完整、id 与 key 一致）', () => {
    const keys = Object.keys(STATION_STATIC_INFO)
    expect(keys.length).toBe(13)
    expect(new Set(keys).size).toBe(keys.length)
    for (const key of keys) {
      expect(key.startsWith('station:')).toBe(true)
      const info = STATION_STATIC_INFO[key]
      expect(info.key, key).toBe(key)
      expect(info.name.length, key).toBeGreaterThan(0)
      expect(info.enName.length, key).toBeGreaterThan(0)
      // 副标题单行显示（11px + 0.18em 字距，面板左列约 150px）：≤16 字符不截断
      // 实拍基线：'OBSERVATORY DOME'（16）完整显示；'ATRIUM HOLOGRAPHIC CORE'（23）被截成 `…`
      expect(info.enName.length, `${key} enName=${info.enName}`).toBeLessThanOrEqual(16)
      expect(info.purpose.length, key).toBeGreaterThan(0)
      expect(info.desc.length, key).toBeGreaterThan(0)
      expect(info.categoryLabel, key).toBe('领航员号')
      expect(info.attributes.length, key).toBeGreaterThanOrEqual(2)
      expect(staticInfoOf(key), key).toBe(info)
    }
  })

  it('站内入口（气闸门 / 两扇舱门）与中庭、三座功能舱、生活分区都在册', () => {
    expect(staticInfoOf(STATION_AIRLOCK_KEY)?.name).toBe('站内气闸门')
    expect(staticInfoOf(STATION_EARTH_DOOR_KEY)?.name).toBe('地球电梯门')
    expect(staticInfoOf(STATION_LUNA_DOOR_KEY)?.name).toBe('月球穿梭机舱门')
    expect(staticInfoOf(STATION_ATRIUM_HOLO_KEY)?.name).toBe('中庭全息核心')
    expect(staticInfoOf(STATION_CONTROL_HOLO_KEY)?.name).toBe('控制舱全息台')
    expect(staticInfoOf(STATION_OBSERVATORY_KEY)?.name).toBe('观测温室舱')
    expect(staticInfoOf(STATION_MOSS_KEY)?.name).toBe('MOSS 量子机房')
    expect(staticInfoOf(STATION_MEDCARGO_KEY)?.name).toBe('医疗 · 货舱')
    expect(staticInfoOf(STATION_GALLEY_KEY)?.name).toBe('到站厅就餐角')
    expect(staticInfoOf(STATION_DINING_KEY)?.name).toBe('餐饮休息区')
    expect(staticInfoOf(STATION_SLEEP_POD_KEY)?.name).toBe('休眠舱')
    expect(staticInfoOf(STATION_SLEEP_BAY_KEY)?.name).toBe('深度休眠区')
    expect(staticInfoOf(STATION_EXERCISE_KEY)?.name).toBe('锻炼角')
    // 站内目标只走 aimTargetRefs 登记（运行时包围盒），不进港区/月面的解析包围体表
    expect(PORT_AIM_SHAPES.some((s) => s.id.startsWith('station:'))).toBe(false)
    expect(LUNA_AIM_SHAPES.some((s) => s.id.startsWith('station:'))).toBe(false)
  })

  it('未知 id 返回 null', () => {
    expect(staticInfoOf('port:nope')).toBeNull()
    expect(staticInfoOf('luna:nope')).toBeNull()
    expect(staticInfoOf('station:nope')).toBeNull()
  })

  it('全部准星信息英文副标题 ≤16 字符（面板单行不截断；港区 / 月面 / 站内 / 设施一视同仁）', () => {
    const catalogs: [string, Record<string, { enName: string }>][] = [
      ['PORT_STATIC_INFO', PORT_STATIC_INFO],
      ['LUNA_STATIC_INFO', LUNA_STATIC_INFO],
      ['STATION_STATIC_INFO', STATION_STATIC_INFO],
    ]
    for (const [label, catalog] of catalogs) {
      for (const [key, info] of Object.entries(catalog)) {
        expect(info.enName.length, `${label}[${key}] enName=${info.enName}`).toBeLessThanOrEqual(16)
      }
    }
    for (const def of Object.values(BUILDING_MAP)) {
      expect(def.enName.length, `BUILDING_MAP[${def.id}] enName=${def.enName}`).toBeLessThanOrEqual(16)
    }
  })
})
