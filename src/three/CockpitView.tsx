import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { getMouseSensitivity } from '../persistence/prefs'
import { useFrame, useThree } from '@react-three/fiber'
import { useGame } from '../store/useStore'
import { liftTime, launchClock, launchFlightTime } from './rocketTimeline'
import {
  COCKPIT_BLEND,
  COCKPIT_HOLD,
  COCKPIT_LOOK,
  COCKPIT_MOUNT,
  COCKPIT_PITCH_MAX,
  COCKPIT_PITCH_MIN,
  COCKPIT_YAW_LIMIT,
  ORBIT_ALT_KM,
  ORBIT_VEL_KMS,
  cockpitEnterResumes,
  cockpitFrame,
  cockpitOwnsState,
  cockpitTelemetry,
} from './rocket/cockpit'
import { coastAt, coastClock } from './rocket/coast'
import { approach, startApproach, TRANSFER_DURATION } from './rocket/approach'
import { isReturnRoute } from './rocket/plumePalette'
import { returnCruiseAt, returnFuelAt } from './rocket/returnDescent'

/**
 * 座舱相机（阶段 C · 控制权移交）
 * ================================================================
 * 核心是**把相机真正挂到舱内节点上**，而不是每帧 `camera.position.copy(rocket.position)`。
 * 后者必然抖：箭体每帧跳 1–3 单位，而相机在渲染管线里的世界矩阵更新时机与
 * 位移写入时机不在同一个 tick，浮点差一帧就是肉眼可见的高频抖动。
 *
 * 这里做三件事：
 *  1) 移交瞬间 `seat.attach(camera)` —— three 会重算局部变换，**这一帧画面完全不变**；
 *  2) 之后 1.25s 用 damp 把局部位置收敛到原点、局部朝向 slerp 到"座椅朝向 + 视线偏移"；
 *  3) 收敛完成后相机 local 变换恒等于 (0,0,0)/lookQ，刚体跟随，抖动在数学上为 0。
 *
 * 指针锁定由本组件自己管（PlayerController 的 PointerLockControls 在座舱态被禁用），
 * 否则两套 mousemove 会互相覆盖姿态。
 */

/** 鼠标灵敏度（弧度/像素） */
const SENS = 0.0021

interface CockpitViewProps {
  /** LunarRocket 的二级组：座舱锚点与舱体都在这一级里 */
  stage2Ref: React.RefObject<THREE.Group | null>
}

