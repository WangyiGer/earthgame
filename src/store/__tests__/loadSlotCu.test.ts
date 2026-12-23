import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createSaveRepository, setSaveRepositoryForTests, saveKeyForSlot, type KeyValueStorage } from '../../persistence'
import { freshInitial } from '../initial'
import { createSaveSlice } from '../slices/saveSlice'
import type { GetState, SetState, StoreState } from '../slices/contracts'

function harness(storage: KeyValueStorage, initial: Partial<StoreState> = {}) {
  const repo = createSaveRepository(storage)
  setSaveRepositoryForTests(repo)
  let state = { ...freshInitial(), started: true, ...initial } as StoreState
  const set: SetState = (partial) => {
    const p = typeof partial === 'function' ? partial(state) : partial
    state = { ...state, ...p }
  }
  const get: GetState = () => state
  const actions = createSaveSlice(set, get)
  return { actions, repo, get: () => state }
}

describe('阶段 CU · loadSlot 游戏内切槽读档与防回冲保护', () => {
  beforeEach(() => {
    vi.stubGlobal('window', {})
  })
  afterEach(() => {
    setSaveRepositoryForTests(null)
    vi.unstubAllGlobals()
  })

  it('游戏内成功载入非当前槽：activeSlot 切到目标槽、day 还原、面板/弹窗清空、原槽磁盘不动', async () => {
    const map = new Map<string, string>()
    const storage: KeyValueStorage = {
      getItem: (k) => map.get(k) ?? null,
      setItem: (k, v) => { map.set(k, v) },
      removeItem: (k) => { map.delete(k) },
    }
    const h = harness(storage, { activeSlot: 0, day: 5, settingsOpen: true, systemOpen: true })
    await h.actions.save(0)
    const slot0RawBefore = map.get(saveKeyForSlot(0))

    // 在槽 2 预置第 66 天存档
    const s2 = freshInitial()
    await h.repo.write(2, { ...s2, facilities: s2.facilities, day: 66, uidSeq: 666 }, { savedAt: Date.now(), mode: 'campaign' })

    const ok = await h.actions.loadSlot(2)
    expect(ok).toBe(true)
    expect(h.get().activeSlot).toBe(2)
    expect(h.get().day).toBe(66)
    expect(h.get().uidSeq).toBe(666)
    expect(h.get().started).toBe(true)
    expect(h.get().settingsOpen).toBe(false)
    expect(h.get().systemOpen).toBe(false)
    expect(h.get().gameState).toBe('FPS_ACTIVE')

    // 切槽后自动/手动存档只写新 activeSlot=2，绝不串写旧槽 0
    await h.actions.save(undefined, { ifChanged: true })
    expect(map.get(saveKeyForSlot(0))).toBe(slot0RawBefore)
  })

  it('空槽与非法槽位拒绝载入且不改变当前对局', async () => {
    const map = new Map<string, string>()
    const storage: KeyValueStorage = {
      getItem: (k) => map.get(k) ?? null,
      setItem: (k, v) => { map.set(k, v) },
      removeItem: (k) => { map.delete(k) },
    }
    const h = harness(storage, { activeSlot: 0, day: 15 })
    expect(await h.actions.loadSlot(3)).toBe(false)
    expect(await h.actions.loadSlot(-1)).toBe(false)
    expect(await h.actions.loadSlot(99)).toBe(false)
    expect(await h.actions.loadSlot(1.5)).toBe(false)
    expect(h.get().day).toBe(15)
    expect(h.get().activeSlot).toBe(0)
  })

  it('读档窗口期拒绝一切 save 写入：杜绝旧内存把刚导入的目标槽回冲覆盖', async () => {
    const map = new Map<string, string>()
    let slowRead = false
    const storage: KeyValueStorage = {
      getItem: async (k) => {
        if (slowRead) await new Promise((r) => setTimeout(r, 60))
        return map.get(k) ?? null
      },
      setItem: (k, v) => { map.set(k, v) },
      removeItem: (k) => { map.delete(k) },
    }
    const h = harness(storage, { activeSlot: 2, day: 3 })
    // 模拟玩家把外部第 88 天文件直接导入当前激活槽 2（磁盘已是 88 天，内存还是旧的第 3 天）
    await h.repo.importSlot(JSON.stringify({ ...freshInitial(), facilities: [], resources: { ...freshInitial().resources }, day: 88 }), 2)

    slowRead = true
    const loadPromise = h.actions.loadSlot(2)
    // 在 loadSlot 读取存储窗口期（activeLoadCount>0），模拟 5 秒自动存档定时器触发
    await new Promise((r) => setTimeout(r, 20))
    const autoSaveDuringLoad = await h.actions.save(undefined, { ifChanged: true })
    expect(autoSaveDuringLoad).toBe(false)

    const loaded = await loadPromise
    expect(loaded).toBe(true)
    expect(h.get().day).toBe(88)
    // 磁盘内容在 loadSlot 过程中从未被旧内存回写（完成读档后内存与磁盘一致）
    const afterRaw = map.get(saveKeyForSlot(2))!
    const afterDay = JSON.parse(afterRaw).payload.day
    expect(afterDay).toBe(88)
  })
})
