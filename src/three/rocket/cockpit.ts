import * as THREE from 'three'
import { SEP_FIRE } from './separation'

/**
 * 阶段 C · 座舱移交（控制权从"过场机位"交给玩家）
 * ================================================================
 * 移交判据、落座时长、舱内朝向、遥测读数全部集中在这里，
 * 由三个组件共用同一份口径：
 *   - RocketSequence：判定移交时机、把 gameState 推到 ROCKET_COCKPIT
 *   - CockpitView   ：把相机挂到舱内锚点、平滑落座、接管鼠标视线
 *   - CockpitHud    ：读 `cockpitTelemetry` 显示仪表
 *
 * 为什么用"高度阈值 + 时间兜底"两条判据：
 *   高度是设计意图（脱离稠密段），但 `rocketLiftAt` 是可调曲线，
 *   一旦有人改曲线，纯高度判据就可能永远触发不了（序列卡死）。
 *   所以再加一条"分离后 N 秒"的兜底。
 */

/** 移交高度（世界单位，相对发射台）。1 单位 ≈ 10 m，72 ≈ 720 m。
 *  原 58 在分离后仅约 3.5 秒就把镜头切进座舱，发射台还没缩成远处的小点；
 *  抬到 72 后第三视角能完整看完"分离 → 一级坠回 → 二级爬升 → 月面退远"。 */
export const COCKPIT_ALT = 72
/** 兜底判据：分离完成后再过这么多秒，无论高度都移交 */
export const COCKPIT_AFTER_SEP = 7.2
/** 从外部跟拍机位"落座"到座椅上的时长 */
export const COCKPIT_BLEND = 1.25
/** 座舱段最长停留（秒）：到点自动转入交会接近段，防止玩家把过场无限挂起 */
export const COCKPIT_HOLD = 12
/** 场景单位 → 米（HUD 读数用；箭体 10.5 单位 ≈ 105 m 的重型登月火箭） */
export const UNIT_METERS = 10
/** 舱内锚点缺失时的兜底座椅位置（二级箱体中部，半径 0.9 的筒身里） */
export const COCKPIT_SEAT: [number, number, number] = [0, 6.3, 0]
/** 模型内的座舱锚点空节点名（与 `build_lunar_rocket.py` 的 ANCHORS 一致） */
export const COCKPIT_MOUNT = 'CockpitMount'
/**
 * 座椅朝向（二级箱体局部空间，+Y 是飞行方向）：
 * 略偏一侧（+X）、略俯视（-Y），主要朝 -Z。
 * 朝 -Z 是因为地球悬在 [14,18,-60] —— 舷窗外正好是"满地"，
 * 略微俯视让月平线与地球同时入画；纯水平只能看到星空。
 */
export const COCKPIT_LOOK = new THREE.Vector3(0.12, -0.26, -0.96).normalize()
/** 相机落座后允许的转头范围（相对座椅朝向） */
export const COCKPIT_YAW_LIMIT = 1.85
export const COCKPIT_PITCH_MIN = -0.95
export const COCKPIT_PITCH_MAX = 0.85
/**
 * §BH 交会/对接段（地球轨道）标称轨道读数：
 * 白闪转场后已在地球轨道（站内遥测屏 `StationInteriorFX` 同口径：
 * `ALT 412.5 km ▸ NOMINAL` / `VEL 7.66 km/s`），HUD 的 ALT 不再沿用月面高度。
 */
export const ORBIT_ALT_KM = 412.5
export const ORBIT_VEL_KMS = 7.66

/** 移交判据 */
export function cockpitReady(lift: number, flightT: number): boolean {
  return lift >= COCKPIT_ALT || flightT >= SEP_FIRE + COCKPIT_AFTER_SEP
}

/**
 * 相机是否仍在舱内（座舱段 + 交会接近段共用同一台相机）。
 * 交会段玩家还要转头看空间站、按 E 锁定，所以**不能**在进 APPROACH 时把相机摘回场景根，
 * 否则镜头会从座椅弹到箭体原点。只有 DOCKING 才交回舱外机位。
 */
