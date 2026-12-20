/**
 * 月球基地总平面 · 单一真相源（阶段 AZ · 2026-12-20 总规划「一核 · 一环 · 四向管廊 · 七区」）
 * ============================================================================
 * 背景：上一版（2026-11-07 四区）只把资产分进 4 个互相重叠的矩形，散件/管线/连廊/
 * 车辆环各自写死在组件里，导致：
 *   · 采矿区 / 两只 70m 天线 / 三簇聚落越出细地形 ±110，聚落还悬空；
 *   · 主东西向管线横穿储罐群脚下；总装厂房在工业区而发射区在西南（无动线）；
 *   · 车辆环 r34/38 圆心 (0,0) 而非场坪中心 (0,-6)，且穿过 SDF 可挖试验块；
 *   · 引导信标落进资产占位、展品落在可挖体素块上。
 *
 * 本模块是「摆位」的唯一出口，全部为纯数据 / 纯函数（不 import React / three / DOM）：
 *   · `LUNA_ZONES`      七区 + 外围警戒带 + 环境（互不重叠、收在 ±104 内）；
 *   · `LUNA_HUB`        一核：场坪中心 (0,-6) / berm 35 / 环道 r=40 半宽 3 / 净距圈 46；
 *   · `lunaRingPath(r)` 一环：绕 (0,-6) 的环道中心线，南侧扇面（SDF 作业坑）改为
 *                       经 x=±22 / z=67 的圆角绕行段（闭环折线，首尾不重复）；
 *   · `BASE_ASSETS`     19 件基地资产声明（全部手排 at；`packZone` 只作缺 at 的兜底）；
 *   · `LUNA_PIPES` / `lunaPipePiers()`  四向干管 + 支撑墩（墩避开 berm / 环道环带）；
 *   · `LUNA_LANDMARKS` / `LUNA_MINING` / `LUNA_EXHIBIT_SPOTS` / `LUNA_OUTPOSTS`
 *                       散件、采矿、展品、外围前哨的坐标全部从这里取；
 *   · `validateLayout()` / `validateLandmarks()`  DEV 校验，结果挂 window.__lunaLayout。
 *
 * 单位：1 单位 = 1 米（月面 1:1，眼高 1.65）。细地形 TERRAIN_SIZE=220（±110）。
 * 详情见 docs/月面基地总平面规划-v1.md。
 */

import { DIG_SITE_BOUNDS } from './digSite'

export type LunaZoneId =
  | 'comms'
  | 'launch'
  | 'habitat'
  | 'archive'
  | 'industry'
  | 'dig'
  | 'apron'
  | 'mining'
  | 'perimeter'
  | 'env'

export interface LunaZone {
  id: LunaZoneId
  name: string
  role: string
  x0: number
  x1: number
  z0: number
  z1: number
}

/**
 * 分区（世界坐标，米）。
 * 全部功能区收在细地形 ±104 以内、互不重叠、不压内建区 x[-28,28] z[-28,16]；
 * 中央 (0,-6) 半径 46m 为「核心净距圈」（场坪 + 环道），不排任何新资产。
 */
export const LUNA_ZONES: LunaZone[] = [
  { id: 'comms', name: '深空测控区', role: '70m 碟形天线 ×2（S/X 双频深空测控）', x0: -104, x1: -46, z0: -104, z1: 38 },
  { id: 'launch', name: '核心发射区', role: '总装厂房 / 土星五号 / 发射平台 / 航天飞机 / 龙门架', x0: -104, x1: -36, z0: 40, z1: 104 },
  { id: 'habitat', name: '生活居住区', role: '居住舱群 / 高塔天线 / 通信基站 / 连廊', x0: -34, x1: 36, z0: -104, z1: -52 },
  { id: 'archive', name: '月面档案馆', role: '高模档案馆 7 展台（原位保留）', x0: 40, x1: 104, z0: -104, z1: -66 },
  { id: 'industry', name: '工业加工区', role: '冶炼塔 ×2 / 烟囱 ×3 / 储罐 / 反应堆 / 试车展品', x0: 46, x1: 104, z0: -64, z1: 46 },
  { id: 'dig', name: 'SDF 作业区', role: '可挖体素试验块（32×32m，预留 · 任何资产不得压占）', x0: DIG_SITE_BOUNDS.x0, x1: DIG_SITE_BOUNDS.x1, z0: DIG_SITE_BOUNDS.z0, z1: DIG_SITE_BOUNDS.z1 },
  { id: 'apron', name: '地勤整备区', role: '六足底盘 / 运输车 / G9 机甲 / G10 救援机 / 轿厢 / 信标与对接环', x0: -34, x1: 36, z0: 64, z1: 104 },
  { id: 'mining', name: '自动采矿区', role: '采矿机 ×4 / 储运站 / 打印站 / 运矿公路', x0: 46, x1: 104, z0: 54, z1: 104 },
  { id: 'perimeter', name: '外围警戒带', role: '三座前哨聚落（远景剪影，贴外圈月面）', x0: -168, x1: 162, z0: -200, z1: 120 },
  { id: 'env', name: '月面环境', role: '程序化外圈月面 / 远景', x0: -320, x1: 320, z0: -400, z1: 400 },
]

