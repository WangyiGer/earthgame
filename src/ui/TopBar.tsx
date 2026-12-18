import { lazy, Suspense, useState } from 'react'
import { motion } from 'framer-motion'
import { useShallow } from 'zustand/react/shallow'
import { useGame } from '../store/useStore'
import { CHAPTERS, RESOURCE_META } from '../game/constants'
import { isDaytime } from '../game/engine'
import type { ResourceKey } from '../game/types'
import { INFINITE_RESOURCES_ENABLED } from '../lib/infiniteResources'
import { HUD_TOOLS_ENABLED } from '../lib/devTools'
import { Icon, type IconName } from './icons'
import { Button, Panel, ProgressBar, Tag, cx } from './primitives'
import AnimatedNumber from './fx/AnimatedNumber'

// A4 关于页：面板 + 24KB 署名台账都只在首次点「关于」时才按需加载，
// 不进首屏 chunk（lazy 组件本身与组件内的 ?raw 动态 import 均异步）。
const CreditsPanel = lazy(() => import('./CreditsPanel'))

const RES_ORDER: ResourceKey[] = ['power', 'he3', 'water', 'alloy', 'components', 'crew', 'credits']

/**
 * 顶栏 HUD（重构阶段 3 重做）
 * · 订阅改为 useShallow 细选，不再整 store 订阅（tick 定期触发整树渲染）
 * · 视觉走设计系统 2.0：Panel / Button / ProgressBar / Icon 原语 + 语义色 token
 * · 保留既有锚点：data-res-anchor / data-walk-hide，以及按钮中文名（e2e 依赖）
 */
