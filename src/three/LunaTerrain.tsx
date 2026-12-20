import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { TERRAIN_SEG, TERRAIN_SIZE, colorAt, heightAt } from './terrainMath'
import { useGame } from '../store/useStore'
import { lunarGroundMaps, type LunarGroundMaps } from './rocket/rocketTextures'
import { DIG_SITE_BOUNDS } from './digSite'

interface LunaTerrainProps {
  onGroundClick: (point: THREE.Vector3) => void
  onGroundMove: (point: THREE.Vector3 | null) => void
}

/**
 * 双 UV 合成：micro 层平铺 16 次给近景颗粒，macro 层整块 220m 给车辙网络。
 * ---------------------------------------------------------------------------
 * 为什么不走第二张几何 / 顶点属性：地形几何与 `heightAt` 是贴地红线，一行都不能动。
 * 这里只改材质 —— `vMapUv` 已经被 three 乘过 `map.repeat`（= uv × 16），
 * 所以宏层 uv 就是 `vMapUv / 16`，无需第二套 UV。
 *
 * 三个 chunk 各自独立替换：任一处匹配失败就保持 three 的默认行为
 * （单层 micro），不会整块材质编译失败。
 */
function patchLunar(shader: THREE.WebGLProgramParametersWithUniforms, g: LunarGroundMaps) {
  // B-plan: the local SDF chunk replaces the heightfield inside this rectangle.
  // Discard the base terrain there so the chunk's crater/tunnel is not covered
  // by a continuous ground plane. Surface Nets emits vertices at cell centres,
  // so the chunk mesh ends ~0.5 m inside its nominal bounds; inset the hole by
  // 0.6 m to keep the heightfield overlapping that rim instead of exposing a
  // black gap between the two surfaces.
  const inset = 0.6
  const x0 = (DIG_SITE_BOUNDS.x0 + inset).toFixed(3)
  const x1 = (DIG_SITE_BOUNDS.x1 - inset).toFixed(3)
  const z0 = (DIG_SITE_BOUNDS.z0 + inset).toFixed(3)
  const z1 = (DIG_SITE_BOUNDS.z1 - inset).toFixed(3)
  shader.vertexShader = `varying vec3 vDigWorld;\n${shader.vertexShader}`.replace(
    '#include <begin_vertex>',
    `#include <begin_vertex>
     vDigWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;`,
  )
  shader.fragmentShader = `varying vec3 vDigWorld;\n${shader.fragmentShader}`.replace(
    'void main() {',
    `void main() {
      if (vDigWorld.x > ${x0} && vDigWorld.x < ${x1} && vDigWorld.z > ${z0} && vDigWorld.z < ${z1}) discard;`,
  )

  const fs = shader.fragmentShader
  const scale = 1 / g.microRepeat
  shader.uniforms.uMacroAlbedo = { value: g.macroAlbedo }
  shader.uniforms.uMacroNormal = { value: g.macroNormal }
  shader.uniforms.uMacroRoughness = { value: g.macroRoughness }
  shader.uniforms.uMacroScale = { value: scale }

  let out = `uniform sampler2D uMacroAlbedo;\nuniform sampler2D uMacroNormal;\nuniform sampler2D uMacroRoughness;\nuniform float uMacroScale;\n${fs}`

  // ① 反照率：micro 给绝对色，macro 给乘性色偏（128 = 1.0，线性加载 ⇒ ×2 还原）
  if (out.includes('#include <map_fragment>')) {
    out = out.replace(
      '#include <map_fragment>',
      /* glsl */ `
      #ifdef USE_MAP
        vec4 microTexel = texture2D( map, vMapUv );
        vec4 macroTexel = texture2D( uMacroAlbedo, vMapUv * uMacroScale );
        diffuseColor.rgb *= microTexel.rgb * macroTexel.rgb * 2.0;
      #endif
      `,
    )
  }

  // ② 粗糙度：辙内被压光（macro 更低），未碾压区更粗糙
  if (out.includes('#include <roughnessmap_fragment>')) {
    out = out.replace(
      '#include <roughnessmap_fragment>',
      /* glsl */ `
      float roughnessFactor = roughness;
      #ifdef USE_ROUGHNESSMAP
        float rMicro = texture2D( roughnessMap, vRoughnessMapUv ).g;
        float rMacro = texture2D( uMacroRoughness, vMapUv * uMacroScale ).g;
        roughnessFactor *= mix( rMicro, rMacro, 0.55 );
      #endif
      `,
    )
  }

  // ③ 法线：宏层法线管车辙起伏（低角度光的主要来源），微层法线叠近景颗粒
  if (out.includes('#include <normal_fragment_maps>')) {
    out = out.replace(
      '#include <normal_fragment_maps>',
      /* glsl */ `
      #if defined( USE_NORMALMAP_TANGENTSPACE )
        vec3 nMacro = texture2D( uMacroNormal, vMapUv * uMacroScale ).xyz * 2.0 - 1.0;
        vec3 nMicro = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;
        // 白化叠加（whiteout blend）：两层法线各自贡献斜率，Z 相乘压平过陡的组合，
        // 直接相加会让交叉处法线翻过 90° 变成黑斑。
        vec3 nCombined = normalize( vec3( nMacro.xy + nMicro.xy * 0.55, nMacro.z * nMicro.z ) );
        normal = normalize( tbn * nCombined );
      #elif defined( USE_NORMALMAP_OBJECTSPACE )
        normal = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;
        normal = normalize( normalMatrix * normal );
      #endif
      `,
    )
  }

  shader.fragmentShader = out
  if (import.meta.env.DEV) {
    ;(window as unknown as Record<string, unknown>).__lunarShader = out
  }
}

