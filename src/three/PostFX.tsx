import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import * as THREE from 'three'
import { useFrame, useThree } from '@react-three/fiber'
import {
  EffectComposer, Bloom, HueSaturation, Vignette, Scanline, Noise, ToneMapping, ChromaticAberration, N8AO, BrightnessContrast, DepthOfField, SMAA,
} from '@react-three/postprocessing'
import { ToneMappingMode, type BloomEffect, type DepthOfFieldEffect } from 'postprocessing'
import type { FxQuality } from '../game/types'
import { useGame } from '../store/useStore'
import { earthLights } from './earth/earthLights'
import { SUN_POSITION } from './earth/EarthSun'
import { FilmGradeEffect } from './effects/FilmGradeEffect'
import { FlightHazeEffect } from './effects/FlightHazeEffect'
import { rocketLiftAt } from './lunarLaunch'
import { flightHazeAt } from './rocket/flightHaze'
import { BOARD_DURATION } from './rocketTimeline'
import { dofBokehScale, dofFocusRange } from './gallery-lights'
import { galleryDofBridge, getGalleryDofEnabled, subscribeGalleryDof } from './gallery-dof'
import { publishAutoQualityLevel } from './autoQualityBus'

/**
 * 电影级后期特效（阶段⑩ · 用户指定「重工业氛围感」方向）
 * ----------------------------------------------------------------
 * 游戏视图：Bloom（发光件辉光）→ GodRays（太阳体积光，穿地球轮廓的丁达尔效应）
 *   → HueSaturation（冷色调压饱和）→ Vignette / Scanline / Noise → ACES 色调映射
 * 展示间视图（2026-10-25 用户终极建议：展示间也开后效掩盖白模感）：
 *   Bloom（警示灯/等离子辉光）+ 轻度色差 + Vignette + ACES，无扫描线（非全息风）
 * 性能：FPS 滑窗监测，持续 <45 时 Bloom 强度减半（>55 恢复，滞回防抖动）。
 */

/** FPS 滑窗探针：每 90 帧上报一次平均帧率（A2 自动档 + 低性能降级共用采样） */
function FpsProbe({ onSample }: { onSample: (fps: number) => void }) {
  const acc = useRef({ frames: 0, dt: 0 })
  useFrame((_, delta) => {
    const a = acc.current
    a.frames += 1
    a.dt += delta
    if (a.frames < 90) return
    const fps = a.frames / a.dt
    a.frames = 0
    a.dt = 0
    onSample(fps)
  })
  return null
}

/**
 * 阶段 AP：展示馆景深虚化（DoF）—— 仅在 galleryDof > 0 时由展示馆 EffectComposer 挂载（默认关闭时渲染管线与阶段 AO 一致）。
 * 焦平面 = 选中展品中心（GalleryDofDriver 每帧写入 galleryDofBridge.focusDistance）；强度 → bokehScale / focusRange 用纯函数换算。
 * 通过 ref 命令式阻尼写 DepthOfFieldEffect（bokehScale / cocMaterial.focusDistance / focusRange），不重建 pass、不触发重渲染。
 */
