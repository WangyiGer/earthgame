import { useEffect, useState } from 'react'
import { useGame } from '../store/useStore'
import { STORAGE_KEYS } from '../persistence'
import { inRocketSequence } from '../game/viewMachine'

/** 首次行走只教学三个必需动作，完整键位可在系统设置中查看。 */
const FLAG = STORAGE_KEYS.walkTutorial

type TutorialView = 'luna' | 'earth' | 'station' | 'port'

/** 各场景的行走教学文案：港区/空间站没有建造与挖掘，不再写「B 建造 / F 挖掘」 */
const ROWS_BY_VIEW: Record<TutorialView, [string, string][]> = {
  luna: [
    ['WASD / 鼠标', '移动 / 观察'],
    ['E', '交互'],
    ['V / ESC', '返回俯瞰'],
  ],
  earth: [
    ['WASD / 鼠标', '移动 / 观察'],
    ['E', '交互'],
    ['V / ESC', '返回俯瞰'],
  ],
  station: [
    ['WASD / 鼠标', '移动 / 观察'],
    ['E', '交互 · 开门 · 全息台'],
    ['V / ESC', '返回俯瞰'],
  ],
  port: [
    ['WASD / 鼠标', '移动 / 观察'],
    ['E', '交互 · 点火演练'],
    ['Shift', '疾行'],
  ],
}

export default function WalkTutorial() {
  const cameraMode = useGame((s) => s.cameraMode)
  const view = useGame((s) => s.view)
  const gameState = useGame((s) => s.gameState)
  // §BI 坐火箭过场（含 EVA）期间不显示，也不消耗 8s 自动收起计时；回到月面再教学
  const inSeq = inRocketSequence(gameState)
  const [dismissed, setDismissed] = useState(() => localStorage.getItem(FLAG) === '1')
  const [autoHide, setAutoHide] = useState(false)

  useEffect(() => {
    if (cameraMode !== 'WALK' || dismissed || inSeq) return
    const t = window.setTimeout(() => {
      localStorage.setItem(FLAG, '1')
      setAutoHide(true)
    }, 8000)
    return () => window.clearTimeout(t)
  }, [cameraMode, dismissed, inSeq])

  const close = () => {
    localStorage.setItem(FLAG, '1')
    setDismissed(true)
  }

  if (cameraMode !== 'WALK' || dismissed || autoHide || inSeq) return null
  const rows = ROWS_BY_VIEW[view as TutorialView] ?? ROWS_BY_VIEW.luna
  return (
    <div
      data-testid="walk-tutorial"
      className="pointer-events-auto fixed inset-x-0 bottom-24 z-40 mx-auto w-[min(520px,calc(100vw-32px))] cursor-pointer rounded-lg border border-line-strong bg-surface/92 p-3 backdrop-blur-sm"
      onClick={close}
    >
      <div className="mb-2 flex items-center justify-between gap-3">
        <span className="text-[12px] font-bold tracking-[0.18em] text-accent-2">行走模式</span>
        <span className="text-xs whitespace-nowrap text-ink-muted">点击关闭 · 完整键位见系统设置</span>
      </div>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        {rows.map(([k, v]) => (
          <div key={k} className="flex shrink-0 items-center gap-1.5 text-xs whitespace-nowrap">
            <span className="shrink-0 rounded border border-accent/40 bg-surface-2 px-1.5 py-0.5 text-center font-bold text-accent-2">{k}</span>
            <span className="text-ink-2">{v}</span>
          </div>
        ))}
      </div>
    </div>
  )
}