export const zoneOf = (id: LunaZoneId) => LUNA_ZONES.find((z) => z.id === id)!

/** 细地形半宽（TERRAIN_SIZE / 2） */
export const LUNA_TERRAIN_HALF = 110

/* ============ 一核 + 一环 ============ */

export interface LunaHub {
  /** 场坪中心（LunaLandingPad.PAD_CENTER / PadBerm 同心） */
  center: [number, number]
  /** 场坪垫层半径 */
  padR: number
  /** 场坪护坡外缘（berm toe） */
  bermR: number
  /** 环道中心线半径 */
  ringR: number
  /** 环道半宽 */
  ringHalf: number
  /** 核心净距圈：圈内只允许场坪 / 内建区 / 环道 */
  clearR: number
}

export const LUNA_HUB: LunaHub = { center: [0, -6], padR: 27.5, bermR: 35, ringR: 40, ringHalf: 3, clearR: 46 }

/**
 * 环道南侧绕行段（避开 SDF 作业坑 x[-16,16] z[30,62]）：
 * 圆环在 x=±22 处出圈，沿 x=±22 南下到 z=67，横穿后折回 → 与圆环合成闭环。
 */
export const LUNA_RING_DETOUR = { x: 22, z: 67, corner: 6 } as const

/** 环道车道半径（两条行车道，车辆沿 `lunaRingPath(r)` 匀速巡航） */
export const LUNA_RING_LANES = [38.5, 41.5] as const

/** 到核心（场坪中心）的水平距离 */
export const distToHub = (x: number, z: number) => Math.hypot(x - LUNA_HUB.center[0], z - LUNA_HUB.center[1])

/** 矩形到点的最短距离（点在矩形内为 0） */
export function rectDistToPoint(r: { x0: number; x1: number; z0: number; z1: number }, x: number, z: number): number {
  const dx = Math.max(r.x0 - x, 0, x - r.x1)
  const dz = Math.max(r.z0 - z, 0, z - r.z1)
  return Math.hypot(dx, dz)
}

/**
 * 环道中心线（闭环折线，首尾不重复，最后一点自动连回起点）。
 * 圆环部分：从西南出口（角度 π-aE）沿北半圈绕到东南出口（角度 2π+aE）；
 * 绕行部分：东南出口 → 东侧竖段 → SE 圆角(corner) → 横段(z=DETOUR.z) → SW 圆角 → 回到起点。
 * 车道 r∈[38.5,41.5] 与路面中心线 r=40 共用同一绕行线。
 */
export function lunaRingPath(radius: number = LUNA_HUB.ringR): [number, number][] {
  const [cx, cz] = LUNA_HUB.center
  const { x: dx, z: zDet, corner: c } = LUNA_RING_DETOUR
  const r = Math.max(radius, dx + 0.5)
  // 圆的起点（角度 aW）即 (-dx, cz + sqrt(r²-dx²))，与西侧竖段终点重合 → 闭环
  const aE = Math.acos(dx / r)
  const aW = Math.PI - aE
  const sweep = 2 * Math.PI - 2 * aE
  const steps = Math.ceil(sweep / (Math.PI / 24))
  const pts: [number, number][] = []
  for (let i = 0; i <= steps; i++) {
    const a = aW + (sweep * i) / steps
    pts.push([cx + r * Math.cos(a), cz + r * Math.sin(a)])
  }
  // 东侧竖段 → 东南圆角 → 横段
  pts.push([cx + dx, zDet - c])
  for (let i = 1; i <= 5; i++) {
    const b = (i / 5) * (Math.PI / 2)
    pts.push([cx + dx - c + c * Math.cos(b), zDet - c + c * Math.sin(b)])
  }
  pts.push([cx - dx + c, zDet])
  // 西南圆角 → 西侧竖段（终点 = 起点，闭环不再重复）
  for (let i = 1; i <= 5; i++) {
    const b = Math.PI / 2 + (i / 5) * (Math.PI / 2)
    pts.push([cx - dx + c + c * Math.cos(b), zDet - c + c * Math.sin(b)])
  }
  pts.push([cx - dx, zDet - c])
  return pts
}

/** 环道路面中心线（r=ringR，按 maxSeg 加密，闭环折线） */
export function lunaRingCenterline(maxSeg = 4): [number, number][] {
  const src = lunaRingPath(LUNA_HUB.ringR)
  const out: [number, number][] = []
  for (let i = 0; i < src.length; i++) {
    const a = src[i]
    const b = src[(i + 1) % src.length]
    out.push(a)
    const len = Math.hypot(b[0] - a[0], b[1] - a[1])
    const n = Math.ceil(len / maxSeg)
    for (let k = 1; k < n; k++) out.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n])
  }
  return out
}

