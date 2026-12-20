/* eslint-disable react-refresh/only-export-components -- 拆分入口 barrel：仅统一再导出，不参与 HMR 边界 */
/**
 * 《移山计划 · 地月方舟》建筑模型入口（2026-12-18 拆分后）
 * ----------------------------------------------------------------
 * 模型本体按题材拆到：
 *   · orbitModels.tsx         环形空间站 / 行星发动机 / 太空电梯 / 转向阵列 / 轨道环
 *   · earthIndustryModels.tsx 地球工业与奇观设施
 *   · lunarModels.tsx         月面基地设施
 *   · modelKit.tsx            共享材质工厂 / 阶段进度 / 警示条
 * 本文件只保留：MODEL_MAP 分发表、带缩放的组件缓存 modelFor、展示标签高度与视觉缩放表，
 * 并原样再导出全部模型组件（外部 `from './models/Models'` 的既有导入无需改动）。
 */

import type { Facility } from '../../game/types'
import { BUILDING_MAP } from '../../game/constants'
import { SeamBand } from './Greebles'
import NavigatorArk from './NavigatorArk'
import EngineArk from './EngineArk'
import ElevatorArk from './ElevatorArk'
import SteeringArk from './SteeringArk'
import DomeArk from './DomeArk'
import HabitatArk from './HabitatArk'
import { MassDriverArk, FusionArk, ExcavatorArk, ShipyardArk, LunaEngineArk, SuperconductorArk, BatteryArk, DrillArk, StorageArk, ShieldArk, UndercityArk, EarthReactorArk, SmelterArk, FactoryArk, CoolingArk, OrbitalRingArk, CiwsTurretArk } from './WorkshopArks'
import { FusionArrayArkRef, GatewayArk, He3RefineryArk, InterceptorBayArkRef, ProximaBaseArkRef, SolarBlanketArkRef, SubstationRelayArkRef } from './FrontierArks'
import { MovieCargoRelayArk, MovieDampenerBaseArk, MovieLumenPantheonArk, MovieRegolithPrinterArk } from './MovieArks'
import UserHiresBuilding from '../UserHiresBuilding'
import { userHiresBuildingFor } from '../user-hires-buildings'
import { MODEL_ACCENTS, withAccent } from './accent'
import type { ModelProps, ModelComponent } from './modelKit'
import { phaseInfo, bodyMat, metalMat } from './modelKit'
export type { ModelProps, ModelComponent } from './modelKit'
export { SpaceStation, PlanetaryEngine, SpaceElevator, SteeringArray, OrbitalRing } from './orbitModels'
export { UndercityGate, AlloyWorks, ComponentPlant, CoolingTowers, DomeCity, MassDriver, SuperconductorLoop, MagnetShieldArray, DampenerBase, StorageDepot } from './earthIndustryModels'
export { LunaEngine, He3Excavator, ExcavatorFleet, FusionTokamak, SolarBlanket, BatteryBank, HabitatModule, IceDrill, RegolithPrinter, LunarShipyard } from './lunarModels'

/* ================================================================
 * 通用兜底模型（理论上全部建筑已精修，此处兜底防御）
 * ================================================================ */
function FallbackModel({ facility, color }: ModelProps) {
  const { grow, done } = phaseInfo(facility)
  const def = BUILDING_MAP[facility.defId]
  if (def.tier === 0) {
    return (
      <mesh scale={[1, grow, 1]}>
        <octahedronGeometry args={[0.62, 0]} />
        {bodyMat(color, done, 0.9)}
      </mesh>
    )
  }
  return (
    <group scale={[1, grow, 1]}>
      <mesh position={[0, 0.12, 0]}>
        <cylinderGeometry args={[0.85, 1.0, 0.24, 8]} />
        {metalMat('steelDark')}
      </mesh>
      <mesh position={[0, 1.25, 0]}>
        <cylinderGeometry args={[0.32, 0.5, 2.4, 8]} />
        {bodyMat(color, done, 0.6)}
      </mesh>
      <SeamBand radius={0.42} y={1.25} height={2.2} count={6} width={0.035} depth={0.02} />
      <mesh position={[0, 2.55, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.62, 0.05, 8, 32]} />
        <meshBasicMaterial color={color} transparent opacity={done ? 0.95 : 0.3} />
      </mesh>
    </group>
  )
}

/* ================================================================
 * 模型分发表：defId -> 模型组件（全部 21 种建筑）
 * ================================================================ */