export default function TopBar() {
  const { resources, capacities, day, phases, planet, chapter, thrust, escort, setPlanet, setView } =
    useGame(
      useShallow((s) => ({
        resources: s.resources,
        capacities: s.capacities,
        day: s.day,
        phases: s.phases,
        planet: s.planet,
        chapter: s.chapter,
        thrust: s.thrust,
        escort: s.escort,
        setPlanet: s.setPlanet,
        setView: s.setView,
      })),
    )
  const globalIgnition = useGame((s) => s.milestones.globalIgnition)
  const phase = phases[planet]
  const ch = CHAPTERS.find((c) => c.id === chapter)!
  const dayTime = isDaytime(planet, phase)
  const [creditsOpen, setCreditsOpen] = useState(false)

  const planetBtn = (target: 'luna' | 'earth', label: string, icon: IconName) => (
    <Button
      size="sm"
      variant={planet === target ? 'primary' : 'ghost'}
      active={planet === target}
      onClick={() => setPlanet(target)}
      aria-pressed={planet === target}
      className="px-3"
    >
      <Icon name={icon} className="h-3.5 w-3.5" />
      {label}
    </Button>
  )

  return (
    <>
      <motion.div
        initial={{ y: -40, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.4 }}
        data-walk-hide
        className="absolute top-0 left-0 right-0 z-20 flex items-stretch gap-2.5 px-4 pt-3 max-lg:gap-2 max-lg:px-2 max-lg:pt-2"
      >
        {/* 标题块：中文主标 + 章节 / 时间读数 */}
        <Panel cut corner className="min-w-[228px] px-4 py-2 max-xl:min-w-[200px] max-lg:hidden">
          <div className="flex items-baseline justify-between gap-3">
            <div className="text-[15px] font-bold tracking-[0.18em] text-ink">移山计划 · 地月方舟</div>
            <span className="text-xs tracking-[0.08em] text-ink-faint">UEG</span>
          </div>
          <div className="mt-1 flex items-center gap-1.5 text-xs text-ink-muted">
            <span>
              CH.{chapter} <span className="font-mono-num text-ink-2">{ch.en}</span>
            </span>
            <span className="text-line-strong">|</span>
            <span>
              T+<span className="font-mono-num text-ink-2">{day}</span>d
            </span>
            {INFINITE_RESOURCES_ENABLED && (
              <Tag tone="gold" className="ml-1">
                ∞ 无限资源
              </Tag>
            )}
          </div>
        </Panel>

        {/* 星球切换 + 昼夜相位 */}
        <Panel cut className="flex flex-col justify-center gap-1.5 px-2.5 py-2">
          <div className="flex items-center gap-1.5">
            {planetBtn('luna', '月球', 'moon')}
            {planetBtn('earth', '地球', 'earth')}
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setPlanet('earth')
                setView('port')
              }}
              title="进入地球港区 · 海边发射场（查看 1:1 港区建筑与发射演示）"
              className="px-2.5"
            >
              <Icon name="anchor" className="h-3.5 w-3.5" />
              港区
            </Button>
            {HUD_TOOLS_ENABLED && (
              <>
                <Button
                  size="sm"
                  variant="gold"
                  onClick={() => setView('showroom')}
                  title="进入 3D 模型展示间（工具入口）"
                  className="px-2.5"
                >
                  <Icon name="cube" className="h-3.5 w-3.5" />
                  模型
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setView('nasa')}
                  title="查看 NASA 官方真实航天模型（工具入口）"
                  className="px-2.5"
                >
                  <Icon name="sparkle" className="h-3.5 w-3.5" />
                  NASA
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setView('gallery')}
                  title="进入 Blender 手工建模展示馆（5 件硬表面展品）"
                  className="px-2.5"
                >
                  <Icon name="build" className="h-3.5 w-3.5" />
                  建模
                </Button>
              </>
            )}
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setCreditsOpen(true)}
              title="关于本作 / 第三方 3D 模型署名（CC-BY 3.0）"
              aria-label="打开关于与素材署名"
              className="px-2 text-gold opacity-80 hover:opacity-100"
            >
              <Icon name="info" className="h-3.5 w-3.5" />
            </Button>
          </div>
          <div className="flex items-center justify-center gap-1.5 text-xs tracking-[0.08em] text-ink-dim">
            <Icon name={dayTime ? 'sun' : 'moon'} className="h-3.5 w-3.5 text-accent-2" />
            <span>
              {planet === 'luna' ? (dayTime ? '月昼' : '月夜') : dayTime ? '昼半球' : '夜半球'}
            </span>
            <span className="text-line-strong">·</span>
            <span className="font-mono-num text-ink-2">{(phase * 100).toFixed(0)}%</span>
          </div>
        </Panel>

        {/* 资源条：窄屏横向滚动 */}
        <Panel
          cut
          className="flex min-w-0 flex-1 items-center justify-around px-4 py-2 max-lg:justify-start max-lg:gap-4 max-lg:overflow-x-auto max-lg:px-3"
        >
          {RES_ORDER.map((k) => {
            const meta = RESOURCE_META[k]
            const cap = capacities[k]
            const showCap =
              !INFINITE_RESOURCES_ENABLED && (k === 'he3' || k === 'water' || k === 'alloy' || k === 'components')
            const ratio = showCap && cap > 0 ? Math.min(1, resources[k] / cap) : 0
            const nearFull = ratio >= 0.95
            // 低库存提示：让玩家在资源见底前就能从顶栏读到危险信号
            const low = k === 'power' ? resources[k] <= 6 : resources[k] < 10
            return (
              <div key={k} data-res-anchor={k} className="flex shrink-0 flex-col items-center px-1">
                <div className="flex items-baseline gap-1.5 leading-none">
                  <span className="text-xs text-ink-muted">{meta.name}</span>
                </div>
                <div
                  className={cx(
                    'num-glow mt-1 font-mono-num text-[17px] font-bold leading-none',
                    low && 'text-amber',
                  )}
                  style={low ? undefined : { color: meta.color }}
                  title={`${meta.name} ${Math.floor(resources[k])}`}
                >
                  <AnimatedNumber
                    value={resources[k]}
                    format={(n) =>
                      INFINITE_RESOURCES_ENABLED ? '∞' : k === 'power' ? n.toFixed(0) : Math.floor(n).toString()
                    }
                  />
                </div>
                {showCap && cap > 0 ? (
                  <ProgressBar
                    value={ratio}
                    tone={nearFull ? 'warn' : 'accent'}
                    pulse={nearFull}
                    label={`${meta.name} 仓储`}
                    trackClassName="mt-1.5 h-[3px] w-[52px] bg-line"
                  />
                ) : (
                  <div className="mt-1.5 h-[3px]" />
                )}
              </div>
            )
          })}
        </Panel>

        {/* 推力与护航只在当前有相关决策时出现，避免月面开局堆叠远期指标 */}
        {(planet === 'earth' || chapter >= 5) && (
          <Panel tone="gold" cut className="min-w-[186px] px-4 py-2 max-xl:min-w-[160px] max-md:hidden">
            <div className="text-xs tracking-[0.12em] text-gold">总推力</div>
            <div className="num-glow-strong font-mono-num text-xl font-bold text-gold-2">
              <AnimatedNumber value={thrust} format={(n) => `${n.toFixed(1)}%`} bumpThreshold={1} />
            </div>
            <div className="mt-1 overflow-hidden rounded-full bg-black/40">
              <motion.div
                key={globalIgnition ? 'thrust-sprint' : 'thrust-idle'}
                className="h-1.5 bg-gradient-to-r from-accent to-gold"
                initial={globalIgnition ? { width: '0%' } : false}
                animate={{ width: `${Math.min(100, thrust)}%` }}
                transition={{ duration: globalIgnition ? 1.2 : 0.35, ease: 'easeOut' }}
              />
            </div>
            <div className="mt-1 text-xs text-gold/80">
              护航指数 <span className="font-mono-num">{escort.toFixed(1)}%</span>
            </div>
          </Panel>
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