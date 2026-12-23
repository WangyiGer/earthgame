import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createSaveRepository, setSaveRepositoryForTests, type KeyValueStorage } from '../../persistence'
import { encodeEnvelope } from '../../persistence/migrations'
import { prestopKeyForSlot, saveKeyForSlot } from '../../persistence/schema'
import { buildState, freshInitial } from '../initial'
import { createSaveSlice } from '../slices/saveSlice'
import type { GetState, SetState, StoreState } from '../slices/contracts'

/** 同步内存存储（与 Web localStorage 同步落盘特性一致），记录每次 setItem 的键名 */
function makeSyncStorage(onSet?: (key: string) => void) {
  const map = new Map<string, string>()
  const setItemKeys: string[] = []
  const storage: KeyValueStorage = {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      setItemKeys.push(k)
      onSet?.(k)
      map.set(k, v)
    },
    removeItem: (k) => {
      map.delete(k)
    },
  }
  return { map, storage, setItemKeys }
}

function harness(initial: Partial<StoreState> = {}, customStorage?: KeyValueStorage) {
  const sync = makeSyncStorage()
  const repo = createSaveRepository(customStorage ?? sync.storage)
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
    sync,
    get: () => state,
    setState: (p: Partial<StoreState>) => {
      state = { ...state, ...p }
    },
  }
}

