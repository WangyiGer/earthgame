import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  createSaveRepository,
  setSaveRepositoryForTests,
  type KeyValueStorage,
  type SavePayload,
} from '../../persistence'
import { decodeSave } from '../../persistence/migrations'
import { saveKeyForSlot } from '../../persistence/schema'
import { BUILDING_MAP } from '../../game/constants'
import { tick } from '../../game/engine'
import { canChooseMorale, dustEff, moraleMult, supplyLevel } from '../../game/pressure'
import { freshInitial, loadInitialChecked } from '../initial'
import { createSaveSlice } from '../slices/saveSlice'
import type { GetState, SetState, StoreState } from '../slices/contracts'

/**
 * 阶段 CX：Store 读档防毁档（空槽/坏档/离线异常绝不回退 fresh 新档覆盖原档）、
 * lastImpactCycle 落盘闭环、跨会话压力/月尘/士气/抉择冷却/电台零残留。
 * 每个 harness 独立闭包与独立内存 KV 存储。
 */

function seedStore(overrides: Partial<StoreState> = {}): StoreState {
  return {
    ...freshInitial(),
    offlineReport: null,
    view: 'game',
    cinematic: null,
    systemOpen: false,
    settingsOpen: false,
    elevatorRide: false,
    moonFlight: false,
    playerMode: false,
    doors: {},
    holoPanelOpen: false,
    travel: null,
    gameState: 'FPS_ACTIVE',
    buildGhost: null,
    activeSlot: 0,
    inputOwner: 'player',
    cameraMode: 'ORBIT',
    ...overrides,
  } as StoreState
}

function harness(initial: Partial<StoreState> = {}) {
  const map = new Map<string, string>()
  const storage: KeyValueStorage = {
    getItem: (k) => (map.has(k) ? (map.get(k) as string) : null),
    setItem: (k, v) => {
      map.set(k, v)
    },
    removeItem: (k) => {
      map.delete(k)
    },
  }
  const repo = createSaveRepository(storage)
  setSaveRepositoryForTests(repo)
  let state = seedStore(initial)
  const set: SetState = (partial) => {
    const p = typeof partial === 'function' ? partial(state) : partial
    state = { ...state, ...p }
  }
  const get: GetState = () => state
  const actions = createSaveSlice(set, get)
  return {
    actions,
    repo,
    map,
    get: () => state,
    setState: (p: Partial<StoreState>) => {
      state = { ...state, ...p }
    },
  }
}

