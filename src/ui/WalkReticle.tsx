/**
 * T4-10 · WALK 准星 + 交互提示条容器（PLAYER_VIEW_SPEC.md §6 / 总览 §4 T4-10）
 * ================================================================
 * 只在 cameraMode === 'WALK' 渲染，ORBIT / TRANSITION 完全不出现。
 * 组件树不卸载：M3 的 body.walk-mode 全局 CSS 隐藏经营 HUD，本层独立叠加。
 * 本容器只做数据汇总与显隐，具体 UI 拆到 Crosshair / InteractPrompt：
 *   - Crosshair      准星（data-testid="walk-crosshair"）
 *   - InteractPrompt 提示条（data-testid="walk-interact-prompt"）
 * 两者同时保留 walk-reticle / walk-hint 兼容探针，既有 e2e-t4-10 断言不回归。
 * UI 线不 import 任何 three/ 场景内部变量（§7.1 红线）。
 */
import { useSyncExternalStore } from 'react'
import { useGame } from '../store/useStore'
import { walkInteractBus } from '../lib/walkInteractBus'
import Crosshair from './Crosshair'
import InteractPrompt from './InteractPrompt'
import ShipBearingHUD from './ShipBearingHUD'
import PortBearingHUD from './PortBearingHUD'
import StationBearingHUD from './StationBearingHUD'
import PortLaunchControl from './PortLaunchControl'
import WalkInteractLayer from './WalkInteractLayer'
import { lookupInteract } from './interactCatalog'
import { resolveAimInfo } from './aimInfoResolve'

export default function WalkReticle() {
  const mode = useGame((s) => s.cameraMode)
  const planet = useGame((s) => s.planet)
  const view = useGame((s) => s.view)
  const gameState = useGame((s) => s.gameState)
  const prompt = useGame((s) => s.playerPrompt)
  const degraded = useGame((s) => s.pointerLockDegraded)
  const aim = useGame((s) => s.aimInfo)
  const playerMode = useGame((s) => s.playerMode)
  const cinematic = useGame((s) => s.cinematic)
  const facilities = useGame((s) => s.facilities)
  const hit = useSyncExternalStore(walkInteractBus.subscribe, walkInteractBus.getSnapshot)

  if (mode !== 'WALK') return null

  // 准星信息面板可见条件与 AimInfoPanel 完全一致（同一解析器），用于提示条避让：
  // 面板垂直居中在准星右侧，提示条若停在 50%+46px 会压住面板左下部。
  const aimPanelOpen =
    !!aim && playerMode && gameState === 'FPS_ACTIVE' && !cinematic && !!resolveAimInfo(aim, facilities)

  // 优先级：既有 store.playerPrompt（[E] 交互 / ! 通知） > 射线探测命中名。
  const fromStore = typeof prompt === 'string' && prompt.startsWith('[E]')
  const storeLabel = prompt ? prompt.replace(/^\[E\]\s*/, '') : null
  const label = storeLabel ?? hit?.label ?? null
  // 既有 e2e-t4-10 硬断言「射线命中 → data-interact=true / 准星变绿 / 含按 E 交互」，
  // S0/S1 不改这套显隐语义，只对已登记档案的标签追加「查看设施档案」提示。
  const interact = fromStore || (!storeLabel && !!hit)
  const info = !storeLabel && hit ? lookupInteract(hit.label) : null

  return (
    <div data-testid="walk-reticle-layer" className="pointer-events-none fixed inset-0 z-[92] select-none">
      <Crosshair interact={interact} />
      <InteractPrompt
        interact={interact}
        label={label}
        degraded={degraded}
        hitDistance={storeLabel ? undefined : hit?.distance}
        info={!!info}
        portView={view === 'port'}
        evaView={gameState === 'EVA_WALK'}
        panelOpen={aimPanelOpen}
      />
      {/* S1 期 1：常驻登舰方位指引 + 按 E 查看设施档案（15 条）
          只在月面显示：港区（planet=earth）与空间站（view=station，planet 仍是 luna）里
          「登月火箭」都不在本场景，读数毫无意义 */}
      {planet === 'luna' && view !== 'station' && <ShipBearingHUD />}
      {/* §261 港区方位：电梯（回轨道）+ 发射场，解决「出生不知道往哪走」 */}
      <PortBearingHUD />
      {/* 站内方位：全息台 + 月球穿梭机舱门（走道里找得到该去哪） */}
      <StationBearingHUD />
      {/* §261 发射工位点火演练：靠近按 E，20s 全流程 */}
      <PortLaunchControl />
      <WalkInteractLayer />
    </div>
  )
}
