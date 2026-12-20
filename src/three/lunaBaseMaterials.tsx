/* eslint-disable react-refresh/only-export-components -- 3D 零件/工具模块：组件与常量函数同文件导出，非 HMR 边界 */
/**
 * 月面基地外部 · 程序化材质处理：胶片去饱和 / 居住舱暖光溢出 / 自发光收敛 / 冶炼厂色板与细节 / G9G10 就绪回调
 * 自 LunaBaseExternal.tsx 拆出（2026-12-18），对外经 LunaBaseExternal.tsx 统一再导出。
 */

import * as THREE from 'three'
import { walkGroundLuna } from './terrainMath'
import { grayToTexture, hash2, heightToNormalTexture, tileValueNoise } from './pbrTextures'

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
type LunarDetailMaps = { normalMap: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture }

/**
 * 月面舱体微观 PBR 贴图组（256² 可平铺，repeat 2）
 * --------------------------------------------------
 * 阶段 D 的世界空间 shader 负责板缝/渗锈/掉漆/月尘等宏观做旧；这里补“贴图级”微表面：
 *   · 高度：多频月尘壳起伏 + 稀疏微陨尘坑（hash>0.93 凹陷）/ 亮斑凸粒（hash<0.06）；
 *   · 法线：heightToNormalTexture 生成独立切线空间法线（Sobel）；
 *   · 粗糙度：均值约 0.94、范围 0.84–1.0，压光尘膜处略低、坑点更糙。
 * 只给克隆材质补空位（不覆盖 GLB 自带 normalMap / roughnessMap），共享同一组纹理不复制。
 */
function makeLunarDetailMaps(): LunarDetailMaps {
  const size = 256
  const hc = document.createElement('canvas')
  hc.width = hc.height = size
  const rc = document.createElement('canvas')
  rc.width = rc.height = size
  const hctx = hc.getContext('2d')!
  const rctx = rc.getContext('2d')!
  const himg = hctx.createImageData(size, size)
  const rimg = rctx.createImageData(size, size)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size
      const v = y / size
      const i = (y * size + x) * 4
      const n =
        tileValueNoise(u, v, 5, 5, 0x3a17) * 0.45 +
        tileValueNoise(u, v, 14, 14, 0x3a18) * 0.33 +
        tileValueNoise(u, v, 42, 42, 0x3a19) * 0.22
      const pit = hash2(x, y, 0x5c2b)
      let hv = 0.52 + (n - 0.5) * 0.4 - (pit > 0.93 ? 0.16 : 0) + (pit < 0.06 ? 0.07 : 0)
      hv = Math.min(0.95, Math.max(0.05, hv))
      let rv = 0.94 + (n - 0.5) * 0.12 + (pit > 0.93 ? 0.06 : 0)
      rv = Math.min(1, Math.max(0.84, rv))
      const h8 = Math.round(hv * 255)
      const r8 = Math.round(rv * 255)
      himg.data[i] = himg.data[i + 1] = himg.data[i + 2] = h8
      himg.data[i + 3] = 255
      rimg.data[i] = rimg.data[i + 1] = rimg.data[i + 2] = r8
      rimg.data[i + 3] = 255
    }
  }
  hctx.putImageData(himg, 0, 0)
  rctx.putImageData(rimg, 0, 0)
  const normalMap = heightToNormalTexture(hc, 0.95, THREE.RepeatWrapping, 4)
  normalMap.repeat.set(2, 2)
  const roughnessMap = grayToTexture(rc, THREE.RepeatWrapping, 4)
  roughnessMap.repeat.set(2, 2)
  return { normalMap, roughnessMap }
}

const lunarDetailMaps = typeof document !== 'undefined' ? makeLunarDetailMaps() : null

/**
 * §BC 脏导出透射剥离（2026-12-20）
 * ---------------------------------------------------------------
 * `nasa-hires/vab.glb` 的 8 个材质全部带「KHR_materials_transmission=1 + ior=1 +
 * specularFactor=0 + doubleSided」——这是导出管线的脏数据（混凝土厂房不可能是
 * 全透射玻璃），但 three 会当真：
 *   - 只要 VAB 在视锥内，每帧多渲染一遍全场景 opaque → MSAA HalfFloat RT + mipmap；
 *   - `renderTransmissionPass` 对 DoubleSide 透射材质做 BackSide 二次绘制，
 *     每帧把 8 个材质 needsUpdate 两次（version 飞速递增）；
 *   - 该 BackSide 变体 `compileAsync` 遍历不到 → 第一次飞到发射区现编，卡 ~1.1s。
 * 运行时实测把它归零后同机位前后画面几乎逐像素一致（透射本就只采到自身背面）。
 *
 * 只匹配「破导出」签名（transmission≥1 且 ior===1 且 specularIntensity===0），
 * 真正的玻璃/透镜（ior≈1.5、有镜面）不受影响。必须在 `applyLunarRegolithDust`
 * 之前调用，让 clone 继承 transmission=0。
 */
