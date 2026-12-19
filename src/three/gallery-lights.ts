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

/**
 * 阶段 AL：主光仰角（第一项「单灯独立位置 / 高度」控制，单位：度）
 * 只移动主光 gal-key：沿基准水平方向 (7.5, 9) 在半径 17.5 m 的球面上抬升 / 压低：
 *   · 48° ≈ 阶段 AH/AI 原灯位 [7.5, 13, 9]（原半径 √(7.5²+13²+9²) = 17.5，仰角 atan2(13, √137.25) ≈ 48°）
 *   · 仰角越小 → 灯越低越侧（掠射长影）；越大 → 越接近顶光（俯视硬阴影）
 * 与阶段 AI 方位环正交叠加：世界坐标 = R_y(azimuth) · keyLightLocalPosition(elev)。
 */
export const GALLERY_KEY_ELEV_DEFAULT = 48
export const GALLERY_KEY_ELEV_MIN = 15
export const GALLERY_KEY_ELEV_MAX = 80
export const GALLERY_KEY_ELEV_STEP = 5
export const KEY_LIGHT_RADIUS = 17.5

const KEY_DIR_X = 7.5 / Math.hypot(7.5, 9)
const KEY_DIR_Z = 9 / Math.hypot(7.5, 9)

/** 主光仰角钳制到 [15, 80]，非有限数回退默认 48°（保留 1 位小数） */
export function normalizeKeyElev(deg: number): number {
  if (!Number.isFinite(deg)) return GALLERY_KEY_ELEV_DEFAULT
  const c = Math.min(GALLERY_KEY_ELEV_MAX, Math.max(GALLERY_KEY_ELEV_MIN, deg))
  return Math.round(c * 10) / 10
}

/** 单步抬升 / 压低（dir = ±1，步长 5°，在 15°–80° 处钳制） */
export function stepKeyElev(cur: number, dir: number): number {
  return normalizeKeyElev(normalizeKeyElev(cur) + dir * GALLERY_KEY_ELEV_STEP)
}

/** UI 显示：48° / 72.5° */
export function formatKeyElev(deg: number): string {
  const n = normalizeKeyElev(deg)
  const body = Number.isInteger(n) ? String(n) : n.toFixed(1)
  return `${body}°`
}

/** 主光在方位环 group 内的本地坐标（48° → ≈ [7.496, 13.005, 8.996]，与原 [7.5,13,9] 误差 < 0.01 m） */
export function keyLightLocalPosition(elevDeg: number): [number, number, number] {
  const th = (normalizeKeyElev(elevDeg) * Math.PI) / 180
  const hr = KEY_LIGHT_RADIUS * Math.cos(th)
  return [hr * KEY_DIR_X, KEY_LIGHT_RADIUS * Math.sin(th), hr * KEY_DIR_Z]
}

/**
 * 阶段 AM：曝光补偿（相机参数第一项，单位 EV：曝光值档）
 * 展示馆渲染器直接出图（无后期合成器），曝光 = 基准 0.78（与 StudioEnvironment 的展示间专属曝光一致）× 2^EV：
 *   · 0 EV = 0.78（阶段 AH–AL 默认画面）；每 ±1 EV 亮度翻倍 / 减半
 *   · 范围 −2 … +2 EV，步长 0.5 EV（−2 EV = 0.195 极暗氛围；+2 EV = 3.12 高调亮拍）
 * 实时作用于 WebGL 画布（tone mapping 曝光），拍照模式预览与导出的 PNG 同源生效。
 */
export const GALLERY_EXPOSURE_DEFAULT = 0
export const GALLERY_EXPOSURE_MIN = -2
export const GALLERY_EXPOSURE_MAX = 2
export const GALLERY_EXPOSURE_STEP = 0.5
/** 展示间基准曝光（与 StudioEnvironment.tsx 的 gl.toneMappingExposure = 0.78 对齐） */
export const GALLERY_BASE_EXPOSURE = 0.78

/** 曝光补偿钳制到 [−2, +2] EV，非有限数回退 0（保留 2 位小数，避免浮点误差累积） */
export function normalizeExposure(ev: number): number {
  if (!Number.isFinite(ev)) return GALLERY_EXPOSURE_DEFAULT
  const c = Math.min(GALLERY_EXPOSURE_MAX, Math.max(GALLERY_EXPOSURE_MIN, ev))
  return Math.round(c * 100) / 100
}

/** 单步曝光补偿（dir = ±1，步长 0.5 EV，在 −2 / +2 处钳制） */
export function stepExposure(cur: number, dir: number): number {
  return normalizeExposure(normalizeExposure(cur) + dir * GALLERY_EXPOSURE_STEP)
}

/** UI 显示（不带单位）：0.0 / +0.5 / -1.0（一位小数，正数带 +，四舍五入到 0 时归一为 0.0） */
export function formatExposure(ev: number): string {
  const r = Math.round(normalizeExposure(ev) * 10) / 10
  if (r === 0) return '0.0'
  return r > 0 ? `+${r.toFixed(1)}` : r.toFixed(1)
}

/** 亮度倍率 2^EV（+1 EV = ×2，−1 EV = ×0.5） */
export function exposureFactor(ev: number): number {
  return Math.pow(2, normalizeExposure(ev))
}

/** 最终渲染器曝光值：gl.toneMappingExposure = 0.78 × 2^EV（0 EV → 0.78，+1 → 1.56，−1 → 0.39） */
export function galleryToneMappingExposure(ev: number): number {
  return GALLERY_BASE_EXPOSURE * exposureFactor(ev)
}

/**
 * 阶段 AN：主光独立方位偏移（度）——只旋转主光，其余 3 盏造型灯（轮廓 / 暖补 / 后轮廓）不动
 * 在阶段 AI 方位环（整组绕 Y）+ 阶段 AL 主光仰角之上，再给主光一个独立的绕 Y 偏移：
 *   世界坐标 = R_y(azimuth) · R_y(keyAz) · keyLightLocalPosition(elev) = R_y(azimuth + keyAz) · keyLightLocalPosition(elev)
 * 约定与方位环一致：0° = 跟随灯组方位环；正值 = 主光绕 Y 逆时针（俯视）扫过展品正面；归一到 (-180, 180]。
 */
export const GALLERY_KEY_AZ_DEFAULT = 0
export const GALLERY_KEY_AZ_STEP = 15

/** 单步旋转主光独立方位（dir = ±1，步长 15°，跨 ±180° 回绕） */
export function stepKeyAz(cur: number, dir: number): number {
  return normalizeLightAz(normalizeLightAz(cur) + dir * GALLERY_KEY_AZ_STEP)
}

/**
 * 主光在「方位环 group 本地坐标」中再叠加独立方位偏移后的坐标：
 * 先按仰角取球面灯位 keyLightLocalPosition(elev)，再绕 Y 旋转 azOffset（与 three rotation.y 同向：
 * x' = x cosθ + z sinθ, z' = −x sinθ + z cosθ）。azOffset = 0 时与 keyLightLocalPosition 完全一致。
 */
export function keyLightAzPosition(elevDeg: number, azOffsetDeg: number): [number, number, number] {
  const [x, y, z] = keyLightLocalPosition(elevDeg)
  const t = (normalizeLightAz(azOffsetDeg) * Math.PI) / 180
  const c = Math.cos(t)
  const s = Math.sin(t)
  return [x * c + z * s, y, -x * s + z * c]
}

/**
 * 阶段 AO：镜头视场角（相机参数第二项，单位：度，垂直 FOV）—— 透视相机 camera.fov
 * 展示馆镜头默认 50°（与 SceneCanvas 的 camera fov = 50 对齐）；范围 24°–72°、步长 2°：
 *   · 数值更大 = 广角：画面更宽、透视夸张（近大远小），适合拍全场景 / 展品阵列
 *   · 数值更小 = 长焦：视角收窄、空间压缩感，适合拍展品局部 / 细节特写
 * 全画幅等效焦距按 24 mm 片门高换算：f = 12 / tan(FOV / 2)（50° ≈ 26 mm，24° ≈ 56 mm，72° ≈ 17 mm）。
 * 与阶段 AM 曝光补偿一样属于「相机参数」，实时作用于 WebGL 画布与拍照导出。
 */
