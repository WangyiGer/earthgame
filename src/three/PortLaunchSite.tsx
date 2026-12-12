import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { Instance, Instances } from '@react-three/drei'
import { StaticMerge, box, cyl, cone, sphere, torus, type Part } from './port/StaticMerge'
import { portLaunchBus } from '../lib/portLaunchBus'

/**
 * 地球港区 · 发射场（电影感参考，不追求 1:1 复刻）
 * ----------------------------------------------------------------
 * 港区南侧新增一座可接近的轨道发射工位：
 *   - 26 m 级发射台 + 导流槽 / 系留夹具 / 升降脐带塔
 *   - 白体橙带重型运载火箭（芯级 + 2 助推 + 4 喷管）
 *   - 塔架、摆杆、避雷针、泛光灯、探照灯光斑
 *   - 燃料球罐 / 水塔 / 控制掩体 / 履带运输车 / 集装箱 / 管线
 *
 * 全部用程序化原语 + Instances，避免新增 GLB 请求；碰撞由
 * earthPortLayout 的 pad-launch 足迹负责，火箭/塔架不重复注册。
 * 参考原电影：重工业码头、白体火箭、桁架塔、橙红警示灯、灰蓝海雾。
 */

type V3 = [number, number, number]

const ORANGE = '#d36a2e'
const ORANGE_LIGHT = '#ff9b52'
const WHITE = '#d9ddd6'
const STEEL = '#26313b'
const STEEL_LIGHT = '#46535b'
const CONCRETE = '#4a4b47'
const RED = '#a5322b'

type Mats = {
  white: THREE.MeshStandardMaterial
  steel: THREE.MeshStandardMaterial
  steelLight: THREE.MeshStandardMaterial
  orange: THREE.MeshStandardMaterial
  concrete: THREE.MeshStandardMaterial
  red: THREE.MeshStandardMaterial
  engine: THREE.MeshStandardMaterial
  glow: THREE.MeshBasicMaterial
  glowOrange: THREE.MeshBasicMaterial
  glass: THREE.MeshBasicMaterial
}

function useMats(): Mats {
  return useMemo(() => {
    const standard = (color: string, metalness: number, roughness: number, emissive?: string, ei = 0) =>
      new THREE.MeshStandardMaterial({ color, metalness, roughness, emissive, emissiveIntensity: ei })
    return {
      white: standard(WHITE, 0.28, 0.52),
      steel: standard(STEEL, 0.78, 0.42),
      steelLight: standard(STEEL_LIGHT, 0.7, 0.5),
      orange: standard(ORANGE, 0.55, 0.52),
      concrete: standard(CONCRETE, 0.08, 0.92),
      red: standard(RED, 0.3, 0.58),
      engine: standard('#20242a', 0.8, 0.42, '#ff6a2a', 0.7),
      glow: new THREE.MeshBasicMaterial({
        color: '#ffe0a6', transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false,
      }),
      glowOrange: new THREE.MeshBasicMaterial({
        color: ORANGE_LIGHT, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false,
      }),
      glass: new THREE.MeshBasicMaterial({
        color: '#5bd8ef', transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false,
      }),
    }
  }, [])
}

function Glow({
  position,
  scale = [1, 1, 1],
  color = '#ffe0a6',
  opacity = 0.95,
}: {
  position: V3
  scale?: V3
  color?: string
  opacity?: number
}) {
  return (
    <mesh position={position} scale={scale} raycast={() => null}>
      <sphereGeometry args={[1, 8, 6]} />
      <meshBasicMaterial
        color={color}
        transparent
        opacity={opacity}
        blending={THREE.AdditiveBlending}
        depthWrite={false}
      />
    </mesh>
  )
}

/* ---------------- 发射台 / 导流槽 ---------------- */

