/**
 * 交互侧帧预算清理 · 独立回滚开关（dev-1202）
 * ============================================================================
 * 读取时机：模块导入时一次性解析（preview 会话 query 固定，与既有 flags.ts 同范式）。
 *
 * 现存开关：
 *   walkTmp  P01 WALK 控制器：探针 DEV 门控 + 逐帧 Quaternion/Euler/Vector3 复用；
 *            URL 带 `?walkTmp=0` 时回到改动前的逐帧 new 旧路径。
 *
 * 注：原 P02 帧对象复用 / P03 航灯批处理 / P04 暖色填充一次性 traverse 三条，
 * 因 A/B 未测出可归因的帧时间 / 长任务 / heap 收益，已按"无数字收益即回退"整体撤回，
 * 开关与分支一并删除。
 */

function isDisabled(name: string): boolean {
  try {
    return new URLSearchParams(window.location.search).get(name) === '0'
  } catch {
    return false
  }
}

/** P01：控制器临时对象复用 + 探针 DEV 门控；`?walkTmp=0` 回退旧路径。 */
export const walkTmpEnabled = !isDisabled('walkTmp')
