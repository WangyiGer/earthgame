/* eslint-disable react-refresh/only-export-components -- 3D 零件/工具模块：组件与常量函数同文件导出，非 HMR 边界 */
/**
 * 月面基地外部 · 展示馆展品入世（阶段 AE，2026-12-19）
 * ---------------------------------------------------------------
 * 把建模展示馆（?view=gallery）的 5 件离线 Blender PBR 展品
 * （public/models/gallery/*.glb）接入月面基地实景，作为「前沿装备」落位：
 *   · nav-beacon      起降场夜航引导信标  @ 起降区东南缘 (13.5, 22.5)
 *   · docking-collar  轨道对接环试验件    @ 发射场东侧   (27, 42)
 *   · engine-nozzle   主引擎喷口试车件    @ 工业区西缘   (50, -10)
 *   · he3-cryo-tank   氦-3 低温储罐       @ 储罐区西侧   (44, -27)
 *   · habitat-module  月面实验居住舱      @ 生活区南缘   (-13, -51)
 *
 * 与 BASE_MODELS 的区别：
 *   · 展品走 `/models/gallery/` 原路径（不在 /models/opt 离线管线里），
 *     且保留展示馆的彩色涂装 —— 不套 `applyFilmDesaturation` 灰阶去饱和；
 *   · 体量 5–11 m，属于「人能走近看」的近景 hero 件，不做远景代理 LOD；
 *   · 每件自带一个贴地混凝土圆台（顶部取基座采样最高点 + 0.18 m，
 *     裙边落到最低点以下 0.9 m，坡地不悬空），台面一圈展品色警示环带；
 *   · 信标带琥珀脉动点光 + 灯芯自发光脉冲；居住舱舷窗玻璃自发光。
 *
 * 全部经 <ModelWrapper> 接入（Box3 归一化 + 圆碰撞 + userData.interactLabel），
 * 不触碰 lunaBaseLayout 的四区排布与 validateLayout 规则。
 */
