/* eslint-disable react-refresh/only-export-components -- 3D 零件/工具模块：组件与常量函数同文件导出，非 HMR 边界 */
/**
 * UEG 地球基地 · 共享材质与零件：MAT / 警示带贴图 / 标识与旗帜材质 / 泛光灯 / 窗带 / 天线 / 卫星锅 / 探照光束
 * 自 PortUegBase.tsx 拆出（2026-12-18），对外经 PortUegBase.tsx 统一再导出。
 */

import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { BlinkDot } from './models/Greebles'

/** 墙面风化乘色贴图：白底 + 灰褐雨雪流痕 + 锈斑 + 底部结霜（Each face UV 0..1，算作单面独立风化） */
function makeWallWeatherTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 256
  const ctx = c.getContext('2d')!
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, 256, 256)
  let s = 0x9e3779b9
  const rnd = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296 }
  // 屋面檐口下方压暗与积灰
  const top = ctx.createLinearGradient(0, 0, 0, 34)
  top.addColorStop(0, 'rgba(74,76,70,0.2)')
  top.addColorStop(1, 'rgba(74,76,70,0)')
  ctx.fillStyle = top
  ctx.fillRect(0, 0, 256, 34)
  // 纵向雨雪流痕：长短/粗细随机的灰褐色垂线
  for (let i = 0; i < 34; i++) {
    const x = rnd() * 256
    const y0 = rnd() * 120
    const len = 50 + rnd() * 150
    const w = 1 + rnd() * 6
    const a = 0.05 + rnd() * 0.13
    const g = ctx.createLinearGradient(0, y0, 0, Math.min(256, y0 + len))
    g.addColorStop(0, `rgba(86,82,72,${a})`)
    g.addColorStop(0.7, `rgba(96,90,78,${a * 0.6})`)
    g.addColorStop(1, 'rgba(96,90,78,0)')
    ctx.fillStyle = g
    ctx.fillRect(x, y0, w, len)
  }
  // 掉漆/锈斑团
  for (let i = 0; i < 20; i++) {
    const x = rnd() * 256
    const y = rnd() * 220
    const r = 4 + rnd() * 20
    const g = ctx.createRadialGradient(x, y, 0, x, y, r)
    g.addColorStop(0, `rgba(104,86,66,${0.07 + rnd() * 0.1})`)
    g.addColorStop(1, 'rgba(104,86,66,0)')
    ctx.fillStyle = g
    ctx.fillRect(x - r, y - r, r * 2, r * 2)
  }
  // 近地结霜：底部冷白霜层 + 霜晶颗粒
  const frost = ctx.createLinearGradient(0, 166, 0, 256)
  frost.addColorStop(0, 'rgba(214,234,248,0)')
  frost.addColorStop(0.65, 'rgba(214,234,248,0.3)')
  frost.addColorStop(1, 'rgba(226,242,252,0.62)')
  ctx.fillStyle = frost
  ctx.fillRect(0, 166, 256, 90)
  for (let i = 0; i < 120; i++) {
    const x = rnd() * 256
    const y = 172 + rnd() * 84
    const r = 0.6 + rnd() * 2.2
    ctx.fillStyle = `rgba(242,252,255,${0.16 + rnd() * 0.34})`
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill()
  }
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping
  tex.anisotropy = 4
  return tex
}

const wallWeather = typeof document !== 'undefined' ? makeWallWeatherTexture() : null

/** 供 GLB 建筑（PortArk）复用的墙面风化乘色贴图（UEG 箱体用，UV 0..1 对齐檐口/地面） */
export function getWallWeatherTexture(): THREE.CanvasTexture | null {
  return wallWeather
}

let glbWeatherTexture: THREE.CanvasTexture | null = null

/**
 * GLB 建筑专用可平铺风化贴图：GLB 的 TEXCOORD_0 是米制局部投影（有负值、非 0..1），
 * 因此不复用 UEG 的檐口/地面渐变贴图，而是做一张左右无缝的「灰褐雨痕 + 锈斑 + 掉漆」平铺乘色图。
 */
