import { useEffect, useState } from 'react'
import { useGame } from '../store/useStore'

/**
 * 站内抵达后的鼠标恢复提示。
 * ---------------------------------------------------------------------------
 * 跨场景切换（月球 → 空间站）会重建 Canvas，Pointer Lock 通常需要一次新的用户手势。
 * `StationArrivalGate` 已尝试自动重锁；被浏览器拒绝时，这里给出可发现的提示。
 *
 * 必须保持 `pointer-events-none`：提示层不能吃掉画布点击，
 * 否则 FirstPersonController 的 `canvas.pointerdown → requestPointerLock` 兜底会失效。
 * 只在站内 FPS_ACTIVE 且确实未锁定时显示，不与 PauseOverlay（PAUSED）重叠。
 */
export default function StationResumeHint() {
  const started = useGame((s) => s.started)
  const view = useGame((s) => s.view)
  const gameState = useGame((s) => s.gameState)
  const systemOpen = useGame((s) => s.systemOpen)
  const settingsOpen = useGame((s) => s.settingsOpen)
  const [locked, setLocked] = useState(() => !!document.pointerLockElement)

  useEffect(() => {
    const onChange = () => setLocked(!!document.pointerLockElement)
    document.addEventListener('pointerlockchange', onChange)
    return () => document.removeEventListener('pointerlockchange', onChange)
  }, [])

  if (!started || view !== 'station' || gameState !== 'FPS_ACTIVE' || locked || systemOpen || settingsOpen) return null

  return (
    <div
      data-testid="station-resume-hint"
      /* §245 体验修：原位置 top-[calc(50%+64px)] 与 WALK 交互提示条（top-[calc(50%+46px)]）
         完全叠在一起 —— 到站第一眼就是两块居中面板互相压字。挪到顶部状态卡下方，
         既不挡准星、也不挡 [E] 提示；面板同步收小一档。 */
      className="absolute left-1/2 top-[118px] z-30 -translate-x-1/2 pointer-events-none select-none"
    >
      <div className="holo-panel holo-cut px-3 py-1.5 text-center">
        <div className="text-xs tracking-[0.3em] text-accent-2">STATION ARRIVAL</div>
        <div className="mt-0.5 text-xs tracking-[0.06em] text-white">
          点击画面继续 · 锁定鼠标进入第一人称
        </div>
      </div>
    </div>
  )
}