function LaunchMount({ mats }: { mats: Mats }) {
  const clampPositions: V3[] = [
    [-3.2, 0.9, 0],
    [3.2, 0.9, 0],
    [0, 0.9, -3.2],
    [0, 0.9, 3.2],
  ]
  /** §260 合批：工位盘 / 发射台 / 导流槽 / 四个导流锥按材质并成 4 件 */
  const parts = useMemo<Part[]>(
    () => [
      cyl([0, 0.22, 0], 13, 14, 0.45, 32, mats.concrete, 'both'),
      cyl([0, 0.95, 0], 7.4, 7.8, 1.2, 24, mats.steel, 'both'),
      cyl([0, 1.58, 0], 6.6, 6.6, 0.18, 24, mats.steelLight, 'none'),
      box([0, 0.42, 10.4], [18, 0.6, 4.2], mats.steel, 'recv'),
      box([0, 0.42, -10.4], [18, 0.6, 4.2], mats.steel, 'recv'),
      ...([[-9.5, -9.5], [9.5, -9.5], [-9.5, 9.5], [9.5, 9.5]] as const).map(([x, z]) =>
        cyl([x, 0.55, z], 2.2, 3.0, 1.1, 8, mats.concrete, 'cast', [0, Math.PI / 4, 0]),
      ),
    ],
    [mats],
  )
  return (
    <group name="launch-mount">
      <StaticMerge parts={parts} />
      {/* 系留夹具 */}
      <Instances limit={clampPositions.length} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <primitive object={mats.orange} attach="material" />
        {clampPositions.map(([x, y, z], i) => (
          <Instance key={i} position={[x, y, z]} scale={[1.1, 1.5, 1.1]} rotation={[0, i * Math.PI / 2, 0]} />
        ))}
      </Instances>
      {/* 台面引导灯 */}
      <mesh position={[0, 1.69, 0]} rotation={[Math.PI / 2, 0, 0]} raycast={() => null}>
        <torusGeometry args={[6.0, 0.09, 6, 36]} />
        <meshBasicMaterial color="#ffe1a4" transparent opacity={0.9} blending={THREE.AdditiveBlending} />
      </mesh>
      <Glow position={[0, 1.7, 0]} scale={[7.5, 0.18, 7.5]} color="#ffb050" opacity={0.16} />
    </group>
  )
}

/* ---------------- 火箭 ---------------- */

/**
 * 箭体 + §261 点火演练
 * ----------------------------------------------------------------
 * 待命：静止在发射台上。
 * 演练（20s）：0–2s 点火（尾焰拉长 + 轻微抖动）→ 2–9s 加速爬升 170m
 *   → 9–10.5s 高空淡出 → 10.5–16.5s 离场不可见 → 16.5s 起归位待命。
 * 箭体是独立 group，整组位移即可，不需要拆合批（§260 的 25 件仍只 8 个 mesh）。
 */
