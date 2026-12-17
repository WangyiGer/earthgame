/**
 * 持久化层入口：存档 / 检查点 / 设置类键的统一出口。
 * 使用方式：import { saveRepo, STORAGE_KEYS } from '../persistence'
 */
import { createSaveRepository, type SaveRepository } from './repository'
import { resolveWebStorage } from './storage'

export * from './schema'
export * from './migrations'
export * from './storage'
export * from './repository'
export * from './restore'

/** 默认仓库：每台设备 / 每个 WebView 一份（底层按需解析 localStorage） */
export const saveRepo: SaveRepository = createSaveRepository(resolveWebStorage())