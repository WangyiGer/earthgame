/**
 * 地球 1:1 港区岛（S2 局部尺度岛）布局与口径
 * ----------------------------------------------------------------
 * 独立的 1:1 米制坐标系：1 场景单位 = 1 米，局部平地（世界 XZ 水平），
 * 不再借 earthMath.surfaceQuaternion 把局部地面映射到含竖直方向的球面切平面。
 *
 * 与宏观地球（EARTH_R=8）互斥显示：宏观球保持不动以保住全部宏观 e2e /
 * campaign / 存档网格；玩家乘太空电梯下行落地后进入本岛（见 EarthScene 的
 * portActive 与 PlayerController 的 buildArea="port"）。
 *
 * 本文件为纯数据模块（无 three / React / DOM 依赖），布局经
 * .tmp/port-layout-check.mjs 验证：出生点在所有建筑足迹外、建筑两两不重叠、
 * 全部落在 PORT_RADIUS 软墙内。
 */

/** 第一人称眼高（米） */
export const PORT_EYE = 1.65
/** 行走步速（米/秒），1:1 口径 */
export const PORT_WALK_SPEED = 4.2
/** 岛软墙半径（米）：玩家被约束在以出生点为圆心、该半径的圆内 */
export const PORT_RADIUS = 88
/** 玩家身体半径（米）：碰撞足迹向外膨胀量，避免近裁剪面切进墙体 */
export const PORT_PLAYER_BODY = 0.45
/** 建造网格边长（米） */
export const PORT_GRID = 2

/** 港区建筑碰撞形状：dome/tank 近方正用圆，其余（含气闸）用有向盒 */
export type PortShape = 'circle' | 'obb'

export interface PortBuilding {
  /** 建筑稳定 id（碰撞注册时加 'port:' 前缀） */
  id: string
  kind: 'tower' | 'dome' | 'hangar' | 'tank' | 'shed' | 'pad' | 'airlock'
  /** 局部平面坐标（米，岛原点 = 玩家出生点） */
  x: number
  z: number
  /** 全尺寸 [宽, 高, 深]（米） */
  size: [number, number, number]
  /** 绕世界 Y 轴旋转（弧度），仅 OBB 使用 */
  yaw: number
  shape: PortShape
}

/**
 * 港区建筑（玩家面朝 -Z 出生，气闸在正前方）。
 * 中央留出半径约 15m 的开阔空地，所有建筑距出生点 ≥15m。
 * pad-launch 是南侧轨道发射工位，承载 PortLaunchSite 的火箭/塔架；
 * 碰撞仍以 26m 圆盘为准，火箭与塔架不重复注册。
 */
export const PORT_BUILDINGS: readonly PortBuilding[] = [
  { id: 'airlock', kind: 'airlock', x: 0,   z: -12, size: [12, 9, 8],   yaw: 0,    shape: 'obb' },
  { id: 'tank-1',  kind: 'tank',    x: -18, z: -22, size: [10, 8, 10],  yaw: 0,    shape: 'circle' },
  { id: 'tank-3',  kind: 'tank',    x: 18,  z: -24, size: [10, 8, 10],  yaw: 0,    shape: 'circle' },
  { id: 'tank-2',  kind: 'tank',    x: -30, z: -26, size: [10, 8, 10],  yaw: 0,    shape: 'circle' },
  { id: 'hangar',  kind: 'hangar',  x: -26, z: -2,  size: [22, 14, 18], yaw: 0.15, shape: 'obb' },
  { id: 'dome-b',  kind: 'dome',    x: 26,  z: -6,  size: [16, 11, 16], yaw: 0,    shape: 'circle' },
  { id: 'dome-a',  kind: 'dome',    x: 24,  z: 14,  size: [18, 13, 18], yaw: 0,    shape: 'circle' },
  { id: 'tower',   kind: 'tower',   x: -22, z: 22,  size: [9, 42, 9],   yaw: 0,    shape: 'obb' },
  { id: 'shed',    kind: 'shed',    x: 30,  z: 30,  size: [20, 10, 14], yaw: -0.2, shape: 'obb' },
  { id: 'pad',     kind: 'pad',     x: -2,  z: 30,  size: [26, 1, 26],  yaw: 0,    shape: 'circle' },
  { id: 'pad-launch', kind: 'pad',  x: 18,  z: -64, size: [26, 1, 26],  yaw: 0,    shape: 'circle' },
]

/** UEG 基地建筑碰撞形状（与港区建筑共用圆/有向盒口径） */
export interface UegBaseBuilding {
  id: string
  /** 局部平面坐标（米，岛原点 = 玩家出生点） */
  x: number
  z: number
  /** 全尺寸 [宽, 高, 深]（米） */
  size: [number, number, number]
  yaw: number
  shape: PortShape
}

