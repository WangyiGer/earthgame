/* eslint-disable react-refresh/only-export-components -- 3D 零件/工具模块：组件与常量函数同文件导出，非 HMR 边界 */
/**
 * 极地前哨 · 极地场景底座：布局常量（ARRAY_CENTER / PROTOTYPE_LAYOUT / PYLON_POSITIONS / 配色）+ 地形高度 + 远景代理/高模切换 + 环境/天空/天体/雪地
 * 自 PolarOutpost.tsx 拆出（2026-12-18），对外经 PolarOutpost.tsx 统一再导出。
 */

import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame, useThree } from '@react-three/fiber'
import { useGLTF, useTexture } from '@react-three/drei'
import HiresModel from '../HiresModel'
import type { HiresAsset } from '../hires-assets'
import { USER_HIRES_ASSETS, type UserHiresAsset } from '../user-hires-assets'
import { getPolarSnowBumpTexture, getPolarSnowTexture } from './polarTextures'

export const ARRAY_CENTER: [number, number] = [38, -26]

export const ARRAY_DECK_RADIUS = 31

export const TUNNEL_Z = -52

export const HIGH_DIST = 34

export const HIGH_MAX = 2

export type PrototypeLayout = {
  asset: UserHiresAsset
  pos: [number, number]
  rotY: number
  targetSize: number
}

const RING_ANGLES = [0, 55, 160, 210, 260, 310]

export const PROTOTYPE_LAYOUT: PrototypeLayout[] = [
  {
    asset: USER_HIRES_ASSETS[0],
    pos: ARRAY_CENTER,
    rotY: 0.28,
    targetSize: 17.5,
  },
  ...USER_HIRES_ASSETS.slice(1).map((asset, i) => {
    const angle = (RING_ANGLES[i] * Math.PI) / 180
    const x = ARRAY_CENTER[0] + Math.cos(angle) * 23
    const z = ARRAY_CENTER[1] + Math.sin(angle) * 23
    return {
      asset,
      pos: [x, z] as [number, number],
      rotY: Math.atan2(ARRAY_CENTER[0] - x, ARRAY_CENTER[1] - z) + 0.35,
      targetSize: 14.2,
    }
  }),
]

export const PYLON_POSITIONS: [number, number, number][] = [
  [-36, 0, -18],
  [-30, 0, -34],
  [86, 0, 6],
  [82, 0, -48],
]

export const METAL = '#263441'

export const METAL_DARK = '#171f28'

export const SNOW_WHITE = '#dce8f0'

export const CYAN = '#74e7ff'

export const ORANGE = '#ffad66'

function smoothstep(edge0: number, edge1: number, x: number) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)))
  return t * t * (3 - 2 * t)
}

/** 雪原地形高度：轨道走廊、阵列平台、塔基和独立设施处为 0，向外逐渐起伏。 */
function polarTerrainHeight(wx: number, wz: number) {
  let h =
    Math.sin(wx * 0.042 + 0.5) * 0.5 +
    Math.sin(wz * 0.052 + 1.2) * 0.42 +
    Math.sin((wx + wz) * 0.017 + 2.1) * 0.95 +
    Math.sin(wx * 0.105 - wz * 0.035) * 0.22
  h *= 0.82
  const corridor = smoothstep(6.5, 17, Math.abs(wx))
  const arrayMask = smoothstep(31, 44, Math.hypot(wx - ARRAY_CENTER[0], wz - ARRAY_CENTER[1]))
  let pylonsMask = 1
  for (const p of PYLON_POSITIONS) {
    pylonsMask = Math.min(pylonsMask, smoothstep(6.5, 16, Math.hypot(wx - p[0], wz - p[2])))
  }
  let facilityMask = 1
  for (const [fx, fz, r0, r1] of [
    [-16, -18, 7, 15],
    [70, -56, 7, 15],
    [38, -60, 8, 18],
    [-54, -26, 8, 18],
  ] as const) {
    facilityMask = Math.min(facilityMask, smoothstep(r0, r1, Math.hypot(wx - fx, wz - fz)))
  }
  // 轨道两侧被推开的连续雪垄：直接写进地形，不再是漂浮的白馒头
  const longMask = smoothstep(-64, -48, wz) * (1 - smoothstep(38, 50, wz))
  const bank = 1.35 * Math.exp(-Math.pow((Math.abs(wx) - 8.6) / 3.6, 2)) * longMask
  return h * corridor * arrayMask * pylonsMask * facilityMask + bank
}

export function lowAsset(layout: PrototypeLayout): HiresAsset {
  return {
    ...layout.asset,
    file: `${layout.asset.id}.glb`,
    dir: '/models/user-hires-lod',
    draco: true,
    targetSize: layout.targetSize,
    rotY: 0,
    anchor: 'ground',
  }
}

export function highAsset(layout: PrototypeLayout): HiresAsset {
  return {
    ...layout.asset,
    targetSize: layout.targetSize,
    rotY: 0,
    anchor: 'ground',
  }
}

export /** 高模 wrapper：离开近景即清 GLB 缓存，避免 7 座 1000 万面常驻显存。 */
function HighUnit({ asset }: { asset: HiresAsset }) {
  const url = `${asset.dir}/${asset.file}`
  useEffect(
    () => () => {
      useGLTF.clear(url)
    },
    [url],
  )
  return <HiresModel asset={asset} />
}

