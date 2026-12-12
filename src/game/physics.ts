/**
 * G3 · P1 —— 有向包围盒（OBB）碰撞与滑墙解算
 * ----------------------------------------------------------------
 * 抽象自外部参考 `外部参考/建模参考/sims-house-builder/components/room-organizer/lib/geometry.ts`
 * 的 SAT 思路（该仓库 MIT，版权见 CREDITS.md §5「建模/渲染参考代码」）。
 * 原始实现只做家具布局的 XZ 平面 OBB 重叠检测；本模块在其基础上：
 *   1. 用旋转角 rot（绕 Y 轴）参数化 OBB，统一「轴对齐矩形 ⟺ rot=0」；
 *   2. 新增 圆 vs OBB（把玩家当作小圆，解决细长远景模型旋转后的框不匹配）；
 *   3. 新增 slideAgainstSolids：分轴试探 + 沿墙滑动解算，供第一人称「贴墙滑步」复用。
 *
 * 本文件是纯函数模块（无 THREE / DOM 依赖），符合 src/game/* 的 AGENTS 红线，
 * 月面 / 地球 / 空间站三套第一人称控制器与建造校验共用。
 */

/** 有向包围盒（XZ 平面；rot 为绕 Y 轴的弧度，rot=0 即轴对齐矩形） */
export interface OBB {
  /** 中心世界坐标 */
  cx: number
  cz: number
  /** 半宽（沿局部 X 轴，即 rot 后的 width/2） */
  hw: number
  /** 半深（沿局部 Z 轴，即 rot 后的 depth/2） */
  hd: number
  /** 绕 Y 轴旋转弧度 */
  rot: number
}

/** 由中心 / 半尺寸 / 旋转构造 OBB（rot 缺省为轴对齐） */
export function makeOBB(cx: number, cz: number, hw: number, hd: number, rot = 0): OBB {
  return { cx, cz, hw, hd, rot }
}

/** 矩形足迹的便捷构造（width/depth 为全尺寸，rot 为旋转） */
export function rectOBB(cx: number, cz: number, width: number, depth: number, rot = 0): OBB {
  return { cx, cz, hw: width / 2, hd: depth / 2, rot }
}

/** 取 OBB 的两条局部轴（单位向量），与 three 的 rotY 约定一致：(cosθ,−sinθ) / (sinθ,cosθ) */
function axes(b: OBB): { ax: number; az: number; bx: number; bz: number } {
  const c = Math.cos(b.rot)
  const s = Math.sin(b.rot)
  return { ax: c, az: -s, bx: s, bz: c }
}

/**
 * 两 OBB 在 XZ 平面是否重叠（分离轴定理 SAT）。
 * 取四个面法线方向投影，任一轴上投影距离 ≥ 两盒在该轴半投影之和即分离。
 */
export function obbOverlap(a: OBB, b: OBB): boolean {
  const A = axes(a)
  const B = axes(b)
  const axesList: ReadonlyArray<readonly [number, number]> = [
    [A.ax, A.az],
    [A.bx, A.bz],
    [B.ax, B.az],
    [B.bx, B.bz],
  ]
  const dx = b.cx - a.cx
  const dz = b.cz - a.cz
  for (const [x, z] of axesList) {
    const projected = Math.abs(dx * x + dz * z)
    const extentA = a.hw * Math.abs(A.ax * x + A.az * z) + a.hd * Math.abs(A.bx * x + A.bz * z)
    const extentB = b.hw * Math.abs(B.ax * x + B.az * z) + b.hd * Math.abs(B.bx * x + B.bz * z)
    if (projected >= extentA + extentB) return false
  }
  return true
}

/**
 * 圆（玩家足迹，半径 cr）是否侵入 OBB。
 * 把圆心变换到 OBB 局部坐标，钳制到半尺寸内取最近点，比较到圆心距离。
 */
export function circleHitsOBB(px: number, pz: number, cr: number, b: OBB): boolean {
  const c = Math.cos(b.rot)
  const s = Math.sin(b.rot)
  // 世界 → 局部（逆旋转）
  const dx = px - b.cx
  const dz = pz - b.cz
  const lx = dx * c + dz * s
  const lz = -dx * s + dz * c
  const qx = Math.max(-b.hw, Math.min(b.hw, lx))
  const qz = Math.max(-b.hd, Math.min(b.hd, lz))
  const ddx = lx - qx
  const ddz = lz - qz
  return ddx * ddx + ddz * ddz < cr * cr
}

/** 点是否落在 OBB 内（radius=0 即纯点测试；>0 放宽成小圆） */
export function obbContainsPoint(b: OBB, px: number, pz: number, radius = 0): boolean {
  return circleHitsOBB(px, pz, radius, b)
}

export interface SlideResult {
  x: number
  z: number
  /** 该轴位移被墙挡下（用于脚步音 / 贴墙提示） */
  hitX: boolean
  hitZ: boolean
}

/**
 * 第一人称滑墙解算：给定玩家当前位置、本帧位移 (dx,dz) 与一组实体墙 OBB，
 * 分轴试探——先 X 后 Z，任一轴会让玩家圆侵入任意墙则撤销该轴，
 * 于是贴着斜墙 / 曲墙也能沿切线继续前进（标准「滑墙」手感）。
 *
 * 同时接受一组「必须留在内部」的圆（keepInsideCircles）：用于空间站控制室等
 * 圆形房间——超出圆则撤销该轴，玩家沿圆弧切线滑动。
 */
export function slideAgainstSolids(
  x: number,
  z: number,
  dx: number,
  dz: number,
  solids: ReadonlyArray<OBB>,
  playerRadius = 0,
  keepInsideCircles: ReadonlyArray<{ cx: number; cz: number; r: number }> = [],
): SlideResult {
  let nx = x
  let nz = z
  let hitX = false
  let hitZ = false

  const blockedBySolids = (tx: number, tz: number): boolean =>
    solids.some((b) => circleHitsOBB(tx, tz, playerRadius, b))
  const outsideKeep = (tx: number, tz: number): boolean =>
    keepInsideCircles.length > 0 &&
    !keepInsideCircles.some((c) => {
      const ddx = tx - c.cx
      const ddz = tz - c.cz
      return ddx * ddx + ddz * ddz <= c.r * c.r
    })

  if (!blockedBySolids(nx + dx, nz) && !outsideKeep(nx + dx, nz)) nx += dx
  else hitX = true
  if (!blockedBySolids(nx, nz + dz) && !outsideKeep(nx, nz + dz)) nz += dz
  else hitZ = true

  return { x: nx, z: nz, hitX, hitZ }
}

/**
 * 派生一组「内壁」OBB：把一个可行走矩形区域的四条边界，各生成一条贴着
 * 内侧、朝外的薄墙 OBB。gapZ 可选，用于在指定 z 区间留出门洞 / 通道
 * （如对接舱↔走廊的连通口），避免把通道也封死。
 */
export function rectWalls(
  x0: number,
  x1: number,
  z0: number,
  z1: number,
  thickness = 0.08,
): OBB[] {
  const w = x1 - x0
  const d = z1 - z0
  return [
    rectOBB((x0 + x1) / 2, z0 - thickness / 2, w + thickness * 2, thickness), // 南墙（在 z0 外侧）
    rectOBB((x0 + x1) / 2, z1 + thickness / 2, w + thickness * 2, thickness), // 北墙（在 z1 外侧）
    rectOBB(x0 - thickness / 2, (z0 + z1) / 2, thickness, d + thickness * 2), // 西墙
    rectOBB(x1 + thickness / 2, (z0 + z1) / 2, thickness, d + thickness * 2), // 东墙
  ]
}
