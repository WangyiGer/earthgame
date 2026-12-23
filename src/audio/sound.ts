/**
 * 音效系统（F1）
 * ---------------------------------------------------------------------------
 * 设计口径：
 *   1. 不引入任何音频库，也不下载 mp3：所有音效由 Web Audio 振荡器 + 噪声
 *      程序化合成。科幻 UI 的“滴/嘟/低频轰鸣”本来就适合合成音，代价为零，
 *      而且没有资源加载失败、CORS、首帧卡顿这三类问题。
 *   2. 音效定义（SOUND_SPECS）是**纯数据**，播放引擎是**纯函数式副作用**：
 *      任何一条音效都可以被单测/审阅，不需要听。
 *   3. 所有播放都过 `playSound(id)` 单一入口，内部做三件事：
 *      静音判定 → 冷却/并发限流 → 分层合成。
 *      返回 boolean 表示“这次是否真的发声”，与 R1 的 startRocket 同一约定：
 *      调用方有权知道动作有没有发生。
 *   4. 浏览器自动播放策略：AudioContext 必须在用户手势后创建/恢复。
 *      `unlockAudio()` 由 SoundBridge 在首次 pointerdown/keydown 时调用。
 */


import { STORAGE_KEYS } from '../persistence'
import {
  readAudioVolume,
  writeAudioVolume,
  readMusicVolume,
  writeMusicVolume,
  readSfxVolume,
  writeSfxVolume,
} from '../persistence/prefs'
import { SOUND_SPECS, type SoundBus, type SoundId, type SoundLayer } from './soundSpecs'
import { SPATIAL, spatialDistanceAt, spatialGainAt, spatialPanAt } from './soundSpatial'
import { SAMPLE_MAP } from './samples'
import { audioSpatialBus, type SpatialListener, type Vec3 } from '../lib/audioSpatialBus'
import { BUS_LEVEL, computeBusGain } from './busLevels'
export { BUS_LEVEL }
const MASTER_LEVEL = 0.6
/** T2-19 设置菜单：用户可调主音量（0-1），localStorage 持久化（阶段 CS 补齐跨会话记忆） */
let masterVolume = readAudioVolume(MASTER_LEVEL)
/** 阶段 CT：音乐 / 音效分组音量（持久化于 localStorage，总线级平滑生效，与主音量独立叠加） */
let musicVolume = readMusicVolume(1)
let sfxVolume = readSfxVolume(1)

/** 统一按当前分组音量刷新所有已创建总线的增益（静音由 master=0 控制，绝不混入总线） */
function applyBusGains(smooth = true): void {
  if (!runtime.buses) return
  const now = runtime.ctx?.currentTime ?? 0
  for (const bus of ['ui', 'world', 'alert', 'ambience', 'music'] as SoundBus[]) {
    const g = runtime.buses[bus]
    if (!g) continue
    const target = computeBusGain(bus, BUS_LEVEL[bus], musicVolume, sfxVolume)
    if (smooth && runtime.ctx && typeof g.gain.setTargetAtTime === 'function') {
      g.gain.setTargetAtTime(target, now, 0.03)
    } else {
      g.gain.value = target
    }
  }
}

export function setMusicVolume(v: number): void {
  musicVolume = writeMusicVolume(v)
  applyBusGains(true)
}
export function getMusicVolume(): number {
  return musicVolume
}
export function setSfxVolume(v: number): void {
  sfxVolume = writeSfxVolume(v)
  applyBusGains(true)
}
export function getSfxVolume(): number {
  return sfxVolume
}
/** 设置主音量（0-1）；AudioContext 已建时立即平滑生效并持久化 */
export function setMasterVolume(v: number): void {
  masterVolume = writeAudioVolume(v)
  const runtimeAny = runtime as unknown as {
    master?: { gain: AudioParam }
    ctx?: AudioContext | null
    muted?: boolean
  }
  if (runtimeAny.master && runtimeAny.master.gain) {
    const target = runtimeAny.muted ? 0 : masterVolume
    if (runtimeAny.ctx) runtimeAny.master.gain.setTargetAtTime(target, runtimeAny.ctx.currentTime, 0.03)
    else runtimeAny.master.gain.value = target
  }
}
export function getMasterVolume(): number {
  return masterVolume
}

const MUTE_KEY = STORAGE_KEYS.audioMuted

