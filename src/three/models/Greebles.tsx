import * as THREE from 'three'
import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { surface } from '../materials/palette'
import { hardSurfaceProps } from '../materials/industrialTextures'

/**
 * 《移山计划 · 地月方舟》电影级细节零件库（Greebles）
 * ----------------------------------------------------------------
 * 供 Models.tsx 复用的结构细节组件：板缝、舷窗排、桁架、天线、
 * 散热片、检修环、管道、光柱、航灯、城市灯点等。
 *
 * 铁律：重复小件一律 mergeGeometries 合并成单 mesh（一条 draw call），
 * 不为成百上千小方块创建独立 mesh；动态灯点走 Points。
 */

/* ---------------- 合并几何工具 ---------------- */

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

/** 航灯（呼吸闪烁的红/蓝点） */
export function BlinkDot({
  position,
  color = '#ff3b30',
  size = 0.055,
  speed = 2.2,
}: {
  position: [number, number, number]
  color?: string
  size?: number
  speed?: number
}) {
  const ref = useRef<THREE.MeshBasicMaterial>(null)
  useFrame((s) => {
    if (ref.current) ref.current.opacity = 0.25 + 0.75 * (0.5 + 0.5 * Math.sin(s.clock.elapsedTime * speed))
  })
  return (
    <mesh position={position} raycast={() => null}>
      <sphereGeometry args={[size, 8, 8]} />
      <meshBasicMaterial ref={ref} color={color} transparent opacity={0.9} blending={THREE.AdditiveBlending} depthWrite={false} />
    </mesh>
  )
}

/** 发光环（additive 圆环） */
export function GlowRing({
  radius,
  tube = 0.05,
  color,
  y = 0,
  opacity = 0.65,
  tilt = Math.PI / 2,
  arc,
}: {
  radius: number
  tube?: number
  color: string
  y?: number
  opacity?: number
  tilt?: number
  arc?: number
}) {
  return (
    <mesh position={[0, y, 0]} rotation={[tilt, 0, 0]} raycast={() => null}>
      <torusGeometry args={[radius, tube, 8, arc ? 20 : 40, arc]} />
      <meshBasicMaterial color={color} transparent opacity={opacity} blending={THREE.AdditiveBlending} depthWrite={false} />
    </mesh>
  )
}

/* ---------------- 连续等离子射流纹理 ---------------- */

let plumeTex: THREE.CanvasTexture | null = null

/**
 * 连续等离子体纹理：纵向（V）连续流动的湍流，无机械分段。
 * 低分辨率 value-noise 网格双线性插值 → 平滑连续的明暗团块，
 * 再叠加纵向细丝（等离子纤维）。柱面 UV：U 绕圆周、V 沿高度。
 */
function getPlumeTexture(): THREE.CanvasTexture {
  if (plumeTex) return plumeTex
  const W = 128
  const H = 512
  // 低网格随机（value noise），网格 16 x 64
  const gw = 16
  const gh = 64
  const grid = new Float32Array(gw * gh)
  for (let i = 0; i < grid.length; i++) grid[i] = Math.random()
  const smooth = (t: number) => t * t * (3 - 2 * t)
  const sample = (x: number, y: number) => {
    const x0 = Math.floor(x) % gw
    const y0 = Math.floor(y) % gh
    const x1 = (x0 + 1) % gw
    const y1 = (y0 + 1) % gh
    const fx = smooth(x - Math.floor(x))
    const fy = smooth(y - Math.floor(y))
    const v00 = grid[y0 * gw + x0]
    const v10 = grid[y0 * gw + x1]
    const v01 = grid[y1 * gw + x0]
    const v11 = grid[y1 * gw + x1]
    return (v00 * (1 - fx) + v10 * fx) * (1 - fy) + (v01 * (1 - fx) + v11 * fx) * fy
  }

  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const img = ctx0(canvas)
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const n = sample((x / W) * gw, (y / H) * gh)
      // 纵向等离子细丝（高频细条纹）
      const fiber = 0.5 + 0.5 * Math.sin(x * 2.7 + y * 0.08)
      let v = 0.35 + n * 0.75 + fiber * 0.12
      v = Math.max(0, Math.min(1, v))
      const c = Math.round(v * 255)
      const idx = (y * W + x) * 4
      img.data[idx] = c
      img.data[idx + 1] = c
      img.data[idx + 2] = c
      img.data[idx + 3] = 255
    }
  }
  const ctx = canvas.getContext('2d')!
  ctx.putImageData(img, 0, 0)
  plumeTex = new THREE.CanvasTexture(canvas)
  plumeTex.wrapS = THREE.RepeatWrapping
  plumeTex.wrapT = THREE.RepeatWrapping
  plumeTex.colorSpace = THREE.SRGBColorSpace
  plumeTex.anisotropy = 4
  return plumeTex
}

function ctx0(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext('2d')!
  return ctx.createImageData(canvas.width, canvas.height)
}

