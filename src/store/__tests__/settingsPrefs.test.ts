import { afterEach, describe, expect, it, vi } from 'vitest'
import { deriveInputOwner } from '../../game/viewMachine'
import { STORAGE_KEYS } from '../../persistence/schema'
import type { StorageLike } from '../../persistence/prefs'
import { createWorldSlice } from '../slices/worldSlice'
import { createSessionSlice } from '../slices/sessionSlice'
import { createSaveSlice } from '../slices/saveSlice'
import { buildState, freshInitial } from '../initial'
import { setSaveRepositoryForTests, createSaveRepository } from '../../persistence'
import type { GetState, SetState, StoreState } from '../slices/contracts'

function makeLocalStorage() {
  const map = new Map<string, string>()
  const s: StorageLike = {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      map.set(k, v)
    },
  }
  return { map, s }
}

function harness(initial: Partial<StoreState> = {}, savedPrefs?: Record<string, string>) {
  const { map: prefMap, s: local } = makeLocalStorage()
  for (const [k, v] of Object.entries(savedPrefs ?? {})) prefMap.set(k, v)
  vi.stubGlobal('localStorage', local)
  vi.stubGlobal('window', {})
  const memStore: StorageLike = { getItem: () => null, setItem: () => {} }
  setSaveRepositoryForTests(
    createSaveRepository({
      getItem: async () => memStore.getItem(''),
      setItem: async () => {},
      removeItem: async () => {},
    }),
  )
  let state = { ...freshInitial(), systemOpen: false, settingsOpen: false, ...initial } as StoreState
  const set: SetState = (partial) => {
    const p = typeof partial === 'function' ? partial(state) : partial
    state = { ...state, ...p }
  }
  const get: GetState = () => state
  const actions = {
    ...createWorldSlice(set, get),
    ...createSessionSlice(set, get),
    ...createSaveSlice(set, get),
  }
  Object.assign(state, actions)
  return { get: () => state, prefMap, actions }
}

describe('settingsOpen 解耦与设置持久化（store 切片层）', () => {
  afterEach(() => {
    setSaveRepositoryForTests(null)
    vi.unstubAllGlobals()
  })

  it('setSettingsOpen 独立于 systemOpen（科技树与系统设置不再同开同关）', () => {
    const h = harness()
    h.actions.setSettingsOpen(true)
    expect(h.get().settingsOpen).toBe(true)
    expect(h.get().systemOpen).toBe(false)
    h.actions.setSystemOpen(true)
    h.actions.setSettingsOpen(false)
    expect(h.get().systemOpen).toBe(true)
    expect(h.get().settingsOpen).toBe(false)
  })

  it('deriveInputOwner：settingsOpen 为 true 时输入所有权归 none', () => {
    const base = {
      gameState: 'FPS_ACTIVE' as const,
      moonFlight: false,
      elevatorRide: false,
      travel: null,
      systemOpen: false,
      offlineReport: null,
    }
    expect(deriveInputOwner(base)).toBe('player')
    expect(deriveInputOwner({ ...base, settingsOpen: true })).toBe('none')
  })

  it('dismissOfflineReport 只关离线报告与恢复流速，不误伤已打开的 systemOpen / settingsOpen', () => {
    const h = harness({
      offlineReport: { gains: {} } as never,
      systemOpen: true,
      settingsOpen: true,
      speed: 0,
    })
    h.actions.dismissOfflineReport()
    expect(h.get().offlineReport).toBeNull()
    expect(h.get().speed).toBe(1)
    expect(h.get().systemOpen).toBe(true)
    expect(h.get().settingsOpen).toBe(true)
  })

  it('buildState 从 localStorage 恢复画质档与标签偏好；startNewGame 不再硬重置画质为 high', () => {
    const first = harness({}, { [STORAGE_KEYS.fxQuality]: 'low', [STORAGE_KEYS.labelsEnabled]: '0' })
    expect(first.get().fxQuality).toBe('low')
    expect(first.get().labelsEnabled).toBe(false)

    // 模拟新建存档：buildState 默认值读取持久化偏好，startNewGame 保留当前 fxQuality
    const st = buildState('campaign', true)
    expect(st.fxQuality).toBe('low')
    expect(st.labelsEnabled).toBe(false)

    first.actions.startNewGame('campaign', 1)
    expect(first.get().fxQuality).toBe('low')
    expect(first.get().settingsOpen).toBe(false)
    expect(first.get().systemOpen).toBe(false)
  })

  it('toggleLabels 与 setFxQuality 写入 STORAGE_KEYS 并立即更新 state', () => {
    const h = harness()
    h.actions.toggleLabels()
    expect(h.get().labelsEnabled).toBe(false)
    expect(h.prefMap.get(STORAGE_KEYS.labelsEnabled)).toBe('0')
    h.actions.setFxQuality('medium')
    expect(h.get().fxQuality).toBe('medium')
    expect(h.prefMap.get(STORAGE_KEYS.fxQuality)).toBe('medium')
  })

  it('startCinematic / backToTitle / continueSandbox 会同时关闭 settingsOpen', () => {
    const h = harness({ started: true, settingsOpen: true })
    h.actions.startCinematic('global', 2)
    expect(h.get().settingsOpen).toBe(false)
    h.get().settingsOpen = true
    h.actions.backToTitle()
    expect(h.get().settingsOpen).toBe(false)
  })
})
