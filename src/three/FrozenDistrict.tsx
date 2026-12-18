/**
 * FrozenDistrict —— 港区东南侧翼 · 冰封城市近景街区（可步行，带碰撞）
 * ================================================================
 * 背景：远景 `FrozenCity` 只提供天际线剪影；玩家在港区里缺少可走进去的冰封街区。
 * 位置选在东南侧翼（岛心半径 66m 的切向街道，角度 0.78 rad），不挡 `frozen-city`
 * 西南机位的主天际线，也不动既有建筑/交互点/出生点。
 *
 * 性能：全部静态楼体/高架/车辆/灯杆/护栏/冰锥按材质用 `mergedBoxes` 合并成十余个
 * draw call；雪堆走单个 InstancedMesh；楼体与街边车辆注册 OBB 碰撞（禁穿墙/穿车）。
 */
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { mergedBoxes, type BoxSpec } from './models/Greebles'
import { collisionRegistry } from './collisionRegistry'
import { MAT } from './portUegKit'

const A0 = 0.78
const R0 = 66
const CENTER_X = Math.cos(A0) * R0
const CENTER_Z = Math.sin(A0) * R0
const YAW = -A0
const STREET_HALF = 3.9

/** 局部（街道坐标）→ 岛局部世界坐标 */
function streetToLocal(lx: number, lz: number): [number, number] {
  const c = Math.cos(A0)
  const s = Math.sin(A0)
  return [CENTER_X + lx * c - lz * s, CENTER_Z + lx * s + lz * c]
}

/* ---------------- 合并几何桶 ---------------- */

const BUCKET_KEYS = [
  'facadeA',
  'facadeB',
  'facadeC',
  'concrete',
  'steel',
  'dark',
  'snow',
  'ice',
  'white',
  'red',
  'olive',
  'glass',
  'glowWarm',
  'glowCyan',
  'glowRed',
] as const
type BucketKey = (typeof BUCKET_KEYS)[number]
type Buckets = Record<BucketKey, BoxSpec[]>

const B: Buckets = {
  facadeA: [],
  facadeB: [],
  facadeC: [],
  concrete: [],
  steel: [],
  dark: [],
  snow: [],
  ice: [],
  white: [],
  red: [],
  olive: [],
  glass: [],
  glowWarm: [],
  glowCyan: [],
  glowRed: [],
}

function put(k: BucketKey, x: number, y: number, z: number, sx: number, sy: number, sz: number, rx = 0, ry = 0, rz = 0) {
  const spec: BoxSpec = { p: [x, y, z], s: [sx, sy, sz] }
  if (rx || ry || rz) spec.r = [rx, ry, rz]
  B[k].push(spec)
}

type Drift = { x: number; z: number; sx: number; sy: number; sz: number; ry: number }
const DRIFTS: Drift[] = []

type Collider = { id: string; lx: number; lz: number; hw: number; hd: number; rot: number }
const COLLIDERS: Collider[] = []

let seed = 0x6d2b79f5
const rnd = () => {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
  return seed / 4294967296
}

/* ---------------- 街区布局 ---------------- */

type BlockDef = {
  id: string
  side: 1 | -1
  z: number
  w: number
  d: number
  h: number
  floors: number
  variant: 'a' | 'b' | 'c'
  billboard?: boolean
}

const BLOCKS: BlockDef[] = [
  { id: 'L1', side: -1, z: -17.5, w: 8.0, d: 9.5, h: 10.5, floors: 4, variant: 'a' },
  { id: 'L2', side: -1, z: -5.5, w: 8.5, d: 10.5, h: 13.5, floors: 5, variant: 'b', billboard: true },
  { id: 'L3', side: -1, z: 7.0, w: 8.0, d: 11.0, h: 8.5, floors: 3, variant: 'a' },
  { id: 'L4', side: -1, z: 18.5, w: 8.5, d: 10.0, h: 6.8, floors: 2, variant: 'c' },
  { id: 'R1', side: 1, z: -17.0, w: 8.0, d: 10.0, h: 7.8, floors: 3, variant: 'c' },
  { id: 'R2', side: 1, z: -5.0, w: 8.5, d: 10.5, h: 11.5, floors: 4, variant: 'a', billboard: true },
  { id: 'R3', side: 1, z: 7.5, w: 8.0, d: 11.0, h: 9.2, floors: 3, variant: 'b' },
  { id: 'R4', side: 1, z: 19.0, w: 8.5, d: 10.5, h: 12.4, floors: 4, variant: 'a' },
]

const VZ = 23.6
const VIADUCT_HALF = 13.0
const DECK_TOP = 5.225

