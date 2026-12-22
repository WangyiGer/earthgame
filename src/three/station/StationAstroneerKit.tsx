/* eslint-disable react-refresh/only-export-components -- 3D 零件/工具模块：组件与常量函数同文件导出，非 HMR 边界 */
import { useCallback, useLayoutEffect, useMemo, useRef, type ReactNode, type RefObject } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergedBeveledBoxes } from '../models/Greebles'
import { BERTH_CABIN, CONTROL_CABIN, STATION_COLUMNS, STATION_COLUMN_SKIP, STATION_RING } from '../../game/stationLayout'
import { useDisposeOnUnmount } from '../useDisposeOnUnmount'

/**
 * 站内 Astroneer 风格零件库（§223 空间站画风改造 · Environment Modeler）
 * ==================================================================
 * 方案：docs/空间站画风改造-Astroneer-方案-20261128.md §1–§2
 *
 * 纪律：
 *   - 全部 R3F 声明式：几何在 useMemo 里 build（mergeGeometries / RoundedBoxGeometry），
 *     以 <mesh geometry> / <instancedMesh> 挂载；不碰 scene、不命令式 add；
 *   - 红线 4：同类件 InstancedMesh / 合并几何，新增件合计 ≤ 14 draw call；
 *   - 全部 raycast 关闭、不注册碰撞、不进行走域（装饰层；行走域真值在 stationLayout.ts）；
 *   - 几何规范：一律圆角（RoundedBox / Capsule / Torus），无外露直角；主管半径 0.05。
 *
 * 尺度真值（GLB 射线实测）：地板顶面 y=0.15、环廊天花 y=2.29、内筒玻璃 r=3.6、
 * 外筒白甲 r≈6.92、窗带 r=7.5（y 0.96…1.56）、玩家眼高 0.26。
 * 注：气闸玻璃顶盖只在本 Kit 默认导出里挂载一份（绝对坐标），AirlockGate 不再重复挂载（红队审查 §223）。
 */

const RAYCAST_OFF = () => null

/* ------------------------------------------------------------------ */
/* 色彩与材质 Token（Art Director · 《色彩与材质 Token 表》）           */
/* ------------------------------------------------------------------ */

/**
 * §247 电影原色回归（《流浪地球》领航员号舱内剧照取色）：
 * §223 的 Astroneer 暖白 + 高饱和橙/青绿是「卡通塑料」路线，与原片的
 * **冷灰钢壳 + 深色桁架 + 冷白顶灯 + 少量铁锈橙/警示红** 差得很远。
 * 这里把 Token 整体拉到原片色域：壳体去暖偏冷、点缀色降饱和、地板/结构压深，
 * 明暗对比交给灯光与后期，而不是靠把每个面都调亮。
 */
export const ASTRO = {
  /** 主色 60%：壳体/隔墙/肋拱/门框 —— 原片是冷调浅钢灰，不是奶油暖白 */
  warmWhite: '#c6ccd3',
  /** 点缀 15%：粗管线①/门框/饰边/灯座 —— 原片的铁锈橙红，降饱和 */
  orange: '#d9622c',
  /** 点缀 10%：粗管线②/扶手/全息/导视 —— 原片屏幕是冷青蓝，不是薄荷绿 */
  teal: '#35a8c0',
  /** 地板次级色 / 机柜侧板 */
  softGrey: '#98a1a9',
  /** 窗与玻璃顶盖 */
  glass: '#bfe9ff',
  /** 灯：球形灯/灯带自发光（原片顶灯偏冷白，暖色只留给局部工作灯） */
  honey: '#f7d9a4',
  /** 仅屏幕底/铭牌底（< 3% 面积） */
  navy: '#0d1a26',
} as const

export const FLOOR_TOP = 0.15
export const PIPE_R = 0.05

type MatOver = Partial<{
  roughness: number
  metalness: number
  envMapIntensity: number
  emissive: string
  emissiveIntensity: number
}>

/** M1 磨砂金属：低金属度 + 中粗糙，有柔和高光不发闷 */
export function frosted(color: string, over: MatOver = {}) {
  return { color, roughness: 0.6, metalness: 0.35, envMapIntensity: 0.5, ...over }
}

