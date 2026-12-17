import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'

/**
 * 大气氛围粒子（阶段⑩ · 重工业氛围感）
 * ----------------------------------------------------------------
 * 缓慢漂移的尘埃/冰晶（Additive Points，单 draw call）：
 * 地表低空一层薄雾质感，掩盖模型边缘的「塑料感」。
 * earth：冷蓝尘埃（更飘）；luna：月尘灰（更沉、更慢）。
 */
export default function AtmosphereMotes({
  count = 240,
  color = '#9fc6e8',
  size = 0.1,
  opacity = 0.34,
  extent = 90,
  height = 26,
  speed = 0.6,
  yBase = 0.5,
}: {
  count?: number
  color?: string
  size?: number
  opacity?: number
  extent?: number
  height?: number
  speed?: number
  yBase?: number
}) {
  const ref = useRef<THREE.Points>(null)
  /** 柔边径向尘埃贴图：避免默认方形点精灵在月面/地表读成「白色纸屑」 */
  const sprite = useMemo(() => {
    const c = document.createElement('canvas')
    c.width = 64
    c.height = 64
    const ctx = c.getContext('2d')!
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32)
    g.addColorStop(0, 'rgba(255,255,255,0.95)')
    g.addColorStop(0.35, 'rgba(255,255,255,0.5)')
    g.addColorStop(1, 'rgba(255,255,255,0)')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, 64, 64)
    const t = new THREE.CanvasTexture(c)
    t.colorSpace = THREE.SRGBColorSpace
    return t
  }, [])
  useEffect(() => () => sprite.dispose(), [sprite])

  const { positions, seeds } = useMemo(() => {
    const rng = (i: number) => {
      const x = Math.sin(i * 127.1 + 311.7) * 43758.5453
      return x - Math.floor(x)
    }
    const positions = new Float32Array(count * 3)
    const seeds = new Float32Array(count)
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (rng(i) - 0.5) * extent
      positions[i * 3 + 1] = yBase + rng(i + 999) * height
      positions[i * 3 + 2] = (rng(i + 500) - 0.5) * extent
      seeds[i] = rng(i + 2000) * Math.PI * 2
    }
    return { positions, seeds }
  }, [count, extent, height, yBase])

  const base = useMemo(() => positions.slice(), [positions])

  useFrame((state) => {
    if (!ref.current) return
    const t = state.clock.elapsedTime
    const arr = ref.current.geometry.attributes.position.array as Float32Array
    for (let i = 0; i < count; i++) {
      const ph = seeds[i]
      arr[i * 3] = base[i * 3] + Math.sin(t * 0.11 * speed + ph) * 2.4
      arr[i * 3 + 1] = base[i * 3 + 1] + Math.sin(t * 0.07 * speed + ph * 2.0) * 1.1
      arr[i * 3 + 2] = base[i * 3 + 2] + Math.cos(t * 0.09 * speed + ph) * 2.4
    }
    ref.current.geometry.attributes.position.needsUpdate = true
  })

  return (
    <points ref={ref} frustumCulled={false}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <pointsMaterial
        map={sprite}
        color={color}
        size={size * 1.35}
        sizeAttenuation
        transparent
        opacity={opacity}
        blending={THREE.AdditiveBlending}
        depthWrite={false}
      />
    </points>
  )
}