/** 连续等离子光柱（内核白热 + 中层蓝 + 外晕，湍流纹理连续流动，无机械分段） */
export function PlumeColumn({
  height = 16,
  rBottom = 1.15,
  rTop = 0.62,
  coreColor = '#e8f6ff',
  midColor = '#80c8ff',
  haloColor = '#4aa8e8',
  origin = [0, 0, 0] as [number, number, number],
}: {
  height?: number
  rBottom?: number
  rTop?: number
  coreColor?: string
  midColor?: string
  haloColor?: string
  origin?: [number, number, number]
}) {
  const plume = useMemo(() => getPlumeTexture(), [])
  const coreRef = useRef<THREE.MeshBasicMaterial>(null)
  const midRef = useRef<THREE.MeshBasicMaterial>(null)
  const haloRef = useRef<THREE.MeshBasicMaterial>(null)

  useFrame((s, delta) => {
    const dt = Math.min(delta, 0.05)
    // 连续等离子湍流：纹理向下滚动，图案看起来自下而上连续流动
    plume.offset.y -= dt * 1.1
    // 整体轻微呼吸（保持连续，不产生分段）
    const t = 0.9 + 0.1 * Math.sin(s.clock.elapsedTime * 1.7)
    if (coreRef.current) coreRef.current.opacity = 0.92 * t
    if (midRef.current) midRef.current.opacity = 0.5 * t
    if (haloRef.current) haloRef.current.opacity = 0.24 * (0.85 + 0.15 * Math.sin(s.clock.elapsedTime * 1.1))
  })
  return (
    <group position={origin}>
      {/* 外晕：连续、宽、淡 */}
      <mesh position={[0, height / 2, 0]} raycast={() => null} userData={{ noFit: true }}>
        <cylinderGeometry args={[rBottom * 1.4, rTop * 1.75, height, 20, 1, true]} />
        <meshBasicMaterial ref={haloRef} map={plume} color={haloColor} transparent opacity={0.24} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
      {/* 中层：连续蓝色等离子 */}
      <mesh position={[0, height / 2, 0]} raycast={() => null} userData={{ noFit: true }}>
        <cylinderGeometry args={[rBottom * 0.95, rTop * 1.15, height, 18, 1, true]} />
        <meshBasicMaterial ref={midRef} map={plume} color={midColor} transparent opacity={0.5} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
      {/* 内核：白热连续核心（Bloom 拾取） */}
      <mesh position={[0, height / 2, 0]} raycast={() => null} userData={{ noFit: true }}>
        <cylinderGeometry args={[rBottom * 0.42, rTop * 0.5, height, 14, 1, true]} />
        <meshBasicMaterial ref={coreRef} map={plume} color={coreColor} transparent opacity={0.92} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} toneMapped={false} />
      </mesh>
      {/* 喷口约束环：仅底部 2 道细环（机械锚点，不形成全高分段） */}
      {[0.18, 0.5].map((f, i) => (
        <mesh key={`nozzle-ring-${i}`} position={[0, f, 0]} rotation={[Math.PI / 2, 0, 0]} raycast={() => null}>
          <torusGeometry args={[rBottom * (1.05 + f * 0.3), Math.max(0.025, height * 0.012), 8, 28]} />
          <meshStandardMaterial color="#2a333d" metalness={0.85} roughness={0.4} emissive={new THREE.Color(haloColor)} emissiveIntensity={0.4} />
        </mesh>
      ))}
      {/* 底部喷口辉光盘（明亮） */}
      <mesh position={[0, 0.08, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
        <circleGeometry args={[rBottom * 1.05, 32]} />
        <meshBasicMaterial color={coreColor} transparent opacity={0.7} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
      </mesh>
      {/* 底部外晕盘 */}
      <mesh position={[0, 0.05, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
        <ringGeometry args={[rBottom * 0.9, rBottom * 2.6, 32]} />
        <meshBasicMaterial color={midColor} transparent opacity={0.28} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
    </group>
  )
}

/* ---------------- 终极等离子射流 PlasmaJet（2026-10-29 用户指令：狂暴等离子） ---------------- */

/**
 * 等离子湍流着色器：顶点热扰动（轮廓沸腾）+ 纹理双速滚动 + 噪点明暗爆闪。
 * 四层叠加（外晕/晕/中层/白热核），每层不同扰动幅度与滚动速度。
 */
const PLASMA_VERT = /* glsl */ `
  uniform float uTime;
  uniform float uWobble;
  varying vec2 vUv;
  void main() {
    vUv = uv;
    vec3 p = position;
    float w = sin(p.y * 0.42 + uTime * 6.3) * 0.6 + sin(p.y * 1.55 - uTime * 10.7) * 0.28 + sin(p.y * 3.1 + uTime * 15.2) * 0.12;
    p.x *= 1.0 + w * uWobble;
    p.z *= 1.0 + w * uWobble;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }
`
const PLASMA_FRAG = /* glsl */ `
  uniform sampler2D uMap;
  uniform float uTime;
  uniform float uSpeed;
  uniform float uOpacity;
  uniform vec3 uColor;
  varying vec2 vUv;
  void main() {
    vec2 uv = vUv;
    uv.y -= uTime * uSpeed;
    uv.x += sin(vUv.y * 6.0 + uTime * 2.1) * 0.015;
    float n = texture2D(uMap, uv).r;
    float n2 = texture2D(uMap, uv * vec2(1.7, 0.55) + vec2(0.31, -uTime * uSpeed * 0.6)).r;
    float turb = n * 0.65 + n2 * 0.55;
    float flicker = 0.82 + 0.28 * sin(uTime * 17.0 + vUv.y * 9.0);
    vec3 col = uColor * (0.5 + turb * 1.35) * flicker;
    gl_FragColor = vec4(col, uOpacity * (0.30 + turb * 1.05) * flicker);
  }
`

function makePlasmaMat(map: THREE.Texture, color: string, opacity: number, speed: number, wobble: number) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uMap: { value: map },
      uColor: { value: new THREE.Color(color) },
      uOpacity: { value: opacity },
      uSpeed: { value: speed },
      uWobble: { value: wobble },
    },
    vertexShader: PLASMA_VERT,
    fragmentShader: PLASMA_FRAG,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
  })
}

