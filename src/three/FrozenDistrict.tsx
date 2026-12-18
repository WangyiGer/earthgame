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
import { useFrame } from '@react-three/fiber'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { BoxSpec } from './models/Greebles'
import { collisionRegistry } from './collisionRegistry'
import { MAT } from './portUegKit'
import { grayToTexture, hash2, heightToNormalTexture, tileValueNoise } from './pbrTextures'
import { makeSculptedSnowDriftGeo } from './snowGeometry'
import { beamClock, createBeamMaterial } from './effects/volumetricBeam'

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
const GEO_B: Record<BucketKey, THREE.BufferGeometry[]> = {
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

function putGeo(k: BucketKey, geo: THREE.BufferGeometry) {
  GEO_B[k].push(geo)
}

/** 统一把 BoxSpec 与自定义曲面/圆柱几何归一化为 non-indexed 后合批（不增加 draw call） */
function mergeBucket(specs: BoxSpec[], extras: THREE.BufferGeometry[]): THREE.BufferGeometry {
  if (!specs.length && !extras.length) return new THREE.BufferGeometry()
  const list: THREE.BufferGeometry[] = []
  for (const { p, s, r } of specs) {
    const bg = new THREE.BoxGeometry(s[0], s[1], s[2])
    if (r) {
      bg.rotateX(r[0])
      bg.rotateY(r[1])
      bg.rotateZ(r[2])
    }
    bg.translate(p[0], p[1], p[2])
    const ni = bg.toNonIndexed()
    bg.dispose()
    list.push(ni)
  }
  for (const eg of extras) {
    const g = eg.index ? eg.toNonIndexed() : eg.clone()
    if (!g.getAttribute('normal')) g.computeVertexNormals()
    if (!g.getAttribute('uv')) {
      const cnt = g.getAttribute('position').count
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(cnt * 2), 2))
    }
    list.push(g)
  }
  const merged = mergeGeometries(list, false)
  list.forEach((g) => g.dispose())
  return merged ?? new THREE.BufferGeometry()
}

/** 侧面轮廓（ZY 平面）沿 X 挤出并居中，用于流线型车身、斜风挡座舱、车顶雪盖 */
function makeProfileGeo(pts: [number, number][], widthX: number): THREE.BufferGeometry {
  const shape = new THREE.Shape()
  pts.forEach(([z, y], idx) => (idx === 0 ? shape.moveTo(z, y) : shape.lineTo(z, y)))
  shape.closePath()
  const geo = new THREE.ExtrudeGeometry(shape, { depth: widthX, bevelEnabled: false, steps: 1 })
  // ExtrudeGeometry 沿 +Z 挤出：原 2D (x=Z, y=Y) → 旋转 +Y 90° 后变成 (X=extrude, Y=Y, Z=-2D_x)，
  // 用 rotateY(-Math.PI / 2) 把 2D x 映射到 +Z，再居中 X。
  geo.translate(0, 0, -widthX / 2)
  geo.rotateY(-Math.PI / 2)
  geo.computeVertexNormals()
  return geo
}

type Drift = { x: number; z: number; sx: number; sy: number; sz: number; ry: number }
const DRIFTS: Drift[] = []

type Collider = { id: string; lx: number; lz: number; hw: number; hd: number; rot: number }
const COLLIDERS: Collider[] = []

/** 阶段 L：贴地接触阴影（本地街道坐标；渲染时合成一个 InstancedMesh，零额外 draw call） */
type GroundBlob = { x: number; z: number; sx: number; sz: number; ry: number; y: number }
const GROUND_BLOBS: GroundBlob[] = []
function addGroundBlob(x: number, z: number, sx: number, sz: number, ry = 0, y = 0.045) {
  GROUND_BLOBS.push({ x, z, sx, sz, ry, y })
}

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

/** 确定性 0..1 哈希：阶段 H 新增细节不消耗 rnd() 序列，保持既有楼体/雪堆/亮窗布局不变 */
function hash01(a: number, b: number, c: number) {
  const v = Math.sin(a * 12.9898 + b * 78.233 + c * 37.719) * 43758.5453
  return v - Math.floor(v)
}

function addBlocks() {
  BUCKET_KEYS.forEach((k) => {
    B[k].length = 0
    GEO_B[k].forEach((g) => g.dispose())
    GEO_B[k].length = 0
  })
  DRIFTS.length = 0
  COLLIDERS.length = 0
  GROUND_BLOBS.length = 0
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
  BLOCKS.forEach((b, idx) => addBlockDetails(b, idx))
}