export interface AudioLogEntry {
  id: SoundId
  at: number
  played: boolean
  reason: 'ok' | 'muted' | 'cooldown' | 'no-context' | 'too-many-voices'
}

interface AudioRuntime {
  ctx: AudioContext | null
  master: GainNode | null
  buses: Partial<Record<SoundBus, GainNode>> | null
  noise: AudioBuffer | null
  voices: Record<string, number>
  lastAt: Record<string, number>
  log: AudioLogEntry[]
  muted: boolean
  unlocked: boolean
  /** 已解码采样缓存（url -> buffer） */
  sampleCache: Map<string, AudioBuffer>
  /** 解码中的 url，防重复请求 */
  sampleLoading: Set<string>
  /** T5-04：活跃 PannerNode 数 + 最近一次空间化读数（e2e 探针） */
  spatialVoices: number
  spatialLast: SpatialReading | null
}

/** 一次空间化播放的读数（供 e2e 断言距离衰减 / 方位定位 / 声部回收） */
export interface SpatialReading {
  id: SoundId
  source: Vec3
  distance: number
  gain: number
  pan: number
  listener: SpatialListener
}

const runtime: AudioRuntime = {
  ctx: null,
  master: null,
  buses: null,
  noise: null,
  voices: {},
  lastAt: {},
  log: [],
  muted: readMuted(),
  unlocked: false,
  sampleCache: new Map<string, AudioBuffer>(),
  sampleLoading: new Set<string>(),
  spatialVoices: 0,
  spatialLast: null,
}

function readMuted(): boolean {
  try {
    return typeof localStorage !== 'undefined' && localStorage.getItem(MUTE_KEY) === '1'
  } catch {
    return false
  }
}

function record(id: SoundId, played: boolean, reason: AudioLogEntry['reason']) {
  runtime.log.push({ id, at: Date.now(), played, reason })
  if (runtime.log.length > 40) runtime.log.splice(0, runtime.log.length - 40)
}

/** 惰性建图：不在模块加载时就 new AudioContext（否则会被自动播放策略挂起并刷警告） */
function ensureContext(): AudioContext | null {
  if (typeof window === 'undefined') return null
  if (runtime.ctx) return runtime.ctx
  const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!Ctor) return null
  try {
    const ctx = new Ctor({ latencyHint: 'interactive' })
    const master = ctx.createGain()
    master.gain.value = runtime.muted ? 0 : masterVolume
    master.connect(ctx.destination)
    const buses = {} as Record<SoundBus, GainNode>
    for (const bus of ['ui', 'world', 'alert', 'ambience', 'music'] as SoundBus[]) {
      const g = ctx.createGain()
      g.gain.value = computeBusGain(bus, BUS_LEVEL[bus], musicVolume, sfxVolume)
      g.connect(master)
      buses[bus] = g
    }
    runtime.ctx = ctx
    runtime.master = master
    runtime.buses = buses
    applyBusGains(false)
    return ctx
  } catch {
    return null
  }
}

/**
 * 用户手势解锁。返回是否已经处于 running。
 * 在 headless / 无声卡环境下可能一直 suspended，此时播放会调度但听不到；
 * 我们仍记录日志，e2e 断言的是“音效被请求”，而不是“扬声器有声音”。
 */
// ── T2-24 月面风声氛围（程序化：噪声→lowpass→慢 LFO 起伏，零采样依赖）──
let windNodes: {
  src: AudioBufferSourceNode
  filter: BiquadFilterNode
  gain: GainNode
  lfo: OscillatorNode
  lfoGain: GainNode
} | null = null

export function startLunaWind(): void {
  if (windNodes) return
  const ctx = ensureContext()
  if (!ctx) return
  const seconds = 2
  const buf = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate)
  const data = buf.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  const src = ctx.createBufferSource()
  src.buffer = buf
  src.loop = true
  const filter = ctx.createBiquadFilter()
  filter.type = 'lowpass'
  filter.frequency.value = 420
  filter.Q.value = 0.6
  const gain = ctx.createGain()
  gain.gain.value = 0.12
  const lfo = ctx.createOscillator()
  lfo.frequency.value = 0.11
  const lfoGain = ctx.createGain()
  lfoGain.gain.value = 0.06
  lfo.connect(lfoGain).connect(gain.gain)
  src.connect(filter).connect(gain)
  // §153 红牌6：环境声走 ambience 总线（可被 ducking/统一调音），不再绕过总线直连 master
  const amb = runtime.buses?.ambience
  if (amb) gain.connect(amb)
  else if (runtime.master) gain.connect(runtime.master)
  else gain.connect(ctx.destination)
  src.start()
  lfo.start()
  windNodes = { src, filter, gain, lfo, lfoGain }
}

