import * as THREE from 'three'
import { getShadowTexture } from './studio/studioTextures'
import { HIRES_MATERIAL_PROFILES, type HiresTier } from './hiresMaterials'

/**
 * 用户高模 · 施工期灰模（ghost）可读性增强
 * =================================================================
 * 既有灰模参数：opacity 0.46 / color×0.48 / emissive #1b2a33 @0.12 /
 * metalness≤0.55 / roughness≥0.58 / 关阴影。月面低对比环境下，细长塔（u07）
 * 的侧壁与地面融成一片，轮廓被读成「地面圆环」。
 *
 * 本模块按体量分级（tower / block / slab）给灰模补：
 *  1. 菲涅尔边缘光（shader 注入 grazing 角度自发光描边，强度按分级，避免霓虹）；
 *  2. 分层透明：本体半透明、边缘提亮，体积层次从剪影里分离出来；
 *  3. 底部接触暗影：径向黑片把建筑锚定到月面，消除「悬浮环片」误读；
 *  4. 灰模专属 metalness / roughness 区间，保留一点点环境反射但不塑料。
 *
 * 回滚：`HIRES_GHOST_ENABLED = false` 后参数回到 2026-11-27 旧值；
 * 调用处去掉 `applyHiresGhost` 即彻底卸载本模块。
 */

/** 总开关：false 时灰模参数退回旧版，且不加边缘光/接触暗影 */
export const HIRES_GHOST_ENABLED = true

interface GhostProfile {
  /** 本体不透明度（0–1） */
  opacity: number
  /** 基色压暗系数（乘到 clone 材质色上） */
  colorScale: number
  emissive: string
  emissiveIntensity: number
  /** 菲涅尔描边颜色 */
  rimColor: string
  /** 描边强度（0–0.5 区间；tower 最高、slab 最低） */
  rimStrength: number
  /** 菲涅尔幂次：越大描边越贴边 */
  rimPower: number
  roughness: number
  metalness: number
  /** 底部接触暗影不透明度（0 = 不加） */
  contactOpacity: number
}

/** 体量分级默认值：细长塔 > 块体 > 板墙厂房 */
const TIER_GHOST: Record<HiresTier, GhostProfile> = {
  tower: {
    opacity: 0.5,
    colorScale: 0.58,
    emissive: '#203445',
    emissiveIntensity: 0.2,
    rimColor: '#74c2e0',
    rimStrength: 0.32,
    rimPower: 2.4,
    roughness: 0.5,
    metalness: 0.22,
    contactOpacity: 0.5,
  },
  block: {
    opacity: 0.48,
    colorScale: 0.55,
    emissive: '#1d303e',
    emissiveIntensity: 0.17,
    rimColor: '#6fb6d4',
    rimStrength: 0.24,
    rimPower: 2.4,
    roughness: 0.52,
    metalness: 0.2,
    contactOpacity: 0.4,
  },
  slab: {
    opacity: 0.46,
    colorScale: 0.52,
    emissive: '#1a2b36',
    emissiveIntensity: 0.15,
    rimColor: '#66aecb',
    rimStrength: 0.18,
    rimPower: 2.6,
    roughness: 0.55,
    metalness: 0.18,
    contactOpacity: 0.35,
  },
}

/** 旧版灰模参数（开关关闭时逐字还原，保证可回滚） */
const LEGACY_GHOST: GhostProfile = {
  opacity: 0.46,
  colorScale: 0.48,
  emissive: '#1b2a33',
  emissiveIntensity: 0.12,
  rimColor: '#000000',
  rimStrength: 0,
  rimPower: 2.4,
  roughness: 0.58,
  metalness: 0.55,
  contactOpacity: 0,
}

/** 逐资产微调覆盖点（默认空；需要单独调某一座时在此加 Partial<GhostProfile>） */
const GHOST_OVERRIDES: Record<string, Partial<GhostProfile>> = {}

function resolveProfile(assetId: string): GhostProfile {
  const base = HIRES_MATERIAL_PROFILES[assetId]
  const tier: HiresTier = base?.tier ?? 'block'
  const gp = HIRES_GHOST_ENABLED ? TIER_GHOST[tier] : LEGACY_GHOST
  const override = GHOST_OVERRIDES[assetId]
  return override ? { ...gp, ...override } : gp
}