export /** 把全景天空当环境贴图：金属高模没有 studio 环境时会发灰发黑，这里补上极地反射。 */
function PolarEnvironment() {
  const sky = useTexture('/textures/polar/aurora-sky.jpg')
  const scene = useThree((s) => s.scene)
  useEffect(() => {
    const prevEnv = scene.environment
    const prevIntensity = scene.environmentIntensity
    sky.mapping = THREE.EquirectangularReflectionMapping
    sky.needsUpdate = true
    scene.environment = sky
    scene.environmentIntensity = 0.62
    return () => {
      scene.environment = prevEnv
      scene.environmentIntensity = prevIntensity
      sky.mapping = THREE.UVMapping
    }
  }, [sky, scene])
  return null
}

export /** equirect 天穹：贴图取概念图上半部，底部用渐暗雾色盖住接缝。 */
function PolarSky() {
  const texture = useTexture('/textures/polar/aurora-sky.jpg')
  return (
    <mesh name="polar-sky" renderOrder={-10} scale={[-1, 1, 1]} raycast={() => null}>
      <sphereGeometry args={[340, 64, 32]} />
      <meshBasicMaterial
        map={texture}
        side={THREE.BackSide}
        depthWrite={false}
        toneMapped={false}
        fog={false}
      />
    </mesh>
  )
}

export /** 概念图里的月亮/极光是画面的“识别锚点”，不能只靠天穹贴图在低仰角里碰运气。 */
function PolarCelestial() {
  const moon = useTexture('/textures/polar/moon.png')
  const glow = useTexture('/textures/polar/moon-glow.png')
  const aurora = useTexture('/textures/polar/aurora-ribbon.png')
  const auroraRef = useRef<THREE.MeshBasicMaterial>(null)
  const secondRef = useRef<THREE.MeshBasicMaterial>(null)

  useEffect(() => {
    aurora.wrapS = aurora.wrapT = THREE.RepeatWrapping
    aurora.needsUpdate = true
  }, [aurora])

  useFrame((state) => {
    const t = state.clock.elapsedTime
    aurora.offset.x = -t * 0.006
    if (auroraRef.current) auroraRef.current.opacity = 0.15 + Math.sin(t * 0.55) * 0.035
    if (secondRef.current) secondRef.current.opacity = 0.09 + Math.sin(t * 0.4 + 1.6) * 0.025
  })

  return (
    <group name="polar-celestial">
      {/* 月亮：从用户原图裁出的真实月面，放在阵列背后上方 */}
      <sprite position={[34, 52, -164]} scale={[30, 30, 1]} renderOrder={-7} raycast={() => null}>
        <spriteMaterial map={moon} transparent depthWrite={false} toneMapped={false} fog={false} />
      </sprite>
      <sprite position={[34, 52, -163]} scale={[82, 82, 1]} renderOrder={-8} raycast={() => null}>
        <spriteMaterial
          map={glow}
          color="#9ed8ff"
          transparent
          opacity={0.22}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
          fog={false}
        />
      </sprite>
      {/* 极光帘幕：两层半透明条带，缓慢横移，避免天空只剩星点 */}
      <mesh position={[0, 52, -152]} renderOrder={-9} raycast={() => null}>
        <planeGeometry args={[190, 68]} />
        <meshBasicMaterial
          ref={auroraRef}
          map={aurora}
          transparent
          opacity={0.15}
          color="#9fbfd0"
          side={THREE.DoubleSide}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
          fog={false}
        />
      </mesh>
      <mesh position={[-66, 58, -176]} rotation={[0, -0.18, 0]} renderOrder={-9} raycast={() => null}>
        <planeGeometry args={[150, 54]} />
        <meshBasicMaterial
          ref={secondRef}
          map={aurora}
          transparent
          opacity={0.09}
          color="#8fb8c8"
          side={THREE.DoubleSide}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
          fog={false}
        />
      </mesh>
    </group>
  )
}

export /** 平雪原：大平面 + 程序化雪纹/风蚀凹凸，中央保持平坦，方便建筑落地。 */
function SnowGround() {
  const map = useMemo(() => getPolarSnowTexture(), [])
  const bump = useMemo(() => getPolarSnowBumpTexture(), [])
  // 有起伏的雪原：中央轨道/平台/设备基础保持水平，远处起伏逐渐加大
  const geometry = useMemo(() => {
    const geom = new THREE.PlaneGeometry(520, 520, 220, 220)
    const pos = geom.attributes.position as THREE.BufferAttribute
    for (let i = 0; i < pos.count; i++) {
      const wx = pos.getX(i)
      const wz = -pos.getY(i)
      pos.setZ(i, polarTerrainHeight(wx, wz))
    }
    geom.computeVertexNormals()
    return geom
  }, [])
  return (
    <>
      <mesh name="polar-snow-ground" geometry={geometry} rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.045, 0]} receiveShadow raycast={() => null}>
        <meshStandardMaterial
          map={map}
          bumpMap={bump}
          bumpScale={0.95}
          color="#eef7ff"
          roughness={0.88}
          metalness={0.02}
          envMapIntensity={0.28}
        />
      </mesh>
      {/* 远处雪丘：半埋球体，压住地平线，让天穹与地面不是一条硬切线 */}
      {[
        [-130, 0, -100, 34, 4.2, 20],
        [-96, 0, -145, 28, 3.2, 28],
        [120, 0, -120, 42, 4.8, 22],
        [150, 0, 30, 34, 3.8, 24],
        [-145, 0, 20, 30, 3.2, 30],
        [0, 0, -155, 40, 3.4, 16],
      ].map(([x, y, z, sx, sy, sz], i) => (
        <mesh key={i} position={[x, y, z]} scale={[sx, sy, sz]} raycast={() => null}>
          <sphereGeometry args={[1, 24, 12]} />
          <meshStandardMaterial color="#aebdcc" roughness={0.96} metalness={0.02} />
        </mesh>
      ))}
    </>
  )
}
