import { useMemo } from 'react'
import * as THREE from 'three'

/**
 * 货运集装箱挂载组（G2 返航视觉差异化）
 * ------------------------------------------------------------
 * 返航（站/地→月）重载合金/组件：船体周围挂一圈暗金属货箱，
 * 箱体棱边一条发光条（受载指示灯），低成本高辨识度——
 * 不走 GLB 替换，BoxGeometry 直接挂，性能开销可忽略。
 *
 * 坐标系：绕 Y 轴均布一圈，箱体外向。可挂任意组（火箭二级 / 穿梭船体）。
 */
export default function CargoPods({
  count = 4,
  radius = 1.28,
  y = 0,
  size = 0.34,
  visible = true,
}: {
  /** 货箱数量 */
  count?: number
  /** 挂载半径（贴着船体蒙皮外侧） */
  radius?: number
  /** 挂载高度（局部 Y） */
  y?: number
  /** 单箱边长 */
  size?: number
  visible?: boolean
}) {
  // 暗金属箱体 + 暖色发光条：两种材质全局共享，逐箱不 new
  const mats = useMemo(() => {
    const crate = new THREE.MeshStandardMaterial({
      color: '#2c353d',
      metalness: 0.78,
      roughness: 0.42,
    })
    const strip = new THREE.MeshStandardMaterial({
      color: '#3a2c1c',
      emissive: new THREE.Color('#ffb066'),
      emissiveIntensity: 1.7,
      metalness: 0.2,
      roughness: 0.6,
    })
    return { crate, strip }
  }, [])

  return (
    <group visible={visible} name="cargo-pods" userData={{ cargoPods: count }}>
      {Array.from({ length: count }).map((_, i) => {
        const a = (i / count) * Math.PI * 2 + Math.PI / 4
        const x = Math.cos(a) * radius
        const z = Math.sin(a) * radius
        return (
          <group key={i} position={[x, y, z]} rotation={[0, -a, 0]}>
            {/* 箱体 */}
            <mesh material={mats.crate} raycast={() => null}>
              <boxGeometry args={[size, size * 0.78, size * 1.35]} />
            </mesh>
            {/* 受载指示条（外向面） */}
            <mesh position={[size * 0.52, 0, 0]} material={mats.strip} raycast={() => null}>
              <boxGeometry args={[0.022, size * 0.2, size * 1.02]} />
            </mesh>
            {/* 箱体棱线高光（细框，读出"集装箱"结构而不是一块砖） */}
            <lineSegments position={[0, 0, 0]} raycast={() => null}>
              <edgesGeometry args={[new THREE.BoxGeometry(size, size * 0.78, size * 1.35)]} />
              <lineBasicMaterial color="#5c6b78" transparent opacity={0.55} />
            </lineSegments>
          </group>
        )
      })}
    </group>
  )
}
