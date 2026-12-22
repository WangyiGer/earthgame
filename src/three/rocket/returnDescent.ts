/**
 * §CK 返航过场对称化 —— 纯数值口径（无 DOM / React / three 依赖）
 * ================================================================
 * 站内月港返航（`station-luna`）与月面去程同构：
 *   BOARDING → FLIGHT →（ROCKET_COCKPIT）→（ROCKET_APPROACH）→（ROCKET_DOCKING）→ SCENE_TRANSITION
 * 本文件只放「能被单测直接断言」的公式，3D 侧（ReturnStage / RocketSequence / CockpitView）
 * 与 HUD（CockpitHud）共用同一份口径：
 *
 *   · returnCruiseAt       座舱滑行段（12 s）的高度 / 速度读数：32 km → 12 km、1780 → 2500 m/s
 *                          （末值 = APPROACH_START 12 km / APPROACH_SPEED_MAX 2500 m/s，进近段无缝衔接）
 *   · returnFuelAt         返航推进剂余量（座舱 + 进近累计消耗，着陆时≈4%）
 *   · returnVisualDistance 真实距离（米）→ 舞台里月面着陆区的摆放距离（世界单位，压缩映射）
 *   · returnZonePos        着陆区在座舱局部系里的位置（始终落在视线基准方向）
 *   · returnDockingAt      DOCKING（7 s）舱外机位：着陆器下降高度 / 节流 / 月尘 / 机位 / 焦段
 *   · RETURN_HANDOFF_OFFSET FLIGHT→COCKPIT 移交帧的初始机位（座椅局部系：-Z 是舷窗方向）
 */

/** 返航座舱舞台在空间站场景里的挂点（远离站体：站体 0..4 单位，舞台 440 单位） */
export const RETURN_STAGE_POS: [number, number, number] = [0, 440, 0]

/** 视觉月面球半径（世界单位）。着陆区贴在球顶（北极），随距离压缩映射逼近 */
export const RETURN_MOON_R = 900

/** 座舱视线基准方向（≈ COCKPIT_LOOK：略偏右、俯视 17°）——着陆区永远摆在这条射线上 */
const SIGHT_RAW: [number, number, number] = [0.10, -0.30, -0.95]
const SIGHT_LEN = Math.hypot(SIGHT_RAW[0], SIGHT_RAW[1], SIGHT_RAW[2])
export const RETURN_SIGHT: [number, number, number] = [
  SIGHT_RAW[0] / SIGHT_LEN,
  SIGHT_RAW[1] / SIGHT_LEN,
  SIGHT_RAW[2] / SIGHT_LEN,
]

/** FLIGHT 结束移交座舱时，相机相对座椅的初始位置（座椅局部系：-Z = 舷窗方向） */
export const RETURN_HANDOFF_OFFSET: [number, number, number] = [0.02, 0.10, -0.5]

/** 滑行段读数（与 COCKPIT_HOLD=12 s 对齐） */
export const RETURN_CRUISE_ALT_START = 32000
export const RETURN_CRUISE_ALT_END = 12000
export const RETURN_CRUISE_VEL_START = 1780
export const RETURN_CRUISE_VEL_END = 2500
const RETURN_CRUISE_SECONDS = 12

/** 距离压缩映射的锚点（米） */
export const RETURN_RANGE_START = 12000
export const RETURN_RANGE_TOUCH = 20
/** 着陆器在着陆区局部系里的触地高度（着陆器组原点在机身底部，= 支腿脚垫所在平面） */
export const LANDER_TOUCH_Y = 0.62

export function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v))
}

export function smooth01(v: number): number {
  const k = clamp01(v)
  return k * k * (3 - 2 * k)
}

function lerp(a: number, b: number, k: number): number {
  return a + (b - a) * k
}

/**
 * 座舱滑行段遥测（秒 → 米 / 米每秒）。
 * holdSec = 座舱段已停留秒数（CockpitView.hold），到 COCKPIT_HOLD 时恰好落到
 * 12 km / 2500 m/s（= 交会进近段起点），HUD 上数字不跳变。
 */
export function returnCruiseAt(holdSec: number): { altitude: number; speed: number } {
  const k = smooth01(Math.max(0, holdSec) / RETURN_CRUISE_SECONDS)
  return {
    altitude: lerp(RETURN_CRUISE_ALT_START, RETURN_CRUISE_ALT_END, k),
    speed: lerp(RETURN_CRUISE_VEL_START, RETURN_CRUISE_VEL_END, k),
  }
}

/**
 * 返航推进剂余量（0..1）：座舱停留 + 进近段已走秒数累计消耗，34 s 见底，
 * 留 4% 底数（着陆读数不为 0，像"余量"而不像"断油"）。
 */
export function returnFuelAt(holdSec: number, approachSec: number): number {
  const spent = Math.max(0, holdSec) + Math.max(0, approachSec)
  return Math.max(0.04, Math.min(1, 1 - spent / 34))
}

