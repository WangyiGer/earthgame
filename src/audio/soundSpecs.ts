/**
 * 音效定义表与类型（纯数据，自 sound.ts 拆出 2026-12-18）
 * ---------------------------------------------------------------------------
 * SOUND_SPECS 是「数值即设计」的声明式音效表：每条音效由若干 tone/noise 层叠成，
 * 可被单测/审阅而不需要听。播放引擎与运行时状态在 sound.ts，
 * 对外仍由 sound.ts 统一再导出，调用方 from './sound' 不变。
 */

export type SoundId =
  | 'click'
  | 'error'
  | 'build_complete'
  | 'meteor_warning'
  | 'intercept'
  | 'impact'
  | 'launch'
  | 'dock'
  | 'ignition'
  | 'earth_stop'
  | 'warp'

export type SoundBus = 'ui' | 'world' | 'alert' | 'ambience' | 'music'

export interface FilterSpec {
  type: BiquadFilterType
  from: number
  to?: number
  q?: number
}

export interface ToneLayer {
  kind: 'tone'
  wave: OscillatorType
  from: number
  to?: number
  /** 秒 */
  dur: number
  /** 相对总线增益 0..1 */
  gain: number
  /** 相对音效起点的延迟（秒） */
  at?: number
  /** 起音时长（秒），默认 6ms，防爆音 */
  attack?: number
  filter?: FilterSpec
}

export interface NoiseLayer {
  kind: 'noise'
  dur: number
  gain: number
  at?: number
  attack?: number
  filter?: FilterSpec
}

export type SoundLayer = ToneLayer | NoiseLayer

export interface SoundSpec {
  bus: SoundBus
  /** 整条音效的增益 */
  gain: number
  /** 同一 id 的最小间隔（毫秒），防连点糊成噪音 */
  cooldownMs: number
  /** 同时最多几路；超出则丢弃新请求 */
  maxVoices: number
  layers: SoundLayer[]
}

const tone = (l: Omit<ToneLayer, 'kind'>): ToneLayer => ({ kind: 'tone', ...l })
const noise = (l: Omit<NoiseLayer, 'kind'>): NoiseLayer => ({ kind: 'noise', ...l })

/**
 * 音效表：数值即设计。
 * - UI 用短促方波/三角波，40–120ms，音量克制；
 * - 警报用带滤波的方波双音，刺耳但不炸麦；
 * - 世界音（发射/点火）用低频正弦 + 低通噪声，靠时长与起音建立重量感。
 */
