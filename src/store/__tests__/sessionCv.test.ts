import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createSaveRepository, setSaveRepositoryForTests, type KeyValueStorage, type SaveRepository } from '../../persistence'
import { saveKeyForSlot } from '../../persistence/schema'
import { deriveInputOwner } from '../../game/viewMachine'
import { freshInitial } from '../initial'
import { createSaveSlice } from '../slices/saveSlice'
import { sessionResetPatch } from '../slices/sessionReset'
import type { GetState, SetState, StoreState } from '../slices/contracts'

/**
 * 阶段 CV：跨会话 SessionState 瞬态一致性、读档代际防迟到覆盖、retryPreStop 写锁防回冲。
 * 每个 harness 独立持有 createSaveSlice 闭包状态（writeTail / activeLoadCount / loadGeneration 互不串扰）。
 */

/** 与 useStore.ts 初始 SessionState 同形的基线，供测试注入「上一局残留脏字段」 */
function fullStoreSeed(overrides: Partial<StoreState> = {}): StoreState {
  return {
    ...freshInitial(),
    offlineReport: null,
    view: 'game',
    cinematic: null,
    cinematicQueue: [],
    cinematicPhase: 0,
    cinematicReturn: 'FPS_ACTIVE',
    cinematicCamera: false,
    systemOpen: false,
    settingsOpen: false,
    elevatorRide: false,
    moonFlight: false,
    playerMode: false,
    playerPrompt: null,
    doors: {},
    holoPanelOpen: false,
    travel: null,
    cameraTarget: [0, 0, 0],
    cameraFocusRevision: 0,
    gameState: 'FPS_ACTIVE',
    buildGhost: null,
    rocketRoute: null,
    rocketStartedAt: 0,
    arrivalPending: false,
    activeSlot: 0,
    inputOwner: 'player',
    cameraMode: 'ORBIT',
    cameraTransitionTo: null,
    preSeatMode: null,
    preWalkPose: null,
    pointerLockDegraded: false,
    orbitControlsEnabled: true,
    bootWarm: 'ready',
    aimInfo: null,
    ...overrides,
  } as StoreState
}

/** 上一局遗留的重度脏瞬态集合（飞行中 + 电梯中 + 转移中 + 相机过渡中 + 演出锁 + 建造幽灵） */
function dirtySession(): Partial<StoreState> {
  return {
    travel: 'luna-station',
    elevatorRide: true,
    moonFlight: true,
    cameraMode: 'TRANSITION',
    cameraTransitionTo: 'WALK',
    orbitControlsEnabled: false,
    preSeatMode: 'WALK',
    preWalkPose: { position: [12, 4, -8], quaternion: [0, 0, 0, 1] },
    pointerLockDegraded: true,
    doors: { airlock_main: true },
    holoPanelOpen: true,
    playerPrompt: '上一局按 E 交互提示',
    buildDefId: 'luna_reactor',
    buildGhost: { defId: 'luna_reactor', gx: 4, gy: -3 } as never,
    selectedUid: 'facility-old-uid',
    cinematic: { kind: 'stop', chapter: 6, startedAt: 123 } as never,
    cinematicQueue: [{ kind: 'departure', startedAt: 456 } as never],
    cinematicPhase: 3,
    cinematicReturn: 'MACRO',
    cinematicCamera: true,
    aimInfo: { defId: 'luna_reactor' } as never,
    rocketStartedAt: 99999,
    rocketRoute: 'earth-luna',
    arrivalPending: true,
  }
}

function expectCleanSession(s: StoreState) {
  expect(s.travel).toBeNull()
  expect(s.elevatorRide).toBe(false)
  expect(s.moonFlight).toBe(false)
  expect(s.cameraMode).toBe('ORBIT')
  expect(s.cameraTransitionTo).toBeNull()
  expect(s.orbitControlsEnabled).toBe(true)
  expect(s.preSeatMode).toBeNull()
  expect(s.preWalkPose).toBeNull()
  expect(s.pointerLockDegraded).toBe(false)
  expect(Object.keys(s.doors)).toHaveLength(0)
  expect(s.holoPanelOpen).toBe(false)
  expect(s.playerPrompt).toBeNull()
  expect(s.buildDefId).toBeNull()
  expect(s.buildGhost).toBeNull()
  expect(s.selectedUid).toBeNull()
  expect(s.cinematic).toBeNull()
  expect(s.cinematicQueue).toHaveLength(0)
  expect(s.cinematicPhase).toBe(0)
  expect(s.cinematicReturn).toBe('FPS_ACTIVE')
  expect(s.cinematicCamera).toBe(false)
  expect(s.aimInfo).toBeNull()
  expect(s.rocketRoute).toBeNull()
  expect(s.arrivalPending).toBe(false)
}

