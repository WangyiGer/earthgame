/**
 * 极小 requestAnimationFrame 补间工具（互动效果优化）
 * ---------------------------------------------------------------------------
 * 只做一件事：把「瞬间跳变的数值」补成「平滑滚动的数值」。
 * 不引任何第三方动画库（禁止新依赖），只用 rAF + 帧率无关的指数趋近：
 *
 *     next = cur + (target - cur) * (1 - exp(-dt / tau))
 *
 * tau 越小跟得越快（默认 200ms 级）；|target - cur| <= epsilon 后贴齐目标并
 * **停止续帧**，静止时不占 rAF。尊重 prefers-reduced-motion：直接跳变。
 *
 * 只允许用于 transform / opacity / 文本内容类的小动画，不做 layout 动画。
 */

import { useEffect, useRef, useState } from 'react'

export interface TweenOptions {
  /** 时间常数（ms）：越小越灵敏，默认 200 */
  tau?: number
  /** 收敛阈值：|target - cur| <= epsilon 视为完成，默认 0.5 */
  epsilon?: number
}

/** 是否开启了系统「减弱动态效果」 */
export function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  )
}

/**
 * 底层补间：cur 从 from 指数趋近 to，每帧回调 onFrame(current)。
 * @returns cancel 函数（组件卸载 / 目标再次变化时调用）
 */
export function tweenValue(
  from: number,
  to: number,
  onFrame: (v: number) => void,
  opts: TweenOptions = {},
): () => void {
  const { tau = 200, epsilon = 0.5 } = opts
  if (prefersReducedMotion() || Math.abs(to - from) <= epsilon) {
    onFrame(to)
    return () => {}
  }
  let raf = 0
  let last = 0
  let cur = from
  const step = (now: number) => {
    const dt = last === 0 ? 16 : Math.min(120, now - last)
    last = now
    const diff = to - cur
    if (Math.abs(diff) <= epsilon) {
      onFrame(to)
      return // 收敛：不再续帧
    }
    cur += diff * (1 - Math.exp(-dt / tau))
    onFrame(cur)
    raf = requestAnimationFrame(step)
  }
  raf = requestAnimationFrame(step)
  return () => cancelAnimationFrame(raf)
}

/**
 * React hook 版：返回补间过程中的**格式化文本**。
 * 与逐帧 setState 的常规做法不同：只有格式化结果变化时才触发渲染
 * （资源数字 250ms 一跳，逐帧渲染会白烧 CPU；整数格式下每秒最多渲染 1-2 次）。
 */
export function useTweenText(
  target: number,
  format: (n: number) => string,
  opts: TweenOptions = {},
): string {
  const { tau = 200, epsilon = 0.5 } = opts
  const [text, setText] = useState(() => format(target))
  const textRef = useRef(text)
  const curRef = useRef(target)
  const fmtRef = useRef(format)

  // format 常是内联箭头函数：用 ref 跟随最新闭包，避免 effect 依赖抖动
  useEffect(() => {
    fmtRef.current = format
  })

  useEffect(() => {
    const apply = (v: number) => {
      curRef.current = v
      const t = fmtRef.current(v)
      if (t !== textRef.current) {
        textRef.current = t
        setText(t)
      }
    }
    // 目标变化时从当前显示值继续补间（不从头起跑，连续产出时手感更顺）
    return tweenValue(curRef.current, target, apply, { tau, epsilon })
  }, [target, tau, epsilon])

  return text
}