export function getGlbWeatherTexture(): THREE.CanvasTexture | null {
  if (glbWeatherTexture) return glbWeatherTexture
  if (typeof document === 'undefined') return null
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 256
  const ctx = c.getContext('2d')!
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, 256, 256)
  let s = 0x7f4a7c15
  const rnd = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296 }
  const wrapX = (x: number, fn: (dx: number) => void) => {
    fn(x)
    if (x < 64) fn(x + 256)
    else if (x > 192) fn(x - 256)
  }
  // 大面积灰褐水渍云斑（左右环绕避免平铺接缝）
  for (let i = 0; i < 18; i++) {
    const x = rnd() * 256
    const y = rnd() * 256
    const r = 28 + rnd() * 58
    const a = 0.06 + rnd() * 0.1
    wrapX(x, (dx) => {
      const g = ctx.createRadialGradient(dx, y, 0, dx, y, r)
      g.addColorStop(0, `rgba(92,86,74,${a})`)
      g.addColorStop(1, 'rgba(92,86,74,0)')
      ctx.fillStyle = g
      ctx.fillRect(dx - r, y - r, r * 2, r * 2)
    })
  }
  // 纵向雨雪流痕（上下两端渐隐、长度 70–210px、粗细 1.5–7px）
  for (let i = 0; i < 46; i++) {
    const x = rnd() * 256
    const y0 = rnd() * 200 - 30
    const len = 70 + rnd() * 140
    const w = 1.5 + rnd() * 5.5
    const a = 0.1 + rnd() * 0.16
    wrapX(x, (dx) => {
      const g = ctx.createLinearGradient(0, y0, 0, y0 + len)
      g.addColorStop(0, 'rgba(72,72,68,0)')
      g.addColorStop(0.22, `rgba(72,72,68,${a})`)
      g.addColorStop(0.72, `rgba(92,88,78,${a * 0.7})`)
      g.addColorStop(1, 'rgba(92,88,78,0)')
      ctx.fillStyle = g
      ctx.fillRect(dx, y0, w, len)
    })
  }
  // 锈蚀/掉漆麻点与细碎冰盐颗粒
  for (let i = 0; i < 90; i++) {
    const x = rnd() * 256
    const y = rnd() * 256
    const r = 1 + rnd() * 3.4
    const cool = rnd() < 0.35
    const col = cool ? `rgba(214,236,250,${0.2 + rnd() * 0.28})` : `rgba(86,70,52,${0.14 + rnd() * 0.22})`
    wrapX(x, (dx) => {
      ctx.fillStyle = col
      ctx.beginPath(); ctx.arc(dx, y, r, 0, Math.PI * 2); ctx.fill()
    })
  }
  // 细擦痕：短促斜线
  ctx.lineCap = 'round'
  for (let i = 0; i < 16; i++) {
    const x = rnd() * 256
    const y = rnd() * 256
    const l = 14 + rnd() * 34
    const ang = -0.5 + rnd() * 1.0
    ctx.strokeStyle = `rgba(82,82,76,${0.08 + rnd() * 0.12})`
    ctx.lineWidth = 0.8 + rnd() * 1.4
    wrapX(x, (dx) => {
      ctx.beginPath(); ctx.moveTo(dx, y); ctx.lineTo(dx + Math.cos(ang) * l, y + Math.sin(ang) * l); ctx.stroke()
    })
  }
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(0.34, 0.34)
  tex.anisotropy = 4
  glbWeatherTexture = tex
  return tex
}

