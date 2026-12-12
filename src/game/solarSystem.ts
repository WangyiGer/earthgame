/**
 * 太阳系星图：真实轨道根数与开普勒位置求解（纯函数，不依赖 React / three / DOM）。
 *
 * 轨道根数来源：JPL Solar System Dynamics, "Approximate Positions of the Planets"
 * （1800–2050 适用，J2000 历元根数 + 每儒略世纪线性变化率）。
 * 物理量来源：NASA NSSDCA Planetary Fact Sheet。
 *
 * 说明：这里只负责“日心位置 / 轨道形状”，不做任何视觉缩放。
 * 星图场景用独立的显示尺度把 AU 映射成场景单位，不接入游戏世界的尺度锚点。
 */

export const AU_KM = 149_597_870.7

export type SolarBodyId =
  | 'sun'
  | 'mercury'
  | 'venus'
  | 'earth'
  | 'mars'
  | 'jupiter'
  | 'saturn'
  | 'uranus'
  | 'neptune'
  | 'pluto'

export type SolarBodyKind = 'star' | 'planet' | 'dwarf'

export interface SolarOrbitElements {
  /** 半长轴，AU */
  semiMajorAxisAU: number
  /** 偏心率 */
  eccentricity: number
  /** 轨道倾角，度 */
  inclinationDeg: number
  /** 升交点黄经，度 */
  ascendingNodeDeg: number
  /** 近日点黄经 ϖ，度 */
  perihelionLongitudeDeg: number
  /** J2000 平黄经，度 */
  meanLongitudeDeg: number
  /** 每儒略世纪半长轴变化，AU */
  semiMajorAxisRate: number
  /** 每儒略世纪偏心率变化 */
  eccentricityRate: number
  /** 每儒略世纪倾角变化，度 */
  inclinationRate: number
  /** 每儒略世纪升交点黄经变化，度 */
  ascendingNodeRate: number
  /** 每儒略世纪近日点黄经变化，度 */
  perihelionLongitudeRate: number
  /** 每儒略世纪平黄经变化，度 */
  meanLongitudeRate: number
}

export interface SolarBody {
  id: SolarBodyId
  /** 中文名 */
  name: string
  /** 英文名 */
  enName: string
  kind: SolarBodyKind
  /** 赤道半径，km */
  radiusKm: number
  /** 与太阳的平均距离，km（用于资料卡；真实位置由根数计算） */
  meanDistanceKm: number
  /** 恒星/行星公转周期，天 */
  orbitalPeriodDays: number
  /** 自转周期，小时；负值表示逆行自转 */
  rotationHours: number
  /** 自转轴倾角，度 */
  axialTiltDeg: number
  /** 已确认卫星数 */
  moons: number
  /** 平均表面温度，°C（恒星为光球温度） */
  meanTempC: number
  /** PBR 反照率贴图路径 */
  texture: string
  /** 标签/轨道线配色 */
  color: string
  /** 大气/辉光颜色（没有则不画） */
  haloColor?: string
  /** 土星环等环系 */
  rings?: {
    innerRadiusRatio: number
    outerRadiusRatio: number
    texture: string
  }
  /** 一句话科普 */
  description: string
  /** 轨道根数；太阳为 null */
  orbit: SolarOrbitElements | null
}

/**
 * 太阳系主要天体。顺序按日心距离排列。
 * 颜色取各天体真实外观的主色调，最终显示以反照率贴图为准。
 */