/* ============ 资产声明 ============ */

export interface BaseAssetDecl {
  /** 稳定 id（碰撞注册 + React key + e2e 探针） */
  id: string
  /** 相对 public/models 的路径 */
  path: string
  /** 归一化目标尺寸（米），口径由 fit 决定 */
  targetSize: number
  /** max=最长边（默认）/ height=竖向高度（塔架类必用，否则宽扁件会被压扁） */
  fit?: 'max' | 'height'
  /** 占地 [宽 X, 深 Z]（米，已含旋转余量）；排版用 */
  footprint: [number, number]
  zone: LunaZoneId
  /** 与相邻件的安全间距（米） */
  gap?: number
  /** 手排坐标（总规划全部手排；缺省才由 packZone 货架兜底） */
  at?: [number, number]
  rotY?: number
  rotX?: number
  anchor?: 'ground' | 'center'
  tier: 'skyline' | 'industry' | 'prop'
  /** 碰撞：circle=挡人（默认）/ none=纯视觉布景 */
  collision?: 'circle' | 'none'
  /** 是否有可交互标签 */
  interactLabel?: string
}

/**
 * 资产清单（七区 · 19 件 · 全部手排）。
 * footprint 由实测归一化三围 ×1.06 余量得出；`filmScale()` 对非地标陪衬再 ×0.72。
 * 改 targetSize / at 必须同步改 footprint，并跑 `lunaBaseLayout.test.ts` 全量校验。
 */