function addDrift(x: number, z: number, sx: number, sy: number, sz: number, ry = 0) {
  DRIFTS.push({ x, z, sx, sy, sz, ry })
}

function addBlocks() {
  BUCKET_KEYS.forEach((k) => {
    B[k].length = 0
  })
  DRIFTS.length = 0
  COLLIDERS.length = 0
  seed = 0x6d2b79f5

  for (const b of BLOCKS) {
    const lx = b.side * (STREET_HALF + b.w / 2)
    const faceX = lx - b.side * (b.w / 2)
    const front = (dx: number) => faceX - b.side * dx
    const bucket: BucketKey = b.variant === 'a' ? 'facadeA' : b.variant === 'b' ? 'facadeB' : 'facadeC'
    put(bucket, lx, b.h / 2, b.z, b.w, b.h, b.d)
    COLLIDERS.push({ id: b.id, lx, lz: b.z, hw: b.w / 2, hd: b.d / 2, rot: 0 })

    // 基座 + 楼层腰线 + 檐口
    put('concrete', lx, 0.35, b.z, b.w + 0.5, 0.7, b.d + 0.5)
    const upperH = (b.h - 3.6) / Math.max(1, b.floors - 1)
    for (let k = 0; k < b.floors - 1; k++) {
      const ly = 3.6 + k * upperH
      put('concrete', lx, ly, b.z, b.w + 0.22, 0.2, b.d + 0.22)
      // 腰线顶面残雪（朝街一侧）
      put('snow', front(0.12), ly + 0.15, b.z, 0.28, 0.08, b.d * 0.86)
    }
    put('concrete', lx, b.h - 0.15, b.z, b.w + 0.36, 0.32, b.d + 0.36)

    // 屋顶压雪 + 零散雪块
    put('snow', lx, b.h + 0.18, b.z, b.w + 0.12, 0.26, b.d + 0.12)
    for (let k = 0; k < 3; k++) {
      const sz = b.z + (rnd() - 0.5) * b.d * 0.75
      const sx = lx + (rnd() - 0.5) * b.w * 0.55
      put('snow', sx, b.h + 0.36, sz, 1.4 + rnd() * 1.4, 0.22 + rnd() * 0.18, 1.2 + rnd() * 1.2)
    }

    // 檐口垂冰（朝向街道一侧）
    for (let k = 0; k < 6; k++) {
      const len = 0.4 + rnd() * 1.0
      const z = b.z + (k - 2.5) * (b.d * 0.13)
      put('ice', front(0.08), b.h - 0.31 - len / 2, z, 0.09, len, 0.09)
    }

    // 零星亮窗：街面两侧楼上未熄灭的暖/冷应急灯（面片贴在墙面外 3cm）
    for (let k = 0; k < 2; k++) {
      if (rnd() < 0.7) {
        const fi = k === 0 ? Math.floor(rnd() * Math.max(1, b.floors - 1)) : Math.max(0, b.floors - 2)
        const wy = 3.6 + Math.min(Math.max(0, b.floors - 2), fi) * upperH + upperH * 0.44
        const wz = b.z + (k === 0 ? -1 : 1) * b.d * (0.15 + rnd() * 0.1)
        put(rnd() < 0.64 ? 'glowWarm' : 'glowCyan', front(0.035), wy, wz, 0.045, 0.78, 1.05)
      }
    }

    // 店面：雨棚 + 卷帘门 + 招牌 + 雨棚垂冰 + 落水管
    put('concrete', front(0.4), 3.0, b.z, 0.95, 0.14, b.d * 0.72)
    put('snow', front(0.4), 3.1, b.z, 0.86, 0.09, b.d * 0.68)
    put('dark', front(0.05), 1.55, b.z, 0.1, 2.4, b.d * 0.55)
    put('steel', front(0.09), 1.6, b.z - b.d * 0.29, 0.12, 2.7, 0.12)
    put('steel', front(0.09), 1.6, b.z + b.d * 0.29, 0.12, 2.7, 0.12)
    const signBucket: BucketKey = b.id === 'L1' || b.id === 'R3' ? 'red' : b.id === 'R1' ? 'olive' : 'white'
    put(signBucket, front(0.13), 3.32, b.z, 0.12, 0.36, b.d * 0.52)
    for (let k = 0; k < 5; k++) {
      const len = 0.3 + rnd() * 0.7
      put('ice', front(0.82), 2.93 - len / 2, b.z + (k - 2) * (b.d * 0.12), 0.07, len, 0.07)
    }
    put('steel', front(0.07), b.h * 0.5, b.z - b.d * 0.42, 0.1, b.h, 0.1)

    // 屋顶设备箱 + 残破广告牌 / 外露钢筋
    put('steel', lx + b.side * 1.2, b.h + 0.62, b.z + b.d * 0.22, 1.1, 0.9, 0.8)
    put('snow', lx + b.side * 1.2, b.h + 1.12, b.z + b.d * 0.22, 1.16, 0.12, 0.86)
    if (b.billboard) {
      for (const dz of [-1.15, 1.15]) {
        put('steel', lx + b.side * 0.4, b.h + 1.1, b.z + dz, 0.14, 1.8, 0.14)
      }
      put(b.id === 'L2' ? 'red' : 'white', lx + b.side * 0.4, b.h + 1.78, b.z, 0.16, 1.1, 3.0)
      put('snow', lx + b.side * 0.4, b.h + 2.37, b.z, 0.22, 0.1, 3.05)
      // 广告牌顶部红色障碍灯
      put('glowRed', lx + b.side * 0.4, b.h + 2.52, b.z - 1.3, 0.14, 0.14, 0.14)
      put('glowRed', lx + b.side * 0.4, b.h + 2.52, b.z + 1.3, 0.14, 0.14, 0.14)
    } else {
      for (let k = 0; k < 3; k++) {
        put(
          'steel',
          lx - b.side * 1.6 + k * 0.9,
          b.h + 0.82,
          b.z - b.d * 0.3,
          0.09,
          1.7,
          0.09,
          0.16 * (k - 1),
          0,
          0.15 * (k - 1),
        )
      }
    }

    // 街边雪堆（沿建筑脚）
    for (let k = 0; k < 3; k++) {
      const dz = (k - 1) * (b.d * 0.32) + (rnd() - 0.5) * 0.8
      addDrift(front(0.45 + rnd() * 0.35), b.z + dz, 0.55 + rnd() * 0.5, 0.3 + rnd() * 0.28, 0.9 + rnd() * 0.9, rnd() * 3.14)
    }
  }
}