function LaunchVehicle({ mats }: { mats: Mats }) {
  /** §260 合批：箭体 25 件 → 白体 2 件（both / cast）+ 级间 1 + 橙带 1 + 其它 4 */
  const parts = useMemo<Part[]>(() => {
    const out: Part[] = [
      cyl([0, 12.0, 0], 2.15, 2.35, 22, 20, mats.white, 'both'),
      cyl([0, 23.4, 0], 1.75, 1.95, 2.4, 18, mats.steelLight, 'none'),
      cyl([0, 30.3, 0], 1.55, 1.78, 10.4, 18, mats.white, 'cast'),
      cone([0, 38.2, 0], 1.62, 6.8, 18, mats.white, 'cast'),
      cyl([0, 34.95, 0], 1.65, 1.7, 0.45, 18, mats.steelLight, 'none'),
      box([0, 18.2, 2.36], [2.6, 1.45, 0.05], mats.red),
      // 两个助推：白体筒 + 头锥 + 橙带
      ...([-1, 1] as const).flatMap((s) => [
        cyl([s * 2.85, 7.6, 0], 0.92, 1.04, 13.2, 12, mats.white, 'cast'),
        cone([s * 2.85, 14.8, 0], 0.92, 3.6, 12, mats.white, 'cast'),
        cyl([s * 2.85, 4.8, 0], 1.06, 1.06, 0.42, 12, mats.orange),
      ]),
      // 格栅舵
      ...([[-1.55, -1.55], [1.55, -1.55], [-1.55, 1.55], [1.55, 1.55]] as const).map(([x, z]) =>
        box([x, 32.2, z], [1.25, 1.0, 0.13], mats.steel, 'cast', [0, Math.atan2(x, z), 0]),
      ),
      // 四个喷管（开口无端盖）
      ...([[-1.15, -1.15], [1.15, -1.15], [-1.15, 1.15], [1.15, 1.15]] as const).map(([x, z]) =>
        cyl([x, 0.42, z], 0.55, 0.92, 1.9, 10, mats.engine, 'cast', undefined, true),
      ),
    ]
    for (const y of [4.4, 9.8, 17.6]) out.push(cyl([0, y, 0], 2.36, 2.36, 0.5, 20, mats.orange))
    return out
  }, [mats])

  const groupRef = useRef<THREE.Group>(null)
  const flameRef = useRef<THREE.Mesh>(null)
  const smokeRef = useRef<THREE.Mesh>(null)
  const flameMat = useRef<THREE.MeshBasicMaterial>(null)
  const smokeMat = useRef<THREE.MeshBasicMaterial>(null)

  useFrame(() => {
    const g = groupRef.current
    if (!g) return
    const t = portLaunchBus.elapsed()

    // 待命
    if (t < 0) {
      g.visible = true
      g.position.y = 1.45
      g.rotation.z = 0
      if (flameRef.current) flameRef.current.visible = false
      if (smokeRef.current) smokeRef.current.visible = false
      if (flameMat.current) flameMat.current.opacity = 0
      if (smokeMat.current) smokeMat.current.opacity = 0
      return
    }

    // 0–2s 点火：抖动 + 尾焰拉满
    if (t < 2) {
      const k = t / 2
      g.visible = true
      g.position.y = 1.45 + Math.sin(t * 46) * 0.035 * k
      g.rotation.z = Math.sin(t * 37) * 0.0025 * k
      if (flameRef.current) {
        flameRef.current.visible = true
        flameRef.current.scale.set(1 + k * 0.25, 0.4 + k * 5.2, 1 + k * 0.25)
      }
      if (flameMat.current) flameMat.current.opacity = 0.25 + k * 0.65
      if (smokeRef.current && smokeMat.current) {
        smokeRef.current.visible = true
        const s = 1 + k * 3.2
        smokeRef.current.scale.set(s, 1, s)
        smokeMat.current.opacity = 0.28 * k
      }
      return
    }

    // 2–9s 爬升：加速到 170m
    if (t < 9) {
      const p = (t - 2) / 7
      g.visible = true
      g.position.y = 1.45 + 170 * p * p
      g.rotation.z = -0.012 * p // 轻微程序转弯
      if (flameRef.current) {
        flameRef.current.visible = true
        const k = 1 - p * 0.55
        flameRef.current.scale.set(1.2 * k, (5.6 + Math.sin(t * 30) * 0.5) * k, 1.2 * k)
      }
      if (flameMat.current) flameMat.current.opacity = 0.9 - p * 0.5
      if (smokeRef.current && smokeMat.current) {
        const s = 4.2 + p * 9
        smokeRef.current.scale.set(s, 1, s)
        smokeMat.current.opacity = Math.max(0, 0.28 - p * 0.3)
      }
      return
    }

    // 9–10.5s 高空淡出
    if (t < 10.5) {
      const k = (t - 9) / 1.5
      g.visible = true
      g.position.y = 171.45 + k * 6
      if (flameMat.current) flameMat.current.opacity = 0.4 * (1 - k)
      if (smokeMat.current) smokeMat.current.opacity = 0
      return
    }

    // 10.5–16.5s 离场（演练转场，箭体不在画面）
    if (t < 16.5) {
      g.visible = false
      if (flameRef.current) flameRef.current.visible = false
      if (smokeRef.current) smokeRef.current.visible = false
      if (flameMat.current) flameMat.current.opacity = 0
      if (smokeMat.current) smokeMat.current.opacity = 0
      return
    }

    // 16.5s+ 归位待命
    g.visible = true
    g.position.y = 1.45
    g.rotation.z = 0
    if (flameRef.current) flameRef.current.visible = false
    if (smokeRef.current) smokeRef.current.visible = false
    if (flameMat.current) flameMat.current.opacity = 0
    if (smokeMat.current) smokeMat.current.opacity = 0
  })

  return (
    <group ref={groupRef} name="launch-vehicle" position={[0, 1.45, 0]}>
      <StaticMerge parts={parts} />
      <mesh position={[0, 18.2, 2.39]} rotation={[0, 0, Math.PI / 4]} material={mats.glow} raycast={() => null}>
        <boxGeometry args={[0.55, 0.55, 0.02]} />
      </mesh>
      <Glow position={[0, 0.12, 0]} scale={[4.4, 0.35, 4.4]} color="#ff8a3d" opacity={0.9} />

      {/* 尾焰：锥体朝下，随演练拉长/收缩 */}
      <mesh ref={flameRef} position={[0, 0.15, 0]} rotation={[Math.PI, 0, 0]} visible={false} raycast={() => null}>
        <coneGeometry args={[1.5, 1, 14, 1, true]} />
        <meshBasicMaterial ref={flameMat} color="#ffb066" transparent opacity={0} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>

      {/* 地面烟云：点火时向外铺开 */}
      <mesh ref={smokeRef} position={[0, -1.35, 0]} rotation={[-Math.PI / 2, 0, 0]} visible={false} raycast={() => null}>
        <circleGeometry args={[1, 24]} />
        <meshBasicMaterial ref={smokeMat} color="#cfd8dd" transparent opacity={0} depthWrite={false} />
      </mesh>
    </group>
  )
}

/* ---------------- 脐带塔 / 摆杆 ---------------- */

const TOWER_LEVELS = [4.2, 9.0, 13.8, 18.6, 23.4, 28.2, 33.0, 37.8, 42.2]

