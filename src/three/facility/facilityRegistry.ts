import type * as THREE from 'three'
import type { PlanetId } from '../../game/types'

/**
 * 设施 group 世界坐标注册表（G5 设施反馈层）
 * ---------------------------------------------------------------------------
 * 标签投影 / 落成闪光都按 uid 取设施的 Object3D，再读 world position；
 * 不重复实现球面 / 网格坐标换算，避免与各场景挂载位姿（含地球自转）漂移。
 */
export const facilityRefs = new Map<string, THREE.Object3D>()

export function registerFacilityRef(uid: string, obj: THREE.Object3D | null) {
  if (obj) facilityRefs.set(uid, obj)
  else facilityRefs.delete(uid)
}

/** 单条待投影标签的屏幕数据（投影仪写、DOM 层读） */
export interface LabelEntry {
  uid: string
  planet: PlanetId
  name: string
  color: string
  tier: number
  /** 屏幕像素坐标（CSS px，相对视口左上角） */
  x: number
  y: number
  /** 距离衰减后的尺寸系数（0.6–1） */
  scale: number
  /** 距离衰减 / 遮挡近似后的不透明度（0–1） */
  opacity: number
}

/**
 * R3F 投影仪 → DOM 层之间的零拷贝总线。
 * 投影仪每帧覆写 entries；DOM 层 rAF 直读并直接改 style.transform，
 * 全程不经 React state，避免每帧重渲染。
 */
export const labelBus: { entries: LabelEntry[] } = { entries: [] }

/** 移除某星球在总线上的残留条目（投影仪卸载 / 开关关闭时调用） */
export function pruneBusPlanet(planet: PlanetId) {
  const entries = labelBus.entries
  for (let i = entries.length - 1; i >= 0; i--) {
    if (entries[i].planet === planet) entries.splice(i, 1)
  }
}

// DEV 探针：供 headless 调试读取注册表 / 总线（生产构建随 DEV 摇树不影响玩家侧）
if (typeof window !== 'undefined' && import.meta.env.DEV) {
  ;(window as unknown as { __facilityRefs?: typeof facilityRefs }).__facilityRefs = facilityRefs
  ;(window as unknown as { __labelBus?: typeof labelBus }).__labelBus = labelBus
}