/**
 * 真实距离（米）→ 舞台摆放距离（世界单位）。
 * 线性压缩 0.42 倍 + 2 单位底距：12 km → 506 单位（月面在前方远处、球缘压着窗口下沿），
 * 100 m → 6.2 单位（着陆台占窗口下半），20 m → 2.84 单位（贴着窗下沿）。
 * 真实 1:1 会把 12 km 摆到 1200 单位（超出站内相机 far=1200，且着陆台永远是个像素点）。
 */
export function returnVisualDistance(rangeMeters: number): number {
  const r = Math.max(RETURN_RANGE_TOUCH, Math.min(RETURN_RANGE_START, rangeMeters))
  return 2.0 + (r / 10) * 0.42
}

/** 着陆区在舞台（= 座舱座椅局部系）里的位置：沿视线基准方向摆放 */
export function returnZonePos(rangeMeters: number): [number, number, number] {
  const d = returnVisualDistance(rangeMeters)
  return [RETURN_SIGHT[0] * d, RETURN_SIGHT[1] * d, RETURN_SIGHT[2] * d]
}

export interface ReturnDockingPose {
  /** 着陆器原点（机身底部）离着陆面的高度（世界单位；LANDER_TOUCH_Y = 已触地） */
  landerY: number
  /** 反推节流 0..1（末段收油） */
  throttle: number
  /** 月尘 / 反推光晕包络 0..1 */
  dust: number
  /** 月尘面片缩放（世界单位边长） */
  dustScale: number
  /** 舱外机位（相对着陆区中心） */
  camPos: [number, number, number]
  /** 机位注视点（相对着陆区中心） */
  camLook: [number, number, number]
  /** 焦段（°） */
  fov: number
}

const DOCK_LANDER_START_Y = 5.4
const DOCK_CAM_FROM: [number, number, number] = [9.6, 4.3, 12.6]
const DOCK_CAM_TO: [number, number, number] = [7.8, 2.7, 10.2]
const DOCK_LOOK_FROM: [number, number, number] = [0.3, 3.4, 0]
const DOCK_LOOK_TO: [number, number, number] = [0.0, 1.5, 0]
const DOCK_FOV_FROM = 42
const DOCK_FOV_TO = 36

/**
 * DOCKING 段（7 s，progress 0..1）的舱外机位姿态：
 *   · 着陆器 5.4 → 0.62 单位（54 m → 触地），末 12% 收油（throttle 1 → 0）
 *   · 月尘包络 0.45 之后起尘、0.88 见顶、触地时回落到 0.3
 *   · 机位从 (9.6,4.3,12.6) 缓推到 (7.8,2.7,10.2)，焦段 42° → 36°（越收越紧）
 */
export function returnDockingAt(progress: number): ReturnDockingPose {
  const p = clamp01(progress)
  const k = smooth01(p)
  const landerY = lerp(DOCK_LANDER_START_Y, LANDER_TOUCH_Y, k)
  const throttle = p < 0.88 ? 1 : 1 - smooth01((p - 0.88) / 0.12)
  let dust: number
  if (p < 0.45) dust = 0
  else if (p < 0.88) dust = smooth01((p - 0.45) / 0.43)
  else dust = 1 - 0.7 * smooth01((p - 0.88) / 0.12)
  const dustScale = lerp(2.6, 13.5, k)
  const camPos: [number, number, number] = [
    lerp(DOCK_CAM_FROM[0], DOCK_CAM_TO[0], k),
    lerp(DOCK_CAM_FROM[1], DOCK_CAM_TO[1], k),
    lerp(DOCK_CAM_FROM[2], DOCK_CAM_TO[2], k),
  ]
  const camLook: [number, number, number] = [
    lerp(DOCK_LOOK_FROM[0], DOCK_LOOK_TO[0], k),
    lerp(DOCK_LOOK_FROM[1], DOCK_LOOK_TO[1], k),
    lerp(DOCK_LOOK_FROM[2], DOCK_LOOK_TO[2], k),
  ]
  return { landerY, throttle, dust, dustScale, camPos, camLook, fov: lerp(DOCK_FOV_FROM, DOCK_FOV_TO, k) }
}

/** 返航座舱演出是否可用（目前只有站内月港返航 `station-luna` 接入了舞台） */
export function returnStageEnabled(route: string | null | undefined): boolean {
  return route === 'station-luna'
}

/** 返航舞台应在哪些状态可见（座舱 / 进近 / 舱外着陆机位；白幕换景后不可见） */
export function returnStageVisible(gs: string, route: string | null | undefined): boolean {
  if (!returnStageEnabled(route)) return false
  return gs === 'ROCKET_COCKPIT' || gs === 'ROCKET_APPROACH' || gs === 'ROCKET_DOCKING'
}