describe('阶段 CX · 读档防毁档与压力系统跨会话纯净性（Store 层）', () => {
  beforeEach(() => {
    vi.stubGlobal('window', {})
  })
  afterEach(() => {
    setSaveRepositoryForTests(null)
    vi.unstubAllGlobals()
  })

  it('continueGame 对空槽返回 false：绝不开 day=1 新局、绝不删本槽停转检查点、绝不写主档', async () => {
    const h = harness({ started: false, activeSlot: 2, day: 30 })
    const base = freshInitial()
    // 槽 2 只有 CH.5 prestop（无主档）：旧逻辑 continueGame(2) 读到 fresh(chapter=1<5) 会 clearPrestop(2) 删掉宝贵检查点！
    const env = await h.repo.write(0, { ...base, day: 44, chapter: 5 }, { savedAt: Date.now() })
    // 把 prestop 写到槽 2 自己的键上：直接用 repo.writePrestop 会写 main? 不会，writePrestop(slot, envelope) 只写 prestop 键。
    // 构造一个槽位归属为 2 的信封，避免 readPrestopOwner 归属歧义
    const env2 = { ...env!, slot: 2 }
    await h.repo.writePrestop(2, env2)
    expect(await h.repo.hasPrestop(2)).toBe(true)

    const ok = await h.actions.continueGame(2)
    expect(ok).toBe(false)
    expect(h.get().started).toBe(false)
    expect(h.get().day).toBe(30)
    expect(await h.repo.hasPrestop(2)).toBe(true) // 核心：prestop 未被误删！
    expect(h.map.get(saveKeyForSlot(2))).toBeUndefined() // 未写入任何主档
  })

  it('continueGame 对损坏 JSON / 未来 schemaVersion 主档返回 false，保持标题屏且原字节不被覆盖', async () => {
    for (const raw of [
      '{broken json<<<',
      JSON.stringify({ schemaVersion: 999, payload: { facilities: [], resources: { he3: 10 } } }),
    ]) {
      const h = harness({ started: false, activeSlot: 1 })
      h.map.set(saveKeyForSlot(1), raw)
      const ok = await h.actions.continueGame(1)
      expect(ok).toBe(false)
      expect(h.get().started).toBe(false)
      expect(h.map.get(saveKeyForSlot(1))).toBe(raw) // 磁盘原档不被 fresh 新档覆盖
    }
  })

  it('continueGame 对真实存在且完好的存档正常返回 true 并开局（正向对照）', async () => {
    const h = harness({ started: false, activeSlot: 1 })
    await h.repo.write(1, { ...freshInitial(), day: 23, chapter: 2 }, { savedAt: Date.now() })
    const ok = await h.actions.continueGame(1)
    expect(ok).toBe(true)
    expect(h.get().started).toBe(true)
    expect(h.get().activeSlot).toBe(1)
    expect(h.get().day).toBe(23)
  })

  it('loadInitialChecked 对 decoded=null 明确报告 loaded=false，不回退伪装成成功新档', async () => {
    const r = await loadInitialChecked(2, { decoded: null })
    expect(r.loaded).toBe(false)
    expect(r.state.day).toBe(1)
  })

  it('loadSlot 读入「离线 2h 且 shipments 含 null」的被污染存档：不触发回退 fresh(day=1) 毁档，而是清洗后恢复真实进度', async () => {
    const h = harness({ started: true, activeSlot: 0, day: 20 })
    const savedAt = Date.now() - 2 * 3600 * 1000 // 2 小时前 → 触发离线模拟
    const dirtyPayload = {
      ...freshInitial(),
      day: 66,
      chapter: 3,
      shipments: [null, { id: 'ok-ship', amount: 4, departDay: 64, arriveDay: 67 }],
    } as unknown as SavePayload
    // 直接写入底层存储（模拟磁盘里的 JSON 被旧版本或手工混入 null shipment），绕过 write 编码或走 write 均可（write 不清洗）
    await h.repo.write(1, dirtyPayload, { savedAt, mode: 'campaign' })

    const ok = await h.actions.loadSlot(1)
    expect(ok).toBe(true)
    const s = h.get()
    expect(s.started).toBe(true)
    expect(s.activeSlot).toBe(1)
    // 修复前：离线 tickShipping 读 null.arriveDay 抛 TypeError → loadInitial catch 回退 fresh(day=1) → 这里 day=1！
    expect(s.day).toBeGreaterThan(66)
    expect(s.chapter).toBe(3)
    expect(s.shipments.every((sh) => sh && typeof sh.amount === 'number')).toBe(true)
  })

  it('save 落盘包含 lastImpactCycle 并在 continueGame 读回，同周期微陨石绝不因读档重复轰炸设施', async () => {
    const h = harness({ started: true, activeSlot: 1, day: 25.5 })
    // 只放一座已完工月面工业/采矿设施，若触发微陨石 100% 命中它
    const minerDef = Object.values(BUILDING_MAP).find(
      (d) => d.planet === 'luna' && (d.category === 'industry' || d.category === 'mining'),
    )!
    const facilities = [
      { uid: 'f-miner', defId: minerDef.id, planet: 'luna' as const, gx: 0, gy: 0, level: 1 as const, phase: minerDef.phases ?? 1, active: true },
    ]
    h.setState({ facilities, day: 25.5, lastImpactCycle: 0, mode: 'campaign' })
    expect(await h.actions.save(1)).toBe(true)
    const savedRaw = h.map.get(saveKeyForSlot(1))!
    expect(decodeSave(savedRaw, 1)?.payload.lastImpactCycle).toBe(0) // 落盘有该字段

    h.setState({ started: false })
    await h.actions.continueGame(1)
    expect(h.get().lastImpactCycle).toBe(0) // 读回后有该字段（未修复时 undefined → 同周期重复打击）
    const beforeDay = h.get().day
    expect(Math.floor(beforeDay / 28)).toBe(0) // 确保仍在 cycle=0 且 %28 >= 25
    expect(beforeDay % 28).toBeGreaterThanOrEqual(25)
    const after = tick(h.get(), 0.1).state
    expect(after.facilities.find((f) => f.uid === 'f-miner')!.damaged).not.toBe(true)

    // 对照证明：若 lastImpactCycle 丢失（旧档真实表现），同周期 tick 确实会再砸一次
    const unguarded = { ...h.get(), lastImpactCycle: undefined }
    expect(tick(unguarded, 0.1).state.facilities.find((f) => f.uid === 'f-miner')!.damaged).toBe(true)
  })

  it('跨会话浅合并防护（开新局 startNewGame）：上一局断供停摆/高月尘/低士气/抉择冷却/微陨石周期/电台台词全部归零', () => {
    const h = harness({
      started: true,
      dust: 0.85,
      stress: { luna: 5, earth: 4 },
      morale: 12,
      moraleChoice: 'sacrifice',
      moraleChoiceDay: 40,
      lastImpactCycle: 3,
      radio: { speaker: '旧指挥', role: 'cmd', text: '上一局的台词' },
    })
    // 前置证明旧状态确实是「非中性」的（supplyLevel=0 停摆，moraleMult<1）
    expect(supplyLevel(h.get(), 'luna')).toBe(0)
    expect(moraleMult(h.get())).toBeLessThan(1)

    h.actions.startNewGame('campaign', 2)
    const s = h.get()
    expect(s.day).toBe(1)
    expect(s.dust ?? 0).toBe(0)
    expect(dustEff(s)).toBe(1)
    expect(supplyLevel(s, 'luna')).toBe(1) // 不继承上局 stress.luna=5 停摆！
    expect(supplyLevel(s, 'earth')).toBe(1)
    expect(moraleMult(s)).toBe(1) // 满士气基线
    expect(s.moraleChoice ?? null).toBeNull()
    expect(canChooseMorale(s)).toBe(true) // 不继承上局 moraleChoiceDay=40 导致的 67 天冷却！
    expect(s.lastImpactCycle).toBeUndefined() // 新局 cycle=1 第 25 天微陨石不被旧 lastImpactCycle=3 吞掉
    expect(s.radio ?? null).toBeNull()
  })

  it('跨会话浅合并防护（读无压力字段的老档 continueGame）：老档用中性健康基线覆盖当前内存残留，而非继承旧局数值', async () => {
    const h = harness({
      started: false,
      dust: 0.9,
      stress: { luna: 8, earth: 0 },
      morale: 5,
      moraleChoiceDay: 99,
      lastImpactCycle: 9,
    })
    // 构造「压力系统上线前」的老档 payload：显式不含这些可选键
    const legacyPayload = {
      ...freshInitial(),
      day: 12,
    } as Partial<Record<string, unknown>> & SavePayload
    delete legacyPayload.dust
    delete legacyPayload.stress
    delete legacyPayload.morale
    delete legacyPayload.moraleChoice
    delete legacyPayload.moraleChoiceDay
    delete legacyPayload.lastImpactCycle
    await h.repo.write(1, legacyPayload, { savedAt: Date.now() })

    const ok = await h.actions.continueGame(1)
    expect(ok).toBe(true)
    const s = h.get()
    expect(s.day).toBe(12)
    expect(s.dust ?? 0).toBe(0)
    expect(supplyLevel(s, 'luna')).toBe(1) // 老档不能被当前内存残留的 stress.luna=8 卡死产能
    expect(moraleMult(s)).toBe(1)
    expect(canChooseMorale(s)).toBe(true)
    expect(s.lastImpactCycle).toBeUndefined()
  })

  it('reset 同样清理内存中的压力/月尘/士气/冷却/微陨石周期残留', () => {
    const h = harness({
      started: true,
      activeSlot: 1,
      dust: 0.7,
      stress: { luna: 6, earth: 6 },
      morale: 20,
      moraleChoiceDay: 30,
      lastImpactCycle: 2,
    })
    h.actions.reset(1)
    const s = h.get()
    expect(s.dust ?? 0).toBe(0)
    expect(supplyLevel(s, 'luna')).toBe(1)
    expect(moraleMult(s)).toBe(1)
    expect(canChooseMorale(s)).toBe(true)
    expect(s.lastImpactCycle).toBeUndefined()
  })
})
