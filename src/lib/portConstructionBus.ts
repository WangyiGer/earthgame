/**
 * portConstructionBus —— 港区巨构基座施工状态（轻量、可持久化）
 * ==================================================================
 * 只保存三件套的完成状态，不进入 zustand：
 *   · `build(id)`：首次安装返回 true，已安装返回 false；
 *   · `subscribe/getSnapshot`：给 3D 与 DOM 的 useSyncExternalStore 共用；
 *   · localStorage 持久化，离开港区再回来仍保持施工结果；
 *   · Node 单测环境没有 localStorage，所有读写都做了守卫。
 */
import type { PortModuleId } from '../game/portConstruction'
import { PORT_CONSTRUCTION_TOTAL } from '../game/portConstruction'
import { STORAGE_KEYS } from '../persistence'

const STORAGE_KEY = STORAGE_KEYS.portConstruction
const IDS: PortModuleId[] = ['energy', 'cooling', 'control']

type BuiltMap = Record<PortModuleId, boolean>
type TimeMap = Record<PortModuleId, number>

export interface PortConstructionSnapshot {
  built: BuiltMap
  builtAt: TimeMap
  count: number
  allBuilt: boolean
}

const emptyBuilt = (): BuiltMap => ({ energy: false, cooling: false, control: false })
const emptyAt = (): TimeMap => ({ energy: 0, cooling: 0, control: 0 })

function readStorage(): { built: BuiltMap; builtAt: TimeMap } {
  const built = emptyBuilt()
  const builtAt = emptyAt()
  try {
    if (typeof localStorage === 'undefined') return { built, builtAt }
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return { built, builtAt }
    const parsed = JSON.parse(raw) as { built?: Partial<BuiltMap> }
    for (const id of IDS) {
      if (parsed.built?.[id] === true) {
        built[id] = true
        // 跨会话恢复时不播放“刚落成”的缩放动画，直接按完成态显示。
        builtAt[id] = 0
      }
    }
  } catch {
    // 损坏的存档不阻塞场景：退回空状态。
  }
  return { built, builtAt }
}

function snapshotOf(built: BuiltMap, builtAt: TimeMap): PortConstructionSnapshot {
  let count = 0
  for (const id of IDS) if (built[id]) count++
  return { built: { ...built }, builtAt: { ...builtAt }, count, allBuilt: count === PORT_CONSTRUCTION_TOTAL }
}

let state = readStorage()
let snapshot = snapshotOf(state.built, state.builtAt)
const listeners = new Set<() => void>()

function publish(): void {
  snapshot = snapshotOf(state.built, state.builtAt)
  for (const cb of listeners) cb()
}

function persist(): void {
  try {
    if (typeof localStorage === 'undefined') return
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ built: state.built }))
  } catch {
    // 隐私模式 / 配额不足时静默降级为会话内状态。
  }
}

export const portConstructionBus = {
  /** 安装一个模块；已安装返回 false。 */
  build(id: PortModuleId): boolean {
    if (state.built[id]) return false
    state.built[id] = true
    state.builtAt[id] = typeof performance !== 'undefined' ? performance.now() : 1
    persist()
    publish()
    return true
  },
  isBuilt(id: PortModuleId): boolean {
    return state.built[id]
  },
  /** 当前完成数（0–3） */
  get count(): number {
    return snapshot.count
  },
  get allBuilt(): boolean {
    return snapshot.allBuilt
  },
  /** 测试 / UI「重置施工」用：清空三座基座。 */
  reset(): void {
    state = { built: emptyBuilt(), builtAt: emptyAt() }
    try {
      if (typeof localStorage !== 'undefined') localStorage.removeItem(STORAGE_KEY)
    } catch {
      // 忽略存储失败
    }
    publish()
  },
  subscribe(cb: () => void): () => void {
    listeners.add(cb)
    return () => {
      listeners.delete(cb)
    }
  },
  getSnapshot(): PortConstructionSnapshot {
    return snapshot
  },
}