/** 阶段 H：残楼立面 / 屋顶近景细化（阳台、空调外机、管卡、窗台板、门洞台阶、屋顶水箱/通风管/天线、残破女儿墙），全部并入现有合并桶 */
function addBlockDetails(b: BlockDef, idx: number) {
  const lx = b.side * (STREET_HALF + b.w / 2)
  const faceX = lx - b.side * (b.w / 2)
  const front = (dx: number) => faceX - b.side * dx
  const upperH = (b.h - 3.6) / Math.max(1, b.floors - 1)

  // 1) 阳台：混凝土楼板 + 楼板雪 + 钢栏杆（上下横杆/立柱/侧栏）+ 扶手雪；避开街心净宽（高空 y≥3.7）
  const balconyFloors: Record<string, number[]> = { L2: [1, 2], R2: [1, 2], R4: [1, 2], L3: [0, 1] }
  const floors = balconyFloors[b.id]
  if (floors) {
    for (const k of floors) {
      const by = 3.6 + k * upperH + 0.12
      for (const sgn of [-1, 1]) {
        const bz = b.z + sgn * b.d * 0.235
        put('concrete', front(0.31), by, bz, 0.62, 0.14, 2.1)
        put('snow', front(0.4), by + 0.105, bz, 0.42, 0.07, 1.9)
        put('steel', front(0.6), by + 0.58, bz, 0.07, 0.07, 2.1)
        put('steel', front(0.6), by + 0.3, bz, 0.045, 0.045, 2.1)
        for (const dz of [-1.0, 0, 1.0]) put('steel', front(0.6), by + 0.33, bz + dz, 0.05, 0.55, 0.05)
        for (const dz of [-1.03, 1.03]) put('steel', front(0.36), by + 0.58, bz + dz, 0.5, 0.06, 0.05)
        put('snow', front(0.6), by + 0.64, bz, 0.09, 0.05, 2.0)
      }
    }
  }

  // 2) 空调外机：白箱 + 朝街暗色出风面板 + 两根支架 + 顶雪（放 z 两侧边缘 0.34–0.4d，避开阳台 ±0.235d 区间）
  const acCount = 2 + (idx % 2)
  for (let k = 0; k < acCount; k++) {
    const af = Math.floor(hash01(b.z, k + 1, 3) * Math.max(1, b.floors - 1))
    const ay = 3.6 + Math.min(af, Math.max(0, b.floors - 2)) * upperH + upperH * 0.34
    const az = b.z + (k % 2 === 0 ? -1 : 1) * b.d * (0.335 + 0.035 * Math.floor(k / 2))
    put('white', front(0.26), ay, az, 0.46, 0.56, 0.76)
    put('dark', front(0.5), ay, az, 0.035, 0.42, 0.6)
    put('dark', front(0.24), ay - 0.31, az - 0.24, 0.42, 0.05, 0.06)
    put('dark', front(0.24), ay - 0.31, az + 0.24, 0.42, 0.05, 0.06)
    put('snow', front(0.27), ay + 0.31, az, 0.44, 0.07, 0.72)
  }

  // 3) 落水管管卡（保留既有落水管，沿高度加 3 道钢卡箍）
  for (const cy of [1.8, 3.5, 5.2]) {
    if (cy < b.h - 0.6) put('steel', front(0.085), cy, b.z - b.d * 0.42, 0.17, 0.09, 0.17)
  }

  // 4) 店面橱窗下沿窗台板 + 积雪
  put('concrete', front(0.16), 0.52, b.z, 0.34, 0.12, b.d * 0.56)
  put('snow', front(0.17), 0.61, b.z, 0.3, 0.06, b.d * 0.52)

  // 5) 门洞（仅 L3 / R1）：深色门框 + 内凹门扇 + 两级混凝土台阶 + 台阶雪
  if (b.id === 'L3' || b.id === 'R1') {
    const doorSign = b.id === 'L3' ? 1 : -1
    const dz = b.z + doorSign * b.d * 0.365
    put('dark', front(0.15), 2.4, dz, 0.32, 0.16, 1.32)
    put('dark', front(0.15), 1.15, dz - 0.58, 0.32, 2.34, 0.14)
    put('dark', front(0.15), 1.15, dz + 0.58, 0.32, 2.34, 0.14)
    put('dark', front(0.05), 1.12, dz, 0.1, 2.14, 0.98)
    put('concrete', front(0.2), 0.14, dz, 0.34, 0.28, 1.3)
    put('concrete', front(0.45), 0.07, dz, 0.3, 0.14, 1.46)
    put('snow', front(0.56), 0.12, dz, 0.16, 0.05, 1.2)
    put('snow', front(0.22), 0.31, dz, 0.26, 0.05, 1.18)
  }

  // 6) 屋顶：钢水箱（偶数栋，避开带广告牌的 L2/R2）、两根通风管、天线（含顶部红色障碍灯）
  const roofY = b.h + 0.31
  if (idx % 2 === 0) {
    const tx = lx + b.side * b.w * 0.2
    const tz = b.z - b.d * 0.27
    for (const dx of [-0.5, 0.5]) for (const dz of [-0.5, 0.5]) put('dark', tx + dx, roofY + 0.13, tz + dz, 0.09, 0.26, 0.09)
    put('steel', tx, roofY + 0.76, tz, 1.25, 1.0, 1.25)
    put('dark', tx, roofY + 0.76, tz, 1.29, 0.1, 1.29)
    put('snow', tx, roofY + 1.31, tz, 1.32, 0.1, 1.32)
  }
  for (const k of [0, 1]) {
    const vx = lx + b.side * (k === 0 ? 0.4 : -1.3)
    const vz = b.z + (k === 0 ? -b.d * 0.06 : b.d * 0.08)
    put('steel', vx, roofY + 0.42, vz, 0.16, 0.84, 0.16)
    put('dark', vx, roofY + 0.88, vz, 0.26, 0.1, 0.26)
    put('snow', vx, roofY + 0.97, vz, 0.28, 0.07, 0.28)
  }
  if (idx % 3 === 0) {
    const ax = lx - b.side * 0.6
    const az = b.z - b.d * 0.33
    put('dark', ax, roofY + 0.1, az, 0.34, 0.2, 0.34)
    put('steel', ax, roofY + 1.32, az, 0.07, 2.4, 0.07)
    put('steel', ax, roofY + 1.75, az, 0.92, 0.045, 0.045)
    put('steel', ax, roofY + 2.08, az, 0.6, 0.045, 0.045)
    put('glowRed', ax, roofY + 2.56, az, 0.1, 0.1, 0.1)
  }

  // 7) 残破女儿墙：街面一侧两段略倾斜的混凝土墙帽 + 积雪，中央缺口处塌落碎块 + 外露钢筋
  for (const sgn of [-1, 1]) {
    const pz = b.z + sgn * b.d * 0.31
    put('concrete', front(0.1), b.h + 0.33, pz, 0.24, 0.5, 1.45, 0, 0, sgn * 0.03)
    put('snow', front(0.1), b.h + 0.61, pz, 0.28, 0.08, 1.28)
  }
  const gz = b.z + b.d * 0.02
  put('concrete', front(0.36), b.h + 0.35, gz, 0.46, 0.3, 0.72, 0.22, 0.3, 0.14)
  put('snow', front(0.36), b.h + 0.53, gz, 0.4, 0.07, 0.56, 0.22, 0.3, 0.14)
  put('steel', front(0.14), b.h + 0.58, gz - 0.32, 0.05, 0.05, 0.86, 0, 0.28, 0.22)
  put('steel', front(0.14), b.h + 0.5, gz + 0.28, 0.05, 0.05, 0.74, 0, -0.34, 0.12)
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
  const geoPart = (k: BucketKey, geo: THREE.BufferGeometry, dx = 0, dy = 0, dz = 0) => {
    if (dx || dy || dz) geo.translate(dx, dy, dz)
    if (yaw) geo.rotateY(yaw)
    geo.translate(x, baseY, z)
    putGeo(k, geo)
  }
  const addWheel = (dx: number, dy: number, dz: number, r: number, w: number) => {
    const tire = new THREE.CylinderGeometry(r, r, w, 14)
    tire.rotateZ(Math.PI / 2)
    geoPart('dark', tire, dx, dy, dz)
    const rim = new THREE.CylinderGeometry(r * 0.56, r * 0.56, w + 0.018, 10)
    rim.rotateZ(Math.PI / 2)
    geoPart('steel', rim, dx, dy, dz)
  }
  const paint: BucketKey = v.paint
  if (v.kind === 'sedan') {
    // 楔形机盖 + 阶梯腰线车身（淘汰直角长方盒）
    geoPart(
      paint,
      makeProfileGeo(
        [
          [-2.06, 0.3],
          [2.05, 0.3],
          [2.08, 0.62],
          [1.82, 0.78],
          [0.9, 0.88],
          [-1.38, 0.9],
          [-2.02, 0.84],
          [-2.08, 0.56],
        ],
        1.72,
      ),
    )
    // 斜坡前风挡 + 快背溜背座舱
    geoPart(
      paint,
      makeProfileGeo(
        [
          [-1.44, 0.86],
          [0.98, 0.86],
          [0.42, 1.35],
          [-0.78, 1.35],
        ],
        1.5,
      ),
    )
    // 贴合斜坡的四面玻璃窗带（微突出车身包裹出前后斜挡风与侧窗）
    geoPart(
      'glass',
      makeProfileGeo(
        [
          [-1.24, 0.93],
          [0.84, 0.93],
          [0.42, 1.29],
          [-0.76, 1.29],
        ],
        1.535,
      ),
    )
    // 底盘暗箱（堵住车底透光缝）
    part('dark', 0, 0.3, 0, 1.48, 0.24, 3.6)
    // 4 只真实圆柱轮胎 + 钢圈轮毂
    for (const dx of [-0.76, 0.76]) for (const dz of [-1.25, 1.25]) addWheel(dx, 0.3, dz, 0.3, 0.24)
    // 贴合斜顶与机盖的流线积雪
    geoPart(
      'snow',
      makeProfileGeo(
        [
          [-0.8, 1.35],
          [0.44, 1.35],
          [0.36, 1.45],
          [-0.72, 1.45],
        ],
        1.42,
      ),
    )
    geoPart(
      'snow',
      makeProfileGeo(
        [
          [0.92, 0.88],
          [1.82, 0.78],
          [1.76, 0.85],
          [0.96, 0.94],
        ],
        1.54,
      ),
    )
    part('snow', 0, 0.9, -1.7, 1.5, 0.08, 0.56)
    // 前后保险杠 + 格栅 + 车灯 + 牌照 + 双排气管
    part('dark', 0, 0.41, 2.12, 1.74, 0.22, 0.16)
    part('dark', 0, 0.41, -2.12, 1.74, 0.22, 0.16)
    part('dark', 0, 0.62, 2.09, 0.82, 0.15, 0.06)
    for (const dx of [-0.56, 0.56]) {
      part('glowWarm', dx, 0.67, 2.08, 0.34, 0.11, 0.05)
      part('glowRed', dx, 0.72, -2.09, 0.32, 0.11, 0.05)
    }
    part('white', 0, 0.39, 2.205, 0.46, 0.13, 0.03)
    part('white', 0, 0.58, -2.205, 0.46, 0.13, 0.03)
    for (const dx of [-0.46, 0.46]) part('steel', dx, 0.27, -2.18, 0.08, 0.08, 0.14)
    // 侧后视镜（车漆壳 + 暗镜面）
    for (const dx of [-0.88, 0.88]) {
      part(paint, dx, 0.98, 0.58, 0.16, 0.1, 0.14)
      part('dark', dx, 0.98, 0.5, 0.12, 0.07, 0.03)
    }
    // 轮拱眉饰 + B/C 柱斜压条
    for (const dz of [-1.25, 1.25]) {
      for (const dx of [-0.86, 0.86]) part('dark', dx, 0.62, dz, 0.06, 0.08, 0.66)
    }
    for (const dx of [-0.775, 0.775]) {
      part(paint, dx, 1.1, -0.15, 0.035, 0.38, 0.12)
      part(paint, dx, 1.1, -0.84, 0.035, 0.36, 0.1)
    }
    if (v.collide) COLLIDERS.push({ id: 'v-sedan-' + z.toFixed(0), lx: x, lz: z, hw: 0.95, hd: 2.15, rot: yaw })
  } else if (v.kind === 'van') {
    // 厢式货车：斜前鼻驾驶室 + 方形货厢
    geoPart(
      paint,
      makeProfileGeo(
        [
          [-2.6, 0.32],
          [2.6, 0.32],
          [2.64, 0.88],
          [2.32, 1.18],
          [1.82, 1.82],
          [-2.58, 1.82],
        ],
        2.0,
      ),
    )
    part('dark', 0, 0.33, 0, 1.8, 0.28, 4.6)
    geoPart(
      'glass',
      makeProfileGeo(
        [
          [-0.45, 1.22],
          [2.26, 1.22],
          [1.88, 1.68],
          [-0.45, 1.68],
        ],
        2.025,
      ),
    )
    part('glass', 0, 1.45, -2.6, 1.7, 0.46, 0.05)
    for (const dx of [-0.9, 0.9]) for (const dz of [-1.7, 1.7]) addWheel(dx, 0.32, dz, 0.32, 0.26)
    geoPart(
      'snow',
      makeProfileGeo(
        [
          [-2.52, 1.82],
          [1.8, 1.82],
          [1.72, 1.93],
          [-2.46, 1.93],
        ],
        1.9,
      ),
    )
    part('snow', 0, 1.18, 2.38, 1.78, 0.09, 0.45)
    // 保险杠 + 格栅 + 车灯 + 牌照 + 侧后视镜
    part('dark', 0, 0.4, 2.66, 2.02, 0.24, 0.16)
    part('dark', 0, 0.4, -2.66, 2.02, 0.24, 0.16)
    part('dark', 0, 0.82, 2.63, 1.0, 0.2, 0.06)
    for (const dx of [-0.68, 0.68]) {
      part('glowWarm', dx, 0.86, 2.62, 0.36, 0.14, 0.05)
      part('glowRed', dx, 0.98, -2.62, 0.22, 0.26, 0.05)
    }
    part('white', 0, 0.45, 2.75, 0.48, 0.14, 0.03)
    part('white', 0, 0.58, -2.75, 0.48, 0.14, 0.03)
    for (const dx of [-1.06, 1.06]) {
      part(paint, dx, 1.34, 1.9, 0.16, 0.2, 0.12)
      part('dark', dx, 1.34, 1.83, 0.12, 0.15, 0.03)
    }
    for (const dx of [-1.012, 1.012]) {
      part(paint, dx, 1.45, 0.85, 0.035, 0.48, 0.12)
      part('dark', dx, 1.18, 1.62, 0.025, 1.46, 0.04)
      part('dark', dx, 1.02, -0.8, 0.035, 0.04, 2.1)
    }
    part('steel', 0, 1.98, -0.9, 0.74, 0.16, 0.86)
    part('dark', 0, 1.98, -0.46, 0.6, 0.1, 0.03)
    part('snow', 0, 2.09, -0.9, 0.7, 0.07, 0.8)
    if (v.collide) COLLIDERS.push({ id: 'v-van-' + z.toFixed(0), lx: x, lz: z, hw: 1.05, hd: 2.65, rot: yaw })
  } else {
    // 城市公交：前倾风挡额头 + 倒角底缘
    geoPart(
      paint,
      makeProfileGeo(
        [
          [-4.2, 0.36],
          [4.2, 0.36],
          [4.24, 1.3],
          [4.05, 2.82],
          [-4.16, 2.82],
        ],
        2.35,
      ),
    )
    part('red', 0, 0.92, 0, 2.38, 0.34, 8.42)
    part('glass', 0, 1.95, 0, 2.37, 0.72, 7.2)
    part('dark', 0, 0.36, 0, 2.15, 0.34, 7.6)
    part('glass', 0, 1.9, 4.16, 2.15, 0.86, 0.06)
    part('glass', 0, 1.9, -4.18, 2.15, 0.8, 0.06)
    for (const dx of [-1.1, 1.1]) for (const dz of [-2.6, 2.6]) addWheel(dx, 0.38, dz, 0.38, 0.3)
    part('snow', 0, 2.91, -0.05, 2.25, 0.18, 7.8)
    // 保险杠 + 车灯 + 牌照 + 线路发光条
    part('dark', 0, 0.48, 4.28, 2.38, 0.3, 0.18)
    part('dark', 0, 0.48, -4.28, 2.38, 0.3, 0.18)
    for (const dx of [-0.78, 0.78]) {
      part('glowWarm', dx, 0.84, 4.23, 0.36, 0.16, 0.05)
      part('glowRed', dx, 1.02, -4.2, 0.2, 0.34, 0.05)
    }
    part('white', 0, 0.5, 4.37, 0.5, 0.15, 0.03)
    part('white', 0, 0.58, -4.35, 0.5, 0.15, 0.03)
    part('glowWarm', 0, 2.64, 4.1, 1.35, 0.15, 0.05)
    part('glowCyan', 1.19, 2.52, 2.55, 0.04, 0.17, 0.72)
    for (const dx of [-1.29, 1.29]) part('dark', dx, 1.98, 3.92, 0.2, 0.32, 0.1)
    for (const dx of [-1.188, 1.188]) {
      for (const dz of [-2.4, -0.8, 0.8, 2.4]) part(paint, dx, 1.95, dz, 0.035, 0.74, 0.12)
      for (const dz of [-1.8, -0.2, 1.4]) part('dark', dx, 1.25, dz, 0.025, 2.0, 0.05)
    }
    // 车顶双空调机组 + 顶雪
    for (const dz of [-1.4, 1.4]) {
      part('steel', 0, 3.06, dz, 1.22, 0.2, 1.56)
      part('dark', 0, 3.06, dz + 0.79, 0.96, 0.12, 0.03)
      part('snow', 0, 3.2, dz, 1.16, 0.08, 1.48)
    }
    if (v.collide) COLLIDERS.push({ id: 'v-bus-' + z.toFixed(0), lx: x, lz: z, hw: 1.25, hd: 4.3, rot: yaw })
  }
  // 阶段 L：车位接触阴影（高架上的车落在桥面，街面车落在冰面）
  const footprint: [number, number] =
    v.kind === 'sedan' ? [2.12, 4.62] : v.kind === 'van' ? [2.42, 5.78] : [2.95, 9.3]
  addGroundBlob(x, z, footprint[0], footprint[1], yaw, baseY > 0 ? baseY + 0.03 : 0.045)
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
    addGroundBlob(x, z, 0.95, 0.95)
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

/** 阶段 H：公交站 / 交通信号灯杆 / 路名牌 / 配电箱 / 消防栓 / 垃圾桶 / 雪压货箱（全部在 ±3.0 以外人行道，不挡主通道） */
function addStreetProps() {
  // 公交站（+x 侧人行道，中心 z=18.8，正对街边公交）
  const sz = 18.8
  put('glass', 3.82, 1.5, sz, 0.05, 1.85, 2.75)
  put('steel', 3.82, 2.46, sz, 0.08, 0.08, 2.85)
  put('steel', 3.82, 0.55, sz, 0.08, 0.08, 2.85)
  put('ice', 3.8, 0.8, sz - 0.92, 0.06, 0.46, 0.78, 0, 0, 0.06)
  for (const px of [3.18, 3.8]) for (const dz of [-1.55, 1.55]) put('steel', px, 1.32, sz + dz, 0.08, 2.58, 0.08)
  put('steel', 3.42, 2.63, sz, 1.06, 0.07, 3.36)
  put('snow', 3.38, 2.72, sz, 1.12, 0.16, 3.32, 0, 0, -0.06)
  put('glowCyan', 3.04, 2.55, sz, 0.05, 0.07, 1.5)
  for (const dz of [-0.55, 0.55]) put('dark', 3.72, 0.28, sz + 0.1 + dz, 0.3, 0.5, 0.08)
  put('steel', 3.56, 0.55, sz + 0.1, 0.42, 0.07, 1.55)
  put('snow', 3.55, 0.62, sz + 0.1, 0.36, 0.06, 1.4)
  // 站牌（白底 + 红条 + 雪帽）
  put('steel', 3.42, 1.55, 16.95, 0.09, 3.1, 0.09)
  put('white', 3.42, 2.82, 16.95, 0.07, 0.56, 0.82)
  put('red', 3.425, 3.02, 16.95, 0.075, 0.12, 0.7)
  put('snow', 3.42, 3.13, 16.95, 0.12, 0.05, 0.88)
  COLLIDERS.push({ id: 'bus-stop', lx: 3.48, lz: sz, hw: 0.4, hd: 1.8, rot: 0 })

  // 两根交通信号灯杆（街尾路口两侧，灯臂朝街心，灯头朝 -z 来车方向）
  const addSignal = (x: number, z: number, id: string) => {
    const dir = -Math.sign(x)
    put('concrete', x, 0.14, z, 0.36, 0.28, 0.36)
    put('steel', x, 2.5, z, 0.13, 4.7, 0.13)
    put('snow', x, 4.88, z, 0.2, 0.06, 0.2)
    put('steel', x + dir * 1.05, 4.72, z, 2.1, 0.09, 0.09)
    put('steel', x + dir * 2.08, 4.4, z, 0.07, 0.62, 0.07)
    const hx = x + dir * 1.85
    put('dark', hx, 4.26, z, 0.3, 0.82, 0.3)
    put('glowRed', hx, 4.5, z - 0.17, 0.17, 0.15, 0.05)
    put('glowWarm', hx, 4.26, z - 0.17, 0.17, 0.13, 0.05)
    put('glowCyan', hx, 4.03, z - 0.17, 0.17, 0.13, 0.05)
    put('snow', hx, 4.7, z, 0.34, 0.08, 0.34)
    put('dark', x + dir * 0.26, 2.72, z, 0.2, 0.36, 0.26)
    put('glowRed', x + dir * 0.26, 2.8, z - 0.14, 0.12, 0.1, 0.04)
    put('snow', x + dir * 0.26, 2.94, z, 0.24, 0.05, 0.3)
    COLLIDERS.push({ id, lx: x, lz: z, hw: 0.22, hd: 0.22, rot: 0 })
  }
  addSignal(3.45, 21.4, 'signal-a')
  addSignal(-3.45, 21.4, 'signal-b')

  // 路名牌（两根）
  for (const [x, z] of [[-3.5, 4.6], [3.5, -11.2]] as const) {
    put('steel', x, 1.42, z, 0.07, 2.84, 0.07)
    put('white', x, 2.62, z, 0.06, 0.34, 1.3)
    put('red', x - Math.sign(x) * 0.005, 2.62, z, 0.07, 0.1, 1.0)
    put('snow', x, 2.83, z, 0.12, 0.05, 1.34)
  }
  // 配电箱（混凝土基座 + 钢箱 + 暗门缝 + 顶雪）
  put('concrete', 3.56, 0.07, 3.2, 0.66, 0.14, 0.92)
  put('steel', 3.56, 0.7, 3.2, 0.55, 1.12, 0.8)
  put('dark', 3.27, 0.74, 3.2, 0.04, 0.76, 0.56)
  put('snow', 3.56, 1.3, 3.2, 0.6, 0.08, 0.85)
  // 消防栓
  put('dark', -3.52, 0.05, 10.3, 0.32, 0.1, 0.32)
  put('red', -3.52, 0.38, 10.3, 0.22, 0.56, 0.22)
  put('red', -3.52, 0.44, 10.3, 0.5, 0.12, 0.12)
  put('red', -3.52, 0.69, 10.3, 0.28, 0.12, 0.28)
  put('snow', -3.52, 0.78, 10.3, 0.3, 0.06, 0.3)
  // 垃圾桶（两只）
  for (const [x, z] of [[3.5, -4.4], [-3.5, 6.3]] as const) {
    put('dark', x, 0.42, z, 0.36, 0.72, 0.36)
    put('steel', x, 0.8, z, 0.42, 0.06, 0.42)
    put('snow', x, 0.87, z, 0.38, 0.08, 0.38)
  }
  // 雪压货箱（两只，叠放）
  for (const [x, z, ry] of [[-3.5, -6.6, 0.14], [3.48, 6.6, -0.1]] as const) {
    put('olive', x, 0.28, z, 0.62, 0.52, 0.74, 0, ry, 0)
    put('olive', x, 0.77, z + 0.06, 0.52, 0.42, 0.6, 0, ry + 0.3, 0)
    put('snow', x, 1.0, z + 0.06, 0.54, 0.1, 0.62, 0, ry + 0.3, 0)
  }
  // 街边排水篦子（阶段 I：格栅排汽源；贴地薄片，无碰撞）
  put('steel', 2.98, 0.035, -2.2, 0.82, 0.05, 1.16)
  put('dark', 2.98, 0.055, -2.2, 0.7, 0.03, 1.02)
  for (const gz of [-0.35, 0, 0.35]) put('steel', 2.98, 0.075, -2.2 + gz, 0.7, 0.025, 0.06)

  // 阶段 L：街边道具贴地接触阴影（公交站棚 / 信号灯 / 路名牌 / 配电箱 / 消防栓 / 垃圾桶 / 货箱）
  addGroundBlob(3.5, sz, 1.55, 3.35)
  addGroundBlob(3.42, 16.95, 0.72, 0.72)
  addGroundBlob(3.45, 21.4, 1.08, 1.08)
  addGroundBlob(-3.45, 21.4, 1.08, 1.08)
  addGroundBlob(-3.5, 4.6, 0.62, 0.62)
  addGroundBlob(3.5, -11.2, 0.62, 0.62)
  addGroundBlob(3.56, 3.2, 1.25, 1.62)
  addGroundBlob(-3.52, 10.3, 0.64, 0.64)
  addGroundBlob(3.5, -4.4, 0.74, 0.74)
  addGroundBlob(-3.5, 6.3, 0.74, 0.74)
  addGroundBlob(-3.5, -6.6, 1.02, 1.22, 0.14)
  addGroundBlob(3.48, 6.6, 1.02, 1.22, -0.1)
}

function buildDistrict() {
  addBlocks()
  for (const v of STREET_VEHICLES) addVehicle(v)
  addStreetFurniture()
  addStreetProps()
  addViaduct()
  // 角落雪堆补充
  addDrift(-2.6, 21.2, 0.9, 0.25, 1.4, 0.3)
  addDrift(2.8, -21.0, 0.8, 0.24, 1.3, 1.7)
}

buildDistrict()

/* ---------------- 冰封街面立面贴图（3 套变体 · 乘色 + 独立法线 + 粗糙度） ---------------- */

type PbrTextureSet = {
  map: THREE.CanvasTexture
  normalMap: THREE.CanvasTexture
  roughnessMap: THREE.CanvasTexture
}

function makeRuinFacadePbr(seedIn: number, tone: number): PbrTextureSet {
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

  const map = new THREE.CanvasTexture(c)
  map.colorSpace = THREE.SRGBColorSpace
  map.wrapS = map.wrapT = THREE.ClampToEdgeWrapping
  map.anisotropy = 4

  // 贴图级 PBR：从乘色画布派生高度场（雪台/亮窗台高、暗玻璃下陷、墙面中位 + 细颗粒）与粗糙度
  const W = 512
  const H = 512
  const src = ctx.getImageData(0, 0, W, H).data
  const hc = document.createElement('canvas')
  hc.width = W
  hc.height = H
  const rc = document.createElement('canvas')
  rc.width = W
  rc.height = H
  const hctx = hc.getContext('2d')!
  const rctx = rc.getContext('2d')!
  const himg = hctx.createImageData(W, H)
  const rimg = rctx.createImageData(W, H)
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4
      const l = (0.2126 * src[i] + 0.7152 * src[i + 1] + 0.0722 * src[i + 2]) / 255
      const micro = hash2(x >> 1, y >> 1, seedIn)
      let hv = 0.4 + (l - 0.22) * 0.95 + (micro - 0.5) * 0.06
      if (l < 0.17) hv = 0.24 + l * 0.6 + (micro - 0.5) * 0.04
      hv = Math.min(0.95, Math.max(0.05, hv))
      let rv: number
      if (l > 0.6) rv = 0.9
      else if (l < 0.17) rv = 0.32 + micro * 0.06
      else rv = 0.74 + (micro - 0.5) * 0.14
      const h8 = Math.round(hv * 255)
      const r8 = Math.round(Math.min(1, Math.max(0.05, rv)) * 255)
      himg.data[i] = himg.data[i + 1] = himg.data[i + 2] = h8
      himg.data[i + 3] = 255
      rimg.data[i] = rimg.data[i + 1] = rimg.data[i + 2] = r8
      rimg.data[i + 3] = 255
    }
  }
  hctx.putImageData(himg, 0, 0)
  rctx.putImageData(rimg, 0, 0)
  const normalMap = heightToNormalTexture(hc, 1.35, THREE.ClampToEdgeWrapping, 4)
  const roughnessMap = grayToTexture(rc, THREE.ClampToEdgeWrapping, 4)
  return { map, normalMap, roughnessMap }
}

