/**
 * 演出相机导演（F1）
 * ---------------------------------------------------------------------------
 * 职责：在 stop / global / departure 三类演出期间接管主相机。
 *
 * 三条硬约束：
 *   1. 接管期间必须让 OrbitControls 停手（store.cinematicCamera），
 *      否则每帧两边都在写 camera.position，画面会抽搐；
 *   2. 进入接管用阻尼过渡（不是直接 snap），退出时按保存的位姿归位，
 *      归位动画结束后才把控制权还给玩家；
 *   3. 相机姿态由纯函数 `sampleCinematicCamera()` 给出，本组件只做插值，
 *      时间轴与 UI / 音效共用 `startedAt`，跳过时不会有一条线还在跑。
 */

import { useEffect, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { useGame } from '../store/useStore'
import { earthLights } from './earth/earthLights'
import {
  cinematicElapsed,
  cinematicPhaseIndex,
  cinematicScript,
  sampleCinematicCamera,
} from '../game/cinematics'

const UP = new THREE.Vector3(0, 1, 0)
const tmpUp = new THREE.Vector3()
const tmpPos = new THREE.Vector3()
const tmpLook = new THREE.Vector3()
const tmpMatrix = new THREE.Matrix4()
const tmpQuat = new THREE.Quaternion()
const posArr: [number, number, number] = [0, 0, 0]
const lookArr: [number, number, number] = [0, 0, 0]

/** 相机贴合速度：2.6 ≈ 0.4 秒走完 63%，既有推进感又不至于甩镜头 */
const LAMBDA_IN = 2.6
/** 归位速度：更快一点，避免玩家等太久 */
const LAMBDA_OUT = 4.2
const RESTORE_TIME = 0.85

export default function CinematicCamera() {
  const mode = useRef<'idle' | 'take' | 'restore'>('idle')
  const saved = useRef<{
    parent: THREE.Object3D | null
    pos: THREE.Vector3
    quat: THREE.Quaternion
    fov: number
  } | null>(null)
  const restoreT = useRef(0)

  // 组件卸载（切星球/切视图）时必须释放控制权，否则 OrbitControls 永久禁用
  useEffect(
    () => () => {
      useGame.getState().setCinematicCamera(false)
    },
    [],
  )

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05)
    // 场景相机始终是透视相机（SceneCanvas 里创建的是 PerspectiveCamera）
    const cam = state.camera as THREE.PerspectiveCamera
    const g = useGame.getState()
    const script = cinematicScript(g.cinematic?.kind ?? null)

    if (script) {
      if (mode.current !== 'take') {
        /*
         * 相机是玩家 Group 的子节点（PlayerController 用它做局部姿态）：
         * 只改 camera.position 改的是**局部坐标**，而且 PlayerController 每帧
         * 都会把局部位置重置回 (0, eyeHeight, 0)，两边互相拉扯 → 镜头永远在原位。
         * 正确做法与座舱一致：先把相机挂到场景根（attach 保世界位姿），
         * 演出结束后再挂回原父级。
         */
        const worldPos = new THREE.Vector3()
        const worldQuat = new THREE.Quaternion()
        cam.getWorldPosition(worldPos)
        cam.getWorldQuaternion(worldQuat)
        saved.current = { parent: cam.parent, pos: worldPos, quat: worldQuat, fov: cam.fov }
        state.scene.attach(cam)
        mode.current = 'take'
        restoreT.current = 0
        g.setCinematicCamera(true)
      }

      const elapsed = cinematicElapsed(g.cinematic?.startedAt, Date.now())
      const fov = sampleCinematicCamera(script, elapsed, posArr, lookArr)
      tmpPos.fromArray(posArr)
      tmpLook.fromArray(lookArr)

      // 万机点火：在“同步 / 确认”两幕叠一点低频震动（不改变轨迹，只加偏移）
      if (script.kind === 'global') {
        const phase = cinematicPhaseIndex(script, elapsed)
        const pulse =
          phase === 2 ? Math.max(0, 1 - Math.abs(elapsed - 4.6) / 0.9) : phase === 3 ? Math.max(0, 1 - Math.abs(elapsed - 6.8) / 1.1) : 0
        if (pulse > 0) {
          tmpPos.x += Math.sin(elapsed * 47.3) * 0.05 * pulse
          tmpPos.y += Math.sin(elapsed * 39.1 + 1.7) * 0.04 * pulse
        }
        // 断电 / 复亮的两次冲击波：额外加一层急促抖动
        const shock = earthLights.flash
        if (shock > 0.02) {
          tmpPos.x += Math.sin(elapsed * 71.7) * 0.09 * shock
          tmpPos.y += Math.sin(elapsed * 63.1 + 2.4) * 0.07 * shock
          tmpPos.z += Math.sin(elapsed * 57.9 + 1.1) * 0.05 * shock
        }
      }

      if (script.kind === 'ignition') {
        // 首座点火：从轨道直接硬切到地表低机位仰拍（再慢推），不跨 28 单位缓慢飞入。
        // 近地表时用径向作为「上」方向，否则世界 +Y 会让发动机塔身和喷流斜躺成横光。
        tmpUp.copy(tmpPos).normalize()
        cam.position.copy(tmpPos)
        tmpMatrix.lookAt(tmpPos, tmpLook, tmpUp)
        cam.quaternion.setFromRotationMatrix(tmpMatrix)
        cam.fov = fov
        cam.updateProjectionMatrix()
      } else {
        const k = 1 - Math.exp(-LAMBDA_IN * dt)
        cam.position.lerp(tmpPos, k)
        tmpMatrix.lookAt(tmpPos, tmpLook, UP)
        tmpQuat.setFromRotationMatrix(tmpMatrix)
        cam.quaternion.slerp(tmpQuat, k)
        cam.fov = THREE.MathUtils.damp(cam.fov, fov, 3, dt)
        cam.updateProjectionMatrix()
      }

      if (import.meta.env.DEV) {
        ;(window as unknown as { __cine?: unknown }).__cine = {
          kind: script.kind,
          phase: g.cinematicPhase,
          elapsed: +elapsed.toFixed(2),
          taken: true,
          restoring: false,
          cam: cam.position.toArray().map((v) => +v.toFixed(3)),
          fov: +cam.fov.toFixed(1),
        }
      }
      return
    }

    // 演出结束：阻尼归位，归位完成后才交还控制权
    if (mode.current === 'take') {
      mode.current = 'restore'
      restoreT.current = 0
    }
    if (mode.current === 'restore' && saved.current) {
      restoreT.current += dt
      const s = saved.current
      const k = 1 - Math.exp(-LAMBDA_OUT * dt)
      cam.position.lerp(s.pos, k)
      cam.quaternion.slerp(s.quat, k)
      cam.fov = THREE.MathUtils.damp(cam.fov, s.fov, LAMBDA_OUT, dt)
      cam.updateProjectionMatrix()
      if (restoreT.current >= RESTORE_TIME) {
        cam.position.copy(s.pos)
        cam.quaternion.copy(s.quat)
        cam.fov = s.fov
        cam.updateProjectionMatrix()
        // 挂回玩家 Group：attach 会重算局部变换，因此不会产生任何跳变
        if (s.parent) s.parent.attach(cam)
        saved.current = null
        mode.current = 'idle'
        g.setCinematicCamera(false)
      }
      if (import.meta.env.DEV) {
        ;(window as unknown as { __cine?: unknown }).__cine = {
          kind: null,
          phase: -1,
          elapsed: 0,
          taken: false,
          restoring: true,
          restoreT: +restoreT.current.toFixed(2),
          hasSaved: !!saved.current,
          cam: cam.position.toArray().map((v) => +v.toFixed(3)),
          fov: +cam.fov.toFixed(1),
        }
      }
    }
    /*
     * 注意：不要用 priority=1。R3F 里 priority>0 会接管渲染循环，
     * 必须自己调用 gl.render()，否则画布只在偶发合成时更新 —— 表现为
     * “时间过了 2.5 秒，镜头只走了 0.3 秒”。默认优先级 0 即可：
     * 控制器在 -1 先更新，玩家控制器在本组件之前挂载，顺序天然正确。
     */
  })

  return null
}