function ServiceTower({ mats }: { mats: Mats }) {
  const braces = useMemo(() => {
    const out: { p: V3; s: V3; r: V3 }[] = []
    // 四面每层一条斜撑；用 Instances 压住 36 根钢构
    for (const y of TOWER_LEVELS) {
      for (let face = 0; face < 4; face++) {
        const yaw = face * Math.PI / 2
        const horiz = [Math.cos(yaw), 0, -Math.sin(yaw)] as V3
        const x = horiz[0] * 2.7
        const z = horiz[2] * 2.7
        out.push({
          p: [x, y - 2.3, z],
          s: [0.16, 4.9, 0.16],
          r: [0, yaw, face % 2 === 0 ? 0.52 : -0.52],
        })
      }
    }
    return out
  }, [])

  /** §260 合批：主柱/环梁/吊臂/摆杆/管线 21 件 → 钢 1 + 浅钢 1 + 橙 1 + 玻璃 1 */
  const parts = useMemo<Part[]>(() => {
    const out: Part[] = []
    for (const [x, z] of [[-2.6, -2.6], [2.6, -2.6], [-2.6, 2.6], [2.6, 2.6]] as const) {
      out.push(box([x, 22, z], [0.42, 44, 0.42], mats.steel, 'cast'))
    }
    out.push(box([-2.1, 43.2, 0], [2.3, 1.2, 2.6], mats.steel, 'cast'))
    for (const y of TOWER_LEVELS) out.push(box([0, y, 0], [5.6, 0.3, 5.6], mats.steelLight, 'cast'))
    for (const y of [18.2, 27.4]) {
      out.push(box([2.8 + 0, y, 0], [0.32, 8.4, 0.38], mats.orange, 'cast', [0, 0, Math.PI / 2]))
      out.push(box([2.8 + 4.2, y, 0], [0.8, 1.0, 1.0], mats.steelLight, 'none'))
    }
    out.push(box([2.2, 43.8, 0], [0.38, 19, 0.45], mats.orange, 'cast', [0, 0, Math.PI / 2]))
    out.push(box([10.8, 43.8, 0], [1.4, 0.65, 0.65], mats.orange, 'cast'))
    for (const z of [-0.9, 0.35, 1.3]) {
      out.push(cyl([1.2, 22.5, z], 0.055, 0.055, 6.2, 6, mats.steelLight, 'none', [0, 0, Math.atan2(0.7, 5.8)]))
    }
    out.push(box([0, 15, 2.72], [0.24, 26, 0.08], mats.glass))
    return out
  }, [mats])

  return (
    <group name="launch-service-tower" position={[-8.8, 0, 0]}>
      <StaticMerge parts={parts} />
      <Instances limit={braces.length} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <primitive object={mats.steelLight} attach="material" />
        {braces.map((b, i) => (
          <Instance key={i} position={b.p} scale={b.s} rotation={b.r} />
        ))}
      </Instances>
      {/* 顶部红色航标 */}
      <Glow position={[0, 46.2, 0]} scale={[0.28, 0.28, 0.28]} color="#ff4f39" />
      {/* 摆杆端头指示灯 */}
      {[18.2, 27.4].map((y) => (
        <Glow key={y} position={[2.8 + 4.2, y, 0]} scale={[0.16, 0.16, 0.16]} color="#59d7ff" opacity={0.9} />
      ))}
    </group>
  )
}

/* ---------------- 泛光灯 / 避雷针 ---------------- */

/**
 * 探照灯体积光：锥体两端做渐隐，避免旧版平不透明度锥体在远景里
 * 读成两块硬边半透明楔形。ConeGeometry 的 uv.y：0=锥尖，1=开口底缘。
 */
const SHAFT_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`
const SHAFT_FRAGMENT = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOpacity;
  varying vec2 vUv;
  void main() {
    float body = smoothstep(0.0, 0.45, vUv.y) * (1.0 - smoothstep(0.86, 1.0, vUv.y));
    float streaks = 0.72 + 0.28 * sin(vUv.x * 18.8495559);
    gl_FragColor = vec4(uColor, uOpacity * body * streaks);
  }
`

function LightShaft({ x, y = 17, z = 0 }: { x: number; y?: number; z?: number }) {
  const uniforms = useMemo(
    () => ({ uColor: { value: new THREE.Color('#ffe1a0') }, uOpacity: { value: 0.1 } }),
    [],
  )
  return (
    <mesh position={[x, y, z]} rotation={[0, 0, Math.PI / 2]} raycast={() => null}>
      <coneGeometry args={[13, 13, 18, 1, true]} />
      <shaderMaterial
        vertexShader={SHAFT_VERTEX}
        fragmentShader={SHAFT_FRAGMENT}
        uniforms={uniforms}
        transparent
        blending={THREE.AdditiveBlending}
        depthWrite={false}
        side={THREE.DoubleSide}
        toneMapped={false}
      />
    </mesh>
  )
}

