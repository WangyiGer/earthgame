import { useEffect, useRef, useState } from 'react'
import { useGame } from '../store/useStore'
import { STORAGE_KEYS } from '../persistence'
import { inRocketSequence } from '../game/viewMachine'

/**
 * 首次突发事件引导浮层（C1 新手引导延伸 · 教学分步化）
 * ----------------------------------------------------------------
 * 战役模式第一次出现事件预警/激活事件时弹出一次：解释顶部预警条、
 * 防御手段、应急维修与事件开关。任意点击或 14s 后自动收起；
 * localStorage 记忆只弹一次（eg-event-tutorial-v1）。
 */
const FLAG = STORAGE_KEYS.eventTutorial
const ROWS: [string, string][] = [
  ['预警条', '顶部红色/琥珀条 = 突发事件，倒计时与「建议」会提前给出'],
  ['防御', '磁层护盾拦陨石 · 散热塔压发动机过热 · 按建议扩建可减损'],
  ['维修', '受损设施点击后应急维修（合金+信用点），损失不会锁档'],
  ['开关', '不想被打断？在系统面板可随时关闭事件（沙盒默认关闭）'],
]

export default function EventTutorial() {
  const started = useGame((s) => s.started)
  const view = useGame((s) => s.view)
  const mode = useGame((s) => s.mode)
  const gameState = useGame((s) => s.gameState)
  const eventWarnings = useGame((s) => s.eventWarnings)
  const activeEvents = useGame((s) => s.activeEvents)
  const [dismissed, setDismissed] = useState(() => localStorage.getItem(FLAG) === '1')
  const [show, setShow] = useState(false)
  const fired = useRef(false)

  // 首次出现预警或激活事件 → 弹一次（战役模式限定；沙盒无事件）
  useEffect(() => {
    if (!started || view !== 'game' || mode !== 'campaign') return
    if (dismissed || fired.current) return
    // §BI 坐火箭过场期间不弹（浮层会压在座舱/对接镜头上）；回到月面后 gameState 变化会重跑本 effect 再弹
    if (inRocketSequence(gameState)) return
    if (eventWarnings.length > 0 || activeEvents.length > 0) {
      fired.current = true
      setShow(true)
    }
  }, [started, view, mode, dismissed, gameState, eventWarnings.length, activeEvents.length])

  // 自动收起：14s
  useEffect(() => {
    if (!show) return
    const t = window.setTimeout(() => {
      localStorage.setItem(FLAG, '1')
      setShow(false)
    }, 14000)
    return () => window.clearTimeout(t)
  }, [show])

  const close = () => {
    localStorage.setItem(FLAG, '1')
    setDismissed(true)
    setShow(false)
  }

  if (!show || inRocketSequence(gameState)) return null
  return (
    <div
      data-testid="event-tutorial"
      className="pointer-events-auto fixed inset-x-0 bottom-32 z-40 mx-auto w-[440px] cursor-pointer rounded-lg border border-amber/45 bg-surface/95 p-4 backdrop-blur-sm"
      onClick={close}
    >
      <div className="mb-2 flex items-center justify-between">
        <span className="text-xs font-bold tracking-[0.3em] text-amber">EVENT ALERT · 突发事件</span>
        <span className="text-xs text-gold-2/70">点击任意处关闭 · 只显示一次</span>
      </div>
      <div className="space-y-1.5">
        {ROWS.map(([k, v]) => (
          <div key={k} className="flex items-start gap-2 text-xs">
            <span className="mt-[1px] min-w-[52px] shrink-0 rounded border border-amber/50 bg-amber/15 px-1.5 py-0.5 text-center font-bold text-gold">
              {k}
            </span>
            <span className="text-gold-2">{v}</span>
          </div>
        ))}
      </div>
    </div>
  )
}
