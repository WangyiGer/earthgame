/**
 * N-15 · 外部/装饰 GLB 的逻辑碰撞注册表（不引入物理引擎）
 * ----------------------------------------------------------------
 * ModelWrapper 挂载时按 GLB 包围盒自动派生足迹并注册到这里；
 * FirstPersonController.blockedAt 在分轴碰撞判定前先查本表，
 * 第一人称移动即不会穿模。卸载时 unregister，幂等、可 HMR 安全。
 *
 * 命中形状支持两种（G3 P1 升级）：
 *   · 圆形 r   —— 轴对齐 / 近方正的建筑与载具，沿用旧圆模型；
 *   · OBB obb  —— 旋转后的细长远景模型用真实有向包围盒，避免被大圆框糊住
 *                （见 src/game/physics.ts 的 OBB/SAT）。
 * 两者并存、向后兼容：旧调用只传 r 仍走圆判定。
 */
import { obbContainsPoint } from '../game/physics'
import type { OBB } from '../game/physics'

export interface CircleCollider {
  /** 稳定 id（assetId 或 url）；同 id 重复 register 幂等覆盖 */
  id: string
  /** 世界坐标落点（XZ） */
  x: number
  z: number
  /** 圆形足迹半径（场景单位）；仅当未提供 obb 时使用 */
  r: number
  /** 有向包围盒足迹（旋转后的细长模型更贴合）；提供则优先于 r */
  obb?: OBB
}

const circles = new Map<string, CircleCollider>()

export const collisionRegistry = {
  register(c: CircleCollider): void {
    circles.set(c.id, c)
  },
  unregister(id: string): void {
    circles.delete(id)
  },
  /** 清空（HMR / 场景卸载兜底，正常由 unregister 自管） */
  clear(): void {
    circles.clear()
  },
  /**
   * 查询某世界坐标是否落在任一足迹内（玩家移动分轴碰撞用）
   * @param margin 玩家身体余量：把足迹向外膨胀 margin 再判定。
   *   第一人称是「点」测试，不给余量时相机可以压到包围盒边缘 0.45m 内，
   *   近裁剪面就会切进墙体；与设施矩形路径（size/2 + PLAYER_BODY）保持同口径。
   */
  blockedAt(x: number, z: number, margin = 0): boolean {
    for (const c of circles.values()) {
      if (c.obb) {
        if (obbContainsPoint(c.obb, x, z, margin)) return true
        continue
      }
      const dx = x - c.x
      const dz = z - c.z
      const rr = c.r + margin
      if (dx * dx + dz * dz < rr * rr) return true
    }
    return false
  },
  /** DEV 调试：列出当前所有碰撞圈（e2e / 排障用） */
  snapshot(): CircleCollider[] {
    return [...circles.values()]
  },
}


if (import.meta.env.DEV) {
  ;(window as unknown as { __collisionRegistry?: typeof collisionRegistry }).__collisionRegistry =
    collisionRegistry
}
