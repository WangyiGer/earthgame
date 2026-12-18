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
import { SnowDome, SnowEave } from './portUegSnow'
import { getGlbWeatherMaps } from './portUegKit'

/** GLB 建筑里需要风化乘色的 PRT 材质（保留窗带/发光/信标/全息不脏） */
const WEATHERED_PRT = new Set([
  'PRT_WhiteArmor',
  'PRT_ConcreteArmor',
  'PRT_DarkMetal',
  'PRT_WarningHazard',
])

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
    // 白墙 / 混凝土 / 深色金属 / 警示件：乘色叠雨雪流痕、锈斑与近地结霜（GLB 自带 TEXCOORD_0，无贴图），
    // 同时挂配对独立法线 / 粗糙度贴图（共享同一组纹理，不按建筑复制）
    const weather = getGlbWeatherMaps()
    const matCache = new Map<THREE.Material, THREE.Material>()
    if (weather) {
      cloned.traverse((child) => {
        const mesh = child as THREE.Mesh
        if (!mesh.isMesh || !mesh.material) return
        const src = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material) as THREE.MeshStandardMaterial
        if (!src || !WEATHERED_PRT.has(src.name) || src.map) return
        let next = matCache.get(src)
        if (!next) {
          const diff = src.clone()
          diff.map = weather.map
          diff.normalMap = weather.normalMap
          diff.normalScale = new THREE.Vector2(0.75, 0.75)
          diff.roughnessMap = weather.roughnessMap
          diff.needsUpdate = true
          next = diff
          matCache.set(src, next)
        }
        mesh.material = next
      })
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
      {/* 冰封港区冬季细节：GLB 机库檐口（实测檐高≈9.6m、前脸 z≈10m）与棚屋双坡檐口（≈7.3m）积雪冰挂 */}
      {b.kind === 'airlock' && (
        <SnowEave w={12.8} d={10.2} y={9.3} seed={47} icicles={26} lumps={7} />
      )}
      {b.kind === 'dome' && (
        <SnowDome
          rx={b.size[0] / 2 - 0.05}
          ry={Math.max(4, b.size[1] - 3.95)}
          baseY={4.05}
          cap={b.id === 'dome-a' ? 0.24 : 0.26}
          seed={b.id === 'dome-a' ? 51 : 53}
        />
      )}
      {b.kind === 'hangar' && (
        <SnowEave w={b.size[0] + 0.6} d={b.size[2] + 2.2} y={9.62} seed={41} icicles={24} lumps={8} side={-1} />
      )}
      {b.kind === 'shed' && (
        <SnowEave w={b.size[0] + 0.5} d={b.size[2] + 0.6} y={7.35} seed={43} icicles={16} lumps={6} />
      )}
    </group>
  )
}
