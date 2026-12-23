import { useShallow } from 'zustand/react/shallow'
import { useEffect, useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { useGame } from '../store/useStore'
import type { Cinematic } from '../store/useStore'
import { PLAN_MAP } from '../game/objectives'
import { CINEMATIC_SCRIPTS, cinematicScript, cinematicElapsed, cinematicPhaseIndex } from '../game/cinematics'
import { isCompleted, rewardChips } from './hudHelpers'

/** 各类演出时长（ms）；到点自动 endCinematic 防卡死 */
const DURATION: Record<Cinematic['kind'], number> = {
  chapter: 5600,
  ignition: 7600,
  // stop / global / departure 与 CINEMATIC_SCRIPTS 共用时长，避免 UI 与相机错位
  stop: CINEMATIC_SCRIPTS.stop.duration * 1000,
  global: CINEMATIC_SCRIPTS.global.duration * 1000,
  departure: CINEMATIC_SCRIPTS.departure.duration * 1000,
  arrival: CINEMATIC_SCRIPTS.arrival.duration * 1000,
  // §166 Hero Shot：月面抬头见地球，相机接管 8s 后自动释放
  heroEarth: 8000,
  // §179 M1-D 坏结局：方舟未赶上停转窗口
  badEnd: 9000,
}

function SkipHint() {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ delay: 0.8 }}
      className="holo-pulse absolute bottom-5 right-6 z-20 flex items-center gap-2 text-xs tracking-[0.3em] text-ink-muted"
    >
      <span className="rounded border border-accent/27 px-1.5 py-0.5 font-mono-num text-xs">ESC</span>
      或点击任意处跳过 · SKIP
      <span className="text-accent">当前</span>
    </motion.div>
  )
}

/** 底部自动跳过进度线 */
function AutoLine({ startedAt, kind }: { startedAt: number; kind: Cinematic['kind'] }) {
  const total = DURATION[kind] ?? 6000
  const remain = Math.max(0.6, (total - (Date.now() - startedAt)) / 1000)
  return (
    <div className="absolute bottom-0 left-0 right-0 z-20 h-[2px] bg-accent/8">
      <motion.div
        key={`line-${startedAt}`}
        initial={{ scaleX: 0 }}
        animate={{ scaleX: 1 }}
        transition={{ duration: remain, ease: 'linear' }}
        className="h-full origin-left bg-gradient-to-r from-accent via-gold to-accent"
      />
    </div>
  )
}

/** 章节横幅 */
function ChapterScene({ chapter }: { chapter: number }) {
  const plan = PLAN_MAP[chapter] ?? PLAN_MAP[1]
  return (
    <div className="relative flex h-full flex-col items-center justify-center">
      {/* 上下黑边 */}
      <motion.div initial={{ height: '38vh' }} animate={{ height: '18vh' }} transition={{ duration: 0.7, ease: 'easeOut' }} className="absolute left-0 right-0 top-0 z-10 bg-bg" />
      <motion.div initial={{ height: '38vh' }} animate={{ height: '18vh' }} transition={{ duration: 0.7, ease: 'easeOut' }} className="absolute bottom-0 left-0 right-0 z-10 bg-bg" />
      <motion.div
        initial={{ opacity: 0, y: 22 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.25, duration: 0.6 }}
        className="relative z-20 flex flex-col items-center text-center"
      >
        <div className="holo-title tracking-[0.6em] text-accent-3">CHAPTER PROGRESS · 章节推进</div>
        <div className="mt-2 flex items-end gap-5">
          <span className="font-mono-num text-[74px] font-bold leading-none text-accent [text-shadow:0_0_40px_rgba(53,224,255,0.7)]">
            {String(chapter).padStart(2, '0')}
          </span>
          <span className="mb-2 flex flex-col text-left">
            <span className="text-[34px] font-bold leading-none tracking-[0.22em] text-white">{plan.name}</span>
            <span className="mt-2 text-xs tracking-[0.46em] text-gold">{plan.en}</span>
          </span>
        </div>
        <div className="mt-5 h-px w-[min(640px,72vw)] bg-gradient-to-r from-transparent via-gold/53 to-transparent" />
        <p className="mt-4 max-w-[640px] text-[13px] leading-relaxed tracking-[0.18em] text-ink-2">{plan.intro}</p>
        <div className="mt-4 flex items-center gap-2">
          {rewardChips(plan.reward).map((c) => (
            <span key={c.key} className="rounded-sm border px-2 py-[2px] font-mono-num text-xs" style={{ color: c.color, borderColor: `${c.color}55`, background: `${c.color}14` }}>
              {c.text}
            </span>
          ))}
        </div>
      </motion.div>
    </div>
  )
}

