/* eslint-disable react-refresh/only-export-components -- 3D 零件/工具模块：组件与常量函数同文件导出，非 HMR 边界 */
/**
 * Greebles 全息/能量件：全息扫描环 / 能量环 / 能量条 / 能量流 / 全息面板 / 数据环
 * 自 Greebles.tsx 拆出（2026-12-18），对外经 Greebles.tsx 统一再导出。
 */

import * as THREE from 'three'
import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import type { BoxSpec } from './greebleCore'
import { brightColor, mergedBoxes } from './greebleCore'

/** 全息面板纹理（网格 + 边框 + 数据块），模块级缓存一次生成 */
let holoPanelTex: THREE.CanvasTexture | null = null

function getHoloPanelTexture(): THREE.CanvasTexture {
  if (holoPanelTex) return holoPanelTex
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 192
  const ctx = canvas.getContext('2d')!
  ctx.clearRect(0, 0, 256, 192)
  // 细网格
  ctx.strokeStyle = 'rgba(80,220,255,0.45)'
  ctx.lineWidth = 1
  for (let x = 16; x < 256; x += 16) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 192); ctx.stroke()
  }
  for (let y = 16; y < 192; y += 16) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(256, y); ctx.stroke()
  }
  // 边框
  ctx.strokeStyle = 'rgba(150,240,255,0.9)'
  ctx.lineWidth = 3
  ctx.strokeRect(3, 3, 250, 186)
  // 数据块（条形/矩形，像读数）
  ctx.fillStyle = 'rgba(90,225,255,0.4)'
  ctx.fillRect(18, 24, 56, 22)
  ctx.fillRect(92, 24, 140, 10)
  ctx.fillRect(92, 40, 100, 8)
  ctx.fillRect(18, 60, 214, 7)
  ctx.fillRect(18, 74, 180, 7)
  ctx.fillRect(18, 88, 200, 7)
  ctx.fillRect(18, 120, 40, 40)
  ctx.fillRect(70, 120, 40, 40)
  ctx.fillRect(122, 120, 40, 40)
  ctx.fillRect(174, 120, 40, 40)
  holoPanelTex = new THREE.CanvasTexture(canvas)
  holoPanelTex.colorSpace = THREE.SRGBColorSpace
  holoPanelTex.anisotropy = 4
  return holoPanelTex
}

/**
 * HoloScanRing — 套在模型外的全息扫描环（线框双环 + 径向刻度），
 * 在 y0→y1 间缓慢上下移动并自旋，像扫描仪掠过，是最直观的科技感符号。
 */
export function HoloScanRing({
  radius,
  y0 = 0.3,
  y1 = 3,
  speed = 0.55,
  spin = 0.45,
  color = '#35e0ff',
  ticks = 48,
}: {
  radius: number
  y0?: number
  y1?: number
  speed?: number
  spin?: number
  color?: string
  ticks?: number
}) {
  const ref = useRef<THREE.Group>(null)
  const tickGeo = useMemo(() => {
    const specs: BoxSpec[] = []
    for (let i = 0; i < ticks; i++) {
      const a = (i / ticks) * Math.PI * 2
      const long = i % 4 === 0 ? 0.16 : 0.07
      specs.push({
        p: [Math.cos(a) * (radius + 0.05), 0, Math.sin(a) * (radius + 0.05)],
        s: [long, 0.014, 0.014],
        r: [0, -a, 0],
      })
    }
    return mergedBoxes(specs)
  }, [radius, ticks])

  useFrame((state) => {
    const g = ref.current
    if (!g) return
    const t = state.clock.elapsedTime * speed
    g.position.y = y0 + (Math.sin(t) * 0.5 + 0.5) * (y1 - y0)
    g.rotation.y = state.clock.elapsedTime * spin
  })

  return (
    <group ref={ref} raycast={() => null}>
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[radius, 0.012, 6, 100]} />
        <meshBasicMaterial color={brightColor(color, 2.0)} transparent opacity={0.6} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
      </mesh>
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, -0.06, 0]}>
        <torusGeometry args={[radius * 0.93, 0.008, 6, 100]} />
        <meshBasicMaterial color={brightColor(color, 1.6)} transparent opacity={0.35} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
      </mesh>
      <mesh geometry={tickGeo}>
        <meshBasicMaterial color={brightColor(color, 2.3)} transparent opacity={0.9} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
      </mesh>
    </group>
  )
}

/**
 * EnergyRing — 指定高度的发光能量环（脉冲呼吸），表现能量节点。
 */
export function EnergyRing({
  radius,
  y,
  tube = 0.02,
  color = '#35e0ff',
  opacity = 0.9,
  pulse = true,
}: {
  radius: number
  y: number
  tube?: number
  color?: string
  opacity?: number
  pulse?: boolean
}) {
  const matRef = useRef<THREE.MeshBasicMaterial>(null)
  useFrame((state) => {
    if (pulse && matRef.current) matRef.current.opacity = opacity * (0.7 + 0.3 * Math.sin(state.clock.elapsedTime * 2.2))
  })
  return (
    <mesh position={[0, y, 0]} rotation={[Math.PI / 2, 0, 0]} raycast={() => null}>
      <torusGeometry args={[radius, tube, 8, 80]} />
      <meshBasicMaterial ref={matRef} color={brightColor(color, 2.0)} transparent opacity={opacity} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
    </mesh>
  )
}

