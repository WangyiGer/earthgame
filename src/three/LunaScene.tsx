import { memo, Suspense, useEffect, useRef, type ReactNode, type RefObject } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { Stars, Grid } from '@react-three/drei'
import * as THREE from 'three'
import { useGame } from '../store/useStore'
import AtmosphereMotes from './AtmosphereMotes'
import LaunchPrewarm from './LaunchPrewarm'
import { GRID, GRID_Z_OFFSET } from './terrainMath'
import LunaTerrain from './LunaTerrain'
import DestructibleChunk from './DestructibleChunk'
import DigTool from './DigTool'
import DigDust from './DigDust'
import LunaFarTerrain from './LunaFarTerrain'
import RegolithDebris from './RegolithDebris'
import LunaLandingPad from './LunaLandingPad'
import PadBerm from './PadBerm'
import LunaScaleAnchors from './LunaScaleAnchors'
import LunaScatter from './LunaScatter'
import Footprints from './Footprints'
import LunaBaseExternal from './LunaBaseExternal'
import EarthSky from './EarthSky'
import SolarSky from './sky/SolarSky'
import FacilityMarkers from './FacilityMarkers'
import MissionGuideMarker from './MissionGuideMarker'
import FpsBuildGhost from './FpsBuildGhost'
import { TransportFleet, type TransportVehicleProps } from './TransportVehicle'
import LunaRingRoad from './LunaRingRoad'
import { LUNA_RING_LANES, lunaRingPath } from './lunaBaseLayout'
import EventFX from './EventFX'
import MeteorTargetFX, { CrisisCameraShake } from './MeteorTargetFX'
import LaunchFog from './rocket/LaunchFog'
import PlayerController from './PlayerController'
import FirstPersonController from './FirstPersonController'
import LunarRocket from './LunarRocket'
import { LUNA_PLAYER_SPAWN, LUNA_ROCKET_BOARD } from './lunarLaunch'
import { isSceneClickAllowed } from './sceneGesture'
import { markChunkLoaded } from './boot/bootTrace'
import { Deferred } from './boot/Deferred'
import { buildLunarEnvScene } from './LunaEnv'
import { protectMaterialPrograms } from './programKeepAlive'

/**
 * 用户 2026-11-13：「月球基地不要有静态的生物」。
 * 场坪外的 3 名宇航员尺度锚点与 LunaBaseExternal 的 UEG 人员（2 宇航员 +
 * 1 地勤）都是站桩人形，一并停用；置 true 可一键恢复。
 * 范围仅月面场景：地球港区 / 空间站 / 展示间的人形不受此开关影响。
 */
const SHOW_STATIC_CREW = false

/** AZ 环道两条车道的闭环折线（模块级常量：引用稳定，车辆组件按弧长参数化巡航） */
const RING_LANE_INNER = lunaRingPath(LUNA_RING_LANES[0])
const RING_LANE_OUTER = lunaRingPath(LUNA_RING_LANES[1])

/** §BX 环道车队（模块级常量：内外车道各 2 辆、对向错开相位；4 辆由 TransportFleet 实例化渲染） */
const RING_FLEET: TransportVehicleProps[] = [
  { path: RING_LANE_INNER, pathSpeed: 3.6, phase: 0 },
  { path: RING_LANE_INNER, pathSpeed: 3.6, phase: Math.PI },
  { path: RING_LANE_OUTER, pathSpeed: 4.2, phase: Math.PI / 2 },
  { path: RING_LANE_OUTER, pathSpeed: 4.2, phase: (Math.PI * 3) / 2 },
]

/**
 * 月面 IBL：只给 Luna 场景挂一张低强度环境反射，托起金属舱体的背光面。
 * 不替代 SunRig，也不改任何材质 metalness/roughness。
 */