export const BASE_ASSETS: BaseAssetDecl[] = [
  /* ══════════ 深空测控区（西带 x -104..-46） ══════════ */
  // 70m 天线 ×2：真实碟径 70m，此处收一档到 53m / 49m 以塞进 58m 宽西带；
  // comms 属天际线区（filmScale 不缩），保留原尺寸量级。
  { id: 'com-dish-a', path: 'nasa-hires/dish70m.glb', targetSize: 53, fit: 'height', footprint: [58, 58], zone: 'comms', at: [-75, -73], rotY: 0.6, tier: 'skyline' },
  { id: 'com-dish-b', path: 'nasa-hires/dish70m.glb', targetSize: 49, fit: 'height', footprint: [54, 54], zone: 'comms', at: [-75, 4], rotY: -0.4, tier: 'skyline' },

  /* ══════════ 核心发射区（西南角 · 总装 → 发射同一区） ══════════ */
  // 土星五号：真实 110.6m，此处 80m（1/1.38，保留电影级竖向压迫）
  { id: 'launch-saturnv', path: 'nasa-hires/saturnv.glb', targetSize: 80, fit: 'height', footprint: [14, 14], zone: 'launch', at: [-94, 90], rotY: 0.22, tier: 'skyline' },
  // 发射平台：履带运输车 40×35m，此处 30m 高
  { id: 'launch-mobile-launcher', path: 'nasa-hires/mobile-launcher.glb', targetSize: 30, fit: 'height', footprint: [16, 15], zone: 'launch', at: [-79, 91], rotY: 0.3, tier: 'skyline' },
  // 航天飞机：真实整机 56m，此处 40m 长（max 口径）
  { id: 'launch-shuttle', path: 'nasa-hires/shuttle.glb', targetSize: 40, fit: 'max', footprint: [32, 45], zone: 'launch', at: [-54, 57], rotY: 0.34, tier: 'skyline' },
  // 龙门架：34m 高，立在火箭与平台东侧
  { id: 'launch-gantry', path: 'nasa-hires/gantry.glb', targetSize: 34, fit: 'height', footprint: [42, 32], zone: 'launch', at: [-54, 87.5], rotY: 0.15, tier: 'industry' },
  // 总装厂房（原 ind-vab）：34m 高 → 陪衬 0.72；AZ 从工业区东北角迁入发射区西缘，
  // 与航天飞机之间留 9m 总装通道 → 形成「总装 → 发射」动线。
  { id: 'launch-vab', path: 'nasa-hires/vab.glb', targetSize: 34, fit: 'height', footprint: [38, 53], zone: 'launch', gap: 10, at: [-88, 60], rotY: 0.12, tier: 'skyline' },

  /* ══════════ 工业加工区（东带 x 46..104） ══════════ */
  // 冶炼塔 ×2：A 塔 48m 地标不缩；B 塔 46m → 0.72 陪衬
  { id: 'ind-smelter-a', path: 'cc0-factory/OreSmeltingTower.glb', targetSize: 48, fit: 'height', footprint: [27, 27], zone: 'industry', gap: 8, at: [90, -50], rotY: 0.35, tier: 'skyline' },
  { id: 'ind-smelter-b', path: 'cc0-factory/OreSmeltingTower.glb', targetSize: 46, fit: 'height', footprint: [26, 26], zone: 'industry', gap: 8, at: [86, 8], rotY: -0.5, tier: 'skyline' },
  // 烟囱组 ×3：58 / 52 / 46m 高 —— 东缘竖向节奏
  { id: 'ind-stack-a', path: 'ext-machinery/SmokeStack_Pack.glb', targetSize: 58, fit: 'height', footprint: [5, 16], zone: 'industry', gap: 5, at: [96, -12], rotY: 0.3, tier: 'industry' },
  { id: 'ind-stack-b', path: 'ext-machinery/SmokeStack_Pack.glb', targetSize: 52, fit: 'height', footprint: [5, 15], zone: 'industry', gap: 5, at: [100, 6], rotY: -0.5, tier: 'industry' },
  { id: 'ind-stack-c', path: 'ext-machinery/SmokeStack_Pack.glb', targetSize: 46, fit: 'height', footprint: [4, 13], zone: 'industry', gap: 5, at: [100, 30], rotY: 0.9, tier: 'industry' },
  // 储罐群：西南角（低罐，不挡主视线）
  { id: 'ind-tanks-a', path: 'ext-machinery/Gas_Oil_Tank_Refinery_Storage.glb', targetSize: 20, fit: 'height', footprint: [26, 34], zone: 'industry', gap: 7, at: [58, -40], rotY: 0.2, tier: 'industry' },
  // 科幻堆：小件点缀
  { id: 'ind-draft-reactor', path: 'ext-machinery/Draft_Sci-fi_Nuclear_Reactor.glb', targetSize: 20, fit: 'height', footprint: [17, 18], zone: 'industry', gap: 6, at: [72, -20], rotY: 0.2, tier: 'industry' },

  /* ══════════ 生活居住区（北带 x -34..36 z -104..-52） ══════════
   * 南排两舱（iss-a 西 / mir 东）夹出 17m 宽入口广场 x -9..8；
   * 北排：高塔天线（西北）+ 总舱 gateway（东北）；通信基站坐镇广场北端，
   * 北干管 P1 从其南面引出 → 广场 → 环道 → 内建区。开间净距 ≥1.25m。
   */
  { id: 'hab-dish-tall', path: 'nasa-hires/dish-tall.glb', targetSize: 40, fit: 'height', footprint: [37, 37], zone: 'habitat', gap: 8, at: [-20.25, -90], rotY: 0.9, tier: 'industry' },
  { id: 'hab-gateway', path: 'SM_HabitatModule.glb', targetSize: 36, fit: 'max', footprint: [38, 21], zone: 'habitat', gap: 6, at: [19.25, -96], rotY: Math.PI + 0.4, anchor: 'ground', tier: 'industry' },
  { id: 'hab-iss-a', path: 'SM_HabitatModule.glb', targetSize: 30, fit: 'max', footprint: [32, 18], zone: 'habitat', gap: 6, at: [-20.5, -62], rotY: Math.PI - 0.3, anchor: 'ground', tier: 'industry' },
  { id: 'hab-mir', path: 'SM_HabitatModule.glb', targetSize: 32, fit: 'max', footprint: [34, 19], zone: 'habitat', gap: 6, at: [20, -61.5], rotY: Math.PI + 0.7, anchor: 'ground', tier: 'industry' },
  { id: 'hab-base-station', path: 'nasa-hires/base-station.glb', targetSize: 22, fit: 'max', footprint: [24, 23], zone: 'habitat', gap: 6, at: [3, -79], rotY: -0.5, tier: 'industry' },
]

/* ============ 货架式排布（兜底：仅用于缺 at 的资产） ============ */

export interface PlacedAsset extends BaseAssetDecl {
  /** 世界坐标（[x, z]，米）；y 由 heightAt 贴地 */
  position: [number, number]
  /** 实际占位矩形（含 gap 的净尺寸） */
  rect: { x0: number; x1: number; z0: number; z1: number }
}

const rectOverlap = (a: PlacedAsset['rect'], b: PlacedAsset['rect']) =>
  a.x0 < b.x1 && a.x1 > b.x0 && a.z0 < b.z1 && a.z1 > b.z0

/**
 * 货架排布：按面积降序，沿 X 逐件累加，超宽换行，行高取该行最大深度。
 * AZ 之后全部资产都有 `at`，本函数只作新增资产忘写 at 时的兜底（`layoutLunaBase` 仍会调用）。
 */
