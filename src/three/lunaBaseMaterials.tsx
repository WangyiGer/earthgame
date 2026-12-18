/* eslint-disable react-refresh/only-export-components -- 3D 零件/工具模块：组件与常量函数同文件导出，非 HMR 边界 */
/**
 * 月面基地外部 · 程序化材质处理：胶片去饱和 / 居住舱暖光溢出 / 自发光收敛 / 冶炼厂色板与细节 / G9G10 就绪回调
 * 自 LunaBaseExternal.tsx 拆出（2026-12-18），对外经 LunaBaseExternal.tsx 统一再导出。
 */

import * as THREE from 'three'
import { walkGroundLuna } from './terrainMath'

export /**
 * C5 电影灰调（参考图 08/09 是近乎黑白灰的月面）。
 * NASA / Sketchfab 外部资产自带彩色 baseColor 贴图（蓝白舱段、橙色机械臂、
 * 青色储能板），单靠改灯光颜色洗不掉色相，实机仍像塑料模型展示间。
 * 这里在 `<color_fragment>` 之后把漫反射色向亮度灰度插值，
 * 只作用于月面基地外部资产的 Standard 材质，保留明暗/锈蚀/法线细节，
 * 不影响 emissive 航灯与警示件（diffuseColor 之后的 emissive 单独叠加）。
 * amount 可调，0 = 原彩色；注入失败（无该 include）时静默保持原样。
 *
 * 2026-11-07 G9/G10 接线：由 `BaseModel` 内部局部函数提升为模块级共享函数，
 * 供 <G9G10Assets /> 的 onReady 复用。签名 / 函数体 / 注入点 / 0.72 系数 /
 * `customProgramCacheKey = 'c5-film-desat-0.720'` 一律未改，属接线重排。
 */
const applyFilmDesaturation = (root: THREE.Object3D, amount: number): void => {  const k = Math.min(1, Math.max(0, amount))
  if (k <= 0) return
  root.traverse((o) => {
    const mesh = o as THREE.Mesh
    if (!mesh.isMesh) return
    const raw = mesh.material as THREE.Material | THREE.Material[] | undefined
    if (!raw) return
    for (const mat of Array.isArray(raw) ? raw : [raw]) {
      const sm = mat as THREE.MeshStandardMaterial
      if (!sm.isMeshStandardMaterial) continue
      const prev = sm.onBeforeCompile
      sm.onBeforeCompile = (shader, renderer) => {
        prev(shader, renderer)
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <color_fragment>',
          `#include <color_fragment>
{
  float c5g = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(c5g), ${k.toFixed(3)});
}`,
        )
      }
      sm.customProgramCacheKey = () => `c5-film-desat-${k.toFixed(3)}`
      sm.needsUpdate = true
    }
  })
}

export /**
 * 居住舱内透光（2026-12-08）
 * ---------------------------------------------------------------
 * `SM_HabitatModule.glb` 自带 HAB_WarmGlow / HAB_WindowBands / HAB_Beacon
 * 三套发光材质，但原资产只给了 0.6~1.0 的 emissiveFactor，在月面 IBL 下
 * 远看仍是一块白盒子。这里只放大这三套材质的 emissive，不新增几何：
 * - 窗带偏暖白，保留贴图里的窗格分格；
 * - 暖光片用低亮暖白，作为舱门/检修口溢出的室内光，不抢成发动机喷口；
 * - 顶部信标保持红色，不参与暖白。
 * 顺序放在 applyFilmDesaturation 之后，避免被灰调 shader 影响。
 */
const applyHabitatInteriorGlow = (root: THREE.Object3D): void => {
  root.traverse((o) => {
    const mesh = o as THREE.Mesh
    if (!mesh.isMesh) return
    const raw = mesh.material as THREE.Material | THREE.Material[] | undefined
    if (!raw) return
    for (const mat of Array.isArray(raw) ? raw : [raw]) {
      const sm = mat as THREE.MeshStandardMaterial
      if (!sm.isMeshStandardMaterial) continue
      const key = `${mesh.name} ${sm.name ?? ''}`
      if (key.includes('WindowBands')) {
        sm.emissive.set('#ffd9a8')
        sm.emissiveIntensity = 2.1
      } else if (key.includes('WarmGlow')) {
        sm.emissive.set('#ffcf9e')
        sm.emissiveIntensity = 1.15
      } else if (key.includes('Beacon')) {
        sm.emissive.set('#ff3a22')
        sm.emissiveIntensity = 2.4
      } else {
        continue
      }
      sm.needsUpdate = true
    }
  })
}

