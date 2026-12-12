import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { useGame } from '../store/useStore'
import { RIDE_DURATION } from '../three/elevatorRideClock'

/**
 * 乘梯过场 HUD（2026-11-05）
 * ----------------------------------------------------------------
 * 与 ElevatorRide / ElevatorRideVisuals 共用 RIDE_DURATION 时间轴。
 * 提供：电影黑边、左侧遥测（高度/速度/过载/T+）、底部阶段字幕与进度条、
 * 右下「跳过」。跳过只调用 endElevatorRide()，收尾由 ElevatorRide.finishOnce
 * 统一处理（恢复 FOV/控件 + 切空间站），避免相机滞留在轨道高度。
 *
 * 位于 React DOM 层，用 performance.now() 计时；与 three 渲染时钟误差 < 1 帧。
 */

interface Stage {
  at: number
  cn: string
  en: string
  note: string
}

const STAGES: Stage[] = [
  { at: 0.0, cn: '锚地离站', en: 'BASE DEPARTURE', note: '赤道锚地 · 舱门闭锁 · 磁悬浮夹持就位' },
  { at: 0.12, cn: '穿越对流层', en: 'TROPOSPHERE', note: '0 – 12 km · 云层掠过舷窗' },
  { at: 0.28, cn: '平流层爬升', en: 'STRATOSPHERE', note: '12 – 50 km · 天空由蓝转靛' },
  { at: 0.46, cn: '电离层 / 近地空间', en: 'IONOSPHERE', note: '大气辉光 · 星野显现' },
  { at: 0.64, cn: '近地轨道', en: 'LOW EARTH ORBIT', note: '地球弧面展开 · 城市灯带可见' },
  { at: 0.82, cn: '同步轨道接近', en: 'GEO APPROACH', note: '天枢环对接准备 · 减速' },
  { at: 0.96, cn: '天枢站对接', en: 'DOCKING', note: '抵达 35,786 km · 压力平衡' },
]

function stageAt(p: number): Stage {
  let found = STAGES[0]
  for (const s of STAGES) if (p >= s.at) found = s
  return found
}

/** 场景单位 → km：以同步轨道 35,786 km 为满程标定（视觉化映射，非物理等比） */
const GEO_KM = 35786

