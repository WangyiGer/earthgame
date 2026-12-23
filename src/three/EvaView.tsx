/* eslint-disable react-refresh/only-export-components -- 3D 零件/工具模块：组件与常量函数同文件导出，非 HMR 边界 */
/**
 * T2-11 · EVA 舱外行走（第一人称 / 运动学 / 无物理引擎）
 * ================================================================
 * 规格：《流浪地球开发任务总览》§5.5.4
 *   · F 出舱（CockpitView）/ F 回舱（本组件），gameState 新增 EVA_WALK
 *   · 位置积分 v += a·dt、p += v·dt；阻尼极小保留惯性
 *   · 半径 6 软约束：超出后施加回中弹簧，不硬卡边界
 *   · 指针锁在出舱后延迟一帧再请求（§48 相机插值连续性教训）
 *   · 一键回滚：ENABLE_EVA = false
 *   · 隔离在 CockpitView 之外；不碰 SceneCanvas / PlayerController / App
 *
 * 相机所有权：进入时把 camera 从座椅节点摘回 scene（CockpitView.exit 已做一次，
 * 这里再兜底），并关闭 OrbitControls；退出时恢复原有开关与 FOV。
 * 输入所有权由 store 的 deriveInputOwner 统一派生（EVA_WALK → 'eva'），
 * PlayerController 的 PointerLockControls 在 'eva' 下自动禁用。
 */
import { useEffect, useRef, type RefObject } from 'react'
import { getMouseSensitivity } from '../persistence/prefs'
import * as THREE from 'three'
import { useFrame, useThree } from '@react-three/fiber'
import { useGame } from '../store/useStore'
import { COCKPIT_SEAT, evaCanExitCabin, evaReturnState } from './rocket/cockpit'
import { approach } from './rocket/approach'

/** 一键回滚开关：置 false 后 F 出舱失效、组件不接管相机 */
export const ENABLE_EVA = true

/** 调参常量（手感参数，留给真人试玩后调整） */
export const EVA_TUNING = {
  softRadius: 6,
  spring: 2.4,
  damping: 0.12,
  thrust: 7,
  maxSpeed: 9,
  lookSens: 0.0022,
} as const

export interface EvaTelemetry {
  active: boolean
  enable: boolean
  pos: [number, number, number]
  vel: [number, number, number]
  center: [number, number, number]
  radius: number
  springActive: boolean
  damping: number
  thrust: number
  fov: number
  locked: boolean
}

type EvaDebug = {
  setPos: (x: number, y: number, z: number) => void
  setVel: (x: number, y: number, z: number) => void
  center: () => [number, number, number]
  enter: () => void
  exit: () => void
}

const w = () => window as unknown as { __eva?: EvaTelemetry; __evaDebug?: EvaDebug }