/** M2 发光玻璃：透明、极低粗糙、同色微发光、不写深度 */
export function glowGlass(color: string = ASTRO.glass, opacity = 0.32, emissiveIntensity = 0.4) {
  return {
    color,
    transparent: true,
    opacity,
    roughness: 0.08,
    metalness: 0,
    emissive: color,
    emissiveIntensity,
    depthWrite: false,
    side: THREE.DoubleSide,
  }
}

/** 树脂发光：自发光 + toneMapped=false → 过 Bloom 阈值泛光（Astroneer 树脂感） */
export function resin(color: string, emissiveIntensity = 1.4) {
  return { color, emissive: color, emissiveIntensity, toneMapped: false, roughness: 0.4, metalness: 0 }
}

/* ------------------------------------------------------------------ */
/* 圆角盒：替代站内所有裸 boxGeometry（边角变圆）                        */
/* ------------------------------------------------------------------ */

/** 圆角盒 mesh：size=[w,h,d]，radius 自动钳到最短边 45% */
export function RBox({
  size,
  radius = 0.015,
  position,
  rotation,
  name,
  children,
}: {
  size: [number, number, number]
  radius?: number
  position?: [number, number, number]
  rotation?: [number, number, number]
  name?: string
  children?: ReactNode
}) {
  // §CM：size 按分量取标量（数组 prop 每次渲染都是新引用），语义不变
  const sx = size[0]
  const sy = size[1]
  const sz = size[2]
  const geo = useMemo(() => {
    const r = Math.min(radius, Math.min(sx, sy, sz) * 0.45)
    return new RoundedBoxGeometry(sx, sy, sz, 2, Math.max(0.002, r))
  }, [sx, sy, sz, radius])
  useDisposeOnUnmount(geo)
  return (
    <mesh geometry={geo} position={position} rotation={rotation} name={name} raycast={RAYCAST_OFF}>
      {children}
    </mesh>
  )
}

/* ------------------------------------------------------------------ */
/* 实例布局工具（沿用 StationOutfitting 范式：固定种子 + useLayoutEffect） */
/* ------------------------------------------------------------------ */

function mulberry32(seed: number) {
  let a = seed
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = Math.imul(t ^ (t >>> 7), 61 | t) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function useLayout(
  ref: RefObject<THREE.InstancedMesh | null>,
  count: number,
  build: (d: THREE.Object3D, c: THREE.Color, rnd: () => number, i: number) => void,
  seed = 1,
) {
  useLayoutEffect(() => {
    const m = ref.current
    if (!m) return
    const d = new THREE.Object3D()
    const c = new THREE.Color()
    const rnd = mulberry32(seed + count)
    for (let i = 0; i < count; i++) {
      d.position.set(0, 0, 0)
      d.quaternion.identity()
      d.scale.set(1, 1, 1)
      build(d, c, rnd, i)
      d.updateMatrix()
      m.setMatrixAt(i, d.matrix)
      m.setColorAt(i, c)
    }
    m.instanceMatrix.needsUpdate = true
    if (m.instanceColor) m.instanceColor.needsUpdate = true
  }, [ref, count, build, seed])
}

const UP = new THREE.Vector3(0, 1, 0)
type V3 = [number, number, number]

/** 多个 RBox 圆角盒合并为单几何（逐项复刻 RBox：分段 2、半径钳到最短边 45%、下限 0.002） */
export function mergedRBoxes(specs: { p: V3; s: V3; rad?: number; r?: V3 }[]): THREE.BufferGeometry {
  const geos = specs.map(({ p, s, rad = 0.015, r }) => {
    const radius = Math.min(rad, Math.min(s[0], s[1], s[2]) * 0.45)
    const g = new RoundedBoxGeometry(s[0], s[1], s[2], 2, Math.max(0.002, radius))
    if (r) g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(r[0], r[1], r[2])))
    g.translate(p[0], p[1], p[2])
    return g
  })
  const merged = mergeGeometries(geos, false)
  geos.forEach((g) => g.dispose())
  return merged ?? new THREE.BoxGeometry(1, 1, 1)
}

