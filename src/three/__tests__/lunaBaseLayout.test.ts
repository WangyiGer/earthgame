import { describe, it, expect } from 'vitest'
import { DIG_SITE_BOUNDS } from '../digSite'
import {
  BASE_ASSETS,
  LUNA_EXHIBIT_SPOTS,
  LUNA_HUB,
  LUNA_LANDMARKS,
  LUNA_MINING,
  LUNA_OUTPOSTS,
  LUNA_PIPES,
  LUNA_RING_DETOUR,
  LUNA_RING_LANES,
  LUNA_TERRAIN_HALF,
  LUNA_ZONES,
  distToHub,
  layoutLunaBase,
  lunaLooseBoxes,
  lunaPipePiers,
  lunaRingCenterline,
  lunaRingPath,
  rectDistToPoint,
  validateLandmarks,
  validateLayout,
  zoneOf,
  type LunaZoneId,
  type PlacedAsset,
} from '../lunaBaseLayout'

type Rect = { x0: number; x1: number; z0: number; z1: number }
const overlap = (a: Rect, b: Rect) => a.x0 < b.x1 && a.x1 > b.x0 && a.z0 < b.z1 && a.z1 > b.z0
const grow = (r: Rect, m: number): Rect => ({ x0: r.x0 - m, x1: r.x1 + m, z0: r.z0 - m, z1: r.z1 + m })
const INNER: Rect = { x0: -28, x1: 28, z0: -28, z1: 16 }
const placed = layoutLunaBase()

/** 把闭环折线按 ≤0.5m 采样成点列 */
function sampleLoop(pts: [number, number][], step = 0.5): [number, number][] {
  const out: [number, number][] = []
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i]
    const b = pts[(i + 1) % pts.length]
    const len = Math.hypot(b[0] - a[0], b[1] - a[1])
    const n = Math.max(1, Math.ceil(len / step))
    for (let k = 0; k < n; k++) out.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n])
  }
  return out
}

describe('AZ 月面基地总平面 · 分区', () => {
  it('功能区收在细地形 ±110 内且互不重叠、不压内建区', () => {
    for (const z of LUNA_ZONES) {
      if (z.id === 'env' || z.id === 'perimeter') continue
      expect(Math.abs(z.x0)).toBeLessThanOrEqual(LUNA_TERRAIN_HALF)
      expect(Math.abs(z.x1)).toBeLessThanOrEqual(LUNA_TERRAIN_HALF)
      expect(Math.abs(z.z0)).toBeLessThanOrEqual(LUNA_TERRAIN_HALF)
      expect(Math.abs(z.z1)).toBeLessThanOrEqual(LUNA_TERRAIN_HALF)
      expect(z.x1).toBeGreaterThan(z.x0)
      expect(z.z1).toBeGreaterThan(z.z0)
      if (z.id !== 'dig') expect(overlap(z, INNER)).toBe(false)
    }
    const hard = LUNA_ZONES.filter((z) => z.id !== 'env' && z.id !== 'perimeter')
    for (let i = 0; i < hard.length; i++) {
      for (let j = i + 1; j < hard.length; j++) {
        expect(overlap(hard[i], hard[j]), `${hard[i].id} × ${hard[j].id}`).toBe(false)
      }
    }
  })

  it('SDF 作业区 = digSite 真实边界（预留，不排任何资产）', () => {
    const dig = zoneOf('dig')
    expect({ x0: dig.x0, x1: dig.x1, z0: dig.z0, z1: dig.z1 }).toEqual({ ...DIG_SITE_BOUNDS })
  })

  it('档案馆区完整包住高模档案馆内容（x 43..101 / z -96.5..-72）', () => {
    const a = zoneOf('archive')
    expect(a.x0).toBeLessThanOrEqual(43)
    expect(a.x1).toBeGreaterThanOrEqual(101)
    expect(a.z0).toBeLessThanOrEqual(-96.5)
    expect(a.z1).toBeGreaterThanOrEqual(-72)
  })
})

