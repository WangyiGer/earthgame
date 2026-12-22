import { useLayoutEffect, useState } from 'react'
import { useGame } from '../store/useStore'
import { cockpitKeyHints, cockpitTelemetry, type CockpitTelemetry } from '../three/rocket/cockpit'
import { approachSnapshot, DOCK_RANGE } from '../three/rocket/approach'
import { isReturnRoute } from '../three/rocket/plumePalette'
import { ENABLE_EVA } from '../three/EvaView'

/**
 * 座舱 HUD（阶段 C 基础遥测 + 阶段 D 交会/对接）
 * ------------------------------------------------------------
 * 数据源是 `cockpitTelemetry` 与 `approachSnapshot()`（都由 3D 侧每帧写入），
 * 这里以 10Hz 轮询取快照 —— 每帧 setState 会让 React 跟着渲染 60 次/秒，
 * 在这种"只读仪表"的场景里纯属浪费，而且会打断帧时间。
 *
 * 三段式：COCKPIT（姿态保持）→ APPROACH（距离倒数 + E 锁定）→ DOCKING（贴合进度）。
 * 距离读的是 `approach.range`，和窗外空间站的真实位置同源，不是另一条动画时间轴。
 */
const POLL_MS = 100

/**
 * HUD 颜色统一走设计令牌（src/index.css @theme），不写裸 hex；
 * 半透明光晕用 color-mix 从同一令牌派生，主题改色时座舱自动跟随。
 */
const C = {
  ok: 'var(--color-ok)',
  amber: 'var(--color-amber)',
  accent: 'var(--color-accent)',
  accent2: 'var(--color-accent-2)',
  ink: 'var(--color-ink)',
  muted: 'var(--tx-secondary)',
  bg: 'var(--color-bg)',
} as const
const withAlpha = (c: string, pct: number) => `color-mix(in srgb, ${c} ${pct}%, transparent)`

function fmtTime(t: number): string {
  const m = Math.floor(t / 60)
  const s = t - m * 60
  return `${String(m).padStart(2, '0')}:${s.toFixed(1).padStart(4, '0')}`
}

const COCKPIT_STATES = ['ROCKET_COCKPIT', 'ROCKET_APPROACH', 'ROCKET_DOCKING']

