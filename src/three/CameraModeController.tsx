/**
 * M1 相机模式控制器 + M3 镜头过渡插值（PLAYER_VIEW_SPEC.md §2 / §3 / §8）
 * ================================================================
 * 负责四件事：600ms 过渡计时、进入前 pose 保存/退出后复位、pointer lock 请求与降级、
 * M3 的 TRANSITION 期间机位插值。不实现移动（M2 复用 FirstPersonController），
 * 不替换 playerMode / gameState。
 *
 * 坑位备忘：
 * - useFrame 必须用默认优先级 0，priority>0 会接管渲染循环导致更新被压到极低帧率。
 * - pointer lock 只释放「本组件自己拿到的锁」；玩家本就在第一人称（锁已存在）时
 *   不重复释放，否则 PlayerController 的 onUnlock 会把游戏误踢进 PAUSED。
 * - M3 插值只写 camera.position / camera.quaternion 的**局部值**；月面相机挂在
 *   player Group 下，Orbit 机位与 FPS 入口位姿同属一套局部坐标，直接 lerp/slerp
 *   即可。过渡期 OrbitControls 已 enabled=false、PlayerController 与
 *   FirstPersonController 都 early return，相机所有权唯一，不会被互写覆盖。
 */
import { useEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { MathUtils, Quaternion } from 'three'
import type { Camera } from 'three'
import { CAMERA_TRANSITION_MS, useGame } from '../store/useStore'
import type { CameraPose } from '../store/useStore'
import { easeInOutQuad, getWalkEntry } from './camera/walkTransition'
import WalkInteractProbe from './WalkInteractProbe'

function readPose(camera: Camera): CameraPose {
  const q = camera.quaternion
  return {
    position: [camera.position.x, camera.position.y, camera.position.z],
    quaternion: [q.x, q.y, q.z, q.w],
  }
}

function finitePose(p: CameraPose): boolean {
  return [...p.position, ...p.quaternion].every(Number.isFinite)
}

/** M3 插值探针来源：walk-entry = FirstPersonController 注册 / orbit-snapshot = 进入前 Orbit 机位 */
type InterpSource = 'walk-entry' | 'orbit-snapshot' | 'unavailable'

type InterpProbe = {
  active: boolean
  /** 原始线性进度 0→1 */
  t: number
  /** easeInOutQuad(t) 后的曲线进度，实际写入相机用这个值 */
  eased: number
  from: number[] | null
  to: number[] | null
  source: InterpSource
}

type CameraModeProbe = {
  mode: string
  transitionTo: string | null
  orbitEnabled: boolean
  degraded: boolean
  inputOwner: string
  position: number[]
  quaternion: number[]
  preWalkPose: CameraPose | null
  finite: boolean
  transitionMs: number
  /** setTimeout 回调真实触发时刻（performance.now），用于验证过渡不受 rAF 停摆影响 */
  finishedAt: number | null
  /** 最近一次过渡的插值终值。墙钟驱动 + clamp 到 1 ⇒ 掉帧时收敛仍是 1，
   *  若退回「按帧累加」这里会停在 0.x —— 这是不依赖绝对耗时的确定性判据。 */
  lastInterpT: number | null
  /** 最近一次退出 WALK 时写回相机的姿态，供 e2e 验证复位动作 */
  restoredPose: CameraPose | null
  /** M3：插值状态，e2e 断言「过渡期机位连续变化而非瞬移」 */
  interp: InterpProbe
}

type InterpState = {
  active: boolean
  startedAt: number
  from: CameraPose
  to: CameraPose
  source: InterpSource
  t: number
  eased: number
}

const IDLE_INTERP: InterpProbe = {
  active: false, t: 0, eased: 0, from: null, to: null, source: 'unavailable',
}

export default function CameraModeController() {
  const camera = useThree((s) => s.camera)
  const gl = useThree((s) => s.gl)
  const cameraMode = useGame((s) => s.cameraMode)
  const transitionTo = useGame((s) => s.cameraTransitionTo)

  /** 仅当锁是本组件请求所得，退出时才释放 */
  const acquiredByUs = useRef(false)
  /** 过渡完成时刻 / 最近一次复位姿态：与渲染帧解耦，避免 rAF 停摆干扰断言 */
  const timing = useRef<{
    finishedAt: number | null
    restoredPose: CameraPose | null
    lastInterpT: number | null
  }>({
    finishedAt: null,
    restoredPose: null,
    lastInterpT: null,
  })
  /** M3 插值状态：TRANSITION 开始时锁定 from/to，每帧按 easeInOutQuad 推进 */
  const interp = useRef<InterpState | null>(null)
  const qFrom = useRef(new Quaternion())
  const qTo = useRef(new Quaternion())


  // 600ms 过渡计时：用 setTimeout 而非 rAF 累加 —— 重场景首帧 shader 编译会让
  // rAF 停摆数秒，把 600ms 拖成 5s；定时器与渲染帧率解耦，过渡语义才成立。
  useEffect(() => {
    if (cameraMode !== 'TRANSITION') return
    timing.current.lastInterpT = null
    const id = window.setTimeout(() => {
      timing.current.finishedAt = performance.now()
      useGame.getState().finishCameraTransition()
    }, CAMERA_TRANSITION_MS)
    return () => window.clearTimeout(id)
  }, [cameraMode, transitionTo])

  // M3：进入 TRANSITION 时锁定插值起止位姿。
  // - → WALK：终点取 FirstPersonController 注册的「第一人称入口位姿」
  // - → ORBIT：终点取进入 WALK 前冻结的 Orbit 机位（preWalkPose），退出同样平滑
  // provider 缺失 / 位姿非有限时退化为「不插值」，保持 M1 的状态门语义，不抛错。
  useEffect(() => {
    if (cameraMode !== 'TRANSITION') {
      interp.current = null
      return
    }
    const from = readPose(camera)
    if (!finitePose(from)) {
      interp.current = null
      return
    }
    let to: CameraPose | null = null
    let source: InterpSource = 'unavailable'
    if (transitionTo === 'WALK') {
      const entry = getWalkEntry()
      if (entry && finitePose(entry)) {
        to = entry
        source = 'walk-entry'
      }
    } else if (transitionTo === 'ORBIT') {
      const snap = useGame.getState().preWalkPose
      if (snap && finitePose(snap)) {
        to = snap
        source = 'orbit-snapshot'
      }
    }
    if (!to) {
      interp.current = null
      return
    }
    interp.current = {
      active: true, startedAt: performance.now(), from, to, source, t: 0, eased: 0,
    }
    return () => {
      // 状态门（setTimeout 600ms）与 rAF 插值不是同一时基：切换瞬间最后一帧
      // 可能停在 t<1。收尾时把相机精确对齐到 to，避免交给 FirstPersonController
      // 时出现一次可见跳变。easeInOutQuad 尾部导数趋 0，这一步通常只有厘米级。
      const ip = interp.current
      if (ip && ip.t < 1) {
        camera.position.set(...ip.to.position)
        camera.quaternion.set(...ip.to.quaternion)
      }
      interp.current = null
    }
  }, [cameraMode, transitionTo, camera])

  // DEV 探针 + M3 插值写入（同一个 useFrame，优先级 0；>0 会接管渲染循环）
  useFrame(() => {
    const ip = interp.current
    if (ip && ip.active) {
      const raw = MathUtils.clamp((performance.now() - ip.startedAt) / CAMERA_TRANSITION_MS, 0, 1)
      const e = easeInOutQuad(raw)
      ip.t = raw
      ip.eased = e
      const [fx, fy, fz] = ip.from.position
      const [tx, ty, tz] = ip.to.position
      camera.position.set(
        MathUtils.lerp(fx, tx, e),
        MathUtils.lerp(fy, ty, e),
        MathUtils.lerp(fz, tz, e),
      )
      qFrom.current.set(...ip.from.quaternion)
      qTo.current.set(...ip.to.quaternion)
      qFrom.current.slerp(qTo.current, e)
      camera.quaternion.copy(qFrom.current)
      if (raw >= 1) {
        ip.active = false
        timing.current.lastInterpT = ip.t
      }
    }

    const s = useGame.getState()
    const pose = readPose(camera)

    if (import.meta.env.DEV) {
      ;(window as unknown as { __cameraMode?: CameraModeProbe }).__cameraMode = {
        mode: s.cameraMode,
        transitionTo: s.cameraTransitionTo,
        orbitEnabled: s.orbitControlsEnabled,
        degraded: s.pointerLockDegraded,
        inputOwner: s.inputOwner,
        position: pose.position,
        quaternion: pose.quaternion,
        preWalkPose: s.preWalkPose,
        finite: finitePose(pose),
        transitionMs: CAMERA_TRANSITION_MS,
        finishedAt: timing.current.finishedAt,
        lastInterpT: timing.current.lastInterpT,
        restoredPose: timing.current.restoredPose,
        interp: ip
          ? {
              active: ip.active,
              t: ip.t,
              eased: ip.eased,
              from: ip.from.position,
              to: ip.to.position,
              source: ip.source,
            }
          : IDLE_INTERP,
      }
    }
  })

  // 进入 WALK 前冻结当前姿态，退出 ORBIT 时精确复位（断言 8）
  useEffect(() => {
    if (cameraMode === 'TRANSITION' && transitionTo === 'WALK') {
      const p = readPose(camera)
      timing.current.restoredPose = null
      if (finitePose(p)) useGame.getState().setCameraPoseSnapshot(p)
    }
  }, [cameraMode, transitionTo, camera])

  useEffect(() => {
    if (cameraMode !== 'ORBIT') return
    const p = useGame.getState().preWalkPose
    if (!p || !finitePose(p)) return
    camera.position.set(...p.position)
    camera.quaternion.set(...p.quaternion)
    timing.current.restoredPose = p
    useGame.getState().setCameraPoseSnapshot(null)
  }, [cameraMode, camera])

  // WALK 生效后请求指针锁；失败三条路径（reject / throw / error 事件）一律降级不抛错
  useEffect(() => {
    if (cameraMode !== 'WALK') return
    const canvas = gl.domElement
    const degrade = () => useGame.getState().setPointerLockDegraded(true)
    acquiredByUs.current = document.pointerLockElement !== canvas
    try {
      const r = canvas.requestPointerLock() as unknown
      if (r && typeof (r as Promise<void>).catch === 'function') {
        ;(r as Promise<void>).catch(degrade)
      }
    } catch {
      degrade()
    }
  }, [cameraMode, gl])

  useEffect(() => {
    const onErr = () => {
      if (useGame.getState().cameraMode === 'WALK') useGame.getState().setPointerLockDegraded(true)
    }
    document.addEventListener('pointerlockerror', onErr)
    return () => document.removeEventListener('pointerlockerror', onErr)
  }, [])

  // ESC → 退出 WALK 时释放锁（只释放自己拿到的那一次）
  useEffect(() => {
    if (cameraMode !== 'TRANSITION' || transitionTo !== 'ORBIT' || !acquiredByUs.current) return
    acquiredByUs.current = false
    try {
      document.exitPointerLock?.()
    } catch {
      /* 浏览器不支持时静默，降级标志已在 WALK 阶段处理 */
    }
  }, [cameraMode, transitionTo])

  // T4-10：WALK 中心射线探测（只探测，不执行交互）
  return <WalkInteractProbe />
}




