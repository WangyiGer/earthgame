import { describe, expect, it } from 'vitest'
import {
  GALLERY_ACCENT_AZ_DEFAULT,
  GALLERY_ACCENT_AZ_STEP,
  GALLERY_ACCENT_BASE_COLOR,
  GALLERY_ACCENT_CONE_BASE,
  GALLERY_ACCENT_DEFAULT,
  GALLERY_ACCENT_HEIGHT,
  GALLERY_ACCENT_MAX,
  GALLERY_ACCENT_MIN,
  GALLERY_ACCENT_ORBIT_RADIUS,
  GALLERY_ACCENT_POINT_BASE,
  GALLERY_ACCENT_STEP,
  GALLERY_ACCENT_TEMP_DEFAULT,
  GALLERY_ACCENT_TEMP_FIRST_DOWN,
  GALLERY_ACCENT_TEMP_FIRST_UP,
  GALLERY_ACCENT_TEMP_MAX,
  GALLERY_ACCENT_TEMP_MIN,
  GALLERY_ACCENT_TEMP_STEP,
  GALLERY_BASE_EXPOSURE,
  GALLERY_DOF_DEFAULT,
  GALLERY_DOF_MAX,
  GALLERY_DOF_MIN,
  GALLERY_DOF_STEP,
  GALLERY_EXPOSURE_DEFAULT,
  GALLERY_EXPOSURE_MAX,
  GALLERY_EXPOSURE_MIN,
  GALLERY_EXPOSURE_STEP,
  GALLERY_FOV_DEFAULT,
  GALLERY_FOV_MAX,
  GALLERY_FOV_MIN,
  GALLERY_FOV_STEP,
  GALLERY_KEY_AZ_DEFAULT,
  GALLERY_KEY_AZ_STEP,
  GALLERY_KEY_ELEV_DEFAULT,
  GALLERY_KEY_ELEV_MAX,
  GALLERY_KEY_ELEV_MIN,
  GALLERY_KEY_ELEV_STEP,
  GALLERY_LIGHTS,
  GALLERY_LIGHT_AZ_STEP,
  GALLERY_LIGHT_DEFAULT,
  GALLERY_LIGHT_ORDER,
  GALLERY_SHAPER_AZ_DEFAULT,
  GALLERY_SHAPER_AZ_STEP,
  GALLERY_SHAPER_ABS_ELEV_MAX,
  GALLERY_SHAPER_ABS_ELEV_MIN,
  GALLERY_SHAPER_DIST_DEFAULT,
  GALLERY_SHAPER_DIST_MAX,
  GALLERY_SHAPER_DIST_MIN,
  GALLERY_SHAPER_DIST_STEP,
  GALLERY_SHAPER_ELEV_DEFAULT,
  GALLERY_SHAPER_ELEV_MAX,
  GALLERY_SHAPER_ELEV_MIN,
  GALLERY_SHAPER_ELEV_STEP,
  GALLERY_SHAPER_META,
  GALLERY_SHAPER_ORDER,
  GALLERY_SHAPER_POWER_DEFAULT,
  GALLERY_SHAPER_POWER_MAX,
  GALLERY_SHAPER_POWER_MIN,
  GALLERY_SHAPER_POWER_STEP,
  GALLERY_SHAPER_TEMP_DEFAULT,
  GALLERY_SHAPER_TEMP_FIRST_DOWN,
  GALLERY_SHAPER_TEMP_FIRST_UP,
  GALLERY_SHAPER_TEMP_MAX,
  GALLERY_SHAPER_TEMP_MIN,
  GALLERY_SHAPER_TEMP_STEP,
  GALLERY_WB_DEFAULT,
  GALLERY_WB_MAX,
  GALLERY_WB_MIN,
  GALLERY_WB_STEP,
  GALLERY_CONTACT_DEFAULT,
  GALLERY_CONTACT_MAX,
  GALLERY_CONTACT_MIN,
  GALLERY_CONTACT_SHADOW_MAPSIZE,
  GALLERY_CONTACT_SHADOW_RADIUS,
  GALLERY_CONTACT_STEP,
  GALLERY_SHADOW_RADIUS_BASE,
  GALLERY_SHADOW_SOFT_DEFAULT,
  GALLERY_SHADOW_SOFT_MAX,
  GALLERY_SHADOW_SOFT_MIN,
  GALLERY_SHADOW_SOFT_STEP,
  KEY_LIGHT_RADIUS,
  accentAzimuthPosition,
  accentConeIntensity,
  accentEffectiveColor,
  accentPointIntensity,
  accentPowerLabel,
  applyWhiteBalance,
  defaultGalleryShaperTweak,
  defaultGalleryShapers,
  dofBokehScale,
  dofFocusRange,
  dofLabel,
  exposureFactor,
  formatAccentAz,
  formatAccentPower,
  formatAccentSummary,
  formatAccentTag,
  formatAccentTemp,
  formatDof,
  formatExposure,
  formatFocal35,
  formatFov,
  formatKeyElev,
  formatLightAz,
  formatShadowContact,
  formatShadowSoft,
  formatShadowSummary,
  formatShaperDist,
  formatShaperElev,
  formatShaperPower,
  formatShaperSummary,
  formatShaperTemp,
  formatGalleryWb,
  formatWbTag,
  fovToFocal35,
  galleryShadowRadius,
  galleryToneMappingExposure,
  isDefaultShaperTweak,
  isGalleryLightId,
  isGalleryShaperId,
  kelvinToHex,
  kelvinToRgb,
  kelvinToRgbFloat,
  keyLightAzPosition,
  keyLightLocalPosition,
  nextGalleryLight,
  nextGalleryShaper,
  normalizeAccentAz,
  normalizeAccentPower,
  normalizeAccentTemp,
  normalizeDof,
  normalizeExposure,
  normalizeFov,
  normalizeGalleryWb,
  normalizeKeyElev,
  normalizeLightAz,
  normalizeShadowContact,
  normalizeShadowSoft,
  normalizeShaperDist,
  normalizeShaperElev,
  normalizeShaperPower,
  normalizeShaperTemp,
  patchGalleryShaper,
  rotateLightAzPosition,
  shaperAbsoluteElevation,
  shaperBaseElevation,
  shaperEffectiveColor,
  shaperEffectiveIntensity,
  shaperLightPosition,
  shaperRadius,
  shadowContactIntensity,
  shadowContactLabel,
  shadowSoftLabel,
  stepAccentAz,
  stepAccentPower,
  stepAccentTemp,
  stepDof,
  stepExposure,
  stepFov,
  stepKeyAz,
  stepKeyElev,
  stepLightAz,
  stepGalleryWb,
  stepShadowContact,
  stepShadowSoft,
  stepShaperAz,
  stepShaperDist,
  stepShaperElev,
  stepShaperPower,
  stepShaperTemp,
  wbToneLabel,
  whiteBalanceTint,
} from '../../three/gallery-lights'
import { galleryDofBridge, getGalleryDofEnabled, setGalleryDofEnabled, subscribeGalleryDof } from '../../three/gallery-dof'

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

describe('galleryLights 主光仰角（阶段 AL）', () => {
  it('常量：默认 48°、范围 15°–80°、步长 5°、半径 17.5 m', () => {
    expect(GALLERY_KEY_ELEV_DEFAULT).toBe(48)
    expect(GALLERY_KEY_ELEV_MIN).toBe(15)
    expect(GALLERY_KEY_ELEV_MAX).toBe(80)
    expect(GALLERY_KEY_ELEV_STEP).toBe(5)
    expect(KEY_LIGHT_RADIUS).toBe(17.5)
  })

  it('normalizeKeyElev 钳制到 [15, 80]、保留 1 位小数、非有限数回退 48°', () => {
    expect(normalizeKeyElev(48)).toBe(48)
    expect(normalizeKeyElev(15)).toBe(15)
    expect(normalizeKeyElev(80)).toBe(80)
    expect(normalizeKeyElev(5)).toBe(15)
    expect(normalizeKeyElev(-90)).toBe(15)
    expect(normalizeKeyElev(999)).toBe(80)
    expect(normalizeKeyElev(52.64)).toBe(52.6)
    expect(normalizeKeyElev(20.06)).toBe(20.1)
    expect(normalizeKeyElev(Number.NaN)).toBe(48)
    expect(normalizeKeyElev(Number.POSITIVE_INFINITY)).toBe(48)
    expect(normalizeKeyElev(Number.NEGATIVE_INFINITY)).toBe(48)
  })

  it('stepKeyElev 按 ±5° 步进并在 15° / 80° 处钳制', () => {
    expect(stepKeyElev(48, 1)).toBe(53)
    expect(stepKeyElev(48, -1)).toBe(43)
    expect(stepKeyElev(75, 1)).toBe(80)
    expect(stepKeyElev(78, 1)).toBe(80)
    expect(stepKeyElev(18, -1)).toBe(15)
    expect(stepKeyElev(17, -1)).toBe(15)
    expect(stepKeyElev(15, -1)).toBe(15)
    expect(stepKeyElev(80, 1)).toBe(80)
    // 两次反向步进回到原值
    expect(stepKeyElev(stepKeyElev(65, 1), -1)).toBe(65)
  })

  it('formatKeyElev：整数不带小数，1 位小数保留，越界钳制后显示', () => {
    expect(formatKeyElev(48)).toBe('48°')
    expect(formatKeyElev(20)).toBe('20°')
    expect(formatKeyElev(52.64)).toBe('52.6°')
    expect(formatKeyElev(999)).toBe('80°')
    expect(formatKeyElev(5)).toBe('15°')
    expect(formatKeyElev(Number.NaN)).toBe('48°')
  })

  it('keyLightLocalPosition 解析灯位：48° ≈ 原 [7.5, 13, 9]，15° / 80° 精确落点', () => {
    const d48 = keyLightLocalPosition(48)
    expect(d48[0]).toBeCloseTo(7.496, 2)
    expect(d48[1]).toBeCloseTo(13.005, 2)
    expect(d48[2]).toBeCloseTo(8.996, 2)
    // 与原灯位误差 < 0.01 m（阶段 AH / AI 回归锚点）
    expect(Math.abs(d48[0] - 7.5)).toBeLessThan(0.01)
    expect(Math.abs(d48[1] - 13)).toBeLessThan(0.01)
    expect(Math.abs(d48[2] - 9)).toBeLessThan(0.01)

    const d15 = keyLightLocalPosition(15)
    expect(d15[0]).toBeCloseTo(10.821, 2)
    expect(d15[1]).toBeCloseTo(4.529, 2)
    expect(d15[2]).toBeCloseTo(12.986, 2)

    const d80 = keyLightLocalPosition(80)
    expect(d80[0]).toBeCloseTo(1.945, 2)
    expect(d80[1]).toBeCloseTo(17.234, 2)
    expect(d80[2]).toBeCloseTo(2.335, 2)

    // 越界输入先钳制：5° 与 15° 落点相同，999° 与 80° 落点相同
    expect(keyLightLocalPosition(5)).toEqual(keyLightLocalPosition(15))
    expect(keyLightLocalPosition(999)).toEqual(keyLightLocalPosition(80))
  })

  it('keyLightLocalPosition 保持 17.5 m 球面半径且水平方向固定在 (7.5, 9)，仰角单调抬升', () => {
    for (const deg of [15, 30, 48, 60, 70, 80]) {
      const [x, y, z] = keyLightLocalPosition(deg)
      expect(Math.hypot(x, y, z)).toBeCloseTo(17.5, 4)
      // 水平投影方向与基准方向 (7.5, 9) 共线（x / z = 7.5 / 9）
      expect(x / z).toBeCloseTo(7.5 / 9, 4)
    }
    const ys = [15, 30, 48, 60, 70, 80].map((d) => keyLightLocalPosition(d)[1])
    for (let i = 1; i < ys.length; i++) expect(ys[i]).toBeGreaterThan(ys[i - 1])
    // 仰角越低越远离灯下点（水平半径越大）
    const h15 = Math.hypot(keyLightLocalPosition(15)[0], keyLightLocalPosition(15)[2])
    const h80 = Math.hypot(keyLightLocalPosition(80)[0], keyLightLocalPosition(80)[2])
    expect(h15).toBeGreaterThan(h80)
    expect(h15).toBeCloseTo(17.5 * Math.cos((15 * Math.PI) / 180), 4)
    expect(h80).toBeCloseTo(17.5 * Math.cos((80 * Math.PI) / 180), 4)
  })
})

