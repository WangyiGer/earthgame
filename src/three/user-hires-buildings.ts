import { BUILDING_MAP } from '../game/constants'
import {
  USER_HIRES_ASSET_MAP,
  type UserHiresAsset,
} from './user-hires-assets'

/**
 * 用户高模 · 建筑级接入配置（逐座校准阶段）
 * ----------------------------------------------------------------
 * 这里只登记“已经在月面主场景里接管正式建筑外观”的高模。
 * 未登记的建筑继续走 `MODEL_MAP` 的现有程序化/成品模型，可随时回滚。
 *
 * 已登记：
 * - u05 → `luna_shipyard`：10.8m 最长边，宽立面朝 +Z；
 *   近景 36m 内切高模（492,884 tris），退出 46m 回低模代理（34,487 tris）；
 * - u01 → `luna_fusion`：7.2m 最长边，环冠作为托卡马克环向场；
 *   近景 34m 内切高模（1,490,168 tris），退出 44m 回低模代理（104,274 tris）。
 * - u03 → `luna_he3_refinery`：9.6m 最长边（塔高），方形针塔落进 6×4 格；
 *   近景 34m 内切高模（1,493,784 tris），退出 44m 回低模代理（104,562 tris）。
 * - u02 → `luna_massdriver`：6.0m 最长边，装填厂房落在 10×2 格长条基座上；
 *   近景 34m 内切高模（1,497,392 tris），退出 44m 回低模代理（104,816 tris）。
 * - u04 → `luna_shield`：7.5m 最长边，近立方体桅杆节点落在 4×4 格方基座上；
 *   近景 34m 内切高模（1,499,456 tris），退出 44m 回低模代理（104,946 tris）。
 * - u06 → `luna_engine`：10.6m 塔高，四圆头塔并联在共享基座上落进 5×5 格；
 *   近景 34m 内切高模（1,976,816 tris），退出 44m 回低模代理（138,198 tris）。
 * - u07 → `luna_superconductor`：6.6m 最长边，环箍塔按环线网络缩比支撑塔/节点
 *   落在 12×2 格长条带上；近景 34m 内切高模（1,988,503 tris），退出 44m 回低模代理（138,784 tris）。
 *
 * 七座都使用 10m 迟滞带避免镜头在阈值处反复切；远景低模是去贴图代理，
 * 近景高模保留 PBR。
 */
export interface UserHiresBuildingBinding {
  /** 高模资产 ID，必须与反查表里的 buildingId 一致 */
  assetId: string
  /** 归一化后的最长边（米）。必须按建筑占地面宽/高度校准 */
  targetSize: number
  /** 朝向校正（弧度）；u05 默认宽立面朝 +Z，和船坞建造朝向一致 */
  rotX?: number
  rotY?: number
  rotZ?: number
  /** 底部离地偏移（米），防止 z-fighting / 轻微陷地 */
  offsetY: number
  /** 进入高模距离（米） */
  highDistance: number
  /** 退出高模距离（米），必须大于 highDistance */
  highExitDistance: number
  /** 关闭时恢复 `MODEL_MAP` 原模型，无需删代码 */
  enabled: boolean
  /** 玩家可读的接入说明 / 差异 */
  note: string
}