/* ---------------- 点火烟尘 / 降噪水雾 / 火花 ---------------- */

const PUFF_COUNT = 24
const JET_COUNT = 10
const SPARK_COUNT = 64

function useSmokeTexture() {
  return useMemo(() => {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 64
    const ctx = canvas.getContext('2d')
    if (!ctx) return null
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32)
    g.addColorStop(0, 'rgba(255,255,255,0.92)')
    g.addColorStop(0.42, 'rgba(255,255,255,0.5)')
    g.addColorStop(1, 'rgba(255,255,255,0)')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, 64, 64)
    // 叠一层不规则亮斑，避免每团烟都是完美圆形
    ctx.globalCompositeOperation = 'lighter'
    for (let i = 0; i < 90; i++) {
      const a = Math.random() * Math.PI * 2
      const r = Math.random() * 25
      const rr = 2 + Math.random() * 7
      ctx.fillStyle = `rgba(255,255,255,${0.025 + Math.random() * 0.05})`
      ctx.beginPath()
      ctx.arc(32 + Math.cos(a) * r, 32 + Math.sin(a) * r, rr, 0, Math.PI * 2)
      ctx.fill()
    }
    return new THREE.CanvasTexture(canvas)
  }, [])
}

function LaunchPadEffects() {
  const texture = useSmokeTexture()
  const groupRef = useRef<THREE.Group>(null)
  const puffRefs = useRef<(THREE.Sprite | null)[]>([])
  const puffMats = useRef<(THREE.SpriteMaterial | null)[]>([])
  const jetRefs = useRef<(THREE.Sprite | null)[]>([])
  const jetMats = useRef<(THREE.SpriteMaterial | null)[]>([])
  const sparksRef = useRef<THREE.Points>(null)
  const sparkMat = useRef<THREE.PointsMaterial>(null)

  const puffSeeds = useMemo(
    () =>
      Array.from({ length: PUFF_COUNT }, (_, i) => {
        const a = (i / PUFF_COUNT) * Math.PI * 2 + (i % 3) * 0.13
        return {
          a,
          r0: 6.5 + (i % 6) * 1.1,
          r1: 8.5 + (i % 5) * 2.0,
          delay: 0.1 + (i % 6) * 0.16,
          rise: 1.8 + (i % 6) * 1.0,
          size: 2.0 + (i % 5) * 0.65,
        }
      }),
    [],
  )
  const jetSeeds = useMemo(
    () =>
      Array.from({ length: JET_COUNT }, (_, i) => {
        const a = (i / JET_COUNT) * Math.PI * 2 + 0.18
        return { a, h: 1.9 + (i % 3) * 0.55 }
      }),
    [],
  )
  const sparkPositions = useMemo(() => new Float32Array(SPARK_COUNT * 3), [])
  const sparkSeeds = useMemo(
    () =>
      Array.from({ length: SPARK_COUNT }, (_, i) => {
        const a = (i / SPARK_COUNT) * Math.PI * 2 + (i % 7) * 0.06
        return {
          a,
          speed: 3.5 + (i % 9) * 0.85,
          rise: 1.4 + (i % 6) * 0.7,
        }
      }),
    [],
  )

  useFrame(() => {
    const g = groupRef.current
    if (!g) return
    if (!portLaunchBus.active) {
      g.visible = false
      return
    }
    const t = portLaunchBus.elapsed()
    if (t > 6.2) {
      g.visible = false
      return
    }
    g.visible = true

    // 降噪水雾：点火前 2.4 s，从台面四周向上喷
    const water = Math.max(0, 1 - t / 2.4)
    jetRefs.current.forEach((s, i) => {
      const mat = jetMats.current[i]
      if (!s || !mat) return
      const seed = jetSeeds[i]
      const k = Math.min(1, t / 0.55)
      s.scale.set(0.32 + (i % 3) * 0.06, 0.3 + k * seed.h, 1)
      mat.opacity = 0.55 * water * (0.55 + (i % 4) * 0.15)
    })

    // 地面烟团：从台面中心向外翻滚、抬升、淡出
    puffRefs.current.forEach((s, i) => {
      const mat = puffMats.current[i]
      if (!s || !mat) return
      const seed = puffSeeds[i]
      const k = THREE.MathUtils.clamp((t - seed.delay) / 3.6, 0, 1)
      const r = seed.r0 + seed.r1 * k
      s.position.set(Math.cos(seed.a) * r, 0.5 + k * seed.rise, Math.sin(seed.a) * r)
      const scale = seed.size * (1.25 + k * 4.2)
      s.scale.set(scale, scale, 1)
      mat.opacity = 0.7 * Math.pow(1 - k, 1.2)
    })

    // 点火火花：2.6 s 内的抛物线
    const st = Math.min(t, 2.6)
    sparkSeeds.forEach((seed, i) => {
      const j = i * 3
      sparkPositions[j] = Math.cos(seed.a) * seed.speed * st
      sparkPositions[j + 1] = 1.4 + seed.rise * st - 4.9 * st * st
      sparkPositions[j + 2] = Math.sin(seed.a) * seed.speed * st
    })
    const geom = sparksRef.current?.geometry
    if (geom) geom.attributes.position.needsUpdate = true
    if (sparkMat.current) sparkMat.current.opacity = Math.max(0, 0.9 * (1 - st / 2.6))
  })

  return (
    <group ref={groupRef} name="launch-pad-effects" position={[0, 3.2, 0]} visible={false}>
      {puffSeeds.map((_, i) => (
        <sprite
          key={`puff-${i}`}
          ref={(el) => {
            puffRefs.current[i] = el
          }}
          position={[0, 0.5, 0]}
        >
          <spriteMaterial
            ref={(el) => {
              puffMats.current[i] = el
            }}
            map={texture ?? undefined}
            color="#b9c5cd"
            transparent
            opacity={0}
            depthWrite={false}
          />
        </sprite>
      ))}
      {jetSeeds.map((seed, i) => (
        <sprite
          key={`jet-${i}`}
          ref={(el) => {
            jetRefs.current[i] = el
          }}
          position={[Math.cos(seed.a) * 11.5, 0.3, Math.sin(seed.a) * 11.5]}
        >
          <spriteMaterial
            ref={(el) => {
              jetMats.current[i] = el
            }}
            map={texture ?? undefined}
            color="#d7ecf4"
            transparent
            opacity={0}
            depthWrite={false}
          />
        </sprite>
      ))}
      <points ref={sparksRef} frustumCulled={false}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[sparkPositions, 3]} />
        </bufferGeometry>
        <pointsMaterial
          ref={sparkMat}
          color="#ffb066"
          size={0.12}
          transparent
          opacity={0}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          sizeAttenuation
        />
      </points>
    </group>
  )
}

