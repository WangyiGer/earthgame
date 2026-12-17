/* eslint-disable react-refresh/only-export-components -- 3D 零件/工具模块：组件与常量函数同文件导出，非 HMR 边界 */
/**
 * Greebles 结构件：桁架 / 格构塔 / 散热片 / 栈道 / 检修环 / 梯 / 线槽 / 径向桁架 / 环甲 / 管道
 * 自 Greebles.tsx 拆出（2026-12-18），对外经 Greebles.tsx 统一再导出。
 */

import * as THREE from 'three'
import { useMemo } from 'react'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { surface } from '../materials/palette'
import { hardSurfaceProps } from '../materials/industrialTextures'
import type { BoxSpec } from './greebleCore'
import { mergedBeams, mergedBeveledBoxes, mergedBoxes } from './greebleCore'

/** X 形桁架梁（沿 X 轴，上下弦杆 + 斜撑，单 mesh） */
export function TrussBeam({
  length,
  height = 0.14,
  width = 0.1,
  segments = 4,
  color = '#35455a',
}: {
  length: number
  height?: number
  width?: number
  segments?: number
  color?: string
}) {
  const geo = useMemo(() => {
    const specs: BoxSpec[] = []
    const half = length / 2
    // 上下弦杆
    specs.push({ p: [0, height / 2, 0], s: [length, height * 0.22, width] })
    specs.push({ p: [0, -height / 2, 0], s: [length, height * 0.22, width] })
    // 斜撑
    const segLen = length / segments
    const diag = Math.hypot(segLen, height)
    const ang = Math.atan2(height, segLen)
    for (let i = 0; i < segments; i++) {
      const x = -half + segLen * (i + 0.5)
      specs.push({ p: [x, 0, 0], s: [diag, height * 0.16, width * 0.7], r: [0, 0, ang] })
      specs.push({ p: [x, 0, 0], s: [diag, height * 0.16, width * 0.7], r: [0, 0, -ang] })
      // 竖杆
      specs.push({ p: [-half + segLen * i, 0, 0], s: [height * 0.16, height, width * 0.7] })
    }
    specs.push({ p: [half, 0, 0], s: [height * 0.16, height, width * 0.7] })
    return mergedBoxes(specs)
  }, [length, height, width, segments])
  return (
    <mesh geometry={geo} raycast={() => null}>
      <meshStandardMaterial {...surface('steelMid', { color })} />
    </mesh>
  )
}

/** 四棱桁架塔（天线/支架：立杆 + 横档 + 斜撑，单 mesh） */
export function LatticeTower({
  height,
  baseR = 0.22,
  topR = 0.1,
  color = '#39454f',
}: {
  height: number
  baseR?: number
  topR?: number
  color?: string
}) {
  const geo = useMemo(() => {
    const specs: BoxSpec[] = []
    const tiers = Math.max(2, Math.round(height / 0.32))
    for (let i = 0; i <= tiers; i++) {
      const t = i / tiers
      const y = t * height
      const r = baseR + (topR - baseR) * t
      // 四角立杆（用小方块逐段近似，便于合并）
      for (let c = 0; c < 4; c++) {
        const a = (c / 4) * Math.PI * 2 + Math.PI / 4
        const nextT = (i + 1) / tiers
        const r2 = baseR + (topR - baseR) * Math.min(1, nextT)
        const dy = Math.min(height, (i + 1) * height / tiers) - y
        const midR = (r + r2) / 2
        const tilt = Math.atan2(r - r2, dy || 0.001)
        if (i < tiers) {
          specs.push({
            p: [Math.cos(a) * midR, y + dy / 2, Math.sin(a) * midR],
            s: [0.035, dy * 1.02, 0.035],
            r: [0, -a, tilt],
          })
        }
        // 横档
        specs.push({ p: [Math.cos(a) * r, y, Math.sin(a) * r], s: [0.03, 0.03, 0.03] })
      }
      // 环形横撑
      if (i < tiers) {
        for (let c = 0; c < 4; c++) {
          const a1 = (c / 4) * Math.PI * 2 + Math.PI / 4
          const a2 = ((c + 1) / 4) * Math.PI * 2 + Math.PI / 4
          const x1 = Math.cos(a1) * r, z1 = Math.sin(a1) * r
          const x2 = Math.cos(a2) * r, z2 = Math.sin(a2) * r
          const len = Math.hypot(x2 - x1, z2 - z1)
          specs.push({
            p: [(x1 + x2) / 2, y, (z1 + z2) / 2],
            s: [len, 0.022, 0.022],
            r: [0, -Math.atan2(z2 - z1, x2 - x1), 0],
          })
        }
      }
    }
    return mergedBoxes(specs)
  }, [height, baseR, topR])
  return (
    <mesh geometry={geo} raycast={() => null}>
      <meshStandardMaterial {...surface('steelMid', { color })} />
    </mesh>
  )
}

