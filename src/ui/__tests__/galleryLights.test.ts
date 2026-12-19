import { describe, expect, it } from 'vitest'
import {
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
  KEY_LIGHT_RADIUS,
  dofBokehScale,
  dofFocusRange,
  dofLabel,
  exposureFactor,
  formatDof,
  formatExposure,
  formatFocal35,
  formatFov,
  formatKeyElev,
  formatLightAz,
  fovToFocal35,
  galleryToneMappingExposure,
  isGalleryLightId,
  keyLightAzPosition,
  keyLightLocalPosition,
  nextGalleryLight,
  normalizeDof,
  normalizeExposure,
  normalizeFov,
  normalizeKeyElev,
  normalizeLightAz,
  stepDof,
  stepExposure,
  stepFov,
  stepKeyAz,
  stepKeyElev,
  stepLightAz,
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