import * as THREE from 'three'

/**
 * 火箭 / 地面 PBR 贴图（Poly Haven CC0：metal_plate、gray_rocks，已重编码为基线 JPEG）
 * ---------------------------------------------------------------------------
 * 设计约束与既有 `SurfaceTextures.ts` 一致：
 *  - 模块级 TextureLoader 一次性加载，同一 (文件, 色彩空间, repeat) 组合只请求一次；
 *  - 失败静默回退：贴图缺失时材质按纯色渲染，不抛错、不阻塞；
 *  - albedo 必须 sRGB，normal / roughness 保持线性（NoColorSpace）；
 *  - repeat 是 Texture 属性，不同平铺档必须各持一份实例，否则会互相覆盖。
 */

const ROCKET_BASE = '/textures/rocket'
const GROUND_BASE = '/textures/ground'

const loader = new THREE.TextureLoader()
const cache = new Map<string, THREE.Texture>()

interface TexOpt {
  base?: string
  srgb?: boolean
  repeatX?: number
  repeatY?: number
  anisotropy?: number
  /** true → ClampToEdge（不平铺的大图必须开，否则 UV 落在 0/1 时会跨到对边） */
  clamp?: boolean
}

function tex(file: string, opt: TexOpt = {}): THREE.Texture {
  const { base = ROCKET_BASE, srgb = false, repeatX = 1, repeatY = repeatX, anisotropy = 8, clamp = false } = opt
  const key = `${base}/${file}|${srgb}|${repeatX}|${repeatY}|${clamp ? 'c' : 'r'}`
  const hit = cache.get(key)
  if (hit) return hit
  const t = loader.load(
    `${base}/${file}`,
    undefined,
    undefined,
    () => {
      /* 静默回退：贴图缺失时该材质按纯色渲染 */
    },
  )
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace
  if (clamp) {
    t.wrapS = THREE.ClampToEdgeWrapping
    t.wrapT = THREE.ClampToEdgeWrapping
  } else {
    t.wrapS = THREE.RepeatWrapping
    t.wrapT = THREE.RepeatWrapping
  }
  t.repeat.set(repeatX, repeatY)
  t.anisotropy = anisotropy
  cache.set(key, t)
  return t
}

export interface PbrSet {
  map?: THREE.Texture
  normalMap: THREE.Texture
  roughnessMap: THREE.Texture
}

/**
 * 箭体蒙皮：分块钢板（环缝 + 纵缝 + 铆钉 + 油污流痕）。
 * 这套图由 `scripts/gen-phase4-tex.mjs` 程序化生成，而不是拿 Poly Haven 的
 * metal_plate —— 后者是菱形花纹钢板（防滑踏板），铺在圆柱箭体上会被读成橡胶垫。
 * @param ru 环向平铺次数（圆柱 UV 的 u 绕一圈）
 * @param rv 纵向平铺次数
 */
export function hullMaps(ru = 3, rv = 4): PbrSet {
  return {
    map: tex('hull_albedo.jpg', { srgb: true, repeatX: ru, repeatY: rv, anisotropy: 8 }),
    normalMap: tex('hull_normal.jpg', { repeatX: ru, repeatY: rv, anisotropy: 8 }),
    roughnessMap: tex('hull_rough.jpg', { repeatX: ru, repeatY: rv, anisotropy: 8 }),
  }
}

/** 涂装贴花（透明 PNG）：UEG 标识 + 警示条纹 + 临边标识 */
export function liveryMap(): THREE.Texture {
  const key = 'livery'
  const hit = cache.get(key)
  if (hit) return hit
  const t = loader.load('/textures/rocket/livery.png', undefined, undefined, () => {
    /* 静默回退：缺失时贴花层透明不可见 */
  })
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  cache.set(key, t)
  return t
}

/** 发动机裙 / 喷管等暗金属件：保留原始深色锈板，更密的平铺，读作铸件而非装甲 */
export function darkMetalMaps(ru = 4, rv = 2): PbrSet {
  return {
    map: tex('metal_plate_diff.jpg', { srgb: true, repeatX: ru, repeatY: rv }),
    normalMap: tex('metal_plate_nor.jpg', { repeatX: ru, repeatY: rv }),
    roughnessMap: tex('metal_plate_rough.jpg', { repeatX: ru, repeatY: rv }),
  }
}

/** 月面碎石：颜色图 + 法线 + 粗糙度 + 置换。
 *  repeat=60 → 每块 220/60≈3.7 单位，接近玩家眼高尺度的碎石，而不是被拉成软斑。 */