export const MODEL_MAP: Record<string, ModelComponent> = {
  // —— 月球 L0 设施 ——
  luna_solar: withAccent(SolarBlanketArkRef, MODEL_ACCENTS.solar),
  /** 工坊成品（§29） */
  luna_battery: BatteryArk,
  /** 成品模型：SM_HabitatModule.glb（Blender 电影级·标准样板）（HabitatArk.tsx） */
  luna_habitat: HabitatArk,
  luna_drill: DrillArk,
  luna_printer: withAccent(MovieRegolithPrinterArk, MODEL_ACCENTS.printer),
  luna_storage: StorageArk,
  luna_dampener: withAccent(MovieDampenerBaseArk, MODEL_ACCENTS.dampener),
  luna_he3_refinery: He3RefineryArk,
  luna_turret: CiwsTurretArk,
  luna_drone: withAccent(InterceptorBayArkRef, MODEL_ACCENTS.interceptor),
  luna_substation: withAccent(SubstationRelayArkRef, MODEL_ACCENTS.substation),
  luna_relay: withAccent(MovieCargoRelayArk, MODEL_ACCENTS.relay),
  // —— 月球 L1 巨构 ——
  luna_excavator: ExcavatorArk,
  /** 成品模型：SM_MagnetShield.glb（Blender 电影级：双塔发射器 + 六边形场线幕）（WorkshopArks.tsx） */
  luna_shield: ShieldArk,
  luna_fusion: FusionArk,
  luna_massdriver: MassDriverArk,
  luna_shipyard: ShipyardArk,
  // —— 月球 L2 奇观 ——
  /** 成品模型：SM_DomeCity.glb（Blender 电影级：玻璃穹顶 + 内部暖光城市）（DomeArk.tsx） */
  luna_dome: DomeArk,
  luna_superconductor: SuperconductorArk,
  luna_engine: LunaEngineArk,
  // —— 地球 L0/L1 ——
  earth_underground: UndercityArk,
  earth_reactor: EarthReactorArk,
  earth_smelter: SmelterArk,
  earth_factory: FactoryArk,
  earth_cooling: CoolingArk,
  // —— 地球 L1/L2 巨构与奇观 ——
  /** 成品模型：SM_PlanetaryEngine.glb（电影原型复刻山体巨构）+ 光柱包装（EngineArk.tsx） */
  earth_engine: EngineArk,
  /** 成品模型：SM_SteeringEngine.glb（电影原型复刻斜塔 + 侧喷口）+ 切向喷流包装（SteeringArk.tsx） */
  earth_steering: SteeringArk,
  /** 成品模型：SM_SpaceElevator.glb（电影原型复刻基站 + 缆绳 + 天枢环站）+ 攀升舱巡航（ElevatorArk.tsx） */
  earth_elevator: ElevatorArk,
  earth_orbitalring: OrbitalRingArk,
  /** 参考图重建完整站体：48 段主环 + 内环 + 开放桁架 + 长脊柱 + 独立缓转（NavigatorStationModel.tsx） */
  earth_ark: NavigatorArk,
  // —— T2-23 比邻星内容（独立建模，不再借用领航员/电梯） ——
  earth_proxima_base: withAccent(ProximaBaseArkRef, MODEL_ACCENTS.proxima),
  earth_proxima_array: withAccent(FusionArrayArkRef, MODEL_ACCENTS.fusion),
  proxima_gateway: GatewayArk,
  proxima_pantheon: withAccent(MovieLumenPantheonArk, MODEL_ACCENTS.pantheon),
}

/** 取某设施对应的模型组件（兜底防御）
 *
 * 2026-11-07：月面设施在这里统一套一层 `<group scale={MODEL_VISUAL_SCALE}>`。
 * 放在 `modelFor` 而不是 `FacilityMarkers` 里，有两个理由：
 *   1. 渲染入口只有这一个，所有调用方（设施标记 / 建造预览 / 工坊展示）自动同倍率；
 *   2. `FacilityMarkers.tsx` 正被并行会话重构，把缩放写在那里会被覆盖掉。
 * 组件按 defId 缓存，避免每次 render 生成新组件导致 React 整棵子树重挂载。
 */
const scaledModelCache = new Map<string, ModelComponent>()