/**
 * PlasmaJet — 狂暴等离子射流（发动机光柱终极版）
 * - 四层湍流柱 + 着色器热扰动（轮廓沸腾），亮度极高（toneMapped=false，Bloom 全拾取）
 * - 喷口/中段/顶部三盏点光源照亮塔身与冰面
 * - 地面蓝色反光盘（冰原大面积冷光反射）
 * - 神迹光束（God-Ray 扇）：柱体向外发散的辐射光片
 */
export function PlasmaJet({
  height = 14,
  rBottom = 0.5,
  rTop = 0.26,
  origin = [0, 0, 0] as [number, number, number],
  coreColor = '#f4fbff',
  midColor = '#8fd0ff',
  haloColor = '#3f96e8',
}: {
  height?: number
  rBottom?: number
  rTop?: number
  origin?: [number, number, number]
  coreColor?: string
  midColor?: string
  haloColor?: string
}) {
  const plume = useMemo(() => getPlumeTexture(), [])
  const mats = useMemo(
    () => [
      makePlasmaMat(plume, haloColor, 0.55, 0.55, 0.10), // 外晕
      makePlasmaMat(plume, midColor, 0.85, 0.95, 0.16),  // 中层
      makePlasmaMat(plume, coreColor, 1.15, 1.45, 0.07), // 白热核
      makePlasmaMat(plume, '#ffffff', 1.5, 2.1, 0.035),  // 内芯细丝
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [plume],
  )
  const groundMat = useMemo(() => {
    const m = new THREE.MeshBasicMaterial({
      map: getSoftCircleTex(),
      color: new THREE.Color(midColor),
      transparent: true,
      opacity: 0.34,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    })
    return m
  }, [midColor])

  useFrame((s, delta) => {
    const dt = Math.min(delta, 0.05)
    const t = s.clock.elapsedTime
    for (const m of mats) {
      m.uniforms.uTime.value += dt
    }
    // 爆闪：整体亮度随机脉动（伪噪声，非正弦）
    const burst = 0.86 + 0.20 * Math.sin(t * 9.7) * Math.sin(t * 3.3 + 1.7) + 0.08 * Math.sin(t * 23.0)
    mats[3].uniforms.uOpacity.value = 1.5 * burst
    mats[2].uniforms.uOpacity.value = 1.15 * (0.9 + 0.14 * Math.sin(t * 5.1))
    groundMat.opacity = 0.30 + 0.10 * Math.sin(t * 2.2)
  })

  return (
    <group position={origin}>
      {/* 四层湍流柱（半径逐层收窄，速度逐层加快） */}
      <mesh position={[0, height / 2, 0]} raycast={() => null} userData={{ noFit: true }}>
        <cylinderGeometry args={[rBottom * 1.9, rTop * 2.6, height * 1.02, 28, 24, true]} />
        <primitive object={mats[0]} attach="material" />
      </mesh>
      <mesh position={[0, height / 2, 0]} raycast={() => null} userData={{ noFit: true }}>
        <cylinderGeometry args={[rBottom * 1.12, rTop * 1.5, height * 1.01, 24, 24, true]} />
        <primitive object={mats[1]} attach="material" />
      </mesh>
      <mesh position={[0, height / 2, 0]} raycast={() => null} userData={{ noFit: true }}>
        <cylinderGeometry args={[rBottom * 0.52, rTop * 0.72, height, 18, 24, true]} />
        <primitive object={mats[2]} attach="material" />
      </mesh>
      <mesh position={[0, height / 2, 0]} raycast={() => null} userData={{ noFit: true }}>
        <cylinderGeometry args={[rBottom * 0.2, rTop * 0.3, height * 0.98, 12, 24, true]} />
        <primitive object={mats[3]} attach="material" />
      </mesh>

      {/* 喷口白热盘 + 冲击光环 */}
      <mesh position={[0, 0.12, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
        <circleGeometry args={[rBottom * 1.45, 40]} />
        <meshBasicMaterial color={coreColor} transparent opacity={0.95} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
      </mesh>
      <mesh position={[0, 0.06, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
        <ringGeometry args={[rBottom * 1.2, rBottom * 4.2, 48]} />
        <meshBasicMaterial color={midColor} transparent opacity={0.32} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} toneMapped={false} />
      </mesh>

      {/* 冰面蓝色反光盘（羽化边缘，光柱照亮冰原） */}
      <mesh position={[0, 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null} material={groundMat}>
        <circleGeometry args={[rBottom * 11, 48]} />
      </mesh>

      {/* 神迹光束扇（God-Ray 辐射片 x6，柔化窄片） */}
      {[0, 1, 2, 3, 4, 5].map((i) => {
        const a = (i / 6) * Math.PI * 2
        return (
          <mesh
            key={`ray-${i}`}
            position={[Math.cos(a) * rBottom * 1.9, height * 0.2, Math.sin(a) * rBottom * 1.9]}
            rotation={[0, -a + Math.PI / 2, -0.95]}
            raycast={() => null}
            userData={{ noFit: true }}
          >
            <planeGeometry args={[height * 0.55, rBottom * 1.6]} />
            <meshBasicMaterial color={haloColor} transparent opacity={0.042} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} toneMapped={false} />
          </mesh>
        )
      })}

      {/* 点光源：光柱照亮发动机与冰面（喷口/中段/上段） */}
      <pointLight position={[0, 1.6, 0]} color={coreColor} intensity={26} distance={34} decay={1.6} />
      <pointLight position={[0, height * 0.45, 0]} color={midColor} intensity={16} distance={26} decay={1.6} />
      <pointLight position={[0, height * 0.85, 0]} color={haloColor} intensity={10} distance={20} decay={1.6} />
    </group>
  )
}

/* ---------------- 自然飘散蒸汽 ---------------- */

let softCircleTex: THREE.CanvasTexture | null = null

/** 软圆粒子纹理：径向渐变白圆（柔和的蒸汽/烟团） */
function getSoftCircleTex(): THREE.CanvasTexture {
  if (softCircleTex) return softCircleTex
  const S =128
  const canvas = document.createElement('canvas')
  canvas.width = S
  canvas.height = S
  const ctx = canvas.getContext('2d')!
  const g = ctx.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2)
  g.addColorStop(0, 'rgba(255,255,255,0.9)')
  g.addColorStop(0.35, 'rgba(255,255,255,0.45)')
  g.addColorStop(0.7, 'rgba(255,255,255,0.14)')
  g.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, S, S)
  softCircleTex = new THREE.CanvasTexture(canvas)
  softCircleTex.colorSpace = THREE.SRGBColorSpace
  return softCircleTex
}

/**
 * SteamPlume — 自然飘散的蒸汽/烟（一组软圆 Sprite，上升、漂移、扩大、淡出，循环）。
 * 用于冷却塔顶 / 烟囱，替代规整的静态白帽。
 */
export function SteamPlume({
  origin = [0, 0, 0] as [number, number, number],
  count = 7,
  rise = 1.3,
  size = 0.5,
  duration = 3.2,
  color = '#dfeaf2',
  drift = 0.35,
}: {
  origin?: [number, number, number]
  count?: number
  rise?: number
  size?: number
  duration?: number
  color?: string
  drift?: number
}) {
  const tex = useMemo(() => getSoftCircleTex(), [])
  // 每个 puff：Sprite（自带 material）+ 随机参数
  const puffs = useMemo(() => {
    return Array.from({ length: count }, (_, i) => {
      const mat = new THREE.SpriteMaterial({ map: tex, color: new THREE.Color(color), transparent: true, opacity: 0, depthWrite: false })
      const sprite = new THREE.Sprite(mat)
      return {
        sprite,
        mat,
        seed: i / count,
        dx: (Math.random() - 0.5) * 2,
        dz: (Math.random() - 0.5) * 2,
        sway: Math.random() * Math.PI * 2,
      }
    })
  }, [tex, count, color])

  useFrame((s) => {
    const t = s.clock.elapsedTime
    for (const p of puffs) {
      const life = (((t / duration) + p.seed) % 1 + 1) % 1
      const ease = life * life * (3 - 2 * life)
      const swayX = Math.sin(t * 0.8 + p.sway) * drift * 0.3
      p.mat.opacity = life < 0.15 ? (life / 0.15) * 0.5 : 0.5 * (1 - Math.max(0, (life - 0.35) / 0.65))
      const sc = size * (0.4 + ease * 1.1)
      p.sprite.position.set(
        origin[0] + p.dx * drift * ease + swayX,
        origin[1] + ease * rise,
        origin[2] + p.dz * drift * ease
      )
      p.sprite.scale.set(sc, sc, 1)
    }
  })

  return (
    <group>
      {puffs.map((p, i) => (
        <primitive key={i} object={p.sprite} />
      ))}
    </group>
  )
}

/** 上升火星粒子（Points，光柱内热气流） */
export function RisingSparks({
  count = 48,
  radius = 0.9,
  height = 12,
  color = '#cfeeff',
  speed = 1.6,
  origin = [0, 0, 0] as [number, number, number],
  name,
}: {
  count?: number
  radius?: number
  height?: number
  color?: string
  speed?: number
  origin?: [number, number, number]
  name?: string
}) {
  const ref = useRef<THREE.Points>(null)
  const { positions, seeds } = useMemo(() => {
    const positions = new Float32Array(count * 3)
    const seeds = new Float32Array(count)
    for (let i = 0; i < count; i++) {
      const a = (i * 2.399) % (Math.PI * 2)
      const r = Math.sqrt((i % 17) / 17) * radius
      positions[i * 3] = Math.cos(a) * r
      positions[i * 3 + 1] = ((i * 0.618) % 1) * height
      positions[i * 3 + 2] = Math.sin(a) * r
      seeds[i] = (i * 0.7549) % 1
    }
    return { positions, seeds }
  }, [count, radius, height])

  useFrame((s) => {
    if (!ref.current) return
    const arr = ref.current.geometry.attributes.position.array as Float32Array
    const t = s.clock.elapsedTime * speed
    for (let i = 0; i < count; i++) {
      const y = (seeds[i] * height + t * (0.6 + seeds[i] * 0.8)) % height
      arr[i * 3 + 1] = y
    }
    ref.current.geometry.attributes.position.needsUpdate = true
  })

  return (
    <points ref={ref} name={name} position={origin} raycast={() => null}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <pointsMaterial color={color} size={0.07} transparent opacity={0.75} blending={THREE.AdditiveBlending} depthWrite={false} sizeAttenuation />
    </points>
  )
}

/** 城市灯点阵（穹顶/居住区夜景，Points） */
export function CityLights({
  count = 72,
  radius = 1.8,
  yMin = 0.1,
  yMax = 0.9,
  color = GLASS_WARM,
  size = 0.075,
}: {
  count?: number
  radius?: number
  yMin?: number
  yMax?: number
  color?: string
  size?: number
}) {
  const positions = useMemo(() => {
    const arr = new Float32Array(count * 3)
    for (let i = 0; i < count; i++) {
      const a = i * 2.399
      const r = Math.sqrt((i % 23) / 23) * radius
      arr[i * 3] = Math.cos(a) * r
      arr[i * 3 + 1] = yMin + ((i * 0.382) % 1) * (yMax - yMin)
      arr[i * 3 + 2] = Math.sin(a) * r
    }
    return arr
  }, [count, radius, yMin, yMax])
  return (
    <points raycast={() => null}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <pointsMaterial color={color} size={size} transparent opacity={0.9} blending={THREE.AdditiveBlending} depthWrite={false} sizeAttenuation />
    </points>
  )
}

/** 天线桅杆（杆 + 碟 + 顶灯） */
export function AntennaMast({
  position = [0, 0, 0],
  height = 0.9,
  dishes = 2,
  color = '#8fa0b4',
}: {
  position?: [number, number, number]
  height?: number
  dishes?: number
  color?: string
}) {
  const dishGeo = useMemo(() => {
    const specs: BoxSpec[] = []
    for (let i = 0; i < dishes; i++) {
      const y = height * (0.45 + (i / Math.max(1, dishes)) * 0.35)
      const a = (i / dishes) * Math.PI * 2 + 0.6
      specs.push({ p: [Math.cos(a) * 0.12, y, Math.sin(a) * 0.12], s: [0.22, 0.02, 0.16], r: [0, -a, 0.5] })
      specs.push({ p: [Math.cos(a) * 0.05, y, Math.sin(a) * 0.05], s: [0.1, 0.025, 0.025], r: [0, -a, 0] })
    }
    return mergedBoxes(specs)
  }, [height, dishes])
  return (
    <group position={position}>
      <mesh raycast={() => null}>
        <cylinderGeometry args={[0.018, 0.03, height, 6]} />
        <meshStandardMaterial {...surface('metal', { color })} />
      </mesh>
      <mesh position={[0, height / 2, 0]} geometry={dishGeo} raycast={() => null}>
        <meshStandardMaterial {...surface('metal')} />
      </mesh>
      <BlinkDot position={[0, height, 0]} color="#ff3b30" size={0.038} speed={2.6} />
    </group>
  )
}

/** 大口径电磁线圈门排（沿 X 轴排列、垂直于轨道的线圈环，合并单 mesh；
 * 电磁弹射器/质量加速器的标志性细节，货舱从环心穿过） */
export function CoilGate({
  count = 10,
  span = 5.4,
  radius = 0.44,
  tube = 0.035,
  color,
  y = 0.47,
  opacity = 0.7,
}: {
  count?: number
  span?: number
  radius?: number
  tube?: number
  color: string
  y?: number
  opacity?: number
}) {
  const geo = useMemo(() => {
    const geos: THREE.BufferGeometry[] = []
    for (let i = 0; i < count; i++) {
      const x = -span / 2 + (count === 1 ? 0 : (i / (count - 1)) * span)
      const g = new THREE.TorusGeometry(radius, tube, 8, 24)
      g.rotateY(Math.PI / 2) // 线圈平面 YZ、法线沿 X（轨道方向）
      g.translate(x, 0, 0)
      geos.push(g)
    }
    const merged = mergeGeometries(geos, false)
    geos.forEach((g) => g.dispose())
    return merged ?? new THREE.TorusGeometry(radius, tube, 8, 24)
  }, [count, span, radius, tube])
  return (
    <mesh position={[0, y, 0]} geometry={geo} raycast={() => null}>
      <meshBasicMaterial color={color} transparent opacity={opacity} blending={THREE.AdditiveBlending} depthWrite={false} />
    </mesh>
  )
}

/** 托卡马克鸟笼式环向场线圈（N 个竖直大圆环，环轴水平、绕竖直轴排列，
 * 合并单 mesh；包裹水平真空室，是聚变堆最标志性的轮廓） */
export function TokamakCage({
  count = 12,
  radius = 1.45,
  tube = 0.055,
  y = 1.0,
  color = '#bfefff',
  emissive = 0.25,
}: {
  count?: number
  radius?: number
  tube?: number
  y?: number
  color?: string
  emissive?: number
}) {
  const geo = useMemo(() => {
    const geos: THREE.BufferGeometry[] = []
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2
      const g = new THREE.TorusGeometry(radius, tube, 8, 30)
      g.rotateY(a) // 竖直大圆环，绕 Y 轴排列
      geos.push(g)
    }
    const merged = mergeGeometries(geos, false)
    geos.forEach((g) => g.dispose())
    return merged ?? new THREE.TorusGeometry(radius, tube, 8, 30)
  }, [count, radius, tube])
  return (
    <mesh position={[0, y, 0]} geometry={geo} raycast={() => null}>
      <meshStandardMaterial color="#5a6a78" metalness={0.72} roughness={0.35} emissive={color} emissiveIntensity={emissive} />
    </mesh>
  )
}

/* ---------------- 高密度装甲蒙皮系统（电影级表面细节核心） ---------------- */

/** 从 [y, r] 点列线性插值取半径（贴合 Lathe 不规则轮廓） */
function radiusFromProfile(profile: [number, number][], y: number): number {
  if (y <= profile[0][0]) return profile[0][1]
  const last = profile[profile.length - 1]
  if (y >= last[0]) return last[1]
  for (let i = 0; i < profile.length - 1; i++) {
    const [y0, r0] = profile[i]
    const [y1, r1] = profile[i + 1]
    if (y >= y0 && y <= y1) return r0 + ((r1 - r0) * (y - y0)) / (y1 - y0 || 1)
  }
  return profile[0][1]
}

/**
 * ArmorSkin — 在锥/柱表面铺满密集小装甲板（单条 draw call）。
 * 每块板略微凸出表面、板间留缝（露出深色下层），并随机分布
 * 缺口（露出内部结构）、橙色警示板、青蓝发光板，形成电影里
 * 「每一寸表面都布满分块装甲」的质感。
 *
 * axis='y'：竖直圆柱（如发动机塔身）；profile=[y, r]，范围 y0→y1。
 * axis='x'：水平横卧圆柱（如居住舱/储罐）；profile=[x, r]，范围 y0→y1 表示沿 x 轴起止。
 */
export function ArmorSkin({
  profile,
  y0,
  y1,
  rows = 12,
  cols = 16,
  axis = 'y',
  gap = 0.12,
  protrude = 0.07,
  seed = 1234,
  warnChance = 0.07,
  holeChance = 0.12,
  glowChance = 0.04,
  plateColor = '#aab2bc',
  warnColor = '#ff6a1a',
  glowColor = '#35e0ff',
}: {
  /** [沿轴坐标, 半径] 点列，描述表面轮廓 */
  profile: [number, number][]
  /** 沿轴起始（axis='x' 时为 x 范围） */
  y0: number
  y1: number
  rows?: number
  cols?: number
  /** 圆柱轴向 */
  axis?: 'y' | 'x'
  /** 板间留缝比例（0~1） */
  gap?: number
  /** 板凸出表面的厚度 */
  protrude?: number
  seed?: number
  warnChance?: number
  holeChance?: number
  glowChance?: number
  plateColor?: string
  warnColor?: string
  glowColor?: string
}) {
  const parts = useMemo(() => {
    const armor: BoxSpec[] = []
    const warn: BoxSpec[] = []
    const glow: BoxSpec[] = []
    let s = seed % 2147483647
    if (s <= 0) s += 2147483646
    const rand = () => {
      s = (s * 16807) % 2147483647
      return s / 2147483647
    }
    const rowH = (y1 - y0) / rows
    for (let row = 0; row < rows; row++) {
      const along = y0 + (row + 0.5) * rowH
      const r = radiusFromProfile(profile, along)
      const stagger = row % 2 ? 0.5 : 0
      const h = rowH * (1 - gap)
      for (let c = 0; c < cols; c++) {
        const roll = rand()
        if (roll < holeChance) continue
        const a = ((c + stagger) / cols) * Math.PI * 2
        const w = r * ((Math.PI * 2) / cols) * (1 - gap)
        let spec: BoxSpec
        if (axis === 'x') {
          // 水平轴：沿 x 排列，绕 x 一周
          spec = {
            p: [along, Math.cos(a) * (r + protrude / 2), Math.sin(a) * (r + protrude / 2)],
            s: [h, w, protrude],
            r: [a - Math.PI / 2, 0, 0],
          }
        } else {
          // 竖直轴：沿 y 排列，绕 y 一周
          spec = {
            p: [Math.cos(a) * (r + protrude / 2), along, Math.sin(a) * (r + protrude / 2)],
            s: [protrude, h, w],
            r: [0, -a, 0],
          }
        }
        if (roll > 1 - glowChance) glow.push(spec)
        else if (roll < holeChance + warnChance) warn.push(spec)
        else armor.push(spec)
      }
    }
    return {
      armor: mergedBoxes(armor),
      warn: warn.length ? mergedBoxes(warn) : null,
      glow: glow.length ? mergedBoxes(glow) : null,
    }
    // profile 由调用方 useMemo 保持稳定
  }, [profile, y0, y1, rows, cols, axis, gap, protrude, seed, warnChance, holeChance, glowChance])

  return (
    <group raycast={() => null}>
      <mesh geometry={parts.armor} raycast={() => null}>
        <meshStandardMaterial color={plateColor} metalness={0.46} roughness={0.58} envMapIntensity={0.7} />
      </mesh>
      {parts.warn && (
        <mesh geometry={parts.warn} raycast={() => null}>
          <meshStandardMaterial
            color={warnColor}
            emissive={new THREE.Color('#ff5a10')}
            emissiveIntensity={0.7}
            roughness={0.5}
            metalness={0.35}
          />
        </mesh>
      )}
      {parts.glow && (
        <mesh geometry={parts.glow} raycast={() => null}>
          <meshBasicMaterial
            color={glowColor}
            transparent
            opacity={0.9}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
          />
        </mesh>
      )}
    </group>
  )
}

/**
 * RivetBand — 某高度一圈密集铆钉/螺栓（小凸起，单 mesh），
 * 强化装甲板接缝处的工业细节。
 */
export function RivetBand({
  radius,
  y,
  count = 40,
  size = 0.03,
  color = '#8a929c',
}: {
  radius: number
  y: number
  count?: number
  size?: number
  color?: string
}) {
  const geo = useMemo(() => {
    const specs: BoxSpec[] = []
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2
      specs.push({
        p: [Math.cos(a) * (radius + size / 2), y, Math.sin(a) * (radius + size / 2)],
        s: [size, size, size],
        r: [0, -a, 0],
      })
    }
    return mergedBoxes(specs)
  }, [radius, y, count, size])
  return (
    <mesh geometry={geo} raycast={() => null}>
      <meshStandardMaterial {...surface('metal', { color })} />
    </mesh>
  )
}