export default function ElevatorRideHUD() {
  const active = useGame((s) => s.elevatorRide)
  const endRide = useGame((s) => s.endElevatorRide)
  const [p, setP] = useState(0)

  useEffect(() => {
    if (!active) {
      setP(0)
      return
    }
    const t0 = performance.now()
    let raf = 0
    const tick = () => {
      setP(Math.min(1, (performance.now() - t0) / (RIDE_DURATION * 1000)))
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [active])

  if (!active) return null

  const stage = stageAt(p)
  // 缓入缓出高度曲线，与 rideAltitude 的 smoothstep 同形
  const ease = p * p * (3 - 2 * p)
  const altitude = Math.round(ease * GEO_KM)
  const velocity = (0.35 + 3.4 * Math.sin(Math.PI * p)).toFixed(2)
  const gForce = (1 + 0.42 * Math.sin(Math.PI * p)).toFixed(2)
  const elapsed = (p * RIDE_DURATION).toFixed(1)
  const idx = STAGES.indexOf(stage)

  return (
    <div className="pointer-events-none fixed inset-0 z-[60] select-none font-mono-num">
      {/* 电影黑边 */}
      <motion.div
        initial={{ height: 0 }}
        animate={{ height: '9vh' }}
        transition={{ duration: 0.65 }}
        className="absolute inset-x-0 top-0 bg-[#03060b]/92"
      />
      <motion.div
        initial={{ height: 0 }}
        animate={{ height: '13vh' }}
        transition={{ duration: 0.65 }}
        className="absolute inset-x-0 bottom-0 bg-[#03060b]/92"
      />
      {/* 边缘青色扫描线 */}
      <div className="holo-stripes absolute inset-x-0 top-[9vh] h-[3px] opacity-60" />
      <div className="holo-stripes absolute inset-x-0 bottom-[13vh] h-[3px] opacity-60" />

      {/* 顶部标题 */}
      <motion.div
        initial={{ opacity: 0, y: -8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.2, duration: 0.5 }}
        className="absolute left-1/2 top-[2.4vh] -translate-x-1/2 whitespace-nowrap text-center"
      >
        <div className="holo-title text-[10px] tracking-[0.55em] text-[#5fd3ef]">
          ORBITAL ELEVATOR · 天枢太空电梯
        </div>
        <div className="mt-1 text-[9px] tracking-[0.34em] text-[#7fb4cc]/80">
          EQUATORIAL ANCHOR → GEOSTATIONARY TERMINAL
        </div>
      </motion.div>

      {/* 左侧遥测 */}
      <motion.div
        initial={{ opacity: 0, x: -18 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ delay: 0.3, duration: 0.5 }}
        className="holo-panel holo-cut absolute left-5 top-[16vh] w-[196px] px-3.5 py-3 max-lg:left-3 max-lg:top-[15vh]"
      >
        <div className="holo-title mb-2 text-[9px] tracking-[0.32em] text-[#7fd8ef]">CLIMBER TELEMETRY</div>
        <div className="flex flex-col gap-2">
          <div>
            <div className="text-[9px] tracking-[0.2em] text-[#7fb4cc]">ALTITUDE · 高度</div>
            <div className="text-[24px] font-bold leading-none text-[#dff6ff] [text-shadow:0_0_18px_rgba(53,224,255,0.5)]">
              {altitude.toLocaleString('en-US')}
              <span className="ml-1 text-[11px] font-normal text-[#7fd8ef]">km</span>
            </div>
          </div>
          <div className="h-px bg-[#35e0ff22]" />
          <div className="grid grid-cols-2 gap-2">
            <div>
              <div className="text-[9px] tracking-[0.18em] text-[#7fb4cc]">VELOCITY</div>
              <div className="text-[14px] text-[#bfe8ff]">{velocity}<span className="ml-0.5 text-[9px]">km/s</span></div>
            </div>
            <div>
              <div className="text-[9px] tracking-[0.18em] text-[#7fb4cc]">G-FORCE</div>
              <div className="text-[14px] text-[#bfe8ff]">{gForce}<span className="ml-0.5 text-[9px]">g</span></div>
            </div>
          </div>
          <div className="h-px bg-[#35e0ff22]" />
          <div className="flex items-center justify-between text-[10px]">
            <span className="tracking-[0.18em] text-[#7fb4cc]">T+ MISSION</span>
            <span className="text-[#ffd9a0]">{elapsed}s</span>
          </div>
          <div className="flex items-center justify-between text-[10px]">
            <span className="tracking-[0.18em] text-[#7fb4cc]">STAGE</span>
            <span className="text-[#35e0ff]">{String(idx + 1).padStart(2, '0')} / {STAGES.length}</span>
          </div>
        </div>
      </motion.div>

      {/* 右侧：本阶段使用的资产提示（呼应「整理现有建模」） */}
      <motion.div
        initial={{ opacity: 0, x: 18 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ delay: 0.35, duration: 0.5 }}
        className="holo-panel holo-cut absolute right-5 top-[16vh] w-[178px] px-3 py-2.5 max-lg:hidden"
      >
        <div className="holo-title mb-1.5 text-[9px] tracking-[0.3em] text-[#7fd8ef]">VISUAL ASSETS</div>
        <div className="flex flex-col gap-1 text-[9px] leading-relaxed text-[#9fc6e8]">
          <div>· SM_SpaceElevator.glb</div>
          <div>· SM_OrbitalRing.glb</div>
          <div>· SM_NavigatorStation.glb</div>
          <div>· ElevatorComplex / Port</div>
          <div className="mt-1 text-[#7fb4cc]/80">缆绳 / 门架 / 舱体 程序化</div>
        </div>
      </motion.div>

      {/* 底部阶段字幕 + 进度条 */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.4, duration: 0.5 }}
        className="absolute bottom-[3.2vh] left-1/2 w-[min(760px,86vw)] -translate-x-1/2 text-center"
      >
        <div className="mb-1.5 flex items-baseline justify-center gap-3">
          <span className="text-[20px] font-semibold tracking-[0.28em] text-white [text-shadow:0_0_20px_rgba(53,224,255,0.45)]">
            {stage.cn}
          </span>
          <span className="text-[10px] tracking-[0.3em] text-[#7fd8ef]">{stage.en}</span>
        </div>
        <div className="mb-2.5 text-[11px] tracking-[0.16em] text-[#9fc6e8]">{stage.note}</div>
        <div className="relative h-[3px] w-full overflow-hidden bg-[#35e0ff20]">
          <div
            className="h-full bg-gradient-to-r from-[#35e0ff] via-[#bfe8ff] to-[#ffd9a0] transition-[width] duration-100 ease-linear"
            style={{ width: `${p * 100}%` }}
          />
        </div>
        <div className="mt-1 flex justify-between text-[9px] tracking-[0.24em] text-[#7fb4cc]/70">
          <span>EARTH · 0 km</span>
          <span>{(p * 100).toFixed(0)}%</span>
          <span>GEO · 35,786 km</span>
        </div>
      </motion.div>

      {/* 跳过 */}
      <button
        onClick={endRide}
        className="pointer-events-auto absolute bottom-[3.4vh] right-6 cursor-pointer rounded-sm border border-[#35e0ff44] bg-[#061018aa] px-3 py-1.5 text-[10px] tracking-[0.28em] text-[#7fd8ef] transition hover:border-[#35e0ffaa] hover:bg-[#0d2634] hover:text-white max-lg:bottom-[14.5vh] max-lg:right-3"
      >
        SKIP · 跳过 ▸
      </button>
    </div>
  )
}