function packZone(zone: LunaZone, assets: BaseAssetDecl[], blocked: PlacedAsset['rect'][] = []): PlacedAsset[] {
  const out: PlacedAsset[] = []
  const sorted = [...assets].sort((a, b) => b.footprint[0] * b.footprint[1] - a.footprint[0] * a.footprint[1])
  let cursorX = zone.x0
  let rowZ = zone.z0
  let rowDepth = 0

  const newRow = (gap: number) => {
    rowZ += rowDepth + gap
    cursorX = zone.x0
    rowDepth = 0
  }

  for (const a of sorted) {
    const [w, d] = a.footprint
    const gap = a.gap ?? 6
    for (let guard = 0; guard < 24; guard++) {
      if (cursorX + w > zone.x1 && cursorX > zone.x0) {
        newRow(gap)
        continue
      }
      const rect = { x0: cursorX, x1: cursorX + w, z0: rowZ, z1: rowZ + d }
      const hit = blocked.find((b) => rectOverlap(rect, b))
      if (!hit) {
        out.push({ ...a, position: [rect.x0 + w / 2, rect.z0 + d / 2], rect })
        cursorX += w + gap
        rowDepth = Math.max(rowDepth, d)
        break
      }
      // 与手排件相交：沿 X 让到它右侧；右侧放不下就换行。
      cursorX = hit.x1 + gap
      if (cursorX + w > zone.x1) newRow(gap)
    }
  }
  return out
}

/**
 * C5 · 电影尺度分层（参考图 we2-film-stills 08 / 09）
 * 非地标陪衬统一压到 0.72 倍并加大间距，让
 *   `launch-saturnv` 80m（绝对主体）+ `ind-smelter-a` 48m（第二地标）
 * 与深空天线（comms 天际线）保留原尺度，其余全部退到陪衬层。
 */
const FILM_FOIL_SCALE = 0.72

function filmScale(a: BaseAssetDecl): BaseAssetDecl {
  const isLandmark = a.id === 'launch-saturnv' || a.id === 'ind-smelter-a'
  const isSkyline = a.zone === 'perimeter' || a.zone === 'env' || a.zone === 'comms'
  if (isLandmark || isSkyline) return a
  return {
    ...a,
    targetSize: Math.round(a.targetSize * FILM_FOIL_SCALE * 10) / 10,
    footprint: [
      Math.round(a.footprint[0] * FILM_FOIL_SCALE),
      Math.round(a.footprint[1] * FILM_FOIL_SCALE),
    ],
    gap: (a.gap ?? 6) + 3,
  }
}

/**
 * 生成七区布局：手排件（有 at）原样保留，缺 at 的资产才走货架兜底。
 */
export function layoutLunaBase(): PlacedAsset[] {
  const placed: PlacedAsset[] = []
  const assets = BASE_ASSETS.map(filmScale)

  // 1) 手排件（全部）
  for (const a of assets) {
    if (!a.at) continue
    const [w, d] = a.footprint
    placed.push({
      ...a,
      position: a.at,
      rect: { x0: a.at[0] - w / 2, x1: a.at[0] + w / 2, z0: a.at[1] - d / 2, z1: a.at[1] + d / 2 },
    })
  }

  // 2) 货架兜底（缺 at 的资产）；手排件全部作为占用区跳过
  const blocked = placed.map((p) => p.rect)
  for (const zoneId of ['industry', 'habitat'] as const) {
    const decls = assets.filter((a) => a.zone === zoneId && !a.at)
    if (decls.length) placed.push(...packZone(zoneOf(zoneId), decls, blocked))
  }

  return placed
}

/* ============ 校验（DEV） ============ */

export interface LayoutWarning {
  kind: 'overlap' | 'out-of-zone' | 'corridor-blocked' | 'hub-clearance' | 'dig-blocked' | 'out-of-terrain'
  a: string
  b?: string
  detail: string
}

