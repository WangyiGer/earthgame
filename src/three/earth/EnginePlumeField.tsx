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
 * 电影里最标志性的画面：地球夜面/大陆上密密麻麻的行星发动机，
 * 每一座都向外喷射亮蓝白色的等离子光柱，从轨道看像整颗星球
 * 长出一层「蓝色绒毛 / 光晕环」。
 *
 * 实现：
 *  · 直接从 4K 昼面贴图采样陆地像素 → 拒绝采样出 ~2600 个真实落在
 *    大陆上的发动机点位（与可见大陆严格对齐，不靠手写坐标）；
 *  · 单次 draw call 的 THREE.Points：顶点着色器把每个点的径向方向
 *    投影到屏幕空间，片元着色器同时画「喷口辉光核 + 沿径向拉伸的光柱」，
 *    带逐点闪烁与点火进度（未点亮 → 全亮），加法混合，不写深度；
 *  · 挂在地球自转组内，随地表同步旋转；背面点由深度测试遮挡，
 *    边缘处光柱伸出轮廓，形成电影里那种「带刺的蓝星」剪影。
 */

const T = (f: string) => `/textures/${f}`
const COUNT = 2000
const PLUME_LEN = 1.35 // 光柱长度（世界单位，R=8）
const BASE_EXTENT = 1.15 // 单点 quad 覆盖的基础直径（含喷口光晕）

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

/** 从昼面贴图采样陆地，生成球面点位（与 SphereGeometry UV 对齐） */
function buildLandPoints(img: HTMLImageElement, radius: number): Float32Array {
  const W = 1024
  const H = 512
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  const rand = mulberry32(20261218)
  if (!ctx) {
    // 无 canvas 时退化为均匀分布（仅兜底，不应在浏览器出现）
    const out = new Float32Array(COUNT * 3)
    for (let i = 0; i < COUNT; i++) {
      const y = rand() * 2 - 1
      const phi = rand() * Math.PI * 2
      const r = Math.sqrt(1 - y * y)
      out[i * 3] = radius * r * Math.cos(phi)
      out[i * 3 + 1] = radius * y
      out[i * 3 + 2] = radius * r * Math.sin(phi)
    }
    return out
  }
  ctx.drawImage(img, 0, 0, W, H)
  const data = ctx.getImageData(0, 0, W, H).data

  const isLand = (u: number, lat: number): boolean => {
    // 排除极冠（冰盖）与南极
    if (lat > 1.22 || lat < -1.05) return false
    const px = Math.min(W - 1, Math.max(0, Math.floor(u * W)))
    const py = Math.min(H - 1, Math.max(0, Math.floor((0.5 - lat / Math.PI) * H)))
    const i = (py * W + px) * 4
    const r = data[i] / 255
    const g = data[i + 1] / 255
    const b = data[i + 2] / 255
    // 海水：蓝通道显著高于红；陆地：红绿不低、蓝相对低
    const landScore = (r + g) * 0.5 - b * 0.85
    // 冰盖/云：高亮且低饱和
    if (r > 0.82 && g > 0.84 && b > 0.84) return false
    return landScore > 0.045
  }

  const out = new Float32Array(COUNT * 3)
  let n = 0
  let guard = 0
  while (n < COUNT && guard < COUNT * 60) {
    guard++
    // 面积均匀采样：lat = asin(2v-1)
    const u = rand()
    const lat = Math.asin(rand() * 2 - 1)
    if (!isLand(u, lat)) continue
    const phi = u * Math.PI * 2
    const c = Math.cos(lat)
    out[n * 3] = radius * c * Math.cos(phi)
    out[n * 3 + 1] = radius * Math.sin(lat)
    out[n * 3 + 2] = radius * c * Math.sin(phi)
    n++
  }
  return n === COUNT ? out : out.subarray(0, n * 3)
}

