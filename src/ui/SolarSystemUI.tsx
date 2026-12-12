import { useMemo, type ReactNode } from 'react'
import { useGame } from '../store/useStore'
import {
  AU_KM,
  currentDistanceAU,
  SOLAR_BODIES,
  SOLAR_BODY_MAP,
  type SolarBody,
  type SolarBodyId,
} from '../game/solarSystem'
import type { SolarDistanceMode, SolarSizeMode, SolarViewPreset } from '../three/solar/solarScale'

interface SolarSystemUIProps {
  date: Date
  selectedId: SolarBodyId
  distanceMode: SolarDistanceMode
  sizeMode: SolarSizeMode
  showOrbits: boolean
  showLabels: boolean
  preset: SolarViewPreset
  onSelect: (id: SolarBodyId) => void
  onFocus: () => void
  onDistanceMode: (mode: SolarDistanceMode) => void
  onSizeMode: (mode: SolarSizeMode) => void
  onToggleOrbits: () => void
  onToggleLabels: () => void
  onPreset: (preset: SolarViewPreset) => void
}

const NUMBER = new Intl.NumberFormat('zh-CN')

function formatKm(km: number): string {
  if (km >= 100_000_000) return `${(km / 100_000_000).toFixed(3)} 亿 km`
  if (km >= 1_000_000) return `${(km / 1_000_000).toFixed(1)} 百万 km`
  return `${NUMBER.format(Math.round(km))} km`
}

function formatPeriod(body: SolarBody): string {
  if (body.kind === 'star') return '—'
  if (body.orbitalPeriodDays < 1_000) return `${body.orbitalPeriodDays.toFixed(1)} 天`
  return `${(body.orbitalPeriodDays / 365.256).toFixed(2)} 年`
}

function formatRotation(body: SolarBody): string {
  if (body.kind === 'star') return '25.38 天'
  const hours = Math.abs(body.rotationHours)
  const text = hours >= 48 ? `${(hours / 24).toFixed(1)} 天` : `${hours.toFixed(1)} 小时`
  return body.rotationHours < 0 ? `${text} · 逆行` : text
}

function formatTemp(value: number): string {
  return `${value > 0 ? '+' : ''}${NUMBER.format(value)} °C`
}

function formatDate(date: Date): string {
  return new Intl.DateTimeFormat('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'Asia/Shanghai',
  })
    .format(date)
    .replace(/\//g, '-')
}

