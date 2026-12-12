/**
 * DustTrail —— 载具扬尘尾迹（2026-12-12 重写）
 * 原文件丢失。这里用 Points 做轻量粒子：围绕 anchor 生成，沿 drift 缓慢飘散并淡出。
 * 约束：不使用独立 mesh 数组，单 Points 一次 draw call。
 */
import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'

export interface DustTrailProps {
  anchor: [number, number, number]
  drift: [number, number, number]
  label?: string
  count?: number
  color?: string
  opacity?: number
}

const rnd = (i: number, k: number) => {
  const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453
  return (v - Math.floor(v)) - 0.5
}

export default function DustTrail({
  anchor,
  drift,
  label,
  count = 26,
  color = '#cfd2d4',
  opacity = 0.22,
}: DustTrailProps) {
  const ref = useRef<THREE.Points>(null)

  const { positions, base } = useMemo(() => {
    const pos = new Float32Array(count * 3)
    const ba = new Float32Array(count * 3)
    for (let i = 0; i < count; i++) {
      const x = anchor[0] + rnd(i, 1) * 0.9
      const y = anchor[1] + rnd(i, 2) * 0.5
      const z = anchor[2] + rnd(i, 3) * 0.9
      pos.set([x, y, z], i * 3)
      ba.set([x, y, z], i * 3)
    }
    return { positions: pos, base: ba }
  }, [anchor[0], anchor[1], anchor[2], count])

  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(positions.slice(), 3))
    return g
  }, [positions])

  const mat = useMemo(
    () =>
      new THREE.PointsMaterial({
        color,
        size: 0.26,
        transparent: true,
        opacity,
        depthWrite: false,
        sizeAttenuation: true,
      }),
    [color, opacity],
  )

  const t = useRef(0)

  useFrame((_, dt) => {
    t.current += dt
    const attr = geo.getAttribute('position') as THREE.BufferAttribute
    const arr = attr.array as Float32Array
    for (let i = 0; i < count; i++) {
      const life = 2.2
      const age = (t.current + i * 0.13) % life
      const k = age / life
      const j = i * 3
      arr[j] = base[j] + drift[0] * k * 1.6
      arr[j + 1] = base[j + 1] + drift[1] * k * 1.6 + 0.06 * Math.sin(t.current * 2 + i)
      arr[j + 2] = base[j + 2] + drift[2] * k * 1.6
    }
    attr.needsUpdate = true
    mat.opacity = opacity * 0.9
  })

  return <points ref={ref} geometry={geo} material={mat} name={label ?? 'dust-trail'} raycast={() => null} />
}
