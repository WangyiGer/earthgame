import { useEffect, useState } from 'react'
import { useGame } from '../store/useStore'
import { isAudioMuted, toggleAudioMuted } from '../audio/sound'
import { Icon } from './icons'
import { Button, Panel } from './primitives'
import { requestPointerResume } from './pauseResume'

/**
 * 暂停覆盖层（重构阶段 3）：唯一恢复入口是点击 → 重新请求 PointerLock。
 * 字符 / emoji（✓ 💾 ⚙ ▣）改 SVG Icon；hex 遮罩改 bg-bg token。
 * 保留 e2e 契约：data-testid="pause-overlay" / "pause-save" / "pause-settings" / "pause-back-title"。
 * 阶段 CS 修复：「系统设置」改开独立 settingsOpen（暂停期间 PauseOverlay 自身让位隐藏，关闭设置自动回到暂停菜单），
 * 避免此前设置面板开在 z-30 被本层 z-80 遮挡、点击画面误恢复游戏的问题。
 */
export default function PauseOverlay() {
  const started = useGame((s) => s.started)
  const view = useGame((s) => s.view)
  const gameState = useGame((s) => s.gameState)
  const settingsOpen = useGame((s) => s.settingsOpen)
  const offlineReport = useGame((s) => s.offlineReport)
  const setGameState = useGame((s) => s.setGameState)
  const save = useGame((s) => s.save)
  const setSettingsOpen = useGame((s) => s.setSettingsOpen)
  const backToTitle = useGame((s) => s.backToTitle)
  const [muted, setMuted] = useState(isAudioMuted)
  const [saved, setSaved] = useState<boolean | null>(null)
  const [leaving, setLeaving] = useState(false)

  // 每次进入暂停时同步真实静音状态，并复位保存结果提示（否则上次结果会一直留在按钮上）
  useEffect(() => {
    if (gameState === 'PAUSED') {
      setMuted(isAudioMuted())
      setSaved(null)
      setLeaving(false)
    }
  }, [gameState, view])

  // 阶段 CW：离线报告展示期间暂停菜单让位（即便异常态 gameState 已是 PAUSED，也绝不以 z-80 盖死 z-70 离线报告）
  if (!started || gameState !== 'PAUSED' || (view !== 'game' && view !== 'station') || settingsOpen || offlineReport) return null

  const resume = () => requestPointerResume(setGameState)

  return (
    <div
      data-testid="pause-overlay"
      onClick={resume}
      className="absolute inset-0 z-[80] flex cursor-pointer select-none items-center justify-center bg-bg/75 backdrop-blur-[3px]"
    >
      {/* 语义化继续按钮铺满背景：键盘 Tab + Enter 可触发（click 冒泡到外层 resume 一次），避免外层 role=button 嵌套真实按钮 */}
      <button
        type="button"
        aria-label="点击继续游戏"
        className="absolute inset-0 z-0 cursor-pointer focus-visible:outline focus-visible:outline-1 focus-visible:-outline-offset-2 focus-visible:outline-accent"
      />
      <Panel cut corner scanlines className="relative z-10 min-w-[380px] px-10 py-8 text-center">
        <div className="text-xs tracking-[0.36em] text-accent-2">模拟已暂停</div>
        <div className="mt-3 text-[24px] font-bold tracking-[0.18em] text-ink">点击屏幕继续游戏</div>
        <div className="mt-2 text-xs tracking-[0.14em] text-ink-dim">点击后重新锁定鼠标 · CLICK TO RESUME</div>
        <div className="mt-5 border-t border-line/70 pt-4 text-xs tracking-[0.1em] text-ink-faint">
          ESC 或失去鼠标锁定会暂停 · 点击画面或下方继续恢复锁定
        </div>
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
          <Button
            variant="ghost"
            data-testid="pause-save"
            data-save-ok={saved === null ? undefined : saved ? '1' : '0'}
            onClick={(e) => {
              e.stopPropagation()
              void save()
                .then((ok) => setSaved(ok))
                .catch(() => setSaved(false))
            }}
            className="holo-cut px-3 py-1.5 tracking-[0.16em]"
          >
            <Icon name={saved === null ? 'save' : saved ? 'check' : 'warning'} className="h-3.5 w-3.5" />
            {saved === null ? '保存进度' : saved ? '已保存' : '保存失败'}
          </Button>
          <Button
            variant="ghost"
            data-testid="pause-settings"
            onClick={(e) => {
              e.stopPropagation()
              document.exitPointerLock?.()
              setSettingsOpen(true)
            }}
            className="holo-cut px-3 py-1.5 tracking-[0.16em]"
          >
            <Icon name="settings" className="h-3.5 w-3.5" />
            系统设置
          </Button>
          <Button
            variant="ghost"
            data-testid="pause-mute"
            onClick={(e) => {
              e.stopPropagation()
              setMuted(toggleAudioMuted())
            }}
            className="holo-cut px-3 py-1.5 tracking-[0.16em]"
          >
            <Icon name={muted ? 'sound-off' : 'sound-on'} className="h-3.5 w-3.5" />
            音效 · {muted ? '已静音' : '开启'}
          </Button>
          <Button
            variant="danger"
            data-testid="pause-back-title"
            disabled={leaving}
            data-saving={leaving ? '1' : '0'}
            onClick={(e) => {
              e.stopPropagation()
              if (leaving) return
              setLeaving(true)
              // 阶段 CV：返回标题前先把距上次 5s 自动存档之间的进度落盘；保存失败也不把玩家困在暂停菜单
              void Promise.resolve(save())
                .catch(() => false)
                .finally(() => {
                  backToTitle()
                })
            }}
            className="holo-cut px-3 py-1.5 tracking-[0.16em]"
          >
            <Icon name="arrow-left" className="h-3.5 w-3.5" />
            返回标题
          </Button>
        </div>
      </Panel>
    </div>
  )
}