export default function EvaView({ stage2Ref }: { stage2Ref: RefObject<THREE.Group | null> }) {
  const { camera, gl, scene } = useThree()
  const active = useRef(false)
  const pos = useRef(new THREE.Vector3())
  const vel = useRef(new THREE.Vector3())
  const center = useRef(new THREE.Vector3())
  const yaw = useRef(0)
  const pitch = useRef(0)
  const keys = useRef<Record<string, boolean>>({})
  const prevOrbit = useRef<boolean | null>(null)
  const prevFov = useRef<number | null>(null)
  const euler = useRef(new THREE.Euler(0, 0, 0, 'YXZ'))
  const forward = useRef(new THREE.Vector3())
  const right = useRef(new THREE.Vector3())
  const acc = useRef(new THREE.Vector3())
  const dir = useRef(new THREE.Vector3())
  const quat = useRef(new THREE.Quaternion())

  const readCenter = () => {
    const g = stage2Ref.current
    if (g) g.getWorldPosition(center.current)
    else center.current.set(COCKPIT_SEAT[0], COCKPIT_SEAT[1], COCKPIT_SEAT[2])
  }

  const publish = (springActive = false) => {
    if (!import.meta.env.DEV) return
    w().__eva = {
      active: active.current,
      enable: ENABLE_EVA,
      pos: [pos.current.x, pos.current.y, pos.current.z],
      vel: [vel.current.x, vel.current.y, vel.current.z],
      center: [center.current.x, center.current.y, center.current.z],
      radius: EVA_TUNING.softRadius,
      springActive,
      damping: EVA_TUNING.damping,
      thrust: EVA_TUNING.thrust,
      fov: camera instanceof THREE.PerspectiveCamera ? camera.fov : 0,
      locked: document.pointerLockElement === gl.domElement,
    }
  }

  const enter = () => {
    if (active.current) return
    active.current = true
    readCenter()
    // 起点：舱体中心外侧一点（舷窗外），速度与视线归零
    pos.current.copy(center.current).add(new THREE.Vector3(0, 0.4, 1.2))
    vel.current.set(0, 0, 0)
    yaw.current = 0
    pitch.current = 0
    keys.current = {}
    if (camera.parent !== scene) scene.attach(camera)
    if (camera instanceof THREE.PerspectiveCamera) {
      prevFov.current = camera.fov
      camera.fov = 70
      camera.updateProjectionMatrix()
    }
    prevOrbit.current = useGame.getState().orbitControlsEnabled
    // OrbitControls 与 EVA 相机抢所有权：EVA 期间必须关掉，退出时原样恢复
    useGame.setState({ orbitControlsEnabled: false })
    // 出舱瞬间指针锁易丢（§48）：延迟一帧再请求
    requestAnimationFrame(() => {
      if (!active.current) return
      const canvas = gl.domElement
      if (document.pointerLockElement === canvas) return
      const r = canvas.requestPointerLock?.() as unknown
      if (r && typeof (r as Promise<void>).catch === 'function') (r as Promise<void>).catch(() => {})
    })
    publish()
  }

  const exit = () => {
    if (!active.current) return
    active.current = false
    if (prevOrbit.current !== null) useGame.setState({ orbitControlsEnabled: prevOrbit.current })
    prevOrbit.current = null
    if (prevFov.current !== null && camera instanceof THREE.PerspectiveCamera) {
      camera.fov = prevFov.current
      camera.updateProjectionMatrix()
    }
    prevFov.current = null
    keys.current = {}
    publish()
  }

  // 键鼠：F 键所有权唯一（出舱 / 回舱按状态分支），其余键仅 EVA 期间消费
  // 纪律：不能让 CockpitView 与 EvaView 各挂一个 KeyF 监听——同一次 keydown 会被
  // 两个监听依次读到，前一个写 EVA_WALK、后一个立刻写回 ROCKET_COCKPIT，状态自我抵消。
  useEffect(() => {
    if (!ENABLE_EVA) return
    const down = (e: KeyboardEvent) => {
      const gs = useGame.getState().gameState
      if (e.code === 'KeyF') {
        // §BK 出舱只在座舱停留段（ROCKET_COCKPIT）生效。交会段（APPROACH）不再允许 F 出舱：
        // 该段 EVA 会把站体/月面遮罩/到站预热门户全部置于错误状态（站体被隐藏、月面重新出现、
        // 预热门户被卸载），且回舱落错状态会把交会进度重置回 12 km。
        if (evaCanExitCabin(gs)) {
          e.preventDefault()
          useGame.getState().setGameState('EVA_WALK')
        } else if (gs === 'EVA_WALK') {
          e.preventDefault()
          // 状态兜底：交会状态机一旦启动就回交会段，否则回座舱段（停留计时/视线延续）
          useGame.getState().setGameState(evaReturnState(approach.mode !== 'idle'))
        }
        return
      }
      if (gs !== 'EVA_WALK') return
      if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space', 'ShiftLeft', 'ShiftRight'].includes(e.code)) {
        e.preventDefault()
        keys.current[e.code] = true
      }
    }
    const up = (e: KeyboardEvent) => {
      keys.current[e.code] = false
    }
    const blur = () => {
      keys.current = {}
    }
    const onMove = (e: MouseEvent) => {
      if (!active.current || useGame.getState().inputOwner !== 'eva') return
      if (document.pointerLockElement !== gl.domElement) return
      const sens = getMouseSensitivity()
      yaw.current -= e.movementX * EVA_TUNING.lookSens * sens
      pitch.current = THREE.MathUtils.clamp(
        pitch.current - e.movementY * EVA_TUNING.lookSens * sens,
        -1.4,
        1.4,
      )
    }
    // 点击画布重新接管视线（浏览器要求指针锁必须由用户手势触发）
    const onClick = () => {
      if (!active.current || document.pointerLockElement === gl.domElement) return
      const r = gl.domElement.requestPointerLock?.() as unknown
      if (r && typeof (r as Promise<void>).catch === 'function') (r as Promise<void>).catch(() => {})
    }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', blur)
    document.addEventListener('mousemove', onMove)
    gl.domElement.addEventListener('click', onClick)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', blur)
      document.removeEventListener('mousemove', onMove)
      gl.domElement.removeEventListener('click', onClick)
    }
  }, [gl])

  // DEV 调试钩子：供 e2e 注入位置/速度，验证软约束而不依赖长时间手动推进
  useEffect(() => {
    if (!import.meta.env.DEV || !ENABLE_EVA) return
    w().__evaDebug = {
      setPos: (x, y, z) => pos.current.set(x, y, z),
      setVel: (x, y, z) => vel.current.set(x, y, z),
      center: () => [center.current.x, center.current.y, center.current.z],
      enter: () => useGame.getState().setGameState('EVA_WALK'),
      exit: () => useGame.getState().setGameState('ROCKET_COCKPIT'),
    }
    return () => {
      delete w().__evaDebug
    }
  }, [])

  useEffect(() => () => exit(), []) // eslint-disable-line react-hooks/exhaustive-deps

  useFrame((_, delta) => {
    const gs = useGame.getState().gameState
    if (ENABLE_EVA && gs === 'EVA_WALK' && !active.current) enter()
    else if ((!ENABLE_EVA || gs !== 'EVA_WALK') && active.current) exit()
    if (!active.current) return

    const dt = Math.min(delta, 0.05)
    readCenter()
    euler.current.set(pitch.current, yaw.current, 0, 'YXZ')
    forward.current.set(0, 0, -1).applyEuler(euler.current)
    right.current.set(1, 0, 0).applyEuler(euler.current)

    acc.current.set(0, 0, 0)
    const k = keys.current
    if (k.KeyW) acc.current.addScaledVector(forward.current, EVA_TUNING.thrust)
    if (k.KeyS) acc.current.addScaledVector(forward.current, -EVA_TUNING.thrust)
    if (k.KeyD) acc.current.addScaledVector(right.current, EVA_TUNING.thrust)
    if (k.KeyA) acc.current.addScaledVector(right.current, -EVA_TUNING.thrust)
    if (k.Space) acc.current.y += EVA_TUNING.thrust
    if (k.ShiftLeft || k.ShiftRight) acc.current.y -= EVA_TUNING.thrust

    // 半径 6 软约束：只在越界后施加回中弹簧加速度，软边界不硬卡位置
    dir.current.subVectors(pos.current, center.current)
    const dist = dir.current.length()
    const springActive = dist > EVA_TUNING.softRadius
    if (springActive) {
      dir.current.multiplyScalar(1 / Math.max(dist, 1e-6))
      acc.current.addScaledVector(dir.current, -EVA_TUNING.spring * (dist - EVA_TUNING.softRadius))
    }

    // 运动学积分：v += a·dt、p += v·dt；近真空阻尼极小，惯性保留
    vel.current.addScaledVector(acc.current, dt)
    vel.current.multiplyScalar(Math.max(0, 1 - EVA_TUNING.damping * dt))
    if (vel.current.length() > EVA_TUNING.maxSpeed) vel.current.setLength(EVA_TUNING.maxSpeed)
    pos.current.addScaledVector(vel.current, dt)

    camera.position.copy(pos.current)
    quat.current.setFromEuler(euler.current)
    camera.quaternion.copy(quat.current)
    publish(springActive)
  })

  return null
}
