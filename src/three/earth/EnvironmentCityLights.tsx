/**
 * 装饰性全球城市灯光（F3）
 * ---------------------------------------------------------------------------
 * 纯氛围层：模拟地球残存城市的灯海，不参与点击、不参与玩法。
 *   - 以 28 个真实大城市坐标为种子撒点，每座城市 18–30 颗，带高斯扩散；
 *   - 亮度显著低于玩家基地（点径 0.3–0.6，颜色偏暗），只做远景背景；
 *   - 每颗灯带一个“点火延迟”，万机点火时随 ripple 波前逐圈复亮成蓝白；
 *   - P1-6 残留：点阵与城核心柔光按 earthDayNight 共享太阳方向做昼夜掩码，
 *     昼侧熄灭不漏灯、夜侧显现；?nightMask=0 可回滚到全半球恒亮；
 *   - 不注册 raycast，永远点不到。
 */

import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { EARTH_R } from '../earthMath'
import { earthLights, ignitionDelay } from './earthLights'
import { radialGlowTexture } from './glowTexture'
import { NIGHT_MASK_ENABLED, SHARED_SUN_DIR, nightMaskFactor } from './earthDayNight'

const D2R = Math.PI / 180

/** 城核心柔光两端的颜色：模块级常量，避免每帧每城 new Color + 解析色串 */
const HUB_WARM = new THREE.Color('#ffcf94')
const HUB_COOL = new THREE.Color('#bfe8ff')

/** 城市种子：经度 / 纬度（度） / 灯点数 / 扩散半径（度） */
const HUBS: [number, number, number, number][] = [
  [116, 40, 30, 4.2], [121, 31, 28, 3.6], [113, 23, 24, 3.2], [139, 36, 26, 3.0],
  [127, 37, 22, 2.8], [77, 29, 26, 4.4], [73, 19, 22, 3.4], [88, 22, 20, 2.8],
  [107, -6, 24, 3.8], [101, 14, 18, 3.0], [55, 25, 18, 3.2], [51, 35, 18, 3.0],
  [31, 30, 22, 3.2], [3, 6, 24, 4.2], [28, -26, 20, 3.6], [37, -1, 16, 3.2],
  [0, 51, 24, 3.2], [2, 49, 22, 3.0], [13, 52, 20, 3.0], [37, 56, 20, 3.4],
  [-74, 41, 28, 3.6], [-88, 42, 20, 3.2], [-118, 34, 24, 3.4], [-99, 19, 22, 3.2],
  [-47, -24, 22, 3.4], [-58, -35, 16, 2.8], [-77, -12, 14, 2.6], [151, -34, 16, 2.8],
]

const VERT = /* glsl */ `
  attribute float aPhase;
  attribute float aSize;
  attribute float aDelay;
  attribute vec3 aColor;
  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uBlackout;
  uniform float uRipple;
  uniform float uBlue;
  uniform vec3 uSunDir;
  uniform float uNightMask;
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    float relit = smoothstep(aDelay * 0.62, aDelay * 0.62 + 0.3, uRipple);
    float k = mix(1.0 - uBlackout, 1.0, relit);
    float tw = 0.7 + 0.3 * sin(uTime * 1.7 + aPhase);
    vec3 blue = vec3(0.72, 0.92, 1.0);
    vColor = mix(aColor, blue, uBlue * relit);
    // P1-6：世界法线（贴地球面，径向即法线）点乘太阳方向，昼侧压掉城灯、夜侧保留；
    // 晨昏线 0.12/-0.12 smoothstep 过渡，与地表 emissiveMap 掩码同一口径。
    vec3 worldNormal = normalize((modelMatrix * vec4(position, 1.0)).xyz);
    float dnDot = dot(worldNormal, uSunDir);
    float dnT = clamp((0.12 - dnDot) / 0.24, 0.0, 1.0);
    float dnNight = dnT * dnT * (3.0 - 2.0 * dnT);
    float maskK = mix(1.0, dnNight, uNightMask);
    vAlpha = k * (0.6 + 0.4 * tw) * (0.9 + 0.1 * relit) * maskK;
    gl_PointSize = clamp(aSize * uPixelRatio * (100.0 / max(2.0, -mv.z)) * (1.0 + 0.9 * uBlue * relit), 1.0, 4.5);
    gl_Position = projectionMatrix * mv;
  }
`

const FRAG = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    vec2 d = gl_PointCoord - 0.5;
    float r = length(d);
    if (r > 0.5) discard;
    float a = smoothstep(0.5, 0.05, r);
    a *= a;
    gl_FragColor = vec4(vColor, a * vAlpha);
  }