/* ---------------- 冰封街面贴图（车辙 + 结冰反光 + 残存标线 · 乘色 + 独立法线 + 粗糙度） ---------------- */

function makeStreetIcePbr(): PbrTextureSet {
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

  const map = new THREE.CanvasTexture(c)
  map.colorSpace = THREE.SRGBColorSpace
  map.wrapS = map.wrapT = THREE.ClampToEdgeWrapping
  map.anisotropy = 4

  // 贴图级 PBR：由路面乘色派生高度/粗糙度——路缘雪与雪泥高且粗糙、冰面与车辙亮边低粗糙、湿黑车辙/裂缝下陷
  const W = 256
  const H = 1024
  const src = ctx.getImageData(0, 0, W, H).data
  const hc = document.createElement('canvas')
  hc.width = W
  hc.height = H
  const rc = document.createElement('canvas')
  rc.width = W
  rc.height = H
  const hctx = hc.getContext('2d')!
  const rctx = rc.getContext('2d')!
  const himg = hctx.createImageData(W, H)
  const rimg = rctx.createImageData(W, H)
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4
      const r0 = src[i] / 255
      const g0 = src[i + 1] / 255
      const b0 = src[i + 2] / 255
      const l = 0.2126 * r0 + 0.7152 * g0 + 0.0722 * b0
      const blue = b0 - r0
      const micro = hash2(x, y, 0x51a3)
      let hv = 0.44 + (l - 0.24) * 0.85 + (blue > 0.06 ? 0.05 : 0) + (micro - 0.5) * 0.05
      if (l < 0.16) hv -= 0.08
      hv = Math.min(0.95, Math.max(0.05, hv))
      const edge = x < 40 || x > 216
      let rv: number
      if (blue > 0.05 && l > 0.22) rv = edge ? 0.88 : 0.3
      else if (l < 0.22) rv = 0.46
      else rv = 0.64 + (micro - 0.5) * 0.16
      const h8 = Math.round(hv * 255)
      const r8 = Math.round(Math.min(1, Math.max(0.05, rv)) * 255)
      himg.data[i] = himg.data[i + 1] = himg.data[i + 2] = h8
      himg.data[i + 3] = 255
      rimg.data[i] = rimg.data[i + 1] = rimg.data[i + 2] = r8
      rimg.data[i + 3] = 255
    }
  }
  hctx.putImageData(himg, 0, 0)
  rctx.putImageData(rimg, 0, 0)
  const normalMap = heightToNormalTexture(hc, 1.15, THREE.ClampToEdgeWrapping, 4)
  const roughnessMap = grayToTexture(rc, THREE.ClampToEdgeWrapping, 4)
  return { map, normalMap, roughnessMap }
}

