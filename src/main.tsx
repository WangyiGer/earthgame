import { StrictMode, Component, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
// ⚠️ 必须在 App 之前导入：同步安装 /models/ → asset 协议重定向，
// 拦截模型组件模块求值阶段的 useGLTF.preload() 请求（2026-10-30 修复黑屏根因）。
import './lib/tauriModelRoute'
// ⚠️ 必须在 App 之前导入：URL 带 ?nolock 时同步替换 Pointer Lock API，
// 保证 PlayerController 挂载前就已生效（无头截图不再锁宿主机鼠标）。
import './lib/pointerLockNoLock'
// §195 A2 · e2e 固定步长时钟：URL ?fixedStep 时 Clock.getDelta 固定 1/60s（生产零影响）
import './three/testClock'
import App from './App'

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
    </RootErrorBoundary>
  </StrictMode>,
)