function Row({ k, v, accent }: { k: string; v: string; accent?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-[#35e0ff0d] py-[3px] last:border-b-0">
      <span className="shrink-0 text-[9px] tracking-[0.12em] text-[#6f97ab]">{k}</span>
      <span className={`text-right text-[10px] ${accent ? 'text-[#ffd9a0]' : 'text-[#c7e7f3]'}`}>{v}</span>
    </div>
  )
}

function SegButton({
  active,
  children,
  onClick,
  testId,
}: {
  active: boolean
  children: ReactNode
  onClick: () => void
  testId?: string
}) {
  return (
    <button
      type="button"
      data-testid={testId}
      onClick={onClick}
      className={`rounded border px-2 py-[4px] text-[9px] tracking-[0.1em] transition-colors ${
        active
          ? 'border-[#ffd9a0]/65 bg-[#ffd9a0]/10 text-[#ffe7c4] shadow-[0_0_10px_rgba(255,217,160,0.12)]'
          : 'border-transparent text-[#6f97ab] hover:border-[#35e0ff33] hover:text-[#bfeaff]'
      }`}
    >
      {children}
    </button>
  )
}

function Toggle({ active, children, onClick, testId }: { active: boolean; children: ReactNode; onClick: () => void; testId?: string }) {
  return (
    <button
      type="button"
      data-testid={testId}
      onClick={onClick}
      className={`flex items-center gap-1.5 text-[9px] tracking-[0.12em] transition-colors ${
        active ? 'text-[#bfeaff]' : 'text-[#4f7186]'
      }`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${active ? 'bg-[#35e0ff] shadow-[0_0_8px_#35e0ff]' : 'bg-[#315267]'}`} />
      {children}
    </button>
  )
}

export default function SolarSystemUI({
  date,
  selectedId,
  distanceMode,
  sizeMode,
  showOrbits,
  showLabels,
  preset,
  onSelect,
  onFocus,
  onDistanceMode,
  onSizeMode,
  onToggleOrbits,
  onToggleLabels,
  onPreset,
}: SolarSystemUIProps) {
  const setView = useGame((s) => s.setView)
  const started = useGame((s) => s.started)
  const selected = SOLAR_BODY_MAP[selectedId]
  const selectedPositionAU = useMemo(() => currentDistanceAU(selected, date), [selected, date])
  const dateLabel = useMemo(() => formatDate(date), [date])

  const compact = distanceMode === 'compressed'
  const sizeNote = sizeMode === 'relative' ? '行星直径互相比值真实，太阳单独缩放' : '行星半径按幂次放大，便于观察小行星'

  return (
    <div className="pointer-events-none fixed inset-0 z-[110] text-[#dff6ff]">
      {/* 顶部左侧：标题 / 历元 / 返回 */}
      <div className="pointer-events-auto absolute left-5 top-5 w-[min(390px,calc(100vw-2.5rem))]">
        <div className="holo-panel holo-corner holo-cut scanlines bg-[#04101a]/90 p-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="text-[9px] tracking-[0.42em] text-[#5fd3ef]">UEG · ORBITAL ATLAS</div>
              <h1 className="mt-1.5 text-[28px] font-bold leading-none tracking-[0.18em] text-white [text-shadow:0_0_30px_rgba(53,224,255,0.3)]">
                太阳系星图
              </h1>
              <div className="mt-1.5 text-[9px] tracking-[0.3em] text-[#7fb4cc]">SOLAR SYSTEM · TRUE ORBITAL SNAPSHOT</div>
            </div>
            <button
              type="button"
              onClick={() => setView('game')}
              className="holo-btn shrink-0 rounded border border-[#35e0ff33] px-2.5 py-1.5 text-[10px] tracking-[0.16em] text-[#9fd9ef]"
              title={started ? '返回地月指挥视图' : '返回标题屏'}
            >
              ← {started ? '指挥' : '标题'}
            </button>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-x-3 border-t border-[#35e0ff1c] pt-2">
            <Row k="快照历元" v={`${dateLabel} CST`} />
            <Row k="数据口径" v="JPL · NASA" />
            <Row k="轨道距离" v={compact ? '压缩 · AU^0.62' : '真实 AU · 线性'} accent />
            <Row k="行星尺寸" v={sizeMode === 'relative' ? '相对真实' : '可读放大'} accent />
          </div>
          <div className="mt-2 text-[8px] leading-relaxed tracking-[0.08em] text-[#4f7186]">
            根数为 JPL 近似轨道根数（1800–2050），行星位置由开普勒方程实时求解；轨道距离与太阳直径是显示尺度，不是游戏世界坐标。
          </div>
        </div>
      </div>

      {/* 右侧：选中天体资料卡 */}
      <div className="pointer-events-auto absolute right-5 top-5 w-[min(310px,calc(100vw-2.5rem))]">
        <div className="holo-panel holo-corner holo-cut scanlines bg-[#04101a]/90 p-4" data-testid="solar-planet-panel" data-planet={selected.id}>
          <div className="flex items-center justify-between text-[8px] tracking-[0.3em] text-[#5fd3ef]">
            <span>PLANET DOSSIER</span>
            <span>{String(SOLAR_BODIES.findIndex((b) => b.id === selected.id) + 1).padStart(2, '0')} / {String(SOLAR_BODIES.length).padStart(2, '0')}</span>
          </div>
          <div className="mt-2 flex items-center gap-3 border-b border-[#35e0ff1c] pb-3">
            <span
              className="h-10 w-10 shrink-0 rounded-full border border-white/20"
              style={{ backgroundColor: selected.color, boxShadow: `0 0 22px ${selected.color}99` }}
            />
            <div className="min-w-0">
              <div className="text-[26px] font-bold leading-none text-[#ffe7c4]">{selected.name}</div>
              <div className="mt-1 text-[9px] tracking-[0.2em] text-[#7fb4cc]">
                {selected.enName} · {selected.kind === 'star' ? '恒星' : selected.kind === 'dwarf' ? '矮行星' : '行星'}
              </div>
            </div>
          </div>
          <p className="mt-3 min-h-[52px] text-[11px] leading-relaxed text-[#9fc4d4]">{selected.description}</p>
          <div className="mt-2">
            <Row k="赤道直径" v={`${NUMBER.format(Math.round(selected.radiusKm * 2))} km`} />
            <Row k="日均距离" v={selected.kind === 'star' ? '—' : formatKm(selected.meanDistanceKm)} />
            <Row k="公转周期" v={formatPeriod(selected)} />
            <Row k="自转周期" v={formatRotation(selected)} />
            <Row k="转轴倾角" v={`${selected.axialTiltDeg.toFixed(2)}°`} />
            <Row k="已确认卫星" v={selected.kind === 'star' ? '—' : `${selected.moons}`} />
            <Row k="平均温度" v={formatTemp(selected.meanTempC)} />
            <Row k="当前日心距" v={selected.kind === 'star' ? '0 AU' : `${selectedPositionAU.toFixed(3)} AU · ${formatKm(selectedPositionAU * AU_KM)}`} accent />
          </div>
          <div className="mt-3 flex items-center gap-2">
            <button
              type="button"
              onClick={onFocus}
              className="holo-btn holo-btn-gold holo-corner holo-cut flex-1 rounded px-3 py-2 text-[10px] tracking-[0.18em] text-[#ffe7c4]"
            >
              ◎ 定位到{selected.kind === 'star' ? '太阳' : '本星'}
            </button>
            <a
              href="https://nssdc.gsfc.nasa.gov/planetary/factsheet/"
              target="_blank"
              rel="noreferrer"
              className="rounded border border-[#35e0ff26] px-2.5 py-2 text-[9px] tracking-[0.1em] text-[#7fb4cc] hover:border-[#35e0ff66] hover:text-[#bfeaff]"
            >
              NASA ↗
            </a>
          </div>
          <div className="mt-2 text-[8px] leading-relaxed tracking-[0.06em] text-[#4f7186]">
            {sizeNote}。位置为 {dateLabel} 的黄道日心坐标，轨道倾角与偏心率均按根数计算。
          </div>
        </div>
      </div>

      {/* 底部：比例控制 / 视角 / 天体索引 */}
      <div className="pointer-events-auto absolute bottom-3 left-1/2 w-[min(1180px,94vw)] -translate-x-1/2">
        <div className="holo-panel holo-cut bg-[#04101a]/92 px-3 py-2">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <div className="flex items-center gap-1.5">
              <span className="text-[9px] tracking-[0.16em] text-[#6f97ab]">轨道距离</span>
              <SegButton active={compact} onClick={() => onDistanceMode('compressed')} testId="distance-compressed">
                压缩视图
              </SegButton>
              <SegButton active={!compact} onClick={() => onDistanceMode('real')} testId="distance-real">
                真实 AU
              </SegButton>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="text-[9px] tracking-[0.16em] text-[#6f97ab]">行星尺寸</span>
              <SegButton active={sizeMode === 'relative'} onClick={() => onSizeMode('relative')} testId="size-relative">
                相对真实
              </SegButton>
              <SegButton active={sizeMode === 'readable'} onClick={() => onSizeMode('readable')} testId="size-readable">
                可读放大
              </SegButton>
            </div>
            <div className="flex items-center gap-3">
              <Toggle active={showOrbits} onClick={onToggleOrbits} testId="toggle-orbits">
                轨道线
              </Toggle>
              <Toggle active={showLabels} onClick={onToggleLabels} testId="toggle-labels">
                天体标签
              </Toggle>
            </div>
            <div className="ml-auto flex items-center gap-1">
              <span className="mr-1 text-[9px] tracking-[0.16em] text-[#6f97ab]">视角</span>
              {(['all', 'inner', 'outer', 'top'] as SolarViewPreset[]).map((item) => (
                <SegButton key={item} active={preset === item} onClick={() => onPreset(item)} testId={`preset-${item}`}>
                  {item === 'all' ? '全景' : item === 'inner' ? '内行星' : item === 'outer' ? '外行星' : '俯视'}
                </SegButton>
              ))}
            </div>
          </div>

          <div className="mt-2 flex items-center gap-1 overflow-x-auto border-t border-[#35e0ff14] pt-2">
            <span className="mr-1 shrink-0 text-[8px] tracking-[0.16em] text-[#4f7186]">天体索引</span>
            {SOLAR_BODIES.map((body) => (
              <button
                key={body.id}
                type="button"
                data-testid={`body-chip-${body.id}`}
                onClick={() => onSelect(body.id)}
                className={`shrink-0 rounded-full border px-2 py-[3px] text-[9px] tracking-[0.1em] transition-all ${
                  selected.id === body.id
                    ? 'border-[#ffd9a0]/70 bg-[#ffd9a0]/10 text-[#ffe7c4] shadow-[0_0_10px_rgba(255,217,160,0.15)]'
                    : 'border-[#35e0ff1a] text-[#6f97ab] hover:border-[#35e0ff55] hover:text-[#bfeaff]'
                }`}
              >
                <span className="mr-1 inline-block h-1.5 w-1.5 rounded-full align-middle" style={{ backgroundColor: body.color }} />
                {body.name}
              </button>
            ))}
          </div>
        </div>
        <div className="mt-1 flex flex-wrap items-center justify-between gap-2 px-1 text-[8px] tracking-[0.12em] text-[#4f7186]">
          <span>
            轨道：JPL Approximate Positions · 直径/温度：NASA NSSDC · 贴图：Solar System Scope (CC BY 4.0) + NASA/JHUAPL
          </span>
          <span className="text-[#6f97ab]">
            实际尺寸无法与轨道距离同屏等比例；星图把“方位/偏心率/倾角/相位”保持真实，把距离与半径分开缩放。真实 AU 下行星以发光定位标记显示。
          </span>
        </div>
      </div>
    </div>
  )
}
