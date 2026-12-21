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

export interface WarmProgramsOptions {
  skipShaderErrorCheck?: boolean
  /**
   * §CI 摊平模式：把「一次 compile 整个场景（60ms 内 link 45 个新 program）」拆成逐材质
   * `gl.compile(代表网格, camera, scene)`，**每新建一个 program 就让出一段 gapMs** 再建下一个
   * —— 控制 GPU 进程里同时在编的 program 数（GPU worker 池 ~8 线程，45 个并发 = 3.4s 打满
   * CPU/GPU 进程 → 交会段出现 383–1217ms 的 GPU 反压长帧）。
   *
   * 注意：**绝不能**改成「逐材质 `await compileAsync`」——CI-2 首试实测每次
   * `getProgramParameter(COMPLETION_STATUS_KHR)`（three 的 program.isReady）会同步阻塞
   * ~650–830ms 直到该 program link 完成：45 个新 program 串行 = 37.7s，预热拖到到站之后，
   * 直接复现 §CH 修掉的 18s 白幕冻结。本模式不查 isReady、不等就绪 —— 门户在到站前从不渲染，
   * program 只要在到站前建好并后台编完即可（到站距预热起点还有 ~18s）。
   */
  paced?: { gapMs: number }
  /** 摊平模式：每完成一个材质回调（进度 / 看门用） */
  onProgress?: (done: number, total: number) => void
  /** 摊平模式：返回 true 时中止后续材质（门户卸载 / 换景） */
  shouldStop?: () => boolean
}

const sleepMs = (ms: number) => new Promise<void>((r) => window.setTimeout(r, ms))

/** 材质 → 首个使用它的可渲染对象。compile(obj) 只遍历该对象子树；object 决定 instancing/morph/skinning 等 cacheKey 字段，必须用真实网格 */
function collectMaterialJobs(scope: THREE.Object3D): { mat: THREE.Material; obj: THREE.Object3D }[] {
  const seen = new Set<THREE.Material>()
  const jobs: { mat: THREE.Material; obj: THREE.Object3D }[] = []
  scope.traverse((o) => {
    const r = o as THREE.Mesh & { isPoints?: boolean; isLine?: boolean; isSprite?: boolean }
    if (!(r.isMesh || r.isPoints || r.isLine || r.isSprite)) return
    const raw = r.material as THREE.Material | THREE.Material[] | undefined | null
    if (!raw) return
    for (const m of Array.isArray(raw) ? raw : [raw]) {
      if (m && !seen.has(m)) {
        seen.add(m)
        jobs.push({ mat: m, obj: o })
      }
    }
  })
  return jobs
}

export async function warmPrograms(
  gl: THREE.WebGLRenderer,
  scope: THREE.Object3D,
  camera: THREE.Camera,
  root?: THREE.Object3D,
  opts?: WarmProgramsOptions,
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
  const paced = opts?.paced
  let jobs: { mat: THREE.Material; obj: THREE.Object3D }[] | null = null
  /**
   * §CI 摊平：对一个对象调同步 `gl.compile`（已缓存的 program 直接命中、开销 ~0.1–0.3ms；
   * 新材质在这里只做 JS 侧的 program 创建/派发 link，不等 GPU）。返回是否新建了 program。
   */
  const compileOnePaced = (obj: THREE.Object3D): boolean => {
    const info = gl.info as unknown as { programs?: unknown[] | null } | undefined
    const before = info?.programs?.length ?? 0
    try {
      /**
       * §CI 踩坑（首版失败根因）：摊平循环 await 让出期间，宿主渲染循环照常跑帧，它会把
       * currentRenderTarget 改回 composer RT / null —— 之后 compile 出来的就是
       * 「srgb + ACES」直出变体（cacheKey 与主画面线性变体不重叠）：实测多建 121 个废
       * program，到站仍缺 35 个线性变体 → 复现 §CH 修掉的 15.5s 白幕冻结。
       * 所以每个对象 compile 前都必须重新 setRenderTarget(暖机 HalfFloat RT)（§BB 同口径）。
       */
      try {
        gl.setRenderTarget(getWarmTarget(gl))
      } catch {
        /* ignore */
      }
      gl.compile(obj, camera, scene)
    } catch {
      /* 单材质失败不影响后续 */
    }
    const after = info?.programs?.length ?? 0
    return after > before
  }
  /** 摊平循环：每新建一个 program 至少间隔 gapMs（并用 setTimeout 让出宏任务，保证本帧照画） */
  const runPaced = async (list: { mat: THREE.Material; obj: THREE.Object3D }[], gapMs: number): Promise<void> => {
    let lastNew = -1e9
    let sinceYield = 0
    for (let i = 0; i < list.length; i++) {
      if (opts?.shouldStop?.()) break
      const grew = compileOnePaced(list[i].obj)
      opts?.onProgress?.(i + 1, list.length)
      if (grew) {
        const now = performance.now()
        const wait = gapMs - (now - lastNew)
        await sleepMs(wait > 0 ? wait : 0)
        lastNew = performance.now()
        sinceYield = 0
      } else if (++sinceYield >= 32) {
        // 连续命中缓存的材质：每 32 个让出一次宏任务（避免一帧里连续跑完 300+ 次 traverse）
        sinceYield = 0
        await sleepMs(0)
      }
    }
  }
  try {
    if (paced) {
      jobs = collectMaterialJobs(scene)
      await runPaced(jobs, Math.max(0, paced.gapMs))
    } else {
      await compileScene(gl, scene, camera)
    }
    // §BC：补编透射材质的 BackSide（flipSided）变体 —— renderTransmissionPass 运行时才会用到它
    const flipped = collectTransmissiveDoubleSided(scene)
    if (flipped.size > 0) {
      for (const m of flipped) {
        m.side = THREE.BackSide
        m.needsUpdate = true
      }
      try {
        if (paced && jobs) {
          const objOf = new Map<THREE.Material, THREE.Object3D>()
          for (const j of jobs) objOf.set(j.mat, j.obj)
          const flippedJobs: { mat: THREE.Material; obj: THREE.Object3D }[] = []
          for (const m of flipped) {
            const o = objOf.get(m)
            if (o) flippedJobs.push({ mat: m, obj: o })
          }
          await runPaced(flippedJobs, Math.max(0, paced.gapMs))
        } else {
          await compileScene(gl, scene, camera)
        }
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