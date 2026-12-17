/**
 * 持久化层 · 存储适配器
 * ==================================================================
 * 统一 KeyValueStorage 接口：Web 端用 localStorage，测试 / Node 环境用内存实现，
 * 阶段 5 桌面端落文件时再补 tauri-fs 适配器（同一接口，上层无需改动）。
 */

export interface KeyValueStorage {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}

/** 内存实现：单测 / 无 window 环境兜底 */
export function createMemoryStorage(seed: Record<string, string> = {}): KeyValueStorage {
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

const fallbackMemory = createMemoryStorage()

/** 取当前环境的默认存储：优先 window.localStorage（访问异常时退回内存） */
export function resolveWebStorage(): KeyValueStorage {
  try {
    if (typeof window !== 'undefined' && window.localStorage) return window.localStorage
    if (typeof localStorage !== 'undefined') return localStorage
  } catch {
    // Safari 隐私模式等场景访问 localStorage 会抛错，退回内存不阻塞游戏
  }
  return fallbackMemory
}