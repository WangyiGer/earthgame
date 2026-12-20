import { useEffect, useRef } from 'react'
import { useThree } from '@react-three/fiber'
import type { WebGLRenderer } from 'three'
import { useGame } from '../store/useStore'
import { warmPrograms } from './warmPrograms'
import { hoistLunaCloakLights } from './lunaLightKeep'

/**
 * §255 发射链路预热（第二版）：对**真实场景**做 compileAsync。
 * ------------------------------------------------------------
 * 旧版把场景里的材质塞进一个空 Scene 里编译 —— 空场景没有太阳/半球/点光，
 * 编译出来的是「零灯」变体，和实机渲染的 program cacheKey 根本对不上，
 * 等于白跑（实测点火段仍要为首见材质付 5.7s）。这一版直接用真 scene：
 * 灯光、雾、裁剪参数都是实机那一套，程序缓存命中后首帧不再等编译。
 *
 * 为什么旧版「登舰瞬间补跑」会炸：它编译的是整棵场景 + 已经贴满贴图的基地群，
 * 又没有提前量，compiled 结果全卡在相机切换那一帧。这一版只在登舰后 120ms
 * 补一次（此时货舱刚挂载、相机还在过渡），并且只做程序编译，不碰贴图。
 * 预热时间点：
 *   1) 挂载后 3.5s / 9s（idle，覆盖常规基地件与晚到的 GLB）；
 *   2) 登舰后 120ms（He3 货舱材质这一刻才创建）。
 *
 * 只编程序、不传贴图：整场 initTexture 实测 8s（CameraModeController 的
 * __cameraWarmup 记录），放在 idle 会把走路冻住。贴图另走分段预热。
 */
