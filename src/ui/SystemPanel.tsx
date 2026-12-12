import { useEffect, useRef, useState } from 'react'
import { useGame } from '../store/useStore'
import { getMasterVolume, setMasterVolume } from '../audio/sound'
import { BUILDINGS } from '../game/constants'
import { SATELLITE_FLEET } from '../three/earth/EarthSatellites'
import type { ResourceKey } from '../game/types'

/**
 * 系统面板（T2-19 · §127 清单 3/4）：产量统计 + 设置 双 Tab。
 * 产量口径 = 500ms 采样资源、4s 滑窗折算每分钟净变化（纯 UI 观测，不动 engine）。
 * 设置 = 主音量（sound.setMasterVolume）/ 画质档（fxQuality → PostFX 降级管线）/ 键位表。
 */
const RATE_KEYS: ResourceKey[] = ['he3', 'water', 'alloy', 'components', 'credits']
const RATE_NAME: Record<string, string> = { he3: '氦-3', water: '水冰', alloy: '合金', components: '组件', credits: 'UEG 拨款' }
const KEYS: [string, string][] = [
  ['WASD / 方向键', '移动 / 平移'],
  ['鼠标', '观察 / 旋转'],
  ['Shift', '疾走'],
  ['E', '交互'],
  ['B', '建造菜单'],
  ['Tab', '基地地图'],
  ['V', '俯瞰 ↔ 第一人称'],
  ['Space', '跳跃（行走）/ 暂停（俯瞰）'],
  ['ESC', '暂停 / 取消'],
]

