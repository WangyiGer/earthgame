/**
 * 启航星空拖尾 + 中央引擎光斑（F3）
 * ---------------------------------------------------------------------------
 * 实现思路：
 *   - 星点不是 Points，而是 `LineSegments`：每颗星是一条从屏幕中心向外
 *     延伸的短线，整组固定在相机坐标系（每帧跟随相机位置/朝向）；
 *   - 拖尾长度由 `cinematicWarpFactor` 驱动，0→1 时线段拉长、透明度上升；
 *   - `depthTest=false`：拖尾属于纯银幕特效，允许盖在地球与 UI 之下；
 *   - 中央光斑用同一张程序化径向贴图做 Sprite，前 3 秒达到峰值后淡出。
 *
 * 全部只在 `cinematic.kind === 'departure'` 时可见，平时开销为 0。
 */

import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { useGame } from '../../store/useStore'
import { cinematicElapsed, cinematicWarpFactor } from '../../game/cinematics'
import { radialGlowTexture } from './glowTexture'

const STAR_COUNT = 520
const Z = -120

function mulberry32(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export default function StarStreaks() {
  const group = useRef<THREE.Group>(null)
  const lineMat = useRef<THREE.LineBasicMaterial>(null)
  const flare = useRef<THREE.Sprite>(null)
  const flareMat = useRef<THREE.SpriteMaterial>(null)

  const { geometry, base } = useMemo(() => {
    const rnd = mulberry32(9173)
    const base = new Float32Array(STAR_COUNT * 3)
    const pos = new Float32Array(STAR_COUNT * 6)
    for (let i = 0; i < STAR_COUNT; i++) {
      const x = (rnd() * 2 - 1) * 120
      const y = (rnd() * 2 - 1) * 74
      base[i * 3] = x
      base[i * 3 + 1] = y
      base[i * 3 + 2] = Z
      pos[i * 6] = x
      pos[i * 6 + 1] = y
      pos[i * 6 + 2] = Z
      pos[i * 6 + 3] = x
      pos[i * 6 + 4] = y
      pos[i * 6 + 5] = Z
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    return { geometry: geo, base }
  }, [])

  useEffect(() => () => geometry.dispose(), [geometry])

  useFrame((state, delta) => {
    const g = useGame.getState()
    const cine = g.cinematic
    const visible = cine?.kind === 'departure'
    if (group.current) {
      group.current.visible = visible
      if (visible) {
        group.current.position.copy(state.camera.position)
        group.current.quaternion.copy(state.camera.quaternion)
      }
    }
    if (!visible) return

    const el = cinematicElapsed(cine?.startedAt, Date.now())
    const w = cinematicWarpFactor('departure', el)
    const smooth = THREE.MathUtils.damp((lineMat.current?.opacity ?? 0) / 0.55 || 0, w, 4, Math.min(delta, 0.05))
    if (lineMat.current) lineMat.current.opacity = Math.min(1, 0.15 + 0.55 * smooth)

    const attr = geometry.getAttribute('position') as THREE.BufferAttribute
    const arr = attr.array as Float32Array
    const grow = 1 + 0.55 * w
    for (let i = 0; i < STAR_COUNT; i++) {
      const x = base[i * 3]
      const y = base[i * 3 + 1]
      arr[i * 6 + 3] = x * grow
      arr[i * 6 + 4] = y * grow
      arr[i * 6 + 5] = Z
    }
    attr.needsUpdate = true

    // 中央光斑：0.8s 峰值，3s 内收掉
    const f = Math.max(0, 1 - Math.abs(el - 0.8) / 2.4)
    if (flareMat.current) flareMat.current.opacity = f * 0.95
    if (flare.current) {
      const s = 26 + 96 * f
      flare.current.scale.set(s, s, 1)
    }
  })

  const glow = radialGlowTexture()

  return (
    <group ref={group} visible={false}>
      <lineSegments name="star-streaks" geometry={geometry} frustumCulled={false} renderOrder={9}>
        <lineBasicMaterial
          ref={lineMat}
          color="#cfefff"
          transparent
          opacity={0}
          blending={THREE.AdditiveBlending}
          depthTest={false}
          depthWrite={false}
          toneMapped={false}
        />
      </lineSegments>
      <sprite ref={flare} position={[0, 0, -90]} renderOrder={10} frustumCulled={false}>
        <spriteMaterial
          ref={flareMat}
          map={glow}
          color="#eaf6ff"
          transparent
          opacity={0}
          blending={THREE.AdditiveBlending}
          depthTest={false}
          depthWrite={false}
          toneMapped={false}
        />
      </sprite>
    </group>
  )
}