export const MAT = {
  concrete: new THREE.MeshStandardMaterial({ color: '#7b837f', roughness: 0.93, metalness: 0.08 }),
  concreteLight: new THREE.MeshStandardMaterial({ color: '#b1b4aa', roughness: 0.88, metalness: 0.06, map: wallWeather }),
  concreteDark: new THREE.MeshStandardMaterial({ color: '#535b5a', roughness: 0.94, metalness: 0.08 }),
  asphalt: new THREE.MeshStandardMaterial({ color: '#343c42', roughness: 0.97, metalness: 0.04 }),
  steel: new THREE.MeshStandardMaterial({ color: '#39444b', roughness: 0.62, metalness: 0.58, map: wallWeather }),
  steelDark: new THREE.MeshStandardMaterial({ color: '#242d33', roughness: 0.72, metalness: 0.52 }),
  white: new THREE.MeshStandardMaterial({ color: '#d6d9d1', roughness: 0.7, metalness: 0.16, map: wallWeather }),
  red: new THREE.MeshStandardMaterial({ color: '#a73a2e', roughness: 0.72, metalness: 0.18, map: wallWeather }),
  olive: new THREE.MeshStandardMaterial({ color: '#4b564a', roughness: 0.86, metalness: 0.1, map: wallWeather }),
  glass: new THREE.MeshStandardMaterial({
    color: '#17313c',
    roughness: 0.24,
    metalness: 0.4,
    emissive: '#0a1c24',
    emissiveIntensity: 0.3,
  }),
  lineYellow: new THREE.MeshBasicMaterial({ color: '#b99b4b', transparent: true, opacity: 0.85 }),
  lineWhite: new THREE.MeshBasicMaterial({ color: '#cdd4cf', transparent: true, opacity: 0.8 }),
  glowWarm: new THREE.MeshBasicMaterial({
    color: '#ffd59a',
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  }),
  glowRed: new THREE.MeshBasicMaterial({
    color: '#ff4a36',
    transparent: true,
    opacity: 0.9,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  }),
  glowCyan: new THREE.MeshBasicMaterial({
    color: '#7fe9ff',
    transparent: true,
    opacity: 0.78,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  }),
}

/* ---------------- 共享纹理（懒创建，避免每个建筑重复 canvas） ---------------- */

let hazardTexture: THREE.CanvasTexture | null = null

let hazardMaterial: THREE.MeshStandardMaterial | null = null

export function getHazardMaterial(): THREE.MeshStandardMaterial {
  if (hazardMaterial) return hazardMaterial
  if (!hazardTexture) {
    const c = document.createElement('canvas')
    c.width = 128
    c.height = 32
    const ctx = c.getContext('2d')!
    ctx.fillStyle = '#d9d9cf'
    ctx.fillRect(0, 0, 128, 32)
    ctx.fillStyle = '#a43b2f'
    for (let x = -16; x < 144; x += 32) {
      ctx.beginPath()
      ctx.moveTo(x, 0)
      ctx.lineTo(x + 16, 0)
      ctx.lineTo(x + 32, 32)
      ctx.lineTo(x + 16, 32)
      ctx.closePath()
      ctx.fill()
    }
    hazardTexture = new THREE.CanvasTexture(c)
    hazardTexture.wrapS = hazardTexture.wrapT = THREE.RepeatWrapping
    hazardTexture.repeat.set(3, 1)
    hazardTexture.colorSpace = THREE.SRGBColorSpace
    hazardTexture.anisotropy = 4
  }
  hazardMaterial = new THREE.MeshStandardMaterial({
    map: hazardTexture,
    roughness: 0.8,
    metalness: 0.15,
  })
  return hazardMaterial
}

let signTexture: THREE.CanvasTexture | null = null

function getSignTexture(): THREE.CanvasTexture {
  if (signTexture) return signTexture
  const c = document.createElement('canvas')
  c.width = 1024
  c.height = 256
  const ctx = c.getContext('2d')!
  ctx.clearRect(0, 0, 1024, 256)
  ctx.fillStyle = '#e5e8e1'
  ctx.font = 'bold 116px Arial, sans-serif'
  ctx.textBaseline = 'middle'
  ctx.fillText('UEG', 28, 116)
  ctx.fillStyle = '#ad3b2e'
  ctx.fillRect(268, 36, 9, 128)
  ctx.fillStyle = '#e5e8e1'
  ctx.font = 'bold 48px "Microsoft YaHei", "PingFang SC", sans-serif'
  ctx.fillText('加蓬联合实验基地', 302, 94)
  ctx.fillStyle = '#97a4a0'
  ctx.font = '24px Arial, sans-serif'
  ctx.fillText('JOINT EXPERIMENTAL BASE  ·  LIBREVILLE', 304, 144)
  ctx.fillStyle = '#c7a75a'
  ctx.font = '22px "Microsoft YaHei", sans-serif'
  ctx.fillText('地球联合政府 · 太空电梯 / 行星发动机一号机', 304, 188)
  signTexture = new THREE.CanvasTexture(c)
  signTexture.colorSpace = THREE.SRGBColorSpace
  signTexture.anisotropy = 8
  return signTexture
}

let emblemTexture: THREE.CanvasTexture | null = null

