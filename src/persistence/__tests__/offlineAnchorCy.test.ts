import { describe, expect, it } from 'vitest'
import { createSaveRepository } from '../repository'
import type { KeyValueStorage } from '../storage'
import { decodeSave, encodeEnvelope } from '../migrations'
import { restoreGameState } from '../restore'
import { prestopKeyForSlot, saveKeyForSlot, STORAGE_KEYS, SAVE_SCHEMA_VERSION } from '../schema'
import type { SaveEnvelope } from '../schema'
import { simulateOffline } from '../../game/offline'
import { tick } from '../../game/engine'
import type { ActiveEvent, EventWarning, GameState } from '../../game/types'
import { mkState, fac } from '../../game/__tests__/helpers'

/**
 * 阶段 CY：离线灾变时间锚点平移 + 检查点可用性门禁 + 信封 savedAt/元数据有限性收敛（纯逻辑与仓库层）。
 * 分层契约：
 * - simulateOffline 保持 CW 机械契约（原样还原离线前事件数组，不改模拟器本体）；
 * - restoreGameState 在把「离线后的新世界时间轴」交还正式态前，负责把事件时间锚点平移到新 day 基准上。
 */

function envelopeOf(state: GameState, savedAt: number, slot = 0): SaveEnvelope {
  return {
    version: SAVE_SCHEMA_VERSION,
    schemaVersion: SAVE_SCHEMA_VERSION,
    savedAt,
    slot,
    mode: state.mode,
    payload: { ...state, savedAt },
  } as unknown as SaveEnvelope
}

function repoWith(seed: Record<string, string> = {}) {
  const map = new Map<string, string>(Object.entries(seed))
  const storage: KeyValueStorage = {
    getItem: (k) => (map.has(k) ? (map.get(k) as string) : null),
    setItem: (k, v) => {
      map.set(k, v)
    },
    removeItem: (k) => {
      map.delete(k)
    },
  }
  return { storage, map, repo: createSaveRepository(storage) }
}