/**
 * EnergyBars — 表面 N 条竖直发光灯带（合并单 mesh），让模型「通电」。
 */
export function EnergyBars({
  radius,
  y0,
  y1,
  count = 4,
  width = 0.03,
  offset = 0,
  color = '#35e0ff',
  opacity = 0.85,
}: {
  radius: number
  y0: number
  y1: number
  count?: number
  width?: number
  offset?: number
  color?: string
  opacity?: number
}) {
  const geo = useMemo(() => {
    const specs: BoxSpec[] = []
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + offset
      specs.push({
        p: [Math.cos(a) * radius, (y0 + y1) / 2, Math.sin(a) * radius],
        s: [width, y1 - y0, width],
      })
    }
    return mergedBoxes(specs)
  }, [radius, y0, y1, count, width, offset])
  return (
    <mesh geometry={geo} raycast={() => null}>
      <meshBasicMaterial color={brightColor(color, 1.95)} transparent opacity={opacity} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
    </mesh>
  )
}

/**
 * EnergyFlow — 沿圆柱表面上升（并缓旋）的发光光点流（Points），
 * 表现能量自下而上循环汇聚。
 */
export function EnergyFlow({
  radius,
  y0,
  y1,
  count = 24,
  color = '#8ff0ff',
  size = 0.05,
  speed = 0.5,
  spin = 0.6,
}: {
  radius: number
  y0: number
  y1: number
  count?: number
  color?: string
  size?: number
  speed?: number
  spin?: number
}) {
  const ref = useRef<THREE.Points>(null)
  const positions = useMemo(() => new Float32Array(count * 3), [count])
  const seeds = useMemo(() => {
    // 每点：[相位(沿轴), 初始角度]
    return Array.from({ length: count }).map((_, i) => [i / count, (i * 2.39996) % (Math.PI * 2)] as [number, number])
  }, [count])

  useFrame((state) => {
    const pts = ref.current
    if (!pts) return
    const t = state.clock.elapsedTime * speed
    for (let i = 0; i < count; i++) {
      const f = (seeds[i][0] + t) % 1
      const a = seeds[i][1] + f * spin * Math.PI * 2
      positions[i * 3] = Math.cos(a) * radius
      positions[i * 3 + 1] = y0 + f * (y1 - y0)
      positions[i * 3 + 2] = Math.sin(a) * radius
    }
    ;(pts.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true
  })

  return (
    <points ref={ref} raycast={() => null}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <pointsMaterial color={brightColor(color, 2.1)} size={size} transparent opacity={0.95} blending={THREE.AdditiveBlending} depthWrite={false} sizeAttenuation toneMapped={false} />
    </points>
  )
}

/**
 * HoloPanel — 全息数据面板（带网格/数据块纹理，additive）。
 */
export function HoloPanel({
  position = [0, 0, 0],
  rotation = [0, 0, 0],
  width = 1,
  height = 0.75,
  color = '#7fe9ff',
  opacity = 0.7,
}: {
  position?: [number, number, number]
  rotation?: [number, number, number]
  width?: number
  height?: number
  color?: string
  opacity?: number
}) {
  const tex = useMemo(getHoloPanelTexture, [])
  return (
    <mesh position={position} rotation={rotation} raycast={() => null}>
      <planeGeometry args={[width, height]} />
      <meshBasicMaterial map={tex} color={color} transparent opacity={opacity} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} />
    </mesh>
  )
}

/**
 * HoloDataRing — 展示台/建筑上方缓慢旋转的全息数据环（细环 + 刻度 + 节点方块）。
 */
export function HoloDataRing({
  radius,
  y = 0.1,
  color = '#35e0ff',
  speed = 0.25,
  nodes = 6,
}: {
  radius: number
  y?: number
  color?: string
  speed?: number
  nodes?: number
}) {
  const ref = useRef<THREE.Group>(null)
  const geo = useMemo(() => {
    const specs: BoxSpec[] = []
    const ticks = 72
    for (let i = 0; i < ticks; i++) {
      const a = (i / ticks) * Math.PI * 2
      const long = i % 6 === 0 ? 0.14 : 0.06
      specs.push({
        p: [Math.cos(a) * (radius + 0.04), 0, Math.sin(a) * (radius + 0.04)],
        s: [long, 0.012, 0.012],
        r: [0, -a, 0],
      })
    }
    for (let i = 0; i < nodes; i++) {
      const a = (i / nodes) * Math.PI * 2
      specs.push({
        p: [Math.cos(a) * radius, 0.05, Math.sin(a) * radius],
        s: [0.1, 0.1, 0.1],
      })
    }
    return mergedBoxes(specs)
  }, [radius, nodes])

  useFrame((state) => {
    if (ref.current) ref.current.rotation.y = state.clock.elapsedTime * speed
  })

  return (
    <group ref={ref} position={[0, y, 0]} raycast={() => null}>
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[radius, 0.008, 6, 120]} />
        <meshBasicMaterial color={brightColor(color, 1.9)} transparent opacity={0.55} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
      </mesh>
      <mesh geometry={geo}>
        <meshBasicMaterial color={brightColor(color, 2.2)} transparent opacity={0.9} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
      </mesh>
    </group>
  )
}
