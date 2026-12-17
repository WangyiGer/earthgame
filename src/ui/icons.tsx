/**
 * 内联 SVG 图标集（重构阶段 2）
 * ==================================================================
 * 取代散落在 UI 里的 emoji 图标（⚓ ▲ ↩ ◈ ☾ ⊕ ⚙ ✦ ⓘ …）：
 * 统一 24×24 视窗、1.6 描边、currentColor 跟随语义色，零外部依赖、零 emoji 字体差异。
 * 用法：<Icon name="anchor" className="h-4 w-4" />
 */
import type { ReactNode, SVGProps } from 'react'

export type IconName =
  | 'moon'
  | 'earth'
  | 'anchor'
  | 'cube'
  | 'sparkle'
  | 'info'
  | 'play'
  | 'pause'
  | 'arrow-left'
  | 'arrow-right'
  | 'arrow-up-right'
  | 'settings'
  | 'build'
  | 'save'
  | 'sound-on'
  | 'sound-off'
  | 'warning'
  | 'check'
  | 'close'
  | 'sun'
  | 'clock'
  | 'rocket'
  | 'chevron-right'
  | 'chevron-down'
  | 'target'

const PATHS: Record<IconName, ReactNode> = {
  moon: <path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5Z" />,
  earth: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18" />
    </>
  ),
  anchor: (
    <>
      <circle cx="12" cy="5" r="2.2" />
      <path d="M12 7.2V21M5 12H2a10 10 0 0 0 20 0h-3M8.5 9.5h7" />
    </>
  ),
  cube: <path d="M12 2.5 21 7.5v9L12 21.5 3 16.5v-9l9-5ZM3 7.5l9 5 9-5M12 12.5v9" />,
  sparkle: <path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3Z" />,
  info: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v6M12 7.5v.5" />
    </>
  ),
  play: <path d="M7 4.5v15l12-7.5-12-7.5Z" />,
  pause: <path d="M8 5v14M16 5v14" />,
  'arrow-left': <path d="M19 12H5M11 6l-6 6 6 6" />,
  'arrow-right': <path d="M5 12h14M13 6l6 6-6 6" />,
  'arrow-up-right': <path d="M7 17 17 7M9 7h8v8" />,
  settings: <path d="M4 7h9M17 7h3M4 12h3M11 12h9M4 17h11M19 17h1M15 5v4M9 10v4M17 15v4" />,
  build: <path d="M14.7 6.3a4 4 0 0 0-5.6 5.6L4 17l3 3 5.1-5.1a4 4 0 0 0 5.6-5.6l-2.5 2.5-2.4-2.4 2.5-2.5Z" />,
  save: (
    <>
      <path d="M5 3h11l3 3v15H5V3Z" />
      <path d="M8 3v5h7V3M8 21v-6h8v6" />
    </>
  ),
  'sound-on': <path d="M4 9.5h3.2L12 5.5v13l-4.8-4H4v-5ZM15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" />,
  'sound-off': <path d="M4 9.5h3.2L12 5.5v13l-4.8-4H4v-5ZM16 9.5l5 5M21 9.5l-5 5" />,
  warning: <path d="M12 3.5 22 20H2L12 3.5ZM12 10v4.5M12 17v.5" />,
  check: <path d="M5 12.5l4.5 4.5L19 7" />,
  close: <path d="M6 6l12 12M18 6 6 18" />,
  sun: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2.5V5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M18.7 5.3l-1.8 1.8M7.1 16.9l-1.8 1.8" />
    </>
  ),
  clock: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5.2l3.2 2" />
    </>
  ),
  rocket: (
    <>
      <path d="M12 2.5c3 2 5 6 5 10l2 3.2-4-1H9l-4 1L7 12.5c0-4 2-8 5-10Z" />
      <circle cx="12" cy="10" r="1.6" />
      <path d="M9 18.5c.5 2 3 3 3 3s2.5-1 3-3" />
    </>
  ),
  'chevron-right': <path d="M9 5l7 7-7 7" />,
  'chevron-down': <path d="M5 9l7 7 7-7" />,
  target: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <circle cx="12" cy="12" r="4" />
      <path d="M12 1.5v3M12 19.5v3M1.5 12h3M19.5 12h3" />
    </>
  ),
}

export interface IconProps extends Omit<SVGProps<SVGSVGElement>, 'name'> {
  name: IconName
  /** 提供标题时对读屏器可见（role=img）；否则纯装饰 aria-hidden */
  title?: string
}

export function Icon({ name, title, className = 'h-4 w-4', ...rest }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden={title ? undefined : true}
      role={title ? 'img' : undefined}
      {...rest}
    >
      {title ? <title>{title}</title> : null}
      {PATHS[name]}
    </svg>
  )
}