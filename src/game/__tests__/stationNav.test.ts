import { describe, it, expect } from 'vitest'
import { bearingSector, formatBearingDistance, stationBearing } from '../stationNav'
import { STATION_NAV } from '../stationLayout'

describe('站内方位 · stationBearing', () => {
  it('目标正前方（玩家朝 −Z，yaw=0）：forward=距离，angle≈0', () => {
    const b = stationBearing(0, -3, 0, -1)
    expect(b.distance).toBeCloseTo(3, 6)
    expect(b.forward).toBeCloseTo(3, 6)
    expect(b.right).toBeCloseTo(0, 6)
    expect(b.angle).toBeCloseTo(0, 6)
    expect(bearingSector(b.angle)).toBe('正前方')
  })

  it('目标在玩家正右：angle=+π/2 → 右侧', () => {
    const b = stationBearing(2, 0, 0, -1)
    expect(b.right).toBeCloseTo(2, 6)
    expect(b.forward).toBeCloseTo(0, 6)
    expect(b.angle).toBeCloseTo(Math.PI / 2, 6)
    expect(bearingSector(b.angle)).toBe('右侧')
  })

  it('目标在玩家正左：angle=−π/2 → 左侧', () => {
    const b = stationBearing(-2, 0, 0, -1)
    expect(b.angle).toBeCloseTo(-Math.PI / 2, 6)
    expect(bearingSector(b.angle)).toBe('左侧')
  })

  it('目标在正后方：|angle|=π → 后方', () => {
    const b = stationBearing(0, 4, 0, -1)
    expect(Math.abs(b.angle)).toBeCloseTo(Math.PI, 6)
    expect(bearingSector(b.angle)).toBe('后方')
  })

  it('玩家朝 +X 时同一目标偏角随之旋转（前向/右向口径一致）', () => {
    // 玩家朝 +X（yaw=π/2）：forward=(1,0)
    const ahead = stationBearing(5, 0, 1, 0)
    expect(ahead.angle).toBeCloseTo(0, 6)
    const left = stationBearing(0, -5, 1, 0)
    expect(left.angle).toBeCloseTo(-Math.PI / 2, 6)
  })

  it('扇区边界：0.34/0.36、1.19/1.21、2.19/2.21 落档正确', () => {
    expect(bearingSector(0.34)).toBe('正前方')
    expect(bearingSector(0.36)).toBe('右前方')
    expect(bearingSector(-0.36)).toBe('左前方')
    expect(bearingSector(1.19)).toBe('右前方')
    expect(bearingSector(1.21)).toBe('右侧')
    expect(bearingSector(-1.21)).toBe('左侧')
    expect(bearingSector(2.19)).toBe('右侧')
    expect(bearingSector(2.21)).toBe('后方')
  })
})

describe('站内方位 · 距离格式化与 STATION_NAV 锚点', () => {
  it('≤999 保留 1 位小数，>999 显示 >999', () => {
    expect(formatBearingDistance(3.456)).toBe('3.5')
    expect(formatBearingDistance(999)).toBe('999.0')
    expect(formatBearingDistance(999.4)).toBe('>999')
    expect(formatBearingDistance(1234)).toBe('>999')
  })

  it('三个导航锚点都带 label / 正数范围，且坐标落在环内（不 NaN）', () => {
    for (const key of ['holotable', 'lunaDoor', 'airlock'] as const) {
      const a = STATION_NAV[key]
      expect(a.label.length).toBeGreaterThan(0)
      expect(a.range).toBeGreaterThan(0)
      expect(Number.isFinite(a.x)).toBe(true)
      expect(Number.isFinite(a.z)).toBe(true)
    }
    const b = stationBearing(STATION_NAV.holotable.x, STATION_NAV.holotable.z, 1, 0)
    expect(Number.isFinite(b.distance)).toBe(true)
    expect(b.distance).toBeLessThan(20)
  })
})