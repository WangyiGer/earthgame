import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createSaveRepository, setSaveRepositoryForTests, type KeyValueStorage, type SavePayload } from '../../persistence'
import { decodeSave, encodeEnvelope } from '../../persistence/migrations'
import { prestopKeyForSlot, prestopSlotKeyForSlot, prevSaveKeyForSlot, saveKeyForSlot } from '../../persistence/schema'
import { buildState, freshInitial } from '../initial'
import { createSaveSlice } from '../slices/saveSlice'
import type { GetState, SetState, StoreState } from '../slices/contracts'

/**
 * 阶段 CY：Store 层防毁档（prestop 恢复失败/迟到作废绝不污染磁盘主档、成功恢复即时落盘防二次离线暗推、
 * 损坏 prestop 自动覆盖自愈）与写队列时序（.prev 备份/reset 删除纳入 enqueueWrite 串行链，消除慢 IO 乱序）。
 */

function basePayload(over: Partial<SavePayload> = {}): SavePayload {
  const base = buildState('campaign', true)
  return {
    resources: { ...base.resources, ...over.resources },
    capacities: { ...base.capacities, ...over.capacities },
    facilities: base.facilities.length ? base.facilities : [],
    day: 40,
    phases: { ...base.phases },
    uidSeq: base.uidSeq,
    planet: base.planet,
    chapter: 5,
    thrust: 0,
    escort: 0,
    eventsEnabled: true,
    buildDefId: null,
    selectedUid: null,
    log: [],
    stats: { ...base.stats },
    mode: 'campaign',
    missions: { ...base.missions, done: [...base.missions.done] },
    milestones: { ...base.milestones },
    activeEvents: [],
    eventWarnings: [],
    nextEventDay: 99,
    shipments: [],
    shipBuffer: 0,
    earthSpin: 1,
    starSystem: base.starSystem,
    fxQuality: 'high',
    techTree: { unlockedTechs: [], points: 0 },
    rocketCargo: null,
    arrivalSettled: true,
    buildQueue: [],
    buildSeq: 1,
    ...over,
  } as unknown as SavePayload
}

interface ControlledStorage extends KeyValueStorage {
  map: Map<string, string>
  delayNextGet: (key: string, ms: number) => void
  setWriteDelay: (key: string, ms: number) => void
}

function makeControlledStorage(): ControlledStorage {
  const map = new Map<string, string>()
  const getDelays = new Map<string, number>()
  const writeDelays = new Map<string, number>()
  return {
    map,
    delayNextGet: (key, ms) => {
      getDelays.set(key, ms)
    },
    setWriteDelay: (key, ms) => {
      writeDelays.set(key, ms)
    },
    getItem: (key) => {
      const ms = getDelays.get(key) ?? 0
      getDelays.delete(key)
      return new Promise<string | null>((resolve) => {
        // 与真实慢磁盘一致：在读取完成的时刻取存储中的值（若期间已被新写入覆盖，读到的是覆盖后的值）
        setTimeout(() => resolve(map.has(key) ? (map.get(key) as string) : null), ms)
      })
    },
    setItem: (key, value) => {
      const ms = writeDelays.get(key) ?? 0
      return new Promise<void>((resolve) => {
        setTimeout(() => {
          map.set(key, value)
          resolve()
        }, ms)
      })
    },
    removeItem: (key) => {
      return new Promise<void>((resolve) => {
        setTimeout(() => {
          map.delete(key)
          resolve()
        }, 0)
      })
    },
  }
}

