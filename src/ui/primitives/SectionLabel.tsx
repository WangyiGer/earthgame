/**
 * SectionLabel：区块标题（中文主标 + 可选右侧提示）
 * 设计约定：不再用「全大写英文 eyebrow」当默认标题；英文只做辅助 hint 且字号 ≥12px。
 */
import type { ReactNode } from 'react'
import { cx } from './cx'

export interface SectionLabelProps {
  children: ReactNode
  hint?: ReactNode
  className?: string
  tone?: 'accent' | 'gold' | 'ink'
}

const TONE = {
  accent: 'text-accent-2',
  gold: 'text-gold',
  ink: 'text-ink',
} as const

export function SectionLabel({ children, hint, className, tone = 'accent' }: SectionLabelProps) {
  return (
    <div className={cx('flex items-baseline justify-between gap-2', className)}>
      <span className={cx('text-xs font-semibold tracking-[0.14em]', TONE[tone])}>{children}</span>
      {hint ? <span className="text-xs tracking-[0.06em] text-ink-faint">{hint}</span> : null}
    </div>
  )
}