function LunarEnvironment() {
  const gl = useThree((s) => s.gl)
  const scene = useThree((s) => s.scene)

  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl)
    const envScene = buildLunarEnvScene()
    const env = pmrem.fromScene(envScene, 0.04).texture
    const prevEnv = scene.environment
    const prevIntensity = scene.environmentIntensity
    scene.environment = env
    pmrem.dispose()
    return () => {
      scene.environment = prevEnv
      scene.environmentIntensity = prevIntensity
      env.dispose()
      envScene.traverse((o) => {
        const mesh = o as THREE.Mesh
        if (!mesh.isMesh) return
        mesh.geometry.dispose()
        const mat = mesh.material as THREE.Material | THREE.Material[]
        if (Array.isArray(mat)) mat.forEach((m) => m.dispose())
        else mat.dispose()
      })
    }
  }, [gl, scene])

  // 月昼 0.32，月夜 0.09；22% 相位约 0.32。环境图是静态的，
  // 必须随月相衰减，否则月夜金属仍反射“白天月壤”，整座基地浮起来。
  useFrame(() => {
    const phase = useGame.getState().phases.luna
    // sin(phaseπ) 在 0–1 两个半周都为正；必须先用 phase<0.5 截断，
    // 否则月夜 0.75 会被算成 0.707 的“白昼”，IBL 又把基地照成白模。
    const daylight = phase < 0.5 ? Math.max(0, Math.sin(phase * Math.PI)) : 0
    scene.environmentIntensity = 0.09 + Math.min(0.23, daylight * 0.36)
  })

  return null
}

/** 太阳/地球反照光照 rig：随月昼月夜相位变化 */
function SunRig() {
  const phase = useGame((s) => s.phases.luna)
  const sun = useRef<THREE.DirectionalLight>(null)
  const earthGlow = useRef<THREE.PointLight>(null)
  const ambient = useRef<THREE.AmbientLight>(null)
  /** P1 南侧补光：只补月昼背光面，月夜交给地球反照点光 */
  const fill = useRef<THREE.DirectionalLight>(null)
  /** §186：半球光给月面「天空冷光 / 月壤暖反照」的方向性（纯 ambient 是无方向平光） */
  const hemi = useRef<THREE.HemisphereLight>(null)
  const motesCloak = useRef<THREE.Group>(null)
  /** C5 电影还原：低太阳角口径（度）。电影 08/09 的月面是掠射光、长投影、硬明暗。 */
  const SUN_ELEV_MIN = 18
  const SUN_ELEV_MAX = 32
  /** 方向光只取方向、不随距离衰减；拉到 220 保证影子覆盖整个 ±200 基地 */
  const SUN_DIST = 220

  useFrame(() => {
    const day = phase < 0.5
    const elev = Math.max(0, Math.sin(phase * Math.PI))
    const arc = phase * Math.PI * 2 - Math.PI / 2
    if (sun.current) {
      // 原公式 y=sin(phase·π)·58、水平≈52 → 正午仰角约 48°，近乎顶光：
      // 法线贴图读不出车辙/碎石凹凸，巨构也拉不出长投影。
      // 现在按仰角参数化：早晚 18°、正午 32°，方位角仍随月相绕场一周，
      // 月昼/月夜循环与强度曲线保持不变。
      const elevDeg = SUN_ELEV_MIN + (SUN_ELEV_MAX - SUN_ELEV_MIN) * elev
      const elevRad = (elevDeg * Math.PI) / 180
      const horiz = Math.cos(elevRad) * SUN_DIST
      sun.current.position.set(
        Math.sin(arc) * horiz,
        Math.sin(elevRad) * SUN_DIST,
        Math.cos(arc) * horiz - 20,
      )
      // P1 月昼：太阳略收 0.1，给下方环境/半球/南侧补光留出灰阶空间。
      // 旧值 0.10 + elev*1.6 在 22% 相位约 1.12，向阳月壤 90+、背光舱面 10–20，
      // 中间调几乎不存在；现在把主光降到 ~0.94，靠补光抬背光面。
      sun.current.intensity = day ? 0.08 + elev * 1.35 : 0
    }
    if (earthGlow.current) earthGlow.current.intensity = day ? 0.16 : 1.5
    // 环境光略抬：月面真空没有大气散射，但游戏需要读出背光舱体的检修门/桁架。
    if (ambient.current) ambient.current.intensity = day ? 0.155 : 0.07
    // 半球光：月昼给足天空/地面方向性，月夜只留一点冷蓝底（地球反照主导）
    if (hemi.current) hemi.current.intensity = day ? 0.24 : 0.045
    // 南侧补光只服务月昼背光面；月夜压到 0.04，避免把星空下的基地打成灰片
    // BA 试玩：22% 相位背光面（整备区机甲 / 居住区 / 发射区）在 0.13 下读成纯黑剪影 → 抬到 0.19
    if (fill.current) fill.current.intensity = day ? 0.19 : 0.04
    // §187 飞行段阴影节流：座舱/交会/对接全程看不到地面阴影，而 4096²
    // 阴影贴图每帧全量重绘（数百 castShadow 网格）是纯浪费；回到 FPS_ACTIVE 自动恢复。
    const gsShadow = useGame.getState().gameState
    // §201 交会段：大气尘埃粒子隐藏（太空无大气；粒子在 12km 视距上会糊成红雾）
    if (motesCloak.current) motesCloak.current.visible = gsShadow !== 'ROCKET_APPROACH' && gsShadow !== 'ROCKET_DOCKING'
    if (sun.current) {
      // §254：ROCKET_FLIGHT 也并入（离塔后 4096² 阴影每帧全量重绘是纯浪费；
      // 飞行镜头看不清地面投影，回到 FPS_ACTIVE 自动恢复）。BOARDING 保留台上投影。
      sun.current.shadow.autoUpdate = !(
        gsShadow === 'ROCKET_FLIGHT' ||
        gsShadow === 'ROCKET_COCKPIT' ||
        gsShadow === 'ROCKET_APPROACH' ||
        gsShadow === 'ROCKET_DOCKING' ||
        gsShadow === 'SCENE_TRANSITION'
      )
    }
  })

  return (
    <>
      {/* 大气氛围粒子：冷蓝尘埃漂移（重工业氛围感；§201 交会段隐藏） */}
      <group ref={motesCloak}>
        <AtmosphereMotes color="#8a94a0" size={0.09} opacity={0.26} extent={80} height={18} speed={0.35} />
      </group>
      <ambientLight ref={ambient} intensity={0.09} color="#9fc6e8" />
      <hemisphereLight ref={hemi} args={['#32465a', '#1f1a13', 0.14]} />
      <directionalLight
        ref={sun}
        intensity={2.2}
        color="#f3f7ff"
        position={[-30, 30, -20]}
        castShadow
        /* C5：仰角 18–32° 时影长约为物高的 1.6–3.1 倍（80m 土星五号 → 130–250m 长影）。
           正交盒 ±130→±220、far 420→700、阴影图 3072→4096，
           保证 200m 高空俯瞰全基地时影子不被硬裁，精度仍维持约 0.11 m/px。 */
        shadow-mapSize-width={4096}
        shadow-mapSize-height={4096}
        shadow-camera-near={1}
        shadow-camera-far={700}
        shadow-camera-left={-220}
        shadow-camera-right={220}
        shadow-camera-top={220}
        shadow-camera-bottom={-220}
        shadow-bias={-0.0004}
        shadow-radius={6}
      />
      {/* 地球反照：基地近景补光；天空地球已改为 4800m 相机锚定天球，不再用它的世界坐标做点光 */}
      <pointLight ref={earthGlow} position={[18, 22, -65]} intensity={0.16} distance={260} color="#5fa8ff" />
      {/* P1 南侧补光：太阳在月昼 22% 位于北偏东，南侧机位看到的是舱体背面。
          这盏无阴影方向光从南偏西以 0.13 强度补中间调，不改变月面长投影，
          只把纯黑背光面抬到能读出桁架/检修门；不能当第二主光用。 */}
      <directionalLight ref={fill} position={[-60, 55, -150]} intensity={0.13} color="#c7d6e6" />
    </>
  )
}

