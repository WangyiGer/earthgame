/** Stat：标签 + 等宽数字的读数块（资源条 / 统计 / 结算画面通用） */
import type { ReactNode } from 'react'
import { cx } from './cx'

export type StatTone = 'ink' | 'gold' | 'accent' | 'warn' | 'ok' | 'danger'

const TONE: Record<StatTone, string> = {
  ink: 'text-ink',
  gold: 'text-gold-2',
  accent: 'text-accent',
  warn: 'text-amber',
  ok: 'text-ok',
  danger: 'text-danger',
}

export function Stat({
  label,
  value,
  tone = 'ink',
  hint,
  className,
}: {
  label: ReactNode
  value: ReactNode
  tone?: StatTone
  hint?: ReactNode
  className?: string
}) {
  return (
    <div className={cx('flex flex-col gap-1', className)}>
      <span className="text-xs tracking-[0.1em] text-ink-muted">{label}</span>
      <span className={cx('font-mono-num text-base font-bold leading-none', TONE[tone])}>{value}</span>
      {hint ? <span className="text-xs text-ink-faint">{hint}</span> : null}
    </div>
  )
}