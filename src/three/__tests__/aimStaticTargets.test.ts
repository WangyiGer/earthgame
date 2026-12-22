import { describe, it, expect } from 'vitest'
import { PORT_BUILDINGS, UEG_BASE_BUILDINGS } from '../earthPortLayout'
import {
  LUNA_AIM_SHAPES,
  LUNA_ROCKET_KEY,
  PORT_AIM_SHAPES,
  PORT_LAUNCH_TOWER_KEY,
  PORT_LAUNCH_VEHICLE_KEY,
  PORT_STATIC_INFO,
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

  it('未知 id 返回 null', () => {
    expect(staticInfoOf('port:nope')).toBeNull()
    expect(staticInfoOf('luna:nope')).toBeNull()
  })
})
