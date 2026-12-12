/**
 * §195 A2 · e2e 固定步长时钟（URL ?fixedStep 门控）
 * ================================================================
 * 根因：帧率型断言（m3 P3/P4「600ms 过渡采到 ≥5 帧」、m1 M2「finishDt ≤1000ms」）
 * 依赖真实墙钟帧率——headless 帧率 200→1 波动时，过渡的采样帧数与墙钟完成时间
 * 一起随机化，同一判据忽红忽绿（§114/§116/§118 三次复发，均为同一失效模式）。
 *
 * 本模块在 URL 带 ?fixedStep 时把 THREE.Clock.getDelta 覆盖为固定 1/60s：
 * 每个渲染 tick 的模拟进度恒定 → 过渡完成帧数、采样帧数变成与机器无关的
 * 「帧数口径」。e2e 按 rAF tick 计数断言（≤60 帧 ≙ 1 模拟秒），
 * 判据等价改写表见 docs/e2e确定性改造方案-v1.md。
 *
 * 生产零影响：URL 无 ?fixedStep 时本模块不做任何事（一次检查，无每帧开销）。
 * 注意：只动 Clock；Date.now()/performance.now() 的墙钟语义保持原样（探针照实记录）。
 */
import * as THREE from 'three'

if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('fixedStep')) {
  const FIXED = 1 / 60
  const proto = THREE.Clock.prototype as unknown as {
    elapsedTime: number
    getDelta: () => number
    __fixedElapsed?: number
    __origGetDelta?: () => number
  }
  if (!proto.__origGetDelta) {
    proto.__origGetDelta = proto.getDelta
    proto.getDelta = function (this: THREE.Clock & { __fixedElapsed?: number }) {
      // 保持原始实现的 oldTime 推进（避免长时间运行后真实差值巨差泄漏），
      // 但对外的 delta / elapsedTime 全部走固定步长——模拟进度逐帧确定。
      proto.__origGetDelta!.call(this)
      this.__fixedElapsed = (this.__fixedElapsed ?? 0) + FIXED
      this.elapsedTime = this.__fixedElapsed
      return FIXED
    }
  }
}
