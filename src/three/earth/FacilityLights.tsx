/**
 * 宏观 LOD：设施“灯火化”（F2/F3）
 * ---------------------------------------------------------------------------
 * 拉远时不再渲染实体模型，而是用一层密集的暖黄/青色光点 + 地面光晕 + 中心
 * Sprite 航灯来代表基地。灵感来自夜半球航拍：你看到的不是楼，是楼里透出的灯。
 *
 * 实现要点：
 *   - 光点用原生 `Points` + 自定义 ShaderMaterial（逐点相位闪烁、按距离衰减），
 *     不依赖任何贴图 / 外部库；
 *   - 地面光晕与中心航灯共用程序化径向渐变贴图（`glowTexture.ts`），
 *     additive 叠加，在黑色太空与暗色地表上非常亮；
 *   - 行星发动机额外保留一根细长高亮光柱作为视觉锚点，按相机距离淡出，
 *     俯瞰整颗地球时自动收敛（光柱高 4.2 ≈ 地球半径 8 的 52%，全强度会抢戏）；
 *   - 生成过程用 uid 派生的确定性随机，同一设施每次加载灯点位置一致。
 *
 * F3 追加：万机点火的“全球断电 → 涟漪复亮”由 `earthLights` 总线驱动。
 *   - blackout 1：所有灯点 / 光晕 / 航灯 / 光柱一起熄灭；
 *   - ripple 波前越过该设施（按 delay）后，重新亮成更耀眼的蓝白色。
 *
 * 2026-11 视觉评审修复（并入，无回退）：
 *   P0 灯点叠加烧白：片元着色器改为“单点能量封顶”路线
 *      （smoothstep 软边 + pow(1.6) 柔化 + min(col, 0.85) 手动限幅）。
 *      注意：不能用 toneMapped={true} 修 ShaderMaterial —— three 的 tone mapping
 *      chunk 对 ShaderMaterial 不生效，手动封顶才对；toneMapped={false} 保留。
 *   P1 光晕过亮 / 光柱抢戏：地面光晕 0.3→0.2、光晕平面 padR*3.4→padR*2.8；
 *      光柱内柱 0.9→0.65、顶端 Sprite 0.9→0.7，三段材质统一乘一条相机距离淡出曲线。
 *   P2 逐点亮度方差：新增 aIntensity（0.55–1.0 随机），打破同质化叠加。
 *   ⚠ 合并说明：以上修复与 F3 点火总线（uBlackout / uRipple / uBlue / uDelay）
 *      共存于同一套 uniform —— 视觉修复改的是“单点能量”，点火演出改的是
 *      “该点是否亮 / 多亮”，两者正交，故可同时生效而不互相覆盖。
 */

import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { pointSpriteTexture, radialGlowTexture } from './glowTexture'
import { earthLights, smoothstep01 } from './earthLights'

const WARM = new THREE.Color('#ffa85a')
const CYAN = new THREE.Color('#7fe9ff')
const HOT = new THREE.Color('#fff1d6')
const BLUE = new THREE.Color('#bfe8ff')

