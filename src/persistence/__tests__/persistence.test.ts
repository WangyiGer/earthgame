import { describe, expect, it } from 'vitest'
import { BUILDING_MAP } from '../../game/constants'
import { computeCapacities } from '../../game/engine'
import type { Facility, GameState } from '../../game/types'
import { buildState, freshInitial } from '../../store/initial'
import { decodeSave, encodeEnvelope, migratePayload } from '../migrations'
import { createSaveRepository, MAX_SAVE_IMPORT_LENGTH } from '../repository'
import { restoreGameState } from '../restore'
import {
  SAVE_SCHEMA_VERSION,
  STORAGE_KEYS,
  prestopKeyForSlot,
  prestopSlotKeyForSlot,
  saveKeyForSlot,
  type SavePayload,
} from '../schema'
import { createMemoryStorage, type KeyValueStorage } from '../storage'

/** 最小合法 payload：设施数组 + 资源表（其余由 restoreGameState 用新档默认值补齐） */
function minimalPayload(over: SavePayload = {}): SavePayload {
  return {
    facilities: [],
    resources: { power: 0, powerEarth: 0, he3: 20, water: 10, alloy: 500, components: 100, crew: 0, credits: 1000 },
    day: 7,
    chapter: 2,
    mode: 'campaign',
    ...over,
  }
}

describe('persistence · 信封编码与解码', () => {
  it('encodeEnvelope：写入 v3 信封，savedAt 从 payload 挪到顶层', async () => {
    const env = encodeEnvelope(minimalPayload({ savedAt: 12345 }), { slot: 2 })
    expect(env.schemaVersion).toBe(SAVE_SCHEMA_VERSION)
    expect(env.slot).toBe(2)
    expect(env.savedAt).toBe(12345)
    expect(env.mode).toBe('campaign')
    expect('savedAt' in env.payload).toBe(false)
  })

  it('encodeEnvelope：未指定 savedAt 时取当前时间；mode 从 payload 推断', async () => {
    const env = encodeEnvelope(minimalPayload({ mode: 'sandbox' }), { slot: 0 })
    expect(typeof env.savedAt).toBe('number')
    expect(env.mode).toBe('sandbox')
  })

  it('decodeSave：v3 信封往返无损', async () => {
    const raw = JSON.stringify(encodeEnvelope(minimalPayload({ day: 12 }), { slot: 1, savedAt: 999 }))
    const d = decodeSave(raw, 1)
    expect(d).not.toBeNull()
    expect(d!.source).toBe('envelope')
    expect(d!.migrated).toBe(false)
    expect(d!.slot).toBe(1)
    expect(d!.savedAt).toBe(999)
    expect(d!.payload.day).toBe(12)
    expect(d!.schemaVersion).toBe(SAVE_SCHEMA_VERSION)
  })

  it('decodeSave：v2 裸 JSON 迁移为信封（保留字段、savedAt、标记 migrated）', async () => {
    const legacy = JSON.stringify({ ...minimalPayload({ day: 9 }), savedAt: 555 })
    const d = decodeSave(legacy, 0)
    expect(d).not.toBeNull()
    expect(d!.source).toBe('legacy-v2')
    expect(d!.migrated).toBe(true)
    expect(d!.savedAt).toBe(555)
    expect(d!.payload.day).toBe(9)
    expect(d!.payload.facilities).toEqual([])
  })

  it('decodeSave：v1 老档的 phase 字段并入 phases.luna', async () => {
    const v1 = { facilities: [], resources: { power: 0 }, phase: 0.42 }
    const d = decodeSave(JSON.stringify(v1))
    expect(d!.source).toBe('legacy-v1')
    expect(d!.payload.phases).toEqual({ luna: 0.42, earth: 0.3 })
    expect('phase' in d!.payload).toBe(false)
    expect(d!.savedAt).toBeNull()
  })

  it('decodeSave：信封版本偏旧时也走迁移链', async () => {
    const oldEnvelope = JSON.stringify({
      schemaVersion: 1,
      savedAt: 100,
      slot: 0,
      mode: 'campaign',
      payload: { facilities: [], resources: { power: 0 }, phase: 0.5 },
    })
    const d = decodeSave(oldEnvelope)
    expect(d!.migrated).toBe(true)
    expect(d!.payload.phases).toEqual({ luna: 0.5, earth: 0.3 })
  })

  it.each(['', '{', 'null', '[]', '"str"', '{"foo":1}', '{"schemaVersion":3,"payload":{"resources":{}}}'])(
    'decodeSave：损坏/缺字段数据返回 null（%s）',
    (raw) => {
      expect(decodeSave(raw)).toBeNull()
    },
  )

  it('decodeSave：拒绝未来版本与非法版本，避免旧客户端误迁移未知格式', async () => {
    const envelope = (schemaVersion: number) => JSON.stringify({
      schemaVersion,
      savedAt: 100,
      slot: 0,
      mode: 'campaign',
      payload: minimalPayload(),
    })
    expect(decodeSave(envelope(SAVE_SCHEMA_VERSION + 1))).toBeNull()
    expect(decodeSave(envelope(0))).toBeNull()
    expect(decodeSave(envelope(3.5))).toBeNull()
  })

  it('migratePayload：v2 以上不再改写 payload', async () => {
    const p = minimalPayload()
    expect(migratePayload(p, 2)).toBe(p)
    expect(migratePayload(p, 3)).toBe(p)
  })
})

