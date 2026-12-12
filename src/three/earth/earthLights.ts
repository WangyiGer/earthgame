/**
 * 地球灯光状态总线（F3）
 * ---------------------------------------------------------------------------
 * 纯表现层共享状态：不进入 Zustand、不进存档。
 * 万机点火演出期间，环境城市灯光 / 玩家基地灯火 / 泛光 / 相机震动
 * 都要跟着同一条曲线走，所以用模块级可变对象做“帧级广播”。
 *
 *   blackout 0→1：全球断电（2 秒内熄灭）
 *   ripple   0→1：从发动机位置向外扩散的点亮波前
 *   ignition 0→1：复亮后的蓝白强度
 *   flash    0→1：屏幕级闪光（PostFX 直接加到 Bloom intensity）
 */

export const earthLights = {
  blackout: 0,
  ripple: 0,
  ignition: 0,
  flash: 0,
}

/** 点火波前的原点（地球本地坐标方向）：lon 90° / lat 0°，与主发动机阵列同侧 */
export const IGNITION_ORIGIN_LON = Math.PI / 2
export const IGNITION_ORIGIN_LAT = 0

/** 经纬度到点火原点的角距离，归一化到 0..1（0=原点，1=对跖点） */
export function ignitionDelay(lon: number, lat: number): number {
  const c =
    Math.sin(lat) * Math.sin(IGNITION_ORIGIN_LAT) +
    Math.cos(lat) * Math.cos(IGNITION_ORIGIN_LAT) * Math.cos(lon - IGNITION_ORIGIN_LON)
  return Math.acos(Math.min(1, Math.max(-1, c))) / Math.PI
}

export const smoothstep01 = (t: number) => {
  const x = Math.min(1, Math.max(0, t))
  return x * x * (3 - 2 * x)
}