describe('AZ · BASE_ASSETS 摆位与校验', () => {
  it('19 件全部手排 at 且布局/地标校验 0 告警', () => {
    expect(BASE_ASSETS).toHaveLength(19)
    expect(BASE_ASSETS.every((a) => Array.isArray(a.at))).toBe(true)
    expect(placed).toHaveLength(19)
    expect(validateLayout(placed)).toEqual([])
    expect(validateLandmarks(placed)).toEqual([])
  })

  it('每件资产：在所属区内（±1）、不越地形、不进净距圈、不压作业坑、两两不重叠', () => {
    for (const a of placed) {
      const z = zoneOf(a.zone)
      expect(a.rect.x0, a.id).toBeGreaterThanOrEqual(z.x0 - 1)
      expect(a.rect.x1, a.id).toBeLessThanOrEqual(z.x1 + 1)
      expect(a.rect.z0, a.id).toBeGreaterThanOrEqual(z.z0 - 1)
      expect(a.rect.z1, a.id).toBeLessThanOrEqual(z.z1 + 1)
      expect(Math.abs(a.rect.x0), a.id).toBeLessThanOrEqual(LUNA_TERRAIN_HALF)
      expect(Math.abs(a.rect.x1), a.id).toBeLessThanOrEqual(LUNA_TERRAIN_HALF)
      expect(Math.abs(a.rect.z0), a.id).toBeLessThanOrEqual(LUNA_TERRAIN_HALF)
      expect(Math.abs(a.rect.z1), a.id).toBeLessThanOrEqual(LUNA_TERRAIN_HALF)
      expect(rectDistToPoint(a.rect, LUNA_HUB.center[0], LUNA_HUB.center[1]), a.id).toBeGreaterThanOrEqual(LUNA_HUB.clearR)
      expect(overlap(a.rect, DIG_SITE_BOUNDS), a.id).toBe(false)
    }
    for (let i = 0; i < placed.length; i++) {
      for (let j = i + 1; j < placed.length; j++) {
        expect(overlap(placed[i].rect, placed[j].rect), `${placed[i].id} × ${placed[j].id}`).toBe(false)
      }
    }
  })

  it('filmScale 口径：深空天线属天际线不缩；总装厂房（迁入发射区）仍按陪衬 ×0.72', () => {
    const dish = placed.find((p) => p.id === 'com-dish-a')!
    expect(dish.footprint).toEqual([58, 58])
    const vab = placed.find((p) => p.id === 'launch-vab')!
    expect(vab.zone).toBe('launch')
    expect(vab.footprint).toEqual([27, 38])
    const st = placed.find((p) => p.id === 'launch-saturnv')!
    expect(st.footprint).toEqual([14, 14])
  })

  it('validateLayout 能抓到：压作业坑 / 进净距圈 / 重叠（防回归）', () => {
    const bad: PlacedAsset = {
      ...placed[0],
      id: 'fake-in-dig',
      zone: 'apron',
      position: [0, 46],
      rect: { x0: -5, x1: 5, z0: 41, z1: 51 },
    }
    const kinds = validateLayout([...placed, bad]).map((w) => w.kind)
    expect(kinds).toContain('dig-blocked')
    const near: PlacedAsset = { ...placed[0], id: 'fake-hub', zone: 'industry', position: [40, -6], rect: { x0: 36, x1: 44, z0: -10, z1: -2 } }
    expect(validateLayout([...placed, near]).map((w) => w.kind)).toContain('hub-clearance')
  })
})

