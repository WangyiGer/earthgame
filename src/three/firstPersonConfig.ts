/**
 * 第一人称控制器 · 配置与碰撞：PlayerArea / InteractionSpec / 出生状态 initialPlayerState / 交互点表 INTERACTIONS / 门位常量 / 月面与港区碰撞 blockedAt
 * 自 FirstPersonController.tsx 拆出（2026-12-18），对外经 FirstPersonController.tsx 统一再导出。
 */

import { useGame } from '../store/useStore'
import { BUILDING_MAP } from '../game/constants'
import { STATION_AIRLOCK, STATION_AIRLOCK_ID, STATION_HOLO_TABLE_WORLD } from '../game/stationLayout'
import { collisionRegistry } from './collisionRegistry'
import { GRID, gridToWorld, baseHeightAt } from './terrainMath'
import { WALK_EYE } from './camera/groundHeight'
import { digBodyBlockedAt } from './digTerrain'
import { DIG_SITE_BOUNDS } from './digSite'
import { LUNA_PLAYER_SPAWN, LUNA_ROCKET_BOARD } from './lunarLaunch'
import { PORT_NAV } from '../game/portNav'
import { PORT_CONSTRUCTION_SITES } from '../game/portConstruction'

export type PlayerArea = 'luna' | 'earth' | 'station' | 'port'

/** 'none'：只开门不出发的互动（H1 站内气闸门）；'holotable'：打开全息台面板；'port-*'：港区互动 */
type InteractionAction = 'luna-station' | 'earth-station' | 'station-earth' | 'station-luna' | 'none' | 'holotable' | 'port-launch' | 'port-exit' | 'port-build'

export interface InteractionSpec {
  id: string
  position: [number, number, number]
  range: number
  closedLabel: string
  openLabel: string
  action: InteractionAction
}

export const ANCHOR_LON = Math.PI * 0.6

export const ANCHOR_LAT = 0.02

export const EYE = WALK_EYE

export /**
 * M3：进入 WALK 时 configurePlayer 的复位初值，同时也是镜头插值的目标。
 * 必须单一来源 —— 若插值终点与 WALK 首帧写入值不一致，600ms 结束会再跳一下。
 * H1 站内出生面向 -X 八角走廊（对接舱 → 气闸门 → 中央控制室）。
 */
function initialPlayerState(area: PlayerArea) {
  if (area === 'luna') return { x: LUNA_PLAYER_SPAWN[0], z: LUNA_PLAYER_SPAWN[2], yaw: -0.3, pitch: 0 }
  if (area === 'earth') return { x: 0, z: 1.75, yaw: 0, pitch: -0.04 }
  // §306 港区出生视角：站在主大道东侧（6,16），朝南偏东看向发射工位 —— 画面前景是
  // 林荫大道与草坪灯，中景是 E-01 气闸楼、穹顶舱与远处 30m 高的火箭/发射塔，进港第一眼
  // 就能看到「火箭 + 塔架 + UEG 港区」的地标构图（旧出生点 (0,2.4) 正对气闸白墙占满全屏）。
  if (area === 'port') return { x: 6, z: 16, yaw: -0.148, pitch: 0.02 }
  // §245 站内出生点后撤到 x=2.4：原来 1.55 距气闸门只有 0.93 单位（≈3 m），
  // 落地即是半屏橙色门板；后撤后整扇门 + 门楣铭牌 + 阀轮进画面，有了「到站」的空间感。
  return { x: 2.4, z: 0.35, yaw: 1.5, pitch: -0.02 }
}

export const EARTH_ELEVATOR_DOOR: [number, number, number] = [0, 0, 0.62]

export const STATION_EARTH_DOOR: [number, number, number] = [3.45, 0, 0]

export const STATION_LUNA_DOOR: [number, number, number] = [-14.72, 0, 0]

