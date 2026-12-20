/**
 * 建模展示馆 · 拍照模式纯函数工具（阶段 AJ）
 * ==================================================================
 * 拍照模式把展示馆 WebGL 画布当前帧按 2.35:1 电影宽银幕比例居中裁剪，
 * 导出为无界面 PNG（SceneCanvas 在 gallery 视图恒开 preserveDrawingBuffer）。
 * 这里只放与 DOM / three 无关的纯函数，便于单测：
 *   · photoCropRect   —— 任意画布尺寸 → 目标宽高比居中裁剪矩形（像素取整）
 *   · photoFileName   —— 导出文件名（含展品 id / 灯光预设 / 布光方位角）
 */

/** 2.35:1 变形宽银幕遮幅比例（与遮罩条 CSS `100vw / 2.35` 保持一致） */
export const GALLERY_PHOTO_ASPECT = 2.35

export interface PhotoCropRect {
  x: number
  y: number
  w: number
  h: number
}

/** 把 width×height 的画布按目标宽高比居中裁剪（取整到像素，宽高比误差 < 0.5%） */
export function photoCropRect(width: number, height: number, aspect: number = GALLERY_PHOTO_ASPECT): PhotoCropRect {
  const W = Math.max(1, Math.round(width))
  const H = Math.max(1, Math.round(height))
  const A = Number.isFinite(aspect) && aspect > 0 ? aspect : GALLERY_PHOTO_ASPECT
  let cw: number
  let ch: number
  if (W / H >= A) {
    // 画布比目标更宽：高度占满，左右居中裁剪
    ch = H
    cw = Math.max(1, Math.min(W, Math.round(H * A)))
  } else {
    // 画布比目标更窄（如 16:9 画布裁 2.35:1）：宽度占满，上下居中裁剪
    cw = W
    ch = Math.max(1, Math.min(H, Math.round(W / A)))
  }
  return { x: Math.round((W - cw) / 2), y: Math.round((H - ch) / 2), w: cw, h: ch }
}

/**
 * 导出文件名：earthgame-gallery-<assetId>-<light>-az<角度>[-wide|-square][-2x].<ext>
 * （正角 p / 负角 m / 0 原样；2.35:1 无画幅后缀；阶段 AX：2× 超采样追加 -2x；阶段 AY：扩展名随导出格式 png / jpg / webp）
 */
export function photoFileName(
  assetId: string,
  lightId: string,
  lightAz: number,
  aspect: GalleryPhotoAspect = 'cinema',
  scale: GalleryPhotoScale = 1,
  format: GalleryPhotoFormat = 'png',
): string {
  const az = Math.round(lightAz)
  const tag = az === 0 ? '0' : az > 0 ? `p${az}` : `m${Math.abs(az)}`
  const suffix = aspect === 'wide' ? '-wide' : aspect === 'square' ? '-square' : ''
  const ss = normalizePhotoScale(scale) === 2 ? '-2x' : ''
  return `earthgame-gallery-${assetId}-${lightId}-az${tag}${suffix}${ss}.${photoFormatExt(format)}`
}

/* ===================== 阶段 AK：多画幅 / 遮幅 / 水印排版 ===================== */

/** 可用画幅：cinema = 2.35:1 变形宽银幕（默认）/ wide = 16:9 / square = 1:1 */
export type GalleryPhotoAspect = 'cinema' | 'wide' | 'square'

export const GALLERY_PHOTO_ASPECTS: Record<GalleryPhotoAspect, number> = {
  cinema: GALLERY_PHOTO_ASPECT,
  wide: 16 / 9,
  square: 1,
}

export const GALLERY_PHOTO_ASPECT_ORDER: GalleryPhotoAspect[] = ['cinema', 'wide', 'square']
export const GALLERY_PHOTO_ASPECT_LABELS: Record<GalleryPhotoAspect, string> = {
  cinema: '2.35:1',
  wide: '16:9',
  square: '1:1',
}
export const GALLERY_PHOTO_ASPECT_DEFAULT: GalleryPhotoAspect = 'cinema'

export function isGalleryPhotoAspect(v: unknown): v is GalleryPhotoAspect {
  return v === 'cinema' || v === 'wide' || v === 'square'
}

/** 画幅 → 宽高比（未知值回退 2.35:1） */
export function photoAspectRatio(aspect: GalleryPhotoAspect): number {
  return GALLERY_PHOTO_ASPECTS[aspect] ?? GALLERY_PHOTO_ASPECT
}

export interface PhotoBars {
  top: number
  bottom: number
  left: number
  right: number
  crop: PhotoCropRect
}

