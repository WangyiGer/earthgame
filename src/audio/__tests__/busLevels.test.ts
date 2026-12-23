import { afterEach, describe, expect, it, vi } from 'vitest'
import { BUS_LEVEL, computeBusGain, groupVolumeForBus } from '../busLevels'
import { STORAGE_KEYS } from '../../persistence/schema'

describe('busLevels · 分组音量映射纯函数', () => {
  it('music 总线只跟随音乐音量，其余总线跟随音效音量', () => {
    expect(computeBusGain('music', BUS_LEVEL.music, 0.5, 1)).toBeCloseTo(0.2, 10)
    expect(computeBusGain('ui', BUS_LEVEL.ui, 0.5, 0.4)).toBeCloseTo(0.55 * 0.4, 10)
    expect(computeBusGain('ambience', BUS_LEVEL.ambience, 0.2, 0.8)).toBeCloseTo(0.5 * 0.8, 10)
    expect(groupVolumeForBus('alert', 0.1, 0.9)).toBe(0.9)
  })

  it('非法分组值安全夹紧到 0..1，不输出 NaN 或负数', () => {
    expect(computeBusGain('music', 1, Number.NaN, 1)).toBe(1)
    expect(computeBusGain('world', 1, 1, Number.NaN)).toBe(1)
    expect(groupVolumeForBus('music', -5, 1)).toBe(0)
    expect(groupVolumeForBus('world', 1, 9)).toBe(1)
  })
})

describe('sound.ts · 分组音量与主音量/静音独立', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.resetModules()
  })

  it('setMusicVolume / setSfxVolume 只改对应 bus，主音量与静音互不串扰，且持久化', async () => {
    const gains: { value: number; targets: number[] }[] = []
    class FakeParam {
      value = 0
      targets: number[] = []
      constructor(initial: number) {
        this.value = initial
      }
      setTargetAtTime(v: number) {
        this.targets.push(v)
        this.value = v
      }
    }
    class FakeGain {
      gain = new FakeParam(1)
      targets = this.gain.targets
      constructor() {
        gains.push(this.gain)
      }
      connect() {
        return this
      }
      disconnect() {}
    }
    class FakeCtx {
      currentTime = 1.5
      destination = {}
      state = 'running'
      createGain() {
        return new FakeGain()
      }
    }
    const lsMap = new Map<string, string>()
    const fakeLs = {
      getItem: (k: string) => lsMap.get(k) ?? null,
      setItem: (k: string, v: string) => void lsMap.set(k, String(v)),
      removeItem: (k: string) => void lsMap.delete(k),
    }
    vi.stubGlobal('window', { AudioContext: FakeCtx, localStorage: fakeLs })
    vi.stubGlobal('localStorage', fakeLs)

    const sound = await import('../sound')
    // 触发 ensureContext（unlockAudio 创建 master + 5 个 bus，共 6 个 GainNode）
    sound.unlockAudio()
    expect(gains.length).toBe(6)
    const masterGain = gains[0]
    // ensureContext 创建顺序：ui, world, alert, ambience, music
    const busGains = {
      ui: gains[1],
      world: gains[2],
      alert: gains[3],
      ambience: gains[4],
      music: gains[5],
    }

    sound.setMasterVolume(0.8)
    sound.setMusicVolume(0.25)
    sound.setSfxVolume(0.5)

    expect(busGains.music.value).toBeCloseTo(BUS_LEVEL.music * 0.25, 10)
    expect(busGains.ui.value).toBeCloseTo(BUS_LEVEL.ui * 0.5, 10)
    expect(busGains.ambience.value).toBeCloseTo(BUS_LEVEL.ambience * 0.5, 10)
    expect(busGains.world.value).toBeCloseTo(BUS_LEVEL.world * 0.5, 10)
    expect(masterGain.value).toBeCloseTo(0.8, 10)

    // 静音只把 master 拉到 0，不改变 bus 的相对分组配比
    sound.setAudioMuted(true)
    expect(masterGain.value).toBe(0)
    expect(busGains.music.value).toBeCloseTo(BUS_LEVEL.music * 0.25, 10)
    expect(busGains.ui.value).toBeCloseTo(BUS_LEVEL.ui * 0.5, 10)
    sound.setAudioMuted(false)
    expect(masterGain.value).toBeCloseTo(0.8, 10)

    // 持久化键写入成功
    expect(Number(lsMap.get('earthgame-music-volume'))).toBe(0.25)
    expect(Number(lsMap.get('earthgame-sfx-volume'))).toBe(0.5)
    expect(STORAGE_KEYS.audioVolume).toBe('earthgame-audio-volume')
  })
})
