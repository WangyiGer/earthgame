import * as THREE from 'three'
import { APPROACH_START, DOCK_RANGE } from './approach'

/**
 * 阶段 BG · 交会接近段「对准机动」（纯函数）
 * ================================================================
 * 背景：交会段（ROCKET_APPROACH，约 12 秒）里站体一直摆在座椅正前方 ——
 * 实拍 364→618 是一组完全同心的同心圆放大：读起来像对着图纸做 dolly zoom，
 * 没有「飞船在飞、在修姿态」的体感。真实交会：进场时目标略偏在舷窗一侧，
 * 乘员/自驾用 RCS 一边合拢距离、一边把对接港拉进十字准星；最后几百米
 * 只剩姿态保持的小幅漂移（极限环），进 100 m 窗口前严格对正。
 *
 * 这里只算**角度**（站心相对座椅前向的偏角，rad；+yaw = 偏右，+pitch = 偏上）：
 *   u = clamp(ln(range / DOCK_RANGE) / ln(APPROACH_START / DOCK_RANGE), 0, 1)
 *   yawMain   = ALIGN_YAW_START   × u²
 *   pitchMain = ALIGN_PITCH_START × u²
 * 主偏移按**对数距离**衰减：12 km→500 m 一路可见「目标滑向准星」，500 m 内已 <1°；
 * u² 让收拢更快，到 100 m 窗口时严格为 0（对接段起拍构图与 BF 完全一致）。
 *
 * 极限环抖动（末段）：包络 e = smoothstep((range − DOCK_RANGE) / HUNT_FADE, 0, 1)，
 * range ≤ DOCK_RANGE 严格为 0；range ≥ DOCK_RANGE + HUNT_FADE 满幅。
 * 双轴不同周期（3.1 s / 2.3 s、相位错开）→ 没有可察觉的循环节拍，
 * 读作「姿态保持的轻微漂移」，到窗口边沿平滑收敛。
 *
 * 为什么不在站体局部做旋转而是角度：ApproachTarget 把角度换算成
 * 「tan(θ) × 视线距离」的横向位置偏移（沿座椅 right / up），两轴互相独立、
 * 不引入额外 roll，站体仍以 lookAt(seatPos) 正对飞船 —— 港口朝向不变。
 */

/** 起始水平偏角（rad）：站体在舷窗中线右侧 8° */
export const ALIGN_YAW_START = (8 * Math.PI) / 180
/** 起始垂直偏角（rad）：站体在舷窗中线之上 4.5° */
export const ALIGN_PITCH_START = (4.5 * Math.PI) / 180
/** 主偏移衰减幂次（u^power）：越大前段收得越快 */
export const ALIGN_POWER = 2
/** 极限环抖动：水平 / 垂直幅值（rad） */
export const HUNT_YAW = (0.8 * Math.PI) / 180
export const HUNT_PITCH = (0.6 * Math.PI) / 180
/** 极限环抖动：从满幅线性收敛到 0 的距离跨度（米）：range 从 DOCK_RANGE+420 → DOCK_RANGE */
export const HUNT_FADE = 420
/** 极限环抖动：两轴周期（秒，互不成整数比）与相位 */
export const HUNT_PERIOD_YAW = 3.1
export const HUNT_PERIOD_PITCH = 2.3
export const HUNT_PHASE_YAW = 0.7
export const HUNT_PHASE_PITCH = 2.1

export interface ApproachAlign {
  /** 站心水平偏角（rad，正 = 偏右）：主对准 + 极限环抖动 */
  yaw: number
  /** 站心垂直偏角（rad，正 = 偏上）：主对准 + 极限环抖动 */
  pitch: number
  /** 主对准分量（不含极限环抖动），验收/探针用 */
  yawMain: number
  pitchMain: number
}

/** 便利对象：给每帧复用一个输出容器（避免 useFrame 里分配） */
export function makeApproachAlign(): ApproachAlign {
  return { yaw: 0, pitch: 0, yawMain: 0, pitchMain: 0 }
}

const LN_RATIO = Math.log(APPROACH_START / DOCK_RANGE)

/**
 * 交会距离 range（米，与 approach.range 同口径）与交会已持续秒数 t（= approach.t）
 * → 站心角偏移。传入 out 可复用对象；缺省新建。
 * range ≤ DOCK_RANGE 时四个分量严格为 0（对接窗口起严格对正）。
 */
export function approachAlign(
  range: number,
  t: number,
  out: ApproachAlign = makeApproachAlign(),
): ApproachAlign {
  const rc = Number.isFinite(range) ? Math.max(range, DOCK_RANGE) : DOCK_RANGE
  const tc = Number.isFinite(t) ? t : 0
  const u = THREE.MathUtils.clamp(Math.log(rc / DOCK_RANGE) / LN_RATIO, 0, 1)
  // 主对准：u² 衰减（u=1 → 12 km 起始；u=0 → 100 m 窗口）
  const m = Math.pow(u, ALIGN_POWER)
  const yawMain = ALIGN_YAW_START * m
  const pitchMain = ALIGN_PITCH_START * m
  // 极限环抖动包络：窗口内 0、离窗口 ≥HUNT_FADE 米后满幅
  const env = THREE.MathUtils.smoothstep((rc - DOCK_RANGE) / HUNT_FADE, 0, 1)
  // 完全收敛时显式写 +0（避免 -0 混进快照/断言，也让调用方能用 !== 0 跳过整段）
  if (env === 0) {
    out.yaw = yawMain + 0
    out.pitch = pitchMain + 0
    out.yawMain = yawMain + 0
    out.pitchMain = pitchMain + 0
    return out
  }
  out.yawMain = yawMain
  out.pitchMain = pitchMain
  out.yaw = yawMain + HUNT_YAW * env * Math.sin((2 * Math.PI * tc) / HUNT_PERIOD_YAW + HUNT_PHASE_YAW)
  out.pitch = pitchMain + HUNT_PITCH * env * Math.sin((2 * Math.PI * tc) / HUNT_PERIOD_PITCH + HUNT_PHASE_PITCH)
  return out
}