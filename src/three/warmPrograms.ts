/**
 * warmPrograms —— 着色器预热
 * =================================================================
 * 原文件丢失。LaunchPrewarm 与 LunarRocket 的调用形式：
 *   await warmPrograms(gl, scene, camera)            ← 预热整个场景
 *   void warmPrograms(gl, g, camera, scene)          ← 预热某个子树（第 4 参为根）
 *
 * 目的：把"第一次出现即卡 200–600 ms"的 shader 编译挪到加载期。
 * WebGLRenderer.compileAsync 在 three r186 可用；旧驱动/无扩展时静默降级为
 * 同步 compile，绝不能让预热把启动流程抛死。
 *
 * §BB 关键修正（2026-12-20）：**必须切到线性 HDR 渲染目标上再编译**。
 * three 的 program cacheKey 里带 outputColorSpace / toneMapping 两个字段：
 *   - `compileAsync(scene, camera)` 时 getRenderTarget() === null
 *     → 编出来的是「直出画布」的 srgb + ACES 变体；
 *   - 而主画面走 PostFX 的 EffectComposer，场景渲染进 HalfFloat 线性 RT
 *     → 运行期查的是 srgb-linear + NoToneMapping 变体。
 * 两者 cacheKey 不同 = 预热白编（实测登舰补编 85 个 srgb 变体，进飞行段
 * 又逐帧现编，造成 1.5–5 s 的定格）。这里临时 setRenderTarget 到一张
 * 16×16 的 HalfFloat RT 上再 compile，cacheKey 与运行期一致。
 */
import * as THREE from 'three'

const warmTargets = new WeakMap<THREE.WebGLRenderer, THREE.WebGLRenderTarget>()

function getWarmTarget(gl: THREE.WebGLRenderer): THREE.WebGLRenderTarget {
  let rt = warmTargets.get(gl)
  if (!rt) {
    rt = new THREE.WebGLRenderTarget(16, 16, {
      type: THREE.HalfFloatType,
      depthBuffer: false,
      stencilBuffer: false,
    })
    rt.texture.name = 'warm-programs-rt'
    warmTargets.set(gl, rt)
  }
  return rt
}

export async function warmPrograms(
  gl: THREE.WebGLRenderer,
  scope: THREE.Object3D,
  camera: THREE.Camera,
  root?: THREE.Object3D,
): Promise<void> {
  const scene = (root ?? scope) as unknown as THREE.Scene
  let prevTarget: THREE.WebGLRenderTarget | null
  try {
    prevTarget = gl.getRenderTarget()
    gl.setRenderTarget(getWarmTarget(gl))
  } catch {
    prevTarget = null
  }
  try {
    if (typeof gl.compileAsync === 'function') {
      await gl.compileAsync(scene, camera)
    } else {
      gl.compile(scene, camera)
    }
  } catch {
    // 预热失败不影响可玩性：首帧再多编一次而已
  }
  // 还原渲染目标（不要无条件 setRenderTarget(null)：调用方可能正在某个 RT 上）
  try {
    gl.setRenderTarget(prevTarget ?? null)
  } catch {
    /* ignore */
  }
}