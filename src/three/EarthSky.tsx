/* eslint-disable react-refresh/only-export-components -- 3D 零件/工具模块：组件与常量函数同文件导出，非 HMR 边界 */
import { useEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { useTexture } from '@react-three/drei'
import * as THREE from 'three'
import Atmosphere from './Atmosphere'
import { useGame } from '../store/useStore'

const T = (f: string) => `/textures/${f}`

/**
 * 天空地球（2026-12-06 改为真正的「天球」）
 * ---------------------------------------------------------------
 * 旧实现把地球当世界道具钉在 [18,22,-78]：从基地看是 7°，但玩家往东走
 * 200m，地球会跑到身后/变大，像挂在基地上的一颗球。
 *
 * 现在改为**相机锚定的天空方向**：
 *   · 方向沿用旧方位角/仰角（约 15.5° 仰角、南偏西），保证基地构图不变；
 *   · 每帧放在相机前方 4800m，角径约 3.25°（真实月球看地球约 1.9°）；
 *   · 玩家走遍 2.4km 近环、直到 12km 远环，地球的方位/大小不变，只有低头才会被月平线挡住。
 */
const EARTH_DIR_RAW: [number, number, number] = [18, 22, -78]
export const EARTH_SKY_DIST = 4800
/**
 * 角径约 3.25°（真实月球看地球约 1.9°，但游戏里 2° 只有 30 多像素，
 * 玩家第一眼读不出「蓝色地球」；旧版 7° 又像贴脸道具，取中间值）。
 */
export const EARTH_SKY_RADIUS = 136
export const EARTH_SKY_DIR: [number, number, number] = (() => {
  const len = Math.hypot(...EARTH_DIR_RAW)
  return [EARTH_DIR_RAW[0] / len, EARTH_DIR_RAW[1] / len, EARTH_DIR_RAW[2] / len]
})()
/**
 * 兼容旧调用方/文档：这是「基地原点处看到的地球世界坐标」，
 * 实际渲染已改为相机锚定，不再使用这个固定点。
 */
export const EARTH_SKY_POS: [number, number, number] = [
  EARTH_SKY_DIR[0] * EARTH_SKY_DIST,
  EARTH_SKY_DIR[1] * EARTH_SKY_DIST,
  EARTH_SKY_DIR[2] * EARTH_SKY_DIST,
]
const R = EARTH_SKY_RADIUS
const EARTH_DIR_VEC = new THREE.Vector3(...EARTH_SKY_DIR)
// 每帧复用的临时对象：避免 useFrame 里每帧 new Vector3 造成 GC 抖动
const TMP_CAM = new THREE.Vector3()
const TMP_EARTH = new THREE.Vector3()
const TMP_TO_CAM = new THREE.Vector3()

/**
 * §168 按屏幕占比降采样（AAA 红牌12/B18）：月面天空地球视角约 3.25°（≈50px 屏占），
 * 4K 贴图（~5.4MB 解码+上传）是首帧主线程上传瓶颈（m1 M2 根因）。降到≤2048 视觉无损。
 * 仅处理 color 贴图（昼/夜/云），法线/粗糙/高度保持原分辨率（数据贴图上传量小）。
 */
function downscale(tex: THREE.Texture, max: number): THREE.Texture {
  const img = tex.image as { width?: number; height?: number } | null
  if (!img?.width || img.width <= max || typeof document === 'undefined') return tex
  const c = document.createElement('canvas')
  c.width = max
  c.height = Math.max(1, Math.round((img.height ?? img.width) * (max / img.width)))
  const ctx = c.getContext('2d')
  if (!ctx) return tex
  ctx.drawImage(img as CanvasImageSource, 0, 0, c.width, c.height)
  tex.image = c
  tex.needsUpdate = true
  return tex
}

/**
 * 月球天空中悬着的地球（站在月面看到的景象）：
 * 4K 高精度真实昼面 + 4K 夜灯 + 云壳 + Fresnel 大气，缓慢自转，
 * 相机锚定在 4800m 天球方向，不随行走产生视差。
 * §265 起改为自发光昼面：不再依赖场景方向光/layer 补光，
 * 材质 fog=false，避免 4800m 处被 FogExp2 整颗雾化。
 */
export default function EarthSky() {
  const groupRef = useRef<THREE.Group>(null)
  const earthRef = useRef<THREE.Mesh>(null)
  const cloudRef = useRef<THREE.Mesh>(null)
  const { camera } = useThree()
  const maxAniso = useThree((s) => s.gl.capabilities.getMaxAnisotropy())
  // §167 Hero Shot②：首座发动机点火后，月面天空的地球朝向镜头一面亮起光柱光斑
  const firstIgnition = useGame((s) => s.milestones.firstIgnition)
  const flareRef = useRef<THREE.Group>(null)
  const flareStart = useRef<number | null>(null)
  useEffect(() => {
    flareStart.current = firstIgnition ? Date.now() : null
  }, [firstIgnition])

  const [dayMap, nightMap, cloudMap, cloudAlpha] = useTexture([
    T('earth-day-frozen-4k.jpg'),
    T('earth-night-4k-hi.jpg'),
    T('earth-clouds-4k-hi.jpg'),
    T('earth-clouds-alpha-2k.png'),
  ])

  useEffect(() => {
    ;[dayMap, nightMap, cloudMap].forEach((t) => {
      downscale(t, 2048) // §168 屏幕占比 LOD：天空地球≤2048，消首帧上传瓶颈
      t.colorSpace = THREE.SRGBColorSpace
      t.anisotropy = maxAniso
    })
    cloudAlpha.colorSpace = THREE.NoColorSpace
    cloudAlpha.anisotropy = maxAniso
  }, [dayMap, nightMap, cloudMap, cloudAlpha, maxAniso])

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05)
    if (earthRef.current) earthRef.current.rotation.y += dt * 0.02
    if (cloudRef.current) cloudRef.current.rotation.y += dt * 0.03

    // 相机世界坐标一帧只算一次，天球锚定与光斑朝向共用
    camera.getWorldPosition(TMP_CAM)
    if (groupRef.current) {
      // 天球锚定：永远在相机前方 4800m 的同一方向，走路不产生视差
      groupRef.current.position.copy(TMP_CAM).addScaledVector(EARTH_DIR_VEC, EARTH_SKY_DIST)
    }

    // §167 点火光斑：朝向镜头、随时间 bloom（真实时间，帧率无关）
    if (flareRef.current) {
      const on = firstIgnition && flareStart.current !== null
      flareRef.current.visible = on
      if (on && groupRef.current) {
        groupRef.current.getWorldPosition(TMP_EARTH)
        TMP_TO_CAM.copy(TMP_CAM).sub(TMP_EARTH).normalize()
        flareRef.current.position.copy(TMP_TO_CAM.multiplyScalar(R * 1.02))
        flareRef.current.lookAt(TMP_CAM)
        const t = Math.min(1, (Date.now() - (flareStart.current ?? Date.now())) / 1000 / 2.5)
        const pulse = 0.75 + 0.25 * Math.sin(Date.now() / 180)
        flareRef.current.traverse((o) => {
          const m = (o as THREE.Mesh).material as THREE.MeshBasicMaterial | undefined
          if (m && m.transparent) m.opacity = t * pulse * 0.85
        })
      }
    }
  })

  return (
    <>
      <group ref={groupRef} name="earth-sky" position={EARTH_SKY_POS}>
        {/*
          地球改为「自发光昼面」而不是依赖场景灯：
          · 天球地球在 4800m，场景的日光方向是给月面基地用的，从月面看地球
            往往正好是夜面，材质再正确也会黑成一枚圆盘；
          · 这里用昼面贴图同时做 map + emissiveMap，保留可读的蓝白地球；
          · fog={false} 是硬条件：LaunchFog 的 FogExp2 在 4800m 处透过率≈0，
            天空物体一旦吃雾就会整颗消失（旧版黑盘的真正根因）。
        */}
        <mesh ref={earthRef}>
          <sphereGeometry args={[R, 128, 96]} />
          <meshStandardMaterial
            color="#ffffff"
            map={dayMap}
            emissiveMap={dayMap}
            emissive={new THREE.Color('#ffffff')}
            emissiveIntensity={0.86}
            roughness={1}
            metalness={0}
            toneMapped={false}
            fog={false}
          />
        </mesh>
        {/* 夜面城市灯：加法叠加，不挡昼面；同样不吃雾 */}
        <mesh scale={1.004} raycast={() => null} renderOrder={1}>
          <sphereGeometry args={[R, 96, 64]} />
          <meshBasicMaterial
            map={nightMap}
            transparent
            opacity={0.55}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
            toneMapped={false}
            fog={false}
          />
        </mesh>
        <mesh ref={cloudRef} scale={1.012} raycast={() => null}>
          <sphereGeometry args={[R, 96, 64]} />
          <meshBasicMaterial
            map={cloudMap}
            alphaMap={cloudAlpha}
            color="#ffffff"
            transparent
            opacity={0.34}
            depthWrite={false}
            toneMapped={false}
            fog={false}
          />
        </mesh>
        <Atmosphere radius={R} scale={1.07} color="#3fdcff" power={2.8} intensity={0.8} />
        {/* §167 Hero Shot②：点火光柱光斑（朝向镜头，首座点火后 bloom） */}
        <group ref={flareRef} name="earth-ignition-flare" visible={false} scale={R / 5}>
          <mesh raycast={() => null}>
            <circleGeometry args={[0.55, 24]} />
            <meshBasicMaterial color="#bfe8ff" transparent opacity={0} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
          </mesh>
          <mesh position={[0, 0.9, 0]} raycast={() => null}>
            <planeGeometry args={[0.16, 2.2]} />
            <meshBasicMaterial color="#8fd0ff" transparent opacity={0} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} toneMapped={false} />
          </mesh>
        </group>
      </group>
    </>
  )
}
