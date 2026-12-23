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

// ── 阶段 CT：分组音量（音乐 / 音效）与鼠标灵敏度偏好 ──
// 键名与 schema.ts STORAGE_KEYS 对齐（带安全回退，兼容并行开发期 schema 尚未追加键常量的情况）
const MUSIC_VOLUME_KEY = (STORAGE_KEYS as Record<string, string>).musicVolume ?? 'earthgame-music-volume'
const SFX_VOLUME_KEY = (STORAGE_KEYS as Record<string, string>).sfxVolume ?? 'earthgame-sfx-volume'
const MOUSE_SENSITIVITY_KEY =
  (STORAGE_KEYS as Record<string, string>).mouseSensitivity ?? 'earthgame-mouse-sensitivity'

export const MUSIC_VOLUME_DEFAULT = 1
export const SFX_VOLUME_DEFAULT = 1
export const MOUSE_SENSITIVITY_DEFAULT = 1
export const MOUSE_SENSITIVITY_MIN = 0.25
export const MOUSE_SENSITIVITY_MAX = 3

export function clamp01(v: number, fallback: number): number {
  return Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : fallback
}

export function clampMouseSensitivity(v: number): number {
  return Number.isFinite(v)
    ? Math.max(MOUSE_SENSITIVITY_MIN, Math.min(MOUSE_SENSITIVITY_MAX, v))
    : MOUSE_SENSITIVITY_DEFAULT
}

function readUnitPref(key: string, fallback: number, store: StorageLike | null): number {
  try {
    const raw = store?.getItem(key)
    if (raw == null || raw.trim() === '') return fallback
    return clamp01(Number(raw), fallback)
  } catch {
    return fallback
  }
}

function writeUnitPref(key: string, value: number, fallback: number, store: StorageLike | null): number {
  const clamped = clamp01(value, fallback)
  try {
    store?.setItem(key, String(clamped))
  } catch {
    /* 忽略存储不可写 */
  }
  return clamped
}

export function readMusicVolume(
  fallback: number = MUSIC_VOLUME_DEFAULT,
  store: StorageLike | null = defaultStorage(),
): number {
  return readUnitPref(MUSIC_VOLUME_KEY, fallback, store)
}

export function writeMusicVolume(value: number, store: StorageLike | null = defaultStorage()): number {
  return writeUnitPref(MUSIC_VOLUME_KEY, value, MUSIC_VOLUME_DEFAULT, store)
}

export function readSfxVolume(
  fallback: number = SFX_VOLUME_DEFAULT,
  store: StorageLike | null = defaultStorage(),
): number {
  return readUnitPref(SFX_VOLUME_KEY, fallback, store)
}

export function writeSfxVolume(value: number, store: StorageLike | null = defaultStorage()): number {
  return writeUnitPref(SFX_VOLUME_KEY, value, SFX_VOLUME_DEFAULT, store)
}

export function readMouseSensitivity(
  fallback: number = MOUSE_SENSITIVITY_DEFAULT,
  store: StorageLike | null = defaultStorage(),
): number {
  try {
    const raw = store?.getItem(MOUSE_SENSITIVITY_KEY)
    if (raw == null || raw.trim() === '') return fallback
    return clampMouseSensitivity(Number(raw))
  } catch {
    return fallback
  }
}

export function writeMouseSensitivity(value: number, store: StorageLike | null = defaultStorage()): number {
  const clamped = clampMouseSensitivity(value)
  mouseSensitivityCache = clamped
  try {
    store?.setItem(MOUSE_SENSITIVITY_KEY, String(clamped))
  } catch {
    /* 忽略存储不可写 */
  }
  return clamped
}

/** mousemove 高频读取缓存（不在每次鼠标事件中同步读 localStorage） */
let mouseSensitivityCache: number | null = null

export function getMouseSensitivity(): number {
  if (mouseSensitivityCache === null) mouseSensitivityCache = readMouseSensitivity()
  return mouseSensitivityCache
}