describe('CT-A saveSlice 槽位级 prestop 生命周期与 save() 返回值 / 去重', () => {
  const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 0))

  beforeEach(() => {
    vi.stubGlobal('window', {})
  })
  afterEach(() => {
    setSaveRepositoryForTests(null)
    vi.unstubAllGlobals()
  })

  it('startNewGame 只清当前开局槽的 prestop，绝不清别的槽检查点，并保留 CS fxQuality 字段', async () => {
    const h = harness({ fxQuality: 'medium' })
    await h.repo.writePrestop(0, encodeEnvelope({ ...freshInitial(), chapter: 5, day: 41 }, { slot: 0, savedAt: 100 }))
    await h.repo.writePrestop(1, encodeEnvelope({ ...freshInitial(), chapter: 5, day: 50 }, { slot: 1, savedAt: 200 }))
    expect(await h.repo.hasPrestop(0)).toBe(true)
    expect(await h.repo.hasPrestop(1)).toBe(true)

    h.actions.startNewGame('campaign', 1)
    await flush()
    expect(await h.repo.hasPrestop(1)).toBe(false)
    expect(await h.repo.hasPrestop(0)).toBe(true)
    expect(h.get().activeSlot).toBe(1)
    expect(h.get().fxQuality).toBe('medium')

    // 反向：槽 1 也有 prestop 时，槽 0 开局只清槽 0
    await h.repo.writePrestop(1, encodeEnvelope({ ...freshInitial(), chapter: 5, day: 50 }, { slot: 1, savedAt: 201 }))
    h.actions.startNewGame('campaign', 0)
    await flush()
    expect(await h.repo.hasPrestop(0)).toBe(false)
    expect(await h.repo.hasPrestop(1)).toBe(true)
  })

  it('continueGame 读到 <5 章档只清本槽 prestop；读到 >=5 章档保留本槽 prestop', async () => {
    const h = harness({ started: false })
    await h.repo.writePrestop(0, {
      schemaVersion: 3,
      savedAt: 100,
      slot: 0,
      mode: 'campaign',
      payload: { ...freshInitial(), chapter: 5, day: 42 },
    })
    await h.repo.writePrestop(1, {
      schemaVersion: 3,
      savedAt: 200,
      slot: 1,
      mode: 'campaign',
      payload: { ...freshInitial(), chapter: 5, day: 48 },
    })
    await h.repo.write(1, { ...buildState('campaign', false), chapter: 3, day: 12 }, { savedAt: 300 })

    await h.actions.continueGame(1)
    expect(h.get().started).toBe(true)
    expect(h.get().chapter).toBe(3)
    expect(await h.repo.hasPrestop(1)).toBe(false)
    expect(await h.repo.hasPrestop(0)).toBe(true)

    // CH.5 读档不清检查点（另起 harness 因 continueGame 要求 started=false）
    const h2 = harness({ started: false })
    await h2.repo.writePrestop(2, {
      schemaVersion: 3,
      savedAt: 400,
      slot: 2,
      mode: 'campaign',
      payload: { ...freshInitial(), chapter: 5, day: 43 },
    })
    await h2.repo.write(2, { ...buildState('campaign', false), chapter: 5, day: 43 }, { savedAt: 400 })
    await h2.actions.continueGame(2)
    expect(h2.get().chapter).toBe(5)
    expect(await h2.repo.hasPrestop(2)).toBe(true)
  })

  it('槽 2 进 CH.5 即使槽 0 已有 prestop 仍锚定本槽检查点；retryPreStop 优先本槽、缺失回退 legacy', async () => {
    const h = harness({ activeSlot: 0, chapter: 5, day: 41, mode: 'campaign' })
    expect(await h.actions.save(0)).toBe(true)
    expect(await h.repo.hasPrestop(0)).toBe(true)
    expect(await h.repo.hasPrestop(2)).toBe(false)

    // 切到槽 2 并推进到 CH.5 day=55：本槽尚未锚定，必须写入本槽检查点
    h.setState({ activeSlot: 2, day: 55 })
    expect(await h.actions.save()).toBe(true)
    expect(await h.repo.hasPrestop(2)).toBe(true)

    // 槽 2 后续推进到坏结局后重试：应回到槽 2 day=55，而非槽 0 day=41
    h.setState({ day: 59, chapter: 6 })
    expect(await h.actions.retryPreStop()).toBe(true)
    expect(h.get().activeSlot).toBe(2)
    expect(h.get().chapter).toBe(5)
    expect(h.get().day).toBe(55)
    expect(h.get().milestones.badEnding).toBeFalsy()

    // 槽 1 无本槽检查点时回退 legacy / 槽 0 检查点，restored.slot 为实际恢复槽
    h.setState({ activeSlot: 1, started: true })
    expect(await h.actions.retryPreStop()).toBe(true)
    expect(h.get().activeSlot).toBe(0)
    expect(h.get().day).toBe(41)
  })

  it('remove(slot) 走 saveSlice.reset 时也只清本槽检查点', async () => {
    const h = harness({ activeSlot: 1 })
    await h.repo.writePrestop(0, {
      schemaVersion: 3,
      savedAt: 100,
      slot: 0,
      mode: 'campaign',
      payload: { ...freshInitial(), chapter: 5 },
    })
    await h.repo.writePrestop(1, {
      schemaVersion: 3,
      savedAt: 200,
      slot: 1,
      mode: 'campaign',
      payload: { ...freshInitial(), chapter: 5 },
    })
    h.actions.reset(1)
    await flush()
    expect(await h.repo.hasPrestop(1)).toBe(false)
    expect(await h.repo.hasPrestop(0)).toBe(true)
    expect(h.sync.map.get(prestopKeyForSlot(0))).toBeTruthy()
  })

  it('save() 返回 true/false 正确；ifChanged:true 未变不重复写底层存储，变化后再写；默认手动每次真写', async () => {
    const h = harness({ activeSlot: 0, day: 10, chapter: 2 })
    const saveKeyWrites = () => h.sync.setItemKeys.filter((k) => k === saveKeyForSlot(0)).length

    // 未传 opts 默认 ifChanged=false：同内容两次写两次
    expect(await h.actions.save(0)).toBe(true)
    expect(await h.actions.save(0)).toBe(true)
    expect(saveKeyWrites()).toBe(2)

    // ifChanged: true 内容变化后第一次写入，第二次同内容跳过
    h.setState({ day: 10.5 })
    expect(await h.actions.save(0, { ifChanged: true })).toBe(true)
    expect(saveKeyWrites()).toBe(3)
    expect(await h.actions.save(0, { ifChanged: true })).toBe(true)
    expect(saveKeyWrites()).toBe(3)

    // 内容变化后再次写入
    h.setState({ day: 11 })
    expect(await h.actions.save(0, { ifChanged: true })).toBe(true)
    expect(saveKeyWrites()).toBe(4)

    // 不同槽位缓存独立
    expect(await h.actions.save(2, { ifChanged: true })).toBe(true)
    expect(await h.actions.save(2, { ifChanged: true })).toBe(true)
    expect(h.sync.setItemKeys.filter((k) => k === saveKeyForSlot(2)).length).toBe(1)

    // started=false → false 且不写盘
    h.setState({ started: false })
    expect(await h.actions.save(0)).toBe(false)
    expect(await h.actions.save(0, { ifChanged: true })).toBe(false)
    expect(saveKeyWrites()).toBe(4)
  })

  it('底层 storage.setItem 抛错时 save() 返回 false 而不 reject；ifChanged 缓存不会被失败写入污染', async () => {
    let failNext = false
    const failing = makeSyncStorage((key) => {
      if (failNext && key.startsWith('earthgame-save')) throw new Error('QuotaExceededError')
    })
    const h = harness({ started: true, day: 20, chapter: 2 }, failing.storage)
    expect(await h.actions.save(0, { ifChanged: true })).toBe(true)

    // 同一内容在写盘持续抛错时不应被 ifChanged 误判跳过（先改内容再抛错，随后恢复写盘同内容仍需真写）
    failNext = true
    h.setState({ day: 21 })
    expect(await h.actions.save(0, { ifChanged: true })).toBe(false)

    failNext = false
    expect(await h.actions.save(0, { ifChanged: true })).toBe(true)
    expect((await h.repo.read(0))!.payload.day).toBe(21)
  })

  it('Web 同步存储：手动 save() 不 await 任何前置步骤即在调用栈同步触发底层 setItem', async () => {
    const h = harness({ started: true, activeSlot: 1, day: 17 })
    const promise = h.actions.save() // 未传 slot → effectiveSlot=1
    expect(h.sync.map.get(saveKeyForSlot(1))).toBeTruthy()
    expect(await promise).toBe(true)
  })
})