export /**
 * 居住舱窗口暖光外溢：一盏低强度点光，只负责让舱前月壤和舱壁下沿
 * 有一点室内光，不投影、不参与 LOD。点光落在模型局部 -Z 窗带方向，
 * 再按 rotY 旋到世界坐标。
 */
function HabitatWarmSpill({
  position,
  targetSize,
  rotY,
}: {
  position: [number, number]
  targetSize: number
  rotY: number
}) {
  const distance = targetSize * 0.24
  const x = position[0] - Math.sin(rotY) * distance
  const z = position[1] - Math.cos(rotY) * distance
  const y = walkGroundLuna(position[0], position[1]) + targetSize * 0.18
  return (
    <pointLight
      position={[x, y, z]}
      color="#ffb36b"
      intensity={1.25}
      distance={targetSize * 1.15}
      decay={2}
      castShadow={false}
    />
  )
}

/**
 * 美术规格 §3.6 偏差 A 处置：运行时 emissive 收敛（「青蓝归零」，橙警示保留）。
 * 三件共用，由 onG9G10Ready 在 applyFilmDesaturation 之后顺序调用；不碰 shader、几何，
 * 不增删 mesh，作用域仅限 mat.emissive / mat.emissiveIntensity。
 *
 * 判据（RGB 比值，规格 §3.6.2 写死）：取 const e = mat.emissive，
 * 仅当 e.r > 0.5 && e.r > e.g * 1.5 && e.g > e.b（橙警示色系，#ff6a1a 满足）
 * 保留原 emissive / emissiveIntensity 不动；其余任何 emissive 一律把
 * emissiveIntensity 压至 0（#2b8386 的 h≈181° 落归零区；白 / 灰 emissive 因
 * e.r≈e.g≈e.b 同样归零）。改完 mat.needsUpdate = true。
 *
 * 注意：三件 GLB 实测仅机甲 Material.001 带非黑 emissive=#2b8386，其余为 #000000，
 * 三件内并无橙 emissive —— 橙航灯来自既有基地警示件（BlinkDot / 灯柱 / GlowRing
 * #ff6a1a），不在本函数的 traverse 作用域内，故不会被一刀切全灭。
 */
const convergeEmissive = (root: THREE.Object3D): void => {
  root.traverse((o) => {
    const mesh = o as THREE.Mesh
    if (!mesh.isMesh) return
    const raw = mesh.material as THREE.Material | THREE.Material[] | undefined
    if (!raw) return
    for (const mat of Array.isArray(raw) ? raw : [raw]) {
      const sm = mat as THREE.MeshStandardMaterial
      if (!sm.isMeshStandardMaterial) continue
      const e = sm.emissive
      if (!e) continue
      const isOrangeWarning = e.r > 0.5 && e.r > e.g * 1.5 && e.g > e.b
      if (isOrangeWarning) continue
      sm.emissiveIntensity = 0
      sm.needsUpdate = true
    }
  })
}

/**
 * 冶炼塔补细节（2026-12-06）
 * ---------------------------------------------------------------
 * `cc0-factory/OreSmeltingTower.glb` 只有 540 顶点、6 个纯色材质、没有 UV。
 * 62m 放大后就是一块白模墙，近看没有任何板缝/脏污。这里不新增贴图、不改几何：
 *   · 把 6 个材质压到工业灰蓝/旧漆色，并统一粗糙度/金属度；
 *   · 用世界坐标程序化板缝 + 横向加强带 + 从地面到塔顶的积灰渐变。
 * 只作用于 OreSmeltingTower，不碰 VAB / 烟囱等已有贴图资产。
 */
