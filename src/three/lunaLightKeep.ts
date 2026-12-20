/**
 * lunaLightKeep —— 交会段 cloak 的「灯光保活」
 * =================================================================
 * §BB 根因：three 的 program cacheKey 里带 numDirLights / numPointLights /
 * numHemiLights 等**有效灯数**。LunaScene 进 ROCKET_APPROACH/DOCKING 时用
 * `visible=false` 整组隐藏 surfaceCloak / farCloak / fxCloak —— 基地补光
 * （2 平行 + 1 半球）与事件灯一并被摘出灯表：4→? 灯数突变 → 全场景受光
 * 材质批量重编（实测 APPROACH 起步 +7 程序 / 1.0s 定格；COCKPIT 移交
 * +21 程序 / 4.6–5.4s）。
 *
 * 对策：把藏在 cloak 组里的灯 `attach` 到常驻可见的 `luna-keep-lights`
 * 容器（世界变换不变，光照效果不变；组件里的 ref 仍指向同一对象，强度
 * 动画照常生效）。cloak 只负责藏「可渲染物」，灯永远在灯表里。
 *
 * 幂等：重复调用只搬剩余的灯；要在每次预热之前调用一次，捡走晚挂载的。
 */
import * as THREE from 'three'

export const LUNA_CLOAK_NAMES = ['luna-surface-cloak', 'luna-far-cloak', 'luna-fx-cloak'] as const
export const LUNA_KEEP_LIGHTS_NAME = 'luna-keep-lights'

export function hoistLunaCloakLights(root: THREE.Object3D): number {
  const keep = root.getObjectByName(LUNA_KEEP_LIGHTS_NAME)
  if (!keep) return 0
  let moved = 0
  for (const name of LUNA_CLOAK_NAMES) {
    const host = root.getObjectByName(name)
    if (!host) continue
    const lights: THREE.Light[] = []
    host.traverse((o) => {
      if ((o as THREE.Light).isLight) lights.push(o as THREE.Light)
    })
    for (const l of lights) {
      // 只搬「当前真正生效」的灯：若灯自己或 cloak 之下的某层祖先此刻是隐藏的
      // （例如 LOD 剔除中的模型），搬走反而会把一盏本该熄灭的灯点亮。
      let vis = true
      for (let p: THREE.Object3D | null = l; p && p !== host; p = p.parent) {
        if (!p.visible) { vis = false; break }
      }
      if (!vis) continue
      keep.attach(l)
      moved++
    }
  }
  return moved
}