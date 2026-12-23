import { describe, expect, it } from 'vitest'
import { createSaveRepository, prevSaveKeyForSlot, restoreGameState, saveKeyForSlot, sanitizeSavePayload } from '..'
import { freshInitial } from '../../store/initial'
import type { KeyValueStorage } from '../storage'

function makeMemStorage(seed: Record<string, string> = {}) {
  const map = new Map<string, string>(Object.entries(seed))
  const storage: KeyValueStorage = {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      map.set(k, v)
    },
    removeItem: (k) => {
      map.delete(k)
    },
  }
  return { map, storage }
}

describe('阶段 CU · 外部存档白名单清洗与防注入', () => {
  it('剥离 UI 瞬态 / 非白名单 / __proto__ 字段，绝不把 settingsOpen/cinematic 注入 GameState', () => {
    const raw = {
      facilities: [],
      resources: { he3: 100, credits: 50 },
      day: 12,
      settingsOpen: true,
      systemOpen: true,
      gameState: 'PAUSED',
      cinematic: { kind: 'departure' },
      started: false,
      offlineReport: { fake: 1 },
      constructor: 'bad',
    }
    const clean = sanitizeSavePayload(raw)!
    expect(clean).not.toBeNull()
    const keys = Object.keys(clean)
    for (const bad of ['settingsOpen', 'systemOpen', 'gameState', 'cinematic', 'started', 'offlineReport', 'constructor']) {
      expect(keys).not.toContain(bad)
    }
    expect(clean.day).toBe(12)
    expect(clean.resources?.he3).toBe(100)
  })

  it('拒绝非有限数值（1e999 解析为 Infinity）、负数越界、非数组 log 与 null 设施元素', () => {
    // 通过 JSON.parse 构造真实的 Infinity（字面量 Infinity 不是合法 JSON，1e999 才是真实攻击载荷）
    const evilJson = '{"facilities":[null,"bad",{"uid":"f1","defId":"solar"}],"resources":{"he3":100,"credits":1e999},"day":-99,"speed":999,"chapter":0,"planet":"mars","log":123}'
    const decodedRaw: unknown = JSON.parse(evilJson)
    const clean = sanitizeSavePayload(decodedRaw)!
    expect(clean).not.toBeNull()
    expect(clean.facilities).toHaveLength(1)
    expect(clean.facilities?.[0].uid).toBe('f1')
    expect(Number.isFinite(clean.resources?.credits)).toBe(false) // credits 含 Infinity 被剔除，不在表里
    expect(clean.resources?.credits).toBeUndefined()
    expect(clean.resources?.he3).toBe(100)
    expect(clean.day).toBeUndefined() // -99 越界被剔除，由读档底座补默认 1
    expect(clean.speed).toBeUndefined()
    expect(clean.chapter).toBeUndefined()
    expect(clean.planet).toBeUndefined()
    expect(clean.log).toBeUndefined() // 非数组被剔除，防止后续 log.slice 抛 TypeError
  })

  it('保留合法电力负值（赤字）与合法 speed 档位，核心字段缺失返回 null', () => {
    const clean = sanitizeSavePayload({ facilities: [], resources: { power: -42.5, he3: 10 }, speed: 4, day: 88.7, mode: 'sandbox' })!
    expect(clean.resources?.power).toBe(-42.5)
    expect(clean.speed).toBe(4)
    expect(clean.day).toBe(88)
    expect(clean.mode).toBe('sandbox')
    expect(sanitizeSavePayload(null)).toBeNull()
    expect(sanitizeSavePayload({ resources: { he3: 1 } })).toBeNull()
    expect(sanitizeSavePayload({ facilities: [], resources: { he3: JSON.parse('1e999') as number } })).toBeNull()
  })

  it('restoreGameState 双保险：即便存储里的 payload 被手工污染，还原后的 GameState 也干净安全', () => {
    const polluted = {
      facilities: [],
      resources: { ...freshInitial().resources, he3: 200 },
      day: -500,
      settingsOpen: true,
      cinematic: { kind: 'departure' },
      gameState: 'PAUSED',
      log: 12345,
    } as unknown as Parameters<typeof restoreGameState>[0]['payload']
    const { state } = restoreGameState(
      { payload: polluted, savedAt: null, schemaVersion: 3, source: 'envelope', slot: 1, mode: 'campaign', migrated: false },
      freshInitial(),
    )
    // settingsOpen / systemOpen / cinematic / gameState 均属 SessionState；恶意注入键已被白名单彻底剔除
    expect('settingsOpen' in state).toBe(false)
    expect('systemOpen' in state).toBe(false)
    expect('cinematic' in state).toBe(false)
    expect('gameState' in state).toBe(false)
    expect(state.day).toBeGreaterThanOrEqual(1)
    expect(Array.isArray(state.log)).toBe(true)
  })
})

