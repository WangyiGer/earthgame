import { useState } from 'react'
import { useGame } from '../store/useStore'
import { supplyLevel, dustEff, moraleMult, MORALE_MAX, radiationMult, microMeteorForecast } from '../game/pressure'

/** 基地状态：正常时只留摘要；断供、月尘、辐射或陨石预警自动展开。 */
export default function PressurePanel() {
  const stress = useGame((s) => s.stress)
  const dust = useGame((s) => s.dust ?? 0)
  const planet = useGame((s) => s.planet)
  const sweepDust = useGame((s) => s.sweepDust)
  const alloy = useGame((s) => s.resources.alloy)
  const morale = useGame((s) => s.morale ?? MORALE_MAX)
  const moraleChoice = useGame((s) => s.moraleChoice)
  const chooseMorale = useGame((s) => s.chooseMorale)
  const day = useGame((s) => s.day)
  const [expanded, setExpanded] = useState(false)
  const rad = radiationMult({ day } as never)
  const meteor = microMeteorForecast({ day } as never)
  const lvl = supplyLevel({ stress } as never, planet)
  const tone = lvl === 1 ? '#7cffb2' : lvl > 0 ? '#ffb545' : '#ff5147'
  const label = lvl === 1 ? '运行正常' : lvl > 0 ? '供电降效 ×0.7' : '设施停摆'
  const days = (stress?.[planet] ?? 0).toFixed(1)
  const alertDetails = lvl !== 1 || dust > 0.2 || rad < 1 || meteor !== null
  const showDetails = expanded || alertDetails

  return (
    <div
      data-testid="pressure-panel"
      data-walk-hide
      className="absolute bottom-[96px] left-[calc(var(--panel-w)+32px)] z-20 w-[232px] max-lg:bottom-[88px] max-lg:left-[calc(var(--panel-w)+16px)] max-md:left-2"
    >
      <button
        type="button"
        data-testid="pressure-toggle"
        aria-expanded={showDetails}
        onClick={() => setExpanded((value) => !value)}
        className="holo-panel holo-cut flex w-full items-center justify-between gap-2 px-3 py-2 text-left"
      >
        <span className="text-[12px] font-bold text-[#dff6ff]">基地状态</span>
        <span data-testid="pressure-level" className="font-mono-num text-[11px] font-bold" style={{ color: tone }}>
          ● {label}
        </span>
        <span className="text-[10px] text-[#7fd8ef]">{showDetails ? '▲' : '▾'}</span>
      </button>

      {!showDetails ? (
        <div className="holo-panel mt-1 flex items-center justify-between px-3 py-1.5 text-[11px] text-[#8fb8cc]">
          <span>月尘 {Math.round(dust * 100)}%</span>
          <span>士气 {Math.round(morale)}</span>
        </div>
      ) : (
        <div className="holo-panel holo-cut mt-1 px-3 py-2.5">
          <div className="flex items-center justify-between text-[11px] text-[#8fb8cc]">
            <span>断供 {days} 天</span>
            <span>≥3天停摆 · ≥6天损毁</span>
          </div>
          <div className="mt-2 flex items-center justify-between gap-2">
            <span className="text-[11px] text-[#8fb8cc]">
              月尘 {Math.round(dust * 100)}% · 光伏 {Math.round(dustEff({ dust } as never) * 100)}%
            </span>
            <button
              data-testid="sweep-dust"
              onClick={sweepDust}
              disabled={alloy < 20 || dust <= 0}
              title="吹扫月尘（20 合金），恢复光伏效率"
              className="holo-btn rounded px-2 py-1 text-[10px] disabled:opacity-40"
            >
              吹扫 ⚙20
            </button>
          </div>

          {(rad < 1 || meteor !== null) && (
            <div className="mt-2 border-t border-[#35e0ff22] pt-2 text-[11px]">
              {rad < 1 && (
                <div data-testid="radiation-row" className="flex justify-between text-[#ffb545]">
                  <span>☢ 辐射期（18–21天）</span>
                  <span className="font-mono-num">乘员 ×{rad.toFixed(2)}</span>
                </div>
              )}
              {meteor !== null && (
                <div data-testid="meteor-row" className="mt-1 flex justify-between gap-2 text-[#ff5147]">
                  <span>☄ 微陨石预报</span>
                  <span className="font-mono-num">{meteor.toFixed(1)} 天后</span>
                </div>
              )}
            </div>
          )}

          <div className="mt-2 border-t border-[#35e0ff22] pt-2">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-[#8fb8cc]">士气 {Math.round(morale)}</span>
              <span className="font-mono-num" style={{ color: morale < 50 ? '#ffb545' : '#7cffb2' }}>
                产能 ×{moraleMult({ morale } as never).toFixed(2)}
              </span>
            </div>
            {moraleChoice ? (
              <div className="mt-1.5 text-[11px] text-[#7fb4cc]">
                已抉择：{moraleChoice === 'overtime' ? '加班' : moraleChoice === 'evacuate' ? '撤离' : '牺牲'}
              </div>
            ) : (
              <div className="mt-1.5 flex gap-1.5">
                <button data-testid="morale-overtime" onClick={() => chooseMorale('overtime')} title="+4工位 −15士气" className="holo-btn rounded px-2 py-1 text-[10px]">加班</button>
                <button data-testid="morale-evacuate" onClick={() => chooseMorale('evacuate')} title="−4工位 +10士气" className="holo-btn rounded px-2 py-1 text-[10px]">撤离</button>
                <button data-testid="morale-sacrifice" onClick={() => chooseMorale('sacrifice')} title="−2工位 +5士气 +500₵" className="holo-btn rounded px-2 py-1 text-[10px]">牺牲</button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
