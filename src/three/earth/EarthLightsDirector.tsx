/**
 * 地球灯光导演（F3）
 * ---------------------------------------------------------------------------
 * 每帧根据当前演出写入 `earthLights`：
 *   - global 点火：0–2s 全球断电 → 2–7.5s 涟漪复亮 → 蓝白过曝闪光；
 *   - departure：开场一次强烈的加速闪光；
 *   - 其它状态：所有值阻尼归零，不影响常规游戏。
 */

import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { useGame } from '../../store/useStore'
import { cinematicElapsed } from '../../game/cinematics'
import { earthLights, smoothstep01 } from './earthLights'

export default function EarthLightsDirector() {
  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05)
    const g = useGame.getState()
    const cine = g.cinematic
    const kind = cine?.kind ?? null
    const el = cine ? cinematicElapsed(cine.startedAt, Date.now()) : 0

    let blackout = 0
    let ripple = 0
    let ignition = 0
    let flash = 0

    if (kind === 'global') {
      // 0–2s：把全球灯光压到 0（“为发动机让电”）
      blackout = smoothstep01(el / 2)
      // 2s 起：波前从发动机阵列向外扩散，5.5 秒扫过整个半球
      ripple = Math.min(1, Math.max(0, (el - 2) / 5.5))
      ignition = smoothstep01((el - 2) / 1.6)
      // 两个尖峰：断电完成的瞬间 / 全球点亮确认
      const f1 = Math.max(0, 1 - Math.abs(el - 2.0) / 0.55)
      const f2 = Math.max(0, 1 - Math.abs(el - 6.8) / 0.8)
      flash = Math.max(f1, f2 * 0.85)
    } else if (kind === 'departure') {
      // 启航：前 3 秒一次行星级点火闪光，之后交给星空拖尾
      flash = Math.max(0, 1 - Math.abs(el - 0.8) / 1.2) * 0.7
    }

    const damp = (cur: number, target: number, lambda: number) =>
      THREE.MathUtils.damp(cur, target, lambda, dt)

    earthLights.blackout = damp(earthLights.blackout, blackout, 6)
    earthLights.ripple = damp(earthLights.ripple, ripple, 8)
    earthLights.ignition = damp(earthLights.ignition, ignition, 5)
    earthLights.flash = damp(earthLights.flash, flash, 9)

    if (import.meta.env.DEV) {
      ;(window as unknown as { __earthLights?: unknown }).__earthLights = {
        kind,
        blackout: +earthLights.blackout.toFixed(3),
        ripple: +earthLights.ripple.toFixed(3),
        ignition: +earthLights.ignition.toFixed(3),
        flash: +earthLights.flash.toFixed(3),
      }
    }
  })

  return null
}
