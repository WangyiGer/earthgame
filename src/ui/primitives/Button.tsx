/**
 * Button：统一按钮原语（在 .holo-btn 组件层之上给尺寸 / 变体 / 图标位）。
 * 变体：primary（青蓝）/ ghost（透明描边）/ gold（金）/ danger（红）/ dark（深玻璃底，亮背景上可读）
 */
import type { ButtonHTMLAttributes } from 'react'
import { cx } from './cx'

export type ButtonVariant = 'primary' | 'ghost' | 'gold' | 'danger' | 'dark'
export type ButtonSize = 'sm' | 'md' | 'lg'

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant
  size?: ButtonSize
  active?: boolean
}

const SIZE: Record<ButtonSize, string> = {
  sm: 'h-8 px-2.5 text-xs tracking-[0.1em]',
  md: 'h-10 px-3.5 text-[13px] tracking-[0.12em]',
  lg: 'h-12 px-4 text-sm tracking-[0.14em]',
}

const VARIANT: Record<ButtonVariant, string> = {
  primary: '',
  ghost: 'bg-transparent',
  gold: 'holo-btn-gold',
  danger: 'holo-btn-danger',
  dark: 'holo-btn-dark',
}

export function Button({
  variant = 'primary',
  size = 'md',
  active = false,
  className,
  children,
  type = 'button',
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      className={cx(
        'holo-btn inline-flex select-none items-center justify-center gap-1.5 rounded font-semibold',
        SIZE[size],
        VARIANT[variant],
        active && 'active',
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  )
}