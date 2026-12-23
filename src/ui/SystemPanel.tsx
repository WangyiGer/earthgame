import { useEffect, useRef, useState } from 'react'
import { useGame } from '../store/useStore'
import {
  getMasterVolume,
  getMusicVolume,
  getSfxVolume,
  isAudioMuted,
  setAudioMuted,
  setMasterVolume,
  setMusicVolume,
  setSfxVolume,
  toggleAudioMuted,
} from '../audio/sound'
import {
  getMouseSensitivity,
  MOUSE_SENSITIVITY_DEFAULT,
  MOUSE_SENSITIVITY_MAX,
  MOUSE_SENSITIVITY_MIN,
  writeMouseSensitivity,
} from '../persistence/prefs'
import { BUILDINGS } from '../game/constants'
import DispatchPanel from './DispatchPanel'
import { SATELLITE_FLEET } from '../three/earth/EarthSatellites'
import { Icon } from './icons'
import type { ResourceKey } from '../game/types'
import { requestPointerResume } from './pauseResume'
import SaveManagerPanel from './SaveManagerPanel'

/**
 * 系统面板（T2-19 · §127 清单 3/4）：产量统计 + 调度 + 设置 + 图鉴。
 * 产量口径 = 500ms 采样资源、4s 滑窗折算每分钟净变化（纯 UI 观测，不动 engine）。
 * 阶段 CS：
 *  - 改用独立 settingsOpen（此前与 TechTreePanel 共用 systemOpen，且「系统设置」入口误开在暂停遮罩 z-80 下层）；
 *  - 关闭态只在开局后的正常游戏帧渲染带明确文字与图标的入口按钮（此前 CM 清理把按钮文字清空，留下右上角神秘空方框）；
 *  - 主音量 / 静音 / 画质档 / 标签持久化（刷新或读档后保留玩家设置），新增面板内一键静音开关与「继续游戏」。
 */
const RATE_KEYS: ResourceKey[] = ['he3', 'water', 'alloy', 'components', 'credits']
const RATE_NAME: Record<string, string> = { he3: '氦-3', water: '水冰', alloy: '合金', components: '组件', credits: 'UEG 拨款' }
const KEYS: [string, string][] = [
  ['WASD / 方向键', '移动 / 平移'],
  ['鼠标', '观察 / 旋转'],
  ['Shift / C', '疾走 / 下蹲（行走态）'],
  ['E / F', '交互 / 挖掘（按场景提示）'],
  ['B', '建造菜单 / 建造态'],
  ['1–9', '快捷选择蓝图'],
  ['Tab', '展开 / 收起基地地图'],
  ['M', '宏观规划 ↔ 第一人称'],
  ['V', '俯瞰 ↔ 行走视角'],
  ['Space', '跳跃（行走）/ 暂停流速（俯瞰）'],
  ['ESC', '关弹窗 / 取消建造 / 暂停'],
]

