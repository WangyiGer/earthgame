import * as THREE from 'three'

/**
 * 程序化模型共享 PBR 细节贴图（GIMP 3.2 生成，1024²，中性可平铺）
 * ----------------------------------------------------------------
 * public/textures/detail/ 下四张图由 Lead 用 GIMP 批处理生成：
 *   detail_albedo.png    浅灰装甲 + 板缝 + 铆钉 + 微污渍（sRGB，作 map 轻微乘色）
 *   detail_normal.png    板缝法线（线性数据图）
 *   detail_roughness.png 板缝/微粗糙度变化（线性数据图，roughnessMap 只取 G 通道）
 *   detail_orm.png       R=AO(纯白) G=roughness B=metalness（本文件用不到，留给后期）
 *
 * 设计约束（「克制第一」）：
 *  - 模块级 TextureLoader 一次性加载，浏览器缓存命中后各 repeat 档共用一次网络请求；
 *  - 加载失败静默回退：onError 不抛错、不弹错，材质退回纯色（模型不变暗不消失）；
 *  - albedo 必须 SRGBColorSpace，normal/roughness 保持线性（NoColorSpace）；
 *  - RepeatWrapping + anisotropy=8，降低远景板缝的莫尔条纹；
 *  - repeat 按几何尺寸分档（大塔身 2，小件 1），同一档共享同一批纹理实例。
 *
 * 用法（material 辅助函数内直接展开）：
 *   <meshStandardMaterial color="#b8bec6" {...detailProps(1, 0.3)} />
 */

const DETAIL_BASE = '/textures/detail'

const loader = new THREE.TextureLoader()

/**
 * albedo 对比度重整曲线（sRGB 值域，逐通道 LUT）：out = 1 - (1-in)^1.6
 *  - 板缝暗线 0.66 → 0.82、底色 0.92 → 0.98，近看仍有板缝/铆钉
 *  - 整体乘色压到 ~0.98，线性亮度只降约 6%（原始贴图直接乘会让灰白装甲变暗 ~20%）
 *  - 顺带把贴图轻微冷色偏（B/R 1.05）收敛到 ~1.02，不改变模型色调
 * 若画布不可用（如非浏览器环境）直接跳过，退回原图，绝不阻塞渲染。
 */
const ALBEDO_MIDTONE_LIFT = 1.6

function liftAlbedo(tex: THREE.Texture, image: unknown) {
  if (typeof document === 'undefined' || !image) return
  const img = image as HTMLImageElement
  try {
    const canvas = document.createElement('canvas')
    canvas.width = img.width
    canvas.height = img.height
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.drawImage(img, 0, 0)
    const data = ctx.getImageData(0, 0, canvas.width, canvas.height)
    const px = data.data
    const lut = new Uint8ClampedArray(256)
    for (let i = 0; i < 256; i++) lut[i] = 255 * (1 - Math.pow(1 - i / 255, ALBEDO_MIDTONE_LIFT))
    for (let i = 0; i < px.length; i += 4) {
      px[i] = lut[px[i]]
      px[i + 1] = lut[px[i + 1]]
      px[i + 2] = lut[px[i + 2]]
    }
    ctx.putImageData(data, 0, 0)
    tex.image = canvas
    tex.needsUpdate = true
  } catch {
    /* 保留原图即可 */
  }
}

/** 单张细节贴图加载：失败时保持空 image（等价纯色回退），绝不抛出/阻塞 */
function loadDetail(url: string, colorSpace: THREE.ColorSpace, onReady?: (tex: THREE.Texture, image: unknown) => void): THREE.Texture {
  let tex: THREE.Texture
  try {
    tex = loader.load(
      url,
      (loaded) => onReady?.(loaded, loaded.image),
      undefined,
      () => {
        /* 静默回退：贴图缺失时该材质按纯色渲染，不影响构建与游戏流程 */
      },
    )
  } catch {
    tex = new THREE.Texture()
  }
  tex.colorSpace = colorSpace
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.anisotropy = 8
  return tex
}

interface DetailSet {
  albedo: THREE.Texture
  normal: THREE.Texture
  roughness: THREE.Texture
}

/** 按 repeat 档位缓存纹理实例（repeat 是 Texture 属性，不能跨档共用） */
const setCache = new Map<number, DetailSet>()

function detailSet(repeat: number): DetailSet {
  const key = Math.max(0.25, Math.round(repeat * 100) / 100)
  const hit = setCache.get(key)
  if (hit) return hit
  const make = (file: string, colorSpace: THREE.ColorSpace, onReady?: (tex: THREE.Texture, image: unknown) => void) => {
    const t = loadDetail(`${DETAIL_BASE}/${file}`, colorSpace, onReady)
    // repeat 按档位写死；偏移 0，四边可平铺
    t.repeat.set(key, key)
    return t
  }
  const set: DetailSet = {
    albedo: make('detail_albedo.png', THREE.SRGBColorSpace, liftAlbedo),
    normal: make('detail_normal.png', THREE.NoColorSpace),
    roughness: make('detail_roughness.png', THREE.NoColorSpace),
  }
  setCache.set(key, set)
  return set
}

/** normalScale 小对象缓存，避免每次渲染分配 Vector2 */
const normalScaleCache = new Map<number, THREE.Vector2>()

function normalScaleVec(scale: number): THREE.Vector2 {
  const key = Math.round(scale * 100) / 100
  let v = normalScaleCache.get(key)
  if (!v) {
    v = new THREE.Vector2(key, key)
    normalScaleCache.set(key, v)
  }
  return v
}

export interface DetailSurfaceProps {
  map?: THREE.Texture
  normalMap: THREE.Texture
  normalScale: THREE.Vector2
  roughnessMap: THREE.Texture
}

/**
 * 细节材质 props：可直接展开进 <meshStandardMaterial>。
 * @param repeat      平铺次数（大塔身 2，小件 1；按 UV 面铺满计算）
 * @param normalScale 法线强度（克制默认 0.3，避免板缝法线过硬）
 * @param withAlbedo  是否叠加 albedo 乘色（默认开；白色装甲若显得发暗可传 false 只留法线/粗糙度）
 */
export function detailProps(repeat = 2, normalScale = 0.3, withAlbedo = true): DetailSurfaceProps {
  const set = detailSet(repeat)
  return {
    ...(withAlbedo ? { map: set.albedo } : {}),
    normalMap: set.normal,
    normalScale: normalScaleVec(normalScale),
    roughnessMap: set.roughness,
  }
}
