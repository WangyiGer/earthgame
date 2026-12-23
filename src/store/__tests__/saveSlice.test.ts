import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createSaveRepository, setSaveRepositoryForTests, type KeyValueStorage } from '../../persistence'
import { buildState, freshInitial } from '../initial'
import { createSaveSlice } from '../slices/saveSlice'
import type { GetState, SetState, StoreState } from '../slices/contracts'

/** 构造可控内存存储；firstWriteDelayMs 可模拟慢磁盘首写，检验前端写档队列是否串行防乱序。 */
function makeStorage(firstWriteDelayMs = 0) {
  const map = new Map<string, string>()
  let writes = 0
  const storage: KeyValueStorage = {
    getItem: async (k) => map.get(k) ?? null,
    setItem: async (k, v) => {
      writes += 1
      const delay = writes === 1 ? firstWriteDelayMs : 0
      if (delay > 0) await new Promise((r) => setTimeout(r, delay))
      map.set(k, v)
    },
    removeItem: async (k) => {
      map.delete(k)
    },
  }
  return { map, storage }
}

function harness(initial: Partial<StoreState> = {}, storage?: KeyValueStorage) {
  const { map, storage: mem } = makeStorage()
  const repo = createSaveRepository(storage ?? mem)
  setSaveRepositoryForTests(repo)
  let state = { ...freshInitial(), started: true, ...initial } as StoreState
  const set: SetState = (partial) => {
    const p = typeof partial === 'function' ? partial(state) : partial
    state = { ...state, ...p }
  }
  const get: GetState = () => state
  const actions = createSaveSlice(set, get)
  return { actions, repo, map, get: () => state, setState: (p: Partial<StoreState>) => (state = { ...state, ...p }) }
}

describe('saveSlice · 异步存档生命周期', () => {
  beforeEach(() => {
    vi.stubGlobal('window', {})
  })
  afterEach(() => {
    setSaveRepositoryForTests(null)
    vi.unstubAllGlobals()
  })

  it('写档队列串行化：慢首写 + 快后写不乱序覆盖，指定槽位与默认槽互不串味', async () => {
    const slow = makeStorage(40).storage
    const h = harness({ activeSlot: 2, day: 10 }, slow)
    const p1 = h.actions.save() // 未传 slot → 跟随 activeSlot=2
    h.setState({ day: 20 })
    const p2 = h.actions.save()
    await Promise.all([p1, p2])

    const slot2 = await h.repo.read(2)
    expect(slot2?.payload.day).toBe(20) // 后一次保存必须最终生效，不能被慢首写回盖
    expect(await h.repo.read(0)).toBeNull() // 默认槽未被污染
  })

  it('停转前检查点只锚一次；retryPreStop 恢复到锚点而非后续自动存档（§CJ-1）', async () => {
    const h = harness({
      chapter: 5,
      day: 41,
      mode: 'campaign',
      milestones: { ...freshInitial().milestones, stoppedRotation: false, badEnding: false },
    })
    await h.actions.save(0)
    const anchored = await h.repo.hasPrestop()
    expect(anchored).toBe(true)

    // 模拟继续推进到临停状态后自动存档：检查点不得被刷新
    h.setState({ day: 44.8 })
    await h.actions.save(0)

    // 触发坏结局后重试：应回到 CH.5 day=41 锚点
    h.setState({ day: 45, chapter: 6, milestones: { ...h.get().milestones, badEnding: true } })
    const ok = await h.actions.retryPreStop()
    expect(ok).toBe(true)
    expect(h.get().chapter).toBe(5)
    expect(h.get().day).toBe(41)
    expect(h.get().started).toBe(true)
  })

  it('continueGame 异步读档恢复目标槽位；无检查点时 retryPreStop 返回 false', async () => {
    const h = harness({ started: false })
    const slotState = buildState('campaign', false)
    await h.repo.write(1, { ...slotState, day: 23, chapter: 3 }, { savedAt: Date.now(), mode: 'campaign' })

    expect(await h.actions.retryPreStop()).toBe(false)

    await h.actions.continueGame(1)
    expect(h.get().started).toBe(true)
    expect(h.get().activeSlot).toBe(1)
    expect(h.get().day).toBe(23)
    expect(h.get().chapter).toBe(3)
  })

  it('Web localStorage 语义兼容：saveRepo.write 调用栈内即同步写入 localStorage', async () => {
    const localMap = new Map<string, string>()
    vi.stubGlobal('window', {
      localStorage: {
        getItem: (k: string) => localMap.get(k) ?? null,
        setItem: (k: string, v: string) => void localMap.set(k, v),
        removeItem: (k: string) => void localMap.delete(k),
      },
    })
    setSaveRepositoryForTests(null)
    const { saveRepo } = await import('../../persistence')
    let done = false
    const p = saveRepo.write(0, { day: 13, facilities: [] } as never, { savedAt: 2 }).then(() => {
      done = true
    })
    // setItem 同步完成（Promise 仅包装返回值），await 后 resolved
    expect(localMap.get('earthgame-save-v2')).toBeTruthy()
    await p
    expect(done).toBe(true)
  })
})