/** 检查重叠 + 越界 + 压内建区 + 核心净距圈 + 压作业坑 + 越出细地形。返回空数组即布局合法。 */
export function validateLayout(placed: PlacedAsset[]): LayoutWarning[] {
  const warns: LayoutWarning[] = []
  const dig = DIG_SITE_BOUNDS
  for (let i = 0; i < placed.length; i++) {
    const A = placed[i]
    // 越界（env / perimeter 为远景带，允许越界）
    const soft = A.zone === 'env' || A.zone === 'perimeter'
    if (A.zone !== 'env') {
      const z = zoneOf(A.zone)
      if (A.rect.x0 < z.x0 - 1 || A.rect.x1 > z.x1 + 1 || A.rect.z0 < z.z0 - 1 || A.rect.z1 > z.z1 + 1) {
        warns.push({ kind: 'out-of-zone', a: A.id, detail: `超出 ${z.name}（${z.x0}..${z.x1} / ${z.z0}..${z.z1}），实际 x[${A.rect.x0.toFixed(0)},${A.rect.x1.toFixed(0)}] z[${A.rect.z0.toFixed(0)},${A.rect.z1.toFixed(0)}]` })
      }
    }
    if (!soft) {
      if (Math.abs(A.rect.x0) > LUNA_TERRAIN_HALF || Math.abs(A.rect.x1) > LUNA_TERRAIN_HALF || Math.abs(A.rect.z0) > LUNA_TERRAIN_HALF || Math.abs(A.rect.z1) > LUNA_TERRAIN_HALF) {
        warns.push({ kind: 'out-of-terrain', a: A.id, detail: `越出细地形 ±${LUNA_TERRAIN_HALF}（x[${A.rect.x0.toFixed(0)},${A.rect.x1.toFixed(0)}] z[${A.rect.z0.toFixed(0)},${A.rect.z1.toFixed(0)}]）` })
      }
      // 核心净距圈（场坪 + 环道）：圈内只允许内建区自身，基地资产一律不得入内
      const d = rectDistToPoint(A.rect, LUNA_HUB.center[0], LUNA_HUB.center[1])
      if (d < LUNA_HUB.clearR - 0.01) {
        warns.push({ kind: 'hub-clearance', a: A.id, detail: `侵入核心净距圈：距场坪中心 ${d.toFixed(1)} < ${LUNA_HUB.clearR}` })
      }
    }
    // 压住 SDF 可挖试验块
    if (A.zone !== 'env' && rectOverlap(A.rect, dig)) {
      warns.push({ kind: 'dig-blocked', a: A.id, detail: '占位矩形压住 SDF 作业区（x[-16,16] z[30,62]）' })
    }
    // 压住内建区（玩家可建区 x±28, z -28..16）
    if (A.zone !== 'env' && A.zone !== 'dig' && A.rect.x0 < 28 && A.rect.x1 > -28 && A.rect.z0 < 16 && A.rect.z1 > -28) {
      warns.push({ kind: 'corridor-blocked', a: A.id, detail: `压住内建区（玩家可建 56×44m）` })
    }
    // 两两重叠
    for (let j = i + 1; j < placed.length; j++) {
      const B = placed[j]
      if (A.zone === 'env' || B.zone === 'env') continue
      if (rectOverlap(A.rect, B.rect)) {
        warns.push({ kind: 'overlap', a: A.id, b: B.id, detail: `占位矩形相交` })
      }
    }
  }
  return warns
}

/* ============ 散件 / 展品 / 采矿 / 前哨 / 管廊 ============ */

/** 展品落点（LunaGalleryExhibits 的 position / padRadius 真相源） */
export const LUNA_EXHIBIT_SPOTS: Record<string, { at: [number, number]; padRadius: number }> = {
  'exhibit-nav-beacon': { at: [30, 78], padRadius: 2.3 },
  'exhibit-docking-collar': { at: [-29.5, 95], padRadius: 3.3 },
  'exhibit-engine-nozzle': { at: [50, -13.5], padRadius: 3.7 },
  'exhibit-he3-cryo-tank': { at: [50, -23], padRadius: 3.1 },
  'exhibit-habitat-module': { at: [27, -78], padRadius: 6.0 },
}

/** 自动采矿区（LunaMiningDistrict 的坐标真相源；全部收在采矿区 x46..104 z54..104） */
export const LUNA_MINING = {
  /** 装矿点（矿区北端） */
  bay: [64, 92] as [number, number],
  /** 储运站（矿区南端，卸矿点） */
  storage: [64, 64] as [number, number],
  /** 运矿公路中继点（x=64 直道中点） */
  mid: [64, 78] as [number, number],
  /** 运矿公路：沿 x=64 直线（bay → mid → storage） */
  roadX: 64,
  rigs: [
    { kind: 'excavator', pos: [54, 80] as [number, number], rotY: 0.3, s: 1.6 },
    { kind: 'excavator', pos: [76, 82] as [number, number], rotY: -0.5, s: 1.5 },
    { kind: 'excavator', pos: [96, 82] as [number, number], rotY: 0.9, s: 1.7 },
    { kind: 'drill', pos: [90, 97] as [number, number], rotY: 0.2, s: 1.5 },
  ] as { kind: 'excavator' | 'drill'; pos: [number, number]; rotY: number; s: number }[],
  processors: [
    { kind: 'storage', pos: [64, 64] as [number, number], rotY: -0.2, s: 1.5 },
    { kind: 'printer', pos: [86, 63] as [number, number], rotY: 0.1, s: 1.5 },
  ] as { kind: 'storage' | 'printer'; pos: [number, number]; rotY: number; s: number }[],
  /** 运矿车环路（装矿点 → 中继 → 储运站 → 中继 → 回装矿点；§BY 补回末段，闭合无瞬移） */
  carrierPath: [[64, 92], [64, 78], [64, 64], [64, 78], [64, 92]] as [number, number][],
}

/** 外围前哨（原先的三簇模块聚落）：放到细地形外的「外围警戒带」，y 用 playerGroundLuna 贴地 */
export const LUNA_OUTPOSTS: { id: string; at: [number, number]; rotY: number; scale: number }[] = [
  { id: 'outpost-nw', at: [-134, -66], rotY: 0.12, scale: 1.7 },
  { id: 'outpost-ne', at: [132, -134], rotY: -0.55, scale: 1.6 },
  { id: 'outpost-se', at: [136, 76], rotY: 0.85, scale: 1.5 },
]

