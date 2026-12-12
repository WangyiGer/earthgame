import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { BOARD_DURATION, launchClock } from '../rocketTimeline'
import { vacuumThrust } from './separation'
import { mecoFade } from './cockpit'
import { makeFlameTexture, makeSoftTexture } from './flameTexture'
import { vacuumPalette } from './plumePalette'
import { useGame } from '../../store/useStore'

/**
 * 二级真空发动机尾焰
 * ------------------------------------------------------------
 * 与一级海平面尾焰的三点差异（都是真空环境造成的，不是美术偏好）：
 *   1) 没有外压约束 → 尾焰呈"宽而散"的喇叭形，不是细长的锥
 *   2) 没有空气延迟燃烧 → 颜色偏蓝紫（CH4/LOX 的干净焰色），没有橘红余焰
 *   3) 没有马赫环（马赫环需要外界大气压把膨胀的燃气重新压缩）
 * 所以这里复用同一张"水滴"贴图，靠 scale.x 拉宽 + 透明度压低 + 去马赫环来区分，
 * 分离瞬间不会出现"换了一团火"的割裂感。
 *
 * 锚点来自模型的 `stage2_nozzle` 空节点（真空喷管出口），跟着二级走。
 */

const NOZZLE = 'stage2_nozzle'

export default function VacuumPlume({ stageRef, warm = false }: { stageRef: React.RefObject<THREE.Group | null>; warm?: boolean }) {
  const flameTex = useMemo(() => makeFlameTexture(), [])
  const halo = useMemo(() => makeSoftTexture(0.18), [])
  /** G2 航线配色：去程蓝紫 / 返航深橙+亮黄 */
  const pal = useMemo(() => vacuumPalette(warm), [warm])

  const node = useRef<THREE.Object3D | null>(null)
  const anchor = useRef<THREE.Group>(null)
  const coreRef = useRef<THREE.Sprite>(null)
  const outerRef = useRef<THREE.Sprite>(null)
  const glowRef = useRef<THREE.Sprite>(null)
  const lightRef = useRef<THREE.PointLight>(null)
  const tmp = useMemo(() => new THREE.Vector3(), [])

  useFrame((state) => {
    const stage = stageRef.current
    if (!stage) return
    const t =
      launchClock.t0 === null ? 0 : Math.max(0, state.clock.elapsedTime - launchClock.t0 - BOARD_DURATION)
    const gs = useGame.getState().gameState
    const inSequence =
      gs === 'ROCKET_BOARDING' || gs === 'ROCKET_FLIGHT' || gs === 'ROCKET_COCKPIT' || gs === 'ROCKET_APPROACH' || gs === 'ROCKET_DOCKING' || gs === 'SCENE_TRANSITION'
    const th = inSequence ? vacuumThrust(t) * mecoFade(t, launchClock.cut) : 0
    const on = th > 0.01

    if (!node.current) node.current = stage.getObjectByName(NOZZLE) ?? null
    if (!node.current || !anchor.current) return
    node.current.getWorldPosition(tmp)
    anchor.current.position.copy(tmp)

    const flicker = 1 + Math.sin(state.clock.elapsedTime * 23) * 0.08 + Math.sin(state.clock.elapsedTime * 41) * 0.05
    if (coreRef.current) {
      coreRef.current.visible = on
      // 真空焰：横向明显拉宽（外压为零，燃气自由膨胀），纵向反而比海平面焰短
      coreRef.current.scale.set((1.5 + th * 0.9) * flicker, (1.2 + th * 1.9) * flicker, 1)
      ;(coreRef.current.material as THREE.SpriteMaterial).opacity = 0.3 + th * 0.28
    }
    if (outerRef.current) {
      outerRef.current.visible = on
      outerRef.current.scale.set((2.9 + th * 1.7) * flicker, (2.1 + th * 3.1) * flicker, 1)
      ;(outerRef.current.material as THREE.SpriteMaterial).opacity = 0.07 + th * 0.09
    }
    if (glowRef.current) {
      glowRef.current.visible = on
      const s = (1.4 + th * 1.2) * flicker
      glowRef.current.scale.set(s, s, 1)
      ;(glowRef.current.material as THREE.SpriteMaterial).opacity = 0.22 + th * 0.3
    }
    if (lightRef.current) {
      // §255：灯数恒定，只收强度（切 visible 会触发整场重编）
      lightRef.current.intensity = th * 12 * flicker
    }
  })

  return (
    <group ref={anchor}>
      {/* 内焰：冷白偏蓝（返航为亮黄），不拉满亮度（否则 Bloom 会把整团洗成白雾） */}
      <sprite ref={coreRef} position={[0, -0.05, 0]} center={[0.5, 1]} renderOrder={6} visible={false} raycast={() => null}>
        <spriteMaterial
          map={flameTex}
          color={new THREE.Color(...pal.core)}
          transparent
          opacity={0.5}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </sprite>
      {/* 外焰：蓝紫喇叭形（返航为深橙），真空里几乎无可见烟，只有一层很淡的辉光 */}
      <sprite ref={outerRef} position={[0, -0.15, 0]} center={[0.5, 1]} renderOrder={5} visible={false} raycast={() => null}>
        <spriteMaterial
          map={flameTex}
          color={new THREE.Color(...pal.outer)}
          transparent
          opacity={0.18}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </sprite>
      {/* 喷口光晕 */}
      <sprite ref={glowRef} position={[0, 0.1, 0]} visible={false} raycast={() => null}>
        <spriteMaterial
          map={halo}
          color={new THREE.Color(...pal.halo)}
          transparent
          opacity={0.3}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </sprite>
      <pointLight ref={lightRef} color={pal.light} intensity={0} distance={30} decay={1.8} />
    </group>
  )
}