export const GALLERY_FOV_DEFAULT = 50
export const GALLERY_FOV_MIN = 24
export const GALLERY_FOV_MAX = 72
export const GALLERY_FOV_STEP = 2

/** 视场角钳制到 [24, 72]，非有限数回退默认 50°（保留 1 位小数） */
export function normalizeFov(deg: number): number {
  if (!Number.isFinite(deg)) return GALLERY_FOV_DEFAULT
  const c = Math.min(GALLERY_FOV_MAX, Math.max(GALLERY_FOV_MIN, deg))
  return Math.round(c * 10) / 10
}

/** 单步缩放视场角（dir = ±1，步长 2°，在 24° / 72° 处钳制；dir > 0 = 广角，dir < 0 = 长焦） */
export function stepFov(cur: number, dir: number): number {
  return normalizeFov(normalizeFov(cur) + dir * GALLERY_FOV_STEP)
}

/** UI 显示：50° / 24° / 72.5° */
export function formatFov(deg: number): string {
  const n = normalizeFov(deg)
  const body = Number.isInteger(n) ? String(n) : n.toFixed(1)
  return `${body}°`
}

/** 全画幅 35 mm 等效焦距（按 24 mm 片门高）：f = 12 / tan(FOV / 2)，单位 mm（保留 1 位小数） */
export function fovToFocal35(fovDeg: number): number {
  const half = (normalizeFov(fovDeg) * Math.PI) / 360
  return Math.round((12 / Math.tan(half)) * 10) / 10
}

/** UI 辅助文案：≈26mm / ≈56mm / ≈17mm（由未取整焦距四舍五入到整数毫米，避免 56.46→56.5→57 的二次进位） */
export function formatFocal35(fovDeg: number): string {
  const half = (normalizeFov(fovDeg) * Math.PI) / 360
  return `≈${Math.round(12 / Math.tan(half))}mm`
}

/**
 * 阶段 AP：景深虚化（Depth of Field，相机参数第三项）—— 展示馆后期合成器 DepthOfFieldEffect
 * 强度 0–1、步长 0.1、默认 0（关闭；关闭时不挂载 DoF，画面与阶段 AO 逐像素一致）。
 * 焦平面 = 当前选中展品中心（ModelGallery 的 driver 每帧把相机到焦点的世界距离写入 galleryDofBridge.focusDistance）。
 * 强度 → 后期参数（纯函数，单测）：
 *   · bokehScale：弥散圆散景放大倍数（0 → 0 关闭；0.1 → 1.04；0.5 →2.8；1.0 → 5.0）
 *   · focusRange：焦平面到「完全虚化」的世界距离（m）：0.1 → 9.35 m；0.5 → 6.75 m；1.0 → 3.5 m
 *     （越小景深越浅：离焦平面几米就彻底化开；1.0 时仍保留 3.5 m 清晰区，
 *       保证全景下体积较大的选中展品（对接环 / 底座）主体锐利，只有背景与侧前展品化开）
 */
export const GALLERY_DOF_DEFAULT = 0
export const GALLERY_DOF_MIN = 0
export const GALLERY_DOF_MAX = 1
export const GALLERY_DOF_STEP = 0.1

/** 景深强度钳制到 [0, 1]，非有限数回退默认 0（关闭），保留 1 位小数 */
export function normalizeDof(v: number): number {
  if (!Number.isFinite(v)) return GALLERY_DOF_DEFAULT
  const c = Math.min(GALLERY_DOF_MAX, Math.max(GALLERY_DOF_MIN, v))
  return Math.round(c * 10) / 10
}

/** 单步调节景深强度（dir = ±1，步长 0.1，在 0 / 1 处钳制；0 = 关闭） */
export function stepDof(cur: number, dir: number): number {
  return normalizeDof(normalizeDof(cur) + dir * GALLERY_DOF_STEP)
}

/** UI 数值显示：0.0 … 1.0（1 位小数） */
export function formatDof(v: number): string {
  return normalizeDof(v).toFixed(1)
}

/** UI 辅助标签：关 / 弱（0.1–0.3）/ 中（0.4–0.7）/ 强（0.8–1.0） */
export function dofLabel(v: number): string {
  const n = normalizeDof(v)
  if (n <= 0) return '关'
  if (n <= 0.3) return '弱'
  if (n <= 0.7) return '中'
  return '强'
}

/** 景深强度 → DepthOfFieldEffect.bokehScale（0 关闭；0.6 + 4.4 × 强度，保留 2 位小数） */
export function dofBokehScale(v: number): number {
  const n = normalizeDof(v)
  if (n <= 0) return 0
  return Math.round((0.6 + n * 4.4) * 100) / 100
}

/** 景深强度 → 焦平面到完全虚化的世界距离（m）：10 − 6.5 × 强度（0.1 → 9.35；0.5 → 6.75；1.0 → 3.5） */
export function dofFocusRange(v: number): number {
  const n = normalizeDof(v)
  return Math.round((10 - n * 6.5) * 100) / 100
}

/**
 * 阶段 AQ：其余 3 盏造型灯（轮廓 rim / 暖补 warm / 后轮廓 back）单灯独立控制 —— 方位 / 强度 / 色温
 * 阶段 AN 已让主光 gal-key 拥有独立方位；这里把另外 3 盏「造型灯」也各自独立出来，每盏 3 个参数：
 *   · az    独立方位偏移（度，(-180, 180]，步长 15°，默认 0 = 跟随灯组方位环阶段 AI）
 *           灯位 = R_y(azOffset) · 阶段 AH 原灯位（在方位环 group 本地坐标内，再叠 group.rotation.y）；
 *           0° 时与阶段 AH/AI/AN 的原灯位逐位一致（AI 回归的 worldMatch 不变）
 *   · power 强度倍率（%，0–200，步长 10，默认 100 = 预设原始强度；实际强度 = 预设强度 × power / 100）
 *   · temp  色温（K，0 = 预设原色；2500–10000 K，步长 500；> 0 时用色温换算色覆盖该灯预设色）
 *   · elev  仰角偏移（度，阶段 AR：−15…+50，步长 5，默认 0 = 原灯位仰角；等半径球面抬升 / 压低，实际仰角钳 5–80°）
 *   · dist  灯位距离倍率（%，阶段 AS：50–150，步长 10，默认 100 = 原灯位半径；沿当前方向收近 / 推远，R = R₀ × dist / 100）
 * 三盏灯的默认参数（0° / 0° / 100% / 100% / 0）与阶段 AP 的布光逐项一致，不改变任何既有回归口径。
 */
export type GalleryShaperId = 'rim' | 'warm' | 'back'

export const GALLERY_SHAPER_ORDER: GalleryShaperId[] = ['rim', 'warm', 'back']

export const GALLERY_SHAPER_META: Record<
  GalleryShaperId,
  { name: string; en: string; kind: 'directional' | 'point'; base: [number, number, number]; hint: string }
> = {
  rim: { name: '轮廓', en: 'RIM', kind: 'directional', base: [-8, 4.5, -6], hint: '左后冷青轮廓光（平行光，勾金属边缘）' },
  warm: { name: '暖补', en: 'WARM', kind: 'point', base: [-6, 3.2, 7], hint: '左前暖色补光（点光，照亮正面阴影）' },
  back: { name: '后轮廓', en: 'BACK', kind: 'point', base: [7, 3, -6], hint: '右后深蓝轮廓光（点光，把展品从背景里勾出来）' },
}

export function isGalleryShaperId(v: unknown): v is GalleryShaperId {
  return v === 'rim' || v === 'warm' || v === 'back'
}