/** 四向干管（沿十字轴：N 居住 / E 工业 / SE 整备 / W 测控 → 全部止于内建区外缘） */
export const LUNA_PIPES: { id: string; from: [number, number]; to: [number, number]; radius: number }[] = [
  { id: 'P1-N', from: [0, -69.4], to: [0, -29.5], radius: 0.2 },
  { id: 'P2-E', from: [48, -6], to: [29.5, -6], radius: 0.22 },
  { id: 'P3-SE', from: [27, 68], to: [27, 17], radius: 0.2 },
  { id: 'P4-W', from: [-47, -6], to: [-29.5, -6], radius: 0.18 },
]

/**
 * 管道支撑墩：沿每根管按 ≈7m 等分取点；落在 berm / 环道环带
 * [bermR+0.5, clearR+1] 内的点跳过；若整根管都在环带内，则取「最靠近核心」的一点补墩。
 */
export function lunaPipePiers(): [number, number][] {
  const out: [number, number][] = []
  const bandLo = LUNA_HUB.bermR + 0.5
  const bandHi = LUNA_HUB.clearR + 1
  for (const p of LUNA_PIPES) {
    const dx = p.to[0] - p.from[0]
    const dz = p.to[1] - p.from[1]
    const len = Math.hypot(dx, dz)
    const n = Math.max(1, Math.floor(len / 7))
    let added = 0
    for (let i = 1; i <= n; i++) {
      const t = i / (n + 1)
      const x = p.from[0] + dx * t
      const z = p.from[1] + dz * t
      const d = distToHub(x, z)
      if (d > bandLo && d < bandHi) continue
      out.push([Math.round(x * 100) / 100, Math.round(z * 100) / 100])
      added++
    }
    if (!added) {
      let best: [number, number] | null = null
      let bestD = Infinity
      for (let k = 1; k <= 18; k++) {
        const t = k / 20
        const x = p.from[0] + dx * t
        const z = p.from[1] + dz * t
        const d = distToHub(x, z)
        if (d < bestD) {
          bestD = d
          best = [Math.round(x * 100) / 100, Math.round(z * 100) / 100]
        }
      }
      if (best) out.push(best)
    }
  }
  return out
}

/* ============ 其它地标坐标（载具/走廊/灯柱，统一出口） ============ */

/**
 * 散件坐标（载具 / 展品 / 连廊 / 灯柱）。
 * 全部落在功能区之内且避开大件；e2e 探针 / 组件渲染都从这里读，不再写死数字。
 */
export const LUNA_LANDMARKS = {
  /** 登月火箭（LunarRocket 组件；与 e2e-m2 B4 对应） */
  rocket: [8, 9.5] as [number, number],
  /** 登舰点 */
  rocketBoard: [8, 11.4] as [number, number],
  /** 玩家出生点 */
  spawn: [4.5, 17.8] as [number, number],
  /** 地勤整备区（apron）· 西列：六足货运底盘 → 重型运输车 */
  hexapod: [-24, 79] as [number, number],
  rover: [-6, 79] as [number, number],
  /** 地勤整备区 · 中列：G9 机甲 / 维修臂 / G10 救援机 */
  g9MechWalker: [6, 80.5] as [number, number],
  g9RobotArm: [12.5, 85.5] as [number, number],
  g10RescueCraft: [16, 76.5] as [number, number],
  /** 地勤整备区 · 东列：太空电梯轿厢 */
  elevatorPod: [28, 90] as [number, number],
  /** 发动机管道组件（工业区西南空场，储罐与冶炼塔之间） */
  enginePipes: [74, -32] as [number, number],
  /** 地勤工人 / 宇航员（火箭旁，保持原位） */
  crewWorker: [10.2, 13.0] as [number, number],
  crewAstronaut: [6.4, 11] as [number, number],
  /** 生活区连廊：高塔↔iss-a（西）/ 基站↔mir（中短廊）/ gateway↔mir（东长廊） */
  corridors: [
    { from: [-21, -76.4] as [number, number], to: [-21, -68.6] as [number, number] },
    { from: [9, -70.4] as [number, number], to: [12, -68.6] as [number, number] },
    { from: [18, -88.4] as [number, number], to: [18, -68.6] as [number, number] },
  ],
  /** 环道外侧灯柱（r≈50；避开四条干管轴线与作业坑扇面；前 4 盏挂真实点光） */
  lightPoles: [
    [50, -6], [-50, -33], [35.4, -41.4], [-35.4, -41.4],
    [12.9, -53.8], [-12.9, -53.8], [35.4, 29.4], [-35.4, 29.4],
  ] as [number, number][],
  /** 场坪脚线警示光环：圆心 = 场坪中心（LUNA_HUB.center），r=35.5 紧贴 berm 外缘 */
  glowRingCenter: [0, -6] as [number, number],
  glowRingRadius: 35.5,
} as const