/** 散热鳍片组（并排薄板，单 mesh） */
export function RadiatorBank({
  position = [0, 0, 0],
  count = 6,
  w = 0.55,
  h = 0.38,
  gap = 0.1,
  color = '#93a3b3',
  glow,
}: {
  position?: [number, number, number]
  count?: number
  w?: number
  h?: number
  gap?: number
  color?: string
  glow?: string
}) {
  const geo = useMemo(() => {
    const specs: BoxSpec[] = []
    const x0 = -((count - 1) / 2) * gap
    for (let i = 0; i < count; i++) {
      specs.push({ p: [x0 + i * gap, 0, 0], s: [0.035, h, w] })
    }
    // 联箱
    specs.push({ p: [0, h / 2 + 0.03, 0], s: [count * gap + 0.1, 0.06, 0.08] })
    return mergedBoxes(specs)
  }, [count, w, h, gap])
  return (
    <group position={position}>
      <mesh geometry={geo} raycast={() => null}>
        <meshStandardMaterial {...surface('metal', { color })} />
      </mesh>
      {glow && (
        <mesh position={[0, 0, 0]} raycast={() => null}>
          <boxGeometry args={[count * gap, h * 0.82, w * 1.02]} />
          <meshBasicMaterial color={glow} transparent opacity={0.12} />
        </mesh>
      )}
    </group>
  )
}

/** 检修环平台（一圈步道 + 栏杆立柱，单 mesh） */
export function Catwalk({
  radius,
  y,
  postCount = 18,
  railHeight = 0.12,
  color = '#39454f',
}: {
  radius: number
  y: number
  postCount?: number
  railHeight?: number
  color?: string
}) {
  const geo = useMemo(() => {
    const specs: BoxSpec[] = []
    for (let i = 0; i < postCount; i++) {
      const a = (i / postCount) * Math.PI * 2
      specs.push({
        p: [Math.cos(a) * radius, y + railHeight / 2, Math.sin(a) * radius],
        s: [0.025, railHeight, 0.025],
      })
    }
    // 栏杆圈（用 24 段直杆近似圆环）
    const railSegs = 24
    for (let i = 0; i < railSegs; i++) {
      const a1 = (i / railSegs) * Math.PI * 2
      const a2 = ((i + 1) / railSegs) * Math.PI * 2
      const x1 = Math.cos(a1) * radius, z1 = Math.sin(a1) * radius
      const x2 = Math.cos(a2) * radius, z2 = Math.sin(a2) * radius
      const len = Math.hypot(x2 - x1, z2 - z1)
      specs.push({
        p: [(x1 + x2) / 2, y + railHeight, (z1 + z2) / 2],
        s: [len, 0.02, 0.02],
        r: [0, -Math.atan2(z2 - z1, x2 - x1), 0],
      })
    }
    return mergedBoxes(specs)
  }, [radius, y, postCount, railHeight])
  return (
    <>
      {/* 步道环 */}
      <mesh position={[0, y, 0]} rotation={[Math.PI / 2, 0, 0]} raycast={() => null}>
        <torusGeometry args={[radius, 0.055, 6, 36]} />
        <meshStandardMaterial {...surface('steelDark')} />
      </mesh>
      <mesh geometry={geo} raycast={() => null}>
        <meshStandardMaterial {...surface('steelMid', { color })} />
      </mesh>
    </>
  )
}