export default function CockpitView({ stage2Ref }: CockpitViewProps) {
  const { camera, scene, gl } = useThree()

  /** 座椅节点：只在座舱期间挂在二级组上，作为相机的父节点 */
  const seat = useMemo(() => new THREE.Object3D(), [])
  const seatPos = useMemo(() => new THREE.Vector3(), [])
  const seatQuat = useMemo(() => new THREE.Quaternion(), [])
  const fromPos = useMemo(() => new THREE.Vector3(), [])
  const fromQuat = useMemo(() => new THREE.Quaternion(), [])
  const lookQ = useMemo(() => new THREE.Quaternion(), [])
  const euler = useMemo(() => new THREE.Euler(0, 0, 0, 'YXZ'), [])
  const tmpPos = useMemo(() => new THREE.Vector3(), [])
  const tmpPos2 = useMemo(() => new THREE.Vector3(), [])

  const active = useRef(false)
  const blend = useRef(0)
  const hold = useRef(0)
  const yaw = useRef(0)
  const pitch = useRef(0)
  /** §BJ 上一帧的 gameState：判断这次 enter() 是不是「EVA 出舱 → 回舱」 */
  const prevGs = useRef<string | null>(null)
  const prevFov = useRef<number | null>(null)
  /** §201 交会段远景：地球弧形背景远至 ~17700 单位，交会时放宽裁剪面（exit 还原） */
  const prevFar = useRef<number | null>(null)
  const prevNear = useRef<number | null>(null)
  const ending = useRef(false)
  // T2-12 已下线（§193 全自动对接）：W/S 推进键态与 burnIntent 一并移除
  /** T2-12 验收：进交会段 / 对接达成的时钟秒（e2e 对比"提前对接"用） */
  const approachStartClock = useRef<number | null>(null)
  const dockedAtClock = useRef<number | null>(null)
  /** §CK 返航推进剂：交会/对接段累计秒数（与 hold.current 合计喂给 returnFuelAt） */
  const apClock = useRef(0)
  /** 验收用：落座后相机世界坐标与座椅世界坐标的最大偏差（理论上 0） */
  const jitter = useRef(0)

  const enter = (resume = false) => {
    const stage2 = stage2Ref.current
    if (!stage2) return
    const mount = stage2.getObjectByName(COCKPIT_MOUNT) ?? null
    cockpitFrame(stage2, mount, seatPos, seatQuat)
    seat.position.copy(seatPos)
    seat.quaternion.copy(seatQuat)
    stage2.add(seat)
    // 关键一步：attach 保持世界变换 → 切父节点的那一帧不会有任何跳变
    seat.attach(camera)
    fromPos.copy(camera.position)
    fromQuat.copy(camera.quaternion)
    blend.current = 0
    // §BJ 出舱回来（resume=true）：延续停留计时与视线 —— 出舱只是出去转一圈，
    // 回来仍坐在同一段滑行里，不重新计 12 s、不把视线掰回正前方；落座过渡照做。
    if (!resume) {
      hold.current = 0
      yaw.current = 0
      pitch.current = 0
    }
    jitter.current = 0
    ending.current = false
    active.current = true
    prevFov.current = camera instanceof THREE.PerspectiveCamera ? camera.fov : null
    if (camera instanceof THREE.PerspectiveCamera) {
      prevFar.current = camera.far
      prevNear.current = camera.near
      camera.far = 25000
      camera.near = 0.05
      camera.updateProjectionMatrix()
    }
    cockpitTelemetry.active = true
    cockpitTelemetry.blending = true
  }

  const exit = () => {
    if (!active.current) return
    active.current = false
    // 先交还世界变换再摘节点：反过来相机会跟着座椅节点一起被移出场景
    if (camera.parent === seat) scene.attach(camera)
    seat.removeFromParent()
    if (camera instanceof THREE.PerspectiveCamera) {
      if (prevFov.current !== null) camera.fov = prevFov.current
      if (prevFar.current !== null) camera.far = prevFar.current
      if (prevNear.current !== null) camera.near = prevNear.current
      camera.updateProjectionMatrix()
    }
    cockpitTelemetry.active = false
    cockpitTelemetry.blending = false
    cockpitTelemetry.thrust = 0
  }

  const endCockpit = () => {
    if (ending.current) return
    ending.current = true
    // 座舱段结束 → 交会接近段（**不是**直接换景）。
    // 空间站距离、E 键窗口、复飞全部在 APPROACH 里发生，玩家还能转头看窗外。
    approachStartClock.current = null
    dockedAtClock.current = null
    apClock.current = 0
    startApproach()
    useGame.getState().setGameState('ROCKET_APPROACH')
  }

  /**
   * E 键两条分支：
   * · COCKPIT  —— 跳过剩余停留，直接进交会段（原"提前交会"的语义）
   * · APPROACH —— 尝试对接：窗口内成功，窗口外只提示不惩罚
   */
  const onActionKey = () => {
    const gs = useGame.getState().gameState
    if (gs === 'ROCKET_COCKPIT') {
      endCockpit()
      return
    }
    if (gs !== 'ROCKET_APPROACH') return
    // §193 全自动对接：交会段不再需要按 E（approach 在 100m 窗口自动 beginDocking）
  }

  // 鼠标视线：只在座舱态 + 指针锁定下生效
  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      // 输入所有权自检（路线图 §5.1）：座舱期间鼠标只归 cockpit，
      // 别让其它视角（EVA / 过场）与这里抢同一个 camera.quaternion。
      if (!active.current || useGame.getState().inputOwner !== 'cockpit') return
      if (document.pointerLockElement !== gl.domElement) return
      const sens = getMouseSensitivity()
      yaw.current = THREE.MathUtils.clamp(yaw.current - e.movementX * SENS * sens, -COCKPIT_YAW_LIMIT, COCKPIT_YAW_LIMIT)
      pitch.current = THREE.MathUtils.clamp(pitch.current - e.movementY * SENS * sens, COCKPIT_PITCH_MIN, COCKPIT_PITCH_MAX)
    }
    document.addEventListener('mousemove', onMove)
    return () => document.removeEventListener('mousemove', onMove)
  }, [gl])

  // 点击画布接管视线：浏览器要求指针锁定必须由用户手势触发，不能自动请求
  useEffect(() => {
    const canvas = gl.domElement
    const onClick = () => {
      if (!active.current) return
      if (document.pointerLockElement === canvas) return
      const r = canvas.requestPointerLock() as unknown
      if (r && typeof (r as Promise<void>).catch === 'function') (r as Promise<void>).catch(() => {})
    }
    canvas.addEventListener('click', onClick)
    return () => canvas.removeEventListener('click', onClick)
  }, [gl])

  // E / Enter：座舱段跳过等待，交会段尝试对接
  // F（出舱/回舱）由 EvaView 单一监听接管，避免同一次 keydown 被两处消费导致状态抵消。
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!active.current) return
      if (e.code !== 'KeyE' && e.code !== 'Enter') return
      e.preventDefault()
      onActionKey()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // T2-12 的 W/S 键态监听已随 §193 全自动对接移除（approach 自己推进到 100m 自动 beginDocking）

  useEffect(() => {
    return () => {
      exit()
      cockpitTelemetry.active = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useFrame((state, delta) => {
    const gs = useGame.getState().gameState
    if (cockpitOwnsState(gs) && !active.current) enter(cockpitEnterResumes(gs, prevGs.current))
    else if (!cockpitOwnsState(gs) && active.current) exit()
    prevGs.current = gs
    if (!active.current) return

    // 4fps 取帧时 dt 会被夹小，收敛系数也跟着变慢，所以上限放到 0.25（与过场机位同口径）
    const dt = Math.min(delta, 0.25)
    blend.current = Math.min(1, blend.current + dt / COCKPIT_BLEND)
    const k = THREE.MathUtils.smoothstep(blend.current, 0, 1)

    // 视线：座椅朝向由 seat 节点承担，玩家只叠 yaw/pitch
    euler.set(pitch.current, yaw.current, 0, 'YXZ')
    lookQ.setFromEuler(euler)

    // 局部位置从"移交瞬间的位置"收敛到原点 → 落座
    camera.position.copy(fromPos).multiplyScalar(1 - k)
    camera.quaternion.copy(fromQuat).slerp(lookQ, k)

    if (camera instanceof THREE.PerspectiveCamera) {
      camera.fov = THREE.MathUtils.damp(camera.fov, 66, 5, dt)
      camera.updateProjectionMatrix()
    }

    // ---- 遥测 ----
    const t = launchFlightTime(state.clock.elapsedTime)
    const lt = liftTime(t)
    // §CK 返航（站内月港 → 月面基地）：同一套座舱 / 交会状态机，但读数换口径 ——
    // 座舱段读"月面再入滑行"（32 km → 12 km / 1780 → 2500 m/s，末值 = 进近段起点），
    // 进近 / 对接段读状态机（距离 / 接近率），推进剂按累计秒数消耗。去程分支逐字未动。
    const returning = isReturnRoute(useGame.getState().rocketRoute)
    // 交会段冻结"自动转场倒计时"：holdLeft 归零，HUD 改读距离
    if (gs === 'ROCKET_COCKPIT') hold.current += dt
    if (gs === 'ROCKET_APPROACH' || gs === 'ROCKET_DOCKING') apClock.current += dt
    if (returning) {
      if (gs === 'ROCKET_COCKPIT') {
        const cruise = returnCruiseAt(hold.current)
        cockpitTelemetry.altitude = cruise.altitude
        cockpitTelemetry.speed = cruise.speed
      } else {
        cockpitTelemetry.altitude = approach.range
        cockpitTelemetry.speed = Math.abs(approach.rate)
      }
      cockpitTelemetry.fuel = returnFuelAt(hold.current, apClock.current)
    } else {
      // §BH 滑行段：ALT / VEL 读 `coastAt`（与 LunarRocket 位移同一份滑行时钟）——
      // MECO 后高度继续爬升（720 m → 2.3 km）、速度被月面重力拉低（143 → 123 m/s），
      // 不再出现"速度不为零、高度不动"。交会/对接段已进地球轨道（白闪转场），
      // ALT / VEL 改读轨道标称值（与站内遥测屏同口径）。
      if (gs === 'ROCKET_COCKPIT') {
        const coast = coastAt(launchClock.cut, coastClock.t)
        cockpitTelemetry.altitude = coast.altitude
        cockpitTelemetry.speed = coast.speed
      } else {
        cockpitTelemetry.altitude = ORBIT_ALT_KM * 1000
        cockpitTelemetry.speed = ORBIT_VEL_KMS * 1000
      }
      cockpitTelemetry.fuel = Math.max(0, 1 - lt / 26)
    }
    cockpitTelemetry.thrust = 0
    cockpitTelemetry.flightT = t
    cockpitTelemetry.holdLeft = Math.max(0, COCKPIT_HOLD - hold.current)
    cockpitTelemetry.locked = document.pointerLockElement === gl.domElement
    cockpitTelemetry.blending = blend.current < 1

    // ---- 验收探针 + 自动交会 ----
    // §193 全自动对接：transfer/burnIntent 已移除，approach 自己推进到 100m 自动 beginDocking

    if (import.meta.env.DEV) {
      // T2-12：记录交会起点与对接达成时刻（相对交会段进场的秒数，e2e 对比"提前对接"）
      if (approach.mode !== 'idle' && approachStartClock.current === null) {
        approachStartClock.current = state.clock.elapsedTime
      }
      if (approach.mode === 'docked' && dockedAtClock.current === null && approachStartClock.current !== null) {
        dockedAtClock.current = state.clock.elapsedTime
      }
      seat.getWorldPosition(tmpPos)
      camera.getWorldPosition(tmpPos2)
      const dev = tmpPos.distanceTo(tmpPos2)
      if (blend.current >= 1) jitter.current = Math.max(jitter.current, dev)
      ;(window as unknown as { __cockpit?: unknown }).__cockpit = {
        blend: +blend.current.toFixed(3),
        hold: +hold.current.toFixed(2),
        locked: cockpitTelemetry.locked,
        yaw: +yaw.current.toFixed(3),
        pitch: +pitch.current.toFixed(3),
        /** 相机世界坐标 − 座椅世界坐标：落座后应当 ≈ 0 */
        worldDelta: +dev.toFixed(6),
        jitterMax: +jitter.current.toFixed(6),
        localPos: camera.position.toArray().map((v) => +v.toFixed(6)),
        altitude: Math.round(cockpitTelemetry.altitude),
        speed: Math.round(cockpitTelemetry.speed),
        /** 交会段：距离 / 模式 / 是否在对接窗口内 */
        range: approach.mode === 'idle' ? null : Math.round(approach.range),
        amode: approach.mode,
        canDock: approach.mode === 'closing' && approach.range <= 100,
        attempts: approach.attempts,
        /** T2-12 转移段：玩家推进意图 / 窗口剩余 / 按当前率进窗口 ETA（e2e 对比用） */
        burn: approach.burn,
        windowLeft: approach.mode === 'transfer' ? +Math.max(0, TRANSFER_DURATION - approach.t).toFixed(2) : null,
        eta: approach.rate < -0.5 ? +(((approach.range - 100) / -approach.rate)).toFixed(2) : null,
        dockedAt:
          dockedAtClock.current !== null && approachStartClock.current !== null
            ? +(dockedAtClock.current - approachStartClock.current).toFixed(2)
            : null,
      }
      // 截图脚本在没有指针锁定的无头环境里也要能定向取景
      ;(window as unknown as { __cockpitLook?: (y: number, p: number) => void }).__cockpitLook = (y, p) => {
        yaw.current = THREE.MathUtils.clamp(y, -COCKPIT_YAW_LIMIT, COCKPIT_YAW_LIMIT)
        pitch.current = THREE.MathUtils.clamp(p, COCKPIT_PITCH_MIN, COCKPIT_PITCH_MAX)
      }
    }

    if (gs === 'ROCKET_COCKPIT' && hold.current >= COCKPIT_HOLD) endCockpit()
  })

  return null
}

/** 供其它模块复用：座舱的固定视线（避免各处重复 new Vector3） */
export const COCKPIT_FORWARD = COCKPIT_LOOK
