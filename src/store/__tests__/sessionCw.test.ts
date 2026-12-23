import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  createSaveRepository,
  setSaveRepositoryForTests,
  type KeyValueStorage,
} from '../../persistence'
import { decodeSave } from '../../persistence/migrations'
import { prevSaveKeyForSlot, prestopKeyForSlot, saveKeyForSlot } from '../../persistence/schema'
import { deriveInputOwner } from '../../game/viewMachine'
import { freshInitial } from '../initial'
import { createSaveSlice } from '../slices/saveSlice'
import type { GetState, SetState, StoreState } from '../slices/contracts'

/**
 * 阶段 CW：Store 读档终局锁速、坏结局离线零污染、指定槽严格自救、startNewGame .prev 兜底与 readMeta.badEnding。
 * 每个 harness 持有独立闭包（writeTail / activeLoadCount / loadGeneration），互不串扰。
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
  return { actions, repo, map, get: () => state, setState: (p: Partial<StoreState>) => { state = { ...state, ...p } } }
}

describe('阶段 CW · 离线结算与坏结局/标题屏自救链路（Store 层）', () => {
  beforeEach(() => {
    vi.stubGlobal('window', {})
  })
  afterEach(() => {
    setSaveRepositoryForTests(null)
    vi.unstubAllGlobals()
  })

  it('continueGame 读入离线 2 小时的战役档：eventsEnabled 保持 true、activeEvents 不丢、speed 按离线报告锁 0 且可正常关闭', async () => {
    const h = harness({ started: false })
    const savedAt = Date.now() - 2 * 3600 * 1000
    const base = freshInitial()
    await h.repo.write(
      1,
      {
        ...base,
        day: 15,
        chapter: 3,
        eventsEnabled: true,
        activeEvents: [{ id: 'solar_storm', startDay: 14, endDay: 20 }],
        facilities: base.facilities,
      },
      { savedAt, mode: 'campaign' },
    )
    await h.actions.continueGame(1)
    const s = h.get()
    expect(s.started).toBe(true)
    expect(s.eventsEnabled).toBe(true) // 核心回归：旧代码这里已被 simulateOffline 篡改成 false！
    expect(s.activeEvents).toHaveLength(1)
    expect(s.day).toBeGreaterThan(15)
    expect(s.offlineReport).not.toBeNull()
    expect(s.speed).toBe(0)
    expect(deriveInputOwner(s)).toBe('none') // 离线报告弹窗可见，inputOwner='none' 合理
    // 模拟关闭报告（dismissOfflineReport 属于 worldSlice；本 harness 只挂 saveSlice，关闭契约在 worldSlice 测试中覆盖）
    h.setState({ offlineReport: null, speed: 1 })
    expect(h.get().offlineReport).toBeNull()
    expect(h.get().speed).toBe(1)
    expect(deriveInputOwner(h.get())).toBe('player')
  })

  it('沙盒档离线读档：eventsEnabled 依然保持 false（不被离线结算打开）', async () => {
    const h = harness({ started: false })
    const base = freshInitial()
    await h.repo.write(1, { ...base, mode: 'sandbox', day: 8, eventsEnabled: false }, { savedAt: Date.now() - 3600 * 1000, mode: 'sandbox' })
    await h.actions.continueGame(1)
    expect(h.get().mode).toBe('sandbox')
    expect(h.get().eventsEnabled).toBe(false)
  })

  it('continueGame / loadSlot 读入离线 2 小时的坏结局主档：day 不推进、offlineReport 为 null、speed 立即锁 0、inputOwner 不被吞', async () => {
    const h = harness({ started: false })
    const savedAt = Date.now() - 2 * 3600 * 1000
    const base = freshInitial()
    for (const slot of [0, 2]) {
      await h.repo.write(
        slot,
        {
          ...base,
          day: 59,
          chapter: 6,
          milestones: { ...base.milestones, stoppedRotation: true, badEnding: true },
        },
        { savedAt, mode: 'campaign' },
      )
    }

    await h.actions.continueGame(0)
    const s0 = h.get()
    expect(s0.milestones.badEnding).toBe(true)
    expect(s0.day).toBe(59) // 离线结算绝不把终局档从 59 推到几百天
    expect(s0.offlineReport ?? null).toBeNull()
    expect(s0.speed).toBe(0) // 同步即 0，不等 BadEndScene useEffect 补设
    expect(deriveInputOwner(s0)).not.toBe('none')

    h.setState({ started: false, activeSlot: 0 })
    const ok = await h.actions.loadSlot(2)
    expect(ok).toBe(true)
    expect(h.get().activeSlot).toBe(2)
    expect(h.get().day).toBe(59)
    expect(h.get().speed).toBe(0)
    expect(h.get().offlineReport ?? null).toBeNull()
  })

  it('readMeta 如实暴露 badEnding 标志（空槽不额外添加键，坏结局槽为 true）', async () => {
    const h = harness()
    const base = freshInitial()
    await h.repo.write(2, { ...base, day: 59, milestones: { ...base.milestones, badEnding: true } }, { savedAt: Date.now() })
    await h.repo.write(3, { ...base, day: 30 }, { savedAt: Date.now() })
    expect((await h.repo.readMeta(2)).badEnding).toBe(true)
    expect((await h.repo.readMeta(3)).badEnding).toBe(false)
    expect('badEnding' in (await h.repo.readMeta(1))).toBe(false)
  })

  it('retryPreStop(slot) 显式传槽时严格只恢复本槽检查点，不跨槽回退去覆盖别的槽时间线', async () => {
    // 注意：loadInitial 内部走 src/store/initial.ts 的 loadInitial（模块内直接读 saveRepo），
    // harness 的 setSaveRepositoryForTests 保证它与 action 使用同一个注入 repo。
    const h = harness({ started: false, activeSlot: 2 })
    const base = freshInitial()
    // 槽 0 放一个 day=10 的检查点；槽 2 只有 day=59 的坏结局主档、无本槽 prestop
    const env0 = await h.repo.write(0, { ...base, day: 10, chapter: 5 }, { savedAt: Date.now() })
    await h.repo.writePrestop(0, env0!)
    await h.repo.write(
      2,
      { ...base, day: 59, chapter: 6, milestones: { ...base.milestones, stoppedRotation: true, badEnding: true } },
      { savedAt: Date.now() },
    )

    const okStrict = await h.actions.retryPreStop(2)
    expect(okStrict).toBe(false) // 显式指定槽 2：无本槽检查点直接 false，绝不回退去读槽 0 的 prestop
    expect(h.get().started).toBe(false)
    const mainAfter = await h.repo.read(2)
    expect(mainAfter?.payload.day).toBe(59) // 槽 2 主档未被跨槽回退覆盖
    expect(h.map.get(saveKeyForSlot(0))).not.toBeNull()

    // 非法槽参数直接拒绝
    expect(await h.actions.retryPreStop(9)).toBe(false)
    expect(await h.actions.retryPreStop(-1)).toBe(false)
  })

  it('retryPreStop(slot) 在本槽有检查点时恢复本槽、清 badEnding、speed=1，且保留不传参时回退 legacy/槽 0 的既有契约', async () => {
    const h = harness({ started: false, activeSlot: 0 })
    const base = freshInitial()
    // 槽 2：先存 prestop（day=44，未停转），随后写入 day=59 坏结局主档
    const env2 = await h.repo.write(2, { ...base, day: 44, chapter: 5, milestones: { ...base.milestones } }, { savedAt: Date.now() - 20 * 60 * 1000 })
    await h.repo.writePrestop(2, env2!)
    await h.repo.write(
      2,
      { ...base, day: 59, chapter: 6, milestones: { ...base.milestones, stoppedRotation: true, badEnding: true } },
      { savedAt: Date.now() },
    )
    // 槽 0 另有 day=33 的全局检查点（用于验证不传参回退契约仍有效）
    const env0 = await h.repo.write(0, { ...base, day: 33, chapter: 5 }, { savedAt: Date.now() })
    await h.repo.writePrestop(0, env0!)

    const ok = await h.actions.retryPreStop(2)
    expect(ok).toBe(true)
    const s = h.get()
    expect(s.started).toBe(true)
    expect(s.activeSlot).toBe(2)
    expect(s.milestones.badEnding).toBeFalsy()
    expect(s.day).toBe(44) // 修复前：prestop 已写入 20 分钟，被离线结算暗推 +180 游戏天到 day=224！
    expect(s.resources.alloy).toBeCloseTo(base.resources.alloy, 5) // 资源也一分不差停在快照值，不暗送离线产出
    expect(s.speed).toBe(1)
    expect(s.offlineReport).toBeNull()

    // 不传参（游戏内终局屏原调用方式）在目标槽无检查点时仍回退全局检查点（既有契约不动）
    await h.repo.clearPrestop(2)
    h.setState({ started: true, activeSlot: 2, day: 99, milestones: { ...base.milestones, badEnding: true } })
    const okFallback = await h.actions.retryPreStop()
    expect(okFallback).toBe(true)
    expect(h.get().day).toBeCloseTo(33, 1)
  })

  it('startNewGame 在非空槽开局自动产生 .prev 覆盖前备份，原档天数可完整找回', async () => {
    const h = harness({ started: false, activeSlot: 1 })
    const base = freshInitial()
    await h.repo.write(1, { ...base, day: 77, chapter: 5 }, { savedAt: Date.now() - 3600_000 })
    expect(h.map.get(prevSaveKeyForSlot(1))).toBeUndefined()

    h.actions.startNewGame('sandbox', 1)
    // backupBeforeOverwrite 在 startNewGame 中异步 fire-and-forget 执行，给它若干微任务轮次落盘
    await vi.waitFor(async () => {
      expect(await h.repo.hasPreviousBackup(1)).toBe(true)
    })
    const prevRaw = h.map.get(prevSaveKeyForSlot(1))!
    const decoded = decodeSave(prevRaw, 1)
    expect(decoded?.payload.day).toBe(77)
    // 新局已在槽 1 就绪，prestop 被清掉
    expect(h.map.get(prestopKeyForSlot(1))).toBeUndefined()
  })
})
