/* eslint-disable react-refresh/only-export-components -- 3D 零件/工具模块：组件与常量函数同文件导出，非 HMR 边界 */
/**
 * 港区发射工位 · 共享材质与光效底座：色调表 / Mats / useMats / Glow / 光柱 shader 与 LightShaft / 烟雾贴图与粒子数量常量
 * 自 PortLaunchSite.tsx 拆出（2026-12-18），对外经 PortLaunchSite.tsx 统一再导出。
 */

import { useMemo } from 'react'
import * as THREE from 'three'

export type V3 = [number, number, number]

const ORANGE = '#d36a2e'

const ORANGE_LIGHT = '#ff9b52'

const WHITE = '#d9ddd6'

const STEEL = '#26313b'

const STEEL_LIGHT = '#46535b'

const CONCRETE = '#4a4b47'

const RED = '#a5322b'

export type Mats = {
  white: THREE.MeshStandardMaterial
  steel: THREE.MeshStandardMaterial
  steelLight: THREE.MeshStandardMaterial
  orange: THREE.MeshStandardMaterial
  concrete: THREE.MeshStandardMaterial
  red: THREE.MeshStandardMaterial
  engine: THREE.MeshStandardMaterial
  glow: THREE.MeshBasicMaterial
  glowOrange: THREE.MeshBasicMaterial
  glass: THREE.MeshBasicMaterial
}

export function useMats(): Mats {
  return useMemo(() => {
    const standard = (color: string, metalness: number, roughness: number, emissive?: string, ei = 0) =>
      new THREE.MeshStandardMaterial({ color, metalness, roughness, emissive, emissiveIntensity: ei })
    return {
      white: standard(WHITE, 0.28, 0.52),
      steel: standard(STEEL, 0.78, 0.42),
      steelLight: standard(STEEL_LIGHT, 0.7, 0.5),
      orange: standard(ORANGE, 0.55, 0.52),
      concrete: standard(CONCRETE, 0.08, 0.92),
      red: standard(RED, 0.3, 0.58),
      engine: standard('#20242a', 0.8, 0.42, '#ff6a2a', 0.7),
      glow: new THREE.MeshBasicMaterial({
        color: '#ffe0a6', transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false,
      }),
      glowOrange: new THREE.MeshBasicMaterial({
        color: ORANGE_LIGHT, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false,
      }),
      glass: new THREE.MeshBasicMaterial({
        color: '#5bd8ef', transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false,
      }),
    }
  }, [])
}

export function Glow({
  position,
  scale = [1, 1, 1],
  color = '#ffe0a6',
  opacity = 0.95,
}: {
  position: V3
  scale?: V3
  color?: string
  opacity?: number
}) {
  return (
    <mesh position={position} scale={scale} raycast={() => null}>
      <sphereGeometry args={[1, 8, 6]} />
      <meshBasicMaterial
        color={color}
        transparent
        opacity={opacity}
        blending={THREE.AdditiveBlending}
        depthWrite={false}
      />
    </mesh>
  )
}

/* ---------------- 发射台 / 导流槽 ---------------- */

/**
 * 探照灯体积光：锥体两端做渐隐，避免旧版平不透明度锥体在远景里
 * 读成两块硬边半透明楔形。ConeGeometry 的 uv.y：0=锥尖，1=开口底缘。
 */
const SHAFT_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`

const SHAFT_FRAGMENT = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOpacity;
  varying vec2 vUv;
  void main() {
    float body = smoothstep(0.0, 0.45, vUv.y) * (1.0 - smoothstep(0.86, 1.0, vUv.y));
    float streaks = 0.72 + 0.28 * sin(vUv.x * 18.8495559);
    gl_FragColor = vec4(uColor, uOpacity * body * streaks);
  }
`

export function LightShaft({ x, y = 17, z = 0 }: { x: number; y?: number; z?: number }) {
  const uniforms = useMemo(
    () => ({ uColor: { value: new THREE.Color('#ffe1a0') }, uOpacity: { value: 0.1 } }),
    [],
  )
  return (
    <mesh position={[x, y, z]} rotation={[0, 0, Math.PI / 2]} raycast={() => null}>
      <coneGeometry args={[13, 13, 18, 1, true]} />
      <shaderMaterial
        vertexShader={SHAFT_VERTEX}
        fragmentShader={SHAFT_FRAGMENT}
        uniforms={uniforms}
        transparent
        blending={THREE.AdditiveBlending}
        depthWrite={false}
        side={THREE.DoubleSide}
        toneMapped={false}
      />
    </mesh>
  )
}

/* ---------------- 点火烟尘 / 降噪水雾 / 火花 ---------------- */

export const PUFF_COUNT = 24

export const JET_COUNT = 10

export const SPARK_COUNT = 64

export function useSmokeTexture() {
  return useMemo(() => {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 64
    const ctx = canvas.getContext('2d')
    if (!ctx) return null
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32)
    g.addColorStop(0, 'rgba(255,255,255,0.92)')
    g.addColorStop(0.42, 'rgba(255,255,255,0.5)')
    g.addColorStop(1, 'rgba(255,255,255,0)')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, 64, 64)
    // 叠一层不规则亮斑，避免每团烟都是完美圆形
    ctx.globalCompositeOperation = 'lighter'
    for (let i = 0; i < 90; i++) {
      const a = Math.random() * Math.PI * 2
      const r = Math.random() * 25
      const rr = 2 + Math.random() * 7
      ctx.fillStyle = `rgba(255,255,255,${0.025 + Math.random() * 0.05})`
      ctx.beginPath()
      ctx.arc(32 + Math.cos(a) * r, 32 + Math.sin(a) * r, rr, 0, Math.PI * 2)
      ctx.fill()
    }
    return new THREE.CanvasTexture(canvas)
  }, [])
}
