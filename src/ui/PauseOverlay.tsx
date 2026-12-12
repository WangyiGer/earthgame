import { useState } from 'react'
import { useGame } from '../store/useStore'
import { isAudioMuted, toggleAudioMuted } from '../audio/sound'

/**
 * 第一阶段暂停覆盖层。
 * 唯一恢复入口：用户点击 → 重新请求 PointerLock → PlayerController.onLock 将状态切回 FPS_ACTIVE。
 */
export default function PauseOverlay() {
  const started = useGame((s) => s.started)
  const view = useGame((s) => s.view)
  const gameState = useGame((s) => s.gameState)
  const setGameState = useGame((s) => s.setGameState)
  const save = useGame((s) => s.save)
  const setSystemOpen = useGame((s) => s.setSystemOpen)
  const backToTitle = useGame((s) => s.backToTitle)
  const [muted, setMuted] = useState(isAudioMuted)
  const [saved, setSaved] = useState(false)

  if (!started || gameState !== 'PAUSED' || (view !== 'game' && view !== 'station')) return null

  const resume = () => {
    const canvas = document.querySelector('canvas')
    if (!canvas) return
    if (document.pointerLockElement === canvas) {
      setGameState('FPS_ACTIVE')
      return
    }
    const result = canvas.requestPointerLock() as unknown
    if (result && typeof (result as Promise<void>).catch === 'function') {
      ;(result as Promise<void>).catch(() => {
        // 保持 PAUSED，让玩家再次点击；绝不回落到轨道相机。
      })
    }
  }

  return (
    <div
      data-testid="pause-overlay"
      role="button"
      tabIndex={0}
      onClick={resume}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') resume()
      }}
      className="absolute inset-0 z-[80] flex items-center justify-center bg-[#02060c]/72 backdrop-blur-[3px] cursor-pointer select-none"
    >
      <div className="holo-panel holo-corner holo-cut scanlines px-10 py-8 text-center min-w-[360px]">
        <div className="text-[10px] tracking-[0.5em] text-[#7fd8ef]">SIMULATION PAUSED</div>
        <div className="text-[24px] font-bold tracking-[0.18em] text-white mt-3">点击屏幕继续游戏</div>
        <div className="text-[11px] tracking-[0.16em] text-[#9fb8cc] mt-2">CLICK TO RESUME · 将重新锁定鼠标</div>
        <div className="mt-5 pt-4 border-t border-[#35e0ff22] text-[10px] text-[#6f97ab] tracking-[0.12em]">
          ESC 或失去鼠标锁定会暂停 · WASD 移动 · 鼠标观察
        </div>
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
          <button
            data-testid="pause-save"
            onClick={(e) => {
              e.stopPropagation()
              save()
              setSaved(true)
            }}
            className="holo-btn holo-cut rounded px-3 py-1 text-[10px] tracking-[0.2em]"
          >
            {saved ? '✓ 已保存' : '💾 保存进度'}
          </button>
          <button
            data-testid="pause-settings"
            onClick={(e) => {
              e.stopPropagation()
              setSystemOpen(true)
            }}
            className="holo-btn holo-cut rounded px-3 py-1 text-[10px] tracking-[0.2em]"
          >
            ⚙ 系统设置
          </button>
          <button
            onClick={(e) => {
              e.stopPropagation()
              setMuted(toggleAudioMuted())
            }}
            className="holo-btn holo-cut rounded px-3 py-1 text-[10px] tracking-[0.2em]"
          >
            音效 · {muted ? '已静音 OFF' : '开启 ON'}
          </button>
          <button
            data-testid="pause-back-title"
            onClick={(e) => {
              e.stopPropagation()
              backToTitle()
            }}
            className="holo-btn holo-btn-danger holo-cut rounded px-3 py-1 text-[10px] tracking-[0.2em]"
          >
            ▣ 返回标题
          </button>
        </div>
      </div>
    </div>
  )
}
