import { useEffect, useState } from 'react'
import { useGame } from '../store/useStore'
import { rocketLiftAt } from '../three/lunarLaunch'
import { UNIT_METERS } from '../three/rocket/cockpit'
import { BOARD_DURATION } from '../three/rocketTimeline'

/** 穿梭机固定 7.1s 飞行 + 1.5s 登舰；月面火箭第三视角约 10.5s 才移交座舱。 */
const SHUTTLE_TOTAL = 7.1
const LUNA_TOTAL = 10.5

/**
 * 跨场景遮罩 + 过场字幕。
 * ------------------------------------------------------------
 * · ROCKET_BOARDING / ROCKET_FLIGHT：上下黑边 + 航线字幕 + 进度条，全屏吞掉指针事件。
 * · SCENE_TRANSITION：整屏压白，完全遮住 React 换 Canvas 的那一帧（旧模型已卸载、新模型未就绪）。
 * · 释出（FPS_ACTIVE）：白色层 760ms 淡出，露出目标场景的第一人称画面。
 *
 * 遮罩挂在 App 根节点，不随场景切换卸载，因此能连续覆盖整个换景过程。
 */
export default function SceneTransitionOverlay() {
  const gameState = useGame((s) => s.gameState)
  const route = useGame((s) => s.rocketRoute)
  const startedAt = useGame((s) => s.rocketStartedAt)
  const cargo = useGame((s) => s.rocketCargo)
  const [mounted, setMounted] = useState(false)
  const [elapsed, setElapsed] = useState(0)
  /** §187 白幕就绪门控：到站航线等新场景首帧才揭开（15s 失败保护） */
  const [holdWhite, setHoldWhite] = useState(false)

  // 座舱段/交会段/对接段都有自己的仪表（CockpitHud）：黑边与过场字幕必须立刻让位，
  // 否则淡出的 880ms 里两套标题会叠在一起。
  const cockpit =
    gameState === 'ROCKET_COCKPIT' || gameState === 'ROCKET_APPROACH' || gameState === 'ROCKET_DOCKING'
  const boarding = gameState === 'ROCKET_BOARDING'
  const flying = gameState === 'ROCKET_FLIGHT'
  const fading = gameState === 'SCENE_TRANSITION'
  const active = boarding || flying || fading || holdWhite

  useEffect(() => {
    if (active) {
      setMounted(true)
      return
    }
    if (!mounted) return
    // 释出后保留挂载，等白色层淡出结束再卸载。420ms 与下方淡出对齐即可，
    // 原 880ms 会让一层已全透明的遮罩多占用 460ms 输入/渲染窗口。
    const timer = window.setTimeout(() => setMounted(false), 460)
    return () => window.clearTimeout(timer)
  }, [active, mounted])

  useEffect(() => {
    if (!active) return
    const tick = () => setElapsed(Math.max(0, (performance.now() - startedAt) / 1000))
    tick()
    const iv = window.setInterval(tick, 100)
    return () => window.clearInterval(iv)
  }, [active, startedAt])

  // §187 白幕就绪门控：到站航线（*→station）的白幕等新场景首帧才揭开。
  // 实测不门控时白幕揭开后仍有 ~12s 的冻结帧（chunk+GLB+着色器全部挤在
  // 换景帧里），玩家看到的是「白屏 + 脉冲冻结」读作死机。路由非到站
  // 或探针异常时按原 0.6s 行为揭幕。
  // §202d 门控范围扩展：到站航线（-station）与地球航线（station-earth）都等目标场景首帧。
  // 地球航线的换景由 StationToEarthLaunch 触发 SCENE_TRANSITION，rocketRoute 可能尚未就绪，
  // 故按「目标星球」判定：planet==='earth' 时等 __earthSceneReady。
  useEffect(() => {
    if (!fading) return
    const toStation = (route ?? '').endsWith('-station')
    const toEarth = useGame.getState().planet === 'earth'
    if (toStation || toEarth) setHoldWhite(true)
  }, [fading, route])
  useEffect(() => {
    if (!holdWhite) return
    const start = performance.now()
    const iv = window.setInterval(() => {
      // §202d 探针按目标场景取：到站读 __stationSceneReady，到地球读 __earthSceneReady
      const w = window as unknown as Record<string, unknown>
      const toEarth = useGame.getState().planet === 'earth'
      const ready = toEarth ? w.__earthSceneReady : w.__stationSceneReady
      if ((typeof ready === 'number' && ready > 0) || performance.now() - start > 15000) {
        window.clearInterval(iv)
        setHoldWhite(false)
      }
    }, 100)
    return () => window.clearInterval(iv)
  }, [holdWhite])

  // 座舱段有自己的仪表（CockpitHud）：黑边与过场字幕必须立刻让位，
  // 否则淡出的 880ms 里两套标题会叠在一起。
  if (!mounted || cockpit) return null

  // 航线三向区分（G2 返航视觉差异化）：去程淡蓝 / 返航暖橙 / 站→地冷青
  const r = route ?? 'luna-station'
  const toLuna = r === 'earth-luna' || r === 'station-luna'
  const toStation = r === 'luna-station'
  const accent = toLuna ? 'var(--color-amber)' : 'var(--color-accent-2)'
  const title = fading
    ? 'SCENE TRANSFER'
    : flying
      ? toLuna
        ? 'RETURN BURN · 返航点火'
        : toStation
          ? 'LUNA ASCENT · 上升段'
          : 'SHUTTLE BURN · 转移点火'
      : 'BOARDING · 登舰'
  const caption = fading
    ? toLuna
      ? '着陆进场 · 月面基地'
      : toStation
        ? '交会对接 · 领航员号空间站'
        : '再入走廊 · 赤道太空电梯基地'
    : flying
      ? toLuna
        ? '满载合金与组件 · 返航月球基地'
        : toStation
          ? '主发动机点火 · 地月转移轨道'
          : '离开轨道站 · 朝向地球赤道锚地'
      : '舱门关闭 · 座舱加压 · 等待点火指令'

  const total = toStation ? LUNA_TOTAL : SHUTTLE_TOTAL
  const ft = Math.max(0, elapsed - BOARD_DURATION)
  const boardingCountdown = boarding ? Math.max(0, BOARD_DURATION - elapsed) : 0
  const progressTotal = BOARD_DURATION + total
  const lift = flying && toStation ? rocketLiftAt(ft) : 0
  const altitude = Math.round(lift * UNIT_METERS)
  const phase = !flying
    ? ''
    : ft < 0.35
      ? 'IGNITION'
      : ft < 1.25
        ? 'HOLD-DOWN'
        : ft < 3.8
          ? 'LIFTOFF'
          : ft < 6.3
            ? 'STAGE SEP'
            : 'ORBITAL ASCENT'
  const cargoLabel =
    cargo && Math.floor(cargo.he3) > 0
      ? `HE-3 ${Math.floor(cargo.he3)} t`
      : toLuna && cargo && Math.floor(cargo.alloy) + Math.floor(cargo.components) > 0
        ? `ALLOY ${Math.floor(cargo.alloy)} t · COMP ${Math.floor(cargo.components)}`
        : ''

  return (
    <div
      className={`absolute inset-0 z-[70] select-none ${active ? 'pointer-events-auto' : 'pointer-events-none'}`}
      data-testid="scene-transition"
      aria-hidden
    >
      {/* 电影黑边 */}
      <div
        className="absolute left-0 right-0 top-0 bg-black transition-[height] duration-700 ease-out"
        style={{ height: active ? 64 : 0 }}
      />
      <div
        className="absolute left-0 right-0 bottom-0 bg-black transition-[height] duration-700 ease-out"
        style={{ height: active ? 64 : 0 }}
      />

      {/* 过场字幕 */}
      {!fading && (
        <div className="absolute top-[86px] left-1/2 -translate-x-1/2 text-center">
          <div className="holo-caption-title text-xs tracking-[0.5em]" style={{ color: accent }}>{title}</div>
          <div className="holo-caption text-[13px] font-semibold tracking-[0.18em] text-white mt-1">{caption}</div>
          <div className="mt-2.5 h-[2px] w-[240px] mx-auto overflow-hidden" style={{ background: `color-mix(in srgb, ${accent} 20%, transparent)` }}>
            <div
              className="h-full"
              style={{ width: `${Math.min(100, (elapsed / progressTotal) * 100).toFixed(1)}%`, background: accent, boxShadow: `0 0 8px ${accent}` }}
            />
          </div>
          <div className="font-mono-num text-xs tracking-[0.25em] text-ink-dim/70 mt-1">
            {boarding
              ? `LAUNCH SEQUENCE · T-${boardingCountdown.toFixed(1)}s`
              : `T+ ${ft.toFixed(1)}s${phase ? ` · ${phase}` : ''}${toStation ? ` · ALT ${altitude} m` : ''}`}
          </div>
          {cargoLabel && (
            <div className="mt-0.5 font-mono-num text-xs tracking-[0.3em] text-gold/75">
              CARGO · {cargoLabel}
            </div>
          )}
        </div>
      )}

      {/* 全屏白闪：盖住旧场景卸载 → 新场景挂载的那一帧。
          释出后原 760ms 淡出过长（玩家看到的是一片缓缓变透明、看似卡住的画面），
          收到 420ms，与 mounted 的 460ms 卸载窗口对齐。 */}
      <div
        className="absolute inset-0 bg-white"
        style={{
          opacity: fading || holdWhite ? 1 : 0,
          transition: 'opacity 420ms ease-out',
        }}
      />

      {/* 白屏期动态反馈：fading 时上面的字幕/进度条被 !fading 隐藏，
          只剩一块纯白静止画面（登舰后「画面停止」的直接来源）。
          这里盖一层脉冲的转场标识，让 900ms 的安全点等待读作「正在加载」
          而不是「死机」。不接管状态、不影响 releaseArrival 时序。 */}
      {(fading || holdWhite) && (
        <div className="absolute inset-0 z-10 pointer-events-none flex flex-col items-center justify-center gap-3">
          <div className="animate-pulse font-mono-num text-xs font-bold tracking-[0.5em] text-accent-3/80">
            SCENE TRANSFER
          </div>
          <div className="h-[2px] w-[220px] overflow-hidden bg-accent/15">
            <div className="h-full w-1/3 animate-pulse bg-accent/70" />
          </div>
          <div className="holo-caption text-[12px] font-semibold tracking-[0.18em] text-accent-3/70">
            {caption}
          </div>
        </div>
      )}
    </div>
  )
}
