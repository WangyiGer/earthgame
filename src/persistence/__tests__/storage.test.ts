import { afterEach, describe, expect, it, vi } from 'vitest'
import { createMemoryStorage, createTauriStorage, getDesktopStorageRoot, isTauriRuntime, migrateStorageKeys } from '../storage'

type Invoker = (command: string, args?: Record<string, unknown>) => Promise<unknown>

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('persistence · desktop storage adapter', () => {
  it('isTauriRuntime 只认 Tauri 注入的运行时标记', () => {
    vi.stubGlobal('window', {})
    expect(isTauriRuntime()).toBe(false)
    vi.stubGlobal('window', { __TAURI_INTERNALS__: {} })
    expect(isTauriRuntime()).toBe(true)
  })

  it('createTauriStorage 用文件命令读写删，并保持键值语义', async () => {
    const files = new Map<string, string>()
    const invoke = vi.fn<Invoker>(async (command, args) => {
      if (command === 'load_storage_item') return files.get(String(args?.key)) ?? null
      if (command === 'save_storage_item') {
        files.set(String(args?.key), String(args?.value))
        return undefined
      }
      if (command === 'remove_storage_item') {
        files.delete(String(args?.key))
        return undefined
      }
      throw new Error(`unexpected command: ${command}`)
    })
    const storage = createTauriStorage(invoke)

    expect(await storage.getItem('earthgame-save-v2')).toBeNull()
    await storage.setItem('earthgame-save-v2', '{"schemaVersion":3}')
    expect(await storage.getItem('earthgame-save-v2')).toBe('{"schemaVersion":3}')
    await storage.removeItem('earthgame-save-v2')
    expect(await storage.getItem('earthgame-save-v2')).toBeNull()
    expect(invoke.mock.calls.map(([command]) => command)).toEqual([
      'load_storage_item',
      'save_storage_item',
      'load_storage_item',
      'remove_storage_item',
      'load_storage_item',
    ])
  })

  it('createTauriStorage 不吞文件系统错误，交由仓库层决定失败语义', async () => {
    const invoke = vi.fn<Invoker>(async () => {
      throw new Error('disk full')
    })
    const storage = createTauriStorage(invoke)
    await expect(storage.getItem('save')).rejects.toThrow('disk full')
    await expect(storage.setItem('save', 'value')).rejects.toThrow('disk full')
    await expect(storage.removeItem('save')).rejects.toThrow('disk full')
  })

  it('migrateStorageKeys 只补缺失键，不覆盖桌面已有存档', async () => {
    const web = createMemoryStorage({ save: 'web-save', slot1: 'web-slot1' })
    const desktop = createMemoryStorage({ save: 'desktop-save' })
    await migrateStorageKeys(web, desktop, ['save', 'slot1', 'missing'])
    expect(await desktop.getItem('save')).toBe('desktop-save')
    expect(await desktop.getItem('slot1')).toBe('web-slot1')
    expect(await desktop.getItem('missing')).toBeNull()
  })

  it('getDesktopStorageRoot 在 Web 返回 null，在 Tauri 返回 Rust 提供的目录', async () => {
    vi.stubGlobal('window', {})
    expect(await getDesktopStorageRoot()).toBeNull()
    vi.stubGlobal('window', { __TAURI_INTERNALS__: {} })
    const invoke = vi.fn<Invoker>(async () => 'C:/Users/test/AppData/EarthGame/saves')
    expect(await getDesktopStorageRoot(invoke)).toBe('C:/Users/test/AppData/EarthGame/saves')
    expect(invoke).toHaveBeenCalledWith('get_storage_root')
  })
})
