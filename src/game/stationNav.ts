/**
 * 站内方位（StationBearingHUD 的纯函数口径，与 DOM / three 无关）
 * ================================================================
 * 输入：目标相对位姿 (dx, dz) 与玩家前向 (forwardX, forwardZ)；
 * 输出：平面距离、相对偏角（右为正，弧度）、以及 5 档扇区文案。
 * 约定与 FirstPersonController 一致：yaw 下前向 = (sin yaw, −cos yaw)。
 */

export interface StationBearing {
  /** 平面直线距离（米） */
  distance: number
  /** 目标在玩家右侧方向上的分量（正 = 右） */
  right: number
  /** 目标在玩家前向方向上的分量（正 = 前） */
  forward: number
  /** 相对偏角（弧度，右为正，范围 (−π, π]） */
  angle: number
}

export function stationBearing(dx: number, dz: number, forwardX: number, forwardZ: number): StationBearing {
  const distance = Math.hypot(dx, dz)
  const right = -forwardZ * dx + forwardX * dz
  const forward = forwardX * dx + forwardZ * dz
  return { distance, right, forward, angle: Math.atan2(right, forward) }
}

/** 偏角 → 扇区文案（阈值 0.35 / 1.2 / 2.2 rad ≈ 20° / 69° / 126°） */
export function bearingSector(angle: number): string {
  const a = Math.abs(angle)
  if (a < 0.35) return '正前方'
  if (a < 1.2) return angle > 0 ? '右前方' : '左前方'
  if (a < 2.2) return angle > 0 ? '右侧' : '左侧'
  return '后方'
}

/** 距离读数：≤ 999 保留 1 位小数，否则截断为 ">999" */
export function formatBearingDistance(distance: number): string {
  return distance > 999 ? '>999' : distance.toFixed(1)
}