/**
 * 空间站内部布局 v2（领航员号 · 电影还原「环形中庭」构型）
 * ----------------------------------------------------------------
 * 纯函数 + 常量，无 DOM / React / three 依赖（AGENTS 红线）。
 * 渲染（StationInterior）、玩家碰撞（FirstPersonController）与 e2e 断言
 * 共用同一份坐标 —— 单一事实源，改布局只动这里。
 *
 * 几何真值 = SM_StationInterior.glb（Blender 环形中庭管线，1 Blender 米 ×0.3 = 1 世界单位）：
 *   环心世界坐标 CX=-7.38；内筒壁 r=3.6（回廊玻璃）、外筒壁 r=7.5（白甲板列+舷窗带）、
 *   到站厅沿 +X 外接（x≈0.48…4.65，侧墙 ±2.01）、外筒 0° 方向门洞接连接走道。
 * 行走域 v2（沿玩家动线）：
 *   到站厅 HALL（电梯门/舷窗）→ 气闸 LINK（连廊，气闸门横断）→ 环形回廊 ANNULUS
 *   （内外筒之间的环形走廊：立柱×12 + 设备龛×6 + 舷窗带看太空）。
 *   内筒「中庭」玻璃不可进入（电影口径：中庭是隔着回廊玻璃看的），中央全息台在域外自然不穿模。
 * 碰撞口径：域外即墙（stationAllows 分轴滑墙）；域内实体道具（立柱/设备龛）由
 *   stationPropBlockedAt 给出圆形碰撞（FirstPersonController 叠加 PLAYER_BODY 余量后判定）。
 */

/** 气闸门在 doors 表中的 id（FirstPersonController INTERACTIONS / InteractionDoor 共用） */
export const STATION_AIRLOCK_ID = 'station-airlock'

/** 环心世界坐标（GLB 原点 ×0.3 后平移到 -7.38，与 StationModel 的 STATION_GLB_POS 对齐） */
export const STATION_RING = { cx: -7.38, cz: 0 } as const
/* 玩家身体半径口径 = FirstPersonController.PLAYER_BODY（0.45）。
 * 域判定的是玩家「中心点」，所有贴面边界都已烤入身体余量：
 *   环廊 rIn = 回廊玻璃 3.6 + 0.45；rOut = 外筒壁内面 7.43 − 0.45；
 *   厅/连廊各面同理内缩 —— 相机（近裁剪面 0.1）不再切进墙体。 */
export const STATION_ANNULUS = { rIn: 4.05, rOut: 6.98 } as const

/** 到站厅（电梯到站）：可行走矩形。
 *  §245 东界从 4.0 收到 **3.04**：x≈3.50 是电梯井隔墙（全宽 ±1.7 实心），
 *  旧值让玩家能走到 4.0 —— 实际是穿进电梯井里（镜头整屏糊墙）。3.04 = 3.50 − 身体半径 0.45。 */
export const STATION_HALL = { x0: 0.69, x1: 3.04, z0: -1.56, z1: 1.56 } as const
/** 身体半径（= FirstPersonController.PLAYER_BODY） */
export const STATION_BODY = 0.45
/** §245 到站厅侧墙是「蜂腰」形：x 1.25~2.75 处墙收到 ±1.18~1.39，x 3.0 之后才张到 ±1.86。
 *  STATION_HALL 的 ±1.56 是按 ±2.01 直墙推出来的，于是玩家能走进墙里近 0.4（≈1.3 m）。
 *  这里给出真实墙线（与 StationOutfitting 的贴墙槽位同源），域判定按「墙线 − 身体半径」收。 */
export const HALL_WALL_CP: [number, number][] = [
  [0.5, 1.92], [0.75, 1.86], [1.0, 1.7], [1.25, 1.211], [1.5, 1.258], [1.75, 1.29],
  [2.0, 1.362], [2.25, 1.386], [2.5, 1.258], [2.75, 1.18], [3.0, 1.9], [3.375, 1.863],
  [3.625, 1.87], [4.25, 1.854], [4.375, 1.92],
]
export function hallWallZ(x: number): number {
  if (x <= HALL_WALL_CP[0][0]) return HALL_WALL_CP[0][1]
  for (let i = 1; i < HALL_WALL_CP.length; i++) {
    if (x <= HALL_WALL_CP[i][0]) {
      const [x0, z0] = HALL_WALL_CP[i - 1]
      const [x1, z1] = HALL_WALL_CP[i]
      return z0 + (z1 - z0) * ((x - x0) / (x1 - x0))
    }
  }
  return HALL_WALL_CP[HALL_WALL_CP.length - 1][1]
}
/** 到站厅在该 x 处的可行走半宽（墙线 − 身体半径，且不超过直墙口径） */
export function hallWalkHalfZ(x: number): number {
  return Math.min(STATION_HALL.z1, hallWallZ(x) - STATION_BODY)
}
/** 连接走道（外筒 0° 门洞 → 气闸 → 环廊起点）：x 贯穿外筒墙带（0.05…0.19）堵缝 */
export const STATION_LINK = { x0: -0.55, x1: 1.1, z0: -0.27, z1: 0.27 } as const
/** 气闸门横断面：门位与碰撞带半厚（门叶厚约 0.1，碰撞带略放宽） */
export const STATION_AIRLOCK = { x: 0.62, halfDepth: 0.42, range: 1.3 } as const
/** 连接走道物理半宽（GLB 连接走道侧墙 Blender ±3.1 ×0.3）：气闸带封隧道全宽 */
export const STATION_LINK_TUNNEL_HALF_Z = 0.93

