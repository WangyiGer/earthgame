/** Tag：小型状态徽标（语义色描边 + 半透明底） */
import type { ReactNode } from 'react'
import { cx } from './cx'

export type TagTone = 'accent' | 'gold' | 'warn' | 'ok' | 'danger' | 'neutral'

const TONE: Record<TagTone, string> = {
  accent: 'border-accent/35 bg-accent/10 text-accent-2',
  gold: 'border-gold/40 bg-gold/10 text-gold-2',
  warn: 'border-warn/45 bg-warn/10 text-amber',
  ok: 'border-ok/35 bg-ok/10 text-ok',
  danger: 'border-danger/40 bg-danger/10 text-danger',
  neutral: 'border-line bg-white/5 text-ink-muted',
}

export function Tag({
  children,
  tone = 'accent',
  className,
}: {
  children: ReactNode
  tone?: TagTone
  className?: string
}) {
  return (
    <span
      className={cx(
        'inline-flex items-center gap-1 rounded-sm border px-1.5 py-0.5 text-xs leading-none tracking-[0.08em]',
        TONE[tone],
        className,
      )}
    >
      {children}
    </span>
  )
}