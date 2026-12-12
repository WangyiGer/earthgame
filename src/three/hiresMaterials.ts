import * as THREE from 'three'

/**
 * 用户高模（u01–u07）运行时材质补强
 * =================================================================
 * 背景：`enhanceModelMaterials` 只给 6 个 studio 内置资产（base-station /
 * dish-tall / shuttle / solar-sail / viking / rassor）登记了 profile；u01–u07
 * 走默认路径。其中 u06/u07 只烘焙了 baseColor 一张贴图（无 metallicRoughness、
 * 无 normal），GLB 内 metallicFactor=0、roughnessFactor=1 → 远景/侧光下整片
 * 死哑光发灰、光照平淡；u04 贴图齐全但基色偏闷，环境反射偏弱。
 *
 * 本模块职责（全部按 assetId 显式 profile 分组，不碰其它模型）：
 *  1. 对缺通道的高模补合理 metalness / roughness 区间与共享细节法线强度；
 *  2. 按 profile 设定环境反射强度，给 grazing 角度留出菲涅尔高光层次；
 *  3. 贴图齐全的资产不覆盖固有色 / 贴图 / MR 通道，只做轻度环境反射微调。
 *
 * 回滚：把 `HIRES_MATERIALS_ENABLED` 置 false（或在调用处去掉
 * `applyHiresMaterialTuning`），即完全回到 `enhanceModelMaterials` 既有行为；
 * 本模块不修改 `enhanceModelMaterials` 对非 u0X 资产的默认表现。
 */

/** 总开关：false 时补强逻辑整体短路 */
export const HIRES_MATERIALS_ENABLED = true

/** 体量分级：同时供材质倾向与施工灰模分级使用 */
export type HiresTier = 'tower' | 'block' | 'slab'

export interface HiresMaterialProfile {
  /** 体量分级（细长塔 / 块体 / 板墙厂房） */
  tier: HiresTier
  /** 贴图通道实况：full-pbr = baseColor+MR+normal；color-only = 仅 baseColor */
  channels: 'full-pbr' | 'color-only'
  /**
   * color-only 材质的金属度默认值。
   * 工业涂装金属区间 0.22–0.38：0 偏哑光塑料感，1 偏镜面镀铬。
   */
  metalness: number
  /**
   * color-only 材质的粗糙度默认值。
   * 0.45–0.62：保留哑光基底但避免 rgh=1 的黏土死灰；高光带可辨。
   */
  roughness: number
  /** 环境反射强度（影棚 IBL 下的高光/菲涅尔层次；主场景无 IBL 时不产生副作用） */
  envMapIntensity: number
  /** 缺 normalMap 时共享细节法线强度（0.10 为既有默认；缺通道资产略提至 0.16） */
  detailNormalScale: number
  /** 贴图齐全时是否允许轻调 envMapIntensity（不动贴图与固有色） */
  tuneEnvOnMap: boolean
}

/**
 * u01–u07 材质 profile 表（取值依据见 docs/高模视觉-材质与灰模-20261127.md）。
 * 新增高模在此登记；未登记的 assetId 直接跳过，保持 enhance 默认路径。
 */
export const HIRES_MATERIAL_PROFILES: Record<string, HiresMaterialProfile> = {
  u01: {
    tier: 'block',
    channels: 'full-pbr',
    metalness: 0.3,
    roughness: 0.5,
    envMapIntensity: 1.05,
    detailNormalScale: 0.1,
    tuneEnvOnMap: false,
  },
  u02: {
    tier: 'slab',
    channels: 'full-pbr',
    metalness: 0.3,
    roughness: 0.5,
    envMapIntensity: 1.05,
    detailNormalScale: 0.1,
    tuneEnvOnMap: false,
  },
  u03: {
    tier: 'tower',
    channels: 'full-pbr',
    metalness: 0.3,
    roughness: 0.5,
    envMapIntensity: 1.05,
    detailNormalScale: 0.1,
    tuneEnvOnMap: false,
  },
  u04: {
    tier: 'block',
    channels: 'full-pbr',
    metalness: 0.32,
    roughness: 0.48,
    envMapIntensity: 1.12,
    detailNormalScale: 0.1,
    tuneEnvOnMap: true,
  },
  u05: {
    tier: 'slab',
    channels: 'full-pbr',
    metalness: 0.3,
    roughness: 0.5,
    envMapIntensity: 1.05,
    detailNormalScale: 0.1,
    tuneEnvOnMap: false,
  },
  u06: {
    tier: 'block',
    channels: 'color-only',
    metalness: 0.22,
    roughness: 0.55,
    envMapIntensity: 0.95,
    detailNormalScale: 0.16,
    tuneEnvOnMap: false,
  },
  u07: {
    tier: 'tower',
    channels: 'color-only',
    metalness: 0.2,
    roughness: 0.58,
    envMapIntensity: 0.95,
    detailNormalScale: 0.16,
    tuneEnvOnMap: false,
  },
}

export interface HiresMaterialTuningOptions {
  assetId: string
  /** 共享细节法线（与 enhanceModelMaterials 同源）；可空 */
  detailNormal?: THREE.Texture | null
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v))

/**
 * 在 `enhanceModelMaterials` 之后执行的高模专属微调。
 * 就地修改克隆场景材质；只处理 profile 命中的 assetId，未命中直接返回。
 */
export function applyHiresMaterialTuning(root: THREE.Object3D, opts: HiresMaterialTuningOptions): void {
  if (!HIRES_MATERIALS_ENABLED) return
  const profile = HIRES_MATERIAL_PROFILES[opts.assetId]
  if (!profile) return

  const seen = new Set<THREE.Material>()
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh
    if (!mesh.isMesh || !mesh.geometry) return
    const raw = mesh.material as THREE.Material | THREE.Material[] | undefined
    if (!raw) return
    const mats = Array.isArray(raw) ? raw : [raw]

    for (const mat of mats) {
      if (!mat || seen.has(mat)) continue
      seen.add(mat)
      const std = mat as THREE.MeshStandardMaterial
      if (!std.isMeshStandardMaterial) continue

      // 远景 LOD 剪影代理：无贴图、无 UV、无 MR/normal —— 保持既有灰剪影，不调金属度/粗糙度
      const hasUv = !!mesh.geometry.attributes?.uv
      const isProxy = !std.map && !std.normalMap && !std.metalnessMap && !hasUv
      if (isProxy) continue

      // 环境反射强度：贴图齐全的资产仅在 tuneEnvOnMap 时轻调；color-only 一律走 profile
      if (profile.tuneEnvOnMap || !std.map) {
        std.envMapIntensity = profile.envMapIntensity
      }

      if (profile.channels === 'color-only') {
        // 只补缺通道资产的 PBR 区间；有 MR 贴图的材质不覆盖因子
        if (!std.metalnessMap) std.metalness = clamp01(profile.metalness)
        if (!std.roughnessMap) std.roughness = clamp01(profile.roughness)
      }

      // 缺 normalMap 且有 UV：补强共享细节法线（强度按 profile；LOD 无 UV 已在上面排除）
      if (!std.normalMap && opts.detailNormal && hasUv) {
        std.normalMap = opts.detailNormal
        std.normalScale = new THREE.Vector2(profile.detailNormalScale, profile.detailNormalScale)
      }

      std.needsUpdate = true
    }
  })
}
