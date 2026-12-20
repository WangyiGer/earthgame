/* eslint-disable react-refresh/only-export-components -- 拆分入口 barrel：仅统一再导出，不参与 HMR 边界 */
/**
 * 《移山计划 · 地月方舟》电影级细节零件库（Greebles）入口
 * ----------------------------------------------------------------
 * 2026-12-18 按题材拆为 5 个模块，本文件只做统一再导出，外部 `from './Greebles'` 导入无需改动：
 *   · greebleCore.tsx      合并几何工具 + 材质 + 板缝/舷窗
 *   · greebleStructure.tsx 桁架 / 散热 / 栈道 / 管道等结构件
 *   · greebleEnergy.tsx    航灯 / 等离子柱 / 射流 / 蒸汽 / 火花
 *   · greebleArmor.tsx     天线 / 装甲蒙皮 / 铆钉带等
 *   · greebleHolo.tsx      全息环 / 能量环 / 全息面板
 *
 * 铁律：重复小件一律 mergeGeometries 合并成单 mesh（一条 draw call），
 * 不为成百上千小方块创建独立 mesh；动态灯点走 Points。
 */

export type { BoxSpec } from './greebleCore'
export { mergedBoxes, mergedRods, mergedBeams, mergedBeveledBoxes, SEAM_COLOR, GLASS_WARM, GLASS_COOL, brightColor, seamMaterial, SeamBand, WindowBand, WindowRow } from './greebleCore'
export { TrussBeam, LatticeTower, RadiatorBank, Catwalk, MaintenanceRing, ServiceLadder, CableTray, RadialXTruss, SegmentedRingArmor, PipeRun } from './greebleStructure'
export { BlinkDot, GlowRing, PlumeColumn, PlasmaJet, SteamPlume, RisingSparks, CityLights } from './greebleEnergy'
export { AntennaMast, CoilGate, TokamakCage, ArmorSkin, armorSkinParts, RivetBand } from './greebleArmor'
export type { ArmorSkinOpts } from './greebleArmor'
export { HoloScanRing, EnergyRing, EnergyBars, EnergyFlow, HoloPanel, HoloDataRing } from './greebleHolo'
