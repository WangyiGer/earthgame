/**
 * 持久化层 · 存储适配器
 * ==================================================================
 * Web 端用 localStorage；Tauri 桌面端用 Rust 文件命令；测试 / Node 环境用内存实现。
 * 接口允许同步或异步返回值，仓库层统一 await，上层只面对 SaveRepository。
 */
import { invoke } from '@tauri-apps/api/core'

export type MaybePromise<T> = T | Promise<T>

export interface KeyValueStorage {
  getItem(key: string): MaybePromise<string | null>
  setItem(key: string, value: string): MaybePromise<void>
  removeItem(key: string): MaybePromise<void>
}

/** 同步存储接口：内存实现与浏览器 localStorage 满足该形状，调用方可直接同步读取。 */
export interface SyncKeyValueStorage extends KeyValueStorage {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}

/** Tauri invoke 适配签名：统一返回 unknown Promise，由具体适配器收窄返回类型。 */
export type StorageInvoker = (command: string, args?: Record<string, unknown>) => Promise<unknown>

/** 内存实现：单测 / 无 window 环境兜底 */
export function createMemoryStorage(seed: Record<string, string> = {}): SyncKeyValueStorage {
  const map = new Map<string, string>(Object.entries(seed))
  return {
    getItem: (k) => (map.has(k) ? (map.get(k) as string) : null),
    setItem: (k, v) => {
      map.set(k, v)
    },
    removeItem: (k) => {
      map.delete(k)
    },
  }
}

/** Tauri 运行时标记：Web / Node 环境为 false。 */
export function isTauriRuntime(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window
}

/** 桌面文件存储：命令名与 Rust 侧一一对应，错误原样上抛给仓库层。 */
export function createTauriStorage(invokeFn: StorageInvoker = invoke): KeyValueStorage {
  return {
    getItem: async (key) => {
      const v = await invokeFn('load_storage_item', { key })
      return typeof v === 'string' ? v : null
    },
    setItem: async (key, value) => {
      await invokeFn('save_storage_item', { key, value })
    },
    removeItem: async (key) => {
      await invokeFn('remove_storage_item', { key })
    },
  }
}

/** 首次桌面启动时把 WebView 旧存档补到文件仓库；已有文件永不覆盖。 */
export async function migrateStorageKeys(
  source: KeyValueStorage,
  target: KeyValueStorage,
  keys: readonly string[],
): Promise<void> {
  for (const key of keys) {
    const existing = await target.getItem(key)
    if (existing !== null) continue
    const raw = await source.getItem(key)
    if (raw !== null) await target.setItem(key, raw)
  }
}

/** 桌面存档目录：Web 环境返回 null，Tauri 环境由 Rust 侧解析 AppData。 */
export async function getDesktopStorageRoot(invokeFn: StorageInvoker = invoke): Promise<string | null> {
  if (!isTauriRuntime()) return null
  const v = await invokeFn('get_storage_root')
  return typeof v === 'string' ? v : null
}

const fallbackMemory = createMemoryStorage()

/** 取 Web 存储：访问异常时退回内存，不阻塞游戏。 */
export function resolveWebStorage(): KeyValueStorage {
  try {
    if (typeof window !== 'undefined' && window.localStorage) return window.localStorage
    if (typeof localStorage !== 'undefined') return localStorage
  } catch {
    // Safari 隐私模式等场景访问 localStorage 会抛错，退回内存不阻塞游戏
  }
  return fallbackMemory
}
