import * as THREE from 'three'
import { useMemo } from 'react'
import { useThree } from '@react-three/fiber'

/**
 * 展示间相机取景度量
 * ----------------------------------------------------------------
 * 为什么不用「实际相机」实时反推：App 在游戏/展示间/Nasa 视图之间切换时，
 * R3F 的 <Canvas> 组件实例会被 React 复用（同一位置同类型），Canvas camera
 * 只在创建时读取一次 cameraPosition，导致切视图后相机停在上一视图的位置
 * （实测会停在游戏视角并被 OrbitControls 的 maxDistance 夹到 18，构图全错）。
 *
 * 因此展示间在挂载时主动把相机设为固定的「影棚机位」（SHOWROOM_CAMERA），
 * 构图度量直接由该常量解析计算——与 App 层参数/残留相机状态解耦，保证
 * 每次进入展示间的构图 100% 一致。
 */
export const SHOWROOM_CAMERA = {
  position: [0, 4.3, 5.2] as [number, number, number],
  target: [0, 2.0, 0] as [number, number, number],
  fov: 50,
}

/** 把相机固定到影棚机位（布局阶段调用，先于 OrbitControls 的初始化） */
export function applyShowroomCamera(camera: THREE.Camera): void {
  const [px, py, pz] = SHOWROOM_CAMERA.position
  const [tx, ty, tz] = SHOWROOM_CAMERA.target
  camera.position.set(px, py, pz)
  camera.lookAt(tx, ty, tz)
  camera.updateMatrixWorld(true)
}

export interface ViewMetrics {
  /** 模型平面（世界 z=0）处的世界可视高度 */
  visibleH: number
  /** 模型平面处的世界可视宽度（按视口宽高比） */
  visibleW: number
  /** 画面中心注视点的世界 Y */
  targetY: number
  /** 相机到模型平面的距离 */
  distance: number
  /** 视口宽高比 */
  aspect: number
  /** tan(fov / 2)，用于按深度做透视补偿 */
  tanHalf: number
}

export function useViewMetrics(): ViewMetrics {
  const size = useThree((s) => s.size)

  return useMemo<ViewMetrics>(() => {
    const [px, py, pz] = SHOWROOM_CAMERA.position
    const [tx, ty, tz] = SHOWROOM_CAMERA.target
    const dir = new THREE.Vector3(tx - px, ty - py, tz - pz)
    const camDistance = dir.length() || 1
    dir.normalize()
    let distance = camDistance
    if (Math.abs(dir.z) > 1e-4) {
      const d = -pz / dir.z
      if (d > 0) distance = d
    }
    const tanHalf = Math.tan((SHOWROOM_CAMERA.fov * Math.PI) / 360)
    const visibleH = 2 * distance * tanHalf
    const aspect = size.width / Math.max(1, size.height)
    return { visibleH, visibleW: visibleH * aspect, targetY: ty, distance, aspect, tanHalf }
  }, [size.width, size.height])
}