`

function mulberry32(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function gauss(rnd: () => number) {
  const u = Math.max(1e-6, rnd())
  const v = rnd()
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(Math.PI * 2 * v)
}

export default function EnvironmentCityLights() {
  const matRef = useRef<THREE.ShaderMaterial>(null)

  const built = useMemo(() => {
    const rnd = mulberry32(20261104)
    const DETAIL = 2
    const total = HUBS.reduce((n, h) => n + h[2] * DETAIL, 0)
    const pos = new Float32Array(total * 3)
    const color = new Float32Array(total * 3)
    const phase = new Float32Array(total)
    const size = new Float32Array(total)
    const delay = new Float32Array(total)
    const c = new THREE.Color()
    const hubs: { pos: [number, number, number]; size: number; delay: number }[] = []
    let i = 0

    for (const [lonD, latD, count, spread] of HUBS) {
      for (let k = 0; k < count * DETAIL; k++) {
        const lon = (lonD + gauss(rnd) * spread * 0.5) * D2R
        const lat = Math.max(-1.2, Math.min(1.2, (latD + gauss(rnd) * spread * 0.5) * D2R))
        const r = EARTH_R * 1.02
        pos[i * 3] = r * Math.cos(lat) * Math.cos(lon)
        pos[i * 3 + 1] = r * Math.sin(lat)
        pos[i * 3 + 2] = r * Math.cos(lat) * Math.sin(lon)

        // 暖白为主，少量偏黄，整体比玩家基地暗一档
        const warm = rnd() < 0.7
        c.set(warm ? '#ffd9a0' : '#dcefff')
        c.multiplyScalar(0.95 + rnd() * 0.35)
        color[i * 3] = c.r
        color[i * 3 + 1] = c.g
        color[i * 3 + 2] = c.b

        phase[i] = rnd() * Math.PI * 2
        size[i] = 0.55 + rnd() * 0.38
        delay[i] = ignitionDelay(lon, lat)
        i++
      }
      // 城市核心的一团柔光：比灯点更容易被读成“城市”，也更像航拍里的光污染
      const hl = lonD * D2R
      const hb = latD * D2R
      const hr = EARTH_R * 1.015
      hubs.push({
        pos: [hr * Math.cos(hb) * Math.cos(hl), hr * Math.sin(hb), hr * Math.cos(hb) * Math.sin(hl)],
        size: 0.48 + rnd() * 0.34,
        delay: ignitionDelay(hl, hb),
      })
    }

    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    geo.setAttribute('aColor', new THREE.BufferAttribute(color, 3))
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1))
    geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1))
    geo.setAttribute('aDelay', new THREE.BufferAttribute(delay, 1))
    return { geo, hubs }
  }, [])

  const geometry = useMemo(() => built.geo, [built])
  const hubMat = useMemo(
    () =>
      new THREE.SpriteMaterial({
        map: radialGlowTexture(),
        color: '#ffcf94',
        transparent: true,
        opacity: 0.1,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
    [],
  )
  // 每座城市核心柔光独立材质：单材质无法逐城做昼夜掩码，克隆一份供逐精灵衰减
  const hubMats = useMemo(() => built.hubs.map(() => hubMat.clone()), [built, hubMat])
  const hubGroup = useRef<THREE.Group>(null)

  useEffect(
    () => () => {
      geometry.dispose()
      hubMat.dispose()
      hubMats.forEach((m) => m.dispose())
    },
    [geometry, hubMat, hubMats],
  )

  const _hubV = useRef(new THREE.Vector3())

  useFrame((state) => {
    const mat = matRef.current
    if (!mat) return
    mat.uniforms.uTime.value = state.clock.elapsedTime
    mat.uniforms.uPixelRatio.value = Math.min(2, state.gl.getPixelRatio())
    mat.uniforms.uBlackout.value = earthLights.blackout
    mat.uniforms.uRipple.value = earthLights.ripple
    mat.uniforms.uBlue.value = earthLights.ignition
    // 城市核心柔光：跟随全局断电/复亮；逐城按世界法线 × 共享太阳方向做昼夜衰减
    const relit = Math.min(1, Math.max(0, (earthLights.ripple - 0.15) / 0.55))
    const k = (1 - earthLights.blackout) * (1 - relit) + relit
    const boost = 1 + 1.3 * earthLights.ignition * relit
    const v = _hubV.current
    built.hubs.forEach((_h, i) => {
      const sprite = hubGroup.current?.children[i]
      const m = hubMats[i]
      if (!sprite || !m) return
      sprite.getWorldPosition(v)
      v.normalize()
      const night = NIGHT_MASK_ENABLED ? nightMaskFactor(v.dot(SHARED_SUN_DIR)) : 1
      m.opacity = 0.1 * k * night * boost
      m.color.copy(HUB_WARM).lerp(HUB_COOL, earthLights.ignition * relit * 0.8)
    })
  })

  return (
    <>
    <points geometry={geometry} raycast={() => null} frustumCulled={false}>
      <shaderMaterial
        ref={matRef}
        uniforms={{
          uTime: { value: 0 },
          uPixelRatio: { value: 1 },
          uBlackout: { value: 0 },
          uRipple: { value: 0 },
          uBlue: { value: 0 },
          uSunDir: { value: SHARED_SUN_DIR },
          uNightMask: { value: NIGHT_MASK_ENABLED ? 1 : 0 },
        }}
        vertexShader={VERT}
        fragmentShader={FRAG}
        transparent
        depthWrite={false}
        blending={THREE.AdditiveBlending}
        toneMapped={false}
      />
    </points>
    <group ref={hubGroup}>
      {built.hubs.map((h, idx) => (
        <sprite key={idx} position={h.pos} scale={[h.size, h.size, 1]} material={hubMats[idx]} raycast={() => null} />
      ))}
    </group>
    </>
  )
}
