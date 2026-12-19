/**
 * 建模展示馆 · 灯光预设（阶段 AH）
 * ==================================================================
 * 4 套布光方案，全部作用在 ModelGallery 里既有的 6 盏灯 + RoomEnvironment IBL 上：
 *   · studio 影棚 —— 阶段 AG 之前的默认三点布光（暖白主光 + 冷青轮廓 + 环境反射）
 *   · golden 暖金 —— 落日工业摄影，琥珀主光 + 橙铜轮廓，钛 / 铜 / 铝合金高光更立体
 *   · noir   冷峻 —— 压低环境与暖补光，强化青蓝轮廓与高反差，像工业质检暗房
 *   · lunar  月面 —— 模拟月面实景的硬顶白光 + 冷灰月壤反光，与 LunaGalleryExhibits 观感对齐
 *
 * 只改「强度 / 颜色 / 环境反射强度」，灯位（主光右上前、轮廓左后等）保持固定，
 * 因此切换预设不会出现灯具位置跳变，由 GalleryLightRig 逐帧阻尼平滑过渡。
 *
 * 本文件是纯数据 + 纯函数（不 import three / React），便于单测与 App / UI 共用。
 */

export type GalleryLightId = 'studio' | 'golden' | 'noir' | 'lunar'

export interface GalleryLightPreset {
  id: GalleryLightId
  /** 中文名（UI 芯片） */
  name: string
  /** 英文名（大写标签） */
  enName: string
  /** 悬停提示 / 图例说明 */
  hint: string
  /** RoomEnvironment IBL 强度（scene.environmentIntensity） */
  env: number
  /** 环境底光 */
  ambient: { intensity: number; color: string }
  /** 右上前方主光（带阴影） */
  key: { intensity: number; color: string }
  /** 左后方轮廓光 */
  rim: { intensity: number; color: string }
  /** 顶部点光 */
  top: { intensity: number; color: string }
  /** 正面暖色补光 */
  warm: { intensity: number; color: string }
  /** 右后深蓝轮廓 */
  back: { intensity: number; color: string }
}

/** 芯片展示顺序（也是 L 键循环顺序） */
export const GALLERY_LIGHT_ORDER: GalleryLightId[] = ['studio', 'golden', 'noir', 'lunar']

export const GALLERY_LIGHTS: Record<GalleryLightId, GalleryLightPreset> = {
  studio: {
    id: 'studio',
    name: '影棚',
    enName: 'STUDIO',
    hint: '默认三点布光：暖白主光 + 冷青轮廓 + 环境反射',
    env: 0.62,
    ambient: { intensity: 0.28, color: '#9fc6e8' },
    key: { intensity: 2.3, color: '#fff2dd' },
    rim: { intensity: 1.15, color: '#35e0ff' },
    top: { intensity: 30, color: '#35e0ff' },
    warm: { intensity: 8, color: '#ffd9a0' },
    back: { intensity: 9, color: '#2f8fff' },
  },
  golden: {
    id: 'golden',
    name: '暖金',
    enName: 'GOLDEN',
    hint: '落日工业摄影：琥珀主光 + 橙铜轮廓，适合看钛合金 / 铜件高光',
    env: 0.46,
    ambient: { intensity: 0.2, color: '#d9a066' },
    key: { intensity: 3.2, color: '#ffcf8a' },
    rim: { intensity: 1.9, color: '#ff8a3c' },
    top: { intensity: 20, color: '#ffb347' },
    warm: { intensity: 16, color: '#ffe2b8' },
    back: { intensity: 8, color: '#b85a1e' },
  },
  noir: {
    id: 'noir',
    name: '冷峻',
    enName: 'NOIR',
    hint: '冷青工业风：压低环境反射与暖补光，强化青蓝轮廓与高反差',
    env: 0.3,
    ambient: { intensity: 0.12, color: '#6d8fb5' },
    key: { intensity: 1.6, color: '#cfe8ff' },
    rim: { intensity: 2.6, color: '#35e0ff' },
    top: { intensity: 42, color: '#2f8fff' },
    warm: { intensity: 3.5, color: '#7fb6ff' },
    back: { intensity: 16, color: '#1a5cff' },
  },
  lunar: {
    id: 'lunar',
    name: '月面',
    enName: 'LUNAR',
    hint: '模拟月面实景：硬顶白日光 + 冷灰月壤反光，接近基地落位观感',
    env: 0.22,
    ambient: { intensity: 0.2, color: '#c3ccd6' },
    key: { intensity: 3.8, color: '#fffdf5' },
    rim: { intensity: 0.4, color: '#88a6cc' },
    top: { intensity: 8, color: '#9fb8cc' },
    warm: { intensity: 2.5, color: '#e6d2b5' },
    back: { intensity: 2, color: '#3a4656' },
  },
}

export const GALLERY_LIGHT_DEFAULT: GalleryLightId = 'studio'

export function isGalleryLightId(v: unknown): v is GalleryLightId {
  return typeof v === 'string' && (GALLERY_LIGHT_ORDER as string[]).includes(v)
}

/** L 键循环：按 GALLERY_LIGHT_ORDER 顺序切到下一套预设 */
export function nextGalleryLight(cur: GalleryLightId): GalleryLightId {
  const i = GALLERY_LIGHT_ORDER.indexOf(cur)
  return GALLERY_LIGHT_ORDER[(i + 1) % GALLERY_LIGHT_ORDER.length]
}

/**
 * 阶段 AI：布光方位环（单位：度）
 * 主光 / 轮廓光 / 暖补光 / 右后轮廓 4 盏灯整体绕场地 Y 轴旋转，模拟转动「反光板 / 灯架」；
 * 环境底光与顶部中心点光不随方位变化（位置在轴上或作为全局底光）。
 * 约定：0° = 阶段 AH 及之前的灯位；正值 = 灯组绕 Y 轴逆时针（俯视）扫过展品正面。
 */
export const GALLERY_LIGHT_AZ_STEP = 15

/** 把任意角度归一到 (-180, 180] */
export function normalizeLightAz(deg: number): number {
  if (!Number.isFinite(deg)) return 0
  let a = deg % 360
  if (a > 180) a -= 360
  if (a <= -180) a += 360
  return Math.round(a * 10) / 10
}

/** 单步旋转（dir = ±1，步长 15°） */
export function stepLightAz(cur: number, dir: number): number {
  return normalizeLightAz(cur + dir * GALLERY_LIGHT_AZ_STEP)
}

/** UI 显示：0° / +45° / −30° */
export function formatLightAz(deg: number): string {
  const n = normalizeLightAz(deg)
  const body = Number.isInteger(n) ? String(n) : n.toFixed(1)
  return `${n > 0 ? '+' : ''}${body}°`
}