/* ---------------- 雪面霜壳 / 车漆霜污细节法线与粗糙度（可平铺，供雪堆与冻车共用） ---------------- */

type DetailMaps = { normalMap: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture }

function makeSurfaceDetailMaps(seed: number, kind: 'snow' | 'paint', repeat: number): DetailMaps {
  const size = 256
  const hc = document.createElement('canvas')
  hc.width = size
  hc.height = size
  const rc = document.createElement('canvas')
  rc.width = size
  rc.height = size
  const hctx = hc.getContext('2d')!
  const rctx = rc.getContext('2d')!
  const himg = hctx.createImageData(size, size)
  const rimg = rctx.createImageData(size, size)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size
      const v = y / size
      const i = (y * size + x) * 4
      let hv: number
      let rv: number
      if (kind === 'snow') {
        // 压雪霜壳：多频团块 + 沿风向压出的细棱（20 周期，首尾无缝）
        const n =
          tileValueNoise(u, v, 6, 6, seed) * 0.55 +
          tileValueNoise(u, v, 16, 16, seed + 1) * 0.3 +
          tileValueNoise(u, v, 44, 44, seed + 2) * 0.15
        const ripple = 0.5 + 0.5 * Math.sin((v * 20 + n * 3.5) * Math.PI * 2)
        hv = 0.42 + (n - 0.5) * 0.62 + (ripple - 0.5) * 0.16
        rv = 0.85 + (n - 0.5) * 0.2 + (hash2(x, y, seed + 9) - 0.5) * 0.05
        rv = Math.min(0.99, Math.max(0.72, rv))
      } else {
        // 车漆霜污：低频斑 + 纵向流痕 + 高频颗粒；高度起伏小、粗糙度在 0.5–0.94 间变化
        const n =
          tileValueNoise(u, v, 5, 5, seed) * 0.5 +
          tileValueNoise(u, v, 13, 13, seed + 3) * 0.3 +
          tileValueNoise(u, v, 36, 36, seed + 5) * 0.2
        const grime = tileValueNoise(u, v, 9, 3, seed + 11)
        hv = 0.52 + (n - 0.5) * 0.34 + (grime - 0.5) * 0.12
        rv = Math.min(0.94, Math.max(0.5, 0.64 + (n - 0.5) * 0.34 + (grime - 0.5) * 0.16))
      }
      hv = Math.min(0.95, Math.max(0.05, hv))
      const h8 = Math.round(hv * 255)
      const r8 = Math.round(rv * 255)
      himg.data[i] = himg.data[i + 1] = himg.data[i + 2] = h8
      himg.data[i + 3] = 255
      rimg.data[i] = rimg.data[i + 1] = rimg.data[i + 2] = r8
      rimg.data[i + 3] = 255
    }
  }
  hctx.putImageData(himg, 0, 0)
  rctx.putImageData(rimg, 0, 0)
  const normalMap = heightToNormalTexture(hc, kind === 'snow' ? 1.35 : 0.75, THREE.RepeatWrapping, 4)
  normalMap.repeat.set(repeat, repeat)
  const roughnessMap = grayToTexture(rc, THREE.RepeatWrapping, 4)
  roughnessMap.repeat.set(repeat, repeat)
  return { normalMap, roughnessMap }
}

