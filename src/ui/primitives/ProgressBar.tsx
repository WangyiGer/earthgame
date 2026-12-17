/**
 * ProgressBar：统一进度条原语（资源容量条 / 装载条 / 推力条 / 建造进度）
 * 用 width 过渡 + role=progressbar 让读屏器可读；tone 映射语义色令牌。
 */
import { cx } from './cx'

export type ProgressTone = 'accent' | 'gold' | 'ok' | 'warn' | 'danger'

const FILL: Record<ProgressTone, string> = {
  accent: 'bg-gradient-to-r from-accent-deep to-accent',
  gold: 'bg-gradient-to-r from-amber to-gold',
  ok: 'bg-ok',
  warn: 'bg-amber',
  danger: 'bg-danger',
}

export interface ProgressBarProps {
  /** 0..1 */
  value: number
  tone?: ProgressTone
  /** 满格提醒（资源接近上限时脉冲） */
  pulse?: boolean
  className?: string
  trackClassName?: string
  label?: string
}

export function ProgressBar({
  value,
  tone = 'accent',
  pulse = false,
  className,
  trackClassName,
  label,
}: ProgressBarProps) {
  const pct = Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0)) * 100
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(pct)}
      className={cx('h-1.5 w-full overflow-hidden rounded-full bg-black/45', trackClassName, className)}
    >
      <div
        className={cx('h-full rounded-full transition-[width] duration-300 ease-out', FILL[tone], pulse && 'animate-pulse')}
        style={{ width: `${pct}%` }}
      />
    </div>
  )
}