const FLOODLIGHTS: { p: V3; h: number }[] = [
  { p: [-16, 0, -13], h: 17 },
  { p: [16, 0, -13], h: 17 },
  { p: [-16, 0, 13], h: 17 },
  { p: [16, 0, 13], h: 17 },
]

function Floodlights({ mats }: { mats: Mats }) {
  /** §260 合批：6 座灯塔的杆/横臂/灯箱 30 件 → 钢 1 + 浅钢 1 */
  const parts = useMemo<Part[]>(() => {
    const out: Part[] = []
    for (const { p, h } of FLOODLIGHTS) {
      out.push(cyl([p[0], h / 2, p[2]], 0.16, 0.26, h, 8, mats.steel, 'cast'))
      out.push(box([p[0], h, p[2]], [0.16, 3.0, 0.16], mats.steelLight, 'none', [0, 0, Math.PI / 2]))
      for (const dx of [-0.85, 0.85]) {
        out.push(box([p[0] + dx, h - 0.18, p[2]], [0.6, 0.34, 0.34], mats.steelLight, 'none'))
      }
    }
    return out
  }, [mats])
  return (
    <group name="launch-floodlights">
      <StaticMerge parts={parts} />
      {FLOODLIGHTS.map(({ p, h }, i) => (
        <group key={i} position={p}>
          {[-0.85, 0.85].map((dx) => (
            <Glow key={dx} position={[dx, h - 0.38, 0]} scale={[0.24, 0.16, 0.24]} color="#fff2c0" />
          ))}
          <Glow position={[0, h + 0.1, 0]} scale={[0.9, 0.16, 0.9]} color="#ffd38a" opacity={0.16} />
        </group>
      ))}
      <LightShaft x={-16} />
      <LightShaft x={16} />
      <pointLight position={[16, 15, 0]} intensity={85} distance={48} decay={2} color="#ffd7a0" />
      <pointLight position={[-16, 15, 0]} intensity={85} distance={48} decay={2} color="#ffd7a0" />
    </group>
  )
}

