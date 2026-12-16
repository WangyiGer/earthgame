/**
 * PortViewUI —— 港区视图的 DOM 层
 * =================================================================
 * 两种模式：
 *   1) 轨道观察（默认）：拖动旋转 / 滚轮缩放，底部可播 20 s 发射时序；
 *   2) 第一人称步行：点「步行进入港区」后进入 WALK，WASD 移动、E 触发发射台/升降梯。
 * 3D 在 PortScene（含 FirstPersonController area='port'）。
 */
import { useEffect, useState, useSyncExternalStore } from 'react'
import { portLaunchBus } from '../lib/portLaunchBus'
import { portConstructionBus } from '../lib/portConstructionBus'
import {
  PORT_CONSTRUCTION_SITES,
  PORT_CONSTRUCTION_TOTAL,
  canAffordPortSite,
  portSiteCostText,
} from '../game/portConstruction'
import { useGame } from '../store/useStore'

export default function PortViewUI() {
  const setView = useGame((s) => s.setView)
  const setPlanet = useGame((s) => s.setPlanet)
  const playerMode = useGame((s) => s.playerMode)
  const setPlayerMode = useGame((s) => s.setPlayerMode)
  const enterWalk = useGame((s) => s.enterWalk)
  const exitWalk = useGame((s) => s.exitWalk)
  const resources = useGame((s) => s.resources)
  const [launching, setLaunching] = useState(false)
  const construction = useSyncExternalStore(
    portConstructionBus.subscribe,
    portConstructionBus.getSnapshot,
    portConstructionBus.getSnapshot,
  )

  useEffect(() => portLaunchBus.subscribe(setLaunching), [])
  useEffect(() => {
    setLaunching(portLaunchBus.active)
    return () => portLaunchBus.stop()
  }, [])

  return (
    <>
      <div className="pointer-events-none absolute left-4 top-4 z-30 w-[300px]">
        <div className="holo-panel holo-cut px-4 py-3">
          <div className="text-[10px] tracking-[0.35em] text-[#7fb4cc]">UEG EARTH PORT</div>
          <div className="mt-0.5 text-[15px] font-bold tracking-[0.25em] text-white">地球港区 · 海边发射场</div>
          <div className="mt-2 text-[11px] leading-5 text-[#9fd9ef]">
            {playerMode ? (
              <>
                <span className="text-[#ffd9a0]">WASD</span> 移动 · <span className="text-[#ffd9a0]">Shift</span> 疾行 ·
                <span className="text-[#ffd9a0]"> 空格</span> 跳跃
                <br />
                走到发射工位按 <span className="text-[#ffd9a0]">E</span> 播发射时序；升降梯按 E 回轨道。
              </>
            ) : (
              <>
                质量驱动器轨道、十类 1:1 港区建筑与 20 秒发射时序。
                <br />
                北侧巨构基座可施工：步行进入后走近基座按 E。
                <br />
                拖动旋转视角 · 滚轮缩放。
              </>
            )}
          </div>
        </div>
      </div>

      {playerMode && (
        <div className="absolute bottom-[208px] left-4 z-30 w-[318px]">
          <div className="holo-panel holo-cut px-3.5 py-3">
            <div className="flex items-center justify-between">
              <div className="text-[10px] tracking-[0.3em] text-[#7fb4cc]">PORT CONSTRUCTION</div>
              <div className={`text-[11px] font-bold tracking-[0.18em] ${construction.allBuilt ? 'text-[#7fe8c9]' : 'text-[#ffd9a0]'}`}>
                {construction.count}/{PORT_CONSTRUCTION_TOTAL}
              </div>
            </div>
            <div className="mt-1 text-[13px] font-bold tracking-[0.18em] text-white">
              巨构基座 · 三件套施工
            </div>
            <div className="mt-2 h-[3px] w-full overflow-hidden rounded bg-[#20333d]">
              <div
                className="h-full bg-gradient-to-r from-[#ffb45e] via-[#ffd9a0] to-[#7fe8c9] transition-all duration-500"
                style={{ width: `${(construction.count / PORT_CONSTRUCTION_TOTAL) * 100}%` }}
              />
            </div>
            <div className="mt-2 space-y-1">
              {PORT_CONSTRUCTION_SITES.map((site) => {
                const done = construction.built[site.id]
                const affordable = canAffordPortSite(resources, site)
                return (
                  <div key={site.id} className="flex items-center gap-2 text-[11px]" data-testid={`port-site-row-${site.id}`}>
                    <span
                      className="inline-block h-1.5 w-1.5 rounded-full"
                      style={{ backgroundColor: done ? site.accent : '#48606c', boxShadow: done ? `0 0 6px ${site.accent}` : 'none' }}
                    />
                    <span className={done ? 'text-[#d8f6ff]' : 'text-[#8aa7b5]'}>{site.label}</span>
                    {!done && (
                      <span
                        className={`text-[9px] tracking-[0.04em] ${affordable ? 'text-[#7fb4cc]' : 'text-[#ff8a7a]'}`}
                        title={affordable ? '资源足够，走近按 E 安装并扣费' : '资源不足，无法安装'}
                      >
                        {portSiteCostText(site)}
                      </span>
                    )}
                    <span className="ml-auto text-[9px] tracking-[0.16em] text-[#6f8f9e]">
                      {done ? 'ONLINE' : 'STANDBY'}
                    </span>
                  </div>
                )
              })}
            </div>
            <div className="mt-2 text-[10px] leading-4 text-[#9fd9ef]">
              {construction.allBuilt
                ? '三件套已闭合 · 中央主梁点亮，港区具备巨构施工能力。'
                : '走到北侧基座按 E 安装并扣一次资源；三件齐活后主梁通电。'}
            </div>
            <button
              className="mt-2 text-[9px] tracking-[0.16em] text-[#6f8f9e] underline decoration-dotted underline-offset-2 hover:text-[#9fd9ef]"
              onClick={() => portConstructionBus.reset()}
              data-testid="port-construction-reset"
              title="清空三座基座，回到待施工状态（不退还已扣资源）"
            >
              重置施工
            </button>
          </div>
        </div>
      )}

      <div className="absolute bottom-6 left-1/2 z-30 -translate-x-1/2 flex items-center gap-2">
        <button
          className="holo-btn rounded px-4 py-2 text-xs tracking-[0.25em]"
          onClick={() => {
            if (playerMode) {
              setPlayerMode(false)
              exitWalk()
            } else {
              setPlayerMode(true)
              enterWalk()
            }
          }}
          title={playerMode ? '退出第一人称，回到轨道机位' : '进入 1:1 港区地面（WASD 行走）'}
        >
          {playerMode ? '⏏ 退出步行' : '🚶 步行进入港区'}
        </button>
        <button
          className="holo-btn rounded px-4 py-2 text-xs tracking-[0.25em]"
          onClick={() => (launching ? portLaunchBus.stop() : portLaunchBus.start())}
          title="播放 20 秒发射全流程（摆臂撤收 → 点火 → 离台 → 升空）"
        >
          {launching ? '■ 中止发射' : '▲ 播放发射时序'}
        </button>
        <button
          className="holo-btn rounded px-4 py-2 text-xs tracking-[0.25em]"
          onClick={() => {
            portLaunchBus.stop()
            if (playerMode) {
              setPlayerMode(false)
              exitWalk()
            }
            setView('game')
            setPlanet('earth')
          }}
        >
          ↩ 返回地球轨道
        </button>
      </div>
    </>
  )
}