function mulberry32(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/**
 * 行星发动机光柱距离淡出（相机 → 设施距离，世界单位）：
 *   d ≤ 21 全强度（拉近后光柱是“这是发动机”的识别锚点）；
 *   d ≥ 42 收至 32%（整颗地球俯瞰时只剩一根克制的细线）。
 * 火花层只在灯火 LOD 出现（d ≳ 20），曲线起点与 LOD_NEAR=21 对齐。
 */
const BEAM_FADE_NEAR = 21
const BEAM_FADE_FAR = 42
const BEAM_FADE_FLOOR = 0.32

/** 光柱三段材质的基础强度（useFrame 里再乘淡出系数 × 点火系数） */
const BEAM_OUTER_A = 0.32
const BEAM_INNER_A = 0.65
const BEAM_TIP_A = 0.7

/** 地面光晕 / 中心航灯的基础强度（2026-12：中心航灯 0.32→0.24，避免俯瞰读成「蓝色圆币」） */
const GROUND_HALO_A = 0.2
const BEACON_A = 0.24

const VERT = /* glsl */ `
  attribute float aPhase;
  attribute float aSize;
  attribute float aIntensity;
  attribute vec3 aColor;
  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uBlackout;
  uniform float uRipple;
  uniform float uBlue;
  uniform float uDelay;
  varying vec3 vColor;
  varying float vTwinkle;
  varying float vIntensity;
  varying float vK;
  varying float vBoost;

  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    float tw = 0.6 + 0.4 * sin(uTime * 2.1 + aPhase);
    // F3 点火：波前越过本设施（按 delay）后重新点亮
    float relit = smoothstep(uDelay * 0.62, uDelay * 0.62 + 0.3, uRipple);
    float k = mix(1.0 - uBlackout, 1.0, relit);
    vTwinkle = tw;
    vK = k;
    vIntensity = aIntensity;
    vBoost = 1.0 + 0.65 * uBlue * relit;
    vColor = mix(aColor, vec3(0.72, 0.92, 1.0), uBlue * relit);
    // 距离衰减 + 9px 上限：近景不出现散景球，远景仍清晰
    gl_PointSize = clamp(
      aSize * uPixelRatio * (260.0 / max(2.0, -mv.z)) * (0.8 + 0.4 * tw) * (1.0 + 0.35 * uBlue * relit),
      1.0,
      9.0
    );
    gl_Position = projectionMatrix * mv;
  }
`

const FRAG = /* glsl */ `
  varying vec3 vColor;
  varying float vTwinkle;
  varying float vIntensity;
  varying float vK;
  varying float vBoost;

  void main() {
    vec2 d = gl_PointCoord - 0.5;
    float r = length(d);
    if (r > 0.5) discard;
    float a = smoothstep(0.5, 0.0, r);
    a = pow(a, 1.6);                       // 边缘柔化，消除“硬边圆/锯齿感”
    vec3 col = vColor * (0.42 + 0.26 * vTwinkle) * vIntensity * vBoost;
    col = min(col, vec3(0.85));            // 叠加前封顶：保颜色，不烧白
    gl_FragColor = vec4(col, a * 0.85 * vK);
  }
`

/** 每层级的灯点数量：越高层级越密 */
const LIGHT_COUNT = [58, 82, 112]

export default function FacilityLights({
  tier,
  seed,
  engine = false,
  accent = '#ffd9a0',
  delay = 0,
}: {
  tier: number
  seed: number
  engine?: boolean
  accent?: string
  /** 点火波前到达该设施的归一化延迟（0=原点，1=对跖点） */
  delay?: number
}) {
  /*
   * 灯群半径不跟实体机坪走：现实里城市的灯光会溢出到周边道路与厂区，
   * 比建筑本体大一圈才像“灯海”。数值是世界单位，不受模型缩放影响。
   */
  const padR = 1.15 + tier * 0.3
  const material = useRef<THREE.ShaderMaterial>(null)
  const rootRef = useRef<THREE.Group>(null)
  const glowMat = useRef<THREE.MeshBasicMaterial>(null)
  const haloMat = useRef<THREE.SpriteMaterial>(null)
  /** 光柱三段材质引用（距离淡出用） */
  const beamOuterMat = useRef<THREE.MeshBasicMaterial>(null)
  const beamInnerMat = useRef<THREE.MeshBasicMaterial>(null)
  const beamTipMat = useRef<THREE.SpriteMaterial>(null)
  /** useFrame 复用，避免每帧分配 */
  const worldPos = useMemo(() => new THREE.Vector3(), [])

  const accentColor = useMemo(() => new THREE.Color(accent), [accent])
  const tmpColor = useMemo(() => new THREE.Color(), [])

  const geometry = useMemo(() => {
    const rnd = mulberry32(seed || 1)
    const count = LIGHT_COUNT[tier] ?? LIGHT_COUNT[0]
    const pos = new Float32Array(count * 3)
    const color = new Float32Array(count * 3)
    const phase = new Float32Array(count)
    const size = new Float32Array(count)
    const intensity = new Float32Array(count)
    const c = new THREE.Color()

    for (let i = 0; i < count; i++) {
      // 均匀撒点 + 中心偏密（sqrt 会让面积均匀，这里用 pow 让中心更亮）
      const a = rnd() * Math.PI * 2
      // 82% 集中在基地本体，18% 撒到外围道路/厂区，形成“灯海”而不是一个点
      const rr =
        rnd() < 0.18
          ? padR * (1.1 + rnd() * 0.85)
          : Math.pow(rnd(), 0.72) * padR * 1.18
      pos[i * 3] = Math.cos(a) * rr
      pos[i * 3 + 1] = 0.015 + (i % 7) * 0.0004
      pos[i * 3 + 2] = Math.sin(a) * rr

      const cyan = rnd() < 0.2
      c.copy(cyan ? CYAN : WARM)
      // 少量“主灯”更亮更白
      const master = rnd() > 0.9
      if (master) c.lerp(HOT, 0.6)
      color[i * 3] = c.r
      color[i * 3 + 1] = c.g
      color[i * 3 + 2] = c.b
      phase[i] = rnd() * Math.PI * 2
      size[i] = (master ? 0.95 : 0.66) + rnd() * 0.4
      // P2 逐点亮度方差：真实灯海里每扇窗的亮度都不一样，
      // 同质化叠加正是“烧白成一块”的帮凶之一。0.55–1.0 随机。
      intensity[i] = 0.55 + rnd() * 0.45
    }

    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    geo.setAttribute('aColor', new THREE.BufferAttribute(color, 3))
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1))
    geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1))
    geo.setAttribute('aIntensity', new THREE.BufferAttribute(intensity, 1))
    return geo
  }, [seed, tier, padR])

  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uPixelRatio: { value: Math.min(2, typeof window !== 'undefined' ? window.devicePixelRatio : 1) },
      uBlackout: { value: 0 },
      uRipple: { value: 0 },
      uBlue: { value: 0 },
      uDelay: { value: delay },
    }),
    [delay],
  )

  useEffect(() => () => geometry.dispose(), [geometry])

  useFrame((state) => {
    // ---- F3 点火系数：blackout 断电 / ripple 波前 / ignition 复亮 ----
    const relit = smoothstep01((earthLights.ripple - delay * 0.62) / 0.3)
    const k = (1 - earthLights.blackout) * (1 - relit) + relit
    const blue = earthLights.ignition * relit

    const mat = material.current
    if (mat) {
      mat.uniforms.uTime.value = state.clock.elapsedTime
      mat.uniforms.uPixelRatio.value = Math.min(2, state.gl.getPixelRatio())
      mat.uniforms.uBlackout.value = earthLights.blackout
      mat.uniforms.uRipple.value = earthLights.ripple
      mat.uniforms.uBlue.value = earthLights.ignition
    }

    tmpColor.copy(accentColor).lerp(BLUE, blue * 0.75)
    if (glowMat.current) {
      glowMat.current.opacity = GROUND_HALO_A * k
      glowMat.current.color.copy(tmpColor)
    }
    if (haloMat.current) {
      haloMat.current.opacity = BEACON_A * k
      haloMat.current.color.copy(tmpColor)
    }

    // ---- 光柱：相机距离淡出 × 点火系数（仅 engine 设施需要） ----
    if (!engine || !rootRef.current) return
    // 灯火层被 LOD 隐藏时跳过（沿父链查 visible，几层指针跳转，成本可忽略）
    for (let o: THREE.Object3D | null = rootRef.current; o; o = o.parent) {
      if (!o.visible) return
    }
    rootRef.current.getWorldPosition(worldPos)
    const d = state.camera.position.distanceTo(worldPos)
    const t = Math.min(1, Math.max(0, (d - BEAM_FADE_NEAR) / (BEAM_FADE_FAR - BEAM_FADE_NEAR)))
    const fade = 1 - (1 - BEAM_FADE_FLOOR) * (t * t * (3 - 2 * t)) // smoothstep，零分配
    if (beamOuterMat.current) beamOuterMat.current.opacity = BEAM_OUTER_A * fade * k * (1 + blue)
    if (beamInnerMat.current) beamInnerMat.current.opacity = BEAM_INNER_A * fade * k * (1 + blue * 0.6)
    if (beamTipMat.current) beamTipMat.current.opacity = BEAM_TIP_A * fade * k
  })

  const glow = radialGlowTexture()
  const core = pointSpriteTexture()

  return (
    <group ref={rootRef}>
      {/* 地面光晕：从内向外渐隐，把实体与地表的交界“融进光里” */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.008, 0]} raycast={() => null}>
        <planeGeometry args={[padR * 2.8, padR * 2.8]} />
        <meshBasicMaterial
          ref={glowMat}
          map={glow}
          color={accent}
          transparent
          opacity={GROUND_HALO_A}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>

      {/* 灯点群 */}
      <points geometry={geometry} raycast={() => null} frustumCulled={false}>
        <shaderMaterial
          ref={material}
          uniforms={uniforms}
          vertexShader={VERT}
          fragmentShader={FRAG}
          transparent
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          toneMapped={false}
        />
      </points>

      {/* 中心航灯：远景下这一颗最亮的点，负责“这是基地”的识别 */}
      <sprite position={[0, padR * 0.12, 0]} scale={[padR * 0.55, padR * 0.55, 1]} raycast={() => null}>
        <spriteMaterial
          ref={haloMat}
          map={core}
          color={accent}
          transparent
          opacity={BEACON_A}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </sprite>

      {/* 行星发动机：细长极光柱作为视觉锚点（与喷口灯群同轴），三段透明度统一乘距离淡出 */}
      {engine && (
        <group>
          <mesh position={[0, 1.5, 0]} raycast={() => null}>
            <cylinderGeometry args={[0.012, 0.05, 3.0, 8, 1, true]} />
            <meshBasicMaterial
              ref={beamOuterMat}
              color="#9fe4ff"
              transparent
              opacity={BEAM_OUTER_A}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
              side={THREE.DoubleSide}
              toneMapped={false}
            />
          </mesh>
          <mesh position={[0, 1.5, 0]} raycast={() => null}>
            <cylinderGeometry args={[0.006, 0.014, 3.0, 6, 1, true]} />
            <meshBasicMaterial
              ref={beamInnerMat}
              color="#f2fbff"
              transparent
              opacity={BEAM_INNER_A}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
              side={THREE.DoubleSide}
              toneMapped={false}
            />
          </mesh>
          <sprite position={[0, 3.02, 0]} scale={[0.32, 0.32, 1]} raycast={() => null}>
            <spriteMaterial
              ref={beamTipMat}
              map={glow}
              color="#d8f4ff"
              transparent
              opacity={BEAM_TIP_A}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
              toneMapped={false}
            />
          </sprite>
        </group>
      )}

      {/* 远景可点击区域：不可见但可 raycast，保证灯群状态下仍能选中设施 */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}>
        <circleGeometry args={[padR * 1.3, 20]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
    </group>
  )
}