function LightningMasts({ mats }: { mats: Mats }) {
  /** §260 合批：4 根避雷针 8 件 → 钢 1 + 浅钢 1 */
  const parts = useMemo<Part[]>(() => {
    const out: Part[] = []
    for (const [x, z] of [[-12, -12], [12, -12], [-12, 12], [12, 12]] as const) {
      out.push(cyl([x, 16, z], 0.12, 0.2, 32, 7, mats.steel, 'cast'))
      out.push(cone([x, 32, z], 0.12, 0.8, 7, mats.steelLight))
    }
    return out
  }, [mats])
  return (
    <group name="launch-lightning-masts">
      <StaticMerge parts={parts} />
      {[[-12, -12], [12, -12], [-12, 12], [12, 12]].map(([x, z]) => (
        <Glow key={`${x}-${z}`} position={[x, 32.4, z]} scale={[0.17, 0.17, 0.17]} color="#ff4d36" />
      ))}
    </group>
  )
}

/* ---------------- 燃料 / 水塔 / 掩体 / 车辆 ---------------- */

function FuelFarm({ mats }: { mats: Mats }) {
  /** §260 合批：14 件 → 混凝土 1 + 白体 1 + 浅钢 1 + 橙 1 */
  const parts = useMemo<Part[]>(() => {
    const out: Part[] = [box([0, 0.12, 0], [13, 0.24, 9], mats.concrete, 'recv')]
    for (const z of [-3.2, 0, 3.2]) {
      out.push(cyl([0, 1.6, z], 0.95, 0.95, 6.4, 12, mats.white, 'cast', [0, 0, Math.PI / 2]))
      out.push(cyl([-1.8, 1.6, z], 0.97, 0.97, 0.18, 12, mats.orange, 'none', [0, 0, Math.PI / 2]))
      out.push(box([0, 0.5, z], [4.6, 0.8, 1.2], mats.steelLight))
      out.push(box([1.9, 3.2, z], [0.5, 1.3, 0.5], mats.orange, 'none', [0, 0, Math.PI / 2]))
    }
    out.push(cyl([-8.2, 0.65, 0], 0.3, 0.3, 8.5, 10, mats.orange, 'none', [0, 0, Math.PI / 2]))
    out.push(cyl([-12.0, 0.65, 0], 0.38, 0.38, 3.0, 8, mats.steelLight, 'none', [0, 0, Math.PI / 2]))
    return out
  }, [mats])
  return (
    <group name="launch-fuel-farm" position={[20, 0, -10]}>
      <StaticMerge parts={parts} />
    </group>
  )
}

function WaterTower({ mats }: { mats: Mats }) {
  /** §260 合批：8 件 → 钢 1 + 浅钢 1 + 白球 1 + 橙环 1 */
  const parts = useMemo<Part[]>(() => {
    const out: Part[] = []
    for (const [x, z] of [[-2.2, -2.2], [2.2, -2.2], [-2.2, 2.2], [2.2, 2.2]] as const) {
      out.push(cyl([x, 4, z], 0.16, 0.24, 8, 8, mats.steel, 'cast'))
    }
    out.push(box([0, 8.2, 0], [5.6, 0.35, 5.6], mats.steelLight))
    out.push(sphere([0, 11.2, 0], 3.2, mats.white, 'cast', 18, 12))
    out.push(torus([0, 11.2, 0], 3.2, 0.14, mats.orange, 'none', 6, 24, [Math.PI / 2, 0, 0]))
    out.push(cyl([0, 14.4, 0], 0.9, 1.1, 0.7, 10, mats.steelLight))
    return out
  }, [mats])
  return (
    <group name="launch-water-tower" position={[-18, 0, 12]}>
      <StaticMerge parts={parts} />
      <Glow position={[0, 14.9, 0]} scale={[0.22, 0.22, 0.22]} color="#ff4f39" />
    </group>
  )
}

function ControlBunker({ mats }: { mats: Mats }) {
  /** §260 合批：6 件 → 混凝土 1 + 钢 1 + 玻璃 1 + 浅钢 1 + 橙 1 */
  const parts = useMemo<Part[]>(
    () => [
      box([0, 1.8, 0], [9, 3.6, 6.4], mats.concrete, 'both'),
      box([0, 4.4, 0], [9.8, 0.7, 7.0], mats.steel, 'cast', [0, 0, -0.18]),
      box([0, 2.1, 3.23], [5.2, 0.7, 0.06], mats.glass),
      cyl([0, 5.4, 0], 0.35, 0.5, 1.6, 8, mats.steelLight, 'cast'),
      box([2.8, 4.0, 2.3], [0.7, 0.45, 0.06], mats.orange),
    ],
    [mats],
  )
  return (
    <group name="launch-control-bunker" position={[-18, 0, -8]}>
      <StaticMerge parts={parts} />
      <Glow position={[0, 6.3, 0]} scale={[0.2, 0.2, 0.2]} color="#5dd9ff" />
    </group>
  )
}

