import { describe, expect, it } from 'vitest'
import {
  GALLERY_PHOTO_ASPECT,
  GALLERY_PHOTO_ASPECTS,
  GALLERY_PHOTO_ASPECT_DEFAULT,
  GALLERY_PHOTO_ASPECT_LABELS,
  GALLERY_PHOTO_ASPECT_ORDER,
  isGalleryPhotoAspect,
  photoAspectRatio,
  photoBars,
  photoCropRect,
  photoFileName,
  photoWatermarkLayout,
  type GalleryPhotoAspect,
} from '../galleryPhoto'

describe('gallery 拍照模式纯函数（阶段 AJ）', () => {
  it('2.35:1 宽银幕比例常量', () => {
    expect(GALLERY_PHOTO_ASPECT).toBe(2.35)
  })

  it('16:9 画布（1600×900）→ 上下居中裁剪为 1600×681', () => {
    const r = photoCropRect(1600, 900)
    expect(r).toEqual({ x: 0, y: 110, w: 1600, h: 681 })
    expect(Math.abs(r.w / r.h - GALLERY_PHOTO_ASPECT)).toBeLessThan(0.005)
  })

  it('竖屏画布（900×1600）→ 宽度占满、上下居中裁剪', () => {
    expect(photoCropRect(900, 1600)).toEqual({ x: 0, y: 609, w: 900, h: 383 })
  })

  it('比目标更宽的画布 → 高度占满、左右居中裁剪', () => {
    expect(photoCropRect(3200, 800)).toEqual({ x: 660, y: 0, w: 1880, h: 800 })
  })

  it('恰为目标比例 → 不裁剪', () => {
    expect(photoCropRect(2350, 1000)).toEqual({ x: 0, y: 0, w: 2350, h: 1000 })
  })

  it('非法 / 极小尺寸有兜底（至少 1×1 且不越界）', () => {
    expect(photoCropRect(1, 1)).toEqual({ x: 0, y: 0, w: 1, h: 1 })
    expect(photoCropRect(0, -4)).toEqual({ x: 0, y: 0, w: 1, h: 1 })
    expect(photoCropRect(1600, 900, 0)).toEqual(photoCropRect(1600, 900, GALLERY_PHOTO_ASPECT))
  })

  it('导出文件名：正角 p / 负角 m / 0 原样，含展品与灯光预设', () => {
    expect(photoFileName('docking-collar', 'studio', 0)).toBe('earthgame-gallery-docking-collar-studio-az0.png')
    expect(photoFileName('engine-nozzle', 'golden', 120)).toBe('earthgame-gallery-engine-nozzle-golden-azp120.png')
    expect(photoFileName('he3-cryo-tank', 'noir', -60)).toBe('earthgame-gallery-he3-cryo-tank-noir-azm60.png')
    expect(photoFileName('habitat-module', 'lunar', -180)).toBe('earthgame-gallery-habitat-module-lunar-azm180.png')
    expect(photoFileName('nav-beacon', 'studio', 14.6)).toBe('earthgame-gallery-nav-beacon-studio-azp15.png')
  })
})

