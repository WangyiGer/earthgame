/**
 * 演出脚本（F1）
 * ---------------------------------------------------------------------------
 * 纯数据 + 纯函数，不含 React / Three / DOM。
 *
 * 为什么把“时间轴”从 UI 里抽出来：
 *   - 原来的过场动画各自用 `performance.now()` 在组件内部计时，UI 与相机、
 *     音效各自一套时钟，暂停/跳过后必然错位；
 *   - 现在由 store 的 `cinematicPhase` 统一推进，UI 只负责“第几幕长什么样”，
 *     相机只负责“第几秒在哪”，音效只负责“第几幕响什么”；
 *   - 三条线共用 `cinematicElapsed()`，跳过时一起结束，不会出现画面没了但
 *     镜头还锁着的状态。
 */

import type { CinematicKind } from '../game/types'
import type { SoundId } from '../audio/sound'

export type Vec3 = readonly [number, number, number]

export interface CinematicPhase {
  /** 该幕开始时间（秒） */
  at: number
  /** 稳定 id：音效/自动化测试都用它，不用中文标题 */
  id: string
  /** 屏幕上的小标题 */
  label: string
  /** 副标题（英文代号） */
  en: string
}

export interface CinematicCue {
  /** 在第几幕开始时播放 */
  phase: number
  sound: SoundId
}

export interface CinematicCameraKey {
  /** 秒 */
  at: number
  pos: Vec3
  look: Vec3
  fov: number
}

export interface CinematicScript {
  kind: 'stop' | 'global' | 'departure' | 'arrival' | 'ignition'
  /** 总时长（秒）：必须与 CinematicOverlay 的自动结束时间一致 */
  duration: number
  phases: CinematicPhase[]
  camera: CinematicCameraKey[]
  cues: CinematicCue[]
}

/**
 * 镜头设计（地球半径 = 8）：
 *   stop   —— 从晨昏线侧上方缓慢推近，画面里能看到地表由转到停；
 *   global —— 从月平线高度抬升到轨道，把“点亮”铺满整颗星球；
 *   departure —— 持续后拉，给星空留出向后飞驰的空间。
 */
/** 首座行星发动机所在经纬度（与 EarthScene.SurfaceEngines spots[0] 共用） */
export const IGNITION_ENGINE_SPOT = { lon: Math.PI * 0.26, lat: 0.34 } as const

/**
 * 点火电影镜头（地球半径 8）：首座发动机低机位仰拍。
 * 由发动机球面点 p 及当地法线 n / 东向 e / 北向 u 构造机位：
 *   0–2.4s 贴地缓慢推近 → 2.2–4.5s 等离子喷出瞬间抬头 → 4.5–7.6s 光柱冲出画面上缘。
 */
const IGNITION_CAMERA: CinematicCameraKey[] = (() => {
  const R = 8
  const { lon, lat } = IGNITION_ENGINE_SPOT
  const cl = Math.cos(lat)
  const sl = Math.sin(lat)
  const p: Vec3 = [R * cl * Math.cos(lon), R * sl, R * cl * Math.sin(lon)]
  const n: Vec3 = [cl * Math.cos(lon), sl, cl * Math.sin(lon)]
  const e: Vec3 = [-Math.sin(lon), 0, Math.cos(lon)]
  const u: Vec3 = [-sl * Math.cos(lon), cl, -sl * Math.sin(lon)]
  const at = (nOff: number, eOff: number, uOff: number): Vec3 => [
    p[0] + n[0] * nOff + e[0] * eOff + u[0] * uOff,
    p[1] + n[1] * nOff + e[1] * eOff + u[1] * uOff,
    p[2] + n[2] * nOff + e[2] * eOff + u[2] * uOff,
  ]
  // 机位高度 ≥0.75：必须站在地球外层大气壳（R≈8.56）之外，否则从壳内侧看整片天空被散射蓝雾糊满。
  // 退到 ~1.9 距离、视点压在塔基上方 0.7：画面下 1/3 留给七腿塔基与检修泛光，上 2/3 是冲出画框的光柱。
  return [
    { at: 0, pos: at(0.75, 1.85, -0.35), look: at(0.72, 0.05, -0.08), fov: 44 },
    { at: 2.4, pos: at(0.75, 1.6, -0.26), look: at(0.82, 0.02, -0.04), fov: 46 },
    { at: 4.5, pos: at(0.78, 1.35, -0.16), look: at(0.95, 0, 0), fov: 48 },
    { at: 7.6, pos: at(0.85, 1.45, -0.1), look: at(1.12, 0, 0), fov: 50 },
  ]
})()

