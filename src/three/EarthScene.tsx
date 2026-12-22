import { Suspense, useRef, useMemo, useEffect } from 'react'
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import { Stars, useTexture } from '@react-three/drei'
import * as THREE from 'three'
import { useGame } from '../store/useStore'
import { markChunkLoaded } from './boot/bootTrace'
import { Deferred } from './boot/Deferred'
import { BUILDING_MAP } from '../game/constants'
import AtmosphereMotes from './AtmosphereMotes'
import NavigatorArk from './models/NavigatorArk'
import EngineArk from './models/EngineArk'
import EarthFacilities from './EarthFacilities'
import WeatherFX from './WeatherFX'
import { DistantEngine, DistantSteering } from './DistantModels'
import { buildDistantEngineBases, buildDistantSteeringStatics } from './distantModelMerge'
import { useDisposeOnUnmount } from './useDisposeOnUnmount'
import { Moon } from './MoonFlight'
import SolarSky from './sky/SolarSky'
import CinematicCamera from './CinematicCamera'
import ElevatorRide from './ElevatorRide'
import { ElevatorRideCabin, ElevatorRideWorld } from './ElevatorRideVisuals'
import EnvironmentCityLights from './earth/EnvironmentCityLights'
import EarthLightsDirector from './earth/EarthLightsDirector'
import StarStreaks from './earth/StarStreaks'
import DeepSpaceBackdrop from './earth/DeepSpaceBackdrop'
import { cinematicElapsed, cinematicSpinFactor, IGNITION_ENGINE_SPOT } from '../game/cinematics'
import { isSceneClickAllowed } from './sceneGesture'
import { choreo, resetChoreo } from './ignitionChoreo'
import { EARTH_R } from './earthMath'
import EarthSatellites from './earth/EarthSatellites'
import EarthSun, { SUN_POSITION } from './earth/EarthSun'
import EarthAtmosphere from './earth/EarthAtmosphere'
import EnginePlumeField from './earth/EnginePlumeField'
import { NIGHT_MASK_ENABLED, SHARED_SUN_DIR, syncSharedSunDir } from './earth/earthDayNight'
import type { Facility } from '../game/types'

const T = (f: string) => `/textures/${f}`
const R = EARTH_R // 地球半径（地球场景主体）

/**
 * 地球主体：4K 高精度真实昼面（大陆/海洋/极地）+ 4K 夜灯 + 双层云壳 + 受光大气。
 * 自身不再自转——由外层 EarthRoot 统一自转，保证地表设施与贴图同步。
 *
 * 2026-11-18 建模升级：弃用低细节「生态绿」平涂贴图，回到 Blue Marble
 * 写实昼面（8K 源 Lanczos 降采样到 4K，兼顾显存）；云层拆成低云/高云两层
 * 产生视差，大气辉光改为随太阳方位在昼侧冷蓝 / 晨昏线暖橙之间过渡。
 * 所有贴图开启各向异性，近距离海岸线不再糊成色块。
 */
