import * as THREE from 'three'
import { UNIT_METERS } from './cockpit'

/**
 * 阶段 D · D2 交会 / 对接（ROCKET_APPROACH → ROCKET_DOCKING）
 * ================================================================
 * 这里只有一份状态：`approach`。距离倒数、接近率、复飞、对接进度全从它推导，
 * 三个消费方共用同一口径：
 *   - ApproachTarget：按 range 摆放空间站（**距离是算出来的，不是演出曲线**）
 *   - CockpitHud       ：读 `approachSnapshot()` 显示距离/锁定提示
 *   - DockingCamera    ：对接结束时推进 SCENE_TRANSITION
 *
 * 为什么自己写动力学而不写一条 range = f(t) 曲线：
 *   曲线无法表达"复飞"。玩家错过泊位时，飞船要**真的**先冲过去、距离变大，
 *   再重新建立接近；用状态 + 速率积分，复飞只是把速度取反，逻辑不用重写。
 *   精度不重要 —— 这是游戏，但方向、单调性和"错过就真的错过"必须真实。
 *
 * 单位：`range` 是米（HUD 直读），摆放时除以 `UNIT_METERS` 换成世界单位。
 */

/** 交会起始距离（米）。§201 站体 10.5 km 直径，12 km 起始站在巨构之外，
 * HUD 读作 "12.00 km"——起始张角约 48°（站体已占舷窗大半） */
export const APPROACH_START = 12000
/** 对接窗口：距离小于此值才允许按 E 锁定（用户口径 100 m） */
export const DOCK_RANGE = 100
/** 对接演出最终距离（米）：站面停在船头前约 2 个单位 */
export const DOCK_TOUCH = 20
/** 对接演出时长（秒） */
export const DOCKING_DURATION = 7.0
/** 接近率下限/上限（米/秒）。上限 2500 只在最初数秒出现（12 km 快速收拢） */
export const APPROACH_SPEED_MIN = 3
export const APPROACH_SPEED_MAX = 2500
/**
 * 接近率控制增益：rate ≈ −range × gain（越近越慢，最后是"爬"上去的）。
 * 这个值同时决定了**时间分配**：窗口前 ln(12000/100)/g ≈ 14.6 s，窗口内 ln(100/16)/g ≈ 5.7 s。
 * 调它等于同时调"多久能对接"和"窗口开多久"，不要单独改某一个。
 */
export const APPROACH_GAIN = 0.32
/** 距离过远时按 E 的拒绝提示保持时长（秒） */
export const REJECT_HOLD = 1.6

/* ── T2-12 伪轨道变轨（transfer 段）─────────────────────────────────────────
 * 交会不再是"一进来就全自动收拢"：先经一段**玩家可推进/反推**的转移窗口，
 * 不点火则船带着接近动量滑行、减速、回落（range 先降后升）；正确推进则持续
 * 收拢、提前转入 closing（交会提前）。转移窗口封顶 TRANSFER_DURATION，
 * 到点无条件转 closing（兜底 A：不点火也绝不会被卡死，只是交会变晚）。
 * 单位与 closing 一致：range 米、rate 米/秒（负=接近）。
 * ───────────────────────────────────────────────────────────────────── */
/** 转移段自然漂移率（米/秒，正=远离）：不点火时船相对站"往回落"的稳态速率 */
export const TRANSFER_DRIFT = 80
/** 玩家主推/反推的速率（米/秒）：W 注入 -BURN（收拢），S 注入 +BURN（远离） */
export const TRANSFER_BURN = 200
/** 转移段 rate 向 vTarget 收敛的速率（1/秒）。取小让"继承的接近动量"能撑几秒再回落 */
export const TRANSFER_LAMBDA = 0.5
/** 转移窗口封顶（秒）：到点自动转 closing（兜底 A，不点火也不会卡死） */
export const TRANSFER_DURATION = 10
/** 转移段一旦收拢到该距离（米）就提前转 closing：点火好 = 更早进收尾 = 交会提前 */
export const TRANSFER_TO_CLOSING_RANGE = 400
/**
 * T2-12 一行回滚开关（方案 §5）：置 false 即跳过 transfer 段，交会回到
 * 「一进来就全自动 closing」的现状。不碰状态机 / 相机 / 存档，关闭后
 * burnIntent 也不再被消费（setBurnIntent 只在 transfer 段生效）。
 */
export const ENABLE_TRANSFER = false

