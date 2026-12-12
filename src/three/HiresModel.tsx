import { useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import * as THREE from 'three'
import { useThree } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import { clone as skeletonClone } from 'three/examples/jsm/utils/SkeletonUtils.js'
import type { HiresAsset } from './hires-assets'
import { enhanceModelMaterials, sharedDetailNormal } from './studio/materialFixes'
import { applyHiresMaterialTuning } from './hiresMaterials'
import { applyHiresGhost } from './hiresGhost'

/** 归一化后的模型包围盒（宽/高/深，单位与 targetSize 一致；ground 时底部在 y=0） */
export interface NormBox {
  w: number
  h: number
  d: number
}

/**
 * HiresModel — 加载 nasa-hires 目录的高保真 glb，并做归一化。
 * 与 NasaModel 的区别：
 *  - 资源路径在 /models/nasa-hires/
 *  - 不自带自转（由展示间外层 turnRef 统一旋转）
 *  - 支持 extras：在归一化坐标系内附加程序化零件（用于给偏简单的真实模型补细节）
 *
 * 归一化关键：Box3.setFromObject 得到的是「世界坐标」包围盒，会包含外层
 * 展示台 group 的 scale；而 inner.position 是在直接父级（turnRef）坐标系设置。
 * 因此必须把世界 bbox 用父级矩阵的逆变换回「直接父级坐标系」，否则落底/居中
 * 会偏移父级 scale 倍（表现为模型悬浮或下陷）。
 */
export default function HiresModel({
  asset,
  extras,
  ghost = false,
  onReady,
}: {
  asset: HiresAsset
  extras?: (box: NormBox) => ReactNode
  /** 施工期灰模：半透明 + 去反射，用于建筑 phase 未完工 */
  ghost?: boolean
  /** 归一化完成回调（建筑级 LOD 用于确认高模已真正挂载） */
  onReady?: (box: NormBox) => void
}) {
  const innerRef = useRef<THREE.Group>(null)
  const [norm, setNorm] = useState<NormBox | null>(null)
  const onReadyRef = useRef(onReady)
  onReadyRef.current = onReady
  const gl = useThree((s) => s.gl)
  const detailNormal = useMemo(() => sharedDetailNormal(), [])
  const dir = asset.dir ?? '/models/nasa-hires'
  const { scene } = useGLTF(`${dir}/${asset.file}`, asset.draco ? '/draco/' : undefined)

  const model = useMemo(() => {
    const cloned = skeletonClone(scene)
    cloned.rotation.set(asset.rotX ?? 0, asset.rotY ?? 0, asset.rotZ ?? 0)
    // 运行时材质增强：colorSpace / anisotropy / envMapIntensity / shadow 标记，
    // 以及缺 baseColorTexture 模型的材质参数整理（不覆盖已有贴图/自发光）
    enhanceModelMaterials(cloned, {
      assetId: asset.id,
      maxAnisotropy: gl.capabilities.getMaxAnisotropy(),
      envMapIntensity: 1.08,
      detailNormal,
      detailNormalScale: 0.1,
    })
    // u01–u07 专属材质补强（按 assetId profile；未登记资产直接跳过）
    applyHiresMaterialTuning(cloned, { assetId: asset.id, detailNormal })
    cloned.updateMatrixWorld(true)
    return cloned
  }, [scene, asset, gl, detailNormal])

  /** 施工期灰模：在 model 上原地替换为私有材质，ghost 关闭时恢复 */
  useLayoutEffect(() => {
    if (!ghost) return
    const applied = applyHiresGhost(model, { assetId: asset.id })
    return () => {
      applied.restore()
      applied.dispose()
    }
  }, [model, ghost, asset.id])

  useLayoutEffect(() => {
    const inner = innerRef.current
    if (!inner) return
    inner.scale.set(1, 1, 1)
    inner.position.set(0, 0, 0)
    inner.updateMatrixWorld(true)

    // 世界 bbox → 反变换到直接父级坐标系（剔除父级 scale/平移的影响）
    const worldBox = new THREE.Box3().setFromObject(inner)
    const localBox = worldBox.clone()
    if (inner.parent) {
      inner.parent.updateMatrixWorld(true)
      const parentInv = inner.parent.matrixWorld.clone().invert()
      localBox.applyMatrix4(parentInv)
    }

    const size = new THREE.Vector3()
    const center = new THREE.Vector3()
    localBox.getSize(size)
    localBox.getCenter(center)
    const maxDim = Math.max(size.x, size.y, size.z) || 1
    const s = asset.targetSize / maxDim
    inner.scale.setScalar(s)

    if (asset.anchor === 'ground') {
      inner.position.set(-center.x * s, -localBox.min.y * s, -center.z * s)
    } else {
      inner.position.set(-center.x * s, -center.y * s, -center.z * s)
    }

    // 归一化后的真实尺寸（供 extras 定位）
    const normSize = size.clone().multiplyScalar(s)
    setNorm({ w: normSize.x, h: normSize.y, d: normSize.z })
    onReadyRef.current?.({ w: normSize.x, h: normSize.y, d: normSize.z })
  }, [model, asset.targetSize, asset.anchor])

  return (
    <group>
      <group ref={innerRef}>
        <primitive object={model} />
      </group>
      {norm && extras?.(norm)}
    </group>
  )
}
