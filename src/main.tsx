import { StrictMode, Component, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
// 桌面版 models 已随 frontendDist 内嵌进 exe，/models 直接走 tauri:// 本地协议；
// 不再重定向到 asset 协议（旧方案在未安装 models 资源、未启用 assetProtocol 时会
// 全部报 ERR_CONNECTION_REFUSED，表现为“模型缺失”黑屏）。

// ⚠️ 必须在 App 之前导入：URL 带 ?nolock 时同步替换 Pointer Lock API，
// 保证 PlayerController 挂载前就已生效（无头截图不再锁宿主机鼠标）。
import './lib/pointerLockNoLock'
// §195 A2 · e2e 固定步长时钟：URL ?fixedStep 时 Clock.getDelta 固定 1/60s（生产零影响）
import './three/testClock'
// 阶段 CT：必须在 App 之前导入——先把 useGLTF 默认 Draco 解码器指向本地 /draco/，
// 避免模块顶层 useGLTF.preload 与后续加载触发 gstatic.com 外网请求。
import './three/gltfSetup'
import App from './App'
import AssetUplinkBridge from './ui/AssetUplinkBridge'

/** 根级错误边界：任何渲染异常都不再黑屏，给出可读错误信息。 */
class RootErrorBoundary extends Component<{ children: ReactNode }, { err: Error | null }> {
  state = { err: null as Error | null }
  static getDerivedStateFromError(err: Error) {
    return { err }
  }
  render() {
    if (this.state.err) {
      return (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 12,
            background: '#03050a',
            color: '#d7e3f4',
            fontFamily: 'sans-serif',
            padding: 32,
            textAlign: 'center',
          }}
        >
          <div style={{ fontSize: 22, fontWeight: 700 }}>渲染出错</div>
          <div style={{ fontSize: 14, opacity: 0.8, maxWidth: 720, wordBreak: 'break-word' }}>
            {String(this.state.err?.message || this.state.err)}
          </div>
          <button
            style={{
              marginTop: 8,
              padding: '8px 24px',
              borderRadius: 8,
              border: '1px solid #35e0ff',
              background: 'transparent',
              color: '#35e0ff',
              cursor: 'pointer',
            }}
            onClick={() => window.location.reload()}
          >
            重新加载
          </button>
        </div>
      )
    }
    return this.props.children
  }
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <RootErrorBoundary>
      <App />
      <AssetUplinkBridge />
    </RootErrorBoundary>
  </StrictMode>,
)
