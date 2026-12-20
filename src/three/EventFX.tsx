import * as THREE from 'three'
import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { useGame } from '../store/useStore'
import { inRocketSequence } from '../game/viewMachine'

/**
 * 灾变事件 3D 演出层（docs/04-玩法设计-v1.0 §5/§6）
 * ----------------------------------------------------------------
 * - solar_storm  太阳风暴：月面天空偏红辉光 + 高能粒子流（横掠月面）
 * - meteor_rain  陨石雨：天空流光 + 坠落轨迹（预警期即可见逼近的流星群）
 * - moonquake    月震：地平线扬尘 + 地面扩散震波环（地面抖动由 LunaScene
 *                的 QuakeGroup 完成，不直接动相机以免干扰 OrbitControls）
 *
 * 数据只读 store：activeEvents / eventWarnings / day。
 * 预警阶段给 0.15~0.45 的渐强强度，激活后 1.0；全部走加法混合，0 强度时
 * 组件不挂载（无 draw call 浪费）。
 */

/** 预警倒计时 → 渐强强度：越接近 atDay 越明显 */
function warningStrength(
  warnings: { id: string; atDay: number }[],
  id: string,
  day: number,
  warnDays: number,
): number {
  const w = warnings.find((x) => x.id === id)
  if (!w) return 0
  const k = THREE.MathUtils.clamp(1 - (w.atDay - day) / warnDays, 0, 1)
  return 0.15 + 0.3 * k
}

/* ================================================================
 * 太阳风暴：红色天幕 + 地平线热霾 + 双层高能粒子流（线状流光）
 * ================================================================ */
