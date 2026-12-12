/**
 * AnimatedNumber（互动效果优化 · Juice #2：数字跳动）
 * ---------------------------------------------------------------------------
 * 资源/数值变化时不再生硬跳变，而是极短的滚动（rAF 补间）+ 大变化时的弹跳。
 *
 * · 滚动：useTweenText 的指数趋近（tau 190ms），整数格式下每秒最多刷新几次；
 * · 弹跳：变化幅度 >= max(bumpThreshold, |旧值|×5%) 时给数字一次 320ms 的
 *   scale 弹跳（CSS 动画 num-pop，仅 transform，不动 layout）；
 *   日常每 tick 的 ±1 级产出**不弹**（否则数字永远在抖），只在
 *   建造扣费/任务奖励/发射结算这类离散跳变时弹；
 * · prefers-reduced-motion：不补间不弹跳，直接显示目标值。
 *
 * 用法：<AnimatedNumber value={resources.credits} format={(n) => Math.floor(n).toString()} />
 */

import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { useTweenText } from './tween'

export interface AnimatedNumberProps {
  value: number
  /** 显示格式化（默认四舍五入整数） */
  format?: (n: number) => string
  /** 触发弹跳的最小绝对变化量（会与 5% 相对阈值取大），默认 2 */
  bumpThreshold?: number
  className?: string
  style?: CSSProperties
}

const defaultFormat = (n: number) => Math.round(n).toString()

export default function AnimatedNumber({
  value,
  format = defaultFormat,
  bumpThreshold = 2,
  className = '',
  style,
}: AnimatedNumberProps) {
  const text = useTweenText(value, format, { tau: 190, epsilon: 0.5 })
  const spanRef = useRef<HTMLSpanElement | null>(null)
  const prevRef = useRef(value)
  const [bump, setBump] = useState(0)

  // 弹跳判定：只看「本次目标值 vs 上次目标值」，不看补间中间帧
  useEffect(() => {
    const prev = prevRef.current
    prevRef.current = value
    const delta = Math.abs(value - prev)
    if (delta < Math.max(bumpThreshold, Math.abs(prev) * 0.05)) return
    if (
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return
    }
    setBump((b) => b + 1)
  }, [value, bumpThreshold])

  // 拔掉再插回 class 强制重启动画（同名动画只播一次）
  useEffect(() => {
    if (bump === 0) return
    const el = spanRef.current
    if (!el) return
    el.classList.remove('num-pop')
    void el.offsetWidth // 触发一次重排以重置动画时间线
    el.classList.add('num-pop')
  }, [bump])

  return (
    <span ref={spanRef} className={`anim-num ${className}`.trim()} style={style}>
      {text}
    </span>
  )
}
