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

/** 导出文件名：earthgame-gallery-<assetId>-<light>-az<角度>.png（正角 p / 负角 m / 0 原样） */
export function photoFileName(assetId: string, lightId: string, lightAz: number): string {
  const az = Math.round(lightAz)
  const tag = az === 0 ? '0' : az > 0 ? `p${az}` : `m${Math.abs(az)}`
  return `earthgame-gallery-${assetId}-${lightId}-az${tag}.png`
}