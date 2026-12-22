/* eslint-disable react-refresh/only-export-components -- 3D 零件/工具模块：组件与常量函数同文件导出，非 HMR 边界 */
/**
 * arkGlb —— 建筑 GLB 的"落地归一化"包装
 * =================================================================
 * 原文件丢失后，Frontier/Movie 系列方舟统一走这层：
 *   ① 克隆（不污染 useGLTF 缓存）
 *   ② 按包围盒把高度缩放到目标值（XZ 居中、底面 y=0）
 *   ③ 可选 yaw（建筑前脸朝向）
 * 只做几何归一化，不碰材质——材质由 materialFixes / 贴图烘焙管。
 */
import { useMemo, type ReactElement } from 'react'
import * as THREE from 'three'
import { useGLTF } from '@react-three/drei'
import { clone as skeletonClone } from 'three/examples/jsm/utils/SkeletonUtils.js'

export interface ArkGlbProps {
  url: string
  /** 归一化后的总高（模型空间单位） */
  height: number
  /** 绕 Y 轴旋转（弧度） */
  yaw?: number
  /** 额外缩放（默认 1，用于在归一化后再拉宽/拉扁） */
  scale?: [number, number, number]
  /** 给孩子节点留的挂点回调 */
  onReady?: (root: THREE.Object3D) => void
}

export default function ArkGlb({ url, height, yaw = 0, scale, onReady }: ArkGlbProps): ReactElement {
  const { scene } = useGLTF(url)

  const object = useMemo(() => {
    const cloned = skeletonClone(scene)
    cloned.updateMatrixWorld(true)

    const box = new THREE.Box3().setFromObject(cloned)
    const size = new THREE.Vector3()
    const center = new THREE.Vector3()
    box.getSize(size)
    box.getCenter(center)

    const s = height / Math.max(0.001, size.y)
    // 先等比缩放，再把底面与平面中心对齐到原点
    cloned.scale.multiplyScalar(s)
    cloned.position.set(-center.x * s, -box.min.y * s, -center.z * s)

    const wrap = new THREE.Group()
    wrap.name = `ark-glb:${url}`
    wrap.add(cloned)
    onReady?.(cloned)
    return wrap
  }, [scene, url, height, onReady])

  return (
    <group rotation={[0, yaw, 0]} scale={scale ?? [1, 1, 1]}>
      <primitive object={object} />
    </group>
  )
}

/** 常用 GLB 的预加载（避免每个实例各发一次请求） */
export const ARK_GLB = {
  solarBlanket: '/models/SM_SolarBlanket.glb',
  he3Excavator: '/models/SM_He3Excavator.glb',
  fusionTokamak: '/models/SM_FusionTokamak.glb',
  massDriver: '/models/SM_MassDriver.glb',
  lunaModules: '/models/SM_LunaBaseModules.glb',
  gatewayCore: '/models/nasa/gateway-core.glb',
  cargoRelay: '/models/movie/SM_Movie_CargoRelay.glb',
  dampenerBase: '/models/movie/SM_Movie_DampenerBase.glb',
  regolithPrinter: '/models/movie/SM_Movie_RegolithPrinter.glb',
  lumenPantheon: '/models/movie/SM_Movie_LumenPantheon.glb',
  baseCluster: '/models/movie/SM_Movie_BaseCluster.glb',
  navigatorHigh: '/models/SM_NavigatorStationHigh.glb',
  navigatorLow: '/models/SM_NavigatorStation.glb',
} as const

export function preloadArks(): void {
  for (const url of Object.values(ARK_GLB)) useGLTF.preload(url)
}