export const CINEMATIC_SCRIPTS: Record<'stop' | 'global' | 'departure' | 'arrival' | 'ignition', CinematicScript> = {
  stop: {
    kind: 'stop',
    duration: 11,
    phases: [
      { at: 0, id: 'spin-control', label: '自转控制', en: 'ROTATION CONTROL' },
      { at: 1.4, id: 'decelerating', label: '减速中', en: 'DECELERATING' },
      { at: 5.0, id: 'tidal-lock', label: '潮汐锁定', en: 'TIDAL LOCK' },
      { at: 7.6, id: 'halted', label: '自转停止', en: 'ROTATION HALTED' },
    ],
    camera: [
      // 机位放在方舟（+X+Z）的对侧：避免领航员号挡镜头，同时能完整收进地球圆面。
      // 距离从 27.8 缓慢推到 23.8，配 41° fov，地球始终完整入画。
      { at: 0, pos: [-15.5, 17.5, 13.5], look: [0, 0, 0], fov: 43 },
      { at: 3.2, pos: [-14.0, 16.0, 12.4], look: [0, 0, 0], fov: 42 },
      { at: 7.0, pos: [-12.8, 14.8, 11.4], look: [0, 0, 0], fov: 42 },
      { at: 11, pos: [-13.1, 14.5, 11.7], look: [0, 0, 0], fov: 42.5 },
    ],
    cues: [
      { phase: 0, sound: 'earth_stop' },
      { phase: 3, sound: 'impact' },
    ],
  },

  global: {
    kind: 'global',
    duration: 9.5,
    phases: [
      { at: 0, id: 'array-online', label: '全球阵列', en: 'GLOBAL ARRAY' },
      { at: 1.8, id: 'plasma-inject', label: '等离子注入', en: 'PLASMA INJECTION' },
      { at: 4.6, id: 'synchronized', label: '光柱同步', en: 'SYNCHRONIZED' },
      { at: 6.8, id: 'ignition-confirmed', label: '万机点火', en: 'IGNITION CONFIRMED' },
    ],
    camera: [
      { at: 0, pos: [0, 9.7, 7.8], look: [0, 6.9, 0], fov: 46 },
      { at: 3.0, pos: [0, 11.4, 13.8], look: [0, 3.6, 0], fov: 50 },
      { at: 6.2, pos: [0, 12.9, 21.5], look: [0, 0.6, 0], fov: 54 },
      { at: 9.5, pos: [0, 13.5, 26], look: [0, 0, 0], fov: 56 },
    ],
    cues: [
      { phase: 0, sound: 'ignition' },
      { phase: 2, sound: 'intercept' },
      { phase: 3, sound: 'ignition' },
    ],
  },

  departure: {
    kind: 'departure',
    duration: 18,
    phases: [
      { at: 0, id: 'burn', label: '行星发动机全功率', en: 'FULL BURN' },
      { at: 4.5, id: 'break-orbit', label: '脱离太阳轨道', en: 'ORBIT DEPARTURE' },
      { at: 9.5, id: 'cruise', label: '巡航比邻星', en: 'CRUISE TO PROXIMA' },
      { at: 14, id: 'project-start', label: '移山计划启动', en: 'PROJECT START' },
    ],
    camera: [
      { at: 0, pos: [0, 3.4, 13.8], look: [0, 0, 0], fov: 42 },
      { at: 6, pos: [0, 5.2, 24], look: [0, 0, 0], fov: 48 },
      { at: 12, pos: [0, 7.6, 42], look: [0, 0, 0], fov: 56 },
      { at: 18, pos: [0, 9.2, 62], look: [0, 0, 0], fov: 62 },
    ],
    cues: [
      { phase: 0, sound: 'warp' },
      { phase: 1, sound: 'launch' },
    ],
  },

  ignition: {
    kind: 'ignition',
    duration: 7.6,
    phases: [
      { at: 0, id: 'plasma-inject', label: '等离子注入', en: 'PLASMA INJECTION' },
      { at: 1.0, id: 'confinement', label: '磁约束稳定', en: 'CONFINEMENT STABLE' },
      { at: 2.2, id: 'fusion-ignition', label: '重聚变点火', en: 'FUSION IGNITION' },
      { at: 4.4, id: 'global-feed', label: '全球直播接入', en: 'GLOBAL FEED ONLINE' },
    ],
    camera: IGNITION_CAMERA,
    cues: [],
  },

  arrival: {
    kind: 'arrival',
    duration: 6,
    phases: [
      { at: 0, id: 'approach', label: '轨道交会', en: 'ORBITAL RENDEZVOUS' },
      { at: 2.5, id: 'docking', label: '对接锁定', en: 'DOCKING CONFIRMED' },
      { at: 4.0, id: 'welcome', label: '欢迎回家', en: 'WELCOME HOME' },
    ],
    camera: [
      { at: 0, pos: [-8, 4, 12], look: [0, 0, 0], fov: 45 },
      { at: 3, pos: [-4, 3, 6], look: [0, 0.3, 0], fov: 50 },
      { at: 6, pos: [1.5, 0.3, 0.6], look: [0, 0.3, 0], fov: 65 },
    ],
    cues: [
      { phase: 0, sound: 'intercept' },
      { phase: 2, sound: 'dock' },
    ],
  },
}