/** 循环切换造型灯：rim → warm → back → rim（快捷键 K） */
export function nextGalleryShaper(id: GalleryShaperId): GalleryShaperId {
  const i = GALLERY_SHAPER_ORDER.indexOf(id)
  return GALLERY_SHAPER_ORDER[(i + 1) % GALLERY_SHAPER_ORDER.length]
}

export interface GalleryShaperTweak {
  /** 独立方位偏移（度，(-180, 180]，默认 0 = 跟随灯组方位环） */
  az: number
  /** 阶段 AR：仰角偏移（度，−15…+50，默认 0 = 阶段 AH 原灯位仰角；等半径球面抬升 / 压低，实际仰角钳制 5–80°） */
  elev: number
  /** 阶段 AS：灯位距离倍率（%，50–150，步长 10，默认 100 = 阶段 AH 原灯位半径；灯沿当前方向收近 / 推远） */
  dist: number
  /** 强度倍率（%，0–200，默认 100 = 预设原强度） */
  power: number
  /** 色温（K，0 = 预设原色；2500–10000，步长 500） */
  temp: number
}

export type GalleryShaperTweaks = Record<GalleryShaperId, GalleryShaperTweak>

export const GALLERY_SHAPER_AZ_DEFAULT = 0
export const GALLERY_SHAPER_AZ_STEP = 15
export const GALLERY_SHAPER_POWER_DEFAULT = 100
export const GALLERY_SHAPER_POWER_MIN = 0
export const GALLERY_SHAPER_POWER_MAX = 200
export const GALLERY_SHAPER_POWER_STEP = 10
/** 色温 0 = 预设原色（不覆盖预设色）；> 0 为绝对 K 值 */
export const GALLERY_SHAPER_TEMP_DEFAULT = 0
export const GALLERY_SHAPER_TEMP_MIN = 2500
export const GALLERY_SHAPER_TEMP_MAX = 10000
export const GALLERY_SHAPER_TEMP_STEP = 500
/** 从「预设原色 0」第一次 +/− 跳到的色温：+ → 6500K（标准日光白），− → 3000K（钨丝暖光） */
export const GALLERY_SHAPER_TEMP_FIRST_UP = 6500
export const GALLERY_SHAPER_TEMP_FIRST_DOWN = 3000
/**
 * 阶段 AR：造型灯仰角偏移（度）—— 相对阶段 AH 原灯位仰角的偏移量，默认 0 = 原灯位：
 *   · 原灯位仰角：rim ≈ 24.2°（[-8,4.5,-6]）、warm ≈ 19.2°（[-6,3.2,7]）、back ≈ 18.0°（[7,3,-6]）
 *   · −15° 压低贴地掠射（长影、勾底缘）；+50° 抬向顶光（俯视硬光）
 *   · 抬升 / 压低沿「以展台中心为球心、原灯位到中心距离 R 为半径」的球面进行：灯到展品距离恒定
 */
export const GALLERY_SHAPER_ELEV_DEFAULT = 0
export const GALLERY_SHAPER_ELEV_MIN = -15
export const GALLERY_SHAPER_ELEV_MAX = 50
export const GALLERY_SHAPER_ELEV_STEP = 5
/** 叠加偏移后的实际仰角钳制范围（度）：5°（不穿展台）– 80°（接近顶光，与主光仰角上限一致） */
export const GALLERY_SHAPER_ABS_ELEV_MIN = 5
export const GALLERY_SHAPER_ABS_ELEV_MAX = 80
/**
 * 阶段 AS：造型灯灯位距离倍率（%）—— 沿当前灯位方向（方位 / 仰角之后）缩放灯到展台中心的距离，默认 100 = 原半径：
 *   · 50% 收近（贴进展品：点光按平方反比更亮更硬、明暗反差更大；rim 平行光只改灯位不影响方向）
 *   · 150% 推远（更均匀柔和的补光；warm / back 是 distance=16 的点光，150% 半径 ≈ 14.6 m < 16 m 不会衰减到 0）
 *   · R = 原灯位半径 R₀ × dist / 100：rim 10.966 m → 5.483…16.449；warm 9.759 → 4.880…14.639；back 9.695 → 4.848…14.543
 */
export const GALLERY_SHAPER_DIST_DEFAULT = 100
export const GALLERY_SHAPER_DIST_MIN = 50
export const GALLERY_SHAPER_DIST_MAX = 150
export const GALLERY_SHAPER_DIST_STEP = 10

/** 单盏造型灯默认参数（0° 方位 / 0° 仰角 / 100% 距离 / 100% 强度 / 预设原色） */
export function defaultGalleryShaperTweak(): GalleryShaperTweak {
  return {
    az: GALLERY_SHAPER_AZ_DEFAULT,
    elev: GALLERY_SHAPER_ELEV_DEFAULT,
    dist: GALLERY_SHAPER_DIST_DEFAULT,
    power: GALLERY_SHAPER_POWER_DEFAULT,
    temp: GALLERY_SHAPER_TEMP_DEFAULT,
  }
}

/** 3 盏造型灯默认参数（每次返回新对象，可直接作为 React state 初值） */
export function defaultGalleryShapers(): GalleryShaperTweaks {
  return { rim: defaultGalleryShaperTweak(), warm: defaultGalleryShaperTweak(), back: defaultGalleryShaperTweak() }
}

/** 单步旋转造型灯独立方位（dir = ±1，步长 15°，归一到 (-180, 180]；与主光方位同一口径） */
export function stepShaperAz(cur: number, dir: number): number {
  return normalizeLightAz(normalizeLightAz(cur) + dir * GALLERY_SHAPER_AZ_STEP)
}

/** 造型灯仰角偏移钳制到 [−15, +50]°，非有限数回退 0（保留 1 位小数；0 = 原灯位仰角） */
export function normalizeShaperElev(deg: number): number {
  if (!Number.isFinite(deg)) return GALLERY_SHAPER_ELEV_DEFAULT
  const c = Math.min(GALLERY_SHAPER_ELEV_MAX, Math.max(GALLERY_SHAPER_ELEV_MIN, deg))
  return Math.round(c * 10) / 10
}

/** 单步抬升 / 压低造型灯仰角（dir = ±1，步长 5°，在 −15° / +50° 处钳制） */
export function stepShaperElev(cur: number, dir: number): number {
  return normalizeShaperElev(normalizeShaperElev(cur) + dir * GALLERY_SHAPER_ELEV_STEP)
}

/** UI 显示：0° / +15° / -15°（带符号，与方位偏移 formatLightAz 同口径；正 = 抬高，负 = 压低） */
export function formatShaperElev(deg: number): string {
  const n = normalizeShaperElev(deg)
  const body = Number.isInteger(n) ? String(n) : n.toFixed(1)
  return `${n > 0 ? '+' : ''}${body}°`
}

/** 造型灯灯位距离倍率钳制到 [50, 150]%，按 10% 取整；非有限数回退 100%（= 原灯位半径） */
export function normalizeShaperDist(pct: number): number {
  if (!Number.isFinite(pct)) return GALLERY_SHAPER_DIST_DEFAULT
  const c = Math.min(GALLERY_SHAPER_DIST_MAX, Math.max(GALLERY_SHAPER_DIST_MIN, pct))
  return Math.round(c / GALLERY_SHAPER_DIST_STEP) * GALLERY_SHAPER_DIST_STEP
}

/** 单步调节造型灯灯位距离倍率（dir = ±1，步长 10%，在 50% / 150% 处钳制） */
export function stepShaperDist(cur: number, dir: number): number {
  return normalizeShaperDist(normalizeShaperDist(cur) + dir * GALLERY_SHAPER_DIST_STEP)
}

/** UI 数值显示：100% / 50% / 150% */
export function formatShaperDist(pct: number): string {
  return `${normalizeShaperDist(pct)}%`
}

