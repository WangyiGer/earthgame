import * as THREE from 'three'
import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'

/** 影棚漂浮尘埃（Points，缓慢旋转，给背景一点空气感；冷灰白，像车间浮尘） */
function FloatingDust() {
  const ref = useRef<THREE.Points>(null)
  const refGroup = useRef<THREE.Group>(null)

  const positions = useMemo(() => {
    const count = 180
    const arr = new Float32Array(count * 3)
    for (let i = 0; i < count; i++) {
      const a = i * 2.39996
      const r = 2.2 + ((i * 0.618033) % 1) * 7.5
      arr[i * 3] = Math.cos(a) * r
      arr[i * 3 + 1] = 0.25 + ((i * 0.381966) % 1) * 6
      arr[i * 3 + 2] = Math.sin(a) * r
    }
    return arr
  }, [])

  useFrame((state, delta) => {
    if (refGroup.current) refGroup.current.rotation.y += Math.min(delta, 0.05) * 0.02
    if (ref.current) {
      const mat = ref.current.material as THREE.PointsMaterial
      mat.opacity = 0.16 + 0.05 * Math.sin(state.clock.elapsedTime * 0.6)
    }
  })

  return (
    <group ref={refGroup}>
      <points ref={ref} raycast={() => null}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[positions, 3]} />
        </bufferGeometry>
        <pointsMaterial
          color="#c9d2d8"
          size={0.035}
          transparent
          opacity={0.2}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          sizeAttenuation
        />
      </points>
    </group>
  )
}

/**
 * 展示间背景：近黑冷冻夜空（工业实用主义）+ 星尘。
 * 球壳只负责托住一片接近纯黑的深色天幕（半径大于 drei Stars 的 140，
 * 保证星空仍在前层可见）；不再有星云与彩色光晕。
 */
export default function StudioBackdrop() {
  return (
    <>
      <mesh scale={[-1, 1, 1]} renderOrder={-10} raycast={() => null} frustumCulled={false}>
        <sphereGeometry args={[180, 48, 32]} />
        <meshBasicMaterial color="#04070c" side={THREE.BackSide} depthWrite={false} toneMapped={false} />
      </mesh>
      <FloatingDust />
    </>
  )
}
