import { useEffect, useMemo, useReducer, useState } from 'react'
import { useGame } from '../store/useStore'
import { getBootTrace, subscribeBootTrace } from '../three/boot/bootTrace'
import { Icon } from './icons'
import { ProgressBar, cx } from './primitives'

/**
 * P1-12 进局空窗 · 启动遮罩（DOM，Canvas 之上 / HUD 之下）
 * ------------------------------------------------------------
 * - 文案全部来自真实探针事件（chunk 完成 / 首 mesh / 首帧），不写「加载 99%」假进度；
 * - 四段步骤条 + 进度线只随真实探针推进（模块 → 地形光照 → 首帧 → 就绪）；
 * - 首帧到达后 350ms 开始淡出，450ms 过渡结束后卸载；
 * - 底层铺一层纯 CSS 星空 + 地平线 poster（无图片资源），任何时刻画面都不是纯黑；
 * - `?slowBoot=1` 下本组件仍会挂载（探针阶段文案可见），但场景走旧同步顺序。
 */

function useTraceVersion() {
  const [, bump] = useReducer((x: number) => x + 1, 0)
  useEffect(() => subscribeBootTrace(bump), [])
}

/** 种子伪随机：避免每次挂载星点位置跳动 */
function makeStars(count: number) {
  let seed = 20261201
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296
    return seed / 4294967296
  }
  return Array.from({ length: count }, () => ({
    x: rand() * 100,
    y: rand() * 62,
    s: 0.6 + rand() * 1.6,
    o: 0.18 + rand() * 0.6,
  }))
}

const STEPS = [
  { key: 'chunk', label: '加载场景模块', detail: 'MODULES' },
  { key: 'mesh', label: '编译地形与光照', detail: 'GEOMETRY' },
  { key: 'frame', label: '渲染首帧', detail: 'RENDER' },
] as const

export default function BootOverlay({ planet }: { planet: 'luna' | 'earth' }) {
  const started = useGame((s) => s.started)
  const view = useGame((s) => s.view)
  useTraceVersion()
  const trace = getBootTrace()

  const [fading, setFading] = useState(false)
  const [gone, setGone] = useState(false)

  const frameAt = trace.firstFrameAt
  useEffect(() => {
    if (frameAt == null) return
    const t = window.setTimeout(() => setFading(true), 350)
    return () => window.clearTimeout(t)
  }, [frameAt])

  useEffect(() => {
    if (!fading) return
    const t = window.setTimeout(() => setGone(true), 450)
    return () => window.clearTimeout(t)
  }, [fading])

  const stars = useMemo(() => makeStars(80), [])

  if (!started || view !== 'game' || gone) return null

  // 真实探针阶段 → 进度（0..1）：每段 25%，不做假动画；取最高已达成里程碑保证单调推进不倒退
  const doneCount =
    trace.firstFrameAt != null ? 3 : trace.firstMeshAt != null ? 2 : trace.chunkLoadedAt != null ? 1 : 0
  const stepIndex = Math.min(doneCount, STEPS.length - 1)
  const label = doneCount === 0 ? '正在加载场景模块…' : doneCount === 1 ? '编译地形与光照…' : doneCount === 2 ? '渲染首帧…' : '场景就绪'
  const progress = doneCount === 3 ? 1 : (doneCount + 0.5) / 4

  const accent = planet === 'earth' ? 'var(--color-accent-2)' : 'var(--color-gold-2)'
  const planetLabel = planet === 'earth' ? '地球轨道' : '月面着陆'
  const horizon =
    planet === 'earth'
      ? 'radial-gradient(ellipse at 50% 118%, rgba(127,198,255,0.22), transparent 58%)'
      : 'radial-gradient(ellipse at 50% 118%, rgba(216,210,196,0.16), transparent 58%)'

  return (
    <div
      data-testid="boot-overlay"
      data-fading={fading ? '1' : '0'}
      className={cx(
        'pointer-events-none absolute inset-0 z-10 transition-opacity duration-[450ms]',
        fading ? 'opacity-0' : 'opacity-100',
      )}
      aria-hidden
    >
      {/* 纯 CSS poster：深空底色 + 星空 + 地平线光晕，保证任何时刻不是纯黑 */}
      <div className="absolute inset-0 bg-bg" />
      <div className="pointer-events-none absolute inset-0" style={{ background: horizon }} />
      {stars.map((st, i) => (
        <span
          key={i}
          className="pointer-events-none absolute rounded-full bg-ink"
          style={{
            left: `${st.x}%`,
            top: `${st.y}%`,
            width: st.s,
            height: st.s,
            opacity: st.o,
          }}
        />
      ))}
      {/* 地平线弧（月壤 / 地表曲线暗示） */}
      <div
        className="pointer-events-none absolute -bottom-[52vh] left-1/2 h-[56vh] w-[150vw] -translate-x-1/2 rounded-[50%] border"
        style={{
          borderColor: `color-mix(in srgb, ${accent} 13%, transparent)`,
          background: 'radial-gradient(ellipse at 50% 0%, rgba(53,224,255,0.08), rgba(3,5,10,0.92) 72%)',
        }}
      />
      <div className="pointer-events-none absolute inset-0 scanlines opacity-30" />

      {/* 阶段面板：位置固定，四段步骤条 + 真实进度线 */}
      <div className="absolute inset-x-0 bottom-[13%] flex flex-col items-center gap-3 px-6">
        <div className="flex items-center gap-2 text-xs tracking-[0.3em] text-accent-2">
          <Icon name={planet === 'earth' ? 'earth' : 'moon'} className="h-4 w-4" />
          {planetLabel}
        </div>
        <div className="w-[300px] max-w-[70vw] rounded-md border border-accent/15 bg-bg/70 px-4 py-3 backdrop-blur-sm">
          <div className="flex items-center justify-between">
            <span className="text-[13px] tracking-[0.12em] text-ink">{label}</span>
            <span className="font-mono-num text-xs text-ink-faint">{Math.round(progress * 100)}%</span>
          </div>
          <ProgressBar className="mt-2" trackClassName="h-1 bg-surface" value={progress} label="场景加载进度" />
          <ol className="mt-2.5 flex items-center justify-between gap-2">
            {STEPS.map((s, i) => {
              const done = i < doneCount
              const active = i === stepIndex && doneCount < 3
              return (
                <li
                  key={s.key}
                  className={cx(
                    'flex items-center gap-1.5 text-xs tracking-[0.06em] transition-colors',
                    done ? 'text-accent-2' : active ? 'text-ink' : 'text-ink-faint/70',
                  )}
                >
                  <span
                    className={cx(
                      'grid h-4 w-4 place-items-center rounded-full border',
                      done
                        ? 'border-accent/60 bg-accent/15 text-accent'
                        : active
                          ? 'holo-pulse border-accent/50 text-accent'
                          : 'border-line-strong',
                    )}
                  >
                    {done ? <Icon name="check" className="h-2.5 w-2.5" /> : <span className="h-1 w-1 rounded-full bg-current" />}
                  </span>
                  {s.label}
                </li>
              )
            })}
          </ol>
        </div>
      </div>
    </div>
  )
}