export function stopLunaWind(): void {
  if (!windNodes) return
  try {
    windNodes.src.stop()
    windNodes.lfo.stop()
    windNodes.gain.disconnect()
  } catch { /* 已停则忽略 */ }
  windNodes = null
}

// ── §166 章节专属音乐状态（程序化合成 pad，零外部素材；AAA 音频DoD「每章专属音乐状态」）──
let musicNodes: { oscs: OscillatorNode[]; gain: GainNode; lfo: OscillatorNode } | null = null
let musicState: { chapter: number; seed: number; kind: 'chapter' | 'ending' } | null = null

/** 章节→调式根音/速度（种子），保证不同章节听感可区分 */
function chapterMusicSeed(chapter: number): number {
  return 110 * Math.pow(2, ((chapter - 1) % 5) / 12) // 每章升半音阶偏移，5 章一循环
}

function buildMusicPad(seed: number, kind: 'chapter' | 'ending', lfoRate: number): void {
  const ctx = runtime.ctx
  if (!ctx) return
  const gain = ctx.createGain()
  gain.gain.value = kind === 'ending' ? 0.07 : 0.05
  const bus = runtime.buses?.music
  if (bus) gain.connect(bus)
  else if (runtime.master) gain.connect(runtime.master)
  else gain.connect(ctx.destination)
  // 结局主题用大三和弦（根/大三度/五度/八度）更明亮；章节用根/五度/八度
  const ratios = kind === 'ending' ? [1, 1.25, 1.5, 2] : [1, 1.5, 2]
  const oscs = ratios.map((ratio, i) => {
    const o = ctx.createOscillator()
    o.type = i === 0 ? 'sine' : 'triangle'
    o.frequency.value = seed * ratio
    o.detune.value = (i - 1) * 4
    o.connect(gain)
    o.start()
    return o
  })
  const lfo = ctx.createOscillator()
  lfo.frequency.value = lfoRate
  const lfoGain = ctx.createGain()
  lfoGain.gain.value = 0.02
  lfo.connect(lfoGain).connect(gain.gain)
  lfo.start()
  musicNodes = { oscs, gain, lfo }
}

export function startChapterMusic(chapter: number): void {
  const ctx = ensureContext()
  if (!ctx) return
  const seed = chapterMusicSeed(chapter)
  if (musicNodes && musicState?.kind === 'chapter' && musicState.chapter === chapter) return
  stopChapterMusic()
  buildMusicPad(seed, 'chapter', 0.07 + (chapter % 3) * 0.02)
  musicState = { chapter, seed: +seed.toFixed(2), kind: 'chapter' }
}

/** §173 结局主题曲（离港演出触发，大三和弦明亮 pad） */
export function startEndingTheme(): void {
  const ctx = ensureContext()
  if (!ctx) return
  if (musicNodes && musicState?.kind === 'ending') return
  stopChapterMusic()
  const seed = 146.83 // D3，明亮开阔
  buildMusicPad(seed, 'ending', 0.05)
  musicState = { chapter: -1, seed, kind: 'ending' }
}

export function stopChapterMusic(): void {
  if (!musicNodes) return
  try {
    musicNodes.oscs.forEach((o) => o.stop())
    musicNodes.lfo.stop()
    musicNodes.gain.disconnect()
  } catch { /* 已停则忽略 */ }
  musicNodes = null
}

export function chapterMusicSnapshot(): { chapter: number; seed: number; kind: 'chapter' | 'ending' } | null {
  return musicState
}

export function unlockAudio(): boolean {
  const ctx = ensureContext()
  if (!ctx) return false
  if (ctx.state === 'running') {
    runtime.unlocked = true
    return true
  }
  void ctx.resume().then(
    () => {
      // 不能在闭包里比较 ctx.state：TS 已把它收窄成非 running
      runtime.unlocked = runtime.ctx?.state === 'running'
    },
    () => {
      /* 被策略拒绝：保持静默，不抛错 */
    },
  )
  return runtime.ctx?.state === 'running'
}

