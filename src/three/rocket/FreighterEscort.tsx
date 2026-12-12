import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { BOARD_DURATION, FLIGHT_DURATION, launchClock } from '../rocketTimeline'
import {
  SHUTTLE_BOARD_POS,
  SHUTTLE_FLIGHT_LOOK,
  SHUTTLE_FLIGHT_POS,
} from '../RocketSequence'
import { makeSoftTexture } from './flameTexture'
import { PLUME_WARM, isReturnRoute } from './plumePalette'
import CargoPods from './CargoPods'
import { useGame } from '../../store/useStore'

/**
 * 返航货运穿梭船（G2 航线视觉差异化）
 * ------------------------------------------------------------
 * 去程（月→站）是登月火箭的淡蓝尾焰；返航（站/地→月）重载合金/组件，
 * shuttle 过场里本船全程伴飞 —— 暗金属货箱挂载 + 深橙/亮黄尾焰，
 * 与去程一眼拉开差距。
 *
 * 路径：复制 RocketSequence 的 shuttle 运镜（BOARD_POS → FLIGHT_POS / LOOK），
 * 站在相机前方约 2.8 单位 + 右肩偏移，**不依赖场景内几何**，
 * 空间站内景 / 地球场景共用同一套常量，两处都能稳定入画。
 *
 * 模型口径：程序化 BoxGeometry/CylinderGeometry（用户 G2 建议——
 * 不换 GLB、挂几个发光小方块模拟货箱），性能开销可忽略。
 * 鼻尖朝 +Z（Object3D.lookAt 对普通对象把 +Z 转向目标）。
 */
