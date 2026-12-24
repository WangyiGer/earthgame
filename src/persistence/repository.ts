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
  prestopKeyForSlot,
  prestopSlotKeyForSlot,
  prevSaveKeyForSlot,
  saveKeyForSlot,
  type DecodedSave,
  type SaveEnvelope,
  type SaveMeta,
  type SavePayload,
} from './schema'
import { sanitizeSavePayload } from './sanitize'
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
  /** 删档：槽位键 + 本槽检查点；slot 0 同时清 legacy 键 */
  remove(slot?: number): Promise<void>
  /** 停转前检查点：按槽写入 / 清除 / 恢复 / 是否已锚定（无参默认槽 0 并兼容 legacy 全局键） */
  writePrestop(slot: number, envelope: SaveEnvelope): Promise<void>
  hasPrestop(slot?: number): Promise<boolean>
  clearPrestop(slot?: number): Promise<void>
  /** 恢复检查点：默认写回目标槽主档（兼容原契约）；opts.writeBack=false 时只读返回检查点原文，绝不写主档 */
  restorePrestop(slot?: number, opts?: { writeBack?: boolean }): Promise<{ slot: number; raw: string } | null>
  /** 标题屏元信息（失败/不存在 → { exists:false }） */
  readMeta(slot?: number): Promise<SaveMeta>
  /** 导出：当前槽位 → v3 信封 JSON 字符串（旧档自动升级后导出） */
  exportSlot(slot?: number): Promise<string | null>
  /** 导入：校验收到的 JSON + 白名单清洗 → 写入目标槽位（默认 slot 0） */
  importSlot(json: string, slot?: number): Promise<ImportResult>
  /** 阶段 CU：手动覆盖/导入覆盖前，把目标槽现有有效原档备份到 `.prev`（自动存档绝不调用，避免冲掉手动撤销点） */
  backupBeforeOverwrite(slot?: number): Promise<boolean>
  /** 阶段 CU：目标槽是否存在可正常解码的 `.prev` 覆盖前备份 */
  hasPreviousBackup(slot?: number): Promise<boolean>
  /** 阶段 CU：撤销上次覆盖——先用 decodeSave 校验 `.prev` 有效再写回正式槽；原槽键无备份或损坏时原档不动 */
  restorePrevious(slot?: number): Promise<boolean>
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

  /** 解析检查点归属槽：优先槽位元数据键，缺失/非法时回退信封内 slot */
  const readPrestopOwner = async (raw: string, slotMetaKey: string): Promise<number | null> => {
    try {
      const slotRaw = await storage.getItem(slotMetaKey)
      const fromMeta = toSlot(slotRaw === null ? NaN : Number(slotRaw))
      if (fromMeta !== null) return fromMeta
    } catch {
      /* 元数据读取失败时回退信封 slot */
    }
    return toSlot(decodeSave(raw, UNKNOWN_SLOT)?.slot)
  }

  interface LocatedPrestop {
    raw: string
    key: string
  }

  /** 定位某槽的检查点：优先本槽独立键；slot>0 缺失时回退「归属本槽」的 legacy 全局检查点 */
  const locatePrestop = async (slot: number): Promise<LocatedPrestop | null> => {
    const key = prestopKeyForSlot(slot)
    const raw = await storage.getItem(key)
    if (raw !== null) return { raw, key }
    if (slot > 0) {
      const legacyRaw = await storage.getItem(STORAGE_KEYS.prestop)
      if (legacyRaw !== null) {
        const owner = await readPrestopOwner(legacyRaw, STORAGE_KEYS.prestopSlot)
        if (owner === slot) return { raw: legacyRaw, key: STORAGE_KEYS.prestop }
      }
    }
    return null
  }

  const clearPrestop = async (slot = 0): Promise<void> => {
    try {
      await storage.removeItem(prestopKeyForSlot(slot))
      await storage.removeItem(prestopSlotKeyForSlot(slot))
    } catch {
      /* ignore */
    }
    if (slot > 0) {
      // 只清理「归属本槽」的 legacy 全局检查点，绝不误删槽 0 或其他槽的全局检查点
      try {
        const legacyRaw = await storage.getItem(STORAGE_KEYS.prestop)
        if (legacyRaw !== null) {
          const owner = await readPrestopOwner(legacyRaw, STORAGE_KEYS.prestopSlot)
          if (owner === slot) {
            await storage.removeItem(STORAGE_KEYS.prestop)
            await storage.removeItem(STORAGE_KEYS.prestopSlot)
          }
        }
      } catch {
        /* ignore */
      }
    }
  }

  const hasPrestop = async (slot = 0): Promise<boolean> => {
    try {
      const found = await locatePrestop(slot)
      // 阶段 CY：检查点必须可正常解码才算「已锚定」。损坏串返回 false（纯只读不写 .bak 不删键），
      // 既避免 CH.5 的 save() 因 !hasPrestop 永假而永远无法覆盖自愈，也避免标题屏为坏检查点展示虚假自救按钮。
      return found !== null && decodeSave(found.raw, UNKNOWN_SLOT) !== null
    } catch {
      return false
    }
  }

  /** 不可用的检查点：挪到 .bak 隔离并清除本槽对应键，避免 hasPrestop 永久拦住后续新检查点 */
  const quarantinePrestop = async (raw: string, key: string, slot: number): Promise<void> => {
    try {
      await storage.setItem(`${key}.bak`, raw)
    } catch {
      /* 存不下备份也不影响降级 */
    }
    await clearPrestop(slot)
    try {
      // 兜底清掉刚隔离的源键（覆盖损坏导致归属无法识别的极端情况），不触碰其他槽键
      await storage.removeItem(key)
      if (key === STORAGE_KEYS.prestop) await storage.removeItem(STORAGE_KEYS.prestopSlot)
    } catch {
      /* ignore */
    }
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
    await clearPrestop(slot)
  }

  const writePrestop = async (slot: number, envelope: SaveEnvelope): Promise<void> => {
    try {
      await storage.setItem(prestopKeyForSlot(slot), JSON.stringify(envelope))
      await storage.setItem(prestopSlotKeyForSlot(slot), String(slot))
    } catch {
      /* 检查点写失败不打断游戏 */
    }
  }

  const restorePrestop = async (slot?: number, opts?: { writeBack?: boolean }): Promise<{ slot: number; raw: string } | null> => {
    const writeBack = opts?.writeBack !== false
    try {
      if (slot !== undefined) {
        // 显式指定槽位：只读本槽（含归属本槽的 legacy 回退），回写目标槽强制为该 slot，绝不写进别的槽
        const found = await locatePrestop(slot)
        if (!found) return null
        const decoded = decodeSave(found.raw, UNKNOWN_SLOT)
        if (!decoded) {
          await quarantinePrestop(found.raw, found.key, slot)
          return null
        }
        if (writeBack) await storage.setItem(saveKeyForSlot(slot), found.raw)
        return { slot, raw: found.raw }
      }
      // 兼容无参调用：读 legacy / 槽 0 全局检查点，按 prestopSlot / envelope 归属槽写回
      const raw = await storage.getItem(STORAGE_KEYS.prestop)
      if (!raw) return null
      // 先校验再写回：损坏的检查点绝不能覆盖所属槽位里仍然完好的存档。
      const decoded = decodeSave(raw, UNKNOWN_SLOT)
      const owner = await readPrestopOwner(raw, STORAGE_KEYS.prestopSlot)
      if (!decoded || owner === null) {
        await quarantinePrestop(raw, STORAGE_KEYS.prestop, 0)
        return null
      }
      if (writeBack) await storage.setItem(saveKeyForSlot(owner), raw)
      return { slot: owner, raw }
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
      chapter: typeof p.chapter === 'number' && Number.isFinite(p.chapter) ? Math.max(1, p.chapter) : 1,
      day: typeof p.day === 'number' && Number.isFinite(p.day) ? Math.max(1, p.day) : 1,
      mode: decoded.mode,
      started: p.started !== false,
      savedAt: decoded.savedAt ?? undefined,
      schemaVersion: decoded.schemaVersion,
      badEnding: !!p.milestones?.badEnding,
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
    // 阶段 CU：导入属于外部不可信输入，写入前强制白名单清洗（剥离 UI 瞬态字段、钳制越界数值、拒绝 Infinity）
    const cleanPayload = sanitizeSavePayload(decoded.payload)
    if (!cleanPayload) return { ok: false, error: '存档核心字段不完整或数值异常' }
    const written = await write(slot, cleanPayload, {
      savedAt: decoded.savedAt ?? Date.now(),
      mode: decoded.mode,
    })
    if (!written) return { ok: false, error: '写入存储失败（空间不足或存储不可用）' }
    return { ok: true, slot }
  }

  const backupBeforeOverwrite = async (slot = 0): Promise<boolean> => {
    try {
      // 只从当前正式槽键取原档（不读 legacy 回退），确保备份就是即将被覆盖的那一份
      const prevRaw = await storage.getItem(saveKeyForSlot(slot))
      if (prevRaw === null) return true // 空槽覆盖无需备份
      if (!decodeSave(prevRaw, slot)) return true // 原档已损坏时不拿坏档占用撤销位
      await storage.setItem(prevSaveKeyForSlot(slot), prevRaw)
      return true
    } catch {
      return false
    }
  }

  const hasPreviousBackup = async (slot = 0): Promise<boolean> => {
    try {
      const raw = await storage.getItem(prevSaveKeyForSlot(slot))
      return raw !== null && decodeSave(raw, slot) !== null
    } catch {
      return false
    }
  }

  const restorePrevious = async (slot = 0): Promise<boolean> => {
    try {
      const key = prevSaveKeyForSlot(slot)
      const raw = await storage.getItem(key)
      if (raw === null) return false
      // 先验证备份本身完好再写回正式槽，绝不把损坏备份覆盖到玩家当前可用存档上
      if (!decodeSave(raw, slot)) return false
      await storage.setItem(saveKeyForSlot(slot), raw)
      await storage.removeItem(key)
      return true
    } catch {
      return false
    }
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
    backupBeforeOverwrite,
    hasPreviousBackup,
    restorePrevious,
  }
}