export function setAudioMuted(muted: boolean) {
  runtime.muted = muted
  try {
    localStorage.setItem(MUTE_KEY, muted ? '1' : '0')
  } catch {
    /* 隐私模式忽略 */
  }
  if (runtime.master && runtime.ctx) {
    runtime.master.gain.setTargetAtTime(muted ? 0 : masterVolume, runtime.ctx.currentTime, 0.05)
  }
}

export function isAudioMuted(): boolean {
  return runtime.muted
}

export function toggleAudioMuted(): boolean {
  setAudioMuted(!runtime.muted)
  return runtime.muted
}

function noiseBuffer(ctx: AudioContext): AudioBuffer {
  if (runtime.noise) return runtime.noise
  const len = Math.floor(ctx.sampleRate * 1.5)
  const buf = ctx.createBuffer(1, len, ctx.sampleRate)
  const data = buf.getChannelData(0)
  let last = 0
  for (let i = 0; i < len; i++) {
    const white = Math.random() * 2 - 1
    // 轻微一阶低通，白噪声不那么“沙”
    last = last * 0.35 + white * 0.65
    data[i] = last
  }
  runtime.noise = buf
  return buf
}

/** 释放一个声部：振荡器/噪声源结束时减计数 */
function releaseVoice(id: SoundId) {
  const key = id
  runtime.voices[key] = Math.max(0, (runtime.voices[key] ?? 1) - 1)
}

/** 渲染单层。返回该层结束时间，便于统计声部时长。
 *  out 可以是总线 GainNode（2D）或 PannerNode（T5-04 空间化），二者都是 AudioNode。 */
function renderLayer(ctx: AudioContext, out: AudioNode, layer: SoundLayer, when: number, specGain: number) {
  const start = when + (layer.at ?? 0)
  const attack = Math.max(0.003, layer.attack ?? 0.006)
  const peak = Math.max(0.0001, layer.gain * specGain)
  const env = ctx.createGain()
  env.gain.setValueAtTime(0.0001, start)
  env.gain.linearRampToValueAtTime(peak, start + attack)
  // 指数收尾到 -60dB；线性 ramp 到 0 会在尾部产生咔哒
  env.gain.exponentialRampToValueAtTime(0.0001, start + layer.dur)
  env.connect(out)

  let head: AudioNode = env
  if (layer.filter) {
    const f = ctx.createBiquadFilter()
    f.type = layer.filter.type
    f.frequency.setValueAtTime(Math.max(40, layer.filter.from), start)
    if (layer.filter.to) {
      f.frequency.exponentialRampToValueAtTime(Math.max(40, layer.filter.to), start + layer.dur)
    }
    if (layer.filter.q !== undefined) f.Q.value = layer.filter.q
    f.connect(env)
    head = f
  }

  if (layer.kind === 'tone') {
    const osc = ctx.createOscillator()
    osc.type = layer.wave
    osc.frequency.setValueAtTime(Math.max(20, layer.from), start)
    if (layer.to !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, layer.to), start + layer.dur)
    }
    osc.connect(head)
    osc.start(start)
    osc.stop(start + layer.dur + 0.02)
  } else {
    const src = ctx.createBufferSource()
    src.buffer = noiseBuffer(ctx)
    src.loop = true
    src.connect(head)
    src.start(start)
    src.stop(start + layer.dur + 0.02)
  }
}

/**
 * 把 WALK 相机位姿写进 Web Audio 的 AudioListener。
 * 每次空间化播放同步一次即可（不必每帧写，避免无谓的 AudioParam 调度）。
 * 兼容旧版 setPosition/setOrientation；headless 或不支持时静默降级，不影响发声。
 */
function syncListener(ctx: AudioContext, pose: SpatialListener) {
  try {
    const l = ctx.listener
    const t = ctx.currentTime
    const [px, py, pz] = pose.position
    const [fx, fy, fz] = pose.forward
    const [ux, uy, uz] = pose.up
    if (l.positionX) {
      l.positionX.setValueAtTime(px, t)
      l.positionY.setValueAtTime(py, t)
      l.positionZ.setValueAtTime(pz, t)
      l.forwardX.setValueAtTime(fx, t)
      l.forwardY.setValueAtTime(fy, t)
      l.forwardZ.setValueAtTime(fz, t)
      l.upX.setValueAtTime(ux, t)
      l.upY.setValueAtTime(uy, t)
      l.upZ.setValueAtTime(uz, t)
    } else {
      const legacy = l as unknown as {
        setPosition: (x: number, y: number, z: number) => void
        setOrientation: (fx: number, fy: number, fz: number, ux: number, uy: number, uz: number) => void
      }
      legacy.setPosition(px, py, pz)
      legacy.setOrientation(fx, fy, fz, ux, uy, uz)
    }
  } catch {
    /* 不支持空间化的实现：保持 2D 播放，不抛错 */
  }
}

