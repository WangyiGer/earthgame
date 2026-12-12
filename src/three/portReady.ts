/**
 * portReady —— 港区"心跳"（加载遮罩用的活性探针）
 * =================================================================
 * 原文件丢失。EarthPortIsland 每帧调 `beatPort()`，SceneCanvas 用
 * `lastPortBeatAt()` 判断 500 ms 内岛体是否还在出帧，从而决定要不要
 * 继续压 LoadingOverlay 的提示。语义只有"最后一次心跳的时间戳"。
 */

let last = 0

/** 由 PortHeartbeat 的 useFrame 每帧调用 */
export function beatPort(): void {
  last = performance.now()
}

/** 最后一次心跳的 performance.now() 时间戳；从未心跳时返回 0 */
export function lastPortBeatAt(): number {
  return last
}
