/**
 * 持久化层 · SaveRepository —— 存档 / 检查点 / 元信息 / 导入导出的唯一出入口
 * ==================================================================
 * store 与 UI 都不再直接碰 localStorage：读写走这里，键名走 schema.ts 的登记表。
 * 写入统一为 v3 信封；读取自动兼容 v1/v2 裸 JSON；损坏存档会被隔离到 .bak。
 * Web 存储是同步的，Tauri 文件存储是异步的，仓库层统一 await。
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

/** 外部存档导入上限：正常存档远低于该值，先在解析前阻断异常大输入。 */
export const MAX_SAVE_IMPORT_LENGTH = 5_000_000

/** 槽位哨兵：作为 slotHint 传给 decodeSave，用来识别「信封里没有 slot 字段」 */
const UNKNOWN_SLOT = -1

/** 槽位号必须是 0 起的整数；其余（NaN / 负数 / 小数）一律视为未知 */
function toSlot(v: unknown): number | null {
  return typeof v === 'number' && Number.isInteger(v) && v >= 0 ? v : null
}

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
  readRaw(slot?: number): Promise<string | null>
  /** 读档：解码 + 迁移；损坏数据隔离到 .bak 并返回 null */
  read(slot?: number): Promise<DecodedSave | null>
  /** 写档：payload → v3 信封 → 写入槽位键；失败返回 null */
  write(slot: number, payload: SavePayload, opts?: WriteSaveOptions): Promise<SaveEnvelope | null>
  /** 删档：槽位键 + 检查点；slot 0 同时清 legacy 键 */
  remove(slot?: number): Promise<void>
  /** 停转前检查点：写入 / 清除 / 恢复 / 是否已锚定 */
  writePrestop(slot: number, envelope: SaveEnvelope): Promise<void>
  hasPrestop(): Promise<boolean>
  clearPrestop(): Promise<void>
  restorePrestop(): Promise<{ slot: number; raw: string } | null>
  /** 标题屏元信息（失败/不存在 → { exists:false }） */
  readMeta(slot?: number): Promise<SaveMeta>
  /** 导出：当前槽位 → v3 信封 JSON 字符串（旧档自动升级后导出） */
  exportSlot(slot?: number): Promise<string | null>
  /** 导入：校验收到的 JSON → 写入目标槽位（默认 slot 0） */
  importSlot(json: string, slot?: number): Promise<ImportResult>
}

export function createSaveRepository(storage: KeyValueStorage): SaveRepository {
  const readRaw = async (slot = 0): Promise<string | null> => {
    try {
      const raw = await storage.getItem(saveKeyForSlot(slot))
      if (raw) return raw
      if (!slot) {
        for (const k of LEGACY_SAVE_KEYS) {
          const legacy = await storage.getItem(k)
          if (legacy) return legacy
        }
      }
      return null
    } catch {
      return null
    }
  }

  const read = async (slot = 0): Promise<DecodedSave | null> => {
    const raw = await readRaw(slot)
    if (!raw) return null
    const decoded = decodeSave(raw, slot)
    if (!decoded) {
      // 损坏存档隔离：不阻塞启动，也不静默覆盖玩家原来的数据
      try {
        await storage.setItem(`${saveKeyForSlot(slot)}.bak`, raw)
      } catch {
        /* 存不下备份也不影响降级 */
      }
    }
    return decoded
  }

  const write = async (slot: number, payload: SavePayload, opts: WriteSaveOptions = {}): Promise<SaveEnvelope | null> => {
    const envelope = encodeEnvelope(payload, { slot, ...opts })
    try {
      await storage.setItem(saveKeyForSlot(slot), JSON.stringify(envelope))
      return envelope
    } catch {
      return null
    }
  }

  const clearPrestop = async (): Promise<void> => {
    try {
      await storage.removeItem(STORAGE_KEYS.prestop)
      await storage.removeItem(STORAGE_KEYS.prestopSlot)
    } catch {
      /* ignore */
    }
  }

  const hasPrestop = async (): Promise<boolean> => {
    try {
      return (await storage.getItem(STORAGE_KEYS.prestop)) !== null
    } catch {
      return false
    }
  }

  /** 不可用的检查点：挪到 .bak 隔离并清除，避免 hasPrestop 永久拦住后续新检查点 */
  const quarantinePrestop = async (raw: string): Promise<void> => {
    try {
      await storage.setItem(`${STORAGE_KEYS.prestop}.bak`, raw)
    } catch {
      /* 存不下备份也不影响降级 */
    }
    await clearPrestop()
  }

  const remove = async (slot = 0): Promise<void> => {
    try {
      await storage.removeItem(saveKeyForSlot(slot))
      if (!slot) {
        for (const k of LEGACY_SAVE_KEYS) await storage.removeItem(k)
      }
    } catch {
      /* ignore */
    }
    await clearPrestop()
  }

  const writePrestop = async (slot: number, envelope: SaveEnvelope): Promise<void> => {
    try {
      await storage.setItem(STORAGE_KEYS.prestop, JSON.stringify(envelope))
      await storage.setItem(STORAGE_KEYS.prestopSlot, String(slot))
    } catch {
      /* 检查点写失败不打断游戏 */
    }
  }

  const restorePrestop = async (): Promise<{ slot: number; raw: string } | null> => {
    try {
      const raw = await storage.getItem(STORAGE_KEYS.prestop)
      if (!raw) return null
      // 先校验再写回：损坏的检查点绝不能覆盖所属槽位里仍然完好的存档。
      const decoded = decodeSave(raw, UNKNOWN_SLOT)
      const slotRaw = await storage.getItem(STORAGE_KEYS.prestopSlot)
      const slot = toSlot(slotRaw === null ? NaN : Number(slotRaw)) ?? toSlot(decoded?.slot)
      if (!decoded || slot === null) {
        await quarantinePrestop(raw)
        return null
      }
      await storage.setItem(saveKeyForSlot(slot), raw)
      return { slot, raw }
    } catch {
      return null
    }
  }

  const readMeta = async (slotArg?: number): Promise<SaveMeta> => {
    const slot = slotArg ?? 0
    const decoded = decodeSave(await readRaw(slot), slot)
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

  const exportSlot = async (slot = 0): Promise<string | null> => {
    const decoded = await read(slot)
    if (!decoded) return null
    const envelope = encodeEnvelope(decoded.payload, {
      slot,
      savedAt: decoded.savedAt ?? Date.now(),
      mode: decoded.mode,
    })
    return JSON.stringify(envelope, null, 2)
  }

  const importSlot = async (json: string, slot = 0): Promise<ImportResult> => {
    if (json.length > MAX_SAVE_IMPORT_LENGTH) {
      return { ok: false, error: '存档文件过大（上限 5 MB）' }
    }
    const decoded = decodeSave(json, slot)
    if (!decoded) return { ok: false, error: '存档数据无法解析或缺少必要字段' }
    const written = await write(slot, decoded.payload, {
      savedAt: decoded.savedAt ?? Date.now(),
      mode: decoded.mode,
    })
    if (!written) return { ok: false, error: '写入存储失败（空间不足或存储不可用）' }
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