export const SOLAR_BODIES: SolarBody[] = [
  {
    id: 'sun',
    name: '太阳',
    enName: 'SUN',
    kind: 'star',
    radiusKm: 696_340,
    meanDistanceKm: 0,
    orbitalPeriodDays: 0,
    rotationHours: 609.12,
    axialTiltDeg: 7.25,
    moons: 0,
    meanTempC: 5505,
    texture: '/textures/solar/2k_sun.jpg',
    color: '#ffd27a',
    haloColor: '#ff9a43',
    description: '太阳系的引力与能量中心，占太阳系总质量的 99.86%。核心每秒把约 6 亿吨氢聚变为氦。',
    orbit: null,
  },
  {
    id: 'mercury',
    name: '水星',
    enName: 'MERCURY',
    kind: 'planet',
    radiusKm: 2439.7,
    meanDistanceKm: 57_900_000,
    orbitalPeriodDays: 87.969,
    rotationHours: 1407.6,
    axialTiltDeg: 0.034,
    moons: 0,
    meanTempC: 167,
    texture: '/textures/solar/2k_mercury.jpg',
    color: '#a99a8d',
    description: '离太阳最近、昼夜温差最大的行星。几乎没有大气层，表面布满撞击坑。',
    orbit: {
      semiMajorAxisAU: 0.38709927,
      eccentricity: 0.20563593,
      inclinationDeg: 7.00497902,
      ascendingNodeDeg: 48.33076593,
      perihelionLongitudeDeg: 77.45779628,
      meanLongitudeDeg: 252.2503235,
      semiMajorAxisRate: 0.00000037,
      eccentricityRate: 0.00001906,
      inclinationRate: -0.00594749,
      ascendingNodeRate: -0.12534081,
      perihelionLongitudeRate: 0.16047689,
      meanLongitudeRate: 149472.67411175,
    },
  },
  {
    id: 'venus',
    name: '金星',
    enName: 'VENUS',
    kind: 'planet',
    radiusKm: 6051.8,
    meanDistanceKm: 108_200_000,
    orbitalPeriodDays: 224.701,
    rotationHours: -5832.5,
    axialTiltDeg: 177.36,
    moons: 0,
    meanTempC: 464,
    texture: '/textures/solar/2k_venus_atmosphere.jpg',
    color: '#e4cda0',
    haloColor: '#e7c985',
    description: '被浓密二氧化碳大气包裹，失控温室效应让地表恒温约 464°C，是太阳系最热的行星。',
    orbit: {
      semiMajorAxisAU: 0.72333566,
      eccentricity: 0.00677672,
      inclinationDeg: 3.39467605,
      ascendingNodeDeg: 76.67984255,
      perihelionLongitudeDeg: 131.60246718,
      meanLongitudeDeg: 181.9790995,
      semiMajorAxisRate: 0.0000039,
      eccentricityRate: -0.00004107,
      inclinationRate: -0.0007889,
      ascendingNodeRate: -0.27769418,
      perihelionLongitudeRate: 0.00268329,
      meanLongitudeRate: 58517.81538729,
    },
  },
  {
    id: 'earth',
    name: '地球',
    enName: 'EARTH',
    kind: 'planet',
    radiusKm: 6371,
    meanDistanceKm: 149_600_000,
    orbitalPeriodDays: 365.256,
    rotationHours: 23.9345,
    axialTiltDeg: 23.44,
    moons: 1,
    meanTempC: 15,
    texture: '/textures/earth_day_natural_2048.jpg',
    color: '#5f93d8',
    haloColor: '#6eb8ff',
    description: '目前已知唯一存在生命的行星。液态水、全球磁场与大气层共同维持了稳定的表面环境。',
    orbit: {
      semiMajorAxisAU: 1.00000261,
      eccentricity: 0.01671123,
      inclinationDeg: -0.00001531,
      ascendingNodeDeg: 0,
      perihelionLongitudeDeg: 102.93768193,
      meanLongitudeDeg: 100.46457166,
      semiMajorAxisRate: 0.00000562,
      eccentricityRate: -0.00004392,
      inclinationRate: -0.01294668,
      ascendingNodeRate: 0,
      perihelionLongitudeRate: 0.32327364,
      meanLongitudeRate: 35999.37244981,
    },
  },
  {
    id: 'mars',
    name: '火星',
    enName: 'MARS',
    kind: 'planet',
    radiusKm: 3389.5,
    meanDistanceKm: 228_000_000,
    orbitalPeriodDays: 686.98,
    rotationHours: 24.6229,
    axialTiltDeg: 25.19,
    moons: 2,
    meanTempC: -65,
    texture: '/textures/solar/2k_mars.jpg',
    color: '#b96043',
    haloColor: '#c88163',
    description: '稀薄大气与氧化铁尘土赋予它红色外观。两极保存着水冰与干冰，是人类深空探索的第一站。',
    orbit: {
      semiMajorAxisAU: 1.52371034,
      eccentricity: 0.0933941,
      inclinationDeg: 1.84969142,
      ascendingNodeDeg: 49.55953891,
      perihelionLongitudeDeg: -23.94362959,
      meanLongitudeDeg: -4.55343205,
      semiMajorAxisRate: 0.00001847,
      eccentricityRate: 0.00007882,
      inclinationRate: -0.00813131,
      ascendingNodeRate: -0.29257343,
      perihelionLongitudeRate: 0.44441088,
      meanLongitudeRate: 19140.30268499,
    },
  },
  {
    id: 'jupiter',
    name: '木星',
    enName: 'JUPITER',
    kind: 'planet',
    radiusKm: 69_911,
    meanDistanceKm: 778_500_000,
    orbitalPeriodDays: 4332.59,
    rotationHours: 9.925,
    axialTiltDeg: 3.13,
    moons: 95,
    meanTempC: -110,
    texture: '/textures/solar/2k_jupiter.jpg',
    color: '#cfa77e',
    description: '太阳系质量最大的行星，质量约为其余七颗行星总和的 2.5 倍。大红斑是持续数百年的反气旋风暴。',
    orbit: {
      semiMajorAxisAU: 5.202887,
      eccentricity: 0.04838624,
      inclinationDeg: 1.30439695,
      ascendingNodeDeg: 100.47390909,
      perihelionLongitudeDeg: 14.72847983,
      meanLongitudeDeg: 34.39644051,
      semiMajorAxisRate: -0.00011607,
      eccentricityRate: -0.00013253,
      inclinationRate: -0.00183714,
      ascendingNodeRate: 0.20469106,
      perihelionLongitudeRate: 0.21252668,
      meanLongitudeRate: 3034.74612775,
    },
  },
  {
    id: 'saturn',
    name: '土星',
    enName: 'SATURN',
    kind: 'planet',
    radiusKm: 58_232,
    meanDistanceKm: 1_432_000_000,
    orbitalPeriodDays: 10_759.22,
    rotationHours: 10.656,
    axialTiltDeg: 26.73,
    moons: 274,
    meanTempC: -140,
    texture: '/textures/solar/2k_saturn.jpg',
    color: '#d8c08d',
    rings: {
      innerRadiusRatio: 1.24,
      outerRadiusRatio: 2.27,
      texture: '/textures/solar/2k_saturn_ring_alpha.png',
    },
    description: '以冰粒与岩屑组成的环系闻名。环的主体半径约 27 万公里，但平均厚度只有约 10 米。',
    orbit: {
      semiMajorAxisAU: 9.53667594,
      eccentricity: 0.05386179,
      inclinationDeg: 2.48566027,
      ascendingNodeDeg: 113.66242448,
      perihelionLongitudeDeg: 92.59887831,
      meanLongitudeDeg: 49.95424423,
      semiMajorAxisRate: -0.0012506,
      eccentricityRate: -0.00050991,
      inclinationRate: 0.00193609,
      ascendingNodeRate: -0.28867794,
      perihelionLongitudeRate: -0.41897216,
      meanLongitudeRate: 1222.49362201,
    },
  },
  {
    id: 'uranus',
    name: '天王星',
    enName: 'URANUS',
    kind: 'planet',
    radiusKm: 25_362,
    meanDistanceKm: 2_867_000_000,
    orbitalPeriodDays: 30_685.4,
    rotationHours: -17.24,
    axialTiltDeg: 97.77,
    moons: 28,
    meanTempC: -195,
    texture: '/textures/solar/2k_uranus.jpg',
    color: '#a9e0e2',
    description: '自转轴几乎倒在轨道面上（97.8°），两极各有约 21 年的极昼与极夜。甲烷让高层大气呈青蓝色。',
    orbit: {
      semiMajorAxisAU: 19.18916464,
      eccentricity: 0.04725744,
      inclinationDeg: 0.77263783,
      ascendingNodeDeg: 74.01692503,
      perihelionLongitudeDeg: 170.9542763,
      meanLongitudeDeg: 313.23810451,
      semiMajorAxisRate: -0.00196176,
      eccentricityRate: -0.00004397,
      inclinationRate: -0.00242939,
      ascendingNodeRate: 0.04240589,
      perihelionLongitudeRate: 0.40805281,
      meanLongitudeRate: 428.48202785,
    },
  },
  {
    id: 'neptune',
    name: '海王星',
    enName: 'NEPTUNE',
    kind: 'planet',
    radiusKm: 24_622,
    meanDistanceKm: 4_515_000_000,
    orbitalPeriodDays: 60_189,
    rotationHours: 16.11,
    axialTiltDeg: 28.32,
    moons: 16,
    meanTempC: -200,
    texture: '/textures/solar/2k_neptune.jpg',
    color: '#557bd5',
    description: '太阳系风速最快的行星，风暴时速可超过 2,000 公里。它也是第一颗先由数学计算预言、再被望远镜找到的行星。',
    orbit: {
      semiMajorAxisAU: 30.06992276,
      eccentricity: 0.00859048,
      inclinationDeg: 1.77004347,
      ascendingNodeDeg: 131.78422574,
      perihelionLongitudeDeg: 44.96476227,
      meanLongitudeDeg: -55.12002969,
      semiMajorAxisRate: 0.00026291,
      eccentricityRate: 0.00005105,
      inclinationRate: 0.00035372,
      ascendingNodeRate: -0.00508664,
      perihelionLongitudeRate: -0.32241464,
      meanLongitudeRate: 218.45945325,
    },
  },
  {
    id: 'pluto',
    name: '冥王星',
    enName: 'PLUTO',
    kind: 'dwarf',
    radiusKm: 1188.3,
    meanDistanceKm: 5_906_400_000,
    orbitalPeriodDays: 90_560,
    rotationHours: -153.3,
    axialTiltDeg: 122.53,
    moons: 5,
    meanTempC: -229,
    texture: '/textures/solar/pluto-color-map.jpg',
    color: '#cdb89e',
    description: '柯伊伯带矮行星。新视野号拍到的“心形”斯普特尼克平原是一片巨大的氮冰冰川。',
    orbit: {
      semiMajorAxisAU: 39.48211675,
      eccentricity: 0.2488273,
      inclinationDeg: 17.14001206,
      ascendingNodeDeg: 110.30393684,
      perihelionLongitudeDeg: 224.06891629,
      meanLongitudeDeg: 238.92903833,
      semiMajorAxisRate: -0.00031596,
      eccentricityRate: 0.0000517,
      inclinationRate: 0.00004818,
      ascendingNodeRate: -0.01183482,
      perihelionLongitudeRate: -0.04062942,
      meanLongitudeRate: 145.20780515,
    },
  },
]

