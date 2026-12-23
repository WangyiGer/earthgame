/**
 * P1-12 进局空窗探针（DEV-only 挂 window）+ 轻量发布订阅。
 * ------------------------------------------------------------
 * 时间口径全部用 `performance.now()`（页面内同一时钟）：
 * - `t0`            本模块求值时刻（≈页面脚本开始执行）
 * - `clickAt`       玩家在标题屏点下「开始 / 继续 / 沙盒」（App 监听 started 边沿）
 * - `chunkLoadedAt` 对应场景 chunk 模块求值完成（场景组件首挂载 effect）
 * - `firstMeshAt`   场景图出现第一个 Mesh（SceneCanvas 探针遍历场景树）
 * - `firstFrameAt`  Canvas 首个 useFrame 跑过（≈首帧提交）
 * - `frames`        首帧后累计帧数
 *
 * 生产构建下 `window.__bootTrace` 不挂载；内部状态仍保留，驱动 BootOverlay 淡出。
 * 探针只读不写 store；重复 mark 幂等（已存在的时刻不覆盖）。
 */

export interface BootStage {
  at: number
  label: string
}

export interface BootTrace {
  t0: number
  clickAt: number | null
  chunkLoadedAt: number | null
  firstMeshAt: number | null
  firstFrameAt: number | null
  frames: number
  stages: BootStage[]
}

const DEV = import.meta.env.DEV

const trace: BootTrace = {
  t0: performance.now(),
  clickAt: null,
  chunkLoadedAt: null,
  firstMeshAt: null,
  firstFrameAt: null,
  frames: 0,
  stages: [{ at: performance.now(), label: 'boot-init' }],
}

type Listener = () => void
const listeners = new Set<Listener>()

function emit() {
  if (DEV) {
    ;(window as unknown as { __bootTrace?: BootTrace }).__bootTrace = trace
  }
  listeners.forEach((l) => l())
}

export function subscribeBootTrace(listener: Listener): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function getBootTrace(): BootTrace {
  return trace
}

function mark(field: 'clickAt' | 'chunkLoadedAt' | 'firstMeshAt' | 'firstFrameAt', label: string) {
  if (trace[field] != null) return
  trace[field] = performance.now()
  trace.stages.push({ at: trace[field], label })
  emit()
}

/** 标题屏按钮点击、started 翻 true 的边沿 */
export function markBootClick() {
  mark('clickAt', 'enter-click')
}

/** 场景懒加载 chunk 求值完成、场景组件首次挂载 */
export function markChunkLoaded() {
  mark('chunkLoadedAt', 'chunk-ready')
}

/** 场景树出现第一个可见 Mesh */
export function markFirstMesh() {
  // 阶段 CV：返回标题再进游戏若场景组件未卸载重挂（view/planet 未变），挂载 effect 不会再跑；
  // 场景里已出现可见 Mesh 物理上证明 chunk 早已加载完成，此处幂等补全前置里程碑，保证步骤条连续推进。
  if (trace.chunkLoadedAt == null) mark('chunkLoadedAt', 'chunk-ready-implied')
  mark('firstMeshAt', 'first-mesh')
}

/** Canvas 首个 useFrame 执行（首帧提交） */
export function markFirstFrame() {
  if (trace.chunkLoadedAt == null) mark('chunkLoadedAt', 'chunk-ready-implied')
  mark('firstFrameAt', 'first-frame')
}

/** 每帧计数；只在前 3 帧通知订阅者，避免 BootOverlay 每帧重渲染 */
export function bumpFrame() {
  trace.frames++
  if (trace.frames <= 3) emit()
}

/** 回到标题屏 / 重开一局时清零，避免下一轮读到陈旧时刻 */
export function resetBootTrace() {
  trace.clickAt = null
  trace.chunkLoadedAt = null
  trace.firstMeshAt = null
  trace.firstFrameAt = null
  trace.frames = 0
  trace.stages = [{ at: performance.now(), label: 'boot-init' }]
  emit()
}