/** 立柱 ×12（Blender 30°k，r=18.5×0.3）：工字柱圆形碰撞（柱半宽 0.3 + 身体 0.45） */
export const STATION_COLUMN_R = 5.55
export const STATION_COLUMN_HALF = 0.75
export const STATION_COLUMNS: { x: number; z: number }[] = Array.from({ length: 12 }, (_, k) => {
  const a = (Math.PI * 2 * k) / 12
  return { x: STATION_RING.cx + STATION_COLUMN_R * Math.cos(a), z: STATION_RING.cz + STATION_COLUMN_R * Math.sin(a) }
})

/** §245 为气闸出口让位的立柱索引（0°）：站体渲染用着色器裁掉柱身，碰撞与贴壁灯同步跳过 */
export const STATION_COLUMN_SKIP = 0

/** §245 到站厅家具（座椅/储物柜）的矩形碰撞：贴 ±Z 墙，必须在行走域内也要挡人，
 *  否则玩家会从椅背穿过去。数值与 `StationInterior.HallDressing` 的几何一一对应。 */
export const STATION_HALL_FURNITURE: { x0: number; x1: number; z0: number; z1: number }[] = [
  { x0: 2.46, x1: 2.80, z0: 1.70, z1: 1.92 }, // +Z 侧单人候乘座椅（§CL 贴实墙 1.92，原 1.00~1.20 悬在厅中）
  { x0: 3.14, x1: 3.46, z0: -1.80, z1: -1.64 }, // -Z 侧储物柜（电梯墙角）
]

/** 设备龛 ×6（Blender 60°k+30°，r=24.1×0.3）：外筒内壁凹龛（半宽 0.5 + 身体 0.45） */
export const STATION_ALCOVE_R = 7.2
export const STATION_ALCOVE_HALF = 0.95
export const STATION_ALCOVES: { x: number; z: number }[] = Array.from({ length: 6 }, (_, k) => {
  const a = (Math.PI * 2 * k) / 6 + Math.PI / 6
  return { x: STATION_RING.cx + STATION_ALCOVE_R * Math.cos(a), z: STATION_RING.cz + STATION_ALCOVE_R * Math.sin(a) }
})

/** 控制舱全息台在舱体局部坐标系的径向位置（渲染 StationCabins / 碰撞表 / FPS 交互点三处同源） */
export const STATION_HOLO_TABLE_U = 8.15

/** 中央全息台世界半径（GLB 基座 lathe r4.2×0.3，含数据柱）——在域外，仅供 FX/导视参考 */
export const STATION_HOLO_TABLE_R = 1.45

/* ------------------------------------------------------------------ */
/* P1-1 控制舱 / 泊位舱（WP-6 · G1）                                    */
/* ------------------------------------------------------------------ */
/**
 * 两舱自环廊外筒壁向外凸出，自成封闭小室（地板/侧墙/远端墙/顶板由 StationCabins
 * 几何件提供，与行走域同源于本文件）。局部坐标系：
 *   u = 沿舱门径向向外（从环心量起的世界半径），v = 切向（弧向）。
 * 连通路径：环廊行走带（r 4.05…6.98）→ 舱门窄条（|v| ≤ doorHalfV）→ 舱室（|v| ≤ roomHalfV）。
 */
export interface CabinDef {
  id: 'control' | 'berth'
  angleDeg: number
  /** 舱门内缘半径（环廊一侧） */
  r0: number
  /** 舱门外缘 = 舱室口 */
  rDoor1: number
  /** 远端墙半径 */
  r1: number
  /** 舱门窄条切向半宽 */
  doorHalfV: number
  /** 舱室切向半宽 */
  roomHalfV: number
}

