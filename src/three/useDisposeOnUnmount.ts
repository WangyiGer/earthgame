/**
 * T6-09 · GPU 资源卸载 hook
 * ---------------------------------------------------------------------------
 * R3F 只自动释放 JSX 声明式创建的 material / geometry；
 * 组件用 useMemo 自建、再通过 props 传给 material 的 CanvasTexture /
 * TextureLoader 贴图 / BufferGeometry 不会自动回收（three 只认 texture.dispose()）。
 *
 * 传入 useMemo 的结果（单个或数组）：hook 收集整个生命周期里出现过的所有实例，
 * 组件卸载时一次性释放 —— 这样 deps 变化重建的旧贴图也不会漏。
 *
 * ⚠️ 只传「组件私有」资源。模块级共享缓存禁传：
 *    rocketTextures.ts 的 cache（hullMaps/padGroundMaps/...）、
 *    earth/glowTexture.ts 的 glowTex/coreTex、ElevatorComplex 的 hazardTex ——
 *    这些是跨组件单例，dispose 会让下一个使用场景拿到已释放的贴图。
 */
import { useEffect, useRef } from 'react'

export type Disposable = { dispose: () => void }

type ResourceInput = Disposable | Disposable[] | null | undefined

/** 组件卸载时确定性释放自建 GPU 资源；重复 dispose 对 three 无害（幂等）。 */
export function useDisposeOnUnmount(...values: ResourceInput[]) {
  const seen = useRef<Set<Disposable>>(new Set())

  // 每次 value 变化都登记新实例（Set 自动去重，旧实例保留到卸载统一释放）
  useEffect(() => {
    for (const value of values) {
      if (!value) continue
      const list = Array.isArray(value) ? value : [value]
      for (const r of list) if (r) seen.current.add(r)
    }
  }, [values])

  useEffect(
    () => () => {
      for (const r of seen.current) r.dispose()
      seen.current.clear()
    },
    [],
  )
}
