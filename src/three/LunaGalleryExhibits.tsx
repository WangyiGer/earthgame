/* eslint-disable react-refresh/only-export-components -- 3D 零件/工具模块：组件与常量函数同文件导出，非 HMR 边界 */
/**
 * 月面基地外部 · 展示馆展品入世（阶段 AE，2026-12-19）
 * ---------------------------------------------------------------
 * 把建模展示馆（?view=gallery）的 5 件离线 Blender PBR 展品
 * （public/models/gallery/*.glb）接入月面基地实景，作为「前沿装备」落位
 * （坐标 / 圆台半径统一取自 `LUNA_EXHIBIT_SPOTS`，阶段 AZ 总平面规划）：
 *   · nav-beacon      夜航引导信标  @ 地勤整备区东侧 (30, 78)
 *   · docking-collar  轨道对接环试验件 @ 地勤整备区西侧 (-29.5, 95)
 *   · engine-nozzle   主引擎喷口试车件 @ 工业加工区西南 (50, -13.5)
 *   · he3-cryo-tank   氦-3 低温储罐   @ 工业加工区西南 (50, -23)
 *   · habitat-module  月面实验居住舱  @ 生活居住区入口广场东侧 (27, -78)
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
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { useFrame } from '@react-three/fiber'
import ModelWrapper, { type ModelVariant } from './ModelWrapper'
import { walkGroundLuna } from './terrainMath'
import { brightColor } from './models/Greebles'
import { applyLunarRegolithDust } from './lunaBaseMaterials'
import { LUNA_EXHIBIT_SPOTS } from './lunaBaseLayout'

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
    position: LUNA_EXHIBIT_SPOTS['exhibit-nav-beacon'].at,
    targetSize: 6.2,
    rotY: 0.4,
    accent: '#ffb04a',
    padRadius: LUNA_EXHIBIT_SPOTS['exhibit-nav-beacon'].padRadius,
    label: '夜航引导信标 · 地勤整备区',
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
    position: LUNA_EXHIBIT_SPOTS['exhibit-docking-collar'].at,
    targetSize: 5.2,
    rotY: 0.6,
    accent: '#7fe9ff',
    padRadius: LUNA_EXHIBIT_SPOTS['exhibit-docking-collar'].padRadius,
    label: '轨道对接环试验件 · 地勤整备区',
  },
  {
    id: 'exhibit-engine-nozzle',
    name: '主引擎喷口试车件',
    url: '/models/gallery/engine-nozzle.glb',
    position: LUNA_EXHIBIT_SPOTS['exhibit-engine-nozzle'].at,
    targetSize: 6.2,
    rotY: 2.1,
    accent: '#ffb36b',
    padRadius: LUNA_EXHIBIT_SPOTS['exhibit-engine-nozzle'].padRadius,
    label: '主引擎喷口试车件 · 工业加工区',
  },
  {
    id: 'exhibit-he3-cryo-tank',
    name: '氦-3 低温储罐',
    url: '/models/gallery/he3-cryo-tank.glb',
    position: LUNA_EXHIBIT_SPOTS['exhibit-he3-cryo-tank'].at,
    targetSize: 5.4,
    rotY: 0.9,
    accent: '#8fe3ff',
    padRadius: LUNA_EXHIBIT_SPOTS['exhibit-he3-cryo-tank'].padRadius,
    label: '氦-3 低温储罐 · 工业加工区',
  },
  {
    id: 'exhibit-habitat-module',
    name: '月面实验居住舱',
    url: '/models/gallery/habitat-module.glb',
    position: LUNA_EXHIBIT_SPOTS['exhibit-habitat-module'].at,
    targetSize: 11,
    rotY: 0.18,
    accent: '#ff8a70',
    padRadius: LUNA_EXHIBIT_SPOTS['exhibit-habitat-module'].padRadius,
    label: '月面实验居住舱 · 生活居住区',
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

function mergeBucket(list: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const merged = mergeGeometries(list, false)
  list.forEach((g) => g.dispose())
  return merged ?? new THREE.BufferGeometry()
}

type PadGeos = {
  /** 5 座混凝土圆台 → 1 mesh（同材质 #565b5f） */
  base: THREE.BufferGeometry
  /** 5 座内圈检修环缝 → 1 mesh（同材质 #2a2e31） */
  seam: THREE.BufferGeometry
  /** 外圈警示环带 ×5（各展品主题色不同）→ 1 mesh（顶点色，白色加色材质统一乘算） */
  rings: THREE.BufferGeometry
}