export const SOLAR_BODY_MAP: Record<SolarBodyId, SolarBody> = SOLAR_BODIES.reduce(
  (map, body) => {
    map[body.id] = body
    return map
  },
  {} as Record<SolarBodyId, SolarBody>,
)

export const PLANETS = SOLAR_BODIES.filter((body) => body.kind !== 'star')
export const PLANET_IDS: SolarBodyId[] = PLANETS.map((body) => body.id)

/** 1 儒略日 = 86400 秒；JD 2451545.0 = 2000-01-01 12:00 TT（近似当作 UTC）。 */
export function julianDate(date: Date): number {
  return date.getTime() / 86_400_000 + 2_440_587.5
}

export function centuriesSinceJ2000(date: Date): number {
  return (julianDate(date) - 2_451_545.0) / 36_525
}

function normalizeDeg(value: number): number {
  const result = value % 360
  return result < 0 ? result + 360 : result
}

function normalizeRad(value: number): number {
  const result = value % (Math.PI * 2)
  return result < 0 ? result + Math.PI * 2 : result
}

/** 把轨道根数推进到指定历元。 */
export function orbitalElementsAt(body: SolarBody, date: Date): SolarOrbitElements | null {
  if (!body.orbit) return null
  const t = centuriesSinceJ2000(date)
  const o = body.orbit
  return {
    semiMajorAxisAU: o.semiMajorAxisAU + o.semiMajorAxisRate * t,
    eccentricity: o.eccentricity + o.eccentricityRate * t,
    inclinationDeg: o.inclinationDeg + o.inclinationRate * t,
    ascendingNodeDeg: normalizeDeg(o.ascendingNodeDeg + o.ascendingNodeRate * t),
    perihelionLongitudeDeg: normalizeDeg(o.perihelionLongitudeDeg + o.perihelionLongitudeRate * t),
    meanLongitudeDeg: normalizeDeg(o.meanLongitudeDeg + o.meanLongitudeRate * t),
    semiMajorAxisRate: o.semiMajorAxisRate,
    eccentricityRate: o.eccentricityRate,
    inclinationRate: o.inclinationRate,
    ascendingNodeRate: o.ascendingNodeRate,
    perihelionLongitudeRate: o.perihelionLongitudeRate,
    meanLongitudeRate: o.meanLongitudeRate,
  }
}