/**
 * 月震地面抖动：只抖世界组（地形/设施/车辆），不动相机 → 不干扰 OrbitControls */
function QuakeGroup({ children }: { children: ReactNode }) {
  const ref = useRef<THREE.Group>(null)
  const active = useGame((s) => s.activeEvents.some((e) => e.id === 'moonquake'))
  const warned = useGame((s) => s.eventWarnings.some((w) => w.id === 'moonquake'))
  const k = useRef(0)

  useFrame((state, delta) => {
    const g = ref.current
    if (!g) return
    const target = active ? 1 : warned ? 0.22 : 0
    k.current += (target - k.current) * Math.min(1, delta * 1.4)
    if (k.current < 0.01) {
      if (g.position.y !== 0) g.position.set(0, 0, 0)
      if (g.rotation.z !== 0 || g.rotation.x !== 0) g.rotation.set(0, 0, 0)
      return
    }
    const t = state.clock.elapsedTime
    const amp = 0.055 * k.current
    g.position.y = Math.sin(t * 27.3) * amp + Math.sin(t * 41.7) * amp * 0.55
    g.rotation.z = Math.sin(t * 31.1) * 0.0016 * k.current
    g.rotation.x = Math.cos(t * 23.7) * 0.0011 * k.current
  })

  return <group ref={ref}>{children}</group>
}

