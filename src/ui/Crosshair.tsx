/**
 * T4-10 · WALK 准星
 * 只在 cameraMode === 'WALK' 时由 WalkReticle 渲染；ORBIT / TRANSITION 完全不挂载。
 * 保留 walk-reticle 作为兼容探针（无视觉覆盖层），供既有 e2e-t4-10 断言位置。
 */
const OUTLINE = '0 0 0 1px rgba(2,10,16,0.85)'

export default function Crosshair({ interact }: { interact: boolean }) {
  const color = interact ? 'var(--color-ok)' : 'var(--color-ink)'
  const nearby = interact ? 'true' : 'false'

  return (
    <div
      data-testid="walk-crosshair"
      data-nearby={nearby}
      data-mode="walk"
      className="pointer-events-none absolute left-1/2 top-1/2 h-6 w-6 -translate-x-1/2 -translate-y-1/2 transition-[filter] duration-200"
      style={{ filter: interact ? 'drop-shadow(0 0 5px var(--color-ok))' : 'none' }}
      aria-hidden
    >
      <span data-testid="walk-reticle" data-nearby={nearby} className="absolute inset-0" />
      <div
        className="absolute left-1/2 top-0 h-[7px] w-px -translate-x-1/2"
        style={{ background: color, opacity: 0.9, boxShadow: OUTLINE }}
      />
      <div
        className="absolute bottom-0 left-1/2 h-[7px] w-px -translate-x-1/2"
        style={{ background: color, opacity: 0.9, boxShadow: OUTLINE }}
      />
      <div
        className="absolute left-0 top-1/2 h-px w-[7px] -translate-y-1/2"
        style={{ background: color, opacity: 0.9, boxShadow: OUTLINE }}
      />
      <div
        className="absolute right-0 top-1/2 h-px w-[7px] -translate-y-1/2"
        style={{ background: color, opacity: 0.9, boxShadow: OUTLINE }}
      />
      <div
        className="absolute left-1/2 top-1/2 h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full border"
        style={{ borderColor: color, boxShadow: `${OUTLINE}, 0 0 6px ${color}` }}
      />
    </div>
  )
}