/** 首座行星发动机点火（immersive=true 时让位给 3D 低机位仰拍镜头，面板收到左下角） */
function IgnitionScene({ immersive = false }: { immersive?: boolean }) {
  const [phase, setPhase] = useState(0)
  useEffect(() => {
    const ids = [900, 1900, 3000, 4200].map((t, i) => setTimeout(() => setPhase(i + 1), t))
    return () => ids.forEach((id) => clearTimeout(id))
  }, [])
  const lines = [
    '等离子注入 · PLASMA INJECTION',
    '磁约束稳定 · CONFINEMENT STABLE',
    '重聚变点火 · FUSION IGNITION',
    '全球直播接入 · GLOBAL FEED ONLINE',
  ]
  const done = phase >= 4
  return (
    <div className="relative flex h-full flex-col items-center justify-center">
      {immersive ? (
        <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_top,rgba(3,5,10,0.82)_0%,rgba(3,5,10,0.28)_34%,rgba(3,5,10,0)_58%)]" />
      ) : (
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_60%,rgba(53,224,255,0.22),rgba(3,5,10,0.86)_58%)]" />
      )}
      <div className={`pointer-events-none absolute inset-x-0 top-0 h-[7vh] holo-stripes ${immersive ? 'opacity-40' : 'opacity-70'}`} />
      <div className={`pointer-events-none absolute inset-x-0 bottom-0 h-[7vh] holo-stripes ${immersive ? 'opacity-40' : 'opacity-70'}`} />
      {done && !immersive && <div className="holo-flash pointer-events-none absolute inset-0 z-10 bg-[radial-gradient(circle,rgba(210,245,255,0.95),rgba(53,224,255,0.25)_45%,transparent_70%)]" />}

      <motion.div
        initial={{ opacity: 0, scale: 0.94 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.5 }}
        className={
          immersive
            ? 'absolute left-6 top-6 z-20 flex w-[min(380px,38vw)] flex-col items-start'
            : 'relative z-20 flex w-[min(660px,86vw)] flex-col items-center'
        }
      >
        <div className="holo-title tracking-[0.5em] text-danger">ALERT · PRIORITY ONE</div>
        <div className={`mt-2 font-bold tracking-[0.3em] text-white [text-shadow:0_0_28px_rgba(53,224,255,0.6)] ${immersive ? 'text-[22px]' : 'text-[30px]'}`}>
          点火序列
        </div>
        <div className="mt-1 text-[12px] tracking-[0.42em] text-accent-2">IGNITION SEQUENCE</div>

        {/* 进度条 */}
        <div className="mt-6 w-full">
          <div className="h-2 w-full overflow-hidden rounded-sm border border-accent/27 bg-black/60">
            <motion.div
              initial={{ width: '0%' }}
              animate={{ width: done ? '100%' : `${phase * 25}%` }}
              transition={{ duration: 0.7, ease: 'easeOut' }}
              className="h-full bg-gradient-to-r from-accent via-ink to-gold shadow-[0_0_18px_rgba(53,224,255,0.8)]"
            />
          </div>
          <div className="mt-1 flex justify-between font-mono-num text-xs text-ink-faint">
            <span>SEQ 0.0</span>
            <span>{done ? '100% · CONFIRMED' : `${phase * 25}%`}</span>
            <span>SEQ 1.0</span>
          </div>
        </div>

        {/* 序列日志 */}
        <div className="mt-4 min-h-[112px] w-full space-y-1 rounded border border-accent/13 bg-bg/80 px-4 py-2.5 font-mono-num text-xs">
          {lines.map((l, i) => (
            <motion.div
              key={l}
              initial={{ opacity: 0, x: -8 }}
              animate={{ opacity: i < phase || done ? 1 : 0.18, x: 0 }}
              transition={{ duration: 0.3 }}
              className="flex items-center gap-2"
            >
              <span className={i < phase || done ? 'text-ok' : 'text-ink-faint'}>{i < phase || done ? '完成' : '待'}</span>
              <span className={i < phase || done ? 'text-ink-2' : 'text-ink-faint'}>{l}</span>
            </motion.div>
          ))}
          {done && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="pt-1 text-[13px] tracking-[0.3em] text-gold">
              首座行星发动机点火成功 · IGNITION CONFIRMED
            </motion.div>
          )}
        </div>
      </motion.div>
    </div>
  )
}