function CrawlerTransporter({ mats }: { mats: Mats }) {
  /** §260 合批：14 件 → 钢 2（both / none）+ 浅钢 2 + 橙 1 */
  const parts = useMemo<Part[]>(() => {
    const out: Part[] = [
      box([0, 1.5, 0], [8.4, 1.4, 4.6], mats.steel, 'both'),
      box([0, 2.6, 0], [6.6, 1.2, 3.4], mats.orange, 'cast'),
      box([0, 3.4, 0], [4.8, 0.35, 2.6], mats.steelLight),
    ]
    for (const z of [-2.5, 2.5]) {
      out.push(box([0, 0.55, z], [7.6, 1.0, 1.05], mats.steelLight, 'cast'))
      for (const x of [-3.1, -1.55, 0, 1.55, 3.1]) {
        out.push(cyl([x, 0.45, z], 0.55, 0.55, 1.1, 10, mats.steel, 'none', [Math.PI / 2, 0, 0]))
      }
    }
    return out
  }, [mats])
  return (
    <group name="launch-crawler" position={[-12, 0, 15]} rotation={[0, 0.25, 0]}>
      <StaticMerge parts={parts} />
      <Glow position={[2.7, 3.2, 0]} scale={[0.2, 0.2, 0.2]} color="#ffcf78" />
    </group>
  )
}

const CONTAINERS: { p: V3; c: string; s: V3 }[] = [
  { p: [13, 1.4, 11], c: '#9a563c', s: [5.6, 2.6, 2.4] },
  { p: [13, 4.2, 11], c: '#3f6573', s: [5.6, 2.6, 2.4] },
  { p: [13, 1.4, 14], c: '#6e7447', s: [5.6, 2.6, 2.4] },
  { p: [6.8, 1.4, 14], c: '#8b6a38', s: [2.4, 2.6, 2.4] },
]

function Containers({ mats }: { mats: Mats }) {
  return (
    <group name="launch-containers">
      <Instances limit={CONTAINERS.length} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <primitive object={mats.steelLight} attach="material" />
        {CONTAINERS.map((c, i) => (
          <Instance key={i} position={[c.p[0], c.p[1], c.p[2]]} scale={c.s} color={c.c} />
        ))}
      </Instances>
    </group>
  )
}

/* ---------------- 场坪 / 服务道路 ---------------- */

function Apron({ mats }: { mats: Mats }) {
  return (
    <group name="launch-apron">
      {/* 发射区大铺装 */}
      <mesh position={[0, 0.04, 0]} receiveShadow>
        <boxGeometry args={[46, 0.08, 40]} />
        <meshStandardMaterial color="#3a3e40" roughness={0.92} metalness={0.08} />
      </mesh>
      {/* 东侧服务道路 */}
      <mesh position={[25, 0.06, 0]} receiveShadow>
        <boxGeometry args={[18, 0.12, 8]} />
        <meshStandardMaterial color="#24282b" roughness={0.95} metalness={0.05} />
      </mesh>
      {/* 道路边线：短段发光条 */}
      <Instances limit={12} frustumCulled={false}>
        <boxGeometry args={[1, 0.04, 0.12]} />
        <primitive object={mats.glowOrange} attach="material" />
        {[-2.5, 0, 2.5].map((z, zi) =>
          [17.0, 22.0, 27.0, 32.0].map((x, xi) => (
            <Instance key={`${zi}-${xi}`} position={[x, 0.14, z]} scale={[1.8, 1, 2.2]} />
          )),
        )}
      </Instances>
      {/* 场坪警示黄线 */}
      <mesh position={[0, 0.1, 19.2]} rotation={[0, 0, 0]} material={mats.orange} raycast={() => null}>
        <boxGeometry args={[18, 0.03, 0.16]} />
      </mesh>
      <mesh position={[0, 0.1, -19.2]} rotation={[0, 0, 0]} material={mats.orange} raycast={() => null}>
        <boxGeometry args={[18, 0.03, 0.16]} />
      </mesh>
    </group>
  )
}

/* ---------------- 主组件 ---------------- */

export default function PortLaunchSite({
  position = [18, 0, -50],
}: {
  position?: V3
}) {
  const mats = useMats()
  return (
    <group name="port-launch-site" position={position}>
      <Apron mats={mats} />
      <LaunchMount mats={mats} />
      <LaunchVehicle mats={mats} />
      <LaunchPadEffects />
      <ServiceTower mats={mats} />
      <LightningMasts mats={mats} />
      <Floodlights mats={mats} />
      <FuelFarm mats={mats} />
      <WaterTower mats={mats} />
      <ControlBunker mats={mats} />
      <CrawlerTransporter mats={mats} />
      <Containers mats={mats} />
    </group>
  )
}