/** 给标准材质注入菲涅尔边缘光：grazing 角度按幂次提亮自发光 */
function injectRim(mat: THREE.MeshStandardMaterial, gp: GhostProfile): void {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uRimColor = { value: new THREE.Color(gp.rimColor) }
    shader.uniforms.uRimStrength = { value: gp.rimStrength }
    shader.uniforms.uRimPower = { value: gp.rimPower }
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec3 vRimNormal;\nvarying vec3 vRimView;',
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
vRimNormal = normalize(normalMatrix * normal);
vec4 rimViewPos = modelViewMatrix * vec4(position, 1.0);
vRimView = normalize(-rimViewPos.xyz);`,
      )
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec3 vRimNormal;\nvarying vec3 vRimView;\nuniform vec3 uRimColor;\nuniform float uRimStrength;\nuniform float uRimPower;',
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
{
  float rimF = pow(1.0 - saturate(dot(normalize(vRimNormal), normalize(vRimView))), uRimPower);
  totalEmissiveRadiance += uRimColor * rimF * uRimStrength;
}`,
      )
  }
}

export interface GhostHandle {
  restore: () => void
  dispose: () => void
}

/**
 * 在克隆场景上替换为私有灰模材质；ghost 关闭时调用 restore 还原共享材质。
 * 不修改 GLTF 缓存里的原始材质。
 */
export function applyHiresGhost(root: THREE.Object3D, opts: { assetId: string }): GhostHandle {
  const gp = resolveProfile(opts.assetId)
  const restores: Array<() => void> = []
  const ghostMats: THREE.Material[] = []
  let shadowMesh: THREE.Mesh | null = null

  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh
    if (!mesh.isMesh) return
    const source = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
    const ghosts = source.map((mat) => {
      const ghost = mat.clone()
      ghost.transparent = true
      ghost.opacity = gp.opacity
      ghost.depthWrite = false
      const std = ghost as THREE.MeshStandardMaterial
      if (std.isMeshStandardMaterial) {
        std.color.multiplyScalar(gp.colorScale)
        std.emissive.set(gp.emissive)
        std.emissiveIntensity = gp.emissiveIntensity
        std.metalness = Math.min(gp.metalness, std.metalness)
        std.roughness = Math.max(gp.roughness, std.roughness)
        if (gp.rimStrength > 0) injectRim(std, gp)
      }
      ghostMats.push(ghost)
      return ghost
    })
    const previous = mesh.material
    const previousCastShadow = mesh.castShadow
    mesh.material = Array.isArray(previous) ? ghosts : ghosts[0]
    mesh.castShadow = false
    restores.push(() => {
      mesh.material = previous
      mesh.castShadow = previousCastShadow
    })
  })

  // 底部接触暗影：径向黑片锚定到月面，避免细长塔被读成悬浮环片
  if (gp.contactOpacity > 0) {
    root.updateMatrixWorld(true)
    const box = new THREE.Box3().setFromObject(root)
    const w = Math.max(box.max.x - box.min.x, 0.001)
    const d = Math.max(box.max.z - box.min.z, 0.001)
    const size = Math.max(w, d)
    const geo = new THREE.PlaneGeometry(size * 1.18, size * 1.18)
    const mat = new THREE.MeshBasicMaterial({
      map: getShadowTexture(),
      transparent: true,
      depthWrite: false,
      opacity: gp.contactOpacity,
      color: '#000000',
    })
    shadowMesh = new THREE.Mesh(geo, mat)
    shadowMesh.rotation.x = -Math.PI / 2
    shadowMesh.position.set((box.min.x + box.max.x) / 2, box.min.y + 0.02, (box.min.z + box.max.z) / 2)
    root.add(shadowMesh)
  }

  return {
    restore: () => {
      for (const restore of restores) restore()
      if (shadowMesh) {
        root.remove(shadowMesh)
        shadowMesh.geometry.dispose()
        ;(shadowMesh.material as THREE.Material).dispose()
        shadowMesh = null
      }
    },
    dispose: () => {
      for (const mat of ghostMats) mat.dispose()
    },
  }
}