/** 造型灯强度倍率钳制到 [0, 200]%，按 10% 取整；非有限数回退 100% */
export function normalizeShaperPower(p: number): number {
  if (!Number.isFinite(p)) return GALLERY_SHAPER_POWER_DEFAULT
  const c = Math.min(GALLERY_SHAPER_POWER_MAX, Math.max(GALLERY_SHAPER_POWER_MIN, p))
  return Math.round(c / GALLERY_SHAPER_POWER_STEP) * GALLERY_SHAPER_POWER_STEP
}

/** 单步调节造型灯强度倍率（dir = ±1，步长 10%，在 0 / 200 处钳制） */
export function stepShaperPower(cur: number, dir: number): number {
  return normalizeShaperPower(normalizeShaperPower(cur) + dir * GALLERY_SHAPER_POWER_STEP)
}

/** 色温钳制：≤ 0 或非有限数 → 0（预设原色）；否则钳制到 [2500, 10000] 并按 500 K 取整 */
export function normalizeShaperTemp(k: number): number {
  if (!Number.isFinite(k) || k <= 0) return GALLERY_SHAPER_TEMP_DEFAULT
  const c = Math.min(GALLERY_SHAPER_TEMP_MAX, Math.max(GALLERY_SHAPER_TEMP_MIN, k))
  return Math.round(c / GALLERY_SHAPER_TEMP_STEP) * GALLERY_SHAPER_TEMP_STEP
}

/**
 * 单步调节造型灯色温（dir = +1 更冷更蓝 / −1 更暖更黄）：
 *   · 0（预设原色）起步：+ → 6500K；− → 3000K
 *   · 其余按 500 K 步进，在 2500 K / 10000 K 处钳制（回到预设原色请点数值复位）
 */
export function stepShaperTemp(cur: number, dir: number): number {
  const n = normalizeShaperTemp(cur)
  if (dir === 0) return n
  if (n === GALLERY_SHAPER_TEMP_DEFAULT) return dir > 0 ? GALLERY_SHAPER_TEMP_FIRST_UP : GALLERY_SHAPER_TEMP_FIRST_DOWN
  return normalizeShaperTemp(n + dir * GALLERY_SHAPER_TEMP_STEP)
}

/** UI 数值显示：100% / 0% / 200% */
export function formatShaperPower(p: number): string {
  return `${normalizeShaperPower(p)}%`
}

/** UI 数值显示：预设（= 预设原色）/ 6500K / 10000K */
export function formatShaperTemp(k: number): string {
  const n = normalizeShaperTemp(k)
  return n <= 0 ? '预设' : `${n}K`
}

/**
 * 色温 K → sRGB [r, g, b]（0–255 整数；Tanner Helland 近似：2500K 暖橙 → 6500K 日光白 → 10000K 冷蓝）
 * 纯函数，与 three 无关；gallery-lights 的造型灯色温覆盖与单测都走这里。
 */
export function kelvinToRgb(kelvin: number): [number, number, number] {
  const t = Math.min(40000, Math.max(1000, Number.isFinite(kelvin) ? kelvin : 6500)) / 100
  let r: number
  let g: number
  let b: number
  if (t <= 66) r = 255
  else r = 329.698727446 * Math.pow(t - 60, -0.1332047592)
  if (t <= 66) g = 99.4708025861 * Math.log(t) - 161.1195681661
  else g = 288.1221695283 * Math.pow(t - 60, -0.0755148492)
  if (t >= 66) b = 255
  else if (t <= 19) b = 0
  else b = 138.5177312231 * Math.log(t - 10) - 305.0447927307
  const clamp = (v: number) => Math.min(255, Math.max(0, Math.round(v)))
  return [clamp(r), clamp(g), clamp(b)]
}