function getEmblemTexture(): THREE.CanvasTexture {
  if (emblemTexture) return emblemTexture
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 512
  const ctx = c.getContext('2d')!
  ctx.clearRect(0, 0, 512, 512)
  ctx.strokeStyle = '#d9ded4'
  ctx.lineWidth = 10
  ctx.beginPath()
  ctx.arc(256, 256, 190, 0, Math.PI * 2)
  ctx.stroke()
  ctx.lineWidth = 4
  ctx.beginPath()
  ctx.ellipse(256, 256, 190, 74, 0, 0, Math.PI * 2)
  ctx.stroke()
  ctx.beginPath()
  ctx.ellipse(256, 256, 74, 190, 0, 0, Math.PI * 2)
  ctx.stroke()
  ctx.beginPath()
  ctx.moveTo(256, 66)
  ctx.lineTo(256, 446)
  ctx.moveTo(66, 256)
  ctx.lineTo(446, 256)
  ctx.stroke()
  ctx.fillStyle = '#e5e8e1'
  ctx.font = 'bold 88px Arial, sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText('UEG', 256, 256)
  ctx.font = 'bold 28px "Microsoft YaHei", "PingFang SC", sans-serif'
  ctx.fillStyle = '#b23e31'
  ctx.fillText('地球联合政府', 256, 352)
  emblemTexture = new THREE.CanvasTexture(c)
  emblemTexture.colorSpace = THREE.SRGBColorSpace
  emblemTexture.anisotropy = 8
  return emblemTexture
}

let flagTexture: THREE.CanvasTexture | null = null

function getFlagTexture(): THREE.CanvasTexture {
  if (flagTexture) return flagTexture
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 256
  const ctx = c.getContext('2d')!
  ctx.fillStyle = '#e7e9e2'
  ctx.fillRect(0, 0, 512, 256)
  ctx.fillStyle = '#a93a2e'
  ctx.fillRect(0, 184, 512, 72)
  ctx.fillStyle = '#2b3c44'
  ctx.font = 'bold 96px Arial, sans-serif'
  ctx.fillText('UEG', 38, 126)
  ctx.fillStyle = '#2b3c44'
  ctx.font = 'bold 26px "Microsoft YaHei", "PingFang SC", sans-serif'
  ctx.fillText('地球联合政府', 300, 92)
  ctx.fillStyle = '#67756f'
  ctx.font = '18px Arial, sans-serif'
  ctx.fillText('UNITED EARTH GOVERNMENT', 302, 126)
  flagTexture = new THREE.CanvasTexture(c)
  flagTexture.colorSpace = THREE.SRGBColorSpace
  flagTexture.anisotropy = 4
  return flagTexture
}

export function UegEmblemMaterial() {
  const tex = useMemo(() => getEmblemTexture(), [])
  const mat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        map: tex,
        transparent: true,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    [tex],
  )
  useEffect(() => () => mat.dispose(), [mat])
  return <primitive object={mat} attach="material" />
}

export function FlagMaterial() {
  const tex = useMemo(() => getFlagTexture(), [])
  const mat = useMemo(
    () => new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide, toneMapped: false }),
    [tex],
  )
  useEffect(() => () => mat.dispose(), [mat])
  return <primitive object={mat} attach="material" />
}

export function SignMaterial() {
  const tex = useMemo(() => getSignTexture(), [])
  const mat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        map: tex,
        transparent: true,
        side: THREE.DoubleSide,
        toneMapped: false,
      }),
    [tex],
  )
  useEffect(() => () => mat.dispose(), [mat])
  return <primitive object={mat} attach="material" />
}

/* ---------------- 小部件 ---------------- */

export function GlowStrip({
  position,
  size,
  material = MAT.glowWarm,
}: {
  position: [number, number, number]
  size: [number, number, number]
  material?: THREE.Material
}) {
  return (
    <mesh position={position} material={material} raycast={() => null}>
      <boxGeometry args={size} />
    </mesh>
  )
}

export function HazardBand({
  position,
  size,
}: {
  position: [number, number, number]
  size: [number, number, number]
}) {
  const mat = useMemo(() => getHazardMaterial(), [])
  return (
    <mesh position={position} material={mat} raycast={() => null}>
      <boxGeometry args={size} />
    </mesh>
  )
}