function EarthBody({
  onGroundMove,
  onGroundClick,
}: {
  onGroundMove: (p: THREE.Vector3) => void
  onGroundClick: (p: THREE.Vector3) => void
}) {
  const cloudRef = useRef<THREE.Mesh>(null)
  const cirrusRef = useRef<THREE.Mesh>(null)
  const surgeRef = useRef<THREE.Mesh>(null)
  const maxAniso = useThree((s) => s.gl.capabilities.getMaxAnisotropy())
  // P1-6：夜灯掩码的太阳方向 uniform（世界空间）；直接引用共享方向向量，
  // 与主光 / 大气辉光 / 城灯点阵同一来源，避免第三处写死方向。
  const sunDirUniform = useMemo(() => ({ value: SHARED_SUN_DIR }), [])
  /**
   * 在标准材质片元里给 emissiveMap（夜灯）乘一层昼夜掩码：
   * 昼侧 dot(sun, normal)>0 压掉夜灯，夜侧保留；晨昏线 smoothstep 过渡。
   * 关回滚：?nightMask=0 时 uNightMask=0，掩码失效，回到旧的全半球恒亮。
   */
  const compileNightMask = useMemo(
    () => (shader: THREE.WebGLProgramParametersWithUniforms) => {
      shader.uniforms.uSunDir = sunDirUniform
      shader.uniforms.uNightMask = { value: NIGHT_MASK_ENABLED ? 1 : 0 }
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vDayNightNormal;')
        .replace(
          '#include <beginnormal_vertex>',
          '#include <beginnormal_vertex>\n  vDayNightNormal = normalize(mat3(modelMatrix) * objectNormal);',
        )
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform vec3 uSunDir;\nuniform float uNightMask;\nvarying vec3 vDayNightNormal;')
        .replace(
          '#include <map_fragment>',
          `#include <map_fragment>
  // 电影冰冻地球：压暗高饱和蓝海、保留白雪大陆，拉出海洋/陆地的明暗反差
  {
    vec3 dc = diffuseColor.rgb;
    float mx = max(dc.r, max(dc.g, dc.b));
    float mn = min(dc.r, min(dc.g, dc.b));
    float sat = (mx - mn) / max(mx, 0.001);
    float ocean = smoothstep(0.22, 0.48, sat);
    diffuseColor.rgb *= mix(vec3(1.0), vec3(0.52, 0.64, 0.80), ocean);
  }`,
        )
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
  float dnSunDot = dot(normalize(vDayNightNormal), uSunDir);
  float dnT = clamp((0.12 - dnSunDot) / 0.24, 0.0, 1.0);
  float dnNight = dnT * dnT * (3.0 - 2.0 * dnT);
  totalEmissiveRadiance *= mix(1.0, dnNight, uNightMask);`,
        )
    },
    [sunDirUniform],
  )
  const [dayMap, nightMap, cloudMap, cloudAlpha, normalMap, bumpMap] = useTexture([
    T('earth-day-frozen-4k.jpg'),
    T('earth-night-4k-hi.jpg'),
    T('earth-clouds-4k-hi.jpg'),
    T('earth-clouds-alpha-2k.png'),
    T('earth_normal_2048.jpg'),
    T('earth_elev_bump_4096.jpg'),
  ])
  useMemo(() => {
    ;[dayMap, nightMap, cloudMap].forEach((t) => {
      t.colorSpace = THREE.SRGBColorSpace
      t.anisotropy = maxAniso
    })
    cloudAlpha.colorSpace = THREE.NoColorSpace
    cloudAlpha.anisotropy = maxAniso
    ;[normalMap, bumpMap].forEach((t) => {
      t.anisotropy = maxAniso
    })
  }, [dayMap, nightMap, cloudMap, cloudAlpha, normalMap, bumpMap, maxAniso])

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05)
    // CH.5 停转演出：earthSpin 由 engine 压向 0（含缓动），云层随地表同步停转
    const g = useGame.getState()
    const el = g.cinematic ? cinematicElapsed(g.cinematic.startedAt) : 0
    // 引擎在触发瞬间就把 earthSpin 写成 0；演出期间改用 6 秒减速曲线，
    // 否则云层会“瞬间定格”，看不到刹车过程。
    const spinRate = g.cinematic?.kind === 'stop' ? cinematicSpinFactor('stop', el) : g.earthSpin
    // P1-6：夜灯掩码用的太阳方向跟随时间源 phases.earth（0~0.5 昼 / 0.5~1 夜）；
    // 推进共享方向向量，主光 / 大气 / 城灯消费同一份。
    syncSharedSunDir(g.phases.earth)
    if (cloudRef.current) cloudRef.current.rotation.y += dt * 0.04 * spinRate
    if (cirrusRef.current) cirrusRef.current.rotation.y += dt * 0.055 * spinRate
    // §172 停转涌浪壳：海洋惯性涌向大陆的可视化（强度走 choreo.stopSurge）
    if (surgeRef.current) {
      const s = choreo.stopSurge
      surgeRef.current.visible = s > 0.01
      ;(surgeRef.current.material as THREE.MeshBasicMaterial).opacity = s * 0.3
      // 惯性漂移：停转后海水仍向东涌（比地表快），随包络衰减
      surgeRef.current.rotation.y += dt * 0.12 * s
    }
  })

  return (
    <group>
      <mesh
        name="build-ground-earth"
        onPointerMove={(e: ThreeEvent<PointerEvent>) => {
          e.stopPropagation()
          onGroundMove(e.point)
        }}
        onClick={(e: ThreeEvent<MouseEvent>) => {
          e.stopPropagation()
          onGroundClick(e.point)
        }}
      >
        <sphereGeometry args={[R, 128, 96]} />
        <meshStandardMaterial
          color="#ffffff"
          map={dayMap}
          normalMap={normalMap}
          normalScale={new THREE.Vector2(0.78, 0.78)}
          bumpMap={bumpMap}
          bumpScale={0.06}
          roughness={0.96}
          metalness={0.02}
          emissiveMap={nightMap}
          emissive={new THREE.Color('#ffd2a0')}
          emissiveIntensity={0.85}
          onBeforeCompile={compileNightMask}
          // 注入了自定义 uniform，必须自带缓存键，避免 three 复用标准材质程序丢 uniform
          customProgramCacheKey={() => 'earth-night-mask-v2'}
        />
      </mesh>
      {/* 低云层：主云带，稍快自转，提供相对运动 */}
      <mesh ref={cloudRef} scale={1.010} raycast={() => null}>
        <sphereGeometry args={[R, 128, 96]} />
        <meshStandardMaterial
          map={cloudMap}
          alphaMap={cloudAlpha}
          color="#f0f7ff"
          transparent
          opacity={0.62}
          depthWrite={false}
          roughness={1}
          metalness={0}
        />
      </mesh>
      {/* 高云层：更薄、更快的一层卷云，制造云顶视差 */}
      <mesh ref={cirrusRef} scale={1.019} raycast={() => null}>
        <sphereGeometry args={[R, 96, 64]} />
        <meshStandardMaterial
          map={cloudMap}
          alphaMap={cloudAlpha}
          color="#f4f9ff"
          transparent
          opacity={0.2}
          depthWrite={false}
          roughness={1}
          metalness={0}
        />
      </mesh>
      {/* §172 停转海洋惯性涌浪壳：停转演出时海水涌向大陆的可视化 */}
      <mesh ref={surgeRef} name="earth-stop-surge" scale={1.03} visible={false} raycast={() => null}>
        <sphereGeometry args={[R, 96, 64]} />
        <meshBasicMaterial
          color="#2f8fd8"
          transparent
          opacity={0}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
      <EarthAtmosphere radius={R} scale={1.034} />
    </group>
  )
}

/** 已完工的装饰设施（氛围展示用），phase 置大 → 精模按完工渲染 */
function deco(defId: string): Facility {
  return { uid: `deco-${defId}`, defId, planet: 'earth', gx: 0, gy: 0, level: 1, phase: 99, active: true }
}

/**
 * 广告牌：让内部模型的朝向始终对齐相机——用于环形空间站方舟，
 * 避免相机绕到环面切线方向时，旋转环被投影成一条线（舱段串成的长条）。
 * 环自身的自旋由 SpaceStation 内部 ringRef 完成，互不冲突。
 */
function FaceCamera({ children }: { children: React.ReactNode }) {
  const ref = useRef<THREE.Group>(null)
  useFrame(({ camera }) => {
    if (ref.current) ref.current.quaternion.copy(camera.quaternion)
  })
  return <group ref={ref}>{children}</group>
}

/** 把子模型放到球面 (lon, lat) 处，+Y 沿径向贴地（EarthRoot 本地系） */
const SURFACE_UP = new THREE.Vector3(0, 1, 0)

/**
 * 贴地挂载位姿（EarthRoot 局部系）：SurfacePlaced 与阶段 CD 静态件烘焙共用同一口径。
 * 先 y=0 四元数对齐径向，再绕 Y 自旋 rotY。
 */
function surfacePose(lon: number, lat: number, rotY = 0): { pos: [number, number, number]; quat: THREE.Quaternion } {
  const y = Math.sin(lat)
  const c = Math.cos(lat)
  const pos: [number, number, number] = [R * c * Math.cos(lon), R * y, R * c * Math.sin(lon)]
  const radial = new THREE.Vector3(pos[0], pos[1], pos[2]).normalize()
  const base = new THREE.Quaternion().setFromUnitVectors(SURFACE_UP, radial)
  const spin = new THREE.Quaternion().setFromAxisAngle(SURFACE_UP, rotY)
  return { pos, quat: base.multiply(spin) }
}

function SurfacePlaced({
  lon,
  lat,
  scale = 1,
  rotY = 0,
  children,
}: {
  lon: number
  lat: number
  scale?: number
  rotY?: number
  children: React.ReactNode
}) {
  const { pos, quat } = useMemo(() => surfacePose(lon, lat, rotY), [lon, lat, rotY])
  return (
    <group position={pos} quaternion={quat} scale={scale}>
      {children}
    </group>
  )
}

/** 远景行星发动机挂点（12 处）：lon/lat 决定贴地位置，rotY 同时作为 SurfacePlaced 自旋与 DistantEngine 内部朝向（沿用原实现） */
const ENGINE_SPOTS: { lon: number; lat: number; rotY: number }[] = [
  { lon: IGNITION_ENGINE_SPOT.lon, lat: IGNITION_ENGINE_SPOT.lat, rotY: 0 },
  { lon: Math.PI * 0.42, lat: 0.18, rotY: 0.5 },
  { lon: Math.PI * 0.52, lat: 0.4, rotY: 1 },
  { lon: Math.PI * 0.62, lat: 0.2, rotY: 0.3 },
  { lon: Math.PI * 0.76, lat: 0.32, rotY: 0.8 },
  { lon: Math.PI * 0.18, lat: 0.05, rotY: 0.2 },
  { lon: Math.PI * 0.86, lat: 0.08, rotY: 0.6 },
  { lon: Math.PI * 0.32, lat: -0.26, rotY: 0.4 },
  { lon: Math.PI * 0.46, lat: -0.12, rotY: 1.1 },
  { lon: Math.PI * 0.58, lat: -0.34, rotY: 0.2 },
  { lon: Math.PI * 0.7, lat: -0.2, rotY: 0.9 },
  { lon: Math.PI * 0.82, lat: -0.3, rotY: 0.7 },
]

/** 赤道转向发动机挂点（4 处） */
const STEERING_SPOTS: { lon: number }[] = [
  { lon: Math.PI * 0.3 },
  { lon: Math.PI * 0.5 },
  { lon: Math.PI * 0.7 },
  { lon: Math.PI * 0.94 }, // 避让太空电梯基地群（原 0.88π 与电梯锚地重叠）
]

/**
 * 地球表面行星发动机群（万机点火氛围）。
 * 俯瞰用 DistantEngine（DistantModels）只呈现"喷口+短芒"；
 * 完整巨塔与冲天光柱靠拉近镜头 / 模型展示间呈现。
 */
function SurfaceEngines() {
  // 万机点火：点亮数 = 完工 earth_engine 数量驱动；CH.3 首点火至少亮 1 座；
  // 万机点火演出期间（globalIgnition）强制全亮，演出后回落到按数量计算。
  const doneEngines = useGame((s) => s.facilities.filter((f) => f.defId === 'earth_engine' && f.phase >= (BUILDING_MAP.earth_engine.phases ?? 1)).length)
  const firstIgnition = useGame((s) => s.milestones.firstIgnition)
  const globalIgnition = useGame((s) => s.milestones.globalIgnition)
  // 阶段 CD：12 台远景发动机的静态喷口基座烘焙为 1 个合并几何（EarthRoot 局部系）；
  // 动态的辉光环 / 等离子光柱 / 待命光点仍由各自的 DistantEngine 渲染。
  const engineBases = useMemo(
    () => buildDistantEngineBases(ENGINE_SPOTS.map((s) => ({ ...surfacePose(s.lon, s.lat, s.rotY), rotY: s.rotY }))),
    [],
  )
  useDisposeOnUnmount(engineBases)
  const litCount = globalIgnition
    ? ENGINE_SPOTS.length
    : Math.min(ENGINE_SPOTS.length, Math.max(firstIgnition ? 1 : 0, Math.round(ENGINE_SPOTS.length * Math.min(1, doneEngines / 12))))
  // 角色映射：spot0=首座点火 hero；其余按 3 波分组（万机点火波次增益，见 ignitionChoreo）
  const roleOf = (i: number): 'hero' | 'wave0' | 'wave1' | 'wave2' | 'normal' => {
    if (!globalIgnition) return i === 0 && firstIgnition ? 'hero' : 'normal'
    if (i === 0) return 'hero'
    return ('wave' + Math.min(2, Math.floor((i - 1) / 4))) as 'wave0' | 'wave1' | 'wave2'
  }
  return (
    <group>
      <mesh name="earth-distant-engine-bases" geometry={engineBases}>
        <meshStandardMaterial color="#c9e2f0" metalness={0.35} roughness={0.35} emissive="#8fd0f0" emissiveIntensity={0.85} />
      </mesh>
      {ENGINE_SPOTS.map((s, i) => (
        <SurfacePlaced key={i} lon={s.lon} lat={s.lat} rotY={s.rotY}>
          <DistantEngine rotY={s.rotY} lit={i < litCount} role={roleOf(i)} />
          {/* 首座点火冲击光环（P2-1） */}
          {i === 0 && <IgnitionShockRing />}
        </SurfacePlaced>
      ))}
    </group>
  )
}

/**
 * 首座点火电影镜头专用精模：仅在 ignition 演出期间出现于 spots[0]，
 * 复用完工态 EngineArk（7.6 高塔 + 15 长等离子射流）按 0.11 缩放 ≈ 2.5 单位巨构，
 * 配合 cinematics.ignition 低机位仰拍脚本呈现「11 km 重聚变巨塔」体量。
 */
function IgnitionHeroEngine() {
  const kind = useGame((s) => s.cinematic?.kind)
  if (kind !== 'ignition') return null
  return (
    <SurfacePlaced lon={IGNITION_ENGINE_SPOT.lon} lat={IGNITION_ENGINE_SPOT.lat} rotY={0}>
      {/* 近景补光：暖橙检修泛光 + 冷蓝等离子反光，把塔基机械层次从剪影里拉出来 */}
      <pointLight position={[0.8, 0.45, 0.45]} color="#ffc98f" intensity={8} distance={4.2} decay={1.8} />
      <pointLight position={[-0.8, 0.6, -0.3]} color="#ffc98f" intensity={6} distance={4.2} decay={1.8} />
      <pointLight position={[0.2, 1.5, 0.85]} color="#9fd8ff" intensity={5} distance={5.0} decay={1.8} />
      <group scale={0.11}>
        <EngineArk facility={deco('earth_engine')} color="#bfe8ff" cinematic />
      </group>
    </SurfacePlaced>
  )
}

/** 首座点火：地面冲击光环（+1s 触发，scale 1→2.2 / opacity 0.7→0，单 mesh） */
function IgnitionShockRing() {
  const ref = useRef<THREE.Mesh>(null)
  useFrame(() => {
    const m = ref.current
    if (!m) return
    const t = choreo.shockT
    if (t < 0) {
      m.visible = false
      return
    }
    m.visible = true
    const s = 1 + 1.2 * t
    m.scale.set(s, s, s)
    const mat = m.material as THREE.MeshBasicMaterial
    mat.opacity = 0.7 * (1 - t)
  })
  return (
    <mesh ref={ref} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.24, 0]} visible={false}>
      <ringGeometry args={[0.5, 0.72, 32]} />
      <meshBasicMaterial color="#bfe8ff" transparent opacity={0} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} />
    </mesh>
  )
}

/**
 * 演出导演（P2-1/P2-2）：写 choreo 共享状态 + 相机微震。
 * 相机微震只在最终 camera.position 叠加衰减噪声 offset（不碰 OrbitControls 内部状态）。
 */
function CinematicDirector3D() {
  const cinematic = useGame((s) => s.cinematic)
  const prevKind = useRef<string | null>(null)
  const lastOffset = useRef(new THREE.Vector3())
  useFrame((state, delta) => {
    const cam = state.camera
    // 先撤掉上一帧 offset，防止累积（OrbitControls 每帧重置位姿时亦安全）
    cam.position.sub(lastOffset.current)
    const t = state.clock.elapsedTime
    const kind = cinematic?.kind ?? null
    if (kind !== prevKind.current) {
      if (kind && kind !== 'chapter') {
        choreo.kind = kind as typeof choreo.kind
        choreo.t0 = t
        choreo.skip = false
        choreo.shockT = -1
        choreo.heroBoost = 1
        choreo.waveBoost = [1, 1, 1]
      } else {
        resetChoreo()
      }
      prevKind.current = kind
    }
    let ox = 0
    let oy = 0
    let oz = 0
    if (choreo.kind) {
      const el = t - choreo.t0
      if (choreo.kind === 'ignition') {
        // 0→1.2s 飙到 1.35 过冲，2.2s 回落 1.0
        choreo.heroBoost = el < 1.2 ? 0.2 + (1.15 * el) / 1.2 : el < 2.2 ? 1.35 - 0.35 * (el - 1.2) : 1
        if (el >= 1.0 && choreo.shockT < 0) choreo.shockT = 0
        if (choreo.shockT >= 0) choreo.shockT = Math.min(1, choreo.shockT + delta / 0.9)
        choreo.shake = el < 0.8 ? 1 - el / 0.8 : 0
      } else if (choreo.kind === 'global') {
        // 3 波 × 0.5s：波内 0.25s 过冲 1.25 → 0.75s 回落 1.0
        for (let w = 0; w < 3; w++) {
          const wt = el - w * 0.5
          choreo.waveBoost[w] =
            wt < 0 ? 0 : wt < 0.25 ? 0.2 + 1.05 * (wt / 0.25) : wt < 1.0 ? 1.25 - 0.25 * ((wt - 0.25) / 0.75) : 1
        }
        if (el < 2.5) choreo.heroBoost = choreo.waveBoost[0]
      } else if (choreo.kind === 'stop') {
        // §172 停转瞬间：海洋因惯性涌向大陆——前 9s 涌浪包络，之后衰减归零
        choreo.stopSurge = el < 1.5 ? el / 1.5 : el < 9 ? 1 : Math.max(0, 1 - (el - 9) / 2)
        choreo.shake = el < 1.2 ? 0.5 * (1 - el / 1.2) : 0
      }
      // 镜头微震（衰减噪声，幅度 ≤0.12）
      const amp = 0.12 * choreo.shake
      if (amp > 0.001) {
        ox = (Math.sin(t * 31.7) + Math.sin(t * 17.3 + 1.2)) * 0.5 * amp
        oy = (Math.sin(t * 27.1 + 2.1) + Math.sin(t * 13.9)) * 0.5 * amp
        oz = (Math.sin(t * 23.3 + 4.2)) * 0.5 * amp
      }
    }
    cam.position.add(new THREE.Vector3(ox, oy, oz))
    lastOffset.current.set(ox, oy, oz)
  })
  return null
}

/**
 * 赤道转向发动机（切向短喷流）：赤道分布，喷流切向、短而不横切。
 */
function SteeringChain() {
  // 转向发动机切向喷流：停转完成 / 万机点火 / 启航后才点亮；
  // 前期保持待命冷光点，不再在正射地球上留白斜杠。
  const steeringActive = useGame(
    (s) => s.milestones.stoppedRotation || s.milestones.globalIgnition || s.milestones.departed,
  )
  // 阶段 CD：4 台远景转向机的静态喷口基座与常亮光环各自烘焙为 1 个合并几何；切向喷流仍动态。
  const steeringStatics = useMemo(
    () => buildDistantSteeringStatics(STEERING_SPOTS.map((s) => ({ ...surfacePose(s.lon, 0), rotY: s.lon }))),
    [],
  )
  useDisposeOnUnmount(steeringStatics.bases, steeringStatics.rings)
  return (
    <group>
      <mesh name="earth-steering-bases" geometry={steeringStatics.bases}>
        <meshStandardMaterial color="#c9e2f0" metalness={0.35} roughness={0.35} emissive="#8fd0f0" emissiveIntensity={0.8} />
      </mesh>
      <mesh name="earth-steering-rings" geometry={steeringStatics.rings}>
        <meshBasicMaterial color="#80c8ff" transparent opacity={0.3} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
      {STEERING_SPOTS.map((s, i) => (
        <SurfacePlaced key={i} lon={s.lon} lat={0}>
          <DistantSteering rotY={s.lon} active={steeringActive} />
        </SurfacePlaced>
      ))}
    </group>
  )
}

/** 赤道轨道环（绕地球的发光细环 + 节点船坞，在太空独立缓慢旋转） */
function OrbitalRingDeco() {
  const ringRef = useRef<THREE.Group>(null)
  const ringBuilt = useGame(
    (s) => s.facilities.some((f) => f.defId === 'earth_orbitalring' && f.phase >= (BUILDING_MAP.earth_orbitalring?.phases ?? 1)),
  )
  useFrame((_, delta) => {
    if (!ringRef.current) return
    ringRef.current.rotation.y += delta * 0.01
  })
  if (!ringBuilt) return null
  return (
    <group ref={ringRef}>
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[R + 2.2, 0.035, 6, 128]} />
        <meshBasicMaterial color="#9fd8ff" transparent opacity={0.22} blending={THREE.AdditiveBlending} depthWrite={false} />
      </mesh>
      {Array.from({ length: 12 }).map((_, i) => {
        const a = (i / 12) * Math.PI * 2
        const rr = R + 2.2
        return (
          <mesh key={i} position={[Math.cos(a) * rr, 0, Math.sin(a) * rr]}>
            <boxGeometry args={[0.22, 0.22, 0.3]} />
            <meshStandardMaterial color="#3a4a55" emissive={new THREE.Color('#bfefff')} emissiveIntensity={0.8} metalness={0.7} roughness={0.4} />
          </mesh>
        )
      })}
    </group>
  )
}

/**
 * 地球 3D 场景：太空俯瞰地球全貌 + 地表行星发动机群（万机点火）+
 * 赤道转向发动机成链 + 太空电梯 + 玩家建造设施 + 轨道环 + 轨道方舟。
 * EarthRoot 统一自转，地表贴图与所有贴地设施同步。
 */
export default function EarthScene() {
  const rootRef = useRef<THREE.Group>(null)
  const sunRef = useRef<THREE.DirectionalLight>(null)
  const sunTarget = useMemo(() => new THREE.Object3D(), [])
  const { scene } = useThree()
  const select = useGame((s) => s.select)
  const starSystem = useGame((s) => s.starSystem)
  /** 乘梯过场：缆绳/门架/终点站与舱内舷窗框只在演出期间挂载（平时不在地球轨道里立 24 单位长塔） */
  const elevatorRide = useGame((s) => s.elevatorRide)

  /**
   * §202d 换景就绪探针：地球场景首帧渲染后置位 window.__earthSceneReady，
   * 供 SceneTransitionOverlay 的白幕做「等新场景真的画出来再揭开」门控。
   * 实测站→地球换景主线程同步阻塞约 13s（chunk + GLB + 4K 贴图解码 + 着色器编译全挤在换景帧），
   * 无门控时玩家直接看到冻结帧。卸载时清零，避免下次换景读到陈旧值。
   */
  function EarthSceneReadyProbe() {
    const fired = useRef(false)
    useFrame(() => {
      if (fired.current) return
      fired.current = true
      ;(window as unknown as Record<string, unknown>).__earthSceneReady = performance.now()
    })
    useEffect(
      () => () => {
        ;(window as unknown as Record<string, unknown>).__earthSceneReady = 0
      },
      [],
    )
    return null
  }

  useFrame((_, delta) => {
    if (!rootRef.current) return
    // 极慢自转（对应移山计划"刹车时代"地球逐步停转）：既稳定构图又保留生命感，
    // 避免地表发动机随自转转到地球边缘、光柱横切镜头。
    // CH.5 停转演出：earthSpin→0 时地表整体（含设施/发动机排）同步静止。
    const g = useGame.getState()
    const el = g.cinematic ? cinematicElapsed(g.cinematic.startedAt) : 0
    const spinRate = g.cinematic?.kind === 'stop' ? cinematicSpinFactor('stop', el) : g.earthSpin
    rootRef.current.rotation.y += Math.min(delta, 0.05) * 0.004 * spinRate
  })

  // 主光方向：由时间源 phases.earth 推太阳角（P1-6），受光半球与
  // 夜灯掩码共用同一 sunDir，昼侧/夜侧分区对齐。
  useEffect(() => {
    scene.add(sunTarget)
    return () => {
      scene.remove(sunTarget)
    }
  }, [scene, sunTarget])

  // P1-12：场景 chunk 求值完成探针（组件首次挂载即代表懒加载 chunk settle）
  useEffect(() => {
    markChunkLoaded()
  }, [])

  useFrame(() => {
    const sun = sunRef.current
    if (!sun) return
    const origin = new THREE.Vector3(0, 0, 0)
    sunTarget.position.copy(origin)
    sunTarget.updateMatrixWorld()
    syncSharedSunDir(useGame.getState().phases.earth)
    const dir = SHARED_SUN_DIR
    sun.position.copy(origin).addScaledVector(dir, 42)
  })

  return (
    <>
      {/* 大气氛围粒子：冷蓝尘埃漂移（重工业氛围感） */}
      <AtmosphereMotes color="#9fc6e8" size={0.1} opacity={0.3} extent={110} height={30} speed={0.7} />
      {/* 主太阳：宏观随 phases.earth 太阳角；港区第一人称回退相机跟随（见上方 useFrame） */}
      <directionalLight
        ref={sunRef}
        target={sunTarget}
        position={[14, 26, 42]}
        intensity={2.75}
        color={starSystem === 'proxima' ? '#ffc0a8' : '#fff2dd'}
        castShadow
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
        shadow-camera-near={1}
        shadow-camera-far={180}
        shadow-camera-left={-70}
        shadow-camera-right={70}
        shadow-camera-top={70}
        shadow-camera-bottom={-70}
        shadow-bias={-0.0004}
      />
      <ambientLight intensity={0.24} color={starSystem === 'proxima' ? '#c8a0b0' : '#9fc6e8'} />
      {/* 太阳本体：固定世界坐标，港区第一人称视角落在左上开阔天空；星空里必须看得见 */}
      <EarthSun />
      {/* 从太阳方向补一层暖色边缘光；主方向光仍跟随相机保证昼面可读 */}
      <directionalLight
        name="earth-sun-light"
        position={SUN_POSITION}
        target={sunTarget}
        intensity={1.7}
        color={starSystem === 'proxima' ? '#ffb8a0' : '#ffd8a8'}
      />
      {/* 深空背景幕布：冷蓝星云底（先画、不写深度） */}
      <DeepSpaceBackdrop />
      {/* 星空：地球只保留轨道/行星视角 */}
      <Stars radius={300} depth={80} count={1800} factor={2.5} saturation={0} fade speed={0.25} />
      {/* 比邻星：一颗偏红的近距矮星，作为“已抵达新家园”的视觉锚 */}
      {starSystem === 'proxima' && (
        <sprite position={[-160, 40, -220]} scale={[46, 46, 1]}>
          <spriteMaterial color="#ff9a6a" transparent opacity={0.9} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
        </sprite>
      )}

      {/* 自转地球：地表贴图 + 贴地装饰 + 玩家宏观设施同步。
          地球只保留轨道/行星视角，不再挂载 1:1 港区、地表电梯入口或第一人称件。
          单独包 Suspense：大贴图/复杂模型加载时，太阳先就位，
          不再让整棵 EarthScene 被外层 Suspense 挂住。 */}
      <Suspense fallback={null}>
        <group ref={rootRef}>
          <Suspense fallback={null}>
            <EarthBody
              onGroundMove={() => {}}
              onGroundClick={() => {
                if (isSceneClickAllowed()) select(null)
              }}
            />
          </Suspense>

          {/* P1-12 分帧：地表球 + 大气首帧先出；发动机群/城灯/极光/玩家设施
              延后 1 帧，各组独立 Suspense，一个重件挂起不拖住地球本体。 */}
          <Deferred frames={1}>
            <Suspense fallback={null}>
              {/* 《流浪地球》式万机喷流场：陆地上密布的蓝白光柱（单 Points draw call） */}
              <EnginePlumeField radius={R} />
              <SurfaceEngines />
              <IgnitionHeroEngine />
              <SteeringChain />
            </Suspense>
            <Suspense fallback={null}>
              {/* 装饰性全球城市灯光（纯氛围，不参与点击） */}
              <EnvironmentCityLights />
              {/* 玩家建造的设施 */}
              <EarthFacilities />
            </Suspense>
            {/* 太空电梯乘梯过场：缆绳束 + 5 层夹持门架 + 同步轨道终点站（锚点 lon=0.6π, lat=0.02） */}
            {elevatorRide && (
              <Suspense fallback={null}>
                <ElevatorRideWorld />
              </Suspense>
            )}
          </Deferred>
        </group>
      </Suspense>

      {/* 环境层：近景暴风雪 + 冷雾（太空俯瞰自动淡出，见 WeatherFX）。
          轨道环 / 卫星群 / 轨道方舟延后 2 帧，不阻塞地球本体首帧。 */}
      <Deferred frames={2}>
        <Suspense fallback={null}>
          <WeatherFX />
          {/* 轨道环（太空，独立旋转） */}
          <OrbitalRingDeco />
          <EarthSatellites />
          {/* §245 领航员号（L2 奇观）在轨道层的尺度：本体 10.5 km，按地球半径 8 单位折算
              真实比例是「亚像素」，旧版 scale=0.9（≈6.3 单位，接近地球直径的一半）读成
              「巨大站体贴着一颗小球」。现按「远处同轨道设施」取 0.14（≈0.98 单位，
              地球直径的 1/16），并抬到 3.2 倍地球半径的轨道高度；航行灯保持可见。 */}
          <group position={[18, 12, 14]} scale={0.14}>
            <FaceCamera>
              <NavigatorArk facility={deco('earth_ark')} color="#ffd9a0" />
            </FaceCamera>
          </group>
          <mesh position={[18, 12, 14]} raycast={() => null}>
            <sphereGeometry args={[0.18, 12, 10]} />
            <meshBasicMaterial color="#ffcf8a" toneMapped={false} transparent opacity={0.9} />
          </mesh>
        </Suspense>
      </Deferred>

      {/* §202d 换景就绪探针（白幕门控用） */}
      <EarthSceneReadyProbe />
      {/* 月球：地月航线目的地（天幕常驻） */}
      <Moon />
      {/* 游戏内天体天幕：太阳/月球已有专用组件，这里补齐其余行星；
          比邻星星系不显示太阳系行星，保留既有红色矮星锚点。 */}
      {starSystem !== 'proxima' && (
        <Suspense fallback={null}>
          <SolarSky observer="earth" dim={false} />
        </Suspense>
      )}
      {/* 演出导演（点火/万机/启航：choreo 增益 + 镜头微震） */}
      <CinematicDirector3D />
      {/* 演出相机接管（stop/global/departure）：与 UI、音效共用 store 时间轴 */}
      <CinematicCamera />
      {/* 太空电梯乘梯：相机沿缆绳径向上升四幕运镜，到站切空间站（与 ElevatorRideHUD 共用时间轴） */}
      <ElevatorRide rootRef={rootRef} />
      {elevatorRide && <ElevatorRideCabin />}
      {/* 万机点火：全球断电 / 涟漪复亮的灯光总线 */}
      <EarthLightsDirector />
      {/* 启航：星空后掠拖尾 + 中央引擎光斑 */}
      <StarStreaks />
    </>
  )
}