/**
 * UEG 地球基地核心区（南侧，玩家出生点面朝 -Z 的纵深方向）
 * ----------------------------------------------------------------
 * 参考《流浪地球2》UEG 加蓬联合实验基地公开美术解析：海岸工业港区，
 * 含检查站、军营/指挥、机库、机场、燃料储备、雷达/灯塔与码头。
 * 全部在 88m 港区软墙内，以 1:1 米制做“可步行核心区”，不做 3km 级
 * 真实太空电梯基座的等比例复刻；远处行星发动机继续承担巨构尺度。
 */
export const UEG_BASE_BUILDINGS: readonly UegBaseBuilding[] = [
  { id: 'checkpoint-west', x: -8,  z: -38, size: [5, 5.4, 6],  yaw: 0,    shape: 'obb' },
  { id: 'checkpoint-east', x: 8,   z: -38, size: [5, 5.4, 6],  yaw: 0,    shape: 'obb' },
  { id: 'command',         x: -46, z: -44, size: [22, 10, 16], yaw: 0.05, shape: 'obb' },
  { id: 'barracks',        x: -52, z: -24, size: [22, 7, 10],  yaw: 0.1,  shape: 'obb' },
  { id: 'hospital',        x: -70, z: -16, size: [12, 5, 8],   yaw: 0,    shape: 'obb' },
  { id: 'operations',      x: -22, z: -52, size: [12, 6, 10],  yaw: 0.02, shape: 'obb' },
  { id: 'armory',          x: -24, z: -32, size: [10, 4, 6],   yaw: -0.06, shape: 'obb' },
  { id: 'guard-west',      x: -17, z: -38, size: [6, 10, 6],   yaw: 0,    shape: 'obb' },
  { id: 'guard-east',      x: 17,  z: -38, size: [6, 10, 6],   yaw: 0,    shape: 'obb' },
  { id: 'water-tower',     x: -78, z: -26, size: [8, 12, 8],   yaw: 0,    shape: 'circle' },
  { id: 'comms',           x: 70,  z: -32, size: [6, 20, 6],   yaw: 0,    shape: 'obb' },
  { id: 'flag',            x: -14, z: -54, size: [3, 10, 3],   yaw: 0,    shape: 'circle' },
  { id: 'hangar-left',     x: -42, z: -66, size: [24, 9, 16],  yaw: -0.05, shape: 'obb' },
  { id: 'fuel-a',          x: -64, z: -48, size: [8, 8, 8],    yaw: 0,    shape: 'circle' },
  { id: 'fuel-b',          x: -64, z: -36, size: [7, 7, 7],    yaw: 0,    shape: 'circle' },
  { id: 'air-hangar',      x: 46,  z: -46, size: [20, 8, 12], yaw: 0,    shape: 'obb' },
  { id: 'control-tower',   x: 63,  z: -40, size: [8, 18, 8],  yaw: 0,    shape: 'obb' },
  { id: 'warehouse',       x: 54,  z: -8,  size: [16, 8, 12], yaw: 0,    shape: 'obb' },
  { id: 'barracks-right',  x: 50,  z: 8,   size: [18, 6, 10], yaw: 0,    shape: 'obb' },
] as const

/** UEG 基地核心区中心（仅供相机/测试取景，不参与碰撞） */
export const UEG_BASE_CENTER: [number, number, number] = [0, 0, -44]

/** 岛心原点锚（世界挂载用，米）。§306 起玩家出生点不再在此，见 FirstPersonController.initialPlayerState('port') = (6,16) */
export const PORT_SPAWN: [number, number, number] = [0, 0, 0]

/**
 * 气闸门前的电梯交互点（岛局部坐标，米）。
 * 气闸中心 z=-12、OBB 近侧在 z=-8；交互点置于 z=-6（门前 2m），玩家从出生点
 * 前进约 3.8m 即进入范围看到提示。气闸不会封死出生点（出生点到气闸最近间隙 8m）。
 */
export const PORT_DOOR_LOCAL: [number, number, number] = [0, 0, -6]
/** 气闸交互触发半径（米） */
export const PORT_DOOR_RANGE = 4

/**
 * 南侧轨道发射工位中心（岛局部 XZ，米），即 pad-launch。
 * 单一真相源：PortLaunchSite 的挂载位置与港区方位面板同读此处。
 */
export const PORT_LAUNCH_PAD_LOCAL: readonly [number, number] = [18, -64]