/** 多段异色圆管合并为一个带顶点色的 BufferGeometry（vertexColors 材质一次画完） */
export function mergedColoredRods(specs: { from: V3; to: V3; r: number; color: string }[]): THREE.BufferGeometry {
  const geos = specs.map(({ from, to, r, color }) => {
    const a = new THREE.Vector3(...from)
    const b = new THREE.Vector3(...to)
    const dir = b.clone().sub(a)
    const len = dir.length() || 0.001
    const g = new THREE.CylinderGeometry(r, r, len, 10, 1)
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, dir.normalize()))
    g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2)
    const c = new THREE.Color(color)
    const n = g.attributes.position.count
    const arr = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) {
      arr[i * 3] = c.r
      arr[i * 3 + 1] = c.g
      arr[i * 3 + 2] = c.b
    }
    g.setAttribute('color', new THREE.BufferAttribute(arr, 3))
    return g
  })
  const merged = mergeGeometries(geos, false)
  geos.forEach((g) => g.dispose())
  return merged ?? new THREE.BufferGeometry()
}

const _a = new THREE.Vector3()
const _b = new THREE.Vector3()
/** 把单位圆柱（r=1,h=1）摆成 from→to 的圆杆 */
function placeRod(d: THREE.Object3D, from: V3, to: V3, radius: number) {
  _a.set(from[0], from[1], from[2])
  _b.set(to[0], to[1], to[2])
  const dir = _b.clone().sub(_a)
  const len = dir.length() || 0.001
  d.position.set((_a.x + _b.x) / 2, (_a.y + _b.y) / 2, (_a.z + _b.z) / 2)
  d.quaternion.setFromUnitVectors(UP, dir.normalize())
  d.scale.set(radius, len, radius)
}

const ringAt = (deg: number, r: number, y: number): V3 => [
  STATION_RING.cx + r * Math.cos((deg * Math.PI) / 180),
  y,
  STATION_RING.cz + r * Math.sin((deg * Math.PI) / 180),
]
/** 两舱门洞 ±12°（控制舱 120° / 泊位舱 240°）：管线在此断开并以法兰收口 */
const inCabinDoor = (deg: number) =>
  Math.abs(deg - CONTROL_CABIN.angleDeg) <= 12 || Math.abs(deg - BERTH_CABIN.angleDeg) <= 12

/* ------------------------------------------------------------------ */
/* ① 环廊肋拱 ×12：胶囊舱段拼接（merged 单 mesh）                        */
/* ------------------------------------------------------------------ */

/** 肋拱：半椭圆拱，脚在 y 1.10 贴内外壁，顶在 y ≈ 2.04（天花 2.29 / 桥架 2.18 之下） */
export function RingRibs() {
  const geo = useMemo(() => {
    const geos = STATION_COLUMNS.map((c) => {
      const a = Math.atan2(c.z - STATION_RING.cz, c.x - STATION_RING.cx)
      const g = new THREE.TorusGeometry(1.95, 0.06, 10, 48, Math.PI)
      g.scale(1, 0.48, 1)
      g.rotateY(-a)
      g.translate(c.x, 1.1, c.z)
      return g
    })
    const merged = mergeGeometries(geos, false)
    geos.forEach((g) => g.dispose())
    return merged ?? new THREE.BufferGeometry()
  }, [])
  useDisposeOnUnmount(geo)
  return (
    <mesh geometry={geo} name="station-astro-ribs" raycast={RAYCAST_OFF}>
      <meshStandardMaterial {...frosted(ASTRO.warmWhite)} />
    </mesh>
  )
}

/* ------------------------------------------------------------------ */
/* ② 粗壮彩色管线：外筒壁上方三主管（橙/青/蜜黄）+ 12 根立柱落管 + 法兰    */
/* ------------------------------------------------------------------ */

interface RodSpec {
  from: V3
  to: V3
  color: string
  /** 覆盖默认主管半径（饰边等细件） */
  r?: number
}

