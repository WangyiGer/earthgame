import { createPortal } from 'react-dom'
import { useEffect, useState } from 'react'
import AssetUplink from './AssetUplink'

/**
 * 标题屏资源链路的可视化桥接层。
 *
 * 为什么不直接改 StartScreen：
 * - StartScreen 的 `data-testid="asset-progress"`、ARIA 数值和按钮文本是
 *   e2e-save / e2e-saveslots / e2e-playthrough 的稳定契约，不能为了视觉改动破坏；
 * - 该桥接层在原节点内用 portal 渲染新 UI，原节点继续承载 aria-valuenow，
 *   旧子节点只在视觉上隐藏，契约与状态更新链路完全不变。
 *
 * 当进入游戏、标题屏卸载时，原节点消失，portal 自动卸载；返回标题屏后重建。
 */
const HOST_STYLE = `
[data-asset-uplink-host="1"] > :not([data-asset-uplink-root="1"]) {
  display: none !important;
}
[data-asset-uplink-host="1"] {
  min-height: 50px;
}
`

export default function AssetUplinkBridge() {
  const [host, setHost] = useState<HTMLElement | null>(null)

  useEffect(() => {
    let current: HTMLElement | null = null
    const sync = () => {
      const next = document.querySelector<HTMLElement>('[data-testid="asset-progress"]')
      if (next === current) return
      if (current) current.removeAttribute('data-asset-uplink-host')
      current = next
      if (next) next.setAttribute('data-asset-uplink-host', '1')
      setHost(next)
    }

    sync()
    // 250ms 轮询而不是观察整棵 body：标题屏/HUD 的文本更新很频繁，
    // 轮询一次 querySelector 的成本远低于全树 MutationObserver。
    const timer = window.setInterval(sync, 250)
    return () => {
      window.clearInterval(timer)
      if (current) current.removeAttribute('data-asset-uplink-host')
    }
  }, [])

  return (
    <>
      <style>{HOST_STYLE}</style>
      {host ? createPortal(<AssetUplink />, host) : null}
    </>
  )
}
