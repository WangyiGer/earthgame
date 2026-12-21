import type * as THREE from 'three'

/**
 * §CH 月面着色器程序保活（返航重载 5–6s 冻结的根因之一）
 * ------------------------------------------------------------------
 * 去空间站时 LunaScene 整棵卸载，R3F 会对每个 JSX 创建的材质调 dispose() →
 * three 的 WebGLPrograms.releaseProgram() 把程序引用计数减到 0 → programsMap.delete +
 * gl.deleteProgram。返航月面重新挂载时（新的材质实例同参数）cacheKey 虽然一样，但池里已经
 * 没了 → 40–55 个 program 重新 link：首帧 setProgram → getUniforms() →
 * getProgramParameter(ACTIVE_UNIFORMS) 同步等驱动链接（§CH 返航探针实测单帧 5.4s）。
 *
 * 做法：月面场景挂载就绪后，把 `luna-root` 子树里所有材质的 dispose 换成空函数（材质对象本身
 * 由模块级 Set 持引用）。R3F 卸载时的 disposeOnIdle 不再触发 onMaterialDispose →
 * 程序引用计数保持 >0 → 返航重挂时同 cacheKey 直接命中 `programsMap`（uniforms 也缓存过，
 * 连 getProgramParameter 都不再调）。
 *
 * 边界：
 *  · 几何 / 贴图仍由 R3F 正常 dispose（只保 program，不保显存大头）；
 *  · 被保活的材质对象按 Set 去重，每个 cacheKey 只留一份，来回飞几趟不会按趟数累积；
 *  · 只作用于 `luna-root` 子树（PlayerBody / PostFX / 站内材质不在内）。
 */
const kept = new Set<THREE.Material>()

/** 把 root 子树里遇到的材质登记为「程序保活」；返回本次新登记的数量 */
export function protectMaterialPrograms(root: THREE.Object3D | null): number {
  if (!root) return 0
  let added = 0
  root.traverse((o) => {
    const m = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined
    if (!m) return
    const list = Array.isArray(m) ? m : [m]
    for (const mat of list) {
      if (!mat || kept.has(mat)) continue
      kept.add(mat)
      // 空实现：拦截 three 的 onMaterialDispose（它才是 releaseProgram 的入口）
      mat.dispose = () => {}
      added += 1
    }
  })
  return added
}

/** 调试/取证：已保活的材质数（DEV 探针读取） */
export function keptMaterialCount(): number {
  return kept.size
}