/** 地球停转 */
function StopScene() {
  const [spin, setSpin] = useState(360.3)
  useEffect(() => {
    let raf = 0
    // 与 CINEMATIC_SCRIPTS.stop 的 6 秒减速曲线对齐：读数归零时正好进入“潮汐锁定”幕
    const start = performance.now() + 350
    const loop = (t: number) => {
      const p = Math.min(1, Math.max(0, (t - start) / 5600))
      const eased = 1 - Math.pow(1 - p, 3)
      setSpin(360.3 * (1 - eased))
      if (p < 1) raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [])
  const stopped = spin < 0.005
  return (
    <div className="relative flex h-full flex-col items-center justify-end pb-[8vh]">
      {/* 沉浸式：只压暗画面底部与四周，把上半部留给 3D 地球（相机已接管） */}
      <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_top,rgba(3,5,10,0.94)_0%,rgba(3,5,10,0.55)_38%,rgba(3,5,10,0.08)_65%,rgba(3,5,10,0.42)_100%)]" />
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[7vh] bg-gradient-to-b from-bg to-transparent" />
      <div className="relative z-20 flex flex-col items-center text-center">
        <motion.div initial={{ opacity: 0, y: -12 }} animate={{ opacity: 1, y: 0 }} className="holo-title tracking-[0.5em] text-accent">
          EARTH ROTATION · 地球自转
        </motion.div>
        <motion.div
          initial={{ opacity: 0, scale: 0.92 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ delay: 0.2, duration: 0.6 }}
          className="mt-3 flex items-end gap-2"
        >
          <span
            className={`font-mono-num text-[68px] font-bold leading-none tabular-nums ${
              stopped ? 'text-gold [text-shadow:0_0_46px_rgba(255,217,160,0.65)]' : 'text-white [text-shadow:0_0_40px_rgba(53,224,255,0.5)]'
            }`}
          >
            {spin.toFixed(2)}
          </span>
          <span className="mb-4 text-[18px] tracking-[0.2em] text-ink-muted">°/d</span>
        </motion.div>
        <div className={`mt-1 text-[12px] tracking-[0.4em] ${stopped ? 'text-gold' : 'text-ink-faint'}`}>
          {stopped ? '地球停转 · ROTATION HALTED' : '正在减速 · DECELERATING'}
        </div>
        <div className="mt-6 h-px w-[min(560px,70vw)] bg-gradient-to-r from-transparent via-accent/40 to-transparent" />
        <motion.p
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 2.6, duration: 0.8 }}
          className="mt-5 max-w-[660px] text-[13px] leading-relaxed tracking-[0.12em] text-ink"
        >
          “For the first time in 4.5 billion years, the Earth stops turning.”
        </motion.p>
        <motion.p
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 3.2, duration: 0.8 }}
          className="mt-1 text-[12px] tracking-[0.24em] text-ink-muted"
        >
          四十五亿年来第一次，地球停止了自转。
        </motion.p>
      </div>
    </div>
  )
}