/* ================================================================
 * 全息能量系统（HoloTech · 科技感核心）
 * ----------------------------------------------------------------
 * 电影里的科技感来自「能量在建筑表面流动」：冷蓝/青发光灯带、
 * 全息扫描环、能量流光点、全息数据面板、旋转刻度环。
 * 全部 additive 发光（Bloom 会让它们辉光），重复件合并单 draw call。
 * ================================================================ */

/** 全息面板纹理（网格 + 边框 + 数据块），模块级缓存一次生成 */
let holoPanelTex: THREE.CanvasTexture | null = null
function getHoloPanelTexture(): THREE.CanvasTexture {
  if (holoPanelTex) return holoPanelTex
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 192
  const ctx = canvas.getContext('2d')!
  ctx.clearRect(0, 0, 256, 192)
  // 细网格
  ctx.strokeStyle = 'rgba(80,220,255,0.45)'
  ctx.lineWidth = 1
  for (let x = 16; x < 256; x += 16) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 192); ctx.stroke()
  }
  for (let y = 16; y < 192; y += 16) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(256, y); ctx.stroke()
  }
  // 边框
  ctx.strokeStyle = 'rgba(150,240,255,0.9)'
  ctx.lineWidth = 3
  ctx.strokeRect(3, 3, 250, 186)
  // 数据块（条形/矩形，像读数）
  ctx.fillStyle = 'rgba(90,225,255,0.4)'
  ctx.fillRect(18, 24, 56, 22)
  ctx.fillRect(92, 24, 140, 10)
  ctx.fillRect(92, 40, 100, 8)
  ctx.fillRect(18, 60, 214, 7)
  ctx.fillRect(18, 74, 180, 7)
  ctx.fillRect(18, 88, 200, 7)
  ctx.fillRect(18, 120, 40, 40)
  ctx.fillRect(70, 120, 40, 40)
  ctx.fillRect(122, 120, 40, 40)
  ctx.fillRect(174, 120, 40, 40)
  holoPanelTex = new THREE.CanvasTexture(canvas)
  holoPanelTex.colorSpace = THREE.SRGBColorSpace
  holoPanelTex.anisotropy = 4
  return holoPanelTex
}

