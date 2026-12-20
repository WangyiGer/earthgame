/**
 * 升空段俯仰程序（重力转弯 / pitch-over）
 * ================================================================
 * 原先月面火箭是"直上直下"的：箭体沿世界 +Y 垂直爬升，宽景里读作
 * 电梯而不是运载火箭。真实运载火箭离塔后就要开始程序转弯：
 * 推力方向逐渐偏离铅垂线，速度向量随之倒向航向，箭体沿着一条
 * 渐渐放平的弧线飞出去（gravity turn）。观众对"火箭发射"的
 * 视觉记忆里，最标志性的一笔就是升空后那一下缓慢而坚定的"倾倒"。
 *
 * 本模块只做两件事，全部是**飞行秒数 t 的纯函数**（t 与
 * `rocketLiftAt` / `separation.ts` 同一口径：登舰过渡结束为 0）：
 *   1) `pitchAt(t)`      —— 箭体纵轴偏离铅垂线的角度（弧度），
 *                           smoothstep 起、smoothstep 收，到位后保持；
 *   2) `downrangeAt(t)`  —— 下程水平位移（世界单位）=
 *                           ∫ v(t)·sinθ(t) dt，与 `rocketLiftAt(t)` 的
 *                           竖直高度合成一条渐渐放平的弧线。
 *
 * 方向：`PITCH_DIR` 为单位向量 [dx, dz]（世界 XZ 平面），朝 -Z。
 *   - 宽景机位在发射台 +X/+Z 外侧，屏幕右 = (+X, −Z)：箭体向右前方倾倒、渐远；
 *   - 座舱舷窗朝 -Z（`COCKPIT_LOOK`）：俯仰是绕世界 X 轴（见 `PITCH_AXIS`）的
 *     纯抬头/低头、**不带滚转**——切进座舱时月平线保持水平，只是视线更俯向
 *     地面，读作"月面在脚下退远"。
 *
 * 冻结：`LunarRocket` 用 `liftTime(flightT)` 取 t，MECO（`launchClock.cut`）
 * 之后 t 封顶 → 俯仰角与下程位移一并冻结，箭体以固定姿态滑行，
 * 与竖直位移同一口径（不会出现"位移停了、姿态还在慢慢倒"的脱节）。
 */
import { rocketLiftAt } from '../lunarLaunch'

/** 开始程序转弯（飞行秒）：离塔后、宽景段前半程仍保持垂直爬升 */
export const PITCH_START = 1.5
/** 俯仰程序到位（飞行秒）：此后保持 PITCH_MAX 直到滑行段结束 */
export const PITCH_END = 7.2
/** 最大俯仰角（弧度）≈ 50°：MECO 之后一直保持到进舱 */
export const PITCH_MAX = (50 * Math.PI) / 180
/** 下程方位（世界 XZ 平面单位向量）—— −Z */
export const PITCH_DIR: readonly [number, number] = [0, -1]
/**
 * 俯仰旋转轴（世界系单位向量）：`UP × PITCH_DIR = (dz, 0, −dx)`。
 * 绕它右手旋转 +θ 时 `a × UP = PITCH_DIR`（Rodrigues）→ 纵轴 +Y 倒向下程方向。
 * 代入 PITCH_DIR=(0,−1) 得 (−1, 0, 0)：绕世界 −X 轴转 θ 把 +Y 倒向 −Z。
 */
export const PITCH_AXIS: readonly [number, number, number] = [PITCH_DIR[1], 0, -PITCH_DIR[0]]

/** 箭体纵轴相对铅垂线的俯仰角（弧度）。t≤PITCH_START 为 0，t≥PITCH_END 为 PITCH_MAX */
export function pitchAt(t: number): number {
  if (!(t > PITCH_START)) return 0
  if (t >= PITCH_END) return PITCH_MAX
  const u = (t - PITCH_START) / (PITCH_END - PITCH_START)
  return PITCH_MAX * u * u * (3 - 2 * u)
}

/** 竖直速度：d(rocketLiftAt)/dt（世界单位/秒）；离地前为 0 */
export function riseSpeedAt(t: number): number {
  if (t < 1.25) return 0
  return 1.4 * (t - 1.25) + 1.3
}

// ---- 下程位移数值积分表（模块加载时算一次，运行时 O(1) 查表 + 线性插值） ----
// TABLE[i] = downrangeAt(i · STEP)。梯形法取区间中点速度，STEP=0.01s 截断误差可忽略。
const STEP = 0.01
const STEPS = Math.round(PITCH_END / STEP)
const TABLE = new Float64Array(STEPS + 1)
{
  let acc = 0
  for (let i = 1; i <= STEPS; i++) {
    const tm = (i - 0.5) * STEP
    acc += riseSpeedAt(tm) * Math.sin(pitchAt(tm)) * STEP
    TABLE[i] = acc
  }
}
const DR_AT_END = TABLE[STEPS]

/**
 * 下程水平位移（世界单位，沿 PITCH_DIR）。
 * · t ≤ PITCH_START：0；
 * · (PITCH_START, PITCH_END)：查积分表（线性插值）；
 * · t ≥ PITCH_END：俯仰角恒定 → 水平速度 = 竖直速度 × sin(PITCH_MAX)，
 *   位移增量直接由高度差换算（解析式，与竖直曲线永远同口径）。
 */
export function downrangeAt(t: number): number {
  if (!(t > PITCH_START)) return 0
  if (t < PITCH_END) {
    const x = t / STEP
    const i0 = Math.min(STEPS - 1, Math.floor(x))
    const f = x - i0
    return TABLE[i0] + (TABLE[i0 + 1] - TABLE[i0]) * f
  }
  return DR_AT_END + Math.sin(PITCH_MAX) * (rocketLiftAt(t) - rocketLiftAt(PITCH_END))
}

/** 俯仰到位时刻的下程位移（供校验/探针使用） */
export const DOWNRANGE_AT_PITCH_END = DR_AT_END