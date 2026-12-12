import { useMemo } from 'react'
import * as THREE from 'three'
import { useGLTF } from '@react-three/drei'
import { clone as skeletonClone } from 'three/examples/jsm/utils/SkeletonUtils.js'

/**
 * 太空电梯锚地 · 冰原工业场坪（成品 GLB，Blender 程序化生成）
 * ----------------------------------------------------------------
 * SM_ElevatorGround.glb 与游戏单位 1:1：球冠 R=8.04 半径 4.5（与 sinkY 曲率一致），
 * 2048² 场坪贴图一图流：冰原基底（fbm+裂纹+雪斑）/ 放射大道×7 / 环场路×2 /
 * 混凝土场坪（中央+六主建筑+港区）/ 黄虚线 / 车辙履带痕 / 工业污渍 / 碎石×42 / 警示柱×24。
 * 在 <SurfacePlaced> 本地坐标系原点直接放置（无变换）。
 */

const GLB_URL = '/models/SM_ElevatorGround.glb'

function GroundBody() {
  const { scene } = useGLTF(GLB_URL)
  const model = useMemo(() => {
    const cloned = skeletonClone(scene)
    cloned.traverse((o) => {
      const mesh = o as THREE.Mesh
      if (!mesh.isMesh) return
      mesh.receiveShadow = true
      mesh.castShadow = mesh.name.includes('Rock')
    })
    return cloned
  }, [scene])
  return <primitive object={model} />
}

export default function ElevatorGround() {
  return <GroundBody />
}