export default function LaunchPrewarm({ delayFirstMs = 600, delaySecondMs = 2400 }: { delayFirstMs?: number; delaySecondMs?: number }) {
  const gl = useThree((s) => s.gl) as WebGLRenderer
  const camera = useThree((s) => s.camera)
  const scene = useThree((s) => s.scene)
  const gameState = useGame((s) => s.gameState)
  const view = useGame((s) => s.view)
  const planet = useGame((s) => s.planet)
  const cameraMode = useGame((s) => s.cameraMode)
  /** 登舰只补一次：He3 货舱的材质在按下 E 的那一刻才创建 */
  const boardingWarmed = useRef(false)
  /** §BB 月面行走期预热：每次进入「luna + WALK」武装一次 */
  const lunaArmed = useRef(false)

  /**
   * §259：`bootWarm` 由这里驱动 —— 这是全项目**真正在跑**的整场预热
   * （CameraModeController 里那套在资产 Suspense 下拿不到调度权，实测
   * bootWarm 一直靠兜底放行）。第一遍编完就置 ready，让 `V` 不必等第二遍。
   */
  useEffect(() => {
    let cancelled = false
    const runPrewarm = async () => {
      if (cancelled) return
      await warmPrograms(gl, scene, camera)
    }
    useGame.getState().setBootWarm('running')
    const t1 = window.setTimeout(() => void runPrewarm(), delayFirstMs)
    const t2 = window.setTimeout(() => void runPrewarm(), delaySecondMs)
    return () => {
      cancelled = true
      window.clearTimeout(t1)
      window.clearTimeout(t2)
    }
  }, [gl, camera, scene, delayFirstMs, delaySecondMs])

  /**
   * §259：真正卡顿的来源是「进局后 1–2 秒内还在挂载」的天空球 / LOD 代理 /
   * Points —— 它们没赶上挂载期的预热，玩家按 V 时才现编（实测 6 个 program、
   * 单帧 ~0.95s）。所以 `bootWarm` 以 **FPS_ACTIVE** 为起点重新计时：
   *   · 300ms 第一遍（主体）；
   *   · 1.6s 第二遍（补齐晚挂的），编完才 ready —— V 在这之前只排队不执行；
   *   · 4s 再补一遍（不参与 ready 判定）。
   */
  const bootSeqStarted = useRef(false)
  useEffect(() => {
    if (gameState !== 'FPS_ACTIVE' || bootSeqStarted.current) return
    bootSeqStarted.current = true

    const pass = async (mark: boolean) => {
      if (useGame.getState().view !== 'game') return
      try {
        await warmPrograms(gl, scene, camera)
      } catch {
        return
      }
      // 产品侧预热的对外证据（e2e-m1 用它区分「真预热」和「测试侧暖机」）
      let meshes = 0
      scene.traverse((o) => { if ((o as { material?: unknown }).material) meshes++ })
      const w = ((window as unknown as Record<string, unknown>).__cameraWarmup ?? { done: false, passes: 0 }) as Record<string, unknown>
      w.passes = ((w.passes as number) ?? 0) + 1
      w.meshes = meshes
      w.programs = gl.info.programs?.length ?? 0
      if (mark) {
        w.done = true
        useGame.getState().setBootWarm('ready')
      }
      ;(window as unknown as Record<string, unknown>).__cameraWarmup = w
    }

    /**
     * §259 教训：这里的 effect 在资产 Suspense 下会被清理 —— 带 cleanup 的
     * 计时器会被清掉，预热从此再也不跑（CameraModeController 旧实现就这么空转）。
     * 所以**故意不给这批一次性计时器挂 cleanup**，用 view 守卫 + try/catch 兜住
     * 卸载后的空跑；组件整个生命周期只排这一次。
     */
    // §259：DEV 只跑一遍、且立刻跑 —— dev 的整场 compile 要 10s 级，排在中途
    // 会把玩家交互和 e2e 的超时窗口吃满；生产包才需要 0.5/1.6/4.2s 三段 + 补编。
    const dev = import.meta.env.DEV
    window.setTimeout(() => void pass(dev), dev ? 0 : 500)
    if (!dev) {
      window.setTimeout(() => void pass(true), 1600)
      window.setTimeout(() => void pass(false), 4200)
    }

    // 之后按需补编：three 会回收「一时没人用」的 program（实测开局 294 个、
    // 停两分钟掉到 235），等玩家再按 V 时又要现编 6 个 / ~1.1s。每 2s 看一眼
    // program 总数，变了才补一遍（命中缓存时只是遍历 1300 个对象），最多 80 次。
    let lastCount = -1
    let repairs = 0
    const iv = window.setInterval(() => {
      if (dev) return
      if (repairs >= 80) {
        window.clearInterval(iv)
        return
      }
      // 只在俯瞰态补编：过渡/WALK 里插一脚会把成本压到玩家正在看的帧上
      if (useGame.getState().cameraMode !== 'ORBIT') return
      if (useGame.getState().view !== 'game') return
      const n = gl.info.programs?.length ?? 0
      if (n === lastCount) return
      lastCount = n
      repairs++
      void pass(false)
    }, 2000)
  }, [gameState, gl, scene, camera])

  /**
   * §BB 月面行走期预热 —— 坐火箭过场不再现编 shader 的关键一步。
   * ------------------------------------------------------------
   * BB 实测根因（keySnaps + programs 逐帧追踪）：
   *   · warmPrograms 以前在 renderTarget=null 上 compileAsync，编的是「直出画布」
   *     的 srgb + toneMapping 变体；实机渲染走 PostFX 的线性 HalfFloat RT
   *     → cacheKey 对不上，预热白编（登舰那一下白编 85 个 srgb 变体）；
   *   · 飞行段第一帧见到的二级/座舱/交会站体材质，其「线性变体」从未编过，
   *     于是飞行途中逐帧现编：+2 程序 = 1.3s、+21 程序 = 5s 级定格。
   * 现在 warmPrograms 在 16×16 HalfFloat RT 上编（变体与实机一致），
   * 玩家在月面走向发射台的 10s+ 里分三段整场预热：0.8s / 2.4s / 5.2s
   * （第一遍编主体；后两遍基本全命中缓存，只捡 Deferred/Suspense 晚挂的 GLB）。
   * 每遍之前先 hoistLunaCloakLights：把藏在 cloak 组里的灯搬到常驻容器，
   * 保证预热期与实机期的「有效灯数」完全一致（灯数变了 cacheKey 也就变了）。
   */
  useEffect(() => {
    if (view !== 'game' || planet !== 'luna' || cameraMode !== 'WALK') {
      lunaArmed.current = false
      return
    }
    if (lunaArmed.current) return
    lunaArmed.current = true
    const run = () => {
      const st = useGame.getState()
      if (st.view !== 'game' || st.planet !== 'luna') return
      hoistLunaCloakLights(scene)
      void warmPrograms(gl, scene, camera).then(() => hoistLunaCloakLights(scene))
    }
    // 9000 / 13500 两遍是 §BB 追加：LOD 代理材质（lod 网格复用 full 材质、几何
// UV 通道与 full 不同 → 独立 program 变体）在首次「看远」时才会被渲染；
// 走到发射台前多补两遍，把它们在走路期间就编好（命中缓存时只是遍历，无成本）。
    const ids = [800, 2400, 5200, 9000, 13500].map((ms) => window.setTimeout(run, ms))
    return () => {
      for (const id of ids) window.clearTimeout(id)
      lunaArmed.current = false
    }
  }, [view, planet, cameraMode, gl, scene, camera])

  /**
   * 升空段补编：登舰瞬间 rocketCargo 才落库，He3 罐的 5 个材质到这一刻才创建，
   * idle 的两次预热都看不到它们。这里在 boarding 后 120ms（相机还在切、
   * 罐子不可见）对整场补编一次，给点火留 6s 提前量。
   * 点火 / 分离的定格已由「灯数恒定」修掉（尾焰点光不再切 visible）。
   */
  useEffect(() => {
    if (gameState !== 'ROCKET_BOARDING' || boardingWarmed.current) return
    boardingWarmed.current = true
    const id = window.setTimeout(() => {
      hoistLunaCloakLights(scene)
      void warmPrograms(gl, scene, camera)
    }, 120)
    return () => window.clearTimeout(id)
  }, [gameState, gl, scene, camera])

  return null
}