/**
 * §BR 建造网格：自己订阅 store（布尔选择器），只在进出 FPS_BUILD 的建造态时挂载/卸载。
 * 原先的 `gameState` / `buildDefId` 订阅放在 LunaScene 里，gameState 每次切换
 * （如 ROCKET_BOARDING → ROCKET_FLIGHT → ROCKET_COCKPIT）都会重渲染整棵月面树；
 * 配合 memo(LunaScene)，下面的重量级子树在过场状态切换时整体 bail out（dev 下实测省 ~100 ms/次）。
 */
function BuildGrid() {
  const show = useGame((s) => s.gameState === 'FPS_BUILD' && !!s.buildDefId)
  if (!show) return null
  return (
    <Grid
      position={[0, 0.05, GRID_Z_OFFSET]}
      cellSize={GRID}
      sectionSize={GRID * 5}
      cellColor="#163040"
      sectionColor="#35e0ff"
      cellThickness={0.5}
      sectionThickness={1}
      fadeDistance={90}
      fadeStrength={1.2}
      infiniteGrid
    />
  )
}

/**
 * §CH 月面抵达就绪探针：返航（station-luna）/ 地月航线抵达月面时，供 PlayerController 的
 * arrivalPending 门控决定何时 releaseArrival（见 PlayerController §CH 注释）。
 * 判定：挂载后至少经过 3 帧，且最近一帧帧间隔 < 100ms —— 说明 Deferred 延后批次
 * （远景细节图 / 场坪 / 基地 GLB）已挂载、首编长帧（React 挂载 + 着色器编译）已过去，
 * 帧节拍回到正常。置位 window.__lunaSceneReady，卸载清零（下一次抵达重新计时）。
 */
function LunaReadyProbe({ rootRef }: { rootRef: RefObject<THREE.Group | null> }) {
  const frames = useRef(0)
  const fired = useRef(false)
  const sweeps = useRef(0)
  useFrame((_, delta) => {
    // 就绪前：等到「≥3 帧 且 帧间隔 < 100ms」；就绪后：每 90 帧补扫一次，
    // 最多补扫 6 次（~540 帧，覆盖 Deferred / 延迟挂载的建造件与事件特效）。
    // 补扫次数封顶，避免玩家后续反复建造/拆除的新材质被无限保活。
    if (fired.current) {
      frames.current += 1
      if (sweeps.current < 6 && frames.current % 90 === 0) {
        sweeps.current += 1
        const n = protectMaterialPrograms(rootRef.current)
        if (n > 0) {
          const w = window as unknown as Record<string, unknown>
          w.__lunaProgramKeep = ((w.__lunaProgramKeep as number) ?? 0) + n
        }
      }
      return
    }
    frames.current += 1
    if (frames.current >= 3 && delta * 1000 < 100) {
      fired.current = true
      const n = protectMaterialPrograms(rootRef.current)
      const w = window as unknown as Record<string, unknown>
      w.__lunaProgramKeep = n
      w.__lunaSceneReady = performance.now()
    }
  })
  useEffect(() => {
    return () => {
      ;(window as unknown as Record<string, unknown>).__lunaSceneReady = 0
    }
  }, [])
  return null
}

