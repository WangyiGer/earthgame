/**
 * T4-10 · WALK 交互提示条
 * 数据源优先级：store.playerPrompt（既有 [E] 交互提示） > 射线命中名（本任务新增探测）。
 * 只做「探测与提示」，不实现任何按 E 的业务逻辑。
 * 保留 walk-hint 作为兼容探针，承载完整可见文本与 data-interact。
 */
const IDLE_HINT = 'WASD 移动 · Shift 疾走 · 空格跳跃 · C 蹲下 · V / ESC 返回'
const DEGRADED_HINT = 'WASD 移动 · 按住鼠标拖拽转视角 · V / ESC 返回'
/** §306 港区只有玩家视角：没有「V / ESC 返回俯瞰」，鼠标靠点击画面锁定 */
const PORT_IDLE_HINT = 'WASD 移动 · Shift 疾走 · 空格跳跃 · C 蹲下 · 点击画面锁定鼠标视角'
const PORT_DEGRADED_HINT = 'WASD 移动 · 点击画面锁定鼠标视角'
/** §BI EVA 舱外行走键位（EvaView：WASD 平移、空格上升、Shift 下降、F 回舱） */
const EVA_IDLE_HINT = 'WASD 平移 · 空格上升 · Shift 下降 · F 回舱'
const EVA_DEGRADED_HINT = 'WASD 平移 · 空格上升 · Shift 下降 · F 回舱 · 点击画面锁定鼠标视角'

interface Props {
  interact: boolean
  label: string | null
  degraded: boolean
  /** 射线命中的距离，仅用于文本展示，不参与任何逻辑判定 */
  hitDistance?: number
  /** S0：该标签已登记设施档案，按 E 有真实动作（追加提示，不改既有「按 E 交互」判据） */
  info?: boolean
  /** §306 港区视图：换成不含「V / ESC 返回」的提示文案 */
  portView?: boolean
  /** §BI EVA 舱外行走：换成太空平移键位提示（WASD / 空格 / Shift / F 回舱） */
  evaView?: boolean
  /**
   * 准星信息面板当前可见（由 WalkReticle 按同一解析口径判定）：
   * 面板占住准星右侧（x=50%+96px 起）并垂直居中，提示条（top=50%+46px）会压在面板左下部。
   *   · 有标签的交互提示 → 下移到面板底边之下（top=50%+160px），按键指引不丢；
   *   · 无标签的常驻键位提示 → 淡出，把画面让给面板（准星移开后自动恢复）。
   */
  panelOpen?: boolean
}

export default function InteractPrompt({ interact, label, degraded, hitDistance, info, portView = false, evaView = false, panelOpen = false }: Props) {
  const flag = interact ? 'true' : 'false'
  const idleHint = evaView ? EVA_IDLE_HINT : portView ? PORT_IDLE_HINT : IDLE_HINT
  const degradedHint = evaView ? EVA_DEGRADED_HINT : portView ? PORT_DEGRADED_HINT : DEGRADED_HINT
  const hidden = panelOpen && !label
  const raised = panelOpen && !!label

  return (
    <div
      data-testid="walk-interact-prompt"
      data-interact={flag}
      data-panel-open={panelOpen ? 'true' : 'false'}
      className={`pointer-events-none absolute left-1/2 ${raised ? 'top-[calc(50%+160px)]' : 'top-[calc(50%+46px)]'} max-w-[min(680px,calc(100vw-32px))] -translate-x-1/2 rounded border border-accent-2/33 bg-surface-2/80 backdrop-blur-sm transition-[top,opacity] duration-150 ${hidden ? 'opacity-0' : 'opacity-100'}`}
      aria-live="polite"
    >
      <span
        data-testid="walk-hint"
        data-interact={flag}
        className="flex items-center gap-2 px-3 py-1.5"
      >
        {label ? (
          <>
            <span
              className="rounded px-1.5 py-0.5 font-mono-num text-xs leading-none text-surface-2"
              style={{ background: interact ? 'var(--color-ok)' : 'var(--color-gold)' }}
            >
              {interact ? 'E' : '!'}
            </span>
            <span className="whitespace-nowrap text-[12px] tracking-[0.12em] text-ink">
              {label}
              {interact ? ` (按 E 交互${info ? ' · 查看设施档案' : ''})` : ''}
              {hitDistance !== undefined ? ` · ${hitDistance.toFixed(1)}m` : ''}
            </span>
          </>
        ) : (
          <span className="whitespace-nowrap text-xs tracking-[0.14em] text-ink-dim">
            {degraded ? degradedHint : idleHint}
          </span>
        )}
      </span>
    </div>
  )
}
