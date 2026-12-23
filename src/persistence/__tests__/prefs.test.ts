import { afterEach, describe, expect, it, vi } from 'vitest'
import { STORAGE_KEYS } from '../schema'
import {
  AUDIO_VOLUME_DEFAULT,
  readAudioVolume,
  readFxQuality,
  readLabelsEnabled,
  writeAudioVolume,
  writeFxQuality,
  writeLabelsEnabled,
  type StorageLike,
} from '../prefs'

function fakeStore(init: Record<string, string> = {}) {
  const map = new Map<string, string>(Object.entries(init))
  const store: StorageLike = {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      map.set(k, v)
    },
  }
  return { map, store }
}

describe('prefs · 玩家设置持久化', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('主音量：读取持久化值、写入自动夹紧到 0..1、坏值回退默认', () => {
    const { map, store } = fakeStore()
    expect(readAudioVolume(0.6, store)).toBe(0.6)
    expect(writeAudioVolume(0.35, store)).toBe(0.35)
    expect(map.get(STORAGE_KEYS.audioVolume)).toBe('0.35')
    expect(readAudioVolume(0.6, store)).toBe(0.35)

    writeAudioVolume(2.5, store)
    expect(readAudioVolume(0.6, store)).toBe(1)
    writeAudioVolume(-3, store)
    expect(readAudioVolume(0.6, store)).toBe(0)
    writeAudioVolume(Number.NaN, store)
    expect(readAudioVolume(0.6, store)).toBe(AUDIO_VOLUME_DEFAULT)

    map.set(STORAGE_KEYS.audioVolume, 'not-a-number')
    expect(readAudioVolume(0.6, store)).toBe(0.6)
    map.set(STORAGE_KEYS.audioVolume, '   ')
    expect(readAudioVolume(0.6, store)).toBe(0.6)
  })

  it('画质档：仅接受 high/medium/low/auto，其他值回退', () => {
    const { map, store } = fakeStore()
    expect(readFxQuality('medium', store)).toBe('medium')
    for (const q of ['low', 'auto', 'medium', 'high'] as const) {
      writeFxQuality(q, store)
      expect(readFxQuality('high', store)).toBe(q)
    }
    map.set(STORAGE_KEYS.fxQuality, 'ultra')
    expect(readFxQuality('low', store)).toBe('low')
  })

  it('设施标签："1"/"0" 往返，未知值回退默认', () => {
    const { map, store } = fakeStore()
    writeLabelsEnabled(false, store)
    expect(readLabelsEnabled(true, store)).toBe(false)
    writeLabelsEnabled(true, store)
    expect(readLabelsEnabled(false, store)).toBe(true)
    map.set(STORAGE_KEYS.labelsEnabled, 'maybe')
    expect(readLabelsEnabled(false, store)).toBe(false)
  })

  it('存储抛错或 null 时全部静默回退，不抛异常', () => {
    const throwing: StorageLike = {
      getItem() {
        throw new Error('denied')
      },
      setItem() {
        throw new Error('quota')
      },
    }
    expect(readAudioVolume(0.6, throwing)).toBe(0.6)
    expect(readFxQuality('high', throwing)).toBe('high')
    expect(readLabelsEnabled(true, throwing)).toBe(true)
    expect(() => writeAudioVolume(0.4, throwing)).not.toThrow()
    expect(() => writeFxQuality('low', throwing)).not.toThrow()
    expect(() => writeLabelsEnabled(false, throwing)).not.toThrow()
    expect(readAudioVolume(0.6, null)).toBe(0.6)
  })

  it('默认读取全局 localStorage（与 sound.setMasterVolume 持久化链路一致）', async () => {
    const { store } = fakeStore({ [STORAGE_KEYS.audioVolume]: '0.25' })
    vi.stubGlobal('localStorage', store)
    expect(readAudioVolume(0.6)).toBe(0.25)
    writeAudioVolume(0.8)
    expect(store.getItem(STORAGE_KEYS.audioVolume)).toBe('0.8')

    // sound 引擎模块级 masterVolume 在导入时从同一存储读取
    vi.resetModules()
    const sound = await import('../../audio/sound')
    expect(sound.getMasterVolume()).toBe(0.8)
    sound.setMasterVolume(0.45)
    expect(store.getItem(STORAGE_KEYS.audioVolume)).toBe('0.45')
    expect(sound.getMasterVolume()).toBe(0.45)
  })
})

describe('prefs · 阶段 CT 分组音量与鼠标灵敏度', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('音乐 / 音效音量：默认 1、0..1 夹紧、持久化与坏值回退', async () => {
    const { readMusicVolume, writeMusicVolume, readSfxVolume, writeSfxVolume } = await import('../prefs')
    const { map, store } = fakeStore()
    expect(readMusicVolume(1, store)).toBe(1)
    expect(writeMusicVolume(0.35, store)).toBe(0.35)
    expect(readMusicVolume(1, store)).toBe(0.35)
    expect(writeMusicVolume(5, store)).toBe(1)
    expect(writeSfxVolume(-2, store)).toBe(0)
    expect(writeSfxVolume(0.65, store)).toBe(0.65)
    expect(readSfxVolume(1, store)).toBe(0.65)
    map.set('earthgame-music-volume', 'abc')
    expect(readMusicVolume(0.7, store)).toBe(0.7)
    const throwing: StorageLike = {
      getItem() {
        throw new Error('denied')
      },
      setItem() {
        throw new Error('quota')
      },
    }
    expect(readMusicVolume(0.8, throwing)).toBe(0.8)
    expect(readSfxVolume(0.6, throwing)).toBe(0.6)
    expect(() => writeMusicVolume(0.2, throwing)).not.toThrow()
  })

  it('鼠标灵敏度：0.25..3 夹紧、默认 1、getMouseSensitivity 缓存同步更新', async () => {
    const { readMouseSensitivity, writeMouseSensitivity, getMouseSensitivity, MOUSE_SENSITIVITY_DEFAULT } =
      await import('../prefs')
    const { map, store } = fakeStore()
    expect(readMouseSensitivity(1, store)).toBe(1)
    expect(writeMouseSensitivity(0.1, store)).toBe(0.25)
    expect(writeMouseSensitivity(9, store)).toBe(3)
    expect(writeMouseSensitivity(Number.NaN, store)).toBe(1)
    writeMouseSensitivity(1.85, store)
    expect(getMouseSensitivity()).toBe(1.85)
    expect(map.get('earthgame-mouse-sensitivity')).toBe('1.85')
    writeMouseSensitivity(MOUSE_SENSITIVITY_DEFAULT)
    expect(getMouseSensitivity()).toBe(1)
  })
})
