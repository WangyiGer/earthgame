import { useMemo } from 'react'
import * as THREE from 'three'
import { useGLTF } from '@react-three/drei'
import { clone as skeletonClone } from 'three/examples/jsm/utils/SkeletonUtils.js'

/**
 * 太空电梯锚地 · PUBG 式大地形（成品 GLB，Blender 程序化生成）
 * ----------------------------------------------------------------
 * SM_ElevatorTerrain.glb 1:1 游戏单位：r1.5-4.5 环带地形，3 团高斯山群
 * （ridged 山脊+热力侵蚀）、弯曲环山公路、放射大道延长、台地×2/冰湖、
 * splat 分区贴图（坡度岩石/高程雪帽/低洼冰面/沥青路+黄线）、碎石冰岩×70。
 * 与 ElevatorGround（内圈场坪）衔接：内缘 r1.5-1.75 平滑归零。
 */
const GLB_URL = '/models/SM_ElevatorTerrain.glb'

function TerrainBody() {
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

export default function ElevatorTerrain() {
  return <TerrainBody />
}

