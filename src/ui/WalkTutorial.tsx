import { useEffect, useState } from 'react'
import { useGame } from '../store/useStore'
import { STORAGE_KEYS } from '../persistence'

/** 首次行走只教学三个必需动作，完整键位可在系统设置中查看。 */
const FLAG = STORAGE_KEYS.walkTutorial
const ROWS: [string, string][] = [
  ['WASD / 鼠标', '移动 / 观察'],
  ['E', '交互'],
  ['V / ESC', '返回俯瞰'],
]

export default function WalkTutorial() {
  const cameraMode = useGame((s) => s.cameraMode)
  const [dismissed, setDismissed] = useState(() => localStorage.getItem(FLAG) === '1')
  const [autoHide, setAutoHide] = useState(false)

  useEffect(() => {
    if (cameraMode !== 'WALK' || dismissed) return
    const t = window.setTimeout(() => {
      localStorage.setItem(FLAG, '1')
      setAutoHide(true)
    }, 8000)
    return () => window.clearTimeout(t)
  }, [cameraMode, dismissed])

  const close = () => {
    localStorage.setItem(FLAG, '1')
    setDismissed(true)
  }

  if (cameraMode !== 'WALK' || dismissed || autoHide) return null
  return (
    <div
      data-testid="walk-tutorial"
      className="pointer-events-auto fixed inset-x-0 bottom-24 z-40 mx-auto w-[min(360px,calc(100vw-32px))] cursor-pointer rounded-lg border border-[#2c4356] bg-[#0a121c]/92 p-3 backdrop-blur-sm"
      onClick={close}
    >
      <div className="mb-2 flex items-center justify-between gap-3">
        <span className="text-[12px] font-bold tracking-[0.18em] text-[#7fd8ff]">行走模式</span>
        <span className="text-[10px] text-[#7fb4cc]">点击关闭 · 完整键位见系统设置</span>
      </div>
      <div className="flex items-center justify-between gap-2">
        {ROWS.map(([k, v]) => (
          <div key={k} className="flex min-w-0 flex-1 items-center gap-1.5 text-[11px]">
            <span className="shrink-0 rounded border border-[#35e0ff]/40 bg-[#0d2233] px-1.5 py-0.5 text-center font-bold text-[#9fe8ff]">{k}</span>
            <span className="truncate text-[#b8d4e8]">{v}</span>
          </div>
        ))}
      </div>
    </div>
  )
}