export const INTERACTIONS: Record<PlayerArea, InteractionSpec[]> = {
  luna: [{
    id: 'luna-shuttle', position: LUNA_ROCKET_BOARD, range: 2.5,
    closedLabel: '打开登月火箭舱门', openLabel: '登舰 · 乘坐火箭前往空间站', action: 'luna-station',
  }],
  earth: [{
    id: 'earth-elevator', position: EARTH_ELEVATOR_DOOR, range: 0.85,
    closedLabel: '开启太空电梯气闸', openLabel: '进入轿厢 · 前往空间站', action: 'earth-station',
  }],
  /**
   * 港区：1:1 米制，互动点坐标与 `game/portNav.ts` 同口径。
   * 发射工位按 E 直接播 20 s 发射时序；升降梯按 E 回地球轨道视角（§306 港区只有玩家视角）。
   * 三处都不走"先开门、再出发"的 door 前置（岛内没有门动画）。
   */
  port: [
    {
      id: 'port-launch', position: [PORT_NAV.launchPad.x, 0, PORT_NAV.launchPad.z],
      range: PORT_NAV.launchPad.range,
      closedLabel: '发射控制台 · 启动发射时序', openLabel: '发射时序进行中', action: 'port-launch',
    },
    {
      id: 'port-exit', position: [PORT_NAV.elevator.x, 0, PORT_NAV.elevator.z],
      range: PORT_NAV.elevator.range,
      closedLabel: '乘坐升降梯 · 返回轨道', openLabel: '返回轨道', action: 'port-exit',
    },
    /* 北侧巨构基座三件套：走近基座按 E 安装；已安装时提示改为“已就绪” */
    ...PORT_CONSTRUCTION_SITES.map((site): InteractionSpec => ({
      id: `port-build-${site.id}`,
      position: [site.x, 0, site.z],
      range: 7.0,
      closedLabel: `安装 ${site.label}`,
      openLabel: `${site.label} · 已就绪`,
      action: 'port-build',
    })),
  ],
  station: [
    {
      id: 'station-luna', position: STATION_LUNA_DOOR, range: 1.15,
      closedLabel: '开启月球飞船舱门', openLabel: '登船 · 前往月球基地', action: 'station-luna',
    },
    {
      /** H1 走廊气闸门：E 开/关（双叶旋转）；碰撞放行需动画进度 ≥80%（见 stationRuntime） */
      id: STATION_AIRLOCK_ID, position: [STATION_AIRLOCK.x, 0, 0], range: STATION_AIRLOCK.range,
      closedLabel: '开启气闸门', openLabel: '关闭气闸门', action: 'none',
    },
    {
      /** H2 全息台：E 打开轨道管理面板（坐标与碰撞表同源：STATION_HOLO_TABLE_WORLD） */
      id: 'station-holotable', position: [STATION_HOLO_TABLE_WORLD.x, 0.26, STATION_HOLO_TABLE_WORLD.z], range: 2.0,
      closedLabel: '访问全息台', openLabel: '关闭全息台', action: 'holotable',
    },
  ],
}

export /**
 * 月面实体设施的碰撞，避免玩家直接穿过建筑。
 *
 * 2026-11-07 巨物化改造：原先用「max(size)×GRID/2 + 0.45」的**圆**，
 * 设施放大后这条公式会退化成隐形墙 —— 20×4m 的电磁质量加速器
 * 会被算成 r=20.45m 的大圆，把整条通道吞掉。
 * 现改为按 `def.size` 的**轴对齐矩形**（设施在网格上不旋转），
 * 与 `BuildGhost` 的占格判定同口径，玩家可以贴着 20m 长轨道侧面走过去。
 */
const PLAYER_BODY = 0.45

export function blockedAt(
  area: PlayerArea,
  x: number,
  z: number,
  footY?: number,
  moveX = 0,
  moveZ = 0,
): boolean {
  if (area === 'port') {
    // 港区：建筑碰撞由 EarthPortIsland 注册进 collisionRegistry（OBB/圆足迹）；
    // 岛外是海，用半径 84 的软边界拦住，避免走出海堤后悬空。
    if (Math.hypot(x, z) > 84) return true
    return collisionRegistry.blockedAt(x, z, PLAYER_BODY)
  }
  if (area !== 'luna') return false
  // B-plan：SDF 隧道壁/未挖穿实体挡人。只在“地表以下”启用，
  // 地表行走仍交给原来的设施碰撞，避免 0.5 m 体素把陡坡误判成墙。
  const underground = footY !== undefined && footY < baseHeightAt(x, z) - 0.6
  if (underground) {
    // Below grade, the SDF is the only solid world. Surface footprints
    // (gantry / facilities / GLB colliders) are above the player and must not
    // block a tunnel that happens to pass under them.
    if (digBodyBlockedAt(x, z, footY!, moveX, moveZ)) return true
    // 测试块边缘：chunk 外部没有 SDF 侧壁，若玩家在“地表以下”跨越边界，
    // 会直接掉回 heightfield（看起来像穿墙升上地面）。把边界当作岩壁封住，
    // 只拦地下越界，地表正常走出去不受影响。
    const b = DIG_SITE_BOUNDS
    return x < b.x0 || x > b.x1 || z < b.z0 || z > b.z1
  }
  // N-15：外部/装饰 GLB 经 ModelWrapper 自动注册的圆足迹/OBB（含玩家身体余量）
  if (collisionRegistry.blockedAt(x, z, PLAYER_BODY)) return true
  // 登月火箭：箭体半径 1.45m（与 e2e-m2 B4 的硬断言同口径；火箭仍为 10.5m 高，
  // 在 80m 土星五号 / 40m 龙门架旁边作「登月器」层级，不强行拉到同量级）
  if (Math.hypot(x - 8, z - 9.5) < 1.45) return true
  for (const f of useGame.getState().facilities) {
    if (f.planet !== 'luna') continue
    const def = BUILDING_MAP[f.defId]
    if (!def) continue
    const [wx, wz] = gridToWorld(f.gx, f.gy)
    const hw = (def.size[0] * GRID) / 2 + PLAYER_BODY
    const hd = (def.size[1] * GRID) / 2 + PLAYER_BODY
    if (Math.abs(x - wx) < hw && Math.abs(z - wz) < hd) return true
  }
  return false
}