/** 万机点火 */
function GlobalScene() {
  const thrust = useGame((s) => s.thrust)
  const phase = useGame((s) => s.cinematicPhase)
  const [value, setValue] = useState(Math.max(0, thrust - 1.2))
  useEffect(() => {
    let raf = 0
    const start = performance.now() + 500
    const from = Math.max(0, thrust - 1.2)
    const loop = (t: number) => {
      const p = Math.min(1, Math.max(0, (t - start) / 2600))
      const eased = 1 - Math.pow(1 - p, 3)
      setValue(from + (thrust - from) * eased)
      if (p < 1) raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [thrust])

  const dots = useMemo(
    () =>
      Array.from({ length: 112 }, (_, i) => ({
        r: Math.floor(i / 16),
        c: i % 16,
        delay: 0.5 + (Math.floor(i / 16) + (i % 16)) * 0.045,
      })),
    [],
  )

  return (
    <div className="relative flex h-full flex-col items-center justify-end pb-[7vh]">
      <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_top,rgba(3,5,10,0.95)_0%,rgba(3,5,10,0.5)_40%,rgba(3,5,10,0.06)_68%,rgba(3,5,10,0.45)_100%)]" />
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[7vh] bg-gradient-to-b from-bg to-transparent" />
      {/* 断电完成 / 复亮确认的屏幕级闪光 */}
      {phase >= 2 && (
        <motion.div
          key={`gflash-${phase}`}
          initial={{ opacity: phase === 2 ? 0.55 : 0.32 }}
          animate={{ opacity: 0 }}
          transition={{ duration: 1.25, ease: 'easeOut' }}
          className="pointer-events-none absolute inset-0 z-10 bg-white"
        />
      )}

      <div className="relative z-20 flex flex-col items-center text-center">
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="holo-title tracking-[0.5em] text-gold">
          PLANETARY ENGINE NETWORK · 全球点火
        </motion.div>
        <motion.div initial={{ opacity: 0, scale: 0.94 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.6 }} className="mt-2 text-[34px] font-bold tracking-[0.28em] text-white [text-shadow:0_0_34px_rgba(53,224,255,0.65)]">
          万机点火
        </motion.div>
        <div className="mt-1 text-[12px] tracking-[0.42em] text-accent-2">12,000 ENGINES IGNITED</div>

        {/* 大陆点亮矩阵 */}
        <div className="mt-6 grid grid-cols-16 gap-[5px]">
          {dots.map((d, i) => (
            <motion.span
              key={i}
              initial={{ opacity: 0.06, scale: 0.7 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: d.delay, duration: 0.45 }}
              className="h-[7px] w-[7px] rounded-[1px]"
              style={{
                background: (d.r + d.c) % 7 === 0 ? 'var(--color-gold)' : 'var(--color-accent)',
                boxShadow: '0 0 8px rgba(53,224,255,0.75)',
              }}
            />
          ))}
        </div>

        <div className="mt-7 flex items-end gap-3">
          <span className="font-mono-num text-[52px] font-bold leading-none text-gold-2 [text-shadow:0_0_36px_rgba(255,217,160,0.5)]">
            {value.toFixed(2)}
          </span>
          <span className="mb-3 text-[16px] tracking-[0.2em] text-ink-muted">% 总推力</span>
        </div>
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 3 }} className="mt-2 text-xs tracking-[0.32em] text-ok">
          行星发动机网络全功率运行 · FULL THRUST ACHIEVED
        </motion.div>
      </div>
    </div>
  )
}

