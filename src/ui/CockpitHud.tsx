import { useEffect, useState } from 'react'
import { useGame } from '../store/useStore'
import { cockpitTelemetry, type CockpitTelemetry } from '../three/rocket/cockpit'
import { approachSnapshot, DOCK_RANGE } from '../three/rocket/approach'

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

function fmtTime(t: number): string {
  const m = Math.floor(t / 60)
  const s = t - m * 60
  return `${String(m).padStart(2, '0')}:${s.toFixed(1).padStart(4, '0')}`
}

const COCKPIT_STATES = ['ROCKET_COCKPIT', 'ROCKET_APPROACH', 'ROCKET_DOCKING']

export default function CockpitHud() {
  const gameState = useGame((s) => s.gameState)
  const [t, setT] = useState<CockpitTelemetry>({ ...cockpitTelemetry })
  const [a, setA] = useState(() => approachSnapshot())

  const live = COCKPIT_STATES.includes(gameState)

  useEffect(() => {
    if (!live) return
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

  const fuelPct = Math.max(0, Math.min(1, t.fuel)) * 100
  const title = docking
    ? { cap: 'DOCKING · HARD MATE', main: '对接 · 姿态锁定' }
    : transfer
      ? { cap: 'RENDEZVOUS · TRANSFER BURN', main: '手动变轨 · 推进交会' }
      : approaching
        ? { cap: 'RENDEZVOUS · APPROACH', main: '交会接近 · 领航员号空间站' }
        : { cap: 'COCKPIT · CONTROL TRANSFERRED', main: '座舱接管 · 姿态保持' }

  const hint = docking
    ? '已完成对接 · 正在转场'
    : transfer
      ? a.burn === 'prograde'
        ? '主推进中 · 继续按 W 收拢距离'
        : a.burn === 'retro'
          ? '反推中 · 按 W 改为主推以接近'
          : '按 W 主推接近 / S 反推远离 · 未推进将滑行回落'
      : approaching
        ? aborting
          ? '错过泊位 · 复飞中（自动重新接近）'
          : a.canDock
            ? '自动对接程序接管 · 无需操作'
            : `接近中 · 距窗口 ${Math.max(0, Math.round(a.range - DOCK_RANGE))} m`
        : t.blending
          ? '落座中 · 座舱系统自检'
          : t.locked
            ? '鼠标环视 · 自动交会对接'
            : '点击画面接管视线 · 自动交会'

  return (
    <div className="absolute inset-0 z-30 pointer-events-none select-none">
      {/* 舷窗玻璃感：极轻的冷色渐晕，避免"看不到玻璃"的失重感 */}
      <div
        className="absolute inset-0"
        style={{ background: 'radial-gradient(ellipse at 50% 46%, rgba(120,200,255,0) 42%, rgba(4,10,16,0.72) 100%)' }}
      />

      {/* 顶部标题 + 任务时钟 */}
      <div className="absolute top-[86px] left-1/2 -translate-x-1/2 text-center">
        <div className="holo-caption-title text-[9px] tracking-[0.5em] text-[#7fd8ef]">{title.cap}</div>
        <div className="holo-caption text-[13px] font-semibold tracking-[0.18em] text-white mt-1">{title.main}</div>
        <div className="font-mono-num text-[9px] tracking-[0.25em] text-[#9fd9ef]/70 mt-1">
          T+ {fmtTime(t.flightT)}
        </div>
      </div>

      {/* 左侧：高度 / 速度 / 距离（交会段把 ALT 换成 RANGE） */}
      <div className="absolute left-5 top-1/2 -translate-y-1/2 holo-panel holo-cut px-3.5 py-2.5 w-[168px]">
        <div className="holo-title pb-1 border-b border-[#35e0ff22]">FLIGHT DATA</div>
        {approaching || docking ? (
          <>
            <Row label="RANGE" value={a.range >= 1000 ? (a.range / 1000).toFixed(2) : `${Math.round(a.range)}`} unit={a.range >= 1000 ? 'km' : 'm'} accent={a.canDock} />
            <Row label="RATE" value={`${a.rate > 0 ? '+' : ''}${a.rate.toFixed(1)}`} unit="m/s" />
            {a.eta !== null && <Row label="ETA" value={fmtTime(a.eta)} unit="" accent={transfer} />}
            <Row label="ALT" value={`${Math.round(t.altitude).toLocaleString()}`} unit="m" />
          </>
        ) : (
          <>
            <Row label="ALT" value={`${Math.round(t.altitude).toLocaleString()}`} unit="m" />
            <Row label="VEL" value={`${Math.round(t.speed).toLocaleString()}`} unit="m/s" />
            <Row label="THR" value={`${Math.round(t.thrust)}`} unit="%" />
          </>
        )}
        <div className="mt-1.5">
          <div className="flex items-center justify-between text-[9px] tracking-[0.22em] text-[#7fd8ef]">
            <span>FUEL</span>
            <span className="font-mono-num text-[#dff6ff]">{fuelPct.toFixed(0)}%</span>
          </div>
          <div className="mt-1 h-[3px] w-full bg-[#35e0ff22] overflow-hidden">
            <div
              className="h-full"
              style={{
                width: `${fuelPct.toFixed(1)}%`,
                background: fuelPct > 30 ? '#7cffb2' : '#ffb066',
                boxShadow: '0 0 6px currentColor',
                transition: 'width 180ms linear',
              }}
            />
          </div>
        </div>
      </div>

      {/* 右侧：飞行阶段 / 交会状态 */}
      <div className="absolute right-5 top-1/2 -translate-y-1/2 holo-panel holo-cut px-3.5 py-2.5 w-[190px]">
        <div className="holo-title pb-1 border-b border-[#35e0ff22]">VEHICLE</div>
        <Status label="S-IC 一级" state="已分离" tone="ok" />
        <Status label="S-II 二级" state="滑行 · MECO" tone="ok" />
        {approaching || docking ? (
          <>
            <Status
              label="交会模式"
              state={
                docking
                  ? 'DOCKING'
                  : aborting
                    ? 'GO AROUND'
                    : transfer
                      ? a.burn === 'prograde'
                        ? 'TRANSFER · 主推'
                        : a.burn === 'retro'
                          ? 'TRANSFER · 反推'
                          : 'TRANSFER · 待推进'
                      : a.canDock
                        ? 'AUTO DOCK'
                        : 'CLOSING'
              }
              tone={aborting ? 'warn' : a.canDock || docking ? 'ok' : transfer ? 'warn' : 'idle'}
            />
            {transfer && a.windowLeft !== null && (
              <Status label="变轨窗口" state={`T-${a.windowLeft.toFixed(1)}s`} tone={a.windowLeft < 3 ? 'warn' : 'idle'} />
            )}
            <Status label="尝试次数" state={`#${a.attempts + 1}`} tone="idle" />
            <Status label="对接口" state={`${DOCK_RANGE} m 窗口`} tone="idle" />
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
        <LockReticle canDock={a.canDock} docking={docking} aborting={aborting} rejected={rejected} text={a.text} progress={a.progress} />
      ) : (
        <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-8 h-8 opacity-45">
          <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-1.5 h-1.5 rounded-full border border-[#7fe9ff]" />
          <div className="absolute left-1/2 top-0 h-2 w-px bg-[#7fe9ff]/70 -translate-x-1/2" />
          <div className="absolute left-1/2 bottom-0 h-2 w-px bg-[#7fe9ff]/70 -translate-x-1/2" />
          <div className="absolute top-1/2 left-0 w-2 h-px bg-[#7fe9ff]/70 -translate-y-1/2" />
          <div className="absolute top-1/2 right-0 w-2 h-px bg-[#7fe9ff]/70 -translate-y-1/2" />
        </div>
      )}

      {/* T2-12 转移段：推进方向引导（方向箭头 + W/S 键位 + ETA），让玩家知道该按什么 */}
      {transfer && <TransferBurnPanel burn={a.burn} eta={a.eta} rangeText={a.text} windowLeft={a.windowLeft} />}

      {/* 对接进度条 */}
      {docking && (
        <div data-testid="dock-progress" className="absolute left-1/2 bottom-[92px] -translate-x-1/2 w-[280px]">
          <div className="flex items-center justify-between text-[9px] tracking-[0.28em] text-[#7cffb2] mb-1">
            <span>HARD MATE</span>
            <span className="font-mono-num">{Math.round(a.progress * 100)}%</span>
          </div>
          <div className="h-[3px] w-full bg-[#7cffb222] overflow-hidden">
            <div
              className="h-full bg-[#7cffb2]"
              style={{ width: `${(a.progress * 100).toFixed(1)}%`, boxShadow: '0 0 8px #7cffb2' }}
            />
          </div>
        </div>
      )}

      {/* 底部操作提示 */}
      <div className="absolute left-1/2 bottom-8 -translate-x-1/2 holo-panel holo-cut px-4 py-2 text-center">
        <div className="text-[9px] tracking-[0.3em] text-[#7fd8ef]">
          {docking ? 'AUTOPILOT' : approaching ? 'RENDEZVOUS CONTROL' : t.locked ? 'POINTER LOCKED' : 'INTERACTION REQUIRED'}
        </div>
        <div className="text-[10px] text-[#9fb8cc] mt-0.5 tracking-[0.06em]">{hint}</div>
      </div>

      {/* 未锁定时的呼吸提示：指针锁必须由用户手势触发，不能自动请求 */}
      {!approaching && !docking && !t.locked && !t.blending && (
        <div
          className="absolute left-1/2 top-[calc(50%+96px)] -translate-x-1/2 text-[10px] tracking-[0.28em] text-[#7fe9ff] animate-pulse"
          style={{ textShadow: '0 0 10px #35e0ff' }}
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
  const color = burn === 'prograde' ? '#7cffb2' : burn === 'retro' ? '#ffb066' : '#9fb8cc'
  const arrowDir = burn === 'retro' ? 'rotate(180deg)' : 'none'
  return (
    <div className="absolute left-1/2 bottom-[150px] -translate-x-1/2 holo-panel holo-cut px-5 py-3 text-center">
      <div className="text-[9px] tracking-[0.32em] text-[#7fd8ef] mb-2">TRANSFER BURN · 手动变轨</div>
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
            <span className="text-[9px] text-[#9fb8cc] tracking-[0.18em]">主推 · 接近</span>
          </div>
          <div className="flex items-center gap-2 mt-1">
            <KeyCap label="S" active={burn === 'retro'} />
            <span className="text-[9px] text-[#9fb8cc] tracking-[0.18em]">反推 · 远离</span>
          </div>
        </div>
        <div className="border-l border-[#35e0ff22] pl-4 ml-1">
          <div className="font-mono-num text-[15px] text-[#dff6ff]" style={{ textShadow: '0 0 8px #35e0ff44' }}>
            {rangeText}
          </div>
          <div className="text-[8px] tracking-[0.24em] text-[#9fb8cc] mt-0.5">距离</div>
          <div className="font-mono-num text-[12px] mt-1" style={{ color: active ? color : '#9fb8cc' }}>
            {eta !== null ? `ETA ${fmtTime(eta)}` : 'ETA --'}
          </div>
          {windowLeft !== null && (
            <div className="text-[8px] tracking-[0.2em] text-[#9fd9ef]/70 mt-0.5">窗口 T-{windowLeft.toFixed(1)}s</div>
          )}
        </div>
      </div>
      {burn === 'none' && (
        <div className="text-[9px] text-[#ffb066]/80 tracking-[0.1em] mt-2 animate-pulse">未推进 · 正在滑行回落</div>
      )}
    </div>
  )
}

/** 键帽：按下高亮 */
function KeyCap({ label, active }: { label: string; active: boolean }) {
  return (
    <span
      className="inline-flex items-center justify-center w-5 h-5 rounded-sm border text-[10px] font-bold"
      style={{
        borderColor: active ? '#7cffb2' : '#9fb8cc66',
        color: active ? '#04120a' : '#9fb8cc',
        background: active ? '#7cffb2' : 'transparent',
        boxShadow: active ? '0 0 8px #7cffb288' : undefined,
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
}: {
  canDock: boolean
  docking: boolean
  aborting: boolean
  rejected: boolean
  text: string
  progress: number
}) {
  const color = docking ? '#7cffb2' : aborting ? '#ffb066' : canDock ? '#7cffb2' : '#7fe9ff'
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
        <div className="absolute left-1/2 top-0 h-2 w-px -translate-x-1/2" style={{ background: `${color}99` }} />
        <div className="absolute left-1/2 bottom-0 h-2 w-px -translate-x-1/2" style={{ background: `${color}99` }} />
        <div className="absolute top-1/2 left-0 w-2 h-px -translate-y-1/2" style={{ background: `${color}99` }} />
        <div className="absolute top-1/2 right-0 w-2 h-px -translate-y-1/2" style={{ background: `${color}99` }} />
        <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-1.5 h-1.5 rounded-full" style={{ background: color }} />
      </div>
      <div className="mt-3 text-center">
        <div className="font-mono-num text-[20px] tracking-[0.08em]" style={{ color, textShadow: `0 0 12px ${color}66` }}>
          {text}
        </div>
        <div className="text-[8px] tracking-[0.34em] text-[#9fb8cc] mt-0.5">
          {docking ? `HARD MATE ${Math.round(progress * 100)}%` : 'RANGE TO DOCKING PORT'}
        </div>
        {canDock && !docking && (
          <div
            className="mt-2 inline-block px-2.5 py-1 text-[10px] tracking-[0.3em] text-[#04120a] font-semibold"
            style={{ background: '#7cffb2', boxShadow: '0 0 14px #7cffb266' }}
          >
            [E] 对接 / 锁定
          </div>
        )}
        {rejected && (
          <div className="mt-2 text-[10px] tracking-[0.24em] text-[#ffb066]" style={{ textShadow: '0 0 10px #ffb06666' }}>
            距离过远 · 继续接近
          </div>
        )}
        {aborting && (
          <div className="mt-2 text-[10px] tracking-[0.24em] text-[#ffb066]" style={{ textShadow: '0 0 10px #ffb06666' }}>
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
      <span className="text-[9px] tracking-[0.22em] text-[#7fd8ef]">{label}</span>
      <span
        className="font-mono-num text-[13px] leading-none"
        style={{ color: accent ? '#7cffb2' : '#dff6ff', textShadow: accent ? '0 0 10px #7cffb266' : undefined }}
      >
        {value}
        <span className="text-[8px] text-[#9fb8cc] ml-1">{unit}</span>
      </span>
    </div>
  )
}

function Status({ label, state, tone }: { label: string; state: string; tone: 'ok' | 'idle' | 'warn' }) {
  const color = tone === 'ok' ? '#7cffb2' : tone === 'warn' ? '#ffb066' : '#9fb8cc'
  return (
    <div className="flex items-center justify-between mt-1">
      <span className="text-[9px] tracking-[0.16em] text-[#9fb8cc]">{label}</span>
      <span className="text-[10px] font-semibold" style={{ color, textShadow: `0 0 8px ${color}55` }}>
        {state}
      </span>
    </div>
  )
}
