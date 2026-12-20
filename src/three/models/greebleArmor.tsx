/* eslint-disable react-refresh/only-export-components -- 3D 零件/工具模块：组件与常量函数同文件导出，非 HMR 边界 */
/**
 * Greebles 细节/装甲件：天线 / 线圈闸门 / 托卡马克笼 / 装甲蒙皮 / 铆钉带
 * 自 Greebles.tsx 拆出（2026-12-18），对外经 Greebles.tsx 统一再导出。
 */

import * as THREE from 'three'
import { useMemo } from 'react'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { surface } from '../materials/palette'
import { BlinkDot } from './greebleEnergy'
import type { BoxSpec } from './greebleCore'
import { mergedBoxes } from './greebleCore'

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
export interface ArmorSkinOpts {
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
}

/**
 * §BV：装甲蒙皮纯几何（不挂 React，确定性随机）—— ArmorSkin 组件与需要跨件合并的调用方共用。
 * 返回三桶按材质分好的合并几何：armor 不透明板（必有）、warn 橙色警示板、glow 发光板（后两者可能为 null）。
 */
export function armorSkinParts({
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
}: ArmorSkinOpts): { armor: THREE.BufferGeometry; warn: THREE.BufferGeometry | null; glow: THREE.BufferGeometry | null } {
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
}

/**
 * §BV：组件本体。几何生成抽到 armorSkinParts（供 StorageDepot 跨三只罐合并同材质桶），
 * 外观 / 随机种子 / 材质参数与原实现逐字一致。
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
}: ArmorSkinOpts) {
  // profile 由调用方 useMemo 保持稳定
  const parts = useMemo(
    () => armorSkinParts({ profile, y0, y1, rows, cols, axis, gap, protrude, seed, warnChance, holeChance, glowChance }),
    [profile, y0, y1, rows, cols, axis, gap, protrude, seed, warnChance, holeChance, glowChance],
  )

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