function GalleryDepthOfField() {
  const ref = useRef<DepthOfFieldEffect>(null)
  const bokehCur = useRef(-1)
  const rangeCur = useRef(-1)
  // 验收 / 排障探针（仅 DEV）：读当前景深效果的实际 bokehScale 与 CoC 焦距 / 景深范围
  useEffect(
    () => () => {
      if (import.meta.env.DEV) delete (window as unknown as { __galleryDofFx?: unknown }).__galleryDofFx
    },
    [],
  )
  useFrame((_, delta) => {
    const fx = ref.current
    if (!fx) return
    const dt = Math.min(delta, 0.25)
    const b = galleryDofBridge
    const targetBokeh = dofBokehScale(b.dof)
    const targetRange = dofFocusRange(b.dof)
    if (bokehCur.current < 0 || rangeCur.current < 0) {
      // 首帧直接落位：深链 ?dof=0.6 首帧即有效果，不从 0 渐变
      bokehCur.current = targetBokeh
      rangeCur.current = targetRange
    } else {
      bokehCur.current = THREE.MathUtils.damp(bokehCur.current, targetBokeh, 6, dt)
      rangeCur.current = THREE.MathUtils.damp(rangeCur.current, targetRange, 6, dt)
    }
    fx.bokehScale = bokehCur.current
    const coc = fx.cocMaterial
    coc.focusDistance = b.focusDistance
    coc.focusRange = rangeCur.current
    if (import.meta.env.DEV) {
      ;(window as unknown as { __galleryDofFx?: { bokehScale: number; focusDistance: number; focusRange: number } }).__galleryDofFx = {
        bokehScale: Number(fx.bokehScale.toFixed(3)),
        focusDistance: Number(coc.focusDistance.toFixed(3)),
        focusRange: Number(coc.focusRange.toFixed(3)),
      }
    }
  })
  return <DepthOfField ref={ref} focusDistance={10} focusRange={3} bokehScale={0} resolutionScale={0.5} />
}

/** 太阳圆盘（体积光源）：远处亮盘，GodRays 从它发出 */
const SUN_DISC_COLOR = new THREE.Color(3.2, 2.9, 2.2)
function SunDisc({ onMesh, position }: { onMesh: (m: THREE.Mesh) => void; position: [number, number, number] }) {
  const ref = useRef<THREE.Mesh>(null)
  const cb = (m: THREE.Mesh | null) => {
    ref.current = m
    if (m) onMesh(m)
  }
  return (
    <mesh ref={cb} position={position} name="sunDisc" frustumCulled={false}>
      <sphereGeometry args={[3.4, 24, 16]} />
      <meshBasicMaterial color={SUN_DISC_COLOR} toneMapped={false} fog={false} />
    </mesh>
  )
}

