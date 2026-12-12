import { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame, useThree } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import { clone as skeletonClone } from 'three/examples/jsm/utils/SkeletonUtils.js'
import type { NasaAsset } from './nasa-assets'
import { enhanceModelMaterials, sharedDetailNormal } from './studio/materialFixes'

/**
 * NasaModel — 加载 NASA 官方 glb，并做归一化（NASA 模型尺度/朝向/原点不统一）：
 *  1. 用 SkeletonUtils.clone 独占克隆（正确处理 SkinnedMesh/共享节点）
 *  2. 应用每模型配置的朝向校正（rotX/Y/Z）
 *  3. 按最长边缩放到 targetSize
 *  4. anchor=center 几何中心对齐原点（悬浮）；anchor=ground 底部落在 y=0（站立/着陆）
 *
 * 外层 <group> 的原点即归一化基准（center 时是模型中心；ground 时是模型脚下台面）。
 * 自转加在外层 spinRef，初始角度由 initialSpinY 决定，不影响归一化计算。
 *
 * 重要：朝向校正以 GLTFLoader 加载后的真实包围盒为准（three 已是 Y-up），
 * 不要用脚本直读 glb 节点的 bbox——NASA 老模型直读节点会呈现 Z-up 误导。
 */
export default function NasaModel({
  asset,
  spin = true,
  spinSpeed = 0.3,
}: {
  asset: NasaAsset
  spin?: boolean
  spinSpeed?: number
}) {
  const spinRef = useRef<THREE.Group>(null)
  const innerRef = useRef<THREE.Group>(null)
  const gl = useThree((s) => s.gl)
  const detailNormal = useMemo(() => sharedDetailNormal(), [])
  const { scene } = useGLTF(`/models/nasa/${asset.file}`)

  // SkeletonUtils.clone 是 GLTF 克隆的标准做法；材质/贴图共享（只读无碍）
  const model = useMemo(() => {
    const cloned = skeletonClone(scene)
    cloned.rotation.set(asset.rotX ?? 0, asset.rotY ?? 0, asset.rotZ ?? 0)
    enhanceModelMaterials(cloned, {
      assetId: asset.id,
      maxAnisotropy: gl.capabilities.getMaxAnisotropy(),
      envMapIntensity: 1.05,
      detailNormal,
      detailNormalScale: 0.1,
    })
    cloned.updateMatrixWorld(true)
    return cloned
  }, [scene, asset, gl, detailNormal])

  // 初始自转角度（换模型时重置）
  useLayoutEffect(() => {
    if (spinRef.current) spinRef.current.rotation.y = asset.initialSpinY ?? 0
  }, [asset.id, asset.initialSpinY])

  // 计算包围盒并归一化（校正旋转已在 model 上，setFromObject 会计入）
  useLayoutEffect(() => {
    const inner = innerRef.current
    if (!inner) return
    inner.scale.set(1, 1, 1)
    inner.position.set(0, 0, 0)
    inner.updateMatrixWorld(true)

    // 世界 bbox → 反变换到直接父级（spinRef）坐标系，剔除外层 scale/平移影响
    const worldBox = new THREE.Box3().setFromObject(inner)
    const box = worldBox.clone()
    if (inner.parent) {
      inner.parent.updateMatrixWorld(true)
      const parentInv = inner.parent.matrixWorld.clone().invert()
      box.applyMatrix4(parentInv)
    }
    const size = new THREE.Vector3()
    const center = new THREE.Vector3()
    box.getSize(size)
    box.getCenter(center)
    const maxDim = Math.max(size.x, size.y, size.z) || 1
    const s = asset.targetSize / maxDim
    inner.scale.setScalar(s)

    if (asset.anchor === 'ground') {
      // xz 居中，底部落在 y=0
      inner.position.set(-center.x * s, -box.min.y * s, -center.z * s)
    } else {
      // 几何中心对齐原点
      inner.position.set(-center.x * s, -center.y * s, -center.z * s)
    }
  }, [model, asset.targetSize, asset.anchor])

  useFrame((state) => {
    if (spin && spinRef.current) {
      spinRef.current.rotation.y += state.clock.getDelta() * spinSpeed
    }
  })

  return (
    <group ref={spinRef}>
      <group ref={innerRef}>
        <primitive object={model} />
      </group>
    </group>
  )
}
