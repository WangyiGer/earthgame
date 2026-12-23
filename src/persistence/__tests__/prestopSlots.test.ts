import { describe, expect, it } from 'vitest'
import { DESKTOP_MIGRATION_KEYS } from '../index'
import { createSaveRepository } from '../repository'
import {
  STORAGE_KEYS,
  prestopKeyForSlot,
  prestopSlotKeyForSlot,
  saveKeyForSlot,
  type SavePayload,
} from '../schema'
import { createMemoryStorage } from '../storage'

function payload(over: Partial<SavePayload> = {}): SavePayload {
  return {
    facilities: [],
    resources: { power: 0, powerEarth: 0, he3: 20, water: 10, alloy: 500, components: 100, crew: 0, credits: 1000 },
    day: 5,
    chapter: 1,
    mode: 'campaign',
    ...over,
  }
}

describe('CT-A 槽位级 prestop 键与迁移键', () => {
  it('槽 0 键名与旧键完全一致；非 0 整数槽独立命名；异常值回退基础键', () => {
    expect(prestopKeyForSlot(0)).toBe('earthgame-save-v2-prestop')
    expect(prestopKeyForSlot(0)).toBe(STORAGE_KEYS.prestop)
    expect(prestopSlotKeyForSlot(0)).toBe(STORAGE_KEYS.prestopSlot)
    expect(prestopKeyForSlot(1)).toBe(`${STORAGE_KEYS.prestop}-1`)
    expect(prestopSlotKeyForSlot(2)).toBe(`${STORAGE_KEYS.prestopSlot}-2`)
    expect(prestopKeyForSlot(0.5)).toBe(STORAGE_KEYS.prestop)
    expect(prestopSlotKeyForSlot(NaN)).toBe(STORAGE_KEYS.prestopSlot)
  })

  it('STORAGE_KEYS 追加 CT-B 所需的三个精确键值', () => {
    expect(STORAGE_KEYS.mouseSensitivity).toBe('earthgame-mouse-sensitivity')
    expect(STORAGE_KEYS.musicVolume).toBe('earthgame-music-volume')
    expect(STORAGE_KEYS.sfxVolume).toBe('earthgame-sfx-volume')
  })

  it('DESKTOP_MIGRATION_KEYS 覆盖 0..3 全部 prestop / prestopSlot 键且去重', () => {
    for (const slot of [0, 1, 2, 3]) {
      expect(DESKTOP_MIGRATION_KEYS).toContain(prestopKeyForSlot(slot))
      expect(DESKTOP_MIGRATION_KEYS).toContain(prestopSlotKeyForSlot(slot))
    }
    expect(new Set(DESKTOP_MIGRATION_KEYS).size).toBe(DESKTOP_MIGRATION_KEYS.length)
  })
})

