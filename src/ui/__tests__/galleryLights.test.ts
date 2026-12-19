import { describe, expect, it } from 'vitest'
import {
  GALLERY_LIGHTS,
  GALLERY_LIGHT_AZ_STEP,
  GALLERY_LIGHT_DEFAULT,
  GALLERY_LIGHT_ORDER,
  formatLightAz,
  isGalleryLightId,
  nextGalleryLight,
  normalizeLightAz,
  stepLightAz,
} from '../../three/gallery-lights'

describe('galleryLights 灯光预设（阶段 AH）', () => {
  it('默认预设是影棚，展示顺序与字典键一致', () => {
    expect(GALLERY_LIGHT_DEFAULT).toBe('studio')
    expect(GALLERY_LIGHT_ORDER).toEqual(Object.keys(GALLERY_LIGHTS))
    expect(GALLERY_LIGHT_ORDER).toEqual(['studio', 'golden', 'noir', 'lunar'])
  })

  it('每套预设 6 盏灯强度为正、颜色为合法 6 位 hex，env 强度为正', () => {
    for (const id of GALLERY_LIGHT_ORDER) {
      const p = GALLERY_LIGHTS[id]
      expect(p.id).toBe(id)
      expect(p.name.length).toBeGreaterThan(0)
      expect(p.enName.length).toBeGreaterThan(0)
      expect(p.hint.length).toBeGreaterThan(0)
      expect(p.env).toBeGreaterThan(0)
      for (const l of [p.ambient, p.key, p.rim, p.top, p.warm, p.back]) {
        expect(l.intensity).toBeGreaterThan(0)
        expect(l.color).toMatch(/^#[0-9a-f]{6}$/i)
      }
    }
  })

  it('studio 预设与阶段 AG 之前的硬编码布光数值一致（回归锚点）', () => {
    const s = GALLERY_LIGHTS.studio
    expect(s.env).toBe(0.62)
    expect(s.ambient).toEqual({ intensity: 0.28, color: '#9fc6e8' })
    expect(s.key).toEqual({ intensity: 2.3, color: '#fff2dd' })
    expect(s.rim).toEqual({ intensity: 1.15, color: '#35e0ff' })
    expect(s.top).toEqual({ intensity: 30, color: '#35e0ff' })
    expect(s.warm).toEqual({ intensity: 8, color: '#ffd9a0' })
    expect(s.back).toEqual({ intensity: 9, color: '#2f8fff' })
  })

  it('四套预设彼此不同（避免切换无效）', () => {
    const sigs = new Set(GALLERY_LIGHT_ORDER.map((id) => JSON.stringify(GALLERY_LIGHTS[id])))
    expect(sigs.size).toBe(GALLERY_LIGHT_ORDER.length)
  })

  it('isGalleryLightId 只认白名单字符串', () => {
    expect(isGalleryLightId('studio')).toBe(true)
    expect(isGalleryLightId('golden')).toBe(true)
    expect(isGalleryLightId('violet')).toBe(false)
    expect(isGalleryLightId(null)).toBe(false)
    expect(isGalleryLightId(undefined)).toBe(false)
    expect(isGalleryLightId(1)).toBe(false)
  })

  it('nextGalleryLight 按展示顺序循环', () => {
    expect(nextGalleryLight('studio')).toBe('golden')
    expect(nextGalleryLight('golden')).toBe('noir')
    expect(nextGalleryLight('noir')).toBe('lunar')
    expect(nextGalleryLight('lunar')).toBe('studio')
  })
})

describe('galleryLights 布光方位环工具（阶段 AI）', () => {
  it('步长 15°，normalizeLightAz 归一到 (-180, 180]', () => {
    expect(GALLERY_LIGHT_AZ_STEP).toBe(15)
    expect(normalizeLightAz(0)).toBe(0)
    expect(normalizeLightAz(45)).toBe(45)
    expect(normalizeLightAz(195)).toBe(-165)
    expect(normalizeLightAz(-195)).toBe(165)
    expect(normalizeLightAz(-180)).toBe(180)
    expect(normalizeLightAz(180)).toBe(180)
    expect(normalizeLightAz(540)).toBe(180)
    expect(normalizeLightAz(-540)).toBe(180)
    expect(normalizeLightAz(Number.NaN)).toBe(0)
    expect(normalizeLightAz(Number.POSITIVE_INFINITY)).toBe(0)
  })

  it('stepLightAz 按 ±15° 步进并跨 ±180° 回绕', () => {
    expect(stepLightAz(0, 1)).toBe(15)
    expect(stepLightAz(0, -1)).toBe(-15)
    expect(stepLightAz(45, 1)).toBe(60)
    expect(stepLightAz(165, 1)).toBe(180)
    expect(stepLightAz(180, 1)).toBe(-165)
    expect(stepLightAz(-165, -1)).toBe(180)
    expect(stepLightAz(180, -1)).toBe(165)
    // 两次反向步进回到原点
    expect(stepLightAz(stepLightAz(120, 1), -1)).toBe(120)
  })

  it('formatLightAz：0° 无符号，正值带 +，负值带 −', () => {
    expect(formatLightAz(0)).toBe('0°')
    expect(formatLightAz(45)).toBe('+45°')
    expect(formatLightAz(-30)).toBe('-30°')
    expect(formatLightAz(180)).toBe('+180°')
    expect(formatLightAz(195)).toBe('-165°')
  })
})