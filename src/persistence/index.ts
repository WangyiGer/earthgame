/**
 * 持久化层入口：存档 / 检查点 / 设置类键的统一出口。
 * Web 使用 localStorage；Tauri 使用 AppData 文件仓库，并在首次启动迁移 WebView 旧存档。
 */
import { createSaveRepository, type SaveRepository } from './repository'
import { LEGACY_SAVE_KEYS, STORAGE_KEYS, prestopKeyForSlot, prestopSlotKeyForSlot, prevSaveKeyForSlot, saveKeyForSlot } from './schema'
import {
  createTauriStorage,
  isTauriRuntime,
  migrateStorageKeys,
  resolveWebStorage,
  type KeyValueStorage,
} from './storage'

export * from './schema'
export * from './migrations'
export * from './storage'
export * from './repository'
export * from './restore'
export * from './sanitize'

/** 0–3 号槽位、各槽检查点与损坏隔离备份；去重后统一迁移存储介质。 */
export const DESKTOP_MIGRATION_KEYS: readonly string[] = Array.from(
  new Set([
    ...Array.from({ length: 4 }, (_, slot) => saveKeyForSlot(slot)),
    ...Array.from({ length: 4 }, (_, slot) => `${saveKeyForSlot(slot)}.bak`),
    ...Array.from({ length: 4 }, (_, slot) => prevSaveKeyForSlot(slot)),
    ...LEGACY_SAVE_KEYS,
    ...Array.from({ length: 4 }, (_, slot) => prestopKeyForSlot(slot)),
    ...Array.from({ length: 4 }, (_, slot) => prestopSlotKeyForSlot(slot)),
    ...Array.from({ length: 4 }, (_, slot) => `${prestopKeyForSlot(slot)}.bak`),
    STORAGE_KEYS.prestop,
    STORAGE_KEYS.prestopSlot,
    `${STORAGE_KEYS.prestop}.bak`,
  ]),
)

let activeRepo: SaveRepository = createSaveRepository(resolveWebStorage())
let testOverride = false
let desktopInit: Promise<void> | null = null

/** Tauri 下完成 WebView → 文件迁移后切换 activeRepo；迁移失败保留 WebView 仓库。 */
function ensureDesktopReady(): Promise<void> {
  if (!desktopInit) {
    desktopInit = (async () => {
      const web = resolveWebStorage()
      const desktop = createTauriStorage()
      try {
        await migrateStorageKeys(web, desktop, DESKTOP_MIGRATION_KEYS)
        activeRepo = createSaveRepository(desktop)
      } catch {
        // 迁移失败时继续使用 WebView 存储，至少不丢失旧档；下次启动再尝试迁移。
        activeRepo = createSaveRepository(web)
      }
    })()
  }
  return desktopInit
}

if (isTauriRuntime() && typeof window !== 'undefined' && !import.meta.env?.VITEST) {
  void ensureDesktopReady()
}

/**
 * Web 下同步直达 activeRepo：localStorage.setItem 在 save() 调用栈内立即执行，
 * 保证「save() 后同一 tick 读 localStorage」的既有语义不变；Tauri 下先等迁移完成再读写。
 */
function withRepo<T>(fn: (repo: SaveRepository) => Promise<T>): Promise<T> {
  if (testOverride || !isTauriRuntime()) return fn(activeRepo)
  return ensureDesktopReady().then(() => fn(activeRepo))
}

/** 默认仓库：统一异步门面，调用方不需要知道当前是 localStorage 还是文件。 */
export const saveRepo: SaveRepository = {
  readRaw: (slot) => withRepo((r) => r.readRaw(slot)),
  read: (slot) => withRepo((r) => r.read(slot)),
  write: (slot, payload, opts) => withRepo((r) => r.write(slot, payload, opts)),
  remove: (slot) => withRepo((r) => r.remove(slot)),
  writePrestop: (slot, envelope) => withRepo((r) => r.writePrestop(slot, envelope)),
  hasPrestop: (slot) => withRepo((r) => r.hasPrestop(slot)),
  clearPrestop: (slot) => withRepo((r) => r.clearPrestop(slot)),
  restorePrestop: (slot, opts) => withRepo((r) => r.restorePrestop(slot, opts)),
  readMeta: (slot) => withRepo((r) => r.readMeta(slot)),
  exportSlot: (slot) => withRepo((r) => r.exportSlot(slot)),
  importSlot: (json, slot) => withRepo((r) => r.importSlot(json, slot)),
  backupBeforeOverwrite: (slot) => withRepo((r) => r.backupBeforeOverwrite(slot)),
  hasPreviousBackup: (slot) => withRepo((r) => r.hasPreviousBackup(slot)),
  restorePrevious: (slot) => withRepo((r) => r.restorePrevious(slot)),
}

/** 测试注入点：替换默认仓库解析结果，不污染生产单例。 */
export function setSaveRepositoryForTests(repository: SaveRepository | null): void {
  if (repository) {
    testOverride = true
    activeRepo = repository
  } else {
    testOverride = false
    desktopInit = null
    activeRepo = createSaveRepository(resolveWebStorage())
  }
}

export type { KeyValueStorage }
