/**
 * 尾焰配色（G2 航线视觉差异化）
 * ------------------------------------------------------------
 * 去程（月→站）：淡蓝核心 —— CH4/LOX 干净焰色（现有口径，不动）。
 * 返航（站/地→月）：重载合金/组件，推力档位"脏"得多 ——
 * 深橙外焰 + 亮黄核心，一眼与去程拉开差距。
 *
 * 数值刻意压在 1.x：三通道全拉高会被 Bloom 洗成一根白棒（见 LaunchPlume 注释）。
 */
export interface PlumePalette {
  /** 核心焰 */
  core: [number, number, number]
  /** 外焰/光晕 */
  outer: [number, number, number]
  /** 喷口光晕 */
  halo: [number, number, number]
  /** 动态光源颜色 */
  light: string
  /** 马赫环亮节（仅一级） */
  mach: [number, number, number]
}

/** 去程（月→站）：淡蓝 */
export const PLUME_COOL: PlumePalette = {
  core: [0.62, 1.05, 1.75],
  outer: [1.4, 0.5, 0.13],
  halo: [1.5, 0.78, 0.3],
  light: '#ffaa00',
  mach: [1.35, 1.6, 2.2],
}

/** 返航（站/地→月）：深橙 + 亮黄 */
export const PLUME_WARM: PlumePalette = {
  core: [1.72, 1.06, 0.3],
  outer: [1.78, 0.72, 0.12],
  halo: [1.86, 1.12, 0.34],
  light: '#ff8a2a',
  mach: [1.95, 1.32, 0.5],
}

/** 二级真空焰专用：色相同上，但按真空喇叭焰的口径微调 */
export const VACUUM_COOL: PlumePalette = {
  core: [0.55, 0.78, 1.65],
  outer: [0.55, 0.42, 1.5],
  halo: [0.7, 0.9, 1.9],
  light: '#9ec6ff',
  mach: [0.55, 0.78, 1.65],
}

export const VACUUM_WARM: PlumePalette = {
  core: [1.78, 1.08, 0.32],
  outer: [1.7, 0.66, 0.12],
  halo: [1.82, 1.1, 0.38],
  light: '#ff9a3c',
  mach: [1.78, 1.08, 0.32],
}

export function launchPalette(warm: boolean): PlumePalette {
  return warm ? PLUME_WARM : PLUME_COOL
}

export function vacuumPalette(warm: boolean): PlumePalette {
  return warm ? VACUUM_WARM : VACUUM_COOL
}

/** 返航航线（重载货船口径） */
export function isReturnRoute(route: string | null | undefined): boolean {
  return route === 'earth-luna' || route === 'station-luna'
}