function buildPipeSpecs() {
  const pipes: RodSpec[] = []
  const flanges: RodSpec[] = []
  const levels: { y: number; color: string }[] = [
    { y: 1.84, color: ASTRO.orange },
    { y: 1.96, color: ASTRO.teal },
    { y: 2.08, color: ASTRO.honey },
  ]
  const R = 6.55
  for (let deg = 0; deg < 360; deg += 6) {
    const mid = deg + 3
    if (inCabinDoor(mid)) continue
    for (const lv of levels) pipes.push({ from: ringAt(deg, R, lv.y), to: ringAt(deg + 6, R, lv.y), color: lv.color })
  }
  // 法兰：每 30° 一道 + 门洞两端收口
  for (let deg = 0; deg < 360; deg += 30) {
    for (const lv of levels) {
      flanges.push({ from: ringAt(deg - 0.9, R, lv.y), to: ringAt(deg + 0.9, R, lv.y), color: ASTRO.softGrey })
    }
  }
  for (const edge of [108, 132, 228, 252]) {
    for (const lv of levels) {
      flanges.push({ from: ringAt(edge - 0.8, R, lv.y), to: ringAt(edge + 0.8, R, lv.y), color: ASTRO.softGrey })
    }
  }
  // 立柱内侧落管 ×12（橙/青交替），从主管高度落到地面 0.3，底部法兰
  // §245：0° 立柱已为气闸出口让位，落管同理跳过，否则门口正中竖一根橙色管
  STATION_COLUMNS.forEach((c, i) => {
    if (i === STATION_COLUMN_SKIP) return
    const a = Math.atan2(c.z - STATION_RING.cz, c.x - STATION_RING.cx)
    const x = STATION_RING.cx + 5.25 * Math.cos(a)
    const z = STATION_RING.cz + 5.25 * Math.sin(a)
    const color = i % 2 === 0 ? ASTRO.orange : ASTRO.teal
    pipes.push({ from: [x, 2.0, z], to: [x, 0.3, z], color })
    flanges.push({ from: [x, 0.3, z], to: [x, 0.38, z], color: ASTRO.softGrey })
  })
  // 气闸舱玻璃顶盖两侧的亮橙饰边（沿连廊 X 向）
  pipes.push({ from: [-0.1, 1.72, 0.56], to: [1.0, 1.72, 0.56], color: ASTRO.orange, r: 0.03 })
  pipes.push({ from: [-0.1, 1.72, -0.56], to: [1.0, 1.72, -0.56], color: ASTRO.orange, r: 0.03 })
  return { pipes, flanges }
}

export function PipeRuns() {
  const { pipes, flanges } = useMemo(buildPipeSpecs, [])
  const pipeRef = useRef<THREE.InstancedMesh>(null)
  const flangeRef = useRef<THREE.InstancedMesh>(null)
  // useCallback 稳定 build 引用（审阅者建议：否则父组件重渲染会重写全部实例矩阵；幂等但无谓）
  const buildPipes = useCallback(
    (d: THREE.Object3D, c: THREE.Color, _rnd: () => number, i: number) => {
      const s = pipes[i]
      placeRod(d, s.from, s.to, s.r ?? PIPE_R)
      c.set(s.color)
    },
    [pipes],
  )
  const buildFlanges = useCallback(
    (d: THREE.Object3D, c: THREE.Color, _rnd: () => number, i: number) => {
      const s = flanges[i]
      placeRod(d, s.from, s.to, 0.078)
      c.set(s.color)
    },
    [flanges],
  )
  useLayout(pipeRef, pipes.length, buildPipes, 501)
  useLayout(flangeRef, flanges.length, buildFlanges, 502)
  return (
    <>
      <instancedMesh ref={pipeRef} args={[undefined, undefined, pipes.length]} name="station-astro-pipes" raycast={RAYCAST_OFF}>
        <cylinderGeometry args={[1, 1, 1, 8, 1]} />
        <meshStandardMaterial roughness={0.55} metalness={0.3} envMapIntensity={0.5} />
      </instancedMesh>
      <instancedMesh ref={flangeRef} args={[undefined, undefined, flanges.length]} name="station-astro-pipe-flanges" raycast={RAYCAST_OFF}>
        <cylinderGeometry args={[1, 1, 1, 10, 1]} />
        <meshStandardMaterial color="#ffffff" roughness={0.6} metalness={0.35} envMapIntensity={0.5} />
      </instancedMesh>
    </>
  )
}

/* ------------------------------------------------------------------ */
/* ③ 模块化方形地板：0.45 圆角砖 ×≈470（InstancedMesh 单 draw call）      */
/* ------------------------------------------------------------------ */

