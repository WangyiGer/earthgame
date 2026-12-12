import { labelBus, type LabelEntry } from '../three/facility/facilityRegistry'

/**
 * 设施名称标签 DOM 层（G5）
 * ---------------------------------------------------------------------------
 * 与 R3F 投影仪解耦：投影仪（LabelsProjector）每帧把世界坐标投影成屏幕像素
 * 写入 `labelBus`；本层用 requestAnimationFrame 直读总线，复用池内 DOM 节点，
 * 只改 `style.transform / opacity / fontSize`，不经过 React state，避免每帧
 * 触发重渲染。
 *
 * 性能口径：
 *   · 节点池按需扩容，同屏上限由投影仪截断（MAX_LABELS=24）；
 *   · 容器 `pointer-events: none`，不挡场景点击；
 *   · 纯 DOM 覆盖层，不增加 WebGL draw call。
 */

interface PoolNode {
  el: HTMLDivElement
  text: HTMLSpanElement
  boundUid: string | null
}

let mounted = false

/**
 * 挂载 DOM 覆盖层单例，返回 disposer。
 * 模块级 `mounted` 守卫防止两个星球投影仪重复挂载；重复调用返回空清理函数。
 */
export function mountFacilityLabelLayer(): () => void {
  if (mounted) return () => undefined
  mounted = true

  const root = document.createElement('div')
  root.dataset.facilityLabelLayer = '1'
  root.style.position = 'fixed'
  root.style.inset = '0'
  root.style.pointerEvents = 'none'
  root.style.zIndex = '25'
  root.style.overflow = 'hidden'
  root.style.contain = 'layout'
  document.body.appendChild(root)

  const pool: PoolNode[] = []
  let raf = 0
  let disposed = false

  const ensureNode = (): PoolNode => {
    const el = document.createElement('div')
    el.className = 'facility-label'
    const text = document.createElement('span')
    text.className = 'facility-label-text'
    el.appendChild(text)
    root.appendChild(el)
    const node: PoolNode = { el, text, boundUid: null }
    pool.push(node)
    return node
  }

  const sync = () => {
    if (disposed) return
    const entries = labelBus.entries
    while (pool.length < entries.length) ensureNode()

    for (let i = 0; i < pool.length; i++) {
      const node = pool[i]
      const e: LabelEntry | undefined = entries[i]
      if (!e) {
        node.el.style.display = 'none'
        node.boundUid = null
        continue
      }
      node.el.style.display = 'flex'
      if (node.boundUid !== e.uid) {
        node.boundUid = e.uid
        node.text.textContent = e.name
        node.text.style.color = e.color
        node.el.style.borderColor = `${e.color}66`
      }
      const font = Math.round(11 * e.scale)
      node.el.style.transform =
        `translate3d(${Math.round(e.x)}px, ${Math.round(e.y)}px, 0) ` +
        `translate(-50%, -112%) scale(${e.scale.toFixed(3)})`
      node.el.style.opacity = e.opacity.toFixed(3)
      node.text.style.fontSize = `${font}px`
    }
    raf = requestAnimationFrame(sync)
  }
  raf = requestAnimationFrame(sync)

  // 验收探针：读取当前可见标签数与明细（只读，不参与渲染）
  ;(window as unknown as { __facilityLabels?: { count: () => number; entries: () => LabelEntry[] } }).__facilityLabels = {
    count: () => labelBus.entries.length,
    entries: () => labelBus.entries.map((e) => ({ ...e })),
  }

  return () => {
    disposed = true
    mounted = false
    cancelAnimationFrame(raf)
    root.remove()
    delete (window as unknown as { __facilityLabels?: unknown }).__facilityLabels
  }
}