describe('galleryLights 曝光补偿（阶段 AM）', () => {
  it('常量：默认 0 EV、范围 −2…+2 EV、步长 0.5 EV、基准曝光 0.78', () => {
    expect(GALLERY_EXPOSURE_DEFAULT).toBe(0)
    expect(GALLERY_EXPOSURE_MIN).toBe(-2)
    expect(GALLERY_EXPOSURE_MAX).toBe(2)
    expect(GALLERY_EXPOSURE_STEP).toBe(0.5)
    expect(GALLERY_BASE_EXPOSURE).toBe(0.78)
  })

  it('normalizeExposure 钳制到 [−2, 2]、保留 2 位小数、非有限数回退 0', () => {
    expect(normalizeExposure(0)).toBe(0)
    expect(normalizeExposure(0.5)).toBe(0.5)
    expect(normalizeExposure(-1.5)).toBe(-1.5)
    expect(normalizeExposure(2)).toBe(2)
    expect(normalizeExposure(-2)).toBe(-2)
    expect(normalizeExposure(9)).toBe(2)
    expect(normalizeExposure(-9)).toBe(-2)
    expect(normalizeExposure(0.25)).toBe(0.25)
    expect(normalizeExposure(1.456)).toBe(1.46)
    expect(normalizeExposure(-1.234)).toBe(-1.23)
    expect(normalizeExposure(2.456)).toBe(2)
    expect(normalizeExposure(Number.NaN)).toBe(0)
    expect(normalizeExposure(Number.POSITIVE_INFINITY)).toBe(0)
    expect(normalizeExposure(Number.NEGATIVE_INFINITY)).toBe(0)
  })

  it('stepExposure 按 ±0.5 EV 步进并在 −2 / +2 处钳制', () => {
    expect(stepExposure(0, 1)).toBe(0.5)
    expect(stepExposure(0, -1)).toBe(-0.5)
    expect(stepExposure(0.5, 1)).toBe(1)
    expect(stepExposure(-1.5, -1)).toBe(-2)
    expect(stepExposure(-1.8, -1)).toBe(-2)
    expect(stepExposure(1.8, 1)).toBe(2)
    expect(stepExposure(2, 1)).toBe(2)
    expect(stepExposure(-2, -1)).toBe(-2)
    // 两次反向步进回到原值
    expect(stepExposure(stepExposure(0.5, 1), -1)).toBe(0.5)
    expect(stepExposure(stepExposure(-1, -1), 1)).toBe(-1)
  })

  it('formatExposure：0 → 0.0，正数带 +，负数带 -，一位小数，越界先钳制', () => {
    expect(formatExposure(0)).toBe('0.0')
    expect(formatExposure(0.5)).toBe('+0.5')
    expect(formatExposure(1.5)).toBe('+1.5')
    expect(formatExposure(2)).toBe('+2.0')
    expect(formatExposure(-0.5)).toBe('-0.5')
    expect(formatExposure(-1)).toBe('-1.0')
    expect(formatExposure(-2)).toBe('-2.0')
    expect(formatExposure(9)).toBe('+2.0')
    expect(formatExposure(-9)).toBe('-2.0')
    expect(formatExposure(Number.NaN)).toBe('0.0')
    // 极小负数四舍五入到 0 时归一为 0.0（不出现 -0.0）
    expect(formatExposure(-0.04)).toBe('0.0')
  })

  it('exposureFactor = 2^EV：每 ±1 EV 亮度翻倍 / 减半', () => {
    expect(exposureFactor(0)).toBe(1)
    expect(exposureFactor(1)).toBe(2)
    expect(exposureFactor(2)).toBe(4)
    expect(exposureFactor(-1)).toBe(0.5)
    expect(exposureFactor(-2)).toBe(0.25)
    expect(exposureFactor(0.5)).toBeCloseTo(Math.SQRT2, 6)
    expect(exposureFactor(1.5)).toBeCloseTo(2 * Math.SQRT2, 6)
    expect(exposureFactor(-1.5)).toBeCloseTo(Math.SQRT2 / 4, 6)
    // 越界先钳制
    expect(exposureFactor(9)).toBe(4)
    expect(exposureFactor(-9)).toBe(0.25)
  })

  it('galleryToneMappingExposure = 0.78 × 2^EV：0 → 0.78，±1 → 1.56 / 0.39，±2 → 3.12 / 0.195', () => {
    expect(galleryToneMappingExposure(0)).toBeCloseTo(0.78, 6)
    expect(galleryToneMappingExposure(1)).toBeCloseTo(1.56, 6)
    expect(galleryToneMappingExposure(-1)).toBeCloseTo(0.39, 6)
    expect(galleryToneMappingExposure(2)).toBeCloseTo(3.12, 6)
    expect(galleryToneMappingExposure(-2)).toBeCloseTo(0.195, 6)
    expect(galleryToneMappingExposure(0.5)).toBeCloseTo(0.78 * Math.SQRT2, 6)
    expect(galleryToneMappingExposure(9)).toBeCloseTo(3.12, 6)
    expect(galleryToneMappingExposure(-9)).toBeCloseTo(0.195, 6)
    // 相对基准的倍率关系：+1 EV 恰好是 0 EV 的两倍
    expect(galleryToneMappingExposure(1) / galleryToneMappingExposure(0)).toBeCloseTo(2, 6)
    expect(galleryToneMappingExposure(-1) / galleryToneMappingExposure(0)).toBeCloseTo(0.5, 6)
  })
})

describe('galleryLights 主光独立方位偏移（阶段 AN）', () => {
  it('常量：默认 0°、步长 15°；stepKeyAz 按 ±15° 步进并跨 ±180° 回绕', () => {
    expect(GALLERY_KEY_AZ_DEFAULT).toBe(0)
    expect(GALLERY_KEY_AZ_STEP).toBe(15)
    expect(stepKeyAz(0, 1)).toBe(15)
    expect(stepKeyAz(0, -1)).toBe(-15)
    expect(stepKeyAz(45, 1)).toBe(60)
    expect(stepKeyAz(165, 1)).toBe(180)
    expect(stepKeyAz(180, 1)).toBe(-165)
    expect(stepKeyAz(-165, -1)).toBe(180)
    expect(stepKeyAz(180, -1)).toBe(165)
    // 13 步 195° 回绕成 −165°；两次反向步进回到原值
    let walk = 0
    for (let i = 0; i < 13; i++) walk = stepKeyAz(walk, 1)
    expect(walk).toBe(-165)
    expect(stepKeyAz(stepKeyAz(-30, 1), -1)).toBe(-30)
  })

  it('keyLightAzPosition(elev, 0) 与 keyLightLocalPosition(elev) 完全一致（默认不改变原灯位）', () => {
    for (const deg of [15, 48, 60, 80]) {
      const a = keyLightAzPosition(deg, 0)
      const b = keyLightLocalPosition(deg)
      expect(a[0]).toBeCloseTo(b[0], 6)
      expect(a[1]).toBeCloseTo(b[1], 6)
      expect(a[2]).toBeCloseTo(b[2], 6)
    }
  })

  it('keyLightAzPosition 绕 Y 解析值：48° 仰角下 ±90° / 180° / 45° / 15°', () => {
    const p90 = keyLightAzPosition(48, 90)
    expect(p90[0]).toBeCloseTo(8.996, 2)
    expect(p90[1]).toBeCloseTo(13.005, 2)
    expect(p90[2]).toBeCloseTo(-7.496, 2)

    const p180 = keyLightAzPosition(48, 180)
    expect(p180[0]).toBeCloseTo(-7.496, 2)
    expect(p180[1]).toBeCloseTo(13.005, 2)
    expect(p180[2]).toBeCloseTo(-8.996, 2)

    const pm90 = keyLightAzPosition(48, -90)
    expect(pm90[0]).toBeCloseTo(-8.996, 2)
    expect(pm90[1]).toBeCloseTo(13.005, 2)
    expect(pm90[2]).toBeCloseTo(7.496, 2)

    const p45 = keyLightAzPosition(48, 45)
    expect(p45[0]).toBeCloseTo(11.662, 2)
    expect(p45[1]).toBeCloseTo(13.005, 2)
    expect(p45[2]).toBeCloseTo(1.06, 2)

    const p15 = keyLightAzPosition(48, 15)
    expect(p15[0]).toBeCloseTo(9.569, 2)
    expect(p15[1]).toBeCloseTo(13.005, 2)
    expect(p15[2]).toBeCloseTo(6.749, 2)

    // 仰角 60° + 偏移 150°（= 方位环 30° + 主光独立 120°）
    const p60 = keyLightAzPosition(60, 150)
    expect(p60[0]).toBeCloseTo(-1.49, 2)
    expect(p60[1]).toBeCloseTo(15.155, 2)
    expect(p60[2]).toBeCloseTo(-8.622, 2)
  })

  it('旋转只改变水平方向：半径 17.5 m 与 y（仰角高度）保持不变', () => {
    for (const elev of [15, 48, 70]) {
      const base = keyLightLocalPosition(elev)
      for (const az of [-150, -90, -15, 0, 30, 90, 165, 180]) {
        const p = keyLightAzPosition(elev, az)
        expect(Math.hypot(p[0], p[1], p[2])).toBeCloseTo(17.5, 4)
        expect(p[1]).toBeCloseTo(base[1], 5)
        // 水平投影半径 = 17.5·cos(elev)，与偏移角无关
        expect(Math.hypot(p[0], p[2])).toBeCloseTo(Math.hypot(base[0], base[2]), 4)
      }
    }
  })

  it('偏移角先归一到 (−180, 180]：195° = −165°，360° = 0°，NaN 回退 0°', () => {
    const a = keyLightAzPosition(48, 195)
    const b = keyLightAzPosition(48, -165)
    expect(a[0]).toBeCloseTo(b[0], 3)
    expect(a[2]).toBeCloseTo(b[2], 3)

    const c = keyLightAzPosition(48, 360)
    const d = keyLightAzPosition(48, 0)
    expect(c[0]).toBeCloseTo(d[0], 5)
    expect(c[2]).toBeCloseTo(d[2], 5)

    const e = keyLightAzPosition(48, Number.NaN)
    expect(e[0]).toBeCloseTo(d[0], 5)
    expect(e[2]).toBeCloseTo(d[2], 5)
  })
})

describe('galleryLights 镜头视场角 FOV（阶段 AO）', () => {
  it('常量：默认 50°、范围 24°–72°、步长 2°；默认值在范围内且落在步进网格上', () => {
    expect(GALLERY_FOV_DEFAULT).toBe(50)
    expect(GALLERY_FOV_MIN).toBe(24)
    expect(GALLERY_FOV_MAX).toBe(72)
    expect(GALLERY_FOV_STEP).toBe(2)
    expect(GALLERY_FOV_DEFAULT).toBeGreaterThanOrEqual(GALLERY_FOV_MIN)
    expect(GALLERY_FOV_DEFAULT).toBeLessThanOrEqual(GALLERY_FOV_MAX)
    expect((GALLERY_FOV_DEFAULT - GALLERY_FOV_MIN) % GALLERY_FOV_STEP).toBe(0)
  })

  it('normalizeFov：钳制到 [24, 72]、保留 1 位小数、非有限数回退 50°', () => {
    expect(normalizeFov(10)).toBe(24)
    expect(normalizeFov(-5)).toBe(24)
    expect(normalizeFov(100)).toBe(72)
    expect(normalizeFov(24)).toBe(24)
    expect(normalizeFov(72)).toBe(72)
    expect(normalizeFov(50.04)).toBe(50)
    expect(normalizeFov(50.16)).toBe(50.2)
    expect(normalizeFov(Number.NaN)).toBe(50)
    expect(normalizeFov(Number.POSITIVE_INFINITY)).toBe(50)
    expect(normalizeFov(Number.NEGATIVE_INFINITY)).toBe(50)
  })

  it('stepFov：±2° 步进，在 24° / 72° 处钳制；从 50° 连按 13 步 Z 到 24°、11 步 X 到 72°', () => {
    expect(stepFov(50, 1)).toBe(52)
    expect(stepFov(50, -1)).toBe(48)
    expect(stepFov(52, -1)).toBe(50)
    expect(stepFov(46, -1)).toBe(44)
    // 边界钳制
    expect(stepFov(24, -1)).toBe(24)
    expect(stepFov(25, -1)).toBe(24)
    expect(stepFov(72, 1)).toBe(72)
    expect(stepFov(71, 1)).toBe(72)
    // 全程步进
    let down = 50
    for (let i = 0; i < 13; i++) down = stepFov(down, -1)
    expect(down).toBe(24)
    let up = 50
    for (let i = 0; i < 11; i++) up = stepFov(up, 1)
    expect(up).toBe(72)
    // 反向一步回到原值；非有限起点回退默认后再步进
    expect(stepFov(stepFov(50, 1), -1)).toBe(50)
    expect(stepFov(Number.NaN, 1)).toBe(52)
  })

  it('formatFov：整数不带小数，非整数保留 1 位；越界先钳制', () => {
    expect(formatFov(50)).toBe('50°')
    expect(formatFov(24)).toBe('24°')
    expect(formatFov(72)).toBe('72°')
    expect(formatFov(50.4)).toBe('50.4°')
    expect(formatFov(10)).toBe('24°')
    expect(formatFov(100)).toBe('72°')
    expect(formatFov(Number.NaN)).toBe('50°')
  })

  it('fovToFocal35：f = 12 / tan(FOV / 2)（24 mm 片门高）解析值与单调递减', () => {
    expect(fovToFocal35(50)).toBeCloseTo(25.7, 1)
    expect(fovToFocal35(24)).toBeCloseTo(56.5, 1)
    expect(fovToFocal35(30)).toBeCloseTo(44.8, 1)
    expect(fovToFocal35(26)).toBeCloseTo(52.0, 1)
    expect(fovToFocal35(60)).toBeCloseTo(20.8, 1)
    expect(fovToFocal35(48)).toBeCloseTo(27.0, 1)
    expect(fovToFocal35(72)).toBeCloseTo(16.5, 1)
    // 越界先钳制：10° 等同 24°，100° 等同 72°
    expect(fovToFocal35(10)).toBe(fovToFocal35(24))
    expect(fovToFocal35(100)).toBe(fovToFocal35(72))
    // 视场越大焦距越短（单调递减）
    const list = [24, 30, 36, 40, 46, 50, 52, 60, 70, 72].map((d) => fovToFocal35(d))
    for (let i = 1; i < list.length; i++) expect(list[i]).toBeLessThan(list[i - 1])
  })

  it('formatFocal35：四舍五入到整数毫米的辅助文案', () => {
    expect(formatFocal35(50)).toBe('≈26mm')
    expect(formatFocal35(24)).toBe('≈56mm')
    expect(formatFocal35(30)).toBe('≈45mm')
    expect(formatFocal35(60)).toBe('≈21mm')
    expect(formatFocal35(72)).toBe('≈17mm')
    expect(formatFocal35(Number.NaN)).toBe('≈26mm')
  })
})