export function modelFor(facility: Facility): ModelComponent {
  const id = facility.defId
  // 建筑级高模样板：登记在 USER_HIRES_BUILDING_BINDINGS 里的建筑直接接管外观；
  // 未登记/关闭时继续走 MODEL_MAP，不影响其余 6 座待接入建筑。
  if (userHiresBuildingFor(id)) return UserHiresBuilding
  const k = MODEL_VISUAL_SCALE[id] ?? 1
  if (k === 1) return MODEL_MAP[id] ?? FallbackModel

  const cached = scaledModelCache.get(id)
  if (cached) return cached

  const Base = MODEL_MAP[id] ?? FallbackModel
  const Scaled: ModelComponent = (props) => (
    <group scale={k}>
      <Base {...props} />
    </group>
  )
  scaledModelCache.set(id, Scaled)
  return Scaled
}

/** 各模型的名称标签锚点高度（供 FacilityMarkers 定位标签） */
export const MODEL_LABEL_Y: Record<string, number> = {
  luna_solar: 2.8,
  luna_battery: 1.2,
  luna_habitat: 1.6,
  luna_drill: 2.2,
  luna_printer: 2.2,
  luna_storage: 1.8,
  luna_dampener: 2.2,
  luna_he3_refinery: 3.8,
  luna_turret: 2.2,
  luna_drone: 2.2,
  luna_substation: 2.8,
  luna_relay: 2.2,
  luna_excavator: 4.0,
  luna_shield: 3.6,
  luna_fusion: 3.0,
  luna_massdriver: 3.4,
  luna_shipyard: 3.0,
  luna_dome: 2.6,
  luna_superconductor: 1.2,
  luna_engine: 5.0,
  earth_underground: 2.3,
  earth_reactor: 2.9,
  earth_smelter: 2.5,
  earth_factory: 2.4,
  earth_cooling: 3.1,
  earth_engine: 21,
  earth_steering: 6.0,
  earth_elevator: 13,
  earth_orbitalring: 2.0,
  earth_ark: 6.0,
  earth_proxima_base: 3.4,
  earth_proxima_array: 3.4,
  proxima_gateway: 4.0,
  proxima_pantheon: 3.3,
}

/**
 * 月面设施的视觉放大倍率（2026-11-07 巨物化改造）
 * ----------------------------------------------------------------
 * 原模型是「微缩沙盘」尺度：居住舱 2.4m 长 × 1.6m 高（比玩家眼高 1.65m 还矮），
 * 穹顶城市 4.2m 宽，质量加速器 5.2m —— 玩家走进去像儿童乐园，不是重工业基地。
 *
 * 做法：`FacilityMarkers` 在 `MarkerShape` 外层统一套 `<group scale={k}>`，
 * 不改 20 个模型组件内部的任何尺寸常量；`size` 同步放大后，
 * 视觉占地与建造占地一致，碰撞体由 FirstPersonController 的 OBB 按 size 派生。
 *
 * 只作用于月面（地球是微缩比例，1 单位≈7.5m，不能套）。
 */
export const MODEL_VISUAL_SCALE: Record<string, number> = {
  luna_solar: 2.3,          // 3.1m 直径 → 7.1m 光伏阵列
  luna_battery: 2.4,        // 1.2m → 2.9m 储能块
  luna_habitat: 3.2,        // 1.6m 高 → 5.1m；长 2.4m → 7.7m
  luna_drill: 2.4,
  luna_printer: 2.4,        // 2.5m 宽 → 6m 打印龙门
  luna_storage: 3.0,
  luna_dampener: 1.6,       // 2.8m 八腿平台 → 4.5m
  luna_excavator: 3.0,      // 斗轮采矿场 ≈ 9m
  luna_he3_refinery: 2.6,
  luna_turret: 2.6,         // 近防炮塔 ≈ 3.1m
  luna_drone: 2.2,          // 3.3m 三机位机库 → 7.3m
  luna_substation: 1.4,     // 1×1 变电站 ≈ 3.9m，和玩家肩高拉开
  luna_relay: 1.6,          // 1×1 货运中继 ≈ 3.4m 龙门吊
  luna_shield: 3.4,         // 磁层护盾双塔 ≈ 12m
  luna_fusion: 2.8,         // 托卡马克 ≈ 8.4m
  luna_massdriver: 3.2,     // 5.2m → 16.6m 加速器段
  luna_shipyard: 3.0,
  luna_dome: 3.6,           // 4.2×3.4m → 15×12m 穹顶
  luna_superconductor: 2.4,
  luna_engine: 3.4,         // 护航发动机 ≈ 10m
}

/** 取某设施模型的视觉倍率（地球设施恒为 1） */
export function visualScaleFor(defId: string): number {
  return MODEL_VISUAL_SCALE[defId] ?? 1
}