/** 创建并按 SPATIAL 参数配置一个 PannerNode；失败返回 null 走 2D 兜底 */
function createPanner(ctx: AudioContext, source: Vec3): PannerNode | null {
  try {
    const p = ctx.createPanner()
    p.panningModel = SPATIAL.panningModel
    p.distanceModel = SPATIAL.distanceModel
    p.refDistance = SPATIAL.refDistance
    p.maxDistance = SPATIAL.maxDistance
    p.rolloffFactor = SPATIAL.rolloffFactor
    const t = ctx.currentTime
    if (p.positionX) {
      p.positionX.setValueAtTime(source[0], t)
      p.positionY.setValueAtTime(source[1], t)
      p.positionZ.setValueAtTime(source[2], t)
    } else {
      ;(p as unknown as { setPosition: (x: number, y: number, z: number) => void })
        .setPosition(source[0], source[1], source[2])
    }
    return p
  } catch {
    return null
  }
}

/** 声音结束后释放声部计数，并断开 PannerNode（防止节点泄漏 / 性能口径） */
function finishVoice(id: SoundId, delayMs: number, panner: PannerNode | null) {
  window.setTimeout(() => {
    releaseVoice(id)
    if (panner) {
      try {
        panner.disconnect()
      } catch {
        /* 已断开：忽略 */
      }
      runtime.spatialVoices = Math.max(0, runtime.spatialVoices - 1)
    }
  }, delayMs)
}

/**
 * 播放音效。返回是否真的调度了声音。
 * 冷却与并发限制都在这里统一处理——调用方（store/UI/演出）不需要关心。
 *
 * T5-04：第二参数可选 `{ position }` 指定世界音源坐标；
 * 未指定时，若 WALK 激活且是 `world` 总线，则自动采用射线命中锚点空间化。
 * `ui` / `alert` 恒为 2D；非 WALK 且未指定坐标时走与旧版完全一致的 2D 路径。
 */
export function playSound(id: SoundId, opts?: { position?: Vec3 }): boolean {
  const spec = SOUND_SPECS[id]
  const now = typeof performance !== 'undefined' ? performance.now() : Date.now()
  const last = runtime.lastAt[id] ?? -1e9
  if (now - last < spec.cooldownMs) {
    record(id, false, 'cooldown')
    return false
  }
  if ((runtime.voices[id] ?? 0) >= spec.maxVoices) {
    record(id, false, 'too-many-voices')
    return false
  }
  if (runtime.muted) {
    record(id, false, 'muted')
    return false
  }
  const ctx = ensureContext()
  if (!ctx) {
    record(id, false, 'no-context')
    return false
  }
  runtime.lastAt[id] = now
  runtime.voices[id] = (runtime.voices[id] ?? 0) + 1
  const when = ctx.currentTime + 0.01
  const bus = runtime.buses?.[spec.bus] ?? runtime.master
  if (!bus) {
    record(id, false, 'no-context')
    return false
  }

  // §153 红牌6：ducking——world/alert 发声时压低环境声总线，结束后缓释恢复
  const ambBus = runtime.buses?.ambience
  if (ambBus && (spec.bus === 'world' || spec.bus === 'alert')) {
    const base = BUS_LEVEL.ambience
    ambBus.gain.cancelScheduledValues(when)
    ambBus.gain.setTargetAtTime(base * 0.4, when, 0.08)
    ambBus.gain.setTargetAtTime(base, when + 0.5, 0.4)
  }

  // ---- T5-04 空间化决策 ----
  const pose = audioSpatialBus.getListener()
  const source = opts?.position ?? (spec.bus === 'world' && pose.active ? audioSpatialBus.getSource() : null)
  let out: AudioNode = bus
  let panner: PannerNode | null = null
  if (spec.bus === 'world' && source) {
    panner = createPanner(ctx, source)
    if (panner) {
      syncListener(ctx, pose)
      panner.connect(bus)
      out = panner
      runtime.spatialVoices++
      const distance = spatialDistanceAt(pose, source)
      runtime.spatialLast = {
        id,
        source,
        distance,
        gain: spatialGainAt(distance),
        pan: spatialPanAt(pose, source),
        listener: pose,
      }
    }
  }

  // ---- T5-03 真实采样优先：命中缓存则播放采样，未命中先预热缓存并回退合成 ----
  let longest = 0
  let playedSample = false
  const sample = SAMPLE_MAP[id]
  if (sample) {
    const buf = runtime.sampleCache.get(sample.url)
    if (buf) {
      longest = playSampleBuffer(ctx, out, spec.gain * sample.gainMul, buf)
      playedSample = true
    } else {
      warmSample(sample.url)
      // 缓存未就绪：本轮走合成兜底，下轮生效
    }
  }
  if (!playedSample) {
    for (const layer of spec.layers) {
      renderLayer(ctx, out, layer, when, spec.gain)
      longest = Math.max(longest, (layer.at ?? 0) + layer.dur)
    }
  }
  // 声部在最长层结束后释放；不依赖 onended，避免某些内核不触发
  finishVoice(id, Math.ceil((longest + 0.25) * 1000), panner)
  record(id, true, 'ok')
  return true
}

