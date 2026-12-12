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
 */
import * as THREE from 'three'

export async function warmPrograms(
  gl: THREE.WebGLRenderer,
  scope: THREE.Object3D,
  camera: THREE.Camera,
  root?: THREE.Object3D,
): Promise<void> {
  const scene = (root ?? scope) as unknown as THREE.Scene
  try {
    if (typeof gl.compileAsync === 'function') {
      await gl.compileAsync(scene, camera)
    } else {
      gl.compile(scene, camera)
    }
  } catch {
    // 预热失败不影响可玩性：首帧再多编一次而已
  }
  // 预热后立刻回收渲染目标缓存，避免在显存里留一份临时 RT
  try {
    gl.setRenderTarget(null)
  } catch {
    /* ignore */
  }
}
