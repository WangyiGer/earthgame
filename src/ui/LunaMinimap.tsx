import { useEffect, useMemo, useRef, useState } from 'react'
import { LUNA_HUB, LUNA_LANDMARKS, LUNA_ZONES, lunaRingPath } from '../three/lunaBaseLayout'
import { computeMinimapLabelLayout } from './minimapLabels'
import { useGame } from '../store/useStore'
import { walkPlayer, orbitPan } from '../three/walkPlayerRuntime'

/**
 * 月面小地图（T2-15 · 用户：增加地图方便玩家找建筑群；Tab 切换，M 留给宏观态）
 * ----------------------------------------------------------------
 * · Tab 键切换（第一人称 WALK 下为主用场景；ORBIT 俯瞰本身全图可见，不自动弹）
 * · 内容（阶段 AZ 总平面）：七区 + 两预留色块（测控 / 发射 / 居住 / 档案 / 工业 / 作业坑 / 整备 / 采矿）
 *   + 一环环道（含南侧绕行段，SVG 线） + 地标（火箭/六足/运输车/轿厢/管道组件）
 *   + 已建设施点位 + 玩家位置与朝向锥
 * · 数据：布局真值 = lunaBaseLayout（LUNA_ZONES / LUNA_LANDMARKS / LUNA_HUB / lunaRingPath）；
 *   玩家位姿 = walkPlayerRuntime（控制器每帧写、本组件 150ms 读）
 * · 坐标换算：世界 → 图面 y 轴翻转（世界 -z 朝北）
 */

/** 图面覆盖世界范围（±200m：覆盖七区 + 外围警戒带主体，远景山脉不入图） */
const MAP_HALF_LUNA = 200
const MAP_HALF_EARTH = 60

const worldToMap = (x: number, z: number, half: number) => ({
  left: ((x + half) / (half * 2)) * 100,
  top: ((half - z) / (half * 2)) * 100,
})

/**
 * 分区色块用设计令牌（src/index.css @theme）；透明度用 color-mix 派生，不拼 hex 后缀。
 * 图面 260px / 400m ≈ 0.65px/m：功能区盒宽仅 21–45px，标签统一 3 字、9px 字号。
 */
const ZONE_STYLE: Record<string, { color: string; label: string }> = {
  comms: { color: 'var(--color-violet)', label: '测控区' },
  launch: { color: 'var(--color-amber)', label: '发射区' },
  habitat: { color: 'var(--color-ok)', label: '居住区' },
  // 档案馆格内有「◈ 高模档案馆」地标按钮自带的文字，不再叠一层分区标签
  archive: { color: 'var(--color-accent-2)', label: '' },
  industry: { color: 'var(--color-accent-2)', label: '工业区' },
  dig: { color: 'var(--color-warn)', label: '作业坑' },
  apron: { color: 'var(--color-gold)', label: '整备区' },
  mining: { color: 'var(--color-gold-2)', label: '采矿区' },
}
const withAlpha = (c: string, pct: number) => `color-mix(in srgb, ${c} ${pct}%, transparent)`

/** 一环环道 SVG 路径（世界坐标 → 400×400 viewBox：x+200, 200-z） */
const RING_SVG_PATH = (() => {
  const pts = lunaRingPath(LUNA_HUB.ringR)
  return pts.map(([x, z], i) => `${i === 0 ? 'M' : 'L'}${(x + MAP_HALF_LUNA).toFixed(1)},${(MAP_HALF_LUNA - z).toFixed(1)}`).join(' ') + ' Z'
})()

/** 高模档案馆弧线中点（与 LunaHighArchive 的 7 座展台同一条弧线；地图专用） */
const ARCHIVE_AT: [number, number] = [72, -82]

/** 地标图标键：与 LUNA_LANDMARKS 键对应；图标用 SVG 矢量绘制，杜绝缺字体环境下 Unicode 符号变豆腐块 */
const MARKERS: { key: keyof typeof LUNA_LANDMARKS; icon: string; label: string }[] = [
  { key: 'rocket', icon: 'rocket', label: '登月火箭' },
  { key: 'hexapod', icon: 'hexapod', label: '六足货运' },
  { key: 'rover', icon: 'rover', label: '运输车' },
  { key: 'elevatorPod', icon: 'pod', label: '电梯轿厢' },
  { key: 'enginePipes', icon: 'pipes', label: '管道组件' },
]