/** 播放已解码采样：独立增益节点接输出节点（2D 总线或 PannerNode），返回时长 */
function playSampleBuffer(
  ctx: AudioContext,
  out: AudioNode,
  gain: number,
  buffer: AudioBuffer,
): number {
  const src = ctx.createBufferSource()
  src.buffer = buffer
  const g = ctx.createGain()
  g.gain.value = gain
  src.connect(g)
  g.connect(out)
  src.start()
  return buffer.duration
}

/** 异步拉取并解码采样（只请求一次；失败静默——下次触发会再试） */
function warmSample(url: string): void {
  if (runtime.sampleLoading.has(url)) return
  runtime.sampleLoading.add(url)
  fetch(url)
    .then((r) => r.arrayBuffer())
    .then((ab) => runtime.ctx?.decodeAudioData(ab))
    .then((buf) => {
      if (buf) runtime.sampleCache.set(url, buf)
    })
    .catch(() => {
      /* 网络抖动/解码失败：保持合成兜底，不升级为错误 */
    })
    .finally(() => runtime.sampleLoading.delete(url))
}
/** 页面隐藏时挂起，回来再恢复：避免后台标签页持续合成耗电 */
export function suspendAudio() {
  if (runtime.ctx && runtime.ctx.state === 'running') void runtime.ctx.suspend()
}

export function resumeAudio() {
  if (runtime.ctx && runtime.ctx.state === 'suspended' && runtime.unlocked) void runtime.ctx.resume()
}

export interface AudioSnapshot {
  unlocked: boolean
  muted: boolean
  state: AudioContextState | 'none'
  log: AudioLogEntry[]
}

export function audioSnapshot(): AudioSnapshot {
  return {
    unlocked: runtime.unlocked,
    muted: runtime.muted,
    state: runtime.ctx?.state ?? 'none',
    log: runtime.log.slice(-20),
  }
}

/** T5-04 空间音频探针：e2e 读它断言距离衰减 / 方位 / listener / 声部回收 */
export interface SpatialSnapshot {
  /** 空间化参数（只读配置） */
  config: typeof SPATIAL
  /** WALK 是否激活（listener 由相机发布） */
  active: boolean
  listener: SpatialListener
  /** 当前射线锚点 */
  source: Vec3 | null
  /** 活跃 PannerNode 数：播放结束必须回落，否则说明节点泄漏 */
  activePanners: number
  /** 最近一次空间化播放的读数 */
  last: SpatialReading | null
}

export function spatialSnapshot(): SpatialSnapshot {
  return {
    config: SPATIAL,
    active: audioSpatialBus.isActive(),
    listener: audioSpatialBus.getListener(),
    source: audioSpatialBus.getSource(),
    activePanners: runtime.spatialVoices,
    last: runtime.spatialLast,
  }
}

/** DEV/e2e 用：按给定世界坐标播放一次音效（绕过射线锚点，便于精确断言） */
export function playSoundAt(id: SoundId, position: Vec3): boolean {
  return playSound(id, { position })
}

/* ---- 拆出模块统一再导出（外部 from './audio/sound' 导入路径不变） ---- */
export * from './soundSpecs'
export * from './soundSpatial'