const SMELTER_PALETTE: Record<string, { color: string; roughness: number; metalness: number }> = {
  steel: { color: '#57656b', roughness: 0.78, metalness: 0.32 },
  light: { color: '#7d827d', roughness: 0.8, metalness: 0.18 },
  cream: { color: '#6f7468', roughness: 0.82, metalness: 0.14 },
  blue: { color: '#3a5965', roughness: 0.66, metalness: 0.4 },
  orange: { color: '#945027', roughness: 0.6, metalness: 0.42 },
  dark: { color: '#39444a', roughness: 0.72, metalness: 0.3 },
}

export const applyIndustrialSmelterDetail = (root: THREE.Object3D): void => {
  root.traverse((o) => {
    const mesh = o as THREE.Mesh
    if (!mesh.isMesh) return
    // 48m 高的低模大平墙在 4096 阴影图下会出斜向 shadow acne；
    // 这栋楼只保留投影，不接收自身/邻楼阴影，墙面才干净。
    mesh.receiveShadow = false
    const raw = mesh.material as THREE.Material | THREE.Material[] | undefined
    if (!raw) return
    for (const mat of Array.isArray(raw) ? raw : [raw]) {
      const sm = mat as THREE.MeshStandardMaterial
      if (!sm.isMeshStandardMaterial || sm.map) continue
      if (sm.userData.__smelterDetail) continue
      sm.userData.__smelterDetail = true

      const tone = SMELTER_PALETTE[mesh.name] ?? SMELTER_PALETTE[sm.name]
      if (tone) {
        sm.color.set(tone.color)
        sm.roughness = tone.roughness
        sm.metalness = tone.metalness
      } else {
        sm.roughness = Math.max(0.62, sm.roughness)
        sm.metalness = Math.min(0.4, sm.metalness)
      }
      sm.envMapIntensity = 0.28

      const prev = sm.onBeforeCompile
      sm.onBeforeCompile = (shader, renderer) => {
        prev(shader, renderer)
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', '#include <common>\nvarying vec3 vIndWorld;')
          .replace(
            '#include <worldpos_vertex>',
            '#include <worldpos_vertex>\nvIndWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;',
          )
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', '#include <common>\nvarying vec3 vIndWorld;')
          .replace(
            '#include <color_fragment>',
            `#include <color_fragment>
{
  vec3 wp = vIndWorld;
  vec2 panel = abs(fract(wp.xz / 2.8) - 0.5);
  float seamXZ = smoothstep(0.452, 0.5, max(panel.x, panel.y));
  float band = smoothstep(0.468, 0.5, abs(fract(wp.y / 2.25) - 0.5));
  float seam = max(seamXZ, band);
  float grime = smoothstep(0.0, 30.0, wp.y);
  float tone = 0.95 + 0.05 * sin(wp.x * 0.55 + wp.z * 0.7);
  diffuseColor.rgb *= mix(0.52, 1.0, grime) * (1.0 - seam * 0.55) * tone;
  float paint = smoothstep(0.75, 0.55, abs(wp.y - 25.0));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.32, 0.09, 0.03), paint * 0.82);
}`,
          )
      }
      sm.customProgramCacheKey = () => 'c5-smelter-panel-v3'
      sm.needsUpdate = true
    }
  })
}

/**
 * 月尘挂附 / 积尘做旧（2026-12-18）
 * ---------------------------------------------------------------
 * 月面基地 22 件外部 GLB 与连片聚落原本只有 C5 去饱和，舱壁/储罐/塔架表面干净发亮，
 * 贴近看像塑料模型。这里在 `color_fragment` 后按世界高度叠加程序化月尘：
 *   · 贴地渐变 `pow(1-hn, 1.55)`（h 为世界 y 相对模型落地点，dustTop 随资产尺寸取 2.5–9m）；
 *   · 风向尘舌：xz 低频 value-noise 叠纵向拉伸条带，向上渐隐；
 *   · 积尘横棱：每 0.75m 一条随高度衰减的水平积灰带（模拟水平板沿/加强筋落尘）；
 *   · 尘粒斑点：世界空间随机 hash 白点，集中在底部。
 * 通过 uniform 传入 groundY / dustTop（不写死 shader 常量），同 program 可被不同落点复用；
 * 材质先按模型 clone 再改，避免共享 GLB 材质的多个实例互相覆盖落点。窗带/信标/全息/透明不碰。
 */