import { Suspense, useCallback, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import ModelWrapper, { type ModelVariant } from './ModelWrapper'
import { walkGroundLuna } from './terrainMath'
import { brightColor } from './models/Greebles'
import { applyLunarRegolithDust } from './lunaBaseMaterials'

/** 台面比基座采样最高点再抬 0.18 m，避免月壤起伏吃掉台面 */
export const EXHIBIT_PAD_LIFT = 0.18

export interface GalleryExhibitSpec {
  id: string
  name: string
  url: string
  position: [number, number]
  /** 归一化后最长边尺寸（米） */
  targetSize: number
  fit?: 'max' | 'height'
  rotY: number
  /** 展品主题色（取自展示馆色卡） */
  accent: string
  /** 混凝土圆台半径（米） */
  padRadius: number
  /** 走近交互时 HUD 提示标签 */
  label: string
  /** 脉动灯（仅 nav-beacon）：材质名片段 + 点光参数 */
  pulse?: {
    matcher: string
    height: number
    distance: number
    min: number
    max: number
    matMin: number
    matMax: number
  }
  /** 发光玻璃（仅 habitat-module） */
  glow?: { matcher: string; emissive: string; intensity: number }
}

export const GALLERY_EXHIBITS: GalleryExhibitSpec[] = [
  {
    id: 'exhibit-nav-beacon',
    name: '夜航引导信标',
    url: '/models/gallery/nav-beacon.glb',
    position: [13.5, 22.5],
    targetSize: 6.2,
    rotY: 0.4,
    accent: '#ffb04a',
    padRadius: 2.3,
    label: '夜航引导信标 · 起降场',
    pulse: {
      matcher: 'G_BeaconLamp',
      height: 5.2,
      distance: 26,
      min: 2.2,
      max: 11.5,
      matMin: 4.0,
      matMax: 14.0,
    },
  },
  {
    id: 'exhibit-docking-collar',
    name: '轨道对接环试验件',
    url: '/models/gallery/docking-collar.glb',
    position: [27, 42],
    targetSize: 5.2,
    rotY: 0.6,
    accent: '#7fe9ff',
    padRadius: 3.3,
    label: '轨道对接环试验件 · 发射场',
  },
  {
    id: 'exhibit-engine-nozzle',
    name: '主引擎喷口试车件',
    url: '/models/gallery/engine-nozzle.glb',
    position: [50, -10],
    targetSize: 6.2,
    rotY: 2.1,
    accent: '#ffb36b',
    padRadius: 3.7,
    label: '主引擎喷口试车件 · 工业区',
  },
  {
    id: 'exhibit-he3-cryo-tank',
    name: '氦-3 低温储罐',
    url: '/models/gallery/he3-cryo-tank.glb',
    position: [44, -27],
    targetSize: 5.4,
    rotY: 0.9,
    accent: '#8fe3ff',
    padRadius: 3.1,
    label: '氦-3 低温储罐 · 工业区',
  },
  {
    id: 'exhibit-habitat-module',
    name: '月面实验居住舱',
    url: '/models/gallery/habitat-module.glb',
    position: [-13, -51],
    targetSize: 11,
    rotY: 0.18,
    accent: '#ff8a70',
    padRadius: 6.6,
    label: '月面实验居住舱 · 生活区',
    glow: { matcher: 'M_HabGlass', emissive: '#ffcf9a', intensity: 0.85 },
  },
]

interface ExhibitDebugState {
  ready: string[]
  meshes: Record<string, number>
  materials: Record<string, string[]>
}

function debugState(): ExhibitDebugState | null {
  if (!import.meta.env.DEV) return null
  const w = window as unknown as { __lunaExhibits?: ExhibitDebugState }
  w.__lunaExhibits ??= { ready: [], meshes: {}, materials: {} }
  return w.__lunaExhibits
}

interface PadMetrics {
  /** 台面世界高度（= ModelWrapper 的 yOverride） */
  top: number
  /** 圆台总高（顶面到裙边底部） */
  height: number
}

/** 圆台顶面取基座采样最高点，裙边落到最低点以下 0.9 m：坡地不悬空也不被月壤吃掉 */
function measurePad(spec: GalleryExhibitSpec): PadMetrics {
  const [x, z] = spec.position
  const r = spec.padRadius * 0.92
  let lo = walkGroundLuna(x, z)
  let hi = lo
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2
    const h = walkGroundLuna(x + Math.cos(a) * r, z + Math.sin(a) * r)
    lo = Math.min(lo, h)
    hi = Math.max(hi, h)
  }
  const top = hi + EXHIBIT_PAD_LIFT
  const bottom = lo - 0.9
  return { top, height: top - bottom }
}