function buildFloorTiles() {
  const out: { x: number; z: number; c: string }[] = []
  const rnd = mulberry32(2024)
  const pitch = 0.48
  for (let gx = -15; gx <= 15; gx++) {
    for (let gz = -15; gz <= 15; gz++) {
      const x = STATION_RING.cx + gx * pitch
      const z = gz * pitch
      const r = Math.hypot(x - STATION_RING.cx, z)
      const inRing = r > 4.1 && r < 6.86
      const inHall = x > 0.95 && x < 4.0 && Math.abs(z) < 1.55
      if (!inRing && !inHall) continue
      const t = rnd()
      const shade = 0.96 + rnd() * 0.04
      const base = new THREE.Color(t < 0.7 ? ASTRO.warmWhite : ASTRO.softGrey)
      const c = t < 0.95 ? base.multiplyScalar(shade) : new THREE.Color(t < 0.975 ? ASTRO.orange : ASTRO.teal)
      out.push({ x, z, c: '#' + c.getHexString() })
    }
  }
  return out
}

export function FloorTiles() {
  const tiles = useMemo(buildFloorTiles, [])
  const tileGeo = useMemo(() => new RoundedBoxGeometry(0.45, 0.03, 0.45, 1, 0.012), [])
  useDisposeOnUnmount(tileGeo)
  const ref = useRef<THREE.InstancedMesh>(null)
  const build = useCallback(
    (d: THREE.Object3D, c: THREE.Color, _rnd: () => number, i: number) => {
      const t = tiles[i]
      d.position.set(t.x, FLOOR_TOP + 0.015, t.z)
      c.set(t.c)
    },
    [tiles],
  )
  useLayout(ref, tiles.length, build, 503)
  return (
    <instancedMesh
      ref={ref}
      args={[tileGeo, undefined, tiles.length]}
      name="station-astro-floor-tiles"
      receiveShadow
      raycast={RAYCAST_OFF}
    >
      <meshStandardMaterial color="#ffffff" roughness={0.7} metalness={0.05} envMapIntensity={0.35} />
    </instancedMesh>
  )
}

/* ------------------------------------------------------------------ */
/* ④ 球形灯：12 颗挂肋拱顶 + 到站厅 2 颗大灯（InstancedMesh 单 draw call） */
/* ------------------------------------------------------------------ */

function buildOrbs() {
  const orbs: { p: V3; r: number }[] = STATION_COLUMNS.map((c) => ({ p: [c.x, 1.99, c.z], r: 0.07 }))
  orbs.push({ p: [2.0, 2.04, 0], r: 0.14 }, { p: [3.9, 2.04, 0], r: 0.14 })
  return orbs
}

export function OrbLamps() {
  const orbs = useMemo(buildOrbs, [])
  const ref = useRef<THREE.InstancedMesh>(null)
  const build = useCallback(
    (d: THREE.Object3D, _c: THREE.Color, _rnd: () => number, i: number) => {
      const o = orbs[i]
      d.position.set(o.p[0], o.p[1], o.p[2])
      d.scale.setScalar(o.r)
    },
    [orbs],
  )
  useLayout(ref, orbs.length, build, 504)
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, orbs.length]} name="station-astro-orb-lamps" raycast={RAYCAST_OFF}>
      <sphereGeometry args={[1, 16, 12]} />
      <meshStandardMaterial {...resin(ASTRO.honey, 1.5)} />
    </instancedMesh>
  )
}

/* ------------------------------------------------------------------ */
/* ⑤ 气闸舱玻璃顶盖：半椭圆柱玻璃 + 3 道半拱肋 + 背光板                   */
/* ------------------------------------------------------------------ */

/** 顶盖底沿 y=1.70（门楣顶）、顶 y≈2.21（连廊顶 2.25 之下）、x −0.1…1.0 */
export const CANOPY_BASE_Y = 1.7

