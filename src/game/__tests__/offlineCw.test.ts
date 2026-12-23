import { describe, expect, it } from 'vitest'
import { simulateOffline, OFFLINE_MAX_AWAY_SECONDS } from '../offline'
import { restoreGameState } from '../../persistence/restore'
import type { SaveEnvelope } from '../../persistence/schema'
import { SAVE_SCHEMA_VERSION } from '../../persistence/schema'
import { decodeSave } from '../../persistence/migrations'
import type { ActiveEvent, EventWarning } from '../types'
import { mkState, fac } from './helpers'

/**
 * 阶段 CW：离线结算事件纯净性与坏结局零推进守卫（纯逻辑层）。
 * 背景缺陷：simulateOffline 在离线循环开始时临时把 sim.eventsEnabled=false 并清空活动事件/预警，
 * 旧实现直接把 sim 返回给读档链路，导致任何离线 >60s 的战役档读档后 eventsEnabled 永久变 false 并落盘；
 * 同时对 badEnding 终局档也会照常推进数百游戏天并产出非空 report，叠加 z-70/z-120 遮挡吞掉 inputOwner。
 */
describe('阶段 CW · simulateOffline 纯净性与终局守卫', () => {
  it('离线 >60s 正常结算产出报告，但保留 eventsEnabled=true 及原 activeEvents / eventWarnings', () => {
    const activeEvents: ActiveEvent[] = [{ id: 'solar_storm', startDay: 12, endDay: 15, meta: { targetUid: 'fac-solar-1' } }]
    const eventWarnings: EventWarning[] = [{ id: 'meteor', atDay: 14.5, meta: { targetUid: 'fac-1' } }]
    const s = mkState({
      day: 12.5,
      chapter: 3,
      eventsEnabled: true,
      activeEvents,
      eventWarnings,
      facilities: [fac('luna_excavator'), fac('luna_solar'), fac('luna_battery')],
    })
    const r = simulateOffline(s, 3600)
    expect(r.report).not.toBeNull()
    expect(r.state.day).toBeGreaterThan(s.day) // 确认真正跑完了离线循环（不是提前 return 的侥幸通过）
    expect(r.state.eventsEnabled).toBe(true)
    expect(r.state.activeEvents).toEqual(activeEvents)
    expect(r.state.eventWarnings).toEqual(eventWarnings)
    // 返回新数组引用，后续事件 tick 原地修改不会串改调用方持有的旧 state 引用
    expect(r.state.activeEvents).not.toBe(s.activeEvents)
    expect(r.state.eventWarnings).not.toBe(s.eventWarnings)
    // 原输入对象不被离线模拟原地篡改
    expect(s.eventsEnabled).toBe(true)
    expect(s.activeEvents).toHaveLength(1)
  })

  it('沙盒档（eventsEnabled=false）离线后仍保持 false，不被误开启事件', () => {
    const s = mkState({ day: 5, eventsEnabled: false, activeEvents: [], eventWarnings: [], facilities: [fac('luna_solar')] })
    const r = simulateOffline(s, OFFLINE_MAX_AWAY_SECONDS + 600)
    expect(r.report).not.toBeNull()
    expect(r.state.eventsEnabled).toBe(false)
  })

  it('活动事件在离线模拟循环中不会被推进结束（离线只结算生产，结束时完整还原离线前事件态）', () => {
    const activeEvents: ActiveEvent[] = [{ id: 'micrometeor', startDay: 10, endDay: 10.2 }]
    const s = mkState({ day: 10.1, chapter: 2, eventsEnabled: true, activeEvents, facilities: [fac('luna_solar')] })
    const r = simulateOffline(s, 7200) // 离线 2 小时 = 216 游戏天，远超事件 endDay
    expect(r.report).not.toBeNull()
    expect(r.state.activeEvents).toEqual(activeEvents)
  })

  it('坏结局档 simulateOffline 直接短路返回原状态引用与 null 报告（天数/资源零变动）', () => {
    const s = mkState({
      day: 59,
      chapter: 6,
      eventsEnabled: true,
      milestones: { ...mkState().milestones, stoppedRotation: true, badEnding: true },
      resources: { ...mkState().resources, alloy: 321, he3: 123 },
      facilities: [fac('earth_engine'), fac('luna_solar')],
    })
    const before = JSON.stringify(s)
    const r = simulateOffline(s, 7200)
    expect(r.report).toBeNull()
    expect(r.state).toBe(s)
    expect(JSON.stringify(s)).toBe(before)
  })

  it('restoreGameState 端到端：正常档离线保留事件开关；坏结局档即使 payload 残留 offlineReport 也强制清零且不推进天数', () => {
    const now = 1_700_000_000_000
    const savedAt = now - 2 * 3600 * 1000 // 离线 2 小时
    const normalState = mkState({
      day: 20,
      chapter: 4,
      eventsEnabled: true,
      activeEvents: [{ id: 'solar_storm', startDay: 19, endDay: 23 }],
      facilities: [fac('luna_excavator'), fac('luna_solar')],
    })
    const normalEnv: SaveEnvelope = {
      version: SAVE_SCHEMA_VERSION,
      schemaVersion: SAVE_SCHEMA_VERSION,
      savedAt,
      slot: 0,
      payload: { ...normalState, savedAt },
    } as unknown as SaveEnvelope
    const normalDecoded = decodeSave(JSON.stringify(normalEnv), 0)
    expect(normalDecoded).not.toBeNull()
    const normalRestored = restoreGameState(normalDecoded!, mkState(), now)
    expect(normalRestored.offlineReport).not.toBeNull()
    expect(normalRestored.state.eventsEnabled).toBe(true)
    expect(normalRestored.state.activeEvents).toHaveLength(1)

    const badState = mkState({
      day: 59,
      chapter: 6,
      milestones: { ...mkState().milestones, stoppedRotation: true, badEnding: true },
    })
    const badEnv: SaveEnvelope = {
      ...normalEnv,
      payload: { ...badState, savedAt, offlineReport: { day: 10, gains: { alloy: 50 } } as never },
    }
    const badDecoded = decodeSave(JSON.stringify(badEnv), 0)
    expect(badDecoded).not.toBeNull()
    const badRestored = restoreGameState(badDecoded!, mkState(), now)
    expect(badRestored.offlineReport).toBeNull()
    expect(badRestored.state.offlineReport ?? null).toBeNull()
    expect(badRestored.state.day).toBe(59)
    expect(badRestored.state.milestones.badEnding).toBe(true)
  })
})