export function groundMaps(repeat = 60): {
  map: THREE.Texture
  normalMap: THREE.Texture
  roughnessMap: THREE.Texture
  displacementMap: THREE.Texture
} {
  return {
    map: tex('rock_diff.jpg', { base: GROUND_BASE, srgb: true, repeatX: repeat, repeatY: repeat, anisotropy: 8 }),
    normalMap: tex('rock_nor.jpg', { base: GROUND_BASE, repeatX: repeat, repeatY: repeat, anisotropy: 4 }),
    roughnessMap: tex('rock_rough.jpg', { base: GROUND_BASE, repeatX: repeat, repeatY: repeat, anisotropy: 4 }),
    // 置换用低一倍频的平铺：顶点间距 1 单位，高频置换只会产生锯齿
    displacementMap: tex('rock_disp.jpg', { base: GROUND_BASE, repeatX: repeat / 8, repeatY: repeat / 8, anisotropy: 4 }),
  }
}

/**
 * 电影质感重工业场坪（G3+ 材质替换）
 * ---------------------------------------------------------------------------
 * 原型为用户「圆形图」`电影还原工坊/贴图库/ground_plan.png` + `terrain_splat.png`
 * 的浅蓝灰压实场坪 / 环形跑道 / 黄黑警示条。由 `scripts/gen-industrial-ground.mjs`
 * 生成的 2048² 无缝平铺 PBR：压实月壤细颗粒 + 流纹 + 车辙 + 防滑钢板拼接带
 * （板缝 / 铆钉 / 菱形防滑纹）+ 黄黑警示条 + 工程刻度 + 冷光车道虚线。
 *
 * 与 `groundMaps()` 的「低模碎石路面」互斥；旧函数保留，便于一行回退。
 * 多出的 metalnessMap 让钢板区呈金属、混凝土区呈非金属，共用同一材质。
 * @param repeat 全图 220 单位上的平铺次数；8 → 每张贴图 27.5 单位
 */
export function industrialGroundMaps(repeat = 8): PbrSet & { metalnessMap: THREE.Texture } {
  return {
    map: tex('industrial_albedo.jpg', { base: GROUND_BASE, srgb: true, repeatX: repeat, repeatY: repeat, anisotropy: 8 }),
    normalMap: tex('industrial_normal.jpg', { base: GROUND_BASE, repeatX: repeat, repeatY: repeat, anisotropy: 8 }),
    roughnessMap: tex('industrial_rough.jpg', { base: GROUND_BASE, repeatX: repeat, repeatY: repeat, anisotropy: 8 }),
    metalnessMap: tex('industrial_metal.jpg', { base: GROUND_BASE, repeatX: repeat, repeatY: repeat, anisotropy: 8 }),
  }
}

/**
 * 月壤 + 车辙双层贴图（2026-11-08，`scripts/gen-lunar-regolith.mjs` 生成）
 * ---------------------------------------------------------------------------
 * 两层分工，解决「一张平铺图必然出重复格」与「一张大图近景糊」的矛盾：
 *
 *   micro（2048²，repeat=16 → 13.75m/张、0.67cm/texel）
 *     母壤颗粒、微陨坑、细砂；absolute albedo（sRGB）+ normal + roughness。
 *   macro（2048²，repeat=1 → 整块 220m、10.7cm/texel）
 *     车辙网络、主干道、转弯弧、翻起土棱；
 *     albedo 存成**乘性色偏**（128 = 1.0，线性加载），shader 里 `2.0 * sample`。
 *
 * 双层在 `LunaTerrain` 的 onBeforeCompile 里合成，不走第二张几何。
 * @param repeat micro 层在 220m 地形上的平铺次数（16 → 13.75m）
 */
export interface LunarGroundMaps {
  map: THREE.Texture
  normalMap: THREE.Texture
  roughnessMap: THREE.Texture
  macroAlbedo: THREE.Texture
  macroNormal: THREE.Texture
  macroRoughness: THREE.Texture
  /** micro 的平铺次数，shader 里用 1/microRepeat 把 uv 还原成宏层 uv */
  microRepeat: number
}

export function lunarGroundMaps(repeat = 16, anisotropy = 8): LunarGroundMaps {
  const m = { base: GROUND_BASE, repeatX: repeat, repeatY: repeat, anisotropy }
  // 宏层不平铺：必须 ClampToEdge，否则 UV 落在 0/1 时双线性会跨到对边，接缝处出现车辙错位
  const one = { base: GROUND_BASE, repeatX: 1, repeatY: 1, anisotropy, clamp: true }
  return {
    map: tex('lunar_micro_albedo.jpg', { ...m, srgb: true }),
    normalMap: tex('lunar_micro_normal.jpg', m),
    roughnessMap: tex('lunar_micro_rough.jpg', m),
    // 乘性色偏：线性加载，绝不能走 sRGB 解码（0.502 会被解成 0.216，整车辙变黑）
    macroAlbedo: tex('lunar_macro_albedo.jpg', one),
    macroNormal: tex('lunar_macro_normal.jpg', one),
    macroRoughness: tex('lunar_macro_rough.jpg', one),
    microRepeat: repeat,
  }
}

