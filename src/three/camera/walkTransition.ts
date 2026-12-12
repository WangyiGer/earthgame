/**
 * M3 镜头过渡插值契约（PLAYER_VIEW_SPEC.md §2 / §8）
 * ================================================================
 * 落 src/three/ 层：入口位姿的计算依赖 three 的 parent 坐标变换，
 * 且 AGENTS.md 规定 src/game/ 为不 import three 的纯函数层。
 *
 * 设计要点：
 * - CameraModeController 不知道当前是哪个场景（luna / station），因此由
 *   FirstPersonController 在挂载时注册「本场景的第一人称入口位姿」计算函数，
 *   Controller 在 TRANSITION 开始时取一次目标，避免把场景数学复制进 Controller。
 * - 位姿一律用 **相机自身局部坐标**（camera.position / camera.quaternion）。
 *   月面相机挂在 PlayerController 的 player Group 下，Orbit 机位与 FPS 入口
 *   都已是同一套局部坐标，直接 lerp/slerp 即可，无需额外世界矩阵换算。
 * - 目标位姿必须与 WALK 生效后 FirstPersonController 第一帧写入的值严格一致，
 *   否则 600ms 结束时会再跳一下（由 initialPlayerState 单一来源保证）。
 */
import { MathUtils } from 'three'

/** 与 store 的 CameraPose 同形，但本模块不依赖 store，保持 three 层单向依赖 */
export type WalkEntryPose = {
  position: [number, number, number]
  quaternion: [number, number, number, number]
}

type EntryProvider = () => WalkEntryPose | null

let provider: EntryProvider | null = null

/**
 * 注册当前场景的入口位姿提供者。同一时刻 App 只挂载一个场景
 *（LunaScene / StationInterior 由 React.lazy 条件渲染），故单例足够。
 * 返回卸载函数，避免场景切换后残留旧场景的 provider。
 */
export function registerWalkEntry(fn: EntryProvider): () => void {
  provider = fn
  return () => {
    if (provider === fn) provider = null
  }
}

/** 取入口位姿；未注册 / 抛错 / 非有限值时返回 null，Controller 会退化为不插值 */
export function getWalkEntry(): WalkEntryPose | null {
  try {
    const p = provider?.() ?? null
    if (!p) return null
    return [...p.position, ...p.quaternion].every(Number.isFinite) ? p : null
  } catch {
    return null
  }
}

/** easeInOutQuad：两端导数为 0，起落不生硬；比线性更贴合「镜头拉低」的体感 */
export function easeInOutQuad(t: number): number {
  const x = MathUtils.clamp(t, 0, 1)
  return x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2
}
