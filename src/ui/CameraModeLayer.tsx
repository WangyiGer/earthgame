/* eslint-disable react-refresh/only-export-components -- 3D 零件/工具模块：组件与常量函数同文件导出，非 HMR 边界 */
/**
 * M1 输入接入 + 模式徽标 / M2「进入行走」按钮（PLAYER_VIEW_SPEC.md §3 / §6）
 * ================================================================
 * 只调用 store actions，不直接 set state。
 * ESC 必须用 capture 阶段抢在 PlayerController.tsx:318（暂停/退建造）与
 * App.tsx:75（取消建造）之前；且只在 WALK 生效，ORBIT 下完全不干预既有行为。
 * V 键全项目此前无监听，可安全注册。
 *
 * M2 Onboarding：右下角按钮与 V 键共用同一个 toggleCameraMode() Action，
 * 状态机只有一处入口，避免「键盘一套、按钮一套」的转移逻辑漂移。
 * WALK 下按钮仍可点击返回俯瞰，也保留 ESC / V 两种快捷退出方式。
 *
 * M3 HUD 降级：WALK 时给 document.body 挂类，由全局 CSS 隐藏经营 HUD。
 * 纯 DOM 副作用，不改 App.tsx 的渲染条件（主架构线红线），组件树不卸载，
 * 因此不会触发场景懒加载重挂载 / useGLTF 重新申请显存。
 *
 * T4-10：本组件是 App.tsx 里唯一已挂载的 UI 线入口，准星 / 提示条作为子组件
 * 挂在这里，避免为了一个 HUD 小件去改主架构线的顶层 import（§7.1 文件锁）。
 */
import { useEffect } from 'react'
import { useGame } from '../store/useStore'
import { inRocketSequence } from '../game/viewMachine'
import WalkReticle from './WalkReticle'

/** 相机模式切换的唯一 Action：V 键、右下角按钮都只调它 */

/**
 * §259：预热（`bootWarm`）没 ready 之前，按 V 只登记意图。
 * 原因：实测预热启动时场景只挂到 693/1316 个网格，晚挂的 LOD 代理没编过程序，
 * 玩家若在预热窗口里切人，那 6 个 program 会在过渡帧里现编，单帧 900ms+。
 * 排队后等 ready 自动进入 —— 玩家体感是「按了 V，镜头随后切过去」，不再卡。
 */
let pendingWalk = false

export function toggleCameraMode() {
  const s = useGame.getState()
  if (s.cameraMode === 'TRANSITION') return
  if (s.cameraMode === 'ORBIT') {
    // DEV 不做排队：开发态整场 compile 动辄数秒，排到 ready 会把 e2e 的
    // 8000ms 窗口吃满；生产包由 LaunchPrewarm 在 1.6s 内 ready。
    if (!import.meta.env.DEV && s.bootWarm !== 'ready') {
      pendingWalk = true
      return
    }
    s.enterWalk()
  } else if (s.cameraMode === 'WALK') s.exitWalk()
}

