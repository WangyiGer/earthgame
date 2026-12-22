/**
 * 静态建筑的准星信息目录与包围体（纯数据 + 纯数学，无 three 对象）
 * ==================================================================
 * 港区建筑群与 UEG 基地这类**非设施**模型没有 BUILDING_MAP 定义，
 * 这里给它们补「名称 / 用途 / 描述 / 预设属性」，并用布局尺寸生成解析包围体，
 * 供 AimInfoProbe 做零场景图开销的射线求交。
 *
 * 坐标口径：
 *   · 港区/UEG：与 `earthPortLayout` 同源（岛局部米制 = 场景世界坐标，岛挂在原点）；
 *   · 月面火箭：与 `lunarLaunch.LUNA_ROCKET_POS` / firstPersonConfig 碰撞半径同源。
 *
 * 另有一类模型（发射工位火箭 / 脐带塔）由 `aimTargetRefs` 登记 Object3D，
 * 探测侧按其运行时包围盒派生解析形状——它们的网格普遍禁用了 raycast，不能靠网格求交。
 *
 * 月面带 `interactLabel` 的静态模型（宇航员、六足货运底盘…）不在此表：
 * 它们复用 `WalkInteractProbe` 的标签口径，信息由 `ui/interactCatalog` 提供，
 * 探测侧只多认一种目标类型（`interact`），避免两处各维护一份文案。
 */
import type { AimShape } from '../game/aimShapes'
import type { BuildingInfo, InfoAttribute } from '../game/buildingInfo'
import { PORT_BUILDINGS, UEG_BASE_BUILDINGS } from './earthPortLayout'
import { heightAt } from './terrainMath'

/** 月面登月火箭（与 lunarLaunch.LUNA_ROCKET_POS / firstPersonConfig 碰撞半径同源） */
export const LUNA_ROCKET_XZ: readonly [number, number] = [8, 9.5]
export const LUNA_ROCKET_RADIUS = 1.45
export const LUNA_ROCKET_HEIGHT = 10.5

function info(
  key: string,
  name: string,
  enName: string,
  purpose: string,
  desc: string,
  categoryLabel: string,
  attributes: InfoAttribute[],
): BuildingInfo {
  return { key, name, enName, purpose, desc, tierLabel: '场景建筑', categoryLabel, attributes }
}

const sizeAttr = (w: number, h: number, d: number): InfoAttribute => ({
  label: '尺寸',
  value: `${w} × ${h} × ${d} m`,
})

/** 港区建筑：按 kind 给信息（同类建筑共用一条文案，id 只用于区分目标） */
const PORT_KIND_INFO: Record<string, Omit<BuildingInfo, 'key' | 'attributes'>> = {
  airlock: {
    name: '港区气闸楼',
    enName: 'PORT AIRLOCK',
    purpose: '升降梯与港区之间的气闸入口',
    desc: '乘太空电梯下行后的第一站。穿过气闸楼即踏上冰封海岸的港区地面。',
    tierLabel: '场景建筑',
    categoryLabel: '港区',
  },
  tank: {
    name: '低温储罐',
    enName: 'CRYO TANK',
    purpose: '储存推进剂与淡水',
    desc: '港区自持所需的推进剂与水储备罐，罐体带保温夹层。',
    tierLabel: '场景建筑',
    categoryLabel: '港区',
  },
  hangar: {
    name: '总装机库',
    enName: 'ASSEMBLY HANGAR',
    purpose: '发动机部件总装与检修',
    desc: '大跨度机库，用于行星发动机部件的地面总装与返修。',
    tierLabel: '场景建筑',
    categoryLabel: '港区',
  },
  dome: {
    name: '穹顶舱',
    enName: 'DOME HABITAT',
    purpose: '港区人员居住与指挥',
    desc: '加压穹顶舱段，港区常驻人员的居住与值班空间。',
    tierLabel: '场景建筑',
    categoryLabel: '港区',
  },
  tower: {
    name: '港区塔台',
    enName: 'PORT TOWER',
    purpose: '港区调度与导航',
    desc: '港区最高的建筑，承担起降调度与导航信标。',
    tierLabel: '场景建筑',
    categoryLabel: '港区',
  },
  shed: {
    name: '物资仓库',
    enName: 'SUPPLY SHED',
    purpose: '港区物资中转仓储',
    desc: '地月物流物资的地面中转仓库。',
    tierLabel: '场景建筑',
    categoryLabel: '港区',
  },
  pad: {
    name: '起降坪',
    enName: 'LANDING PAD',
    purpose: '垂直起降与轨道发射工位',
    desc: '硬化起降坪。南侧工位承载轨道发射时序，走近控制台可启动发射。',
    tierLabel: '场景建筑',
    categoryLabel: '港区',
  },
}