/* ---------------- 车辆 ---------------- */

type PaintKey = 'white' | 'red' | 'olive'
type VehicleKind = 'sedan' | 'van' | 'bus'

type VehicleDef = { kind: VehicleKind; x: number; z: number; yaw: number; paint: PaintKey; baseY?: number; collide?: boolean }

const STREET_VEHICLES: VehicleDef[] = [
  { kind: 'sedan', x: -2.05, z: -12.5, yaw: 0.06, paint: 'white', collide: true },
  { kind: 'sedan', x: 2.05, z: -4.0, yaw: Math.PI + 0.05, paint: 'olive', collide: true },
  { kind: 'sedan', x: -2.0, z: 4.5, yaw: -0.08, paint: 'red', collide: true },
  { kind: 'van', x: 1.95, z: 10.5, yaw: 0.03, paint: 'white', collide: true },
  { kind: 'bus', x: -1.55, z: 18.0, yaw: 0.02, paint: 'red', collide: true },
  { kind: 'sedan', x: -4.2, z: VZ, yaw: 0.05, paint: 'olive', baseY: DECK_TOP },
  { kind: 'van', x: 5.6, z: VZ + 0.2, yaw: Math.PI - 0.04, paint: 'white', baseY: DECK_TOP },
]

function addVehicle(v: VehicleDef) {
  const { x, z, yaw } = v
  const baseY = v.baseY ?? 0
  const c = Math.cos(yaw)
  const s = Math.sin(yaw)
  const off = (dx: number, dz: number): [number, number] => [x + dx * c + dz * s, z - dx * s + dz * c]
  const part = (k: BucketKey, dx: number, dy: number, dz: number, sx: number, sy: number, sz: number) => {
    const [wx, wz] = off(dx, dz)
    put(k, wx, baseY + dy, wz, sx, sy, sz, 0, yaw, 0)
  }
  const paint: BucketKey = v.paint
  if (v.kind === 'sedan') {
    part(paint, 0, 0.58, 0, 1.72, 0.56, 4.15)
    part(paint, 0, 1.08, -0.15, 1.52, 0.52, 2.05)
    part('glass', 0, 1.1, -0.15, 1.545, 0.32, 1.66)
    part('glass', 0, 1.1, 0.9, 1.32, 0.3, 0.05)
    part('glass', 0, 1.1, -1.2, 1.32, 0.3, 0.05)
    for (const dx of [-0.76, 0.76]) for (const dz of [-1.25, 1.25]) part('dark', dx, 0.31, dz, 0.23, 0.52, 0.58)
    part('snow', 0, 1.4, -0.15, 1.5, 0.12, 1.9)
    part('snow', 0, 0.9, 1.4, 1.56, 0.08, 0.95)
    part('snow', 0, 0.9, -1.6, 1.56, 0.08, 0.7)
    if (v.collide) COLLIDERS.push({ id: 'v-sedan-' + z.toFixed(0), lx: x, lz: z, hw: 0.95, hd: 2.15, rot: yaw })
  } else if (v.kind === 'van') {
    part(paint, 0, 1.05, 0, 2.0, 1.55, 5.2)
    part('glass', 0, 1.45, 0.5, 2.02, 0.5, 2.2)
    part('glass', 0, 1.45, 2.62, 1.7, 0.52, 0.05)
    part('glass', 0, 1.45, -2.62, 1.7, 0.5, 0.05)
    for (const dx of [-0.9, 0.9]) for (const dz of [-1.7, 1.7]) part('dark', dx, 0.32, dz, 0.26, 0.58, 0.66)
    part('snow', 0, 1.9, 0, 1.92, 0.14, 4.8)
    part('snow', 0, 1.42, 2.3, 1.8, 0.1, 0.7)
    if (v.collide) COLLIDERS.push({ id: 'v-van-' + z.toFixed(0), lx: x, lz: z, hw: 1.05, hd: 2.65, rot: yaw })
  } else {
    part(paint, 0, 1.55, 0, 2.35, 2.55, 8.4)
    part('red', 0, 0.92, 0, 2.38, 0.34, 8.42)
    part('glass', 0, 1.95, 0, 2.37, 0.72, 7.2)
    part('glass', 0, 1.9, 4.22, 2.15, 0.86, 0.05)
    part('glass', 0, 1.9, -4.22, 2.15, 0.8, 0.05)
    for (const dx of [-1.12, 1.12]) for (const dz of [-2.6, 2.6]) part('dark', dx, 0.38, dz, 0.28, 0.72, 0.78)
    part('snow', 0, 2.95, 0, 2.25, 0.2, 7.9)
    if (v.collide) COLLIDERS.push({ id: 'v-bus-' + z.toFixed(0), lx: x, lz: z, hw: 1.25, hd: 4.3, rot: yaw })
  }
}

