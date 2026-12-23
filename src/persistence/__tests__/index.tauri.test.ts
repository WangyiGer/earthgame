import { afterEach, describe, expect, it, vi } from 'vitest'
import { encodeEnvelope } from '../migrations'
import { STORAGE_KEYS, type SavePayload } from '../schema'

/** 模拟浏览器 localStorage（同步接口） */
function makeLocalStorage() {
  const map = new Map<string, string>()
  return {
    getItem: (k: string) => (map.has(k) ? map.get(k)! : null),
    setItem: (k: string, v: string) => void map.set(k, String(v)),
    removeItem: (k: string) => void map.delete(k),
    clear: () => map.clear(),
    dump: () => Object.fromEntries(map),
  }
}

function payload(day: number): SavePayload {
  return {
    facilities: [],
    resources: { power: 0, powerEarth: 0, he3: 20, water: 10, alloy: 500, components: 100, crew: 0, credits: 1000 },
    day,
    chapter: 2,
    mode: 'campaign',
  } as unknown as SavePayload
}

/**
 * 端到端验证「真实 @tauri-apps/api/core invoke → window.__TAURI_INTERNALS__.invoke」链路：
 * 不 mock 适配器，只模拟 WebView2 注入的底层 invoke 桥与文件系统。
 */
describe('persistence · saveRepo 在 Tauri 运行时下使用 Rust 文件仓库', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.resetModules()
  })

  it('首次启动把 WebView 旧档迁移到文件，之后读写都走文件而非 localStorage', async () => {
    const files = new Map<string, string>()
    const local = makeLocalStorage()
    const legacy = JSON.stringify(encodeEnvelope(payload(17), { slot: 0, savedAt: 111 }))
    local.setItem(STORAGE_KEYS.save, legacy)

    const commands: string[] = []
    const invokeBridge = vi.fn(async (cmd: string, args?: Record<string, unknown>) => {
      commands.push(cmd)
      switch (cmd) {
        case 'load_storage_item':
          return files.get(String(args?.key)) ?? null
        case 'save_storage_item':
          files.set(String(args?.key), String(args?.value))
          return null
        case 'remove_storage_item':
          files.delete(String(args?.key))
          return null
        case 'get_storage_root':
          return 'C:/Mock/AppData/com.wangyiger.earthgame/saves'
        default:
          throw new Error(`unexpected command: ${cmd}`)
      }
    })

    vi.stubGlobal('window', {
      localStorage: local,
      __TAURI_INTERNALS__: { invoke: invokeBridge },
    })
    vi.resetModules()

    const { saveRepo } = await import('../index')

    // 读旧档：触发迁移后应能读到 day=17
    const migrated = await saveRepo.read(0)
    expect(migrated?.payload.day).toBe(17)
    expect(files.get(STORAGE_KEYS.save)).toBeTruthy()
    expect(commands).toContain('save_storage_item')
    expect(commands).toContain('load_storage_item')

    // 清空 localStorage（模拟 WebView 存储被清），再写新档并读回：必须来自文件仓库
    local.clear()
    const written = await saveRepo.write(0, payload(88), { savedAt: 999, mode: 'campaign' })
    expect(written?.schemaVersion).toBe(3)
    expect(local.getItem(STORAGE_KEYS.save)).toBeNull()
    expect(files.get(STORAGE_KEYS.save)).toBeTruthy()

    const back = await saveRepo.read(0)
    expect(back?.payload.day).toBe(88)
    expect(back?.savedAt).toBe(999)
  })
})
