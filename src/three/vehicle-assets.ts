/**
 * 展示间「载具」目录
 * ------------------------------------------------------------
 * 与建筑 defId 分开：载具不是可建造设施，不能塞进 BUILDING_MAP。
 * 用 `vehicle:` 前缀让 ModelShowroom / ShowroomUI 走独立分支，
 * 同时保留 ?view=showroom&model=vehicle:space_mining_truck 直达能力。
 */
export interface VehicleAsset {
  id: string
  name: string
  enName: string
  desc: string
  /** 展示间初始朝向；车头朝 +Z，0.22π 约为 40° 三分之四视角 */
  initialSpinY: number
}

export const VEHICLE_ASSETS: VehicleAsset[] = [
  {
    id: 'space_mining_truck',
    name: '月面运矿车',
    enName: 'LUNAR ORE HAULER',
    desc: '六轮独立重载底盘 / 加压驾驶舱 / 液压矿斗 / 折叠太阳能板',
    initialSpinY: Math.PI * 0.22,
  },
]

export const VEHICLE_ASSET_MAP: Record<string, VehicleAsset> = Object.fromEntries(
  VEHICLE_ASSETS.map((a) => [a.id, a]),
) as Record<string, VehicleAsset>