describe('gallery 拍照模式 2.0：多画幅 / 遮幅 / 水印排版（阶段 AK）', () => {
  it('画幅表：2.35:1 / 16:9 / 1:1，顺序 / 标签 / 默认画幅', () => {
    expect(GALLERY_PHOTO_ASPECT_ORDER).toEqual(['cinema', 'wide', 'square'])
    expect(GALLERY_PHOTO_ASPECTS.cinema).toBe(2.35)
    expect(GALLERY_PHOTO_ASPECTS.wide).toBeCloseTo(16 / 9, 10)
    expect(GALLERY_PHOTO_ASPECTS.square).toBe(1)
    expect(GALLERY_PHOTO_ASPECT_LABELS).toEqual({ cinema: '2.35:1', wide: '16:9', square: '1:1' })
    expect(GALLERY_PHOTO_ASPECT_DEFAULT).toBe('cinema')
  })

  it('isGalleryPhotoAspect 仅接受三个合法值', () => {
    expect(isGalleryPhotoAspect('cinema')).toBe(true)
    expect(isGalleryPhotoAspect('wide')).toBe(true)
    expect(isGalleryPhotoAspect('square')).toBe(true)
    expect(isGalleryPhotoAspect('43')).toBe(false)
    expect(isGalleryPhotoAspect(null)).toBe(false)
    expect(isGalleryPhotoAspect(undefined)).toBe(false)
  })

  it('photoAspectRatio：三种画幅与未知值回退 2.35', () => {
    expect(photoAspectRatio('cinema')).toBe(2.35)
    expect(photoAspectRatio('wide')).toBeCloseTo(1.7778, 3)
    expect(photoAspectRatio('square')).toBe(1)
    expect(photoAspectRatio('bogus' as GalleryPhotoAspect)).toBe(2.35)
  })

  it('photoBars 1600×900：cinema 上下留边 110 / 109，左右 0', () => {
    const b = photoBars(1600, 900, 2.35)
    expect(b.top).toBe(110)
    expect(b.bottom).toBe(109)
    expect(b.left).toBe(0)
    expect(b.right).toBe(0)
    expect(b.crop).toEqual({ x: 0, y: 110, w: 1600, h: 681 })
  })

  it('photoBars 1600×900：wide 16:9 全幅无遮幅；square 1:1 左右各 350', () => {
    const w = photoBars(1600, 900, GALLERY_PHOTO_ASPECTS.wide)
    expect(w).toEqual({ top: 0, bottom: 0, left: 0, right: 0, crop: { x: 0, y: 0, w: 1600, h: 900 } })
    const s = photoBars(1600, 900, 1)
    expect(s.top).toBe(0)
    expect(s.bottom).toBe(0)
    expect(s.left).toBe(350)
    expect(s.right).toBe(350)
    expect(s.crop).toEqual({ x: 350, y: 0, w: 900, h: 900 })
  })

  it('photoBars 竖屏 900×1600 裁 16:9 → 上下留边各 547', () => {
    const b = photoBars(900, 1600, GALLERY_PHOTO_ASPECTS.wide)
    expect(b.crop).toEqual({ x: 0, y: 547, w: 900, h: 506 })
    expect(b.top).toBe(547)
    expect(b.bottom).toBe(547)
    expect(b.left).toBe(0)
    expect(b.right).toBe(0)
  })

  it('photoFileName 画幅后缀：cinema 无后缀、wide -wide、square -square', () => {
    expect(photoFileName('engine-nozzle', 'golden', 120)).toBe('earthgame-gallery-engine-nozzle-golden-azp120.png')
    expect(photoFileName('engine-nozzle', 'golden', 120, 'cinema')).toBe(
      'earthgame-gallery-engine-nozzle-golden-azp120.png',
    )
    expect(photoFileName('engine-nozzle', 'golden', 120, 'wide')).toBe(
      'earthgame-gallery-engine-nozzle-golden-azp120-wide.png',
    )
    expect(photoFileName('docking-collar', 'studio', 0, 'square')).toBe(
      'earthgame-gallery-docking-collar-studio-az0-square.png',
    )
    expect(photoFileName('he3-cryo-tank', 'noir', -60, 'square')).toBe(
      'earthgame-gallery-he3-cryo-tank-noir-azm60-square.png',
    )
  })

  it('photoWatermarkLayout：按输出尺寸等比缩放（1600×681 / 1600×900 / 900×900）', () => {
    expect(photoWatermarkLayout(1600, 681)).toEqual({
      padX: 45,
      line1Y: 627,
      line2Y: 647,
      line1Size: 14,
      line2Size: 10,
    })
    expect(photoWatermarkLayout(1600, 900)).toEqual({
      padX: 45,
      line1Y: 835,
      line2Y: 855,
      line1Size: 14,
      line2Size: 10,
    })
    expect(photoWatermarkLayout(900, 900)).toEqual({
      padX: 25,
      line1Y: 839,
      line2Y: 855,
      line1Size: 11,
      line2Size: 9,
    })
  })

  it('photoWatermarkLayout：极小尺寸有兜底（字号不小于 11 / 9）', () => {
    const l = photoWatermarkLayout(10, 10)
    expect(l.line1Size).toBe(11)
    expect(l.line2Size).toBe(9)
    expect(l.padX).toBeGreaterThanOrEqual(0)
    expect(l.line1Y).toBeLessThan(l.line2Y)
    expect(photoWatermarkLayout(0, -5).line2Y).toBeGreaterThanOrEqual(0)
  })
})