export function cockpitOwnsState(gs: string): boolean {
  return gs === 'ROCKET_COCKPIT' || gs === 'ROCKET_APPROACH'
}

/**
 * §BJ 回舱延续判定：由上一帧的 gameState 决定这次 enter() 是否延续上次的
 * 座舱停留计时（hold）与视线（yaw/pitch）。
 *
 * 只有「EVA_WALK → ROCKET_COCKPIT」（F 出舱后 F 回舱）延续 —— 出舱只是出去转一圈，
 * 回来仍坐在同一段滑行里：不重新计 12 s 停留、不把玩家视线掰回正前方，只重做
 * 1.25 s 的落座过渡。其余入口路径（ROCKET_FLIGHT 移交 / 交会返回 / 新一轮发射）
 * 一律从零开始，与旧行为一致。
 */
export function cockpitEnterResumes(gs: string, prevGs: string | null): boolean {
  return gs === 'ROCKET_COCKPIT' && prevGs === 'EVA_WALK'
}

/**
 * 主发动机关机（MECO）淡出系数。
 * 移交瞬间主机被切断：尾焰要在 ~0.45s 内收干净，
 * 否则座舱里透出舷窗外还能看到"自己屁股后面还在喷火"。
 * 注意 t 用的是**未封顶**的飞行秒数 —— MECO 之后动力段曲线冻结（位移改由
 * `coastAt` 的抛体滑行接管），封顶后的 t 永远等于 cut，淡出进度就永远算不出来。
 */
export function mecoFade(t: number, cut: number | null): number {
  if (cut === null) return 1
  const dt = t - cut
  if (dt <= 0) return 1
  return Math.max(0, 1 - dt / 0.45)
}

const tmpMatrix = new THREE.Matrix4()
const tmpAim = new THREE.Vector3()
const UP = new THREE.Vector3(0, 1, 0)

/**
 * 座椅坐标系（**二级组局部空间**）：位置来自模型里的 `CockpitMount` 空节点，
 * 朝向由 `COCKPIT_LOOK` 决定 —— 位置跟着模型走，朝向留在代码里（改视线不用重建 GLB）。
 *
 * 两个组件（相机、舱体几何）都调这个函数，保证"人坐在自己搭的舱里"，
 * 不会出现相机在座椅上、舱体偏半个身位的情况。
 */
export function cockpitFrame(
  stage2: THREE.Object3D,
  mount: THREE.Object3D | null,
  outPos: THREE.Vector3,
  outQuat: THREE.Quaternion,
): void {
  if (mount) {
    stage2.updateWorldMatrix(true, false)
    mount.getWorldPosition(outPos)
    stage2.worldToLocal(outPos)
  } else {
    outPos.set(COCKPIT_SEAT[0], COCKPIT_SEAT[1], COCKPIT_SEAT[2])
  }
  // Matrix4.lookAt 让 -Z 指向目标；Object3D.lookAt 对普通对象是 +Z，会正好反 180°
  tmpAim.copy(outPos).add(COCKPIT_LOOK)
  tmpMatrix.lookAt(outPos, tmpAim, UP)
  outQuat.setFromRotationMatrix(tmpMatrix)
}

/** HUD 每秒读一次的遥测快照（由 CockpitView 每帧写入，走可变对象避免 React 每帧重渲染） */
export interface CockpitTelemetry {
  active: boolean
  /** 高度（米） */
  altitude: number
  /** 上升速度（米/秒） */
  speed: number
  /** 推进剂余量 0..1 */
  fuel: number
  /** 推力百分比 0..100 */
  thrust: number
  /** 起飞后经过的秒数 */
  flightT: number
  /** 距离自动交会对接还剩多少秒 */
  holdLeft: number
  /** 舷窗视线是否已被玩家接管（指针锁定） */
  locked: boolean
  /** 落座过渡是否还在进行 */
  blending: boolean
}

export const cockpitTelemetry: CockpitTelemetry = {
  active: false,
  altitude: 0,
  speed: 0,
  fuel: 1,
  thrust: 0,
  flightT: 0,
  holdLeft: 0,
  locked: false,
  blending: false,
}
