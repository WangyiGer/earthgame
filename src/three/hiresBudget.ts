/**
 * 全局高模并发 / 显存预算调度（纯函数模块）
 * ============================================================================
 * 七座用户高模每座各自有 34/44m（u05 36/46m）的单座迟滞；本模块在其上加一层
 * 全局裁决：所有"想升高"的候选按距离优先级排队，先占并发座数上限与三角面预算，
 * 超预算时只降最远的座，最近一座永不拒掉。
 *
 * 约束：
 *  - 不 import DOM / React / three，便于在 node 环境下直接单测；
 *  - 排序稳定：距离升序 → 视角权重降序 → uid 字典序兜底，同输入重复裁决结果一致；
 *  - 预算哨兵：`maxActiveHigh <= 0` / `triBudgetHigh <= 0` 表示该维度不设限，
 *    两项都为 0 时退化为纯单座迟滞行为（回滚口径之一）。
 */

/** 参与全局调度的一座候选（由组件在 260ms 节流 tick 上采集） */
export interface HiresBudgetCandidate {
  /** 建筑实例 uid（设施 uid） */
  uid: string
  /** 建筑 defId（用于审计 / 快照定位） */
  defId: string
  /** 相机到建筑组的世界距离（米） */
  distance: number
  /** 近景高模三角面数 */
  highTris: number
  /** 可选视角权重：越大越优先；缺省按 1 处理 */
  viewWeight?: number
  /** 单座迟滞裁决后，本次是否想升高（在近景带内） */
  wantsHigh: boolean
  /** 当前是否已经挂高模（high-loading / high 均算） */
  currentlyHigh: boolean
}

/** 预算配置；<=0 为"不设限"哨兵 */
export interface HiresBudgetConfig {
  /** 同时常驻高模的座数上限；<=0 不限 */
  maxActiveHigh: number
  /** 高模三角面合计预算；<=0 不限 */
  triBudgetHigh: number
}

/** 被全局预算降级 / 未放行的原因 */
export type HiresDemoteReason =
  /** 已退出单座迟滞带（远景），与预算无关 */
  | 'out-of-range'
  /** 超过并发座数上限 */
  | 'count-cap'
  /** 超过三角面预算 */
  | 'tri-budget'

/** 一次全局裁决的输出 */
export interface HiresBudgetVerdict {
  /** 本次应升高（low → high-loading）的 uid 列表，按优先级排序 */
  promote: string[]
  /** 本次应降级（high/high-loading → low）的 uid 列表 */
  demote: string[]
  /** 最终裁决为高模的 uid 列表，按优先级排序 */
  activeHigh: string[]
  /** 最终高模座数 */
  activeHighCount: number
  /** 最终高模三角面合计 */
  activeHighTris: number
  /** uid → 未放行原因（仅含未进入 activeHigh 的候选） */
  reasons: Record<string, HiresDemoteReason>
}

/**
 * 七座用户高模近景三角面数（与 public/models/user-hires/u01..u07.glb 实测一致）。
 * 低模代理面数见 `user-hires-buildings.ts` 绑定表注释；本表只登记近景高模，
 * 供组件填表、审计断言与文档演算复用。
 */
export const HIRES_HIGH_TRIS: Readonly<Record<string, number>> = {
  luna_massdriver: 1_497_392, // u02
  luna_he3_refinery: 1_493_784, // u03
  luna_fusion: 1_490_168, // u01
  luna_shield: 1_499_456, // u04
  luna_shipyard: 492_884, // u05
  luna_engine: 1_976_816, // u06
  luna_superconductor: 1_988_503, // u07
}

/** 默认全局预算：并发 3 座、三角面合计 450 万（取舍理由见 docs/高模性能-并发与显存-20261127.md） */
export const DEFAULT_HIRES_BUDGET: HiresBudgetConfig = {
  maxActiveHigh: 3,
  triBudgetHigh: 4_500_000,
}

/** 非正数 / 非有限值一律视为"不设限"哨兵 */
function capDisabled(value: number): boolean {
  return !Number.isFinite(value) || value <= 0
}

/**
 * 优先级比较：近者先占预算；同距离比视角权重（大者优先）；再同距离 / 权重用 uid
 * 字典序兜底，保证任意重复调用结果稳定、不在边界抖动。
 */
function comparePriority(a: HiresBudgetCandidate, b: HiresBudgetCandidate): number {
  if (a.distance !== b.distance) return a.distance - b.distance
  const wa = a.viewWeight ?? 1
  const wb = b.viewWeight ?? 1
  if (wa !== wb) return wb - wa
  if (a.uid < b.uid) return -1
  if (a.uid > b.uid) return 1
  return 0
}

/**
 * 执行一次全局裁决。
 *
 * 规则：
 *  1. 不在单座迟滞带内（`wantsHigh === false`）的候选直接判低模，原因 `out-of-range`；
 *  2. 想升高的候选按 `comparePriority` 排队，依次占用座数上限 / 三角面预算；
 *  3. 超预算时只拒绝队尾（最远），队首最近一座即使单体超面预算也保留，绝不拒掉；
 *  4. `promote` = 新放行且当前不在高模；`demote` = 裁决为低模且当前在高模。
 */
export function planHiresBudget(
  candidates: readonly HiresBudgetCandidate[],
  config: HiresBudgetConfig = DEFAULT_HIRES_BUDGET,
): HiresBudgetVerdict {
  const countCapOn = !capDisabled(config.maxActiveHigh)
  const triCapOn = !capDisabled(config.triBudgetHigh)

  const eligible = candidates
    .filter((c) => c.wantsHigh)
    .slice()
    .sort(comparePriority)
  const idle = candidates.filter((c) => !c.wantsHigh)

  const reasons: Record<string, HiresDemoteReason> = {}
  for (const c of idle) reasons[c.uid] = 'out-of-range'

  const active: HiresBudgetCandidate[] = []
  let activeTris = 0

  eligible.forEach((c, index) => {
    // 最近一座永不拒掉：队首无条件放行。
    if (index === 0) {
      active.push(c)
      activeTris += Math.max(0, c.highTris)
      return
    }
    if (countCapOn && active.length >= config.maxActiveHigh) {
      reasons[c.uid] = 'count-cap'
      return
    }
    if (triCapOn && activeTris + Math.max(0, c.highTris) > config.triBudgetHigh) {
      reasons[c.uid] = 'tri-budget'
      return
    }
    active.push(c)
    activeTris += Math.max(0, c.highTris)
  })

  const activeSet = new Set(active.map((c) => c.uid))
  const promote = eligible
    .filter((c) => activeSet.has(c.uid) && !c.currentlyHigh)
    .map((c) => c.uid)
  const demote = candidates
    .filter((c) => !activeSet.has(c.uid) && c.currentlyHigh)
    .map((c) => c.uid)

  return {
    promote,
    demote,
    activeHigh: active.map((c) => c.uid),
    activeHighCount: active.length,
    activeHighTris: activeTris,
    reasons,
  }
}