/** UEG 基地建筑：按 id 给信息 */
const UEG_INFO: Record<string, { name: string; enName: string; purpose: string; desc: string }> = {
  'checkpoint-west': { name: '西检查站', enName: 'CHECKPOINT W', purpose: '港区进出管制', desc: '基地西侧门岗，负责车辆与人员进出核验。' },
  'checkpoint-east': { name: '东检查站', enName: 'CHECKPOINT E', purpose: '港区进出管制', desc: '基地东侧门岗，负责车辆与人员进出核验。' },
  command: { name: '指挥中心', enName: 'COMMAND CENTER', purpose: '基地指挥与调度', desc: 'UEG 地球基地的指挥中枢，统筹港区与地面作业。' },
  barracks: { name: '营房', enName: 'BARRACKS', purpose: '基地人员住宿', desc: '基地常驻人员的营房。' },
  'barracks-right': { name: '东营房', enName: 'BARRACKS E', purpose: '基地人员住宿', desc: '基地东侧营房。' },
  hospital: { name: '野战医院', enName: 'FIELD HOSPITAL', purpose: '伤员救治', desc: '基地医疗站，负责作业伤与冻伤救治。' },
  operations: { name: '作战室', enName: 'OPERATIONS', purpose: '作业规划与值班', desc: '基地的作业规划与值班室。' },
  armory: { name: '军械库', enName: 'ARMORY', purpose: '装备存放', desc: '基地装备与防护器材库。' },
  'guard-west': { name: '西岗楼', enName: 'GUARD TOWER W', purpose: '基地警戒', desc: '基地西侧警戒岗楼。' },
  'guard-east': { name: '东岗楼', enName: 'GUARD TOWER E', purpose: '基地警戒', desc: '基地东侧警戒岗楼。' },
  'water-tower': { name: '水塔', enName: 'WATER TOWER', purpose: '基地供水储备', desc: '基地生活与冷却用水的高位储备。' },
  comms: { name: '通信塔', enName: 'COMMS MAST', purpose: '天地通信中继', desc: '基地与轨道、月面之间的通信中继塔。' },
  flag: { name: '旗台', enName: 'FLAG PLAZA', purpose: '基地广场标识', desc: '基地中心广场的旗台。' },
  'hangar-left': { name: '西机库', enName: 'HANGAR W', purpose: '飞行器停放与维护', desc: '基地西侧机库。' },
  'fuel-a': { name: '燃料罐 A', enName: 'FUEL TANK A', purpose: '燃料储备', desc: '基地燃料储备罐。' },
  'fuel-b': { name: '燃料罐 B', enName: 'FUEL TANK B', purpose: '燃料储备', desc: '基地燃料储备罐。' },
  'air-hangar': { name: '航空机库', enName: 'AIR HANGAR', purpose: '航空器停放与维护', desc: '基地东侧航空机库。' },
  'control-tower': { name: '机场塔台', enName: 'CONTROL TOWER', purpose: '机场调度', desc: '基地机场的调度塔台。' },
  warehouse: { name: '仓库', enName: 'WAREHOUSE', purpose: '物资仓储', desc: '基地物资仓库。' },
}

export const PORT_STATIC_INFO: Record<string, BuildingInfo> = {}
export const PORT_AIM_SHAPES: AimShape[] = []

for (const b of PORT_BUILDINGS) {
  const key = `port:${b.id}`
  const base = PORT_KIND_INFO[b.kind]
  const [w, h, d] = b.size
  PORT_STATIC_INFO[key] = base
    ? { ...base, key, attributes: [sizeAttr(w, h, d)] }
    : info(key, b.id, b.kind.toUpperCase(), '港区建筑', '港区场景建筑。', '港区', [sizeAttr(w, h, d)])
  PORT_AIM_SHAPES.push(
    b.shape === 'circle'
      ? { id: key, kind: 'cylinder', x: b.x, z: b.z, yaw: 0, radius: w / 2, y0: 0, y1: h }
      : { id: key, kind: 'box', x: b.x, z: b.z, yaw: b.yaw, halfW: w / 2, halfD: d / 2, y0: 0, y1: h },
  )
}

