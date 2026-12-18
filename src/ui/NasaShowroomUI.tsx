import { motion } from 'framer-motion'
import { useGame } from '../store/useStore'
import { PUBLIC_NASA_ASSETS } from '../three/nasa-assets'

interface NasaShowroomUIProps {
  assetId: string
  onChange: (id: string) => void
}

/** NASA 真实资产展示间的 UI：右侧目录 + 底部模型说明 + 上/下一个 */
export default function NasaShowroomUI({ assetId, onChange }: NasaShowroomUIProps) {
  const setView = useGame((s) => s.setView)

  const idx = Math.max(0, PUBLIC_NASA_ASSETS.findIndex((a) => a.id === assetId))
  const asset = PUBLIC_NASA_ASSETS[idx]
  const step = (dir: number) => {
    const n = PUBLIC_NASA_ASSETS.length
    onChange(PUBLIC_NASA_ASSETS[(idx + dir + n) % n].id)
  }

  return (
    <>
      {/* 顶栏：标题 + 返回 / 切换建筑展示间 */}
      <motion.div
        initial={{ y: -40, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.5 }}
        className="absolute top-0 left-0 right-0 z-20 flex items-center justify-between px-4 pt-3"
      >
        <div className="holo-panel holo-corner scanlines px-4 py-2">
          <div className="holo-title">NASA 3D ASSETS · 真实航天资产</div>
          <div className="text-[13px] font-bold tracking-[0.2em] text-white mt-0.5">
            公共领域 · NASA-3D-Resources
          </div>
          <div className="text-xs text-ink-muted tracking-widest mt-0.5">DRAG TO ORBIT · SCROLL TO ZOOM</div>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => setView('showroom')}
            className="holo-btn rounded px-4 py-2 text-xs tracking-[0.2em]"
          >
            ◈ 建筑展示间
          </button>
          <button
            onClick={() => setView('gallery')}
            className="holo-btn rounded px-4 py-2 text-xs tracking-[0.2em]"
          >
            ✦ 建模展示馆
          </button>
          <button
            onClick={() => setView('game')}
            className="holo-btn holo-btn-gold rounded px-4 py-2 text-xs tracking-[0.3em]"
          >
            ← 返回游戏
          </button>
        </div>
      </motion.div>

      {/* 右侧：真实资产目录 */}
      <motion.div
        initial={{ x: 60, opacity: 0 }}
        animate={{ x: 0, opacity: 1 }}
        transition={{ duration: 0.5, delay: 0.1 }}
        className="absolute right-4 top-[84px] bottom-28 z-20 w-[248px] holo-panel holo-corner scanlines flex flex-col"
      >
        <div className="px-3 pt-2.5 pb-2 border-b border-accent/13">
          <div className="holo-title">资产目录 · CATALOG</div>
          <div className="text-xs text-ink-faint tracking-wider mt-0.5">github.com/nasa/NASA-3D-Resources</div>
        </div>
        <div className="flex-1 overflow-y-auto px-2 py-2 space-y-1.5">
          {PUBLIC_NASA_ASSETS.map((a) => (
            <button
              key={a.id}
              onClick={() => onChange(a.id)}
              className={`holo-btn w-full text-left rounded px-2.5 py-1.5 ${a.id === asset.id ? 'active' : ''}`}
            >
              <div className="flex items-center justify-between">
                <span className="text-[12px] font-bold">{a.name}</span>
                <span className="w-2 h-2 rounded-full" style={{ background: a.color, boxShadow: `0 0 6px ${a.color}` }} />
              </div>
              <div className="text-xs text-ink-faint tracking-wider mt-0.5">{a.enName}</div>
            </button>
          ))}
        </div>
      </motion.div>

      {/* 底部：模型说明 + 上/下一个 */}
      <motion.div
        initial={{ y: 50, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.5, delay: 0.2 }}
        className="absolute bottom-0 left-0 right-0 z-20 px-4 pb-4 flex justify-center"
      >
        <div className="holo-panel holo-panel-gold px-5 py-3 min-w-[460px] max-w-[640px]">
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
                {asset.tris > 0 && <span className="text-ink-muted">{'  |  '}约 {asset.tris.toLocaleString()} 三角面</span>}
              </div>
            </div>
            <button onClick={() => step(1)} className="holo-btn holo-btn-gold rounded px-4 py-2 text-sm">
              下一个 ›
            </button>
          </div>
        </div>
      </motion.div>
    </>
  )
}