/** 贴地混凝土圆台 + 展品色警示环带（纯视觉：raycast 关闭，碰撞由 ModelWrapper 提供） */
function ExhibitPad({ spec, pad }: { spec: GalleryExhibitSpec; pad: PadMetrics }) {
  const ringColor = useMemo(() => brightColor(spec.accent, 0.72), [spec.accent])
  const r = spec.padRadius
  return (
    <group position={[spec.position[0], 0, spec.position[1]]}>
      <mesh position={[0, pad.top - pad.height / 2, 0]} castShadow receiveShadow raycast={() => null}>
        <cylinderGeometry args={[r, r * 1.06, pad.height, 40, 1]} />
        <meshStandardMaterial color="#565b5f" roughness={0.94} metalness={0.05} />
      </mesh>
      {/* 台面外圈警示环带（宽度封顶 0.5 m，大基座不会变成一圈粗橙环） */}
      <mesh position={[0, pad.top + 0.014, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
        <ringGeometry args={[Math.max(r * 0.72, r - 0.52), r - 0.12, 64]} />
        <meshBasicMaterial
          color={ringColor}
          transparent
          opacity={0.42}
          side={THREE.DoubleSide}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          toneMapped={false}
        />
      </mesh>
      {/* 台面内圈检修环缝 */}
      <mesh position={[0, pad.top + 0.012, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
        <ringGeometry args={[r * 0.34, r * 0.37, 40]} />
        <meshBasicMaterial color="#2a2e31" transparent opacity={0.55} side={THREE.DoubleSide} depthWrite={false} />
      </mesh>
    </group>
  )
}

/** 单件展品：基座 + ModelWrapper + 可选的灯光/材质脉冲 */
function GalleryExhibit({ spec }: { spec: GalleryExhibitSpec }) {
  const pad = useMemo(() => measurePad(spec), [spec])
  const lampMat = useRef<THREE.MeshStandardMaterial | null>(null)
  const beaconLight = useRef<THREE.PointLight>(null)

  const onReady = useCallback(
    (_variant: ModelVariant, root: THREE.Object3D) => {
      // 先套月壤尘化（克隆材质 + 近地高度渐变 + 程序化微法线/粗糙度；信标灯芯 / 居住舱玻璃
      // 命中 skip 正则不会被克隆，保持原材质的自发光）——与基地 22 件外部模型同一套月面融合逻辑
      const [px, pz] = spec.position
      applyLunarRegolithDust(root, walkGroundLuna(px, pz), Math.min(6, Math.max(1.8, spec.targetSize * 0.22)))
      let meshCount = 0
      const matNames: string[] = []
      root.traverse((o) => {
        const mesh = o as THREE.Mesh
        if (!mesh.isMesh) return
        meshCount++
        mesh.castShadow = true
        mesh.receiveShadow = true
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
        for (const m of mats) {
          if (!m) continue
          matNames.push(m.name)
          const std = m as THREE.MeshStandardMaterial
          if (!std.isMeshStandardMaterial) continue
          // 展品贴图自带 PBR，直接吃月面环境反射；不套灰阶去饱和，保留展示馆彩色涂装
          std.envMapIntensity = 2.2
          // glTF 未写 metallicFactor 时默认 1.0：纯金属在月夜/背光面只剩一点高光，读不出轮廓。
          // 封顶 0.8 留一点漫反射，让太阳低仰角下的背光面也能看出体积。
          std.metalness = Math.min(std.metalness, 0.8)
          if (spec.glow && std.name.includes(spec.glow.matcher)) {
            std.emissive.set(spec.glow.emissive)
            std.emissiveIntensity = spec.glow.intensity
            std.roughness = Math.min(std.roughness, 0.18)
          }
          if (spec.pulse && std.name.includes(spec.pulse.matcher)) {
            lampMat.current = std
            std.emissiveIntensity = spec.pulse.matMax
          }
        }
      })
      const dbg = debugState()
      if (dbg) {
        if (!dbg.ready.includes(spec.id)) dbg.ready.push(spec.id)
        dbg.meshes[spec.id] = meshCount
        dbg.materials[spec.id] = Array.from(new Set(matNames))
      }
    },
    [spec],
  )

  useFrame(({ clock }) => {
    const p = spec.pulse
    if (!p) return
    const k = 0.5 + 0.5 * Math.sin(clock.elapsedTime * 2.6)
    if (lampMat.current) lampMat.current.emissiveIntensity = p.matMin + (p.matMax - p.matMin) * k
    if (beaconLight.current) beaconLight.current.intensity = p.min + (p.max - p.min) * k
  })

  return (
    <>
      <ExhibitPad spec={spec} pad={pad} />
      {spec.pulse && (
        <pointLight
          ref={beaconLight}
          position={[spec.position[0], pad.top + spec.pulse.height, spec.position[1]]}
          color={spec.accent}
          intensity={spec.pulse.max}
          distance={spec.pulse.distance}
          decay={2}
        />
      )}
      <Suspense fallback={null}>
        <ModelWrapper
          url={spec.url}
          position={spec.position}
          yOverride={pad.top}
          targetSize={spec.targetSize}
          fit={spec.fit}
          rotY={spec.rotY}
          anchor="ground"
          assetId={spec.id}
          collision="circle"
          interactLabel={spec.label}
          onReady={onReady}
        />
      </Suspense>
    </>
  )
}

export default function LunaGalleryExhibits() {
  return (
    <group name="luna-gallery-exhibits">
      {GALLERY_EXHIBITS.map((spec) => (
        <GalleryExhibit key={spec.id} spec={spec} />
      ))}
    </group>
  )
}