function SolarStormFX({ strength }: { strength: number }) {
  const groupRef = useRef<THREE.Group>(null)
  const domeMat = useRef<THREE.ShaderMaterial>(null)
  const hazeMat = useRef<THREE.MeshBasicMaterial>(null)
  const streakMat = useRef<THREE.LineBasicMaterial>(null)
  const headMat = useRef<THREE.PointsMaterial>(null)
  const linesRef = useRef<THREE.LineSegments>(null)
  const headsRef = useRef<THREE.Points>(null)

  const COUNT = 260
  const SPAN_X = 70
  const SPAN_Y = 42
  const SPAN_Z = 55

  const { base, speeds, linePos, headPos } = useMemo(() => {
    const base = new Float32Array(COUNT * 3)
    const speeds = new Float32Array(COUNT)
    for (let i = 0; i < COUNT; i++) {
      // 环绕相机的风场：x 全宽、y 半空、z 纵深
      base[i * 3] = (Math.random() * 2 - 1) * SPAN_X
      base[i * 3 + 1] = Math.random() * SPAN_Y
      base[i * 3 + 2] = (Math.random() * 2 - 1) * SPAN_Z
      speeds[i] = 9 + Math.random() * 16
    }
    return {
      base,
      speeds,
      linePos: new Float32Array(COUNT * 2 * 3),
      headPos: new Float32Array(COUNT * 3),
    }
  }, [])

  /** 粒子风方向（自左前方斜掠月面） */
  const dir = useMemo(() => new THREE.Vector3(0.9, -0.16, 0.4).normalize(), [])

  const kRef = useRef(0)

  useFrame((s, delta) => {
    if (!groupRef.current) return
    kRef.current += (strength - kRef.current) * Math.min(1, delta * 1.8)
    const k = kRef.current
    groupRef.current.visible = k > 0.004
    if (!groupRef.current.visible) return
    const t = s.clock.elapsedTime
    // 材质强度：天幕偏红是核心读感，粒子流次之
    // 太阳风暴天幕改为「地平线红晕 + 天顶保持漆黑」的渐层：整片天空染红会像火星，
    // 电影里的月面太阳风暴是黑星空下的赤红低空辉光 + 高能粒子流。
    if (domeMat.current) domeMat.current.uniforms.uOpacity.value = 0.28 * k
    if (hazeMat.current) hazeMat.current.opacity = 0.16 * k
    if (streakMat.current) streakMat.current.opacity = 0.5 * k
    if (headMat.current) headMat.current.opacity = 0.85 * k

    const headAttr = headsRef.current?.geometry.attributes.position
    const lineAttr = linesRef.current?.geometry.attributes.position
    if (!headAttr || !lineAttr) return
    const hp = headAttr.array as Float32Array
    const lp = lineAttr.array as Float32Array
    const spanX = SPAN_X * 2
    const spanY = SPAN_Y
    const spanZ = SPAN_Z * 2
    for (let i = 0; i < COUNT; i++) {
      const travel = t * speeds[i]
      // 每个轴独立 wrap，保持粒子始终在相机周围的风场里
      const x = (((base[i * 3] + dir.x * travel + SPAN_X) % spanX) + spanX) % spanX - SPAN_X
      const y = (((base[i * 3 + 1] + dir.y * travel) % spanY) + spanY) % spanY
      const z = (((base[i * 3 + 2] + dir.z * travel + SPAN_Z) % spanZ) + spanZ) % spanZ - SPAN_Z
      hp[i * 3] = x
      hp[i * 3 + 1] = y
      hp[i * 3 + 2] = z
      const len = 0.9 + ((i * 0.377) % 1) * 1.9
      lp[i * 6] = x
      lp[i * 6 + 1] = y
      lp[i * 6 + 2] = z
      lp[i * 6 + 3] = x - dir.x * len
      lp[i * 6 + 4] = y - dir.y * len
      lp[i * 6 + 5] = z - dir.z * len
    }
    headAttr.needsUpdate = true
    lineAttr.needsUpdate = true
  })

  return (
    <group ref={groupRef} name="fx-solar">
      {/* 地平线红晕天幕（从内部看：vH 越低越红，天顶透明保黑）*/}
      <mesh raycast={() => null} frustumCulled={false}>
        <sphereGeometry args={[150, 28, 18]} />
        <shaderMaterial
          ref={domeMat}
          side={THREE.BackSide}
          transparent
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          uniforms={{ uOpacity: { value: 0 } }}
          vertexShader={/* glsl */ `
            varying float vH;
            void main() {
              vH = normalize(position).y;
              gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            }
          `}
          fragmentShader={/* glsl */ `
            uniform float uOpacity;
            varying float vH;
            void main() {
              float horizon = 1.0 - smoothstep(-0.02, 0.52, vH);
              float band = pow(horizon, 1.7);
              vec3 col = mix(vec3(0.42, 0.07, 0.03), vec3(1.0, 0.34, 0.14), horizon);
              gl_FragColor = vec4(col * band * uOpacity, 1.0);
              #include <tonemapping_fragment>
              #include <colorspace_fragment>
            }
          `}
        />
      </mesh>
      {/* 地平线热霾（贴地一圈橙红雾带）*/}
      <mesh position={[0, 5, 0]} raycast={() => null} frustumCulled={false}>
        <cylinderGeometry args={[92, 104, 24, 40, 1, true]} />
        <meshBasicMaterial
          ref={hazeMat}
          color="#ff5a20"
          side={THREE.DoubleSide}
          transparent
          opacity={0}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </mesh>
      {/* 高能粒子流：线状流光 + 亮核粒子 */}
      <lineSegments ref={linesRef} raycast={() => null} frustumCulled={false}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[linePos, 3]} />
        </bufferGeometry>
        <lineBasicMaterial ref={streakMat} color="#ff9a52" transparent opacity={0} blending={THREE.AdditiveBlending} depthWrite={false} />
      </lineSegments>
      <points ref={headsRef} raycast={() => null} frustumCulled={false}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[headPos, 3]} />
        </bufferGeometry>
        <pointsMaterial
          ref={headMat}
          color="#ffd0a8"
          size={0.16}
          transparent
          opacity={0}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          sizeAttenuation
        />
      </points>
      {/* 灯已上移到 EventLights（常驻灯表，强度驱动）——不随事件组显隐 */}
    </group>
  )
}

