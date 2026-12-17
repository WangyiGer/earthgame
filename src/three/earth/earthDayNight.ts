import * as THREE from 'three'

/**
 * 地球昼夜 · 相位 → 太阳方位映射（P1-6）
 * ---------------------------------------------------------------------------
 * 时间源口径（src/game/engine.ts `isDaytime`，types.ts `phases` 注释）：
 *   `phases.earth` ∈ [0,1) 独立循环推进；**[0, 0.5) 昼，[0.5, 1) 夜**。
 * 本模块只做纯数学映射，不读 store / DOM / React，便于探针复用同一套口径。
 *
 * 太阳方位（世界空间；地球根 group 自转极慢 0.004/帧，主光挂 scene 层取固定方向即可）：
 *   - 昼半周期 p∈[0,0.5)：t=p/0.5，t=0 日出（地平）、t=0.5 正午（抬到 SUN_POSITION
 *     方向，与可见日面 / 既有大气辉光同向）、t=1 日落（地平）；
 *   - 夜半周期 p∈[0.5,1)：t=(p-0.5)/0.5，太阳落到地平以下（负高度角），方位延续，
 *     背阳半球为夜侧，夜灯按 dot(sunDir, worldNormal) 掩码显现。
 */

/** 正午太阳方向（斜上方 35°，与 earthSunDir(0.25) 对齐） */
/**
 * 电影取景用「正午光向」：旧口径沿用 SUN_POSITION（x、z 均为负），
 * 从默认轨道机位 (0, y, +z) 看过去太阳在地球背面 —— 正午相位也会看到夜面。
 * 这里独立定义正午方向：相机前上方偏左来光，形成 3/4 受光面 + 右下晨昏线。
 */
const NOON_RIG = new THREE.Vector3(-0.55, 0.42, 0.72).normalize()
/** 白昼太阳方位扫描：从晨侧偏前（-1.85 rad）扫到昏侧（+0.35 rad），正午落在 -0.75 rad（更侧向的 3/4 受光，云层与陆地起伏更立体） */
const DAY_PHI0 = -1.85
const DAY_SWEEP = 2.2

/**
 * 由相位求太阳单位方向（世界空间）。返回写入 out，避免每帧分配。
 *
 * 白昼半周期：太阳从左侧地平升到 35° 再落到右侧地平（方位 -1.4 → +0.8 rad，相机 +Z 一侧受光）；
 * 黑夜半周期：太阳绕到地球背面（方位 +0.8 → -1.4+2π，午夜正好在 z<0 的背侧并沉降到 -30°），
 * 默认轨道机位 (0, y, +z) 在夜半周期能看到完整夜面、城市灯带与万机喷流。
 */
export function earthSunDir(phase: number, out: THREE.Vector3 = new THREE.Vector3()): THREE.Vector3 {
  const p = ((phase % 1) + 1) % 1
  const day = p < 0.5
  const t = day ? p / 0.5 : (p - 0.5) / 0.5
  // 高度角（弧度）：昼 0→35°→0；夜沉到地平以下（约 -30°，留微弱冷色反光）
  const elev = Math.sin(Math.PI * t) * (day ? 0.62 : -0.52)
  // 方位角连续绕行一周：白昼半周期只扫 DAY_SWEEP，黑夜半周期绕过背面补完 2π
  const phi = day
    ? DAY_PHI0 + DAY_SWEEP * t
    : DAY_PHI0 + DAY_SWEEP + (Math.PI * 2 - DAY_SWEEP) * t
  out.set(Math.sin(phi) * Math.cos(elev), Math.sin(elev), Math.cos(phi) * Math.cos(elev))
  return out.normalize()
}

/**
 * 主光 / 大气辉光 / 城灯点阵共用的世界太阳方向（模块级可变持有者）。
 * ---------------------------------------------------------------------------
 * 上一轮主光与地表夜灯掩码已接相位；大气 shader 与城灯点阵此前仍各自写死
 * `SUN_POSITION`，形成第三、第四处方向来源。这里把相位映射结果存进同一个
 * 共享向量：场景层每帧 `syncSharedSunDir(phase)` 推进，消费方直接引用该向量
 * （uniform `value` 传引用即可，无需逐帧拷贝），保证多视角下受光半球、辉光
 * 分区、夜灯熄灭三处严格对齐。
 */
export const SHARED_SUN_DIR = new THREE.Vector3(NOON_RIG.x, NOON_RIG.y, NOON_RIG.z).normalize()

/** 用当前相位推进共享太阳方向；返回 SHARED_SUN_DIR 便于链式读取。 */
export function syncSharedSunDir(phase: number): THREE.Vector3 {
  return earthSunDir(phase, SHARED_SUN_DIR)
}

/**
 * 夜灯昼夜掩码开关（可回滚）：
 *   默认开启；URL 带 `?nightMask=0` 关闭 → 夜灯恢复旧行为（全半球恒亮），便于对比回滚。
 */
export const NIGHT_MASK_ENABLED =
  typeof window !== 'undefined' &&
  new URLSearchParams(window.location.search).get('nightMask') !== '0'

/**
 * 昼→夜掩码系数：sunDot = dot(sunDir, worldNormal)。
 *   sunDot ≥  0.12 → 昼侧，系数 0（夜灯熄灭，不漏灯）；
 *   sunDot ≤ -0.12 → 夜侧，系数 1（夜灯正常发光）；
 *   之间为晨昏线平滑过渡（smoothstep），避免硬切亮边。
 */
export function nightMaskFactor(sunDot: number): number {
  const t = THREE.MathUtils.clamp((0.12 - sunDot) / 0.24, 0, 1)
  return t * t * (3 - 2 * t)
}