/**
 * HoloScanRing — 套在模型外的全息扫描环（线框双环 + 径向刻度），
 * 在 y0→y1 间缓慢上下移动并自旋，像扫描仪掠过，是最直观的科技感符号。
 */
export function HoloScanRing({
  radius,
  y0 = 0.3,
  y1 = 3,
  speed = 0.55,
  spin = 0.45,
  color = '#35e0ff',
  ticks = 48,
}: {
  radius: number
  y0?: number
  y1?: number
  speed?: number
  spin?: number
  color?: string
  ticks?: number
}) {
  const ref = useRef<THREE.Group>(null)
  const tickGeo = useMemo(() => {
    const specs: BoxSpec[] = []
    for (let i = 0; i < ticks; i++) {
      const a = (i / ticks) * Math.PI * 2
      const long = i % 4 === 0 ? 0.16 : 0.07
      specs.push({
        p: [Math.cos(a) * (radius + 0.05), 0, Math.sin(a) * (radius + 0.05)],
        s: [long, 0.014, 0.014],
        r: [0, -a, 0],
      })
    }
    return mergedBoxes(specs)
  }, [radius, ticks])

  useFrame((state) => {
    const g = ref.current
    if (!g) return
    const t = state.clock.elapsedTime * speed
    g.position.y = y0 + (Math.sin(t) * 0.5 + 0.5) * (y1 - y0)
    g.rotation.y = state.clock.elapsedTime * spin
  })

  return (
    <group ref={ref} raycast={() => null}>
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[radius, 0.012, 6, 100]} />
        <meshBasicMaterial color={brightColor(color, 2.0)} transparent opacity={0.6} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
      </mesh>
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, -0.06, 0]}>
        <torusGeometry args={[radius * 0.93, 0.008, 6, 100]} />
        <meshBasicMaterial color={brightColor(color, 1.6)} transparent opacity={0.35} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
      </mesh>
      <mesh geometry={tickGeo}>
        <meshBasicMaterial color={brightColor(color, 2.3)} transparent opacity={0.9} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
      </mesh>
    </group>
  )
}