/** 支持按 key 注入读延迟、setItem 写延迟与事件钩子的可控存储 */
function makeTimingStorage(opts?: {
  readDelayMs?: Record<string, number>
  writeDelayMs?: number
}) {
  const map = new Map<string, string>()
  const readDelayMs = opts?.readDelayMs ?? {}
  const storage: KeyValueStorage = {
    getItem: (k) => {
      const val = map.has(k) ? (map.get(k) as string) : null
      const ms = readDelayMs[k] ?? 0
      return ms > 0 ? new Promise<string | null>((res) => setTimeout(() => res(val), ms)) : val
    },
    setItem: (k, v) => {
      const ms = opts?.writeDelayMs ?? 0
      if (ms <= 0) {
        map.set(k, v)
        return
      }
      return new Promise<void>((res) =>
        setTimeout(() => {
          map.set(k, v)
          res()
        }, ms),
      )
    },
    removeItem: (k) => {
      map.delete(k)
    },
  }
  return { map, storage }
}

function harness(initial: Partial<StoreState> = {}, storage?: KeyValueStorage, wrapRepo?: (r: SaveRepository) => SaveRepository) {
  const timing = storage ? null : makeTimingStorage({ writeDelayMs: 0 })
  const baseRepo = createSaveRepository(storage ?? (timing as NonNullable<typeof timing>).storage)
  const repo = wrapRepo ? wrapRepo(baseRepo) : baseRepo
  setSaveRepositoryForTests(repo)
  let state = fullStoreSeed({ started: true, ...initial })
  const set: SetState = (partial) => {
    const p = typeof partial === 'function' ? partial(state) : partial
    state = { ...state, ...p }
  }
  const get: GetState = () => state
  const actions = createSaveSlice(set, get)
  return {
    actions,
    repo: baseRepo,
    get: () => state,
    setState: (p: Partial<StoreState>) => {
      state = { ...state, ...p }
    },
  }
}