let padCache: PadGeos | null = null
/**
 * §BW：5 座展品圆台（原每座 3 mesh = 15 mesh）在模块级烘焙到 `luna-gallery-exhibits` 局部坐标：
 * 圆台本体与内圈检修环缝各自合成 1 个几何（材质全馆统一）→ 7 mesh。
 * §BY：5 条主题色外环再合 1 个带 `color` 顶点属性的几何（材质 #ffffff × 顶点色 × AdditiveBlending，
 * 与原先每环 `color={brightColor(accent, 0.72)}` 的加色结果一致）→ 圆台组 7 → 3 mesh。
 */
function getPadGeos(): PadGeos {
  if (padCache) return padCache
  const base: THREE.BufferGeometry[] = []
  const seam: THREE.BufferGeometry[] = []
  const rings: THREE.BufferGeometry[] = []
  for (const spec of GALLERY_EXHIBITS) {
    const pad = measurePad(spec)
    const [x, z] = spec.position
    const r = spec.padRadius
    base.push(new THREE.CylinderGeometry(r, r * 1.06, pad.height, 40, 1).translate(x, pad.top - pad.height / 2, z))
    seam.push(new THREE.RingGeometry(r * 0.34, r * 0.37, 40).rotateX(-Math.PI / 2).translate(x, pad.top + 0.012, z))
    // 台面外圈警示环带（宽度封顶 0.5 m，大基座不会变成一圈粗橙环）
    const ring = new THREE.RingGeometry(Math.max(r * 0.72, r - 0.52), r - 0.12, 64)
      .rotateX(-Math.PI / 2)
      .translate(x, pad.top + 0.014, z)
    // 主题色写入顶点色（线性工作空间 r/g/b，与 brightColor() 返回的 Color 同值）
    const col = brightColor(spec.accent, 0.72)
    const count = ring.getAttribute('position').count
    const colors = new Float32Array(count * 3)
    for (let i = 0; i < count; i++) {
      colors[i * 3] = col.r
      colors[i * 3 + 1] = col.g
      colors[i * 3 + 2] = col.b
    }
    ring.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    rings.push(ring)
  }
  padCache = { base: mergeBucket(base), seam: mergeBucket(seam), rings: mergeBucket(rings) }
  return padCache
}

/** 展品圆台组（纯视觉：raycast 关闭，碰撞由 ModelWrapper 提供） */
function ExhibitPads() {
  const geos = useMemo(getPadGeos, [])
  return (
    <group name="exhibit-pads">
      <mesh geometry={geos.base} castShadow receiveShadow raycast={() => null}>
        <meshStandardMaterial color="#565b5f" roughness={0.94} metalness={0.05} />
      </mesh>
      {/* 5 条主题色警示环：顶点色（§BY 合并为 1 mesh，加色混合与逐环等价） */}
      <mesh geometry={geos.rings} raycast={() => null}>
        <meshBasicMaterial
          color="#ffffff"
          vertexColors
          transparent
          opacity={0.42}
          side={THREE.DoubleSide}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          toneMapped={false}
        />
      </mesh>
      <mesh geometry={geos.seam} raycast={() => null}>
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
          mergeStatic
          onReady={onReady}
        />
      </Suspense>
    </>
  )
}

export default function LunaGalleryExhibits() {
  return (
    <group name="luna-gallery-exhibits">
      <ExhibitPads />
      {GALLERY_EXHIBITS.map((spec) => (
        <GalleryExhibit key={spec.id} spec={spec} />
      ))}
    </group>
  )
}