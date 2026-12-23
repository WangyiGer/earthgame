import { useGame } from '../store/useStore'
import { BUILDINGS, BUILDING_MAP } from '../game/constants'

/**
 * 第二阶段 HUD：FPS_ACTIVE / FPS_BUILD / MACRO 三种状态各自只显示所属信息。
 * FPS 建造蓝图通过 1-9 选择，避免 PointerLock 状态下再弹可点击 UI。
 *
 * T4-10：WALK 是 cameraMode 叠加层，本组件在 FPS_ACTIVE 下仍会挂载并画一套
 * 建造态准星 / 交互提示条。两个根节点都带 data-walk-hide，由 M3 的
 * body.walk-mode 全局 CSS 统一隐藏，把 WALK 的准星与提示条让给 WalkReticle，
 * 避免双准星、双提示条；纯 CSS 显隐，不动 gameState 逻辑。
 */
export default function PlayerHUD() {
  const started = useGame((s) => s.started)
  const view = useGame((s) => s.view)
  const cameraMode = useGame((s) => s.cameraMode)
  const playerMode = useGame((s) => s.playerMode)
  const gameState = useGame((s) => s.gameState)
  const planet = useGame((s) => s.planet)
  const chapter = useGame((s) => s.chapter)
  const mode = useGame((s) => s.mode)
  const techTree = useGame((s) => s.techTree)
  const buildDefId = useGame((s) => s.buildDefId)
  const ghost = useGame((s) => s.buildGhost)
  const playerPrompt = useGame((s) => s.playerPrompt)

  if (!started || !playerMode || gameState === 'PAUSED' || (view !== 'game' && view !== 'station')) return null
  // 登舰/飞行/换景期间交给过场遮罩与字幕，常规 HUD 全部让位。
  if (
    gameState === 'ROCKET_BOARDING' ||
    gameState === 'ROCKET_FLIGHT' ||
    gameState === 'ROCKET_COCKPIT' ||
    gameState === 'ROCKET_APPROACH' ||
    gameState === 'ROCKET_DOCKING' ||
    gameState === 'SCENE_TRANSITION'
  )
    return null

  // 地球只保留轨道/行星视角（view='game'）：不渲染第一人称准星与 WASD 操作提示，
  // 避免在万机喷流地球全貌上出现"FPS_ACTIVE · FIRST PERSON"这种误导性 HUD。
  if (view === 'game' && planet === 'earth') return null

  // 空间站到站镜头（ORBIT，还没按 V 进入第一人称）：不渲染「FPS_ACTIVE · FIRST PERSON」面板 ——
  // 站内没有建造/挖掘，且此刻镜头是到站机位不是玩家视角；入口由右下角「进入行走 · V」承担。
  if (view === 'station' && cameraMode !== 'WALK') return null

  if (gameState === 'MACRO') {
    // 阶段 CS：原顶部 top-[104px] 横幅会压住 CenterHud（top-[96px] 的章节任务卡/设施告警/事件条）。
    // 合并进底部 MAP CONTROLS 卡片（底部中央无任何上层卡片），彻底消除宏观视角顶部遮挡。
    return (
      <div data-walk-hide className="absolute inset-0 z-20 pointer-events-none select-none">
        <div data-testid="macro-banner" className="absolute left-1/2 bottom-8 -translate-x-1/2 holo-panel holo-cut px-5 py-2 text-center">
          <div className="flex items-center justify-center gap-2 text-xs tracking-[0.22em] text-accent-2">
            <span>MACRO OBSERVATION</span>
            <span className="text-ink-faint">·</span>
            <span className="tracking-[0.1em] text-white/90">宏观观察 · 玩家位置已冻结</span>
          </div>
          <div className="mt-1 text-xs text-ink-dim">
            <span className="mr-2 tracking-[0.2em] text-accent-2/80">MAP CONTROLS</span>
            右键拖拽平移 · 中键拖拽旋转 · 滚轮缩放 · 按 M 返回第一人称
          </div>
        </div>
      </div>
    )
  }

  const build = gameState === 'FPS_BUILD'
  const unlockedChapter = mode === 'sandbox' ? 7 : chapter
  const options = BUILDINGS.filter(
    (b) =>
      b.planet === planet &&
      b.unlockChapter <= unlockedChapter &&
      (!b.requiresTech || techTree.unlockedTechs.includes(b.requiresTech)),
  ).slice(0, 9)
  const def = buildDefId ? BUILDING_MAP[buildDefId] : null
  const crosshairColor = build && ghost ? (ghost.valid ? 'var(--color-ok)' : 'var(--color-danger)') : 'var(--color-ink)'
  const promptText = gameState === 'FPS_ACTIVE' && playerPrompt ? playerPrompt.replace(/^\[E\]\s*/, '') : null

  return (
    <div data-walk-hide className="absolute inset-0 z-20 pointer-events-none select-none">
      {/* 准星：建造模式按 Ghost 合法性变绿/红 */}
      <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-5 h-5">
        <div className="absolute left-1/2 top-0 bottom-0 w-px" style={{ background: crosshairColor, opacity: 0.9 }} />
        <div className="absolute top-1/2 left-0 right-0 h-px" style={{ background: crosshairColor, opacity: 0.9 }} />
        <div
          className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-2 h-2 rounded-full border"
          style={{ borderColor: crosshairColor, boxShadow: `0 0 6px ${crosshairColor}` }}
        />
      </div>

      {promptText && (
        <div
          data-testid="interact-prompt"
          className="absolute left-1/2 top-[calc(50%+44px)] -translate-x-1/2 flex items-center gap-2 rounded border border-accent-2/33 bg-surface-2/80 px-3 py-1.5 backdrop-blur-sm"
        >
          <span className="font-mono-num text-xs leading-none text-surface-2 bg-accent-2 rounded px-1.5 py-0.5">E</span>
          <span className="text-[12px] tracking-[0.12em] text-ink whitespace-nowrap">{promptText}</span>
        </div>
      )}

      <div className="absolute left-4 bottom-5 holo-panel holo-cut px-3.5 py-2">
        <div className="text-xs tracking-[0.3em] text-accent">
          {build ? 'FPS_BUILD · CONSTRUCTION' : 'FPS_ACTIVE · FIRST PERSON'}
        </div>
        <div className="text-xs text-ink-dim mt-1 tracking-[0.08em]">
          {build
            ? '1-9 选蓝图 · 左键/F 建造 · B 退出建造 · M 宏观 · ESC 暂停'
            : view === 'station'
              ? 'WASD 移动 · 鼠标观察 · E 交互 · V / ESC 返回俯瞰'
              : 'WASD 移动 · 鼠标观察 · B 建造 · F 挖掘（按住连续） · Tab 地图 · ESC 暂停'}
        </div>
        {build && def && (
          <div className="text-xs text-gold mt-1">
            {def.name} · ₵{def.cost.credits ?? 0} · 合金{def.cost.alloy ?? 0}
          </div>
        )}
      </div>

      {build && (
        <div className="absolute right-4 top-[104px] w-[250px] holo-panel holo-cut scanlines px-3 py-2.5">
          <div className="holo-title pb-1.5 border-b border-accent/13">CONSTRUCTION · 1-9</div>
          <div className="space-y-1 mt-1.5">
            {options.map((b, i) => {
              const selected = buildDefId === b.id
              return (
                <div
                  key={b.id}
                  className={`flex items-center gap-2 rounded px-1.5 py-1 ${selected ? 'bg-accent/12 text-white' : 'text-ink-dim'}`}
                >
                  <span className={`font-mono-num text-xs w-4 ${selected ? 'text-ok' : 'text-ink-faint'}`}>[{i + 1}]</span>
                  <span className="text-xs flex-1">{b.name}</span>
                  <span className="font-mono-num text-xs text-gold">₵{b.cost.credits ?? 0}</span>
                </div>
              )
            })}
          </div>
          {!options.length && <div className="text-xs text-danger py-2">当前章节暂无可建蓝图</div>}
        </div>
      )}
    </div>
  )
}
