/**
 * S1 · WALK 按 E 查看设施档案（期 1 编排层）
 * ================================================================
 * 用户实玩反馈「大多数交互场景都没有用」：`WalkInteractProbe` 文件头明写
 * 「只探测，不实现任何按 E 业务逻辑」，12+ 个标签准星扫到只有名字、按 E 无反应。
 *
 * 设计约束（避免动 5 星重构在途的核心文件）：
 * - **不改** `FirstPersonController.tsx` 的 INTERACTIONS 表与 E 键分支；
 *   本层是独立增量，只在「原生交互未命中」时接管 E 键。
 * - **不写** zustand、不碰存档、不改玩法流程；开合全在组件本地 state。
 * - 原生交互优先：`playerPrompt` 以 `[E]` 开头时直接让路，登舰/气闸/全息台照旧。
 * - 未登记进 `interactCatalog` 的标签不响应，避免「按 E 有提示却没动作」。
 *   S1 已把源码里 15 个唯一标签全量登记；该兜底仍保留给今后新增的可交互物，
 *   配套 `e2e-s0-interact.mjs` B0 组覆盖率量具，漏登记会直接变红。
 */
import { useEffect, useRef, useState } from 'react'
import { useGame } from '../store/useStore'
import { walkInteractBus } from '../lib/walkInteractBus'
import { playSound } from '../audio/sound'
import { lookupInteract } from './interactCatalog'
import FacilityInfoCard from './FacilityInfoCard'

const MOVE_CODES = new Set([
  'KeyW', 'KeyA', 'KeyS', 'KeyD',
  'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
  'Space', 'ShiftLeft', 'ShiftRight',
])

export default function WalkInteractLayer() {
  const mode = useGame((s) => s.cameraMode)
  const [openLabel, setOpenLabel] = useState<string | null>(null)
  // ref 与 state 同步，保证 keydown 回调（挂载一次）读到的是最新开合状态
  const openRef = useRef<string | null>(null)

  const close = () => {
    openRef.current = null
    setOpenLabel(null)
  }

  useEffect(() => {
    if (mode !== 'WALK') close()
  }, [mode])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat) return
      if (useGame.getState().cameraMode !== 'WALK') return

      // 走动即收起档案，保持第一人称视野干净
      if (MOVE_CODES.has(e.code)) {
        if (openRef.current) close()
        return
      }
      if (e.code !== 'KeyE') return

      // 已打开：再按 E 关闭（不阻止冒泡，原生 E 交互仍照常执行）
      if (openRef.current) {
        close()
        playSound('click')
        return
      }

      // 原生交互（登舰 / 气闸 / 全息台）优先，避免一次按键同时触发两套动作
      const prompt = useGame.getState().playerPrompt
      if (typeof prompt === 'string' && prompt.startsWith('[E]')) return

      const info = lookupInteract(walkInteractBus.getSnapshot()?.label)
      if (!info) return
      openRef.current = info.label
      setOpenLabel(info.label)
      playSound(info.sound)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  if (mode !== 'WALK' || !openLabel) return null
  const info = lookupInteract(openLabel)
  return info ? <FacilityInfoCard info={info} /> : null
}
