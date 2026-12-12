import * as THREE from 'three'
import { getDetailNormalTexture } from './studioTextures'

/**
 * GLB 材质运行时增强（不覆盖美术贴图/自发光，只做规范化与补光信息）
 * ----------------------------------------------------------------
 * 背景：NASA 公共领域 glb 的导出质量参差不齐——部分材质 baseColor 贴图缺失、
 * metalness/roughness 残留导出默认值、贴图 colorSpace 未标注、缺 normalMap。
 * 这里统一做「运行时材质整理」，配合展示间 RoomEnvironment 环境反射，
 * 让 29 个真实模型在影棚里拥有统一的 PBR 响应，而不是死灰塑料。
 *
 * 只读/规范化，不生成、不替换任何美术贴图（除共享的微弱细节法线）；
 * 后续外部管线替换 glb（GIMP 增强贴图）时本逻辑依然兼容。
 */

export interface MaterialProfile {
  /** 无 baseColorTexture 时的基色（陶瓷/喷漆金属的灰白系） */
  tint?: string
  metalness?: number
  roughness?: number
  envMapIntensity?: number
  emissive?: string
  emissiveIntensity?: number
}

/** 已知缺 baseColorTexture 的模型材质整理表（按 asset.id） */
export const MATERIAL_PROFILES: Record<string, MaterialProfile> = {
  'base-station': { tint: '#c8d2dc', metalness: 0.38, roughness: 0.52, envMapIntensity: 0.85 },
  'dish-tall': { tint: '#bcc9d5', metalness: 0.42, roughness: 0.44, envMapIntensity: 0.9 },
  shuttle: { tint: '#e2eaf2', metalness: 0.24, roughness: 0.46, envMapIntensity: 0.95 },
  'solar-sail': { tint: '#cfe6f2', metalness: 0.45, roughness: 0.4, emissive: '#0f2e3f', emissiveIntensity: 0.3, envMapIntensity: 0.95 },
  viking: { tint: '#cfd8e1', metalness: 0.34, roughness: 0.48, envMapIntensity: 0.9 },
  rassor: { tint: '#b9c2cc', metalness: 0.4, roughness: 0.46, envMapIntensity: 0.9 },
}

export interface MaterialFixOptions {
  /** hive asset id（可选，用于上面的 profile） */
  assetId?: string
  /** 渲染器支持的最大各向异性（会与 8 取小） */
  maxAnisotropy?: number
  /** 环境反射强度（有贴图的模型 1.0~1.2） */
  envMapIntensity?: number
  /** 共享细节法线（缺 normalMap 的材质补微弱起伏） */
  detailNormal?: THREE.Texture | null
  /** 细节法线强度 */
  detailNormalScale?: number
}

