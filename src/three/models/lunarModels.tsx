/* eslint-disable react-refresh/only-export-components -- 3D 零件/工具模块：组件与常量函数同文件导出，非 HMR 边界 */
/**
 * 月面基地组：月面发动机、氦-3 采掘机、聚变托卡马克、太阳能毯阵列、电池组、居住舱、水冰钻井、月壤打印机、月球船坞。
 * 自 Models.tsx 拆出（2026-12-18），对外经 Models.tsx 统一再导出。
 */



/* ---- 拆出模块统一再导出（外部 from './lunarModels' 导入不变） ---- */
export { LunaEngine, FusionTokamak, SolarBlanket, BatteryBank } from './lunarPowerModels'
export { He3Excavator, ExcavatorFleet, HabitatModule, IceDrill, RegolithPrinter } from './lunarBaseModels'
export { LunarShipyard } from './lunarShipyardModels'
