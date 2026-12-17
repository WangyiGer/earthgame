import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { useTexture } from '@react-three/drei'
import * as THREE from 'three'
import { useGame } from '../../store/useStore'
import { BUILDING_MAP } from '../../game/constants'
import { SHARED_SUN_DIR } from './earthDayNight'
import { radialGlowTexture } from './glowTexture'

/**
 * 万机喷流场（《流浪地球》风格地球的核心视觉）
 * ============================================================
 * 电影里最标志性的画面：地球大陆上密密麻麻的行星发动机（上万座），
 * 每一座都向外喷射亮蓝白色的等离子光柱，从轨道看像整颗星球
 * 长出一层「蓝色绒毛 / 光晕」。
 *
 * 实现（v2 · 电影还原）：
 *  · 用 earth-landmask-2k.png 灰度陆地掩码做拒绝采样 + 聚簇，
 *    生成 12000 个严格落在大陆上的发动机点位（与冰封地球贴图口径一致），
 *    按 900 个工业带中心聚集成簇，避免旧版均匀散布的「噪点感」；
 *  · 单次 draw call 的 THREE.Points：顶点着色器把每个点的径向方向
 *    投影到屏幕空间，片元着色器用归一化 quad 坐标画「喷口白热核 +
 *    青蓝光池 + 细长渐变等离子柱」，不依赖世界单位避免点精灵被裁剪；
 *  · 挂在地球自转组内随地表旋转；背面点由深度测试遮挡，
 *    边缘处光柱伸出轮廓，形成「带刺的蓝星」剪影；
 *  · 点火进度：首批点火前仅 1/3 发动机处于待命微光，首次点火后加密，
 *    万机点火（globalIgnition）全亮。
 */

const T = (f: string) => `/textures/${f}`
const COUNT = 12000
const CLUSTERS = 900
// 单点 quad 收到 0.77 世界单位（旧 1.15）：12000 个 quad 每个直径曾达地球直径 ~14%，
// 相邻陆地喷口在轨道视角下糊成大片白蓝「刷痕」盖住海洋与大陆轮廓；收小后才是万机蓝绒。
const PLUME_LEN = 0.34 // 光柱长度（世界单位，R=8）——轨道尺度下只留 10–16px 细芒
const BASE_EXTENT = 0.22 // 喷口光晕基准尺度（世界单位）
const QUAD_EXTENT = PLUME_LEN * 1.45 + BASE_EXTENT * 1.25 // 单点 quad 覆盖直径

