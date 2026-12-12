/**
 * 资源增量青色飘字桥（互动效果优化 · Juice #1）
 * ---------------------------------------------------------------------------
 * 与 SoundBridge 同款「订阅桥接」：只订阅 store 的资源变化，把「资源增加」翻译成
 * 「HUD 资源数字处向上飘出 +N 青色小字」。UI 特效逻辑不进 store。
 *
 * 手感与性能策略（防刷屏 / 防泄漏）：
 *   · 每 FLUSH_MS(850ms) 汇总一次净增量，>= 0.5 才飘一条 "+N"；
 *     而不是每个 250ms 经济 tick 飘一条碎数字；
 *   · 同屏最多 MAX_FLOATS(12) 条，超出丢最旧（数组有上限，不无限增长）；
 *   · 每条 LIFE_MS(1.25s) 后由定时器移除；
 *   · 只飘**增量**（资源减少不飘——警告红字由 EventStrip / DangerVignette 负责）；
 *   · 订阅回调只做 7 个数的减法（微秒级），渲染全部收敛在 flush 里。
 *
 * 定位：以 TopBar 资源格上的 `data-res-anchor={key}` 为锚点，spawn 瞬间取一次
 * getBoundingClientRect；锚点不在（飞行/过场中 TopBar 卸载）就静默丢弃本轮增量。
 */

import { useEffect, useRef, useState } from 'react'
import { useGame } from '../../store/useStore'
import type { ResourceKey } from '../../game/types'

const RES_KEYS: ResourceKey[] = ['power', 'he3', 'water', 'alloy', 'components', 'crew', 'credits']
const FLUSH_MS = 850
const MAX_FLOATS = 12
const LIFE_MS = 1250
const MIN_ACC = 0.5

interface FloatItem {
  id: number
  text: string
  x: number
  y: number
}

export default function ResourceFloaters() {
  const [floats, setFloats] = useState<FloatItem[]>([])
  const accRef = useRef<Record<ResourceKey, number>>({
    power: 0,
    powerEarth: 0,
    he3: 0,
    water: 0,
    alloy: 0,
    components: 0,
    crew: 0,
    credits: 0,
  })
  const seqRef = useRef(1)
  const timersRef = useRef<number[]>([])

  useEffect(() => {
    // 1) 订阅桥：累积净增量（不做任何渲染）
    const unsub = useGame.subscribe((s, p) => {
      if (s.resources === p.resources) return
      if (!s.started) return
      const acc = accRef.current
      for (const k of RES_KEYS) {
        const delta = s.resources[k] - p.resources[k]
        if (delta > 0.05) acc[k] += delta
      }
    })

    // 2) 定频结算：一次 tick 出一批飘字
    const flush = () => {
      const acc = accRef.current
      const items: FloatItem[] = []
      for (const k of RES_KEYS) {
        const v = acc[k]
        acc[k] = 0
        if (v < MIN_ACC) continue
        const anchor = document.querySelector<HTMLElement>(`[data-res-anchor="${k}"]`)
        if (!anchor) continue // HUD 资源条不可见（过场/飞行）：丢弃本轮，不乱飘
        const r = anchor.getBoundingClientRect()
        items.push({
          id: seqRef.current++,
          text: `+${Math.round(v)}`,
          x: r.left + r.width / 2,
          y: r.top + r.height * 0.3,
        })
      }
      if (!items.length) return
      setFloats((prev) => [...prev, ...items].slice(-MAX_FLOATS))
      for (const it of items) {
        const t = window.setTimeout(() => {
          setFloats((prev) => prev.filter((f) => f.id !== it.id))
        }, LIFE_MS)
        timersRef.current.push(t)
      }
    }
    const iv = window.setInterval(flush, FLUSH_MS)

    return () => {
      unsub()
      window.clearInterval(iv)
      for (const t of timersRef.current) window.clearTimeout(t)
      timersRef.current = []
    }
  }, [])

  if (!floats.length) return null

  return (
    <div className="pointer-events-none absolute inset-0 z-[30]" aria-hidden>
      {floats.map((f) => (
        <span key={f.id} className="float-text" style={{ left: f.x, top: f.y }}>
          {f.text}
        </span>
      ))}
    </div>
  )
}