export type ApproachMode = 'idle' | 'transfer' | 'closing' | 'abort' | 'docking' | 'docked'
/** 玩家推进意图（仅 transfer 段生效）：prograde 主推收拢 / retro 反推远离 / none 无 */
export type BurnIntent = 'none' | 'prograde' | 'retro'

interface ApproachState {
  mode: ApproachMode
  /** 距空间站对接环的距离（米） */
  range: number
  /** 接近率（米/秒，负值=正在接近） */
  rate: number
  /** 复飞时的横向偏移（世界单位），让空间站从舷窗侧面"飘过去" */
  lateral: number
  /** 当前模式已持续秒数 */
  t: number
  /** 已经复飞过几次（HUD 显示 ATTEMPT） */
  attempts: number
  /** 对接进度 0..1 */
  progress: number
  /** 按 E 被拒的提示剩余秒数 */
  reject: number
  /** 本轮最小距离（用于复飞判定与验收） */
  minRange: number
  /** 对接开始时的距离 */
  dockStart: number
  /** 玩家推进意图（仅 transfer 段消费；由 CockpitView 经 setBurnIntent 写入） */
  burn: BurnIntent
}

export const approach: ApproachState = {
  mode: 'idle',
  range: APPROACH_START,
  rate: 0,
  lateral: 0,
  t: 0,
  attempts: 0,
  progress: 0,
  reject: 0,
  minRange: APPROACH_START,
  dockStart: 0,
  burn: 'none',
}

/**
 * §BK 把交会状态机复位到初始态（mode='idle'）。
 * 上一次飞行对接完成后 mode 停在 'docked'，RocketSequence 在下一次登舰开始时
 * （ROCKET_BOARDING 起点）调用本函数 —— 否则新一趟飞行在座舱段就能读到上一趟
 * 残留的 'docked'（例如 EVA 回舱兜底 evaReturnState 会误判成「交会已启动」）。
 */
export function resetApproach(): void {
  const a = approach
  a.mode = 'idle'
  a.range = APPROACH_START
  a.rate = 0
  a.lateral = 0
  a.t = 0
  a.attempts = 0
  a.progress = 0
  a.reject = 0
  a.minRange = APPROACH_START
  a.dockStart = 0
  a.burn = 'none'
}

/**
 * 进入交会段：由 CockpitView 在 COCKPIT → APPROACH 那一帧调用。
 * T2-12：先经 **transfer**（玩家可推进的转移窗口），而不是直接 closing。
 * 继承一个接近动量（rate=-APPROACH_SPEED_MAX）：船带着 closing 速度进场，
 * 不点火则该动量被漂移逐渐抵消、range 降到极小值后回落；点火则持续收拢。
 */
export function startApproach(): void {
  const a = approach
  a.range = APPROACH_START
  a.rate = -APPROACH_SPEED_MAX
  a.lateral = 0
  a.t = 0
  a.attempts = 0
  a.progress = 0
  a.reject = 0
  a.minRange = APPROACH_START
  a.dockStart = 0
  a.burn = 'none'
  // ENABLE_TRANSFER=false 一行回滚：跳过玩家转移窗口，直接进全自动 closing（现状行为）。
  if (!ENABLE_TRANSFER) {
    a.mode = 'closing'
    return
  }
  a.mode = 'transfer'
}

/**
 * 写入玩家推进意图（仅 transfer 段生效）。由 CockpitView 的 W/S 键盘态调用；
 * 非 transfer 段一律归零，避免残留意图漏进 closing/abort。
 */
export function setBurnIntent(intent: BurnIntent): void {
  approach.burn = approach.mode === 'transfer' ? intent : 'none'
}


function beginDocking(): void {
  const a = approach
  a.mode = 'docking'
  a.t = 0
  a.progress = 0
  a.dockStart = a.range
}

/** 按 E：返回 ok / far（距离过远，只提示不惩罚）/ busy（正在复飞或已对接） */
export function tryDock(): 'ok' | 'far' | 'busy' {
  const a = approach
  if (a.mode !== 'closing') return 'busy'
  if (a.range > DOCK_RANGE) {
    a.reject = REJECT_HOLD
    return 'far'
  }
  beginDocking()
  return 'ok'
}

/**
 * 推进交会仿真。dt 由调用方夹到 ≤0.25（4fps 取帧时不能把积分步长放大十倍，
 * 否则 4fps 下 range 会一步跨过整个对接窗口）。
 */
