import { useGame } from '../store/useStore'
import ObjectivePanel from './ObjectivePanel'
import EventStrip from './EventStrip'
import FacilityAlerts from './FacilityAlerts'

/**
 * 顶栏下方居中列：当前指令面板 + 事件预警条。
 * 单独抽 wrapper 保证两个面板竖直堆叠、不会互相遮挡。
 */
export default function CenterHud() {
  const started = useGame((s) => s.started)
  const view = useGame((s) => s.view)
  if (!started || view !== 'game') return null

  return (
    <div data-walk-hide className="pointer-events-none absolute left-1/2 top-[96px] z-20 flex w-[min(580px,calc(100vw-500px))] -translate-x-1/2 flex-col items-stretch gap-2 max-lg:top-[86px] max-lg:w-[min(560px,calc(100vw-24px))]">
      <ObjectivePanel />
      <FacilityAlerts />
      <EventStrip />
    </div>
  )
}
