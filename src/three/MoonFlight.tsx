/* eslint-disable react-refresh/only-export-components -- 3D 零件/工具模块：组件与常量函数同文件导出，非 HMR 边界 */
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame, useThree } from '@react-three/fiber'
import { useGame } from '../store/useStore'
import { EARTH_R, lonLatToPos } from './earthMath'

/**
 * 地月航线 · 第一视角飞船段（2026-11-02）
 * ----------------------------------------------------------------
 * 承接太空电梯到站（station 视图）：玩家在领航员号站内点击
 * 「乘穿梭飞船 · 前往月球基地」→ 切回地球画布，第一视角接管相机：
 *   P0 对接泊位（天枢环）→ P1 分离点火 → P2 地月转移巡航（月球渐大）
 *   → P3 月球接近/下降 → 落月（白闪）→ setPlanet('luna') 进月球基地。
 *
 * 玩家可操作：移动鼠标环视（±0.32/±0.22 rad）、点击任意处快进到落月。
 * 乘行期间禁用 OrbitControls，落月后由 luna 场景 OrbitControls 接管。
 *
 * 月球：新增 <Moon/>（r2.16 = 0.27×地球，moon.jpg 贴图，距 235）。
 * 调试：window.__moonSeek(sec) 快进时间轴（截图/验收用）。
 */

const ANCHOR_LON = Math.PI * 0.6
const ANCHOR_LAT = 0.02
/** 电梯到站半径（与 ElevatorRide 的 1.2+16 一致） */
const HUB_R = 17.2
export const MOON_POS = new THREE.Vector3(0.3, 0.24, 0.92).normalize().multiplyScalar(235)
export const MOON_R = 2.16

/** 时间轴（秒） */
const T_DOCK = 2.4 // 对接泊位静置
const T_BURN = 5.2 // 分离点火结束
const T_ARRIVE = 17.0 // 抵达月球近程
const T_LAND = 18.6 // 落月白闪

/** 飞行路径：P0 天枢泊位 → 弧线控制点 → P2 月球近程 */
function buildPath(anchorWorld: THREE.Vector3, dir: THREE.Vector3) {
  const p0 = anchorWorld.clone().add(dir.clone().multiplyScalar(HUB_R))
  const dirMoon = MOON_POS.clone().normalize()
  const p2 = MOON_POS.clone().sub(dirMoon.clone().multiplyScalar(MOON_R + 0.62))
  const mid = p0.clone().lerp(p2, 0.48)
  const side = new THREE.Vector3(0, 1, 0).cross(p2.clone().sub(p0)).normalize()
  const c = mid.add(side.multiplyScalar(7.5)).add(new THREE.Vector3(0, 3.2, 0))
  return { p0, c, p2 }
}

function easeInOut(t: number) {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2
}

// 每帧复用的临时对象：飞行过场期间不再每帧 new 多个 Vector3
const TMP_A = new THREE.Vector3()
const TMP_B = new THREE.Vector3()
const TMP_POS = new THREE.Vector3()
const TMP_LOOK = new THREE.Vector3()
const TMP_SURFACE = new THREE.Vector3()

