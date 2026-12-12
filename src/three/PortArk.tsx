/**
 * PortArk —— 港区 1:1 建筑（GLB 直挂）
 * =================================================================
 * 原文件丢失。EarthPortIsland 的 BuildingNode 调用契约：
 *   <PortArk b={b} model={model} />
 *   b: PortBuilding（局部平面坐标 x/z、尺寸、yaw、shape）
 *   model: PortBuildingModel（glb / footprint / triBudget / parts）
 *
 * 实现：GLB 按 Blender 口径（1u=1m、Y-up、底面 y=0、前脸 +Z）直接挂，
 * 只做实例克隆与 yaw 旋转；加载期由调用方的 Suspense fallback 顶上原语。
 * 若实测包围盒与 footprint 偏差 >25%，按高度做一次等比校正并写 userData，
 * 方便以后体检（不改变碰撞：碰撞权威始终是 PORT_BUILDINGS.size）。
 */
import { useMemo } from 'react'
import * as THREE from 'three'
import { useGLTF } from '@react-three/drei'
import { clone as skeletonClone } from 'three/examples/jsm/utils/SkeletonUtils.js'
import type { PortBuilding } from './earthPortLayout'
import type { PortBuildingModel } from './portBuildingModels'

export default function PortArk({ b, model }: { b: PortBuilding; model: PortBuildingModel }) {
  const { scene } = useGLTF(model.glb)

  const object = useMemo(() => {
    const cloned = skeletonClone(scene)
    cloned.updateMatrixWorld(true)

    const box = new THREE.Box3().setFromObject(cloned)
    const size = new THREE.Vector3()
    box.getSize(size)
    const targetH = model.footprint[1]
    if (size.y > 0.01) {
      const dev = Math.abs(size.y - targetH) / targetH
      if (dev > 0.25) {
        const s = targetH / size.y
        cloned.scale.multiplyScalar(s)
        cloned.updateMatrixWorld(true)
        const box2 = new THREE.Box3().setFromObject(cloned)
        cloned.position.y -= box2.min.y
        cloned.userData.__portCorrection = s
      }
    }
    return cloned
  }, [scene, model])

  return (
    <group
      name={`port-ark-${b.id}`}
      position={[b.x, 0, b.z]}
      rotation={[0, b.yaw, 0]}
      userData={{
        portBuilding: b.id,
        portGlb: model.glb,
        portTriBudget: model.triBudget,
      }}
    >
      <primitive object={object} />
    </group>
  )
}
