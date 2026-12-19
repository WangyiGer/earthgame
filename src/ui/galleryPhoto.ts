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

/** 导出文件名：earthgame-gallery-<assetId>-<light>-az<角度>[-wide|-square].png（正角 p / 负角 m / 0 原样；2.35:1 无后缀） */
export function photoFileName(
  assetId: string,
  lightId: string,
  lightAz: number,
  aspect: GalleryPhotoAspect = 'cinema',
): string {
  const az = Math.round(lightAz)
  const tag = az === 0 ? '0' : az > 0 ? `p${az}` : `m${Math.abs(az)}`
  const suffix = aspect === 'wide' ? '-wide' : aspect === 'square' ? '-square' : ''
  return `earthgame-gallery-${assetId}-${lightId}-az${tag}${suffix}.png`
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