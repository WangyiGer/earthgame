import { useEffect, useMemo, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import { useProgress } from '@react-three/drei'
import { useGame } from '../store/useStore'
import { saveRepo, type SaveMeta } from '../persistence'
import { readSaveMeta } from './hudHelpers'
import { Icon } from './icons'
import { ProgressBar } from './primitives'

type SlotMeta = SaveMeta & { slot: number }
const EMPTY_METAS: SlotMeta[] = [0, 1, 2, 3].map((slot) => ({ exists: false, slot }))

/** 相对时间：标题屏只做「最近存档」提示，精度到分钟/小时/天即可 */
function fmtAgo(ts?: number): string {
  if (!ts) return ''
  const sec = Math.max(0, (Date.now() - ts) / 1000)
  if (sec < 90) return '刚刚'
  if (sec < 3600) return `${Math.max(1, Math.round(sec / 60))} 分钟前`
  if (sec < 86400) return `${Math.round(sec / 3600)} 小时前`
  return `${Math.round(sec / 86400)} 天前`
}

/** 默认选中「最近保存」的槽位：多槽玩家回标题即可直接继续，不必先找档 */
function pickLatestSlot(metas: SlotMeta[]): number {
  const saved = metas.filter((m) => m.exists)
  if (!saved.length) return 0
  const timed = saved.filter((m) => typeof m.savedAt === 'number')
  if (!timed.length) return saved[0].slot ?? 0
  return timed.reduce((a, b) => ((b.savedAt ?? 0) > (a.savedAt ?? 0) ? b : a)).slot ?? 0
}

/**
 * 标题屏：片头主视觉（左） + 任务控制台（右）。
 *
 * 进入口仍是三主两辅：继续存档 / 开始远征 / 沙盒模式，工业档案 / 极地前哨降为次级链接。
 * 保留的硬约定（e2e-save / e2e-saveslots / e2e-playthrough 依赖）：
 * - 文案「继续存档」「开始远征」「沙盒模式」必须是按钮内可精确命中的文本节点；
 * - data-testid="save-slots" / "asset-progress" 不可改名；
 * - 未就绪时主按钮 disabled，继续存档在空槽位时 disabled。
 */
export default function StartScreen() {
  const started = useGame((s) => s.started)
  const view = useGame((s) => s.view)
  const startNewGame = useGame((s) => s.startNewGame)
  const continueGame = useGame((s) => s.continueGame)
  const retryPreStop = useGame((s) => s.retryPreStop)
  const loadSlot = useGame((s) => s.loadSlot)
  const setView = useGame((s) => s.setView)

  // T2-15 入场优化：装载进度直达标题屏。未就绪时禁用入口，
  // 30s 后强制放行（个别 404 资源不会 resolve，不能永久卡住入口）。
  const { active, progress, total } = useProgress()
  const [graceOver, setGraceOver] = useState(false)
  const [assetsReady, setAssetsReady] = useState(false)
  useEffect(() => {
    const t = window.setTimeout(() => setGraceOver(true), 30000)
    return () => window.clearTimeout(t)
  }, [])
  // total === 0 是 useProgress 的「还没开始装载」初值（progress 也是 100），
  // 不能据此判定已就绪，否则入口会在装载开始时先亮后灰、抖一下。
  // 装载完成后再等 500ms 没起新批次才锁存 READY：标题屏的懒加载是分批的，
  // 批次之间的瞬时 100% 会让按钮闪一下，用户正好点下去就会落空。
  useEffect(() => {
    if (assetsReady) return
    if (graceOver) {
      setAssetsReady(true)
      return
    }
    if (total > 0 && !active && progress >= 100) {
      const t = window.setTimeout(() => setAssetsReady(true), 500)
      return () => window.clearTimeout(t)
    }
  }, [assetsReady, graceOver, total, active, progress])

  // T1-06 三槽位存档：0=自动存档，1..3=独立档。
  // saveRev 用于「从游戏返回标题」后重读存档（组件常驻，不重挂）；支持异步文件存储。
  const [selectedSlot, setSelectedSlot] = useState(0)
  const [slotMeta, setSlotMeta] = useState<SlotMeta[]>(EMPTY_METAS)
  const userPickedSlot = useRef(false)
  const [saveRev, setSaveRev] = useState(0)
  const [prestopMap, setPrestopMap] = useState<Record<number, boolean>>({})
  const [prevMap, setPrevMap] = useState<Record<number, boolean>>({})
  const [pendingOverwrite, setPendingOverwrite] = useState<{ slot: number; mode: 'campaign' | 'sandbox' } | null>(null)
  const [confirmBusy, setConfirmBusy] = useState(false)
  const [rescueBusy, setRescueBusy] = useState<'prestop' | 'prev' | null>(null)
  const [rescueMsg, setRescueMsg] = useState('')
  useEffect(() => {
    setSaveRev((v) => v + 1)
    const onStorage = () => setSaveRev((v) => v + 1)
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [started])

  useEffect(() => {
    let cancelled = false
    void Promise.all(
      [0, 1, 2, 3].map(async (slot) => {
        const meta = { ...(await readSaveMeta(slot || undefined)), slot }
        const [hp, hv] = await Promise.all([saveRepo.hasPrestop(slot), saveRepo.hasPreviousBackup(slot)])
        return { meta, hp, hv }
      }),
    ).then((rows) => {
      if (cancelled) return
      const metas = rows.map((r) => r.meta)
      setSlotMeta(metas)
      const pm: Record<number, boolean> = {}
      const vm: Record<number, boolean> = {}
      for (const r of rows) {
        pm[r.meta.slot] = r.hp
        vm[r.meta.slot] = r.hv
      }
      setPrestopMap(pm)
      setPrevMap(vm)
      if (!userPickedSlot.current) setSelectedSlot(pickLatestSlot(metas))
    })
    return () => {
      cancelled = true
    }
  }, [saveRev])
  const activeSave = slotMeta[selectedSlot] ?? { exists: false, slot: selectedSlot }
  const canContinue = activeSave.exists
  const saveCount = slotMeta.filter((m) => m.exists).length
  const slotName = selectedSlot === 0 ? 'AUTO' : `SLOT ${selectedSlot}`
  const modeLabel = activeSave.mode === 'sandbox' ? '沙盒' : '远征'
  const saveDay = Math.max(1, Math.floor(activeSave.day ?? 1))

  // 键盘入口：1–4 切槽；Enter 在无焦点按钮时直接进入（有存档→继续，无存档→远征）。覆盖确认弹层打开时只响应 Esc。
  useEffect(() => {
    if (started || view !== 'game') return
    const onKeyDown = (e: KeyboardEvent) => {
      if (pendingOverwrite) {
        if (e.key === 'Escape' && !confirmBusy) {
          e.preventDefault()
          setPendingOverwrite(null)
        }
        return
      }
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return
      const tag = (e.target as HTMLElement | null)?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return
      if (e.key >= '1' && e.key <= '4') {
        userPickedSlot.current = true
        setSelectedSlot(Number(e.key) - 1)
        e.preventDefault()
        return
      }
      if (e.key !== 'Enter') return
      // 焦点在按钮/链接上时交给浏览器原生点击，避免 Enter 触发两次
      const el = document.activeElement as HTMLElement | null
      if (el && (el.tagName === 'BUTTON' || el.tagName === 'A')) return
      if (!assetsReady) return
      e.preventDefault()
      if (canContinue) {
        void continueGame(selectedSlot || undefined).then((ok) => {
          if (ok) setRescueMsg('')
          else setRescueMsg('存档读取失败或已损坏，已保护原存档不被覆盖。可尝试恢复覆盖前备份或停转检查点。')
        })
      } else startNewGame('campaign', selectedSlot || undefined)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [started, view, assetsReady, canContinue, selectedSlot, continueGame, startNewGame, pendingOverwrite, confirmBusy])

  // 阶段 CW：非空槽点「开始远征/沙盒模式」先弹二次确认并备份 .prev；空槽一键直进（保持全部既有脚本/e2e 契约）
  const requestStartNew = (mode: 'campaign' | 'sandbox') => {
    if (canContinue) {
      setRescueMsg('')
      setPendingOverwrite({ slot: selectedSlot, mode })
      return
    }
    startNewGame(mode, selectedSlot || undefined)
  }

  const confirmOverwriteStart = async () => {
    if (!pendingOverwrite || confirmBusy) return
    const { slot, mode } = pendingOverwrite
    setConfirmBusy(true)
    try {
      await saveRepo.backupBeforeOverwrite(slot)
    } finally {
      setPendingOverwrite(null)
      setConfirmBusy(false)
    }
    startNewGame(mode, slot || undefined)
  }

  // 标题屏自救：严格恢复当前选中槽本槽的停转前检查点（不跨槽回退），成功后自动进入游戏
  const onTitleRetryPreStop = async () => {
    if (rescueBusy) return
    setRescueBusy('prestop')
    setRescueMsg('')
    try {
      const ok = await retryPreStop(selectedSlot)
      if (!ok) setRescueMsg('本槽停转前检查点不可用或数据已变化，可尝试恢复覆盖前备份或切换其他槽继续')
    } catch {
      setRescueMsg('检查点恢复异常中断，原主档未破坏，可重试或点继续存档')
    } finally {
      setRescueBusy(null)
    }
  }

  // 标题屏自救：把本槽 .prev 覆盖前备份写回正式槽并立即载入（成功即进入游戏）
  const onTitleRestorePrev = async () => {
    if (rescueBusy) return
    setRescueBusy('prev')
    setRescueMsg('')
    try {
      const restored = await saveRepo.restorePrevious(selectedSlot)
      if (!restored) {
        setRescueMsg('覆盖前备份不存在或已损坏，原槽数据未改动')
        return
      }
      const loaded = await loadSlot(selectedSlot)
      if (!loaded) {
        setSaveRev((v) => v + 1)
        setRescueMsg('备份已写回槽位，但自动载入未完成，请点击上方「继续存档」')
      }
    } catch {
      setSaveRev((v) => v + 1)
      setRescueMsg('恢复覆盖前备份出现异常，请重试')
    } finally {
      setRescueBusy(null)
    }
  }

  const stars = useMemo(() => {
    let seed = 20261020
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296
      return seed / 4294967296
    }
    return Array.from({ length: 90 }, () => ({
      x: rand() * 100,
      y: rand() * 100,
      s: 0.6 + rand() * 1.8,
      o: 0.18 + rand() * 0.65,
      d: 2.4 + rand() * 4,
    }))
  }, [])

  if (started || view !== 'game') return null

  return (
    <div
      key="title"
      className="fixed inset-0 z-[100] overflow-hidden bg-bg text-ink"
    >
      {/* 深空底色 */}
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_72%_18%,rgba(53,224,255,0.10),transparent_55%)]" />
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_18%_0%,rgba(255,217,160,0.06),transparent_50%)]" />

      {/* 星图：远星在上，地球/月面会遮住下半部分 */}
      {stars.map((st, i) => {
        const near = i < 8
        return (
          <span
            key={i}
            className={`pointer-events-none absolute rounded-full ${
              near ? 'bg-ink-2 shadow-[0_0_14px_rgba(191,234,255,0.85)] blur-[1.5px]' : 'bg-ink'
            }`}
            style={{
              left: `${st.x}%`,
              top: `${st.y}%`,
              width: near ? st.s * 2.4 : st.s,
              height: near ? st.s * 2.4 : st.s,
              opacity: st.o,
              animation: `holo-pulse ${st.d}s ease-in-out infinite`,
              animationDelay: `${-st.d * 0.6}s`,
            }}
          />
        )
      })}

      {/* 《流浪地球》风格地球地平线：深蓝地表 + 万机蓝白光柱 + 冰蓝大气弧光 */}
      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 h-[64vh] bg-cover bg-no-repeat"
        style={{
          backgroundImage: "url('/textures/start-earth-wandering.jpg')",
          backgroundPosition: '50% 42%',
          maskImage: 'linear-gradient(to top, black 0%, black 60%, rgba(0,0,0,0.55) 82%, transparent 100%)',
          WebkitMaskImage: 'linear-gradient(to top, black 0%, black 60%, rgba(0,0,0,0.55) 82%, transparent 100%)',
        }}
      />
      {/* 地球弧光外晕 + 地平线冷蓝散射 */}
      <div className="pointer-events-none absolute inset-x-0 bottom-[10vh] h-[46vh] bg-[radial-gradient(ellipse_70%_62%_at_47%_100%,rgba(120,220,255,0.22),transparent_70%)]" />
      <div className="pointer-events-none absolute inset-x-0 bottom-[17vh] h-px bg-gradient-to-r from-transparent via-accent/45 to-transparent shadow-[0_0_24px_rgba(120,220,255,0.55)]" />

      {/* 月球前景：双层山脊 + 基地微光，给「站在月面看地球」一个立足点 */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[15vh]">
        <div
          className="absolute inset-0 bg-bg opacity-80"
          style={{
            clipPath:
              'polygon(0 74%, 6% 66%, 12% 70%, 19% 58%, 26% 63%, 34% 50%, 41% 56%, 48% 46%, 55% 54%, 63% 48%, 70% 57%, 78% 52%, 86% 62%, 93% 58%, 100% 68%, 100% 100%, 0 100%)',
          }}
        />
        <div
          className="absolute inset-0 bg-bg drop-shadow-[0_-1px_10px_rgba(53,224,255,0.22)]"
          style={{
            clipPath:
              'polygon(0 86%, 8% 79%, 16% 83%, 24% 72%, 33% 78%, 42% 66%, 50% 74%, 58% 68%, 67% 77%, 75% 72%, 84% 81%, 92% 76%, 100% 84%, 100% 100%, 0 100%)',
          }}
        />
        <span className="absolute bottom-[7.5vh] left-[57%] h-1 w-1 rounded-full bg-gold shadow-[0_0_9px_rgba(255,217,160,0.95)]" />
        <span className="absolute bottom-[6.2vh] left-[61%] h-[3px] w-[3px] rounded-full bg-accent shadow-[0_0_8px_rgba(53,224,255,0.95)]" />
        <span className="absolute bottom-[9vh] left-[67%] h-[2px] w-[2px] rounded-full bg-gold opacity-80 shadow-[0_0_7px_rgba(255,217,160,0.8)]" />
      </div>

      {/* 阅读保护：左侧径向压暗，保证片头文案始终落在深空/地球暗面上 */}
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_56%_60%_at_22%_47%,rgba(3,5,10,0.92)_0%,rgba(3,5,10,0.58)_46%,transparent_74%)]" />
      <div className="pointer-events-none absolute inset-0 scanlines opacity-30" />

      {/* 顶栏 */}
      <header className="absolute inset-x-0 top-0 z-20 flex h-14 items-center justify-between px-6 xl:px-10">
        <div className="flex items-center gap-3">
          <svg viewBox="0 0 32 32" className="h-7 w-7 shrink-0" aria-hidden="true">
            <circle cx="16" cy="16" r="14" fill="none" stroke="var(--color-accent)" strokeOpacity="0.45" />
            <ellipse
              cx="16"
              cy="16"
              rx="14"
              ry="5.5"
              fill="none"
              stroke="var(--color-accent)"
              strokeOpacity="0.3"
              transform="rotate(-18 16 16)"
            />
            <path d="M7 22 L16 8 L25 22" fill="none" stroke="var(--color-ink)" strokeWidth="1.4" strokeLinejoin="round" />
            <path d="M11 22 L16 14 L21 22" fill="none" stroke="var(--color-gold)" strokeWidth="1" strokeLinejoin="round" />
          </svg>
          <div className="leading-none">
            <div className="text-xs tracking-[0.34em] text-ink-2">UNITED EARTH GOVERNMENT</div>
            <div className="mt-1 text-xs tracking-[0.26em] text-ink-faint">地月方舟工程总控 · EARTH–LUNA ARK COMMAND</div>
          </div>
        </div>
        <div className="flex items-center gap-4 text-xs tracking-[0.24em] text-ink-faint">
          <span className="hidden items-center gap-1.5 md:flex">
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                assetsReady ? 'bg-accent shadow-[0_0_8px_var(--color-accent)]' : 'holo-pulse-amber bg-gold'
              }`}
            />
            {assetsReady ? 'SYSTEMS NOMINAL' : 'SYNCING'}
          </span>
          <span className="border border-accent/15 px-2 py-1 text-ink-muted">V1.0 · DESKTOP</span>
        </div>
      </header>

      {/* 主区：左片头 / 右控制台 */}
      <div className="relative z-10 flex h-full flex-col pt-14">
        <main className="flex min-h-0 flex-1 items-center justify-center px-6 py-3 xl:px-10">
          <div className="grid w-full max-w-[1180px] grid-cols-[minmax(0,1fr)_minmax(400px,440px)] items-center gap-10">
            {/* 片头 */}
            <motion.section
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.75, delay: 0.1 }}
              className="min-w-0"
              aria-label="移山计划 · 地月方舟"
            >
              <div className="flex items-center gap-3">
                <span className="h-px w-8 bg-accent/40" />
                <span className="text-xs tracking-[0.42em] text-accent-3">PROJECT MOVING MOUNTAIN / 001</span>
              </div>
              <h1 className="mt-4 text-[clamp(44px,5.2vw,78px)] font-bold leading-none tracking-[0.16em] text-white [text-shadow:0_0_44px_rgba(53,224,255,0.55)]">
                移山计划
              </h1>
              <div className="mt-3 flex flex-wrap items-baseline gap-x-4 gap-y-1">
                <span className="text-[clamp(22px,2.1vw,30px)] font-semibold tracking-[0.34em] text-gold [text-shadow:0_0_24px_rgba(255,217,160,0.4)]">
                  地月方舟
                </span>
                <span className="text-xs tracking-[0.32em] text-ink-muted">EARTH–LUNA ARK PROTOCOL</span>
              </div>
              <div className="mt-4 h-px w-full max-w-[520px] bg-gradient-to-r from-accent/40 via-accent/12 to-transparent" />
              <p className="mt-4 max-w-[520px] text-[13px] leading-[1.75] tracking-[0.08em] text-ink-dim">
                太阳氦闪进入倒计时。以月球为跳板建立氦-3 工业链，
                <br className="hidden sm:block" />
                用一万二千台行星发动机<span className="text-gold">推动地球驶向比邻星</span>。
              </p>
              <p className="mt-2 max-w-[520px] text-xs leading-relaxed tracking-[0.1em] text-ink-muted">
                你是 UEG 地月方舟工程总指挥。每一座巨构，都是人类文明的下一块碑石。
              </p>
              <dl className="mt-6 flex w-fit items-stretch gap-6 border-l border-accent/25 pl-4">
                {[
                  ['战役章节', '10'],
                  ['地月巨构', '34'],
                  ['行星发动机', '12,000'],
                ].map(([k, v]) => (
                  <div key={k}>
                    <dt className="text-xs tracking-[0.24em] text-ink-faint">{k}</dt>
                    <dd className="num-glow mt-1 text-[18px] font-semibold leading-none text-ink">{v}</dd>
                  </div>
                ))}
              </dl>
            </motion.section>

            {/* 任务控制台 */}
            <motion.aside
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.7, delay: 0.28 }}
              aria-label="任务控制台"
              data-testid="start-panel"
              style={{
                background: 'linear-gradient(135deg, rgba(5,16,28,0.94), rgba(3,8,15,0.96))',
                backdropFilter: 'none',
                WebkitBackdropFilter: 'none',
              }}
              className={`holo-panel holo-corner relative rounded-md p-4 ${canContinue ? 'holo-panel-gold' : ''}`}
            >
              <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-accent/70 via-accent/18 to-transparent" />

              <div className="flex items-center justify-between">
                <div className="flex items-baseline gap-2">
                  <span className="holo-title text-xs text-accent-3">MISSION CONTROL</span>
                  <span className="text-xs tracking-[0.22em] text-ink-faint">指挥控制台</span>
                </div>
                <span className="flex items-center gap-1.5">
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      assetsReady ? 'bg-accent shadow-[0_0_8px_var(--color-accent)]' : 'holo-pulse-amber bg-gold'
                    }`}
                  />
                  <span
                    className={`font-mono-num text-xs tracking-[0.18em] ${
                      assetsReady ? 'text-accent' : 'text-gold'
                    }`}
                  >
                    {assetsReady ? 'READY' : `SYNC ${Math.round(progress)}%`}
                  </span>
                </span>
              </div>

              <div className="mt-4 flex items-center justify-between text-xs tracking-[0.24em] text-ink-faint">
                <span>SAVE CHANNEL · 存档槽</span>
                <span className="text-ink-faint">1–4 切换</span>
              </div>
              <div className="mt-1.5 grid grid-cols-4 gap-1.5" data-testid="save-slots" role="group" aria-label="存档槽位">
                {slotMeta.map(({ slot, exists, chapter, day, savedAt, badEnding }) => (
                  <button
                    key={slot}
                    type="button"
                    data-slot={slot}
                    data-bad-ending={badEnding ? '1' : '0'}
                    aria-pressed={selectedSlot === slot}
                    onClick={() => {
                      userPickedSlot.current = true
                      setSelectedSlot(slot)
                    }}
                    title={exists ? `${badEnding ? '坏结局主档 · ' : ''}CH.${chapter ?? 1} · T+${Math.floor(day ?? 1)}d${savedAt ? ` · ${fmtAgo(savedAt)}` : ''}` : '空槽位'}
                    className={`h-12 rounded-sm border px-1.5 text-left transition-colors focus-visible:outline focus-visible:outline-1 focus-visible:outline-offset-1 focus-visible:outline-gold ${
                      selectedSlot === slot
                        ? 'border-gold/70 bg-gold/6 shadow-[0_0_12px_rgba(255,217,160,0.18)]'
                        : 'border-accent/10 bg-accent/5 hover:border-accent/25 hover:bg-accent/6'
                    }`}
                  >
                    <span
                      className={`flex items-center justify-between text-xs tracking-[0.16em] ${
                        selectedSlot === slot ? 'text-gold' : 'text-ink-faint'
                      }`}
                    >
                      <span>{slot === 0 ? 'AUTO' : `S${slot}`}</span>
                      <span className="font-mono-num text-xs opacity-60">{slot + 1}</span>
                    </span>
                    <span
                      className={`mt-1 block text-xs font-bold tracking-[0.08em] ${
                        exists ? (badEnding ? 'text-danger' : 'text-ink') : 'text-ink-faint'
                      }`}
                    >
                      {exists ? `CH.${chapter ?? 1}` : '空槽'}
                    </span>
                  </button>
                ))}
              </div>

              <div className="mt-2 h-[18px] text-xs tracking-[0.1em]" data-testid="save-slot-meta">
                {canContinue ? (
                  activeSave.badEnding ? (
                    <span className="text-ink-muted">
                      <span className="text-gold">● {slotName}</span> · CH.{activeSave.chapter ?? 1} · T+{saveDay}d
                      <span className="text-danger"> · 坏结局主档</span>
                    </span>
                  ) : (
                    <span className="text-ink-muted">
                      <span className="text-gold">● {slotName}</span> · CH.{activeSave.chapter ?? 1} · T+{saveDay}d
                      <span className="text-amber/85"> · 新开局将覆盖此槽</span>
                    </span>
                  )
                ) : (
                  <span className="text-ink-faint">○ {slotName} · 空槽位，新开局将写入此处</span>
                )}
              </div>

              <button
                onClick={() => {
                  void continueGame(selectedSlot || undefined).then((ok) => {
                    if (ok) setRescueMsg('')
                    else setRescueMsg('存档读取失败或已损坏，已保护原存档不被覆盖。可尝试恢复覆盖前备份或停转检查点。')
                  })
                }}
                disabled={!canContinue || !assetsReady}
                title={
                  !canContinue
                    ? '该槽位未检测到本地存档'
                    : !assetsReady
                      ? '资源装载中，完成后可继续'
                      : `从${selectedSlot ? `槽位 ${selectedSlot}` : '自动存档'}继续`
                }
                className={`relative mt-2 flex h-[62px] w-full items-center gap-3 overflow-hidden rounded border px-3.5 text-left transition-colors focus-visible:outline focus-visible:outline-1 focus-visible:outline-offset-1 disabled:cursor-not-allowed ${
                  canContinue
                    ? 'border-gold/32 bg-gold/5 hover:border-gold/52 hover:bg-gold/8 focus-visible:outline-gold'
                    : 'border-accent/10 bg-accent/5'
                } ${canContinue && !assetsReady ? 'opacity-60' : ''}`}
                aria-keyshortcuts="Enter"
              >
                {canContinue && <span className="absolute inset-y-0 left-0 w-[2px] bg-gold" />}
                <span
                  className={`grid h-8 w-8 shrink-0 place-items-center rounded-sm border ${
                    canContinue
                      ? 'border-gold/45 bg-gold/8 text-gold-2'
                      : 'border-accent/15 bg-accent/5 text-ink-faint'
                  }`}
                >
                  <Icon name="play" className="h-4 w-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span
                    className={`block text-[16px] font-bold tracking-[0.26em] ${
                      canContinue ? 'text-gold-2' : 'text-ink-dim'
                    }`}
                  >
                    继续存档
                  </span>
                  <span
                    className={`mt-0.5 block truncate text-xs tracking-[0.1em] ${
                      canContinue ? 'text-gold-2/70' : 'text-ink-faint'
                    }`}
                  >
                    {!canContinue
                      ? '该槽位暂无存档'
                      : !assetsReady
                        ? `资源装载中 · ${Math.round(progress)}%`
                        : `CH.${activeSave.chapter ?? 1} · T+${saveDay}d · ${modeLabel}${
                            activeSave.savedAt ? ` · ${fmtAgo(activeSave.savedAt)}` : ''
                          }`}
                  </span>
                </span>
                <span
                  className={`flex shrink-0 items-center gap-1 text-xs tracking-[0.14em] ${
                    canContinue ? 'text-gold opacity-80' : 'text-ink-faint'
                  }`}
                >
                  {!canContinue ? '暂无存档' : !assetsReady ? '装载中' : '继续'}
                  {canContinue && assetsReady ? <Icon name="chevron-right" className="h-3.5 w-3.5" /> : null}
                </span>
              </button>

              {/* 阶段 CW：覆盖前备份（.prev）通用恢复条——任意非空槽有可用 .prev 时出现（普通档误覆盖后可一键找回，普通未覆盖槽不出现） */}
              {canContinue && prevMap[selectedSlot] ? (
                <div
                  className="mt-1.5 flex items-center justify-between rounded border border-accent/20 bg-accent/5 px-2 py-1 text-xs"
                  data-testid="title-prev-backup-bar"
                >
                  <span className="text-ink-muted">有可用覆盖前备份（可撤销上次覆盖）</span>
                  <button
                    type="button"
                    data-testid="title-restore-prev"
                    disabled={rescueBusy !== null}
                    onClick={() => void onTitleRestorePrev()}
                    className="rounded border border-accent/35 bg-accent/8 px-2 py-0.5 text-xs text-accent transition hover:bg-accent/15 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {rescueBusy === 'prev' ? '正在恢复…' : '↩ 恢复覆盖前备份'}
                  </button>
                </div>
              ) : null}
              {rescueMsg && !(canContinue && activeSave.badEnding) ? (
                <div className="mt-1 text-xs leading-snug text-amber" data-testid="title-rescue-msg-standalone">
                  {rescueMsg}
                </div>
              ) : null}

              {/* 阶段 CW：坏结局主档自救栏（仅选中坏结局档时出现，普通档布局像素级不变） */}
              {canContinue && activeSave.badEnding ? (
                <div className="mt-2 rounded border border-danger/35 bg-[#160d12]/95 px-2.5 py-2 text-xs shadow-sm" data-testid="title-bad-ending-bar">
                  <div className="text-xs leading-snug tracking-[0.04em] text-ink-muted">
                    此槽为坏结局主档，点「继续」将重进终局画面：
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                    {prestopMap[selectedSlot] ? (
                      <button
                        type="button"
                        data-testid="title-retry-prestop"
                        disabled={rescueBusy !== null}
                        onClick={() => void onTitleRetryPreStop()}
                        className="rounded border border-gold/45 bg-gold/10 px-2 py-1 text-xs text-gold transition hover:bg-gold/20 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {rescueBusy === 'prestop' ? '正在恢复检查点…' : '↺ 回到停转前恢复'}
                      </button>
                    ) : null}
                    <span className="text-ink-faint">
                      {prestopMap[selectedSlot]
                        ? '精确回到停转前快照天数'
                        : prevMap[selectedSlot]
                          ? '本槽暂无停转前检查点，可用上方覆盖前备份恢复'
                          : '本槽暂无检查点或覆盖前备份，可切换其他槽继续'}
                    </span>
                  </div>
                  {rescueMsg ? (
                    <div className="mt-1.5 text-xs leading-relaxed text-amber" data-testid="title-rescue-msg">
                      {rescueMsg}
                    </div>
                  ) : null}
                </div>
              ) : null}

              <div className="mt-2 grid grid-cols-2 gap-2">
                <button
                  onClick={() => requestStartNew('campaign')}
                  disabled={!assetsReady}
                  title={assetsReady ? '开始 10 章战役' : '资源装载中，完成后自动解锁'}
                  className={`holo-btn group flex h-[56px] flex-col items-start justify-center rounded px-3 text-left ${
                    !canContinue ? 'holo-btn-gold' : ''
                  }`}
                >
                  <span className="flex w-full items-center justify-between">
                    <span className="text-[14px] font-bold tracking-[0.2em]">开始远征</span>
                    <span className="text-xs tracking-[0.12em] text-accent opacity-70 group-hover:opacity-100">
                      新开局
                    </span>
                  </span>
                  <span className="mt-1 text-xs tracking-[0.1em] text-ink-muted">10 章 · 30–45 分钟</span>
                </button>
                <button
                  onClick={() => requestStartNew('sandbox')}
                  disabled={!assetsReady}
                  title={assetsReady ? '全解锁沙盒，事件关闭' : '资源装载中，完成后自动解锁'}
                  className="holo-btn group flex h-[56px] flex-col items-start justify-center rounded px-3 text-left"
                >
                  <span className="flex w-full items-center justify-between">
                    <span className="text-[14px] font-bold tracking-[0.2em]">沙盒模式</span>
                    <span className="text-xs tracking-[0.12em] text-violet opacity-70 group-hover:opacity-100">
                      自由模式
                    </span>
                  </span>
                  <span className="mt-1 text-xs tracking-[0.1em] text-ink-muted">全解锁 · 无事件</span>
                </button>
              </div>

              <div className="mt-2.5 flex items-center gap-2 border-t border-accent/8 pt-2.5">
                <button
                  onClick={() => setView('showroom')}
                  disabled={!assetsReady}
                  title={assetsReady ? '巡览 34 座地月巨构' : '资源装载中，完成后自动解锁'}
                  className="group flex h-11 flex-1 items-center justify-center gap-1.5 rounded-sm border border-accent/8 bg-accent/5 text-xs tracking-[0.16em] text-ink-muted transition-colors hover:border-accent/25 hover:bg-accent/6 hover:text-white focus-visible:outline focus-visible:outline-1 focus-visible:outline-offset-1 focus-visible:outline-accent disabled:opacity-40"
                >
                  工业档案
                  <span className="font-mono-num text-xs text-accent/60">34</span>
                  <Icon
                    name="arrow-up-right"
                    className="h-3.5 w-3.5 opacity-0 transition-opacity group-hover:opacity-100"
                  />
                </button>
                <span className="h-3 w-px bg-accent/10" />
                <button
                  onClick={() => setView('polar')}
                  disabled={!assetsReady}
                  title={assetsReady ? '进入极地前哨全景' : '资源装载中，完成后自动解锁'}
                  className="group flex h-11 flex-1 items-center justify-center gap-1.5 rounded-sm border border-gold/8 bg-gold/5 text-xs tracking-[0.16em] text-gold-2/80 transition-colors hover:border-gold/25 hover:bg-gold/6 hover:text-gold-2 focus-visible:outline focus-visible:outline-1 focus-visible:outline-offset-1 focus-visible:outline-gold disabled:opacity-40"
                >
                  极地前哨
                  <span className="font-mono-num text-xs text-gold/60">7</span>
                  <Icon
                    name="arrow-up-right"
                    className="h-3.5 w-3.5 opacity-0 transition-opacity group-hover:opacity-100"
                  />
                </button>
                <span className="h-3 w-px bg-accent/10" />
                <button
                  onClick={() => setView('gallery')}
                  disabled={!assetsReady}
                  title={assetsReady ? '进入 Blender 手工建模展示馆（5 件硬表面展品）' : '资源装载中，完成后自动解锁'}
                  className="group flex h-11 flex-1 items-center justify-center gap-1.5 rounded-sm border border-accent/8 bg-accent/5 text-xs tracking-[0.16em] text-ink-muted transition-colors hover:border-accent/25 hover:bg-accent/6 hover:text-white focus-visible:outline focus-visible:outline-1 focus-visible:outline-offset-1 focus-visible:outline-accent disabled:opacity-40"
                >
                  建模展示
                  <span className="font-mono-num text-xs text-accent/60">5</span>
                  <Icon
                    name="arrow-up-right"
                    className="h-3.5 w-3.5 opacity-0 transition-opacity group-hover:opacity-100"
                  />
                </button>
              </div>

              {/* 固定高度状态条：LOADING ↔ READY 不引起面板跳动 */}
              <div className="mt-3 flex h-[42px] flex-col justify-center border-t border-accent/6">
                {!assetsReady ? (
                  <div data-testid="asset-progress" aria-live="polite">
                    <div className="flex items-center justify-between text-xs tracking-[0.08em] text-accent-2">
                      <span className="flex items-center gap-1.5">
                        <span className="holo-pulse h-1.5 w-1.5 rounded-full bg-accent" />
                        资源装载中 · 正在同步场景与模型
                      </span>
                      <span className="font-mono-num">{Math.round(progress)}%</span>
                    </div>
                    <ProgressBar
                      className="mt-2"
                      trackClassName="h-1 bg-surface"
                      value={progress / 100}
                      label="资源装载进度"
                    />
                  </div>
                ) : (
                  <div className="flex items-center justify-between text-xs tracking-[0.08em] text-ink-faint">
                    <span className="flex items-center gap-1.5 text-ink-muted">
                      <span className="h-1.5 w-1.5 rounded-full bg-accent shadow-[0_0_8px_var(--color-accent)]" />
                      系统就绪 · 资源已同步
                    </span>
                    <span>入口已解锁</span>
                  </div>
                )}
              </div>
            </motion.aside>
          </div>
        </main>

        {/* 底栏：键盘入口 + 操作速查 + 存档状态 */}
        <footer className="relative z-20 flex h-11 shrink-0 items-center justify-between gap-6 px-6 xl:px-10">
          <div className="flex min-w-0 items-center gap-4 overflow-hidden text-xs tracking-[0.14em] text-ink-faint">
            <span className="flex shrink-0 items-center gap-1.5 text-ink-dim">
              <kbd className="rounded border border-accent/20 bg-accent/5 px-1.5 py-0.5 font-mono-num text-xs">
                ENTER
              </kbd>
              {canContinue ? '继续' : '开始远征'}
            </span>
            <span className="hidden shrink-0 items-center gap-1.5 lg:flex">
              <kbd className="rounded border border-accent/15 bg-accent/5 px-1.5 py-0.5 font-mono-num text-xs">
                1–4
              </kbd>
              切换存档
            </span>
            <span className="hidden h-3 w-px shrink-0 bg-accent/10 md:block" />
            {[
              ['WASD', '行动'],
              ['SHIFT', '冲刺'],
              ['F', '互动'],
              ['B', '建造'],
              ['V', '指挥'],
            ].map(([k, v]) => (
              <span key={k} className="hidden shrink-0 items-center gap-1.5 md:flex">
                <kbd className="rounded border border-accent/15 bg-accent/5 px-1.5 py-0.5 font-mono-num text-xs text-ink-dim">
                  {k}
                </kbd>
                {v}
              </span>
            ))}
          </div>
          <div className="flex shrink-0 items-center gap-4 text-xs tracking-[0.2em] text-ink-faint">
            <span>{saveCount > 0 ? `● LOCAL SAVE ×${saveCount}` : '○ NO LOCAL SAVE'}</span>
            <span>PROJECT BY WangyiGer</span>
          </div>
        </footer>

        {/* 阶段 CW：非空槽覆盖确认弹层（文案刻意不包含「开始远征/沙盒模式/继续存档」按钮词组，确保既有选择器 strict mode 唯一命中） */}
        {pendingOverwrite && !started ? (
          <div
            className="fixed inset-0 z-[130] flex items-center justify-center bg-bg/80 p-4 backdrop-blur-sm"
            data-testid="start-overwrite-confirm"
            role="dialog"
            aria-modal="true"
            aria-labelledby="start-overwrite-title"
          >
            <div className="holo-panel mx-4 w-full max-w-md p-5">
              <div id="start-overwrite-title" className="text-base font-semibold tracking-widest text-gold">
                覆盖该槽现有存档？
              </div>
              <div className="mt-3 space-y-2 text-xs leading-relaxed text-ink-muted">
                <p>
                  目标槽位 <span className="font-mono text-gold">{pendingOverwrite.slot === 0 ? 'AUTO' : `SLOT ${pendingOverwrite.slot}`}</span> 当前存有：
                  <span className="text-ink"> CH.{activeSave.chapter ?? 1} · T+{saveDay}d</span>
                  {activeSave.badEnding ? <span className="text-danger">（坏结局主档）</span> : null}。
                </p>
                <p>
                  即将开启：{pendingOverwrite.mode === 'campaign' ? '全新战役远征' : '全新自由沙盒'}。
                  确认后会先把该槽原主档自动备份为可撤销副本（覆盖前备份），再清空本槽停转前检查点并写入新进度。
                </p>
                <p className="text-gold/85">若误覆盖，可回到标题屏通过「恢复覆盖前备份」找回原档。</p>
              </div>
              <div className="mt-5 flex justify-end gap-2.5">
                <button
                  type="button"
                  data-testid="start-overwrite-cancel"
                  disabled={confirmBusy}
                  onClick={() => setPendingOverwrite(null)}
                  className="rounded border border-accent/20 bg-accent/5 px-4 py-2 text-xs tracking-wider text-ink-muted transition hover:bg-accent/10 disabled:opacity-50"
                >
                  取消（Esc）
                </button>
                <button
                  type="button"
                  data-testid="start-overwrite-ok"
                  disabled={confirmBusy}
                  onClick={() => void confirmOverwriteStart()}
                  className="rounded border border-gold/50 bg-gold/15 px-4 py-2 text-xs font-semibold tracking-wider text-gold transition hover:bg-gold/25 disabled:opacity-50"
                >
                  {confirmBusy ? '正在备份原档…' : '确认覆盖并开启新局'}
                </button>
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  )
}
