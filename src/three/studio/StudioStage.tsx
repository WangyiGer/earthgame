import * as THREE from 'three'
import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { mergedBoxes, type BoxSpec } from '../models/Greebles'
import { PLATFORM_TOP, type FitInfo } from './FitGroup'
import type { ViewMetrics } from './viewMetrics'
import { getBarrierStripeTexture, getHazardBandTexture, getIceGroundTexture, getShadowTexture } from './studioTextures'
import LightCone from './LightCone'

/**
 * 影棚展示台（工业实用主义版）
 * ----------------------------------------------------------------
 * - 深色金属圆盘 + 台侧格栅肋 / 板缝（保留，提供「台面感」）
 * - 台缘黄黑警示条纹环带（涂装，不发光）
 * - 四角红色警示灯（同步闪烁的警示灯，不是装饰光轨）
 * - 两盏白色工作灯（照明用途的灯杆灯具）
 * - 接地假阴影（径向渐变 CanvasTexture）
 *
 * 台面半径随模型拟合尺寸缩放：大模型用大台面，小模型不显得像"巨盘托物"。
 */
export default function StudioStage({ fit, view }: { fit: FitInfo | null; view: ViewMetrics }) {
  const hazardTex = useMemo(() => {
    const tex = getHazardBandTexture()
    tex.repeat.set(26, 1)
    return tex
  }, [])
  const barrierTex = useMemo(() => {
    const tex = getBarrierStripeTexture()
    tex.repeat.set(2, 1)
    return tex
  }, [])
  const shadowTex = useMemo(() => getShadowTexture(), [])
  /** 月面/冰原粗糙地表：替换纯黑金属台面，消除"贴在黑地板上"的悬浮感 */
  const groundTex = useMemo(() => {
    const tex = getIceGroundTexture()
    tex.repeat.set(3, 3)
    return tex
  }, [])

  const h = fit?.h ?? 2.6
  const w = fit?.w ?? 2.0
  const radius = THREE.MathUtils.clamp(Math.min(Math.max(h * 0.62, w * 0.6) + 0.35, view.visibleW * 0.36), 1.25, 5.2)

  /** 台侧格栅肋（单 mesh） */
  const ribs = useMemo(() => {
    const count = 28
    const specs: BoxSpec[] = []
    const y = PLATFORM_TOP - 0.1
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2
      const rr = radius * 0.995
      specs.push({ p: [Math.cos(a) * rr, y, Math.sin(a) * rr], s: [0.045, 0.14, 0.045], r: [0, -a, 0] })
    }
    // 基座环形板缝（上下两道细环，用 24 段近圆方块拼接）
    for (const ringY of [PLATFORM_TOP - 0.02, PLATFORM_TOP - 0.2]) {
      const seg = 48
      for (let i = 0; i < seg; i++) {
        const a0 = (i / seg) * Math.PI * 2
        const a1 = ((i + 1) / seg) * Math.PI * 2
        const x0 = Math.cos(a0) * radius * 0.99
        const z0 = Math.sin(a0) * radius * 0.99
        const x1 = Math.cos(a1) * radius * 0.99
        const z1 = Math.sin(a1) * radius * 0.99
        const len = Math.hypot(x1 - x0, z1 - z0)
        specs.push({
          p: [(x0 + x1) / 2, ringY, (z0 + z1) / 2],
          s: [len, 0.012, 0.012],
          r: [0, -Math.atan2(z1 - z0, x1 - x0), 0],
        })
      }
    }
    return mergedBoxes(specs)
  }, [radius])

  useEffect(() => () => ribs.dispose(), [ribs])

  /** 四角警示灯：共 share 一份红色自发光材质，同步闪烁（t%1.2 亮 0.5s） */
  const beaconMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#3a0d08',
        emissive: new THREE.Color('#ff2418'),
        emissiveIntensity: 3.2,
        roughness: 0.4,
      }),
    [],
  )
  const beaconLampMat = useRef(beaconMat)
  useFrame((state) => {
    const on = state.clock.elapsedTime % 1.2 < 0.5
    beaconLampMat.current.emissiveIntensity = on ? 3.2 : 0.12
  })

  /** 警示灯杆位（45° 斜角四点） */
  const beaconPosts = useMemo(() => {
    const posts: [number, number][] = []
    for (let k = 0; k < 4; k++) {
      const a = Math.PI / 4 + (k * Math.PI) / 2
      posts.push([Math.cos(a) * radius * 0.94, Math.sin(a) * radius * 0.94])
    }
    return posts
  }, [radius])

  const shadowSize = Math.max(w * 1.45, h * 0.5) + 0.7

  return (
    <group name="studio-stage">
      {/* 台面：月面/冰原粗糙地表（漫反射为主，冰裂+积雪+碎石纹理） */}
      <mesh position={[0, PLATFORM_TOP - 0.11, 0]} receiveShadow>
        <cylinderGeometry args={[radius, radius * 1.012, 0.22, 72]} />
        <meshStandardMaterial map={groundTex} color="#c8ccd0" metalness={0.08} roughness={0.94} envMapIntensity={0.35} />
      </mesh>

      {/* 地表碎石 x10（确定性撒布，物理接触感） */}
      {useMemo(() => {
        const rocks: { pos: [number, number, number]; s: number; rot: number }[] = []
        for (let k = 0; k < 10; k++) {
          const a = (k / 10) * Math.PI * 2 + k * 0.7
          const rr = radius * (0.5 + ((k * 37) % 40) / 100)
          rocks.push({
            pos: [Math.cos(a) * rr, PLATFORM_TOP, Math.sin(a) * rr],
            s: 0.05 + ((k * 13) % 7) / 100,
            rot: a * 2.3,
          })
        }
        return rocks
      }, [radius]).map(({ pos, s, rot }, i) => (
        <mesh key={`rock-${i}`} position={[pos[0], pos[1] + s * 0.5, pos[2]]} rotation={[rot, rot * 0.7, 0]} castShadow receiveShadow>
          <dodecahedronGeometry args={[s, 0]} />
          <meshStandardMaterial color="#6a7078" roughness={0.95} metalness={0.05} />
        </mesh>
      ))}

      {/* 台缘黄黑警示条纹环带（涂装，不发光） */}
      <mesh position={[0, PLATFORM_TOP + 0.012, 0]} raycast={() => null}>
        <cylinderGeometry args={[radius * 0.965, radius * 0.965, 0.05, 96, 1, true]} />
        <meshStandardMaterial map={hazardTex} metalness={0.25} roughness={0.72} />
      </mesh>

      {/* 四角红色警示灯：灯杆 + 同步闪烁灯头 */}
      {beaconPosts.map(([px, pz], i) => (
        <group key={i} position={[px, 0, pz]}>
          <mesh position={[0, PLATFORM_TOP + 0.09, 0]} castShadow>
            <cylinderGeometry args={[0.018, 0.022, 0.18, 8]} />
            <meshStandardMaterial color="#3a4450" metalness={0.7} roughness={0.45} />
          </mesh>
          <mesh position={[0, PLATFORM_TOP + 0.2, 0]} material={beaconMat}>
            <cylinderGeometry args={[0.026, 0.026, 0.045, 10]} />
          </mesh>
        </group>
      ))}

      {/* 白色工作灯 x2：灯杆 + 灯头 + 伪体积光锥（照明要有穿透感，不做贴片发光） */}
      {[
        [radius * 0.62, 0, 0] as const,
        [-radius * 0.62, 0, 0] as const,
      ].map(([px, , pz], i) => (
        <group key={`lamp-${i}`} position={[px, 0, pz]} rotation={[0, px > 0 ? -Math.PI / 2 : Math.PI / 2, 0]}>
          <mesh position={[0, PLATFORM_TOP + 0.34, 0]} castShadow>
            <cylinderGeometry args={[0.022, 0.028, 0.68, 8]} />
            <meshStandardMaterial color="#424c58" metalness={0.7} roughness={0.45} />
          </mesh>
          <mesh position={[0.055, PLATFORM_TOP + 0.66, 0]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.055, 0.07, 0.09, 10]} />
            <meshStandardMaterial color="#2c343e" metalness={0.6} roughness={0.5} />
          </mesh>
          <mesh position={[0.105, PLATFORM_TOP + 0.66, 0]} rotation={[0, 0, Math.PI / 2]}>
            <circleGeometry args={[0.048, 12]} />
            <meshStandardMaterial
              color="#fff6e6"
              emissive={new THREE.Color('#fff2da')}
              emissiveIntensity={2.2}
              roughness={0.4}
            />
          </mesh>
          {/* 体积光锥：从灯头斜照台面 */}
          <LightCone position={[0.28, PLATFORM_TOP + 0.62, 0]} height={1.35} radius={0.42} intensity={0.13} />
        </group>
      ))}

      {/* 红白防撞隔离墩 x6（比例锚点 / 场地设施，涂装不发光） */}
      {useMemo(() => {
        const posts: { pos: [number, number, number]; rot: number }[] = []
        for (let k = 0; k < 6; k++) {
          const a = (k / 6) * Math.PI * 2 + Math.PI / 12
          posts.push({
            pos: [Math.cos(a) * radius * 0.9, PLATFORM_TOP + 0.055, Math.sin(a) * radius * 0.9],
            rot: -a,
          })
        }
        return posts
      }, [radius]).map(({ pos, rot }, i) => (
        <mesh key={`barrier-${i}`} position={pos} rotation={[0, rot, 0]} castShadow>
          <boxGeometry args={[0.34, 0.11, 0.09]} />
          <meshStandardMaterial map={barrierTex} metalness={0.15} roughness={0.75} />
        </mesh>
      ))}

      {/* 接地假阴影（径向渐变，随模型尺寸缩放） */}
      <mesh position={[0, PLATFORM_TOP + 0.016, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
        <planeGeometry args={[shadowSize, shadowSize]} />
        <meshBasicMaterial map={shadowTex} transparent opacity={0.9} depthWrite={false} />
      </mesh>

      {/* 台侧格栅肋 + 板缝环 */}
      <mesh geometry={ribs} raycast={() => null}>
        <meshStandardMaterial color="#2a3a48" metalness={0.78} roughness={0.42} />
      </mesh>
    </group>
  )
}
