import { create } from 'zustand'
import { USER_HIRES_ASSETS } from '../user-hires-assets'

/**
 * 极地前哨 · 交互状态（2026-11-27）
 * ----------------------------------------------------------------
 * 这是场景内的小型玩法状态，不是经济/存档数据；只驱动“原型机并网 / 等离子塔重启 /
 * 隧道开闸”这一条演示关卡。放在 three 目录下，避免污染 src/game 的纯函数规则。
 */
export type PolarPhase = 'offline' | 'linking' | 'charging' | 'online'

interface PolarStore {
  links: Record<string, boolean>
  pylons: boolean[]
  connectModel: (id: string) => void
  togglePylon: (index: number) => void
  syncAll: () => void
  reset: () => void
}

const initialLinks = Object.fromEntries(USER_HIRES_ASSETS.map((a) => [a.id, false])) as Record<string, boolean>
const initialPylons = [false, false, false, false]

export const usePolar = create<PolarStore>((set) => ({
  links: initialLinks,
  pylons: initialPylons,
  connectModel: (id) =>
    set((s) => (s.links[id] ? s : { links: { ...s.links, [id]: true } })),
  togglePylon: (index) =>
    set((s) => {
      const pylons = s.pylons.slice()
      pylons[index] = !pylons[index]
      return { pylons }
    }),
  syncAll: () =>
    set({
      links: Object.fromEntries(USER_HIRES_ASSETS.map((a) => [a.id, true])) as Record<string, boolean>,
      pylons: [true, true, true, true],
    }),
  reset: () => set({ links: { ...initialLinks }, pylons: [...initialPylons] }),
}))

export function polarCounts(links: Record<string, boolean>, pylons: boolean[]) {
  const linked = USER_HIRES_ASSETS.filter((a) => links[a.id]).length
  const active = pylons.filter(Boolean).length
  return {
    linked,
    active,
    totalModels: USER_HIRES_ASSETS.length,
    totalPylons: pylons.length,
    complete: linked === USER_HIRES_ASSETS.length && active === pylons.length,
  }
}

export function polarPhase(links: Record<string, boolean>, pylons: boolean[]): PolarPhase {
  const c = polarCounts(links, pylons)
  if (c.complete) return 'online'
  if (c.active > 0) return 'charging'
  if (c.linked > 0) return 'linking'
  return 'offline'
}

/** 开发/验收用：暴露最小状态和控制入口，不参与 UI 渲染。 */
export function exposePolarDebug() {
  if (typeof window === 'undefined') return
  const w = window as unknown as {
    __polar?: {
      get: () => ReturnType<typeof usePolar.getState>
      syncAll: () => void
      reset: () => void
    }
  }
  w.__polar = {
    get: () => usePolar.getState(),
    syncAll: () => usePolar.getState().syncAll(),
    reset: () => usePolar.getState().reset(),
  }
}
