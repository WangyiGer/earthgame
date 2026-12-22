import { useEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { useGame } from '../store/useStore'
import { EARTH_R, lonLatToPos } from './earthMath'
import {
  RIDE_DURATION,
  RIDE_HOLD,
  TERMINAL_Y,
  startRideClock,
  stopRideClock,
  rideProgress,
  rideAltitude,
} from './elevatorRideClock'
import { markRideArrival } from './stationRuntime'

/**
 * 乘坐太空电梯过场（2026-10-30 建；2026-11-05 视觉化重构）
 * ----------------------------------------------------------------
 * 点击「乘坐太空电梯」后接管相机：从赤道锚地沿缆绳径向升空，
 * 视线始终回望锚地 → 地球中心。因为相机「沿缆绳上升同时回头往下看」，
 * 缆绳中下段、5 层门架、地表锚地建筑群会依次穿过画面中心，
 * 配合 ElevatorRideVisuals 的缆绳/门架/粒子与 ElevatorRideCabin 的舱内框架
 * 构成完整的乘梯视觉，而非原先的「凭空飞天」。
 *
 * 锚点 lon=π*0.6, lat=0.02（与 ElevatorComplex / ElevatorRideWorld 一致）。
 * 地球自转时用 rootRef.localToWorld 动态求锚点世界坐标，保证始终对准缆绳。
 * 时间轴统一由 elevatorRideClock 提供，避免相机 / 3D / HUD 各自计时错位。
 *
 * 乘梯期间禁用 OrbitControls；结束（自然到站或 HUD 跳过）统一走 finishOnce：
 * 恢复 FOV 与控件 → 回俯瞰 [0,15,46] → 切入空间站内部第一人称。
 */

const ANCHOR_LON = Math.PI * 0.6
const ANCHOR_LAT = 0.02

/** 锚点局部坐标是常量：每帧只需 copy 进临时对象再 localToWorld */
const ANCHOR_LOCAL = new THREE.Vector3(...lonLatToPos(ANCHOR_LON, ANCHOR_LAT, EARTH_R))

// 每帧复用的临时对象（乘梯全程零分配，避免长过场里持续制造 GC 垃圾）
const TMP_ANCHOR = new THREE.Vector3()
const TMP_DIR = new THREE.Vector3()
const TMP_SIDE = new THREE.Vector3()
const TMP_TOWARD = new THREE.Vector3()
const TMP_CAM_POS = new THREE.Vector3()
const TMP_LOOK_ANCHOR = new THREE.Vector3()
const TMP_LOOK_TERMINAL = new THREE.Vector3()
const TMP_LOOK = new THREE.Vector3()
const TMP_AUX = new THREE.Vector3()
const EARTH_CENTER = new THREE.Vector3(0, 0, 0)

interface ElevatorRideProps {
  rootRef: React.RefObject<THREE.Group | null>
}

export default function ElevatorRide({ rootRef }: ElevatorRideProps) {
  const ride = useGame((s) => s.elevatorRide)
  const endRide = useGame((s) => s.endElevatorRide)
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera
  const controls = useThree((s) => s.controls) as { enabled?: boolean } | null
  const t0 = useRef<number | null>(null)
  const finished = useRef(false)
  const fov0 = useRef<number | null>(null)
  // T2-21 轿厢内可行走：WASD 在轿厢局部空间移动观察位（异星探险家口径——
  // 全程「在船里」，可以走到不同舷窗边看风景）。边界 = 舱框内净空间。
  const keys = useRef(new Set<string>())
  const cabinOffset = useRef(new THREE.Vector3(0, 0, 0))

  const finishOnce = () => {
    if (finished.current) return
    finished.current = true
    stopRideClock()
    if (fov0.current !== null) {
      camera.fov = fov0.current
      camera.updateProjectionMatrix()
      fov0.current = null
    }
    const ctl = controls as { enabled?: boolean } | null
    if (ctl) ctl.enabled = true
    camera.position.set(0, 15, 46)
    camera.lookAt(0, 0, 0)
    endRide()
    // 通知站场景播「轿厢门口 → 走廊 FPS」接力运镜（不硬切画面）
    markRideArrival()
    useGame.getState().setView('station')
    useGame.getState().setPlayerMode(true)
  }

  // 轿厢内移动键位（ride 激活期间捕获）
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!useGame.getState().elevatorRide) return
      keys.current.add(e.code)
      if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space'].includes(e.code)) e.preventDefault()
    }
    const onKeyUp = (e: KeyboardEvent) => keys.current.delete(e.code)
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
    }
  }, [])

  useFrame((state, delta) => {
    if (!ride) {
      // 自然到站或 HUD 跳过：统一收尾，避免相机滞留在轨道高度
      if (t0.current !== null) {
        t0.current = null
        finishOnce()
      }
      return
    }

    if (t0.current === null) {
      // T2-22 登舱分幕：前 2.5s = 关门/预压（rideProgress 钳 0，轿厢停在地面），之后释放爬升
      t0.current = state.clock.elapsedTime + 2.5
      finished.current = false
      fov0.current = camera.fov
      startRideClock(t0.current)
      const ctl = controls as { enabled?: boolean } | null
      if (ctl) ctl.enabled = false
    }
    const root = rootRef.current
    if (!root) return
    const t = state.clock.elapsedTime - t0.current

    // 锚点局部 → 世界（随地球自转动态求）
    const anchor = root.localToWorld(TMP_ANCHOR.copy(ANCHOR_LOCAL))
    const dir = TMP_DIR.copy(anchor).normalize() // 径向（球心 → 锚点，赤道处近似水平）
    // 水平切向：让相机稍稍离开缆绳轴线，缆绳斜穿画面，构图更自然
    const side = TMP_SIDE.set(-dir.z, 0, dir.x).normalize()

    const p = rideProgress(state.clock.elapsedTime)
    const rideR = rideAltitude(p)

    // T2-20 四幕舱内相机语言（参考异星探险家「全程在船里」）：
    //   幕1 释放(p<0.15)   俯瞰锚地渐小 —— 钢缆张紧的低速段
    //   幕2 加速(0.15-0.55) 侧窗外地球弧面 —— 缆绳斜穿画面，微震最强
    //   幕3 巡航(0.55-0.85) 抬头看缆绳上端（轨道终点站方向），星空开阔
    //   幕4 对接(p>0.85)   正对终点站减速收敛 —— 震动归零
    // 相机全程贴缆绳轴（舱内），侧移只留 0.18 的舷窗呼吸感。
    // 侧移放大到 1.75：旧值 0.18 让相机贴在半径 0.125 的缆索能量鞘和 1.36 的门架环内部，
    // 近景下能量鞘被切成占半屏的青色大三角、辐条变黑色尖刺。现在整条门架环从左侧掠过。
    const offset = 1.75 + Math.sin(p * Math.PI) * 0.22
    // 轿厢内移动：W/S = 朝/背舷窗方向（水平切向的反向投影），A/D = 侧向，
    // Space = 上升；全部钳制在舱框净空间内（异星探险家式「在船里走动」）。
    const k = keys.current
    const dt = Math.min(delta, 0.05)
    const CABIN_SPEED = 0.55
    const fwdIn = Number(k.has('KeyW') || k.has('ArrowUp')) - Number(k.has('KeyS') || k.has('ArrowDown'))
    const strafeIn = Number(k.has('KeyD') || k.has('ArrowRight')) - Number(k.has('KeyA') || k.has('ArrowLeft'))
    const upIn = Number(k.has('Space'))
    // 舱内局部轴：横 = side；纵 = 地心方向的水平投影（W 朝地球观察窗）
    const toward = TMP_TOWARD.set(0, 0, 0).sub(anchor).setY(0).normalize()
    cabinOffset.current.x = THREE.MathUtils.clamp(
      cabinOffset.current.x + strafeIn * CABIN_SPEED * dt * Math.sign(toward.dot(side) || 1),
      -0.28, 0.28)
    cabinOffset.current.z = THREE.MathUtils.clamp(
      cabinOffset.current.z + fwdIn * CABIN_SPEED * dt,
      -0.45, 0.45)
    cabinOffset.current.y = THREE.MathUtils.clamp(
      cabinOffset.current.y + upIn * 0.3 * dt, 0.1, 0.75)
    const camPos = TMP_CAM_POS.copy(anchor)
      .addScaledVector(dir, rideR + cabinOffset.current.y)
      .addScaledVector(side, offset + cabinOffset.current.x)
      .addScaledVector(toward, cabinOffset.current.z)
    const shake = 0.006 * Math.sin(p * Math.PI) * (0.6 + 0.4 * Math.sin(state.clock.elapsedTime * 19))
    camPos.addScaledVector(side, shake)
    camPos.y += Math.sin(state.clock.elapsedTime * 23) * 0.004
    camera.position.copy(camPos)

    // 四幕视线目标
    const lookAnchor = TMP_LOOK_ANCHOR.copy(anchor).addScaledVector(dir, -0.4) // 下方锚地
    const lookEarth = EARTH_CENTER // 地球中心（弧面全景）
    const lookTerminal = TMP_LOOK_TERMINAL.copy(anchor).addScaledVector(dir, TERMINAL_Y + 1.2) // 缆绳上端终点站
    let look: THREE.Vector3
    if (p <= 0) {
      // 登舱分幕（关门/预压）：正对舱门方向 + 强微震（气压均衡体感）
      // look 由下方分幕分支统一赋值（p<=0 必落入 p<0.15 幕1）
      camPos.addScaledVector(side, Math.sin(state.clock.elapsedTime * 31) * 0.004)
      camera.position.copy(camPos)
    }
    if (p < 0.15) {
      // 幕1：锚地 → 地心弧面 渐变
      const t = THREE.MathUtils.smoothstep(p / 0.15, 0, 1)
      look = TMP_LOOK.copy(lookAnchor).lerp(lookEarth, t * 0.7)
    } else if (p < 0.55) {
      // 幕2：地球弧面为主，缓慢扫向舷窗侧向
      const t = THREE.MathUtils.smoothstep((p - 0.15) / 0.4, 0, 1)
      look = TMP_LOOK.copy(lookEarth).lerp(TMP_AUX.copy(lookEarth).addScaledVector(side, 1.6), t * 0.6)
    } else if (p < 0.85) {
      // 幕3：从弧面抬头 → 缆绳上端终点站
      const t = THREE.MathUtils.smoothstep((p - 0.55) / 0.3, 0, 1)
      look = TMP_LOOK.copy(lookEarth).lerp(lookTerminal, t)
    } else {
      // 幕4：正对终点站减速对接
      look = lookTerminal
    }
    camera.lookAt(look)

    // FOV 随速度先收后放：起速压迫感 → 轨道开阔感；结束由 finishOnce 还原
    if (fov0.current !== null) {
      camera.fov = fov0.current * (0.94 + 0.14 * Math.sin(p * Math.PI))
      camera.updateProjectionMatrix()
    }

    // 到站 + 停留：收尾切空间站
    if (t >= RIDE_DURATION + RIDE_HOLD) finishOnce()
  })

  return null
}