/** 色温 K → '#rrggbb'（小写 6 位 hex，与 GALLERY_LIGHTS 预设色同格式） */
export function kelvinToHex(kelvin: number): string {
  const [r, g, b] = kelvinToRgb(kelvin)
  return '#' + [r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')
}

/** 造型灯实际光色：temp > 0 → 色温换算色（kelvinToHex）；temp = 0 → 预设原色 GALLERY_LIGHTS[preset][shaper].color */
export function shaperEffectiveColor(preset: GalleryLightId, shaper: GalleryShaperId, temp: number): string {
  const k = normalizeShaperTemp(temp)
  return k > 0 ? kelvinToHex(k) : GALLERY_LIGHTS[preset][shaper].color
}

/** 造型灯实际强度：预设强度 × 倍率（%），保留 3 位小数 */
export function shaperEffectiveIntensity(preset: GalleryLightId, shaper: GalleryShaperId, power: number): number {
  const raw = (GALLERY_LIGHTS[preset][shaper].intensity * normalizeShaperPower(power)) / 100
  return Math.round(raw * 1000) / 1000
}

/** 绕 Y 旋转灯位（与 three rotation.y 同向：x' = x cosθ + z sinθ, z' = −x sinθ + z cosθ）；0° 原样返回 */
export function rotateLightAzPosition(base: readonly [number, number, number], azOffsetDeg: number): [number, number, number] {
  const t = (normalizeLightAz(azOffsetDeg) * Math.PI) / 180
  const c = Math.cos(t)
  const s = Math.sin(t)
  const [x, y, z] = base
  return [x * c + z * s, y, -x * s + z * c]
}

/** 造型灯原灯位仰角（度）：atan2(by, √(bx² + bz²)) —— rim ≈ 24.2° / warm ≈ 19.2° / back ≈ 18.0° */
export function shaperBaseElevation(shaper: GalleryShaperId): number {
  const [bx, by, bz] = GALLERY_SHAPER_META[shaper].base
  return (Math.atan2(by, Math.hypot(bx, bz)) * 180) / Math.PI
}

/** 施加仰角偏移后的实际仰角（度，钳制到 5–80°，保留 1 位小数）：原灯位仰角 + 偏移 */
export function shaperAbsoluteElevation(shaper: GalleryShaperId, elevOffsetDeg: number): number {
  const raw = shaperBaseElevation(shaper) + normalizeShaperElev(elevOffsetDeg)
  const c = Math.min(GALLERY_SHAPER_ABS_ELEV_MAX, Math.max(GALLERY_SHAPER_ABS_ELEV_MIN, raw))
  return Math.round(c * 10) / 10
}

/** 造型灯原灯位半径（m，到展台中心距离）：rim ≈ 10.966 / warm ≈ 9.759 / back ≈ 9.695；乘以距离倍率得当前半径（保留 3 位小数） */
export function shaperRadius(shaper: GalleryShaperId, distPct = GALLERY_SHAPER_DIST_DEFAULT): number {
  const [bx, by, bz] = GALLERY_SHAPER_META[shaper].base
  const raw = (Math.hypot(bx, by, bz) * normalizeShaperDist(distPct)) / 100
  return Math.round(raw * 1000) / 1000
}

/**
 * 造型灯在方位环 group 本地坐标中的位置：
 *   · 阶段 AQ：绕 Y 方位偏移（0° = 阶段 AH 原灯位逐位一致，直接返回 base）
 *   · 阶段 AR：仰角偏移 —— 沿「以展台中心为球心、原灯位到中心距离 R 为半径」的球面抬升 / 压低：
 *     y = R·sin(θ)，水平分量保持 (bx, bz) 方向、长度 √(bx²+bz²) × cos(θ)/cos(θ₀)，
 *     灯到展品距离恒定；θ = clamp(θ₀ + 偏移, 5°, 80°)（θ₀ = 原灯位仰角）
 *   · 阶段 AS：距离倍率 —— R = R₀ × dist / 100，沿同一方向收近 / 推远；dist = 100 时与阶段 AR 逐位一致，
 *     elev = 0 且 dist = 100 时直接走阶段 AQ 的 rotateLightAzPosition(base, az)
 *   · 先算仰角 / 半径，再绕 Y 转 azOffsetDeg
 */
export function shaperLightPosition(
  shaper: GalleryShaperId,
  azOffsetDeg: number,
  elevOffsetDeg = GALLERY_SHAPER_ELEV_DEFAULT,
  distPct = GALLERY_SHAPER_DIST_DEFAULT,
): [number, number, number] {
  const base = GALLERY_SHAPER_META[shaper].base
  const e = normalizeShaperElev(elevOffsetDeg)
  const d = normalizeShaperDist(distPct)
  if (e === 0 && d === GALLERY_SHAPER_DIST_DEFAULT) return rotateLightAzPosition(base, azOffsetDeg)
  const [bx, by, bz] = base
  const hr0 = Math.hypot(bx, bz)
  const r0 = Math.hypot(hr0, by)
  const radius = (r0 * d) / 100
  // elev = 0 时用未舍入的原灯位仰角，保证距离倍率就是严格的等比缩放 base × (d / 100)；
  // elev ≠ 0 时沿用阶段 AR 的 1 位小数实际仰角（dist = 100 与阶段 AR 逐位一致）
  const thDeg = e === 0 ? shaperBaseElevation(shaper) : shaperAbsoluteElevation(shaper, e)
  const th = (thDeg * Math.PI) / 180
  const hr = radius * Math.cos(th)
  const y = radius * Math.sin(th)
  const scale = hr / hr0
  return rotateLightAzPosition([bx * scale, y, bz * scale], azOffsetDeg)
}

/** 造型灯参数是否全为默认（0° 方位 / 0° 仰角 / 100% 距离 / 100% 强度 / 预设原色） */
export function isDefaultShaperTweak(t: GalleryShaperTweak): boolean {
  return (
    normalizeLightAz(t.az) === 0 &&
    normalizeShaperElev(t.elev) === 0 &&
    normalizeShaperDist(t.dist) === GALLERY_SHAPER_DIST_DEFAULT &&
    normalizeShaperPower(t.power) === GALLERY_SHAPER_POWER_DEFAULT &&
    normalizeShaperTemp(t.temp) === 0
  )
}

/** 不可变更新某一盏造型灯的若干参数（其余灯原样引用，方便 React 直接 setState；入参经归一化） */
export function patchGalleryShaper(
  tweaks: GalleryShaperTweaks,
  shaper: GalleryShaperId,
  patch: Partial<GalleryShaperTweak>,
): GalleryShaperTweaks {
  const cur = tweaks[shaper]
  return {
    ...tweaks,
    [shaper]: {
      az: patch.az !== undefined ? normalizeLightAz(patch.az) : cur.az,
      elev: patch.elev !== undefined ? normalizeShaperElev(patch.elev) : cur.elev,
      dist: patch.dist !== undefined ? normalizeShaperDist(patch.dist) : cur.dist,
      power: patch.power !== undefined ? normalizeShaperPower(patch.power) : cur.power,
      temp: patch.temp !== undefined ? normalizeShaperTemp(patch.temp) : cur.temp,
    },
  }
}

/**
 * 拍照水印用：单盏造型灯一行摘要 `RIM 0° 100% #35e0ff` / `WARM -30° 120% 6500K`
 * （色温 = 预设原色时写预设色 hex；启用绝对色温时写 `<K>K`）—— 小写 hex 与预设字典一致；
 * 阶段 AR：仰角偏移非 0 时在末尾追加 ` E+15°` / ` E-10°`（仰角 = 0 不追加，保持 AQ 水印原样）
 * 阶段 AS：距离倍率非 100% 时继续在末尾追加 ` D110%`（距离 = 100% 不追加，保持 AQ / AR 水印原样）
 */
export function formatShaperSummary(preset: GalleryLightId, shaper: GalleryShaperId, tweak: GalleryShaperTweak): string {
  const colorTag = normalizeShaperTemp(tweak.temp) > 0 ? `${normalizeShaperTemp(tweak.temp)}K` : GALLERY_LIGHTS[preset][shaper].color
  const elev = normalizeShaperElev(tweak.elev)
  const elevTag = elev === 0 ? '' : ` E${formatShaperElev(elev)}`
  const dist = normalizeShaperDist(tweak.dist)
  const distTag = dist === GALLERY_SHAPER_DIST_DEFAULT ? '' : ` D${formatShaperDist(dist)}`
  return `${GALLERY_SHAPER_META[shaper].en} ${formatLightAz(tweak.az)} ${normalizeShaperPower(tweak.power)}% ${colorTag}${elevTag}${distTag}`
}

/* ==================================================================
 * 阶段 AT：全局白平衡（灯组整体色温偏移）
 * ------------------------------------------------------------------
 * 等效相机的「白平衡」推拉：6500K = 中性（不改色，与阶段 AS 及之前逐位一致）；
 * 往低 K 拉（更暖）：红 ↑ 蓝 ↓，像钨丝灯 / 日落；往高 K 推（更冷）：蓝 ↑ 红 ↓，像阴天 / 冷调夜景。
 * 与单灯「造型色温」（阶段 AQ，只覆盖选中的那 1 盏造型灯）不同，白平衡作用于全部 6 盏灯
 * （ambient / key / rim / top / warm / back），是整幅画面的统一色偏。
 * 色偏模型：Tanner Helland 色温 RGB（未取整浮点）→ 与 6500K 参考白逐通道相除 → 按 Rec.709 亮度归一
 * （0.2126 R + 0.7152 G + 0.0722 B = 1），只改冷暖、不总体提亮 / 压暗；与 three 无关的纯函数。
 * ================================================================== */
export const GALLERY_WB_DEFAULT = 6500
export const GALLERY_WB_MIN = 2500
export const GALLERY_WB_MAX = 10000
export const GALLERY_WB_STEP = 500

/** 白平衡归一：非有限数 → 6500；钳制 [2500, 10000] 后按 500K 取整（再钳一次保证边界） */
export function normalizeGalleryWb(kelvin: number): number {
  if (!Number.isFinite(kelvin)) return GALLERY_WB_DEFAULT
  const c = Math.min(GALLERY_WB_MAX, Math.max(GALLERY_WB_MIN, kelvin))
  return Math.min(GALLERY_WB_MAX, Math.max(GALLERY_WB_MIN, Math.round(c / GALLERY_WB_STEP) * GALLERY_WB_STEP))
}

/** 步进（dir > 0 更冷 +500K / dir < 0 更暖 −500K / dir = 0 仅归一），在 2500 / 10000 处钳制 */
export function stepGalleryWb(cur: number, dir: number): number {
  const base = normalizeGalleryWb(cur)
  const d = dir > 0 ? 1 : dir < 0 ? -1 : 0
  return normalizeGalleryWb(base + d * GALLERY_WB_STEP)
}

/** 显示格式：`6500K` / `4500K`（越界 / 非法先归一） */
export function formatGalleryWb(kelvin: number): string {
  return `${normalizeGalleryWb(kelvin)}K`
}

/** 冷暖档位标签：6500K 中性 / 低于 6500K 偏暖 / 高于 6500K 偏冷 */
export function wbToneLabel(kelvin: number): string {
  const n = normalizeGalleryWb(kelvin)
  return n === GALLERY_WB_DEFAULT ? '中性' : n < GALLERY_WB_DEFAULT ? '偏暖' : '偏冷'
}

/**
 * 色温 K → 未取整浮点 sRGB [r, g, b]（0–255；Tanner Helland 近似，与 kelvinToRgb 同式但不取整、不钳 255）
 * 白平衡色偏需要浮点比值，避免整数取整 / 0 钳制把低色温的蓝通道压成 0。
 */
export function kelvinToRgbFloat(kelvin: number): [number, number, number] {
  const t = Math.min(40000, Math.max(1000, Number.isFinite(kelvin) ? kelvin : GALLERY_WB_DEFAULT)) / 100
  let r: number
  let g: number
  let b: number
  if (t <= 66) r = 255
  else r = 329.698727446 * Math.pow(t - 60, -0.1332047592)
  if (t <= 66) g = 99.4708025861 * Math.log(t) - 161.1195681661
  else g = 288.1221695283 * Math.pow(t - 60, -0.0755148492)
  if (t >= 66) b = 255
  else if (t <= 19) b = 0
  else b = 138.5177312231 * Math.log(t - 10) - 305.0447927307
  return [Math.max(0, r), Math.max(0, g), Math.max(0, b)]
}

/**
 * 白平衡色偏增益 [R, G, B]（亮度归一：0.2126 R + 0.7152 G + 0.0722 B = 1）：
 *   · 6500K → [1, 1, 1]（恒等，中性）
 *   · 2500K → [1.4695, 0.9198, 0.4118]（红 +47% / 蓝 −59%，强暖）
 *   · 4500K → [1.1377, 0.9739, 0.8528]（轻暖）
 *   · 8000K → [0.9588, 0.9994, 1.1271]（轻冷）
 *   · 10000K → [0.9245, 1.0031, 1.192]（冷蓝）
 * 保留 4 位小数。
 */
export function whiteBalanceTint(kelvin: number): [number, number, number] {
  const n = normalizeGalleryWb(kelvin)
  if (n === GALLERY_WB_DEFAULT) return [1, 1, 1]
  const cur = kelvinToRgbFloat(n)
  const ref = kelvinToRgbFloat(GALLERY_WB_DEFAULT)
  const raw: [number, number, number] = [cur[0] / ref[0], cur[1] / ref[1], cur[2] / ref[2]]
  const lum = 0.2126 * raw[0] + 0.7152 * raw[1] + 0.0722 * raw[2]
  const r4 = (v: number) => Math.round(v * 10000) / 10000
  return [r4(raw[0] / lum), r4(raw[1] / lum), r4(raw[2] / lum)]
}

/**
 * 把灯色 hex 按白平衡色偏染色：6500K / 非法 hex 原样返回（恒等），其余逐通道 × tint 后四舍五入并钳制到 0–255。
 * 例：'#35e0ff' → 4500K '#3cdad9' / 3000K '#47d297' / 10000K '#31e1ff'
 */
export function applyWhiteBalance(hex: string, kelvin: number): string {
  const n = normalizeGalleryWb(kelvin)
  if (n === GALLERY_WB_DEFAULT) return hex
  const m = /^#([0-9a-fA-F]{6})$/.exec(hex.trim())
  if (!m) return hex
  const v = parseInt(m[1], 16)
  const rgb = [(v >> 16) & 255, (v >> 8) & 255, v & 255]
  const tint = whiteBalanceTint(n)
  const toHex = (c: number) => Math.min(255, Math.max(0, Math.round(c))).toString(16).padStart(2, '0')
  return `#${toHex(rgb[0] * tint[0])}${toHex(rgb[1] * tint[1])}${toHex(rgb[2] * tint[2])}`
}

/** 拍照水印后缀：白平衡非 6500K 时追加 ` · WB 4500K`，6500K 返回空串（保持阶段 AS 及之前的水印原样） */
export function formatWbTag(kelvin: number): string {
  const n = normalizeGalleryWb(kelvin)
  return n === GALLERY_WB_DEFAULT ? '' : ` · WB ${n}K`
}

/* ================================================================
 * 阶段 AU：展品聚光（选中展品专属顶光光锥 + 近距暖白点光 · 强度倍率）
 * ------------------------------------------------------------------
 * 展示馆里每件被选中的展品自带一组「展品级独立布光」（挂在展品本地坐标系，随选中展品移动）：
 *   · 顶光光锥 LightCone（位置 [0, 8.6, 0]、高 8.0、底半径 2.05，100% 时 color 面不透明度 0.15）
 *   · 近距暖白点光 gal-accent（本地 [0, 6.4, 0.8]、distance 9.5、decay 2、100% 时强度 18、色 #fff3da）
 * 阶段 AU 把这两者统一成「聚光强度倍率 %」（0–200%，步长 10%，默认 100% = 阶段 AT 原强度，逐位一致）：
 *   · 点光强度 = 18 × pct / 100（0 → 关；50 → 9；100 → 18；150 → 27；200 → 36）
 *   · 光锥不透明度 = 0.15 × pct / 100（0 → 关；50 → 0.075；100 → 0.15；150 → 0.225；200 → 0.3）
 * 0% 即关闭该展品的聚光（点光强度 0、光锥不可见），仅剩 6 盏全局灯照明；
 * 点光颜色同样经全局白平衡染色（applyWhiteBalance('#fff3da', wb)，6500K 恒等）。
 * ================================================================ */
/** 阶段 AU：展品聚光默认倍率（100% = 阶段 AT 原强度） */
export const GALLERY_ACCENT_DEFAULT = 100
export const GALLERY_ACCENT_MIN = 0
export const GALLERY_ACCENT_MAX = 200
export const GALLERY_ACCENT_STEP = 10
/** 100% 时的近距聚光点光强度 */
export const GALLERY_ACCENT_POINT_BASE = 18
/** 100% 时的顶光光锥不透明度 */
export const GALLERY_ACCENT_CONE_BASE = 0.15

/** 聚光倍率归一：非有限 → 100；钳制 [0, 200] 后按 10 取整，再钳一次保证边界 */
export function normalizeAccentPower(pct: number): number {
  if (!Number.isFinite(pct)) return GALLERY_ACCENT_DEFAULT
  const c = Math.min(GALLERY_ACCENT_MAX, Math.max(GALLERY_ACCENT_MIN, pct))
  return Math.min(GALLERY_ACCENT_MAX, Math.max(GALLERY_ACCENT_MIN, Math.round(c / GALLERY_ACCENT_STEP) * GALLERY_ACCENT_STEP))
}

/** 步进：dir > 0 增强 +10%，dir < 0 减弱 −10%，dir = 0 仅归一；在 0% / 200% 处钳制 */
export function stepAccentPower(cur: number, dir: number): number {
  const base = normalizeAccentPower(cur)
  const d = dir > 0 ? 1 : dir < 0 ? -1 : 0
  return normalizeAccentPower(base + d * GALLERY_ACCENT_STEP)
}

/** 显示格式：`100%` / `60%` / `0%` */
export function formatAccentPower(pct: number): string {
  return `${normalizeAccentPower(pct)}%`
}

/** 聚光档位标签：0 = 关 / 10–60 = 弱 / 70–140 = 标准 / 150–200 = 强 */
export function accentPowerLabel(pct: number): string {
  const n = normalizeAccentPower(pct)
  if (n === 0) return '关'
  if (n <= 60) return '弱'
  if (n <= 140) return '标准'
  return '强'
}

/** 近距聚光点光实际强度 = 18 × pct / 100（保留 3 位小数；100% → 18，110% → 19.8，150% → 27，200% → 36） */
export function accentPointIntensity(pct: number): number {
  const n = normalizeAccentPower(pct)
  return Math.round(((GALLERY_ACCENT_POINT_BASE * n) / 100) * 1000) / 1000
}

/** 顶光光锥不透明度 = 0.15 × pct / 100（保留 4 位小数；100% → 0.15，110% → 0.165，150% → 0.225，200% → 0.3） */
export function accentConeIntensity(pct: number): number {
  const n = normalizeAccentPower(pct)
  return Math.round(((GALLERY_ACCENT_CONE_BASE * n) / 100) * 10000) / 10000
}

/** 拍照水印后缀：聚光非 100% 时追加 ` · ACCENT 150%`，100% 返回空串（保持阶段 AT 及之前的水印原样） */
export function formatAccentTag(pct: number): string {
  const n = normalizeAccentPower(pct)
  return n === GALLERY_ACCENT_DEFAULT ? '' : ` · ACCENT ${n}%`
}

/* ================================================================
 * 阶段 AV：展品聚光 · 独立色温 + 独立方位
 * ------------------------------------------------------------------
 * 在阶段 AU「聚光强度倍率」之上，给选中展品的聚光点光 gal-accent 再加两项独立控制：
 *   · 聚光色温 temp：0 = 预设暖白 #fff3da（默认，与阶段 AU 逐位一致）；> 0 取 2500–10000K 步长 500K
 *     （首跳：更暖 ↓ 3000K、更冷 ↑ 6500K）；点光色 = applyWhiteBalance(kelvinToHex(temp), wb)
 *     —— 先按色温取色，再叠全局白平衡（与造型灯同源；6500K 色温再经 4500K 白平衡 → #fff7d5）。
 *     顶光光锥仍取展品主题色 asset.color（展品身份色，不随色温变化）。
 *   · 聚光方位 az：点光绕展品本地 Y 轴旋转（默认 0° = 阶段 AU 灯位 [0, 6.4, 0.8]；±180° 步长 15° 回绕）：
 *     位置 = [0.8·sin(az), 6.4, 0.8·cos(az)]（= R_y(az)·[0,0,0.8]），灯到展品轴线水平距离恒 0.8 m、高度恒 6.4 m
 *     → 高光 / 点光影子绕展品转动；顶光光锥在轴上竖直向下，不随方位变化。
 *   两项均无阻尼、即时生效；白平衡仍同时作用于 6 盏全局灯 + 聚光点光（第 7 盏）。
 * ================================================================ */
/** 阶段 AV：聚光色温默认 0 = 预设暖白 #fff3da */
export const GALLERY_ACCENT_TEMP_DEFAULT = 0
export const GALLERY_ACCENT_TEMP_MIN = 2500
export const GALLERY_ACCENT_TEMP_MAX = 10000
export const GALLERY_ACCENT_TEMP_STEP = 500
/** 从「预设」首次往更冷 / 更暖跳到的色温（与造型灯色温首跳一致） */
export const GALLERY_ACCENT_TEMP_FIRST_UP = 6500
export const GALLERY_ACCENT_TEMP_FIRST_DOWN = 3000
/** 阶段 AV：聚光方位默认 0°（= 阶段 AU 灯位 [0, 6.4, 0.8]），步长 15°，±180° 回绕 */
export const GALLERY_ACCENT_AZ_DEFAULT = 0
export const GALLERY_ACCENT_AZ_STEP = 15
/** 阶段 AV：聚光点光默认色（色温 = 0 时）、绕展品 Y 轴轨道半径（m）与高度（m） */
export const GALLERY_ACCENT_BASE_COLOR = '#fff3da'
export const GALLERY_ACCENT_ORBIT_RADIUS = 0.8
export const GALLERY_ACCENT_HEIGHT = 6.4

/** 聚光色温归一：非有限或 ≤ 0 → 0（预设）；否则钳 [2500, 10000] 后按 500 取整 */
export function normalizeAccentTemp(k: number): number {
  if (!Number.isFinite(k) || k <= 0) return GALLERY_ACCENT_TEMP_DEFAULT
  const c = Math.min(GALLERY_ACCENT_TEMP_MAX, Math.max(GALLERY_ACCENT_TEMP_MIN, k))
  return Math.round(c / GALLERY_ACCENT_TEMP_STEP) * GALLERY_ACCENT_TEMP_STEP
}

/** 色温步进：dir > 0 更冷 +500K / dir < 0 更暖 −500K；从「预设」首跳 6500K（冷）/ 3000K（暖）；两端钳制 */
export function stepAccentTemp(cur: number, dir: number): number {
  const n = normalizeAccentTemp(cur)
  if (dir === 0) return n
  if (n === GALLERY_ACCENT_TEMP_DEFAULT) return dir > 0 ? GALLERY_ACCENT_TEMP_FIRST_UP : GALLERY_ACCENT_TEMP_FIRST_DOWN
  return normalizeAccentTemp(n + dir * GALLERY_ACCENT_TEMP_STEP)
}

/** 显示格式：0 → `预设`，其余 `4500K` */
export function formatAccentTemp(k: number): string {
  const n = normalizeAccentTemp(k)
  return n <= 0 ? '预设' : `${n}K`
}

/** 聚光方位归一：与灯组方位环同口径，归一到 (−180, 180]（保留 1 位小数） */
export function normalizeAccentAz(deg: number): number {
  return normalizeLightAz(deg)
}

/** 聚光方位步进：+15°（顺时针）/ −15°（逆时针），±180° 回绕 */
export function stepAccentAz(cur: number, dir: number): number {
  return normalizeLightAz(normalizeLightAz(cur) + dir * GALLERY_ACCENT_AZ_STEP)
}

/** 聚光方位显示：`0°` / `+30°` / `-45°` */
export function formatAccentAz(deg: number): string {
  return formatLightAz(deg)
}

/**
 * 聚光点光在展品本地坐标系中的位置：R_y(az) 作用于阶段 AU 灯位 [0, 6.4, 0.8] →
 *   [0.8·sin(az), 6.4, 0.8·cos(az)]（保留 4 位小数，-0 归一为 0）。
 * az = 0 → [0, 6.4, 0.8]（与阶段 AU 逐位一致）；+90° → [0.8, 6.4, 0]；180° → [0, 6.4, -0.8]；−90° → [-0.8, 6.4, 0]。
 */
export function accentAzimuthPosition(az: number): [number, number, number] {
  const rad = (normalizeLightAz(az) * Math.PI) / 180
  const r4 = (v: number) => Math.round(v * 10000) / 10000 || 0
  return [r4(GALLERY_ACCENT_ORBIT_RADIUS * Math.sin(rad)), GALLERY_ACCENT_HEIGHT, r4(GALLERY_ACCENT_ORBIT_RADIUS * Math.cos(rad))]
}

/**
 * 聚光点光最终颜色 = applyWhiteBalance(色温色, 全局白平衡)：
 *   · temp = 0 → 预设暖白 #fff3da，再叠白平衡（6500K 恒等；4500K → #ffedba，与阶段 AU 一致）
 *   · temp > 0 → kelvinToHex(temp) 再叠白平衡（6500K → #fffefa；6500K × 4500K 白平衡 → #fff7d5；5000K × 4500K → #ffdeb0）
 */
export function accentEffectiveColor(temp: number, wb: number): string {
  const k = normalizeAccentTemp(temp)
  return applyWhiteBalance(k > 0 ? kelvinToHex(k) : GALLERY_ACCENT_BASE_COLOR, wb)
}

/**
 * 拍照水印聚光后缀（阶段 AV 扩展）：三项全默认（100% / 0° / 预设）返回空串；
 * 否则 ` · ACCENT <pct>%`，再按需追加 ` <K>K`（色温非预设）与 ` AZ<±deg>`（方位非 0°）。
 * 例：100/0/0 → ''；150/0/0 → ` · ACCENT 150%`（与阶段 AU 完全一致）；100/0/4500 → ` · ACCENT 100% 4500K`；
 *     100/30/0 → ` · ACCENT 100% AZ+30°`；120/-45/6500 → ` · ACCENT 120% 6500K AZ-45°`
 */
export function formatAccentSummary(pct: number, az: number, temp: number): string {
  const p = normalizeAccentPower(pct)
  const a = normalizeLightAz(az)
  const k = normalizeAccentTemp(temp)
  if (p === GALLERY_ACCENT_DEFAULT && a === 0 && k === 0) return ''
  let s = ` · ACCENT ${p}%`
  if (k > 0) s += ` ${k}K`
  if (a !== 0) s += ` AZ${formatLightAz(a)}`
  return s
}

/* ================================================================
 * 阶段 AW：主光阴影 · 柔化（软阴影） + 接触硬化（接触阴影）
 * ------------------------------------------------------------------
 * 展示馆的投影来自主光 gal-key（directionalLight，Canvas shadows="percentage" → PCF 软阴影，
 * shadow map 2048² 覆盖 ±9 m 阴影相机）。阶段 AW 给阴影加两项独立、即时生效的控制，
 * 默认值 = 阶段 AV 阴影状态（逐位一致，不重编译材质 / 不重建 shadow map）：
 *   · 阴影柔化 soft（%）：0–800，步长 25，默认 100。
 *     PCF 采样半径 shadow.radius = 1 × soft / 100（0 → 0.00 硬边；100 → 1.00 = three 默认；
 *     400 → 4.00；800 → 8.00）。radius 以阴影贴图 texel 为单位（2048² / 18 m → 1 texel ≈ 8.8 mm，
 *     800% ≈ ±7 cm 半影）。WebGLLights 每帧读取 shadow.radius → shadowRadius uniform，无阻尼直写。
 *   · 接触硬化 contact（%）：0–100，步长 10，默认 0（关）。
 *     近似 PCSS「接触处硬、远处软」：把顶部点光 gal-top（[0, 8.5, 0]，6 盏全局灯之一）当作第二投影源，
 *     contact > 0 时开启 castShadow（Cube 阴影 1024²、PCF radius 2、bias −0.002 / normalBias 0.03），
 *     阴影浓度 shadow.intensity = contact / 100（0 → 关；100 → 1 全浓）。
 *     顶光自上方投影 → 展品把手 / 支腿 / 底座贴地处出现清晰的接触暗部（近接触处硬），
 *     与主光柔化后的软阴影叠加即「软阴影 + 接触硬化」。
 *     注意：contact = 0 时 gal-top.castShadow = false（不分配 Cube 阴影、材质不编译点光阴影分支），
 *     阶段 AV 的默认像素结果逐位一致。
 * ================================================================ */
/** 阶段 AW：阴影柔化默认倍率（100% = PCF radius 1.00 = three 默认 = 阶段 AV 观感） */
export const GALLERY_SHADOW_SOFT_DEFAULT = 100
export const GALLERY_SHADOW_SOFT_MIN = 0
export const GALLERY_SHADOW_SOFT_MAX = 800
export const GALLERY_SHADOW_SOFT_STEP = 25
/** 100% 时主光 PCF 采样半径（= THREE.DirectionalLightShadow.radius 默认 1） */
export const GALLERY_SHADOW_RADIUS_BASE = 1
/** 阶段 AW：接触硬化默认 0%（关 = gal-top 不投影 = 阶段 AV 逐位一致） */
export const GALLERY_CONTACT_DEFAULT = 0
export const GALLERY_CONTACT_MIN = 0
export const GALLERY_CONTACT_MAX = 100
export const GALLERY_CONTACT_STEP = 10
/** 接触硬化开启时顶光 gal-top 的 PCF 半径（texel）与 Cube 阴影贴图每面边长 */
export const GALLERY_CONTACT_SHADOW_RADIUS = 2
export const GALLERY_CONTACT_SHADOW_MAPSIZE = 1024

/** 阴影柔化归一：非有限 → 100；钳制 [0, 800] 后按 25 取整，再钳一次保证边界 */
export function normalizeShadowSoft(pct: number): number {
  if (!Number.isFinite(pct)) return GALLERY_SHADOW_SOFT_DEFAULT
  const c = Math.min(GALLERY_SHADOW_SOFT_MAX, Math.max(GALLERY_SHADOW_SOFT_MIN, pct))
  return Math.min(
    GALLERY_SHADOW_SOFT_MAX,
    Math.max(GALLERY_SHADOW_SOFT_MIN, Math.round(c / GALLERY_SHADOW_SOFT_STEP) * GALLERY_SHADOW_SOFT_STEP),
  )
}

/** 阴影柔化步进：dir > 0 更柔 +25% / dir < 0 更硬 −25% / dir = 0 仅归一；在 0% / 800% 处钳制 */
export function stepShadowSoft(cur: number, dir: number): number {
  const base = normalizeShadowSoft(cur)
  const d = dir > 0 ? 1 : dir < 0 ? -1 : 0
  return normalizeShadowSoft(base + d * GALLERY_SHADOW_SOFT_STEP)
}

/** 显示格式：`100%` / `25%` / `0%` */
export function formatShadowSoft(pct: number): string {
  return `${normalizeShadowSoft(pct)}%`
}

/** 阴影档位标签：0 = 硬边 / 25–75 = 偏硬 / 100 = 默认 / 125–800 = 柔和 */
export function shadowSoftLabel(pct: number): string {
  const n = normalizeShadowSoft(pct)
  if (n === GALLERY_SHADOW_SOFT_MIN) return '硬边'
  if (n < GALLERY_SHADOW_SOFT_DEFAULT) return '偏硬'
  if (n === GALLERY_SHADOW_SOFT_DEFAULT) return '默认'
  return '柔和'
}

/** 主光 PCF 采样半径 = 1 × soft / 100（保留 2 位小数；0 → 0，25 → 0.25，100 → 1，400 → 4，800 → 8） */
export function galleryShadowRadius(pct: number): number {
  const n = normalizeShadowSoft(pct)
  return Math.round(((GALLERY_SHADOW_RADIUS_BASE * n) / 100) * 100) / 100
}

/** 接触硬化归一：非有限 → 0；钳制 [0, 100] 后按 10 取整，再钳一次保证边界 */
export function normalizeShadowContact(pct: number): number {
  if (!Number.isFinite(pct)) return GALLERY_CONTACT_DEFAULT
  const c = Math.min(GALLERY_CONTACT_MAX, Math.max(GALLERY_CONTACT_MIN, pct))
  return Math.min(
    GALLERY_CONTACT_MAX,
    Math.max(GALLERY_CONTACT_MIN, Math.round(c / GALLERY_CONTACT_STEP) * GALLERY_CONTACT_STEP),
  )
}

/** 接触硬化步进：dir > 0 更浓 +10% / dir < 0 更淡 −10% / dir = 0 仅归一；在 0% / 100% 处钳制 */
export function stepShadowContact(cur: number, dir: number): number {
  const base = normalizeShadowContact(cur)
  const d = dir > 0 ? 1 : dir < 0 ? -1 : 0
  return normalizeShadowContact(base + d * GALLERY_CONTACT_STEP)
}

/** 显示格式：`0%` / `60%` / `100%` */
export function formatShadowContact(pct: number): string {
  return `${normalizeShadowContact(pct)}%`
}

/** 接触硬化档位标签：0 = 关 / 10–40 = 轻 / 50–80 = 中 / 90–100 = 强 */
export function shadowContactLabel(pct: number): string {
  const n = normalizeShadowContact(pct)
  if (n === GALLERY_CONTACT_MIN) return '关'
  if (n <= 40) return '轻'
  if (n <= 80) return '中'
  return '强'
}

/** 顶光接触阴影浓度 = contact / 100（保留 2 位小数；0 → 0，30 → 0.3，100 → 1）→ 写入 gal-top.shadow.intensity */
export function shadowContactIntensity(pct: number): number {
  const n = normalizeShadowContact(pct)
  return Math.round((n / 100) * 100) / 100
}

/**
 * 拍照水印阴影后缀（阶段 AW）：两项全默认（100% / 0%）返回空串；
 * 否则柔化非 100% 追加 ` · SHADOW <pct>%`，接触非 0% 追加 ` · CONTACT <pct>%`。
 * 例：100/0 → ''；400/0 → ` · SHADOW 400%`；100/60 → ` · CONTACT 60%`；400/60 → ` · SHADOW 400% · CONTACT 60%`
 */
export function formatShadowSummary(soft: number, contact: number): string {
  const s = normalizeShadowSoft(soft)
  const c = normalizeShadowContact(contact)
  let out = ''
  if (s !== GALLERY_SHADOW_SOFT_DEFAULT) out += ` · SHADOW ${s}%`
  if (c !== GALLERY_CONTACT_DEFAULT) out += ` · CONTACT ${c}%`
  return out
}