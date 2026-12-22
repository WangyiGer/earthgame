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

/** 静态建筑 id → 信息；未知 id 返回 null */
export function staticInfoOf(id: string): BuildingInfo | null {
  return PORT_STATIC_INFO[id] ?? LUNA_STATIC_INFO[id] ?? null
}