describe('AZ · 一环（环道 + 作业坑南绕行）', () => {
  it('lunaRingPath：闭环、有限、含绕行段（经过 x=±22 竖段与 z=67 横段）', () => {
    for (const r of [LUNA_HUB.ringR, ...LUNA_RING_LANES]) {
      const pts = lunaRingPath(r)
      expect(pts.length).toBeGreaterThan(30)
      for (const [x, z] of pts) {
        expect(Number.isFinite(x)).toBe(true)
        expect(Number.isFinite(z)).toBe(true)
      }
      // 最东/西点 = ±r（圆环本身）；最南点 = 绕行横段 z=67
      const xs = pts.map((p) => p[0])
      const zs = pts.map((p) => p[1])
      expect(Math.max(...xs)).toBeCloseTo(r, 0)
      expect(Math.min(...xs)).toBeCloseTo(-r, 0)
      expect(Math.max(...zs)).toBeCloseTo(LUNA_RING_DETOUR.z, 5)
      // 绕行段存在：正好经过 (±dx, zDet-corner) 两个竖段终点
      const has = (tx: number, tz: number) => pts.some(([x, z]) => Math.abs(x - tx) < 1e-6 && Math.abs(z - tz) < 1e-6)
      expect(has(LUNA_RING_DETOUR.x, LUNA_RING_DETOUR.z - LUNA_RING_DETOUR.corner)).toBe(true)
      expect(has(-LUNA_RING_DETOUR.x, LUNA_RING_DETOUR.z - LUNA_RING_DETOUR.corner)).toBe(true)
      // 整条轨迹不进入作业坑（含环道半宽），且最南不超过绕行横段
      for (const [x, z] of pts) {
        expect(rectDistToPoint(DIG_SITE_BOUNDS, x, z), `dig @${x.toFixed(1)},${z.toFixed(1)}`).toBeGreaterThanOrEqual(LUNA_HUB.ringHalf)
        expect(z).toBeLessThanOrEqual(LUNA_RING_DETOUR.z + 1e-6)
      }
      // 首尾相接：起点在圆上（距核心 = r）
      expect(distToHub(pts[0][0], pts[0][1])).toBeCloseTo(r, 1)
    }
  })

  it('半径过小时钳制到 dx+0.5，不产生 NaN', () => {
    const pts = lunaRingPath(10)
    expect(pts.every(([x, z]) => Number.isFinite(x) && Number.isFinite(z))).toBe(true)
  })

  it('三条轨迹（38.5 / 41.5 车道 + 40 路面）：不压作业坑、不进场坪、不穿功能区（整备区北缘除外）、不贴任何资产/散件', () => {
    const loose = lunaLooseBoxes().filter((l) => l.id !== 'landmark-rocket')
    for (const r of [LUNA_HUB.ringR, ...LUNA_RING_LANES]) {
      for (const [x, z] of sampleLoop(lunaRingPath(r))) {
        expect(rectDistToPoint(DIG_SITE_BOUNDS, x, z), `dig @${x.toFixed(1)},${z.toFixed(1)}`).toBeGreaterThanOrEqual(LUNA_HUB.ringHalf)
        expect(distToHub(x, z), `berm @${x.toFixed(1)},${z.toFixed(1)}`).toBeGreaterThanOrEqual(LUNA_HUB.bermR + 0.2)
        for (const a of placed) {
          expect(rectDistToPoint(a.rect, x, z), `${a.id} @${x.toFixed(1)},${z.toFixed(1)}`).toBeGreaterThanOrEqual(LUNA_HUB.ringHalf + 0.5)
        }
        for (const l of loose) {
          const box = { x0: l.at[0] - l.half, x1: l.at[0] + l.half, z0: l.at[1] - l.half, z1: l.at[1] + l.half }
          expect(rectDistToPoint(box, x, z), `${l.id} @${x.toFixed(1)},${z.toFixed(1)}`).toBeGreaterThanOrEqual(LUNA_HUB.ringHalf + 0.5)
        }
        for (const zn of LUNA_ZONES) {
          const id: LunaZoneId = zn.id
          if (id === 'env' || id === 'perimeter' || id === 'dig' || id === 'apron') continue
          const box: Rect = { x0: zn.x0, x1: zn.x1, z0: zn.z0, z1: zn.z1 }
          expect(rectDistToPoint(box, x, z), `${zn.id} @${x.toFixed(1)},${z.toFixed(1)}`).toBeGreaterThanOrEqual(LUNA_HUB.ringHalf)
        }
      }
    }
  })

  it('lunaRingCenterline：加密后相邻点距 ≤ 4m、闭环', () => {
    const c = lunaRingCenterline(4)
    expect(c.length).toBeGreaterThan(60)
    for (let i = 0; i < c.length; i++) {
      const a = c[i]
      const b = c[(i + 1) % c.length]
      expect(Math.hypot(b[0] - a[0], b[1] - a[1])).toBeLessThanOrEqual(4 + 1e-6)
    }
  })
})

