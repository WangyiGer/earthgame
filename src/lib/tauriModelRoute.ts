/**
 * 已废弃（2026-12-13）：桌面版不再使用 /models → asset 协议重定向。
 * ----------------------------------------------------------------
 * 现役架构：`public/models` 全量进入 `dist/models`，由 Tauri `frontendDist`
 * 内嵌进 exe，`/models/...` 直接由 `tauri://localhost` 提供。
 *
 * 旧方案假定 models 是 exe 旁的外部资源目录，但当前 bundle 配置既没有
 * `resources` 也没有 `assetProtocol.enable/scope`，安装目录里也没有 models/，
 * 于是所有 /models 请求都打到未注册的 `asset.localhost`，报
 * `ERR_CONNECTION_REFUSED`，首屏首个失败文件是 `SM_SolarBlanket.glb`。
 *
 * ⚠️ 禁止再从 main.tsx 导入本模块。保留文件仅为记录这次事故，避免回退。
 */
import { convertFileSrc } from '@tauri-apps/api/core'

let resRootPromise: Promise<{ root: string; join: (...p: string[]) => Promise<string> }> | null = null

function ensureTauriModelRouting() {
  if (!import.meta.env.PROD) return
  if (typeof window === 'undefined' || !('__TAURI_INTERNALS__' in window)) return
  const w = window as unknown as { __modelRoutingInstalled?: boolean }
  if (w.__modelRoutingInstalled) return
  w.__modelRoutingInstalled = true

  const getResRoot = () => {
    if (!resRootPromise) {
      resRootPromise = import('@tauri-apps/api/path').then(async ({ resourceDir, join }) => ({
        root: await resourceDir(),
        join,
      }))
    }
    return resRootPromise
  }

  const origFetch = window.fetch.bind(window)
  window.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
    const url =
      typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
    // 形如 /models/... 的相对路径，或绝对 URL 中 pathname 为 /models/...
    let path = url
    try {
      if (/^[a-z][a-z0-9+.-]*:\/\//i.test(url)) path = new URL(url).pathname
    } catch {
      /* 非法 URL 按原样处理 */
    }
    if (path.startsWith('/models/')) {
      const rest = path.slice('/models/'.length)
      return getResRoot().then(async ({ root, join }) =>
        origFetch(convertFileSrc(await join(root, 'models', ...rest.split('/'))), init),
      )
    }
    return origFetch(input as RequestInfo, init)
  }) as typeof window.fetch
}

ensureTauriModelRouting()