/* ---------------- 局地冷雾与吹雪（仅本街区，不引入全局后期 pass） ---------------- */

/** 阶段 L：贴地接触阴影贴图 —— 柔边椭圆 + 噪声破边（固定种子，视觉回归可复现） */
function makeContactShadowTexture(): THREE.CanvasTexture {
  const size = 128
  const c = document.createElement('canvas')
  c.width = c.height = size
  const ctx = c.getContext('2d')!
  const g = ctx.createRadialGradient(size / 2, size / 2, 3, size / 2, size / 2, size / 2)
  g.addColorStop(0, 'rgba(0,0,0,0.94)')
  g.addColorStop(0.4, 'rgba(0,0,0,0.62)')
  g.addColorStop(0.72, 'rgba(0,0,0,0.24)')
  g.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, size, size)
  let s = 0x9e3779b1
  const nr = () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0
    return s / 4294967296
  }
  ctx.globalCompositeOperation = 'destination-out'
  for (let i = 0; i < 64; i++) {
    const a = nr() * Math.PI * 2
    const r = Math.pow(nr(), 0.62) * size * 0.42
    const rad = 2 + nr() * 7
    ctx.fillStyle = `rgba(0,0,0,${(0.05 + nr() * 0.13).toFixed(3)})`
    ctx.beginPath()
    ctx.arc(size / 2 + Math.cos(a) * r, size / 2 + Math.sin(a) * r, rad, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.globalCompositeOperation = 'source-over'
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

/** 阶段 L：冰面轮胎痕贴图 —— 两条纵向胎痕（软边 + 花纹段 + 纵向拉丝 + 端部淡出） */
function makeTireTrackTexture(): THREE.CanvasTexture {
  const w = 128
  const h = 512
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d')!
  let s = 0x2545f491
  const nr = () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0
    return s / 4294967296
  }
  for (const cx of [0.26, 0.74]) {
    const px = cx * w
    const grad = ctx.createLinearGradient(px - 10, 0, px + 10, 0)
    grad.addColorStop(0, 'rgba(26,34,40,0)')
    grad.addColorStop(0.32, 'rgba(26,34,40,0.5)')
    grad.addColorStop(0.5, 'rgba(21,29,35,0.72)')
    grad.addColorStop(0.68, 'rgba(26,34,40,0.46)')
    grad.addColorStop(1, 'rgba(26,34,40,0)')
    ctx.fillStyle = grad
    ctx.fillRect(px - 10, 0, 20, h)
    for (let y = 0; y < h; y += 7) {
      ctx.fillStyle = `rgba(16,23,29,${(0.1 + nr() * 0.16).toFixed(3)})`
      ctx.fillRect(px - 7, y + nr() * 3, 14, 2 + nr() * 2)
    }
  }
  for (let i = 0; i < 64; i++) {
    const x = nr() * w
    const y = nr() * h
    const len = 18 + nr() * 90
    ctx.strokeStyle = `rgba(22,30,36,${(0.04 + nr() * 0.07).toFixed(3)})`
    ctx.lineWidth = 0.6 + nr() * 1.2
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.lineTo(x + (nr() - 0.5) * 3, y + len)
    ctx.stroke()
  }
  ctx.globalCompositeOperation = 'destination-in'
  const fade = ctx.createLinearGradient(0, 0, 0, h)
  fade.addColorStop(0, 'rgba(0,0,0,0)')
  fade.addColorStop(0.09, 'rgba(0,0,0,1)')
  fade.addColorStop(0.9, 'rgba(0,0,0,1)')
  fade.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = fade
  ctx.fillRect(0, 0, w, h)
  ctx.globalCompositeOperation = 'source-over'
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

/** 柔边径向渐变贴图：冷雾片 / 雪粒共用 */
function makeSoftSpriteTexture(core: string, mid: string): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const ctx = c.getContext('2d')!
  const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 64)
  g.addColorStop(0, core)
  g.addColorStop(0.45, mid)
  g.addColorStop(1, 'rgba(210,228,240,0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 128, 128)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

/** 沿街冷雾带：4 片大型柔边雾片随微风缓慢横移，远端更浓，给街道纵深与冷空气感 */
const MIST_CARDS = [
  { x: 0.2, y: 1.45, z: -12.5, sx: 10.5, sy: 3.0, o: 0.12, sway: 1.0, sp: 0.11, ph: 0.0 },
  { x: -1.0, y: 1.35, z: 0.5, sx: 9.5, sy: 2.6, o: 0.14, sway: 0.8, sp: 0.09, ph: 1.7 },
  { x: 0.8, y: 1.65, z: 10.5, sx: 11.5, sy: 3.2, o: 0.18, sway: 1.2, sp: 0.13, ph: 3.1 },
  { x: 0.1, y: 1.95, z: 20.5, sx: 13.5, sy: 3.8, o: 0.25, sway: 0.9, sp: 0.08, ph: 4.4 },
]

/* 阶段 N：吹雪分两层 —— 近景层 170 粒大颗粒高速（原 260 粒收编加粗）；远景层 330 粒细颗粒慢速飘浮（+1 draw call） */
const BLOW_NEAR_COUNT = 170
const BLOW_FAR_COUNT = 330
const BLOW_Z = 47
const BLOW_HALF_Z = BLOW_Z / 2
const BLOW_FAR_Z = 62
const BLOW_FAR_HALF_Z = BLOW_FAR_Z / 2
const BLOW_FAR_X = 9.2

/** 阶段 L：贴地接触阴影 + 冰面轮胎痕。单个 InstancedMesh 承载全部阴影，另加两条胎痕薄片，共 3 个 draw call */
function GroundContact() {
  const shadowTex = useMemo(() => makeContactShadowTexture(), [])
  const trackTex = useMemo(() => makeTireTrackTexture(), [])
  const blobMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        map: shadowTex,
        color: '#0f171d',
        transparent: true,
        opacity: 0.6,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -4,
        polygonOffsetUnits: -4,
      }),
    [shadowTex],
  )
  const trackMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        map: trackTex,
        color: '#1b242b',
        transparent: true,
        opacity: 0.62,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -4,
        polygonOffsetUnits: -4,
      }),
    [trackTex],
  )
  const ref = useRef<THREE.InstancedMesh>(null)
  useLayoutEffect(() => {
    const im = ref.current
    if (!im) return
    const m = new THREE.Matrix4()
    const flat = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0))
    const yawQ = new THREE.Quaternion()
    const q = new THREE.Quaternion()
    const p = new THREE.Vector3()
    const sc = new THREE.Vector3()
    const up = new THREE.Vector3(0, 1, 0)
    GROUND_BLOBS.forEach((b, i) => {
      yawQ.setFromAxisAngle(up, b.ry)
      q.multiplyQuaternions(yawQ, flat)
      p.set(b.x, b.y, b.z)
      sc.set(b.sx, b.sz, 1)
      m.compose(p, q, sc)
      im.setMatrixAt(i, m)
    })
    im.instanceMatrix.needsUpdate = true
  }, [])
  useEffect(
    () => () => {
      blobMat.dispose()
      trackMat.dispose()
      shadowTex.dispose()
      trackTex.dispose()
    },
    [blobMat, trackMat, shadowTex, trackTex],
  )
  return (
    <group name="frozen-district-ground-contact">
      <instancedMesh
        ref={ref}
        args={[undefined, undefined, GROUND_BLOBS.length]}
        material={blobMat}
        raycast={() => null}
        frustumCulled={false}
        renderOrder={1}
      >
        <planeGeometry args={[1, 1]} />
      </instancedMesh>
      {[-1.95, 1.95].map((x) => (
        <mesh
          key={x}
          position={[x, 0.029, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          material={trackMat}
          raycast={() => null}
          renderOrder={1}
        >
          <planeGeometry args={[2.4, 45.6]} />
        </mesh>
      ))}
    </group>
  )
}

function FrozenMist() {
  const mistTex = useMemo(() => makeSoftSpriteTexture('rgba(220,234,244,0.62)', 'rgba(196,216,232,0.28)'), [])
  const snowTex = useMemo(() => makeSoftSpriteTexture('rgba(255,255,255,0.95)', 'rgba(228,242,252,0.5)'), [])
  useEffect(
    () => () => {
      mistTex.dispose()
      snowTex.dispose()
    },
    [mistTex, snowTex],
  )
  const spritesRef = useRef<(THREE.Sprite | null)[]>([])
  const baseOpacity = useRef<number[]>([])

  const pts = useMemo(() => {
    let s = 0x1f3d5b7
    const r = () => {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0
      return s / 4294967296
    }
    const nearPos = new Float32Array(BLOW_NEAR_COUNT * 3)
    const nearSeed = new Float32Array(BLOW_NEAR_COUNT)
    for (let i = 0; i < BLOW_NEAR_COUNT; i++) {
      nearPos[i * 3] = (r() - 0.5) * 8.0
      nearPos[i * 3 + 1] = 0.12 + r() * 5.2
      nearPos[i * 3 + 2] = (r() - 0.5) * BLOW_Z
      nearSeed[i] = 0.6 + r() * 0.9
    }
    const farPos = new Float32Array(BLOW_FAR_COUNT * 3)
    const farSeed = new Float32Array(BLOW_FAR_COUNT)
    for (let i = 0; i < BLOW_FAR_COUNT; i++) {
      farPos[i * 3] = (r() - 0.5) * BLOW_FAR_X * 2
      farPos[i * 3 + 1] = 0.3 + r() * 8.2
      farPos[i * 3 + 2] = (r() - 0.5) * BLOW_FAR_Z
      farSeed[i] = 0.5 + r() * 1.0
    }
    return { nearPos, nearSeed, farPos, farSeed }
  }, [])
  const ptsRef = useRef<THREE.Points>(null)
  const farRef = useRef<THREE.Points>(null)

  useFrame((state, dt) => {
    const t = state.clock.elapsedTime
    const d = Math.min(dt, 0.05)
    // 雾片缓慢漂移 + 呼吸式透明度
    for (let i = 0; i < MIST_CARDS.length; i++) {
      const sp = spritesRef.current[i]
      if (!sp) continue
      const cfg = MIST_CARDS[i]
      sp.position.x = cfg.x + Math.sin(t * cfg.sp + cfg.ph) * cfg.sway
      const mat = sp.material as THREE.SpriteMaterial
      mat.opacity = (baseOpacity.current[i] ?? cfg.o) * (0.86 + 0.14 * Math.sin(t * 0.23 + cfg.ph * 1.3))
      mat.rotation = Math.sin(t * 0.05 + cfg.ph) * 0.12
    }
    // 近景吹雪：沿街朝街口方向斜向飘落并回绕
    const p = ptsRef.current
    if (p) {
      const arr = (p.geometry.getAttribute('position') as THREE.BufferAttribute).array as Float32Array
      for (let i = 0; i < BLOW_NEAR_COUNT; i++) {
        const sd = pts.nearSeed[i]
        let x = arr[i * 3] + Math.sin(t * 0.9 + i * 0.37) * 0.35 * d
        let y = arr[i * 3 + 1] - (0.3 + sd * 0.45) * d
        let z = arr[i * 3 + 2] - (1.35 + sd * 2.1) * d
        if (y < 0.06) y += 5.25
        if (z < -BLOW_HALF_Z) z += BLOW_Z
        if (x > 4.1) x -= 8.2
        else if (x < -4.1) x += 8.2
        arr[i * 3] = x
        arr[i * 3 + 1] = y
        arr[i * 3 + 2] = z
      }
      ;(p.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true
    }
    // 远景飘雪：更宽更高的体积里慢速斜落，给街道纵深与空气厚度
    const fp = farRef.current
    if (fp) {
      const arr = (fp.geometry.getAttribute('position') as THREE.BufferAttribute).array as Float32Array
      for (let i = 0; i < BLOW_FAR_COUNT; i++) {
        const sd = pts.farSeed[i]
        let x = arr[i * 3] + Math.sin(t * 0.55 + i * 0.53) * 0.22 * d
        let y = arr[i * 3 + 1] - (0.1 + sd * 0.18) * d
        let z = arr[i * 3 + 2] - (0.32 + sd * 0.5) * d
        if (y < 0.12) y += 8.4
        if (z < -BLOW_FAR_HALF_Z) z += BLOW_FAR_Z
        if (x > BLOW_FAR_X) x -= BLOW_FAR_X * 2
        else if (x < -BLOW_FAR_X) x += BLOW_FAR_X * 2
        arr[i * 3] = x
        arr[i * 3 + 1] = y
        arr[i * 3 + 2] = z
      }
      ;(fp.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true
    }
  })

  return (
    <group name="frozen-street-mist">
      {MIST_CARDS.map((cfg, i) => (
        <sprite
          key={i}
          ref={(el) => {
            spritesRef.current[i] = el
            if (el) baseOpacity.current[i] = cfg.o
          }}
          position={[cfg.x, cfg.y, cfg.z]}
          scale={[cfg.sx, cfg.sy, 1]}
          renderOrder={2}
          raycast={() => null}
        >
          <spriteMaterial map={mistTex} transparent opacity={cfg.o} depthWrite={false} color="#b6cfdf" />
        </sprite>
      ))}
      {/* 远景层：细颗粒慢速飘雪 */}
      <points ref={farRef} frustumCulled={false} raycast={() => null} renderOrder={2}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[pts.farPos, 3]} />
        </bufferGeometry>
        <pointsMaterial
          map={snowTex}
          color="#dbe8f4"
          size={0.055}
          sizeAttenuation
          transparent
          opacity={0.42}
          depthWrite={false}
        />
      </points>
      {/* 近景层：大颗粒高速吹雪 */}
      <points ref={ptsRef} frustumCulled={false} raycast={() => null} renderOrder={3}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[pts.nearPos, 3]} />
        </bufferGeometry>
        <pointsMaterial
          map={snowTex}
          color="#e6f1fa"
          size={0.1}
          sizeAttenuation
          transparent
          opacity={0.72}
          depthWrite={false}
        />
      </points>
    </group>
  )
}

/* ---------------- 阶段 I：街灯呼吸 + 屋顶通风管/街边篦子排汽（仅本街区，不引入全局 post pass） ---------------- */

type StreetLightCfg = { pos: [number, number, number]; intensity: number; distance: number; color: string; ph: number; sp: number }
const STREET_LIGHTS: StreetLightCfg[] = [
  { pos: [-3.0, 4.7, 1.2], intensity: 58, distance: 18, color: '#ffd9a0', ph: 0.0, sp: 0.72 },
  { pos: [3.0, 4.7, -8.2], intensity: 58, distance: 18, color: '#ffd9a0', ph: 2.1, sp: 0.64 },
  { pos: [0, 6.5, -14.5], intensity: 34, distance: 26, color: '#9cc0dd', ph: 4.3, sp: 0.5 },
]

/** 3 盏局地补光：≈±6% 慢呼吸 + 偶发短促压暗（确定性 sin 函数，不累积随机、不造成明暗跳变） */
function StreetLights() {
  const refs = useRef<(THREE.PointLight | null)[]>([])
  useFrame((state) => {
    const t = state.clock.elapsedTime
    for (let i = 0; i < STREET_LIGHTS.length; i++) {
      const l = refs.current[i]
      if (!l) continue
      const c = STREET_LIGHTS[i]
      const breathe = Math.sin(t * c.sp + c.ph) * 0.05 + Math.sin(t * c.sp * 2.3 + c.ph * 1.7) * 0.014
      const dip = Math.pow(Math.max(0, Math.sin(t * 0.21 + c.ph * 0.7)), 28) * 0.09
      l.intensity = c.intensity * (1 + breathe - dip)
    }
  })
  return (
    <group name="frozen-street-lights">
      {STREET_LIGHTS.map((c, i) => (
        <pointLight
          key={i}
          ref={(el) => {
            refs.current[i] = el
          }}
          position={c.pos}
          intensity={c.intensity}
          distance={c.distance}
          decay={2}
          color={c.color}
        />
      ))}
    </group>
  )
}

/** 阶段 N：5 盏街灯灯头向下的 Fresnel 光锥 —— 坐标与 addStreetFurniture 的 glowWarm 灯头 (x+dir*1.05, 5.0, z) 对齐 */
const LAMP_BEAMS = [
  [-2.3, 5.02, -17.2],
  [2.3, 5.02, -8.2],
  [-2.3, 5.02, 1.2],
  [2.3, 5.02, 10.0],
  [-2.3, 5.02, 18.4],
] as const
const LAMP_BEAM_HEIGHT = 4.9
const LAMP_BEAM_RADIUS = 2.0

/** 灯头在锥体顶端（uv.y=1，uInvert=true）：顶半径 0.05 收到灯头尺寸，底半径 2.35 在地面铺开；单 InstancedMesh，+1 draw call */
function StreetLampBeams() {
  const mat = useMemo(() => createBeamMaterial('#ffd9a0', 0.03, true), [])
  const geo = useMemo(() => new THREE.CylinderGeometry(0.05, LAMP_BEAM_RADIUS, LAMP_BEAM_HEIGHT, 20, 1, true), [])
  useEffect(
    () => () => {
      mat.dispose()
      geo.dispose()
    },
    [mat, geo],
  )
  const ref = useRef<THREE.InstancedMesh>(null)
  useLayoutEffect(() => {
    const im = ref.current
    if (!im) return
    const m = new THREE.Matrix4()
    LAMP_BEAMS.forEach(([x, y, z], i) => {
      m.makeTranslation(x, y - LAMP_BEAM_HEIGHT / 2, z)
      im.setMatrixAt(i, m)
    })
    im.instanceMatrix.needsUpdate = true
  }, [])
  useFrame((state) => {
    beamClock.value = state.clock.elapsedTime
  })
  return (
    <instancedMesh
      ref={ref}
      args={[geo, mat, LAMP_BEAMS.length]}
      frustumCulled={false}
      raycast={() => null}
      renderOrder={2}
    />
  )
}

type SteamSource = { x: number; y: number; z: number; n: number; rise: number; spread: number; color: string; baseOpacity: number }
/** 3 处排汽源：R3 屋顶通风管、L2 屋顶通风管、街边排水篦子（坐标与阶段 H 的通风管/篦子几何对齐） */
const STEAM_SOURCES: SteamSource[] = [
  { x: 6.6, y: 10.56, z: 8.38, n: 8, rise: 3.4, spread: 0.95, color: '#dfe9f2', baseOpacity: 0.3 },
  { x: -8.55, y: 14.86, z: -6.13, n: 8, rise: 4.0, spread: 1.15, color: '#dfe9f2', baseOpacity: 0.3 },
  { x: 2.98, y: 0.16, z: -2.2, n: 8, rise: 2.3, spread: 0.55, color: '#e6eef5', baseOpacity: 0.24 },
]

type SteamParticle = { src: SteamSource; phase: number; rate: number; sway: number; lean: number; size: number }
/** 24 个粒子（3×8）固定配置：全部预计算，useFrame 内不分配新对象 */
const STEAM_PARTICLES: SteamParticle[] = STEAM_SOURCES.flatMap((src, si) =>
  Array.from({ length: src.n }, (_, i) => ({
    src,
    phase: (i / src.n + hash01(si + 1, i + 3, 7) * 0.1) % 1,
    rate: 0.115 + hash01(si + 5, i + 1, 2) * 0.045,
    sway: 0.1 + hash01(i + 2, si + 2, 9) * 0.2,
    lean: 0.25 + hash01(si + 3, i + 4, 11) * 0.3,
    size: 0.5 + hash01(i + 7, si + 1, 4) * 0.25,
  })),
)

/** 排汽白雾：24 个柔边 sprite 沿 +Y 上升 2.3–4m、略被风吹斜（-z 方向）、渐大渐隐后回绕 */
function FrozenSteam() {
  const steamTex = useMemo(() => makeSoftSpriteTexture('rgba(242,247,252,0.82)', 'rgba(216,229,240,0.36)'), [])
  const mats = useMemo(
    () =>
      STEAM_PARTICLES.map(
        (p) =>
          new THREE.SpriteMaterial({
            map: steamTex,
            color: p.src.color,
            transparent: true,
            opacity: 0,
            depthWrite: false,
          }),
      ),
    [steamTex],
  )
  useEffect(
    () => () => {
      mats.forEach((m) => m.dispose())
      steamTex.dispose()
    },
    [mats, steamTex],
  )
  const refs = useRef<(THREE.Sprite | null)[]>([])
  useFrame((state) => {
    const t = state.clock.elapsedTime
    for (let i = 0; i < STEAM_PARTICLES.length; i++) {
      const sp = refs.current[i]
      if (!sp) continue
      const p = STEAM_PARTICLES[i]
      const life = (t * p.rate + p.phase) % 1
      const y = p.src.y + life * p.src.rise
      const x = p.src.x + Math.sin(t * 0.7 + i * 1.7) * p.sway * life * 0.6 + life * p.lean * 0.35
      const z = p.src.z - life * p.lean * 0.5
      sp.position.set(x, y, z)
      const sc = p.size * (0.55 + life * 1.9)
      sp.scale.set(sc, sc * 1.12, 1)
      const mat = sp.material as THREE.SpriteMaterial
      const fadeIn = Math.min(1, life / 0.16)
      const fadeOut = 1 - Math.max(0, (life - 0.42) / 0.58)
      mat.opacity = p.src.baseOpacity * fadeIn * Math.max(0, fadeOut) * (1 - 0.25 * life)
      mat.rotation = Math.sin(t * 0.35 + i) * 0.35
    }
  })
  return (
    <group name="frozen-street-steam">
      {STEAM_PARTICLES.map((p, i) => (
        <sprite
          key={i}
          ref={(el) => {
            refs.current[i] = el
          }}
          position={[p.src.x, p.src.y, p.src.z]}
          scale={[p.size, p.size * 1.12, 1]}
          material={mats[i]}
          renderOrder={2}
          raycast={() => null}
        />
      ))}
    </group>
  )
}

/* ---------------- 组件 ---------------- */

export default function FrozenDistrict({ origin = [0, 0, 0] }: { origin?: [number, number, number] }) {
  const geos = useMemo(() => {
    const out = {} as Record<BucketKey, THREE.BufferGeometry>
    for (const k of BUCKET_KEYS) out[k] = mergeBucket(B[k], GEO_B[k])
    return out
  }, [])
  const driftGeo = useMemo(() => makeSculptedSnowDriftGeo(22, 10, 17), [])

  const detail = useMemo(
    () => ({
      snow: makeSurfaceDetailMaps(0x2f6a1, 'snow', 3),
      paint: makeSurfaceDetailMaps(0x71c93, 'paint', 2),
    }),
    [],
  )

  const mats = useMemo(() => {
    const facadeMat = (seed: number, tone: number, metalness: number) => {
      const set = makeRuinFacadePbr(seed, tone)
      return new THREE.MeshStandardMaterial({
        map: set.map,
        emissive: '#6e8492',
        emissiveMap: set.map,
        emissiveIntensity: 0.42,
        normalMap: set.normalMap,
        normalScale: new THREE.Vector2(0.9, 0.9),
        roughnessMap: set.roughnessMap,
        roughness: 1.0,
        metalness,
      })
    }
    const streetSet = makeStreetIcePbr()
    const paintDetail = (color: string, metalness: number) =>
      new THREE.MeshStandardMaterial({
        color,
        roughness: 1.0,
        metalness,
        normalMap: detail.paint.normalMap,
        normalScale: new THREE.Vector2(0.5, 0.5),
        roughnessMap: detail.paint.roughnessMap,
      })
    return {
      facadeA: facadeMat(0x41a7, 0, 0.18),
      facadeB: facadeMat(0x87c3, 1, 0.26),
      facadeC: facadeMat(0xc35f, 2, 0.12),
      snow: new THREE.MeshStandardMaterial({
        color: '#cfdde9',
        roughness: 1.0,
        metalness: 0.02,
        normalMap: detail.snow.normalMap,
        normalScale: new THREE.Vector2(0.65, 0.65),
        roughnessMap: detail.snow.roughnessMap,
      }),
      ice: new THREE.MeshStandardMaterial({ color: '#bfe4f6', roughness: 0.22, metalness: 0.06, transparent: true, opacity: 0.82 }),
      white: paintDetail('#b9c4c8', 0.24),
      red: paintDetail('#8c3a30', 0.22),
      olive: paintDetail('#4d584a', 0.18),
      street: new THREE.MeshStandardMaterial({
        map: streetSet.map,
        normalMap: streetSet.normalMap,
        normalScale: new THREE.Vector2(0.85, 0.85),
        roughnessMap: streetSet.roughnessMap,
        roughness: 1.0,
        metalness: 0.08,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      }),
    }
  }, [detail])

  useEffect(
    () => () => {
      Object.values(geos).forEach((g) => g.dispose())
      driftGeo.dispose()
      Object.values(mats).forEach((m) => {
        m.map?.dispose()
        m.normalMap?.dispose()
        m.roughnessMap?.dispose()
        m.bumpMap?.dispose()
        m.dispose()
      })
      Object.values(detail).forEach((d) => {
        d.normalMap.dispose()
        d.roughnessMap.dispose()
      })
    },
    [geos, driftGeo, mats, detail],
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
      p.set(d.x, 0.01, d.z)
      sc.set(d.sx * 1.15, d.sy * 1.45, d.sz * 1.15)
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
        geometry={driftGeo}
        material={mats.snow}
        raycast={() => null}
        frustumCulled={false}
      />
      {/* 阶段 L：车辆/道具贴地接触阴影 + 冰面轮胎痕 */}
      <GroundContact />
      {/* 街灯局部暖光 + 街心冷色补光：只作用于近处（阶段 I：强度慢呼吸 + 偶发短促压暗） */}
      <StreetLights />
      {/* 阶段 N：5 盏街灯灯头向下的 Fresnel 光锥（单 InstancedMesh） */}
      <StreetLampBeams />
      {/* 局地冷雾带 + 近/远两层吹雪：只挂在本街区组内，等价于街道级体积雾，不动全局 PostFX */}
      <FrozenMist />
      {/* 屋顶通风管 + 街边篦子排汽白雾（24 个柔边 sprite） */}
      <FrozenSteam />
    </group>
  )
}