function addStreetFurniture() {
  // 街灯（灯臂朝街心）
  for (const [x, z] of [
    [-3.35, -17.2],
    [3.35, -8.2],
    [-3.35, 1.2],
    [3.35, 10.0],
    [-3.35, 18.4],
  ] as const) {
    const dir = -Math.sign(x)
    put('concrete', x, 0.16, z, 0.42, 0.32, 0.42)
    put('steel', x, 2.7, z, 0.12, 5.2, 0.12)
    put('steel', x + dir * 0.55, 5.1, z, 1.2, 0.09, 0.09)
    put('glowWarm', x + dir * 1.05, 5.0, z, 0.44, 0.1, 0.26)
    put('snow', x, 5.33, z, 0.2, 0.07, 0.2)
  }
  // 过街线缆
  for (const [y, z] of [
    [7.4, -10.2],
    [7.9, 0.6],
    [7.0, 11.6],
  ] as const) {
    put('steel', 0, y, z, 8.4, 0.045, 0.045)
  }
  // 街边防撞桩 + 护栏（巷口两侧）
  for (const x of [-3.55, 3.55]) {
    for (const z of [-23, -11.6, -0.2, 12.4, 22.4]) {
      put('steel', x, 0.55, z, 0.12, 0.95, 0.12)
      put('snow', x, 1.06, z, 0.2, 0.08, 0.2)
    }
  }
  for (const [z0, z1, x] of [
    [-22.4, -19.8, 3.55],
    [12.9, 15.6, 3.55],
    [-22.5, -20.2, -3.55],
    [13.4, 16.4, -3.55],
  ] as const) {
    const mid = (z0 + z1) / 2
    put('steel', x, 0.82, mid, 0.08, 0.08, Math.abs(z1 - z0))
  }
  // 街心雪堆
  addDrift(0.2, -17.5, 0.8, 0.2, 1.4, 0.4)
  addDrift(-1.2, 13.8, 1.1, 0.3, 2.0, 1.1)
  addDrift(2.6, 4.6, 0.8, 0.22, 1.4, 2.0)
  addDrift(-2.6, -7.0, 0.7, 0.22, 1.2, 0.8)
}