export const USER_HIRES_BUILDING_BINDINGS: Record<string, UserHiresBuildingBinding> = {
  luna_massdriver: {
    assetId: 'u02',
    targetSize: 6.0,
    rotY: 0,
    offsetY: 0,
    highDistance: 34,
    highExitDistance: 44,
    enabled: true,
    note: 'u02 装填厂房接管电磁质量加速器：6.0m 厂房落在 10×2 格长条基座上，作为 2km 轨道起点的装填/加速段；程序化双轨、28 个电磁线圈线包与往返扫描光带只在游戏场景补景；近景 149.7 万面高模 / 远景 10.5 万面低模。',
  },
  luna_he3_refinery: {
    assetId: 'u03',
    targetSize: 9.6,
    rotY: 0,
    offsetY: 0,
    highDistance: 34,
    highExitDistance: 44,
    enabled: true,
    note: 'u03 针塔接管深月氦-3精炼场：9.6m 塔高、多层平台作为精馏/检修层；近景 149 万面高模 / 远景 10.4 万面低模。',
  },
  luna_fusion: {
    assetId: 'u01',
    targetSize: 7.2,
    rotY: 0,
    offsetY: 0,
    highDistance: 34,
    highExitDistance: 44,
    enabled: true,
    note: 'u01 环冠塔接管托卡马克聚变电站：7.2m 最长边、环冠作为环向场线圈；近景 149 万面高模 / 远景 10.4 万面低模。',
  },
  luna_shield: {
    assetId: 'u04',
    targetSize: 7.5,
    rotY: 0,
    offsetY: 0,
    highDistance: 34,
    highExitDistance: 44,
    enabled: true,
    note: 'u04 桅杆塔节点接管磁层护盾阵列：7.5m 最长边、近立方体基座托中央桅杆与分段设备环，按单塔节点缩比落进 4×4 格；近景 149.9 万面高模 / 远景 10.5 万面低模。',
  },
  luna_shipyard: {
    assetId: 'u05',
    targetSize: 10.8,
    rotY: 0,
    offsetY: 0.03,
    highDistance: 36,
    highExitDistance: 46,
    enabled: true,
    note: 'u05 板墙厂房接管月面船坞：10.8m 最长边、宽立面朝 +Z；近景 492,884 tris 高模 / 远景 34,487 tris 低模。',
  },
  luna_engine: {
    assetId: 'u06',
    targetSize: 10.6,
    rotY: 0,
    offsetY: 0,
    highDistance: 34,
    highExitDistance: 44,
    enabled: true,
    note: 'u06 四塔机组接管月球护航发动机：10.6m 塔高、四圆头塔并联在共享基座上，宽 9.02m / 深 6.74m 落进 5×5 格；第四塔读作备用泵组/动力单元；近景 197.7 万面高模 / 远景 13.8 万面低模。',
  },
  luna_superconductor: {
    assetId: 'u07',
    targetSize: 6.6,
    rotY: 0,
    offsetY: 0,
    highDistance: 34,
    highExitDistance: 44,
    enabled: true,
    note: 'u07 环箍塔接管环月超导环线：6.6m 最长边、多层环箍/平台包裹中央塔身，按环线网络缩比支撑塔/节点落进 12×2 格长条带；近景 198.9 万面高模 / 远景 13.9 万面低模。',
  },
}

/** 建筑级高模是否启用；未登记或 enabled=false 时返回 undefined，调用方继续走 MODEL_MAP */
export function userHiresBuildingFor(defId: string): UserHiresBuildingBinding | undefined {
  const binding = USER_HIRES_BUILDING_BINDINGS[defId]
  return binding?.enabled ? binding : undefined
}

/** 按质量档取建筑高模/低模资产；低模目录去掉贴图，仅用于远景剪影 */
export function userHiresBuildingAsset(
  defId: string,
  quality: 'high' | 'low',
): UserHiresAsset | undefined {
  const binding = userHiresBuildingFor(defId)
  if (!binding) return undefined
  const base = USER_HIRES_ASSET_MAP[binding.assetId]
  if (!base) return undefined
  return {
    ...base,
    dir: quality === 'high' ? '/models/user-hires' : '/models/user-hires-lod',
    file: `${base.id}.glb`,
    targetSize: binding.targetSize,
    anchor: 'ground',
    rotX: binding.rotX,
    rotY: binding.rotY,
    rotZ: binding.rotZ,
    showcaseScale: 1,
    initialSpinY: 0,
    tagY: undefined,
  }
}

/**
 * 静态守卫：建筑级接管的资产必须存在、建筑必须存在、planet 必须是 luna、
 * 资产反查的 buildingId 必须与登记键一致。任何错配在模块加载时直接抛错。
 */
{
  const errors: string[] = []
  for (const [defId, binding] of Object.entries(USER_HIRES_BUILDING_BINDINGS)) {
    const def = BUILDING_MAP[defId]
    const asset = USER_HIRES_ASSET_MAP[binding.assetId]
    if (!def) errors.push(`${binding.assetId}: 未知建筑 ID "${defId}"`)
    if (def && def.planet !== 'luna') errors.push(`${binding.assetId}: 建筑不是月球 "${defId}"`)
    if (!asset) errors.push(`${binding.assetId}: 高模资产不存在`)
    if (asset && asset.buildingId !== defId) {
      errors.push(`${binding.assetId}: 资产 buildingId=${asset.buildingId} 与登记 ${defId} 不一致`)
    }
    if (binding.highDistance >= binding.highExitDistance) {
      errors.push(`${binding.assetId}: highDistance 必须小于 highExitDistance`)
    }
  }
  if (errors.length > 0) throw new Error(`USER_HIRES building bindings invalid:\n${errors.join('\n')}`)
}