export default function CameraModeLayer() {
  const mode = useGame((s) => s.cameraMode)
  const degraded = useGame((s) => s.pointerLockDegraded)
  const view = useGame((s) => s.view)
  const planet = useGame((s) => s.planet)
  const bootWarm = useGame((s) => s.bootWarm)
  const gameState = useGame((s) => s.gameState)

  // §259：预热结束后补执行排队中的 V（见 toggleCameraMode 注释）
  useEffect(() => {
    if (bootWarm !== 'ready' || !pendingWalk) return
    pendingWalk = false
    if (useGame.getState().cameraMode === 'ORBIT') useGame.getState().enterWalk()
  }, [bootWarm])

  // M3：WALK 下隐藏经营 HUD，只做 DOM 副作用，不碰 App.tsx 的渲染条件。
  // 两个类名同时挂载，兼容 SPEC §2 的 body-walk-mode 与 e2e §3 的 walk-mode
  // 两种口径；退出 WALK（含 TRANSITION）立即移除，cleanup 保证组件卸载不残留。
  // §BO 坐火箭过场（EVA 除外）同样保持隐藏：过场里 cameraMode 正常是登舰前的 WALK，
  // 但若入场时不是 WALK，不挂类会让小地图 / 电台字幕条等 data-walk-hide HUD 叠回
  // 座舱电影画面 —— 与 §BI「过场不叠经营 HUD」同一口径（EVA 是可行走态，保留原判据）。
  useEffect(() => {
    const body = document.body
    const seqCinematic = inRocketSequence(gameState) && gameState !== 'EVA_WALK'
    const on = mode === 'WALK' || seqCinematic
    body.classList.toggle('walk-mode', on)
    body.classList.toggle('body-walk-mode', on)
    return () => {
      body.classList.remove('walk-mode')
      body.classList.remove('body-walk-mode')
    }
  }, [mode, view, gameState])

  useEffect(() => {
    const onEscapeCapture = (e: KeyboardEvent) => {
      const s = useGame.getState()
      if (e.code !== 'Escape') return
      // 阶段 CU 最高优先级：存档面板内的覆盖/导入二次确认框打开时，ESC 只关闭确认框本身，
      // 绝不连带关闭外层系统设置面板、退出 WALK 或触发 PAUSED（capture 在 window 最顶端截停整条传播链）。
      const confirmCancel = document.querySelector<HTMLButtonElement>('[data-modal-confirm="1"] [data-testid="save-confirm-cancel"]')
      if (confirmCancel) {
        e.preventDefault()
        e.stopImmediatePropagation()
        confirmCancel.click()
        return
      }
      // 弹窗优先于一切视角 / 暂停切换（capture 阶段统一拦截，避免后方 PlayerController / App 双触发）
      if (s.settingsOpen) {
        e.preventDefault()
        e.stopImmediatePropagation()
        s.setSettingsOpen(false)
        return
      }
      if (s.systemOpen) {
        e.preventDefault()
        e.stopImmediatePropagation()
        s.setSystemOpen(false)
        return
      }
      if (s.holoPanelOpen) {
        e.preventDefault()
        e.stopImmediatePropagation()
        s.setHoloPanelOpen(false)
        return
      }
      if (s.cameraMode !== 'WALK') return
      // §306 港区只有玩家视角，没有可退回的俯瞰机位：ESC 交给浏览器释放指针锁，
      // 不调用 exitWalk（否则会切到已废除的港区轨道视角）。
      if (s.view === 'port') return
      // §BI/§BO 坐火箭过场（登舰 → 座舱 → EVA → 交会 → 对接 → 换景）：镜头归导演，
      // cameraMode 仍是登舰前的 WALK。ESC 只让浏览器释放指针锁，不走 exitWalk ——
      // 否则 cameraMode 被打进 TRANSITION→ORBIT（实测 600ms 后落位 ORBIT 并打开轨道控制），
      // body.walk-mode 被摘掉，小地图 / 电台字幕条叠回座舱画面；EVA 同理（相机由 EvaView 独占）。
      if (inRocketSequence(s.gameState)) return
      e.preventDefault()
      // 阻止 bubble 阶段的既有 ESC 处理把游戏踢进 PAUSED
      e.stopImmediatePropagation()
      s.exitWalk()
    }
    const onKeyDown = (e: KeyboardEvent) => {
      // §306 极地 / 港区：不做 ORBIT↔WALK 切换（港区只保留玩家视角）；建模展示馆同样是纯观察视图
      if (view === 'polar' || view === 'port' || view === 'gallery') return
      if (e.repeat || e.code !== 'KeyV') return
      const cur = useGame.getState()
      // 弹窗 / 暂停 / 标题屏期间 V 不切换视角
      if (cur.settingsOpen || cur.systemOpen || cur.holoPanelOpen || cur.gameState === 'PAUSED' || !cur.started) return
      // §BI/§BO 坐火箭过场（含 EVA）期间 V 不切相机模式（同 ESC：镜头归导演，
      // 避免 exitWalk 摘掉 walk-mode 让月面 HUD 叠回画面 / 与过场抢相机所有权）
      if (inRocketSequence(useGame.getState().gameState)) return
      e.preventDefault()
      toggleCameraMode()
    }
    window.addEventListener('keydown', onEscapeCapture, true)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('keydown', onEscapeCapture, true)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [view])

  if (view === 'polar' || view === 'gallery') return null
  // §BB 过场（登舰 → 飞行 → 座舱 → 交会 → 对接 → 换景）：WALK 模式的准星、
  // 「行走 WALK」徽标、WASD 提示条、「返回俯瞰」按钮全部退场 —— 这是电影过场，
  // 不该叠着第一人称操作 HUD（实拍 026/036 里它们全程压着画面）。
  // §BI 判定统一收口到 inRocketSequence；EVA_WALK 例外：它是可操作的舱外行走，
  // 保留准星与提示条，但徽标改「舱外行走 EVA」、隐藏「返回俯瞰」按钮（V/ESC 也不生效）。
  const eva = gameState === 'EVA_WALK'
  if (inRocketSequence(gameState) && !eva) {
    return null
  }
  // 地球只保留轨道/行星视角：不提供 WALK 按钮，避免进入无地表空间的相机模式。
  // 例外：view='port' 是独立的 1:1 港区场景（有地面），需要准星/方位 HUD。
  if (planet === 'earth' && view !== 'port') return null

  // 太阳系星图已并入游戏内天幕，不再有独立观察视图需要跳过相机徽标。

  return (
    <>
      {/* T4-10：WALK 专属准星 + 提示条，组件内部自行按 cameraMode 判显隐 */}
      <WalkReticle />

      <div className={mode === 'ORBIT' ? 'hidden' : 'pointer-events-none fixed left-1/2 top-2 z-[90] -translate-x-1/2 select-none'}>
        <div
          data-testid="camera-mode"
          className="holo-panel holo-cut px-3 py-1 text-xs font-bold tracking-[0.3em] text-accent-2"
        >
          {eva ? '舱外行走 EVA' : mode === 'ORBIT' ? '俯瞰 ORBIT' : mode === 'WALK' ? '行走 WALK' : '视角切换中'}
        </div>
        {degraded && (
          <div data-testid="camera-lock-degraded" className="mt-1 text-center text-xs tracking-[0.2em] text-amber">
            {view === 'port' ? '点击画面锁定鼠标视角' : 'POINTER LOCK UNAVAILABLE · 拖拽转视角'}
          </div>
        )}
      </div>

      {/* M2 新玩家引导：视线扫到右下角即可发现，不必先知道 V 键。
          注意：WALK 时按钮需保持可见（M3 P7），故不挂 data-walk-hide。
          §306 港区只有玩家视角，不渲染「进入行走 / 返回俯瞰」切换按钮。 */}
      {view !== 'port' && !eva && (
        <div className="pointer-events-none fixed bottom-5 right-5 z-[95] select-none text-right">
          <button
            type="button"
            data-testid="camera-walk-toggle"
            onClick={toggleCameraMode}
            disabled={mode === 'TRANSITION'}
            className={
              'holo-panel holo-cut pointer-events-auto px-4 py-2 text-xs font-bold tracking-[0.18em] transition-colors ' +
              (mode === 'TRANSITION'
                ? 'cursor-default text-ink-faint opacity-70'
                : 'text-accent-2 hover:text-ink-2 cursor-pointer')
            }
          >
            {mode === 'ORBIT'
              ? bootWarm === 'ready' || import.meta.env.DEV ? '进入行走 · V' : '预热中 · 即将可进入'
              : mode === 'TRANSITION' ? '视角切换中…' : '返回俯瞰 · V'}
          </button>
        </div>
      )}
    </>
  )
}