/* ================================================================
 * 陨石雨：天空坠落流星（发光头点 + 拉长尾迹线），预警期即可见逼近
 * ================================================================ */
function MeteorRainFX({ strength }: { strength: number }) {
  const groupRef = useRef<THREE.Group>(null)
  const headMat = useRef<THREE.PointsMaterial>(null)
  const trailMat = useRef<THREE.LineBasicMaterial>(null)
  const headsRef = useRef<THREE.Points>(null)
  const trailsRef = useRef<THREE.LineSegments>(null)
  const kRef = useRef(0)

  const COUNT = 96
  const SPAN = 70
  const TOP = 76

  const { base, speeds, trailPos, headPos } = useMemo(() => {
    const base = new Float32Array(COUNT * 3)
    const speeds = new Float32Array(COUNT)
    for (let i = 0; i < COUNT; i++) {
      base[i * 3] = (Math.random() * 2 - 1) * SPAN
      base[i * 3 + 1] = Math.random() * TOP
      base[i * 3 + 2] = (Math.random() * 2 - 1) * SPAN
      speeds[i] = 16 + Math.random() * 26
    }
    return {
      base,
      speeds,
      trailPos: new Float32Array(COUNT * 2 * 3),
      headPos: new Float32Array(COUNT * 3),
    }
  }, [])

  /** 坠落方向（斜向月面，略带侧向）*/
  const dir = useMemo(() => new THREE.Vector3(0.34, -1, 0.2).normalize(), [])

  useFrame((s, delta) => {
    if (!groupRef.current) return
    kRef.current += (strength - kRef.current) * Math.min(1, delta * 2.2)
    const k = kRef.current
    groupRef.current.visible = k > 0.004
    if (!groupRef.current.visible) return
    const t = s.clock.elapsedTime
    if (headMat.current) headMat.current.opacity = 0.95 * k
    if (trailMat.current) trailMat.current.opacity = 0.6 * k

    const headAttr = headsRef.current?.geometry.attributes.position
    const trailAttr = trailsRef.current?.geometry.attributes.position
    if (!headAttr || !trailAttr) return
    const hp = headAttr.array as Float32Array
    const tp = trailAttr.array as Float32Array
    for (let i = 0; i < COUNT; i++) {
      const travel = t * speeds[i]
      const x = (((base[i * 3] + dir.x * travel + SPAN) % (SPAN * 2)) + SPAN * 2) % (SPAN * 2) - SPAN
      const y = TOP - ((base[i * 3 + 1] + -dir.y * travel) % TOP)
      const z = (((base[i * 3 + 2] + dir.z * travel + SPAN) % (SPAN * 2)) + SPAN * 2) % (SPAN * 2) - SPAN
      hp[i * 3] = x
      hp[i * 3 + 1] = y
      hp[i * 3 + 2] = z
      const len = 2.2 + ((i * 0.618) % 1) * 4.2
      tp[i * 6] = x
      tp[i * 6 + 1] = y
      tp[i * 6 + 2] = z
      tp[i * 6 + 3] = x - dir.x * len
      tp[i * 6 + 4] = y - dir.y * len
      tp[i * 6 + 5] = z - dir.z * len
    }
    headAttr.needsUpdate = true
    trailAttr.needsUpdate = true
  })

  return (
    <group ref={groupRef} name="fx-meteor">
      <lineSegments ref={trailsRef} raycast={() => null} frustumCulled={false}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[trailPos, 3]} />
        </bufferGeometry>
        <lineBasicMaterial ref={trailMat} color="#ffb36a" transparent opacity={0} blending={THREE.AdditiveBlending} depthWrite={false} />
      </lineSegments>
      <points ref={headsRef} raycast={() => null} frustumCulled={false}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[headPos, 3]} />
        </bufferGeometry>
        <pointsMaterial
          ref={headMat}
          color="#fff2dd"
          size={0.28}
          transparent
          opacity={0}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          sizeAttenuation
        />
      </points>
      {/* 陨石群整体的冷白补光已上移到 EventLights（常驻灯表，强度驱动） */}
    </group>
  )
}