/** 启航结局（F3）：加速闪光 → 星空后掠 → 淡出黑屏 → 项目标题 */
function DepartureScene() {
  const phase = useGame((s) => s.cinematicPhase)
  const { facilities, day, he3Shipped } = useGame(
    useShallow((s) => ({ facilities: s.facilities, day: s.day, he3Shipped: s.stats.he3Shipped })),
  )
  const continueSandbox = useGame((s) => s.continueSandbox)
  const backToTitle = useGame((s) => s.backToTitle)
  const endCinematic = useGame((s) => s.endCinematic)

  const engines = facilities.filter((f) => f.defId === 'earth_engine' && isCompleted(f)).length
  const black = phase >= 2
  const title = phase >= 3

  return (
    <div className="relative h-full overflow-hidden">
      {/* 中央引擎光斑：起飞初期的过曝光核（3D 里还有一层 Sprite，这里是银幕叠加） */}
      {!black && (
        <motion.div
          key={`flare-${phase}`}
          initial={{ opacity: phase === 0 ? 0.85 : 0.22, scale: phase === 0 ? 0.7 : 1.4 }}
          animate={{ opacity: 0, scale: 2.6 }}
          transition={{ duration: 3.2, ease: 'easeOut' }}
          className="pointer-events-none absolute left-1/2 top-1/2 h-[60vh] w-[60vh] -translate-x-1/2 -translate-y-1/2 rounded-full"
          style={{
            background:
              'radial-gradient(circle, rgba(255,255,255,0.95) 0%, rgba(190,240,255,0.55) 18%, rgba(53,224,255,0.18) 42%, transparent 70%)',
            mixBlendMode: 'screen',
          }}
        />
      )}

      {/* §173 瞬间⑤：方舟离港，地球在身后变成一颗蓝色弹珠（phase1 起缩小+辉光） */}
      {phase >= 1 && !black && (
        <motion.div
          data-testid="earth-marble"
          initial={{ scale: 1.6, opacity: 0 }}
          animate={{ scale: 0.5, opacity: 1 }}
          transition={{ duration: 4.5, ease: 'easeInOut' }}
          className="pointer-events-none absolute left-1/2 top-[38%] z-10 h-[26vh] w-[26vh] -translate-x-1/2 -translate-y-1/2 rounded-full"
          style={{
            background:
              'radial-gradient(circle at 38% 34%, #bfe8ff 0%, #3f8fd8 34%, #1a4a8e 62%, #0a2450 82%, transparent 100%)',
            boxShadow: '0 0 60px 18px rgba(63,143,216,0.45), 0 0 120px 40px rgba(63,220,255,0.18)',
          }}
        />
      )}

      {/* 阶段字幕：黑场之前 */}
      {!black && (
        <motion.div
          key={`cap-${phase}`}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0 }}
          className="absolute inset-x-0 bottom-[16vh] z-20 flex flex-col items-center text-center"
        >
          <div className="text-[18px] font-bold tracking-[0.4em] text-white [text-shadow:0_0_28px_rgba(53,224,255,0.7)]">
            {phase === 0 ? '全功率加速' : '脱离太阳轨道'}
          </div>
          <div className="mt-1 text-xs tracking-[0.5em] text-ink-dim">
            {phase === 0 ? 'FULL BURN · 12,000 ENGINES' : 'ORBIT DEPARTURE'}
          </div>
        </motion.div>
      )}

      {/* 淡出黑屏：phase 2 起 3.2 秒压到全黑 */}
      <motion.div
        animate={{ opacity: black ? 1 : 0 }}
        transition={{ duration: black ? 3.2 : 0.6, ease: 'easeInOut' }}
        className="pointer-events-none absolute inset-0 z-30 bg-black"
      />

      {/* 黑屏中央：项目标题 */}
      <AnimatePresence>
        {title && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 1.8, ease: 'easeOut' }}
            className="absolute inset-0 z-40 flex flex-col items-center justify-center text-center"
          >
            <div className="holo-title tracking-[0.7em] text-accent-3">PROJECT MOVING MOUNTAIN</div>
            <div className="mt-4 text-[40px] font-bold tracking-[0.3em] text-white [text-shadow:0_0_48px_rgba(53,224,255,0.55)]">
              移山计划 · 地月方舟
            </div>
            <div className="mt-3 text-xs tracking-[0.62em] text-gold">PROJECT EARTH MIGRATION</div>
            <div className="mt-6 h-px w-[min(520px,64vw)] bg-gradient-to-r from-transparent via-accent/40 to-transparent" />
            <div className="mt-4 flex items-center gap-4 font-mono-num text-xs tracking-[0.2em] text-ink-muted">
              <span>行星发动机 {engines} 座</span>
              <span className="text-ink-faint">|</span>
              <span>战役用时 {Math.floor(day)} 天</span>
              <span className="text-ink-faint">|</span>
              <span>累计货运 {Math.floor(he3Shipped)} t</span>
            </div>

            {/* §173 片尾字幕：角色归宿（结局DoD「角色归宿+片尾字幕」） */}
            <div data-testid="ending-credits" className="mt-5 space-y-1 text-xs tracking-[0.18em] text-ink-muted">
              <div>林晚 · 月面基地指挥官 —— 留在广寒，守望下一批先遣队</div>
              <div>陈屿 · 发动机总师 —— 随方舟启航，把火种带向比邻星</div>
              <div>苏茉 · 领航员号舰长 —— 掌舵新家园，地球在身后成为弹珠</div>
            </div>

            <div className="mt-8 flex items-center gap-3">
              <button
                onClick={(e) => {
                  e.stopPropagation()
                  // 延迟到当前渲染完成后，避免 React 渲染期同步卸载 root 的竞态警告
                  setTimeout(() => continueSandbox(), 0)
                }}
                className="holo-btn holo-btn-gold rounded px-6 py-2 text-[12px] font-bold tracking-[0.26em]"
              >
                继续沙盒
              </button>
              <button
                onClick={(e) => {
                  e.stopPropagation()
                  setTimeout(() => {
                    endCinematic()
                    backToTitle()
                  }, 0)
                }}
                className="holo-btn rounded px-5 py-2 text-[12px] tracking-[0.22em]"
              >
                ▣ 返回标题
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