describe('galleryLights 景深虚化 DoF（阶段 AP）', () => {
  it('常量：默认 0（关闭），范围 0–1，步长 0.1（10 步走满）', () => {
    expect(GALLERY_DOF_DEFAULT).toBe(0)
    expect(GALLERY_DOF_MIN).toBe(0)
    expect(GALLERY_DOF_MAX).toBe(1)
    expect(GALLERY_DOF_STEP).toBe(0.1)
    expect(GALLERY_DOF_DEFAULT).toBeGreaterThanOrEqual(GALLERY_DOF_MIN)
    expect(GALLERY_DOF_DEFAULT).toBeLessThanOrEqual(GALLERY_DOF_MAX)
    const steps = Math.round((GALLERY_DOF_MAX - GALLERY_DOF_MIN) / GALLERY_DOF_STEP)
    expect(steps).toBe(10)
    expect(GALLERY_DOF_MIN + steps * GALLERY_DOF_STEP).toBeCloseTo(GALLERY_DOF_MAX, 10)
  })

  it('normalizeDof：钳制到 [0, 1]、保留 1 位小数、非有限数回退 0', () => {
    expect(normalizeDof(0)).toBe(0)
    expect(normalizeDof(0.6)).toBe(0.6)
    expect(normalizeDof(0.64)).toBe(0.6)
    expect(normalizeDof(0.66)).toBe(0.7)
    expect(normalizeDof(-0.5)).toBe(0)
    expect(normalizeDof(1.9)).toBe(1)
    expect(normalizeDof(Number.NaN)).toBe(0)
    expect(normalizeDof(Number.POSITIVE_INFINITY)).toBe(0)
  })

  it('stepDof：±0.1 步进、0 / 1 边界钳制、无浮点尾数、NaN 起点回退默认后再步进', () => {
    expect(stepDof(0, 1)).toBe(0.1)
    expect(stepDof(0.1, 1)).toBe(0.2)
    expect(stepDof(0.2, 1)).toBe(0.3)
    expect(stepDof(0.3, -1)).toBe(0.2)
    expect(stepDof(0, -1)).toBe(0)
    expect(stepDof(1, 1)).toBe(1)
    let up = 0
    for (let i = 0; i < 10; i++) up = stepDof(up, 1)
    expect(up).toBe(1)
    let down = 1
    for (let i = 0; i < 12; i++) down = stepDof(down, -1)
    expect(down).toBe(0)
    expect(stepDof(stepDof(0.5, 1), -1)).toBe(0.5)
    expect(stepDof(Number.NaN, 1)).toBe(0.1)
  })

  it('formatDof / dofLabel：1 位小数数值 + 关 / 弱 / 中 / 强四档', () => {
    expect(formatDof(0)).toBe('0.0')
    expect(formatDof(0.6)).toBe('0.6')
    expect(formatDof(1)).toBe('1.0')
    expect(formatDof(1.5)).toBe('1.0')
    expect(formatDof(Number.NaN)).toBe('0.0')
    expect(dofLabel(0)).toBe('关')
    expect(dofLabel(0.1)).toBe('弱')
    expect(dofLabel(0.3)).toBe('弱')
    expect(dofLabel(0.4)).toBe('中')
    expect(dofLabel(0.7)).toBe('中')
    expect(dofLabel(0.8)).toBe('强')
    expect(dofLabel(1)).toBe('强')
    expect(dofLabel(Number.NaN)).toBe('关')
  })

  it('dofBokehScale：0 关闭；0.6 + 4.4 × 强度（0.1 → 1.04，0.5 → 2.8，1.0 → 5）且随强度严格递增', () => {
    expect(dofBokehScale(0)).toBe(0)
    expect(dofBokehScale(Number.NaN)).toBe(0)
    expect(dofBokehScale(0.1)).toBe(1.04)
    expect(dofBokehScale(0.5)).toBe(2.8)
    expect(dofBokehScale(1)).toBe(5)
    expect(dofBokehScale(5)).toBe(5)
    const list = [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1].map((d) => dofBokehScale(d))
    for (let i = 1; i < list.length; i++) expect(list[i]).toBeGreaterThan(list[i - 1])
  })

  it('dofFocusRange：10 − 6.5 × 强度（0 → 10 m，0.1 → 9.35 m，0.5 → 6.75 m，1.0 → 3.5 m）且随强度严格递减', () => {
    expect(dofFocusRange(0)).toBe(10)
    expect(dofFocusRange(Number.NaN)).toBe(10)
    expect(dofFocusRange(0.1)).toBe(9.35)
    expect(dofFocusRange(0.5)).toBe(6.75)
    expect(dofFocusRange(1)).toBe(3.5)
    expect(dofFocusRange(5)).toBe(3.5)
    const list = [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1].map((d) => dofFocusRange(d))
    for (let i = 1; i < list.length; i++) expect(list[i]).toBeLessThan(list[i - 1])
  })
})

describe('galleryDofBridge 运行时桥（阶段 AP）', () => {
  it('默认关闭：enabled=false、目标强度 0、焦平面距离为正数（m）', () => {
    expect(getGalleryDofEnabled()).toBe(false)
    expect(galleryDofBridge.dof).toBe(0)
    expect(galleryDofBridge.focusDistance).toBeGreaterThan(0)
  })

  it('setGalleryDofEnabled 只在状态变化时通知订阅者；取消订阅后不再收到', () => {
    const calls: boolean[] = []
    const unsub = subscribeGalleryDof(() => calls.push(getGalleryDofEnabled()))
    setGalleryDofEnabled(true)
    setGalleryDofEnabled(true)
    setGalleryDofEnabled(false)
    expect(calls).toEqual([true, false])
    unsub()
    setGalleryDofEnabled(true)
    expect(calls).toEqual([true, false])
    expect(getGalleryDofEnabled()).toBe(true)
    setGalleryDofEnabled(false)
    expect(getGalleryDofEnabled()).toBe(false)
  })
})

