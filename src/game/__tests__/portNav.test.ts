import { describe, expect, it } from 'vitest'
import { PORT_NAV } from '../portNav'
import {
  PORT_DOOR_LOCAL,
  PORT_DOOR_RANGE,
  PORT_LAUNCH_PAD_LOCAL,
  PORT_SPAWN,
} from '../../three/earthPortLayout'

describe('portNav · 港区导航锚跨层同步契约', () => {
  it('电梯（气闸回轨道）坐标与触发半径与 three/earthPortLayout 完全一致', () => {
    expect(PORT_NAV.elevator.x).toBe(PORT_DOOR_LOCAL[0])
    expect(PORT_NAV.elevator.z).toBe(PORT_DOOR_LOCAL[2])
    expect(PORT_NAV.elevator.range).toBe(PORT_DOOR_RANGE)
    expect(PORT_NAV.elevator.range).toBeGreaterThan(0)
    expect(PORT_NAV.elevator.label.length).toBeGreaterThan(0)
  })

  it('南侧发射工位坐标与 three/earthPortLayout 完全一致', () => {
    expect(PORT_NAV.launchPad.x).toBe(PORT_LAUNCH_PAD_LOCAL[0])
    expect(PORT_NAV.launchPad.z).toBe(PORT_LAUNCH_PAD_LOCAL[1])
    expect(PORT_NAV.launchPad.range).toBe(10)
    expect(PORT_NAV.launchPad.label).toBe('发射工位')
  })

  it('出生原点不直接落在电梯交互圈内（避免出生即弹回轨道提示）', () => {
    const dSpawnToElevator = Math.hypot(
      PORT_NAV.elevator.x - PORT_SPAWN[0],
      PORT_NAV.elevator.z - PORT_SPAWN[2],
    )
    expect(dSpawnToElevator).toBeGreaterThan(PORT_NAV.elevator.range)
    expect(PORT_NAV.launchPad.range).toBeGreaterThan(PORT_NAV.elevator.range)
  })
})
