/**
 * 玩家设置偏好持久化（主音量 / 画质档 / 设施标签）
 * ==================================================================
 * · 所有键统一登记在 `schema.ts` 的 STORAGE_KEYS，不写裸字符串；
 * · 放在持久化层而非 `src/game/`（游戏逻辑层禁 DOM），支持注入 StorageLike 供纯函数单测；
 * · 偏好保存在 localStorage（WebView 自带持久化），不随游戏存档槽位重置——玩家换档后画质与音量保持个人选择；
 * · 隐私模式 / 禁用存储时静默回退默认值，绝不抛错。
 */
import { STORAGE_KEYS } from './schema'
import type { FxQuality } from '../game/types'

export interface StorageLike {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

function defaultStorage(): StorageLike | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null
  } catch {
    return null
  }
}

export const AUDIO_VOLUME_DEFAULT = 0.6
const FX_QUALITIES: readonly FxQuality[] = ['high', 'medium', 'low', 'auto']

export function readAudioVolume(
  fallback: number = AUDIO_VOLUME_DEFAULT,
  store: StorageLike | null = defaultStorage(),
): number {
  try {
    const raw = store?.getItem(STORAGE_KEYS.audioVolume)
    if (raw == null || raw.trim() === '') return fallback
    const n = Number(raw)
    if (!Number.isFinite(n)) return fallback
    return Math.max(0, Math.min(1, n))
  } catch {
    return fallback
  }
}

export function writeAudioVolume(value: number, store: StorageLike | null = defaultStorage()): number {
  const clamped = Math.max(0, Math.min(1, Number.isFinite(value) ? value : AUDIO_VOLUME_DEFAULT))
  try {
    store?.setItem(STORAGE_KEYS.audioVolume, String(clamped))
  } catch {
    /* 忽略存储不可写 */
  }
  return clamped
}

export function readFxQuality(
  fallback: FxQuality = 'high',
  store: StorageLike | null = defaultStorage(),
): FxQuality {
  try {
    const raw = store?.getItem(STORAGE_KEYS.fxQuality)
    return raw && (FX_QUALITIES as readonly string[]).includes(raw) ? (raw as FxQuality) : fallback
  } catch {
    return fallback
  }
}

export function writeFxQuality(q: FxQuality, store: StorageLike | null = defaultStorage()): void {
  try {
    store?.setItem(STORAGE_KEYS.fxQuality, q)
  } catch {
    /* 忽略存储不可写 */
  }
}

export function readLabelsEnabled(fallback = true, store: StorageLike | null = defaultStorage()): boolean {
  try {
    const raw = store?.getItem(STORAGE_KEYS.labelsEnabled)
    if (raw === '1') return true
    if (raw === '0') return false
    return fallback
  } catch {
    return fallback
  }
}

export function writeLabelsEnabled(enabled: boolean, store: StorageLike | null = defaultStorage()): void {
  try {
    store?.setItem(STORAGE_KEYS.labelsEnabled, enabled ? '1' : '0')
  } catch {
    /* 忽略存储不可写 */
  }
}
