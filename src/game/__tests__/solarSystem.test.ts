import { describe, expect, it } from 'vitest'
import {
  AU_KM,
  PLANETS,
  PLANET_IDS,
  SOLAR_BODIES,
  SOLAR_BODY_MAP,
  bodyKindLabel,
  bodyPositionAU,
  centuriesSinceJ2000,
  currentDistanceAU,
  julianDate,
  orbitApsis,
  orbitPathAU,
  orbitalElementsAt,
  solveEccentricAnomaly,
  type SolarBody,
  type SolarOrbitElements,
} from '../solarSystem'

const J2000 = new Date(Date.UTC(2000, 0, 1, 12, 0, 0))

function makeSyntheticOrbit(over: Partial<SolarOrbitElements> = {}): SolarOrbitElements {
  return {
    semiMajorAxisAU: 2.5,
    eccentricity: 0.3,
    inclinationDeg: 12,
    ascendingNodeDeg: 40,
    perihelionLongitudeDeg: 80,
    meanLongitudeDeg: 130,
    semiMajorAxisRate: 0.01,
    eccentricityRate: 0.001,
    inclinationRate: 0.5,
    ascendingNodeRate: -30,
    perihelionLongitudeRate: -500,
    meanLongitudeRate: 900,
    ...over,
  }
}

describe('solarSystem · 开普勒轨道与时间尺度纯函数', () => {
  it('儒略日与儒略世纪换算：J2000 历元精确对齐', () => {
    expect(julianDate(J2000)).toBeCloseTo(2451545.0, 10)
    expect(centuriesSinceJ2000(J2000)).toBe(0)
    const plusOneCentury = new Date(J2000.getTime() + 36525 * 86_400_000)
    expect(centuriesSinceJ2000(plusOneCentury)).toBeCloseTo(1, 12)
    const minusHalfCentury = new Date(J2000.getTime() - 18262.5 * 86_400_000)
    expect(centuriesSinceJ2000(minusHalfCentury)).toBeCloseTo(-0.5, 12)
    expect(AU_KM).toBe(149_597_870.7)
  })

  it('天体目录与索引自洽：1 恒星 + 9 行星/矮行星，按平均日心距升序', () => {
    expect(SOLAR_BODIES.length).toBe(10)
    expect(SOLAR_BODIES[0].id).toBe('sun')
    expect(SOLAR_BODIES[0].orbit).toBeNull()
    expect(PLANETS.length).toBe(9)
    expect(PLANET_IDS).not.toContain('sun')
    expect(PLANET_IDS.length).toBe(9)
    for (let i = 0; i < SOLAR_BODIES.length; i++) {
      const b = SOLAR_BODIES[i]
      expect(SOLAR_BODY_MAP[b.id]).toBe(b)
      if (i > 0) expect(b.meanDistanceKm).toBeGreaterThanOrEqual(SOLAR_BODIES[i - 1].meanDistanceKm)
      expect(bodyKindLabel(b)).toBe(b.kind === 'star' ? '恒星' : b.kind === 'dwarf' ? '矮行星' : '行星')
    }
    expect(bodyKindLabel(SOLAR_BODY_MAP.pluto)).toBe('矮行星')
    expect(bodyKindLabel(SOLAR_BODY_MAP.earth)).toBe('行星')
  })

  it('轨道根数随历元推进并对黄经做 0..360 归一化（含负角包裹与高偏心率）', () => {
    expect(orbitalElementsAt(SOLAR_BODY_MAP.sun, J2000)).toBeNull()
    const el0 = orbitalElementsAt(SOLAR_BODY_MAP.earth, J2000)!
    expect(el0.semiMajorAxisAU).toBeCloseTo(SOLAR_BODY_MAP.earth.orbit!.semiMajorAxisAU, 12)
    expect(el0.ascendingNodeDeg).toBeGreaterThanOrEqual(0)
    expect(el0.ascendingNodeDeg).toBeLessThan(360)

    const synth: SolarBody = { ...SOLAR_BODY_MAP.earth, orbit: makeSyntheticOrbit() }
    const later = new Date(J2000.getTime() + 36_525 * 86_400_000 * 2) // 2 儒略世纪
    const el2 = orbitalElementsAt(synth, later)!
    expect(el2.semiMajorAxisAU).toBeCloseTo(2.5 + 0.02, 10)
    expect(el2.eccentricity).toBeCloseTo(0.302, 10)
    for (const v of [el2.ascendingNodeDeg, el2.perihelionLongitudeDeg, el2.meanLongitudeDeg]) {
      expect(v).toBeGreaterThanOrEqual(0)
      expect(v).toBeLessThan(360)
    }
  })

  it('牛顿迭代解开普勒方程：低/中/高偏心率（0..0.95）、负平近点角与大角度均收敛', () => {
    for (const e of [0, 0.0167, 0.2056, 0.2488, 0.82, 0.95]) {
      for (const M of [-2.3, -0.4, 0, 0.01, 1.2, 3.0, 5.9, 7.5, -12.4]) {
        const E = solveEccentricAnomaly(M, e)
        const Mnorm = ((M % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)
        const residual = (((E - e * Math.sin(E) - Mnorm) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)
        const err = Math.min(residual, Math.PI * 2 - residual)
        expect(err).toBeLessThan(1e-8)
      }
    }
  })

  it('日心位置与轨道采样：太阳在原点，行星距离落在近日点..远日点之间，轨道闭合', () => {
    expect(bodyPositionAU(SOLAR_BODY_MAP.sun, J2000)).toEqual([0, 0, 0])
    expect(currentDistanceAU(SOLAR_BODY_MAP.sun, J2000)).toBe(0)
    expect(orbitApsis(SOLAR_BODY_MAP.sun)).toEqual({ perihelionAU: 0, aphelionAU: 0 })
    expect(orbitPathAU(SOLAR_BODY_MAP.sun, J2000)).toEqual([[0, 0, 0]])

    for (const b of PLANETS) {
      const { perihelionAU, aphelionAU } = orbitApsis(b)
      expect(aphelionAU).toBeGreaterThan(perihelionAU)
      for (const daysOffset of [-120, 0, 47, 365, 1200]) {
        const d = new Date(J2000.getTime() + daysOffset * 86_400_000)
        const [x, y, z] = bodyPositionAU(b, d)
        const r = Math.hypot(x, y, z)
        expect(currentDistanceAU(b, d)).toBeCloseTo(r, 10)
        expect(r).toBeGreaterThanOrEqual(perihelionAU - 0.01)
        expect(r).toBeLessThanOrEqual(aphelionAU + 0.01)
      }
    }

    // 地球约 365.25 天后回到轨道附近（方位变化极小）
    const e0 = bodyPositionAU(SOLAR_BODY_MAP.earth, J2000)
    const e1 = bodyPositionAU(SOLAR_BODY_MAP.earth, new Date(J2000.getTime() + 365.25 * 86_400_000))
    expect(Math.hypot(e1[0] - e0[0], e1[1] - e0[1], e1[2] - e0[2])).toBeLessThan(0.03)

    // 自定义采样数闭合椭圆：首尾点重合、默认 256 段返回 257 个点
    const pts16 = orbitPathAU(SOLAR_BODY_MAP.mars, J2000, 16)
    expect(pts16.length).toBe(17)
    expect(pts16[0][0]).toBeCloseTo(pts16[16][0], 9)
    expect(pts16[0][2]).toBeCloseTo(pts16[16][2], 9)
    expect(orbitPathAU(SOLAR_BODY_MAP.earth, J2000).length).toBe(257)
  })
})
