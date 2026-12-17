/* eslint-disable react-refresh/only-export-components -- 3D 零件/工具模块：组件与常量函数同文件导出，非 HMR 边界 */
/**
 * Greebles 核心：BoxSpec 合并几何工具 + 统一材质 + 板缝/舷窗条（全库共享底座）
 * 自 Greebles.tsx 拆出（2026-12-18），对外经 Greebles.tsx 统一再导出。
 */

import * as THREE from 'three'
import { useMemo } from 'react'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'

export type BoxSpec = {
  p: [number, number, number]
  s: [number, number, number]
  r?: [number, number, number]
}

/** 多个小方块合并为一个 BufferGeometry（板缝/舷窗/桁架杆件一次画完） */
export function mergedBoxes(specs: BoxSpec[]): THREE.BufferGeometry {
  const geos = specs.map(({ p, s, r }) => {
    const g = new THREE.BoxGeometry(s[0], s[1], s[2])
    if (r) {
      g.rotateX(r[0])
      g.rotateY(r[1])
      g.rotateZ(r[2])
    }
    g.translate(p[0], p[1], p[2])
    return g
  })
  const merged = mergeGeometries(geos, false)
  geos.forEach((g) => g.dispose())
  return merged ?? new THREE.BoxGeometry(1, 1, 1)
}

/** 多段圆柱合并（管道束/桁架圆杆）；from→to 自动取向 */
export function mergedRods(
  segs: { from: [number, number, number]; to: [number, number, number]; radius: number }[],
): THREE.BufferGeometry {
  const up = new THREE.Vector3(0, 1, 0)
  const geos = segs.map(({ from, to, radius }) => {
    const a = new THREE.Vector3(...from)
    const b = new THREE.Vector3(...to)
    const dir = b.clone().sub(a)
    const len = dir.length() || 0.001
    const g = new THREE.CylinderGeometry(radius, radius, len, 6)
    const q = new THREE.Quaternion().setFromUnitVectors(up, dir.normalize())
    g.applyQuaternion(q)
    g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2)
    return g
  })
  const merged = mergeGeometries(geos, false)
  geos.forEach((g) => g.dispose())
  return merged ?? new THREE.BoxGeometry(0.05, 0.05, 0.05)
}

/** 多段矩形梁合并（桁架弦杆、斜撑、线缆桥架）；用局部 Z 轴对准 from→to */
export function mergedBeams(
  beams: { from: [number, number, number]; to: [number, number, number]; width: number; height?: number }[],
): THREE.BufferGeometry {
  const localZ = new THREE.Vector3(0, 0, 1)
  const geos = beams.map(({ from, to, width, height = width }) => {
    const a = new THREE.Vector3(...from)
    const b = new THREE.Vector3(...to)
    const dir = b.clone().sub(a)
    const len = dir.length() || 0.001
    const g = new THREE.BoxGeometry(width, height, len)
    const q = new THREE.Quaternion().setFromUnitVectors(localZ, dir.normalize())
    g.applyQuaternion(q)
    g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2)
    return g
  })
  const merged = mergeGeometries(geos, false)
  geos.forEach((g) => g.dispose())
  return merged ?? new THREE.BoxGeometry(0.05, 0.05, 0.05)
}

/** 多个带倒角盒合并；用于装甲板，避免直角高光读成塑料玩具。 */
export function mergedBeveledBoxes(specs: BoxSpec[], bevel = 0.012): THREE.BufferGeometry {
  const geos = specs.map(({ p, s, r }) => {
    const radius = Math.min(bevel, Math.min(s[0], s[1], s[2]) * 0.42)
    const g = new RoundedBoxGeometry(s[0], s[1], s[2], 1, Math.max(0.003, radius))
    if (r) {
      g.rotateX(r[0])
      g.rotateY(r[1])
      g.rotateZ(r[2])
    }
    g.translate(p[0], p[1], p[2])
    return g
  })
  const merged = mergeGeometries(geos, false)
  geos.forEach((g) => g.dispose())
  return merged ?? new THREE.BoxGeometry(1, 1, 1)
}

/* ---------------- 常用材质工厂 ---------------- */

export const SEAM_COLOR = '#161e26'

export const GLASS_WARM = '#ffd9a0'

export const GLASS_COOL = '#bfefff'

/** 把颜色提亮 k 倍（HDR，值可 >1 以触发 Bloom），用于全息发光元素 */
export function brightColor(color: string, k: number): THREE.Color {
  return new THREE.Color(color).multiplyScalar(k)
}

export function seamMaterial() {
  return <meshStandardMaterial color={SEAM_COLOR} roughness={0.85} metalness={0.35} />
}

/* ---------------- 结构细节组件 ---------------- */

/** 圆柱面竖向板缝带（装甲板分段感，流浪地球硬表面语言） */
export function SeamBand({
  radius,
  y = 0,
  height,
  count = 12,
  width = 0.05,
  depth = 0.035,
  offset = 0,
}: {
  radius: number
  y?: number
  height: number
  count?: number
  width?: number
  depth?: number
  offset?: number
}) {
  const geo = useMemo(() => {
    const specs: BoxSpec[] = []
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + offset
      specs.push({
        p: [Math.cos(a) * (radius + depth / 2), y, Math.sin(a) * (radius + depth / 2)],
        s: [depth, height, width],
        r: [0, -a, 0],
      })
    }
    return mergedBoxes(specs)
  }, [radius, y, height, count, width, depth, offset])
  return (
    <mesh geometry={geo} raycast={() => null}>
      {seamMaterial()}
    </mesh>
  )
}

/** 环形舷窗排（一圈发光小窗，单 mesh） */
export function WindowBand({
  radius,
  y,
  count = 16,
  w = 0.13,
  h = 0.08,
  color = GLASS_WARM,
  opacity = 0.9,
}: {
  radius: number
  y: number
  count?: number
  w?: number
  h?: number
  color?: string
  opacity?: number
}) {
  const geo = useMemo(() => {
    const specs: BoxSpec[] = []
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2
      specs.push({
        p: [Math.cos(a) * radius, y, Math.sin(a) * radius],
        s: [0.02, h, w],
        r: [0, -a, 0],
      })
    }
    return mergedBoxes(specs)
  }, [radius, y, count, w, h])
  return (
    <mesh geometry={geo} raycast={() => null}>
      <meshBasicMaterial color={color} transparent opacity={opacity} />
    </mesh>
  )
}

/** 直线舷窗排（沿 X 轴排布，舱段/厂房用） */
export function WindowRow({
  count,
  spacing,
  y,
  z,
  w = 0.16,
  h = 0.1,
  color = GLASS_WARM,
  opacity = 0.9,
  rotY = 0,
}: {
  count: number
  spacing: number
  y: number
  z: number
  w?: number
  h?: number
  color?: string
  opacity?: number
  rotY?: number
}) {
  const geo = useMemo(() => {
    const specs: BoxSpec[] = []
    const x0 = -((count - 1) / 2) * spacing
    for (let i = 0; i < count; i++) {
      specs.push({ p: [x0 + i * spacing, y, z], s: [w, h, 0.03], r: [0, rotY, 0] })
    }
    return mergedBoxes(specs)
  }, [count, spacing, y, z, w, h, rotY])
  return (
    <mesh geometry={geo} raycast={() => null}>
      <meshBasicMaterial color={color} transparent opacity={opacity} />
    </mesh>
  )
}