describe('CT-A repository 槽位级检查点隔离与 legacy 回退', () => {
  it('槽 0 与槽 1 各自写 prestop 互不覆盖，hasPrestop / clearPrestop / remove 只作用于指定槽', async () => {
    const storage = createMemoryStorage()
    const repo = createSaveRepository(storage)
    await repo.write(0, payload({ day: 10 }), { savedAt: 100 })
    await repo.write(1, payload({ day: 20 }), { savedAt: 200 })
    const env0 = (await repo.read(0))!
    const env1 = (await repo.read(1))!
    await repo.writePrestop(0, {
      schemaVersion: env0.schemaVersion,
      savedAt: 101,
      slot: 0,
      mode: 'campaign',
      payload: { ...env0.payload, day: 11, chapter: 5 },
    })
    await repo.writePrestop(1, {
      schemaVersion: env1.schemaVersion,
      savedAt: 201,
      slot: 1,
      mode: 'campaign',
      payload: { ...env1.payload, day: 21, chapter: 5 },
    })

    expect(storage.getItem(STORAGE_KEYS.prestop)).toBeTruthy() // 槽 0 沿用历史键
    expect(storage.getItem(STORAGE_KEYS.prestopSlot)).toBe('0')
    expect(storage.getItem(prestopSlotKeyForSlot(1))).toBe('1')
    expect(await repo.hasPrestop(0)).toBe(true)
    expect(await repo.hasPrestop(1)).toBe(true)
    expect(await repo.hasPrestop(2)).toBe(false)

    // 清槽 1：槽 0 毫发无损
    await repo.clearPrestop(1)
    expect(await repo.hasPrestop(1)).toBe(false)
    expect(await repo.hasPrestop(0)).toBe(true)
    expect(storage.getItem(STORAGE_KEYS.prestop)).toBeTruthy()

    // 重写槽 1 后删槽 1 存档：槽 0 的检查点与存档都保留
    await repo.writePrestop(1, {
      schemaVersion: 3,
      savedAt: 202,
      slot: 1,
      mode: 'campaign',
      payload: payload({ day: 22, chapter: 5 }),
    })
    expect(await repo.hasPrestop(1)).toBe(true)
    await repo.remove(1)
    expect(await repo.hasPrestop(1)).toBe(false)
    expect(await repo.read(1)).toBeNull()
    expect(await repo.hasPrestop(0)).toBe(true)
    expect((await repo.read(0))!.payload.day).toBe(10)

    // 删槽 0 不影响已重建的槽 1 检查点
    await repo.writePrestop(1, {
      schemaVersion: 3,
      savedAt: 203,
      slot: 1,
      mode: 'campaign',
      payload: payload({ day: 23, chapter: 5 }),
    })
    await repo.remove(0)
    expect(await repo.hasPrestop(0)).toBe(false)
    expect(await repo.hasPrestop(1)).toBe(true)
  })

  it('restorePrestop(1) 只写回槽 1 存档键，绝不改动槽 0 存档内容', async () => {
    const storage = createMemoryStorage()
    const repo = createSaveRepository(storage)
    await repo.write(0, payload({ day: 99 }), { savedAt: 900 })
    const slot0Before = storage.getItem(saveKeyForSlot(0))!

    const env1 = (await repo.write(1, payload({ day: 41.5, chapter: 5 }), { savedAt: 1000 }))!
    await repo.writePrestop(1, env1)
    // 槽 1 后续存档推进到 CH.6
    await repo.write(1, payload({ day: 45, chapter: 6 }), { savedAt: 2000 })

    const restored = await repo.restorePrestop(1)
    expect(restored).toEqual({ slot: 1, raw: expect.any(String) })
    expect((await repo.read(1))!.payload.day).toBe(41.5)
    expect((await repo.read(1))!.payload.chapter).toBe(5)
    expect(storage.getItem(saveKeyForSlot(0))).toBe(slot0Before)
  })

  it('legacy 全局检查点按归属回退：只被归属槽读取、恢复与清除，不误伤槽 0', async () => {
    const storage = createMemoryStorage()
    const repo = createSaveRepository(storage)
    await repo.write(0, payload({ day: 7 }), { savedAt: 700 })
    await repo.write(2, payload({ day: 60 }), { savedAt: 800 })

    // 模拟旧版本写入的全局 legacy 检查点，归属槽 2
    const legacyEnv = (await repo.read(2))!
    storage.setItem(STORAGE_KEYS.prestop, JSON.stringify(legacyEnv))
    storage.setItem(STORAGE_KEYS.prestopSlot, '2')

    expect(await repo.hasPrestop(2)).toBe(true)
    expect(await repo.hasPrestop(1)).toBe(false)
    // 归属其他槽时 clearPrestop(1) 不清 legacy
    await repo.clearPrestop(1)
    expect(storage.getItem(STORAGE_KEYS.prestop)).toBeTruthy()
    // remove(1) 也不动归属槽 2 的 legacy 检查点
    await repo.remove(1)
    expect(storage.getItem(STORAGE_KEYS.prestop)).toBeTruthy()
    expect(await repo.hasPrestop(2)).toBe(true)

    // 恢复归属槽 2：写回槽 2 主档，不动槽 0
    expect(await repo.restorePrestop(2)).toEqual({ slot: 2, raw: expect.any(String) })
    expect((await repo.read(2))!.payload.day).toBe(60)
    expect((await repo.read(0))!.payload.day).toBe(7)

    // 归属本槽时 clearPrestop(2) 清掉 legacy
    await repo.clearPrestop(2)
    expect(storage.getItem(STORAGE_KEYS.prestop)).toBeNull()
    expect(storage.getItem(STORAGE_KEYS.prestopSlot)).toBeNull()

    // legacy 归属槽 2 且损坏：restorePrestop(2) 隔离 .bak，不覆盖槽 2 好档，并清理 legacy
    await repo.write(2, payload({ day: 66 }), { savedAt: 900 })
    storage.setItem(STORAGE_KEYS.prestop, '{corrupt-legacy')
    storage.setItem(STORAGE_KEYS.prestopSlot, '2')
    expect(await repo.restorePrestop(2)).toBeNull()
    expect((await repo.read(2))!.payload.day).toBe(66)
    expect(storage.getItem(`${STORAGE_KEYS.prestop}.bak`)).toBe('{corrupt-legacy')
    expect(storage.getItem(STORAGE_KEYS.prestop)).toBeNull()
    expect(await repo.hasPrestop(2)).toBe(false)
  })
})
