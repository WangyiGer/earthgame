/**
 * T5-04 · 空间音频数据总线（轻量，不进 zustand）
 * ================================================================
 * 与 `walkInteractBus` 同款：相机位姿每帧都在变，若塞进 zustand 会触发
 * 整棵 UI 重渲染；因此这里只放纯粹的「最新值」，由 audio/sound.ts 在
 * 播放瞬间读取。
 *
 * 分层红线：本模块不 import React / three / DOM，src/game 纯逻辑层可安全依赖。
 *
 * 两个数据：
 *   1. listener —— WALK 相机的世界位置 + 朝向（forward/up），即「玩家的耳朵」。
 *   2. source   —— 最近一次 WALK 交互射线命中的世界坐标，即「声音从哪来」。
 *      WALK 未命中时沿用上一个锚点（避免音效触发瞬间刚好没命中就掉回 2D）。
 */
export type Vec3 = [number, number, number]

export interface SpatialListener {
  active: boolean
  position: Vec3
  /** 单位向量：相机朝向（getWorldDirection） */
  forward: Vec3
  /** 单位向量：相机上方向 */
  up: Vec3
}

const IDENTITY: SpatialListener = {
  active: false,
  position: [0, 0, 0],
  forward: [0, 0, -1],
  up: [0, 1, 0],
}

let listener: SpatialListener = IDENTITY
let source: Vec3 | null = null

export const audioSpatialBus = {
  /** WALK 相机每帧调用（只读相机，不写回任何场景对象） */
  publishListener(next: SpatialListener) {
    listener = next
  },
  /** 退出 WALK 时复位：空间化随即关闭，回到原有 2D 播放 */
  clearListener() {
    listener = IDENTITY
    source = null
  },
  getListener(): SpatialListener {
    return listener
  },
  /** WALK 交互射线命中点；null 表示保持上一锚点 */
  publishSource(pos: Vec3) {
    source = pos
  },
  getSource(): Vec3 | null {
    return source
  },
  isActive(): boolean {
    return listener.active
  },
}