export function AirlockCanopy() {
  const glassGeo = useMemo(() => {
    // 单位半圆柱：先绕 Z 转 90° 让轴向对齐 X，再压扁 Y 成半椭圆
    const g = new THREE.CylinderGeometry(0.52, 0.52, 1.1, 24, 1, true, 0, Math.PI)
    g.rotateZ(Math.PI / 2)
    g.scale(1, 0.98, 1)
    g.translate(0.45, CANOPY_BASE_Y, 0)
    return g
  }, [])
  const ribGeo = useMemo(() => {
    const geos = [-0.08, 0.45, 0.98].map((x) => {
      const g = new THREE.TorusGeometry(0.55, 0.035, 8, 32, Math.PI)
      g.rotateY(Math.PI / 2)
      g.translate(x, CANOPY_BASE_Y, 0)
      return g
    })
    const merged = mergeGeometries(geos, false)
    geos.forEach((g) => g.dispose())
    return merged ?? new THREE.BufferGeometry()
  }, [])
  useDisposeOnUnmount(glassGeo, ribGeo)
  return (
    <group name="station-airlock-canopy">
      {/* 背光板：封住 GLB 门洞上缘，给玻璃一个暖光底（读作采光的顶盖） */}
      <RBox size={[0.06, 0.5, 1.1]} radius={0.02} position={[0.12, CANOPY_BASE_Y + 0.25, 0]}>
        <meshStandardMaterial color={ASTRO.warmWhite} emissive={ASTRO.honey} emissiveIntensity={0.3} roughness={0.7} metalness={0.05} />
      </RBox>
      <mesh geometry={glassGeo} name="station-airlock-canopy-glass" raycast={RAYCAST_OFF}>
        <meshStandardMaterial {...glowGlass(ASTRO.glass, 0.34, 0.45)} />
      </mesh>
      <mesh geometry={ribGeo} name="station-airlock-canopy-ribs" raycast={RAYCAST_OFF}>
        <meshStandardMaterial {...frosted(ASTRO.warmWhite)} />
      </mesh>
    </group>
  )
}

/* ------------------------------------------------------------------ */
/* ⑥ 透明发光胶囊舱（休眠舱 ×2 叠放；壳/玻璃/状态条各 1 合并 mesh）        */
/* ------------------------------------------------------------------ */

/** 原点在底部中心、正面 +Z；两舱叠放 y 0.14 / 0.43（与旧休眠舱同位）
 *  几何复用 Greebles.mergedBeveledBoxes（圆角半径自动按最短边 42% 钳制） */
export function CapsulePod() {
  const shellGeo = useMemo(
    () =>
      mergedBeveledBoxes(
        [
          { p: [0, 0.14, 0], s: [0.52, 0.27, 0.3] },
          { p: [0, 0.43, 0], s: [0.52, 0.27, 0.3] },
          { p: [0, 0.29, -0.1], s: [0.5, 0.03, 0.24] },
        ],
        0.09,
      ),
    [],
  )
  const glassGeo = useMemo(
    () =>
      mergedBeveledBoxes(
        [
          { p: [0.06, 0.14, 0.148], s: [0.36, 0.17, 0.02] },
          { p: [0.06, 0.43, 0.148], s: [0.36, 0.17, 0.02] },
        ],
        0.07,
      ),
    [],
  )
  const barGeo = useMemo(
    () =>
      mergedBeveledBoxes(
        [
          { p: [-0.17, 0.23, 0.152], s: [0.1, 0.025, 0.015] },
          { p: [-0.17, 0.52, 0.152], s: [0.1, 0.025, 0.015] },
          { p: [0, 0.05, 0.152], s: [0.4, 0.025, 0.015] },
        ],
        0.01,
      ),
    [],
  )
  useDisposeOnUnmount(shellGeo, glassGeo, barGeo)
  return (
    <group name="station-astro-capsule-pod">
      <mesh geometry={shellGeo} raycast={RAYCAST_OFF}>
        <meshStandardMaterial {...frosted(ASTRO.warmWhite)} />
      </mesh>
      <mesh geometry={glassGeo} raycast={RAYCAST_OFF}>
        <meshStandardMaterial {...glowGlass(ASTRO.honey, 0.55, 0.9)} />
      </mesh>
      <mesh geometry={barGeo} raycast={RAYCAST_OFF}>
        <meshStandardMaterial {...resin(ASTRO.teal, 1.2)} />
      </mesh>
    </group>
  )
}

/* ------------------------------------------------------------------ */

export default function StationAstroneerKit() {
  return (
    <group name="station-astroneer-kit">
      <RingRibs />
      <PipeRuns />
      <FloorTiles />
      <OrbLamps />
      <AirlockCanopy />
    </group>
  )
}