for (const b of UEG_BASE_BUILDINGS) {
  const key = `ueg:${b.id}`
  const meta = UEG_INFO[b.id]
  const [w, h, d] = b.size
  PORT_STATIC_INFO[key] = meta
    ? info(key, meta.name, meta.enName, meta.purpose, meta.desc, 'UEG 基地', [sizeAttr(w, h, d)])
    : info(key, b.id, 'UEG FACILITY', 'UEG 基地建筑', 'UEG 地球基地建筑。', 'UEG 基地', [sizeAttr(w, h, d)])
  PORT_AIM_SHAPES.push(
    b.shape === 'circle'
      ? { id: key, kind: 'cylinder', x: b.x, z: b.z, yaw: 0, radius: w / 2, y0: 0, y1: h }
      : { id: key, kind: 'box', x: b.x, z: b.z, yaw: b.yaw, halfW: w / 2, halfD: d / 2, y0: 0, y1: h },
  )
}

export const LUNA_ROCKET_KEY = 'luna:rocket'

/** 月面登月火箭：解析包围体（箭体网格禁用了 raycast，不能靠网格求交） */
export const LUNA_STATIC_INFO: Record<string, BuildingInfo> = {
  [LUNA_ROCKET_KEY]: info(
    LUNA_ROCKET_KEY,
    '登月火箭',
    'LUNAR SHUTTLE',
    '月面 ⇄ 空间站 载人往返',
    '月面基地与空间站之间的载人往返工具。走近舱门按 E 打开舱门登舰，每次发射需装载氦-3 与组件。',
    '航运',
    [
      { label: '箭体', value: `半径 ${LUNA_ROCKET_RADIUS} m` },
      { label: '高度', value: `${LUNA_ROCKET_HEIGHT} m` },
      { label: '登舰', value: '走近舱门按 E' },
    ],
  ),
}
const rocketBaseY = heightAt(LUNA_ROCKET_XZ[0], LUNA_ROCKET_XZ[1])
export const LUNA_AIM_SHAPES: AimShape[] = [
  {
    id: LUNA_ROCKET_KEY,
    kind: 'cylinder',
    x: LUNA_ROCKET_XZ[0],
    z: LUNA_ROCKET_XZ[1],
    yaw: 0,
    radius: LUNA_ROCKET_RADIUS,
    y0: rocketBaseY - 0.5,
    y1: rocketBaseY + LUNA_ROCKET_HEIGHT + 0.5,
  },
]

/**
 * 港区发射工位的两件套：由 `aimTargetRefs` 登记 Object3D（PortLaunchSite），
 * 探测侧按运行时包围盒派生解析形状——它们的网格（StaticMerge）禁用了 raycast。
 */
export const PORT_LAUNCH_VEHICLE_KEY = 'port:launch-vehicle'
export const PORT_LAUNCH_TOWER_KEY = 'port:launch-tower'

PORT_STATIC_INFO[PORT_LAUNCH_VEHICLE_KEY] = info(
  PORT_LAUNCH_VEHICLE_KEY,
  '轨道运载火箭',
  'ORBITAL LAUNCH VEHICLE',
  '地月轨道运输 · 发射时序演示',
  '停放在港区南侧发射工位的轨道运载火箭。走近工位控制台按 E 可启动发射时序；点火后箭体离地，尾焰与烟云按时间轴铺开。',
  '发射工位',
  [
    { label: '工位', value: '港区南侧 pad-launch' },
    { label: '交互', value: '控制台按 E 启动发射' },
    { label: '状态', value: '待命' },
  ],
)

PORT_STATIC_INFO[PORT_LAUNCH_TOWER_KEY] = info(
  PORT_LAUNCH_TOWER_KEY,
  '脐带塔',
  'SERVICE TOWER',
  '发射前勤务保障与人员登舱',
  '九层作业平台的钢构脐带塔，带两条摆杆与顶部航标。发射前完成管路、电气与登舱保障，发射时摆杆收回。',
  '发射工位',
  [
    { label: '高度', value: '约 44 m' },
    { label: '平台', value: '9 层' },
    { label: '配置', value: '双摆杆 + 顶部航标' },
  ],
)

/* ------------------------------------------------------------------ */
/* 空间站内部（领航员号）准星目标                                       */
/* ------------------------------------------------------------------ */
/**
 * 站内主要结构（中庭全息台 / 气闸门 / 三座功能舱 / 控制舱全息台 / 生活分区 /
 * 两扇舱门）由各组件在自己的根 group 上挂 `aimTargetRefs`（id 带 `station:` 前缀），
 * 探测侧按运行时包围盒派生解析形状；这里只放文案。
 * 之所以不用解析包围体：站内是环形布局，构件随角度旋转、且多为程序化几何，
 * 文案与尺寸各自维护一份容易漂移——登记对象 = 唯一事实源。
 */
