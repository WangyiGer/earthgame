import { motion } from 'framer-motion'
import { useGame } from '../store/useStore'
import TechTreePanel from './station/TechTreePanel'

/**
 * 空间站内部 UI（station 视图）：到站横幅 + 返回月球基地 + 操作提示。
 * §223 Astroneer 画风：暖白舱体上叠深海军全息面板，面板带青绿 box-shadow 发光
 * （DOM 不受 Bloom 影响，用阴影做「全息发光感」），点缀色统一橙/青绿 Token。
 */
const HOLO_GLOW = 'shadow-[0_0_14px_rgba(47,196,178,0.28),0_0_2px_rgba(47,196,178,0.5)]'
export default function StationUI() {
  const startRocket = useGame((s) => s.startRocket)
  const setSystemOpen = useGame((s) => s.setSystemOpen)
  const day = useGame((s) => s.day)
  const cameraMode = useGame((s) => s.cameraMode)
  const systemOpen = useGame((s) => s.systemOpen)
  const settingsOpen = useGame((s) => s.settingsOpen)
  // 阶段 CS：科技树（z-50、55% 半透明遮罩）或系统设置打开时，隐藏下方亮色站内 HUD 装饰，防止透过玻璃层叠字/误点。
  const modalOpen = systemOpen || settingsOpen

  const openTechTree = () => {
    if (modalOpen) return
    setSystemOpen(true)
    // 面板接管输入所有权；真实指针锁由 UI 侧主动释放，等关闭后玩家再点画布锁定。
    document.exitPointerLock?.()
  }

  return (
    <>
      {!modalOpen && (
        <>
      {/* 到站横幅（顶部居中，入场动画）：下移到 top-[52px] 让开顶部的「行走 WALK」徽标，
          7 秒后淡出 —— 墙面大屏本身已经写着站名，常驻横幅只会和它叠字。 */}
      <motion.div
        initial={{ y: -30, opacity: 0 }}
        animate={{ y: 0, opacity: [0, 1, 1, 0] }}
        transition={{ duration: 7, times: [0, 0.08, 0.82, 1] }}
        className="absolute top-[52px] left-1/2 -translate-x-1/2 z-20 pointer-events-none"
      >
        <div className={`rounded border border-accent-3/40 bg-surface/80 backdrop-blur px-6 py-2.5 text-center ${HOLO_GLOW}`}>
          <div className="text-xs tracking-[0.45em] text-accent-2">NAVIGATOR ARK · DOCKING BAY</div>
          <div className="text-[15px] font-bold tracking-[0.3em] text-white mt-0.5">
            领航员号空间站 · 已到站
          </div>
          <div className="text-xs text-ink-2 mt-0.5">T+{day}d · 同步轨道 · 环形中庭</div>
        </div>
      </motion.div>

      {/* 地球地表空间已删除：不再提供经地球场景中转的穿梭入口 */}

      {/* 全息科技树（底部居中；systemOpen 打开后输入所有权自动归 none） */}
      <motion.button
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, delay: 0.38 }}
        onClick={openTechTree}
        className={`holo-panel holo-cut absolute left-1/2 -translate-x-1/2 bottom-[110px] z-20 flex items-center gap-2.5 px-4 py-2.5 cursor-pointer hover:brightness-125 transition max-lg:left-1/2 max-lg:bottom-[100px] ${HOLO_GLOW}`}
        title="打开空间站全息科技树"
      >
        <span className="text-base leading-none text-accent-3">◇</span>
        <span className="flex flex-col items-start leading-tight">
          <span className="holo-title text-xs tracking-[0.3em] text-accent-2">STATION RESEARCH</span>
          <span className="text-[13px] font-semibold text-ink">全息科技树 · 研发</span>
        </span>
      </motion.button>

      {/* 返回月球基地（右下偏左）：复用 ROCKET_BOARDING / FLIGHT 状态机 */}
      <motion.button
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, delay: 0.34 }}
        onClick={() => startRocket('station-luna')}
        className={`holo-panel holo-cut absolute right-5 bottom-[168px] z-20 flex items-center gap-2.5 px-4 py-2.5 cursor-pointer hover:brightness-125 transition max-lg:right-3 max-lg:bottom-[158px] ${HOLO_GLOW}`}
        title="登船返回月球基地（可装载合金/组件）"
      >
        <span className="text-base leading-none text-amber">☾</span>
        <span className="flex flex-col items-start leading-tight">
          <span className="holo-title text-xs tracking-[0.3em] text-amber">RETURN TO LUNA</span>
          <span className="text-[13px] font-semibold text-gold-2">返回月球基地</span>
        </span>
      </motion.button>

      {/* 地球地表空间已删除：不再提供「返回地球指挥部」入口 */}

      {/* 操作提示（底部居中，几秒后淡出）：只在俯瞰态提示拖拽；进入 WALK 后交给 WalkTutorial，避免两套提示叠着 */}
      {cameraMode !== 'WALK' && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: [0, 1, 1, 0] }}
          transition={{ duration: 7, times: [0, 0.15, 0.8, 1] }}
          className="absolute bottom-8 left-1/2 -translate-x-1/2 z-10 pointer-events-none"
        >
          <div className="text-xs tracking-[0.35em] text-ink-dim/80">DRAG TO LOOK · SCROLL TO ZOOM · 按 V 进入行走</div>
        </motion.div>
      )}
        </>
      )}

      <TechTreePanel />
    </>
  )
}
