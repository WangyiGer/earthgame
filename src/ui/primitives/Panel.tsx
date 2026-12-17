/**
 * Panel：统一面板原语（替代各屏手拼 holo-panel holo-cut holo-corner scanlines …）
 * tone: glass（默认全息玻璃）/ gold（金边强调）/ solid（不透明深底，放在亮背景上）
 */
import type { HTMLAttributes } from 'react'
import { cx } from './cx'

export type PanelTone = 'glass' | 'gold' | 'solid'

export interface PanelProps extends HTMLAttributes<HTMLDivElement> {
  tone?: PanelTone
  cut?: boolean
  corner?: boolean
  scanlines?: boolean
}

const TONE: Record<PanelTone, string> = {
  glass: '',
  gold: 'holo-panel-gold',
  solid: 'bg-surface/95 backdrop-blur-sm',
}

export function Panel({
  tone = 'glass',
  cut = false,
  corner = false,
  scanlines = false,
  className,
  children,
  ...rest
}: PanelProps) {
  return (
    <div
      className={cx(
        'holo-panel',
        TONE[tone],
        cut && 'holo-cut',
        corner && 'holo-corner',
        scanlines && 'scanlines',
        className,
      )}
      {...rest}
    >
      {children}
    </div>
  )
}