/**
 * MaintenanceRing — 巨构外围维修环廊
 * ------------------------------------------------------------
 * 不是「一圈细栏杆」：带厚度的分段倒角步道 + 内外两圈护栏 +
 * 支撑立柱/斜撑合并为一个静态结构。它把模型脚边的人类尺度
 * 直接读成「维修工在环廊上走」，是巨物感最便宜也最有效的一招。
 */
export function MaintenanceRing({
  radius,
  y,
  width = 0.22,
  thickness = 0.045,
  postCount = 24,
  railHeight = 0.32,
  supportCount = 12,
  supportHeight = 0.9,
  segmentCount = 40,
  color = '#6f7c85',
  deckColor = '#78848c',
}: {
  radius: number
  y: number
  width?: number
  thickness?: number
  postCount?: number
  railHeight?: number
  supportCount?: number
  supportHeight?: number
  segmentCount?: number
  color?: string
  deckColor?: string
}) {
  const deckGeo = useMemo(() => {
    const specs: BoxSpec[] = []
    const arc = (Math.PI * 2 * radius) / segmentCount
    for (let i = 0; i < segmentCount; i++) {
      const a = (i / segmentCount) * Math.PI * 2
      specs.push({
        p: [Math.cos(a) * radius, y, Math.sin(a) * radius],
        s: [arc * 0.965, thickness, width],
        // 局部 X 对准切线、局部 Z 对准径向
        r: [0, -Math.PI / 2 - a, 0],
      })
    }
    return mergedBeveledBoxes(specs, 0.008)
  }, [radius, y, width, thickness, segmentCount])

  const structureGeo = useMemo(() => {
    const boxes: BoxSpec[] = []
    const beams: { from: [number, number, number]; to: [number, number, number]; width: number; height?: number }[] = []
    // 内外两圈立柱
    for (let i = 0; i < postCount; i++) {
      const a = (i / postCount) * Math.PI * 2
      for (const rr of [radius - width * 0.38, radius + width * 0.38]) {
        boxes.push({
          p: [Math.cos(a) * rr, y + thickness / 2 + railHeight / 2, Math.sin(a) * rr],
          s: [0.022, railHeight, 0.022],
        })
      }
    }
    // 内外扶手：用 40 段短梁拼成圆环
    const railSegs = 40
    for (let i = 0; i < railSegs; i++) {
      const a1 = (i / railSegs) * Math.PI * 2
      const a2 = ((i + 1) / railSegs) * Math.PI * 2
      for (const rr of [radius - width * 0.38, radius + width * 0.38]) {
        const x1 = Math.cos(a1) * rr
        const z1 = Math.sin(a1) * rr
        const x2 = Math.cos(a2) * rr
        const z2 = Math.sin(a2) * rr
        const len = Math.hypot(x2 - x1, z2 - z1)
        const a = Math.atan2(z2 - z1, x2 - x1)
        boxes.push({
          p: [(x1 + x2) / 2, y + thickness / 2 + railHeight, (z1 + z2) / 2],
          s: [len, 0.018, 0.018],
          r: [0, -a, 0],
        })
      }
    }
    // 支撑：立柱 + 径向斜撑，全部合并
    for (let i = 0; i < supportCount; i++) {
      const a = (i / supportCount) * Math.PI * 2 + Math.PI / supportCount
      const x = Math.cos(a) * radius
      const z = Math.sin(a) * radius
      boxes.push({ p: [x, y - supportHeight / 2, z], s: [0.045, supportHeight, 0.045] })
      const innerX = Math.cos(a) * (radius - width * 1.4)
      const innerZ = Math.sin(a) * (radius - width * 1.4)
      beams.push({
        from: [innerX, y - supportHeight, innerZ],
        to: [x, y - thickness, z],
        width: 0.04,
        height: 0.04,
      })
    }
    const boxGeo = mergedBoxes(boxes)
    const beamGeo = mergedBeams(beams)
    const merged = mergeGeometries([boxGeo, beamGeo], false)
    boxGeo.dispose()
    beamGeo.dispose()
    return merged ?? new THREE.BoxGeometry(0.2, 0.2, 0.2)
  }, [radius, y, width, thickness, postCount, railHeight, supportCount, supportHeight])

  return (
    <group name="maintenance-ring" raycast={() => null}>
      <mesh geometry={deckGeo} raycast={() => null}>
        <meshStandardMaterial {...hardSurfaceProps('steel', deckColor, { metalness: 0.6, normalScale: 0.65 })} />
      </mesh>
      <mesh geometry={structureGeo} raycast={() => null}>
        <meshStandardMaterial {...hardSurfaceProps('steel', color, { metalness: 0.6, normalScale: 0.5 })} />
      </mesh>
    </group>
  )
}