/** mulberry32 确定性随机，保证每次进入陆地分布一致 */
function mulberry32(seed: number) {
  let a = seed >>> 0
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

type MaskData = {
  data: Uint8ClampedArray
  W: number
  H: number
}

/** 把灰度陆地掩码画进 1024×512 canvas 取像素（mask 白=陆地，黑=海洋） */
function readMask(img: HTMLImageElement): MaskData | null {
  const W = 1024
  const H = 512
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return null
  ctx.drawImage(img, 0, 0, W, H)
  return { data: ctx.getImageData(0, 0, W, H).data, W, H }
}

function isLand(mask: MaskData, u: number, lat: number): boolean {
  // 排除极冠冰盖与南极大陆（电影里的发动机主要沿人类大陆工业带分布）
  if (lat > 1.18 || lat < -1.15) return false
  const px = Math.min(mask.W - 1, Math.max(0, Math.floor(u * mask.W)))
  const py = Math.min(mask.H - 1, Math.max(0, Math.floor((0.5 - lat / Math.PI) * mask.H)))
  return mask.data[(py * mask.W + px) * 4] > 110
}

/** 经纬度（u∈[0,1], lat∈[-π/2,π/2]）→ 球面坐标（与 SphereGeometry UV 对齐） */
function writeSphere(out: Float32Array, i: number, u: number, lat: number, radius: number) {
  const uu = ((u % 1) + 1) % 1
  const phi = uu * Math.PI * 2
  const c = Math.cos(lat)
  out[i * 3] = radius * c * Math.cos(phi)
  out[i * 3 + 1] = radius * Math.sin(lat)
  out[i * 3 + 2] = radius * c * Math.sin(phi)
}

/** 用陆地掩码生成聚簇发动机点位；返回位置与有效点数 */
function buildLandPoints(mask: MaskData | null, radius: number, count: number) {
  const rand = mulberry32(20261218)
  const out = new Float32Array(count * 3)
  if (!mask) {
    // 无 canvas 兜底：均匀球面分布（不应在浏览器出现）
    for (let i = 0; i < count; i++) {
      const y = rand() * 2 - 1
      const phi = rand() * Math.PI * 2
      const r = Math.sqrt(1 - y * y)
      out[i * 3] = radius * r * Math.cos(phi)
      out[i * 3 + 1] = radius * y
      out[i * 3 + 2] = radius * r * Math.sin(phi)
    }
    return { pos: out, n: count }
  }

  // 1) 在大陆上选 520 个工业带中心（面积均匀采样）
  const centers: { u: number; lat: number; sigma: number }[] = []
  let guard = 0
  while (centers.length < CLUSTERS && guard < 80000) {
    guard++
    const u = rand()
    const lat = Math.asin(rand() * 2 - 1)
    if (!isLand(mask, u, lat)) continue
    // σ ∈ [0.45°, 2.0°]：小簇紧凑、大簇铺开成工业带；900 簇均摊每簇 ~13 点，避免叠成白斑
    const sigma = 0.008 + Math.pow(rand(), 1.6) * 0.027
    centers.push({ u, lat, sigma })
  }

  // 2) 每个点：85% 依附于某个工业带中心（高斯抖动），15% 大陆零散补点
  let n = 0
  let tries = 0
  while (n < count && tries < count * 24) {
    tries++
    let u: number
    let lat: number
    if (centers.length > 0 && rand() < 0.85) {
      const c = centers[Math.floor(rand() * centers.length)]
      const gLat = Math.sqrt(-2 * Math.log(Math.max(1e-6, rand()))) * Math.cos(Math.PI * 2 * rand())
      const gLon = Math.sqrt(-2 * Math.log(Math.max(1e-6, rand()))) * Math.cos(Math.PI * 2 * rand())
      lat = c.lat + gLat * c.sigma
      const lonScale = Math.max(0.25, Math.cos(c.lat))
      u = c.u + (gLon * c.sigma) / lonScale
      u = ((u % 1) + 1) % 1
      if (!isLand(mask, u, lat)) continue
    } else {
      u = rand()
      lat = Math.asin(rand() * 2 - 1)
      if (!isLand(mask, u, lat)) continue
    }
    writeSphere(out, n, u, lat, radius)
    n++
  }
  return { pos: n === count ? out : out.subarray(0, n * 3), n }
}

export default function EnginePlumeField({ radius }: { radius: number }) {
  // 陆地掩码（2048×1024 灰度）：既用于点位采样，也用于大陆地面辉光壳
  const maskTex = useTexture(T('earth-landmask-2k.png'))
  useMemo(() => {
    maskTex.colorSpace = THREE.NoColorSpace
    maskTex.anisotropy = 4
  }, [maskTex])
  const matRef = useRef<THREE.ShaderMaterial>(null)
  const firstIgnition = useGame((s) => s.milestones.firstIgnition)
  const globalIgnition = useGame((s) => s.milestones.globalIgnition)
  const doneEngines = useGame(
    (s) => s.facilities.filter((f) => f.defId === 'earth_engine' && f.phase >= (BUILDING_MAP.earth_engine?.phases ?? 1)).length,
  )
  const litRef = useRef(0)
  const smoothRef = useRef(0)

  // 目标点亮程度：开局只保留 1/3 待命微光，首次点火后加密，万机点火全亮
  const targetLit = globalIgnition ? 1.0 : firstIgnition ? Math.min(0.95, 0.58 + doneEngines * 0.04) : 0.34

  const { geometry } = useMemo(() => {
    const img = maskTex.image as HTMLImageElement | undefined
    const mask = img ? readMask(img) : null
    const { pos, n } = buildLandPoints(mask, radius * 1.004, COUNT)
    const sizes = new Float32Array(n)
    const seeds = new Float32Array(n)
    const rand = mulberry32(9157)
    for (let i = 0; i < n; i++) {
      // 8% 主力大发动机（更亮更长），其余普通机组
      const big = rand() < 0.08
      sizes[i] = big ? 1.15 + rand() * 0.34 : 0.5 + rand() * 0.52
      seeds[i] = rand()
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    g.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1))
    g.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1))
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), radius * 3)
    if (import.meta.env.DEV && typeof window !== 'undefined') {
      ;(window as unknown as Record<string, unknown>).__plumeStats = { count: n, clusters: CLUSTERS, extent: QUAD_EXTENT }
    }
    return { geometry: g }
  }, [maskTex, radius])

  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uLit: { value: 0 },
          uPointScale: { value: 1000 },
          uAspect: { value: 16 / 9 },
          uTint: { value: new THREE.Color('#ffffff') },
          uSunDir: { value: SHARED_SUN_DIR },
        },
        vertexShader: /* glsl */ `
          attribute float aSize;
          attribute float aSeed;
          uniform float uTime;
          uniform float uLit;
          uniform float uPointScale;
          uniform float uAspect;
          uniform vec3 uSunDir;
          varying vec2 vDir;
          varying float vLit;
          varying float vDay;
          void main() {
            vec4 mv = modelViewMatrix * vec4(position, 1.0);
            vec4 clip = projectionMatrix * mv;
            // 每点轻微散布的喷射方向，避免所有光柱像激光一样完全笔直
            vec3 jit = vec3(sin(aSeed * 91.7), cos(aSeed * 53.3), sin(aSeed * 37.1 + 1.7));
            vec3 radial = normalize(normalize(position) + jit * 0.038);
            vec4 mvTip = modelViewMatrix * vec4(position + radial * ${PLUME_LEN.toFixed(2)}, 1.0);
            vec4 clipTip = projectionMatrix * mvTip;
            vec2 n0 = clip.xy / clip.w;
            vec2 n1 = clipTip.xy / clipTip.w;
            vec2 d = (n1 - n0) * vec2(uAspect, 1.0);
            vDir = length(d) > 1e-5 ? normalize(d) : vec2(0.0, 1.0);
            gl_Position = clip;
            // 昼夜面因子：夜侧喷流更亮，昼侧略压低避免被亮地表吃掉
            vec3 wN = normalize(mat3(modelMatrix) * normalize(position));
            float dayT = dot(wN, normalize(uSunDir));
            vDay = smoothstep(-0.18, 0.5, dayT);
            float E = ${QUAD_EXTENT.toFixed(2)} * aSize;
            gl_PointSize = E * uPointScale / max(0.1, -mv.z);
            float flick = 0.9 + 0.1 * sin(uTime * (2.2 + aSeed * 4.5) + aSeed * 61.0);
            float lit = smoothstep(aSeed - 0.025, aSeed + 0.025, uLit);
            vLit = lit * flick;
          }
        `,
        fragmentShader: /* glsl */ `
          uniform vec3 uTint;
          varying vec2 vDir;
          varying float vLit;
          varying float vDay;
          void main() {
            if (vLit < 0.01) discard;
            // 归一化 quad 坐标：[-1,1]²，不依赖世界尺度，避免点精灵裁剪
            vec2 uv = vec2(gl_PointCoord.x - 0.5, 0.5 - gl_PointCoord.y) * 2.0;
            float r = length(uv);

            // 喷口：白热亮核 + 柔和青蓝光池
            float bloom = exp(-r * r * 120.0) * 0.72;
            float halo = exp(-r * r * 16.0) * 0.11;

            // 沿屏幕径向的等离子柱（细长、根部收敛、向尖端淡出）
            float along = dot(uv, vDir);
            float across = dot(uv, vec2(-vDir.y, vDir.x));
            float t = along / 0.88;
            float inside = step(0.0, t) * step(t, 1.0);
            float w = 0.042 + 0.115 * t;
            float fade = pow(max(1.0 - t, 0.0), 1.15) * smoothstep(0.0, 0.04, t);
            float plume = exp(-pow(across / w, 2.0) * 2.0) * inside * fade;
            float core = exp(-pow(across / (w * 0.32), 2.0) * 3.0) * inside
              * pow(max(1.0 - t, 0.0), 2.0) * smoothstep(0.0, 0.03, t);

            float energy = bloom + halo * 0.7 + plume * 0.9 + core * 0.58;
            vec3 deep = vec3(0.05, 0.26, 0.95);
            vec3 cyan = vec3(0.24, 0.64, 1.0);
            vec3 white = vec3(0.82, 0.94, 1.0);
            // 昼侧把白热核压成冷蓝细芒（电影里白天看地球是蓝白柔光，不是白色划痕）
            float dayMix = mix(1.0, 0.34, vDay);
            float heat = clamp(bloom * 0.9 + core * 0.95, 0.0, 1.0) * 0.34 * dayMix;
            vec3 col = mix(deep, cyan, clamp(energy * 1.2, 0.0, 1.0));
            col = mix(col, white, heat);
            col *= uTint;
            float nightBoost = mix(1.0, 0.42, vDay);
            float a = clamp(energy * vLit * nightBoost * 0.72, 0.0, 1.15);
            if (a < 0.012) discard;
            gl_FragColor = vec4(col * a, a);
          }
        `,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        depthTest: true,
        toneMapped: false,
      }),
    [],
  )

  useFrame((state, delta) => {
    const mat = matRef.current ?? material
    if (!mat) return
    smoothRef.current += (targetLit - smoothRef.current) * Math.min(1, delta * 2.2)
    litRef.current = smoothRef.current
    mat.uniforms.uTime.value = state.clock.elapsedTime
    mat.uniforms.uLit.value = litRef.current
    const cam = state.camera as THREE.PerspectiveCamera
    const h = state.size.height * state.gl.getPixelRatio()
    const fov = ((cam.fov ?? 50) * Math.PI) / 360
    mat.uniforms.uPointScale.value = (h * 0.5) / Math.tan(fov)
    mat.uniforms.uAspect.value = state.size.width / Math.max(1, state.size.height)
    // 比邻星阶段：偏暖的等离子色调
    const starSystem = useGame.getState().starSystem
    ;(mat.uniforms.uTint.value as THREE.Color).set(starSystem === 'proxima' ? '#ffd8c2' : '#d8efff')
    if (auraMatRef.current) auraMatRef.current.opacity = 0.02 + 0.05 * Math.min(1, litRef.current)
  })

  const auraTex = useMemo(() => radialGlowTexture(), [])
  const auraMatRef = useRef<THREE.SpriteMaterial>(null)

  return (
    <group>
      <points frustumCulled={false} geometry={geometry} material={material} raycast={() => null} />
      {/* 万机蓝光外晕：位于球心平面，被地球本体遮挡只露出轮廓外圈的一层淡光 */}
      {auraTex && (
        <sprite scale={[radius * 3.9, radius * 3.9, 1]} raycast={() => null}>
          <spriteMaterial
            ref={auraMatRef}
            map={auraTex}
            color="#2f86ff"
            transparent
            opacity={0.06}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
            depthTest
            toneMapped={false}
          />
        </sprite>
      )}
    </group>
  )
}