export default function SystemPanel() {
  // 独立 settingsOpen：与全息科技树（systemOpen）彻底解耦，外部入口（暂停菜单「系统设置」、右下角 HUD 按钮）均走这里
  const open = useGame((s) => s.settingsOpen)
  const setOpen = useGame((s) => s.setSettingsOpen)
  const started = useGame((s) => s.started)
  const view = useGame((s) => s.view)
  const gameState = useGame((s) => s.gameState)
  const setGameState = useGame((s) => s.setGameState)
  const offlineReport = useGame((s) => s.offlineReport)
  const cinematic = useGame((s) => s.cinematic)
  const [tab, setTab] = useState<'rate' | 'dispatch' | 'settings' | 'catalog' | 'saves'>('settings')
  const [rateRow, setRateRow] = useState<{ key: string; perMin: number }[]>([])
  const [volume, setVol] = useState(getMasterVolume())
  const [musicVol, setMusicVol] = useState(getMusicVolume())
  const [sfxVol, setSfxVol] = useState(getSfxVolume())
  const [mouseSens, setMouseSens] = useState(getMouseSensitivity())
  const [muted, setMuted] = useState(isAudioMuted)
  const fxQuality = useGame((s) => s.fxQuality)
  const setFxQuality = useGame((s) => s.setFxQuality)
  const labelsEnabled = useGame((s) => s.labelsEnabled)
  const toggleLabels = useGame((s) => s.toggleLabels)
  const paused = useGame((s) => s.speed === 0)
  const samples = useRef<{ t: number; res: Record<string, number> }[]>([])

  // 每次打开面板时与音频引擎当前值对齐（避免外部暂停菜单改过静音后这里显示旧值）
  useEffect(() => {
    if (!open) return
    setVol(getMasterVolume())
    setMusicVol(getMusicVolume())
    setSfxVol(getSfxVolume())
    setMouseSens(getMouseSensitivity())
    setMuted(isAudioMuted())
  }, [open])

  // ESC 兜底关闭（正常路径已被 CameraModeLayer capture 拦截处理，这里覆盖非 game/station 或测试直挂载场景）
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.preventDefault()
      setOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, setOpen])

  useEffect(() => {
    if (!open || tab !== 'rate') return
    const timer = window.setInterval(() => {
      const g = useGame.getState()
      const now = performance.now()
      const res: Record<string, number> = {}
      for (const k of RATE_KEYS) res[k] = g.resources[k]
      const arr = samples.current
      arr.push({ t: now, res })
      while (arr.length > 9) arr.shift()
      if (arr.length >= 2) {
        const first = arr[0]
        const last = arr[arr.length - 1]
        const minutes = (last.t - first.t) / 60000
        setRateRow(
          RATE_KEYS.map((k) => ({
            key: k,
            perMin: minutes > 0.05 ? +(((last.res[k] ?? 0) - (first.res[k] ?? 0)) / minutes).toFixed(2) : 0,
          })),
        )
      }
    }, 500)
    return () => window.clearInterval(timer)
  }, [open, tab])

  if (!started || (view !== 'game' && view !== 'station') || offlineReport || cinematic) return null

  if (!open) {
    // 只在无暂停菜单遮挡的正常帧显示入口（暂停时由 PauseOverlay 的「系统设置」按钮进入）
    if (gameState !== 'FPS_ACTIVE' && gameState !== 'MACRO') return null
    return (
      <button
        data-testid="system-panel-toggle"
        onClick={() => setOpen(true)}
        title="打开 系统设置 / 产量统计 / 调度 / 图鉴"
        className="holo-panel pointer-events-auto fixed right-4 top-24 z-30 flex items-center gap-1.5 rounded px-2.5 py-1.5 text-xs tracking-[0.12em] text-ink-2 hover:border-accent/60 hover:text-accent"
      >
        <Icon name="settings" className="h-3.5 w-3.5" />
        <span>设置 · 产量</span>
      </button>
    )
  }

  return (
    <div
      data-testid="system-panel"
      role="dialog"
      aria-modal="true"
      aria-label="系统设置与基地统计"
      className="holo-panel pointer-events-auto fixed left-1/2 top-1/2 z-[90] max-h-[88vh] w-[348px] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-lg border border-line-strong bg-surface/95 p-3 shadow-[0_0_40px_rgba(0,0,0,0.55)]"
    >
      <div className="mb-2 flex items-center justify-between gap-1">
        <div className="flex flex-wrap gap-1">
          {(
            [
              ['rate', '产量统计'],
              ['dispatch', '调度'],
              ['settings', '设置'],
              ['catalog', '图鉴'],
              ['saves', '存档'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              data-testid={`system-tab-${id}`}
              onClick={() => setTab(id)}
              className={`rounded px-1.5 py-1 text-[11px] tracking-[0.03em] ${tab === id ? 'bg-surface-2 text-accent' : 'text-ink-muted hover:text-ink'}`}
            >
              {label}
            </button>
          ))}
        </div>
        <button data-testid="system-panel-close" onClick={() => setOpen(false)} className="shrink-0 text-xs text-ink-muted hover:text-ink">
          关闭 ESC
        </button>
      </div>

      {tab === 'catalog' ? (
        <div className="max-h-[340px] space-y-1 overflow-y-auto pr-1">
          <div className="text-xs tracking-[0.2em] text-ink-faint">地球轨道编队（真实 NASA 任务）</div>
          {SATELLITE_FLEET.map((s2, i) => (
            <div key={'sat' + i} className="flex items-center justify-between rounded border border-line px-2 py-1 text-xs">
              <span className="text-ink">{s2.label}</span>
              <span className="text-xs text-ink-faint">翼展 {s2.sizeM}m · {s2.radius.toFixed(1)}R</span>
            </div>
          ))}
          <div className="pt-2 text-xs tracking-[0.2em] text-ink-faint">建筑图鉴（{BUILDINGS.length}）</div>
          {BUILDINGS.map((b) => (
            <div key={b.id} className="rounded border border-line px-2 py-1">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-ink">{b.name}</span>
                <span className="text-xs tracking-[0.1em] text-ink-faint">
                  {b.tier === 0 ? 'L0 设施' : b.tier === 1 ? 'L1 巨构' : 'L2 奇观'} · {b.planet === 'luna' ? '月面' : '地球'}
                </span>
              </div>
              <div className="mt-0.5 text-xs leading-snug text-ink-muted">{b.desc}</div>
            </div>
          ))}
        </div>
      ) : tab === 'rate' ? (
        <div>
          <div className="mb-1 text-xs tracking-[0.12em] text-ink-faint">4 秒滑窗 · 每分钟净变化{paused ? '（暂停中）' : ''}</div>
          {rateRow.length === 0 ? (
            <div className="py-3 text-center text-xs text-ink-faint">正在采样（切回本页后约 0.5 秒出数）…</div>
          ) : (
            rateRow.map((r) => (
              <div key={r.key} className="flex items-center justify-between border-b border-line py-1 text-xs">
                <span className="text-ink-muted">{RATE_NAME[r.key] ?? r.key}</span>
                <span className={`num-glow font-bold ${r.perMin > 0 ? 'text-ok' : r.perMin < 0 ? 'text-danger' : 'text-ink-faint'}`}>
                  {r.perMin > 0 ? '+' : ''}{r.perMin}/分
                </span>
              </div>
            ))
          )}
          <div className="mt-1 text-xs text-ink-faint">电力为实时库存不折算 · 信用点含拨款波动</div>
        </div>
      ) : tab === 'dispatch' ? (
        <DispatchPanel />
      ) : tab === 'saves' ? (
        <SaveManagerPanel />
      ) : (
        <div className="space-y-3">
          <div>
            <div className="mb-1 flex items-center justify-between text-xs text-ink-muted">
              <span>主音量</span>
              <span className="num-glow font-bold text-accent-2">{Math.round(volume * 100)}%</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                data-testid="mute-toggle"
                onClick={() => setMuted(toggleAudioMuted())}
                title={muted ? '取消静音' : '静音'}
                className={`flex h-7 w-8 shrink-0 items-center justify-center rounded border ${muted ? 'border-amber/60 text-amber' : 'border-line text-ink-2 hover:border-accent/50'}`}
              >
                <Icon name={muted ? 'sound-off' : 'sound-on'} className="h-3.5 w-3.5" />
              </button>
              <input
                data-testid="volume-slider"
                type="range" min={0} max={1} step={0.05} value={volume}
                onChange={(e) => {
                  const v = +e.target.value
                  setVol(v)
                  setMasterVolume(v)
                  if (v > 0 && isAudioMuted()) {
                    setAudioMuted(false)
                    setMuted(false)
                  }
                }}
                className="w-full accent-accent"
              />
            </div>
          </div>
          <div>
            <div className="mb-1 flex items-center justify-between text-xs text-ink-muted">
              <span>音乐音量</span>
              <span className="num-glow font-bold text-accent-2">{Math.round(musicVol * 100)}%</span>
            </div>
            <input
              data-testid="music-volume-slider"
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={musicVol}
              onChange={(e) => {
                const v = +e.target.value
                setMusicVol(v)
                setMusicVolume(v)
              }}
              className="w-full accent-accent"
            />
          </div>
          <div>
            <div className="mb-1 flex items-center justify-between text-xs text-ink-muted">
              <span>音效与环境声</span>
              <span className="num-glow font-bold text-accent-2">{Math.round(sfxVol * 100)}%</span>
            </div>
            <input
              data-testid="sfx-volume-slider"
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={sfxVol}
              onChange={(e) => {
                const v = +e.target.value
                setSfxVol(v)
                setSfxVolume(v)
              }}
              className="w-full accent-accent"
            />
          </div>
          <div>
            <div className="mb-1 flex items-center justify-between text-xs text-ink-muted">
              <span>鼠标灵敏度</span>
              <div className="flex items-center gap-1.5">
                <span className="num-glow font-bold text-accent-2">{mouseSens.toFixed(2)}×</span>
                <button
                  data-testid="mouse-sensitivity-reset"
                  onClick={() => {
                    setMouseSens(writeMouseSensitivity(MOUSE_SENSITIVITY_DEFAULT))
                  }}
                  className="rounded border border-line px-1.5 py-0.5 text-[10px] text-ink-faint hover:border-accent/40 hover:text-accent"
                >
                  默认
                </button>
              </div>
            </div>
            <input
              data-testid="mouse-sensitivity-slider"
              type="range"
              min={MOUSE_SENSITIVITY_MIN}
              max={MOUSE_SENSITIVITY_MAX}
              step={0.05}
              value={mouseSens}
              onChange={(e) => {
                const v = +e.target.value
                setMouseSens(writeMouseSensitivity(v))
              }}
              className="w-full accent-accent"
            />
            <div className="mt-0.5 text-[10px] text-ink-faint">作用于步行 / EVA / 座舱观察视角，实时生效</div>
          </div>
          <div className="flex items-center justify-between">
            <div className="text-xs text-ink-muted">设施标签</div>
            <button
              data-testid="labels-toggle"
              onClick={toggleLabels}
              className={`holo-btn rounded px-3 py-1 text-xs tracking-widest ${labelsEnabled ? 'active' : ''}`}
              title="切换地球 / 月面设施名称标签"
            >
              {labelsEnabled ? 'ON' : 'OFF'}
            </button>
          </div>
          <div>
            <div className="mb-1 text-xs text-ink-muted">后效画质档</div>
            <div className="flex gap-1">
              {(
                [
                  { q: 'high', label: '高' },
                  { q: 'medium', label: '中' },
                  { q: 'low', label: '低' },
                  { q: 'auto', label: '自动' },
                ] as const
              ).map(({ q, label }) => (
                <button
                  key={q}
                  data-testid={`fx-quality-${q}`}
                  onClick={() => setFxQuality(q)}
                  className={`flex-1 rounded border px-2 py-1 text-xs ${fxQuality === q ? 'border-accent/70 bg-surface-2 text-accent' : 'border-line text-ink-muted'}`}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="mt-1 text-xs leading-relaxed text-ink-faint">
              高=全后效+32采样太阳光 · 中=无氛围pass+24采样+渲染1.25x · 低=无太阳光+Bloom减半+渲染1x ·
              自动=按帧率在高/中/低间自动切换（&lt;40 降 / &gt;55 升）· 自动保存
            </div>
          </div>
          <div>
            <div className="mb-1 text-xs text-ink-muted">键位</div>
            <div className="grid grid-cols-1 gap-y-0.5">
              {KEYS.map(([k, v]) => (
                <div key={k} className="flex items-center gap-2 text-xs">
                  <span className="min-w-[92px] rounded border border-accent/30 bg-surface-2 px-1 text-center text-[11px] text-accent-2">{k}</span>
                  <span className="text-[11px] text-ink-2">{v}</span>
                </div>
              ))}
            </div>
          </div>
          <div className="flex gap-2 border-t border-line/70 pt-2.5">
            {gameState === 'PAUSED' ? (
              <>
                <button
                  data-testid="settings-back-pause"
                  onClick={() => setOpen(false)}
                  className="holo-btn flex-1 rounded px-2 py-1.5 text-xs tracking-wider"
                >
                  回暂停菜单
                </button>
                <button
                  data-testid="settings-resume"
                  onClick={() => {
                    setOpen(false)
                    requestPointerResume(setGameState)
                  }}
                  className="holo-btn active flex-1 rounded px-2 py-1.5 text-xs font-bold tracking-wider"
                >
                  继续游戏
                </button>
              </>
            ) : (
              <button
                data-testid="settings-resume"
                onClick={() => setOpen(false)}
                className="holo-btn active w-full rounded px-2 py-1.5 text-xs font-bold tracking-wider"
              >
                完成并返回游戏
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