/**
 * ServiceLadder — 垂直检修爬梯（双扶手 + 横档 + 护笼 + 顶部小平台）
 * 单 mesh，适合贴在罐体/塔身/发动机支撑腿外侧。
 */
export function ServiceLadder({
  position = [0, 0, 0],
  rotation = [0, 0, 0],
  height = 1.2,
  width = 0.2,
  rungStep = 0.22,
  cage = true,
  color = '#8a969e',
}: {
  position?: [number, number, number]
  rotation?: [number, number, number]
  height?: number
  width?: number
  rungStep?: number
  cage?: boolean
  color?: string
}) {
  const geo = useMemo(() => {
    const boxes: BoxSpec[] = []
    const z = 0
    // 双扶手
    for (const sx of [-width / 2, width / 2]) {
      boxes.push({ p: [sx, height / 2, z], s: [0.026, height, 0.026] })
    }
    // 横档
    const rungs = Math.max(2, Math.floor(height / rungStep))
    for (let i = 1; i < rungs; i++) {
      const yy = (i / rungs) * height
      boxes.push({ p: [0, yy, z], s: [width, 0.022, 0.026] })
    }
    if (cage) {
      // 半包围护笼：两侧立柱 + 顶部横杆 + 中间两道横向护条
      for (const sx of [-width * 0.8, width * 0.8]) {
        boxes.push({ p: [sx, height * 0.58, 0.11], s: [0.018, height * 0.72, 0.018] })
      }
      for (const yy of [height * 0.45, height * 0.72, height * 0.94]) {
        boxes.push({ p: [0, yy, 0.11], s: [width * 1.6, 0.016, 0.016] })
      }
    }
    // 顶部小平台，给一个可读的落脚点
    boxes.push({ p: [0, height + 0.02, 0.08], s: [width * 1.45, 0.03, 0.24] })
    return mergedBoxes(boxes)
  }, [height, width, rungStep, cage])

  return (
    <group position={position} rotation={rotation} raycast={() => null}>
      <mesh geometry={geo} raycast={() => null}>
        <meshStandardMaterial {...hardSurfaceProps('steel', color, { metalness: 0.6, normalScale: 0.55 })} />
      </mesh>
    </group>
  )
}

/**
 * CableTray — 外挂线缆桥架
 * 桥架底板/侧轨 + 三根线束 + 接线盒/支撑，合并成一个静态 mesh。
 */
