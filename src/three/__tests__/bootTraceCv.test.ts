import { describe, it, expect, beforeEach } from 'vitest'
// bootTrace 在 DEV 下向 window.__bootTrace 写快照；项目单测统一 node + vmThreads 环境，按惯例轻量挂载 window 引用
if (!('window' in globalThis)) (globalThis as Record<string, unknown>).window = globalThis
import {
  getBootTrace,
  markBootClick,
  markChunkLoaded,
  markFirstFrame,
  markFirstMesh,
  resetBootTrace,
} from '../boot/bootTrace'
import { resolveFrameloop } from '../renderQuality'

/**
 * 阶段 CV 实拍取证：返回标题再进游戏（尤其同步 startNewGame）偶发 BootOverlay 永久卡在「正在加载场景模块… 13%」并遮住 3D 场景。
 * 根因：标题屏 R3F frameloop='never' 使写在 useFrame 内的 ref 复位停摆；且场景组件未重挂时挂载 effect 不再重打 chunkLoadedAt。
 */
describe('CV 启动遮罩探针与会话恢复一致性', () => {
  beforeEach(() => {
    resetBootTrace()
  })

  it('标题屏期间 frameloop 停帧，started=true 或切到非 game 视图立即恢复', () => {
    expect(resolveFrameloop('game', false, true)).toBe('never')
    expect(resolveFrameloop('game', true, true)).toBe('always')
    expect(resolveFrameloop('gallery', false, true)).toBe('always')
    expect(resolveFrameloop('game', true, false)).toBe('never')
  })

  it('resetBootTrace 后场景组件未重挂（无 chunkLoadedAt），首帧/首 Mesh 探针自动幂等补全前置模块里程碑', () => {
    markBootClick()
    resetBootTrace()
    expect(getBootTrace().clickAt).toBeNull()
    expect(getBootTrace().chunkLoadedAt).toBeNull()

    markBootClick()
    markFirstFrame()
    const trace = getBootTrace()
    expect(trace.chunkLoadedAt).not.toBeNull()
    expect(trace.firstFrameAt).not.toBeNull()
    expect(trace.chunkLoadedAt!).toBeLessThanOrEqual(trace.firstFrameAt!)

    // 若首个 Mesh 先于 chunkLoadedAt 命中（如挂载顺序交错），同样不得卡步骤条且不回改已打标时间
    resetBootTrace()
    markFirstMesh()
    const trace2 = getBootTrace()
    expect(trace2.chunkLoadedAt).not.toBeNull()
    expect(trace2.firstMeshAt).not.toBeNull()
    expect(trace2.chunkLoadedAt!).toBeLessThanOrEqual(trace2.firstMeshAt!)
  })

  it('探针打标幂等：首次写入的时间戳不被后续帧覆盖，步骤条单调前进', () => {
    markBootClick()
    markChunkLoaded()
    const t0 = getBootTrace().chunkLoadedAt!
    markChunkLoaded()
    expect(getBootTrace().chunkLoadedAt).toBe(t0)
    markFirstMesh()
    const tm = getBootTrace().firstMeshAt!
    markFirstMesh()
    expect(getBootTrace().firstMeshAt).toBe(tm)
    markFirstFrame()
    const tf = getBootTrace().firstFrameAt!
    markFirstFrame()
    expect(getBootTrace().firstFrameAt).toBe(tf)
    expect(t0).toBeLessThanOrEqual(tm)
    expect(tm).toBeLessThanOrEqual(tf)
  })
})
