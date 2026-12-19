/**
 * 阶段 AP：展示馆景深虚化（Depth of Field）—— UI 状态（App 的 galleryDof）与后期合成器之间的运行时桥
 * ----------------------------------------------------------------
 * 数据流（全部声明式 React / useFrame，无命令式 three 场景代码）：
 *   1. App：galleryDof（0–1，?dof=0.6 深链）→ ModelGallery 的 GalleryDofDriver
 *   2. GalleryDofDriver 每帧写：bridge.dof（目标强度）+ bridge.focusDistance（相机到选中展品中心的距离，m）
 *   3. PostFX 的「展示馆」EffectComposer：订阅 enabled（dof > 0）决定是否挂载 <GalleryDepthOfField />；
 *      GalleryDepthOfField 在 useFrame 里读桥，用 ref 命令式阻尼写 DepthOfFieldEffect 的
 *      bokehScale / cocMaterial.focusDistance / cocMaterial.focusRange（不重建 pass，不触发 React 重渲染）
 * 关闭（dof = 0，默认）时不挂载 DepthOfField，展示馆渲染管线与阶段 AO 完全一致。
 */
import { GALLERY_DOF_DEFAULT } from './gallery-lights'

export interface GalleryDofBridge {
  /** 目标景深强度 0–1（0 = 关闭）；由 GalleryDofDriver 每帧写入 */
  dof: number
  /** 相机到焦平面（当前选中展品中心）的世界距离（m）；由 GalleryDofDriver 每帧写入 */
  focusDistance: number
}

export const galleryDofBridge: GalleryDofBridge = {
  dof: GALLERY_DOF_DEFAULT,
  focusDistance: 10,
}

let enabled = false
const listeners = new Set<() => void>()

/** PostFX 的 useSyncExternalStore 快照：当前是否需要在展示馆 composer 里挂载 DepthOfField */
export function getGalleryDofEnabled(): boolean {
  return enabled
}

/** ModelGallery 的 driver 调用：dof > 0 → 挂载 DoF；离开（卸载）→ false */
export function setGalleryDofEnabled(on: boolean): void {
  if (enabled === on) return
  enabled = on
  listeners.forEach((l) => l())
}

export function subscribeGalleryDof(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}