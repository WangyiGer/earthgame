import * as THREE from 'three'
import { useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { HoloScanRing, EnergyFlow, EnergyRing } from '../models/Greebles'

/**
 * TechAura — 科技感全息光环（自动测量，统一包装）
 * ----------------------------------------------------------------
 * 包裹任意模型，自动测量其包围盒（转换到本组件的本地坐标，剔除
 * 外层 PLATFORM_TOP 偏移与 FitGroup 缩放），然后智能布置：
 *   - HoloScanRing：水平全息扫描环，在模型外上下移动（所有形状适用）。
 *   - EnergyFlow：模型表面上升的能量光点流（仅高耸模型 h>w 时启用）。
 *
 * 注意：必须随模型重挂载（ModelShowroom 用 key={defId}），否则
 * 会保留上一个模型的测量尺寸。
 *
 * 可通过 bounds 覆盖测量范围（用于有光柱/喷流的模型，把全息限制在实体塔身）。
 */

const _tmp = new THREE.Box3()

/** 测量模型结构包围盒（跳过 Points/Line/Sprite 粒子与标签），返回世界坐标 */
function measureStructure(root: THREE.Object3D): THREE.Box3 {
  root.updateMatrixWorld(true)
  const box = new THREE.Box3()
  root.traverse((obj) => {
    const o = obj as THREE.Mesh & { isPoints?: boolean; isLine?: boolean; isSprite?: boolean; isMesh?: boolean }
    if (o.isPoints || o.isLine || o.isSprite) return
    if (!o.isMesh || !o.geometry) return
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox()
    const bb = o.geometry.boundingBox
    if (!bb) return
    _tmp.copy(bb).applyMatrix4(o.matrixWorld)
    box.union(_tmp)
  })
  return box
}

export interface AuraBounds {
  radius?: number
  y0?: number
  y1?: number
  flow?: boolean
}

interface Dims {
  minY: number
  maxY: number
  halfW: number
  h: number
}

export default function TechAura({
  children,
  color,
  enableScan = true,
  enableFlow = 'auto',
  bounds,
}: {
  children: ReactNode
  color: string
  enableScan?: boolean
  /** auto：仅高耸模型启用流光点 */
  enableFlow?: 'auto' | boolean
  /** 覆盖测量范围（本地坐标，用于有光柱的模型） */
  bounds?: AuraBounds
}) {
  const rootRef = useRef<THREE.Group>(null)
  const measureRef = useRef<THREE.Group>(null)
  const [dims, setDims] = useState<Dims | null>(null)

  // 子组件的 useLayoutEffect 先于父组件 FitGroup 执行，
  // 此时 FitGroup 尚未应用缩放（scale=1）。
  useLayoutEffect(() => {
    const g = measureRef.current
    const root = rootRef.current
    if (!g || !root) return
    root.updateMatrixWorld(true)
    const worldBox = measureStructure(g)
    if (worldBox.isEmpty()) return
    // 转换到本组件根的本地坐标（剔除 PLATFORM_TOP 等外层偏移）
    const localBox = worldBox.clone().applyMatrix4(root.matrixWorld.clone().invert())
    const size = new THREE.Vector3()
    localBox.getSize(size)
    const halfW = Math.max(size.x, size.z) / 2
    const result: Dims = {
      minY: localBox.min.y,
      maxY: localBox.max.y,
      halfW,
      h: size.y,
    }
    setDims(result)
    if (import.meta.env.DEV) {
      ;(window as unknown as { __auraDims?: unknown }).__auraDims = result
    }
  }, [])

  const showFlow = useMemo(() => {
    if (bounds?.flow !== undefined) return bounds.flow
    if (!dims) return false
    if (enableFlow === 'auto') return dims.h > dims.halfW * 2 * 1.2
    return enableFlow
  }, [dims, enableFlow, bounds])

  if (!dims) {
    return (
      <group ref={rootRef}>
        <group ref={measureRef}>{children}</group>
      </group>
    )
  }

  // 自动范围（本地坐标），bounds 可覆盖
  const autoY0 = dims.minY + Math.max(0.15, dims.h * 0.06)
  const autoY1 = dims.maxY - Math.max(0.15, dims.h * 0.06)
  const scanRadius = bounds?.radius ?? dims.halfW + 0.16
  const y0 = bounds?.y0 ?? autoY0
  const y1 = bounds?.y1 ?? autoY1
  const flowRadius = Math.max(0.3, (bounds?.radius ?? dims.halfW) * 0.94)
  const spanH = y1 - y0
  const flowCount = Math.round(THREE.MathUtils.clamp(spanH * 6, 16, 40))
  // 固定能量环：高耸模型放基座上方（注入环），矮模型放顶部（冠环）
  const ringY = showFlow ? y0 + spanH * 0.14 : y1
  const ringTube = Math.max(0.014, scanRadius * 0.012)

  return (
    <group ref={rootRef}>
      <group ref={measureRef}>{children}</group>
      {enableScan && (
        <HoloScanRing radius={scanRadius} y0={y0} y1={y1} speed={0.5} color={color} ticks={Math.round(scanRadius * 14)} />
      )}
      {/* 固定脉冲能量环（区别于移动扫描环） */}
      <EnergyRing radius={scanRadius * 0.98} y={ringY} tube={ringTube} color={color} opacity={0.7} />
      {showFlow && (
        <EnergyFlow
          radius={flowRadius}
          y0={y0}
          y1={y1}
          count={flowCount}
          color="#aef2ff"
          size={THREE.MathUtils.clamp(spanH * 0.018, 0.04, 0.08)}
          speed={0.5}
          spin={0.5}
        />
      )}
    </group>
  )
}