export default function CockpitHud() {
  const gameState = useGame((s) => s.gameState)
  /** §CK 返航（站内月港 → 月面基地）：同一套座舱 HUD，文案换成返航/着陆口径 */
  const returning = useGame((s) => isReturnRoute(s.rocketRoute))
  const [t, setT] = useState<CockpitTelemetry>({ ...cockpitTelemetry })
  const [a, setA] = useState(() => approachSnapshot())

  const live = COCKPIT_STATES.includes(gameState)

  // useLayoutEffect + 立即采样：进入 COCKPIT 的那一帧就用 3D 侧刚写入的遥测渲染，
  // 否则首帧读到的还是上一段的陈旧快照（blending=false → §BL 键位提示条会在落座
  // 前闪一下再消失）。
  useLayoutEffect(() => {
    if (!live) return
    setT({ ...cockpitTelemetry })
    setA(approachSnapshot())
    const iv = window.setInterval(() => {
      setT({ ...cockpitTelemetry })
      setA(approachSnapshot())
    }, POLL_MS)
    return () => window.clearInterval(iv)
  }, [live])

  if (!live) return null

  const approaching = gameState === 'ROCKET_APPROACH'
  const docking = gameState === 'ROCKET_DOCKING'
  const aborting = approaching && a.mode === 'abort'
  const rejected = approaching && a.reject > 0
  /** T2-12 转移段：玩家可手动推进/反推的窗口 */
  const transfer = approaching && a.mode === 'transfer'
  /** §BL 座舱段键位提示（F 出舱行走 / E 跳过等待），落座完成后出现；返航时无 F、E 改为进场 */
  const keyHints = cockpitKeyHints(gameState, t.blending, ENABLE_EVA, returning)

  const fuelPct = Math.max(0, Math.min(1, t.fuel)) * 100
  // §CK 返航文案（RETURNING）：同一套 HUD 面板，标题 / 提示 / 状态名改为「返航月面 · 进场 · 着陆」
  let title: { cap: string; main: string }
  if (docking) {
    title = returning ? { cap: 'TOUCHDOWN · LOCKED', main: '着陆 · 支腿锁定' } : { cap: 'DOCKING · HARD MATE', main: '对接 · 姿态锁定' }
  } else if (transfer) {
    title = { cap: 'RENDEZVOUS · TRANSFER BURN', main: '手动变轨 · 推进交会' }
  } else if (approaching) {
    title = returning
      ? { cap: 'DESCENT · APPROACH', main: '月面进场 · 月面基地着陆区' }
      : { cap: 'RENDEZVOUS · APPROACH', main: '交会接近 · 领航员号空间站' }
  } else {
    title = returning
      ? { cap: 'RETURN COCKPIT · CONTROL TRANSFERRED', main: '座舱接管 · 返航月面' }
      : { cap: 'COCKPIT · CONTROL TRANSFERRED', main: '座舱接管 · 姿态保持' }
  }

  let hint: string
  if (docking) {
    hint = returning ? '已着陆 · 正在转场' : '已完成对接 · 正在转场'
  } else if (transfer) {
    hint =
      a.burn === 'prograde'
        ? '主推进中 · 继续按 W 收拢距离'
        : a.burn === 'retro'
          ? '反推中 · 按 W 改为主推以接近'
          : '按 W 主推接近 / S 反推远离 · 未推进将滑行回落'
  } else if (approaching) {
    if (aborting) hint = returning ? '偏离着陆走廊 · 复飞中（自动重新进场）' : '错过泊位 · 复飞中（自动重新接近）'
    else if (a.canDock) hint = returning ? '自动着陆程序接管 · 无需操作' : '自动对接程序接管 · 无需操作'
    else
      hint = returning
        ? `接近中 · 距着陆窗口 ${Math.max(0, Math.round(a.range - DOCK_RANGE))} m`
        : `接近中 · 距窗口 ${Math.max(0, Math.round(a.range - DOCK_RANGE))} m`
  } else if (t.blending) {
    hint = '落座中 · 座舱系统自检'
  } else if (t.locked) {
    hint = returning ? '鼠标环视 · 自动返航进场' : '鼠标环视 · 自动交会对接'
  } else {
    hint = returning ? '点击画面接管视线 · 自动返航进场' : '点击画面接管视线 · 自动交会'
  }

  return (
    <div className="absolute inset-0 z-30 pointer-events-none select-none">
      {/* 舷窗玻璃感：极轻的冷色渐晕，避免"看不到玻璃"的失重感 */}
      <div
        className="absolute inset-0"
        style={{ background: 'radial-gradient(ellipse at 50% 46%, rgba(120,200,255,0) 42%, rgba(4,10,16,0.72) 100%)' }}
      />

      {/* 顶部标题 + 任务时钟 */}
      <div className="absolute top-[86px] left-1/2 -translate-x-1/2 text-center">
        <div className="holo-caption-title text-xs tracking-[0.5em] text-accent-2">{title.cap}</div>
        <div className="holo-caption text-[13px] font-semibold tracking-[0.18em] text-white mt-1">{title.main}</div>
        <div className="font-mono-num text-xs tracking-[0.25em] text-ink-dim/70 mt-1">
          T+ {fmtTime(t.flightT)}
        </div>
      </div>

      {/* 左侧：高度 / 速度 / 距离（交会段把 ALT 换成 RANGE） */}
      <div className="absolute left-5 top-1/2 -translate-y-1/2 holo-panel holo-cut px-3.5 py-2.5 w-[168px]">
        <div className="holo-title pb-1 border-b border-accent/13">FLIGHT DATA</div>
        {approaching || docking ? (
          <>
            <Row label="RANGE" value={a.range >= 1000 ? (a.range / 1000).toFixed(2) : `${Math.round(a.range)}`} unit={a.range >= 1000 ? 'km' : 'm'} accent={a.canDock} />
            <Row label="RATE" value={`${a.rate > 0 ? '+' : ''}${a.rate.toFixed(1)}`} unit="m/s" />
            {a.eta !== null && <Row label="ETA" value={fmtTime(a.eta)} unit="" accent={transfer} />}
            {/* §BH：交会/对接段已进地球轨道（白闪转场后），ALT 读轨道高度 km（412.5 km） */}
            <Row label="ALT" value={(t.altitude / 1000).toFixed(1)} unit="km" />
          </>
        ) : (
          <>
            <Row label="ALT" value={`${Math.round(t.altitude).toLocaleString()}`} unit="m" />
            <Row label="VEL" value={`${Math.round(t.speed).toLocaleString()}`} unit="m/s" />
            <Row label="THR" value={`${Math.round(t.thrust)}`} unit="%" />
          </>
        )}
        <div className="mt-1.5">
          <div className="flex items-center justify-between text-xs tracking-[0.22em] text-accent-2">
            <span>FUEL</span>
            <span className="font-mono-num text-ink">{fuelPct.toFixed(0)}%</span>
          </div>
          <div className="mt-1 h-[3px] w-full bg-accent/13 overflow-hidden">
            <div
              className="h-full"
              style={{
                width: `${fuelPct.toFixed(1)}%`,
                background: fuelPct > 30 ? C.ok : C.amber,
                boxShadow: '0 0 6px currentColor',
                transition: 'width 180ms linear',
              }}
            />
          </div>
        </div>
      </div>

      {/* 右侧：飞行阶段 / 交会状态 */}
      <div className="absolute right-5 top-1/2 -translate-y-1/2 holo-panel holo-cut px-3.5 py-2.5 w-[190px]">
        <div className="holo-title pb-1 border-b border-accent/13">VEHICLE</div>
        {returning ? (
          <>
            <Status label="货舱段" state="在轨 · 滑行" tone="ok" />
            <Status label="发动机" state="已关机 · 滑行" tone="ok" />
          </>
        ) : (
          <>
            <Status label="S-IC 一级" state="已分离" tone="ok" />
            <Status label="S-II 二级" state="滑行 · MECO" tone="ok" />
          </>
        )}
        {approaching || docking ? (
          <>
            <Status
              label="交会模式"
              state={
                docking
                  ? returning
                    ? 'TOUCHDOWN'
                    : 'DOCKING'
                  : aborting
                    ? 'GO AROUND'
                    : transfer
                      ? a.burn === 'prograde'
                        ? 'TRANSFER · 主推'
                        : a.burn === 'retro'
                          ? 'TRANSFER · 反推'
                          : 'TRANSFER · 待推进'
                      : a.canDock
                        ? returning
                          ? 'AUTO LAND'
                          : 'AUTO DOCK'
                        : 'CLOSING'
              }
              tone={aborting ? 'warn' : a.canDock || docking ? 'ok' : transfer ? 'warn' : 'idle'}
            />
            {transfer && a.windowLeft !== null && (
              <Status label="变轨窗口" state={`T-${a.windowLeft.toFixed(1)}s`} tone={a.windowLeft < 3 ? 'warn' : 'idle'} />
            )}
            <Status label="尝试次数" state={`#${a.attempts + 1}`} tone="idle" />
            <Status label={returning ? '着陆区' : '对接口'} state={`${DOCK_RANGE} m 窗口`} tone="idle" />
          </>
        ) : (
          <>
            <Status label="RCS 姿控" state="自动" tone="idle" />
            <Status label="交会窗口" state={`T-${t.holdLeft.toFixed(1)}s`} tone={t.holdLeft < 3 ? 'warn' : 'idle'} />
          </>
        )}
      </div>

      {/* 中心：座舱段是视线基准；交会段换成锁定环 + 距离读数 */}
      {approaching || docking ? (
        <LockReticle canDock={a.canDock} docking={docking} aborting={aborting} rejected={rejected} text={a.text} progress={a.progress} returning={returning} />
      ) : (
        <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-8 h-8 opacity-45">
          <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-1.5 h-1.5 rounded-full border border-accent-2" />
          <div className="absolute left-1/2 top-0 h-2 w-px bg-accent-2/70 -translate-x-1/2" />
          <div className="absolute left-1/2 bottom-0 h-2 w-px bg-accent-2/70 -translate-x-1/2" />
          <div className="absolute top-1/2 left-0 w-2 h-px bg-accent-2/70 -translate-y-1/2" />
          <div className="absolute top-1/2 right-0 w-2 h-px bg-accent-2/70 -translate-y-1/2" />
        </div>
      )}

      {/* T2-12 转移段：推进方向引导（方向箭头 + W/S 键位 + ETA），让玩家知道该按什么 */}
      {transfer && <TransferBurnPanel burn={a.burn} eta={a.eta} rangeText={a.text} windowLeft={a.windowLeft} />}

      {/* 对接进度条 */}
      {docking && (
        <div data-testid="dock-progress" className="absolute left-1/2 bottom-[92px] -translate-x-1/2 w-[280px]">
          <div className="flex items-center justify-between text-xs tracking-[0.28em] text-ok mb-1">
            <span>{returning ? 'TOUCHDOWN' : 'HARD MATE'}</span>
            <span className="font-mono-num">{Math.round(a.progress * 100)}%</span>
          </div>
          <div className="h-[3px] w-full bg-ok/13 overflow-hidden">
            <div
              className="h-full bg-ok"
              style={{ width: `${(a.progress * 100).toFixed(1)}%`, boxShadow: `0 0 8px ${C.ok}` }}
            />
          </div>
        </div>
      )}

      {/* 底部操作提示 */}
      <div className="absolute left-1/2 bottom-8 -translate-x-1/2 holo-panel holo-cut px-4 py-2 text-center">
        <div className="text-xs tracking-[0.3em] text-accent-2">
          {docking
            ? returning
              ? 'TOUCHDOWN CONTROL'
              : 'AUTOPILOT'
            : approaching
              ? returning
                ? 'LANDING CONTROL'
                : 'RENDEZVOUS CONTROL'
              : t.locked
                ? 'POINTER LOCKED'
                : 'INTERACTION REQUIRED'}
        </div>
        <div className="text-xs text-ink-dim mt-0.5 tracking-[0.06em]">{hint}</div>
        {keyHints.length > 0 && (
          <div
            data-testid="cockpit-key-hints"
            className="mt-1.5 pt-1.5 border-t border-accent/13 flex items-center justify-center gap-3 text-[11px] tracking-[0.16em] text-ink-dim"
          >
            {keyHints.map((k) => (
              <span key={k.key} className="inline-flex items-center gap-1.5 whitespace-nowrap">
                <span className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-sm border border-accent-2/45 text-[10px] font-bold leading-none text-accent-2">
                  {k.key}
                </span>
                {k.label}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* 未锁定时的呼吸提示：指针锁必须由用户手势触发，不能自动请求 */}
      {!approaching && !docking && !t.locked && !t.blending && (
        <div
          className="absolute left-1/2 top-[calc(50%+96px)] -translate-x-1/2 text-xs tracking-[0.28em] text-accent-2 animate-pulse"
          style={{ textShadow: `0 0 10px ${C.accent}` }}
        >
          CLICK TO TAKE CONTROL
        </div>
      )}
    </div>
  )
}

/**
 * T2-12 转移段推进引导面板：方向箭头 + W/S 键位 + ETA + 窗口倒计时。
 * 让玩家一眼知道"现在该按 W 还是 S"——不推进就滑行回落，推进则提前交会。
 */
function TransferBurnPanel({
  burn,
  eta,
  rangeText,
  windowLeft,
}: {
  burn: 'none' | 'prograde' | 'retro'
  eta: number | null
  rangeText: string
  windowLeft: number | null
}) {
  // 方向箭头：prograde 朝上（接近），retro 朝下（远离），none 灰态
  const active = burn !== 'none'
  const color = burn === 'prograde' ? C.ok : burn === 'retro' ? C.amber : C.muted
  const arrowDir = burn === 'retro' ? 'rotate(180deg)' : 'none'
  return (
    <div className="absolute left-1/2 bottom-[150px] -translate-x-1/2 holo-panel holo-cut px-5 py-3 text-center">
      <div className="text-xs tracking-[0.32em] text-accent-2 mb-2">TRANSFER BURN · 手动变轨</div>
      <div className="flex items-center justify-center gap-5">
        {/* 方向箭头 */}
        <div className="relative w-10 h-12 flex items-center justify-center">
          <div
            className="w-0 h-0"
            style={{
              borderLeft: '9px solid transparent',
              borderRight: '9px solid transparent',
              borderBottom: `16px solid ${color}`,
              transform: arrowDir,
              opacity: active ? 1 : 0.35,
              filter: active ? `drop-shadow(0 0 6px ${color})` : undefined,
            }}
          />
        </div>
        {/* 键位 + 读数 */}
        <div className="text-left">
          <div className="flex items-center gap-2">
            <KeyCap label="W" active={burn === 'prograde'} />
            <span className="text-xs text-ink-dim tracking-[0.18em]">主推 · 接近</span>
          </div>
          <div className="flex items-center gap-2 mt-1">
            <KeyCap label="S" active={burn === 'retro'} />
            <span className="text-xs text-ink-dim tracking-[0.18em]">反推 · 远离</span>
          </div>
        </div>
        <div className="border-l border-accent/13 pl-4 ml-1">
          <div className="font-mono-num text-[15px] text-ink" style={{ textShadow: `0 0 8px ${withAlpha(C.accent, 27)}` }}>
            {rangeText}
          </div>
          <div className="text-xs tracking-[0.24em] text-ink-dim mt-0.5">距离</div>
          <div className="font-mono-num text-[12px] mt-1" style={{ color: active ? color : C.muted }}>
            {eta !== null ? `ETA ${fmtTime(eta)}` : 'ETA --'}
          </div>
          {windowLeft !== null && (
            <div className="text-xs tracking-[0.2em] text-ink-dim/70 mt-0.5">窗口 T-{windowLeft.toFixed(1)}s</div>
          )}
        </div>
      </div>
      {burn === 'none' && (
        <div className="text-xs text-amber/80 tracking-[0.1em] mt-2 animate-pulse">未推进 · 正在滑行回落</div>
      )}
    </div>
  )
}

/** 键帽：按下高亮 */
function KeyCap({ label, active }: { label: string; active: boolean }) {
  return (
    <span
      className="inline-flex items-center justify-center w-5 h-5 rounded-sm border text-xs font-bold"
      style={{
        borderColor: active ? C.ok : withAlpha(C.muted, 40),
        color: active ? C.bg : C.muted,
        background: active ? C.ok : 'transparent',
        boxShadow: active ? `0 0 8px ${withAlpha(C.ok, 53)}` : undefined,
      }}
    >
      {label}
    </span>
  )
}

/** 交会锁定环：四条角标 + 距离读数，进入窗口转绿并显示 E 提示 */
function LockReticle({
  canDock,
  docking,
  aborting,
  rejected,
  text,
  progress,
  returning = false,
}: {
  canDock: boolean
  docking: boolean
  aborting: boolean
  rejected: boolean
  text: string
  progress: number
  /** §CK 返航：读数改成着陆口径（着陆区 / TOUCHDOWN） */
  returning?: boolean
}) {
  const color = docking ? C.ok : aborting ? C.amber : canDock ? C.ok : C.accent2
  const size = 92
  const arm = 18
  const corner = (rot: number) => (
    <div
      key={rot}
      className="absolute"
      style={{
        width: arm,
        height: arm,
        transform: `rotate(${rot}deg)`,
        borderTop: `1.5px solid ${color}`,
        borderLeft: `1.5px solid ${color}`,
        top: rot === 0 || rot === 90 ? 0 : undefined,
        bottom: rot === 180 || rot === 270 ? 0 : undefined,
        left: rot === 0 || rot === 270 ? 0 : undefined,
        right: rot === 90 || rot === 180 ? 0 : undefined,
        opacity: 0.9,
      }}
    />
  )
  return (
    <div data-testid="dock-reticle" className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
      <div className="relative" style={{ width: size, height: size }}>
        {[0, 90, 180, 270].map(corner)}
        {/* §151 对齐十字线：四向细刻度，帮助玩家对准对接港 */}
        <div className="absolute left-1/2 top-0 h-2 w-px -translate-x-1/2" style={{ background: `${withAlpha(color, 60)}` }} />
        <div className="absolute left-1/2 bottom-0 h-2 w-px -translate-x-1/2" style={{ background: `${withAlpha(color, 60)}` }} />
        <div className="absolute top-1/2 left-0 w-2 h-px -translate-y-1/2" style={{ background: `${withAlpha(color, 60)}` }} />
        <div className="absolute top-1/2 right-0 w-2 h-px -translate-y-1/2" style={{ background: `${withAlpha(color, 60)}` }} />
        <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-1.5 h-1.5 rounded-full" style={{ background: color }} />
      </div>
      <div className="mt-3 text-center">
        <div className="font-mono-num text-[20px] tracking-[0.08em]" style={{ color, textShadow: `0 0 12px ${withAlpha(color, 40)}` }}>
          {text}
        </div>
        <div className="text-xs tracking-[0.34em] text-ink-dim mt-0.5">
          {docking
            ? `${returning ? 'TOUCHDOWN' : 'HARD MATE'} ${Math.round(progress * 100)}%`
            : returning
              ? 'RANGE TO LANDING ZONE'
              : 'RANGE TO DOCKING PORT'}
        </div>
        {canDock && !docking && (
          <div
            className="mt-2 inline-block px-2.5 py-1 text-xs tracking-[0.3em] text-bg font-semibold"
            style={{ background: C.ok, boxShadow: `0 0 14px ${withAlpha(C.ok, 40)}` }}
          >
            {returning ? '着陆窗口 · 自动接管' : '[E] 对接 / 锁定'}
          </div>
        )}
        {rejected && (
          <div className="mt-2 text-xs tracking-[0.24em] text-amber" style={{ textShadow: `0 0 10px ${withAlpha(C.amber, 40)}` }}>
            距离过远 · 继续接近
          </div>
        )}
        {aborting && (
          <div className="mt-2 text-xs tracking-[0.24em] text-amber" style={{ textShadow: `0 0 10px ${withAlpha(C.amber, 40)}` }}>
            GO AROUND · 复飞
          </div>
        )}
      </div>
    </div>
  )
}

function Row({
  label,
  value,
  unit,
  accent,
}: {
  label: string
  value: string
  unit: string
  accent?: boolean
}) {
  return (
    <div className="flex items-baseline justify-between mt-1">
      <span className="text-xs tracking-[0.22em] text-accent-2">{label}</span>
      <span
        className="font-mono-num text-[13px] leading-none"
        style={{ color: accent ? C.ok : C.ink, textShadow: accent ? `0 0 10px ${withAlpha(C.ok, 40)}` : undefined }}
      >
        {value}
        <span className="text-xs text-ink-dim ml-1">{unit}</span>
      </span>
    </div>
  )
}

function Status({ label, state, tone }: { label: string; state: string; tone: 'ok' | 'idle' | 'warn' }) {
  const color = tone === 'ok' ? C.ok : tone === 'warn' ? C.amber : C.muted
  return (
    <div className="flex items-center justify-between mt-1">
      <span className="text-xs tracking-[0.16em] text-ink-dim">{label}</span>
      <span className="text-xs font-semibold" style={{ color, textShadow: `0 0 8px ${withAlpha(color, 33)}` }}>
        {state}
      </span>
    </div>
  )
}