function addViaduct() {
  const span = VIADUCT_HALF * 2
  put('concrete', 0, 4.9, VZ, span, 0.65, 3.6)
  for (const ez of [VZ - 1.72, VZ + 1.72]) {
    put('concrete', 0, 5.15, ez, span, 0.95, 0.24)
    put('snow', 0, 5.68, ez, span - 0.4, 0.13, 0.36)
  }
  for (const px of [-10.5, -3.5, 3.5, 10.5]) {
    put('concrete', px, 2.35, VZ, 1.1, 4.7, 1.7)
    put('concrete', px, 0.3, VZ, 2.0, 0.6, 2.4)
    put('concrete', px, 4.45, VZ, 2.4, 0.42, 3.0)
  }
  // 桥面两侧护栏
  for (const ez of [VZ - 1.72, VZ + 1.72]) {
    put('steel', 0, 6.44, ez, span - 0.5, 0.08, 0.08)
    for (let px = -12; px <= 12.01; px += 2.4) {
      put('steel', px, 6.05, ez, 0.08, 0.85, 0.08)
    }
  }
  // 桥面零星雪带
  for (const [px, len] of [
    [-10.2, 4.2],
    [-3.0, 5.0],
    [8.8, 5.6],
  ] as const) {
    put('snow', px, DECK_TOP + 0.05, VZ + 0.95, len, 0.1, 1.0)
  }
}

function buildDistrict() {
  addBlocks()
  for (const v of STREET_VEHICLES) addVehicle(v)
  addStreetFurniture()
  addViaduct()
  // 角落雪堆补充
  addDrift(-2.6, 21.2, 0.9, 0.25, 1.4, 0.3)
  addDrift(2.8, -21.0, 0.8, 0.24, 1.3, 1.7)
}

buildDistrict()

/* ---------------- 冰封街面立面贴图（3 套变体） ---------------- */

function makeRuinFacadeTexture(seedIn: number, tone: number): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 512
  const ctx = c.getContext('2d')!
  ctx.scale(2, 2)
  let s = seedIn >>> 0
  const r = () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0
    return s / 4294967296
  }
  const walls = ['#465866', '#344956', '#56646d']
  const wall = walls[tone] ?? walls[0]
  ctx.fillStyle = wall
  ctx.fillRect(0, 0, 256, 256)

  // 顶部天光泛冷 + 底部暗压
  const topLight = ctx.createLinearGradient(0, 0, 0, 80)
  topLight.addColorStop(0, 'rgba(160,188,208,0.36)')
  topLight.addColorStop(1, 'rgba(160,188,208,0)')
  ctx.fillStyle = topLight
  ctx.fillRect(0, 0, 256, 80)
  const botDark = ctx.createLinearGradient(0, 170, 0, 256)
  botDark.addColorStop(0, 'rgba(6,14,22,0)')
  botDark.addColorStop(1, 'rgba(6,14,22,0.45)')
  ctx.fillStyle = botDark
  ctx.fillRect(0, 170, 256, 86)

  // 污渍云斑与雨水垂痕
  for (let i = 0; i < 26; i++) {
    const x = r() * 256
    const y = r() * 250
    const w = 1 + r() * 4
    const h = 18 + r() * 70
    const g = ctx.createLinearGradient(0, y, 0, y + h)
    g.addColorStop(0, `rgba(14,24,32,${0.06 + r() * 0.1})`)
    g.addColorStop(1, 'rgba(14,24,32,0)')
    ctx.fillStyle = g
    ctx.fillRect(x, y, w, h)
  }

  // 窗格：4 列 × 5 行
  const cols = 4
  const rows = 5
  const mx = 11
  const top = 10
  const cellW = (256 - mx * 2) / cols
  const cellH = (256 - top - 8) / rows
  for (let rr = 0; rr < rows; rr++) {
    for (let cc = 0; cc < cols; cc++) {
      const x = mx + cc * cellW
      const y = top + rr * cellH
      const wx = x + cellW * 0.17
      const wy = y + cellH * 0.16
      const ww = cellW * 0.66
      const wh = cellH * 0.58
      // 窗框
      ctx.fillStyle = 'rgba(126,148,160,0.32)'
      ctx.fillRect(wx - 1.8, wy - 1.8, ww + 3.6, wh + 3.6)
      const g = ctx.createLinearGradient(wx, wy, wx + ww, wy + wh)
      g.addColorStop(0, '#0a1823')
      g.addColorStop(1, '#203546')
      ctx.fillStyle = g
      ctx.fillRect(wx, wy, ww, wh)
      const roll = r()
      if (roll < 0.14) {
        // 结霜/破损玻璃
        ctx.fillStyle = 'rgba(162,196,214,0.55)'
        ctx.fillRect(wx, wy, ww, wh)
        ctx.strokeStyle = 'rgba(18,32,42,0.7)'
        ctx.lineWidth = 0.8
        ctx.beginPath()
        ctx.moveTo(wx + ww * 0.2, wy)
        ctx.lineTo(wx + ww * 0.55, wy + wh * 0.55)
        ctx.lineTo(wx + ww * 0.8, wy + wh)
        ctx.stroke()
      } else if (roll < 0.26) {
        // 未熄灭的暖色应急灯
        ctx.fillStyle = 'rgba(224,186,122,0.52)'
        ctx.fillRect(wx, wy, ww, wh)
      } else if (roll < 0.38) {
        ctx.fillStyle = 'rgba(128,184,212,0.42)'
        ctx.fillRect(wx, wy, ww, wh)
      }
      // 窗棂十字
      ctx.fillStyle = 'rgba(8,16,24,0.6)'
      ctx.fillRect(wx + ww * 0.5 - 1, wy, 2, wh)
      ctx.fillRect(wx, wy + wh * 0.44, ww, 1.6)
      // 窗台积雪
      ctx.fillStyle = 'rgba(204,226,240,0.55)'
      ctx.fillRect(wx - 2.4, wy + wh + 1.4, ww + 4.8, 2.6)
      if (r() < 0.55) {
        ctx.fillStyle = 'rgba(54,70,82,0.24)'
        ctx.fillRect(wx + r() * ww, wy + wh + 4, 1.4 + r() * 2, 6 + r() * 12)
      }
    }
    // 层间梁压线
    ctx.fillStyle = 'rgba(10,18,26,0.38)'
    ctx.fillRect(0, top + (rr + 1) * cellH - 1.2, 256, 2.4)
  }

  // 墙体竖向板缝
  ctx.fillStyle = 'rgba(10,18,26,0.28)'
  for (const sx of [64, 128, 192]) ctx.fillRect(sx, 0, 1.2, 256)

  // 近地霜层 + 霜晶
  const frost = ctx.createLinearGradient(0, 176, 0, 256)
  frost.addColorStop(0, 'rgba(206,230,244,0)')
  frost.addColorStop(0.65, 'rgba(206,230,244,0.28)')
  frost.addColorStop(1, 'rgba(222,240,250,0.58)')
  ctx.fillStyle = frost
  ctx.fillRect(0, 176, 256, 80)
  for (let i = 0; i < 70; i++) {
    const x = r() * 256
    const y = 184 + r() * 70
    ctx.fillStyle = `rgba(240,250,255,${0.14 + r() * 0.3})`
    ctx.beginPath()
    ctx.arc(x, y, 0.5 + r() * 1.7, 0, Math.PI * 2)
    ctx.fill()
  }

  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping
  tex.anisotropy = 4
  return tex
}