export default function EnginePlumeField({ radius }: { radius: number }) {
  const dayMap = useTexture(T('earth-day-4k-hi.jpg'))
  // 陆地掩码（2048×1024 灰度，与 JS 采样同口径），用于给大陆铺一层"万机集群地面辉光"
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

  // 目标点亮程度：电影风格 Earth 始终保有「万机"待命/点火"」的蓝色轮廓，
  // 首个发动机点火后加密，万机点火（globalIgnition）全亮。
  const targetLit = globalIgnition ? 1.0 : firstIgnition ? Math.min(0.95, 0.5 + doneEngines * 0.04) : 0.5

  const { geometry } = useMemo(() => {
    const img = dayMap.image as HTMLImageElement | undefined
    const pos = img ? buildLandPoints(img, radius * 1.004) : new Float32Array(0)
    const n = pos.length / 3
    const sizes = new Float32Array(n)
    const seeds = new Float32Array(n)
    const rand = mulberry32(9157)
    for (let i = 0; i < n; i++) {
      sizes[i] = 0.5 + rand() * 0.62
      seeds[i] = rand()
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    g.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1))
    g.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1))
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), radius * 3)
    return { geometry: g }
  }, [dayMap, radius])

  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uLit: { value: 0 },
          uPointScale: { value: 1000 },
          uAspect: { value: 16 / 9 },
          uPlumeLen: { value: PLUME_LEN },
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
          uniform float uPlumeLen;
          uniform vec3 uSunDir;
          varying vec2 vDir;
          varying float vLit;
          varying float vHalf;
          varying float vDay;
          void main() {
            vec4 mv = modelViewMatrix * vec4(position, 1.0);
            vec4 clip = projectionMatrix * mv;
            // 每点轻微散布的喷射方向，避免所有光柱像激光一样完全笔直
            vec3 jit = vec3(sin(aSeed * 91.7), cos(aSeed * 53.3), sin(aSeed * 37.1 + 1.7));
            vec3 radial = normalize(normalize(position) + jit * 0.045);
            vec4 mvTip = modelViewMatrix * vec4(position + radial * uPlumeLen, 1.0);
            vec4 clipTip = projectionMatrix * mvTip;
            vec2 n0 = clip.xy / clip.w;
            vec2 n1 = clipTip.xy / clipTip.w;
            vec2 d = (n1 - n0) * vec2(uAspect, 1.0);
            vDir = length(d) > 1e-5 ? normalize(d) : vec2(0.0, 1.0);
            gl_Position = clip;
            // 昼夜面因子：夜侧喷流更亮更蓝，昼侧略压低避免被亮地表吃掉
            vec3 wN = normalize(mat3(modelMatrix) * normalize(position));
            float dayT = dot(wN, normalize(uSunDir));
            vDay = smoothstep(-0.18, 0.5, dayT);
            float E = (uPlumeLen + ${BASE_EXTENT.toFixed(2)} * 0.62) * aSize;
            vHalf = E * 0.5;
            gl_PointSize = E * uPointScale / max(0.1, -mv.z);
            float flick = 0.88 + 0.12 * sin(uTime * (2.2 + aSeed * 4.5) + aSeed * 61.0);
            float lit = smoothstep(aSeed - 0.02, aSeed + 0.02, uLit);
            vLit = lit * flick;
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float uPlumeLen;
          uniform vec3 uTint;
          varying vec2 vDir;
          varying float vLit;
          varying float vHalf;
          varying float vDay;
          void main() {
            if (vLit < 0.01) discard;
            vec2 p = vec2(gl_PointCoord.x - 0.5, 0.5 - gl_PointCoord.y) * 2.0 * vHalf;
            float r = length(p);
            // 喷口：紧致亮核 + 柔和蓝色光池
            float bloom = exp(-r * r * 55.0) * 0.95;
            float halo = exp(-r * r * 9.0) * 0.16;

            // 沿屏幕径向的等离子光柱（细长、向尖端淡出）
            float along = dot(p, vDir);
            float across = dot(p, vec2(-vDir.y, vDir.x));
            float L = uPlumeLen * 0.94;
            float t = clamp(along / L, 0.0, 1.0);
            float inside = step(0.0, along) * step(along, L);
            float w = 0.032 + 0.095 * t;
            float plume = exp(-pow(across / w, 2.0) * 2.2) * inside;
            float core = exp(-pow(across / (w * 0.3), 2.0) * 3.2) * inside;
            float fade = pow(1.0 - t, 1.4) * smoothstep(0.0, 0.04, t);
            plume *= fade;
            core *= pow(1.0 - t, 2.2);

            float energy = bloom * 1.05 + halo * 0.5 + plume * 0.8 + core * 0.9;
            vec3 deep = vec3(0.05, 0.28, 0.95);
            vec3 cyan = vec3(0.25, 0.68, 1.0);
            vec3 white = vec3(0.78, 0.93, 1.0);
            float heat = clamp(bloom * 1.35 + core * 1.2, 0.0, 1.0) * 0.72;
            vec3 col = mix(deep, cyan, clamp(energy * 1.05, 0.0, 1.0));
            col = mix(col, white, heat);
            col *= uTint;
            float nightBoost = mix(1.14, 0.72, vDay);
            float a = clamp(energy * vLit * nightBoost, 0.0, 1.5);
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

  /**
   * 万机地面辉光壳：略大于地球的加法混合球壳，只在大陆（掩码）上叠加一层
   * 冷蓝色斑驳辉光 —— 电影里夜半球大陆被发动机群"点亮"的质感。
   * 夜侧强、昼侧弱；亮度随 uLit（点火进度）与水蓝色调同步。
   */
  const glowMaterial = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uLandMask: { value: maskTex },
          uLit: { value: 0 },
          uTime: { value: 0 },
          uSunDir: { value: SHARED_SUN_DIR },
          uTint: { value: new THREE.Color('#ffffff') },
        },
        vertexShader: /* glsl */ `
          varying vec2 vUv;
          varying vec3 vWN;
          void main() {
            vUv = uv;
            vWN = normalize(mat3(modelMatrix) * normal);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          uniform sampler2D uLandMask;
          uniform float uLit;
          uniform float uTime;
          uniform vec3 uSunDir;
          uniform vec3 uTint;
          varying vec2 vUv;
          varying vec3 vWN;
          void main() {
            float land = texture2D(uLandMask, vUv).r;
            if (land < 0.02) discard;
            // 大陆上的发动机集群分布感：两重高频斑驳 + 缓慢呼吸闪烁
            float n = 0.70
              + 0.18 * sin(vUv.x * 540.0 + sin(vUv.y * 170.0) * 4.0)
              + 0.12 * sin(vUv.y * 290.0 + cos(vUv.x * 120.0) * 3.0);
            float flick = 0.88 + 0.12 * sin(uTime * 2.2 + vUv.x * 260.0 + vUv.y * 140.0);
            float night = smoothstep(-0.18, 0.42, -dot(normalize(vWN), normalize(uSunDir)));
            float energy = land * (0.20 + 0.80 * night) * (0.30 + 0.70 * uLit) * n * flick;
            float a = clamp(energy * 0.5, 0.0, 1.0);
            vec3 deep = vec3(0.05, 0.28, 0.95);
            vec3 cyan = vec3(0.42, 0.78, 1.0);
            vec3 col = mix(deep, cyan, clamp(energy * 1.15, 0.0, 1.0)) * uTint;
            gl_FragColor = vec4(col * a, a);
          }
        `,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        depthTest: true,
        toneMapped: false,
      }),
    [maskTex],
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
    if (auraMatRef.current) auraMatRef.current.opacity = 0.08 + 0.14 * Math.min(1, litRef.current)
    // 地面辉光壳同步时间 / 点亮进度 / 色调
    glowMaterial.uniforms.uTime.value = state.clock.elapsedTime
    glowMaterial.uniforms.uLit.value = litRef.current
    ;(glowMaterial.uniforms.uTint.value as THREE.Color).copy(mat.uniforms.uTint.value as THREE.Color)
  })

  const auraTex = useMemo(() => radialGlowTexture(), [])
  const auraMatRef = useRef<THREE.SpriteMaterial>(null)

  return (
    <group>
      {/* 大陆万机集群地面辉光壳（略大于地表，加法混合，不参与拾取） */}
      <mesh material={glowMaterial} renderOrder={1} raycast={() => null}>
        <sphereGeometry args={[radius * 1.0035, 96, 64]} />
      </mesh>
      <points frustumCulled={false} geometry={geometry} material={material} raycast={() => null} />
      {/* 万机蓝光外晕：位于球心平面，被地球本体遮挡只露出轮廓外圈的光环 */}
      {auraTex && (
        <sprite scale={[radius * 4.8, radius * 4.8, 1]} raycast={() => null}>
          <spriteMaterial
            ref={auraMatRef}
            map={auraTex}
            color="#3aa8ff"
            transparent
            opacity={0.16}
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