export const STATION_ATRIUM_HOLO_KEY = 'station:atrium-holo'
export const STATION_AIRLOCK_KEY = 'station:airlock'
export const STATION_CONTROL_HOLO_KEY = 'station:control-holo'
export const STATION_OBSERVATORY_KEY = 'station:observatory'
export const STATION_MOSS_KEY = 'station:moss-bay'
export const STATION_MEDCARGO_KEY = 'station:medcargo'
export const STATION_GALLEY_KEY = 'station:galley'
export const STATION_DINING_KEY = 'station:dining-nook'
export const STATION_SLEEP_POD_KEY = 'station:sleep-pod'
export const STATION_SLEEP_BAY_KEY = 'station:sleep-bay'
export const STATION_EXERCISE_KEY = 'station:exercise'
export const STATION_EARTH_DOOR_KEY = 'station:earth-door'
export const STATION_LUNA_DOOR_KEY = 'station:luna-door'

function stationInfo(
  key: string,
  name: string,
  enName: string,
  purpose: string,
  desc: string,
  attributes: InfoAttribute[],
): BuildingInfo {
  return { key, name, enName, purpose, desc, tierLabel: '站内设施', categoryLabel: '领航员号', attributes }
}

export const STATION_STATIC_INFO: Record<string, BuildingInfo> = {
  [STATION_ATRIUM_HOLO_KEY]: stationInfo(
    STATION_ATRIUM_HOLO_KEY,
    '中庭全息核心',
    'ATRIUM HOLOGRAPHIC CORE',
    '环形中庭正中 · 全站轨道态势投影',
    '悬在环形中庭正中的全息核心：旋转的地球投影外绕轨道环，顶部六只投影器向下打光。隔着回廊玻璃观看，是全站最醒目的方位基准。',
    [
      { label: '位置', value: '环形中庭正中' },
      { label: '投影', value: '全息地球 + 轨道环' },
      { label: '观看', value: '环廊玻璃外遥望' },
    ],
  ),
  [STATION_AIRLOCK_KEY]: stationInfo(
    STATION_AIRLOCK_KEY,
    '站内气闸门',
    'STATION AIRLOCK',
    '到站厅 ⇄ 环形回廊 的唯一通道',
    '横断连接走道的双叶气闸门。走近按 E 开启或关闭；门叶完全打开前不放行，是进入领航员号站内的第一道关卡。',
    [
      { label: '位置', value: '连接走道 x≈0.62' },
      { label: '交互', value: '走近按 E 开合' },
      { label: '放行', value: '门叶开启 ≥ 80%' },
    ],
  ),
  [STATION_CONTROL_HOLO_KEY]: stationInfo(
    STATION_CONTROL_HOLO_KEY,
    '控制舱全息台',
    'CONTROL DECK HOLOTABLE',
    '控制舱中央的可达轨道管理台',
    '控制舱中央的全息台座，青蓝光环上悬一颗线框全息球。走近按 E 打开轨道管理面板，调度月面补给与轨道运力。',
    [
      { label: '位置', value: '控制舱 120° 舱室' },
      { label: '交互', value: '按 E 打开轨道管理面板' },
      { label: '舱室', value: '远端墙控制台 ×4' },
    ],
  ),
  [STATION_OBSERVATORY_KEY]: stationInfo(
    STATION_OBSERVATORY_KEY,
    '观测温室舱',
    'OBSERVATORY DOME',
    '环廊 195° · 在轨生态实验与观景',
    '透明穹顶下的在轨温室：五组植栽台配生长灯，外壁一侧是 1.2 m 观景舷窗，可隔窗远眺地球。',
    [
      { label: '方位', value: '环廊 195°' },
      { label: '构成', value: '穹顶罩 + 植栽台 ×5' },
      { label: '舷窗', value: '观景窗 1.2 × 0.8 m' },
    ],
  ),
  [STATION_MOSS_KEY]: stationInfo(
    STATION_MOSS_KEY,
    'MOSS 量子机房',
    'MOSS CORE',
    '环廊 315° · 站载量子计算核心',
    '四根量子计算柱与红色光点墙组成的机房，柱面红光带是站内最醒目的警示配色，扫描光条沿着光点墙上下刷过。',
    [
      { label: '方位', value: '环廊 315°' },
      { label: '构成', value: '量子柱 ×4 + 光点墙' },
      { label: '标识', value: '红色警示光带' },
    ],
  ),
  [STATION_MEDCARGO_KEY]: stationInfo(
    STATION_MEDCARGO_KEY,
    '医疗 · 货舱',
    'MED + CARGO BAY',
    '环廊 105° · 诊断扫描与物资周转',
    '半开放壁龛式功能舱：一侧是诊断扫描舱、器械药品柜与壁挂检修臂，另一侧堆放补给货箱。',
    [
      { label: '方位', value: '环廊 105°' },
      { label: '医疗', value: '扫描舱 + 药品柜' },
      { label: '货运', value: '补给货箱 ×3' },
    ],
  ),
  [STATION_GALLEY_KEY]: stationInfo(
    STATION_GALLEY_KEY,
    '到站厅就餐角',
    'GALLEY NOOK',
    '到站厅 +Z 侧 · 候乘热饮与补给',
    '贴到站厅侧墙的折叠餐桌，配保温壶与杯具，桌下叠着两只储物箱；墙上是「就餐区」铭牌与暖光灯条。',
    [
      { label: '方位', value: '到站厅 +Z 侧' },
      { label: '配置', value: '折叠桌 + 保温壶 + 杯具' },
      { label: '照明', value: '暖光灯条' },
    ],
  ),
  [STATION_DINING_KEY]: stationInfo(
    STATION_DINING_KEY,
    '餐饮休息区',
    'GALLEY',
    '环廊 75° · 长桌条凳集中就餐',
    '环廊 75° 柱间的餐饮区：长桌配双条凳，桌上是青绿与蜜黄两只杯子，头顶一盏蜜黄吊灯。',
    [
      { label: '方位', value: '环廊 75°' },
      { label: '配置', value: '长桌 + 条凳 ×2' },
      { label: '照明', value: '蜜黄吊灯' },
    ],
  ),
  [STATION_SLEEP_POD_KEY]: stationInfo(
    STATION_SLEEP_POD_KEY,
    '休眠舱',
    'CREW CAPSULE',
    '环廊 30° · 乘员轮休胶囊舱',
    '透明发光胶囊舱 ×2：暖白壳体配蜜黄舱窗与青绿状态条，舱口暖光照亮脚下地板。',
    [
      { label: '方位', value: '环廊 30°' },
      { label: '配置', value: '胶囊休眠舱 ×2' },
      { label: '状态', value: '青绿状态条' },
    ],
  ),
  [STATION_SLEEP_BAY_KEY]: stationInfo(
    STATION_SLEEP_BAY_KEY,
    '深度休眠区',
    'DEEP SLEEP BAY',
    '环廊 285° · 长期值守轮换席位',
    '贴外壁的深度休眠舱位：舱前地面铺着青绿引导光带，铭牌「SLEEP-01」，两侧呼吸指示灯错相交替。',
    [
      { label: '方位', value: '环廊 285°' },
      { label: '舱位', value: '叠放胶囊舱' },
      { label: '标识', value: '引导光带 + 呼吸灯' },
    ],
  ),
  [STATION_EXERCISE_KEY]: stationInfo(
    STATION_EXERCISE_KEY,
    '锻炼角',
    'EXERCISE NOOK',
    '环廊 325° · 对抗微重力的体能训练',
    '太空跑台配橙色拉力架，墙面铭牌「锻炼区」。在轨驻留期间每日必用的体能维持工位。',
    [
      { label: '方位', value: '环廊 325°' },
      { label: '设备', value: '太空跑台 + 拉力架' },
      { label: '标识', value: '锻炼区铭牌' },
    ],
  ),
  [STATION_EARTH_DOOR_KEY]: stationInfo(
    STATION_EARTH_DOOR_KEY,
    '地球电梯门',
    'EARTH ELEVATOR',
    '到站厅东端 · 乘电梯返回地球轨道',
    '到站厅东端的地球电梯门。走近按 E 开启门叶，进入轿厢后沿太空电梯上行，返回地球轨道。',
    [
      { label: '方位', value: '到站厅东端 x≈3.45' },
      { label: '交互', value: '走近按 E 开启门叶' },
      { label: '去处', value: '地球轨道' },
    ],
  ),
  [STATION_LUNA_DOOR_KEY]: stationInfo(
    STATION_LUNA_DOOR_KEY,
    '月球穿梭机舱门',
    'LUNAR SHUTTLE HATCH',
    '环廊西端 · 乘穿梭机前往月球基地',
    '环廊西端月港闸墙上的穿梭机舱门。走近按 E 开启舱门登船，随后进入返航过场，飞往月面基地。',
    [
      { label: '方位', value: '环廊西端 x≈-14.72' },
      { label: '交互', value: '走近按 E 开启舱门' },
      { label: '去处', value: '月面基地' },
    ],
  ),
}

/** 静态建筑 / 站内设施 id → 信息；未知 id 返回 null */
export function staticInfoOf(id: string): BuildingInfo | null {
  return PORT_STATIC_INFO[id] ?? LUNA_STATIC_INFO[id] ?? STATION_STATIC_INFO[id] ?? null
}