function LunaScene() {
  // 唯一订阅：select 是 zustand action（引用恒定，不引起重渲染）。
  // 不要在这里再订阅 gameState / buildDefId —— 见上方 BuildGrid 的 §BR 注释。
  const select = useGame((s) => s.select)
  /** §201 交会段 cloak：月面地表 + 天空小地球（visible 切换，不卸载，回到月面立即恢复） */
  const surfaceCloak = useRef<THREE.Group>(null)
  const farCloak = useRef<THREE.Group>(null)
  const fxCloak = useRef<THREE.Group>(null)
  /** §CH 月面根组：LunaReadyProbe 用它遍历子树，把材质登记进程序保活表（见 programKeepAlive.ts） */
  const lunaRoot = useRef<THREE.Group>(null)
  useFrame(() => {
    const gs = useGame.getState().gameState
    const cloaked = gs === 'ROCKET_APPROACH' || gs === 'ROCKET_DOCKING'
    if (surfaceCloak.current) surfaceCloak.current.visible = !cloaked
    if (farCloak.current) farCloak.current.visible = !cloaked
    if (fxCloak.current) fxCloak.current.visible = !cloaked
  })

  // P1-12：场景 chunk 求值完成探针（组件首次挂载即代表懒加载 chunk settle）
  useEffect(() => {
    markChunkLoaded()
  }, [])

  return (
    <>
      {/* §CH 月面根组（identity 变换，不改变任何子节点世界位姿）：只作为程序保活的遍历锚点 */}
      <group ref={lunaRoot} name="luna-root">
      {/* P1-12 首帧低成本层：太阳/环境光 rig + 星空 + 发射雾，不挂任何重 GLB/散布 */}
      <LunarEnvironment />
      <SunRig />
      {/* §187 空闲预热：提前编译舱内/交会站体材质，消灭移交帧的着色器编译冻结 */}
      <LaunchPrewarm />
      <Stars radius={140} depth={60} count={1400} factor={1.1} saturation={0} fade speed={0.25} />
      {/* 发射高度雾：仅在登舰/飞行段随高度渐入，平时密度 0 不影响月面 */}
      <LaunchFog />

      {/* §BB 灯光保活：cloak 组里的灯会被 hoistLunaCloakLights 搬到这里（常驻可见），
          cloak 隐藏可渲染物时灯数不变 → program cacheKey 不抖 → 交会段不再全场景重编 */}
      <group name="luna-keep-lights" />
      {/* §201 交会段 cloak：白幕后已在地球轨道，月面远景与天空小地球隐藏 */}
      <group ref={farCloak} name="luna-far-cloak">
        {/* 天幕（天空小地球 + 行星/银河）首帧先出；远景环延后一帧 */}
        <Suspense fallback={null}>
          <EarthSky />
          <SolarSky observer="luna" showSun showMilkyWay />
        </Suspense>
        <Deferred frames={1}>
          <LunaFarTerrain />
        </Deferred>
      </group>

      {/* 事件演出（天空/粒子；地面抖动由 QuakeGroup 承担；§201 交会段隐藏）延后两帧 */}
      <group ref={fxCloak} name="luna-fx-cloak">
        <Deferred frames={2}>
          <Suspense fallback={null}>
            <EventFX />
          </Suspense>
        </Deferred>
      </group>

      {/* 月震时轻微抖动世界组：相机与 OrbitControls 保持不动 */}
      <group ref={surfaceCloak} name="luna-surface-cloak">
      <QuakeGroup>
        {/* 首帧主体：地形 mesh（首帧可见画面的根基，不被任何 GLB 挂起拖住） */}
        <LunaTerrain
          onGroundMove={() => {}}
          onGroundClick={() => {
            if (!isSceneClickAllowed()) return
            select(null)
          }}
        />

        {/* B-plan test site: one Rust/WASM SDF chunk south of the landing pad.
            It proves lateral tunnels/overhangs before the streaming chunk system
            replaces the near-field heightfield. */}
        <DestructibleChunk />

        {/* 第一批延后（1 帧）：近景碎屑 / 降落场铺装 / 土坡 */}
        <Deferred frames={1}>
          {/* §182 M3 月壤近景碎屑（InstancedMesh 单 draw call，纯装饰） */}
          <RegolithDebris />

          {/* §288 M3 月壤三级细节：行走靴印（单 InstancedMesh，贴坡面、避铺装） */}
          <Footprints />

          {/* 核心区重工业降落场铺装：程序化 1024² PBR（压痕/防滑网格/黄黑警示环带），
              纯视觉叠加层，raycast 关闭、不改 heightAt，边缘 alpha 渐隐过渡到外围场坪 */}
          <LunaLandingPad />

          {/* 场坪收边：一圈推土机推出来的土坡（内 r27.5 / 脊 r30.2 / 外 r35），
              内趾压进地面 5cm、脊高 0.5m、6 处推刀缺口。纯视觉层，raycast 关闭，
              顶点 y 仍以 heightAt 为基准 —— 贴地红线不动。+1 draw call */}
          <PadBerm />

          {/* 尺度锚点原本是场坪外 3 名站桩宇航员；用户要求月面不留静态生物，
              改由 SHOW_STATIC_CREW 开关控制（默认关）。组件保留，便于随时恢复。 */}
          {SHOW_STATIC_CREW && (
            <Suspense fallback={null}>
              <LunaScaleAnchors />
            </Suspense>
          )}
        </Deferred>

        {/* 第二批延后（2 帧）：散布 / 标记 / 基地 GLB / 车辆 / 建造 ghost。
            每个重件各自独立 Suspense 边界：一个 GLB 挂起不拖住其余程序化主体。 */}
        <Deferred frames={2}>
          {/* G3/P0-1：基于坡度 + 最小距离的三角面采样碎石散布（3 个 InstancedMesh，3 draw call） */}
          <Suspense fallback={null}>
            <LunaScatter />
          </Suspense>

          <Suspense fallback={null}>
            <FacilityMarkers />
          </Suspense>
          {/* CH.1 新手引导信标：战役模式当前任务推荐建筑的建议放置区上空全息光柱
              （氛围件序列挂载；纯装饰 raycast 全关，已建成自动淡出） */}
          <Suspense fallback={null}>
            <MissionGuideMarker />
          </Suspense>
          {/* P1-12 进局空窗：基地群内若干 ModelWrapper GLB（my-scifi / G9/G10 件）没有各自
              的 Suspense 边界，冷加载挂起会冒泡到 App 级兜底。组合层独立边界：基地 GLB
              settle 期间回退 null，地形/铺装/土坡/散布与火箭骨架先出首屏。
              （边界只挂在 LunaScene 组合层，未改 LunaBaseExternal 内部结构。） */}
          <Suspense fallback={null}>
            <LunaBaseExternal />
          </Suspense>
          <Suspense fallback={null}>
            {/* AZ 一环：环道（路面 + 路缘亮线 + 中央虚线；南侧绕开 SDF 作业坑） */}
            <LunaRingRoad />
            {/* 车队沿两条车道（r 38.5 / 41.5）按弧长匀速巡航：内外车道各 2 辆、对向错开相位（§BX 实例化） */}
            <TransportFleet vehicles={RING_FLEET} />
          </Suspense>
          <BuildGrid />
          <FpsBuildGhost />
        </Deferred>
      </QuakeGroup>
      </group>
      {/* 月面发射区：实体登月火箭（E 登舰 → ROCKET_BOARDING → 点火升空）——
          在 cloak 之外：DOCKING 演出相机要看飞船与站体贴合。骨架延后两帧挂载。 */}
      <Deferred frames={2}>
        <Suspense fallback={null}>
          <LunarRocket />
        </Suspense>
        <Suspense fallback={null}>
          <MeteorTargetFX />
        </Suspense>
      </Deferred>
      <PlayerController
        spawn={[LUNA_PLAYER_SPAWN[0], LUNA_PLAYER_SPAWN[1], LUNA_PLAYER_SPAWN[2]]}
        initialYaw={-0.3}
        buildArea="luna"
        interact={{
          route: 'luna-station',
          position: LUNA_ROCKET_BOARD,
          range: 3.2,
          label: '登舰 · 前往领航员号空间站',
        }}
      />
      {/*
        M2：WALK 下由 FirstPersonController 接管 WASD / 贴地 / 碰撞。
        walkOnly 保证 ORBIT 时本实例完全惰性，主架构线的 PlayerController 相机所有权不变；
        组件内 import（scene-luna chunk），不碰 App.tsx 顶层、不引入 useGLTF.preload。
      */}
      <FirstPersonController area="luna" walkOnly />
      {/* B-plan input: F digs the SDF test chunk at the center crosshair. */}
      <DigTool />
      {/* Pooled excavation dust (single Points draw call). */}
      <DigDust />
      {/* 相机震动必须在 PlayerController 之后执行 */}
      <CrisisCameraShake />
      {/* §CH 抵达就绪探针（见上）：返航白幕门控 + 月面程序保活登记，不参与渲染 */}
      <LunaReadyProbe rootRef={lunaRoot} />
      </group>
    </>
  )
}

/**
 * §BR：月面树无 props，App / SceneCanvas 因 gameState 等状态重渲染时 memo 直接 bail out；
 * 树内部自己订阅 store 的叶子组件（BuildGrid / SunRig / QuakeGroup / LunarRocket 等）仍各自响应。
 */
export default memo(LunaScene)