describe('persistence · SaveRepository（内存存储）', () => {
  function repoWith(seed: Record<string, string> = {}) {
    const storage = createMemoryStorage(seed)
    return { storage, repo: createSaveRepository(storage) }
  }

  it('write → read 往返；写入的原始值是 v3 信封', async () => {
    const { storage, repo } = repoWith()
    const env = await repo.write(0, minimalPayload({ day: 3 }), { mode: 'campaign', savedAt: 42 })
    expect(env).not.toBeNull()
    const raw = storage.getItem(STORAGE_KEYS.save)!
    expect(JSON.parse(raw).schemaVersion).toBe(SAVE_SCHEMA_VERSION)
    const d = await repo.read(0)
    expect(d!.payload.day).toBe(3)
    expect(d!.savedAt).toBe(42)
  })

  it('槽位键名：slot 0 → 默认键，slot n → earthgame-save-v2-slot{n}', async () => {
    expect(saveKeyForSlot(0)).toBe(STORAGE_KEYS.save)
    expect(saveKeyForSlot(2)).toBe(`${STORAGE_KEYS.slotPrefix}2`)
    const { storage, repo } = repoWith()
    await repo.write(2, minimalPayload({ day: 22 }))
    expect(storage.getItem('earthgame-save-v2-slot2')).toBeTruthy()
    expect(storage.getItem(STORAGE_KEYS.save)).toBeNull()
    expect((await repo.read(2))!.payload.day).toBe(22)
    expect(await repo.read(0)).toBeNull()
  })

  it('slot 0 缺档时回退 legacy v1 键', async () => {
    const { repo } = repoWith({
      [STORAGE_KEYS.legacySave]: JSON.stringify({ facilities: [], resources: { power: 5 }, day: 4 }),
    })
    const d = await repo.read(0)
    expect(d!.payload.day).toBe(4)
    expect(d!.source).toBe('legacy-v2')
  })

  it('损坏存档被隔离到 .bak 并返回 null', async () => {
    const { storage, repo } = repoWith({ [STORAGE_KEYS.save]: '{broken' })
    expect(await repo.read(0)).toBeNull()
    expect(storage.getItem(`${STORAGE_KEYS.save}.bak`)).toBe('{broken')
    expect((await repo.readMeta(0)).exists).toBe(false)
  })

  it('remove：清槽位键 + 检查点；slot 0 同时清 legacy 键', async () => {
    const { storage, repo } = repoWith({
      [STORAGE_KEYS.save]: JSON.stringify(minimalPayload()),
      [STORAGE_KEYS.legacySave]: '{}',
      [STORAGE_KEYS.prestop]: 'x',
      [STORAGE_KEYS.prestopSlot]: '0',
    })
    await repo.remove(0)
    expect(storage.getItem(STORAGE_KEYS.save)).toBeNull()
    expect(storage.getItem(STORAGE_KEYS.legacySave)).toBeNull()
    expect(storage.getItem(STORAGE_KEYS.prestop)).toBeNull()
    expect(storage.getItem(STORAGE_KEYS.prestopSlot)).toBeNull()
  })

  it('remove(slot=2) 不动默认档和 legacy 键', async () => {
    const { storage, repo } = repoWith({
      [STORAGE_KEYS.save]: JSON.stringify(minimalPayload()),
      [STORAGE_KEYS.legacySave]: '{}',
    })
    await repo.write(2, minimalPayload())
    await repo.remove(2)
    expect(storage.getItem('earthgame-save-v2-slot2')).toBeNull()
    expect(storage.getItem(STORAGE_KEYS.save)).toBeTruthy()
    expect(storage.getItem(STORAGE_KEYS.legacySave)).toBeTruthy()
  })

  it('检查点：writePrestop → hasPrestop/restorePrestop 写回槽位并返回槽号；clearPrestop 只清本槽', async () => {
    const { storage, repo } = repoWith()
    expect(await repo.hasPrestop(3)).toBe(false)
    const env = (await repo.write(3, minimalPayload({ day: 30, chapter: 5 }), { savedAt: 777 }))!
    await repo.writePrestop(3, env)
    expect(await repo.hasPrestop(3)).toBe(true)
    expect(await repo.hasPrestop()).toBe(false) // 默认查槽 0，不受槽 3 影响
    expect(storage.getItem(prestopSlotKeyForSlot(3))).toBe('3')
    storage.removeItem('earthgame-save-v2-slot3')
    const restored = await repo.restorePrestop(3)
    expect(restored).toEqual({ slot: 3, raw: expect.any(String) })
    expect((await repo.read(3))!.payload.day).toBe(30)
    await repo.clearPrestop(3)
    expect(await repo.hasPrestop(3)).toBe(false)
    expect(storage.getItem(prestopKeyForSlot(3))).toBeNull()
    expect(await repo.restorePrestop(3)).toBeNull()
  })

  it('legacy 全局检查点兼容：槽 0 键名不变；无参 restorePrestop 按 prestopSlot 归属槽写回', async () => {
    const { storage, repo } = repoWith()
    expect(await repo.hasPrestop()).toBe(false)
    const env = (await repo.write(3, minimalPayload({ day: 30, chapter: 5 }), { savedAt: 777 }))!
    storage.setItem(STORAGE_KEYS.prestop, JSON.stringify(env))
    storage.setItem(STORAGE_KEYS.prestopSlot, '3')

    expect(await repo.hasPrestop()).toBe(true)
    expect(await repo.hasPrestop(3)).toBe(true)
    expect(await repo.hasPrestop(2)).toBe(false)
    expect(await repo.restorePrestop()).toEqual({ slot: 3, raw: expect.any(String) })
    expect((await repo.read(3))!.payload.day).toBe(30)

    await repo.clearPrestop() // 默认清槽 0 / legacy 全局
    expect(await repo.hasPrestop()).toBe(false)
    expect(storage.getItem(STORAGE_KEYS.prestop)).toBeNull()
    expect(await repo.restorePrestop()).toBeNull()
  })

  it('损坏检查点不得覆盖所属槽位的正常存档', async () => {
    const { storage, repo } = repoWith()
    await repo.write(2, minimalPayload({ day: 66 }), { savedAt: 500 })
    storage.setItem(STORAGE_KEYS.prestop, '{broken')
    storage.setItem(STORAGE_KEYS.prestopSlot, '2')

    expect(await repo.restorePrestop()).toBeNull()
    expect((await repo.read(2))!.payload.day).toBe(66)
    expect(storage.getItem(`${STORAGE_KEYS.prestop}.bak`)).toBe('{broken')

    // 槽位专属损坏检查点同样隔离 .bak 且不覆盖好档
    storage.setItem(prestopKeyForSlot(2), '{broken-slot2')
    expect(await repo.restorePrestop(2)).toBeNull()
    expect((await repo.read(2))!.payload.day).toBe(66)
    expect(storage.getItem(`${prestopKeyForSlot(2)}.bak`)).toBe('{broken-slot2')
    expect(await repo.hasPrestop(2)).toBe(false)
  })

  it('检查点槽位元数据缺失时：显式 restorePrestop(slot) 写回指定槽；无参 legacy 回退信封内 slot', async () => {
    const { storage, repo } = repoWith()
    const env = (await repo.write(3, minimalPayload({ day: 33 }), { savedAt: 700 }))!
    await repo.writePrestop(3, env)
    storage.removeItem(prestopSlotKeyForSlot(3))
    storage.removeItem(saveKeyForSlot(3))

    expect(await repo.restorePrestop(3)).toEqual({ slot: 3, raw: expect.any(String) })
    expect((await repo.read(3))!.payload.day).toBe(33)
    expect(await repo.readRaw(0)).toBeNull()

    // legacy 全局 + 无 prestopSlot 元数据 → 无参 restorePrestop 使用信封 slot=3
    storage.setItem(STORAGE_KEYS.prestop, JSON.stringify(env))
    storage.removeItem(saveKeyForSlot(3))
    expect(await repo.restorePrestop()).toEqual({ slot: 3, raw: expect.any(String) })
    expect((await repo.read(3))!.payload.day).toBe(33)
  })

  it('readMeta：存在 / 缺失 / 旧档三种情况', async () => {
    const { repo } = repoWith({
      [STORAGE_KEYS.save]: JSON.stringify({
        ...minimalPayload({ chapter: 4, day: 88 }),
        savedAt: 123,
      }),
    })
    const meta = await repo.readMeta(0)
    expect(meta).toMatchObject({
      exists: true,
      chapter: 4,
      day: 88,
      mode: 'campaign',
      started: true,
      savedAt: 123,
      schemaVersion: SAVE_SCHEMA_VERSION,
    })
    expect(await repo.readMeta(1)).toEqual({ exists: false, slot: 1 })
  })

  it('exportSlot / importSlot：导出 v3 信封，导入写进目标槽位；坏数据拒绝', async () => {
    const { storage, repo } = repoWith({
      [STORAGE_KEYS.save]: JSON.stringify({ ...minimalPayload({ day: 15 }), savedAt: 200 }),
    })
    const exported = (await repo.exportSlot(0))!
    expect(JSON.parse(exported).schemaVersion).toBe(SAVE_SCHEMA_VERSION)
    expect(JSON.parse(exported).slot).toBe(0)

    const res = await repo.importSlot(exported, 2)
    expect(res).toEqual({ ok: true, slot: 2 })
    expect((await repo.read(2))!.payload.day).toBe(15)
    expect(storage.getItem('earthgame-save-v2-slot2')).toBeTruthy()

    const bad = await repo.importSlot('not-json', 2)
    expect(bad.ok).toBe(false)
    expect(bad.error).toBeTruthy()
    expect((await repo.importSlot('{"facilities":[]}', 2)).ok).toBe(false)
  })

  it('importSlot：在 JSON.parse 前拒绝超长输入', async () => {
    const { repo } = repoWith()
    const result = await repo.importSlot(' '.repeat(MAX_SAVE_IMPORT_LENGTH + 1))
    expect(result).toEqual({ ok: false, error: '存档文件过大（上限 5 MB）' })
  })

  it('write 失败（配额/隐私模式抛错）返回 null 而不抛异常', async () => {
    const failing: KeyValueStorage = {
      getItem: () => null,
      setItem: () => {
        throw new Error('QuotaExceededError')
      },
      removeItem: () => {},
    }
    const repo = createSaveRepository(failing)
    expect(await repo.write(0, minimalPayload())).toBeNull()
    expect(await repo.importSlot(JSON.stringify(minimalPayload()))).toEqual({
      ok: false,
      error: '写入存储失败（空间不足或存储不可用）',
    })
  })
  it('仓库统一等待异步存储，避免桌面文件写入尚未完成就返回成功', async () => {
    const map = new Map<string, string>()
    const storage: KeyValueStorage = {
      getItem: async (key) => map.get(key) ?? null,
      setItem: async (key, value) => {
        await new Promise((resolve) => setTimeout(resolve, 5))
        map.set(key, value)
      },
      removeItem: async (key) => {
        map.delete(key)
      },
    }
    const repo = createSaveRepository(storage)
    expect(await repo.write(0, minimalPayload({ day: 44 }), { savedAt: 123 })).not.toBeNull()
    expect(await repo.read(0)).toMatchObject({ savedAt: 123, payload: { day: 44 } })
  })
})