/**
 * EnergyRing — 指定高度的发光能量环（脉冲呼吸），表现能量节点。
 */
export function EnergyRing({
  radius,
  y,
  tube = 0.02,
  color = '#35e0ff',
  opacity = 0.9,
  pulse = true,
}: {
  radius: number
  y: number
  tube?: number
  color?: string
  opacity?: number
  pulse?: boolean
}) {
  const matRef = useRef<THREE.MeshBasicMaterial>(null)
  useFrame((state) => {
    if (pulse && matRef.current) matRef.current.opacity = opacity * (0.7 + 0.3 * Math.sin(state.clock.elapsedTime * 2.2))
  })
  return (
    <mesh position={[0, y, 0]} rotation={[Math.PI / 2, 0, 0]} raycast={() => null}>
      <torusGeometry args={[radius, tube, 8, 80]} />
      <meshBasicMaterial ref={matRef} color={brightColor(color, 2.0)} transparent opacity={opacity} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
    </mesh>
  )
}

/**
 * EnergyBars — 表面 N 条竖直发光灯带（合并单 mesh），让模型「通电」。
 */
export function EnergyBars({
  radius,
  y0,
  y1,
  count = 4,
  width = 0.03,
  offset = 0,
  color = '#35e0ff',
  opacity = 0.85,
}: {
  radius: number
  y0: number
  y1: number
  count?: number
  width?: number
  offset?: number
  color?: string
  opacity?: number
}) {
  const geo = useMemo(() => {
    const specs: BoxSpec[] = []
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + offset
      specs.push({
        p: [Math.cos(a) * radius, (y0 + y1) / 2, Math.sin(a) * radius],
        s: [width, y1 - y0, width],
      })
    }
    return mergedBoxes(specs)
  }, [radius, y0, y1, count, width, offset])
  return (
    <mesh geometry={geo} raycast={() => null}>
      <meshBasicMaterial color={brightColor(color, 1.95)} transparent opacity={opacity} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
    </mesh>
  )
}