export default function FreighterEscort() {
  const group = useRef<THREE.Group>(null)
  const coreRef = useRef<THREE.Sprite>(null)
  const haloRef = useRef<THREE.Sprite>(null)
  const lightRef = useRef<THREE.PointLight>(null)
  const halo = useMemo(() => makeSoftTexture(0.22), [])
  const flame = useMemo(() => makeSoftTexture(0.5), [])
  const tmp = useMemo(
    () => ({
      cam: new THREE.Vector3(),
      look: new THREE.Vector3(),
      fwd: new THREE.Vector3(),
      right: new THREE.Vector3(),
      up: new THREE.Vector3(0, 1, 0),
      pos: new THREE.Vector3(),
      target: new THREE.Vector3(),
    }),
    [],
  )

  useFrame((state) => {
    const g = group.current
    if (!g) return
    const s = useGame.getState()
    // 只在飞行段伴飞：登舰段相机还在向气闸收束，货船会"撞"进镜头。
    const active =
      (s.gameState === 'ROCKET_FLIGHT' || s.gameState === 'SCENE_TRANSITION') && isReturnRoute(s.rocketRoute)

    if (import.meta.env.DEV) {
      ;(window as unknown as { __freighter?: { visible: boolean; warm: boolean; pods: number } }).__freighter = {
        visible: active,
        warm: true,
        pods: 4,
      }
    }

    g.visible = active
    if (!active) return

    const el = launchClock.t0 === null ? 0 : state.clock.elapsedTime - launchClock.t0
    const fe = THREE.MathUtils.smoothstep(
      THREE.MathUtils.clamp((el - BOARD_DURATION) / FLIGHT_DURATION, 0, 1),
      0,
      1,
    )
    // 与 RocketSequence 的 shuttle 运镜逐帧对齐：飞行段相机固定看 FLIGHT_LOOK
    tmp.cam.copy(SHUTTLE_BOARD_POS).lerp(SHUTTLE_FLIGHT_POS, fe)
    tmp.look.copy(SHUTTLE_FLIGHT_LOOK)
    tmp.fwd.copy(tmp.look).sub(tmp.cam).normalize()
    tmp.right.copy(tmp.fwd).cross(tmp.up).normalize()
    tmp.pos.copy(tmp.cam).addScaledVector(tmp.fwd, 2.55).addScaledVector(tmp.right, 0.55).addScaledVector(tmp.up, 0.14)
    g.position.copy(tmp.pos)
    // 3/4 侧后朝向：正尾视角下船体恰好被尾焰光晕吞掉，
    // 把鼻尖偏向航迹右侧 ~28°，船身从光晕旁探出来，货箱环也有了深度感。
    tmp.target.copy(tmp.pos).addScaledVector(tmp.fwd, 4).addScaledVector(tmp.right, 2.1)
    g.lookAt(tmp.target)

    // 尾焰脉动：两层 sprite 错相闪烁 + 光源同步
    const t = state.clock.elapsedTime
    const flicker = 1 + Math.sin(t * 19) * 0.1 + Math.sin(t * 37) * 0.06
    if (coreRef.current) {
      const k = 1 + fe * 0.5 // 转移段逐渐拉长（重载加速）
      coreRef.current.scale.set(0.2 * flicker, 0.2 * k * flicker, 1)
    }
    if (haloRef.current) {
      haloRef.current.scale.set(0.52 * flicker, 0.52 * flicker, 1)
    }
    if (lightRef.current) {
      lightRef.current.intensity = 2.6 * flicker
    }
  })

  return (
    <group ref={group} visible={false} name="return-freighter" scale={1.15} raycast={() => null}>
      {/* 主舱体：暗金属圆柱（鼻尖 +Z） */}
      <mesh rotation={[Math.PI / 2, 0, 0]} raycast={() => null}>
        <cylinderGeometry args={[0.17, 0.17, 0.52, 18]} />
        <meshStandardMaterial color="#46525e" metalness={0.8} roughness={0.38} />
      </mesh>
      {/* 鼻锥 */}
      <mesh position={[0, 0, 0.36]} rotation={[Math.PI / 2, 0, 0]} raycast={() => null}>
        <coneGeometry args={[0.17, 0.22, 18]} />
        <meshStandardMaterial color="#55636f" metalness={0.82} roughness={0.34} />
      </mesh>
      {/* 舷窗条（受载指挥舱） */}
      <mesh position={[0, 0.12, 0.12]} raycast={() => null}>
        <boxGeometry args={[0.13, 0.035, 0.16]} />
        <meshStandardMaterial
          color="#0d1216"
          emissive={new THREE.Color('#7fe9ff')}
          emissiveIntensity={1.15}
          metalness={0.3}
          roughness={0.5}
        />
      </mesh>
      {/* 发动机短舱（尾端 -Z） */}
      <mesh position={[0, 0, -0.32]} rotation={[Math.PI / 2, 0, 0]} raycast={() => null}>
        <cylinderGeometry args={[0.13, 0.17, 0.16, 16]} />
        <meshStandardMaterial color="#39434d" metalness={0.72} roughness={0.5} />
      </mesh>

      {/* 货箱挂载环：绕船体中轴（局部 Y 对准船体 Z 轴） */}
      <group rotation={[Math.PI / 2, 0, 0]}>
        <CargoPods count={4} radius={0.32} y={0} size={0.16} />
      </group>

      {/* 深橙尾焰核心（-Z 端向下喷的即视感由 sprite 中心控制） */}
      <sprite ref={coreRef} position={[0, 0, -0.52]} scale={[0.2, 0.2, 1]} raycast={() => null}>
        <spriteMaterial
          map={flame}
          color={new THREE.Color(...PLUME_WARM.core)}
          transparent
          opacity={0.9}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </sprite>
      {/* 亮黄外晕 */}
      <sprite ref={haloRef} position={[0, 0, -0.58]} scale={[0.52, 0.52, 1]} raycast={() => null}>
        <spriteMaterial
          map={halo}
          color={new THREE.Color(...PLUME_WARM.halo)}
          transparent
          opacity={0.3}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </sprite>
      <pointLight ref={lightRef} position={[0, 0, -0.6]} color={PLUME_WARM.light} intensity={2.6} distance={7} decay={1.8} />
      {/* 相机侧补光：纯黑船体在星空里只剩剪影，一盏弱冷光让货箱结构可读 */}
      <pointLight position={[0.6, 0.5, -1.2]} color="#9fb8cc" intensity={1.6} distance={5} decay={1.7} />
    </group>
  )
}
