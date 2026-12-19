import { useEffect, useRef, useState, type SyntheticEvent } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { GALLERY_ASSETS } from '../three/gallery-assets'
import {
  GALLERY_FILMS,
  GALLERY_SHOWREEL_CHAPTERS,
  GALLERY_SHOWREEL_ID,
  findGalleryFilm,
  showreelChapterAt,
} from './galleryFilms'

interface GalleryFilmPlayerProps {
  open: boolean
  /** 当前选中的片目 id（'showreel' 或展品 id） */
  filmId: string
  onFilm: (id: string) => void
  onClose: () => void
  /** 当前 3D 展台选中的展品 id（用于在片目条上标「当前展品」） */
  currentAssetId: string
}

const ASSET_NAME: Record<string, string> = Object.fromEntries(GALLERY_ASSETS.map((a) => [a.id, a.name]))

/**
 * 场景短片放映厅（阶段 AA）：展示馆内置的影片弹层
 * - 6 部片目：23 s 场景合辑 SHOWREEL + 5 条 4 s 单场景短片（均已含程序化配乐 / 音效）
 * - 影院式布局：左侧大播放器（<video controls autoPlay>）+ 看点在下方；右侧片目轨可切换（含「当前展品」角标）
 * - ESC / 点击遮罩 / 关闭按钮退出；与 GalleryUI 同源全息视觉（holo-panel / holo-corner / scanlines）
 */