/** §179/§286 M1-D 坏结局：方舟未赶上停转窗口；停在这里，只能读档或回到停转前 */
function BadEndScene() {
  const backToTitle = useGame((s) => s.backToTitle)
  const retryPreStop = useGame((s) => s.retryPreStop)
  const facilities = useGame((s) => s.facilities)
  const day = useGame((s) => s.day)
  const crew = useGame((s) => s.resources.crew)
  const builtCount = useGame((s) => s.stats.builtCount)
  const he3Shipped = useGame((s) => s.stats.he3Shipped)
  const [notice, setNotice] = useState('')
  const [retrying, setRetrying] = useState(false)
  // 终局屏期间锁死时间：坏结局不是可继续经营的沙盒
  useEffect(() => {
    useGame.getState().setSpeed(0)
  }, [])
  const arkDone = facilities.filter((f) => f.defId === 'earth_ark' && isCompleted(f)).length
  return (
    <div
      data-testid="bad-ending"
      className="relative flex h-full flex-col items-center justify-center bg-bg/95 text-center"
    >
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_45%,rgba(255,60,40,0.16),rgba(10,3,3,0.9)_62%)]" />
      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 1.2 }}
        className="relative z-20 flex w-[min(620px,88vw)] flex-col items-center"
      >
        <div className="holo-title tracking-[0.6em] text-danger">MISSION FAILED · 停转窗口</div>
        <div className="mt-4 text-[38px] font-bold tracking-[0.26em] text-ink [text-shadow:0_0_40px_rgba(255,60,40,0.5)]">
          方舟未能开工
        </div>
        <div className="mt-3 text-[13px] leading-relaxed tracking-[0.14em] text-ink-dim">
          地球停转的那一刻，领航员号的龙骨还没有铺下。地下城的灯火渐次熄灭，
          最后一班电梯停在半空。人类没能赶上这扇窗口。
        </div>
        <div className="mt-5 grid w-full grid-cols-2 gap-x-8 gap-y-1.5 text-xs">
          {[
            ['远征天数', `T+${Math.floor(day)}d`],
            ['方舟总装', `${arkDone} / 1`],
            ['完工设施', `${builtCount} 座`],
            ['在册工位', `${Math.floor(crew)} 人`],
            ['累计氦-3 出货', `${Math.floor(he3Shipped)} t`],
            ['时间线', '停转后 · 不可逆'],
          ].map(([k, v]) => (
            <div key={k} className="flex items-center justify-between border-b border-danger/15 pb-1">
              <span className="text-ink-muted">{k}</span>
              <span className="font-mono-num text-ink">{v}</span>
            </div>
          ))}
        </div>
        <div className="mt-5 h-px w-full bg-gradient-to-r from-transparent via-danger/40 to-transparent" />
        <div className="mt-3 text-xs tracking-[0.22em] text-ink-muted">
          {notice || '回到停转前，至少让方舟开工'}
        </div>
        <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            data-testid="bad-ending-retry"
            disabled={retrying}
            aria-busy={retrying}
            onClick={(e) => {
              e.stopPropagation()
              if (retrying) return
              setRetrying(true)
              void retryPreStop()
                .then((ok) => {
                  if (!ok) {
                    setNotice('没有找到停转前检查点：请从标题屏读取更早的手动存档')
                    setRetrying(false)
                  }
                })
                .catch(() => {
                  setNotice('检查点恢复异常中断，请重试或返回标题读取手动存档')
                  setRetrying(false)
                })
            }}
            className="holo-btn holo-btn-gold rounded px-6 py-2 text-[12px] tracking-[0.24em] disabled:cursor-not-allowed disabled:opacity-50"
          >
            ↺ 回到停转前
          </button>
          <button
            onClick={(e) => {
              e.stopPropagation()
              backToTitle()
            }}
            className="holo-btn holo-btn-danger rounded px-6 py-2 text-[12px] tracking-[0.24em]"
          >
            ▣ 返回标题 · 读取存档
          </button>
        </div>
        <div className="mt-3 text-xs tracking-[0.3em] text-ink-faint">
          终局已锁定 · 不再自动推进时间
        </div>
      </motion.div>
    </div>
  )
}