export function Floodlight({
  position,
  height = 9,
  light = true,
}: {
  position: [number, number, number]
  height?: number
  light?: boolean
}) {
  return (
    <group position={position}>
      <mesh position={[0, height / 2, 0]} castShadow>
        <cylinderGeometry args={[0.08, 0.14, height, 6]} />
        <primitive object={MAT.steelDark} attach="material" />
      </mesh>
      <mesh position={[0, height + 0.15, 0]} rotation={[0, 0.55, 0]}>
        <boxGeometry args={[1.2, 0.32, 0.45]} />
        <primitive object={MAT.steelDark} attach="material" />
      </mesh>
      {light && (
        <mesh position={[0, height + 0.18, 0.24]} rotation={[0, 0.55, 0]} material={MAT.glowWarm} raycast={() => null}>
          <boxGeometry args={[0.98, 0.1, 0.08]} />
        </mesh>
      )}
      <BlinkDot position={[0, height + 0.36, 0]} color="#ff3b30" size={0.08} speed={2.4} />
    </group>
  )
}

export function WindowStrip({
  position,
  size,
}: {
  position: [number, number, number]
  size: [number, number, number]
}) {
  return (
    <mesh position={position} material={MAT.glass} raycast={() => null}>
      <boxGeometry args={size} />
    </mesh>
  )
}

export function Antenna({
  position,
  height = 5,
}: {
  position: [number, number, number]
  height?: number
}) {
  return (
    <group position={position}>
      <mesh position={[0, height / 2, 0]} raycast={() => null}>
        <cylinderGeometry args={[0.06, 0.1, height, 6]} />
        <primitive object={MAT.steelDark} attach="material" />
      </mesh>
      <mesh position={[0, height * 0.72, 0]} rotation={[0.35, 0, 0]} raycast={() => null}>
        <cylinderGeometry args={[0.35, 0.05, 0.3, 10]} />
        <primitive object={MAT.steel} attach="material" />
      </mesh>
      <BlinkDot position={[0, height, 0]} color="#ff3b30" size={0.1} speed={2.8} />
    </group>
  )
}

export function SatelliteDish({
  position,
  radius = 1.2,
  yaw = 0,
}: {
  position: [number, number, number]
  radius?: number
  yaw?: number
}) {
  return (
    <group position={position} rotation={[0, yaw, 0]}>
      <mesh position={[0, 1.1, 0]} rotation={[0, 0, -0.28]} castShadow>
        <cylinderGeometry args={[0.08, 0.12, 2.2, 6]} />
        <primitive object={MAT.steelDark} attach="material" />
      </mesh>
      <group position={[0, 2.2, 0]} rotation={[-0.45, 0, 0]}>
        <mesh rotation={[-Math.PI / 2, 0, 0]} castShadow>
          <sphereGeometry args={[radius, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2]} />
          <meshStandardMaterial color="#d6d9d1" roughness={0.55} metalness={0.25} side={THREE.DoubleSide} />
        </mesh>
        <mesh position={[0, 0.08, 0.9]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.05, 0.05, 1.9, 6]} />
          <primitive object={MAT.steelDark} attach="material" />
        </mesh>
      </group>
      <BlinkDot position={[0, 3.1, 0]} color="#ff4a36" size={0.1} speed={2.6} />
    </group>
  )
}

export function SearchBeam({
  position,
  rotation,
  height = 20,
  radius = 2.4,
  color = '#dff6ff',
  opacity = 0.07,
}: {
  position: [number, number, number]
  rotation: [number, number, number]
  height?: number
  radius?: number
  color?: string
  opacity?: number
}) {
  return (
    <group position={position} rotation={rotation}>
      <mesh position={[0, height / 2, 0]} raycast={() => null}>
        <cylinderGeometry args={[radius, 0.12, height, 16, 1, true]} />
        <meshBasicMaterial
          color={color}
          transparent
          opacity={opacity}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          side={THREE.DoubleSide}
        />
      </mesh>
    </group>
  )
}

/* ---------------- 地面：场坪 / 道路 / 七向母题 ---------------- */

export const RADIAL_LINES = Array.from({ length: 7 }, (_, i) => {
  const a = (i / 7) * Math.PI * 2
  const r = 7.4
  return { x: Math.cos(a) * r, z: Math.sin(a) * r, yaw: -a }
})
