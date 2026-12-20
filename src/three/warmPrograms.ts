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
 *
 * §BC 补充（2026-12-20）：**透射 + DoubleSide 材质还要补编 BackSide 变体**。
 * 只要视锥里有 `material.transmission > 0` 的物体，three 的
 * `renderTransmissionPass` 会对其中 `side === DoubleSide` 的材质临时
 * `side = BackSide; needsUpdate = true` 再画一遍（flipSided 变体）；
 * `compileAsync` 只按 scene.traverse 的当前材质状态编译，永远编不到这个变体
 * → 第一次进视锥现编卡 ~1.1 s（BB 复测残留的两次卡顿即此，owner 为 VAB）。
 * 这里把这类材质临时切成 BackSide 再编一遍，无论成败都还原。
 * （VAB 的脏导出透射已在 `stripExportTransmissionDirt` 剥离；本段是通用兜底。）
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

async function compileScene(gl: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera): Promise<void> {
  if (typeof gl.compileAsync === 'function') {
    await gl.compileAsync(scene, camera)
  } else {
    gl.compile(scene, camera)
  }
}

/** 找出场景里「透射 + DoubleSide」的物理材质（transmission pass 会以 BackSide 重画它们） */
function collectTransmissiveDoubleSided(scene: THREE.Scene): Set<THREE.MeshPhysicalMaterial> {
  const out = new Set<THREE.MeshPhysicalMaterial>()
  scene.traverse((o) => {
    const mesh = o as THREE.Mesh
    if (!mesh.isMesh || !mesh.material) return
    for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
      const pm = m as THREE.MeshPhysicalMaterial
      if (pm.isMeshPhysicalMaterial && pm.transmission > 0 && pm.side === THREE.DoubleSide) out.add(pm)
    }
  })
  return out
}

export async function warmPrograms(
  gl: THREE.WebGLRenderer,
  scope: THREE.Object3D,
  camera: THREE.Camera,
  root?: THREE.Object3D,
  opts?: { skipShaderErrorCheck?: boolean },
): Promise<void> {
  const scene = (root ?? scope) as unknown as THREE.Scene
  /**
   * §BE：DEV 下 three 默认 `debug.checkShaderErrors = true`，每个新 program 首次
   * `getUniforms()/getAttributes()` 会同步调 `getProgramInfoLog()` 等驱动链接完成 ——
   * 实测每个 120–480ms。预热本来就是为了把编译挪出玩家视野，但这一下同步等待
   * 仍然会以 0.3–0.4s 的散点卡顿打在画面上（实测 APPROACH 段 4 次）。
   * 预热期临时关掉错误检查（编译本身不变、cacheKey 不变），结束后恢复；
   * 预热只是提前拿缓存，真出错的材质到实机首帧仍会被正常报出来。
   */
  const debug = gl.debug as { checkShaderErrors?: boolean }
  const prevCheck = debug.checkShaderErrors
  if (opts?.skipShaderErrorCheck) debug.checkShaderErrors = false
  let prevTarget: THREE.WebGLRenderTarget | null
  try {
    prevTarget = gl.getRenderTarget()
    gl.setRenderTarget(getWarmTarget(gl))
  } catch {
    prevTarget = null
  }
  try {
    await compileScene(gl, scene, camera)
    // §BC：补编透射材质的 BackSide（flipSided）变体 —— renderTransmissionPass 运行时才会用到它
    const flipped = collectTransmissiveDoubleSided(scene)
    if (flipped.size > 0) {
      for (const m of flipped) {
        m.side = THREE.BackSide
        m.needsUpdate = true
      }
      try {
        await compileScene(gl, scene, camera)
      } finally {
        for (const m of flipped) {
          m.side = THREE.DoubleSide
          m.needsUpdate = true
        }
      }
    }
  } catch {
    // 预热失败不影响可玩性：首帧再多编一次而已
  } finally {
    if (opts?.skipShaderErrorCheck) debug.checkShaderErrors = prevCheck
  }
  // 还原渲染目标（不要无条件 setRenderTarget(null)：调用方可能正在某个 RT 上）
  try {
    gl.setRenderTarget(prevTarget ?? null)
  } catch {
    /* ignore */
  }
}