describe('persistence · restoreGameState（读档归一）', () => {
  const base = (): GameState => freshInitial()

  it('最小 payload 用新档默认值补齐，并强制停在标题屏（started=false / speed=0）', async () => {
    const decoded = decodeSave(
      JSON.stringify({ schemaVersion: 3, savedAt: null, slot: 0, mode: 'campaign', payload: minimalPayload({ started: true, speed: 4 }) }),
    )!
    const { state, offlineReport } = restoreGameState(decoded, base())
    expect(state.started).toBe(false)
    expect(state.speed).toBe(0)
    expect(state.buildDefId).toBeNull()
    expect(state.day).toBe(7)
    expect(state.mode).toBe('campaign')
    expect(offlineReport).toBeNull()
    expect(state.capacities).toEqual(computeCapacities(state))
  })

  it('缺 buildQueue 的老档把半成品设施补成队列任务', async () => {
    const building = Object.entries(BUILDING_MAP).find(([, def]) => (def.phases ?? 1) > 1)
    expect(building).toBeTruthy()
    const [defId, def] = building!
    const half: Facility = {
      uid: 'h1',
      defId,
      planet: def.planet,
      gx: 0,
      gy: 0,
      level: 1,
      phase: 1,
      active: false,
    }
    // 先取一份合法新档设施表，再追加一座施工中的 L1 设施（旧档没有 buildQueue 字段）
    const newState = buildState('campaign', false)
    const decoded = decodeSave(
      JSON.stringify({
        facilities: [...newState.facilities, half],
        resources: newState.resources,
        mode: 'campaign',
      }),
    )!
    const { state } = restoreGameState(decoded, base())
    expect(state.buildQueue.length).toBeGreaterThanOrEqual(1)
    expect(state.buildSeq).toBeGreaterThanOrEqual(2)
  })

  it('有 savedAt 且离线 ≥ 60s → 结算离线收益并写回 offlineReport', async () => {
    const now = 10_000_000
    const decoded = decodeSave(
      JSON.stringify({
        schemaVersion: 3,
        savedAt: now - 5 * 60 * 1000,
        slot: 0,
        mode: 'campaign',
        payload: minimalPayload(),
      }),
    )!
    const { state, offlineReport } = restoreGameState(decoded, base(), now)
    expect(offlineReport).not.toBeNull()
    expect(offlineReport!.awaySeconds).toBe(300)
    expect(state.offlineReport).toBe(offlineReport)
  })

  it('缺 savedAt（v1 老档）→ 不结算离线收益（不凭空发收益）', async () => {
    const decoded = decodeSave(JSON.stringify({ facilities: [], resources: { power: 0 } }))!
    const { state, offlineReport } = restoreGameState(decoded, base(), 10_000_000)
    expect(offlineReport).toBeNull()
    expect(state.offlineReport).toBeNull()
  })
})