describe('阶段 CY · 离线灾变时间锚点与信封/检查点元数据加固', () => {
  it('CY-1a：离线推进数百游戏天后，eventWarnings 的剩余预警天数保持不变，恢复后首帧绝不瞬间原地引爆', () => {
    const now = 1_700_000_000_000
    const day0 = 20
    const atDay0 = 22 // 离线前还剩 2 游戏天预警准备期
    const s = mkState({
      day: day0,
      chapter: 4,
      started: true,
      speed: 1,
      eventsEnabled: true,
      nextEventDay: 40,
      eventWarnings: [{ id: 'solar', atDay: atDay0 }] as EventWarning[],
      facilities: [fac('luna_solar'), fac('luna_solar', 'luna', { gx: 2 }), fac('luna_battery')],
    })
    const savedAt = now - 2 * 3600 * 1000 // 离线 2 小时（触发满额 405 游戏天推进）
    const decoded = decodeSave(JSON.stringify(envelopeOf(s, savedAt, 0)), 0)
    expect(decoded).not.toBeNull()

    const r = restoreGameState(decoded!, mkState(), now)
    expect(r.offlineReport).not.toBeNull()
    expect(r.state.day).toBeGreaterThan(day0 + 100) // 确认 day 已被离线大幅推进

    // 核心：相对当前 day 的剩余预警天数仍精确保持 2 游戏天
    expect(r.state.eventWarnings).toHaveLength(1)
    expect(r.state.eventWarnings[0].atDay - r.state.day).toBeCloseTo(atDay0 - day0, 6)

    // 实战验证：玩家关闭离线报告恢复 speed=1 后跑一小步 tick，预警不得提前引爆（不新建 activeEvents、不打 damaged）
    const live0: GameState = {
      ...r.state,
      started: true,
      speed: 1,
      offlineReport: null,
      facilities: r.state.facilities.map((f) => ({ ...f, damaged: false })),
      activeEvents: [],
      eventWarnings: r.state.eventWarnings.map((w) => ({ ...w })),
    }
    let live = tick(live0, 0.25).state
    expect(live.eventWarnings).toHaveLength(1)
    expect(live.activeEvents).toHaveLength(0)
    expect(live.facilities.every((f) => !f.damaged)).toBe(true)

    // 再推进跨过剩余预警期后，预警应当正常到期触发（被移出 eventWarnings）
    for (let i = 0; i < 6; i++) live = tick(live, 0.4).state
    expect(live.eventWarnings).toHaveLength(0)
  })

  it('CY-1b：离线后 activeEvents 的剩余持续时长/已存续时长与 nextEventDay 安全间隔同步平移，不提前平息或连抽', () => {
    const now = 1_700_000_000_000
    const s = mkState({
      day: 20,
      chapter: 3,
      started: true,
      eventsEnabled: true,
      activeEvents: [{ id: 'solar_storm', startDay: 17, endDay: 25 }] as ActiveEvent[],
      eventWarnings: [],
      nextEventDay: 34, // 离线前距离下一次抽取还有 14 游戏天安全期
      facilities: [fac('luna_solar'), fac('luna_battery')],
    })
    const savedAt = now - 3600 * 1000 // 离线 1 小时
    const decoded = decodeSave(JSON.stringify(envelopeOf(s, savedAt, 1)), 1)
    expect(decoded).not.toBeNull()

    const r = restoreGameState(decoded!, mkState(), now)
    expect(r.offlineReport).not.toBeNull()
    expect(r.state.day).toBeGreaterThan(300)
    expect(r.state.activeEvents).toHaveLength(1)
    // 原：已存续 20-17=3 天，剩余持续 25-20=5 天；平移后相对新 day 完全不变
    expect(r.state.day - r.state.activeEvents[0].startDay).toBeCloseTo(3, 6)
    expect(r.state.activeEvents[0].endDay - r.state.day).toBeCloseTo(5, 6)
    expect(r.state.nextEventDay - r.state.day).toBeCloseTo(14, 6)

    // 跑一小步 tick：活动事件不得因旧 endDay 过期而瞬间平息
    const live0: GameState = {
      ...r.state,
      started: true,
      speed: 1,
      facilities: r.state.facilities.map((f) => ({ ...f })),
      activeEvents: r.state.activeEvents.map((ev) => ({ ...ev })),
    }
    const live = tick(live0, 0.25).state
    expect(live.activeEvents).toHaveLength(1)
  })

  it('CY-1c：未达离线阈值（away < 60s）时事件时间字段原样保留、day 不动', () => {
    const now = 1_700_000_000_000
    const s = mkState({
      day: 20,
      eventsEnabled: true,
      activeEvents: [{ id: 'micrometeor', startDay: 19, endDay: 20.2 }],
      eventWarnings: [{ id: 'meteor', atDay: 20.4 }],
      nextEventDay: 30,
      facilities: [fac('luna_solar')],
    })
    const direct = simulateOffline(s, 30, now)
    expect(direct.report).toBeNull()
    expect(direct.state).toBe(s)

    const decoded = decodeSave(JSON.stringify(envelopeOf(s, now - 30_000, 0)), 0)
    const r = restoreGameState(decoded!, mkState(), now)
    expect(r.offlineReport).toBeNull()
    expect(r.state.day).toBe(20)
    expect(r.state.activeEvents).toEqual(s.activeEvents)
    expect(r.state.eventWarnings).toEqual(s.eventWarnings)
    expect(r.state.nextEventDay).toBe(30)
  })

  it('CY-2-repo：restorePrestop(slot, { writeBack:false }) 只读不写主档；默认无参仍写回目标槽主档（兼容原契约）', async () => {
    const { repo } = repoWith()
    await repo.write(1, { ...mkState({ day: 60, chapter: 5 }), facilities: [fac('luna_solar')] }, { savedAt: 900 })
    const preEnv = (await repo.write(1, { ...mkState({ day: 41, chapter: 5 }), facilities: [fac('luna_solar')] }, { savedAt: 800 }))!
    await repo.writePrestop(1, preEnv)
    // 重新写回健康主档 day=60
    await repo.write(1, { ...mkState({ day: 60, chapter: 5 }), facilities: [fac('luna_solar')] }, { savedAt: 950 })

    const peek = await repo.restorePrestop(1, { writeBack: false })
    expect(peek).not.toBeNull()
    expect(peek!.slot).toBe(1)
    expect(decodeSave(peek!.raw, 1)!.payload.day).toBe(41)
    // 核心：writeBack:false 绝不触碰磁盘主档
    expect((await repo.read(1))!.payload.day).toBe(60)

    // 默认行为保持写回主档
    const committed = await repo.restorePrestop(1)
    expect(committed).toEqual({ slot: 1, raw: expect.any(String) })
    expect((await repo.read(1))!.payload.day).toBe(41)
  })

  it('CY-3-repo：损坏 prestop 的 hasPrestop 立即为 false（纯只读不写 .bak、不删键），有效 prestop 仍为 true', async () => {
    const { storage, repo } = repoWith()
    // 1) 槽位专属损坏 prestop
    storage.setItem(prestopKeyForSlot(2), '{broken-prestop-cy')
    storage.setItem(`${prestopKeyForSlot(2)}.slot` as string, '2') // 非归属元数据键不影响
    expect(await repo.hasPrestop(2)).toBe(false)
    expect(storage.getItem(prestopKeyForSlot(2))).toBe('{broken-prestop-cy') // 纯读不删键
    expect(storage.getItem(`${prestopKeyForSlot(2)}.bak`)).toBeNull() // 纯读不写隔离备份

    // 2) legacy 全局损坏 prestop（prestopSlot 元数据指向槽 1）
    storage.setItem(STORAGE_KEYS.prestop, 'not-json-at-all')
    storage.setItem(STORAGE_KEYS.prestopSlot, '1')
    expect(await repo.hasPrestop(1)).toBe(false)
    expect(await repo.hasPrestop()).toBe(false)
    expect(storage.getItem(STORAGE_KEYS.prestop)).toBe('not-json-at-all')

    // 3) 有效 prestop 正常返回 true
    const env = (await repo.write(1, { ...mkState({ day: 33 }), facilities: [fac('luna_solar')] }, { savedAt: 700 }))!
    await repo.writePrestop(1, env)
    expect(await repo.hasPrestop(1)).toBe(true)
  })

  it('CY-5a：decodeSave 把 savedAt 的 Infinity/0/负数/非数字收敛为合法 payload.savedAt 或 null，统一 0 与负数的无离线行为', () => {
    const base = { ...mkState({ day: 15 }), facilities: [fac('luna_solar')] }
    // envSavedAtJson 直接拼入原始 JSON 文本（如 '1e999' 文本由 JSON.parse 解析为 Infinity），忠实还原磁盘坏档字节
    const makeRaw = (envSavedAtJson: string, payloadExtra?: Record<string, unknown>) =>
      JSON.stringify({
        schemaVersion: SAVE_SCHEMA_VERSION,
        version: SAVE_SCHEMA_VERSION,
        slot: 0,
        mode: 'campaign',
        payload: { ...base, ...payloadExtra },
      }).replace('"payload":', `"savedAt":${envSavedAtJson},"payload":`)

    // 信封 savedAt 文本 1e999（JSON.parse 得 Infinity）→ 回退 payload 内合法的 savedAt=1700000000000
    const infEnv = decodeSave(makeRaw('1e999', { savedAt: 1_700_000_000_000 }), 0)
    expect(infEnv).not.toBeNull()
    expect(infEnv!.savedAt).toBe(1_700_000_000_000)

    // 负数 savedAt 且 payload 无合法 savedAt → null（旧代码返回 -5000，触发异常远古离线结算）
    const negEnv = decodeSave(makeRaw('-5000'), 0)
    expect(negEnv!.savedAt).toBeNull()

    // savedAt: 0 → 收敛为 null（与负数/缺失一致，不泄漏 0）
    const zeroEnv = decodeSave(makeRaw('0'), 0)
    expect(zeroEnv!.savedAt).toBeNull()

    // 字符串来源 → null
    expect(decodeSave(makeRaw('"1700000000000"'), 0)!.savedAt).toBeNull()

    // 正常正有限时间戳原样保留
    expect(decodeSave(makeRaw('1700000123456'), 0)!.savedAt).toBe(1_700_000_123_456)
  })

  it('CY-5b：encodeEnvelope 拒绝非有限/非正 savedAt，返回对象与 JSON 序列化结果严格一致（绝不把 Infinity 序列化成 null）', () => {
    const payload = { ...mkState({ day: 9 }), facilities: [fac('luna_solar')] }
    for (const bad of [Number.POSITIVE_INFINITY, Number.NaN, -100, 0]) {
      const env = encodeEnvelope(payload, { slot: 0, savedAt: bad })
      expect(Number.isFinite(env.savedAt)).toBe(true)
      expect(env.savedAt).toBeGreaterThan(0)
      const roundTrip = JSON.parse(JSON.stringify(env)) as SaveEnvelope
      expect(roundTrip.savedAt).toBe(env.savedAt)
    }
  })

  it('CY-5c/6a：readMeta 不泄漏 Infinity savedAt 或 Infinity/负数 day（防标题屏「刚刚」假时间与 T+Infinityd）', async () => {
    const payload = { ...mkState({ day: 15, chapter: 3 }), facilities: [fac('luna_solar')] }
    const goodEnv = encodeEnvelope(payload, { slot: 2, savedAt: 1_700_000_000_000 })
    // 手工篡改落盘 JSON 字符串中的数值为 1e999（JSON.parse 后为 Infinity，decodeSave 能过核心字段检查）
    const dirtyRaw = JSON.stringify(goodEnv)
      .replace(`"savedAt":${goodEnv.savedAt}`, '"savedAt":1e999')
      .replace(`"day":${payload.day}`, '"day":1e999')
    const { repo } = repoWith({ [saveKeyForSlot(2)]: dirtyRaw })

    const meta = await repo.readMeta(2)
    expect(meta.exists).toBe(true)
    expect(meta.savedAt).toBeUndefined() // 绝不能是 Infinity（否则 fmtAgo(Infinity) 显示「刚刚」）
    expect(Number.isFinite(meta.day)).toBe(true)
    expect(meta.day).toBeGreaterThanOrEqual(1)

    // 负数 day 与 NaN 等异常值同样收敛；正常浮点 day=33.5 不丢小数
    const negDayEnv = encodeEnvelope({ ...payload, day: -42 }, { slot: 2, savedAt: 1000 })
    const { repo: repo2 } = repoWith({ [saveKeyForSlot(2)]: JSON.stringify(negDayEnv) })
    const metaNeg = await repo2.readMeta(2)
    expect(metaNeg.day).toBeGreaterThanOrEqual(1)
    expect(Number.isFinite(metaNeg.day)).toBe(true)

    const fracEnv = encodeEnvelope({ ...payload, day: 33.5 }, { slot: 2, savedAt: 1000 })
    const { repo: repo3 } = repoWith({ [saveKeyForSlot(2)]: JSON.stringify(fracEnv) })
    expect((await repo3.readMeta(2)).day).toBe(33.5)
  })
})