/**
 * EnergyFlow — 沿圆柱表面上升（并缓旋）的发光光点流（Points），
 * 表现能量自下而上循环汇聚。
 */
export function EnergyFlow({
  radius,
  y0,
  y1,
  count = 24,
  color = '#8ff0ff',
  size = 0.05,
  speed = 0.5,
  spin = 0.6,
}: {
  radius: number
  y0: number
  y1: number
  count?: number
  color?: string
  size?: number
  speed?: number
  spin?: number
}) {
  const ref = useRef<THREE.Points>(null)
  const positions = useMemo(() => new Float32Array(count * 3), [count])
  const seeds = useMemo(() => {
    // 每点：[相位(沿轴), 初始角度]
    return Array.from({ length: count }).map((_, i) => [i / count, (i * 2.39996) % (Math.PI * 2)] as [number, number])
  }, [count])

  useFrame((state) => {
    const pts = ref.current
    if (!pts) return
    const t = state.clock.elapsedTime * speed
    for (let i = 0; i < count; i++) {
      const f = (seeds[i][0] + t) % 1
      const a = seeds[i][1] + f * spin * Math.PI * 2
      positions[i * 3] = Math.cos(a) * radius
      positions[i * 3 + 1] = y0 + f * (y1 - y0)
      positions[i * 3 + 2] = Math.sin(a) * radius
    }
    ;(pts.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true
  })

  return (
    <points ref={ref} raycast={() => null}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <pointsMaterial color={brightColor(color, 2.1)} size={size} transparent opacity={0.95} blending={THREE.AdditiveBlending} depthWrite={false} sizeAttenuation toneMapped={false} />
    </points>
  )
}

/**
 * HoloPanel — 全息数据面板（带网格/数据块纹理，additive）。
 */
export function HoloPanel({
  position = [0, 0, 0],
  rotation = [0, 0, 0],
  width = 1,
  height = 0.75,
  color = '#7fe9ff',
  opacity = 0.7,
}: {
  position?: [number, number, number]
  rotation?: [number, number, number]
  width?: number
  height?: number
  color?: string
  opacity?: number
}) {
  const tex = useMemo(getHoloPanelTexture, [])
  return (
    <mesh position={position} rotation={rotation} raycast={() => null}>
      <planeGeometry args={[width, height]} />
      <meshBasicMaterial map={tex} color={color} transparent opacity={opacity} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} />
    </mesh>
  )
}

