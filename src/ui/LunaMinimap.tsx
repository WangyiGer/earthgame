import { useEffect, useMemo, useRef, useState } from 'react'
import { LUNA_HUB, LUNA_LANDMARKS, LUNA_ZONES, lunaRingPath } from '../three/lunaBaseLayout'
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

let mapHalf = MAP_HALF_LUNA
const worldToMap = (x: number, z: number) => ({
  left: ((x + mapHalf) / (mapHalf * 2)) * 100,
  top: ((mapHalf - z) / (mapHalf * 2)) * 100,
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

/** 地标图标：与 LUNA_LANDMARKS 键对应 */
const MARKERS: { key: keyof typeof LUNA_LANDMARKS; icon: string; label: string }[] = [
  { key: 'rocket', icon: '▲', label: '登月火箭' },
  { key: 'hexapod', icon: '⬢', label: '六足货运' },
  { key: 'rover', icon: '▦', label: '重型运输车' },
  { key: 'elevatorPod', icon: '⇡', label: '电梯轿厢' },
  { key: 'enginePipes', icon: '⚙', label: '管道组件' },
]

export default function LunaMinimap({ planet = 'luna' }: { planet?: 'luna' | 'earth' }) {
  const [open, setOpen] = useState(true)
  mapHalf = planet === 'earth' ? MAP_HALF_EARTH : MAP_HALF_LUNA
  const facilities = useGame((s) => s.facilities).filter((f) => f.planet === planet)
  const playerRef = useRef<HTMLDivElement>(null)
  const playerRef2 = useRef<HTMLDivElement>(null)
  // E-缺陷（§125.4 标签重叠）：地标图面距离过近时后者只显示图标，不铺文字
  const markerLayout = useMemo(() => {
    const placed: { left: number; top: number }[] = []
    return MARKERS.map((m) => {
      const at = LUNA_LANDMARKS[m.key] as [number, number]
      const p = worldToMap(at[0], at[1])
      const hideLabel = placed.some((q) => Math.abs(q.left - p.left) < 17 && Math.abs(q.top - p.top) < 11)
      placed.push(p)
      return { key: m.key, icon: m.icon, label: m.label, at, p, hideLabel }
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- worldToMap 读模块级 mapHalf，planet 变化后需重算
  }, [planet])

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
      const p = worldToMap(walkPlayer.x, walkPlayer.z)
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
  }, [])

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
          const p0 = worldToMap(z.x0, z.z1)
          const p1 = worldToMap(z.x1, z.z0)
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
            >
              <span
                className="absolute left-0.5 top-0.5 whitespace-nowrap text-[9px] leading-none tracking-[0.04em] pointer-events-none"
                style={{ color: withAlpha(st.color, 85) }}
              >
                {st.label}
              </span>
            </div>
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

        {/* 地标（仅月面；重叠时后者只显示图标） */}
        {planet === 'luna' && markerLayout.map((m) => (
          <button
            key={m.key}
            onClick={() => focusOn(m.at[0], m.at[1])}
            title={`聚焦 ${m.label}`}
            className="absolute -translate-x-1/2 -translate-y-1/2 text-center cursor-pointer hover:scale-125 transition-transform"
            style={{ left: `${m.p.left}%`, top: `${m.p.top}%` }}
          >
            <div className="text-[10px] leading-none text-gold-2">{m.icon}</div>
            {!m.hideLabel && (
              <div className="mt-0.5 whitespace-nowrap text-[9px] leading-none tracking-[0.04em] text-ink-2">{m.label}</div>
            )}
          </button>
        ))}

        {/* 高模档案馆（2026-11-27）：7 座用户高模的弧线展台，点击聚焦 */}
        {planet === 'luna' && (() => {
          const p = worldToMap(ARCHIVE_AT[0], ARCHIVE_AT[1])
          return (
            <button
              onClick={() => focusOn(ARCHIVE_AT[0], ARCHIVE_AT[1])}
              title="聚焦 高模档案馆"
              className="absolute -translate-x-1/2 -translate-y-1/2 text-center cursor-pointer hover:scale-125 transition-transform"
              style={{ left: `${p.left}%`, top: `${p.top}%` }}
            >
              <div className="text-[11px] leading-none text-accent-2 drop-shadow-[0_0_4px_rgba(127,233,255,0.8)]">◈</div>
              <div className="mt-0.5 whitespace-nowrap text-[9px] leading-none tracking-[0.04em] text-accent-2">高模档案馆</div>
            </button>
          )
        })()}

        {/* 已建设施点 */}
        {facilities.map((f) => {
          // 设施网格坐标 → 世界（gridToWorld 同口径：gx*GRID, gy*GRID+GRID_Z_OFFSET）
          const wx = f.gx * 2
          const wz = f.gy * 2 - 6
          const p = worldToMap(wx, wz)
          return (
            <div
              key={f.uid}
              className="absolute h-[5px] w-[5px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-ink/80"
              style={{ left: `${p.left}%`, top: `${p.top}%` }}
              title={f.defId}
            />
          )
        })}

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
