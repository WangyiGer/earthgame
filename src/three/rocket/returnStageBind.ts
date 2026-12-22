import type * as THREE from 'three'

/**
 * §CK 返航舞台节点句柄：视觉层（`ReturnStageVisuals`，挂在 `StationVisuals` 里随预热门户一起预热）
 * 与逻辑层（`ReturnStageController`，挂在 `StationInterior` 逻辑层）之间唯一的连接点。
 *
 * 为什么不用 props / context：视觉层必须留在 `StationVisuals` 内（灯表计入预热场景 → 到站
 * 预热的 program cacheKey 与实景一致），而逻辑层不能进 `StationVisuals`（预热门户是同场景的
 * 第二份副本，`CockpitView` 在门户里再跑一份 useFrame 会抢宿主相机）。
 * 只有「实景」那一份（`live=true`，即非门户副本）会写入本句柄。
 */
export interface ReturnStageNodes {
  stage: THREE.Group
  cabin: THREE.Group
  zone: THREE.Group
  lander: THREE.Group
  dust: THREE.Mesh
  padRing: THREE.Mesh
  plumeCore: THREE.Sprite
  plumeHalo: THREE.Sprite
}

export const returnStageNodes: { current: ReturnStageNodes | null } = { current: null }

/** 订阅：逻辑层用 useSyncExternalStore 在绑定/解绑的同一提交里拿到/放下座舱 */
const listeners = new Set<() => void>()

export function setReturnStageNodes(nodes: ReturnStageNodes | null): void {
  returnStageNodes.current = nodes
  for (const fn of listeners) fn()
}

export function subscribeReturnStageNodes(fn: () => void): () => void {
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}

export function getReturnStageCabin(): THREE.Group | null {
  return returnStageNodes.current?.cabin ?? null
}