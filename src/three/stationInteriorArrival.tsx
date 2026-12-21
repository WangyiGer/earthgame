/* eslint-disable react-refresh/only-export-components -- 3D 零件/工具模块：组件与常量函数同文件导出，非 HMR 边界 */
/**
 * 领航员号空间站内部 · 抵达过场与曝光：StationExposure / StationArrivalGate / StationArrivalBlend / ArrivalCamera
 * 自 StationInterior.tsx 拆出（2026-12-18），对外经 StationInterior.tsx 统一再导出。
 */

import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame, useThree } from '@react-three/fiber'
import { useGame } from '../store/useStore'
import { arrivalBlend, beginArrivalBlend, arrivalBlendProgress } from './stationRuntime'
import { WALK_EYE } from './camera/groundHeight'

export function StationExposure() {
  const gl = useThree((s) => s.gl)
  useLayoutEffect(() => {
    const prev = gl.toneMappingExposure
    // §223 Astroneer「明亮通透」：废弃 §149 暗舱口径（0.55 → 实测泊位舱 lum 43）。
    // 首轮 1.0 配环境光 0.75 实测到站厅 lum 211 整片糊白；回调到 0.82（实测 lum ≈ 160，白甲有明暗）。
    // §245 再收一档到 0.72：窗带改透明后外部星空进入画面，玩家瞳孔基准变了，
    // 0.82 时白甲/地板仍整片贴顶（lum 220+），材质细节（甲板缝、柜门、地面导视）读不出来。
    // §247 电影原色：材质整体转冷钢灰后 0.72 偏暗（舱壁读成深石板），
    // 抬到 0.88 —— 原片是「亮舱壁 + 暗结构 + 刺眼顶灯」的高对比，不是整体压暗。
    gl.toneMappingExposure = 1.15
    return () => { gl.toneMappingExposure = prev }
  }, [gl])
  return null
}

// ---------------------------------------------------------------------------
// 站内抵达释出闸门
// ---------------------------------------------------------------------------

export function StationArrivalGate() {
  const camera = useThree((s) => s.camera)
  const gl = useThree((s) => s.gl)
  const scene = useThree((s) => s.scene)
  /**
   * §CH 到站相机归位：FirstPersonController 在 camera 下挂了一盏常驻头灯 SpotLight（强度 0），
   * 只有 camera 挂在场景图里（scene 直接子节点）它才进宿主灯表（spot +1）。§CH 对拍实测：
   * 基线流程到站时相机被留在一个游离 Group 下（灯表 50 盏），绕一趟地球回来相机却留在
   * scene 根下（灯表 51 盏）—— 灯表抖一盏就让 StationPrewarm 按 51 灯编好的 program key
   * 全部 miss，到站白幕在 DEV 下同步等链接 14.5s（白幕 16.7s）。这里在首帧前统一归位到
   * scene 根（attach 保留世界位姿，不跳变），让到站灯表恒定 = 预热灯表
   * （dir1 pt47 hemi1 amb1 spot1，见 StationPrewarm 的 WarmHeadlamp）。
   */
  useLayoutEffect(() => {
    if (camera.parent !== scene) scene.attach(camera)
  }, [camera, scene])
  useEffect(() => {
    if (!useGame.getState().arrivalPending) return
    if (![camera.position.x, camera.position.y, camera.position.z].every(Number.isFinite)) {
      // §245 兜底机位从 4.3 收到 3.3：到站厅远端 x≈3.50 就是电梯隔墙，
      // 4.3 已经把镜头放在墙外/电梯井里，淡入首帧会穿墙。
      camera.position.set(3.3, WALK_EYE.station, 0)
      camera.lookAt(0, WALK_EYE.station, 0)
    }
    const timer = window.setTimeout(() => {
      useGame.getState().releaseArrival()
      const canvas = gl.domElement
      if (document.pointerLockElement === canvas) return
      const result = canvas.requestPointerLock() as unknown
      if (result && typeof (result as Promise<void>).catch === 'function') {
        ;(result as Promise<void>).catch(() => {})
      }
    }, 900)
    return () => window.clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  return null
}

// ---------------------------------------------------------------------------
// 乘梯到站接力运镜
// ---------------------------------------------------------------------------

export function StationArrivalBlend() {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera
  const started = useRef(false)
  const from = useMemo(() => {
    // §245：起止机位都跟 WALK_EYE.station 对齐，否则落位会从 0.26 弹到 0.54（约 0.9 m 的镜头跳变）
    const eye = new THREE.Vector3(3.3, WALK_EYE.station, 0.05)
    const target = new THREE.Vector3(0.62, WALK_EYE.station, 0)
    const m = new THREE.Matrix4().lookAt(eye, target, new THREE.Vector3(0, 1, 0))
    return { position: eye, quaternion: new THREE.Quaternion().setFromRotationMatrix(m) }
  }, [])
  const to = useMemo(() => ({
    // 与 FirstPersonController.initialPlayerState('station') 同一落点，避免 600ms 结束再跳一下
    position: new THREE.Vector3(2.4, WALK_EYE.station, 0.35),
    quaternion: new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.02, 1.5, 0, 'YXZ')),
  }), [])
  useLayoutEffect(() => {
    started.current = beginArrivalBlend()
    return () => { arrivalBlend.active = false }
  }, [])
  useFrame(() => {
    if (!started.current || !arrivalBlend.active) return
    const p = arrivalBlendProgress()
    camera.position.lerpVectors(from.position, to.position, p)
    camera.quaternion.slerpQuaternions(from.quaternion, to.quaternion, p)
    camera.fov = THREE.MathUtils.lerp(52, 65, p)
    camera.updateProjectionMatrix()
  })
  return null
}

// ---------------------------------------------------------------------------
// 到站运镜（!playerMode）
// ---------------------------------------------------------------------------

export function ArrivalCamera() {
  const camera = useThree((s) => s.camera)
  const controls = useThree((s) => s.controls) as { enabled?: boolean } | null
  const t0 = useRef<number | null>(null)
  useLayoutEffect(() => {
    if (controls) controls.enabled = false
    return () => { if (controls) controls.enabled = true }
  }, [controls])
  useFrame((state) => {
    if (t0.current === null) t0.current = state.clock.elapsedTime
    const t = state.clock.elapsedTime - t0.current
    const p = THREE.MathUtils.clamp(t / 4.5, 0, 1)
    const ease = THREE.MathUtils.smoothstep(p, 0, 1)
    const camX = THREE.MathUtils.lerp(4.3, 1.7, ease)
    camera.position.set(camX, 0.24 + Math.sin(ease * Math.PI) * 0.04, THREE.MathUtils.lerp(0, 0.45, ease))
    camera.lookAt(THREE.MathUtils.lerp(1.5, 0.62, ease), 0.3, 0)
    if (p >= 1 && controls) controls.enabled = true
  })
  return null
}
