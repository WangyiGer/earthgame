import type { FxQuality } from '../game/types'
import type { AutoQualityLevel } from './autoQualityBus'

export type FrameloopMode = 'always' | 'never'

/**
 * R3F frameloop 决策：
 *  - 页面不可见（切后台/最小化）时停帧（'never'），杜绝后台 GPU 空烧；
 *  - 月面标题屏（view === 'game' && !started）保持原有停帧行为；
 *  - 其余视图正常 'always'。
 */
export function resolveFrameloop(view: string, started: boolean, pageVisible: boolean): FrameloopMode {
  if (!pageVisible) return 'never'
  return view === 'game' && !started ? 'never' : 'always'
}

export interface RenderDprInput {
  fxQuality: FxQuality
  autoLevel: AutoQualityLevel
  view: string
  planet: string
  flightCloak: boolean
  devicePixelRatio?: number
}

/**
 * 渲染 DPR 解析：
 *  - flightCloak 升空段恒为 [1, 1]；
 *  - 手动 high / medium / low 数值与 SceneCanvas 原公式 100% 一致（含宏观视图 1.25× SSAA）；
 *  - auto 档按 PostFX 的 autoLevel 步进联动分辨率上限（不加 SSAA，避免跨档分辨率跳变振荡）：
 *      high → [1, 1.5] / medium → [1, 1.25] / low → [0.75, 1]（单调递减）。
 */
export function resolveRenderDpr(input: RenderDprInput): number | [number, number] {
  if (input.flightCloak) return [1, 1]
  if (input.fxQuality === 'low') return [0.75, 1]
  if (input.fxQuality === 'medium') return [1, 1.25]
  if (input.fxQuality === 'high') {
    const ssaaView = input.view === 'polar' || (input.view === 'game' && (input.planet === 'luna' || input.planet === 'earth'))
    if (ssaaView) return Math.min((input.devicePixelRatio || 1) * 1.25, 2)
    return [1, 1.5]
  }
  // fxQuality === 'auto'
  if (input.autoLevel === 'low') return [0.75, 1]
  if (input.autoLevel === 'medium') return [1, 1.25]
  return [1, 1.5]
}
