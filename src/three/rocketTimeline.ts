/**
 * 登舰 → 飞行 → 座舱 → 跨场景 的时间轴常量与公共时钟。
 *
 * 为什么需要公共时钟：
 *   火箭位移（LunarRocket）与过场相机（RocketSequence）必须读同一个 t0。
 *   如果各用各的 useRef 计时，两者会在帧间互相甩开，表现为"相机跟不上火箭"。
 */
export const BOARD_DURATION = 1.5
/**
 * 飞行段时长（**仅空间站穿梭机使用**）。
 * 月面火箭改走"高度触发 → 座舱移交"的分支，不再按固定秒数切场景，
 * 见 `rocket/cockpit.ts` 与 `RocketSequence` 的状态机。
 */
export const FLIGHT_DURATION = 9.0
/** 进入 SCENE_TRANSITION 后保持全白遮罩的时长（给目标场景挂载留时间） */
export const TRANSITION_HOLD = 0.6

/** 火箭模型内预设的空节点：相机挂载点 / 视线目标点 */
export const ROCKET_MOUNT = 'RocketCameraMount'
export const ROCKET_LOOK = 'RocketCameraLook'

/**
 * `cut`：主发动机关机（MECO）时的飞行秒数。
 * 移交座舱时写入，位移曲线在这里被冻结（飞船转入滑行），
 * 尾焰则按 `mecoFade()` 在 0.45s 内收干净。
 */
export const launchClock: { t0: number | null; cut: number | null } = { t0: null, cut: null }

/** 自登舰开始经过的秒数（未开始为 0） */
export function launchElapsed(now: number): number {
  return launchClock.t0 === null ? 0 : now - launchClock.t0
}

/** 自点火（登舰过渡结束）经过的秒数，用于尾焰/粒子等"按真实时间推进"的量 */
export function launchFlightTime(now: number): number {
  if (launchClock.t0 === null) return 0
  return Math.max(0, now - launchClock.t0 - BOARD_DURATION)
}

/** 位移用的飞行秒数：MECO 之后冻结（否则座舱段箭体会一路飞到地形盘外面） */
export function liftTime(t: number): number {
  return launchClock.cut === null ? t : Math.min(t, launchClock.cut)
}
