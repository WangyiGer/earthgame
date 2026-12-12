import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { useFrame, useThree } from '@react-three/fiber'
import { useGame } from '../store/useStore'
import { EARTH_R, lonLatToPos } from './earthMath'
import { LUNA_ROCKET_POS, rocketLiftAt } from './lunarLaunch'

const ANCHOR_LON = Math.PI * 0.6
const ANCHOR_LAT = 0.02
type TravelDebug = { __travelSeek?: (seconds: number) => void; __playerTravelT?: number }

function useTravelCleanup() {
  useEffect(() => {
    const debug = window as unknown as TravelDebug
    debug.__playerTravelT = 0
    return () => { delete debug.__travelSeek }
  }, [])
}

/** 月球基地 → 领航员号空间站：从月面气闸附近起飞，自动驾驶入轨。 */
export function LunaToStation() {
  const camera = useThree((s) => s.camera)
  const t0 = useRef<number | null>(null)
  const done = useRef(false)
  useTravelCleanup()

  useFrame((state) => {
    if (t0.current === null) {
      t0.current = state.clock.elapsedTime
      document.exitPointerLock()
    }
    const t = state.clock.elapsedTime - t0.current
    const debug = window as unknown as TravelDebug
    debug.__playerTravelT = t
    debug.__travelSeek = (seconds: number) => {
      if (t0.current !== null) t0.current = state.clock.elapsedTime - Math.max(8.6, seconds)
    }
    const [bx, by, bz] = LUNA_ROCKET_POS
    const rocketY = by + rocketLiftAt(t)
    const p = THREE.MathUtils.smoothstep(t / 7.5, 0, 1)
    // 发射台侧后方追拍：先展示整枚火箭与点火，再拉远跟随爬升。
    const camX = bx + 6.4 + p * 7
    const camY = by + 3.2 + Math.min(rocketY - by, 9) * 0.46
    const camZ = bz + 8.8 + p * 8
    camera.position.set(camX, camY, camZ)
    camera.lookAt(bx, rocketY + 3.1, bz)
    if (t >= 8.9 && !done.current) {
      done.current = true
      const game = useGame.getState()
      game.endTravel()
      game.setView('station')
      game.setPlayerMode(true)
    }
  })
  return null
}

/** 空间站 → 轨道电梯上站：短暂穿梭飞行，随后由地球场景接续下降。 */
export function StationToEarthLaunch() {
  const camera = useThree((s) => s.camera)
  const t0 = useRef<number | null>(null)
  const start = useRef(new THREE.Vector3())
  const done = useRef(false)
  useTravelCleanup()

  useFrame((state) => {
    if (t0.current === null) {
      t0.current = state.clock.elapsedTime
      start.current.copy(camera.position)
      document.exitPointerLock()
    }
    const t = state.clock.elapsedTime - t0.current
    const debug = window as unknown as TravelDebug
    debug.__playerTravelT = t
    debug.__travelSeek = (seconds: number) => {
      if (t0.current !== null) t0.current = state.clock.elapsedTime - Math.max(3.7, seconds)
    }
    const p = THREE.MathUtils.smoothstep(t / 4.2, 0, 1)
    camera.position.copy(start.current).lerp(new THREE.Vector3(8, 3.2, 8), p)
    camera.lookAt(new THREE.Vector3(0, 0.3, 0).lerp(new THREE.Vector3(-14, 2.2, -6), p))
    if (t >= 4.2 && !done.current) {
      done.current = true
      const game = useGame.getState()
      game.setPlanet('earth')
      game.setView('game')
    }
  })
  return null
}

/** 轨道电梯上站 → 地球赤道基地：沿缆绳下降，落地后恢复第一人称。 */
export function EarthElevatorDescent({ rootRef }: { rootRef: React.RefObject<THREE.Group | null> }) {
  const camera = useThree((s) => s.camera)
  const t0 = useRef<number | null>(null)
  const done = useRef(false)
  useTravelCleanup()

  useFrame((state) => {
    const root = rootRef.current
    if (!root) return
    if (t0.current === null) {
      t0.current = state.clock.elapsedTime
      document.exitPointerLock()
    }
    const t = state.clock.elapsedTime - t0.current
    const debug = window as unknown as TravelDebug
    debug.__playerTravelT = t
    debug.__travelSeek = (seconds: number) => {
      if (t0.current !== null) t0.current = state.clock.elapsedTime - Math.max(7.6, seconds)
    }
    const p = THREE.MathUtils.smoothstep(t / 8.2, 0, 1)
    const anchorLocal = new THREE.Vector3(...lonLatToPos(ANCHOR_LON, ANCHOR_LAT, EARTH_R))
    const anchor = root.localToWorld(anchorLocal.clone())
    const dir = anchor.clone().normalize()
    const rideR = THREE.MathUtils.lerp(17.2, 0.22, p)
    camera.position.copy(anchor).addScaledVector(dir, rideR)
    camera.lookAt(anchor.clone().add(new THREE.Vector3(0, 0.08, 0)))
    if (t >= 8.2 && !done.current) {
      done.current = true
      useGame.getState().endTravel()
      useGame.getState().setPlayerMode(true)
    }
  })
  return null
}

/**
 * 空间站 → 月球基地（原文件丢失后补齐的导出）
 * ----------------------------------------------------------------
 * StationInterior 在 travel === 'station-luna' 时挂载本组件，
 * 约定 4.5s 后自动切 planet='luna' + view='game'。
 */
export function StationToLuna() {
  const camera = useThree((s) => s.camera)
  const t0 = useRef<number | null>(null)
  const start = useRef(new THREE.Vector3())
  const done = useRef(false)
  useTravelCleanup()

  useFrame((state) => {
    if (t0.current === null) {
      t0.current = state.clock.elapsedTime
      start.current.copy(camera.position)
      document.exitPointerLock()
    }
    const t = state.clock.elapsedTime - t0.current
    const debug = window as unknown as TravelDebug
    debug.__playerTravelT = t
    debug.__travelSeek = (seconds: number) => {
      if (t0.current !== null) t0.current = state.clock.elapsedTime - Math.max(4.2, seconds)
    }
    const p = THREE.MathUtils.smoothstep(t / 4.5, 0, 1)
    const [bx, by, bz] = LUNA_ROCKET_POS
    // 从站体处拉开到月面降落场侧后方，落点对准登月火箭
    const target = new THREE.Vector3(bx + 18, by + 24, bz + 16)
    camera.position.copy(start.current).lerp(target, p)
    camera.lookAt(bx, by + 3.1, bz)
    if (t >= 4.5 && !done.current) {
      done.current = true
      const game = useGame.getState()
      game.setPlanet('luna')
      game.setView('game')
    }
  })
  return null
}
