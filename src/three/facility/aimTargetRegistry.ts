import type * as THREE from 'three'

/**
 * 静态建筑模型的准星目标注册表
 * ---------------------------------------------------------------------------
 * 与 `facilityRefs`（设施，按 uid）平行：这里是**非设施**模型（发射场火箭、塔架等）
 * 显式登记 Object3D，探测时用真实网格 raycast 精确命中，不靠包围体近似。
 *
 * 约定 id 带场景前缀（如 `port:launch-vehicle`），信息查 `aimStaticTargets.staticInfoOf`。
 */
export const aimTargetRefs = new Map<string, THREE.Object3D>()

export function registerAimTarget(id: string, obj: THREE.Object3D | null) {
  if (obj) aimTargetRefs.set(id, obj)
  else aimTargetRefs.delete(id)
}

// DEV 探针：与 facilityRefs 同口径，便于无头脚本读取
if (typeof window !== 'undefined' && import.meta.env.DEV) {
  ;(window as unknown as { __aimTargetRefs?: typeof aimTargetRefs }).__aimTargetRefs = aimTargetRefs
}
