import { lazy, Suspense, useState } from 'react'
import { motion } from 'framer-motion'
import { useGame } from '../store/useStore'
import { CHAPTERS, RESOURCE_META } from '../game/constants'
import { isDaytime } from '../game/engine'
import type { ResourceKey } from '../game/types'
import { INFINITE_RESOURCES_ENABLED } from '../lib/infiniteResources'
import { HUD_TOOLS_ENABLED } from '../lib/devTools'
import AnimatedNumber from './fx/AnimatedNumber'

// A4 关于页：面板 + 24KB 署名台账都只在首次点「ⓘ 关于」时才按需加载，
// 不进首屏 chunk（lazy 组件本身与组件内的 ?raw 动态 import 均异步）。
const CreditsPanel = lazy(() => import('./CreditsPanel'))

const RES_ORDER: ResourceKey[] = ['power', 'he3', 'water', 'alloy', 'components', 'crew', 'credits']

export default function TopBar() {
  const { resources, capacities, day, phases, planet, chapter, thrust, escort, setPlanet, setView } = useGame()
  const globalIgnition = useGame((s) => s.milestones.globalIgnition)
  const phase = phases[planet]
  const ch = CHAPTERS.find((c) => c.id === chapter)!
  const dayTime = isDaytime(planet, phase)
  // A4 关于页开关：局部状态，不进全局 store；面板作为兄弟节点挂在 TopBar 之外层，
  // 避免受 TopBar 自身 data-walk-hide / transform 影响。
  const [creditsOpen, setCreditsOpen] = useState(false)

  return (
    <>
    <motion.div
      initial={{ y: -40, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ duration: 0.5 }}
      data-walk-hide
      className="absolute top-0 left-0 right-0 z-20 flex items-stretch gap-3 px-4 pt-3 max-lg:gap-2 max-lg:px-2 max-lg:pt-2"
    >
      {/* 标题块（电影级：切角面板 + 警示条纹缘 + 开机扫描） */}
      <div className="holo-panel holo-corner holo-cut scanlines holo-boot px-4 py-2 min-w-[230px] max-xl:min-w-[200px] max-lg:hidden">
        <div className="holo-title-block">
          <div className="holo-title">UEG · CONSTRUCTION COMMAND</div>
          <div className="text-[15px] font-bold tracking-[0.25em] text-white mt-0.5 pb-1">移山计划 · 地月方舟</div>
        </div>
        <div className="text-[10px] text-[#7fb4cc] tracking-widest mt-1">
          CH.{chapter} <span className="num-glow">{ch.en}</span> · T+<span className="num-glow">{day}</span>d
          {INFINITE_RESOURCES_ENABLED && (
            <span className="text-[#ffd9a0]"> · ∞ 无限资源 · 测试</span>
          )}
        </div>
      </div>

      {/* 星球切换 */}
      <div className="holo-panel holo-cut px-2 py-2 flex flex-col justify-center gap-1">
        <div className="flex gap-1">
          <button
            onClick={() => setPlanet('luna')}
            className={`holo-btn rounded px-4 py-1.5 text-xs tracking-[0.3em] ${planet === 'luna' ? 'active' : ''}`}
          >
            ☾ 月球
          </button>
          <button
            onClick={() => setPlanet('earth')}
            className={`holo-btn rounded px-4 py-1.5 text-xs tracking-[0.3em] ${planet === 'earth' ? 'active' : ''}`}
          >
            ⊕ 地球
          </button>
          <button
            onClick={() => {
              setPlanet('earth')
              setView('port')
            }}
            className="holo-btn rounded px-3 py-1.5 text-xs tracking-[0.2em]"
            title="进入地球港区 · 海边发射场（查看 1:1 港区建筑与发射演示）"
          >
            ⚓ 港区
          </button>
          {HUD_TOOLS_ENABLED && (
            <>
              <button
                onClick={() => setView('showroom')}
                className="holo-btn holo-btn-gold rounded px-3 py-1.5 text-xs tracking-[0.2em]"
                title="进入 3D 模型展示间（工具入口）"
              >
                ◈ 模型
              </button>
              <button
                onClick={() => setView('nasa')}
                className="holo-btn rounded px-3 py-1.5 text-xs tracking-[0.2em]"
                title="查看 NASA 官方真实航天模型（工具入口）"
              >
                ✦ NASA
              </button>
            </>
          )}
          <button
            onClick={() => setCreditsOpen(true)}
            className="holo-btn holo-btn-gold rounded px-2 py-1.5 text-[10px] opacity-70 hover:opacity-100"
            title="关于本作 / 第三方 3D 模型署名（CC-BY 3.0）"
            aria-label="打开关于与素材署名"
          >
            ⓘ
          </button>
        </div>
        <div className="text-center text-[10px] tracking-[0.25em] text-[#9fd9ef]">
          {planet === 'luna' ? (dayTime ? '☀ 月昼' : '🌙 月夜') : dayTime ? '☀ 昼半球' : '🌙 夜半球'} · 相位{' '}
          <span className="font-mono-num num-glow">{(phase * 100).toFixed(0)}%</span>
        </div>
      </div>

      {/* 资源条：窄屏可横向滚动 */}
      <div className="holo-panel holo-cut scanlines flex-1 min-w-0 px-4 py-2 flex items-center justify-around max-lg:justify-start max-lg:gap-5 max-lg:overflow-x-auto max-lg:px-3">
        {RES_ORDER.map((k) => {
          const meta = RESOURCE_META[k]
          // 有软容量的四种资源画 mini 条（power 储能/crew 工位/credits 无上限不画）
          const cap = capacities[k]
          const showCap = !INFINITE_RESOURCES_ENABLED &&
            (k === 'he3' || k === 'water' || k === 'alloy' || k === 'components')
          const ratio = showCap && cap > 0 ? Math.min(1, resources[k] / cap) : 0
          const nearFull = ratio >= 0.95
          // 低库存提示：让玩家在资源见底前就能从顶栏读到危险信号
          const low = k === 'power' ? resources[k] <= 6 : resources[k] < 10
          return (
            <div key={k} data-res-anchor={k} className="flex flex-col items-center px-1 shrink-0">
              {/* 第一行：单位简称 + 中文名并排，省掉原来重复的一行 */}
              <div className="flex items-baseline gap-1 leading-none">
                <span className="text-[11px] tracking-[0.08em]" style={{ color: meta.color }}>
                  {meta.short}
                </span>
                <span className="text-[9px] text-[#6f97ab]">{meta.name}</span>
              </div>
              {/* 数字跳动：补间滚动 + 大变化弹跳（fx/AnimatedNumber） */}
              <div
                className="mt-1 font-mono-num num-glow text-[17px] font-bold leading-none"
                style={{ color: low ? '#ffb066' : meta.color }}
              >
                <AnimatedNumber
                  value={resources[k]}
                  format={(n) =>
                    INFINITE_RESOURCES_ENABLED
                      ? '∞'
                      : k === 'power'
                        ? n.toFixed(0)
                        : Math.floor(n).toString()
                  }
                />
              </div>
              {/* 容量条固定占位：没有容量的资源也留 3px，数值基线与其它列对齐 */}
              {showCap && cap > 0 ? (
                <div
                  title={`${Math.floor(resources[k])} / ${cap}`}
                  className="w-[52px] h-[3px] rounded bg-[#16222c] mt-1.5 overflow-hidden"
                >
                  {/* 进度条用 scaleX 过渡（transform，不动 layout） */}
                  <div
                    className={`h-full rounded origin-left transition-transform duration-300 ease-out ${nearFull ? 'animate-pulse' : ''}`}
                    style={{
                      width: '100%',
                      transform: `scaleX(${ratio})`,
                      background: nearFull ? '#ffb066' : meta.color,
                      opacity: nearFull ? 1 : 0.75,
                    }}
                  />
                </div>
              ) : (
                <div className="mt-1.5 h-[3px]" />
              )}
            </div>
          )
        })}
      </div>

      {/* 推力与护航只在当前有相关决策时出现，避免月面开局堆叠远期指标。 */}
      {(planet === 'earth' || chapter >= 5) && (
      <div className="holo-panel holo-panel-gold holo-cut px-4 py-2 min-w-[190px] max-xl:min-w-[160px] max-md:hidden">
        <div className="text-[10px] tracking-[0.2em] text-[#ffd9a0]">总推力 THRUST</div>
        <div className="font-mono-num num-glow-strong text-xl font-bold text-[#ffe7c4]">
          <AnimatedNumber value={thrust} format={(n) => `${n.toFixed(1)}%`} bumpThreshold={1} />
        </div>
        <div className="h-1 bg-black/40 rounded mt-1 overflow-hidden">
          {/* 万机点火演出：推力条 0→当前值 1.2s 冲刺（key 重挂载触发一次性动画） */}
          <motion.div
            key={globalIgnition ? 'thrust-sprint' : 'thrust-idle'}
            className="h-full bg-gradient-to-r from-[#35e0ff] to-[#ffd9a0]"
            initial={globalIgnition ? { width: '0%' } : false}
            animate={{ width: `${Math.min(100, thrust)}%` }}
            transition={{ duration: globalIgnition ? 1.2 : 0.35, ease: 'easeOut' }}
          />
        </div>
        <div className="text-[10px] text-[#b89a72] mt-1">护航指数 <span className="num-glow">{escort.toFixed(1)}%</span></div>
      </div>
      )}
    </motion.div>
    {creditsOpen && (
      <Suspense fallback={null}>
        <CreditsPanel open={creditsOpen} onClose={() => setCreditsOpen(false)} />
      </Suspense>
    )}
    </>
  )
}