/**
 * HoloDataRing — 展示台/建筑上方缓慢旋转的全息数据环（细环 + 刻度 + 节点方块）。
 */
export function HoloDataRing({
  radius,
  y = 0.1,
  color = '#35e0ff',
  speed = 0.25,
  nodes = 6,
}: {
  radius: number
  y?: number
  color?: string
  speed?: number
  nodes?: number
}) {
  const ref = useRef<THREE.Group>(null)
  const geo = useMemo(() => {
    const specs: BoxSpec[] = []
    const ticks = 72
    for (let i = 0; i < ticks; i++) {
      const a = (i / ticks) * Math.PI * 2
      const long = i % 6 === 0 ? 0.14 : 0.06
      specs.push({
        p: [Math.cos(a) * (radius + 0.04), 0, Math.sin(a) * (radius + 0.04)],
        s: [long, 0.012, 0.012],
        r: [0, -a, 0],
      })
    }
    for (let i = 0; i < nodes; i++) {
      const a = (i / nodes) * Math.PI * 2
      specs.push({
        p: [Math.cos(a) * radius, 0.05, Math.sin(a) * radius],
        s: [0.1, 0.1, 0.1],
      })
    }
    return mergedBoxes(specs)
  }, [radius, nodes])

  useFrame((state) => {
    if (ref.current) ref.current.rotation.y = state.clock.elapsedTime * speed
  })

  return (
    <group ref={ref} position={[0, y, 0]} raycast={() => null}>
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[radius, 0.008, 6, 120]} />
        <meshBasicMaterial color={brightColor(color, 1.9)} transparent opacity={0.55} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
      </mesh>
      <mesh geometry={geo}>
        <meshBasicMaterial color={brightColor(color, 2.2)} transparent opacity={0.9} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
      </mesh>
    </group>
  )
}
