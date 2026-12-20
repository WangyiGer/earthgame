/**
 * 高危红色 Vignette 呼吸灯桥（互动效果优化 · Juice #3）
 * ---------------------------------------------------------------------------
 * 订阅 store，把「危险状态」翻译成屏幕边缘红色渐变呼吸效果：
 *   高危（陨石预警/来袭、设施受损）→ 快速深呼吸（1.7s，边缘更红）
 *   中危（电力赤字、发动机过热）   → 慢速浅呼吸（2.6s）
 * 状态解除后 600ms 淡出（外层 opacity 过渡），不会闪断。
 *
 * 判定全部在桥接层做（不进 store、不改 game/）：
 *   · 陨石：eventWarnings / activeEvents 里存在 id === 'meteor_rain'（与 SoundBridge 同口径）
 *   · 受损：任一 facility.damaged
 *   · 电力赤字：蓄电池见底（resources.power <= 0.01）且仍有耗电设施在役
 *   · 过热：game/events 的纯函数 overheatStatus(state).active
 *
 * 防抖：中危亮灯带 1.2s 延迟（月夜↔月昼换相时蓄电池在 0 附近抖动不闪屏），
 * 高危立即亮；灭灯带 600ms 延迟 + CSS 0.7s 淡出。
 * 动画只用 opacity/transform，pointer-events-none + aria-hidden，截屏断言安全。
 */

import { useEffect, useState } from 'react'
import { useGame } from '../../store/useStore'
import { overheatStatus } from '../../game/events'
import { BUILDING_MAP } from '../../game/constants'
import { inRocketSequence } from '../../game/viewMachine'
import { isCompleted } from '../hudHelpers'

type DangerLevel = 'mid' | 'high'

interface DangerState {
  on: boolean
  level: DangerLevel
}

const OFF: DangerState = { on: false, level: 'mid' }

/** 危险状态纯判定（订阅回调里调用，代价 O(设施数)，可忽略） */
function evaluate(s: ReturnType<typeof useGame.getState>): DangerState {
  if (!s.started || s.view !== 'game') return OFF
  // 沙盒模式固定 power=0（buildState('sandbox')）且事件关闭，没有电力赤字语义；
  // 若不在这里截断，月面外景会一直挂着四角红晕，污染天空/地形判断。
  if (s.mode === 'sandbox') return OFF
  // §BI 坐火箭过场（登舰 / 飞行 / 座舱 / EVA 舱外行走 / 交会 / 对接 / 换景）：
  // 电影镜头期间危险渐晕不适用 —— 红色四角会污染座舱舷窗与太空背景
  // （§201 只排除了交会/对接/座舱三态，bh-verify s3 显示出舱 EVA 时整屏红晕）。
  if (inRocketSequence(s.gameState)) return OFF

  const meteor =
    s.eventWarnings.some((w) => w.id === 'meteor_rain') ||
    s.activeEvents.some((e) => e.id === 'meteor_rain')
  // §202d 星球上下文：危险语义跟随当前视角星球——地球视角不读月面设施受损
  const curPlanet = s.planet
  const damaged = s.facilities.some((f) => f.damaged && (!f.planet || f.planet === curPlanet))
  if (meteor || damaged) return { on: true, level: 'high' }

  // N-02 地月电池解耦：按当前视角星球取对应电池库（power=月球 / powerEarth=地球），
  // 且耗电设施也按星球过滤，避免异星缺电误亮红晕。
  const bank = s.planet === 'earth' ? s.resources.powerEarth : s.resources.power
  const powerDeficit =
    bank <= 0.01 &&
    s.facilities.some((f) => {
      const def = BUILDING_MAP[f.defId]
      return !!def && def.planet === s.planet && def.power > 0 && !f.damaged && isCompleted(f)
    })
  if (powerDeficit || overheatStatus(s).active) return { on: true, level: 'mid' }

  return OFF
}

export default function DangerVignette() {
  const [danger, setDanger] = useState<DangerState>(OFF)

  useEffect(() => {
    let current: DangerState = OFF
    let onTimer = 0
    let offTimer = 0

    const sync = (raw: DangerState) => {
      if (raw.on) {
        window.clearTimeout(offTimer)
        if (current.on && current.level === raw.level) return
        window.clearTimeout(onTimer)
        // 高危立即亮；中危防抖 1.2s，避免电力在 0 附近抖动时闪屏
        const delay = raw.level === 'high' ? 0 : 1200
        onTimer = window.setTimeout(() => {
          current = raw
          setDanger(raw)
        }, delay)
      } else {
        window.clearTimeout(onTimer)
        if (!current.on) return
        window.clearTimeout(offTimer)
        offTimer = window.setTimeout(() => {
          current = OFF
          setDanger(OFF)
        }, 600)
      }
    }

    sync(evaluate(useGame.getState()))
    const unsub = useGame.subscribe((s) => sync(evaluate(s)))

    return () => {
      unsub()
      window.clearTimeout(onTimer)
      window.clearTimeout(offTimer)
    }
  }, [])

  return (
    <div
      data-testid="danger-vignette"
      aria-hidden
      className={`danger-vignette${danger.on ? ' is-on' : ''}${
        danger.level === 'high' ? ' danger-vignette-high' : ''
      }`}
    >
      <div className="danger-vignette-core" />
    </div>
  )
}
