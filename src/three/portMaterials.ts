import { useMemo } from 'react'
import * as THREE from 'three'
import { useTexture } from '@react-three/drei'

/**
 * 港区 PRT_* 共享材质（M2 起）
 * ----------------------------------------------------------------
 * 为什么不在 GLB 里内嵌贴图：一套贴图约 1.5 MB，10 栋 × 各自内嵌 ≈ 15 MB；
 * 现在 Blender 侧 `export_glb(textures=False)` 只导几何 + 材质名，10 栋合计 ≈ 0.8 MB，
 * 贴图在这里加载一次、材质在这里建一次，所有建筑共用同一批 MeshStandardMaterial。
 *
 * 数值与 `geo.py` 的 `port-salt` 档对齐（白甲 ×0.86 / rough ≥0.78、混凝土泛碱、
 * 锈钢、警示去饱和、发光 ×0.85、信标 3.4）；UV 已随 glTF 几何导出，
 * 因此贴图按 glTF 约定 flipY=false + RepeatWrapping，平铺尺度不会丢。
 */
const TEX = {
  armorColor: '/textures/port/elevator_armor_basecolor.png',
  armorEmissive: '/textures/port/elevator_armor_emissive.png',
  armorRough: '/textures/port/elevator_armor_roughness.png',
  hazard: '/textures/port/elevator_hazard_basecolor.png',
  windows: '/textures/port/elevator_windows_emissive.png',
  greeble: '/textures/port/greeble_normal.png',
  grime: '/textures/port/grime_rough.png',
} as const

type Tex = THREE.Texture

/** 同名材质在所有 PortArk 实例间共享（只建一次） */
let cache: Record<string, THREE.MeshStandardMaterial> | null = null

function tune(t: Tex, srgb: boolean) {
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.flipY = false
  t.anisotropy = 4
  t.needsUpdate = true
  return t
}

function build(tex: Record<string, Tex>): Record<string, THREE.MeshStandardMaterial> {
  if (cache) return cache
  // T2-15 修复：drei useTexture(对象) 返回的键是【对象键名】而非 URL —— 旧代码用
  // TEX.*（URL 字符串）索引，七个键全部 undefined，tune() 直接炸掉地球场景整树。
  //（并行会话在途文件，2026-11-14 12:5x 由 T2-15 会话代修；属键名修正，不改设计）
  const T = tex as unknown as Record<keyof typeof TEX, Tex>
  const armor = tune(T.armorColor, true)
  const armorEm = tune(T.armorEmissive, true)
  const armorRough = tune(T.armorRough, false)
  const hazard = tune(T.hazard, true)
  const windows = tune(T.windows, true)
  const greeble = tune(T.greeble, false)
  const grime = tune(T.grime, false)

  const m = (name: string) => new THREE.MeshStandardMaterial({ name, roughness: 0.7, metalness: 0.2 })

  cache = {
    PRT_WhiteArmor: Object.assign(m('PRT_WhiteArmor'), {
      color: new THREE.Color(0.602, 0.619, 0.645),
      map: armor,
      emissiveMap: armorEm,
      emissive: new THREE.Color(1, 1, 1),
      emissiveIntensity: 0.8,
      roughnessMap: armorRough,
      roughness: 0.78,
      metalness: 0.12,
      normalMap: greeble,
      normalScale: new THREE.Vector2(0.38, 0.38),
    }),
    PRT_DarkMetal: Object.assign(m('PRT_DarkMetal'), {
      color: new THREE.Color(0.20, 0.25, 0.30),
      roughness: 0.45,
      metalness: 0.82,
      roughnessMap: grime,
      normalMap: greeble,
      normalScale: new THREE.Vector2(0.45, 0.45),
    }),
    PRT_ConcreteArmor: Object.assign(m('PRT_ConcreteArmor'), {
      color: new THREE.Color(0.62, 0.60, 0.56),
      roughness: 0.88,
      metalness: 0.05,
      roughnessMap: grime,
      normalMap: greeble,
      normalScale: new THREE.Vector2(0.35, 0.35),
    }),
    PRT_WarningHazard: Object.assign(m('PRT_WarningHazard'), {
      map: hazard,
      emissiveMap: hazard,
      emissive: new THREE.Color(1.0, 0.5, 0.2),
      emissiveIntensity: 0.42,
      roughness: 0.62,
      metalness: 0.15,
    }),
    PRT_WindowBands: Object.assign(m('PRT_WindowBands'), {
      color: new THREE.Color(0.05, 0.06, 0.07),
      emissiveMap: windows,
      emissive: new THREE.Color(1, 1, 1),
      emissiveIntensity: 1.85,
      roughness: 0.32,
      metalness: 0.25,
    }),
    PRT_HoloGlow: Object.assign(m('PRT_HoloGlow'), {
      color: new THREE.Color(0.06, 0.18, 0.24),
      emissive: new THREE.Color(0.35, 0.85, 1.0),
      emissiveIntensity: 1.28,
      roughness: 0.35,
      metalness: 0.3,
    }),
    PRT_Beacon: Object.assign(m('PRT_Beacon'), {
      color: new THREE.Color(0.25, 0.03, 0.03),
      emissive: new THREE.Color(1.0, 0.06, 0.06),
      emissiveIntensity: 3.4,
      roughness: 0.4,
      metalness: 0.2,
    }),
    PRT_RustMetal: Object.assign(m('PRT_RustMetal'), {
      color: new THREE.Color(0.42, 0.30, 0.22),
      roughness: 0.70,
      metalness: 0.55,
      roughnessMap: grime,
      normalMap: greeble,
      normalScale: new THREE.Vector2(0.45, 0.45),
    }),
  }
  return cache
}

/** 在 PortArk 内调用（Suspense 内），返回共享材质表 */
export function usePortMaterials() {
  const tex = useTexture(TEX) as Record<string, Tex>
  return useMemo(() => build(tex), [tex])
}

export const PORT_MATERIAL_NAMES = [
  'PRT_WhiteArmor',
  'PRT_DarkMetal',
  'PRT_ConcreteArmor',
  'PRT_WarningHazard',
  'PRT_WindowBands',
  'PRT_HoloGlow',
  'PRT_Beacon',
  'PRT_RustMetal',
]
