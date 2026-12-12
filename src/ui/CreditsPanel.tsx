import { useCallback, useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'

// 作者名单唯一真相源 = 根 CREDITS.md §8；§9 决定「本作实际用了哪三件」。
// 体积约束：整份台账约 24KB，只在用户点「ⓘ 关于」、面板已挂载后才按需动态 import，
// 绝不顶层静态导入，避免发布台账进入首屏 chunk。解析逻辑仍从同一份原文读取，
// 不内联复制作者 / 许可 / 页面，不产生第二真相源。
type ModelCredit = { model: string; author: string; license: string; page: string }
type CreditsData = { credits: ModelCredit[]; licenseFullUrl: string }

/** 跨挂载缓存：同一会话内重复打开只解析一次（模块本身由 lazy chunk 按需加载） */
let parsedCache: CreditsData | null = null

/** §8 表：| 模型名 | 作者 | 许可 | 页面 | 对应缺口 | */
function readSection8(md: string): ModelCredit[] {
  const section = md.split(/^## 8\./m)[1]?.split(/^## 9\./m)[0] ?? ''
  const rows: ModelCredit[] = []
  for (const line of section.split('\n')) {
    const cols = line.split('|').map((s) => s.trim())
    if (cols.length < 6) continue
    const [, model, author, license, page] = cols
    if (license !== 'CC-BY 3.0' || !page.startsWith('https://poly.pizza/m/')) continue
    if (!model || !author) continue
    rows.push({ model, author, license, page })
  }
  return rows
}

/** §9 接入态表：| 模型名（§8 索引） | `assetId` | ... | */
function readSection9Models(md: string): string[] {
  const section = md.split(/^## 9\./m)[1] ?? ''
  const models: string[] = []
  for (const line of section.split('\n')) {
    const cols = line.split('|').map((s) => s.trim())
    if (cols.length < 4) continue
    const [, model, assetId] = cols
    if (!/^`(g9-|g10-)[^`]+`$/.test(assetId)) continue
    models.push(model.replace(/（.*$/, '').trim())
  }
  return models
}

function parseCredits(md: string): CreditsData {
  const byModel = new Map(readSection8(md).map((c) => [c.model, c]))
  // 三件 G9/G10 外部模型的游戏内署名；顺序沿用 CREDITS.md §9 接入态登记顺序
  const credits = readSection9Models(md)
    .map((m) => byModel.get(m))
    .filter((c): c is ModelCredit => !!c)
  // 许可全文链接同样从 CREDITS.md §9 取，不另造口径
  const licenseFullUrl =
    md.match(/许可全文\s+(https:\/\/creativecommons\.org\/licenses\/by\/3\.0\/)/)?.[1] ??
    'https://creativecommons.org/licenses/by/3.0/'
  return { credits, licenseFullUrl }
}

const LINK_CLASS =
  'text-[#ffd9a0] underline decoration-[#ffd9a0]/40 underline-offset-2 hover:text-[#ffe7c4] hover:decoration-[#ffd9a0]'

type CreditsPanelProps = { open: boolean; onClose: () => void }

/**
 * A4 · 关于 / 素材署名面板（DOM UI 层；所有 <a> 只在这里，绝不进 R3F Canvas）
 * ----------------------------------------------------------------
 * 由 TopBar 以 lazy + Suspense 按需挂载，且仅 creditsOpen===true 时渲染；
 * 台账在此组件挂载后才 `await import('../../CREDITS.md?raw')`，state 缓存结果。
 * 三态视觉一致性：默认 = 不渲染；打开 = 遮罩淡入 + 面板上浮（沿用 holo-panel）；
 * 关闭 = 先走同参数反向退出动画，再回调 onClose 卸载，回到与默认态一致的 HUD。
 * 开关只存在 TopBar 的局部 useState，不新增 store 字段；data-walk-hide 使
 * WALK / FPS 下与既有 HUD 一同隐藏，不会误触、不阻挡游戏主流程。
 */
export default function CreditsPanel({ open, onClose }: CreditsPanelProps) {
  const [data, setData] = useState<CreditsData | null>(parsedCache)
  const [leaving, setLeaving] = useState(false)
  const closeTimer = useRef<number | null>(null)

  // 只在面板已打开且尚无数据时触发按需加载；组件卸载即取消，避免竞态写入
  useEffect(() => {
    if (!open || data) return
    let cancelled = false
    void import('../../CREDITS.md?raw').then((m) => {
      const parsed = parseCredits(m.default)
      parsedCache = parsed
      if (!cancelled) setData(parsed)
    })
    return () => { cancelled = true }
  }, [open, data])

  /** 关闭统一入口：先播退出动画，再让父级卸载 lazy 组件 */
  const requestClose = useCallback(() => {
    if (leaving) return
    setLeaving(true)
    closeTimer.current = window.setTimeout(() => onClose(), 180)
  }, [leaving, onClose])

  useEffect(() => () => {
    if (closeTimer.current !== null) window.clearTimeout(closeTimer.current)
  }, [])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      // 捕获阶段截住：避免 App.tsx 的 window ESC 监听同时取消建造 / 选中
      e.stopPropagation()
      requestClose()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [open, requestClose])

  return (
    <AnimatePresence>
      {open && !leaving && (
        <motion.div
          key="credits-overlay"
          data-walk-hide
          data-testid="credits-panel"
          role="dialog"
          aria-modal="true"
          aria-label="关于与素材署名"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="absolute inset-0 z-[85] flex items-center justify-center p-4"
        >
          <div
            className="absolute inset-0 bg-[#02060c]/75 backdrop-blur-[3px]"
            onClick={requestClose}
          />
          <motion.div
            initial={{ y: 14, scale: 0.98 }}
            animate={{ y: 0, scale: 1 }}
            exit={{ y: 8, scale: 0.99 }}
            transition={{ duration: 0.22 }}
            className="relative w-[min(94vw,640px)] max-h-[82vh] overflow-y-auto holo-panel holo-panel-gold holo-corner holo-cut scanlines p-6 pointer-events-auto"
          >
            {/* 标题栏 */}
            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="holo-title">MISSION CONTROL · ABOUT / CREDITS</div>
                <div className="mt-2 text-[20px] font-bold tracking-[0.18em] text-[#ffe7c4]">
                  关于 · 素材署名
                </div>
                <div className="mt-1 text-[10px] tracking-[0.16em] text-[#7f9fb2]">
                  THIRD-PARTY 3D ASSETS · CC-BY 3.0
                </div>
              </div>
              <button
                type="button"
                onClick={requestClose}
                aria-label="关闭关于与素材署名"
                className="holo-btn holo-cut shrink-0 px-3 py-1.5 text-[11px] tracking-[0.2em]"
              >
                关闭 ✕
              </button>
            </div>

            {/* 说明 */}
            <p className="mt-5 text-[12px] leading-6 text-[#9fb8cc]">
              本作使用了第三方 3D 模型资产，按其原始许可使用并保留署名，不冒充原创。
              以下三件来自 Poly Pizza，以 <span className="text-[#ffd9a0]">CC-BY 3.0</span> 授权
              引入月面基地的 G9 工业维修机甲与 G10 救援飞行器；运行时仅做统一缩放与去饱和处理，
              未修改模型文件本身。
            </p>

            {data === null ? (
              <div className="mt-5 border-t border-[#ffd9a0]/15 pt-4 text-[11px] tracking-[0.2em] text-[#7f9fb2]">
                署名台账载入中…（读取随项目分发的 CREDITS.md）
              </div>
            ) : (
              <>
                {/* 三条署名：作者 / 模型名 / 许可 / 原页面，均解析自根 CREDITS.md */}
                <div className="mt-4 border-t border-[#ffd9a0]/15 pt-3">
                  <div className="text-[9px] tracking-[0.3em] text-[#ffd9a0]/80 mb-2">
                    MODEL ATTRIBUTION · 3 ITEMS
                  </div>
                  <div className="space-y-2">
                    {data.credits.map((c) => (
                      <div
                        key={c.model}
                        className="border border-[#35e0ff]/12 bg-[#0a121e]/60 px-3 py-2.5 rounded-sm"
                      >
                        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                          <span className="text-[13px] font-semibold tracking-[0.06em] text-[#ffe7c4]">
                            {c.model}
                          </span>
                          <span className="text-[10px] tracking-[0.18em] text-[#7fd8ef]">
                            {c.license}
                          </span>
                        </div>
                        <div className="mt-1 flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
                          <span className="text-[11px] text-[#9fb8cc]">作者 · {c.author}</span>
                          <a
                            href={c.page}
                            target="_blank"
                            rel="noopener noreferrer"
                            className={`${LINK_CLASS} text-[11px]`}
                          >
                            poly.pizza 原页面 ↗
                          </a>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* 许可全文 + 完整台账指引 */}
                <div className="mt-4 border-t border-[#ffd9a0]/15 pt-3 text-[11px] leading-6 text-[#9fb8cc]">
                  <div>
                    许可全文：
                    <a
                      href={data.licenseFullUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={LINK_CLASS}
                    >
                      {data.licenseFullUrl} ↗
                    </a>
                  </div>
                  <div className="text-[10px] text-[#6f97ab]">
                    完整署名台账见随 <code className="text-[#ffd9a0]">models/</code> 分发的{' '}
                    <code className="text-[#ffd9a0]">CREDITS.md</code>（
                    <code>public/models/my-scifi/CREDITS.md</code>），作者名单唯一真相源为项目根{' '}
                    <code>CREDITS.md §8</code>。
                  </div>
                </div>
              </>
            )}

            <div className="mt-4 text-[9px] tracking-[0.12em] text-[#6f97ab]/70 text-center">
              点击遮罩 / 关闭按钮 / ESC 均可关闭 · 不影响游戏运行
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