/**
 * 预览遮幅四边像素宽高：与 photoCropRect 同一裁剪矩形（取整像素）反推，
 * 保证「预览看到的取景框 = 导出的 PNG 范围」；16:9 视口裁 16:9 时四边均为 0。
 */
export function photoBars(width: number, height: number, aspect: number = GALLERY_PHOTO_ASPECT): PhotoBars {
  const W = Math.max(1, Math.round(width))
  const H = Math.max(1, Math.round(height))
  const crop = photoCropRect(W, H, aspect)
  return {
    top: crop.y,
    left: crop.x,
    right: Math.max(0, W - crop.x - crop.w),
    bottom: Math.max(0, H - crop.y - crop.h),
    crop,
  }
}

export interface PhotoWatermarkLayout {
  padX: number
  line1Y: number
  line2Y: number
  line1Size: number
  line2Size: number
}

/** 导出水印（burn-in）排版：按输出宽度等比缩放字号与边距（1600 宽 → 主行 14 px / 副行 10 px） */
export function photoWatermarkLayout(w: number, h: number): PhotoWatermarkLayout {
  const W = Math.max(1, Math.round(w))
  const H = Math.max(1, Math.round(h))
  const padX = Math.round(W * 0.028)
  const line1Size = Math.max(11, Math.round(W * 0.00875))
  const line2Size = Math.max(9, Math.round(W * 0.00625))
  const bottomPad = Math.round(H * 0.05)
  const line2Y = H - bottomPad
  const line1Y = line2Y - Math.round(line1Size * 1.45)
  return { padX, line1Y, line2Y, line1Size, line2Size }
}

/* ===================== 阶段 AX：超采样导出（像素倍率 1× / 2×） ===================== */

/**
 * 导出像素倍率：
 *   · 1（默认）—— 画布像素直接按画幅裁剪（与阶段 AJ–AW 完全一致）
 *   · 2（2× 超采样）—— 导出前临时把 WebGL 渲染器像素比 ×2，让 EffectComposer 按 2 倍缓冲
 *     重新渲染一帧（宽高各 ×2 = 4 倍像素采样），抓帧后立刻恢复像素比；成片宽高各 ×2
 */
export type GalleryPhotoScale = 1 | 2

export const GALLERY_PHOTO_SCALE_ORDER: GalleryPhotoScale[] = [1, 2]
export const GALLERY_PHOTO_SCALE_LABELS: Record<GalleryPhotoScale, string> = { 1: '1×', 2: '2×' }
export const GALLERY_PHOTO_SCALE_DEFAULT: GalleryPhotoScale = 1

export function isGalleryPhotoScale(v: unknown): v is GalleryPhotoScale {
  return v === 1 || v === 2
}

/** 任意输入 → 合法像素倍率：非数字 / 空串 / 非有限数回退 1；否则四舍五入后钳到 [1, 2]（1.4 → 1，1.5 → 2，999 → 2） */
export function normalizePhotoScale(v: unknown): GalleryPhotoScale {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN
  if (!Number.isFinite(n)) return GALLERY_PHOTO_SCALE_DEFAULT
  return Math.min(2, Math.max(1, Math.round(n))) === 2 ? 2 : 1
}

/** 切换像素倍率：1 ↔ 2（拍照底栏「⬆ 超采样」按钮 / 快捷键 4） */
export function nextGalleryPhotoScale(scale: GalleryPhotoScale): GalleryPhotoScale {
  return normalizePhotoScale(scale) === 2 ? 1 : 2
}

export interface PhotoOutputSize {
  w: number
  h: number
}

/**
 * 导出成片尺寸：画布像素先乘倍率，再按画幅比居中裁剪（像素取整）。
 * scale = 1 时与 photoCropRect 的结果完全一致；1600×900 画布 2.35:1 1× → 1600×681、2× → 3200×1362。
 */
export function photoOutputSize(
  canvasW: number,
  canvasH: number,
  aspect: number = GALLERY_PHOTO_ASPECT,
  scale: GalleryPhotoScale = 1,
): PhotoOutputSize {
  const s = normalizePhotoScale(scale)
  const r = photoCropRect(Math.max(1, Math.round(canvasW)) * s, Math.max(1, Math.round(canvasH)) * s, aspect)
  return { w: r.w, h: r.h }
}

/** 水印第二行追加标记：2× 超采样追加 ` · SS 2×`（super-sampling）；1×（默认）为空串（与阶段 AW formatShadowSummary 同口径） */
export function formatPhotoScaleTag(scale: GalleryPhotoScale): string {
  return normalizePhotoScale(scale) === 2 ? ' · SS 2×' : ''
}