export const SOUND_SPECS: Record<SoundId, SoundSpec> = {
  click: {
    bus: 'ui',
    gain: 0.5,
    cooldownMs: 40,
    maxVoices: 3,
    layers: [
      tone({ wave: 'square', from: 920, to: 1240, dur: 0.05, gain: 0.16, filter: { type: 'highpass', from: 500 } }),
      tone({ wave: 'triangle', from: 1520, to: 1420, dur: 0.035, gain: 0.08, at: 0.018 }),
    ],
  },

  error: {
    bus: 'ui',
    gain: 0.75,
    cooldownMs: 260,
    maxVoices: 2,
    layers: [
      tone({ wave: 'sawtooth', from: 232, to: 148, dur: 0.26, gain: 0.22, filter: { type: 'lowpass', from: 1300, to: 700 } }),
      tone({ wave: 'square', from: 168, to: 118, dur: 0.3, gain: 0.1, at: 0.085, filter: { type: 'lowpass', from: 900 } }),
    ],
  },

  build_complete: {
    bus: 'ui',
    gain: 0.7,
    cooldownMs: 500,
    maxVoices: 2,
    layers: [
      tone({ wave: 'triangle', from: 523.25, dur: 0.12, gain: 0.2 }),
      tone({ wave: 'triangle', from: 659.25, dur: 0.12, gain: 0.2, at: 0.09 }),
      tone({ wave: 'triangle', from: 783.99, dur: 0.22, gain: 0.22, at: 0.18 }),
      tone({ wave: 'sine', from: 1567.98, dur: 0.26, gain: 0.06, at: 0.18 }),
    ],
  },

  meteor_warning: {
    bus: 'alert',
    gain: 0.9,
    cooldownMs: 2600,
    maxVoices: 1,
    layers: [
      // 三段下扫警报：660→520 / 660→520 / 560→420
      tone({ wave: 'square', from: 660, to: 520, dur: 0.34, gain: 0.2, filter: { type: 'bandpass', from: 900, q: 1.2 } }),
      tone({ wave: 'square', from: 660, to: 520, dur: 0.34, gain: 0.2, at: 0.42, filter: { type: 'bandpass', from: 900, q: 1.2 } }),
      tone({ wave: 'square', from: 560, to: 420, dur: 0.42, gain: 0.22, at: 0.84, filter: { type: 'bandpass', from: 800, q: 1.2 } }),
    ],
  },

  intercept: {
    bus: 'world',
    gain: 0.85,
    cooldownMs: 180,
    maxVoices: 3,
    layers: [
      // 近防炮：高频噪声“撕布” + 快速下扫的动能尾音
      noise({ dur: 0.11, gain: 0.3, filter: { type: 'highpass', from: 1900 } }),
      tone({ wave: 'sawtooth', from: 1500, to: 280, dur: 0.18, gain: 0.18, filter: { type: 'lowpass', from: 2600, to: 800 } }),
    ],
  },

  impact: {
    bus: 'world',
    gain: 1,
    cooldownMs: 400,
    maxVoices: 2,
    layers: [
      noise({ dur: 0.55, gain: 0.42, filter: { type: 'lowpass', from: 320, to: 90, q: 0.7 } }),
      tone({ wave: 'sine', from: 72, to: 34, dur: 0.7, gain: 0.4 }),
    ],
  },

  launch: {
    bus: 'world',
    gain: 1,
    cooldownMs: 3000,
    maxVoices: 1,
    layers: [
      // 起飞：低频推力 + 宽频噪声，起音 0.35s 建立“点火—建立推力”的过程
      tone({ wave: 'sine', from: 58, to: 40, dur: 2.4, gain: 0.34, attack: 0.35 }),
      tone({ wave: 'sawtooth', from: 92, to: 58, dur: 2.0, gain: 0.08, attack: 0.3, filter: { type: 'lowpass', from: 420 } }),
      noise({ dur: 2.3, gain: 0.34, attack: 0.38, filter: { type: 'lowpass', from: 1100, to: 260, q: 0.6 } }),
    ],
  },

  dock: {
    bus: 'ui',
    gain: 0.7,
    cooldownMs: 800,
    maxVoices: 1,
    layers: [
      tone({ wave: 'sine', from: 440, to: 660, dur: 0.18, gain: 0.2 }),
      tone({ wave: 'sine', from: 660, to: 880, dur: 0.24, gain: 0.2, at: 0.16 }),
      noise({ dur: 0.12, gain: 0.1, at: 0.4, filter: { type: 'bandpass', from: 1200, q: 2 } }),
    ],
  },

  ignition: {
    bus: 'world',
    gain: 1,
    cooldownMs: 2000,
    maxVoices: 1,
    layers: [
      // §172 sub-bass：十二千台同时点火的低频体感（36→22Hz）
      tone({ wave: 'sine', from: 36, to: 22, dur: 2.4, gain: 0.5, attack: 0.05 }),
      // 低频：重聚变点火轰鸣
      tone({ wave: 'sine', from: 96, to: 28, dur: 1.8, gain: 0.46, attack: 0.02 }),
      // 中频：等离子注入嘶吼
      tone({ wave: 'sawtooth', from: 220, to: 52, dur: 1.2, gain: 0.16, filter: { type: 'lowpass', from: 700, to: 180 } }),
      noise({ dur: 1.0, gain: 0.3, filter: { type: 'lowpass', from: 900, to: 160 } }),
      // §166 音频DoD 高频层：点火瞬间高压嘶声 + 金属约束环 ping
      noise({ dur: 0.6, gain: 0.16, filter: { type: 'highpass', from: 2600, q: 0.8 } }),
      tone({ wave: 'triangle', from: 1900, to: 760, dur: 0.4, gain: 0.08, attack: 0.005 }),
    ],
  },

  earth_stop: {
    bus: 'alert',
    gain: 1,
    cooldownMs: 4000,
    maxVoices: 1,
    layers: [
      // 停转：一个很低的持续嗡鸣 + 缓慢下坠的金属音，制造“巨物减速”的压迫
      tone({ wave: 'sine', from: 52, to: 34, dur: 3.6, gain: 0.34, attack: 0.6 }),
      tone({ wave: 'triangle', from: 186, to: 58, dur: 3.2, gain: 0.12, attack: 0.4, filter: { type: 'lowpass', from: 800, to: 220 } }),
      noise({ dur: 3.0, gain: 0.08, attack: 0.8, filter: { type: 'lowpass', from: 400, to: 120 } }),
    ],
  },

  warp: {
    bus: 'world',
    gain: 1,
    cooldownMs: 4000,
    maxVoices: 1,
    layers: [
      tone({ wave: 'sawtooth', from: 70, to: 720, dur: 3.2, gain: 0.14, attack: 0.5, filter: { type: 'lowpass', from: 500, to: 3000 } }),
      noise({ dur: 4.0, gain: 0.22, attack: 1.2, filter: { type: 'highpass', from: 180 } }),
      tone({ wave: 'sine', from: 44, to: 30, dur: 4.2, gain: 0.3, attack: 0.8 }),
    ],
  },
}
