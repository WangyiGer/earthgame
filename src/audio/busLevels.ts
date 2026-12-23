import type { SoundBus } from './soundSpecs'

/**
 * 总线基础增益（纯数据，与音效规格同层，便于单测与审阅）
 * 主音量/静音作用在 master GainNode（所有 bus 汇聚到 master 之后再乘主音量），
 * 因此 bus gain 这里【只】叠加对应分组倍率，绝不重复乘主音量导致平方衰减。
 */
export const BUS_LEVEL: Record<SoundBus, number> = {
  ui: 0.55,
  world: 0.75,
  alert: 0.95,
  ambience: 0.5,
  music: 0.4,
}

export const SOUND_BUSES: readonly SoundBus[] = ['ui', 'world', 'alert', 'ambience', 'music']

/** 分组映射：music 总线跟随「音乐音量」，ui/world/alert/ambience 跟随「音效音量」 */
export function groupVolumeForBus(bus: SoundBus, musicVolume: number, sfxVolume: number): number {
  const m = Number.isFinite(musicVolume) ? Math.max(0, Math.min(1, musicVolume)) : 1
  const s = Number.isFinite(sfxVolume) ? Math.max(0, Math.min(1, sfxVolume)) : 1
  return bus === 'music' ? m : s
}

export function computeBusGain(bus: SoundBus, baseLevel: number, musicVolume: number, sfxVolume: number): number {
  return baseLevel * groupVolumeForBus(bus, musicVolume, sfxVolume)
}