export const applyLunarRegolithDust = (root: THREE.Object3D, groundY: number, dustTop: number): void => {
  const cloned = new Map<THREE.Material, THREE.Material>()
  const skip = /WindowBands|WarmGlow|Beacon|Holo|Glow|Light|Lamp|Glass|Window/i
  root.traverse((o) => {
    const mesh = o as THREE.Mesh
    if (!mesh.isMesh) return
    const raw = mesh.material as THREE.Material | THREE.Material[] | undefined
    if (!raw) return
    const next = (Array.isArray(raw) ? raw : [raw]).map((mat) => {
      const sm = mat as THREE.MeshStandardMaterial
      if (!sm.isMeshStandardMaterial) return mat
      const key = `${mesh.name} ${sm.name ?? ''}`
      if (skip.test(key) || sm.transparent || sm.depthWrite === false) return mat
      if (sm.userData.__lunaDust) return mat
      let c = cloned.get(mat) as THREE.MeshStandardMaterial | undefined
      if (!c) {
        c = sm.clone()
        c.userData = { ...c.userData, __lunaDust: true }
        cloned.set(mat, c)
        const prevCompile = c.onBeforeCompile
        c.onBeforeCompile = (shader, renderer) => {
          prevCompile(shader, renderer)
          shader.uniforms.uLunaGround = { value: groundY }
          shader.uniforms.uLunaDustTop = { value: dustTop }
          shader.vertexShader = shader.vertexShader
            .replace('#include <common>', '#include <common>\nvarying vec3 vLunaDustWorld;')
            .replace(
              '#include <worldpos_vertex>',
              '#include <worldpos_vertex>\nvLunaDustWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;',
            )
          shader.fragmentShader = shader.fragmentShader
            .replace(
              '#include <common>',
              `#include <common>
varying vec3 vLunaDustWorld;
uniform float uLunaGround;
uniform float uLunaDustTop;
float lunaHash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float lunaNoise(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(lunaHash(i), lunaHash(i + vec2(1.0, 0.0)), f.x), mix(lunaHash(i + vec2(0.0, 1.0)), lunaHash(i + vec2(1.0, 1.0)), f.x), f.y);
}`,
            )
            .replace(
              '#include <color_fragment>',
              `#include <color_fragment>
{
  vec3 lw = vLunaDustWorld;
  float lh = max(lw.y - uLunaGround, 0.0);
  float lhn = clamp(lh / max(uLunaDustTop, 0.5), 0.0, 1.0);
  float lcoat = pow(1.0 - lhn, 1.55);
  float lw1 = lunaNoise(lw.xz * 0.42 + vec2(lw.y * 0.23, -lw.y * 0.14));
  float ltongue = lunaNoise(vec2((lw.x + lw.z * 0.45) * 1.15, lw.y * 0.5));
  float lband = 0.5 + 0.5 * sin(lw.x * 1.3 + sin(lw.z * 0.9) * 1.2);
  float ledge = smoothstep(0.41, 0.5, abs(fract(lw.y * 0.75 + lw1 * 0.12) - 0.5)) * lcoat;
  float speck = step(0.86, lunaHash(floor(vec2(lw.x * 5.5 + lw.z * 3.1, lw.y * 6.5)))) * lcoat;
  float dust = lcoat * (0.34 + 0.5 * lw1 + 0.22 * lband) + lcoat * smoothstep(0.58, 0.9, ltongue) * 0.3 + ledge * 0.3 + speck * 0.22;
  dust = clamp(dust, 0.0, 0.92);
  vec3 dustCol = mix(vec3(0.27, 0.26, 0.24), vec3(0.44, 0.42, 0.385), clamp(lw1 * 0.65 + lband * 0.35, 0.0, 1.0));
  diffuseColor.rgb = mix(diffuseColor.rgb, dustCol, dust * 0.8);
}`,
            )
        }
      }
      return c
    })
    mesh.material = Array.isArray(raw) ? next : next[0]
  })
}

export /** G9/G10 三件共用回调：先 C5 去饱和 0.72，再收敛非橙 emissive（与 BaseModel 同口径）。 */
const onG9G10Ready = (_variant: 'full' | 'lod', group: THREE.Object3D): void => {
  applyFilmDesaturation(group, 0.72)
  convergeEmissive(group)
}