export function CableTray({
  from,
  to,
  width = 0.16,
  color = '#56636c',
  junctions = true,
}: {
  from: [number, number, number]
  to: [number, number, number]
  width?: number
  color?: string
  junctions?: boolean
}) {
  const geo = useMemo(() => {
    const a = new THREE.Vector3(...from)
    const b = new THREE.Vector3(...to)
    const dir = b.clone().sub(a)
    const len = dir.length() || 0.001
    dir.normalize()
    const up = new THREE.Vector3(0, 1, 0)
    const side = new THREE.Vector3().crossVectors(dir, up)
    if (side.lengthSq() < 1e-6) side.set(1, 0, 0)
    side.normalize()
    const mid = a.clone().add(b).multiplyScalar(0.5)

    const beams: { from: [number, number, number]; to: [number, number, number]; width: number; height?: number }[] = []
    const boxes: BoxSpec[] = []
    const offset = (p: THREE.Vector3, s: THREE.Vector3, k: number) => [p.x + s.x * k, p.y + s.y * k, p.z + s.z * k] as [number, number, number]

    // 桥架底板 + 两侧轨
    beams.push({ from, to, width: width * 1.12, height: 0.018 })
    for (const k of [-width / 2, width / 2]) {
      beams.push({ from: offset(a, side, k), to: offset(b, side, k), width: 0.018, height: 0.075 })
    }
    // 三根线束
    for (const k of [-width * 0.26, 0, width * 0.26]) {
      const p0 = offset(a, side, k)
      const p1 = offset(b, side, k)
      beams.push({ from: [p0[0], p0[1] + 0.025, p0[2]], to: [p1[0], p1[1] + 0.025, p1[2]], width: 0.012, height: 0.012 })
    }
    // 接线盒：沿路径放两处
    if (junctions) {
      for (const t of [0.22, 0.78]) {
        const p = a.clone().lerp(b, t)
        const q = p.clone().addScaledVector(side, width * 0.42)
        boxes.push({ p: [q.x, q.y + 0.07, q.z], s: [0.09, 0.1, 0.09] })
        boxes.push({ p: [q.x, q.y + 0.125, q.z], s: [0.035, 0.02, 0.035] })
      }
    }
    // 支撑托架：沿路径 3 处，从桥架向下 0.14
    for (const t of [0.12, 0.5, 0.88]) {
      const p = a.clone().lerp(b, t)
      boxes.push({ p: [p.x, p.y - 0.07, p.z], s: [0.026, 0.16, 0.026] })
    }
    void mid
    void len

    const beamGeo = mergedBeams(beams)
    const boxGeo = mergedBoxes(boxes)
    const merged = mergeGeometries([beamGeo, boxGeo], false)
    beamGeo.dispose()
    boxGeo.dispose()
    return merged ?? new THREE.BoxGeometry(0.1, 0.1, 0.1)
  }, [from, to, width, junctions])

  return (
    <mesh geometry={geo} raycast={() => null}>
      <meshStandardMaterial {...hardSurfaceProps('steel', color, { metalness: 0.58, normalScale: 0.6 })} />
    </mesh>
  )
}

/**
 * RadialXTruss — 一圈径向 X 型桁架（gateway 环背 / 发动机底座外环）
 * 所有弦杆/斜撑/节点合并成一个 mesh；默认在 XZ 水平面绕 Y。
 */
export function RadialXTruss({
  innerR,
  outerR,
  y = 0,
  count = 16,
  width = 0.12,
  height = 0.28,
  segments = 2,
  color = '#56636c',
}: {
  innerR: number
  outerR: number
  y?: number
  count?: number
  width?: number
  height?: number
  segments?: number
  color?: string
}) {
  const geo = useMemo(() => {
    const beams: { from: [number, number, number]; to: [number, number, number]; width: number; height?: number }[] = []
    const boxes: BoxSpec[] = []
    const pt = (r: number, yy: number, a: number, side: number): [number, number, number] => [
      Math.cos(a) * r - Math.sin(a) * side,
      yy,
      Math.sin(a) * r + Math.cos(a) * side,
    ]
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2
      const chordW = 0.035
      // 上下弦 + 左右弦，形成立体 X 桁架
      for (const sy of [-height / 2, height / 2]) {
        for (const sx of [-width / 2, width / 2]) {
          beams.push({ from: pt(innerR, y + sy, a, sx), to: pt(outerR, y + sy, a, sx), width: chordW, height: chordW })
        }
      }
      // 斜撑：每段交替连接上下/左右弦
      for (let s = 0; s < segments; s++) {
        const r0 = innerR + ((outerR - innerR) * s) / segments
        const r1 = innerR + ((outerR - innerR) * (s + 1)) / segments
        const flip = (s + i) % 2 === 0 ? 1 : -1
        beams.push({
          from: pt(r0, y - height / 2, a, -width / 2),
          to: pt(r1, y + height / 2, a, width / 2),
          width: chordW * 0.9,
          height: chordW * 0.9,
        })
        beams.push({
          from: pt(r0, y + height / 2, a, width / 2),
          to: pt(r1, y - height / 2, a, -width / 2),
          width: chordW * 0.9,
          height: chordW * 0.9,
        })
        // 交替的横向加劲
        if (flip > 0) {
          beams.push({
            from: pt(r1, y - height / 2, a, -width / 2),
            to: pt(r1, y + height / 2, a, -width / 2),
            width: chordW * 0.8,
            height: chordW * 0.8,
          })
        }
      }
      // 内外节点
      boxes.push({ p: pt(innerR, y, a, 0), s: [0.075, height * 1.1, 0.075] })
      boxes.push({ p: pt(outerR, y, a, 0), s: [0.08, height * 1.1, 0.08] })
    }
    const beamGeo = mergedBeams(beams)
    const boxGeo = mergedBoxes(boxes)
    const merged = mergeGeometries([beamGeo, boxGeo], false)
    beamGeo.dispose()
    boxGeo.dispose()
    return merged ?? new THREE.BoxGeometry(0.1, 0.1, 0.1)
  }, [innerR, outerR, y, count, width, height, segments])

  return (
    <mesh geometry={geo} raycast={() => null}>
      <meshStandardMaterial {...hardSurfaceProps('steel', color, { metalness: 0.6, normalScale: 0.55 })} />
    </mesh>
  )
}

