/* eslint-disable react-refresh/only-export-components -- 3D 零件/工具模块：组件与常量函数同文件导出，非 HMR 边界 */
/**
 * ModelWrapper —— 外部 GLB 的统一接入层（2026-12-12 重写）
 * ---------------------------------------------------------------
 * 原文件在 E 盘坏块中丢失，本版按现有 20+ 处调用点的契约重写：
 *
 *   <ModelWrapper
 *     url="/models/xxx.glb"        // 必填
 *     position={[x, z]}            // 两元按地形贴地，三元按世界坐标
 *     targetSize={12}              // 归一化后最长边尺寸（米）
 *     rotY / rotX                  // 朝向
 *     yOverride                    // 覆盖贴地高度
 *     assetId                      // 碰撞注册与去重 id
 *     collision="circle"|"none"    // 自动注册圆足迹
 *     interactLabel                // 挂到 userData，供 WalkInteractProbe 读取
 *     variant="full"|"lod"         // 仅影响材质降级（此处保留）
 *     fit / anchor / offset        // 归一化方式与局部偏移
 *     onReady(scene)               // 加载并归一化完成回调
 *   />
 *
 * 约束：R3F 声明式写法；不可 import game 层；不引入物理引擎。
 */
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useGLTF } from '@react-three/drei'
import { clone as skeletonClone } from 'three/examples/jsm/utils/SkeletonUtils.js'
import { collisionRegistry } from './collisionRegistry'
import { mergeStaticByMaterial } from './mergeStaticByMaterial'
import { heightAt } from './terrainMath'

export type ModelCollision = 'circle' | 'none'
export type ModelAnchor = 'base' | 'ground' | 'center'
export type ModelFit = 'max' | 'height' | 'width'
export type ModelVariant = 'full' | 'lod'

export interface ModelWrapperProps {
  url: string
  position: [number, number] | [number, number, number]
  targetSize?: number
  rotY?: number
  rotX?: number
  yOverride?: number
  assetId?: string
  collision?: ModelCollision
  interactLabel?: string
  variant?: ModelVariant
  fit?: ModelFit
  anchor?: ModelAnchor
  offset?: [number, number, number]
  /** 加载并归一化完成：LunaBaseExternal 需要 (variant, group) 两参 */
  onReady?: (variant: ModelVariant, object: THREE.Object3D) => void
  /**
   * 阶段 BU：归一化之后、onReady 之前，把模型里的静态 Mesh 按材质分桶合并（省 draw call）。
   * 仅适用于无动画 / 无按 mesh 名取值的静态资产；默认关闭。
   */
  mergeStatic?: boolean
  /** 兼容旧调用：额外的 args 透传（当前未使用） */
  args?: unknown
}

const clampScale = (n: number) => (Number.isFinite(n) && n > 0 ? n : 1)

export default function ModelWrapper({
  url,
  position,
  targetSize = 1,
  rotY = 0,
  rotX = 0,
  yOverride,
  assetId,
  collision = 'circle',
  interactLabel,
  variant = 'full',
  fit = 'max',
  anchor = 'base',
  offset = [0, 0, 0],
  onReady,
  mergeStatic = false,
}: ModelWrapperProps) {
  const gltf = useGLTF(url)
  const groupRef = useRef<THREE.Group>(null)

  /** 克隆 + 归一化：最长边缩到 targetSize，XZ 居中，Y 按 anchor 落地 */
  const prepared = useMemo(() => {
    // §本轮站内精修：带 SkinnedMesh 的模型（worker.glb 等）不能用 Object3D.clone —
    // 克隆体会继续引用原 gltf.scene 的骨架，蒙皮网格按原始世界坐标/原始比例渲染
    // （表现为气闸走廊里站着一个 6 倍大的低模人）。SkeletonUtils.clone 会重建骨架
    // 并重新绑定，之后 root.scale / position 才真正生效。
    const root = skeletonClone(gltf.scene)
    root.updateMatrixWorld(true)
    const box = new THREE.Box3().setFromObject(root)
    const size = new THREE.Vector3()
    box.getSize(size)
    const raw = fit === 'height' ? size.y : fit === 'width' ? Math.max(size.x, size.z) : Math.max(size.x, size.y, size.z)
    const scale = targetSize / clampScale(raw)

    root.scale.setScalar(scale)
    root.updateMatrixWorld(true)

    const scaled = new THREE.Box3().setFromObject(root)
    const center = new THREE.Vector3()
    scaled.getCenter(center)
    // 水平居中；竖直：base → 底面贴 0，center → 体心贴 0
    const yShift = anchor === 'center' ? -center.y : -scaled.min.y
    root.position.set(-center.x, yShift, -center.z)

    if (variant === 'lod') {
      root.traverse((o) => {
        const mesh = o as THREE.Mesh
        if (mesh.isMesh) mesh.castShadow = false
      })
    }

    // 阶段 BU：静态件按材质分桶合并（必须在 onReady 之前——月壤尘化 / 材质改写按 mesh 遍历）
    if (mergeStatic) mergeStaticByMaterial(root)

    return { root, footprint: Math.max(size.x, size.z) * scale }
  }, [gltf, targetSize, fit, anchor, variant, mergeStatic])

  // 世界落点
  const world = useMemo<[number, number, number]>(() => {
    if (position.length === 3) return position
    const [x, z] = position
    const y = yOverride ?? heightAt(x, z)
    return [x, y, z]
  }, [position, yOverride])

  // 碰撞注册（圆足迹）——卸载/换 id 时幂等注销
  useEffect(() => {
    if (collision === 'none') return
    const id = assetId ?? url
    const [x, , z] = world
    collisionRegistry.register({ id, x, z, r: Math.max(0.25, prepared.footprint * 0.45) })
    return () => collisionRegistry.unregister(id)
  }, [assetId, url, collision, world, prepared.footprint])

  // 交互标签：写进 userData，供 WalkInteractProbe 遍历拾取
  useEffect(() => {
    const g = groupRef.current
    if (!g) return
    g.userData.interactLabel = interactLabel ?? null
  }, [interactLabel])

  useEffect(() => {
    onReady?.(variant, prepared.root)
  }, [onReady, prepared.root, variant])

  return (
    <group ref={groupRef} position={world} rotation={[rotX, rotY, 0]} name={assetId}>
      <group position={offset}>
        <primitive object={prepared.root} />
      </group>
    </group>
  )
}

/** 预加载（供场景 isCurrent 分支提前热身） */
export const preloadModel = (url: string) => useGLTF.preload(url)