describe('AZ · 四向管廊 / 连廊 / 灯柱', () => {
  it('四根干管：不贴资产/散件、不压作业坑；端点在外围→内建区外缘方向', () => {
    const loose = lunaLooseBoxes().filter((l) => l.id !== 'landmark-rocket')
    expect(LUNA_PIPES.map((p) => p.id)).toEqual(['P1-N', 'P2-E', 'P3-SE', 'P4-W'])
    for (const p of LUNA_PIPES) {
      const dx = p.to[0] - p.from[0]
      const dz = p.to[1] - p.from[1]
      const n = Math.ceil(Math.hypot(dx, dz))
      for (let k = 0; k <= n; k++) {
        const x = p.from[0] + (dx * k) / n
        const z = p.from[1] + (dz * k) / n
        for (const a of placed) expect(rectDistToPoint(a.rect, x, z), `${p.id}×${a.id}`).toBeGreaterThanOrEqual(p.radius + 0.4)
        for (const l of loose) {
          const box = { x0: l.at[0] - l.half, x1: l.at[0] + l.half, z0: l.at[1] - l.half, z1: l.at[1] + l.half }
          expect(rectDistToPoint(box, x, z), `${p.id}×${l.id}`).toBeGreaterThanOrEqual(p.radius + 0.4)
        }
        expect(rectDistToPoint(DIG_SITE_BOUNDS, x, z), `${p.id} dig`).toBeGreaterThanOrEqual(p.radius + 0.5)
      }
      // 起于功能区（距核心远）终到内建区外缘（距核心 ≤ 36）
      expect(distToHub(p.from[0], p.from[1])).toBeGreaterThan(LUNA_HUB.clearR)
      expect(distToHub(p.to[0], p.to[1])).toBeLessThanOrEqual(36)
    }
  })

  it('支撑墩：每根管至少 1 枚，且不在 berm/环道环带内、不落进资产占位', () => {
    const piers = lunaPipePiers()
    expect(piers.length).toBeGreaterThanOrEqual(4)
    const bandLo = LUNA_HUB.bermR + 0.5
    const bandHi = LUNA_HUB.clearR + 1
    for (const [x, z] of piers) {
      const d = distToHub(x, z)
      expect(d > bandLo && d < bandHi, `pier ${x},${z} d=${d.toFixed(1)}`).toBe(false)
      for (const a of placed) expect(rectDistToPoint(a.rect, x, z)).toBeGreaterThan(0.2)
    }
    for (const p of LUNA_PIPES) {
      const vx = p.to[0] - p.from[0]
      const vz = p.to[1] - p.from[1]
      const len2 = vx * vx + vz * vz
      const onPipe = piers.filter(([x, z]) => {
        const t = ((x - p.from[0]) * vx + (z - p.from[1]) * vz) / len2
        if (t < 0 || t > 1) return false
        return Math.hypot(x - (p.from[0] + vx * t), z - (p.from[1] + vz * t)) < 0.05
      })
      expect(onPipe.length, p.id).toBeGreaterThanOrEqual(1)
    }
  })

  it('三条连廊：端点贴舱体、不穿资产/散件/作业坑', () => {
    const loose = lunaLooseBoxes().filter((l) => l.id !== 'landmark-rocket')
    expect(LUNA_LANDMARKS.corridors).toHaveLength(3)
    for (const [i, c] of LUNA_LANDMARKS.corridors.entries()) {
      const len = Math.hypot(c.to[0] - c.from[0], c.to[1] - c.from[1])
      expect(len, `c${i + 1}`).toBeGreaterThanOrEqual(2.5)
      for (const end of [c.from, c.to]) {
        const hit = placed.some((a) => a.zone === 'habitat' && rectDistToPoint(grow(a.rect, 0.6), end[0], end[1]) === 0)
        expect(hit, `c${i + 1} endpoint ${end}`).toBe(true)
      }
      const n = Math.ceil(len * 4)
      for (let k = 0; k <= n; k++) {
        const x = c.from[0] + ((c.to[0] - c.from[0]) * k) / n
        const z = c.from[1] + ((c.to[1] - c.from[1]) * k) / n
        for (const a of placed) {
          const inner = { x0: a.rect.x0 + 0.3, x1: a.rect.x1 - 0.3, z0: a.rect.z0 + 0.3, z1: a.rect.z1 - 0.3 }
          expect(rectDistToPoint(inner, x, z) === 0 && inner.x1 > inner.x0 && inner.z1 > inner.z0, `c${i + 1}×${a.id}`).toBe(false)
        }
        for (const l of loose) {
          const box = { x0: l.at[0] - l.half, x1: l.at[0] + l.half, z0: l.at[1] - l.half, z1: l.at[1] + l.half }
          expect(rectDistToPoint(box, x, z) === 0, `c${i + 1}×${l.id}`).toBe(false)
        }
        expect(rectDistToPoint(DIG_SITE_BOUNDS, x, z)).toBeGreaterThanOrEqual(1)
      }
    }
  })

  it('灯柱：8 根，不在环道/作业坑/资产/散件内，不贴管线', () => {
    const poles = LUNA_LANDMARKS.lightPoles
    expect(poles).toHaveLength(8)
    const loose = lunaLooseBoxes().filter((l) => l.id !== 'landmark-rocket')
    for (const [x, z] of poles) {
      const box = { x0: x - 0.6, x1: x + 0.6, z0: z - 0.6, z1: z + 0.6 }
      expect(distToHub(x, z)).toBeGreaterThanOrEqual(LUNA_HUB.ringR + LUNA_HUB.ringHalf + 1)
      expect(overlap(box, DIG_SITE_BOUNDS)).toBe(false)
      for (const a of placed) expect(overlap(box, a.rect), `pole ${x},${z}×${a.id}`).toBe(false)
      for (const l of loose) {
        const lb = { x0: l.at[0] - l.half, x1: l.at[0] + l.half, z0: l.at[1] - l.half, z1: l.at[1] + l.half }
        expect(overlap(box, lb), `pole ${x},${z}×${l.id}`).toBe(false)
      }
      for (const p of LUNA_PIPES) {
        const vx = p.to[0] - p.from[0]
        const vz = p.to[1] - p.from[1]
        const t = Math.max(0, Math.min(1, ((x - p.from[0]) * vx + (z - p.from[1]) * vz) / (vx * vx + vz * vz)))
        expect(Math.hypot(x - (p.from[0] + vx * t), z - (p.from[1] + vz * t))).toBeGreaterThanOrEqual(1.5)
      }
    }
  })

  it('场坪脚线警示环 r=35.5 在南缘（x=0）不压作业坑（z<30）', () => {
    expect(LUNA_LANDMARKS.glowRingRadius).toBeLessThan(LUNA_HUB.bermR + 1)
    expect(LUNA_HUB.center[1] + LUNA_LANDMARKS.glowRingRadius).toBeLessThan(DIG_SITE_BOUNDS.z0)
  })
})

