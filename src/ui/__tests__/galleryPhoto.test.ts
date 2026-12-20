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
import {
  GALLERY_PHOTO_SCALE_DEFAULT,
  GALLERY_PHOTO_SCALE_LABELS,
  GALLERY_PHOTO_SCALE_ORDER,
  formatPhotoScaleTag,
  isGalleryPhotoScale,
  nextGalleryPhotoScale,
  normalizePhotoScale,
  photoOutputSize,
  type GalleryPhotoScale,
} from '../galleryPhoto'
import {
  GALLERY_PHOTO_FORMAT_DEFAULT,
  GALLERY_PHOTO_FORMAT_EXTS,
  GALLERY_PHOTO_FORMAT_LABELS,
  GALLERY_PHOTO_FORMAT_MIMES,
  GALLERY_PHOTO_FORMAT_ORDER,
  GALLERY_PHOTO_FORMAT_QUALITY,
  formatPhotoFormatTag,
  isGalleryPhotoFormat,
  nextGalleryPhotoFormat,
  normalizePhotoFormat,
  photoFormatExt,
  photoFormatMime,
  photoFormatQuality,
  type GalleryPhotoFormat,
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

describe('gallery 拍照模式：超采样导出（阶段 AX）', () => {
  it('倍率表：1× / 2×，顺序 / 标签 / 默认倍率', () => {
    expect(GALLERY_PHOTO_SCALE_ORDER).toEqual([1, 2])
    expect(GALLERY_PHOTO_SCALE_LABELS).toEqual({ 1: '1×', 2: '2×' })
    expect(GALLERY_PHOTO_SCALE_DEFAULT).toBe(1)
  })

  it('isGalleryPhotoScale 仅接受 1 / 2', () => {
    expect(isGalleryPhotoScale(1)).toBe(true)
    expect(isGalleryPhotoScale(2)).toBe(true)
    expect(isGalleryPhotoScale(0)).toBe(false)
    expect(isGalleryPhotoScale(4)).toBe(false)
    expect(isGalleryPhotoScale('2')).toBe(false)
    expect(isGalleryPhotoScale(null)).toBe(false)
    expect(isGalleryPhotoScale(undefined)).toBe(false)
  })

  it('normalizePhotoScale：非数字 / 空串 / 非有限数回退 1，越界四舍五入后钳到 [1, 2]', () => {
    expect(normalizePhotoScale(1)).toBe(1)
    expect(normalizePhotoScale(2)).toBe(2)
    expect(normalizePhotoScale('2')).toBe(2)
    expect(normalizePhotoScale(' 2 ')).toBe(2)
    expect(normalizePhotoScale('1')).toBe(1)
    expect(normalizePhotoScale(1.4)).toBe(1)
    expect(normalizePhotoScale(1.5)).toBe(2)
    expect(normalizePhotoScale(0)).toBe(1)
    expect(normalizePhotoScale(-3)).toBe(1)
    expect(normalizePhotoScale(999)).toBe(2)
    expect(normalizePhotoScale('abc')).toBe(1)
    expect(normalizePhotoScale('')).toBe(1)
    expect(normalizePhotoScale(NaN)).toBe(1)
    expect(normalizePhotoScale(Infinity)).toBe(1)
    expect(normalizePhotoScale(null)).toBe(1)
    expect(normalizePhotoScale(undefined)).toBe(1)
  })

  it('nextGalleryPhotoScale：1 → 2 → 1 来回切换（非法输入按 1 处理后 → 2）', () => {
    expect(nextGalleryPhotoScale(1)).toBe(2)
    expect(nextGalleryPhotoScale(2)).toBe(1)
    expect(nextGalleryPhotoScale(1)).toBe(2)
    expect(nextGalleryPhotoScale(7 as unknown as GalleryPhotoScale)).toBe(1)
  })

  it('photoOutputSize：1× 与 photoCropRect 完全一致；2× 宽高各 ×2（1600×900 → 3200×1362 / 3200×1800 / 1800×1800）', () => {
    expect(photoOutputSize(1600, 900)).toEqual({ w: 1600, h: 681 })
    expect(photoOutputSize(1600, 900, 2.35, 1)).toEqual({ w: 1600, h: 681 })
    expect(photoOutputSize(1600, 900, 2.35, 2)).toEqual({ w: 3200, h: 1362 })
    expect(photoOutputSize(1600, 900, GALLERY_PHOTO_ASPECTS.wide, 2)).toEqual({ w: 3200, h: 1800 })
    expect(photoOutputSize(1600, 900, 1, 2)).toEqual({ w: 1800, h: 1800 })
    // 1× 与既有裁剪函数同源
    const c = photoCropRect(1600, 900, 2.35)
    expect(photoOutputSize(1600, 900, 2.35, 1)).toEqual({ w: c.w, h: c.h })
  })

  it('photoOutputSize：800×450 画布 2× = 1600×681（与 1600×900 画布 1× 同尺寸）；非法倍率按 1 兜底', () => {
    expect(photoOutputSize(800, 450, 2.35, 2)).toEqual({ w: 1600, h: 681 })
    expect(photoOutputSize(1600, 900, 2.35, 5 as unknown as GalleryPhotoScale)).toEqual({ w: 3200, h: 1362 })
    expect(photoOutputSize(1600, 900, 2.35, 0 as unknown as GalleryPhotoScale)).toEqual({ w: 1600, h: 681 })
  })

  it('photoFileName 倍率后缀：2× 在画幅后缀之后追加 -2x；1× 与旧文件名一致', () => {
    expect(photoFileName('he3-cryo-tank', 'noir', 30)).toBe('earthgame-gallery-he3-cryo-tank-noir-azp30.png')
    expect(photoFileName('he3-cryo-tank', 'noir', 30, 'cinema', 1)).toBe('earthgame-gallery-he3-cryo-tank-noir-azp30.png')
    expect(photoFileName('he3-cryo-tank', 'noir', 30, 'cinema', 2)).toBe('earthgame-gallery-he3-cryo-tank-noir-azp30-2x.png')
    expect(photoFileName('he3-cryo-tank', 'noir', 30, 'wide', 2)).toBe('earthgame-gallery-he3-cryo-tank-noir-azp30-wide-2x.png')
    expect(photoFileName('docking-collar', 'studio', 0, 'square', 2)).toBe('earthgame-gallery-docking-collar-studio-az0-square-2x.png')
    expect(photoFileName('engine-nozzle', 'golden', -120, 'wide', 2)).toBe('earthgame-gallery-engine-nozzle-golden-azm120-wide-2x.png')
    expect(photoFileName('he3-cryo-tank', 'noir', 30, 'cinema', 9 as unknown as GalleryPhotoScale)).toBe(
      'earthgame-gallery-he3-cryo-tank-noir-azp30-2x.png',
    )
  })

  it('formatPhotoScaleTag：1× 空串，2× ` · SS 2×`（非法倍率按 1 处理为空串）', () => {
    expect(formatPhotoScaleTag(1)).toBe('')
    expect(formatPhotoScaleTag(2)).toBe(' · SS 2×')
    expect(formatPhotoScaleTag(0 as unknown as GalleryPhotoScale)).toBe('')
    expect(formatPhotoScaleTag(5 as unknown as GalleryPhotoScale)).toBe(' · SS 2×')
  })
})

describe('gallery 拍照模式：导出文件格式（阶段 AY）', () => {
  it('格式表：PNG / JPG / WebP，顺序 / 标签 / 默认格式', () => {
    expect(GALLERY_PHOTO_FORMAT_ORDER).toEqual(['png', 'jpeg', 'webp'])
    expect(GALLERY_PHOTO_FORMAT_LABELS).toEqual({ png: 'PNG', jpeg: 'JPG', webp: 'WebP' })
    expect(GALLERY_PHOTO_FORMAT_DEFAULT).toBe('png')
    expect(GALLERY_PHOTO_FORMAT_EXTS).toEqual({ png: 'png', jpeg: 'jpg', webp: 'webp' })
    expect(GALLERY_PHOTO_FORMAT_MIMES).toEqual({ png: 'image/png', jpeg: 'image/jpeg', webp: 'image/webp' })
    expect(GALLERY_PHOTO_FORMAT_QUALITY).toEqual({ png: undefined, jpeg: 0.92, webp: 0.92 })
  })

  it('isGalleryPhotoFormat 仅接受 png / jpeg / webp', () => {
    expect(isGalleryPhotoFormat('png')).toBe(true)
    expect(isGalleryPhotoFormat('jpeg')).toBe(true)
    expect(isGalleryPhotoFormat('webp')).toBe(true)
    expect(isGalleryPhotoFormat('jpg')).toBe(false)
    expect(isGalleryPhotoFormat('JPG')).toBe(false)
    expect(isGalleryPhotoFormat('gif')).toBe(false)
    expect(isGalleryPhotoFormat('')).toBe(false)
    expect(isGalleryPhotoFormat(null)).toBe(false)
    expect(isGalleryPhotoFormat(undefined)).toBe(false)
    expect(isGalleryPhotoFormat(1)).toBe(false)
  })

  it('normalizePhotoFormat：大小写 / 空白不敏感、jpg 视作 jpeg；未知 / 空 / 非字符串 → png', () => {
    expect(normalizePhotoFormat('png')).toBe('png')
    expect(normalizePhotoFormat('PNG')).toBe('png')
    expect(normalizePhotoFormat('jpeg')).toBe('jpeg')
    expect(normalizePhotoFormat('JPEG')).toBe('jpeg')
    expect(normalizePhotoFormat('jpg')).toBe('jpeg')
    expect(normalizePhotoFormat(' Jpg ')).toBe('jpeg')
    expect(normalizePhotoFormat('webp')).toBe('webp')
    expect(normalizePhotoFormat(' WebP')).toBe('webp')
    expect(normalizePhotoFormat('gif')).toBe('png')
    expect(normalizePhotoFormat('')).toBe('png')
    expect(normalizePhotoFormat('   ')).toBe('png')
    expect(normalizePhotoFormat(null)).toBe('png')
    expect(normalizePhotoFormat(undefined)).toBe('png')
    expect(normalizePhotoFormat(2)).toBe('png')
  })

  it('nextGalleryPhotoFormat：png → jpeg → webp → png 循环（非法输入按 png 处理后 → jpeg）', () => {
    expect(nextGalleryPhotoFormat('png')).toBe('jpeg')
    expect(nextGalleryPhotoFormat('jpeg')).toBe('webp')
    expect(nextGalleryPhotoFormat('webp')).toBe('png')
    expect(nextGalleryPhotoFormat('png')).toBe('jpeg')
    expect(nextGalleryPhotoFormat('gif' as unknown as GalleryPhotoFormat)).toBe('jpeg')
    expect(nextGalleryPhotoFormat('jpg' as unknown as GalleryPhotoFormat)).toBe('webp')
  })

  it('photoFormatMime / photoFormatExt / photoFormatQuality：PNG 无损（undefined），JPG / WebP 0.92；非法格式按 PNG', () => {
    expect(photoFormatMime('png')).toBe('image/png')
    expect(photoFormatMime('jpeg')).toBe('image/jpeg')
    expect(photoFormatMime('webp')).toBe('image/webp')
    expect(photoFormatExt('png')).toBe('png')
    expect(photoFormatExt('jpeg')).toBe('jpg')
    expect(photoFormatExt('webp')).toBe('webp')
    expect(photoFormatQuality('png')).toBeUndefined()
    expect(photoFormatQuality('jpeg')).toBe(0.92)
    expect(photoFormatQuality('webp')).toBe(0.92)
    expect(photoFormatMime('gif' as unknown as GalleryPhotoFormat)).toBe('image/png')
    expect(photoFormatExt('gif' as unknown as GalleryPhotoFormat)).toBe('png')
    expect(photoFormatQuality('gif' as unknown as GalleryPhotoFormat)).toBeUndefined()
  })

  it('photoFileName 扩展名：默认 png 与旧文件名一致；jpeg → .jpg、webp → .webp，与画幅 / 倍率组合', () => {
    expect(photoFileName('he3-cryo-tank', 'noir', 30)).toBe('earthgame-gallery-he3-cryo-tank-noir-azp30.png')
    expect(photoFileName('he3-cryo-tank', 'noir', 30, 'cinema', 1, 'png')).toBe('earthgame-gallery-he3-cryo-tank-noir-azp30.png')
    expect(photoFileName('he3-cryo-tank', 'noir', 30, 'cinema', 1, 'jpeg')).toBe('earthgame-gallery-he3-cryo-tank-noir-azp30.jpg')
    expect(photoFileName('he3-cryo-tank', 'noir', 30, 'cinema', 2, 'webp')).toBe('earthgame-gallery-he3-cryo-tank-noir-azp30-2x.webp')
    expect(photoFileName('he3-cryo-tank', 'noir', 30, 'wide', 2, 'jpeg')).toBe('earthgame-gallery-he3-cryo-tank-noir-azp30-wide-2x.jpg')
    expect(photoFileName('docking-collar', 'studio', 0, 'square', 1, 'webp')).toBe('earthgame-gallery-docking-collar-studio-az0-square.webp')
    expect(photoFileName('engine-nozzle', 'golden', -120, 'cinema', 1, 'jpg' as unknown as GalleryPhotoFormat)).toBe(
      'earthgame-gallery-engine-nozzle-golden-azm120.jpg',
    )
    expect(photoFileName('he3-cryo-tank', 'noir', 30, 'cinema', 1, 'gif' as unknown as GalleryPhotoFormat)).toBe(
      'earthgame-gallery-he3-cryo-tank-noir-azp30.png',
    )
  })

  it('formatPhotoFormatTag：PNG（默认）空串，JPG ` · JPG`，WebP ` · WebP`（非法格式按 PNG 为空串）', () => {
    expect(formatPhotoFormatTag('png')).toBe('')
    expect(formatPhotoFormatTag('jpeg')).toBe(' · JPG')
    expect(formatPhotoFormatTag('webp')).toBe(' · WebP')
    expect(formatPhotoFormatTag('gif' as unknown as GalleryPhotoFormat)).toBe('')
    expect(formatPhotoFormatTag('jpg' as unknown as GalleryPhotoFormat)).toBe(' · JPG')
  })

  it('水印标签组合：默认（1× PNG）为空串；2× JPG → ` · SS 2× · JPG`；2× WebP → ` · SS 2× · WebP`', () => {
    expect(formatPhotoScaleTag(1) + formatPhotoFormatTag('png')).toBe('')
    expect(formatPhotoScaleTag(2) + formatPhotoFormatTag('png')).toBe(' · SS 2×')
    expect(formatPhotoScaleTag(2) + formatPhotoFormatTag('jpeg')).toBe(' · SS 2× · JPG')
    expect(formatPhotoScaleTag(2) + formatPhotoFormatTag('webp')).toBe(' · SS 2× · WebP')
    expect(formatPhotoScaleTag(1) + formatPhotoFormatTag('webp')).toBe(' · WebP')
  })
})