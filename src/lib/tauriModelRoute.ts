/**
 * Tauri 桌面版：/models/ 请求重定向（同步安装版，2026-10-30）
 * ----------------------------------------------------------------
 * 桌面打包为「外壳内嵌 + 模型外置」架构：dist/models（~445MB GLB）不嵌入 exe，
 * 由 exe 旁 models/ 目录提供（asset 协议，tauri.conf.json scope $RESOURCE/models/**）。
 *
 * ⚠️ 本模块必须在 main.tsx 中先于 `import App` 导入：
 *    模型组件（DomeArk 等）在模块求值阶段就调用 useGLTF.preload() 发起 fetch，
 *    原异步安装的补丁来不及拦截，preload 拿到 HTML 后污染 useGLTF 缓存，
 *    导致整棵 React 树崩溃黑屏（2026-10-30 修复的根因）。
 *    这里在模块求值瞬间同步替换 window.fetch，资源目录解析走懒加载 Promise。
 * 浏览器 / dev 模式不受影响（直接走 vite 静态目录）。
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