describe('阶段 CU · saveRepo 覆盖前备份、撤销回滚与导入清洗', () => {
  it('backupBeforeOverwrite → 覆盖 → restorePrevious 完整回滚原档，回滚后清理 .prev', async () => {
    const { storage, map } = makeMemStorage()
    const repo = createSaveRepository(storage)
    const s0 = freshInitial()
    await repo.write(2, { ...s0, facilities: s0.facilities }, { savedAt: 1000, mode: 'campaign' })
    await repo.importSlot(JSON.stringify({ facilities: s0.facilities, resources: s0.resources, day: 50 }), 2)
    const beforeRaw = map.get(saveKeyForSlot(2))

    expect(await repo.hasPreviousBackup(2)).toBe(false)
    expect(await repo.backupBeforeOverwrite(2)).toBe(true)
    expect(await repo.hasPreviousBackup(2)).toBe(true)

    // 覆盖成第 90 天
    await repo.importSlot(JSON.stringify({ facilities: s0.facilities, resources: s0.resources, day: 90 }), 2)
    expect(map.get(saveKeyForSlot(2))).not.toBe(beforeRaw)

    // 撤销覆盖
    expect(await repo.restorePrevious(2)).toBe(true)
    expect(map.get(saveKeyForSlot(2))).toBe(beforeRaw)
    expect(await repo.hasPreviousBackup(2)).toBe(false)
    // 已无备份再撤销 → false，原档不动
    expect(await repo.restorePrevious(2)).toBe(false)
  })

  it('坏备份绝不覆盖玩家当前可用存档', async () => {
    const { storage, map } = makeMemStorage()
    const repo = createSaveRepository(storage)
    await repo.importSlot(JSON.stringify({ facilities: [], resources: { he3: 999 } }), 1)
    const currentRaw = map.get(saveKeyForSlot(1))
    map.set(prevSaveKeyForSlot(1), '{broken-prev-json')
    expect(await repo.hasPreviousBackup(1)).toBe(false)
    expect(await repo.restorePrevious(1)).toBe(false)
    expect(map.get(saveKeyForSlot(1))).toBe(currentRaw)
  })

  it('importSlot 写入前自动清洗恶意字段，目标槽已有存档在坏档导入时保持原样', async () => {
    const { storage, map } = makeMemStorage()
    const repo = createSaveRepository(storage)
    const r1 = await repo.importSlot(
      '{"facilities":[],"resources":{"he3":888},"day":66,"settingsOpen":true,"cinematic":{"kind":"x"}}',
      3,
    )
    expect(r1.ok).toBe(true)
    const stored = JSON.parse(map.get(saveKeyForSlot(3))!)
    expect(stored.payload.day).toBe(66)
    expect('settingsOpen' in stored.payload).toBe(false)
    expect('cinematic' in stored.payload).toBe(false)

    // 坏档导入返回 ok=false，且槽 3 原档不变
    const r2 = await repo.importSlot('{"broken":1}', 3)
    expect(r2.ok).toBe(false)
    expect(JSON.parse(map.get(saveKeyForSlot(3))!).payload.day).toBe(66)
  })
})