/** 牛顿迭代解开普勒方程 M = E - e sinE。 */
export function solveEccentricAnomaly(meanAnomaly: number, eccentricity: number): number {
  const e = normalizeRad(meanAnomaly)
  if (eccentricity < 0.8) {
    let E = e
    for (let i = 0; i < 10; i += 1) {
      const f = E - eccentricity * Math.sin(E) - e
      const fp = 1 - eccentricity * Math.cos(E)
      const step = f / fp
      E -= step
      if (Math.abs(step) < 1e-10) break
    }
    return E
  }
  // 高偏心率（冥王星）用更稳的初值
  let E = Math.PI
  for (let i = 0; i < 18; i += 1) {
    const f = E - eccentricity * Math.sin(E) - e
    const fp = 1 - eccentricity * Math.cos(E)
    const step = f / fp
    E -= step
    if (Math.abs(step) < 1e-10) break
  }
  return E
}

interface OrbitalState {
  /** 日心黄道坐标：x 指向春分点，y 在黄道面内 90° 方向，z 指向黄道北极 */
  x: number
  y: number
  z: number
  /** 日心距，AU */
  radiusAU: number
  /** 真近点角，弧度 */
  trueAnomaly: number
}

function orbitalState(el: SolarOrbitElements, eccentricAnomaly: number): OrbitalState {
  const e = el.eccentricity
  const cosE = Math.cos(eccentricAnomaly)
  const sinE = Math.sin(eccentricAnomaly)
  const xv = el.semiMajorAxisAU * (cosE - e)
  const yv = el.semiMajorAxisAU * Math.sqrt(Math.max(0, 1 - e * e)) * sinE
  const trueAnomaly = Math.atan2(yv, xv)
  const radiusAU = Math.hypot(xv, yv)
  const node = (normalizeDeg(el.ascendingNodeDeg) * Math.PI) / 180
  const inclination = (el.inclinationDeg * Math.PI) / 180
  const argumentOfPerihelion = ((normalizeDeg(el.perihelionLongitudeDeg) - normalizeDeg(el.ascendingNodeDeg)) * Math.PI) / 180
  const u = trueAnomaly + argumentOfPerihelion
  const cosO = Math.cos(node)
  const sinO = Math.sin(node)
  const cosU = Math.cos(u)
  const sinU = Math.sin(u)
  const cosI = Math.cos(inclination)
  const sinI = Math.sin(inclination)
  return {
    x: radiusAU * (cosO * cosU - sinO * sinU * cosI),
    y: radiusAU * (sinO * cosU + cosO * sinU * cosI),
    z: radiusAU * sinU * sinI,
    radiusAU,
    trueAnomaly,
  }
}