export const stripExportTransmissionDirt = (root: THREE.Object3D): void => {
  root.traverse((o) => {
    const mesh = o as THREE.Mesh
    if (!mesh.isMesh) return
    const raw = mesh.material as THREE.Material | THREE.Material[] | undefined
    if (!raw) return
    for (const mat of Array.isArray(raw) ? raw : [raw]) {
      const pm = mat as THREE.MeshPhysicalMaterial
      if (!pm.isMeshPhysicalMaterial) continue
      if (pm.transmission >= 1 && pm.ior === 1 && pm.specularIntensity === 0) {
        pm.transmission = 0
        pm.needsUpdate = true
      }
    }
  })
}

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
        // 微观贴图层：只补空位，不覆盖 GLB 自带法线/粗糙度贴图；roughness 先除以均值 0.94 保持原反光基调
        if (lunarDetailMaps) {
          if (!c.normalMap) {
            c.normalMap = lunarDetailMaps.normalMap
            c.normalScale = new THREE.Vector2(0.5, 0.5)
          }
          if (!c.roughnessMap) {
            c.roughnessMap = lunarDetailMaps.roughnessMap
            c.roughness = Math.min(1, c.roughness / 0.94)
          }
          c.needsUpdate = true
        }
        const prevCompile = c.onBeforeCompile
          const prevCacheKey = c.customProgramCacheKey?.bind(c)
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
float lunaSeam = 0.0;
float lunaStreak = 0.0;
float lunaChip = 0.0;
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

  // 世界空间结构板缝：2.4m 横缝 + 3.1m 竖缝，局部被噪声打断，避免整舱均匀网格感
  float ls = lw.x * 0.82 + lw.z * 0.57;
  float lseamMask = smoothstep(0.26, 0.62, lunaNoise(vec2(ls * 0.55, lh * 0.42 + 3.7)));
  float lseamY = smoothstep(0.458, 0.5, abs(fract(lh / 2.4 + 0.5) - 0.5));
  float lseamV = smoothstep(0.464, 0.5, abs(fract(ls / 3.1) - 0.5));
  lunaSeam = max(lseamY, lseamV) * (0.5 + 0.5 * lseamMask);
  diffuseColor.rgb *= 1.0 - lunaSeam * 0.34;

  // 沿缝渗锈流痕：每条横缝下方随机列向下流 0.2–1.1m
  float lcellY = floor(lh / 2.4);
  float lb = max(fract(lh / 2.4) - 0.5, 0.0) * 2.4;
  float lcell = floor(ls * 1.45);
  float lrnd = lunaHash(vec2(lcell, lcellY));
  float lstripe = lunaNoise(vec2(ls * 10.5, lb * 0.85 + lrnd * 6.0));
  lunaStreak = clamp(step(0.58, lrnd) * smoothstep(0.52, 0.8, lstripe) * exp(-lb * 1.15) * (1.0 - smoothstep(0.9, 1.2, lb)), 0.0, 1.0);
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.5, 0.36, 0.27), lunaStreak * 0.62);

  // 成簇掉漆：噪声团块露出深色底漆，边缘留一圈浅色旧漆唇边
  float lchipA = lunaNoise(vec2(ls * 1.9 + 11.0, lh * 1.7));
  float lchipB = lunaNoise(vec2(ls * 7.5, lh * 6.8 + 2.4));
  float lchipF = lchipA * 0.68 + lchipB * 0.32;
  float lchipCore = smoothstep(0.665, 0.705, lchipF);
  float lchipRim = smoothstep(0.635, 0.665, lchipF) - lchipCore;
  lunaChip = lchipCore;
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.26, 0.23, 0.20), lchipCore * 0.72);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.72, 0.7, 0.66), lchipRim * 0.22);
}`,
            )
            .replace(
              '#include <roughnessmap_fragment>',
              `#include <roughnessmap_fragment>
roughnessFactor = clamp(roughnessFactor + lunaSeam * 0.12 - lunaStreak * 0.16 + lunaChip * 0.1, 0.06, 1.0);`,
            )
        }
        c.customProgramCacheKey = () => `${prevCacheKey ? prevCacheKey() : ''}:luna-dust-weather-v3`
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
