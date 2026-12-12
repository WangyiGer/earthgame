import * as THREE from 'three'
import { STATION_AIRLOCK, STATION_LINK } from '../game/stationLayout'

/**
 * 空间站运行时共享状态（H1）
 * ----------------------------------------------------------------
 * 门动画由 R3F useFrame 推进，碰撞判定在 FirstPersonController 的另一个
 * useFrame 里执行，两者不能用 React state 同步（每帧 setState 会炸渲染）。
 * 这里用模块级可变对象做单一事实来源：
 *
 *   AirlockDoor（渲染）  每帧写 progress / target / blocked
 *   FirstPersonController（碰撞）每帧读 airlockPassable()、写 stationPlayer
 *   e2e 断言            读 window.__airlock（由 AirlockDoor 暴露）
 *
 * 同时承载「乘梯到站 → FPS 第一人称」的相机位姿交接：ElevatorRide 在升空末段
 * 捕获相机，StationArrivalBlend 在站场景挂载后以该位姿为起点做 lerp。
 */

/** 开门/关门全程时长（秒）；固定速率便于 e2e 精确断言 80% 阈值 */
export const AIRLOCK_TRAVEL_SECONDS = 1.4
/** 动画进度达到该值之前，AABB 碰撞带必须保持生效（防穿模） */
export const AIRLOCK_PASS_THRESHOLD = 0.8
/** 门框占用判定的 Z 向余量（走廊半宽 0.8 + 玩家身体半径） */
const DOORWAY_Z_MARGIN = 0.18

export const airlock = {
  /** 0 = 全关，1 = 全开 */
  progress: 0,
  /** 目标状态（0/1） */
  target: 0,
  /** 最近一次关门是否被「玩家在门框内」安全打断 */
  blocked: false,
}

/** FirstPersonController 每帧写入的站内玩家坐标（仅 station 区域） */
export const stationPlayer = { x: 0, z: 0, area: '' }

const STATION_CORRIDOR_HALF_Z = STATION_LINK.z1

/**
 * 玩家是否真正站在门框横断面内。
 * 判据必须比碰撞带更严（halfDepth 而非 halfDepth+玩家半径）：
 * 否则玩家只是「贴在关闭的门外侧」也会被算成在门框里，误触发关门打断，
 * 表现为撞门时门自己打开、碰撞形同虚设。
 */
export function playerInDoorway(x: number, z: number): boolean {
  return (
    Math.abs(x - STATION_AIRLOCK.x) < STATION_AIRLOCK.halfDepth - 0.02 &&
    Math.abs(z) <= STATION_CORRIDOR_HALF_Z + DOORWAY_Z_MARGIN
  )
}

/**
 * 碰撞放行判据。blocked（安全打断）时无条件放行：
 * 否则玩家站在门框里、门又半关着，会被自己的 AABB 卡死在门内。
 */
export function airlockPassable(): boolean {
  return airlock.progress >= AIRLOCK_PASS_THRESHOLD || airlock.blocked
}

/* ------------------------------------------------------------------ */
/* 到站运镜交接                                                        */
/* ------------------------------------------------------------------ */

/**
 * 注意：乘梯相机位于「地球场景」世界坐标（距球心约 25），而空间站是独立
 * 坐标系（x≈1.5）。直接跨场景 lerp 会让中间帧飞过几百单位虚空。
 * 因此这里只传递「来自乘梯」这个信号，由 StationArrivalBlend 在站坐标系内
 * 定义「轿厢门口 → 走廊 FPS 落位」的接力机位，视觉才连贯。
 */
export const arrivalBlend = {
  active: false,
  t0: 0,
  duration: 1.2,
  fromRide: false,
}

/** ElevatorRide 到站时调用：标记下一次站场景挂载要播接力运镜 */
export function markRideArrival() {
  arrivalBlend.fromRide = true
}

/** 站场景挂载时调用：仅乘梯到站才启动 lerp，火箭到站/直接进站保持原行为 */
export function beginArrivalBlend(): boolean {
  if (!arrivalBlend.fromRide) return false
  arrivalBlend.fromRide = false
  arrivalBlend.t0 = performance.now()
  arrivalBlend.active = true
  return true
}

/** 0→1 的缓动进度；结束后自动关闭 active，交还相机给 FPS 控制器 */
export function arrivalBlendProgress(): number {
  if (!arrivalBlend.active) return 1
  const p = THREE.MathUtils.clamp((performance.now() - arrivalBlend.t0) / (arrivalBlend.duration * 1000), 0, 1)
  if (p >= 1) arrivalBlend.active = false
  return THREE.MathUtils.smoothstep(p, 0, 1)
}