describe('galleryLights 造型灯单灯控制（阶段 AQ）', () => {
  it('元数据：3 盏造型灯顺序 rim / warm / back，原灯位与阶段 AH 硬编码一致，isGalleryShaperId / nextGalleryShaper 循环', () => {
    expect(GALLERY_SHAPER_ORDER).toEqual(['rim', 'warm', 'back'])
    expect(GALLERY_SHAPER_META.rim.base).toEqual([-8, 4.5, -6])
    expect(GALLERY_SHAPER_META.warm.base).toEqual([-6, 3.2, 7])
    expect(GALLERY_SHAPER_META.back.base).toEqual([7, 3, -6])
    expect(GALLERY_SHAPER_META.rim.kind).toBe('directional')
    expect(GALLERY_SHAPER_META.warm.kind).toBe('point')
    expect(GALLERY_SHAPER_META.back.kind).toBe('point')
    for (const id of GALLERY_SHAPER_ORDER) {
      expect(GALLERY_SHAPER_META[id].name.length).toBeGreaterThan(0)
      expect(GALLERY_SHAPER_META[id].en).toBe(id.toUpperCase())
      expect(GALLERY_SHAPER_META[id].hint.length).toBeGreaterThan(0)
    }
    expect(isGalleryShaperId('rim')).toBe(true)
    expect(isGalleryShaperId('warm')).toBe(true)
    expect(isGalleryShaperId('back')).toBe(true)
    expect(isGalleryShaperId('key')).toBe(false)
    expect(isGalleryShaperId('RIM')).toBe(false)
    expect(isGalleryShaperId(null)).toBe(false)
    expect(isGalleryShaperId(undefined)).toBe(false)
    expect(nextGalleryShaper('rim')).toBe('warm')
    expect(nextGalleryShaper('warm')).toBe('back')
    expect(nextGalleryShaper('back')).toBe('rim')
  })

  it('默认参数：每盏 0° 方位 / 0° 仰角 / 100% 距离 / 100% 强度 / 预设原色，defaultGalleryShapers 每次返回新对象且 isDefaultShaperTweak 为真', () => {
    const a = defaultGalleryShapers()
    const b = defaultGalleryShapers()
    expect(a).not.toBe(b)
    expect(a.rim).not.toBe(b.rim)
    for (const id of GALLERY_SHAPER_ORDER) {
      expect(a[id]).toEqual({ az: 0, elev: 0, dist: 100, power: 100, temp: 0 })
      expect(defaultGalleryShaperTweak()).toEqual({
        az: GALLERY_SHAPER_AZ_DEFAULT,
        elev: GALLERY_SHAPER_ELEV_DEFAULT,
        dist: GALLERY_SHAPER_DIST_DEFAULT,
        power: GALLERY_SHAPER_POWER_DEFAULT,
        temp: GALLERY_SHAPER_TEMP_DEFAULT,
      })
      expect(isDefaultShaperTweak(a[id])).toBe(true)
    }
    expect(isDefaultShaperTweak({ az: 15, elev: 0, dist: 100, power: 100, temp: 0 })).toBe(false)
    expect(isDefaultShaperTweak({ az: 0, elev: 15, dist: 100, power: 100, temp: 0 })).toBe(false)
    expect(isDefaultShaperTweak({ az: 0, elev: -15, dist: 100, power: 100, temp: 0 })).toBe(false)
    expect(isDefaultShaperTweak({ az: 0, elev: 0, dist: 110, power: 100, temp: 0 })).toBe(false)
    expect(isDefaultShaperTweak({ az: 0, elev: 0, dist: 90, power: 100, temp: 0 })).toBe(false)
    expect(isDefaultShaperTweak({ az: 0, elev: 0, dist: 100, power: 90, temp: 0 })).toBe(false)
    expect(isDefaultShaperTweak({ az: 0, elev: 0, dist: 100, power: 100, temp: 6500 })).toBe(false)
  })

  it('stepShaperAz：±15° 步进、归一到 (-180, 180]（+13 步 = −165°，−2 步 = +165°）', () => {
    expect(GALLERY_SHAPER_AZ_STEP).toBe(15)
    expect(stepShaperAz(0, 1)).toBe(15)
    expect(stepShaperAz(0, -1)).toBe(-15)
    expect(stepShaperAz(165, 1)).toBe(180)
    expect(stepShaperAz(180, 1)).toBe(-165)
    expect(stepShaperAz(-165, -1)).toBe(180)
    let a = 0
    for (let i = 0; i < 13; i++) a = stepShaperAz(a, 1)
    expect(a).toBe(-165)
    expect(stepShaperAz(stepShaperAz(a, -1), -1)).toBe(165)
    expect(stepShaperAz(Number.NaN, 1)).toBe(15)
  })

  it('强度倍率：normalize 钳制 [0, 200]% 并按 10% 取整，NaN 回退 100；step ±10 边界钳制；format 带 %', () => {
    expect([GALLERY_SHAPER_POWER_MIN, GALLERY_SHAPER_POWER_MAX, GALLERY_SHAPER_POWER_STEP]).toEqual([0, 200, 10])
    expect(normalizeShaperPower(120)).toBe(120)
    expect(normalizeShaperPower(124)).toBe(120)
    expect(normalizeShaperPower(125)).toBe(130)
    expect(normalizeShaperPower(-30)).toBe(0)
    expect(normalizeShaperPower(260)).toBe(200)
    expect(normalizeShaperPower(Number.NaN)).toBe(100)
    expect(normalizeShaperPower(Number.POSITIVE_INFINITY)).toBe(100)
    expect(stepShaperPower(100, 1)).toBe(110)
    expect(stepShaperPower(100, -1)).toBe(90)
    expect(stepShaperPower(0, -1)).toBe(0)
    expect(stepShaperPower(200, 1)).toBe(200)
    expect(stepShaperPower(Number.NaN, 1)).toBe(110)
    expect(formatShaperPower(100)).toBe('100%')
    expect(formatShaperPower(0)).toBe('0%')
    expect(formatShaperPower(250)).toBe('200%')
    expect(formatShaperPower(Number.NaN)).toBe('100%')
  })

  it('色温：normalize 0/NaN/负数 → 0（预设原色），否则钳制 [2500, 10000] 按 500 取整；step 0→+6500 / 0→−3000，边界钳制', () => {
    expect([GALLERY_SHAPER_TEMP_MIN, GALLERY_SHAPER_TEMP_MAX, GALLERY_SHAPER_TEMP_STEP]).toEqual([2500, 10000, 500])
    expect([GALLERY_SHAPER_TEMP_FIRST_UP, GALLERY_SHAPER_TEMP_FIRST_DOWN]).toEqual([6500, 3000])
    expect(normalizeShaperTemp(0)).toBe(0)
    expect(normalizeShaperTemp(-100)).toBe(0)
    expect(normalizeShaperTemp(Number.NaN)).toBe(0)
    expect(normalizeShaperTemp(100)).toBe(2500)
    expect(normalizeShaperTemp(2600)).toBe(2500)
    expect(normalizeShaperTemp(2700)).toBe(2500)
    expect(normalizeShaperTemp(2800)).toBe(3000)
    expect(normalizeShaperTemp(6500)).toBe(6500)
    expect(normalizeShaperTemp(12000)).toBe(10000)
    expect(normalizeShaperTemp(9800)).toBe(10000)
    expect(stepShaperTemp(0, 1)).toBe(6500)
    expect(stepShaperTemp(0, -1)).toBe(3000)
    expect(stepShaperTemp(0, 0)).toBe(0)
    expect(stepShaperTemp(6500, -1)).toBe(6000)
    expect(stepShaperTemp(6500, 1)).toBe(7000)
    expect(stepShaperTemp(3000, -1)).toBe(2500)
    expect(stepShaperTemp(2500, -1)).toBe(2500)
    expect(stepShaperTemp(10000, 1)).toBe(10000)
    expect(stepShaperTemp(Number.NaN, 1)).toBe(6500)
    expect(formatShaperTemp(0)).toBe('预设')
    expect(formatShaperTemp(-50)).toBe('预设')
    expect(formatShaperTemp(6500)).toBe('6500K')
    expect(formatShaperTemp(10000)).toBe('10000K')
    expect(formatShaperTemp(99999)).toBe('10000K')
  })

  it('kelvinToRgb / kelvinToHex：锚点色（2500→#ff9f46，3000→#ffb16e，4000→#ffcea6，5000→#ffe4ce，6500→#fffefa，7000→#f3f2ff，8500→#d7e2ff，10000→#cadaff）', () => {
    expect(kelvinToHex(2500)).toBe('#ff9f46')
    expect(kelvinToHex(3000)).toBe('#ffb16e')
    expect(kelvinToHex(4000)).toBe('#ffcea6')
    expect(kelvinToHex(5000)).toBe('#ffe4ce')
    expect(kelvinToHex(6500)).toBe('#fffefa')
    expect(kelvinToHex(7000)).toBe('#f3f2ff')
    expect(kelvinToHex(8500)).toBe('#d7e2ff')
    expect(kelvinToHex(10000)).toBe('#cadaff')
    expect(kelvinToRgb(2500)).toEqual([255, 159, 70])
    expect(kelvinToRgb(10000)).toEqual([202, 218, 255])
    for (const k of [2500, 3000, 6500, 10000]) {
      const hex = kelvinToHex(k)
      expect(hex).toMatch(/^#[0-9a-f]{6}$/)
      const [r, g, b] = kelvinToRgb(k)
      expect(hex).toBe('#' + [r, g, b].map((v) => v.toString(16).padStart(2, '0')).join(''))
    }
    // 越高 K 越蓝：蓝通道随色温单调不减（2500→10000），6500 以上红通道回落
    const bList = [2500, 3000, 4000, 5000, 6500, 7000, 8500, 10000].map((k) => kelvinToRgb(k)[2])
    for (let i = 1; i < bList.length; i++) expect(bList[i]).toBeGreaterThanOrEqual(bList[i - 1])
    expect(kelvinToRgb(10000)[0]).toBeLessThan(kelvinToRgb(6500)[0])
    // 非有限数回退 6500K；越界钳制到 [1000, 40000]（不抛错、不产生 NaN）
    expect(kelvinToHex(Number.NaN)).toBe(kelvinToHex(6500))
    for (const k of [0, -500, 1e9]) {
      const rgb = kelvinToRgb(k)
      for (const c of rgb) {
        expect(Number.isInteger(c)).toBe(true)
        expect(c).toBeGreaterThanOrEqual(0)
        expect(c).toBeLessThanOrEqual(255)
      }
    }
  })

  it('shaperEffectiveColor：temp = 0 时逐预设逐灯等于 GALLERY_LIGHTS 原色；temp > 0 时用色温换算色（越界先归一）', () => {
    for (const presetId of GALLERY_LIGHT_ORDER) {
      for (const shaper of GALLERY_SHAPER_ORDER) {
        expect(shaperEffectiveColor(presetId, shaper, 0)).toBe(GALLERY_LIGHTS[presetId][shaper].color)
        expect(shaperEffectiveColor(presetId, shaper, -200)).toBe(GALLERY_LIGHTS[presetId][shaper].color)
        expect(shaperEffectiveColor(presetId, shaper, Number.NaN)).toBe(GALLERY_LIGHTS[presetId][shaper].color)
        expect(shaperEffectiveColor(presetId, shaper, 6500)).toBe('#fffefa')
      }
    }
    expect(shaperEffectiveColor('studio', 'rim', 2500)).toBe('#ff9f46')
    expect(shaperEffectiveColor('noir', 'back', 99999)).toBe('#cadaff')
  })

  it('shaperEffectiveIntensity：预设强度 × 倍率 / 100（100% 回归原值，0% 熄灭，200% 翻倍，保留 3 位小数）', () => {
    for (const presetId of GALLERY_LIGHT_ORDER) {
      for (const shaper of GALLERY_SHAPER_ORDER) {
        const base = GALLERY_LIGHTS[presetId][shaper].intensity
        expect(shaperEffectiveIntensity(presetId, shaper, 100)).toBe(base)
        expect(shaperEffectiveIntensity(presetId, shaper, 0)).toBe(0)
        expect(shaperEffectiveIntensity(presetId, shaper, 200)).toBe(Math.round(base * 2 * 1000) / 1000)
        expect(shaperEffectiveIntensity(presetId, shaper, 50)).toBe(Math.round(base * 0.5 * 1000) / 1000)
        expect(shaperEffectiveIntensity(presetId, shaper, Number.NaN)).toBe(base)
      }
    }
    expect(shaperEffectiveIntensity('studio', 'rim', 110)).toBe(1.265)
    expect(shaperEffectiveIntensity('studio', 'back', 150)).toBe(13.5)
    expect(shaperEffectiveIntensity('golden', 'warm', 200)).toBe(32)
    expect(shaperEffectiveIntensity('noir', 'back', 250)).toBe(32)
  })

  it('rotateLightAzPosition / shaperLightPosition：0° 原样，90° / 180° / −90° 与 R_y 解析值一致', () => {
    expect(rotateLightAzPosition([1, 2, 3], 0)).toEqual([1, 2, 3])
    const r90 = rotateLightAzPosition([1, 2, 3], 90)
    expect(r90[0]).toBeCloseTo(3, 10)
    expect(r90[1]).toBe(2)
    expect(r90[2]).toBeCloseTo(-1, 10)
    const r180 = rotateLightAzPosition([1, 2, 3], 180)
    expect(r180[0]).toBeCloseTo(-1, 10)
    expect(r180[1]).toBe(2)
    expect(r180[2]).toBeCloseTo(-3, 10)
    const rm90 = rotateLightAzPosition([1, 2, 3], -90)
    expect(rm90[0]).toBeCloseTo(-3, 10)
    expect(rm90[2]).toBeCloseTo(1, 10)
    for (const shaper of GALLERY_SHAPER_ORDER) {
      const base = GALLERY_SHAPER_META[shaper].base
      const p0 = shaperLightPosition(shaper, 0)
      expect(p0[0]).toBeCloseTo(base[0], 10)
      expect(p0[1]).toBe(base[1])
      expect(p0[2]).toBeCloseTo(base[2], 10)
      // 旋转 360° 回到原位
      const p360 = shaperLightPosition(shaper, 360)
      expect(p360[0]).toBeCloseTo(base[0], 8)
      expect(p360[2]).toBeCloseTo(base[2], 8)
    }
    // rim [-8, 4.5, -6] 绕 Y +90° → [-6, 4.5, 8]；back [7, 3, -6] 绕 Y −90° → [6, 3, 7]
    const rim90 = shaperLightPosition('rim', 90)
    expect(rim90[0]).toBeCloseTo(-6, 10)
    expect(rim90[1]).toBe(4.5)
    expect(rim90[2]).toBeCloseTo(8, 10)
    const backM90 = shaperLightPosition('back', -90)
    expect(backM90[0]).toBeCloseTo(6, 10)
    expect(backM90[1]).toBe(3)
    expect(backM90[2]).toBeCloseTo(7, 10)
  })

  it('patchGalleryShaper：只替换选中那盏（其余两盏引用不变）、入参归一化、支持连续链式修改（含阶段 AR 仰角 / AS 距离）', () => {
    const base = defaultGalleryShapers()
    const p1 = patchGalleryShaper(base, 'warm', { az: 30, power: 120, temp: 6500 })
    expect(p1.warm).toEqual({ az: 30, elev: 0, dist: 100, power: 120, temp: 6500 })
    expect(p1.rim).toBe(base.rim)
    expect(p1.back).toBe(base.back)
    expect(base.warm).toEqual({ az: 0, elev: 0, dist: 100, power: 100, temp: 0 })
    const p2 = patchGalleryShaper(p1, 'warm', { az: 210, elev: 15 })
    expect(p2.warm).toEqual({ az: -150, elev: 15, dist: 100, power: 120, temp: 6500 })
    expect(p2.warm).not.toBe(p1.warm)
    const p3 = patchGalleryShaper(base, 'back', { power: 999, temp: -5, elev: 999 })
    expect(p3.back).toEqual({ az: 0, elev: 50, dist: 100, power: 200, temp: 0 })
    expect(p3.rim).toBe(base.rim)
    expect(p3.warm).toBe(base.warm)
    const p4 = patchGalleryShaper(base, 'rim', {})
    expect(p4.rim).toEqual(base.rim)
    expect(p4.rim).not.toBe(base.rim)
    const p5 = patchGalleryShaper(base, 'rim', { elev: -99 })
    expect(p5.rim.elev).toBe(-15)
    expect(patchGalleryShaper(p5, 'rim', { elev: Number.NaN }).rim.elev).toBe(0)
    expect(isDefaultShaperTweak(p5.rim)).toBe(false)
    expect(isDefaultShaperTweak(defaultGalleryShaperTweak())).toBe(true)
    // 阶段 AS：dist 归一化（999 → 150、-999 → 50、非 10 倍数取整、NaN → 100）
    const p6 = patchGalleryShaper(base, 'warm', { dist: 999 })
    expect(p6.warm).toEqual({ az: 0, elev: 0, dist: 150, power: 100, temp: 0 })
    expect(p6.rim).toBe(base.rim)
    expect(patchGalleryShaper(base, 'warm', { dist: -999 }).warm.dist).toBe(50)
    expect(patchGalleryShaper(base, 'warm', { dist: 124 }).warm.dist).toBe(120)
    expect(patchGalleryShaper(base, 'warm', { dist: Number.NaN }).warm.dist).toBe(100)
    expect(isDefaultShaperTweak(p6.warm)).toBe(false)
  })

  it('formatShaperSummary：水印摘要（预设原色写预设 hex；启用色温写 <K>K；含 EN 名 / 方位 / 倍率；阶段 AR 仰角非 0 末尾 E±°；阶段 AS 距离非 100% 末尾 D% ）', () => {
    expect(formatShaperSummary('studio', 'rim', { az: 0, elev: 0, dist: 100, power: 100, temp: 0 })).toBe('RIM 0° 100% #35e0ff')
    expect(formatShaperSummary('golden', 'warm', { az: -30, elev: 0, dist: 100, power: 120, temp: 6500 })).toBe('WARM -30° 120% 6500K')
    expect(formatShaperSummary('noir', 'back', { az: 90, elev: 0, dist: 100, power: 50, temp: 0 })).toBe('BACK +90° 50% #1a5cff')
    expect(formatShaperSummary('lunar', 'back', { az: 0, elev: 0, dist: 100, power: 200, temp: 99999 })).toBe('BACK 0° 200% 10000K')
    expect(formatShaperSummary('studio', 'warm', { az: 195, elev: 0, dist: 100, power: -10, temp: -1 })).toBe('WARM -165° 0% #ffd9a0')
    // 阶段 AR：仰角偏移非 0 才追加 ` E+15°` / ` E-10°`；越界先钳制到 [−15, +50]
    expect(formatShaperSummary('studio', 'rim', { az: 30, elev: 15, dist: 100, power: 120, temp: 0 })).toBe('RIM +30° 120% #35e0ff E+15°')
    expect(formatShaperSummary('noir', 'warm', { az: -45, elev: -10, dist: 100, power: 100, temp: 6500 })).toBe('WARM -45° 100% 6500K E-10°')
    expect(formatShaperSummary('studio', 'back', { az: 0, elev: 99, dist: 100, power: 100, temp: 0 })).toBe('BACK 0° 100% #2f8fff E+50°')
    // 阶段 AS：距离倍率非 100% 才追加 ` D110%`（在 E±° 之后）；越界先钳制到 [50, 150]
    expect(formatShaperSummary('studio', 'warm', { az: 0, elev: 0, dist: 120, power: 100, temp: 0 })).toBe('WARM 0° 100% #ffd9a0 D120%')
    expect(formatShaperSummary('noir', 'warm', { az: -45, elev: 15, dist: 60, power: 120, temp: 6500 })).toBe('WARM -45° 120% 6500K E+15° D60%')
    expect(formatShaperSummary('studio', 'back', { az: 0, elev: 0, dist: 999, power: 100, temp: 0 })).toBe('BACK 0° 100% #2f8fff D150%')
    expect(formatShaperSummary('studio', 'rim', { az: 0, elev: 0, dist: 10, power: 100, temp: 0 })).toBe('RIM 0° 100% #35e0ff D50%')
  })
})

describe('galleryLights 造型灯仰角偏移（阶段 AR）', () => {
  it('常量：默认 0°，偏移范围 −15…+50（步长 5°），实际仰角钳制 5–80°', () => {
    expect(GALLERY_SHAPER_ELEV_DEFAULT).toBe(0)
    expect([GALLERY_SHAPER_ELEV_MIN, GALLERY_SHAPER_ELEV_MAX, GALLERY_SHAPER_ELEV_STEP]).toEqual([-15, 50, 5])
    expect([GALLERY_SHAPER_ABS_ELEV_MIN, GALLERY_SHAPER_ABS_ELEV_MAX]).toEqual([5, 80])
  })

  it('normalizeShaperElev：钳制 [−15, +50] 保留 1 位小数；NaN / ±Infinity 回退 0', () => {
    expect(normalizeShaperElev(0)).toBe(0)
    expect(normalizeShaperElev(15)).toBe(15)
    expect(normalizeShaperElev(-15)).toBe(-15)
    expect(normalizeShaperElev(-99)).toBe(-15)
    expect(normalizeShaperElev(999)).toBe(50)
    expect(normalizeShaperElev(12.34)).toBe(12.3)
    expect(normalizeShaperElev(-12.36)).toBe(-12.4)
    expect(normalizeShaperElev(Number.NaN)).toBe(0)
    expect(normalizeShaperElev(Number.POSITIVE_INFINITY)).toBe(0)
    expect(normalizeShaperElev(Number.NEGATIVE_INFINITY)).toBe(0)
  })

  it('stepShaperElev：±5° 步进，在 −15 / +50 处钳制；NaN 起点按 0 处理', () => {
    expect(stepShaperElev(0, 1)).toBe(5)
    expect(stepShaperElev(0, -1)).toBe(-5)
    expect(stepShaperElev(45, 1)).toBe(50)
    expect(stepShaperElev(50, 1)).toBe(50)
    expect(stepShaperElev(-10, -1)).toBe(-15)
    expect(stepShaperElev(-15, -1)).toBe(-15)
    expect(stepShaperElev(Number.NaN, 1)).toBe(5)
    expect(stepShaperElev(Number.NaN, -1)).toBe(-5)
    expect(stepShaperElev(100, -1)).toBe(45)
  })

  it('formatShaperElev：带符号显示 0° / +15° / -15°，小数保留 1 位', () => {
    expect(formatShaperElev(0)).toBe('0°')
    expect(formatShaperElev(15)).toBe('+15°')
    expect(formatShaperElev(-15)).toBe('-15°')
    expect(formatShaperElev(50)).toBe('+50°')
    expect(formatShaperElev(-99)).toBe('-15°')
    expect(formatShaperElev(99)).toBe('+50°')
    expect(formatShaperElev(12.5)).toBe('+12.5°')
    expect(formatShaperElev(Number.NaN)).toBe('0°')
  })

  it('shaperBaseElevation：三盏灯原灯位仰角（rim ≈ 24.23° / warm ≈ 19.14° / back ≈ 18.02°）', () => {
    expect(shaperBaseElevation('rim')).toBeCloseTo(24.2277, 3)
    expect(shaperBaseElevation('warm')).toBeCloseTo(19.1413, 3)
    expect(shaperBaseElevation('back')).toBeCloseTo(18.0247, 3)
  })

  it('shaperAbsoluteElevation：原仰角 + 偏移，钳制 [5, 80]；偏移先归一到 [−15, +50]', () => {
    expect(shaperAbsoluteElevation('rim', 0)).toBe(24.2)
    expect(shaperAbsoluteElevation('rim', 30)).toBe(54.2)
    expect(shaperAbsoluteElevation('rim', 50)).toBe(74.2)
    expect(shaperAbsoluteElevation('rim', 99)).toBe(74.2)
    expect(shaperAbsoluteElevation('rim', -15)).toBe(9.2)
    expect(shaperAbsoluteElevation('rim', -99)).toBe(9.2)
    // warm 19.14 − 15 = 4.14 → 地板 5°；back 18.02 − 15 = 3.02 → 地板 5°
    expect(shaperAbsoluteElevation('warm', -15)).toBe(5)
    expect(shaperAbsoluteElevation('warm', -10)).toBe(9.1)
    expect(shaperAbsoluteElevation('back', -15)).toBe(5)
    expect(shaperAbsoluteElevation('warm', 50)).toBe(69.1)
    expect(shaperAbsoluteElevation('back', 50)).toBe(68)
    for (const id of GALLERY_SHAPER_ORDER) {
      for (const e of [-99, -15, -10, 0, 15, 50, 99]) {
        const a = shaperAbsoluteElevation(id, e)
        expect(a).toBeGreaterThanOrEqual(5)
        expect(a).toBeLessThanOrEqual(80)
      }
    }
  })

  it('shaperLightPosition（阶段 AR 仰角）：+15° / +50° / −15° 解析值（绕 Y 0° 时 x:z 比例不变、y 抬升 / 压低）', () => {
    // rim [-8,4.5,-6]，R = 10.9659，θ₀ = 24.2277°
    const rimP15 = shaperLightPosition('rim', 0, 15)
    expect(rimP15[0]).toBeCloseTo(-6.798, 3)
    expect(rimP15[1]).toBeCloseTo(6.931, 3)
    expect(rimP15[2]).toBeCloseTo(-5.099, 3)
    const rimP50 = shaperLightPosition('rim', 0, 50)
    expect(rimP50[0]).toBeCloseTo(-2.389, 3)
    expect(rimP50[1]).toBeCloseTo(10.552, 3)
    expect(rimP50[2]).toBeCloseTo(-1.791, 3)
    const rimM15 = shaperLightPosition('rim', 0, -15)
    expect(rimM15[0]).toBeCloseTo(-8.66, 3)
    expect(rimM15[1]).toBeCloseTo(1.753, 3)
    expect(rimM15[2]).toBeCloseTo(-6.495, 3)
    // warm [-6,3.2,7]：+15 → [-5.259, 5.471, 6.136]；−15 地板钳制 → [-6.327, 0.851, 7.381]
    const warmP15 = shaperLightPosition('warm', 0, 15)
    expect(warmP15[0]).toBeCloseTo(-5.259, 3)
    expect(warmP15[1]).toBeCloseTo(5.471, 3)
    expect(warmP15[2]).toBeCloseTo(6.136, 3)
    const warmM15 = shaperLightPosition('warm', 0, -15)
    expect(warmM15[0]).toBeCloseTo(-6.327, 3)
    expect(warmM15[1]).toBeCloseTo(0.851, 3)
    expect(warmM15[2]).toBeCloseTo(7.381, 3)
    // back [7,3,-6]：+50 → [2.758, 8.989, -2.364]；−15 地板钳制 → [7.333, 0.845, -6.286]
    const backP50 = shaperLightPosition('back', 0, 50)
    expect(backP50[0]).toBeCloseTo(2.758, 3)
    expect(backP50[1]).toBeCloseTo(8.989, 3)
    expect(backP50[2]).toBeCloseTo(-2.364, 3)
    const backM15 = shaperLightPosition('back', 0, -15)
    expect(backM15[0]).toBeCloseTo(7.333, 3)
    expect(backM15[1]).toBeCloseTo(0.845, 3)
    expect(backM15[2]).toBeCloseTo(-6.286, 3)
    // 默认第 3 参 = 0（阶段 AQ 两参调用保持原灯位逐位一致）
    expect(shaperLightPosition('rim', 0, 0)).toEqual(shaperLightPosition('rim', 0))
    expect(shaperLightPosition('back', 90, 0)).toEqual(shaperLightPosition('back', 90))
  })

  it('shaperLightPosition（阶段 AR）：等半径球面——灯到中心距离恒定、y 随仰角单调递增、xz 方位比例不变', () => {
    for (const id of GALLERY_SHAPER_ORDER) {
      const base = GALLERY_SHAPER_META[id].base
      const r0 = Math.hypot(base[0], base[1], base[2])
      const h0 = Math.hypot(base[0], base[2])
      const ys: number[] = []
      for (const e of [-15, -10, -5, 0, 5, 15, 30, 50]) {
        const p = shaperLightPosition(id, 0, e)
        expect(Math.hypot(p[0], p[1], p[2])).toBeCloseTo(r0, 2)
        const h = Math.hypot(p[0], p[2])
        if (h > 1e-6) {
          // 水平方向角不变（抬升只改竖直角，不改水平方位）
          expect(p[0] / h).toBeCloseTo(base[0] / h0, 6)
          expect(p[2] / h).toBeCloseTo(base[2] / h0, 6)
        }
        ys.push(p[1])
      }
      for (let i = 1; i < ys.length; i++) expect(ys[i]).toBeGreaterThanOrEqual(ys[i - 1] - 1e-9)
      expect(ys[0]).toBeLessThan(base[1])
      expect(ys[ys.length - 1]).toBeGreaterThan(base[1])
    }
  })

  it('shaperLightPosition（阶段 AR）：仰角与方位正交合成（先球面抬升、再绕 Y 转 az）', () => {
    const rimAz30El15 = shaperLightPosition('rim', 30, 15)
    expect(rimAz30El15[0]).toBeCloseTo(-8.437, 3)
    expect(rimAz30El15[1]).toBeCloseTo(6.931, 3)
    expect(rimAz30El15[2]).toBeCloseTo(-1.016, 3)
    // 与「先抬升再旋转」逐位一致
    const rot = rotateLightAzPosition(shaperLightPosition('rim', 0, 15), 30)
    expect(rimAz30El15[0]).toBeCloseTo(rot[0], 10)
    expect(rimAz30El15[1]).toBeCloseTo(rot[1], 10)
    expect(rimAz30El15[2]).toBeCloseTo(rot[2], 10)
    const warmAzM45El20 = shaperLightPosition('warm', -45, 20)
    expect(warmAzM45El20[0]).toBeCloseTo(-7.551, 3)
    expect(warmAzM45El20[1]).toBeCloseTo(6.155, 3)
    expect(warmAzM45El20[2]).toBeCloseTo(0.581, 3)
    const backAz90ElM15 = shaperLightPosition('back', 90, -15)
    expect(backAz90ElM15[0]).toBeCloseTo(-6.286, 3)
    expect(backAz90ElM15[1]).toBeCloseTo(0.845, 3)
    expect(backAz90ElM15[2]).toBeCloseTo(-7.333, 3)
  })
})

describe('galleryLights 造型灯灯位距离倍率（阶段 AS）', () => {
  it('常量：默认 100%，范围 50–150（步长 10%）', () => {
    expect(GALLERY_SHAPER_DIST_DEFAULT).toBe(100)
    expect([GALLERY_SHAPER_DIST_MIN, GALLERY_SHAPER_DIST_MAX, GALLERY_SHAPER_DIST_STEP]).toEqual([50, 150, 10])
  })

  it('normalizeShaperDist：钳制 [50, 150] 按 10 取整；NaN / ±Infinity 回退 100', () => {
    expect(normalizeShaperDist(100)).toBe(100)
    expect(normalizeShaperDist(120)).toBe(120)
    expect(normalizeShaperDist(124)).toBe(120)
    expect(normalizeShaperDist(125)).toBe(130)
    expect(normalizeShaperDist(96)).toBe(100)
    expect(normalizeShaperDist(10)).toBe(50)
    expect(normalizeShaperDist(-999)).toBe(50)
    expect(normalizeShaperDist(999)).toBe(150)
    expect(normalizeShaperDist(Number.NaN)).toBe(100)
    expect(normalizeShaperDist(Number.POSITIVE_INFINITY)).toBe(100)
    expect(normalizeShaperDist(Number.NEGATIVE_INFINITY)).toBe(100)
  })

  it('stepShaperDist：±10% 步进，在 50 / 150 处钳制；NaN 起点按 100 处理', () => {
    expect(stepShaperDist(100, 1)).toBe(110)
    expect(stepShaperDist(100, -1)).toBe(90)
    expect(stepShaperDist(140, 1)).toBe(150)
    expect(stepShaperDist(150, 1)).toBe(150)
    expect(stepShaperDist(60, -1)).toBe(50)
    expect(stepShaperDist(50, -1)).toBe(50)
    expect(stepShaperDist(Number.NaN, 1)).toBe(110)
    expect(stepShaperDist(Number.NaN, -1)).toBe(90)
    expect(stepShaperDist(999, -1)).toBe(140)
  })

  it('formatShaperDist：带 % 显示 100% / 50% / 150%，越界先归一', () => {
    expect(formatShaperDist(100)).toBe('100%')
    expect(formatShaperDist(50)).toBe('50%')
    expect(formatShaperDist(150)).toBe('150%')
    expect(formatShaperDist(999)).toBe('150%')
    expect(formatShaperDist(-1)).toBe('50%')
    expect(formatShaperDist(Number.NaN)).toBe('100%')
  })

  it('shaperRadius：原灯位半径 × 倍率（rim 10.966 / warm 9.759 / back 9.695；50% 与 150%）', () => {
    expect(shaperRadius('rim')).toBeCloseTo(10.966, 3)
    expect(shaperRadius('warm')).toBeCloseTo(9.759, 3)
    expect(shaperRadius('back')).toBeCloseTo(9.695, 3)
    expect(shaperRadius('rim', 50)).toBeCloseTo(5.483, 3)
    expect(shaperRadius('rim', 150)).toBeCloseTo(16.449, 3)
    expect(shaperRadius('warm', 50)).toBeCloseTo(4.88, 3)
    expect(shaperRadius('warm', 150)).toBeCloseTo(14.639, 3)
    expect(shaperRadius('back', 50)).toBeCloseTo(4.848, 3)
    expect(shaperRadius('back', 150)).toBeCloseTo(14.543, 3)
    // 越界 / 非法值先归一
    expect(shaperRadius('rim', 999)).toBeCloseTo(16.449, 3)
    expect(shaperRadius('rim', Number.NaN)).toBeCloseTo(10.966, 3)
  })

  it('shaperLightPosition（阶段 AS 距离，elev = 0）：50% / 150% 是原灯位的严格等比缩放（rim / warm / back 解析值）', () => {
    const rim50 = shaperLightPosition('rim', 0, 0, 50)
    expect(rim50[0]).toBeCloseTo(-4, 6)
    expect(rim50[1]).toBeCloseTo(2.25, 6)
    expect(rim50[2]).toBeCloseTo(-3, 6)
    const rim150 = shaperLightPosition('rim', 0, 0, 150)
    expect(rim150[0]).toBeCloseTo(-12, 6)
    expect(rim150[1]).toBeCloseTo(6.75, 6)
    expect(rim150[2]).toBeCloseTo(-9, 6)
    const warm50 = shaperLightPosition('warm', 0, 0, 50)
    expect(warm50[0]).toBeCloseTo(-3, 6)
    expect(warm50[1]).toBeCloseTo(1.6, 9)
    expect(warm50[2]).toBeCloseTo(3.5, 6)
    const warm150 = shaperLightPosition('warm', 0, 0, 150)
    expect(warm150[0]).toBeCloseTo(-9, 6)
    expect(warm150[1]).toBeCloseTo(4.8, 9)
    expect(warm150[2]).toBeCloseTo(10.5, 6)
    const back50 = shaperLightPosition('back', 0, 0, 50)
    expect(back50[0]).toBeCloseTo(3.5, 6)
    expect(back50[1]).toBeCloseTo(1.5, 9)
    expect(back50[2]).toBeCloseTo(-3, 6)
    const back150 = shaperLightPosition('back', 0, 0, 150)
    expect(back150[0]).toBeCloseTo(10.5, 6)
    expect(back150[1]).toBeCloseTo(4.5, 9)
    expect(back150[2]).toBeCloseTo(-9, 6)
    // 第 4 参默认 100：三参 / 两参 / 显式 100 全部相等（阶段 AQ / AR 调用逐位不变）
    expect(shaperLightPosition('rim', 0, 15, 100)).toEqual(shaperLightPosition('rim', 0, 15))
    expect(shaperLightPosition('back', 90, 0, 100)).toEqual(shaperLightPosition('back', 90))
    expect(shaperLightPosition('warm', 30, -15, 100)).toEqual(shaperLightPosition('warm', 30, -15))
    // 越界 / 非数归一：999 → 150、-999 → 50、NaN → 100（= 原灯位）
    expect(shaperLightPosition('rim', 0, 0, 999)).toEqual(shaperLightPosition('rim', 0, 0, 150))
    expect(shaperLightPosition('rim', 0, 0, -999)).toEqual(shaperLightPosition('rim', 0, 0, 50))
    expect(shaperLightPosition('rim', 0, 0, Number.NaN)).toEqual(shaperLightPosition('rim', 0, 0))
  })

  it('shaperLightPosition（阶段 AS）：距离 × 仰角 × 方位三参合成解析值（θ 不随距离变化，方向不变、只改远近）', () => {
    const rimD150E15 = shaperLightPosition('rim', 0, 15, 150)
    expect(rimD150E15[0]).toBeCloseTo(-10.198, 3)
    expect(rimD150E15[1]).toBeCloseTo(10.396, 3)
    expect(rimD150E15[2]).toBeCloseTo(-7.648, 3)
    const rimAz30E15D150 = shaperLightPosition('rim', 30, 15, 150)
    expect(rimAz30E15D150[0]).toBeCloseTo(-12.655, 3)
    expect(rimAz30E15D150[1]).toBeCloseTo(10.396, 3)
    expect(rimAz30E15D150[2]).toBeCloseTo(-1.525, 3)
    // warm 仰角 −15 被地板钳到 5°：50% → 半径 4.880 → [-3.163, 0.425, 3.691]
    const warmD50Em15 = shaperLightPosition('warm', 0, -15, 50)
    expect(warmD50Em15[0]).toBeCloseTo(-3.163, 3)
    expect(warmD50Em15[1]).toBeCloseTo(0.425, 3)
    expect(warmD50Em15[2]).toBeCloseTo(3.691, 3)
    // back az 45° & elev +50° & dist 150% → [0.418, 13.484, -5.432]
    const backAz45E50D150 = shaperLightPosition('back', 45, 50, 150)
    expect(backAz45E50D150[0]).toBeCloseTo(0.418, 3)
    expect(backAz45E50D150[1]).toBeCloseTo(13.484, 3)
    expect(backAz45E50D150[2]).toBeCloseTo(-5.432, 3)
    // warm az −15° & elev +15° & dist 60% → [-4.001, 3.283, 2.739]
    const warmAzm15E15D60 = shaperLightPosition('warm', -15, 15, 60)
    expect(warmAzm15E15D60[0]).toBeCloseTo(-4.001, 3)
    expect(warmAzm15E15D60[1]).toBeCloseTo(3.283, 3)
    expect(warmAzm15E15D60[2]).toBeCloseTo(2.739, 3)
    // dist = 100 时与阶段 AR 解析值逐位一致（rim +15° → [-6.798, 6.931, -5.099]）
    const rimE15D100 = shaperLightPosition('rim', 0, 15, 100)
    expect(rimE15D100[0]).toBeCloseTo(-6.798, 3)
    expect(rimE15D100[1]).toBeCloseTo(6.931, 3)
    expect(rimE15D100[2]).toBeCloseTo(-5.099, 3)
  })

  it('shaperLightPosition（阶段 AS）：不变量——|p| = R₀ × dist/100，方向（单位向量）不随距离变化；elev = 0 时严格等比', () => {
    for (const id of GALLERY_SHAPER_ORDER) {
      const base = GALLERY_SHAPER_META[id].base
      const r0 = Math.hypot(base[0], base[1], base[2])
      for (const e of [0, 15, -15, 50]) {
        const ref = shaperLightPosition(id, 0, e, 100)
        const refLen = Math.hypot(ref[0], ref[1], ref[2])
        for (const d of [50, 80, 110, 150]) {
          const p = shaperLightPosition(id, 0, e, d)
          const len = Math.hypot(p[0], p[1], p[2])
          expect(len).toBeCloseTo(r0 * (d / 100), 2)
          // 单位方向向量与 100% 时一致
          expect(p[0] / len).toBeCloseTo(ref[0] / refLen, 6)
          expect(p[1] / len).toBeCloseTo(ref[1] / refLen, 6)
          expect(p[2] / len).toBeCloseTo(ref[2] / refLen, 6)
          if (e === 0) {
            // elev = 0：每个分量都严格等于 base × d / 100
            const k = d / 100
            expect(p[0]).toBeCloseTo(base[0] * k, 9)
            expect(p[1]).toBeCloseTo(base[1] * k, 9)
            expect(p[2]).toBeCloseTo(base[2] * k, 9)
          }
        }
      }
    }
  })
})

describe('galleryLights 全局白平衡（阶段 AT）', () => {
  it('常量：默认 6500K（中性），范围 2500–10000，步长 500', () => {
    expect(GALLERY_WB_DEFAULT).toBe(6500)
    expect([GALLERY_WB_MIN, GALLERY_WB_MAX, GALLERY_WB_STEP]).toEqual([2500, 10000, 500])
  })

  it('normalizeGalleryWb：钳制 [2500, 10000] 后按 500K 取整；NaN / ±Infinity 回退 6500', () => {
    expect(normalizeGalleryWb(6500)).toBe(6500)
    expect(normalizeGalleryWb(6499)).toBe(6500)
    expect(normalizeGalleryWb(6749)).toBe(6500)
    expect(normalizeGalleryWb(6750)).toBe(7000)
    expect(normalizeGalleryWb(4499)).toBe(4500)
    expect(normalizeGalleryWb(4250)).toBe(4500)
    expect(normalizeGalleryWb(4249)).toBe(4000)
    expect(normalizeGalleryWb(1000)).toBe(2500)
    expect(normalizeGalleryWb(-999)).toBe(2500)
    expect(normalizeGalleryWb(99999)).toBe(10000)
    expect(normalizeGalleryWb(Number.NaN)).toBe(6500)
    expect(normalizeGalleryWb(Number.POSITIVE_INFINITY)).toBe(6500)
    expect(normalizeGalleryWb(Number.NEGATIVE_INFINITY)).toBe(6500)
  })

  it('stepGalleryWb：±500K 步进，在 2500 / 10000 处钳制；NaN 起点按 6500 处理', () => {
    expect(stepGalleryWb(6500, 1)).toBe(7000)
    expect(stepGalleryWb(6500, -1)).toBe(6000)
    expect(stepGalleryWb(6500, 0)).toBe(6500)
    expect(stepGalleryWb(9750, 1)).toBe(10000)
    expect(stepGalleryWb(10000, 1)).toBe(10000)
    expect(stepGalleryWb(99999, -1)).toBe(9500)
    expect(stepGalleryWb(2750, -1)).toBe(2500)
    expect(stepGalleryWb(2500, -1)).toBe(2500)
    expect(stepGalleryWb(Number.NaN, 1)).toBe(7000)
    expect(stepGalleryWb(Number.NaN, -1)).toBe(6000)
  })

  it('formatGalleryWb / wbToneLabel：带 K 显示，6500K 中性 / 低 K 偏暖 / 高 K 偏冷（越界先归一）', () => {
    expect(formatGalleryWb(6500)).toBe('6500K')
    expect(formatGalleryWb(4500)).toBe('4500K')
    expect(formatGalleryWb(10000)).toBe('10000K')
    expect(formatGalleryWb(99999)).toBe('10000K')
    expect(formatGalleryWb(100)).toBe('2500K')
    expect(formatGalleryWb(Number.NaN)).toBe('6500K')
    expect(wbToneLabel(6500)).toBe('中性')
    expect(wbToneLabel(Number.NaN)).toBe('中性')
    expect(wbToneLabel(6000)).toBe('偏暖')
    expect(wbToneLabel(2500)).toBe('偏暖')
    expect(wbToneLabel(7000)).toBe('偏冷')
    expect(wbToneLabel(10000)).toBe('偏冷')
  })

  it('kelvinToRgbFloat：未取整浮点（6500K ≈ [255, 254.1101, 250.0419]），四舍五入后与 kelvinToRgb 整数口径一致', () => {
    const [r, g, b] = kelvinToRgbFloat(6500)
    expect(r).toBeCloseTo(255, 4)
    expect(g).toBeCloseTo(254.1101, 3)
    expect(b).toBeCloseTo(250.0419, 3)
    for (const k of [2500, 3000, 4500, 5500, 6500, 8000, 10000]) {
      const f = kelvinToRgbFloat(k).map((v) => Math.min(255, Math.round(v)))
      expect(f).toEqual(kelvinToRgb(k))
    }
  })

  it('whiteBalanceTint：6500K 恒等 [1,1,1]；解析值 2500 / 4500 / 8000 / 10000；亮度归一（0.2126R + 0.7152G + 0.0722B = 1）', () => {
    expect(whiteBalanceTint(6500)).toEqual([1, 1, 1])
    expect(whiteBalanceTint(Number.NaN)).toEqual([1, 1, 1])
    expect(whiteBalanceTint(2500)).toEqual([1.4695, 0.9198, 0.4118])
    expect(whiteBalanceTint(3000)).toEqual([1.3458, 0.9384, 0.5916])
    expect(whiteBalanceTint(4500)).toEqual([1.1377, 0.9739, 0.8528])
    expect(whiteBalanceTint(8000)).toEqual([0.9588, 0.9994, 1.1271])
    expect(whiteBalanceTint(10000)).toEqual([0.9245, 1.0031, 1.192])
    for (const k of [2500, 3000, 4500, 5500, 6000, 7000, 8000, 10000]) {
      const [r, g, b] = whiteBalanceTint(k)
      expect(0.2126 * r + 0.7152 * g + 0.0722 * b).toBeCloseTo(1, 3)
    }
  })

  it('whiteBalanceTint：冷暖单调 —— K 越低红增益越高、蓝增益越低；跨越 6500K 后红 < 1 < 蓝', () => {
    const r = [2500, 3500, 4500, 5500, 6500, 8000, 10000].map((k) => whiteBalanceTint(k)[0])
    const b = [2500, 3500, 4500, 5500, 6500, 8000, 10000].map((k) => whiteBalanceTint(k)[2])
    for (let i = 1; i < r.length; i++) {
      expect(r[i]).toBeLessThan(r[i - 1])
      expect(b[i]).toBeGreaterThan(b[i - 1])
    }
    expect(r[4]).toBe(1)
    expect(b[4]).toBe(1)
    expect(r[6]).toBeLessThan(1)
    expect(b[6]).toBeGreaterThan(1)
  })

  it('applyWhiteBalance：6500K / 非法 hex 原样返回；预设 6 灯解析色（3000 / 4500 / 8000 / 10000）', () => {
    const studio = GALLERY_LIGHTS.studio
    expect(applyWhiteBalance('#35e0ff', 6500)).toBe('#35e0ff')
    expect(applyWhiteBalance('#35e0ff', Number.NaN)).toBe('#35e0ff')
    expect(applyWhiteBalance('not-a-hex', 4500)).toBe('not-a-hex')
    expect(applyWhiteBalance('#35e0f', 4500)).toBe('#35e0f')
    // 大写输入 → 小写输出
    expect(applyWhiteBalance('#35E0FF', 4500)).toBe('#3cdad9')
    // rim 轮廓光 #35e0ff
    expect(applyWhiteBalance('#35e0ff', 3000)).toBe('#47d297')
    expect(applyWhiteBalance('#35e0ff', 4500)).toBe('#3cdad9')
    expect(applyWhiteBalance('#35e0ff', 10000)).toBe('#31e1ff')
    // studio 预设 6 灯整体染色
    const at4500 = {
      ambient: applyWhiteBalance(studio.ambient.color, 4500),
      key: applyWhiteBalance(studio.key.color, 4500),
      rim: applyWhiteBalance(studio.rim.color, 4500),
      top: applyWhiteBalance(studio.top.color, 4500),
      warm: applyWhiteBalance(studio.warm.color, 4500),
      back: applyWhiteBalance(studio.back.color, 4500),
    }
    expect(at4500).toEqual({
      ambient: '#b5c1c6',
      key: '#ffecbc',
      rim: '#3cdad9',
      top: '#3cdad9',
      warm: '#ffd388',
      back: '#358bd9',
    })
    expect(applyWhiteBalance(studio.key.color, 3000)).toBe('#ffe383')
    expect(applyWhiteBalance(studio.ambient.color, 10000)).toBe('#93c7ff')
    expect(applyWhiteBalance(studio.back.color, 8000)).toBe('#2d8fff')
    expect(applyWhiteBalance(studio.warm.color, 2500)).toBe('#ffc842')
    // 越界先归一：99999 → 10000、100 → 2500
    expect(applyWhiteBalance('#35e0ff', 99999)).toBe('#31e1ff')
    expect(applyWhiteBalance('#35e0ff', 100)).toBe('#4ece69')
  })

  it('formatWbTag：6500K 返回空串（保持阶段 AS 及之前水印原样）；其余 ` · WB <K>K`', () => {
    expect(formatWbTag(6500)).toBe('')
    expect(formatWbTag(Number.NaN)).toBe('')
    expect(formatWbTag(4500)).toBe(' · WB 4500K')
    expect(formatWbTag(10000)).toBe(' · WB 10000K')
    expect(formatWbTag(2400)).toBe(' · WB 2500K')
    expect(formatWbTag(99999)).toBe(' · WB 10000K')
  })
})

describe('galleryLights 展品聚光（阶段 AU）', () => {
  it('常量与归一：默认 100 / 范围 0–200 / 步长 10；非有限 → 100，越界钳制并按 10 取整', () => {
    expect(GALLERY_ACCENT_DEFAULT).toBe(100)
    expect(GALLERY_ACCENT_MIN).toBe(0)
    expect(GALLERY_ACCENT_MAX).toBe(200)
    expect(GALLERY_ACCENT_STEP).toBe(10)
    expect(GALLERY_ACCENT_POINT_BASE).toBe(18)
    expect(GALLERY_ACCENT_CONE_BASE).toBe(0.15)
    expect(normalizeAccentPower(150)).toBe(150)
    expect(normalizeAccentPower(Number.NaN)).toBe(100)
    expect(normalizeAccentPower(Number.POSITIVE_INFINITY)).toBe(100)
    expect(normalizeAccentPower(-5)).toBe(0)
    expect(normalizeAccentPower(999)).toBe(200)
    expect(normalizeAccentPower(104)).toBe(100)
    expect(normalizeAccentPower(105)).toBe(110)
    expect(normalizeAccentPower(196)).toBe(200)
    expect(normalizeAccentPower(194)).toBe(190)
  })

  it('步进：±10% 在 0 / 200 处钳制；dir = 0 仅归一；非法输入回退默认 100 后再步进', () => {
    expect(stepAccentPower(100, 1)).toBe(110)
    expect(stepAccentPower(100, -1)).toBe(90)
    expect(stepAccentPower(200, 1)).toBe(200)
    expect(stepAccentPower(190, 1)).toBe(200)
    expect(stepAccentPower(0, -1)).toBe(0)
    expect(stepAccentPower(10, -1)).toBe(0)
    expect(stepAccentPower(150, 0)).toBe(150)
    expect(stepAccentPower(Number.NaN, -1)).toBe(90)
    expect(stepAccentPower(Number.NaN, 1)).toBe(110)
  })

  it('显示与档位：formatAccentPower；0 关 / 10–60 弱 / 70–140 标准 / 150–200 强', () => {
    expect(formatAccentPower(100)).toBe('100%')
    expect(formatAccentPower(0)).toBe('0%')
    expect(formatAccentPower(150)).toBe('150%')
    expect(formatAccentPower(999)).toBe('200%')
    expect(formatAccentPower(-10)).toBe('0%')
    expect(accentPowerLabel(0)).toBe('关')
    expect(accentPowerLabel(10)).toBe('弱')
    expect(accentPowerLabel(60)).toBe('弱')
    expect(accentPowerLabel(70)).toBe('标准')
    expect(accentPowerLabel(100)).toBe('标准')
    expect(accentPowerLabel(140)).toBe('标准')
    expect(accentPowerLabel(150)).toBe('强')
    expect(accentPowerLabel(200)).toBe('强')
  })

  it('强度映射：点光 = 18 × pct/100、光锥 = 0.15 × pct/100；100% 与阶段 AT 原值（18 / 0.15）逐位一致', () => {
    expect(accentPointIntensity(100)).toBe(18)
    expect(accentConeIntensity(100)).toBe(0.15)
    expect(accentPointIntensity(0)).toBe(0)
    expect(accentConeIntensity(0)).toBe(0)
    expect(accentPointIntensity(50)).toBe(9)
    expect(accentConeIntensity(50)).toBe(0.075)
    expect(accentPointIntensity(110)).toBe(19.8)
    expect(accentConeIntensity(110)).toBe(0.165)
    expect(accentPointIntensity(150)).toBe(27)
    expect(accentConeIntensity(150)).toBe(0.225)
    expect(accentPointIntensity(200)).toBe(36)
    expect(accentConeIntensity(200)).toBe(0.3)
    // 越界 / 非法先归一：999 → 200、-50 → 0、NaN → 100
    expect(accentPointIntensity(999)).toBe(36)
    expect(accentConeIntensity(999)).toBe(0.3)
    expect(accentPointIntensity(-50)).toBe(0)
    expect(accentConeIntensity(Number.NaN)).toBe(0.15)
    // 10–200 逐档严格单调递增（每次 +10%）
    let prevP = 0
    let prevC = 0
    for (let p = 10; p <= 200; p += 10) {
      expect(accentPointIntensity(p)).toBeGreaterThan(prevP)
      expect(accentConeIntensity(p)).toBeGreaterThan(prevC)
      prevP = accentPointIntensity(p)
      prevC = accentConeIntensity(p)
    }
  })

  it('formatAccentTag：100% 返回空串（保持阶段 AT 及之前水印原样）；其余 ` · ACCENT <pct>%`', () => {
    expect(formatAccentTag(100)).toBe('')
    expect(formatAccentTag(Number.NaN)).toBe('')
    expect(formatAccentTag(0)).toBe(' · ACCENT 0%')
    expect(formatAccentTag(150)).toBe(' · ACCENT 150%')
    expect(formatAccentTag(200)).toBe(' · ACCENT 200%')
    expect(formatAccentTag(999)).toBe(' · ACCENT 200%')
    expect(formatAccentTag(-10)).toBe(' · ACCENT 0%')
  })

  it('聚光点光同受白平衡染色（阶段 AU 起白平衡作用于第 7 盏灯 gal-accent）：6500K 恒等 #fff3da', () => {
    expect(applyWhiteBalance('#fff3da', 6500)).toBe('#fff3da')
    expect(applyWhiteBalance('#fff3da', 4500)).toBe('#ffedba')
    expect(applyWhiteBalance('#fff3da', 2500)).toBe('#ffe05a')
    expect(applyWhiteBalance('#fff3da', 4000)).toBe('#ffeaac')
    expect(applyWhiteBalance('#fff3da', 10000)).toBe('#ecf4ff')
  })
})

describe('galleryLights 展品聚光 · 独立色温 + 独立方位（阶段 AV）', () => {
  it('常量口径：色温 0 = 预设，2500–10000K 步长 500（首跳 3000K / 6500K）；方位 0° 步长 15°；轨道半径 0.8、高 6.4、底色 #fff3da', () => {
    expect(GALLERY_ACCENT_TEMP_DEFAULT).toBe(0)
    expect(GALLERY_ACCENT_TEMP_MIN).toBe(2500)
    expect(GALLERY_ACCENT_TEMP_MAX).toBe(10000)
    expect(GALLERY_ACCENT_TEMP_STEP).toBe(500)
    expect(GALLERY_ACCENT_TEMP_FIRST_DOWN).toBe(3000)
    expect(GALLERY_ACCENT_TEMP_FIRST_UP).toBe(6500)
    expect(GALLERY_ACCENT_AZ_DEFAULT).toBe(0)
    expect(GALLERY_ACCENT_AZ_STEP).toBe(15)
    expect(GALLERY_ACCENT_BASE_COLOR).toBe('#fff3da')
    expect(GALLERY_ACCENT_ORBIT_RADIUS).toBe(0.8)
    expect(GALLERY_ACCENT_HEIGHT).toBe(6.4)
  })

  it('normalizeAccentTemp：非有限或 ≤ 0 → 0（预设）；否则钳 [2500, 10000] 后按 500 取整', () => {
    expect(normalizeAccentTemp(0)).toBe(0)
    expect(normalizeAccentTemp(-5)).toBe(0)
    expect(normalizeAccentTemp(Number.NaN)).toBe(0)
    expect(normalizeAccentTemp(Number.POSITIVE_INFINITY)).toBe(0)
    expect(normalizeAccentTemp(1)).toBe(2500)
    expect(normalizeAccentTemp(2400)).toBe(2500)
    expect(normalizeAccentTemp(2600)).toBe(2500)
    expect(normalizeAccentTemp(2749)).toBe(2500)
    expect(normalizeAccentTemp(2750)).toBe(3000)
    expect(normalizeAccentTemp(4500)).toBe(4500)
    expect(normalizeAccentTemp(6500)).toBe(6500)
    expect(normalizeAccentTemp(10001)).toBe(10000)
    expect(normalizeAccentTemp(99999)).toBe(10000)
  })

  it('stepAccentTemp：⇧B 更冷 +500K / ⇧R 更暖 −500K；从预设首跳 6500K / 3000K；两端钳制', () => {
    expect(stepAccentTemp(0, 1)).toBe(6500)
    expect(stepAccentTemp(0, -1)).toBe(3000)
    expect(stepAccentTemp(6500, 1)).toBe(7000)
    expect(stepAccentTemp(6500, -1)).toBe(6000)
    expect(stepAccentTemp(3000, -1)).toBe(2500)
    expect(stepAccentTemp(2500, -1)).toBe(2500)
    expect(stepAccentTemp(10000, 1)).toBe(10000)
    expect(stepAccentTemp(9500, 1)).toBe(10000)
    expect(stepAccentTemp(4500, 0)).toBe(4500)
    expect(stepAccentTemp(0, 0)).toBe(0)
    expect(stepAccentTemp(Number.NaN, 1)).toBe(6500)
    expect(stepAccentTemp(Number.NaN, -1)).toBe(3000)
    expect(stepAccentTemp(-100, 1)).toBe(6500)
    // 从预设出发：+1 → 6500 → −1 一步回到 6000 而不再回到预设（与造型灯色温口径一致）
    expect(stepAccentTemp(stepAccentTemp(0, 1), -1)).toBe(6000)
    // 顺时针与逆时针步数守恒
    let t = 0
    for (let i = 0; i < 8; i++) t = stepAccentTemp(t, 1)
    for (let i = 0; i < 8; i++) t = stepAccentTemp(t, -1)
    expect(t).toBe(6000)
  })

  it('formatAccentTemp：0 → 预设；其余 `<K>K`', () => {
    expect(formatAccentTemp(0)).toBe('预设')
    expect(formatAccentTemp(Number.NaN)).toBe('预设')
    expect(formatAccentTemp(-5)).toBe('预设')
    expect(formatAccentTemp(4500)).toBe('4500K')
    expect(formatAccentTemp(6500)).toBe('6500K')
    expect(formatAccentTemp(99999)).toBe('10000K')
    expect(formatAccentTemp(2400)).toBe('2500K')
  })

  it('聚光方位：normalizeAccentAz 归一到 (−180, 180]；stepAccentAz ∓15° 回绕；formatAccentAz 带符号', () => {
    expect(normalizeAccentAz(0)).toBe(0)
    expect(normalizeAccentAz(30)).toBe(30)
    expect(normalizeAccentAz(195)).toBe(-165)
    expect(normalizeAccentAz(-195)).toBe(165)
    expect(normalizeAccentAz(360)).toBe(0)
    expect(normalizeAccentAz(-180)).toBe(180)
    expect(normalizeAccentAz(180)).toBe(180)
    expect(stepAccentAz(0, 1)).toBe(15)
    expect(stepAccentAz(0, -1)).toBe(-15)
    expect(stepAccentAz(165, 1)).toBe(180)
    expect(stepAccentAz(180, 1)).toBe(-165)
    expect(stepAccentAz(-165, -1)).toBe(180)
    expect(stepAccentAz(180, -1)).toBe(165)
    expect(stepAccentAz(30, 0)).toBe(30)
    expect(formatAccentAz(0)).toBe('0°')
    expect(formatAccentAz(30)).toBe('+30°')
    expect(formatAccentAz(-45)).toBe('-45°')
    expect(formatAccentAz(180)).toBe('+180°')
    // 24 步（+15° × 24 = 360°）回到 0°
    let a = 0
    for (let i = 0; i < 24; i++) a = stepAccentAz(a, 1)
    expect(a).toBe(0)
  })

  it('accentAzimuthPosition：R_y(az)·[0, 6.4, 0.8]；0° 与阶段 AU 灯位逐位一致，轨道半径恒 0.8、高度恒 6.4', () => {
    expect(accentAzimuthPosition(0)).toEqual([0, GALLERY_ACCENT_HEIGHT, GALLERY_ACCENT_ORBIT_RADIUS])
    expect(accentAzimuthPosition(15)).toEqual([0.2071, 6.4, 0.7727])
    expect(accentAzimuthPosition(30)).toEqual([0.4, 6.4, 0.6928])
    expect(accentAzimuthPosition(45)).toEqual([0.5657, 6.4, 0.5657])
    expect(accentAzimuthPosition(90)).toEqual([0.8, 6.4, 0])
    expect(accentAzimuthPosition(180)).toEqual([0, 6.4, -0.8])
    expect(accentAzimuthPosition(-90)).toEqual([-0.8, 6.4, 0])
    expect(accentAzimuthPosition(-15)).toEqual([-0.2071, 6.4, 0.7727])
    expect(accentAzimuthPosition(360)).toEqual([0, 6.4, 0.8])
    expect(accentAzimuthPosition(195)).toEqual(accentAzimuthPosition(-165))
    // -0 归一为 +0（180° 的 x 分量）
    expect(Object.is(accentAzimuthPosition(180)[0], 0)).toBe(true)
    // 全周 24 档：水平半径恒 0.8、高度恒 6.4
    for (let az = -180; az <= 180; az += 15) {
      const [x, y, z] = accentAzimuthPosition(az)
      expect(y).toBe(GALLERY_ACCENT_HEIGHT)
      expect(Math.hypot(x, z)).toBeCloseTo(GALLERY_ACCENT_ORBIT_RADIUS, 3)
    }
  })

  it('accentEffectiveColor：先色温再白平衡；temp = 0 → 预设 #fff3da（与阶段 AU 逐位一致）', () => {
    // temp = 0：阶段 AU 原样（预设暖白再叠白平衡）
    expect(accentEffectiveColor(0, 6500)).toBe('#fff3da')
    expect(accentEffectiveColor(0, 4500)).toBe('#ffedba')
    expect(accentEffectiveColor(0, 2500)).toBe('#ffe05a')
    expect(accentEffectiveColor(Number.NaN, 6500)).toBe('#fff3da')
    expect(accentEffectiveColor(-100, 6500)).toBe('#fff3da')
    // temp > 0：kelvinToHex(temp) 再叠白平衡
    expect(accentEffectiveColor(2500, 6500)).toBe('#ff9f46')
    expect(accentEffectiveColor(3000, 6500)).toBe('#ffb16e')
    expect(accentEffectiveColor(4500, 6500)).toBe('#ffdabb')
    expect(accentEffectiveColor(5000, 6500)).toBe('#ffe4ce')
    expect(accentEffectiveColor(6500, 6500)).toBe('#fffefa')
    expect(accentEffectiveColor(8000, 6500)).toBe('#dde6ff')
    expect(accentEffectiveColor(10000, 6500)).toBe('#cadaff')
    // 色温 × 白平衡叠加
    expect(accentEffectiveColor(6500, 4500)).toBe('#fff7d5')
    expect(accentEffectiveColor(5000, 4500)).toBe('#ffdeb0')
    expect(accentEffectiveColor(4000, 4500)).toBe('#ffc98e')
    // 越界色温先归一再换算
    expect(accentEffectiveColor(99999, 6500)).toBe('#cadaff')
    expect(accentEffectiveColor(1, 6500)).toBe('#ff9f46')
    // 与 kelvinToHex 直接对拍（白平衡 6500 恒等）
    for (let k = 2500; k <= 10000; k += 500) {
      expect(accentEffectiveColor(k, 6500)).toBe(kelvinToHex(k))
    }
  })

  it('formatAccentSummary：三项全默认空串；否则按 强度 → 色温 → 方位 顺序追加，阶段 AU 单开强度时逐字一致', () => {
    expect(formatAccentSummary(100, 0, 0)).toBe('')
    expect(formatAccentSummary(Number.NaN, 0, 0)).toBe('')
    expect(formatAccentSummary(100, 0, Number.NaN)).toBe('')
    // 单项
    expect(formatAccentSummary(150, 0, 0)).toBe(' · ACCENT 150%')
    expect(formatAccentSummary(100, 0, 4500)).toBe(' · ACCENT 100% 4500K')
    expect(formatAccentSummary(100, 30, 0)).toBe(' · ACCENT 100% AZ+30°')
    expect(formatAccentSummary(100, -45, 0)).toBe(' · ACCENT 100% AZ-45°')
    expect(formatAccentSummary(0, 0, 0)).toBe(' · ACCENT 0%')
    // 组合：强度 → 色温 → 方位
    expect(formatAccentSummary(120, -45, 6500)).toBe(' · ACCENT 120% 6500K AZ-45°')
    expect(formatAccentSummary(150, 45, 5000)).toBe(' · ACCENT 150% 5000K AZ+45°')
    expect(formatAccentSummary(100, 0, 50000)).toBe(' · ACCENT 100% 10000K')
    expect(formatAccentSummary(100, 195, 0)).toBe(' · ACCENT 100% AZ-165°')
    // 单开强度时与阶段 AU 的 formatAccentTag 逐字一致（保历史水印回归）
    for (const p of [0, 10, 50, 100, 150, 200, 999, -10]) {
      expect(formatAccentSummary(p, 0, 0)).toBe(formatAccentTag(p))
    }
  })
})

describe('galleryLights 主光阴影 · 柔化（软阴影）+ 接触硬化（阶段 AW）', () => {
  it('默认常量：柔化 100%（= PCF radius 1.00）/ 0–800 步长 25；接触 0%（关）/ 0–100 步长 10；顶光接触阴影 radius 2 / Cube 1024²', () => {
    expect(GALLERY_SHADOW_SOFT_DEFAULT).toBe(100)
    expect(GALLERY_SHADOW_SOFT_MIN).toBe(0)
    expect(GALLERY_SHADOW_SOFT_MAX).toBe(800)
    expect(GALLERY_SHADOW_SOFT_STEP).toBe(25)
    expect(GALLERY_SHADOW_RADIUS_BASE).toBe(1)
    expect(GALLERY_CONTACT_DEFAULT).toBe(0)
    expect(GALLERY_CONTACT_MIN).toBe(0)
    expect(GALLERY_CONTACT_MAX).toBe(100)
    expect(GALLERY_CONTACT_STEP).toBe(10)
    expect(GALLERY_CONTACT_SHADOW_RADIUS).toBe(2)
    expect(GALLERY_CONTACT_SHADOW_MAPSIZE).toBe(1024)
  })

  it('normalizeShadowSoft：非有限 → 100；钳制 [0, 800] 并按 25 取整（四舍五入）', () => {
    expect(normalizeShadowSoft(100)).toBe(100)
    expect(normalizeShadowSoft(0)).toBe(0)
    expect(normalizeShadowSoft(-50)).toBe(0)
    expect(normalizeShadowSoft(9999)).toBe(800)
    expect(normalizeShadowSoft(Number.NaN)).toBe(100)
    expect(normalizeShadowSoft(Number.POSITIVE_INFINITY)).toBe(100)
    // 按 25 取整
    expect(normalizeShadowSoft(12)).toBe(0)
    expect(normalizeShadowSoft(13)).toBe(25)
    expect(normalizeShadowSoft(60)).toBe(50)
    expect(normalizeShadowSoft(70)).toBe(75)
    expect(normalizeShadowSoft(112)).toBe(100)
    expect(normalizeShadowSoft(113)).toBe(125)
    expect(normalizeShadowSoft(790)).toBe(800)
    // 结果恒在 [0, 800] 且为 25 的倍数
    for (const v of [-999, -1, 3, 37, 111, 233, 499, 777, 1234]) {
      const n = normalizeShadowSoft(v)
      expect(n).toBeGreaterThanOrEqual(0)
      expect(n).toBeLessThanOrEqual(800)
      expect(n % 25).toBe(0)
    }
  })

  it('stepShadowSoft：dir > 0 更柔 +25% / dir < 0 更硬 −25% / dir = 0 仅归一；0% 与 800% 处钳制', () => {
    expect(stepShadowSoft(100, 1)).toBe(125)
    expect(stepShadowSoft(100, -1)).toBe(75)
    expect(stepShadowSoft(775, 1)).toBe(800)
    expect(stepShadowSoft(800, 1)).toBe(800)
    expect(stepShadowSoft(25, -1)).toBe(0)
    expect(stepShadowSoft(0, -1)).toBe(0)
    expect(stepShadowSoft(160, 0)).toBe(150)
    expect(stepShadowSoft(Number.NaN, 1)).toBe(125)
    expect(stepShadowSoft(Number.NaN, -1)).toBe(75)
  })

  it('formatShadowSoft / shadowSoftLabel：100% 默认 / 0% 硬边 / 中间偏硬 / 以上柔和', () => {
    expect(formatShadowSoft(100)).toBe('100%')
    expect(formatShadowSoft(0)).toBe('0%')
    expect(formatShadowSoft(800)).toBe('800%')
    expect(formatShadowSoft(9999)).toBe('800%')
    expect(formatShadowSoft(Number.NaN)).toBe('100%')
    expect(shadowSoftLabel(0)).toBe('硬边')
    expect(shadowSoftLabel(25)).toBe('偏硬')
    expect(shadowSoftLabel(75)).toBe('偏硬')
    expect(shadowSoftLabel(100)).toBe('默认')
    expect(shadowSoftLabel(125)).toBe('柔和')
    expect(shadowSoftLabel(800)).toBe('柔和')
    expect(shadowSoftLabel(Number.NaN)).toBe('默认')
  })

  it('galleryShadowRadius：radius = 1 × soft / 100（2 位小数）；0 → 0，100 → 1（three 默认），400 → 4，800 → 8', () => {
    expect(galleryShadowRadius(0)).toBe(0)
    expect(galleryShadowRadius(25)).toBe(0.25)
    expect(galleryShadowRadius(50)).toBe(0.5)
    expect(galleryShadowRadius(75)).toBe(0.75)
    expect(galleryShadowRadius(100)).toBe(1)
    expect(galleryShadowRadius(125)).toBe(1.25)
    expect(galleryShadowRadius(400)).toBe(4)
    expect(galleryShadowRadius(800)).toBe(8)
    // 越界 / 非法先归一再换算
    expect(galleryShadowRadius(-100)).toBe(0)
    expect(galleryShadowRadius(99999)).toBe(8)
    expect(galleryShadowRadius(Number.NaN)).toBe(1)
    // 默认值即 three DirectionalLightShadow.radius 默认 1（阶段 AV 逐位一致）
    expect(galleryShadowRadius(GALLERY_SHADOW_SOFT_DEFAULT)).toBe(GALLERY_SHADOW_RADIUS_BASE)
  })

  it('normalizeShadowContact / stepShadowContact：0–100 步长 10，非有限 → 0；0% / 100% 钳制', () => {
    expect(normalizeShadowContact(0)).toBe(0)
    expect(normalizeShadowContact(60)).toBe(60)
    expect(normalizeShadowContact(-10)).toBe(0)
    expect(normalizeShadowContact(999)).toBe(100)
    expect(normalizeShadowContact(Number.NaN)).toBe(0)
    expect(normalizeShadowContact(Number.POSITIVE_INFINITY)).toBe(0)
    expect(normalizeShadowContact(14)).toBe(10)
    expect(normalizeShadowContact(15)).toBe(20)
    expect(normalizeShadowContact(44)).toBe(40)
    expect(normalizeShadowContact(45)).toBe(50)
    expect(stepShadowContact(0, 1)).toBe(10)
    expect(stepShadowContact(100, 1)).toBe(100)
    expect(stepShadowContact(0, -1)).toBe(0)
    expect(stepShadowContact(50, -1)).toBe(40)
    expect(stepShadowContact(35, 0)).toBe(40)
    expect(stepShadowContact(Number.NaN, 1)).toBe(10)
    for (const v of [-5, 3, 26, 74, 105, 555]) {
      const n = normalizeShadowContact(v)
      expect(n % 10).toBe(0)
      expect(n).toBeGreaterThanOrEqual(0)
      expect(n).toBeLessThanOrEqual(100)
    }
  })

  it('formatShadowContact / shadowContactLabel / shadowContactIntensity：0% 关，10–40 轻，50–80 中，90–100 强；强度 = contact / 100', () => {
    expect(formatShadowContact(0)).toBe('0%')
    expect(formatShadowContact(60)).toBe('60%')
    expect(formatShadowContact(999)).toBe('100%')
    expect(formatShadowContact(Number.NaN)).toBe('0%')
    expect(shadowContactLabel(0)).toBe('关')
    expect(shadowContactLabel(10)).toBe('轻')
    expect(shadowContactLabel(40)).toBe('轻')
    expect(shadowContactLabel(50)).toBe('中')
    expect(shadowContactLabel(80)).toBe('中')
    expect(shadowContactLabel(90)).toBe('强')
    expect(shadowContactLabel(100)).toBe('强')
    expect(shadowContactLabel(Number.NaN)).toBe('关')
    expect(shadowContactIntensity(0)).toBe(0)
    expect(shadowContactIntensity(10)).toBe(0.1)
    expect(shadowContactIntensity(30)).toBe(0.3)
    expect(shadowContactIntensity(60)).toBe(0.6)
    expect(shadowContactIntensity(100)).toBe(1)
    expect(shadowContactIntensity(999)).toBe(1)
    expect(shadowContactIntensity(-20)).toBe(0)
    expect(shadowContactIntensity(Number.NaN)).toBe(0)
    // 45 取整到 50 → 0.5
    expect(shadowContactIntensity(45)).toBe(0.5)
  })

  it('formatShadowSummary：两项全默认空串；柔化非 100% 追加 ` · SHADOW n%`，接触非 0% 追加 ` · CONTACT n%`', () => {
    expect(formatShadowSummary(100, 0)).toBe('')
    expect(formatShadowSummary(Number.NaN, Number.NaN)).toBe('')
    expect(formatShadowSummary(100, Number.NaN)).toBe('')
    // 单项
    expect(formatShadowSummary(0, 0)).toBe(' · SHADOW 0%')
    expect(formatShadowSummary(400, 0)).toBe(' · SHADOW 400%')
    expect(formatShadowSummary(800, 0)).toBe(' · SHADOW 800%')
    expect(formatShadowSummary(100, 60)).toBe(' · CONTACT 60%')
    expect(formatShadowSummary(100, 100)).toBe(' · CONTACT 100%')
    // 组合：柔化在前、接触在后
    expect(formatShadowSummary(400, 60)).toBe(' · SHADOW 400% · CONTACT 60%')
    expect(formatShadowSummary(800, 100)).toBe(' · SHADOW 800% · CONTACT 100%')
    // 越界先归一再拼接
    expect(formatShadowSummary(9999, 999)).toBe(' · SHADOW 800% · CONTACT 100%')
    expect(formatShadowSummary(-10, -10)).toBe(' · SHADOW 0%')
    // 默认值组合保持空串（阶段 AV 水印逐字一致）
    expect(formatShadowSummary(GALLERY_SHADOW_SOFT_DEFAULT, GALLERY_CONTACT_DEFAULT)).toBe('')
  })
})