function harness(initial: Partial<StoreState> = {}, storage?: KeyValueStorage) {
  const repo = createSaveRepository(storage as KeyValueStorage)
  setSaveRepositoryForTests(repo)
  let state = { ...freshInitial(), started: true, ...initial } as StoreState
  const set: SetState = (partial) => {
    const p = typeof partial === 'function' ? partial(state) : partial
    state = { ...state, ...p }
  }
  const get: GetState = () => state
  const actions = createSaveSlice(set, get)
  return {
    actions,
    repo,
    get: () => state,
    setState: (p: Partial<StoreState>) => {
      state = { ...state, ...p }
    },
  }
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

describe('阶段 CY · retryPreStop 防毁档闭环、检查点自愈与写队列时序', () => {
  beforeEach(() => {
    vi.stubGlobal('window', {})
  })
  afterEach(() => {
    setSaveRepositoryForTests(null)
    vi.unstubAllGlobals()
  })

  it('CY-2a：prestop 可解码但有效设施为空导致恢复失败时，磁盘原健康主档绝不被 prestop 覆写', async () => {
    const cs = makeControlledStorage()
    const h = harness({ started: true, activeSlot: 1, day: 59, chapter: 6 }, cs)
    await h.repo.write(1, basePayload({ day: 50, chapter: 5 }), { savedAt: Date.now() - 5000 })
    // prestop 只有野 defId 设施：能通过 decodeSave 的 Array.isArray 检查，但 restoreGameState 过滤 BUILDING_MAP 后为空
    const ghostPayload = basePayload({
      day: 44,
      chapter: 5,
      facilities: [
        { uid: 'ghost-cy-1', defId: 'ghost_cy_nonexistent_building', planet: 'luna', gx: 0, gy: 0, level: 1, phase: 1, active: true },
      ] as unknown as SavePayload['facilities'],
    })
    await h.repo.writePrestop(1, encodeEnvelope(ghostPayload, { slot: 1, savedAt: Date.now() - 600_000 }))

    const ok = await h.actions.retryPreStop(1)
    expect(ok).toBe(false)
    await sleep(20)
    // 核心防毁档断言：失败的恢复尝试绝不能把磁盘上的 day=50 好主档覆盖成 day=44 的坏检查点！
    const mainAfter = await h.repo.read(1)
    expect(mainAfter).not.toBeNull()
    expect(mainAfter!.payload.day).toBe(50)
  })

  it('CY-2b：retryPreStop 在恢复途中玩家返回标题导致代际失效时，迟到恢复作废且绝不污染磁盘主档', async () => {
    const cs = makeControlledStorage()
    const h = harness({ started: true, activeSlot: 1, day: 59, chapter: 6 }, cs)
    await h.repo.write(1, basePayload({ day: 50, chapter: 5 }), { savedAt: Date.now() - 5000 })
    await h.repo.writePrestop(1, encodeEnvelope(basePayload({ day: 41, chapter: 5 }), { slot: 1, savedAt: Date.now() - 60_000 }))
    expect(decodeSave(cs.map.get(saveKeyForSlot(1))!, 1)!.payload.day).toBe(50)

    // 与 sessionCv 同款的确定性注入：restorePrestop 完成、交还 retryPreStop 校验前，玩家点击「返回标题」递增 loadGeneration
    const baseRepo = h.repo
    setSaveRepositoryForTests({
      ...baseRepo,
      restorePrestop: async (slot?: number, opts?: { writeBack?: boolean }) => {
        const r = await baseRepo.restorePrestop(slot, opts)
        if (r) h.actions.backToTitle()
        return r
      },
    })

    const ok = await h.actions.retryPreStop(1)
    expect(ok).toBe(false)
    expect(h.get().started).toBe(false) // 保持返回标题状态，不被迟到恢复拉回局内
    await sleep(20)
    // 核心防毁档断言：被取消/作废的恢复绝不能把磁盘上原 day=50 主档改写成 prestop 的 day=41
    expect(decodeSave(cs.map.get(saveKeyForSlot(1)) ?? '', 1)?.payload.day).toBe(50)
  })

  it('CY-2c：retryPreStop 成功后立即干净落盘主档（刷新 savedAt），立即回标题再「继续存档」绝不暗推数百天', async () => {
    const cs = makeControlledStorage()
    const h = harness(
      { started: true, activeSlot: 1, day: 59, chapter: 6, milestones: { ...freshInitial().milestones, badEnding: true } },
      cs,
    )
    await h.repo.write(1, basePayload({ day: 59, chapter: 6 }), { savedAt: Date.now() - 1000 })
    // prestop 快照 savedAt 是 2 小时前（真实场景：CH.5 锚定后玩了 2 小时现实时间才触停转）
    const staleSavedAt = Date.now() - 2 * 3600 * 1000
    await h.repo.writePrestop(1, encodeEnvelope(basePayload({ day: 41, chapter: 5 }), { slot: 1, savedAt: staleSavedAt }))

    expect(await h.actions.retryPreStop(1)).toBe(true)
    expect(h.get().day).toBe(41)
    expect(h.get().milestones.badEnding).toBeFalsy()

    // 成功恢复后无需等 5 秒自动存档，磁盘主档就已经是恢复后的健康档（day=41、非坏结局、savedAt 为刚刚）
    const diskRawNow = await h.repo.readRaw(1)
    const diskDecoded = decodeSave(diskRawNow ?? '', 1)
    expect(diskDecoded).not.toBeNull()
    expect(diskDecoded!.payload.day).toBe(41)
    expect(diskDecoded!.savedAt).not.toBeNull()
    expect(Math.abs(Date.now() - (diskDecoded!.savedAt as number))).toBeLessThan(10_000)

    // 玩家立刻返回标题（不调手动 save）再点「继续存档」：不得因 prestop 2 小时前的旧 savedAt 触发离线暗推！
    h.setState({ started: false, offlineReport: null, speed: 0 })
    await h.actions.continueGame(1)
    expect(h.get().started).toBe(true)
    expect(h.get().day).toBeGreaterThan(40)
    expect(h.get().day).toBeLessThan(43) // 旧代码会离线暗推到 day≈446
    expect(h.get().offlineReport ?? null).toBeNull()
  })

  it('CY-3-store：本槽 prestop 键损坏时 CH.5 正常 save 自动覆盖自愈生成可恢复的新检查点', async () => {
    const cs = makeControlledStorage()
    const h = harness({ started: true, activeSlot: 1, chapter: 5, day: 50, mode: 'campaign' }, cs)
    // 直接污染底层 prestop 键（模拟历史写入截断残留）
    cs.map.set(prestopKeyForSlot(1), '{corrupt-prestop-for-self-heal')
    cs.map.set(prestopSlotKeyForSlot(1), '1')

    expect(await h.repo.hasPrestop(1)).toBe(false) // 损坏检查点不应被算作「已有可用检查点」
    expect(await h.actions.save(1)).toBe(true) // CH.5 无健康检查点 → save 自动锚定覆盖损坏键

    expect(await h.repo.hasPrestop(1)).toBe(true)
    const peek = await h.repo.restorePrestop(1, { writeBack: false })
    expect(peek).not.toBeNull()
    const decoded = decodeSave(peek!.raw, 1)
    expect(decoded?.payload.day).toBe(50)
    expect(decoded?.payload.chapter).toBe(5)
  })

  it('CY-4a：慢读 IO 下 startNewGame 的 .prev 备份不被紧随的新局自动存档抢跑，.prev 精确备份原档 day=80', async () => {
    const cs = makeControlledStorage()
    const h = harness({ started: true, activeSlot: 1, day: 80, chapter: 5 }, cs)
    await h.repo.write(1, basePayload({ day: 80, chapter: 5 }), { savedAt: Date.now() - 10_000 })

    // 模拟原档读取慢（60ms 后磁盘读取才完成）；新局写入快（2ms）
    cs.delayNextGet(saveKeyForSlot(1), 60)
    cs.setWriteDelay(saveKeyForSlot(1), 2)

    h.actions.startNewGame('campaign', 1) // 同步进入新局 day=1（保持既有同步契约）
    expect(h.get().day).toBe(1)
    // 紧随的自动存档 / 手动存档写入新局状态
    expect(await h.actions.save(1)).toBe(true)
    await sleep(140) // 等慢读取与所有排队写全部完成

    const prevRaw = cs.map.get(prevSaveKeyForSlot(1))
    expect(prevRaw).toBeTruthy()
    const prevDecoded = decodeSave(prevRaw!, 1)
    expect(prevDecoded).not.toBeNull()
    expect(prevDecoded!.payload.day).toBe(80) // 原档撤销点完好！旧代码这里备份到的是新局 day=1

    // 新局存档本身也应正常落盘成功（备份队列化没有卡死后续自动存档）
    const mainDecoded = decodeSave(cs.map.get(saveKeyForSlot(1)) ?? '', 1)
    expect(mainDecoded?.payload.day).toBe(1)
  })

  it('CY-4b：已进入慢写的 save 在 reset 删除之后不得把旧档复活写回磁盘', async () => {
    const cs = makeControlledStorage()
    const h = harness({ started: true, activeSlot: 1, day: 70, chapter: 5 }, cs)
    expect(await h.actions.save(1)).toBe(true)
    expect(cs.map.get(saveKeyForSlot(1))).toBeTruthy()

    // 后续主档写入延迟 50ms；先发起 save，让它进入 job 并卡在慢 setItem 中后再 reset
    cs.setWriteDelay(saveKeyForSlot(1), 50)
    h.setState({ day: 71 })
    const pSave = h.actions.save(1)
    await sleep(15) // job 已通过 started 检查并卡在 50ms 慢写入中
    h.actions.reset(1) // 删除本槽主档（同步把内存置为非开局状态）

    await pSave
    await sleep(120) // 等全部排队写入/删除完成

    expect(cs.map.get(saveKeyForSlot(1)) ?? null).toBeNull() // 磁盘保持已删除，未被迟到慢写复活！
  })

  it('CY-契约：同步 localStorage 型存储下 startNewGame 备份原档、reset 清档语义保持不变', async () => {
    const map = new Map<string, string>()
    const syncStorage: KeyValueStorage = {
      getItem: (k) => map.get(k) ?? null,
      setItem: (k, v) => {
        map.set(k, v)
      },
      removeItem: (k) => {
        map.delete(k)
      },
    }
    const h = harness({ started: true, activeSlot: 2, day: 64, chapter: 5 }, syncStorage)
    await h.repo.write(2, basePayload({ day: 64, chapter: 5 }), { savedAt: 12345 })
    h.actions.startNewGame('campaign', 2)
    expect(h.get().day).toBe(1)
    expect(await h.actions.save(2)).toBe(true)
    await sleep(20)
    expect(decodeSave(map.get(prevSaveKeyForSlot(2)) ?? '', 2)?.payload.day).toBe(64)

    h.actions.reset(2)
    await sleep(20)
    expect(map.get(saveKeyForSlot(2)) ?? null).toBeNull()
  })
})