/* ================================================================
 * 月震：地平线扬尘（Points 尘团）+ 地面扩散震波环
 * ================================================================ */
function MoonquakeFX({ strength }: { strength: number }) {
  const groupRef = useRef<THREE.Group>(null)
  const dustMat = useRef<THREE.PointsMaterial>(null)
  const ringMatA = useRef<THREE.MeshBasicMaterial>(null)
  const ringMatB = useRef<THREE.MeshBasicMaterial>(null)
  const ringA = useRef<THREE.Mesh>(null)
  const ringB = useRef<THREE.Mesh>(null)
  const dustRef = useRef<THREE.Points>(null)
  const kRef = useRef(0)

  const COUNT = 320
  const { orbit, dustPos } = useMemo(() => {
    const orbit = new Float32Array(COUNT * 3) // 每粒：角度、半径、基准高度
    const dustPos = new Float32Array(COUNT * 3)
    for (let i = 0; i < COUNT; i++) {
      orbit[i * 3] = Math.random() * Math.PI * 2
      orbit[i * 3 + 1] = 14 + Math.random() * 42
      orbit[i * 3 + 2] = 0.2 + Math.random() * 2.6
    }
    return { orbit, dustPos }
  }, [])

  useFrame((s, delta) => {
    if (!groupRef.current) return
    kRef.current += (strength - kRef.current) * Math.min(1, delta * 1.5)
    const k = kRef.current
    groupRef.current.visible = k > 0.004
    if (!groupRef.current.visible) return
    const t = s.clock.elapsedTime
    if (dustMat.current) dustMat.current.opacity = 0.34 * k
    if (ringMatA.current) ringMatA.current.opacity = (0.16 + 0.14 * Math.sin(t * 3.1)) * k
    if (ringMatB.current) ringMatB.current.opacity = (0.1 + 0.1 * Math.sin(t * 3.1 + 1.8)) * k

    // 地面震波环：两圈交替向外扩散（0→1 循环）
    const pA = (t / 3.6) % 1
    const pB = ((t + 1.9) / 3.6) % 1
    if (ringA.current) ringA.current.scale.setScalar(0.4 + pA * 4.6)
    if (ringB.current) ringB.current.scale.setScalar(0.4 + pB * 4.6)
    if (ringMatA.current) ringMatA.current.opacity *= 1 - pA
    if (ringMatB.current) ringMatB.current.opacity *= 1 - pB

    // 扬尘：绕相机缓慢漂移 + 上下起伏（尘团贴地）
    const dustAttr = dustRef.current?.geometry.attributes.position
    if (!dustAttr) return
    const dp = dustAttr.array as Float32Array
    for (let i = 0; i < COUNT; i++) {
      const a = orbit[i * 3] + t * 0.055
      const r = orbit[i * 3 + 1]
      dp[i * 3] = Math.cos(a) * r
      dp[i * 3 + 1] = orbit[i * 3 + 2] + Math.sin(t * 0.9 + i) * 0.35
      dp[i * 3 + 2] = Math.sin(a) * r
    }
    dustAttr.needsUpdate = true
  })

  return (
    <group ref={groupRef} name="fx-quake">
      <points ref={dustRef} raycast={() => null} frustumCulled={false}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[dustPos, 3]} />
        </bufferGeometry>
        <pointsMaterial ref={dustMat} color="#c9b9a4" size={0.55} transparent opacity={0} depthWrite={false} sizeAttenuation />
      </points>
      {/* 地面震波环（贴地，向外扩散）*/}
      <mesh ref={ringA} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.06, 0]} raycast={() => null}>
        <ringGeometry args={[2.4, 3.4, 64]} />
        <meshBasicMaterial
          ref={ringMatA}
          color="#ffb37a"
          side={THREE.DoubleSide}
          transparent
          opacity={0}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </mesh>
      <mesh ref={ringB} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.07, 0]} raycast={() => null}>
        <ringGeometry args={[2.4, 3.4, 64]} />
        <meshBasicMaterial
          ref={ringMatB}
          color="#d9c8b0"
          side={THREE.DoubleSide}
          transparent
          opacity={0}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </mesh>
    </group>
  )
}

