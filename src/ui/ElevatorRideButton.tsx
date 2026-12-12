import { motion } from 'framer-motion'
import { useGame } from '../store/useStore'
import { BUILDING_MAP } from '../game/constants'

/**
 * 「乘坐太空电梯」触发按钮。
 * 仅当：地球视角 + 已开局 + 太空电梯基站完工（phase ≥ phases）+ 未在乘梯过场中时显示。
 * 点击 → startElevatorRide()（ElevatorRide 接管相机沿缆绳升空）。
 */
export default function ElevatorRideButton() {
  const planet = useGame((s) => s.planet)
  const started = useGame((s) => s.started)
  const elevatorRide = useGame((s) => s.elevatorRide)
  const facilities = useGame((s) => s.facilities)
  const startElevatorRide = useGame((s) => s.startElevatorRide)

  if (!started || planet !== 'earth' || elevatorRide) return null

  const def = BUILDING_MAP['earth_elevator']
  const built = facilities.some(
    (f) => f.defId === 'earth_elevator' && f.phase >= (def?.phases ?? 1),
  )
  if (!built) return null

  return (
    <motion.button
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4 }}
      onClick={startElevatorRide}
      data-walk-hide
      className="holo-panel holo-cut holo-boot absolute right-5 bottom-[120px] z-20 flex items-center gap-2.5 px-4 py-2.5 cursor-pointer group hover:brightness-125 transition max-lg:right-3 max-lg:bottom-[110px]"
      title="乘梯沿缆绳升至同步轨道天枢"
    >
      <span className="text-base leading-none text-[#7fd8ef] holo-pulse">▲</span>
      <span className="flex flex-col items-start leading-tight">
        <span className="holo-title text-[10px] tracking-[0.3em] text-[#7fd8ef]">RIDE THE ELEVATOR</span>
        <span className="text-[13px] font-semibold text-[#dff6ff] group-hover:text-[#ffffff]">
          乘坐太空电梯 · 直达同步轨道
        </span>
      </span>
    </motion.button>
  )
}