export default function SystemPanel() {
  // 开合以 store.systemOpen 为唯一事实源（与 TechTreePanel / PlayerController 输入让位一致）：
  // 暂停菜单「系统设置」、离线报告等外部入口经 setSystemOpen 打开本面板。
  const open = useGame((s) => s.systemOpen)
  const setOpen = useGame((s) => s.setSystemOpen)
  const [tab, setTab] = useState<'rate' | 'settings' | 'catalog'>('settings')
  const [rateRow, setRateRow] = useState<{ key: string; perMin: number }[]>([])
  const [volume, setVol] = useState(getMasterVolume())
  const fxQuality = useGame((s) => s.fxQuality)
  const setFxQuality = useGame((s) => s.setFxQuality)
  const labelsEnabled = useGame((s) => s.labelsEnabled)
  const toggleLabels = useGame((s) => s.toggleLabels)
  const paused = useGame((s) => s.speed === 0)
  const samples = useRef<{ t: number; res: Record<string, number> }[]>([])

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

  if (!open) {
    return (
      <button
        data-testid="system-panel-toggle"
        onClick={() => setOpen(true)}
        className="pointer-events-auto fixed right-4 top-24 z-30 rounded border border-[#2c4356] bg-[#0a121c]/80 px-2.5 py-1.5 text-[12px] text-[#7fb4cc] hover:border-[#35e0ff]/60"
        title="产量统计 / 设置"
      >
        ⚙
      </button>
    )
  }
  return (
    <div data-testid="system-panel" className="pointer-events-auto fixed left-1/2 top-1/2 z-30 w-[320px] max-h-[86vh] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-lg border border-[#2c4356] bg-[#0a121c]/92 p-3">
      <div className="mb-2 flex items-center justify-between">
        <div className="flex gap-1">
          {([['rate', '产量统计'], ['settings', '设置'], ['catalog', '图鉴']] as const).map(([id, label]) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              className={`rounded px-2 py-1 text-[11px] tracking-[0.14em] ${tab === id ? 'bg-[#0d2233] text-[#35e0ff]' : 'text-[#7fb4cc] hover:text-[#dff6ff]'}`}
            >
              {label}
            </button>
          ))}
        </div>
        <button onClick={() => setOpen(false)} className="text-[11px] text-[#7fb4cc] hover:text-[#dff6ff]">✕</button>
      </div>

      {tab === 'catalog' ? (
        <div className="max-h-[340px] space-y-1 overflow-y-auto pr-1">
          <div className="text-[9px] tracking-[0.2em] text-[#5c7a92]">地球轨道编队（真实 NASA 任务）</div>
          {SATELLITE_FLEET.map((s2, i) => (
            <div key={'sat' + i} className="flex items-center justify-between rounded border border-[#132535] px-2 py-1 text-[11px]">
              <span className="text-[#dff6ff]">{s2.label}</span>
              <span className="text-[9px] text-[#5c7a92]">翼展 {s2.sizeM}m · {s2.radius.toFixed(1)}R</span>
            </div>
          ))}
          <div className="pt-2 text-[9px] tracking-[0.2em] text-[#5c7a92]">建筑图鉴（{BUILDINGS.length}）</div>
          {BUILDINGS.map((b) => (
            <div key={b.id} className="rounded border border-[#132535] px-2 py-1">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-bold text-[#dff6ff]">{b.name}</span>
                <span className="text-[9px] tracking-[0.1em] text-[#5c7a92]">
                  {b.tier === 0 ? 'L0 设施' : b.tier === 1 ? 'L1 巨构' : 'L2 奇观'} · {b.planet === 'luna' ? '月面' : '地球'}
                </span>
              </div>
              <div className="mt-0.5 text-[9px] leading-snug text-[#7fb4cc]">{b.desc}</div>
            </div>
          ))}
        </div>
      ) : tab === 'rate' ? (
        <div>
          <div className="mb-1 text-[9px] tracking-[0.12em] text-[#5c7a92]">4 秒滑窗 · 每分钟净变化{paused ? '（暂停中）' : ''}</div>
          {rateRow.map((r) => (
            <div key={r.key} className="flex items-center justify-between border-b border-[#132535] py-1 text-[11px]">
              <span className="text-[#7fb4cc]">{RATE_NAME[r.key] ?? r.key}</span>
              <span className={`num-glow font-bold ${r.perMin > 0 ? 'text-[#7cffc4]' : r.perMin < 0 ? 'text-[#ff8a7a]' : 'text-[#5c7a92]'}`}>
                {r.perMin > 0 ? '+' : ''}{r.perMin}/分
              </span>
            </div>
          ))}
          <div className="mt-1 text-[9px] text-[#3a4a5c]">电力为实时库存不折算 · 信用点含拨款波动</div>
        </div>
      ) : (
        <div className="space-y-3">
          <div>
            <div className="mb-1 text-[11px] text-[#7fb4cc]">主音量</div>
            <input
              data-testid="volume-slider"
              type="range" min={0} max={1} step={0.05} value={volume}
              onChange={(e) => { const v = +e.target.value; setVol(v); setMasterVolume(v) }}
              className="w-full accent-[#35e0ff]"
            />
          </div>
          <div>
            <div className="mb-1 text-[11px] text-[#7fb4cc]">设施标签</div>
            <button
              data-testid="labels-toggle"
              onClick={toggleLabels}
              className={`holo-btn rounded px-3 py-1.5 text-[10px] tracking-widest ${labelsEnabled ? 'active' : ''}`}
              title="切换地球 / 月面设施名称标签"
            >
              标签 {labelsEnabled ? 'ON' : 'OFF'}
            </button>
          </div>
          <div>
            <div className="mb-1 text-[11px] text-[#7fb4cc]">后效画质档</div>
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
                  onClick={() => setFxQuality(q)}
                  className={`flex-1 rounded border px-2 py-1 text-[11px] ${fxQuality === q ? 'border-[#35e0ff]/70 bg-[#0d2233] text-[#35e0ff]' : 'border-[#1d3242] text-[#7fb4cc]'}`}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="mt-1 text-[9px] leading-relaxed text-[#3a4a5c]">
              高=全后效+32采样太阳光 · 中=无氛围pass+24采样+渲染1.25x · 低=无太阳光+Bloom减半+渲染1x ·
              自动=按帧率在高/中/低间自动切换（&lt;40 降 / &gt;55 升）
            </div>
          </div>
          <div>
            <div className="mb-1 text-[11px] text-[#7fb4cc]">键位</div>
            <div className="grid grid-cols-1 gap-y-0.5">
              {KEYS.map(([k, v]) => (
                <div key={k} className="flex items-center gap-2 text-[10px]">
                  <span className="min-w-[86px] rounded border border-[#35e0ff]/30 bg-[#0d2233] px-1 text-center text-[#9fe8ff]">{k}</span>
                  <span className="text-[#b8d4e8]">{v}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
