import * as THREE from 'three'

/**
 * 阶段 BF · 对接段 RCS 微调姿（纯函数）
 * ================================================================
 * 背景：对接的 7 秒里飞船与站体在 `stage2` 局部空间里是刚性锁死的 —— 站体挂在
 * 二级组下，只靠 `approach.range` 收拢。侧位机位里如果没有任何相对运动，
 * 画面读起来像一张静帧。真实对接：飞船用 RCS 做厘米—分米级的姿态修正
 * （横向平移 + 绕质心的微小俯仰 / 偏航 / 滚转），越接近接触修正越小、贴合前归零。
 *
 * 站体是二级组的子节点，真正的「船相对站动」只能这样演：把同样的相对位移
 * **反向**加到港面上（ApproachTarget 里 `position += right*dx + up*dy`，
 * `quaternion *= 小转角`）。相对运动才是可见量 —— 对观众而言与「船在微调姿态」
 * 完全等价，而且不动箭体 / 相机 / approach 状态的任何既有参数。
 *
 * 注意：港面在站体局部 +Z 方向 DOCK_FACE_Z（≈216）处，而本组原点在站心 ——
 * 所以 rx/ry（绕站心的小倾角）在港面上被放大成 DOCK_FACE_Z×角度 的横向漂移：
 * 0.0013 rad ≈ 0.28 单位（≈0.6 m 的港面摆动），刚好是「活」而不穿帮的量级。
 *
 * 包络：p=0 → 0.14 渐入（切入首帧不跳变）、p=0.82 → 1 收敛到 0（接触帧对齐）。
 * 振幅：横向 ≤0.145 单位、垂向 ≤0.117 单位、倾角 ≤0.0014 rad、面内转角 ≤0.0036 rad。
 */

export interface DockingSway {
  /** 港面相对船体的横向漂移（世界单位，沿座椅 right；负 = 船相对向右） */
  dx: number
  /** 港面相对船体的垂向漂移（世界单位，沿座椅 up） */
  dy: number
  /** 绕站体局部 X / Y 轴的小倾角（rad） */
  rx: number
  ry: number
  /** 绕接近轴（站体局部 Z）的面内小转角（rad） */
  rz: number
}

/** 渐入段终点（对接进度）：之前包络从 0 升到 1 */
export const SWAY_IN = 0.14
/** 收敛段起点（对接进度）：之后包络从 1 降到 0，p=1 严格归零 */
export const SWAY_OUT_START = 0.82

/** 便利对象：给每帧复用一个输出容器（避免 useFrame 里分配） */
export function makeDockingSway(): DockingSway {
  return { dx: 0, dy: 0, rx: 0, ry: 0, rz: 0 }
}

/**
 * 对接进度 p（0..1）与对接已持续秒数 t（= approach.t）→ 相对微调姿扰动。
 * 传入 out 可复用对象；缺省新建。所有分量为 0 当 p≤0 或 p≥1（两端严格对齐）。
 */
export function dockingSway(p: number, t: number, out: DockingSway = makeDockingSway()): DockingSway {
  const pc = Number.isFinite(p) ? THREE.MathUtils.clamp(p, 0, 1) : 0
  const tc = Number.isFinite(t) ? t : 0
  // 包络：缓入 × 缓出；p=0 与 p=1 处 smoothstep 精确为 0 → 两端严格无扰动
  const env =
    THREE.MathUtils.smoothstep(pc, 0, SWAY_IN) * (1 - THREE.MathUtils.smoothstep(pc, SWAY_OUT_START, 1))
  // 两端包络为 0：显式写 +0（避免 -0 混进快照/断言，也让调用方能用 !== 0 跳过整段）
  if (env === 0) {
    out.dx = 0
    out.dy = 0
    out.rx = 0
    out.ry = 0
    out.rz = 0
    return out
  }
  // 双频叠加（频率不成整数比）→ 没有可察觉的循环节拍，读作"零星的 RCS 修正"
  out.dx = -env * (0.105 * Math.sin(tc * 1.05 + 0.6) + 0.04 * Math.sin(tc * 2.35 + 1.7))
  out.dy = env * (0.085 * Math.sin(tc * 0.86 + 2.1) + 0.032 * Math.sin(tc * 1.92 + 0.3))
  out.rx = env * (0.00095 * Math.sin(tc * 0.93 + 0.2) + 0.0004 * Math.sin(tc * 2.1 + 2.2))
  out.ry = env * (0.0011 * Math.sin(tc * 1.12 + 1.4) + 0.00045 * Math.sin(tc * 2.6 + 0.5))
  out.rz = -env * (0.0026 * Math.sin(tc * 0.78 + 1.1) + 0.001 * Math.sin(tc * 1.8 + 2.6))
  return out
}