/* ================================================================
 * §BB 常驻事件灯：太阳风暴的橙红方向光 + 陨石群的冷白点光。
 * 旧实现把灯放在事件组里、随 `group.visible` 一起显隐 —— 灯数随事件
 * 开/停 ±1，three 的 program cacheKey 含 numDirLights/numPointLights，
 * 一进一出就把全场景受光材质重编一遍（秒级定格）。现在两盏灯永远在
 * 灯表里，只由强度（阻尼后的 k）驱动：k≈0 时强度=0，视觉等价。
 * ================================================================ */
function EventLights({ solar, meteor }: { solar: number; meteor: number }) {
  const solarRef = useRef<THREE.DirectionalLight>(null)
  const meteorRef = useRef<THREE.PointLight>(null)
  const ks = useRef(0)
  const km = useRef(0)
  useFrame((_, delta) => {
    ks.current += (solar - ks.current) * Math.min(1, delta * 1.8)
    km.current += (meteor - km.current) * Math.min(1, delta * 2.2)
    if (solarRef.current) solarRef.current.intensity = ks.current > 0.004 ? 1.5 * ks.current : 0
    if (meteorRef.current) meteorRef.current.intensity = km.current > 0.004 ? 2.5 * km.current : 0
  })
  return (
    <>
      <directionalLight ref={solarRef} position={[-26, 16, 14]} color="#ff4a1c" intensity={0} />
      <pointLight ref={meteorRef} position={[-12, 26, -8]} color="#cfe0ff" distance={120} intensity={0} />
    </>
  )
}

/* ================================================================
 * 事件演出总入口：从 store 推导三个事件的强度并挂载对应 FX
 * ================================================================ */
export default function EventFX() {
  const activeEvents = useGame((s) => s.activeEvents)
  const eventWarnings = useGame((s) => s.eventWarnings)
  const day = useGame((s) => s.day)
  // §BI 坐火箭过场（登舰 → 座舱 → EVA → 交会 → 对接 → 换景）：月面事件演出全部静音。
  // 过场里月面场景虽被 LunaScene 的 fxCloak 遮住一部分，但 EventFX 的灯与日冕红染
  // 仍会影响舷窗外景（太阳风暴 1.5 强度红光），故在源头把强度清零而不是依赖遮挡。
  const inSequence = useGame((s) => inRocketSequence(s.gameState))

  const active = useMemo(() => new Set(activeEvents.map((e) => e.id)), [activeEvents])

  const solar = inSequence
    ? 0
    : active.has('solar_storm')
      ? 1
      : warningStrength(eventWarnings, 'solar_storm', day, 1.5)
  const meteor = inSequence
    ? 0
    : active.has('meteor_rain')
      ? 1
      : warningStrength(eventWarnings, 'meteor_rain', day, 7.5)
  const quake = inSequence ? 0 : active.has('moonquake') ? 1 : warningStrength(eventWarnings, 'moonquake', day, 0.8)

  return (
    <group name="event-fx">
      <EventLights solar={solar} meteor={meteor} />
      {solar > 0 && <SolarStormFX strength={solar} />}
      {meteor > 0 && <MeteorRainFX strength={meteor} />}
      {quake > 0 && <MoonquakeFX strength={quake} />}
    </group>
  )
}
