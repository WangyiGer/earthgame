/**
 * portConstruction —— 港区巨构基座施工数据（纯数据，无 React/three/DOM）
 * ==================================================================
 * 港区北侧新增三座施工基座（能源 / 冷却 / 控制），玩家步行靠近后按 E 安装。
 * 三件套全部就绪后，基座中央的主梁点亮，作为「港区开始承担巨构施工」的
 * 可见里程碑。坐标与 `earthPortLayout.ts` 的 1:1 米制同口径：
 *   岛心 = [0, 0]，北侧为 +Z，南侧发射工位 = [18, -64]。
 *
 * 位置刻意放在北侧 z≈48–54，避开停机坪（z=30、半径 13）与所有静态建筑
 * 足迹，同时落在 82 m 可行走软墙内。
 *
 * §302：每座基座带一次性施工费用（credits / alloy / components），
 * 由 store.spendResources 扣费；资源不足时按 E 只提示、不安装。
 */
import type { Cost, ResourceKey } from './types'

export type PortModuleId = 'energy' | 'cooling' | 'control'

export interface PortConstructionSite {
  id: PortModuleId
  /** 中文模块名 */
  label: string
  /** 英文/代号，用于全息铭牌 */
  code: string
  /** 一句话功能说明 */
  desc: string
  /** 基座中心（岛局部 XZ，米） */
  x: number
  z: number
  /** 安装后可碰撞半径（米） */
  radius: number
  /** 全息铭牌高度（米），按模块实际体量错开，避免铭牌埋进冷却塔 */
  labelY: number
  /** 铭牌向南（玩家来向）偏移，压在模块前侧，避免被中央主梁的光柱切断 */
  labelZ: number
  /** 基座/模块强调色 */
  accent: string
  /** §302 一次性施工费用（credits / alloy / components） */
  cost: Cost
}

export const PORT_CONSTRUCTION_SITES: readonly PortConstructionSite[] = [
  {
    id: 'energy',
    label: '能源模块',
    code: 'POWER CORE',
    desc: '聚变核心与配电母线，为质量驱动器供能',
    x: -16,
    z: 48,
    radius: 4.2,
    labelY: 7.0,
    labelZ: 3.2,
    accent: '#ffb45e',
    cost: { credits: 120, alloy: 40 },
  },
  {
    id: 'cooling',
    label: '冷却塔',
    code: 'THERMAL STACK',
    desc: '导流槽与线圈的闭环冷却，压制点火热浪',
    x: 0,
    z: 54,
    radius: 4.6,
    labelY: 11.8,
    labelZ: 3.4,
    accent: '#7fe8c9',
    cost: { credits: 100, alloy: 30, components: 15 },
  },
  {
    id: 'control',
    label: '控制中枢',
    code: 'CONTROL HUB',
    desc: '港区施工总控与发射许可联锁',
    x: 16,
    z: 48,
    radius: 4.2,
    labelY: 7.4,
    labelZ: 3.2,
    accent: '#9fd9ef',
    cost: { credits: 140, components: 30 },
  },
] as const

/** 三件套全部就绪后主梁的位置（三座基座的几何中心） */
export const PORT_CONSTRUCTION_CENTER = { x: 0, z: 50 } as const

/** 施工点总数，UI / e2e 共用 */
export const PORT_CONSTRUCTION_TOTAL = PORT_CONSTRUCTION_SITES.length

/** 资源库存里与施工费用相关的子集（Partial 便于单测/局部对象传入） */
export type PortResourceStock = Partial<Record<ResourceKey, number>>

/** §302 资源是否足够支付该基座的一次性施工费 */
export function canAffordPortSite(resources: PortResourceStock, site: PortConstructionSite): boolean {
  const { credits = 0, alloy = 0, components = 0 } = site.cost
  return (
    (resources.credits ?? 0) >= credits &&
    (resources.alloy ?? 0) >= alloy &&
    (resources.components ?? 0) >= components
  )
}

/** §302 面板 / 提示用的费用文案，例如「₵120 · 合金40」或「₵100 · 合金30 · 组件15」 */
export function portSiteCostText(site: PortConstructionSite): string {
  const parts: string[] = []
  if (site.cost.credits) parts.push(`₵${site.cost.credits}`)
  if (site.cost.alloy) parts.push(`合金${site.cost.alloy}`)
  if (site.cost.components) parts.push(`组件${site.cost.components}`)
  return parts.join(' · ')
}