/** 控制舱：120° 方位（避开 90° EMU 龛 / 150° 道具 / 立柱 120° 在 r5.55，舱门在 r6.3 外） */
export const CONTROL_CABIN: CabinDef = {
  id: 'control',
  angleDeg: 120,
  r0: 6.3,
  rDoor1: 7.3,
  r1: 9.2,
  doorHalfV: 0.5,
  roomHalfV: 1.45,
}

/** 泊位舱：240° 方位（避开 210° 货箱 / 270° EMU 龛 / 325° 锻炼角） */
export const BERTH_CABIN: CabinDef = {
  id: 'berth',
  angleDeg: 240,
  r0: 6.3,
  rDoor1: 7.3,
  r1: 8.9,
  doorHalfV: 0.5,
  roomHalfV: 1.25,
}

export const STATION_CABINS: readonly CabinDef[] = [CONTROL_CABIN, BERTH_CABIN]

/** 世界坐标 → 舱体局部 (u, v)；不在舱体扇面内时 u/v 仍可算（供碰撞圈换算） */
export function cabinFrame(def: CabinDef, x: number, z: number): { u: number; v: number } {
  const a = (def.angleDeg * Math.PI) / 180
  const dx = x - STATION_RING.cx
  const dz = z - STATION_RING.cz
  return { u: dx * Math.cos(a) + dz * Math.sin(a), v: -dx * Math.sin(a) + dz * Math.cos(a) }
}

/** 舱体局部 (u, v) → 世界坐标 */
export function cabinToWorld(def: CabinDef, u: number, v: number): { x: number; z: number } {
  const a = (def.angleDeg * Math.PI) / 180
  const dx = u * Math.cos(a) - v * Math.sin(a)
  const dz = u * Math.sin(a) + v * Math.cos(a)
  return { x: STATION_RING.cx + dx, z: STATION_RING.cz + dz }
}

/** 某世界点落在哪个舱的可行走域内（门窄条 ∪ 舱室），否则返回 null */
export function stationCabinAt(x: number, z: number): CabinDef | null {
  for (const def of STATION_CABINS) {
    const { u, v } = cabinFrame(def, x, z)
    const inDoor = u >= def.r0 && u <= def.rDoor1 && Math.abs(v) <= def.doorHalfV
    const inRoom = u > def.rDoor1 && u <= def.r1 && Math.abs(v) <= def.roomHalfV
    if (inDoor || inRoom) return def
  }
  return null
}

/** 舱内实体道具（控制台 / 全息台座 / 铺位 / 货箱）圆形碰撞 */
export interface CabinProp {
  id: string
  cabin: CabinDef
  u: number
  v: number
  r: number
}

export const STATION_CABIN_PROPS: readonly CabinProp[] = [
  // 控制舱：远端墙控制台 ×4 + 中央可达全息台座
  { id: 'station-control-console-0', cabin: CONTROL_CABIN, u: 8.78, v: -1.05, r: 0.42 },
  { id: 'station-control-console-1', cabin: CONTROL_CABIN, u: 8.78, v: -0.35, r: 0.42 },
  { id: 'station-control-console-2', cabin: CONTROL_CABIN, u: 8.78, v: 0.35, r: 0.42 },
  { id: 'station-control-console-3', cabin: CONTROL_CABIN, u: 8.78, v: 1.05, r: 0.42 },
  { id: 'station-control-holo', cabin: CONTROL_CABIN, u: STATION_HOLO_TABLE_U, v: 0, r: 0.34 },
  // 泊位舱：侧墙铺位 ×2 + 货箱 ×2
  { id: 'station-berth-bunk-0', cabin: BERTH_CABIN, u: 7.7, v: 0.82, r: 0.38 },
  { id: 'station-berth-bunk-1', cabin: BERTH_CABIN, u: 8.4, v: 0.82, r: 0.38 },
  { id: 'station-berth-crate-0', cabin: BERTH_CABIN, u: 7.8, v: -0.78, r: 0.34 },
  { id: 'station-berth-crate-1', cabin: BERTH_CABIN, u: 8.45, v: -0.78, r: 0.34 },
]

/**
 * 控制舱全息台世界坐标：由舱体局部 (u=STATION_HOLO_TABLE_U, v=0) 换算。
 * FirstPersonController 的 `station-holotable` 交互点必须用这个值 —— 旧坐标
 * [-16.3, 0.26, 0] 是控制舱搬到 120° 舱室之前的遗留值，落在可行走域外。
 */