/**
 * 当前日心位置（AU）。返回 Three.js 友好的 [x, y, z]：
 * 黄道面映射到 XZ 平面，Y 指向黄道北极，便于俯视太阳系。
 */
export function bodyPositionAU(body: SolarBody, date: Date): [number, number, number] {
  const el = orbitalElementsAt(body, date)
  if (!el) return [0, 0, 0]
  const meanAnomaly = ((normalizeDeg(el.meanLongitudeDeg) - normalizeDeg(el.perihelionLongitudeDeg)) * Math.PI) / 180
  const E = solveEccentricAnomaly(meanAnomaly, el.eccentricity)
  const state = orbitalState(el, E)
  return [state.x, state.z, -state.y]
}

/** 轨道全周采样（AU），用于画真实椭圆轨道。 */
export function orbitPathAU(body: SolarBody, date: Date, samples = 256): [number, number, number][] {
  const el = orbitalElementsAt(body, date)
  if (!el) return [[0, 0, 0]]
  const points: [number, number, number][] = []
  for (let i = 0; i <= samples; i += 1) {
    const E = (i / samples) * Math.PI * 2
    const state = orbitalState(el, E)
    points.push([state.x, state.z, -state.y])
  }
  return points
}

/** 当前日心距（AU），用于资料卡。 */
export function currentDistanceAU(body: SolarBody, date: Date): number {
  const [x, y, z] = bodyPositionAU(body, date)
  return Math.hypot(x, y, z)
}

/** 近日点、远日点（AU）。 */
export function orbitApsis(body: SolarBody): { perihelionAU: number; aphelionAU: number } {
  if (!body.orbit) return { perihelionAU: 0, aphelionAU: 0 }
  return {
    perihelionAU: body.orbit.semiMajorAxisAU * (1 - body.orbit.eccentricity),
    aphelionAU: body.orbit.semiMajorAxisAU * (1 + body.orbit.eccentricity),
  }
}

/** 供 UI 使用的类型名。 */
export function bodyKindLabel(body: SolarBody): string {
  if (body.kind === 'star') return '恒星'
  if (body.kind === 'dwarf') return '矮行星'
  return '行星'
}