export function cinematicScript(kind: CinematicKind | null | undefined): CinematicScript | null {
  // heroEarth 为纯相机 Hero Shot（HeroShotRig 驱动）；badEnd 为 UI 自驱动坏结局，均无分幕脚本
  if (!kind || kind === 'chapter' || kind === 'heroEarth' || kind === 'badEnd') return null
  return CINEMATIC_SCRIPTS[kind] ?? null
}

/** 演出已进行秒数（wall clock；演出期间游戏时钟是暂停的，所以必须用真实时间） */
export function cinematicElapsed(startedAt: number | null | undefined, now = Date.now()): number {
  if (!startedAt) return 0
  return Math.max(0, (now - startedAt) / 1000)
}

/** 当前第几幕（0-based） */
export function cinematicPhaseIndex(script: CinematicScript, elapsed: number): number {
  let index = 0
  for (let i = 0; i < script.phases.length; i++) {
    if (elapsed + 1e-6 >= script.phases[i].at) index = i
    else break
  }
  return index
}

const smoothstep = (t: number) => {
  const x = Math.min(1, Math.max(0, t))
  return x * x * (3 - 2 * x)
}

/**
 * 采样相机。纯函数，不接触 THREE：
 * 输出位置 / 注视点 / fov，由调用方转成相机位姿。
 */
export function sampleCinematicCamera(
  script: CinematicScript,
  elapsed: number,
  outPos: [number, number, number],
  outLook: [number, number, number],
): number {
  const keys = script.camera
  if (!keys.length) return 50
  const t = Math.max(0, Math.min(script.duration, elapsed))
  let i = 0
  while (i < keys.length - 1 && t >= keys[i + 1].at) i++
  const a = keys[i]
  const b = keys[Math.min(keys.length - 1, i + 1)]
  const span = Math.max(1e-4, b.at - a.at)
  const k = i === keys.length - 1 ? 0 : smoothstep((t - a.at) / span)
  for (let axis = 0; axis < 3; axis++) {
    outPos[axis] = a.pos[axis] + (b.pos[axis] - a.pos[axis]) * k
    outLook[axis] = a.look[axis] + (b.look[axis] - a.look[axis]) * k
  }
  return a.fov + (b.fov - a.fov) * k
}

/**
 * 地表自转速率倍率（停转演出专用）。
 * 引擎在触发瞬间就把 earthSpin 写成 0，若直接读它，画面会“瞬间静止”，
 * 缺少减速过程。这里用 6 秒的 smoothstep 把 1 缓慢压到 0，仅用于视觉。
 */
export function cinematicSpinFactor(kind: CinematicKind | null, elapsed: number): number {
  if (kind !== 'stop') return 1
  return 1 - smoothstep(elapsed / 6)
}

/**
 * 星空后掠强度（启航演出）：给背景星空一个 0→1 的加速曲线。
 * 纯数值，供 3D 层决定是否加拖尾/位移。
 */
export function cinematicWarpFactor(kind: CinematicKind | null, elapsed: number): number {
  if (kind !== 'departure') return 0
  return smoothstep((elapsed - 2) / 10)
}