/**
 * 远景月面盘专用：同一张 micro 母壤图，换成大平铺档。
 * ---------------------------------------------------------------------------
 * `FarPlain` 是一块铺到 1100m 的圆环，uv 按 ±1100 归一化（0..1）。
 * 要用 13.75m 的母壤颗粒，repeat 必须是 2200/13.75 = 160。
 * 单独开一个函数而不是 `lunarGroundMaps(160)`：后者会顺带建出 3 张用不到的宏层图。
 * 文件与 micro 共用浏览器缓存，不会二次下载。
 */
export function lunarMicroMaps(repeat = 160): { map: THREE.Texture; normalMap: THREE.Texture; roughnessMap: THREE.Texture } {
  const o = { base: GROUND_BASE, repeatX: repeat, repeatY: repeat, anisotropy: 4 }
  return {
    map: tex('lunar_micro_albedo.jpg', { ...o, srgb: true }),
    normalMap: tex('lunar_micro_normal.jpg', o),
    roughnessMap: tex('lunar_micro_rough.jpg', o),
  }
}

/**
 * 核心区「圆形场坪」PBR —— 用户「圆形图」原型，单张、**不平铺**
 * ---------------------------------------------------------------------------
 * 由 `scripts/gen-landing-pad-pbr.mjs` 以 `ground_plan.png` 的像素构图为唯一
 * 来源生成 2048² 四图：同心圆深色基座 / X 形黄黑虚线放射车道 / 环形跑道 /
 * 圆形停机位 / 右侧矩形装卸平台 / 外围压实月壤流纹，并增强防滑钢板、板缝、
 * 铆钉、车辙的重工业质感。
 *
 * 与 `industrialGroundMaps()` 的关键区别（2026-11-06 视觉诊断）：
 *   外围 LunaTerrain 是「横向平铺跑道 + 钢板带」repeat=16；核心区若也挂同一张
 *   图但 repeat=4、UV 原点 (0,-6)，两层近似图案会以不同相位叠加，互相糊成
 *   「均匀细纹」，而且把用户最在意的中央圆形场坪构图彻底丢了。
 *   本套 repeat=1，LunaLandingPad 的 PlaneGeometry UV 严格落在 0..1，
 *   等价于 ClampToEdge —— 一张图就是一整座圆形场坪，两层图案互不相同。
 *
 * 注意：`tex()` 固定 RepeatWrapping，但 repeat=1 时 UV 不越界，不会产生第二次平铺。
 * @returns 四张贴图，供 `LunaLandingPad` 的 meshStandardMaterial 使用
 */
export function padGroundMaps(): PbrSet & { metalnessMap: THREE.Texture } {
  const o = { base: GROUND_BASE, repeatX: 1, repeatY: 1, anisotropy: 8 }
  return {
    map: tex('pad_albedo.jpg', { ...o, srgb: true }),
    normalMap: tex('pad_normal.jpg', o),
    roughnessMap: tex('pad_rough.jpg', o),
    metalnessMap: tex('pad_metal.jpg', o),
  }
}

/**
 * 月岩 PBR（Poly Haven CC0 `gray_rocks`，1024² 三图，已随项目入库）。
 * 给 LunaScatter 的外围月岩用：albedo 提供真实岩面斑驳，normal 伪造表面凹凸，
 * roughness 区分风化面与新鲜断面；配合细分几何替代原先的「纯色 flatShading 塑料块」。
 * @param repeat 球面 UV 平铺次数（小石块用更大值避免纹理被拉成大片）
 */
export function moonRockMaps(repeat = 2): { map: THREE.Texture; normalMap: THREE.Texture; roughnessMap: THREE.Texture } {
  return {
    map: tex('rock_diff.jpg', { base: GROUND_BASE, srgb: true, repeatX: repeat, repeatY: repeat }),
    normalMap: tex('rock_nor.jpg', { base: GROUND_BASE, repeatX: repeat, repeatY: repeat }),
    roughnessMap: tex('rock_rough.jpg', { base: GROUND_BASE, repeatX: repeat, repeatY: repeat }),
  }
}

/** 细长体（喷管、逃逸塔）用低平铺，避免纹理被拉成条纹 */
export const hullMapsFine = () => hullMaps(2, 1)
