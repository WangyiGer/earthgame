/**
 * PortLaunchControl —— 港区发射工位点火演练面板（§261）
 * ================================================================
 * PortLaunchSite 里已经实现了"靠近按 E → 20s 全流程"（塔架撤摆臂、
 * 点火、升空）。这里只做 DOM 层反馈：
 *   · 进入 10 m 范围 → 提示「按 E 开始点火演练」
 *   · 序列进行中 → 20 s 进度条 + 阶段读数（倒计时 / 点火 / 升空）
 * 时序真相源是 `portLaunchBus.elapsed()`，本组件不自己记时间。
 */
import { useEffect, useState } from 'react'
import { useSyncExternalStore } from 'react'
import { useGame } from '../store/useStore'
import { walkPoseBus } from '../lib/walkPoseBus'
import { portOriginBus } from '../lib/portOriginBus'
import { portLaunchBus } from '../lib/portLaunchBus'
import { PORT_NAV } from '../game/portNav'

const TOTAL = 20

function phaseOf(t: number): string {
  if (t < 6) return '摆臂撤收 / 加注泄压'
  if (t < 10) return '点火 · 推力爬升'
  if (t < 14) return '离台 · 塔架避让'
  return '升空 / 尾焰追踪'
}

export default function PortLaunchControl() {
  const mode = useGame((s) => s.cameraMode)
  const planet = useGame((s) => s.planet)
  const pose = useSyncExternalStore(walkPoseBus.subscribe, walkPoseBus.getSnapshot)
  const origin = useSyncExternalStore(portOriginBus.subscribe, portOriginBus.getSnapshot)

  const [active, setActive] = useState(portLaunchBus.active)
  const [elapsed, setElapsed] = useState(0)

  useEffect(() => portLaunchBus.subscribe(setActive), [])

  useEffect(() => {
    if (!active) {
      setElapsed(0)
      return
    }
    let raf = 0
    const loop = () => {
      setElapsed(portLaunchBus.elapsed())
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [active])

  if (mode !== 'WALK' || planet !== 'earth') return null

  const near =
    !!pose &&
    !!origin &&
    Math.hypot(PORT_NAV.launchPad.x - (pose.x - origin.x), PORT_NAV.launchPad.z - (pose.z - origin.z)) <=
      PORT_NAV.launchPad.range

  if (!active && !near) return null

  const pct = Math.min(100, (elapsed / TOTAL) * 100)

  return (
    <div
      data-testid="port-launch-control"
      data-active={active ? 'true' : 'false'}
      className="absolute bottom-6 right-5 w-[248px] holo-panel holo-cut px-3.5 py-2.5"
    >
      <div className="flex items-center justify-between">
        <span className="text-[9px] tracking-[0.3em] text-[#ffb066]">LAUNCH CONTROL</span>
        <span className="font-mono-num text-[9px] text-[#5f8299]">PAD-01</span>
      </div>

      {active ? (
        <>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-[11px] tracking-[0.08em] text-[#dff6ff]">{phaseOf(elapsed)}</span>
            <span className="font-mono-num text-[15px] leading-none text-[#ffd9a0]">
              T+{elapsed.toFixed(1)}
              <span className="ml-1 text-[9px] text-[#8f9aa4]">s</span>
            </span>
          </div>
          <div className="mt-2 h-[6px] w-full overflow-hidden rounded-sm bg-[#04121a]/80 border border-[#ffb06633]">
            <div
              className="h-full bg-gradient-to-r from-[#ff6a1a] to-[#ffd9a0] transition-[width] duration-150"
              style={{ width: `${pct}%` }}
            />
          </div>
          <div className="mt-1.5 text-[9px] tracking-[0.12em] text-[#8f9aa4]">
            {elapsed >= TOTAL ? '演练结束 · 复位中' : `全流程 ${TOTAL}s · 剩余 ${Math.max(0, TOTAL - elapsed).toFixed(0)}s`}
          </div>
        </>
      ) : (
        <div className="mt-2 rounded border border-[#ffb06644] bg-[#ffb06612] px-2 py-1.5 text-[10px] tracking-[0.08em] text-[#ffd9a0]">
          已到发射工位 · 按 E 开始点火演练
        </div>
      )}
    </div>
  )
}
