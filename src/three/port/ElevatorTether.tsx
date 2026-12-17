/**
 * 港区 · 太空电梯天梯（外部仰拍视觉锚点）
 * =================================================================
 * 从太空电梯气闸楼（`port-ark-airlock`，世界坐标约 (0, -11.5)，顶梁 y≈9.3）
 * 顶面升起一根贯穿云层的细亮缆索，外加淡淡能量鞘与缓慢攀升的轿厢光点。
 * 这是《流浪地球》“一根天梯直插天空”的港区外景母题：只做视觉，不带碰撞、
 * 不参与交互（乘梯仍走地球轨道场景的 ElevatorRide）。
 */
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'

const BASE_X = 0
const BASE_Y = 9.35
const BASE_Z = -11.5
const HEIGHT = 380
const BEAD_RANGE = 230

function makeGlowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 64
  c.height = 64
  const ctx = c.getContext('2d')!
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32)
  g.addColorStop(0, 'rgba(235,250,255,1)')
  g.addColorStop(0.28, 'rgba(160,230,255,0.62)')
  g.addColorStop(0.65, 'rgba(90,190,240,0.16)')
  g.addColorStop(1, 'rgba(60,150,220,0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 64, 64)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

export default function ElevatorTether() {
  const bead = useRef<THREE.Sprite>(null)
  const glowTex = useMemo(makeGlowTexture, [])
  useEffect(() => () => glowTex.dispose(), [glowTex])

  useFrame(({ clock }) => {
    const s = bead.current
    if (!s) return
    // 轿厢光点沿缆索缓慢攀升：单程约 26 秒，顶部渐隐后从锚地重新出发
    const t = (clock.elapsedTime * 0.038) % 1
    const eased = t * t * (3 - 2 * t)
    s.position.set(BASE_X, BASE_Y + 2 + eased * BEAD_RANGE, BASE_Z)
    const fade = Math.sin(t * Math.PI)
    ;(s.material as THREE.SpriteMaterial).opacity = 0.25 + 0.65 * fade
    const sc = 1.8 + 0.9 * fade
    s.scale.set(sc, sc, 1)
  })

  return (
    <group name="port-elevator-tether">
      {/* 主缆：极细高亮线（屏幕约 1–3px），雾会把它顶端自然融进天空 */}
      <mesh position={[BASE_X, BASE_Y + HEIGHT / 2, BASE_Z]} raycast={() => null}>
        <cylinderGeometry args={[0.022, 0.055, HEIGHT, 6, 1, true]} />
        <meshBasicMaterial color="#e8f7ff" transparent opacity={0.7} toneMapped={false} depthWrite={false} />
      </mesh>
      {/* 能量鞘：低透明度加法外晕，让细线在暗天里有冷光边 */}
      <mesh position={[BASE_X, BASE_Y + HEIGHT / 2, BASE_Z]} raycast={() => null}>
        <cylinderGeometry args={[0.09, 0.2, HEIGHT, 8, 1, true]} />
        <meshBasicMaterial
          color="#6fc9ee"
          transparent
          opacity={0.1}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
      {/* 锚点接驳箍：气闸楼顶梁中央的小型缆索锚具 */}
      <mesh position={[BASE_X, BASE_Y + 0.22, BASE_Z]} raycast={() => null}>
        <cylinderGeometry args={[0.36, 0.55, 0.44, 8]} />
        <meshStandardMaterial color="#39454f" metalness={0.6} roughness={0.42} />
      </mesh>
      <mesh position={[BASE_X, BASE_Y + 0.62, BASE_Z]} rotation={[Math.PI / 2, 0, 0]} raycast={() => null}>
        <torusGeometry args={[0.42, 0.07, 6, 16]} />
        <meshBasicMaterial color="#8fe6ff" transparent opacity={0.66} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
      </mesh>
      {/* 攀升轿厢光点 */}
      <sprite ref={bead} position={[BASE_X, BASE_Y + 2, BASE_Z]} scale={[2.2, 2.2, 1]} raycast={() => null}>
        <spriteMaterial
          map={glowTex}
          color="#a9ebff"
          transparent
          opacity={0.85}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </sprite>
    </group>
  )
}