export default function MoonFlight() {
  const endMoonFlight = useGame((s) => s.endMoonFlight)
  const setPlanet = useGame((s) => s.setPlanet)
  const camera = useThree((s) => s.camera)
  const controls = useThree((s) => s.controls) as { enabled?: boolean } | null

  const t0 = useRef<number | null>(null)
  const look = useRef({ nx: 0, ny: 0 })
  const landed = useRef(false)

  /** 鼠标环视 */
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      // 输入所有权自检（路线图 §5.1）：只有 ship 才响应航线环视，
      // 否则登舰/座舱期间移动鼠标会把这条航线的视线也带偏。
      if (useGame.getState().inputOwner !== 'ship') return
      look.current.nx = (e.clientX / window.innerWidth) * 2 - 1
      look.current.ny = (e.clientY / window.innerHeight) * 2 - 1
    }
    const onSkip = () => {
      if (useGame.getState().inputOwner !== 'ship') return
      if (t0.current !== null) {
        const el = performance.now() / 1000
        t0.current = el - (T_ARRIVE - 0.5) // 快进到落月前
      }
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerdown', onSkip)
    ;(window as unknown as { __moonSeek?: (s: number) => void }).__moonSeek = (sec: number) => {
      if (t0.current !== null) {
        const el = performance.now() / 1000
        t0.current = el - sec
      }
    }
    return () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerdown', onSkip)
      delete (window as unknown as { __moonSeek?: unknown }).__moonSeek
    }
  }, [])

  const path = useMemo(() => {
    // 锚点世界坐标（rootRef=scene 的 local→world 需 EarthRoot；这里用静态近似：
    // 地球自转 0.004rad/s，一段 20s 航行偏移 ≤0.08rad——直接用世界系锚点即可）
    const anchorLocal = new THREE.Vector3(...lonLatToPos(ANCHOR_LON, ANCHOR_LAT, EARTH_R))
    const anchor = anchorLocal.clone()
    const dir = anchor.clone().normalize()
    return buildPath(anchor, dir)
  }, [])

  const dirMoon = useMemo(() => MOON_POS.clone().normalize(), [])
  const hubDir = useMemo(() => path.p0.clone().normalize(), [path])

  useFrame((state) => {
    const ctl = controls as { enabled?: boolean } | null
    if (t0.current === null) {
      t0.current = state.clock.elapsedTime
      if (ctl) ctl.enabled = false
    }
    const t = state.clock.elapsedTime - t0.current
    ;(window as unknown as { __moonFlightT?: number }).__moonFlightT = t

    const pos = TMP_POS
    const lookTarget = TMP_LOOK
    if (t < T_DOCK) {
      // P0 对接泊位：贴着天枢环，缓慢漂移，看向地球
      const k = t / T_DOCK
      pos.copy(path.p0).addScaledVector(hubDir, k * 0.35)
      lookTarget.set(0, 0, 0)
    } else if (t < T_LAND) {
      // P1-P3 贝塞尔飞行（分段缓动）
      const raw = THREE.MathUtils.clamp((t - T_DOCK) / (T_LAND - T_DOCK), 0, 1)
      const e = easeInOut(raw)
      TMP_A.copy(path.p0).lerp(path.c, e)
      TMP_B.copy(path.c).lerp(path.p2, e)
      pos.copy(TMP_A).lerp(TMP_B, e)
      // 视线：前段回望地球渐淡，中段转月球，末段看月面落点
      const toMoon = THREE.MathUtils.smoothstep(raw, 0.18, 0.55)
      lookTarget.set(0, 0, 0).lerp(MOON_POS, toMoon)
      if (raw > 0.82) {
        const landBlend = THREE.MathUtils.smoothstep(raw, 0.82, 1)
        TMP_SURFACE.copy(MOON_POS).addScaledVector(dirMoon, -(MOON_R - 0.6))
        lookTarget.lerp(TMP_SURFACE, landBlend)
      }
      // 点火抖动（前 2s）
      if (t < T_BURN + 1.5) {
        const a2 = 0.035 * (1 - (t - T_DOCK) / 3)
        pos.x += Math.sin(t * 43.7) * a2
        pos.y += Math.sin(t * 31.3 + 1.2) * a2
        pos.z += Math.cos(t * 27.9) * a2
      }
    } else {
      // 落月：白闪 + 切月球
      pos.copy(MOON_POS).addScaledVector(dirMoon, -(MOON_R + 0.62))
      lookTarget.copy(MOON_POS).addScaledVector(dirMoon, -(MOON_R - 0.6))
    }
    camera.position.copy(pos)
    camera.lookAt(lookTarget)
    // 玩家环视偏移
    camera.rotateY(-look.current.nx * 0.32)
    camera.rotateX(look.current.ny * 0.22)

    // 落月交接：切 luna（本组件随之卸载，由 Overlay 收尾）
    if (t >= T_LAND && !landed.current) {
      landed.current = true
      ;(window as unknown as { __moonLanded?: boolean }).__moonLanded = true
      if (ctl) ctl.enabled = false
      setPlanet('luna')
      window.setTimeout(() => {
        ;(window as unknown as { __moonLanded?: boolean }).__moonLanded = false
        endMoonFlight()
      }, 2800)
    }
  })

  return null
}

/** 月球（地球天幕新成员：地月航线的目的地） */
export function Moon() {
  const tex = useMemo(() => {
    const t = new THREE.TextureLoader().load('/textures/moon.jpg')
    t.colorSpace = THREE.SRGBColorSpace
    return t
  }, [])
  return (
    <mesh position={MOON_POS.toArray()} raycast={() => {}}>
      <sphereGeometry args={[MOON_R, 48, 32]} />
      <meshStandardMaterial map={tex} roughness={0.96} metalness={0.02} />
    </mesh>
  )
}