export function stepApproach(dt: number): void {
  const a = approach
  if (a.mode === 'idle' || a.mode === 'docked') return
  a.t += dt
  if (a.reject > 0) a.reject = Math.max(0, a.reject - dt)

  if (a.mode === 'transfer') {
    // T2-12 伪轨道变轨：vTarget = 自然漂移 + 玩家推进。
    // 不点火 → rate 收敛到 +TRANSFER_DRIFT（远离），继承的接近动量被抵消，
    //   range 先降后升 = "滑行回落"；点火(W) → rate 收敛到漂移-推力（负），持续收拢。
    const burnTerm = a.burn === 'prograde' ? -TRANSFER_BURN : a.burn === 'retro' ? TRANSFER_BURN : 0
    const vTarget = TRANSFER_DRIFT + burnTerm
    a.rate += (vTarget - a.rate) * (1 - Math.exp(-TRANSFER_LAMBDA * dt))
    a.range = Math.max(0, a.range + a.rate * dt)
    a.lateral = THREE.MathUtils.damp(a.lateral, 0, 2.2, dt)
    a.minRange = Math.min(a.minRange, a.range)
    if (a.range <= TRANSFER_TO_CLOSING_RANGE) {
      // 点火把距离收拢到阈值 → 提前转 closing（交会提前）。rate 保持负值连续过渡。
      a.mode = 'closing'
      a.t = 0
    } else if (a.t >= TRANSFER_DURATION) {
      // 窗口封顶 → 兜底转 closing（A：不点火也不会卡死，只是交会变晚）。
      // 给一个确定的接近速率，避免带着 +漂移率进 closing 造成 range 先涨。
      a.mode = 'closing'
      a.t = 0
      a.rate = -APPROACH_SPEED_MAX * 0.6
    }
  } else if (a.mode === 'closing') {
    const vTarget = -THREE.MathUtils.clamp(a.range * APPROACH_GAIN, APPROACH_SPEED_MIN, APPROACH_SPEED_MAX)
    a.rate += (vTarget - a.rate) * (1 - Math.exp(-1.6 * dt))
    a.range = Math.max(0, a.range + a.rate * dt)
    a.lateral = THREE.MathUtils.damp(a.lateral, 0, 2.2, dt)
    a.minRange = Math.min(a.minRange, a.range)
    // §193 全自动对接（用户裁决：人工对接「太麻烦没有用」）：进入 100m 窗口自动
    // beginDocking，不再需要按 E、永不复飞；回滚方式：git revert 本文件。
    if (a.range <= DOCK_RANGE) beginDocking()
  } else if (a.mode === 'docking') {
    a.progress = Math.min(1, a.t / DOCKING_DURATION)
    const k = THREE.MathUtils.smoothstep(a.progress, 0, 1)
    a.range = THREE.MathUtils.lerp(a.dockStart, DOCK_TOUCH, k)
    a.rate = -(a.dockStart - DOCK_TOUCH) / DOCKING_DURATION
    a.lateral = THREE.MathUtils.damp(a.lateral, 0, 3.2, dt)
    if (a.progress >= 1) a.mode = 'docked'
  }
}

/** HUD / 验收探针用的只读快照（一个对象，避免各处重复算派生量） */
export function approachSnapshot() {
  const a = approach
  const canDock = a.mode === 'closing' && a.range <= DOCK_RANGE
  return {
    mode: a.mode,
    range: a.range,
    rate: a.rate,
    canDock,
    attempts: a.attempts,
    progress: a.progress,
    lateral: a.lateral,
    reject: a.reject,
    /** 本轮最小距离（复飞判据）：e2e 用它断言"确实冲过去了" */
    minRange: a.minRange,
    /** 距离读数：>1 km 用公里，否则用米 */
    text: a.range >= 1000 ? `${(a.range / 1000).toFixed(2)} km` : `${Math.round(a.range)} m`,
    /** 按当前接近率还要多少秒进窗口（rate≥0 时无意义，返回 null） */
    eta: a.rate < -0.5 ? Math.max(0, (a.range - DOCK_RANGE) / -a.rate) : null,
    /** T2-12：当前玩家推进意图（transfer 段 HUD 显示推进方向箭头） */
    burn: a.burn,
    /** T2-12：转移窗口剩余秒数（非 transfer 段为 null） */
    windowLeft: a.mode === 'transfer' ? Math.max(0, TRANSFER_DURATION - a.t) : null,
  }
}

/** 世界单位换算：把米换成 three 里的长度 */
export function metersToUnits(m: number): number {
  return m / UNIT_METERS
}