/**
 * 散件占位盒（校验用）：地标 / 展品 / 采矿碰撞圆，统一折算为矩形 half。
 * 火箭在核心净距圈内的内建区里，属设计位置（validateLandmarks 单独跳过净距判定）。
 */
export function lunaLooseBoxes(): { id: string; at: [number, number]; half: number }[] {
  const boxes: { id: string; at: [number, number]; half: number }[] = [
    { id: 'landmark-rocket', at: LUNA_LANDMARKS.rocket, half: 7 },
    { id: 'landmark-hexapod', at: LUNA_LANDMARKS.hexapod, half: 6 },
    { id: 'landmark-rover', at: LUNA_LANDMARKS.rover, half: 5 },
    { id: 'landmark-elevator-pod', at: LUNA_LANDMARKS.elevatorPod, half: 4 },
    { id: 'g9-mech-walker', at: LUNA_LANDMARKS.g9MechWalker, half: 2.5 },
    { id: 'g9-robot-arm', at: LUNA_LANDMARKS.g9RobotArm, half: 2 },
    { id: 'g10-rescue-craft', at: LUNA_LANDMARKS.g10RescueCraft, half: 5 },
    { id: 'landmark-engine-pipes', at: LUNA_LANDMARKS.enginePipes, half: 2.5 },
  ]
  for (const [id, spot] of Object.entries(LUNA_EXHIBIT_SPOTS)) {
    boxes.push({ id, at: spot.at, half: spot.padRadius })
  }
  for (let i = 0; i < LUNA_MINING.rigs.length; i++) boxes.push({ id: `mining-rig-${i}`, at: LUNA_MINING.rigs[i].pos, half: 6 })
  for (let i = 0; i < LUNA_MINING.processors.length; i++) {
    const p = LUNA_MINING.processors[i]
    boxes.push({ id: `mining-proc-${i}`, at: p.pos, half: p.kind === 'storage' ? 8 : 6 })
  }
  return boxes
}

/**
 * 散件（火箭 / 载具 / 展品 / 采矿机）与基地资产的冲突检查。
 */
export function validateLandmarks(placed: PlacedAsset[]): LayoutWarning[] {
  const boxes = lunaLooseBoxes()
  const warns: LayoutWarning[] = []
  const dig = DIG_SITE_BOUNDS
  for (const lm of boxes) {
    // 防御：任何缺失/非法的坐标都不该把整个场景抛崩
    if (!lm.at || !Number.isFinite(lm.at[0]) || !Number.isFinite(lm.at[1])) continue
    const r = { x0: lm.at[0] - lm.half, x1: lm.at[0] + lm.half, z0: lm.at[1] - lm.half, z1: lm.at[1] + lm.half }
    for (const a of placed) {
      if (a.zone === 'env') continue
      if (rectOverlap(r, a.rect)) {
        warns.push({ kind: 'overlap', a: lm.id, b: a.id, detail: '散件与基地资产占位相交' })
      }
    }
    for (const other of boxes) {
      if (other.id <= lm.id) continue
      if (!other.at) continue
      const r2 = { x0: other.at[0] - other.half, x1: other.at[0] + other.half, z0: other.at[1] - other.half, z1: other.at[1] + other.half }
      if (rectOverlap(r, r2)) warns.push({ kind: 'overlap', a: lm.id, b: other.id, detail: '散件之间占位相交' })
    }
    if (lm.id !== 'landmark-rocket') {
      if (rectOverlap(r, dig)) warns.push({ kind: 'dig-blocked', a: lm.id, detail: '散件压住 SDF 作业区' })
      const d = rectDistToPoint(r, LUNA_HUB.center[0], LUNA_HUB.center[1])
      if (d < LUNA_HUB.clearR - 0.01) warns.push({ kind: 'hub-clearance', a: lm.id, detail: `散件侵入核心净距圈：距场坪中心 ${d.toFixed(1)}` })
    }
  }
  return warns
}

/** DEV：把布局结果挂到 window，供 e2e 探针与人工核对 */
export function publishLayoutDebug(): void {
  if (!import.meta.env.DEV) return
  const placed = layoutLunaBase()
  const warnings = [...validateLayout(placed), ...validateLandmarks(placed)]
  const w = window as unknown as {
    __lunaLayout?: {
      placed: PlacedAsset[]
      warnings: LayoutWarning[]
      zones: LunaZone[]
      landmarks: typeof LUNA_LANDMARKS
      hub: LunaHub
      pipes: typeof LUNA_PIPES
      piers: [number, number][]
      ringPath: [number, number][]
    }
  }
  w.__lunaLayout = { placed, warnings, zones: LUNA_ZONES, landmarks: LUNA_LANDMARKS, hub: LUNA_HUB, pipes: LUNA_PIPES, piers: lunaPipePiers(), ringPath: lunaRingCenterline() }
  if (warnings.length) {
    console.warn(`[luna-layout] ${warnings.length} 条布局告警`, warnings)
  }
}