/** 全屏过场演出（五类）；点击 / ESC 跳过，计时到点自动 endCinematic */
export default function CinematicOverlay() {
  const cinematic = useGame((s) => s.cinematic)
  const started = useGame((s) => s.started)
  const view = useGame((s) => s.view)
  const planet = useGame((s) => s.planet)
  const badEnding = useGame((s) => s.milestones.badEnding)
  const endCinematic = useGame((s) => s.endCinematic)

  const kind = cinematic?.kind
  const startedAt = cinematic?.startedAt
  /** 停转 / 万机点火 / 启航 / 地球轨道首座点火已经接管 3D 相机：遮罩必须让位，否则看不到地球 */
  const immersive =
    kind === 'stop' || kind === 'global' || kind === 'departure' || kind === 'heroEarth' || (kind === 'ignition' && planet === 'earth')
  /** §286 坏结局是终局屏：不自动结束、ESC/点击背景都不能跳过，只能走面板按钮 */
  const terminal = kind === 'badEnd'

  // 自动结算（防卡死）
  useEffect(() => {
    if (!kind || !cinematic) return
    // §220 收口：departure 的结局标题幕（最后一幕，含「继续沙盒/返回标题」按钮）
    // 原先被 total=18s 自动 endCinematic 砍掉——按钮存活窗口只剩时间轴末段 2~4s，
    // 慢机/无头环境点击必超时（e2e-campaign D3a flaky 根因）。
    // 现在 departure 不设自动结束定时器：相机飞行播完后标题幕驻留等玩家点击
    // （ESC / 点击背景仍可跳过，见下方跳过逻辑），结局画面驻留也是更好的 UX。
    if (kind === 'departure' || kind === 'badEnd') return
    const total = DURATION[kind] ?? 6000
    const elapsed = Date.now() - (startedAt ?? Date.now())
    const remain = Math.max(700, total - elapsed)
    const id = setTimeout(() => endCinematic(), remain)
    return () => clearTimeout(id)
  }, [kind, startedAt, endCinematic, cinematic])

  // ESC 跳过（终局屏除外）
  useEffect(() => {
    if (!cinematic || terminal) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') endCinematic()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [cinematic, endCinematic, terminal])

  // 相位推进（解耦）：原先由 EarthScene 的 CinematicCamera 在 useFrame 里推进，
  // 月球视角下 EarthScene 不挂载 → cinematicPhase 恒为 0 → 结局标题幕 / 继续沙盒按钮永不出现。
  // 现统一在此按真实时间轴推进，任何星球 / 视角下 chapter/stop/global/departure 都能走到目标相位。
  useEffect(() => {
    if (!cinematic || !startedAt) return
    const script = cinematicScript(cinematic.kind)
    if (!script) return
    let raf = 0
    const tick = () => {
      const elapsed = cinematicElapsed(startedAt)
      const phase = cinematicPhaseIndex(script, elapsed)
      const st = useGame.getState()
      if (phase !== st.cinematicPhase) st.setCinematicPhase(phase)
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [cinematic, startedAt])

  if (!started || view !== 'game') return null
  // 旧档/异常中断兜底：badEnding 已置位但 cinematic 已被清掉时，终局屏仍必须驻留
  if (badEnding && !cinematic) {
    return (
      <div className="fixed inset-0 z-[120] overflow-hidden">
        <BadEndScene />
      </div>
    )
  }

  return (
    <AnimatePresence>
      {cinematic && (
        <motion.div
          key={`${cinematic.kind}-${cinematic.startedAt}`}
          role="dialog"
          aria-label="过场演出"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.35 }}
          onClick={terminal ? undefined : endCinematic}
          className={`fixed inset-0 select-none overflow-hidden ${
            terminal ? 'z-[120] cursor-default' : 'z-50 cursor-pointer'
          } ${immersive ? 'bg-transparent' : 'bg-bg/86 backdrop-blur-[2px]'}`}
        >
          <div className={`absolute inset-0 scanlines ${immersive ? 'opacity-20' : 'opacity-50'}`} />
          {/* 沉浸式过场的 2.35:1 电影遮幅：上下黑边从 0 展开到 5.5vh，UI 面板/跳过提示在 z-20 之上 */}
          {immersive && !terminal && (
            <>
              <motion.div
                initial={{ height: 0 }}
                animate={{ height: '5.5vh' }}
                exit={{ height: 0 }}
                transition={{ duration: 0.45, ease: 'easeOut' }}
                className="pointer-events-none absolute inset-x-0 top-0 z-10 bg-black"
              />
              <motion.div
                initial={{ height: 0 }}
                animate={{ height: '5.5vh' }}
                exit={{ height: 0 }}
                transition={{ duration: 0.45, ease: 'easeOut' }}
                className="pointer-events-none absolute inset-x-0 bottom-0 z-10 bg-black"
              />
            </>
          )}
          {cinematic.kind === 'chapter' && <ChapterScene chapter={cinematic.chapter ?? 1} />}
          {cinematic.kind === 'ignition' && <IgnitionScene immersive={planet === 'earth'} />}
          {cinematic.kind === 'stop' && <StopScene />}
          {cinematic.kind === 'global' && <GlobalScene />}
          {cinematic.kind === 'departure' && <DepartureScene />}
          {cinematic.kind === 'badEnd' && <BadEndScene />}
          {cinematic.kind === 'heroEarth' && (
            <div className="pointer-events-none absolute inset-x-0 bottom-[10vh] z-20 flex flex-col items-center text-center">
              <div className="text-[16px] font-bold tracking-[0.4em] text-white [text-shadow:0_0_24px_rgba(53,224,255,0.6)]">
                抬头，地球悬在黑色天幕上
              </div>
              <div className="mt-1 text-xs tracking-[0.5em] text-ink-dim">LOOK UP · EARTHRISE OVER LUNA</div>
            </div>
          )}

          {cinematic.kind === 'departure' || terminal ? null : <SkipHint />}
          {terminal ? null : <AutoLine startedAt={cinematic.startedAt} kind={cinematic.kind} />}
        </motion.div>
      )}
    </AnimatePresence>
  )
}
