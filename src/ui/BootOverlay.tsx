import { useEffect, useMemo, useReducer, useState } from 'react'
import { useGame } from '../store/useStore'
import { getBootTrace, subscribeBootTrace } from '../three/boot/bootTrace'

/**
 * P1-12 进局空窗 · 启动遮罩（DOM，Canvas 之上 / HUD 之下）
 * ------------------------------------------------------------
 * - 文案全部来自真实探针事件（chunk 完成 / 首 mesh / 首帧），不写「加载 99%」假进度；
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

  const label =
    trace.chunkLoadedAt == null
      ? '正在加载场景模块…'
      : trace.firstMeshAt == null
        ? '编译地形与光照…'
        : trace.firstFrameAt == null
          ? '渲染首帧…'
          : '场景就绪'

  const accent = planet === 'earth' ? '#7fc6ff' : '#d8d2c4'
  const horizon =
    planet === 'earth'
      ? 'radial-gradient(ellipse at 50% 118%, rgba(127,198,255,0.22), transparent 58%)'
      : 'radial-gradient(ellipse at 50% 118%, rgba(216,210,196,0.16), transparent 58%)'

  return (
    <div
      className={`pointer-events-none absolute inset-0 z-10 transition-opacity duration-[450ms] ${
        fading ? 'opacity-0' : 'opacity-100'
      }`}
      aria-hidden
    >
      {/* 纯 CSS poster：深空底色 + 星空 + 地平线光晕，保证任何时刻不是纯黑 */}
      <div className="absolute inset-0 bg-[#03050a]" />
      <div className="pointer-events-none absolute inset-0" style={{ background: horizon }} />
      {stars.map((st, i) => (
        <span
          key={i}
          className="pointer-events-none absolute rounded-full bg-[#cfeefc]"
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
          borderColor: `${accent}22`,
          background: 'radial-gradient(ellipse at 50% 0%, rgba(53,224,255,0.08), rgba(3,5,10,0.92) 72%)',
        }}
      />
      <div className="pointer-events-none absolute inset-0 scanlines opacity-30" />

      {/* 阶段文案：只反映真实探针事件 */}
      <div className="absolute inset-x-0 bottom-[16%] flex flex-col items-center gap-2">
        <div
          className="text-[10px] tracking-[0.5em]"
          style={{ color: accent, textShadow: `0 0 12px ${accent}` }}
        >
          {planet === 'earth' ? 'EARTH ORBIT' : 'LUNAR SURFACE'}
        </div>
        <div className="text-[12px] tracking-[0.3em] text-[#9fc4d4]">{label}</div>
      </div>
    </div>
  )
}
