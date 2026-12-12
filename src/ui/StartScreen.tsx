import { useEffect, useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import { useProgress } from '@react-three/drei'
import { useGame } from '../store/useStore'
import { readSaveMeta } from './hudHelpers'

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
function latestSlot(): number {
  const metas = [0, 1, 2, 3].map((slot) => ({ ...readSaveMeta(slot || undefined), slot }))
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
  // saveRev 用于「从游戏返回标题」后重读 localStorage（组件常驻，不重挂）。
  const [selectedSlot, setSelectedSlot] = useState(latestSlot)
  const [saveRev, setSaveRev] = useState(0)
  useEffect(() => {
    setSaveRev((v) => v + 1)
    const onStorage = () => setSaveRev((v) => v + 1)
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [started])

  const slotMeta = useMemo(
    () => [0, 1, 2, 3].map((slot) => ({ ...readSaveMeta(slot || undefined), slot })),
    [saveRev],
  )
  const activeSave = slotMeta[selectedSlot] ?? { exists: false, slot: selectedSlot }
  const canContinue = activeSave.exists
  const saveCount = slotMeta.filter((m) => m.exists).length
  const slotName = selectedSlot === 0 ? 'AUTO' : `SLOT ${selectedSlot}`
  const modeLabel = activeSave.mode === 'sandbox' ? '沙盒' : '远征'
  const saveDay = Math.max(1, Math.floor(activeSave.day ?? 1))

  // 键盘入口：1–4 切槽；Enter 在无焦点按钮时直接进入（有存档→继续，无存档→远征）。
  useEffect(() => {
    if (started || view !== 'game') return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return
      const tag = (e.target as HTMLElement | null)?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return
      if (e.key >= '1' && e.key <= '4') {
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
      if (canContinue) continueGame(selectedSlot || undefined)
      else startNewGame('campaign', selectedSlot || undefined)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [started, view, assetsReady, canContinue, selectedSlot, continueGame, startNewGame])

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
      className="fixed inset-0 z-[100] overflow-hidden bg-[#03050a] text-[#dff6ff]"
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
              near ? 'bg-[#bfeaff] shadow-[0_0_14px_rgba(191,234,255,0.85)] blur-[1.5px]' : 'bg-[#cfeefc]'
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

      {/* 地球临边：用真实昼面贴图压暗，只留一条蓝白大气弧光在地平线上 */}
      <div className="pointer-events-none absolute left-[-38vh] bottom-[-121vh] h-[150vh] w-[230vh] rounded-[50%] border-t border-[#9ce9ff66] bg-[#071522] shadow-[0_-2px_38px_rgba(120,220,255,0.32)]">
        <div
          className="absolute inset-0 rounded-[50%] bg-cover"
          style={{
            backgroundImage: "url('/textures/earth_day_natural_2048.jpg')",
            backgroundPosition: '18% 46%',
            filter: 'brightness(0.6) saturate(0.92)',
          }}
        />
        <div className="absolute inset-0 rounded-[50%] bg-[radial-gradient(ellipse_at_64%_18%,transparent_0%,rgba(3,5,10,0.2)_36%,rgba(3,5,10,0.9)_74%)]" />
        <div className="absolute inset-0 rounded-[50%] bg-[linear-gradient(96deg,rgba(3,5,10,0.94)_0%,rgba(3,5,10,0.55)_26%,transparent_48%,rgba(3,5,10,0.55)_82%,rgba(3,5,10,0.94)_100%)]" />
        <div className="absolute inset-0 rounded-[50%] shadow-[inset_0_8px_34px_rgba(120,220,255,0.38),inset_0_-160px_180px_rgba(3,5,10,0.96)]" />
      </div>

      {/* 月球前景：双层山脊 + 基地微光，给「站在月面看地球」一个立足点 */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[15vh]">
        <div
          className="absolute inset-0 bg-[#0a1219] opacity-80"
          style={{
            clipPath:
              'polygon(0 74%, 6% 66%, 12% 70%, 19% 58%, 26% 63%, 34% 50%, 41% 56%, 48% 46%, 55% 54%, 63% 48%, 70% 57%, 78% 52%, 86% 62%, 93% 58%, 100% 68%, 100% 100%, 0 100%)',
          }}
        />
        <div
          className="absolute inset-0 bg-[#04070b] drop-shadow-[0_-1px_10px_rgba(53,224,255,0.22)]"
          style={{
            clipPath:
              'polygon(0 86%, 8% 79%, 16% 83%, 24% 72%, 33% 78%, 42% 66%, 50% 74%, 58% 68%, 67% 77%, 75% 72%, 84% 81%, 92% 76%, 100% 84%, 100% 100%, 0 100%)',
          }}
        />
        <span className="absolute bottom-[7.5vh] left-[57%] h-1 w-1 rounded-full bg-[#ffd9a0] shadow-[0_0_9px_rgba(255,217,160,0.95)]" />
        <span className="absolute bottom-[6.2vh] left-[61%] h-[3px] w-[3px] rounded-full bg-[#35e0ff] shadow-[0_0_8px_rgba(53,224,255,0.95)]" />
        <span className="absolute bottom-[9vh] left-[67%] h-[2px] w-[2px] rounded-full bg-[#ffd9a0] opacity-80 shadow-[0_0_7px_rgba(255,217,160,0.8)]" />
      </div>

      {/* 阅读保护：左侧径向压暗，保证片头文案始终落在深空/地球暗面上 */}
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_56%_60%_at_22%_47%,rgba(3,5,10,0.92)_0%,rgba(3,5,10,0.58)_46%,transparent_74%)]" />
      <div className="pointer-events-none absolute inset-0 scanlines opacity-30" />

      {/* 顶栏 */}
      <header className="absolute inset-x-0 top-0 z-20 flex h-14 items-center justify-between px-6 xl:px-10">
        <div className="flex items-center gap-3">
          <svg viewBox="0 0 32 32" className="h-7 w-7 shrink-0" aria-hidden="true">
            <circle cx="16" cy="16" r="14" fill="none" stroke="#35e0ff" strokeOpacity="0.45" />
            <ellipse
              cx="16"
              cy="16"
              rx="14"
              ry="5.5"
              fill="none"
              stroke="#35e0ff"
              strokeOpacity="0.3"
              transform="rotate(-18 16 16)"
            />
            <path d="M7 22 L16 8 L25 22" fill="none" stroke="#dff6ff" strokeWidth="1.4" strokeLinejoin="round" />
            <path d="M11 22 L16 14 L21 22" fill="none" stroke="#ffd9a0" strokeWidth="1" strokeLinejoin="round" />
          </svg>
          <div className="leading-none">
            <div className="text-[10px] tracking-[0.34em] text-[#bfeaff]">UNITED EARTH GOVERNMENT</div>
            <div className="mt-1 text-[8px] tracking-[0.26em] text-[#4f7186]">地月方舟工程总控 · EARTH–LUNA ARK COMMAND</div>
          </div>
        </div>
        <div className="flex items-center gap-4 text-[8px] tracking-[0.24em] text-[#4f7186]">
          <span className="hidden items-center gap-1.5 md:flex">
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                assetsReady ? 'bg-[#35e0ff] shadow-[0_0_8px_#35e0ff]' : 'holo-pulse-amber bg-[#ffd9a0]'
              }`}
            />
            {assetsReady ? 'SYSTEMS NOMINAL' : 'SYNCING'}
          </span>
          <span className="border border-[#35e0ff26] px-2 py-1 text-[#7fb4cc]">V1.0 · DESKTOP</span>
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
                <span className="h-px w-8 bg-[#35e0ff66]" />
                <span className="text-[9px] tracking-[0.42em] text-[#5fd3ef]">PROJECT MOVING MOUNTAIN / 001</span>
              </div>
              <h1 className="mt-4 text-[clamp(44px,5.2vw,78px)] font-bold leading-none tracking-[0.16em] text-white [text-shadow:0_0_44px_rgba(53,224,255,0.55)]">
                移山计划
              </h1>
              <div className="mt-3 flex flex-wrap items-baseline gap-x-4 gap-y-1">
                <span className="text-[clamp(22px,2.1vw,30px)] font-semibold tracking-[0.34em] text-[#ffd9a0] [text-shadow:0_0_24px_rgba(255,217,160,0.4)]">
                  地月方舟
                </span>
                <span className="text-[8px] tracking-[0.32em] text-[#7fb4cc]">EARTH–LUNA ARK PROTOCOL</span>
              </div>
              <div className="mt-4 h-px w-full max-w-[520px] bg-gradient-to-r from-[#35e0ff66] via-[#35e0ff1f] to-transparent" />
              <p className="mt-4 max-w-[520px] text-[13px] leading-[1.75] tracking-[0.08em] text-[#a8ccdb]">
                太阳氦闪进入倒计时。以月球为跳板建立氦-3 工业链，
                <br className="hidden sm:block" />
                用一万二千台行星发动机<span className="text-[#ffd9a0]">推动地球驶向比邻星</span>。
              </p>
              <p className="mt-2 max-w-[520px] text-[11px] leading-relaxed tracking-[0.1em] text-[#7fa6ba]">
                你是 UEG 地月方舟工程总指挥。每一座巨构，都是人类文明的下一块碑石。
              </p>
              <dl className="mt-6 flex w-fit items-stretch gap-6 border-l border-[#35e0ff40] pl-4">
                {[
                  ['战役章节', '10'],
                  ['地月巨构', '34'],
                  ['行星发动机', '12,000'],
                ].map(([k, v]) => (
                  <div key={k}>
                    <dt className="text-[8px] tracking-[0.24em] text-[#4f7186]">{k}</dt>
                    <dd className="num-glow mt-1 text-[18px] font-semibold leading-none text-[#dff6ff]">{v}</dd>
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
              <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-[#35e0ffb3] via-[#35e0ff2e] to-transparent" />

              <div className="flex items-center justify-between">
                <div className="flex items-baseline gap-2">
                  <span className="holo-title text-[10px] text-[#5fd3ef]">MISSION CONTROL</span>
                  <span className="text-[9px] tracking-[0.22em] text-[#4f7186]">指挥控制台</span>
                </div>
                <span className="flex items-center gap-1.5">
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      assetsReady ? 'bg-[#35e0ff] shadow-[0_0_8px_#35e0ff]' : 'holo-pulse-amber bg-[#ffd9a0]'
                    }`}
                  />
                  <span
                    className={`font-mono-num text-[9px] tracking-[0.18em] ${
                      assetsReady ? 'text-[#35e0ff]' : 'text-[#ffd9a0]'
                    }`}
                  >
                    {assetsReady ? 'READY' : `SYNC ${Math.round(progress)}%`}
                  </span>
                </span>
              </div>

              <div className="mt-4 flex items-center justify-between text-[9px] tracking-[0.24em] text-[#4f7186]">
                <span>SAVE CHANNEL · 存档槽</span>
                <span className="text-[#33566b]">1–4 切换</span>
              </div>
              <div className="mt-1.5 grid grid-cols-4 gap-1.5" data-testid="save-slots" role="group" aria-label="存档槽位">
                {slotMeta.map(({ slot, exists, chapter, day, savedAt }) => (
                  <button
                    key={slot}
                    type="button"
                    data-slot={slot}
                    aria-pressed={selectedSlot === slot}
                    onClick={() => setSelectedSlot(slot)}
                    title={exists ? `CH.${chapter ?? 1} · T+${Math.floor(day ?? 1)}d${savedAt ? ` · ${fmtAgo(savedAt)}` : ''}` : '空槽位'}
                    className={`h-12 rounded-sm border px-1.5 text-left transition-colors ${
                      selectedSlot === slot
                        ? 'border-[#ffd9a0]/70 bg-[#ffd9a00f] shadow-[0_0_12px_rgba(255,217,160,0.18)]'
                        : 'border-[#35e0ff1a] bg-[#35e0ff05] hover:border-[#35e0ff40] hover:bg-[#35e0ff0f]'
                    }`}
                  >
                    <span
                      className={`flex items-center justify-between text-[9px] tracking-[0.16em] ${
                        selectedSlot === slot ? 'text-[#ffd9a0]' : 'text-[#6f97ab]'
                      }`}
                    >
                      <span>{slot === 0 ? 'AUTO' : `S${slot}`}</span>
                      <span className="font-mono-num text-[8px] opacity-60">{slot + 1}</span>
                    </span>
                    <span
                      className={`mt-1 block text-[10px] font-bold tracking-[0.08em] ${
                        exists ? 'text-[#dff6ff]' : 'text-[#33566b]'
                      }`}
                    >
                      {exists ? `CH.${chapter ?? 1}` : '空槽'}
                    </span>
                  </button>
                ))}
              </div>

              <div className="mt-2 h-[18px] text-[10px] tracking-[0.1em]" data-testid="save-slot-meta">
                {canContinue ? (
                  <span className="text-[#8fb9cc]">
                    <span className="text-[#ffd9a0]">● {slotName}</span> · CH.{activeSave.chapter ?? 1} · T+{saveDay}d
                    <span className="text-[#ffb066]/85"> · 新开局将覆盖此槽</span>
                  </span>
                ) : (
                  <span className="text-[#4f7186]">○ {slotName} · 空槽位，新开局将写入此处</span>
                )}
              </div>

              <button
                onClick={() => continueGame(selectedSlot || undefined)}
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
                    ? 'border-[#ffd9a052] bg-[#ffd9a00a] hover:border-[#ffd9a085] hover:bg-[#ffd9a014] focus-visible:outline-[#ffd9a0]'
                    : 'border-[#35e0ff1a] bg-[#35e0ff05]'
                } ${canContinue && !assetsReady ? 'opacity-60' : ''}`}
                aria-keyshortcuts="Enter"
              >
                {canContinue && <span className="absolute inset-y-0 left-0 w-[2px] bg-[#ffd9a0]" />}
                <span
                  className={`grid h-8 w-8 shrink-0 place-items-center rounded-sm border text-[12px] ${
                    canContinue
                      ? 'border-[#ffd9a0]/45 bg-[#ffd9a014] text-[#ffe7c4]'
                      : 'border-[#35e0ff26] bg-[#35e0ff08] text-[#4f7186]'
                  }`}
                >
                  ▶
                </span>
                <span className="min-w-0 flex-1">
                  <span
                    className={`block text-[16px] font-bold tracking-[0.26em] ${
                      canContinue ? 'text-[#ffe7c4]' : 'text-[#9fc4d4]'
                    }`}
                  >
                    继续存档
                  </span>
                  <span
                    className={`mt-0.5 block truncate text-[10px] tracking-[0.1em] ${
                      canContinue ? 'text-[#b89a72]' : 'text-[#4f7186]'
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
                  className={`shrink-0 text-[9px] tracking-[0.2em] ${
                    canContinue ? 'text-[#ffd9a0] opacity-75' : 'text-[#4f7186]'
                  }`}
                >
                  {!canContinue ? 'NO DATA' : !assetsReady ? 'SYNC' : 'RESUME ▸'}
                </span>
              </button>

              <div className="mt-2 grid grid-cols-2 gap-2">
                <button
                  onClick={() => startNewGame('campaign', selectedSlot || undefined)}
                  disabled={!assetsReady}
                  title={assetsReady ? '开始 10 章战役' : '资源装载中，完成后自动解锁'}
                  className={`holo-btn group flex h-[56px] flex-col items-start justify-center rounded px-3 text-left ${
                    !canContinue ? 'holo-btn-gold' : ''
                  }`}
                >
                  <span className="flex w-full items-center justify-between">
                    <span className="text-[14px] font-bold tracking-[0.2em]">开始远征</span>
                    <span className="text-[9px] tracking-[0.12em] text-[#35e0ff] opacity-60 group-hover:opacity-100">
                      NEW ▸
                    </span>
                  </span>
                  <span className="mt-1 text-[9px] tracking-[0.1em] text-[#7fb4cc]">10 章 · 30–45 分钟</span>
                </button>
                <button
                  onClick={() => startNewGame('sandbox', selectedSlot || undefined)}
                  disabled={!assetsReady}
                  title={assetsReady ? '全解锁沙盒，事件关闭' : '资源装载中，完成后自动解锁'}
                  className="holo-btn group flex h-[56px] flex-col items-start justify-center rounded px-3 text-left"
                >
                  <span className="flex w-full items-center justify-between">
                    <span className="text-[14px] font-bold tracking-[0.2em]">沙盒模式</span>
                    <span className="text-[9px] tracking-[0.12em] text-[#c79bff] opacity-60 group-hover:opacity-100">
                      FREE ▸
                    </span>
                  </span>
                  <span className="mt-1 text-[9px] tracking-[0.1em] text-[#7fb4cc]">全解锁 · 无事件</span>
                </button>
              </div>

              <div className="mt-2.5 flex items-center gap-2 border-t border-[#35e0ff14] pt-2.5">
                <button
                  onClick={() => setView('showroom')}
                  disabled={!assetsReady}
                  title={assetsReady ? '巡览 34 座地月巨构' : '资源装载中，完成后自动解锁'}
                  className="group flex h-9 flex-1 items-center justify-center gap-1.5 rounded-sm border border-[#35e0ff14] bg-[#35e0ff05] text-[11px] tracking-[0.16em] text-[#8fb9cc] transition-colors hover:border-[#35e0ff40] hover:bg-[#35e0ff0f] hover:text-white disabled:opacity-40"
                >
                  工业档案
                  <span className="font-mono-num text-[9px] text-[#35e0ff99]">34</span>
                  <span className="opacity-0 transition-opacity group-hover:opacity-100">↗</span>
                </button>
                <span className="h-3 w-px bg-[#35e0ff1a]" />
                <button
                  onClick={() => setView('polar')}
                  disabled={!assetsReady}
                  title={assetsReady ? '进入极地前哨全景' : '资源装载中，完成后自动解锁'}
                  className="group flex h-9 flex-1 items-center justify-center gap-1.5 rounded-sm border border-[#ffd9a014] bg-[#ffd9a005] text-[11px] tracking-[0.16em] text-[#c9b090] transition-colors hover:border-[#ffd9a040] hover:bg-[#ffd9a00f] hover:text-[#ffe7c4] disabled:opacity-40"
                >
                  极地前哨
                  <span className="font-mono-num text-[9px] text-[#ffd9a099]">7</span>
                  <span className="opacity-0 transition-opacity group-hover:opacity-100">↗</span>
                </button>
              </div>

              {/* 固定高度状态条：LOADING ↔ READY 不引起面板跳动 */}
              <div className="mt-3 flex h-[42px] flex-col justify-center border-t border-[#35e0ff0f]">
                {!assetsReady ? (
                  <div data-testid="asset-progress" aria-live="polite">
                    <div className="flex items-center justify-between text-[10px] tracking-[0.18em] text-[#35e0ff]/80">
                      <span>ASSET SYNC · 资源装载中</span>
                      <span className="num-glow">{Math.round(progress)}%</span>
                    </div>
                    <div className="mt-1.5 h-[3px] w-full overflow-hidden rounded bg-[#0b1622]">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#0d7fa8] to-[#35e0ff] shadow-[0_0_12px_rgba(53,224,255,0.55)] transition-[width] duration-300"
                        style={{ width: `${Math.max(4, Math.min(100, progress))}%` }}
                      />
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center justify-between text-[9px] tracking-[0.18em] text-[#4f7186]">
                    <span className="flex items-center gap-2 text-[#7fb4cc]">
                      <span className="h-1.5 w-1.5 rounded-full bg-[#35e0ff] shadow-[0_0_8px_#35e0ff]" />
                      ALL SYSTEMS NOMINAL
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
          <div className="flex min-w-0 items-center gap-4 overflow-hidden text-[10px] tracking-[0.14em] text-[#6f97ab]">
            <span className="flex shrink-0 items-center gap-1.5 text-[#9fd9ef]">
              <kbd className="rounded border border-[#35e0ff33] bg-[#35e0ff0d] px-1.5 py-0.5 font-mono-num text-[9px]">
                ENTER
              </kbd>
              {canContinue ? '继续' : '开始远征'}
            </span>
            <span className="hidden shrink-0 items-center gap-1.5 lg:flex">
              <kbd className="rounded border border-[#35e0ff26] bg-[#35e0ff08] px-1.5 py-0.5 font-mono-num text-[9px]">
                1–4
              </kbd>
              切换存档
            </span>
            <span className="hidden h-3 w-px shrink-0 bg-[#35e0ff1a] md:block" />
            {[
              ['WASD', '行动'],
              ['SHIFT', '冲刺'],
              ['F', '互动'],
              ['B', '建造'],
              ['V', '指挥'],
            ].map(([k, v]) => (
              <span key={k} className="hidden shrink-0 items-center gap-1.5 md:flex">
                <kbd className="rounded border border-[#35e0ff26] bg-[#35e0ff08] px-1.5 py-0.5 font-mono-num text-[9px] text-[#9fd9ef]">
                  {k}
                </kbd>
                {v}
              </span>
            ))}
          </div>
          <div className="flex shrink-0 items-center gap-4 text-[9px] tracking-[0.2em] text-[#4f7186]">
            <span>{saveCount > 0 ? `● LOCAL SAVE ×${saveCount}` : '○ NO LOCAL SAVE'}</span>
            <span>PROJECT BY WangyiGer</span>
          </div>
        </footer>
      </div>
    </div>
  )
}