function MarkerGlyph({ kind }: { kind: string }) {
  return (
    <svg viewBox="0 0 12 12" className="block h-2.5 w-2.5 text-gold-2" fill="currentColor" aria-hidden>
      {kind === 'rocket' && <path d="M6 1L10 10H2L6 1Z" />}
      {kind === 'hexapod' && <path d="M6 1L10.3 3.5V8.5L6 11 1.7 8.5V3.5L6 1Z" />}
      {kind === 'rover' && <path d="M2 3h8v6H2z" />}
      {kind === 'pod' && <path d="M6 1l4 4H7v6H5V5H2l4-4z" />}
      {kind === 'pipes' && <circle cx="6" cy="6" r="4" />}
    </svg>
  )
}

export default function LunaMinimap({ planet = 'luna' }: { planet?: 'luna' | 'earth' }) {
  const [open, setOpen] = useState(true)
  const mapHalf = planet === 'earth' ? MAP_HALF_EARTH : MAP_HALF_LUNA
  const facilities = useGame((s) => s.facilities).filter((f) => f.planet === planet)
  const playerRef = useRef<HTMLDivElement>(null)
  const playerRef2 = useRef<HTMLDivElement>(null)
  // 阶段 CS：标签防碰撞 v2——图标固定锚点居中，文字在最顶层 overlay 按精确 px 落位，文字×文字、文字×图标双不重叠。
  const labelLayout = useMemo(() => {
    if (planet !== 'luna') return { zoneLabels: [], markerLabels: [], archiveLabel: null }
    return computeMinimapLabelLayout({
      mapPx: 260,
      halfRange: mapHalf,
      zones: LUNA_ZONES.filter((z) => ZONE_STYLE[z.id]).map((z) => ({
        id: z.id,
        x0: z.x0,
        z0: z.z0,
        x1: z.x1,
        z1: z.z1,
        label: ZONE_STYLE[z.id].label,
      })),
      markers: MARKERS.map((m) => {
        const at = LUNA_LANDMARKS[m.key] as [number, number]
        return { key: m.key, x: at[0], z: at[1], label: m.label }
      }),
      archiveAt: ARCHIVE_AT,
      archiveLabel: '高模档案馆',
    })
  }, [planet, mapHalf])

  // M 键切换（keydown 监听：WALK 的指针锁下 keydown 仍到 window）
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // T2-15：Tab = 小地图（FPS 地图惯例键）。M 键已被 PlayerController 占用
      // （宏观规划态 MACRO），此前双绑 M 会同时翻转小地图与游戏状态。
      if (e.code !== 'Tab' || e.repeat) return
      e.preventDefault()
      setOpen((v) => !v)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  /** 点击聚焦：第一人称悬停 → 平移无人机；ORBIT 纯俯瞰 → store 相机飞行 */
  const focusOn = (x: number, z: number) => {
    const g = useGame.getState()
    if (g.playerMode && walkPlayer.area === 'luna' && g.cameraMode === 'ORBIT') {
      orbitPan.x = x
      orbitPan.z = z
      orbitPan.active = true
    } else {
      g.focusCamera([x, 0, z])
    }
  }

  // 玩家位姿：150ms 低频直改 DOM（不走 setState，不与每帧渲染互抢）
  useEffect(() => {
    const timer = window.setInterval(() => {
      const p = worldToMap(walkPlayer.x, walkPlayer.z, mapHalf)
      const rot = `rotate(${walkPlayer.yaw + Math.PI}rad)`
      if (playerRef.current) {
        playerRef.current.style.left = `${p.left}%`
        playerRef.current.style.top = `${p.top}%`
        playerRef.current.style.transform = rot
      }
      if (playerRef2.current) {
        playerRef2.current.style.left = `${p.left}%`
        playerRef2.current.style.top = `${p.top}%`
        playerRef2.current.style.transform = rot
      }
    }, 150)
    return () => window.clearInterval(timer)
  }, [mapHalf])

  if (!open) {
    return (
      <button
        data-testid="minimap-toggle"
        onClick={() => setOpen(true)}
        className="pointer-events-auto fixed bottom-28 left-4 z-30 rounded border border-line-strong bg-surface/80 px-3 py-1.5 text-xs tracking-[0.2em] text-ink-muted hover:border-accent/60"
      >
        ⬡ MAP · TAB
      </button>
    )
  }

  return (
    <div
      data-testid="luna-minimap"
      data-walk-hide
      className="pointer-events-auto fixed bottom-28 left-4 z-30 w-[300px] rounded-lg border border-line-strong bg-surface/85 p-3 backdrop-blur-sm"
    >
      {/* 标题行 */}
      <div className="mb-2 flex items-center justify-between">
        <span className="text-xs font-bold tracking-[0.28em] text-accent-2">{planet === 'luna' ? 'LUNA BASE MAP' : 'EARTH PORT MAP'} · TAB</span>
        <button data-testid="minimap-toggle" onClick={() => setOpen(false)} className="text-xs text-ink-muted hover:text-ink">
          关闭
        </button>
      </div>

      {/* 图面 */}
      <div className="relative h-[260px] w-[260px] overflow-hidden rounded border border-line bg-panel">
        {/* 四区色块（仅月面） */}
        {planet === 'luna' && LUNA_ZONES.filter((z) => ZONE_STYLE[z.id]).map((z) => {
          const p0 = worldToMap(z.x0, z.z1, mapHalf)
          const p1 = worldToMap(z.x1, z.z0, mapHalf)
          const st = ZONE_STYLE[z.id]
          return (
            <div
              key={z.id}
              onClick={() => focusOn((z.x0 + z.x1) / 2, (z.z0 + z.z1) / 2)}
              className="absolute rounded-sm border cursor-pointer hover:brightness-150"
              style={{
                left: `${p0.left}%`,
                top: `${p0.top}%`,
                width: `${Math.max(2, p1.left - p0.left)}%`,
                height: `${Math.max(2, p1.top - p0.top)}%`,
                borderColor: withAlpha(st.color, 33),
                background: withAlpha(st.color, 7),
              }}
            />
          )
        })}

        {/* 一环环道（含南侧绕行段；SVG 世界坐标叠加，非缩放描边） */}
        {planet === 'luna' && (
          <svg
            viewBox={`0 0 ${MAP_HALF_LUNA * 2} ${MAP_HALF_LUNA * 2}`}
            preserveAspectRatio="none"
            className="pointer-events-none absolute inset-0 h-full w-full"
            aria-hidden
          >
            <path
              d={RING_SVG_PATH}
              fill="none"
              stroke="var(--color-gold)"
              strokeOpacity={0.55}
              strokeWidth={1.2}
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
            />
          </svg>
        )}

        {/* 已建设施点（画在图标与文字下层；文字另有深色底衬，绝不盖字） */}
        {facilities.map((f) => {
          // 设施网格坐标 → 世界（gridToWorld 同口径：gx*GRID, gy*GRID+GRID_Z_OFFSET）
          const wx = f.gx * 2
          const wz = f.gy * 2 - 6
          const p = worldToMap(wx, wz, mapHalf)
          return (
            <div
              key={f.uid}
              className="pointer-events-none absolute h-[5px] w-[5px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-ink/60"
              style={{ left: `${p.left}%`, top: `${p.top}%` }}
              title={f.defId}
            />
          )
        })}

        {/* 地标图标（仅月面；按钮固定 10×10 盒严格居中于世界坐标锚点，文字在顶层 overlay） */}
        {planet === 'luna' && MARKERS.map((m) => {
          const at = LUNA_LANDMARKS[m.key] as [number, number]
          const p = worldToMap(at[0], at[1], mapHalf)
          return (
            <button
              key={m.key}
              data-mm-icon={m.key}
              onClick={() => focusOn(at[0], at[1])}
              title={`聚焦 ${m.label}`}
              className="absolute z-10 flex h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 items-center justify-center cursor-pointer transition-transform hover:scale-125"
              style={{ left: `${p.left}%`, top: `${p.top}%` }}
            >
              <MarkerGlyph kind={m.icon} />
            </button>
          )
        })}

        {/* 高模档案馆图标（7 座高模的弧线展台，点击聚焦；固定 12×12 盒居中） */}
        {planet === 'luna' && (() => {
          const p = worldToMap(ARCHIVE_AT[0], ARCHIVE_AT[1], mapHalf)
          return (
            <button
              data-mm-icon="__archive"
              onClick={() => focusOn(ARCHIVE_AT[0], ARCHIVE_AT[1])}
              title="聚焦 高模档案馆"
              className="absolute z-10 flex h-3 w-3 -translate-x-1/2 -translate-y-1/2 items-center justify-center cursor-pointer transition-transform hover:scale-125"
              style={{ left: `${p.left}%`, top: `${p.top}%` }}
            >
              <svg viewBox="0 0 12 12" className="block h-3 w-3 text-accent-2 drop-shadow-[0_0_4px_rgba(127,233,255,0.8)]" fill="currentColor" aria-hidden>
                <path d="M6 1L11 6 6 11 1 6 6 1Z" />
              </svg>
            </button>
          )
        })()}

        {/* 顶层文字 overlay（pointer-events-none，点击穿透到下方色块/图标；零 letter-spacing 保证宽度精确） */}
        <div className="pointer-events-none absolute inset-0 z-20 overflow-hidden" aria-hidden>
          {labelLayout.zoneLabels.map((l) => (
            <span
              key={`z-${l.id}`}
              data-mm-label={l.id}
              className="absolute whitespace-nowrap rounded-[2px] bg-[#07131c]/88 px-[2px] text-[9px] leading-[11px] tracking-normal"
              style={{ left: l.x, top: l.y, color: withAlpha(ZONE_STYLE[l.id]?.color ?? '#7fe9ff', 92) }}
            >
              {l.text}
            </span>
          ))}
          {labelLayout.markerLabels.map((l) => (
            <span
              key={`m-${l.id}`}
              data-mm-label={l.id}
              className="absolute whitespace-nowrap rounded-[2px] bg-[#07131c]/88 px-[2px] text-[9px] leading-[11px] text-ink-2 tracking-normal"
              style={{ left: l.x, top: l.y }}
            >
              {l.text}
            </span>
          ))}
          {labelLayout.archiveLabel && (
            <span
              data-mm-label="__archive"
              className="absolute whitespace-nowrap rounded-[2px] bg-[#07131c]/88 px-[2px] text-[9px] leading-[11px] text-accent-2 tracking-normal"
              style={{ left: labelLayout.archiveLabel.x, top: labelLayout.archiveLabel.y }}
            >
              {labelLayout.archiveLabel.text}
            </span>
          )}
        </div>

        {/* 玩家（双 ref：开放/收合状态共用一个写入循环） */}
        <div ref={playerRef} className="absolute left-0 top-0">
          <div className="relative -translate-x-1/2 -translate-y-1/2">
            <div
              className="h-0 w-0 border-x-[6px] border-b-[14px] border-x-transparent border-b-warn drop-shadow-[0_0_4px_rgba(255,107,74,0.8)]"
              style={{ transform: 'translateY(-6px)' }}
            />
          </div>
        </div>
        <div ref={playerRef2} className="hidden" />

        {/* 网格线（淡） */}
        <div className="pointer-events-none absolute inset-0 opacity-20">
          {[25, 50, 75].map((v) => (
            <div key={`v${v}`} className="absolute top-0 h-full w-px bg-accent" style={{ left: `${v}%` }} />
          ))}
          {[25, 50, 75].map((v) => (
            <div key={`h${v}`} className="absolute left-0 h-px w-full bg-accent" style={{ top: `${v}%` }} />
          ))}
        </div>
      </div>

      {/* 图例 */}
      <div className="mt-2 flex items-center gap-3 text-xs tracking-[0.1em] text-ink-muted">
        <span className="text-warn">当前位置</span>
        <span>白点 · 已建设施</span>
        <span>{planet === 'luna' ? '世界 ±200m' : '港区 ±60m'}</span>
      </div>
    </div>
  )
}