describe('阶段 CV · 跨会话状态一致性与读档竞态加固', () => {
  beforeEach(() => {
    vi.stubGlobal('window', {})
  })
  afterEach(() => {
    setSaveRepositoryForTests(null)
    vi.unstubAllGlobals()
  })

  it('sessionResetPatch 每次返回独立引用，修改 doors/cameraTarget/queue 不跨次串扰', () => {
    const a = sessionResetPatch()
    const b = sessionResetPatch()
    expect(a.doors).not.toBe(b.doors)
    expect(a.cameraTarget).not.toBe(b.cameraTarget)
    expect(a.cinematicQueue).not.toBe(b.cinematicQueue)
    a.cameraTarget[0] = 99
    expect(b.cameraTarget).toEqual([0, 0, 0])
    expectCleanSession({ ...fullStoreSeed(), ...a })
  })

  it('startNewGame 清掉电梯/飞行/转移/相机过渡/建造幽灵/演出相机残留，且 deriveInputOwner 归还 player', () => {
    const h = harness(dirtySession())
    // 修复前：脏瞬态下 inputOwner 被 deriveInputOwner 判为 none/cinematic（相机或飞行锁死）
    expect(deriveInputOwner(h.get())).not.toBe('player')
    h.actions.startNewGame('campaign', 2)
    expectCleanSession(h.get())
    expect(h.get().started).toBe(true)
    expect(h.get().activeSlot).toBe(2)
    expect(h.get().speed).toBe(1)
    expect(h.get().playerMode).toBe(true)
    expect(h.get().gameState).toBe('FPS_ACTIVE')
    expect(deriveInputOwner(h.get())).toBe('player')
  })

  it('backToTitle 清掉所有瞬态残留且保持既有 activeSlot=0 / speed=0 / playerMode=false 契约', () => {
    const h = harness({ ...dirtySession(), activeSlot: 3, day: 30 })
    h.actions.backToTitle()
    expectCleanSession(h.get())
    expect(h.get().started).toBe(false)
    expect(h.get().activeSlot).toBe(0)
    expect(h.get().speed).toBe(0)
    expect(h.get().playerMode).toBe(false)
    expect(deriveInputOwner(h.get())).toBe('player')
  })

  it('continueGame 续玩目标槽时清掉上一会话残留的 buildGhost / cinematicCamera / cameraMode=TRANSITION / travel 等', async () => {
    const h = harness({ ...dirtySession(), started: false, activeSlot: 0 })
    await h.repo.write(1, { ...freshInitial(), day: 23, chapter: 3 }, { savedAt: Date.now(), mode: 'campaign' })
    await h.actions.continueGame(1)
    expectCleanSession(h.get())
    expect(h.get().started).toBe(true)
    expect(h.get().activeSlot).toBe(1)
    expect(h.get().day).toBe(23)
    expect(h.get().speed).toBe(1)
    expect(deriveInputOwner(h.get())).toBe('player')
  })

  it('loadSlot 跨槽切换时清掉来源会话的 travel / elevatorRide / cameraMode=TRANSITION / doors / holoPanelOpen 等', async () => {
    const h = harness(dirtySession())
    await h.repo.write(0, { ...freshInitial(), day: 11, chapter: 2 }, { savedAt: Date.now(), mode: 'campaign' })
    await h.repo.write(2, { ...freshInitial(), day: 44, chapter: 5 }, { savedAt: Date.now(), mode: 'campaign' })
    const ok = await h.actions.loadSlot(2)
    expect(ok).toBe(true)
    expectCleanSession(h.get())
    expect(h.get().activeSlot).toBe(2)
    expect(h.get().day).toBe(44)
    expect(deriveInputOwner(h.get())).toBe('player')
  })

  it('读档代际：continueGame 慢读槽 1 期间玩家点了 startNewGame 沙盒槽 2，迟到的续玩绝不覆盖新局', async () => {
    const timing = makeTimingStorage({ readDelayMs: { [saveKeyForSlot(1)]: 60 } })
    const h = harness({ started: false }, timing.storage)
    // 先用正常 repo 写槽 1（不走延迟存储也可写进同一 map，但 repo 绑定的是 h 的 storage，因此直接用 h.repo 写并等待完成）
    await h.repo.write(1, { ...freshInitial(), day: 21, chapter: 3 }, { savedAt: Date.now(), mode: 'campaign' })
    const pContinue = h.actions.continueGame(1)
    await new Promise((r) => setTimeout(r, 15))
    h.actions.startNewGame('sandbox', 2)
    await pContinue
    expect(h.get().mode).toBe('sandbox')
    expect(h.get().activeSlot).toBe(2)
    expect(h.get().day).not.toBe(21)
    expectCleanSession(h.get())
  })

  it('读档代际：loadSlot 慢读期间玩家返回标题，迟到的读档返回 false 且绝不把玩家拉回对局', async () => {
    const timing = makeTimingStorage({ readDelayMs: { [saveKeyForSlot(2)]: 60 } })
    const h = harness({ started: true, activeSlot: 2, ...dirtySession() }, timing.storage)
    await h.repo.write(2, { ...freshInitial(), day: 33, chapter: 4 }, { savedAt: Date.now(), mode: 'campaign' })
    const pLoad = h.actions.loadSlot(2)
    await new Promise((r) => setTimeout(r, 15))
    h.actions.backToTitle()
    const ok = await pLoad
    expect(ok).toBe(false)
    expect(h.get().started).toBe(false)
    expect(h.get().activeSlot).toBe(0)
    expectCleanSession(h.get())
  })

  it('读档代际：快速连点载入慢槽 1（60ms）再快槽 2（5ms），最终停在最后选择的槽 2', async () => {
    const timing = makeTimingStorage({
      readDelayMs: { [saveKeyForSlot(1)]: 60, [saveKeyForSlot(2)]: 5 },
    })
    const h = harness({ started: true, activeSlot: 0 }, timing.storage)
    await h.repo.write(1, { ...freshInitial(), day: 21, chapter: 3 }, { savedAt: Date.now(), mode: 'campaign' })
    await h.repo.write(2, { ...freshInitial(), day: 32, chapter: 4 }, { savedAt: Date.now(), mode: 'campaign' })
    // 预热结束后清零延迟表，让「写」不再拖慢（readDelayMs 只作用读）
    const pSlow = h.actions.loadSlot(1)
    await new Promise((r) => setTimeout(r, 2))
    const pFast = h.actions.loadSlot(2)
    const [okSlow, okFast] = await Promise.all([pSlow, pFast])
    expect(okFast).toBe(true)
    expect(okSlow).toBe(false)
    expect(h.get().activeSlot).toBe(2)
    expect(h.get().day).toBe(32)
  })

  it('retryPreStop 恢复窗口内 save() 被写锁拦截：刚写回磁盘的 CH.5 检查点不会被坏结局内存回冲，结束后写锁正常释放', async () => {
    let hRef: ReturnType<typeof harness> | null = null
    let windowSaveResult: boolean | null = null
    let injected = false
    const h = harness(
      { started: true, activeSlot: 0, chapter: 5, day: 41 },
      undefined,
      (baseRepo) => {
        // 包装 restorePrestop：磁盘检查点已写回后、返回给调用方前，强行发起一次「5s 自动存档」用坏结局内存写盘
        return {
          ...baseRepo,
          restorePrestop: async (slot?: number) => {
            const restored = await baseRepo.restorePrestop(slot)
            if (restored && !injected && hRef) {
              injected = true
              windowSaveResult = await hRef.actions.save()
            }
            return restored
          },
        }
      },
    )
    hRef = h
    // 1) 锚定 CH.5 day=41 检查点
    expect(await h.actions.save(0)).toBe(true)
    expect(await h.repo.hasPrestop(0)).toBe(true)
    // 2) 推进到坏结局 day=59，落盘主档也变坏结局
    h.setState({ day: 59, chapter: 6, speed: 0, milestones: { ...h.get().milestones, badEnding: true, stoppedRotation: true } })
    expect(await h.actions.save(0)).toBe(true)
    // 3) 执行 retryPreStop：内部 restorePrestop 返回前会注入一次 save()，必须被 activeLoadCount 写锁拦下
    const ok = await h.actions.retryPreStop()
    expect(injected).toBe(true)
    expect(windowSaveResult).toBe(false) // 恢复窗口内的写盘被拦截！
    expect(ok).toBe(true)
    expect(h.get().day).toBe(41)
    expect(h.get().chapter).toBe(5)
    expect(h.get().milestones.badEnding).toBeFalsy()
    expectCleanSession(h.get())
    // 4) 写锁必须在 finally 释放：恢复完成后正常自动存档仍能落盘，磁盘内容与新内存一致
    expect(await h.actions.save(0)).toBe(true)
    const disk = await h.repo.read(0)
    expect(disk?.payload.day).toBe(41)
    expect(disk?.payload.milestones?.badEnding).toBeFalsy()
  })

  it('retryPreStop 恢复过程中玩家返回标题：迟到恢复作废，不拉回局内，且写锁在 finally 释放', async () => {
    const h = harness({ started: true, activeSlot: 0, chapter: 5, day: 41 })
    expect(await h.actions.save(0)).toBe(true)
    h.setState({ day: 59, chapter: 6, milestones: { ...h.get().milestones, badEnding: true } })
    // 包裹 storage 读取延迟较难时，直接在 restorePrestop 返回前触发 backToTitle 模拟中途离开
    const baseRepo = h.repo
    setSaveRepositoryForTests({
      ...baseRepo,
      restorePrestop: async (slot?: number) => {
        const r = await baseRepo.restorePrestop(slot)
        if (r) h.actions.backToTitle()
        return r
      },
    })
    const ok = await h.actions.retryPreStop()
    expect(ok).toBe(false)
    expect(h.get().started).toBe(false)
    expectCleanSession(h.get())
    // backToTitle 后 started=false 不写档；重开新局后 save 必须恢复可用（证明 activeLoadCount 已归零）
    h.actions.startNewGame('sandbox', 3)
    expect(await h.actions.save()).toBe(true)
  })

  it('retryPreStop 无检查点返回 false 时也正常释放写锁（不残留 activeLoadCount 导致永久禁写）', async () => {
    const h = harness({ started: true, activeSlot: 2, day: 10 })
    expect(await h.actions.retryPreStop()).toBe(false)
    expect(await h.actions.save()).toBe(true)
  })

  it('continueGame 在途期间触发 backToTitle：代际递增直接作废旧续玩，不触发二次 set', async () => {
    const timing = makeTimingStorage({ readDelayMs: { [saveKeyForSlot(0)]: 50 } })
    const h = harness({ started: false, activeSlot: 0 }, timing.storage)
    await h.repo.write(0, { ...freshInitial(), day: 17, chapter: 2 }, { savedAt: Date.now(), mode: 'campaign' })
    const p = h.actions.continueGame(0)
    await new Promise((r) => setTimeout(r, 10))
    h.actions.backToTitle()
    await p
    expect(h.get().started).toBe(false)
    expect(h.get().day).not.toBe(17)
  })

  it('reset 同步清干净所有瞬态字段并保持 fresh 状态', () => {
    const h = harness(dirtySession())
    h.actions.reset(0)
    expectCleanSession(h.get())
    expect(h.get().started).toBe(false)
    expect(h.get().speed).toBe(0)
    expect(h.get().playerMode).toBe(false)
  })

  it('六条会话切换路径最终经真实 deriveInputOwner 推导均为可正常游玩的键鼠归属（player / walk）', async () => {
    const h = harness(dirtySession())
    await h.repo.write(3, { ...freshInitial(), day: 9, chapter: 2 }, { savedAt: Date.now(), mode: 'sandbox' })
    h.actions.startNewGame('campaign', 1)
    expect(['player', 'walk']).toContain(deriveInputOwner(h.get()))

    h.actions.backToTitle()
    await h.actions.continueGame(3)
    expect(['player', 'walk']).toContain(deriveInputOwner(h.get()))

    h.setState(dirtySession())
    await h.actions.loadSlot(3)
    expect(['player', 'walk']).toContain(deriveInputOwner(h.get()))
  })
})
