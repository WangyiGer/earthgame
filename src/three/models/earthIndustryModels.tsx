/* eslint-disable react-refresh/only-export-components -- 3D 零件/工具模块：组件与常量函数同文件导出，非 HMR 边界 */
/**
 * 地球工业 / 奇观组：地下城入口、合金厂、组件厂、冷却塔、穹顶城、质量加速器、超导环线、磁盾阵列、减灾基座、仓储枢纽。
 * 自 Models.tsx 拆出（2026-12-18），对外经 Models.tsx 统一再导出。
 */



/* ---- 拆出模块统一再导出（外部 from './earthIndustryModels' 导入不变） ---- */
export { UndercityGate, DomeCity, StorageDepot } from './earthIndustryCivic'
export { AlloyWorks, ComponentPlant, CoolingTowers } from './earthIndustryPlant'
export { MassDriver, SuperconductorLoop } from './earthIndustryLogistics'
export { MagnetShieldArray, DampenerBase } from './earthIndustryDefense'
