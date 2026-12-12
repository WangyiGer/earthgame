import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { BOARD_DURATION, launchClock } from '../rocketTimeline'
import { rocketLiftAt } from '../lunarLaunch'
import { useGame } from '../../store/useStore'

/**
 * 点火 / 起飞冲击波
 * ------------------------------------------------------------
 * 月面无空气，尾焰不会像地球那样卷起蘑菇云，但发动机仍会把台面月尘
 * 沿径向推出去。这里用两圈很薄的加法环做“尘浪 / 压力波”：
 *   · 第一圈暖灰，贴着台面先扩散，读作月尘；
 *   · 第二圈冷青，延迟 0.28s 出现，读作发动机压力锋；
 *   · 环只在点火后 3.6s 内、且一级仍低于 28 单位时可见，
 *     避免高空画面里台面还在持续冒圈。
 *
 * 只有一个 ringGeometry，几何与材质都固定；每帧只改 scale/opacity，
 * 不 new 对象、不加 pass，符合项目“同类对象用池/复用”的约束。
 */
const GROUND_Y = 0.16
const LIFE = 3.6

export default function LaunchShockwave() {
  const ringRefs = useRef<(THREE.Mesh | null)[]>([])
  const mats = useMemo(
    () => [
      new THREE.MeshBasicMaterial({
        color: '#c9b9a5',
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
        side: THREE.DoubleSide,
      }),
      new THREE.MeshBasicMaterial({
        color: '#8fd6ff',
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
        side: THREE.DoubleSide,
      }),
    ],
    [],
  )

  useFrame((state) => {
    const gs = useGame.getState().gameState
    const inSequence =
      gs === 'ROCKET_BOARDING' ||
      gs === 'ROCKET_FLIGHT' ||
      gs === 'ROCKET_COCKPIT' ||
      gs === 'ROCKET_APPROACH' ||
      gs === 'ROCKET_DOCKING' ||
      gs === 'SCENE_TRANSITION'
    const ft =
      launchClock.t0 === null
        ? 0
        : Math.max(0, state.clock.elapsedTime - launchClock.t0 - BOARD_DURATION)
    const lift = inSequence ? rocketLiftAt(ft) : 0

    for (let i = 0; i < ringRefs.current.length; i++) {
      const mesh = ringRefs.current[i]
      if (!mesh) continue
      const delay = i * 0.28
      const age = ft - delay
      const on = inSequence && ft > 0.02 && age > 0 && age < LIFE && lift < 28
      mesh.visible = on
      if (!on) {
        mats[i].opacity = 0
        continue
      }
      const k = Math.min(1, age / LIFE)
      const radius = 1.15 + age * 3.4
      mesh.scale.setScalar(radius)
      mats[i].opacity = Math.pow(1 - k, 1.7) * (i === 0 ? 0.2 : 0.11)
    }
  })

  return (
    <group name="launch-shockwave">
      {[0, 1].map((i) => (
        <mesh
          key={i}
          name={`shock-ring-${i}`}
          ref={(el) => {
            ringRefs.current[i] = el
          }}
          position={[0, GROUND_Y + i * 0.012, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          visible={false}
          raycast={() => null}
          material={mats[i]}
        >
          <ringGeometry args={[0.82, 1, 64]} />
        </mesh>
      ))}
    </group>
  )
}
