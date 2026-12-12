import { useEffect, useState } from 'react'
import { useProgress } from '@react-three/drei'
import { useGame } from '../../store/useStore'
import { SOLAR_BODY_MAP, type SolarBodyId } from '../../game/solarSystem'
import { SolarSystemCanvas } from './SolarSystemScene'
import SolarSystemUI from '../../ui/SolarSystemUI'
import type { SolarDistanceMode, SolarSizeMode, SolarViewPreset } from './solarScale'

function readInitialPreset(): SolarViewPreset {
  const value = new URLSearchParams(window.location.search).get('preset')
  return value === 'inner' || value === 'outer' || value === 'top' ? value : 'all'
}

function readInitialDistance(): SolarDistanceMode {
  return new URLSearchParams(window.location.search).get('distance') === 'real' ? 'real' : 'compressed'
}

function readInitialBody(): SolarBodyId {
  const value = new URLSearchParams(window.location.search).get('body')
  return value && value in SOLAR_BODY_MAP ? (value as SolarBodyId) : 'earth'
}

/**
 * 独立太阳系星图视图（?view=solar）。
 * - 与主游戏的 EarthScene / LunaScene 完全解耦，不改动任何尺度锚点。
 * - 轨道根数与位置是真实数据；轨道距离与行星半径是显示尺度，UI 中明确标注。
 */
export default function SolarSystemExperience() {
  const setView = useGame((s) => s.setView)
  const [date] = useState(() => new Date())
  const [selectedId, setSelectedId] = useState<SolarBodyId>(readInitialBody)
  const [focusId, setFocusId] = useState<SolarBodyId | null>(null)
  const [distanceMode, setDistanceMode] = useState<SolarDistanceMode>(readInitialDistance)
  const [sizeMode, setSizeMode] = useState<SolarSizeMode>('relative')
  const [showOrbits, setShowOrbits] = useState(true)
  const [showLabels, setShowLabels] = useState(true)
  const [preset, setPreset] = useState<SolarViewPreset>(readInitialPreset)
  const { active, progress } = useProgress()
  const captureMode = new URLSearchParams(window.location.search).has('capture')

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setView('game')
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [setView])

  const selectBody = (id: SolarBodyId) => {
    setSelectedId(id)
    setFocusId(null)
  }

  const focusBody = () => {
    setFocusId(selectedId)
    setPreset('all')
  }

  const choosePreset = (next: SolarViewPreset) => {
    setFocusId(null)
    setPreset(next)
  }

  return (
    <div className="fixed inset-0 z-[100] overflow-hidden bg-[#02040a] text-[#dff6ff]">
      <SolarSystemCanvas
        date={date}
        distanceMode={distanceMode}
        sizeMode={sizeMode}
        showOrbits={showOrbits}
        showLabels={showLabels}
        selectedId={selectedId}
        focusId={focusId}
        preset={preset}
        onSelect={selectBody}
        captureMode={captureMode}
      />

      <SolarSystemUI
        date={date}
        selectedId={selectedId}
        distanceMode={distanceMode}
        sizeMode={sizeMode}
        showOrbits={showOrbits}
        showLabels={showLabels}
        preset={preset}
        onSelect={selectBody}
        onFocus={focusBody}
        onDistanceMode={setDistanceMode}
        onSizeMode={setSizeMode}
        onToggleOrbits={() => setShowOrbits((value) => !value)}
        onToggleLabels={() => setShowLabels((value) => !value)}
        onPreset={choosePreset}
      />

      {active && (
        <div className="pointer-events-none absolute inset-0 z-[120] flex items-center justify-center bg-[#02040a]/60">
          <div className="text-center">
            <div className="text-[10px] tracking-[0.5em] text-[#35e0ff]">SOLAR ATLAS · LOADING</div>
            <div className="mx-auto mt-3 h-1 w-56 overflow-hidden rounded bg-[#0b1622]">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#0d7fa8] to-[#35e0ff] shadow-[0_0_12px_rgba(53,224,255,0.55)] transition-[width] duration-300"
                style={{ width: `${Math.max(4, Math.min(100, progress))}%` }}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