/* ===================== 阶段 AY：导出文件格式（PNG / JPG / WebP） ===================== */

/**
 * 导出文件格式：
 *   · png（默认）—— 无损 PNG，对画质零损失（与阶段 AJ–AX 完全一致）
 *   · jpeg —— JPG（canvas.toBlob 质量 0.92），有损压缩，文件小得多，便于分享 / 上传
 *   · webp —— WebP（canvas.toBlob 质量 0.92），有损压缩，同画质下通常比 JPG 更小
 */
export type GalleryPhotoFormat = 'png' | 'jpeg' | 'webp'

export const GALLERY_PHOTO_FORMAT_ORDER: GalleryPhotoFormat[] = ['png', 'jpeg', 'webp']
export const GALLERY_PHOTO_FORMAT_LABELS: Record<GalleryPhotoFormat, string> = { png: 'PNG', jpeg: 'JPG', webp: 'WebP' }
/** 文件扩展名（不含点）：PNG → png、JPG → jpg、WebP → webp */
export const GALLERY_PHOTO_FORMAT_EXTS: Record<GalleryPhotoFormat, string> = { png: 'png', jpeg: 'jpg', webp: 'webp' }
/** canvas.toBlob 的 MIME 类型 */
export const GALLERY_PHOTO_FORMAT_MIMES: Record<GalleryPhotoFormat, string> = { png: 'image/png', jpeg: 'image/jpeg', webp: 'image/webp' }
/** toBlob 质量参数：PNG 无损（忽略质量 → undefined）；JPG / WebP 0.92 */
export const GALLERY_PHOTO_FORMAT_QUALITY: Record<GalleryPhotoFormat, number | undefined> = { png: undefined, jpeg: 0.92, webp: 0.92 }
export const GALLERY_PHOTO_FORMAT_DEFAULT: GalleryPhotoFormat = 'png'

export function isGalleryPhotoFormat(v: unknown): v is GalleryPhotoFormat {
  return v === 'png' || v === 'jpeg' || v === 'webp'
}

/** 任意输入 → 合法格式：大小写 / 首尾空白不敏感，'jpg' 视作 'jpeg'；未知 / 空 / 非字符串 → 'png'（默认） */
export function normalizePhotoFormat(v: unknown): GalleryPhotoFormat {
  if (typeof v !== 'string') return GALLERY_PHOTO_FORMAT_DEFAULT
  const t = v.trim().toLowerCase()
  if (t === 'png') return 'png'
  if (t === 'jpg' || t === 'jpeg') return 'jpeg'
  if (t === 'webp') return 'webp'
  return GALLERY_PHOTO_FORMAT_DEFAULT
}

/** 循环切换导出格式：PNG → JPG → WebP → PNG（拍照底栏「格式」按钮 / 快捷键 5） */
export function nextGalleryPhotoFormat(format: GalleryPhotoFormat): GalleryPhotoFormat {
  const cur = normalizePhotoFormat(format)
  const i = GALLERY_PHOTO_FORMAT_ORDER.indexOf(cur)
  return GALLERY_PHOTO_FORMAT_ORDER[(i + 1) % GALLERY_PHOTO_FORMAT_ORDER.length]
}

/** 格式 → canvas.toBlob 的 MIME 类型（非法格式按 PNG） */
export function photoFormatMime(format: GalleryPhotoFormat): string {
  return GALLERY_PHOTO_FORMAT_MIMES[normalizePhotoFormat(format)]
}

/** 格式 → 文件扩展名（不含点；非法格式按 png） */
export function photoFormatExt(format: GalleryPhotoFormat): string {
  return GALLERY_PHOTO_FORMAT_EXTS[normalizePhotoFormat(format)]
}

/** 格式 → toBlob 质量（PNG → undefined 无损；JPG / WebP → 0.92） */
export function photoFormatQuality(format: GalleryPhotoFormat): number | undefined {
  return GALLERY_PHOTO_FORMAT_QUALITY[normalizePhotoFormat(format)]
}

/** 水印第二行追加标记：非 PNG（默认）追加 ` · JPG` / ` · WebP`；PNG 为空串（与阶段 AX formatPhotoScaleTag 同口径） */
export function formatPhotoFormatTag(format: GalleryPhotoFormat): string {
  const f = normalizePhotoFormat(format)
  return f === 'png' ? '' : ` · ${GALLERY_PHOTO_FORMAT_LABELS[f]}`
}