/* ---------------- 冰封街面贴图（车辙 + 结冰反光 + 残存标线） ---------------- */

function makeStreetIceTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 1024
  const ctx = c.getContext('2d')!
  let s = 0x1c9e3b1
  const r = () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0
    return s / 4294967296
  }
  ctx.fillStyle = '#232c33'
  ctx.fillRect(0, 0, 256, 1024)

  // 纵向色调带
  for (let i = 0; i < 24; i++) {
    const x = r() * 256
    const w = 10 + r() * 34
    ctx.fillStyle = `rgba(${r() < 0.5 ? '18,26,33' : '46,58,66'},${0.08 + r() * 0.1})`
    ctx.fillRect(x, 0, w, 1024)
  }

  // 两道车辙（湿黑沟 + 两侧结冰亮边）
  for (const lane of [76, 180]) {
    const rut = ctx.createLinearGradient(lane - 24, 0, lane + 24, 0)
    rut.addColorStop(0, 'rgba(10,15,20,0)')
    rut.addColorStop(0.5, 'rgba(10,15,20,0.44)')
    rut.addColorStop(1, 'rgba(10,15,20,0)')
    ctx.fillStyle = rut
    ctx.fillRect(lane - 24, 0, 48, 1024)
    for (const ex of [-18, 18]) {
      ctx.fillStyle = 'rgba(176,202,218,0.16)'
      ctx.fillRect(lane + ex - 2, 0, 4, 1024)
    }
  }

  // 冰面反光斑（偏冷亮斑，拉长成条）
  for (let i = 0; i < 26; i++) {
    const x = 34 + r() * 188
    const y = r() * 1024
    const w = 8 + r() * 20
    const h = 36 + r() * 110
    const g = ctx.createRadialGradient(x, y + h / 2, 0, x, y + h / 2, h / 2)
    g.addColorStop(0, `rgba(148,180,200,${0.1 + r() * 0.14})`)
    g.addColorStop(1, 'rgba(148,180,200,0)')
    ctx.fillStyle = g
    ctx.save()
    ctx.translate(x, y + h / 2)
    ctx.scale(w / h, 1)
    ctx.beginPath()
    ctx.arc(0, 0, h / 2, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
  }

  // 裂缝
  ctx.lineCap = 'round'
  for (let i = 0; i < 14; i++) {
    let x = 24 + r() * 208
    let y = r() * 980
    ctx.strokeStyle = `rgba(${r() < 0.5 ? '8,12,16' : '174,202,218'},${0.16 + r() * 0.16})`
    ctx.lineWidth = 0.8 + r() * 1.1
    ctx.beginPath()
    ctx.moveTo(x, y)
    for (let k = 0; k < 5; k++) {
      x += (r() - 0.5) * 26
      y += 14 + r() * 26
      ctx.lineTo(x, y)
    }
    ctx.stroke()
  }

  // 中央残存虚线（掉漆、被雪盖断）
  for (let y = 20; y < 1024; y += 126) {
    if (r() < 0.76) {
      ctx.fillStyle = 'rgba(198,178,122,0.26)'
      ctx.fillRect(124, y, 8, 40 + r() * 14)
      if (r() < 0.5) {
        ctx.fillStyle = 'rgba(35,44,51,0.7)'
        ctx.fillRect(124 + r() * 5, y + r() * 28, 4, 12 + r() * 16)
      }
    }
  }

  // 两侧路缘积雪 + 雪泥
  const edge = ctx.createLinearGradient(0, 0, 34, 0)
  edge.addColorStop(0, 'rgba(198,220,236,0.68)')
  edge.addColorStop(1, 'rgba(198,220,236,0)')
  ctx.fillStyle = edge
  ctx.fillRect(0, 0, 34, 1024)
  const edgeR = ctx.createLinearGradient(256, 0, 222, 0)
  edgeR.addColorStop(0, 'rgba(198,220,236,0.68)')
  edgeR.addColorStop(1, 'rgba(198,220,236,0)')
  ctx.fillStyle = edgeR
  ctx.fillRect(222, 0, 34, 1024)
  for (let i = 0; i < 140; i++) {
    const left = i % 2 === 0
    const x = left ? r() * 34 : 256 - r() * 34
    const y = r() * 1024
    const rx = 3 + r() * 10
    const ry = 8 + r() * 22
    ctx.fillStyle = `rgba(206,226,240,${0.12 + r() * 0.24})`
    ctx.beginPath()
    ctx.ellipse(x, y, rx, ry, (r() - 0.5) * 0.6, 0, Math.PI * 2)
    ctx.fill()
  }
  // 零星飞雪细点
  for (let i = 0; i < 260; i++) {
    ctx.fillStyle = `rgba(222,238,248,${0.08 + r() * 0.2})`
    ctx.fillRect(26 + r() * 204, r() * 1024, 0.8 + r() * 2.4, 0.8 + r() * 2.4)
  }

  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping
  tex.anisotropy = 4
  return tex
}

