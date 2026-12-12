// §182 M3 材质库：统一 PBR 参数表，收敛"拼接感"。
// 纯参数（无 DOM/React），供场景 meshStandardMaterial 展开使用，保证同类材质一致。
// §186 视觉升级：补齐结构钢三档 / 橡胶 / 涂装两档 / 太阳能板，
// 让火箭台架、运输车、物资堆场等同族表面共享同一组参数（同一冷钢色温梯），
// 电介质（漆面/橡胶/月壤）与金属（钢/合金）在 metalness 上明确分族，消灭塑料高光。
export interface SurfacePreset {
  color: string
  roughness: number
  metalness: number
  emissive?: string
  emissiveIntensity?: number
}

export const MATERIALS = {
  // 重工业合金：高金属度、中等粗糙，冷灰色温
  metal: { color: '#9aa4ad', roughness: 0.42, metalness: 0.85 } as SurfacePreset,
  // 月壤/压实 regolith：电介质 metalness=0，高粗糙
  regolith: { color: '#8a8d90', roughness: 0.97, metalness: 0 } as SurfacePreset,
  // 舷窗/全息玻璃：低粗糙、半金属感
  glass: { color: '#bfe8ff', roughness: 0.12, metalness: 0.1 } as SurfacePreset,
  // 复合材料/舱体外壳：非金属、中粗糙、暖白
  composite: { color: '#d8dde2', roughness: 0.6, metalness: 0.05 } as SurfacePreset,
  // 警示/标线橙
  hazard: { color: '#ff7a1a', roughness: 0.55, metalness: 0.2, emissive: '#ff5a00', emissiveIntensity: 0.25 } as SurfacePreset,
  // —— §186 视觉升级新增：结构钢三档（同一冷钢色温梯） ——
  // 结构钢·深：台基/摆臂/暗色支撑（发射台底板、勤务塔横梁、暗色结构件）
  steelDark: { color: '#2e3a44', roughness: 0.5, metalness: 0.78 } as SurfacePreset,
  // 结构钢·中：夹钳/桅杆/机械结构件/通用机械灰
  steelMid: { color: '#46545f', roughness: 0.42, metalness: 0.8 } as SurfacePreset,
  // 结构钢·亮：机加工亮面/铝合金盖板/锭料
  steelLight: { color: '#b9c6cf', roughness: 0.36, metalness: 0.82 } as SurfacePreset,
  // 橡胶/轮胎/密封件：纯电介质、近无高光
  rubber: { color: '#141518', roughness: 0.94, metalness: 0 } as SurfacePreset,
  // 涂装·深：车体/箱体/设备壳漆面（低金属度，避免塑料感高光）
  paintDark: { color: '#1d2126', roughness: 0.68, metalness: 0.25 } as SurfacePreset,
  // 涂装·白：舱体外白甲（与港区 PRT_WhiteArmor 同族色温）
  paintWhite: { color: '#dde3e8', roughness: 0.62, metalness: 0.06 } as SurfacePreset,
  // 太阳能板：深蓝电池面，低粗糙带金属光泽
  solarPanel: { color: '#14304a', roughness: 0.26, metalness: 0.42 } as SurfacePreset,
} satisfies Record<string, SurfacePreset>

export type MaterialKey = keyof typeof MATERIALS

/** 取一个表面预设（可局部覆写）。JSX 直接展开：<meshStandardMaterial {...surface('steelDark')} /> */
export function surface(key: MaterialKey, over?: Partial<SurfacePreset>): SurfacePreset {
  return over ? { ...MATERIALS[key], ...over } : MATERIALS[key]
}
