/**
 * 点火演出 3D 编排共享状态（P2-1，2026-10-29）
 * ----------------------------------------------------------------
 * 模块级可变对象 + useFrame 导演组件写入 → DistantEngine/冲击环/相机微震读取。
 * 逐帧数值走 ref，不触发 React rerender（AGENTS.md 声明式红线的合规做法：
 * 场景结构保持 JSX 声明，动画参数走 useFrame）。
 */

export interface IgnitionChoreo {
  /** 当前演出种类（null=常态） */
  kind: 'ignition' | 'global' | 'stop' | 'departure' | 'chapter' | null
  /** 演出起始时刻（clock.elapsedTime，秒） */
  t0: number
  /** 首座点火光柱增益（常态 1.0，点火过冲峰值 1.35） */
  heroBoost: number
  /** 万机点火波次增益（3 波，各波过冲 1.25→1.0） */
  waveBoost: [number, number, number]
  /** 镜头微震强度包络（0~1，乘振幅 ≤0.12） */
  shake: number
  /** 冲击光环进度（-1=未激活，0~1=扩散中） */
  shockT: number
  /** §172 停转海洋惯性涌浪强度包络（0~1） */
  stopSurge: number
  /** 跳过/结束时置 true，导演清场 */
  skip: boolean
}

export const choreo: IgnitionChoreo = {
  kind: null,
  t0: 0,
  heroBoost: 1,
  waveBoost: [1, 1, 1],
  shake: 0,
  shockT: -1,
  stopSurge: 0,
  skip: false,
}

/** 常态复位（演出结束/跳过时调用，保证无视觉残留） */
export function resetChoreo() {
  choreo.kind = null
  choreo.heroBoost = 1
  choreo.waveBoost = [1, 1, 1]
  choreo.shake = 0
  choreo.shockT = -1
  choreo.stopSurge = 0
  choreo.skip = false
}
