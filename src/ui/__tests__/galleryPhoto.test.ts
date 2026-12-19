import { describe, expect, it } from 'vitest'
import { GALLERY_PHOTO_ASPECT, photoCropRect, photoFileName } from '../galleryPhoto'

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