export default function PostFX() {
  const view = useGame((s) => s.view)
  const planet = useGame((s) => s.planet)
  const gameState = useGame((s) => s.gameState)
  /** 阶段 AP：展示馆景深开关（galleryDof > 0）——由 ModelGallery 的 driver 经 galleryDofBridge 通知 */
  const dofOn = useSyncExternalStore(subscribeGalleryDof, getGalleryDofEnabled, getGalleryDofEnabled)
  /**
   * 升空段「减法」闸门（§254）：离塔之后画面全是速度与尾焰，AO/色差/扫描线/噪点
   * 这些静态氛围 pass 一律让位；BOARDING 留在台上仍要 AO，不并入。
   */
  const flightCloak =
    gameState === 'ROCKET_FLIGHT' ||
    gameState === 'ROCKET_COCKPIT' ||
    gameState === 'ROCKET_APPROACH' ||
    gameState === 'ROCKET_DOCKING' ||
    gameState === 'SCENE_TRANSITION'
  const { gl } = useThree()
  /** §259：最近一次相机模式切换时刻，用于屏蔽过渡后的滑窗低谷（见 onFpsSample） */
  const cameraMode = useGame((s) => s.cameraMode)
  const modeAtRef = useRef(performance.now())
  useEffect(() => { modeAtRef.current = performance.now() }, [cameraMode])
  /**
   * 视图切换时 Canvas 上下文可能短暂处于 lost/未就绪状态；此时 new EffectComposer
   * 会在 renderer.getContext().getContextAttributes() 上读到 null（alpha 异常）。
   * 等到上下文真正可用再挂后期，宁可少一帧后效也不让整页报错。
   */
  const [composerReady, setComposerReady] = useState(false)
  useEffect(() => {
    setComposerReady(false)
    let alive = true
    let timer = 0
    const check = () => {
      if (!alive) return
      const ctx = gl.getContext()
      if (!ctx.isContextLost() && ctx.getContextAttributes()) setComposerReady(true)
      else timer = window.setTimeout(check, 120)
    }
    timer = window.setTimeout(check, 80)
    return () => {
      alive = false
      window.clearTimeout(timer)
    }
  }, [view, planet, gl])
  const [sunMesh, setSunMesh] = useState<THREE.Mesh | null>(null)
  const [lowPerf, setLowPerf] = useState(false)
  // A2 自动档：fxQuality='auto' 时按帧率滑窗在高/中/低间步进（40 降 / 55 升，一次一档）
  const [autoLevel, setAutoLevel] = useState<'high' | 'medium' | 'low'>('high')
  // T2-19/A2 设置菜单画质档：low 强制降级口径，medium 折中（与滑窗自动降级同管线）
  const fxRaw = useGame((st) => (st as unknown as { fxQuality?: FxQuality }).fxQuality ?? 'high')
  const fxQuality: 'high' | 'medium' | 'low' = fxRaw === 'auto' ? autoLevel : fxRaw
  // 阶段 CT：把自动档内部 autoLevel 发布给外部渲染分辨率（SceneCanvas DPR）联动，不改动任何后效 pass
  useEffect(() => {
    publishAutoQualityLevel(autoLevel)
  }, [autoLevel])
  // §254：升空段不等 FpsProbe（90 帧才采样一次，8fps 下要 11s 才降级，全程才 10.5s），
  // 直接按 gameState 让氛围 pass 让位，确定性生效。
  const lowPerfEff = lowPerf || fxQuality === 'low' || flightCloak
  // §CE 画面质量：月面 / 地球轨道 / 极地三条 composer 走 multisampling={0}（绕过默认帧缓冲的 MSAA，
  // 管线里没有任何抗锯齿 → 天线细杆、地平线、地球轮廓、塔架斜边全是阶梯）。这里补 SMAA 形态学边缘抗锯齿。
  // 与「纯氛围 pass」不同，AA 是基础画质：过场（flightCloak）期间仍保留，只在低画质档或帧率掉档时关闭。
  const smaaOn = !lowPerf && fxQuality !== 'low'
  /** 滑窗帧率采样 → 低性能布尔（非自动档氛围 pass 让位）+ 自动档步进 */
  const onFpsSample = useCallback((fps: number) => {
    /**
     * §259：镜头过渡（按 V 进第一人称）本身会因为首帧编译掉到个位数，
     * 滑窗把这个瞬时值当成「性能不行」，于是 lowPerf 翻转 → EffectComposer
     * 重建整条 pass（N8AO/CA/Scanline/Noise 增删）→ 再编一批后处理 shader，
     * 实测 TRANSITION 里 1.1–1.2s 的定格正是这条链路。过渡后 2.5s 内同样
     * 不看采样，等窗口里那一两帧低谷自然滑出去。
     */
    const st = useGame.getState()
    if (st.cameraMode === 'TRANSITION') return
    if (performance.now() - modeAtRef.current < 2500) return
    setLowPerf((prev) => (!prev && fps < 45 ? true : prev && fps > 55 ? false : prev))
    setAutoLevel((prev) => {
      if (fps < 40 && prev !== 'low') return prev === 'high' ? 'medium' : 'low'
      if (fps > 55 && prev !== 'high') return prev === 'low' ? 'medium' : 'high'
      return prev
    })
  }, [])
  const caOffset = useMemo(() => new THREE.Vector2(0.00042, 0.00055), [])
  /** 统一电影调色（冷青暗部 + 暖白高光）：月面/港区/空间站/极地/地球轨道共用同一 Effect 实例 */
  const filmGrade = useMemo(() => new FilmGradeEffect(), [])
  useEffect(() => () => filmGrade.dispose(), [filmGrade])
  /**
   * §BQ 升空远景渐隐（WebGL 版）：取代 LaunchHaze.tsx 旧 DOM `backdrop-filter` 动态模糊。
   * BQ 对照实验证明动态改 backdrop-filter 半径会让合成器 GPU 进程停顿 110–125ms
   * （两处 FLIGHT 长帧）；这里合进现有 EffectPass，uniform 由下方 useFrame 命令式写。
   */
  const flightHaze = useMemo(() => new FlightHazeEffect(), [])
  useEffect(() => () => flightHaze.dispose(), [flightHaze])
  /** 登舰/升空/换景：提高泛光，把视线压到火箭与尾焰上 */
  const inFlight =
    gameState === 'ROCKET_BOARDING' ||
    gameState === 'ROCKET_FLIGHT' ||
    gameState === 'ROCKET_COCKPIT' ||
    gameState === 'ROCKET_APPROACH' ||
    gameState === 'ROCKET_DOCKING' ||
    gameState === 'SCENE_TRANSITION'

  /**
   * 泛光强度用命令式阻尼，而不是改 <Bloom> 的 props。
   * 改 props 会让 EffectComposer 重建整条 pass，重建帧会输出一张空白缓冲
   * （实测过场开始瞬间整屏刷白）；改 effect.intensity 则完全不动管线。
   */
  const bloomRef = useRef<BloomEffect>(null)
  const flightRef = useRef(inFlight)
  flightRef.current = inFlight
  const lowPerfRef = useRef(lowPerf)
  lowPerfRef.current = lowPerf
  const fxQualityRef = useRef(fxQuality)
  fxQualityRef.current = fxQuality

  useFrame((_, delta) => {
    // §BQ 升空远景渐隐：只在月面 BOARDING / FLIGHT 生效，按 lift 连续给模糊半径
    // （旧 CSS：blur = min(5.5, max(0,(lift-6)/60)*5.5)）；离开过场 uAmount=0 原样透传。
    const stHaze = useGame.getState()
    const hazeActive =
      stHaze.view === 'game' &&
      stHaze.planet === 'luna' &&
      (stHaze.gameState === 'ROCKET_BOARDING' || stHaze.gameState === 'ROCKET_FLIGHT') &&
      !!stHaze.rocketStartedAt
    const uHazeAmount = flightHaze.uniforms.get('uAmount') as THREE.Uniform
    const uHazeBlur = flightHaze.uniforms.get('uBlur') as THREE.Uniform
    const uHazeVeil = flightHaze.uniforms.get('uVeil') as THREE.Uniform
    const uHazeRes = flightHaze.uniforms.get('uResolution') as THREE.Uniform
    uHazeAmount.value = hazeActive ? 1 : 0
    if (hazeActive) {
      const ftHaze = Math.max(0, (performance.now() - (stHaze.rocketStartedAt as number)) / 1000 - BOARD_DURATION)
      const hp = flightHazeAt(rocketLiftAt(ftHaze))
      uHazeBlur.value = hp.blur
      uHazeVeil.value = hp.veil
      gl.getDrawingBufferSize((uHazeRes.value as THREE.Vector2))
    } else {
      uHazeBlur.value = 0
      uHazeVeil.value = 0
    }
    const bloom = bloomRef.current
    if (!bloom) return
    // low/自动降到底：Bloom 减半；medium：轻度压（1.05）；high：全效（飞行时抬高到 1.65）
    const q = fxQualityRef.current
    // §223 站内基准 0.9（明亮通透，灯带只微微泛光）；其余视图沿用原档位
    const station = useGame.getState().view === 'station'
    const portView = useGame.getState().view === 'port'
    const st = useGame.getState()
    const walkLuna = st.cameraMode === 'WALK' && st.planet === 'luna'
    const base = station
      ? q === 'low' ? 0.5 : q === 'medium' ? 0.7 : 0.8
      : portView
        ? q === 'low' ? 0.42 : q === 'medium' ? 0.55 : 0.7
        : walkLuna
          ? q === 'low' ? 0.5 : q === 'medium' ? 0.72 : 0.9
          : q === 'low' ? 0.62 : q === 'medium' ? 1.05 : flightRef.current ? 1.65 : 1.35
    // 万机点火 / 启航的屏幕级闪光：快速起、快速落，叠加在常规 Bloom 上
    const flash = earthLights.flash
    const target = base + flash * 1.75
    const lambda = flash > 0.04 ? 16 : 3.5
    bloom.intensity = THREE.MathUtils.damp(bloom.intensity, target, lambda, Math.min(delta, 0.05))
    // 验收/排障探针：出图脚本要能单独关泛光定位"整屏发白"是泛光还是场景本体
    if (import.meta.env.DEV) (window as unknown as { __bloom?: unknown }).__bloom = bloom
  })

  // 太阳方位与 EarthSun 共用同一常量：港区第一人称能看到右上方的日面与光晕，
  // 不再像旧版 [30,20,-20]×300 那样落在 70° 视口的右上方画外。
  const sunPos = SUN_POSITION
  // 体积光源球放在日面 sprite 后方 6m：避免球体深度把更亮的 sprite 核心遮掉，
  // 同时保留 GodRays 需要的实体网格。
  const sunDiscPos = useMemo<[number, number, number]>(
    () => [sunPos[0], sunPos[1], sunPos[2] - 6],
    [sunPos],
  )

  if (!composerReady) return null

  if (view === 'showroom' || view === 'nasa') {
    // 展示间：N8AO 深邃阴影 + 强 Bloom（等离子亮瞎眼）+ 高对比 + 暗角（2026-10-29 终极氛围指令）
    return (
      <EffectComposer multisampling={4}>
        <N8AO halfRes aoRadius={3.0} intensity={2.0} distanceFalloff={0.7} />
        {!lowPerfEff && (
          <DepthOfField focusDistance={5.65} focusRange={2.25} bokehScale={2.4} />
        )}
        <Bloom luminanceThreshold={0.82} luminanceSmoothing={0.3} intensity={1.05} mipmapBlur radius={0.78} />
        <BrightnessContrast brightness={-0.015} contrast={0.14} />
        <ChromaticAberration offset={caOffset} radialModulation modulationOffset={0.42} />
        <Vignette eskil={false} offset={0.24} darkness={0.34} />
        <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
      </EffectComposer>
    )
  }

  if (view === 'gallery') {
    // 建模展示馆：环形展台 + 体积光锥 + 自发光灯芯。N8AO 压出展台落地阴影，
    // Bloom 抓光锥/灯芯/发光环；相机比建筑展示间远（~13.5m），默认不挂景深；
    // 阶段 AP：用户开启「◐ 景深虚化」（dof > 0）时才挂 DepthOfField（焦平面 = 选中展品中心，强度换算见 gallery-lights）。
    return (
      <EffectComposer multisampling={4}>
        {!lowPerfEff && <N8AO halfRes aoRadius={1.8} intensity={2.0} distanceFalloff={0.85} />}
        {dofOn && <GalleryDepthOfField />}
        <Bloom luminanceThreshold={0.86} luminanceSmoothing={0.28} intensity={1.0} mipmapBlur radius={0.76} />
        <BrightnessContrast brightness={-0.012} contrast={0.15} />
        {!lowPerfEff && <ChromaticAberration offset={caOffset} radialModulation modulationOffset={0.42} />}
        <Vignette eskil={false} offset={0.22} darkness={0.34} />
        <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
      </EffectComposer>
    )
  }

  if (view === 'station') {
    // 站内（§270 电影化）：冷白结构光 + 暖色工作灯 + 深黑位。Bloom 阈值下探到 0.78
    // 让舱段屏/灯带/全息形成光晕；对比 0.2、暗角 0.36 把白甲压出层次；轻色差 + 细颗粒
    // 只加在 3D 画面上（HUD 是 DOM 层）。低画质档跳过 AO/色差/颗粒，保帧率。
    return (
      <EffectComposer multisampling={4}>
        {/* 阶段 P：站内 N8AO 半径 2.05 → 1.3、强度 2.45 → 1.8。旧参数下 0.26 m 高的货箱
            正面底部被接触 AO 压出一块噪点状纯黑带（医疗舱橙箱实拍），半径降到 1.3 后仍保留
            家具/柱脚的落地暗过渡，但不会把箱体正面吃掉。 */}
        {!lowPerfEff && <N8AO halfRes aoRadius={1.3} intensity={1.8} distanceFalloff={1} aoSamples={16} denoiseSamples={8} />}
        {/* §270 电影化：Bloom 阈值下探到 0.78，让舱段屏/灯带/全息形成明确光晕；
            对比 0.2、暗角 0.36 把白甲压出层次；轻色差 + 细颗粒只加在 3D 画面上，
            HUD 是 DOM 层不受影响 */}
        <Bloom
          ref={bloomRef}
          luminanceThreshold={0.78}
          luminanceSmoothing={0.28}
          intensity={1.05}
          mipmapBlur
          radius={0.8}
        />
        <HueSaturation hue={-0.006} saturation={0.03} />
        <BrightnessContrast brightness={-0.018} contrast={0.2} />
        <Vignette eskil={false} offset={0.22} darkness={0.36} />
        {!lowPerfEff && <ChromaticAberration offset={caOffset} radialModulation modulationOffset={0.42} />}
        {!lowPerfEff && <Noise opacity={0.018} premultiply />}
        <primitive object={filmGrade} />
        <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
      </EffectComposer>
    )
  }

  if (view === 'polar') {
    // 极地前哨：冷蓝雪原 + 蓝/橙双色自发光。Bloom 只抓能量束/灯带/月面，
    // 不叠扫描线（避免把全景天穹的星点变成 CR T 噪声）。
    return (
      <EffectComposer multisampling={0} autoClear={false}>
        {/* §248 全场景画质基线：极地补接触阴影。雪原上的塔架/舱体原来像「贴在雪面上」，
            AO 让底座与雪面之间有一圈暗过渡，立体感立刻出来。低画质档跳过。 */}
        {!lowPerfEff && <N8AO halfRes aoRadius={1.6} intensity={1.5} distanceFalloff={1} aoSamples={8} denoiseSamples={4} />}
        <Bloom
          ref={bloomRef}
          luminanceThreshold={0.8}
          luminanceSmoothing={0.2}
          intensity={1.18}
          mipmapBlur
          radius={0.82}
        />
        <HueSaturation hue={0} saturation={-0.04} />
        <BrightnessContrast contrast={0.08} brightness={-0.012} />
        <Vignette eskil={false} offset={0.2} darkness={0.25} />
        {!lowPerfEff && <ChromaticAberration offset={caOffset} radialModulation modulationOffset={0.42} />}
        <primitive object={filmGrade} />
        <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
        {smaaOn && <SMAA />}
      </EffectComposer>
    )
  }

  if (view === 'port') {
    // 阶段 N：港区（第一人称 1:1）此前 PostFX 直接 return null —— 没有任何后期。
    // 补上与其它视图同口径的电影后期：Bloom（街灯/信标/灯带/探照灯的辉光）+ 统一调色 FilmGrade
    // + 暗角 + 轻色差 + ACES；4× 多重采样保持建筑边缘抗锯齿。
    return (
      <>
        <FpsProbe onSample={onFpsSample} />
        <EffectComposer multisampling={4}>
          <Bloom
            ref={bloomRef}
            luminanceThreshold={0.9}
            luminanceSmoothing={0.2}
            intensity={0.6}
            mipmapBlur
            radius={0.75}
          />
          <HueSaturation hue={0} saturation={-0.04} />
          <BrightnessContrast contrast={0.04} brightness={0} />
          <Vignette eskil={false} offset={0.2} darkness={0.24} />
          {!lowPerfEff && <ChromaticAberration offset={caOffset} radialModulation modulationOffset={0.42} />}
          <primitive object={filmGrade} />
          <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
        </EffectComposer>
      </>
    )
  }

  if (view !== 'game') return null

  // §191 M3：月面真空无大气体积光——不渲染地球轨道的暖色太阳盘
  // （旧版 SunDisc 在月面也挂载，Bloom 把暖盘洗成整屏红棕霾）。
  if (planet === 'luna') {
    return (
      <>
        <FpsProbe onSample={onFpsSample} />
        <EffectComposer multisampling={0} autoClear={false}>
          {/* §248 全场景画质基线：月面补接触阴影（半分辨率，8 采样）。
              基地舱体/支架/月面车原来与regolith之间没有暗过渡，读作「贴纸」；
              AO 是最便宜的一档立体感。低画质档与掉帧时自动让位。 */}
          {!lowPerfEff && <N8AO halfRes aoRadius={1.4} intensity={1.6} distanceFalloff={1} aoSamples={8} denoiseSamples={4} />}
          <Bloom
            ref={bloomRef}
            luminanceThreshold={0.92}
            luminanceSmoothing={0.16}
            intensity={1.4}
            mipmapBlur
            radius={0.88}
          />
          <HueSaturation hue={0.0} saturation={-0.08} />
          <BrightnessContrast contrast={0.055} brightness={-0.012} />
          {!lowPerfEff && <ChromaticAberration offset={caOffset} radialModulation modulationOffset={0.42} />}
          <Vignette eskil={false} offset={0.18} darkness={0.22} />
          {!lowPerfEff && <Scanline density={1.1} opacity={0.02} />}
          {!lowPerfEff && <Noise opacity={0.016} premultiply />}
          <primitive object={flightHaze} />
          <primitive object={filmGrade} />
          <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
          {smaaOn && <SMAA />}
        </EffectComposer>
      </>
    )
  }

  return (
    <>
      <SunDisc onMesh={setSunMesh} position={sunDiscPos} />
      <FpsProbe onSample={onFpsSample} />
      {sunMesh && (
        <EffectComposer multisampling={0} autoClear={false}>
          {/* §248 全场景画质基线：地球港区同样补接触阴影（与月面同档，半分辨率） */}
          {!lowPerfEff && <N8AO halfRes aoRadius={1.4} intensity={1.6} distanceFalloff={1} aoSamples={8} denoiseSamples={4} />}
          <Bloom
            ref={bloomRef}
            // 0.86 时月面基地的浅色构件（着陆器旁那块亮面）也整体过阈，
            // 被 Bloom 洗成一块没有细节的白斑。抬到 0.94 后只有尾焰/太阳/自发光过阈。
            luminanceThreshold={0.92}
            luminanceSmoothing={0.16}
            intensity={1.4}
            mipmapBlur
            radius={0.88}
          />
          {/* §202b GodRays 暂时禁用：桌面 WebView2 下 earth 场景 GodRays pass 输出黑帧
              （月面无 GodRays 正常 / earth 有 GodRays 全黑，CDP 实机定位）——
              太阳亮盘（SunDisc）本体仍在场景，恢复前体积光缺失 */}
          {/* §186 分场景色彩分级：月面冷硬已在上方 luna 早退分支内实现；此处是地球夜景轻提对比 */}
          <HueSaturation hue={0.0} saturation={-0.02} />
          <BrightnessContrast contrast={0.03} brightness={-0.004} />
          {/* 低性能门控：色差/扫描线/噪点三个纯氛围 pass 在 <45fps 时整体让位（T2-15 入场优化） */}
          {!lowPerfEff && <ChromaticAberration offset={caOffset} radialModulation modulationOffset={0.42} />}
          <Vignette eskil={false} offset={0.18} darkness={0.22} />
          {!lowPerfEff && <Scanline density={1.1} opacity={0.04} />}
          {!lowPerfEff && <Noise opacity={0.03} premultiply />}
          <primitive object={filmGrade} />
          <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
          {smaaOn && <SMAA />}
        </EffectComposer>
      )}
    </>
  )
}