const SRGB_TEXTURE_KEYS = ['map', 'emissiveMap', 'specularColorMap', 'sheenColorMap'] as const
const LINEAR_TEXTURE_KEYS = ['normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'alphaMap'] as const

function isStandardMaterial(mat: THREE.Material): mat is THREE.MeshStandardMaterial {
  return (mat as THREE.MeshStandardMaterial).isMeshStandardMaterial === true
}

function texturePass(mat: THREE.Material, anisotropy: number): void {
  for (const key of SRGB_TEXTURE_KEYS) {
    const tex = (mat as unknown as Record<string, THREE.Texture | null | undefined>)[key]
    if (!tex) continue
    if (tex.colorSpace !== THREE.SRGBColorSpace) {
      tex.colorSpace = THREE.SRGBColorSpace
      tex.needsUpdate = true
    }
    tex.anisotropy = anisotropy
  }
  for (const key of LINEAR_TEXTURE_KEYS) {
    const tex = (mat as unknown as Record<string, THREE.Texture | null | undefined>)[key]
    if (tex) tex.anisotropy = anisotropy
  }
}

/** 遍历 glb 场景，规范化材质与阴影标记（就地修改） */
export function enhanceModelMaterials(root: THREE.Object3D, opts: MaterialFixOptions = {}): void {
  const {
    assetId,
    maxAnisotropy = 8,
    envMapIntensity = 1.05,
    detailNormal = null,
    detailNormalScale = 0.11,
  } = opts
  const profile = assetId ? MATERIAL_PROFILES[assetId] : undefined
  const anisotropy = THREE.MathUtils.clamp(maxAnisotropy || 8, 1, 8)
  const seen = new Set<THREE.Material>()

  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh & { isSkinnedMesh?: boolean; isInstancedMesh?: boolean }
    if (!mesh.isMesh && !mesh.isSkinnedMesh && !mesh.isInstancedMesh) return
    mesh.castShadow = true
    mesh.receiveShadow = true
    const raw = mesh.material as THREE.Material | THREE.Material[] | undefined
    if (!raw) return
    const mats = Array.isArray(raw) ? raw : [raw]
    const hasVertexColors = !!mesh.geometry?.attributes?.color

    for (const mat of mats) {
      if (!mat || seen.has(mat)) continue
      seen.add(mat)

      if (hasVertexColors && 'vertexColors' in mat && !(mat as THREE.MeshStandardMaterial).vertexColors) {
        // gltf COLOR_0 已由 Loader 处理；这里只兜底，避免出现纯顶点色模型被忽略
        ;(mat as THREE.MeshStandardMaterial).vertexColors = true
      }

      texturePass(mat, anisotropy)

      if (!isStandardMaterial(mat)) continue
      mat.envMapIntensity = envMapIntensity

      if (!mat.map) {
        // —— 无 baseColorTexture：用材质参数整理，保证不死灰 ——
        if (!mat.color) mat.color = new THREE.Color('#c8d2dc')
        if (mat.color.getHex() === 0x000000) mat.color.set('#2a3742')
        const isDefaultGray =
          mat.color.getHex() === 0xffffff ||
          mat.color.getHex() === 0x666666 ||
          mat.color.getHex() === 0x404040
        if (profile?.tint && isDefaultGray) mat.color = new THREE.Color(profile.tint)
        if (mat.metalness > 0.55 && !mat.metalnessMap) mat.metalness = 0.4
        if (mat.roughness < 0.35 && !mat.roughnessMap) mat.roughness = 0.45
        if (profile?.metalness != null) mat.metalness = profile.metalness
        if (profile?.roughness != null) mat.roughness = profile.roughness
        if (profile?.emissive) {
          mat.emissive = new THREE.Color(profile.emissive)
          mat.emissiveIntensity = profile.emissiveIntensity ?? 0.3
        }
        // 纯参数模型把环境反射压一点，避免大面积纯高光失真
        mat.envMapIntensity = Math.min(envMapIntensity, profile?.envMapIntensity ?? 0.85)
      }

      // —— 缺失 normalMap 的材质补共享细节法线（仅限有 UV 的几何）——
      if (!mat.normalMap && detailNormal && mesh.geometry?.attributes?.uv) {
        mat.normalMap = detailNormal
        mat.normalScale = new THREE.Vector2(detailNormalScale, detailNormalScale)
      }

      // 贴图变更后需要重编译 shader
      mat.needsUpdate = true
    }
  })
}

/** 便捷入口：拿共享细节法线（避免各模型重复 import 生成函数） */
export function sharedDetailNormal(): THREE.Texture {
  return getDetailNormalTexture()
}

/**
 * 月面基地建筑专用一次性增强（T2-31）
 * ----------------------------------------------------------------
 * 原函数在 2026-12-12 坏块中丢失，本版按 FacilityMarkers 的调用契约重写：
 * 只做两件事 —— 给缺法线的材质补共享细节法线、把金属度收敛到月面 IBL
 * 能托起的量级（无 envMap 时 >0.85 的金属在月夜会渲成黑块）。
 * 幂等：每个 Object3D 只处理一次（userData.__lunaBaseDetail）。
 */
export function enhanceLunaBaseDetail(root: THREE.Object3D): void {
  if (!root) return
  const marker = root.userData as { __lunaBaseDetail?: boolean }
  if (marker.__lunaBaseDetail) return
  marker.__lunaBaseDetail = true

  const detail = sharedDetailNormal()
  root.traverse((o) => {
    const mesh = o as THREE.Mesh
    if (!mesh.isMesh) return
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
    for (const m of mats) {
      const std = m as THREE.MeshStandardMaterial
      if (!std || !('isMeshStandardMaterial' in std) || !std.isMeshStandardMaterial) continue
      if (!std.normalMap) {
        std.normalMap = detail
        std.normalScale = new THREE.Vector2(0.35, 0.35)
        std.needsUpdate = true
      }
      // 月面只有一张低强度 IBL：金属度超过 0.8 的部分没有东西可反射
      if (std.metalness > 0.8) std.metalness = 0.6
      if (std.roughness < 0.25) std.roughness = 0.25
    }
  })
}