/* ---------------- 组件 ---------------- */

export default function FrozenDistrict({ origin = [0, 0, 0] }: { origin?: [number, number, number] }) {
  const geos = useMemo(() => {
    const out = {} as Record<BucketKey, THREE.BufferGeometry>
    for (const k of BUCKET_KEYS) out[k] = B[k].length ? mergedBoxes(B[k]) : new THREE.BufferGeometry()
    return out
  }, [])

  const mats = useMemo(
    () => ({
      facadeA: (() => {
        const tex = makeRuinFacadeTexture(0x41a7, 0)
        return new THREE.MeshStandardMaterial({ map: tex, emissive: '#6e8492', emissiveMap: tex, emissiveIntensity: 0.42, roughness: 0.78, metalness: 0.18 })
      })(),
      facadeB: (() => {
        const tex = makeRuinFacadeTexture(0x87c3, 1)
        return new THREE.MeshStandardMaterial({ map: tex, emissive: '#6e8492', emissiveMap: tex, emissiveIntensity: 0.42, roughness: 0.7, metalness: 0.26 })
      })(),
      facadeC: (() => {
        const tex = makeRuinFacadeTexture(0xc35f, 2)
        return new THREE.MeshStandardMaterial({ map: tex, emissive: '#6e8492', emissiveMap: tex, emissiveIntensity: 0.42, roughness: 0.84, metalness: 0.12 })
      })(),
      snow: new THREE.MeshStandardMaterial({ color: '#cfdde9', roughness: 0.94, metalness: 0.02 }),
      ice: new THREE.MeshStandardMaterial({ color: '#bfe4f6', roughness: 0.22, metalness: 0.06, transparent: true, opacity: 0.82 }),
      white: new THREE.MeshStandardMaterial({ color: '#b9c4c8', roughness: 0.66, metalness: 0.24 }),
      red: new THREE.MeshStandardMaterial({ color: '#8c3a30', roughness: 0.68, metalness: 0.22 }),
      olive: new THREE.MeshStandardMaterial({ color: '#4d584a', roughness: 0.74, metalness: 0.18 }),
      street: new THREE.MeshStandardMaterial({
        map: makeStreetIceTexture(),
        roughness: 0.6,
        metalness: 0.08,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      }),
    }),
    [],
  )

  useEffect(
    () => () => {
      Object.values(geos).forEach((g) => g.dispose())
      Object.values(mats).forEach((m) => {
        m.map?.dispose()
        m.dispose()
      })
    },
    [geos, mats],
  )

  useLayoutEffect(() => {
    const ox = origin[0]
    const oz = origin[2]
    for (const c of COLLIDERS) {
      const [lx, lz] = streetToLocal(c.lx, c.lz)
      const wx = ox + lx
      const wz = oz + lz
      collisionRegistry.register({
        id: `frozen-district:${c.id}`,
        x: wx,
        z: wz,
        r: Math.max(c.hw, c.hd) + 0.4,
        obb: { cx: wx, cz: wz, hw: c.hw, hd: c.hd, rot: YAW + c.rot },
      })
    }
    return () => {
      for (const c of COLLIDERS) collisionRegistry.unregister(`frozen-district:${c.id}`)
    }
  }, [origin])

  const driftRef = useRef<THREE.InstancedMesh>(null)
  useLayoutEffect(() => {
    const im = driftRef.current
    if (!im) return
    const m = new THREE.Matrix4()
    const q = new THREE.Quaternion()
    const e = new THREE.Euler()
    const p = new THREE.Vector3()
    const sc = new THREE.Vector3()
    DRIFTS.forEach((d, i) => {
      e.set(0, d.ry, 0)
      q.setFromEuler(e)
      p.set(d.x, d.sy * 0.55, d.z)
      sc.set(d.sx, d.sy, d.sz)
      m.compose(p, q, sc)
      im.setMatrixAt(i, m)
    })
    im.instanceMatrix.needsUpdate = true
  }, [])

  const mesh = (k: BucketKey, mat: THREE.Material) => (
    <mesh geometry={geos[k]} material={mat} raycast={() => null} />
  )

  return (
    <group name="port-frozen-district" position={[CENTER_X, 0, CENTER_Z]} rotation={[0, YAW, 0]}>
      {/* 冰封车行道 */}
      <mesh position={[0, 0.018, 0]} rotation={[-Math.PI / 2, 0, 0]} material={mats.street} raycast={() => null}>
        <planeGeometry args={[7.5, 47.4]} />
      </mesh>
      {mesh('facadeA', mats.facadeA)}
      {mesh('facadeB', mats.facadeB)}
      {mesh('facadeC', mats.facadeC)}
      {mesh('concrete', MAT.concrete)}
      {mesh('steel', MAT.steel)}
      {mesh('dark', MAT.steelDark)}
      {mesh('snow', mats.snow)}
      {mesh('ice', mats.ice)}
      {mesh('white', mats.white)}
      {mesh('red', mats.red)}
      {mesh('olive', mats.olive)}
      {mesh('glass', MAT.glass)}
      {mesh('glowWarm', MAT.glowWarm)}
      {mesh('glowCyan', MAT.glowCyan)}
      {mesh('glowRed', MAT.glowRed)}
      <instancedMesh
        ref={driftRef}
        args={[undefined, undefined, DRIFTS.length]}
        material={mats.snow}
        raycast={() => null}
        frustumCulled={false}
      >
        <sphereGeometry args={[1, 10, 7]} />
      </instancedMesh>
      {/* 街灯局部暖光 + 街心冷色补光：只作用于近处 */}
      <pointLight position={[-3.0, 4.7, 1.2]} intensity={58} distance={18} decay={2} color="#ffd9a0" />
      <pointLight position={[3.0, 4.7, -8.2]} intensity={58} distance={18} decay={2} color="#ffd9a0" />
      <pointLight position={[0, 6.5, -14.5]} intensity={34} distance={26} decay={2} color="#9cc0dd" />
    </group>
  )
}