describe('AZ · 展品 / 采矿 / 前哨', () => {
  it('5 件展品各归其区（整备区 ×2 / 工业区 ×2 / 居住区 ×1）', () => {
    const expectZone: Record<string, LunaZoneId> = {
      'exhibit-nav-beacon': 'apron',
      'exhibit-docking-collar': 'apron',
      'exhibit-engine-nozzle': 'industry',
      'exhibit-he3-cryo-tank': 'industry',
      'exhibit-habitat-module': 'habitat',
    }
    for (const [id, spot] of Object.entries(LUNA_EXHIBIT_SPOTS)) {
      const z = zoneOf(expectZone[id])
      const box = { x0: spot.at[0] - spot.padRadius, x1: spot.at[0] + spot.padRadius, z0: spot.at[1] - spot.padRadius, z1: spot.at[1] + spot.padRadius }
      expect(box.x0, id).toBeGreaterThanOrEqual(z.x0)
      expect(box.x1, id).toBeLessThanOrEqual(z.x1)
      expect(box.z0, id).toBeGreaterThanOrEqual(z.z0)
      expect(box.z1, id).toBeLessThanOrEqual(z.z1)
      expect(rectDistToPoint(box, LUNA_HUB.center[0], LUNA_HUB.center[1]), id).toBeGreaterThanOrEqual(LUNA_HUB.clearR)
    }
    expect(Object.keys(LUNA_EXHIBIT_SPOTS)).toHaveLength(5)
  })

  it('自动采矿区：碰撞圆互不相交、在区内、公路不贴 rig、环路共线', () => {
    const z = zoneOf('mining')
    const circles: { id: string; x: number; z: number; r: number }[] = []
    LUNA_MINING.rigs.forEach((r, i) => circles.push({ id: `rig${i}`, x: r.pos[0], z: r.pos[1], r: 6 }))
    LUNA_MINING.processors.forEach((p, i) => circles.push({ id: `proc${i}`, x: p.pos[0], z: p.pos[1], r: p.kind === 'storage' ? 8 : 6 }))
    for (const c of circles) {
      expect(c.x - c.r, c.id).toBeGreaterThanOrEqual(z.x0)
      expect(c.x + c.r, c.id).toBeLessThanOrEqual(z.x1)
      expect(c.z - c.r, c.id).toBeGreaterThanOrEqual(z.z0)
      expect(c.z + c.r, c.id).toBeLessThanOrEqual(z.z1)
      expect(distToHub(c.x, c.z)).toBeGreaterThan(LUNA_HUB.clearR)
    }
    for (let i = 0; i < circles.length; i++) {
      for (let j = i + 1; j < circles.length; j++) {
        const d = Math.hypot(circles[i].x - circles[j].x, circles[i].z - circles[j].z)
        expect(d, `${circles[i].id}×${circles[j].id}`).toBeGreaterThanOrEqual(circles[i].r + circles[j].r)
      }
    }
    for (const c of circles) {
      if (c.id === 'proc0') continue // 储运站就是卸矿终点（公路止于此）
      expect(Math.abs(c.x - LUNA_MINING.roadX), c.id).toBeGreaterThanOrEqual(c.r + 2.6)
    }
    for (const [x] of LUNA_MINING.carrierPath) expect(x).toBe(LUNA_MINING.roadX)
    // §BY 环路闭合：首尾重合、无零长度段、段数为偶数（去程 / 回程各占一半，HaulerFleet 按前半圈判定载矿）
    const cp = LUNA_MINING.carrierPath
    expect(cp.length).toBe(5)
    expect(cp[0]).toEqual(cp[cp.length - 1])
    expect((cp.length - 1) % 2).toBe(0)
    for (let i = 0; i < cp.length - 1; i++) {
      expect(Math.hypot(cp[i + 1][0] - cp[i][0], cp[i + 1][1] - cp[i][1])).toBeGreaterThan(1)
    }
    expect(LUNA_MINING.bay).toEqual([64, 92])
    expect(LUNA_MINING.storage).toEqual([64, 64])
  })

  it('三座外围前哨：在外围警戒带内、细地形之外（走 playerGroundLuna 贴地）', () => {
    const p = zoneOf('perimeter')
    expect(LUNA_OUTPOSTS).toHaveLength(3)
    for (const o of LUNA_OUTPOSTS) {
      expect(o.at[0]).toBeGreaterThanOrEqual(p.x0)
      expect(o.at[0]).toBeLessThanOrEqual(p.x1)
      expect(o.at[1]).toBeGreaterThanOrEqual(p.z0)
      expect(o.at[1]).toBeLessThanOrEqual(p.z1)
      const out = Math.max(Math.abs(o.at[0]) - 106, Math.abs(o.at[1]) - 106)
      expect(out, o.id).toBeGreaterThan(0)
    }
  })

  it('LUNA_RING_DETOUR 绕行参数自洽（车道 r 在出圈点处与竖段衔接）', () => {
    const dx = LUNA_RING_DETOUR.x
    for (const r of LUNA_RING_LANES) expect(r).toBeGreaterThan(dx + 5)
    // 横段内侧路缘（z - 半宽）距作业坑南缘 ≥ 1m；圆角半径 ≥ 4m
    expect(LUNA_RING_DETOUR.z - LUNA_HUB.ringHalf).toBeGreaterThanOrEqual(DIG_SITE_BOUNDS.z1 + 1)
    expect(LUNA_RING_DETOUR.corner).toBeGreaterThanOrEqual(4)
  })
})