/**
 * 程序化月面地形：高细分平面 + 噪声/陨石坑顶点位移 + 顶点色（月尘/坑影/极区冰盖）。
 * 同时承担建造射线落点：点击与悬停事件回传世界坐标。
 */
export default function LunaTerrain({ onGroundClick, onGroundMove }: LunaTerrainProps) {
  const meshRef = useRef<THREE.Mesh>(null)
  // §BR：建造模式自己订阅（布尔选择器，只在进出 FPS_BUILD 时翻转），
  // 不再由 LunaScene 透传 prop —— 否则 gameState 每切一次都要重渲染整棵月面树。
  const buildMode = useGame((s) => s.gameState === 'FPS_BUILD' && !!s.buildDefId)

  // G3/P0-2 开发期探针：用真实渲染 Mesh 的 Raycaster 取地面 Y，
  // 供 E2E 逐点比对 heightAt —— 这是「玩家不踩空 / 不陷地」的直接证据。
  // 生产构建里 import.meta.env.DEV 为 false，整块被摇树移除。
  useEffect(() => {
    if (!import.meta.env.DEV) return
    const ray = new THREE.Raycaster()
    const down = new THREE.Vector3(0, -1, 0)
    ;(window as unknown as Record<string, unknown>).__lunaGroundProbe = (x: number, z: number) => {
      const mesh = meshRef.current
      if (!mesh) return null
      ray.set(new THREE.Vector3(x, 100, z), down)
      const hit = ray.intersectObject(mesh, false)[0]
      return hit ? hit.point.y : null
    }
    return () => {
      delete (window as unknown as Record<string, unknown>).__lunaGroundProbe
    }
  }, [])

  // 月壤 + 车辙双层贴图（2026-11-08）：只换 surface，不动几何。
  //  · 外围从「蓝灰工业场坪 + 跑道虚线」换成灰白压实月壤 + 交错车辙网络；
  //  · 中央 56m 圆形场坪仍由 LunaLandingPad 的 pad_* 单张贴图负责（repeat=1）；
  //  · 不挂 displacementMap —— 位移只发生在 shader 里，Raycaster / heightAt 看不到，
  //    会让「看得见的地面」偏离碰撞高度；贴地红线优先于一切凹凸感；
  //  · geometry 与 terrainMath.ts 一行未改，heightAt 仍是行走/贴地/建造唯一真值。
  const ground = useMemo(() => lunarGroundMaps(16), [])
  // 法线：宏层（车辙）是塑形主力，微层（颗粒）只做 0.55 权重叠加，
  // 所以 normalScale 不需要像单层时代那样拉到 1.35 去硬顶。
  const normalScale = useMemo(() => new THREE.Vector2(1.0, 1.0), [])
  const emissiveColor = useMemo(() => new THREE.Color('#0d1116'), [])

  const geometry = useMemo(() => {
    const geo = new THREE.PlaneGeometry(TERRAIN_SIZE, TERRAIN_SIZE, TERRAIN_SEG, TERRAIN_SEG)
    geo.rotateX(-Math.PI / 2)
    const pos = geo.attributes.position as THREE.BufferAttribute
    const colors = new Float32Array(pos.count * 3)
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i)
      const z = pos.getZ(i)
      const y = heightAt(x, z)
      pos.setY(i, y)
      const [r, g, b] = colorAt(x, z, y)
      colors[i * 3] = r
      colors[i * 3 + 1] = g
      colors[i * 3 + 2] = b
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    geo.computeVertexNormals()
    return geo
  }, [])

  const onBeforeCompile = useMemo(() => {
    const fn = (shader: THREE.WebGLProgramParametersWithUniforms) => patchLunar(shader, ground)
    return fn
  }, [ground])

  return (
    <mesh
      ref={meshRef}
      name="build-ground-luna"
      geometry={geometry}
      receiveShadow
      onClick={(e) => {
        e.stopPropagation()
        onGroundClick(e.point)
      }}
      onPointerMove={(e) => onGroundMove(e.point)}
      onPointerOut={() => onGroundMove(null)}
      onContextMenu={(e) => {
        e.stopPropagation()
        e.nativeEvent.preventDefault()
        useGame.getState().setBuildDef(null)
      }}
    >
      <meshStandardMaterial
        map={ground.map}
        normalMap={ground.normalMap}
        normalScale={normalScale}
        roughnessMap={ground.roughnessMap}
        roughness={1}
        // 月壤是电介质：metalness 必须是 0。留 0.18 会让低角度太阳在地面糊一层塑料高光，
        // 车辙凹槽的明暗差被这层高光冲掉，正是「看起来像画上去」的一半原因。
        metalness={0}
        emissive={emissiveColor}
        emissiveIntensity={buildMode ? 0.35 : 0.1}
        onBeforeCompile={onBeforeCompile}
        // onBeforeCompile 注入了自定义 uniform，必须自带缓存键，
        // 否则 three 会把「已编译过的标准材质」程序复用到月球地面上（uniform 丢失）。
        customProgramCacheKey={() => `lunar-ground-${ground.microRepeat}`}
      />
    </mesh>
  )
}