export const STATION_HOLO_TABLE_WORLD = cabinToWorld(CONTROL_CABIN, STATION_HOLO_TABLE_U, 0)

/**
 * 站内方位指引锚点（StationBearingHUD 与 FirstPersonController 交互点同源）。
 * 气闸门在连廊中段 x=0.62（z=0）；月球穿梭机舱门在环廊西端 x=-14.72；
 * 全息台用控制舱换算出的世界坐标。range 与 INTERACTIONS 一致。
 */
export const STATION_NAV = {
  holotable: { x: STATION_HOLO_TABLE_WORLD.x, z: STATION_HOLO_TABLE_WORLD.z, range: 2.0, label: '轨道管理台 · 全息台' },
  lunaDoor: { x: -14.72, z: 0, range: 1.15, label: '月球穿梭机 · 舱门' },
  airlock: { x: STATION_AIRLOCK.x, z: 0, range: STATION_AIRLOCK.range, label: '气闸门 · 登站通道' },
} as const

/** 舱室中心（e2e 走位 / 探针取证用） */
export function cabinCenter(def: CabinDef): { x: number; z: number } {
  return cabinToWorld(def, (def.rDoor1 + def.r1) / 2, 0)
}

/**
 * 站内可行走域判定：到站厅 ∪ 连接走道 ∪ 环形回廊 ∪ 控制舱 ∪ 泊位舱，
 * 减去实体道具（立柱/设备龛/舱内道具）。
 * 气闸门未开启时，其横断带（连廊内 |x - 门x| < halfDepth）视为墙 —— 门开后失效。
 */
export function stationAllows(x: number, z: number, airlockOpen: boolean): boolean {
  // §245 厅墙是蜂腰形：半宽随 x 变化（直墙段仍以 STATION_HALL.z1 封顶）
  const inHall =
    x >= STATION_HALL.x0 && x <= STATION_HALL.x1 && Math.abs(z) <= hallWalkHalfZ(x)
  const inLink =
    x >= STATION_LINK.x0 && x <= STATION_LINK.x1 && z >= STATION_LINK.z0 && z <= STATION_LINK.z1
  const dx = x - STATION_RING.cx
  const dz = z - STATION_RING.cz
  const distSq = dx * dx + dz * dz
  const rIn = STATION_ANNULUS.rIn
  const rOut = STATION_ANNULUS.rOut
  const inAnnulus = distSq >= rIn * rIn && distSq <= rOut * rOut
  const inCabin = stationCabinAt(x, z) !== null
  if (!inHall && !inLink && !inAnnulus && !inCabin) return false
  // 气闸碰撞带：门叶横断整条连接走道（隧道宽 ±0.93），不只护窄口 ——
  // 否则玩家可从隧道宽处绕过关闭的门（W2 实测穿门）。
  const doorBlocks =
    !airlockOpen &&
    Math.abs(x - STATION_AIRLOCK.x) < STATION_AIRLOCK.halfDepth &&
    Math.abs(z) <= STATION_LINK_TUNNEL_HALF_Z
  if (doorBlocks) return false
  // 实体道具：立柱 / 设备龛（分轴滑墙的圆碰撞，不与域判定合并成「黑洞」）
  return !stationPropBlockedAt(x, z)
}

/** 域内实体道具（立柱/设备龛/舱内控制台·铺位·货箱）碰撞：命中返回 true（FirstPersonController 已带 PLAYER_BODY 余量） */
export function stationPropBlockedAt(x: number, z: number): boolean {
  for (let i = 0; i < STATION_COLUMNS.length; i++) {
    // §245 0° 立柱为气闸出口让位（渲染端已裁掉柱身），碰撞必须同步跳过，
    // 否则门口会出现一根「看不见的柱子」，把进站动线堵成 0.68 宽的两条缝。
    if (i === STATION_COLUMN_SKIP) continue
    const c = STATION_COLUMNS[i]
    const dx = x - c.x
    const dz = z - c.z
    if (dx * dx + dz * dz < STATION_COLUMN_HALF * STATION_COLUMN_HALF) return true
  }
  for (const a of STATION_ALCOVES) {
    const dx = x - a.x
    const dz = z - a.z
    if (dx * dx + dz * dz < STATION_ALCOVE_HALF * STATION_ALCOVE_HALF) return true
  }
  for (const p of STATION_CABIN_PROPS) {
    const w = cabinToWorld(p.cabin, p.u, p.v)
    const dx = x - w.x
    const dz = z - w.z
    if (dx * dx + dz * dz < p.r * p.r) return true
  }
  for (const b of STATION_HALL_FURNITURE) {
    if (x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1) return true
  }
  return false
}
