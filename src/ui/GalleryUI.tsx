import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { useGame } from '../store/useStore'
import { GALLERY_ASSETS, GALLERY_TOTAL_TRIS } from '../three/gallery-assets'
import GalleryFilmPlayer from './GalleryFilmPlayer'
import { GALLERY_SHOWREEL_ID, isGalleryFilmId } from './galleryFilms'

/** 读取 ?film= 深链参数（?view=gallery&film=showreel 或 &film=<展品id> 直接打开放映厅） */
function readFilmParam(): string | null {
  if (typeof window === 'undefined') return null
  return new URLSearchParams(window.location.search).get('film')
}

interface GalleryUIProps {
  assetId: string
  onChange: (id: string) => void
}

/**
 * 建模展示馆 UI：右侧展品目录 + 底部工艺说明 + 上/下一个（支持 ← → 方向键）
 * 风格与 NASA 展示间（NasaShowroomUI）同源：三段式 framer-motion 入场 + holo 面板。
 */
export default function GalleryUI({ assetId, onChange }: GalleryUIProps) {
  const setView = useGame((s) => s.setView)

  const n = GALLERY_ASSETS.length
  const idx = Math.max(
    0,
    GALLERY_ASSETS.findIndex((a) => a.id === assetId),
  )
  const asset = GALLERY_ASSETS[idx]
  const step = (dir: number) => onChange(GALLERY_ASSETS[(idx + dir + n) % n].id)
  /** 自动巡展：每 4.5 s 轮到下一件（点目录 / 点展台 / 按方向键仍可随时接管） */
  const [auto, setAuto] = useState(false)
  /** 场景短片放映厅（阶段 AA）：顶栏按钮或 ?film= 深链打开；默认播合辑 showreel */
  const [playerOpen, setPlayerOpen] = useState(() => !!readFilmParam())
  const [filmId, setFilmId] = useState(() => {
    const p = readFilmParam()
    return isGalleryFilmId(p) ? p : GALLERY_SHOWREEL_ID
  })

  useEffect(() => {
    if (!auto || playerOpen) return
    const timer = window.setTimeout(() => {
      onChange(GALLERY_ASSETS[(idx + 1) % n].id)
    }, 4500)
    return () => window.clearTimeout(timer)
  }, [auto, idx, n, onChange, playerOpen])

  // 键盘：← → 切换展品，1–5 直达指定展品（本组件仅在 gallery 视图挂载，不会干扰其它视图）
  // 放映厅打开时让出键盘焦点（只保留放映厅自己的 ESC 关闭）
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (playerOpen) return
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault()
        const dir = e.key === 'ArrowRight' ? 1 : -1
        onChange(GALLERY_ASSETS[(idx + dir + n) % n].id)
        return
      }
      if (e.key >= '1' && e.key <= '9') {
        const i = Number(e.key) - 1
        if (i < n) {
          e.preventDefault()
          onChange(GALLERY_ASSETS[i].id)
        }
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [idx, n, onChange, playerOpen])

  return (
    <>
      {/* 顶栏：标题 + 返回 / 切换其它展示空间 */}
      <motion.div
        initial={{ y: -40, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.5 }}
        className="absolute top-0 left-0 right-0 z-20 flex items-center justify-between px-4 pt-3"
      >
        <div className="holo-panel holo-corner scanlines px-4 py-2">
          <div className="holo-title">BLENDER ATELIER · 建模展示馆</div>
          <div className="text-[13px] font-bold tracking-[0.2em] text-white mt-0.5">
            手工硬表面建模 · Blender 5.3 无头管线
          </div>
          <div className="text-xs text-ink-muted tracking-widest mt-0.5">
            CLICK EXHIBIT / KEYS 1–5 · DRAG TO ORBIT · SCROLL TO ZOOM
          </div>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => setPlayerOpen(true)}
            title="放映厅：场景合辑 + 5 条单场景短片（含配乐 / 音效）"
            data-testid="gallery-open-player"
            className="holo-btn holo-btn-gold rounded px-4 py-2 text-xs tracking-[0.2em]"
          >
            ▶ 场景短片
          </button>
          <button
            onClick={() => setAuto((v) => !v)}
            title="每 4.5 秒自动轮到下一件展品"
            className={`holo-btn rounded px-4 py-2 text-xs tracking-[0.2em] ${auto ? 'active text-gold-2' : ''}`}
          >
            {auto ? '⏸ 停止巡展' : '▶ 自动巡展'}
          </button>
          <button
            onClick={() => setView('showroom')}
            className="holo-btn rounded px-4 py-2 text-xs tracking-[0.2em]"
          >
            ◈ 建筑展示间
          </button>
          <button
            onClick={() => setView('nasa')}
            className="holo-btn rounded px-4 py-2 text-xs tracking-[0.2em]"
          >
            ✦ NASA 资产
          </button>
          <button
            onClick={() => setView('game')}
            className="holo-btn holo-btn-gold rounded px-4 py-2 text-xs tracking-[0.3em]"
          >
            ← 返回游戏
          </button>
        </div>
      </motion.div>

      {/* 右侧：展品目录 */}
      <motion.div
        initial={{ x: 60, opacity: 0 }}
        animate={{ x: 0, opacity: 1 }}
        transition={{ duration: 0.5, delay: 0.1 }}
        className="absolute right-4 top-[84px] bottom-28 z-20 w-[252px] holo-panel holo-corner scanlines flex flex-col"
      >
        <div className="px-3 pt-2.5 pb-2 border-b border-accent/13">
          <div className="holo-title">展品目录 · EXHIBITS</div>
          <div className="text-xs text-ink-faint tracking-wider mt-0.5">
            scripts/blender · {n} 件 · {GALLERY_TOTAL_TRIS.toLocaleString()} tris
          </div>
        </div>
        <div className="flex-1 overflow-y-auto px-2 py-2 space-y-1.5">
          {GALLERY_ASSETS.map((a, i) => (
            <button
              key={a.id}
              onClick={() => onChange(a.id)}
              title={`按 ${i + 1} 直达 · 点击展台也可选中`}
              className={`holo-btn w-full text-left rounded px-2.5 py-1.5 ${a.id === asset.id ? 'active' : ''}`}
            >
              <div className="flex items-center justify-between">
                <span className="text-[12px] font-bold">
                  <span className="mr-1.5 font-mono-num opacity-50">
                    {String(i + 1).padStart(2, '0')}
                  </span>
                  {a.name}
                </span>
                <span
                  className="w-2 h-2 rounded-full"
                  style={{ background: a.color, boxShadow: `0 0 6px ${a.color}` }}
                />
              </div>
              <div className="flex items-center justify-between mt-0.5">
                <span className="text-xs text-ink-faint tracking-wider">{a.enName}</span>
                <span className="text-xs text-ink-faint font-mono-num opacity-70">
                  {a.tris.toLocaleString()}
                </span>
              </div>
            </button>
          ))}
        </div>
        <div className="px-3 py-2 border-t border-accent/10 text-xs text-ink-faint leading-relaxed">
          建模 gallery_model.py → 倒角/PBR → 贴图 texture_gallery_assets.py → qa_check → GLB
        </div>
      </motion.div>

      {/* 底部：展品说明 + 上/下一个 */}
      <motion.div
        initial={{ y: 50, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.5, delay: 0.2 }}
        className="absolute bottom-0 left-0 right-0 z-20 px-4 pb-4 flex justify-center"
      >
        <div className="holo-panel holo-panel-gold px-5 py-3 min-w-[520px] max-w-[720px]">
          <div className="flex items-center justify-between gap-4">
            <button onClick={() => step(-1)} className="holo-btn holo-btn-gold rounded px-4 py-2 text-sm">
              ‹ 上一个
            </button>
            <div className="text-center flex-1">
              <div className="text-[14px] font-bold tracking-[0.18em] text-white">{asset.name}</div>
              <div className="text-xs tracking-[0.24em] mt-0.5" style={{ color: asset.color }}>
                {asset.enName}
              </div>
              <div className="text-xs text-ink-dim mt-1 leading-relaxed">{asset.desc}</div>
              <div className="text-xs text-gold-2/70 mt-1 leading-relaxed">
                <span className="text-gold">用途 · </span>
                {asset.usage}
              </div>
              <div className="text-xs text-ink-muted mt-0.5 leading-relaxed">
                <span className="text-gold-2/80">工艺 · </span>
                {asset.craft}
              </div>
              {asset.site && (
                <div className="text-xs text-ink-muted mt-0.5 leading-relaxed">
                  <span className="text-gold-2/80">实景 · </span>
                  {asset.site}
                </div>
              )}
              <div className="text-xs text-ink-faint mt-0.5 font-mono-num tracking-wide">
                {asset.tris.toLocaleString()} tris · {asset.verts.toLocaleString()} verts ·{' '}
                {asset.materials} 材质 · {asset.maps} 贴图 · GLB {asset.kb} KB · QA 通过
              </div>
            </div>
            <button onClick={() => step(1)} className="holo-btn holo-btn-gold rounded px-4 py-2 text-sm">
              下一个 ›
            </button>
          </div>
        </div>
      </motion.div>

      {/* 场景短片放映厅（阶段 AA） */}
      <GalleryFilmPlayer
        open={playerOpen}
        filmId={filmId}
        onFilm={setFilmId}
        onClose={() => setPlayerOpen(false)}
        currentAssetId={asset.id}
      />
    </>
  )
}