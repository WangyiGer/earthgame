import { useEffect, useState, type ReactNode } from 'react'
import { isSlowBoot } from './flags'

/**
 * P1-12 分帧挂载小组件。
 * ------------------------------------------------------------
 * 首帧只挂低成本层（地形 mesh + 天幕/星空 + 太阳 rig），重件（基地 GLB、
 * 散布、岩石、远景、事件 FX）延后 `frames` 个 rAF 再挂载，避免首帧主线程
 * 被一次性 settle 全部材质/几何卡住。
 *
 * `?slowBoot=1` 时直接同步挂载，回到旧的一次性顺序（回滚对照用）。
 * 每个重件组在场景组合层各自包独立 `<Suspense>`，一个 GLB 挂起不拖住整棵树。
 */
export function Deferred({ frames = 2, children }: { frames?: number; children: ReactNode }) {
  const [ready, setReady] = useState(() => isSlowBoot())

  useEffect(() => {
    if (ready) return
    let count = 0
    let raf = 0
    const step = () => {
      count += 1
      if (count >= frames) {
        setReady(true)
        return
      }
      raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [frames, ready])

  if (!ready) return null
  return <>{children}</>
}
