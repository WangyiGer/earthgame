/**
 * 模式切换过渡遮罩（互动效果优化 · Juice #5）
 * ---------------------------------------------------------------------------
 * MACRO↔FPS、进出 CINEMATIC 这类「镜头/状态机硬切」补一层淡入淡出暗幕，
 * 把跳变藏进一次 ~0.4s 的呼吸里：黑幕 0 → 0.5 → 0（进/出演出加深到 0.72）。
 *
 * 复用策略（不重复造遮罩）：
 *   · 登舰/飞行/换景 → 已有 SceneTransitionOverlay（白闪 + 黑边 + 航线字幕）
 *   · 暂停 → 已有 PauseOverlay；演出本体 → 已有 CinematicOverlay
 *   · 这里只补它们没覆盖的「模式硬切」，因此触发条件严格限制为
 *     gameState ∈ {FPS_ACTIVE, MACRO, CINEMATIC} 之间的两两切换
 *     （FPS_BUILD 的建造 HUD 进出是原地切换、无镜头跳变，不闪幕）。
 *
 * 动画只用 opacity（CSS keyframes），pointer-events-none + aria-hidden，
 * 0.42~0.6s 后归零，不遮挡任何 DOM 文本（?nolock&capture 截屏断言安全）。
 */

import { useEffect, useState } from 'react'
import { useGame, type GameFlowState } from '../../store/useStore'

/** 参与淡入淡出的模式集合 */
const FADE_STATES: GameFlowState[] = ['FPS_ACTIVE', 'MACRO', 'CINEMATIC']

interface FadePulse {
  /** 每次触发自增，用作 React key 重挂载以重播 CSS 动画 */
  n: number
  /** 进/出演出用更深的暗幕 */
  deep: boolean
}

export default function ModeFadeOverlay() {
  const [pulse, setPulse] = useState<FadePulse | null>(null)

  useEffect(() => {
    const isFadeState = (gs: GameFlowState) => FADE_STATES.includes(gs)
    const trigger = (from: GameFlowState, to: GameFlowState) => {
      if (!isFadeState(from) || !isFadeState(to)) return
      const deep = from === 'CINEMATIC' || to === 'CINEMATIC'
      setPulse((p) => ({ n: (p?.n ?? 0) + 1, deep }))
    }

    const unsub = useGame.subscribe((s, p) => {
      if (s.gameState !== p.gameState) trigger(p.gameState, s.gameState)
    })
    return unsub
  }, [])

  if (!pulse) return null

  return (
    <div
      key={pulse.n}
      data-testid="mode-fade"
      aria-hidden
      className={`mode-fade${pulse.deep ? ' mode-fade-deep' : ''}`}
    />
  )
}