export default function GalleryFilmPlayer({
  open,
  filmId,
  onFilm,
  onClose,
  currentAssetId,
}: GalleryFilmPlayerProps) {
  const film = findGalleryFilm(filmId)
  const exhibit = film.assetId ? GALLERY_ASSETS.find((a) => a.id === film.assetId) : null
  const idx = GALLERY_FILMS.findIndex((f) => f.id === film.id)
  const isShowreel = film.id === GALLERY_SHOWREEL_ID
  const videoRef = useRef<HTMLVideoElement | null>(null)
  /** 合辑当前所处章节下标（仅 showreel 有效；片目切换时归零） */
  const [chapterIdx, setChapterIdx] = useState(0)

  useEffect(() => {
    setChapterIdx(0)
  }, [film.id])

  /** 合辑章节跳转：设置 currentTime 并继续播放 */
  const seekTo = (sec: number) => {
    const v = videoRef.current
    if (!v) return
    try {
      v.currentTime = sec
    } catch {
      /* 元数据未就绪时忽略，controls 仍可手动拖动 */
    }
    void v.play?.()?.catch(() => {})
  }

  const go = (dir: number) => {
    const next = GALLERY_FILMS[(idx + dir + GALLERY_FILMS.length) % GALLERY_FILMS.length]
    onFilm(next.id)
  }

  const onTimeUpdate = (e: SyntheticEvent<HTMLVideoElement>) => {
    if (!isShowreel) return
    const ci = showreelChapterAt(e.currentTarget.currentTime)
    if (ci !== chapterIdx) setChapterIdx(ci)
  }

  // ESC 关闭（仅在弹层打开时挂载监听；捕获阶段阻止 GalleryUI / 其它层再处理）
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
        onClose()
      }
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [open, onClose])

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="gallery-film-player"
          data-testid="gallery-film-player"
          role="dialog"
          aria-modal="true"
          aria-label="场景短片放映厅"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.22 }}
          className="fixed inset-0 z-40 flex items-center justify-center bg-black/85 backdrop-blur-sm p-4"
          onClick={onClose}
        >
          <motion.div
            initial={{ scale: 0.965, y: 14, opacity: 0 }}
            animate={{ scale: 1, y: 0, opacity: 1 }}
            exit={{ scale: 0.975, y: 8, opacity: 0 }}
            transition={{ duration: 0.28, delay: 0.02 }}
            className="holo-panel holo-corner scanlines w-[min(1240px,96vw)] max-h-[96vh] overflow-y-auto p-4 md:p-5"
            onClick={(e) => e.stopPropagation()}
          >
            {/* 头部：标题块 + 当前片目信息 + 关闭 */}
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <div className="holo-title">SCENE FILMS · 场景短片放映厅</div>
                <div className="mt-1 flex items-baseline gap-2.5 flex-wrap">
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0 self-center"
                    style={{ background: film.accent, boxShadow: `0 0 8px ${film.accent}` }}
                  />
                  <span className="text-[22px] md:text-[26px] font-bold tracking-[0.14em] text-white leading-tight">
                    {film.title}
                  </span>
                  <span className="text-xs font-bold tracking-[0.22em]" style={{ color: film.accent }}>
                    {film.enTitle}
                  </span>
                </div>
                <div className="text-xs text-ink-muted tracking-widest mt-1 font-mono-num">
                  {exhibit
                    ? `片目 ${film.no} / 05 · 展品 ${exhibit.name} · ${exhibit.tris.toLocaleString()} TRIS`
                    : `合辑剪辑 · ${GALLERY_FILMS.length} 部片目（00 合辑 + 01–05 场景）`}
                </div>
              </div>
              <button
                type="button"
                aria-label="关闭场景短片放映厅"
                onClick={onClose}
                className="holo-btn rounded px-4 py-2 text-xs tracking-[0.2em] shrink-0"
              >
                ✕ 关闭 · ESC
              </button>
            </div>

            {/* 主体：左播放器 + 右片目轨 */}
            <div className="mt-3 grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_304px] gap-3 lg:gap-4">
              <div className="min-w-0">
                {/* 播放器 */}
                <div className="rounded overflow-hidden border border-accent/25 bg-black relative shadow-[0_0_36px_rgba(53,224,255,0.12)]">
                  <video
                    key={film.id}
                    ref={videoRef}
                    data-testid="gallery-film-video"
                    src={film.src}
                    poster={film.poster}
                    controls
                    autoPlay
                    playsInline
                    preload="metadata"
                    onTimeUpdate={onTimeUpdate}
                    className="block w-full aspect-video bg-black"
                  />
                  {/* 合辑自带 Top-Left 章节胶囊，这里不再叠加角标避免遮挡；单场景短片才显示 */}
                  {film.id !== GALLERY_SHOWREEL_ID && (
                    <div
                      className="pointer-events-none absolute top-3 left-3 px-2.5 py-1 rounded text-[11px] font-bold tracking-[0.2em]"
                      style={{
                        background: 'rgba(4,10,18,0.72)',
                        color: film.accent,
                        border: `1px solid ${film.accent}66`,
                      }}
                    >
                      SCENE {film.no} · {film.duration}
                    </div>
                  )}
                </div>
                {/* 合辑章节跳转（仅 showreel）：片头 / 5 场景 / 片尾 */}
                {isShowreel && (
                  <div className="mt-2 flex flex-wrap items-center gap-1.5" data-testid="showreel-chapters">
                    <span className="text-[10px] text-ink-faint tracking-[0.2em] mr-1">章节跳转</span>
                    {GALLERY_SHOWREEL_CHAPTERS.map((c, ci) => {
                      const active = ci === chapterIdx
                      return (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => seekTo(c.t)}
                          title={c.hint}
                          aria-label={`章节跳转：${c.label}`}
                          aria-pressed={active}
                          className={`holo-btn rounded px-2 py-1 text-[11px] tracking-wide ${active ? 'active' : ''}`}
                          style={
                            active
                              ? { borderColor: film.accent, boxShadow: `0 0 10px ${film.accent}33` }
                              : undefined
                          }
                        >
                          {c.label}
                        </button>
                      )
                    })}
                  </div>
                )}
                {/* 看点 + 规格 */}
                <div className="mt-2.5 grid grid-cols-1 md:grid-cols-[1fr_auto] gap-2 md:gap-4 items-start">
                  <div className="text-[13px] leading-relaxed text-ink-dim">{film.desc}</div>
                  <div className="text-[11px] text-ink-faint font-mono-num tracking-wide md:text-right leading-relaxed">
                    {film.meta.map((m) => (
                      <div key={m}>{m}</div>
                    ))}
                  </div>
                </div>
              </div>

              {/* 右：片目轨 */}
              <div className="min-w-0 flex flex-col">
                <div className="flex items-center justify-between mb-2">
                  <div className="text-[11px] text-ink-faint tracking-[0.24em]">
                    片目 · {GALLERY_FILMS.length} 部（合辑 + 5 场景）
                  </div>
                  <div className="text-[11px] text-ink-faint font-mono-num">
                    {String(idx + 1).padStart(2, '0')} / {String(GALLERY_FILMS.length).padStart(2, '0')}
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-1.5">
                  {GALLERY_FILMS.map((f) => {
                    const active = f.id === film.id
                    const isCurrentExhibit = f.assetId !== null && f.assetId === currentAssetId
                    return (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => onFilm(f.id)}
                        title={f.title}
                        aria-pressed={active}
                        className={`holo-btn rounded px-2 py-2 text-left w-full flex items-center gap-2.5 ${active ? 'active' : ''}`}
                        style={
                          active
                            ? { borderColor: f.accent, boxShadow: `0 0 14px ${f.accent}44` }
                            : undefined
                        }
                      >
                        <span
                          className="relative w-16 h-9 rounded overflow-hidden shrink-0 border"
                          style={{ borderColor: `${f.accent}66` }}
                        >
                          <img
                            src={f.poster}
                            alt=""
                            loading="lazy"
                            className="w-full h-full object-cover block"
                          />
                          <span
                            className="absolute left-0 top-0 px-1 font-mono-num text-[9px] font-bold leading-[14px]"
                            style={{ background: 'rgba(4,10,18,0.8)', color: f.accent }}
                          >
                            {f.id === GALLERY_SHOWREEL_ID ? '▶' : f.no}
                          </span>
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-[12px] font-bold text-white leading-snug truncate">
                            {f.id === GALLERY_SHOWREEL_ID ? '场景合辑 · SHOWREEL' : f.title}
                          </span>
                          <span className="flex items-center gap-1.5 mt-0.5">
                            <span
                              className="w-1.5 h-1.5 rounded-full shrink-0"
                              style={{ background: f.accent, boxShadow: `0 0 5px ${f.accent}` }}
                            />
                            <span className="text-[10px] text-ink-faint font-mono-num">
                              {f.duration}
                            </span>
                            <span className="text-[10px] text-ink-faint truncate">
                              {f.assetId ? ASSET_NAME[f.assetId] ?? '' : '片头 + 5 场景 + 片尾'}
                            </span>
                          </span>
                        </span>
                        {isCurrentExhibit && (
                          <span className="text-[9px] text-gold-2/90 tracking-wider shrink-0">当前展品</span>
                        )}
                      </button>
                    )
                  })}
                </div>
              </div>
            </div>

            {/* 底部：片目进度条 + 管线说明 */}
            <div className="mt-3 pt-2.5 border-t border-accent/12 flex items-center gap-3">
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => go(-1)}
                  aria-label="上一部短片"
                  className="holo-btn rounded px-2.5 py-1 text-[11px] tracking-wider"
                >
                  ‹ 上一部
                </button>
                <button
                  type="button"
                  onClick={() => go(1)}
                  aria-label="下一部短片"
                  className="holo-btn rounded px-2.5 py-1 text-[11px] tracking-wider"
                >
                  下一部 ›
                </button>
              </div>
              <div className="flex items-center gap-1.5 flex-1">
                {GALLERY_FILMS.map((f) => (
                  <span
                    key={f.id}
                    className="h-[3px] flex-1 rounded-full transition-colors duration-300"
                    style={{
                      background: f.id === film.id ? film.accent : 'rgba(120,150,175,0.22)',
                    }}
                  />
                ))}
              </div>
              <div className="text-[11px] text-ink-faint tracking-wide leading-relaxed text-right hidden md:block">
                Blender 5.3 无头 Cycles（真体积尾焰 / 4D 湍流 + 地球自转 / 云层漂移 / 景深）
                → Pillow + FFmpeg 剪辑 → NumPy 程序化配乐与音效
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}