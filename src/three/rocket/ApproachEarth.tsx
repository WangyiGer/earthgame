import { useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { useTexture } from '@react-three/drei'
import { useGame } from '../../store/useStore'

/**
 * §201 交会段地球弧形背景（THE ARK ISS 在地球轨道）
 * ================================================================
 * 白幕转场（月面 → 地球轨道）揭开后：10.5 km 方舟站悬在地球弧线前——
 * 电影《流浪地球2》构图：地球弧形横贯画面下部（顶缘俯角 ~18°），
 * 大气辉光沿弧缘。挂在 stage2（飞船局部系）下，与站体/飞船同随动。
 *
 * 尺度：球半径 8000 单位、中心 (0,-9300,-2600)——距相机 ~9653，
 * 角半径 asin(8000/9653) ≈ 56°（弧形横跨全宽）；far 已在 CockpitView 放宽到 25000。
 * 贴图与 EarthSky 同 URL（drei useTexture 缓存共享，零额外下载）。
 * meshBasic 直出（不受月面太阳方向影响，构图确定；toneMapped=false 保持鲜亮）。
 * 仅 ROCKET_APPROACH / ROCKET_DOCKING 可见；raycast 关、不投影、不参与签名场景。
 */

const EARTH_POS: [number, number, number] = [0, -9300, -2600]
const EARTH_R = 8000

export default function ApproachEarth() {
  const root = useRef<THREE.Group>(null)
  const earth = useRef<THREE.Mesh>(null)
  const clouds = useRef<THREE.Mesh>(null)
  const [dayMap, cloudMap, cloudAlpha] = useTexture([
    '/textures/earth-day-frozen-4k.jpg',
    '/textures/earth-clouds-4k-hi.jpg',
    '/textures/earth-clouds-alpha-2k.png',
  ])

  useFrame((_, delta) => {
    const g = useGame.getState().gameState
    if (root.current) root.current.visible = g === 'ROCKET_APPROACH' || g === 'ROCKET_DOCKING'
    const dt = Math.min(delta, 0.05)
    if (earth.current) earth.current.rotation.y += dt * 0.001
    if (clouds.current) clouds.current.rotation.y += dt * 0.0018
  })

  return (
    <group ref={root} position={EARTH_POS} visible={false}>
      {/* 地球本体：昼面直出 + 缓慢自转 */}
      <mesh ref={earth} scale={EARTH_R} raycast={() => null}>
        <sphereGeometry args={[1, 96, 64]} />
        <meshBasicMaterial map={dayMap} color="#c8dcee" toneMapped={false} />
      </mesh>
      {/* 云壳：alpha 通道挖洞 + 独立自转 */}
      <mesh ref={clouds} scale={EARTH_R * 1.012} raycast={() => null}>
        <sphereGeometry args={[1, 96, 64]} />
        <meshBasicMaterial
          map={cloudMap}
          alphaMap={cloudAlpha}
          transparent
          opacity={0.6}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
      {/* 大气辉光：背面放大球 + additive（弧缘蓝光） */}
      <mesh scale={EARTH_R * 1.045} raycast={() => null}>
        <sphereGeometry args={[1, 64, 48]} />
        <meshBasicMaterial
          color="#5a9fe0"
          transparent
          opacity={0.22}
          side={THREE.BackSide}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
    </group>
  )
}
