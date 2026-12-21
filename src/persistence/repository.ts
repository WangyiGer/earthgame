/**
 * 持久化层 · SaveRepository —— 存档 / 检查点 / 元信息 / 导入导出的唯一出入口
 * ==================================================================
 * store 与 UI 都不再直接碰 localStorage：读写走这里，键名走 schema.ts 的登记表。
 * 写入统一为 v3 信封；读取自动兼容 v1/v2 裸 JSON；损坏存档会被挪到 `.bak` 键隔离。
 */
import type { GameMode } from '../game/types'
import { decodeSave, encodeEnvelope } from './migrations'
import {
  LEGACY_SAVE_KEYS,
  STORAGE_KEYS,
  saveKeyForSlot,
  type DecodedSave,
  type SaveEnvelope,
  type SaveMeta,
  type SavePayload,
} from './schema'
import type { KeyValueStorage } from './storage'

export interface WriteSaveOptions {
  savedAt?: number
  mode?: GameMode
}

export interface ImportResult {
  ok: boolean
  slot?: number
  error?: string
}

export interface SaveRepository {
  /** 读原始字符串（slot 0 会回退 legacy v1 键） */
  readRaw(slot?: number): string | null
  /** 读档：解码 + 迁移；损坏数据隔离到 .bak 并返回 null */
  read(slot?: number): DecodedSave | null
  /** 写档：payload → v3 信封 → 写入槽位键；失败（配额/隐私模式）返回 null */
  write(slot: number, payload: SavePayload, opts?: WriteSaveOptions): SaveEnvelope | null
  /** 删档：槽位键 + 检查点；slot 0 同时清 legacy 键 */
  remove(slot?: number): void
  /** 停转前检查点：写入 / 清除 / 恢复 / 是否已锚定（§CJ-2：一份战役只锚一次，不再逐次刷新） */
  writePrestop(slot: number, envelope: SaveEnvelope): void
  hasPrestop(): boolean
  clearPrestop(): void
  restorePrestop(): { slot: number; raw: string } | null
  /** 标题屏元信息（失败/不存在 → { exists:false }） */
  readMeta(slot?: number): SaveMeta
  /** 导出：当前槽位 → v3 信封 JSON 字符串（旧档自动升级后导出） */
  exportSlot(slot?: number): string | null
  /** 导入：校验收到的 JSON → 写入目标槽位（默认 slot 0） */
  importSlot(json: string, slot?: number): ImportResult
}

export function createSaveRepository(storage: KeyValueStorage): SaveRepository {
  const readRaw = (slot = 0): string | null => {
    try {
      const raw = storage.getItem(saveKeyForSlot(slot))
      if (raw) return raw
      if (!slot) {
        for (const k of LEGACY_SAVE_KEYS) {
          const legacy = storage.getItem(k)
          if (legacy) return legacy
        }
      }
      return null
    } catch {
      return null
    }
  }

  const read = (slot = 0): DecodedSave | null => {
    const raw = readRaw(slot)
    if (!raw) return null
    const decoded = decodeSave(raw, slot)
    if (!decoded) {
      // 损坏存档隔离：不阻塞启动，也不静默覆盖玩家原来的数据
      try {
        storage.setItem(`${saveKeyForSlot(slot)}.bak`, raw)
      } catch {
        /* 存不下备份也不影响降级 */
      }
    }
    return decoded
  }

  const write = (slot: number, payload: SavePayload, opts: WriteSaveOptions = {}): SaveEnvelope | null => {
    const envelope = encodeEnvelope(payload, { slot, ...opts })
    try {
      storage.setItem(saveKeyForSlot(slot), JSON.stringify(envelope))
      return envelope
    } catch {
      return null
    }
  }

  const clearPrestop = (): void => {
    try {
      storage.removeItem(STORAGE_KEYS.prestop)
      storage.removeItem(STORAGE_KEYS.prestopSlot)
    } catch {
      /* ignore */
    }
  }

  const hasPrestop = (): boolean => {
    try {
      return storage.getItem(STORAGE_KEYS.prestop) !== null
    } catch {
      return false
    }
  }

  const remove = (slot = 0): void => {
    try {
      storage.removeItem(saveKeyForSlot(slot))
      if (!slot) {
        for (const k of LEGACY_SAVE_KEYS) storage.removeItem(k)
      }
    } catch {
      /* ignore */
    }
    clearPrestop()
  }

  const writePrestop = (slot: number, envelope: SaveEnvelope): void => {
    try {
      storage.setItem(STORAGE_KEYS.prestop, JSON.stringify(envelope))
      storage.setItem(STORAGE_KEYS.prestopSlot, String(slot))
    } catch {
      /* 检查点写失败不打断游戏 */
    }
  }

  const restorePrestop = (): { slot: number; raw: string } | null => {
    try {
      const raw = storage.getItem(STORAGE_KEYS.prestop)
      if (!raw) return null
      const slotRaw = storage.getItem(STORAGE_KEYS.prestopSlot)
      const slot = slotRaw === null ? 0 : Number(slotRaw) || 0
      // 把检查点写回所属槽位，再走既有 read/restore 迁移与离线结算，避免复制第二套反序列化逻辑
      storage.setItem(saveKeyForSlot(slot), raw)
      return { slot, raw }
    } catch {
      return null
    }
  }

  const readMeta = (slotArg?: number): SaveMeta => {
    const slot = slotArg ?? 0
    const decoded = decodeSave(readRaw(slot), slot)
    if (!decoded) return { exists: false, slot: slotArg }
    const p = decoded.payload
    return {
      exists: true,
      slot,
      chapter: typeof p.chapter === 'number' ? p.chapter : 1,
      day: typeof p.day === 'number' ? p.day : 1,
      mode: decoded.mode,
      started: p.started !== false,
      savedAt: decoded.savedAt ?? undefined,
      schemaVersion: decoded.schemaVersion,
    }
  }

  const exportSlot = (slot = 0): string | null => {
    const decoded = read(slot)
    if (!decoded) return null
    const envelope = encodeEnvelope(decoded.payload, {
      slot,
      savedAt: decoded.savedAt ?? Date.now(),
      mode: decoded.mode,
    })
    return JSON.stringify(envelope, null, 2)
  }

  const importSlot = (json: string, slot = 0): ImportResult => {
    const decoded = decodeSave(json, slot)
    if (!decoded) return { ok: false, error: '存档数据无法解析或缺少必要字段' }
    const written = write(slot, decoded.payload, {
      savedAt: decoded.savedAt ?? Date.now(),
      mode: decoded.mode,
    })
    if (!written) return { ok: false, error: '写入存储失败（空间不足或被浏览器拒绝）' }
    return { ok: true, slot }
  }

  return {
    readRaw,
    read,
    write,
    remove,
    writePrestop,
    hasPrestop,
    clearPrestop,
    restorePrestop,
    readMeta,
    exportSlot,
    importSlot,
  }
}