/**
 * SegmentedRingArmor — 分段环形装甲（比邻星之门/空间站外环）
 * 32 段带倒角厚板，板间留缝，直接替换一整块光滑 Torus 的塑料感。
 * 默认环面在 XY、轴向沿 Z；适合正对相机的门/环站。
 */
export function SegmentedRingArmor({
  radius,
  y = 0,
  count = 32,
  gap = 0.12,
  radialDepth = 0.16,
  axialDepth = 0.28,
  color = '#aab4bc',
  bevel = 0.015,
  map = null,
}: {
  radius: number
  y?: number
  count?: number
  gap?: number
  radialDepth?: number
  axialDepth?: number
  color?: string
  bevel?: number
  map?: THREE.Texture | null
}) {
  const geo = useMemo(() => {
    const specs: BoxSpec[] = []
    const arc = (Math.PI * 2 * radius) / count
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2
      specs.push({
        p: [Math.cos(a) * radius, y + Math.sin(a) * radius, 0],
        s: [arc * (1 - gap), radialDepth, axialDepth],
        r: [0, 0, a + Math.PI / 2],
      })
    }
    return mergedBeveledBoxes(specs, bevel)
  }, [radius, y, count, gap, radialDepth, axialDepth, bevel])

  return (
    <mesh geometry={geo} raycast={() => null}>
      <meshStandardMaterial
        {...(map
          ? { ...hardSurfaceProps('armor', color, { metalness: 0.6, normalScale: 1.0, aoIntensity: 1.0 }), map, normalMap: null, roughnessMap: null, aoMap: null }
          : hardSurfaceProps('armor', color, { metalness: 0.6, normalScale: 1.0, aoIntensity: 1.0 }))}
        emissive={new THREE.Color('#2a3138')}
        emissiveIntensity={0.22}
      />
    </mesh>
  )
}

/** 管道（折线圆管，段数少、独立 mesh 可接受） */
export function PipeRun({
  points,
  radius = 0.05,
  color = '#4a5a68',
  emissive,
}: {
  points: [number, number, number][]
  radius?: number
  color?: string
  emissive?: string
}) {
  const geos = useMemo(() => {
    const up = new THREE.Vector3(0, 1, 0)
    return points.slice(0, -1).map((p, i) => {
      const a = new THREE.Vector3(...p)
      const b = new THREE.Vector3(...points[i + 1])
      const dir = b.clone().sub(a)
      const len = dir.length() || 0.001
      const g = new THREE.CylinderGeometry(radius, radius, len, 8)
      const q = new THREE.Quaternion().setFromUnitVectors(up, dir.normalize())
      g.applyQuaternion(q)
      g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2)
      return g
    })
  }, [points, radius])
  return (
    <>
      {geos.map((g, i) => (
        <mesh key={i} geometry={g} raycast={() => null}>
          <meshStandardMaterial {...surface('steelMid', { color, emissive: emissive ?? '#000000', emissiveIntensity: emissive ? 0.5 : 0 })} />
        </mesh>
      ))}
    </>
  )
}
