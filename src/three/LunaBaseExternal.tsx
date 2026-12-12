import { Suspense, useCallback, useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame, useThree } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import { clone as skeletonClone } from 'three/examples/jsm/utils/SkeletonUtils.js'
import { heightAt, walkGroundLuna } from './terrainMath'
import { useGame } from '../store/useStore'
import { lunaNightFactor, damp } from './luna/lunaPhaseLight'
import { BlinkDot, GlowRing, mergedBoxes, mergedRods, brightColor, type BoxSpec } from './models/Greebles'
import ModelWrapper from './ModelWrapper'
import LunaMiningDistrict from './LunaMiningDistrict'
import LunaHighArchive, { ArchiveLights } from './LunaHighArchive'
import FarCull from './luna/FarCull'
import IdleDeferred from './luna/IdleDeferred'
import ArchiveProxy from './luna/ArchiveProxy'
import ModuleProxy from './luna/ModuleProxy'
import { lunaFarOn, lunaStaggerOn } from './luna/lunaFlags'
import { layoutLunaBase, publishLayoutDebug, LUNA_LANDMARKS, type PlacedAsset } from './lunaBaseLayout'

/**
 * 用户 2026-11-13：「月球基地不要有静态的生物」。
 * CrewFigures（2 宇航员 + 1 地勤）与 LunaScene 的 3 个尺度锚点一并停用；
 * 组件定义保留，置 true 可一键恢复。地球港区 / 空间站 / 展示间不受影响。
 */
const SHOW_STATIC_CREW = false

/**
 * 月球基地群 · 外部模型版（精确还原电影设定 · 2026-10-30）
 * ----------------------------------------------------------------
 * 依据用户指令：删除场景内自制模型，仅使用下载的外部模型资源
 * （ext-machinery / ext-environment / nasa / nasa-hires / cc0-factory），
 * 精确还原《流浪地球》月面基地群：氦-3 工业处理、聚变能源、居住舱群、
 * 深空通信、着陆采矿，模块间以连接通道串联，环境以真实地形收边。
 *
 * 基地布局（世界坐标，y = heightAt(x,z) 贴地，避开玩家可建区 |x|<28 & z∈[-28,16]）：
 *
 *   ┌─ 北区·居住舱群 (z≈-32~-40) ────────────────────────────┐
 *   │  SM_HabitatModule ×3 月面居住舱沿北缘排布，管廊串联      │
 *   │  base-station 通信基站 + radome 雷达罩                   │
 *   ├─ 北西·深空通信阵列 (x≈-32~-42, z≈-30~-38) ─────────────┤
 *   │  dish70m 大型碟形天线×2 + dish-tall 高塔天线              │
 *   ├─ 东区·氦-3 工业处理 (x≈30~44) ─────────────────────────┤
 *   │  Poseidon_Refinery 精炼厂 + 储罐群 + 传送带 + 冶炼塔     │
 *   ├─ 西区·聚变能源 (x≈-30~-44) ────────────────────────────┤
 *   │  Chernobyl 核电厂 + Cooling_tower×2 + Isolation_Reactor │
 *   ├─ 南区·着陆与采矿 (z≈12~18) ────────────────────────────┤
 *   │  apollo-lunar-module 登月舱 + gantry 龙门架 + crawler    │
 *   │  rassor 月壤挖掘机 + sev 探测车                          │
 *   └─ 环境 (z≈-52 背景) ─────────────────────────────────────┘
 *     Mountain_Range_01 山脉远景 + 灯柱 + 管网
 *
 * 比例协调原则（协调视觉体量，非严格写实比例）：
 *   大型工业（精炼厂/核电厂/传送带）9-12 → 中型（舱段/反应堆/天线）5-8
 *   → 小型（储罐/登月舱/雷达罩）2-4 → 车辆（探测车/月壤车）1.5-2.5
 * 模型归一化：Box3 包围盒 → 缩放到 targetSize → 底部落地/居中 → 材质增强。
 *
 * ── 性能：两级 LOD（2026-11-04）────────────────────────────────────
 * 原版把 36 个 NASA/摄影测量模型原样挂进场景，实测满载
 * **4515 个 mesh / 1186 万三角形 / 10881 draw call**，
 * 月面第一人称只有 8~14 fps；隐藏整片基地群后 p50 帧时间 4.2ms。
 * 根因是这些资产「按摄影测量密度导出」：
 *   BULK_MATERIAL_HANDLING_CONVEYORS_FRAME 有 2911 个 mesh，
 *   gantry 728 个 primitive，而一台 3 单位高的 rassor 月壤车有 203 万三角形。
 *
 * 现在走离线资产管线（`scripts/build-base-lod.mjs`）：
 *   public/models/opt/<path>.glb      合并版（同材质合批 → draw call = 材质数）
 *   public/models/opt-lod/<path>.glb  远景代理（合并 + meshoptimizer 简化）
 * 运行时按「相机到模型的距离」在两者之间切换，并按距离收敛阴影投射，
 * 于是出生点附近的三角形量从 1186 万降到 ~150 万。
 */

/* ============ 距离 LOD ============ */

/** 单个模型实例的距离规格 */
interface LodSpec {
  /** 超过该距离改用远景代理（合并 + 强简化版） */
  lodDist: number
  /** 超过该距离整体隐藏（Infinity = 永不隐藏，用于背景天际线） */
  hideDist: number
  /** 超过该距离不再投射阴影 */
  shadowDist: number
}

/**
 * 三档距离规格（世界单位，1 单位 ≈ 1 米级建筑尺度）。
 * 2026-11-07 四区外扩后整体 ×1.8：原来 48m 就换代理，对 80m 的土星五号
 * 和 120m 外的厂区来说等于「一出门就糊」。隐藏距离也同步放宽到能看见天际线。
 */
const LOD_TIERS: Record<'skyline' | 'industry' | 'prop', LodSpec> = {
  // 背景天际线：月面视角永远可见（是月平线的一部分），远处换代理。
  // §257 试过收口到 2400 想在升空段省掉它，实测只把定格挪到收口那一帧、并未减少，已回退。
  skyline: { lodDist: 90, hideDist: Infinity, shadowDist: 150 },
  // 中型工业装置：近处精细，远处换代理
  industry: { lodDist: 62, hideDist: 280, shadowDist: 110 },
  // 小型道具 / 车辆：稍远就换代理，再远直接收起来
  prop: { lodDist: 34, hideDist: 90, shadowDist: 44 },
}

interface LodVariant {
  group: THREE.Object3D
  meshes: THREE.Mesh[]
}

interface LodEntry {
  spec: LodSpec
  /** 基地群局部坐标中的落点 */
  local: THREE.Vector3
  full?: LodVariant
  lod?: LodVariant
  visible: boolean
  usingLod: boolean
  casting: boolean
}

/**
 * 距离 LOD 管理器：每帧算一次相机到各实例的距离，
 * 决定「显示合并版还是远景代理 / 是否隐藏 / 是否投影」。
 */
class LunaLodManager {
  readonly entries = new Map<string, LodEntry>()
  /** 基地群根节点：用于把相机世界坐标换算到基地群局部空间 */
  root: THREE.Object3D | null = null
  private tmp = new THREE.Vector3()

  register(id: string, spec: LodSpec, local: THREE.Vector3): void {
    if (this.entries.has(id)) return
    this.entries.set(id, {
      spec,
      local: local.clone(),
      visible: true,
      usingLod: false,
      casting: true,
    })
  }

  setVariant(id: string, variant: 'full' | 'lod', group: THREE.Object3D): void {
    const entry = this.entries.get(id)
    if (!entry) return
    const meshes: THREE.Mesh[] = []
    group.traverse((o) => {
      const m = o as THREE.Mesh
      if (m.isMesh) meshes.push(m)
    })
    entry[variant] = { group, meshes }
    this.syncMaterials(entry)
    this.apply(entry)
  }

  /**
   * 远景代理不携带贴图（离线管线剥掉了，避免显存翻倍导致 OOM），
   * 这里把「合并版」的材质顶到代理网格上。
   * 两份资产在离线阶段共用同一套材质序号（材质名 m0/m1/…），按名字对齐。
   */
  private syncMaterials(entry: LodEntry): void {
    const full = entry.full
    const lod = entry.lod
    if (!full || !lod) return
    const byName = new Map<string, THREE.Material>()
    for (const m of full.meshes) {
      const mat = m.material as THREE.Material | THREE.Material[]
      if (!mat || Array.isArray(mat)) continue
      if (!byName.has(mat.name)) byName.set(mat.name, mat)
    }
    if (!byName.size) return
    for (const m of lod.meshes) {
      const mat = m.material as THREE.Material | THREE.Material[]
      if (!mat || Array.isArray(mat)) continue
      const target = byName.get(mat.name)
      if (target && target !== mat) m.material = target
    }
  }

  private apply(entry: LodEntry): void {
    const { full, lod } = entry
    // 没有代理变体的模型（损坏件走原件，如 Isolation_Reactor）不能因为
    // 「超距要换代理」就整体消失 —— 只有代理真的到位了才切走。
    const useLod = entry.usingLod && !!lod
    if (full) full.group.visible = entry.visible && !useLod
    if (lod) lod.group.visible = entry.visible && useLod
    for (const variant of [full, lod]) {
      if (!variant) continue
      for (const m of variant.meshes) m.castShadow = entry.casting
    }
  }

  update(camera: THREE.Camera): void {
    // 注意：FPS 模式下相机被挂在 player 组下，camera.position 是**局部坐标**，
    // 必须取世界坐标，否则距离全算错（相机看起来永远在原点附近）。
    camera.getWorldPosition(this.tmp)
    if (this.root) this.root.worldToLocal(this.tmp)
    const cx = this.tmp.x
    const cy = this.tmp.y
    const cz = this.tmp.z
    for (const entry of this.entries.values()) {
      const dx = cx - entry.local.x
      const dy = cy - entry.local.y
      const dz = cz - entry.local.z
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz)
      const visible = d <= entry.spec.hideDist
      const usingLod = d > entry.spec.lodDist
      const casting = d <= entry.spec.shadowDist
      if (visible === entry.visible && usingLod === entry.usingLod && casting === entry.casting) continue
      entry.visible = visible
      entry.usingLod = usingLod
      entry.casting = casting
      this.apply(entry)
    }
  }
}

/** 每帧驱动 LOD 判定 */
function LodController({ manager }: { manager: LunaLodManager }) {
  const camera = useThree((s) => s.camera)
  useFrame(() => manager.update(camera))
  return null
}

/* ============ 外部模型加载器 ============ */

/**
 * N-15：下方模型加载/归一化逻辑已统一收进 `ModelWrapper`（见 ./ModelWrapper.tsx），
 * 本文件不再保留 ExtGlb —— BaseModel 与试点资产均通过 <ModelWrapper> 接入，
 * 自动获得 Box3 归一化 + 圆形碰撞足迹 + userData.interactLabel 三件套。
 */

/** GLB 占位（加载中的低多边形剪影，避免闪空） */
function ExtGlbPlaceholder({ position, targetSize }: { position: [number, number]; targetSize: number }) {
  const y = walkGroundLuna(position[0], position[1])
  return (
    <mesh position={[position[0], y + targetSize * 0.4, position[1]]}>
      <boxGeometry args={[targetSize * 0.5, targetSize * 0.8, targetSize * 0.5]} />
      <meshStandardMaterial color="#39454f" metalness={0.6} roughness={0.5} transparent opacity={0.35} />
    </mesh>
  )
}

/**
 * 70m 碟形天线的混凝土找平垫层（§265）。
 * 原模型只有三根细支腿，bbox 最低点落在中心地面；月面有起伏时外圈支腿会悬空，
 * 220m 俯瞰像两只飞碟。这里生成一块贴合 walkGroundLuna 的浅盘垫层，
 * 垫层顶面比地形高 8cm，边缘按地形采样，既能接住外圈支腿，也不会插进月壤。
 */
function DishFoundation({ position, radius }: { position: [number, number]; radius: number }) {
  const geometry = useMemo(() => {
    const SEGMENTS = 64
    const RINGS = 4
    const positions: number[] = []
    const uvs: number[] = []
    const indices: number[] = []
    const [cx, cz] = position
    const padY = (x: number, z: number) => walkGroundLuna(x, z) + 0.08

    // 圆心
    positions.push(cx, padY(cx, cz), cz)
    uvs.push(0.5, 0.5)
    for (let ring = 1; ring <= RINGS; ring++) {
      const r = (radius * ring) / RINGS
      for (let s = 0; s < SEGMENTS; s++) {
        const a = (s / SEGMENTS) * Math.PI * 2
        const x = cx + Math.cos(a) * r
        const z = cz + Math.sin(a) * r
        positions.push(x, padY(x, z), z)
        uvs.push(0.5 + Math.cos(a) * 0.5 * (ring / RINGS), 0.5 + Math.sin(a) * 0.5 * (ring / RINGS))
      }
    }

    // 圆心扇形
    for (let s = 0; s < SEGMENTS; s++) {
      const s1 = (s + 1) % SEGMENTS
      indices.push(0, 1 + s, 1 + s1)
    }
    // 环间四边形
    for (let ring = 1; ring < RINGS; ring++) {
      const a0 = 1 + (ring - 1) * SEGMENTS
      const b0 = 1 + ring * SEGMENTS
      for (let s = 0; s < SEGMENTS; s++) {
        const s1 = (s + 1) % SEGMENTS
        indices.push(a0 + s, b0 + s, a0 + s1, b0 + s, b0 + s1, a0 + s1)
      }
    }

    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
    geo.setIndex(indices)
    geo.computeVertexNormals()
    return geo
  }, [position, radius])

  useEffect(() => () => geometry.dispose(), [geometry])

  return (
    <mesh name="dish-foundation" geometry={geometry} receiveShadow castShadow={false} renderOrder={1}>
      <meshStandardMaterial
        color="#55595c"
        roughness={0.96}
        metalness={0.04}
        side={THREE.DoubleSide}
        polygonOffset
        polygonOffsetFactor={-2}
        polygonOffsetUnits={-2}
      />
    </mesh>
  )
}

/* ============ 基地模型清单 ============ */

/*
 * 摆位全部来自 `lunaBaseLayout.ts`（四区单一真相源）：
 *   · 起降区/防御区手排（保中央轴线开阔）；
 *   · 工业区/生活区货架式排布（按占地降序逐行累加，天然不重叠）；
 *   · `validateLayout` 在 DEV 下校验重叠/越界/压内建区，结果挂 window.__lunaLayout。
 * 本文件只负责「怎么渲染」，不再持有任何坐标常量。
 */
const BASE_MODELS: PlacedAsset[] = layoutLunaBase()

/**
 * 没走优化管线的模型（文件本身损坏，管线读不了）——运行时继续用原件。
 * Isolation_Reactor.glb 的 GLB 头声明 11.4MB、文件实际只有 6.4MB，
 * 9 张贴图全被截断，游戏里本来就是「无贴图裸几何」，待重新下载。
 */
const OPT_EXCLUDE = new Set<string>()

/**
 * 是否启用「远景代理」变体。
 * 代理让远处模型用简化几何，但每个模型会多发一次 GLB 请求；
 * 一次性发 72 个请求会把浏览器网络栈打爆（net::ERR_INSUFFICIENT_RESOURCES），
 * 所以默认关闭，需要时再开。
 */
const USE_LOD_PROXY = true

const optUrl = (path: string) => (OPT_EXCLUDE.has(path) ? `/models/${path}` : `/models/opt/${path}`)
const lodOptUrl = (path: string) =>
  !USE_LOD_PROXY || OPT_EXCLUDE.has(path) ? null : `/models/opt-lod/${path}`

/** 实例唯一键：同路径不同摆位要分开算距离 */
const modelKey = (m: PlacedAsset, index: number) => `${m.id}#${index}`

/**
 * C5 电影灰调（参考图 08/09 是近乎黑白灰的月面）。
 * NASA / Sketchfab 外部资产自带彩色 baseColor 贴图（蓝白舱段、橙色机械臂、
 * 青色储能板），单靠改灯光颜色洗不掉色相，实机仍像塑料模型展示间。
 * 这里在 `<color_fragment>` 之后把漫反射色向亮度灰度插值，
 * 只作用于月面基地外部资产的 Standard 材质，保留明暗/锈蚀/法线细节，
 * 不影响 emissive 航灯与警示件（diffuseColor 之后的 emissive 单独叠加）。
 * amount 可调，0 = 原彩色；注入失败（无该 include）时静默保持原样。
 *
 * 2026-11-07 G9/G10 接线：由 `BaseModel` 内部局部函数提升为模块级共享函数，
 * 供 <G9G10Assets /> 的 onReady 复用。签名 / 函数体 / 注入点 / 0.72 系数 /
 * `customProgramCacheKey = 'c5-film-desat-0.720'` 一律未改，属接线重排。
 */
const applyFilmDesaturation = (root: THREE.Object3D, amount: number): void => {  const k = Math.min(1, Math.max(0, amount))
  if (k <= 0) return
  root.traverse((o) => {
    const mesh = o as THREE.Mesh
    if (!mesh.isMesh) return
    const raw = mesh.material as THREE.Material | THREE.Material[] | undefined
    if (!raw) return
    for (const mat of Array.isArray(raw) ? raw : [raw]) {
      const sm = mat as THREE.MeshStandardMaterial
      if (!sm.isMeshStandardMaterial) continue
      const prev = sm.onBeforeCompile
      sm.onBeforeCompile = (shader, renderer) => {
        prev(shader, renderer)
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <color_fragment>',
          `#include <color_fragment>
{
  float c5g = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(c5g), ${k.toFixed(3)});
}`,
        )
      }
      sm.customProgramCacheKey = () => `c5-film-desat-${k.toFixed(3)}`
      sm.needsUpdate = true
    }
  })
}

/**
 * 居住舱内透光（2026-12-08）
 * ---------------------------------------------------------------
 * `SM_HabitatModule.glb` 自带 HAB_WarmGlow / HAB_WindowBands / HAB_Beacon
 * 三套发光材质，但原资产只给了 0.6~1.0 的 emissiveFactor，在月面 IBL 下
 * 远看仍是一块白盒子。这里只放大这三套材质的 emissive，不新增几何：
 * - 窗带偏暖白，保留贴图里的窗格分格；
 * - 暖光片用低亮暖白，作为舱门/检修口溢出的室内光，不抢成发动机喷口；
 * - 顶部信标保持红色，不参与暖白。
 * 顺序放在 applyFilmDesaturation 之后，避免被灰调 shader 影响。
 */
const applyHabitatInteriorGlow = (root: THREE.Object3D): void => {
  root.traverse((o) => {
    const mesh = o as THREE.Mesh
    if (!mesh.isMesh) return
    const raw = mesh.material as THREE.Material | THREE.Material[] | undefined
    if (!raw) return
    for (const mat of Array.isArray(raw) ? raw : [raw]) {
      const sm = mat as THREE.MeshStandardMaterial
      if (!sm.isMeshStandardMaterial) continue
      const key = `${mesh.name} ${sm.name ?? ''}`
      if (key.includes('WindowBands')) {
        sm.emissive.set('#ffd9a8')
        sm.emissiveIntensity = 2.1
      } else if (key.includes('WarmGlow')) {
        sm.emissive.set('#ffcf9e')
        sm.emissiveIntensity = 1.15
      } else if (key.includes('Beacon')) {
        sm.emissive.set('#ff3a22')
        sm.emissiveIntensity = 2.4
      } else {
        continue
      }
      sm.needsUpdate = true
    }
  })
}

/**
 * 居住舱窗口暖光外溢：一盏低强度点光，只负责让舱前月壤和舱壁下沿
 * 有一点室内光，不投影、不参与 LOD。点光落在模型局部 -Z 窗带方向，
 * 再按 rotY 旋到世界坐标。
 */
function HabitatWarmSpill({
  position,
  targetSize,
  rotY,
}: {
  position: [number, number]
  targetSize: number
  rotY: number
}) {
  const distance = targetSize * 0.24
  const x = position[0] - Math.sin(rotY) * distance
  const z = position[1] - Math.cos(rotY) * distance
  const y = walkGroundLuna(position[0], position[1]) + targetSize * 0.18
  return (
    <pointLight
      position={[x, y, z]}
      color="#ffb36b"
      intensity={1.25}
      distance={targetSize * 1.15}
      decay={2}
      castShadow={false}
    />
  )
}

/**
 * 美术规格 §3.6 偏差 A 处置：运行时 emissive 收敛（「青蓝归零」，橙警示保留）。
 * 三件共用，由 onG9G10Ready 在 applyFilmDesaturation 之后顺序调用；不碰 shader、几何，
 * 不增删 mesh，作用域仅限 mat.emissive / mat.emissiveIntensity。
 *
 * 判据（RGB 比值，规格 §3.6.2 写死）：取 const e = mat.emissive，
 * 仅当 e.r > 0.5 && e.r > e.g * 1.5 && e.g > e.b（橙警示色系，#ff6a1a 满足）
 * 保留原 emissive / emissiveIntensity 不动；其余任何 emissive 一律把
 * emissiveIntensity 压至 0（#2b8386 的 h≈181° 落归零区；白 / 灰 emissive 因
 * e.r≈e.g≈e.b 同样归零）。改完 mat.needsUpdate = true。
 *
 * 注意：三件 GLB 实测仅机甲 Material.001 带非黑 emissive=#2b8386，其余为 #000000，
 * 三件内并无橙 emissive —— 橙航灯来自既有基地警示件（BlinkDot / 灯柱 / GlowRing
 * #ff6a1a），不在本函数的 traverse 作用域内，故不会被一刀切全灭。
 */
const convergeEmissive = (root: THREE.Object3D): void => {
  root.traverse((o) => {
    const mesh = o as THREE.Mesh
    if (!mesh.isMesh) return
    const raw = mesh.material as THREE.Material | THREE.Material[] | undefined
    if (!raw) return
    for (const mat of Array.isArray(raw) ? raw : [raw]) {
      const sm = mat as THREE.MeshStandardMaterial
      if (!sm.isMeshStandardMaterial) continue
      const e = sm.emissive
      if (!e) continue
      const isOrangeWarning = e.r > 0.5 && e.r > e.g * 1.5 && e.g > e.b
      if (isOrangeWarning) continue
      sm.emissiveIntensity = 0
      sm.needsUpdate = true
    }
  })
}

/**
 * 冶炼塔补细节（2026-12-06）
 * ---------------------------------------------------------------
 * `cc0-factory/OreSmeltingTower.glb` 只有 540 顶点、6 个纯色材质、没有 UV。
 * 62m 放大后就是一块白模墙，近看没有任何板缝/脏污。这里不新增贴图、不改几何：
 *   · 把 6 个材质压到工业灰蓝/旧漆色，并统一粗糙度/金属度；
 *   · 用世界坐标程序化板缝 + 横向加强带 + 从地面到塔顶的积灰渐变。
 * 只作用于 OreSmeltingTower，不碰 VAB / 烟囱等已有贴图资产。
 */
const SMELTER_PALETTE: Record<string, { color: string; roughness: number; metalness: number }> = {
  steel: { color: '#57656b', roughness: 0.78, metalness: 0.32 },
  light: { color: '#7d827d', roughness: 0.8, metalness: 0.18 },
  cream: { color: '#6f7468', roughness: 0.82, metalness: 0.14 },
  blue: { color: '#3a5965', roughness: 0.66, metalness: 0.4 },
  orange: { color: '#945027', roughness: 0.6, metalness: 0.42 },
  dark: { color: '#39444a', roughness: 0.72, metalness: 0.3 },
}

const applyIndustrialSmelterDetail = (root: THREE.Object3D): void => {
  root.traverse((o) => {
    const mesh = o as THREE.Mesh
    if (!mesh.isMesh) return
    // 48m 高的低模大平墙在 4096 阴影图下会出斜向 shadow acne；
    // 这栋楼只保留投影，不接收自身/邻楼阴影，墙面才干净。
    mesh.receiveShadow = false
    const raw = mesh.material as THREE.Material | THREE.Material[] | undefined
    if (!raw) return
    for (const mat of Array.isArray(raw) ? raw : [raw]) {
      const sm = mat as THREE.MeshStandardMaterial
      if (!sm.isMeshStandardMaterial || sm.map) continue
      if (sm.userData.__smelterDetail) continue
      sm.userData.__smelterDetail = true

      const tone = SMELTER_PALETTE[mesh.name] ?? SMELTER_PALETTE[sm.name]
      if (tone) {
        sm.color.set(tone.color)
        sm.roughness = tone.roughness
        sm.metalness = tone.metalness
      } else {
        sm.roughness = Math.max(0.62, sm.roughness)
        sm.metalness = Math.min(0.4, sm.metalness)
      }
      sm.envMapIntensity = 0.28

      const prev = sm.onBeforeCompile
      sm.onBeforeCompile = (shader, renderer) => {
        prev(shader, renderer)
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', '#include <common>\nvarying vec3 vIndWorld;')
          .replace(
            '#include <worldpos_vertex>',
            '#include <worldpos_vertex>\nvIndWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;',
          )
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', '#include <common>\nvarying vec3 vIndWorld;')
          .replace(
            '#include <color_fragment>',
            `#include <color_fragment>
{
  vec3 wp = vIndWorld;
  vec2 panel = abs(fract(wp.xz / 2.8) - 0.5);
  float seamXZ = smoothstep(0.452, 0.5, max(panel.x, panel.y));
  float band = smoothstep(0.468, 0.5, abs(fract(wp.y / 2.25) - 0.5));
  float seam = max(seamXZ, band);
  float grime = smoothstep(0.0, 30.0, wp.y);
  float tone = 0.95 + 0.05 * sin(wp.x * 0.55 + wp.z * 0.7);
  diffuseColor.rgb *= mix(0.52, 1.0, grime) * (1.0 - seam * 0.55) * tone;
  float paint = smoothstep(0.75, 0.55, abs(wp.y - 25.0));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.32, 0.09, 0.03), paint * 0.82);
}`,
          )
      }
      sm.customProgramCacheKey = () => 'c5-smelter-panel-v3'
      sm.needsUpdate = true
    }
  })
}

/** G9/G10 三件共用回调：先 C5 去饱和 0.72，再收敛非橙 emissive（与 BaseModel 同口径）。 */
const onG9G10Ready = (_variant: 'full' | 'lod', group: THREE.Object3D): void => {
  applyFilmDesaturation(group, 0.72)
  convergeEmissive(group)
}

/**
 * 一个基地模型实例：同时挂「合并版」与「远景代理」，
 * 由 LOD 管理器按距离决定显示哪个。
 */
function BaseModel({
  spec,
  index,
  manager,
}: {
  spec: PlacedAsset
  index: number
  manager: LunaLodManager
}) {
  const id = modelKey(spec, index)
  const fullUrl = optUrl(spec.path)
  const lodUrl = lodOptUrl(spec.path)
  const isHabitat = spec.path.includes('SM_HabitatModule')
  // 外围防御环/东缘设备可能落在精细地形之外：统一用 walkGroundLuna，
  // 基地内它与 heightAt 完全同值，基地外则贴合新的连续月面。
  const groundY = walkGroundLuna(spec.position[0], spec.position[1])
  // 居住舱自带一块黑色着陆垫/系留轨。放到 30m 级后，垫层在近距离读作
  // 「列车底板」；这里把舱体整体下沉 2% targetSize（约 0.6m），让垫层埋入
  // 月壤，只留舱体与支腿，同时不改变碰撞足迹。
  const modelY = groundY - (isHabitat ? Math.min(0.85, spec.targetSize * 0.02) : 0)

  /**
   * C5 去饱和已提升为模块级 `applyFilmDesaturation`（见文件上方），
   * onFull / onLod 直接复用同一函数与同一 `c5-film-desat-0.720` 程序缓存键，
   * 既有 22 件 BASE_MODELS 的渲染行为完全不变。
   */
  const onFull = useCallback(
    (_variant: 'full' | 'lod', g: THREE.Object3D) => {
      applyFilmDesaturation(g, 0.72)
      if (isHabitat) applyHabitatInteriorGlow(g)
      if (spec.path.includes('OreSmeltingTower')) applyIndustrialSmelterDetail(g)
      manager.setVariant(id, 'full', g)
    },
    [manager, id, isHabitat, spec.path],
  )
  const onLod = useCallback(
    (_variant: 'full' | 'lod', g: THREE.Object3D) => {
      applyFilmDesaturation(g, 0.72)
      if (isHabitat) applyHabitatInteriorGlow(g)
      if (spec.path.includes('OreSmeltingTower')) applyIndustrialSmelterDetail(g)
      manager.setVariant(id, 'lod', g)
    },
    [manager, id, isHabitat, spec.path],
  )

  return (
    <>
      {isHabitat && (
        <HabitatWarmSpill position={spec.position} targetSize={spec.targetSize} rotY={spec.rotY ?? 0} />
      )}
      {spec.path.includes('dish70m') && (
        <DishFoundation
          position={spec.position}
          radius={spec.footprint ? Math.max(...spec.footprint) * 0.5 + 1 : 36}
        />
      )}
      <Suspense fallback={<ExtGlbPlaceholder position={spec.position} targetSize={spec.targetSize} />}>
        <ModelWrapper
          url={fullUrl}
          variant="full"
          targetSize={spec.targetSize}
          fit={spec.fit}
          position={spec.position}
          yOverride={modelY}
          rotY={spec.rotY}
          rotX={spec.rotX}
          anchor={spec.anchor}
          assetId={spec.id}
          collision={spec.collision}
          onReady={onFull}
        />
      </Suspense>
      {lodUrl && (
        <Suspense fallback={null}>
          <ModelWrapper
            url={lodUrl}
            variant="lod"
            targetSize={spec.targetSize}
            fit={spec.fit}
            position={spec.position}
            yOverride={modelY}
            rotY={spec.rotY}
            rotX={spec.rotX}
            anchor={spec.anchor}
            assetId={spec.id}
            collision={spec.collision}
            onReady={onLod}
          />
        </Suspense>
      )}
    </>
  )
}

/* ============ 连接通道（管状走廊 + 舷窗带） ============ */

function Corridor({
  from,
  to,
  radius = 0.55,
  windowColor = '#7fe9ff',
}: {
  /** 起点世界坐标 [x, z] */
  from: [number, number]
  /** 终点世界坐标 [x, z] */
  to: [number, number]
  radius?: number
  windowColor?: string
}) {
  const { pos, quat, len } = useMemo(() => {
    const dx = to[0] - from[0]
    const dz = to[1] - from[1]
    const len = Math.hypot(dx, dz)
    const midX = (from[0] + to[0]) / 2
    const midZ = (from[1] + to[1]) / 2
    const y = (heightAt(from[0], from[1]) + heightAt(to[0], to[1])) / 2 + radius * 0.9
    // 走廊沿 XZ 方向躺倒：从 Y 轴旋转到连线方向
    const angle = Math.atan2(dx, dz)
    const quat = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, angle, 0, 'YXZ'))
    return { pos: new THREE.Vector3(midX, y, midZ), quat, len }
  }, [from, to, radius])

  const pipeGeo = useMemo(() => {
    const segs: { from: [number, number, number]; to: [number, number, number]; radius: number }[] = []
    // 主管道（沿 Y 轴建，再旋转到位）
    segs.push({ from: [0, -len / 2, 0], to: [0, len / 2, 0], radius })
    // 加劲环（每 1.2 单位一环）
    return mergedRods(segs)
  }, [len, radius])

  const ringSpecs = useMemo(() => {
    const s: BoxSpec[] = []
    const n = Math.max(2, Math.floor(len / 1.4))
    for (let i = 0; i <= n; i++) {
      const t = i / n
      const y = -len / 2 + t * len
      // 环箍（用薄环板近似）
      s.push({ p: [0, y, 0], s: [radius * 2.25, 0.06, radius * 2.25] })
    }
    // 舷窗条（管侧两条）
    s.push({ p: [radius * 0.98, 0, 0], s: [0.028, len * 0.9, 0.14] })
    s.push({ p: [-radius * 0.98, 0, 0], s: [0.028, len * 0.9, 0.14] })
    return mergedBoxes(s)
  }, [len, radius])

  return (
    <group position={pos} quaternion={quat}>
      {/* 主管道 */}
      <mesh geometry={pipeGeo} raycast={() => null}>
        <meshStandardMaterial color="#5a6a78" metalness={0.72} roughness={0.42} />
      </mesh>
      {/* 加劲环 + 舷窗条 */}
      <mesh geometry={ringSpecs} raycast={() => null}>
        <meshStandardMaterial color="#39454f" metalness={0.75} roughness={0.42} />
      </mesh>
      {/* 舷窗发光 */}
      <mesh position={[radius * 1.01, 0, 0]} raycast={() => null}>
        <boxGeometry args={[0.012, len * 0.88, 0.1]} />
        <meshBasicMaterial color={brightColor(windowColor, 1.5)} transparent opacity={0.55} blending={THREE.AdditiveBlending} depthWrite={false} />
      </mesh>
      <mesh position={[-radius * 1.01, 0, 0]} raycast={() => null}>
        <boxGeometry args={[0.012, len * 0.88, 0.1]} />
        <meshBasicMaterial color={brightColor(windowColor, 1.5)} transparent opacity={0.55} blending={THREE.AdditiveBlending} depthWrite={false} />
      </mesh>
    </group>
  )
}

/* ============ 灯柱（环境照明 + G11 月夜探照灯） ============ */

/** 探照灯预算：环形 9 盏灯柱里只挑前 4 盏挂真实 PointLight，其余仅自发光灯头 */
const SEARCHLIGHT_TARGET = 10
const SEARCHLIGHT_DISTANCE = 30

function LightPole({
  position,
  h = 2.2,
  light = false,
}: {
  position: [number, number]
  h?: number
  light?: boolean
}) {
  const y = heightAt(position[0], position[1])
  const phase = useGame((s) => s.phases.luna)
  const lampMat = useRef<THREE.MeshBasicMaterial>(null)
  const lampLight = useRef<THREE.PointLight>(null)

  useFrame((_, dt) => {
    const night = lunaNightFactor(phase)
    if (lampLight.current) {
      lampLight.current.intensity = damp(lampLight.current.intensity, night * SEARCHLIGHT_TARGET, 5, dt)
    }
    if (lampMat.current) {
      // 昼间压暗、月夜提亮：灯头“真的亮了”的视觉证据；颜色倍率 0.7 → 1.9
      lampMat.current.color.copy(brightColor('#ffd9a0', 0.7 + night * 1.2))
      lampMat.current.opacity = 0.32 + night * 0.56
    }
  })

  return (
    <group position={[position[0], y, position[1]]}>
      <mesh position={[0, h / 2, 0]} raycast={() => null}>
        <cylinderGeometry args={[0.06, 0.1, h, 8]} />
        <meshStandardMaterial color="#39454f" metalness={0.75} roughness={0.42} />
      </mesh>
      <mesh position={[0.35, h - 0.12, 0]} raycast={() => null}>
        <boxGeometry args={[0.7, 0.06, 0.06]} />
        <meshStandardMaterial color="#39454f" metalness={0.75} roughness={0.42} />
      </mesh>
      <mesh position={[0.68, h - 0.16, 0]} raycast={() => null}>
        <boxGeometry args={[0.12, 0.06, 0.18]} />
        <meshBasicMaterial
          ref={lampMat}
          color={brightColor('#ffd9a0', 0.7)}
          transparent
          opacity={0.32}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </mesh>
      {light && (
        <pointLight
          ref={lampLight}
          position={[0.68, h - 0.3, 0]}
          color="#ffd9a0"
          intensity={0}
          distance={SEARCHLIGHT_DISTANCE}
          decay={2}
        />
      )}
      <BlinkDot position={[0, h + 0.12, 0]} color="#ff6a1a" size={0.06} speed={1.6} />
    </group>
  )
}

/* ============ 主组件：月球基地群 ============ */

const LUNA_MODULES_URL = '/models/SM_LunaBaseModules.glb'

/**
 * 远距整组隐藏阈值（水平距离，世界单位；2026-12-02 月面降载）。
 * 基线俯瞰机位 [0,150,110]：档案馆 [72,-112] ≈273m，三簇聚落 124/147/291m。
 * 超过阈值只切 group.visible（不卸载 GLB / 不注销碰撞），地面走近自动恢复。
 * 聚落三簇均在建造区外的远景背景，110m 外整组收起；档案馆 150m 外收起。
 */
const ARCHIVE_FAR_HIDE = 150
const MODULES_FAR_HIDE = 110

/**
 * 连片聚落 · 合并模块群
 * 18 件外部模块经 Blender grime pass（顶点色重映射到工坊灰白/橙警示配色
 * + 程序化做旧污渍）后 join 成单 MESH / 单材质 / 1 primitive，
 * 运行时单 Draw Call；替代原本分散的 prop 级小件。
 */
function LunaModulesCluster({
  position,
  rotY = 0,
  scale = 0.35,
}: {
  position: [number, number]
  rotY?: number
  scale?: number
}) {
  const { scene } = useGLTF(LUNA_MODULES_URL)
  const model = useMemo(() => skeletonClone(scene), [scene])
  const y = walkGroundLuna(position[0], position[1])
  return (
    <primitive
      object={model}
      position={[position[0], y, position[1]]}
      rotation={[0, rotY, 0]}
      scale={scale}
    />
  )
}

/* ============ 试点资产：月面六足货运底盘（D-E，图 2） ============ */

/**
 * N-15 试点资产：月面六足货运底盘（D-E 图 2，[12,15]）。
 * 复用库内现有外部模型拼装：nasa-hires/crawler.glb（底盘）+ props/container_blue.glb（货箱）。
 * 经 <ModelWrapper> 接入 —— 底盘自带圆形碰撞足迹 + interactLabel「六足货运底盘」，
 * 货箱仅视觉（collision='none'），两者都挂同标签使射线命中任一部件都报同一名称。
 * 不再嵌套外层 group（ModelWrapper 自身按 position 落世界坐标，嵌套会导致双重偏移）。
 */
function HexapodCargoVehicle({
  position,
  rotY = 0,
}: {
  position: [number, number]
  rotY?: number
}) {
  return (
    <>
      {/* 底盘：圆形碰撞 + 可交互标签（消除原 blockedAt 硬编码 [12,15]r2.5） */}
      <ModelWrapper
        url={optUrl('nasa-hires/crawler.glb')}
        targetSize={4.6}
        position={position}
        rotY={rotY}
        assetId="hexapod-cargo"
        interactLabel="六足货运底盘"
        collision="circle"
      />
      {/* 货箱：仅视觉，堆叠在底盘上方（offset 为内部局部偏移） */}
      <ModelWrapper
        url="/models/props/container_blue.glb"
        targetSize={1.8}
        position={position}
        rotY={rotY + 0.5}
        assetId="hexapod-cargo"
        interactLabel="六足货运底盘"
        collision="none"
        offset={[0, 1.0, -0.2]}
      />
    </>
  )
}

/* ============ 试点资产：UEG 人员（T7-05，图 10 宇航服 / 图 24 舱内人员） ============ */

/**
 * 月面 UEG 人员：2 宇航员（登月火箭旁）+ 1 地勤工人（六足货运底盘旁搬货箱）。
 * 全部经 <ModelWrapper> 接入 —— collision='none'（人形不挡路，玩家可擦肩而过），
 * interactLabel 让准星射线识别（「UEG 宇航员 / UEG 地勤工人」）。
 * 坐姿暂不可摆（模型为立姿绑定），「坐登舰梯旁」先以立姿贴梯仰视替代，待专用坐姿模型。
 */
function CrewFigures() {
  return (
    <>
      {/* 宇航员 A：登舰点西侧，面朝火箭（火箭 @ [8,9.5]） */}
      <ModelWrapper
        url="/models/nasa/astronaut.glb"
        targetSize={1.9}
        position={[6.4, 11.0]}
        rotY={Math.atan2(8 - 6.4, 9.5 - 11.0)}
        assetId="crew-astronaut-1"
        interactLabel="UEG 宇航员"
        collision="none"
      />
      {/* 宇航员 B：登舰梯旁（火箭东南缘外），仰头望箭 */}
      <ModelWrapper
        url="/models/nasa/astronaut.glb"
        targetSize={1.9}
        position={[9.3, 10.7]}
        rotY={Math.atan2(8 - 9.3, 9.5 - 10.7)}
        assetId="crew-astronaut-2"
        interactLabel="UEG 宇航员"
        collision="none"
      />
      {/* 地勤工人：六足货运底盘（[12,15]）西南侧，面朝货箱做搬运状 */}
      <ModelWrapper
        url="/models/props/worker.glb"
        targetSize={1.8}
        position={[10.2, 13.0]}
        rotY={Math.atan2(12 - 10.2, 15 - 13.0)}
        assetId="crew-worker-moon"
        interactLabel="UEG 地勤工人"
        collision="none"
      />
    </>
  )
}

/**
 * my-scifi 外部下载件（路径 A · Poly Pizza 自动抓取，2026-11-06）：
 *   1. 太空电梯轿厢  command-pod.glb   （CC-BY 3.0，Poly Pizza #5m29ktvPyZy）
 *   2. 重型运输车    rover.glb         （CC0，Quaternius #WRd1piJOfh）
 *   3. 发动机管道组件 pipes-a/b.glb    （CC0，Quaternius #GB6AFkoiZb/#LqinclZKTn）
 * 授权台账见 public/models/my-scifi/CREDITS.md；下载器 scripts/fetch-poly-pizza.mjs。
 * 全部经 <ModelWrapper>：轿厢/运输车 circle 碰撞（走过去不穿模），
 * 管道组件主管架 circle + 捆绑管束 offset 堆叠（collision='none' 避免双圆）。
 */
function MyScifiAssets() {
  return (
    <>
      {/* 太空电梯轿厢：东区车辆停放带南侧 [20,5]（归一化 5m，锥形舱体） */}
      <ModelWrapper
        url="/models/my-scifi/command-pod.glb"
        targetSize={5}
        position={LUNA_LANDMARKS.elevatorPod}
        rotY={0.2}
        assetId="my-scifi-elevator-pod"
        interactLabel="太空电梯轿厢"
      />
      {/* 重型运输车：东区车辆停放带 [19,14]，车头朝东北
          （rover-hi.glb = Poly Pizza #tzOLXetacM CC0 by dook，封闭驾驶舱+天线碟+独立六轮；
            旧 rover.glb Quaternius 低模保留为回滚件） */}
      <ModelWrapper
        url="/models/my-scifi/rover-hi.glb"
        targetSize={7}
        position={LUNA_LANDMARKS.rover}
        rotY={0.6}
        assetId="my-scifi-heavy-rover"
        interactLabel="重型运输车"
      />
      {/* 发动机管道组件：东区输送机架南侧空地 [26,-30]
          （原 [30,-8] 与合并集群储罐重叠——无标签子件挡射线，实测后移位） */}
      <ModelWrapper
        url="/models/my-scifi/pipes-a.glb"
        targetSize={3}
        position={LUNA_LANDMARKS.enginePipes}
        rotY={0.25}
        assetId="my-scifi-engine-pipes-main"
        interactLabel="发动机管道组件"
      />
      {/* 捆绑管束：堆叠在主管架顶部（offset=归一化后主管架高 0.95×3/4.26≈0.67） */}
      <ModelWrapper
        url="/models/my-scifi/pipes-b.glb"
        targetSize={2.4}
        position={LUNA_LANDMARKS.enginePipes}
        offset={[0, 0.67, 0]}
        rotY={0.25}
        assetId="my-scifi-engine-pipes-bundle"
        interactLabel="发动机管道组件"
        collision="none"
      />
    </>
  )
}

/* ============ G9 工业维修机甲 / G10 救援飞行器（2026-11-07，规格 v1） ============ */

/**
 * 三件 Poly Pizza CC-BY 3.0 外部 GLB，补齐「图 18 机库地勤 / 图 30 垂直起降飞行器」。
 * 与 MyScifiAssets 共用 `/models/my-scifi/` 目录与 `ModelWrapper` 契约；
 * 落点全部来自 `LUNA_LANDMARKS`（唯一真相源），本组件不写死任何坐标数字。
 *
 * 关键点：三件均未经离线 LOD 管线，url 直指原件（**不走 optUrl()**）；
 * 且散件默认只走 enhanceModelMaterials()，不带 C5 去饱和 —— 故 onReady 统一复用
 * 模块级 `onG9G10Ready` → `applyFilmDesaturation(g, 0.72)`，与 BASE_MODELS 的 22 件
 * 同注入点 / 同系数 / 同 customProgramCacheKey，避免「基地是灰的、新件是彩的」。
 * 飞行器不做 offset 悬停抬高（否则可见模型悬空，但 collisionRegistry 地面圆足迹不变）。
 */
function G9G10Assets() {
  return (
    <>
      {/* G9 主机甲：4.6m 竖向，正面朝登月火箭 */}
      <ModelWrapper
        url="/models/my-scifi/g9-mech-walker.glb"
        targetSize={4.6}
        fit="height"
        position={LUNA_LANDMARKS.g9MechWalker}
        rotY={-2.88}
        rotX={0}
        anchor="ground"
        collision="circle"
        variant="full"
        offset={[0, 0, 0]}
        assetId="g9-mech-walker"
        interactLabel="G9 工业维修机甲 · 维修工位"
        onReady={onG9G10Ready}
      />
      {/* G9 维修臂：3.2m 竖向，臂端朝向主机甲，与主机甲同 interactLabel 成组 */}
      <ModelWrapper
        url="/models/my-scifi/g9-robot-arm.glb"
        targetSize={3.2}
        fit="height"
        position={LUNA_LANDMARKS.g9RobotArm}
        rotY={-2.25}
        rotX={0}
        anchor="ground"
        collision="circle"
        variant="full"
        offset={[0, 0, 0]}
        assetId="g9-robot-arm"
        interactLabel="G9 工业维修机甲 · 维修工位"
        onReady={onG9G10Ready}
      />
      {/* G10 救援飞行器：9.0m 扁平卧式用 max 口径，机首朝东北错开火箭轴线；静态落地不抬高 */}
      <ModelWrapper
        url="/models/my-scifi/g10-hover-fighter.glb"
        targetSize={9.0}
        fit="max"
        position={LUNA_LANDMARKS.g10RescueCraft}
        rotY={0.55}
        rotX={0}
        anchor="ground"
        collision="circle"
        variant="full"
        offset={[0, 0, 0]}
        assetId="g10-hover-fighter"
        interactLabel="G10 救援飞行器（垂直起降）"
        onReady={onG9G10Ready}
      />
    </>
  )
}

export default function LunaBaseExternal() {
  const manager = useMemo(() => new LunaLodManager(), [])
  const groupRef = useRef<THREE.Group>(null)

  // G12：基地静态补光随月相衰减（只读 phases.luna，不改 engine 相位推进）
  const basePhase = useGame((s) => s.phases.luna)
  const hemiRef = useRef<THREE.HemisphereLight>(null)
  const dirARef = useRef<THREE.DirectionalLight>(null)
  const dirBRef = useRef<THREE.DirectionalLight>(null)
  useFrame((_, dt) => {
    const night = lunaNightFactor(basePhase)
    // 月夜压到昼间的 45%（保留一点方向性维持形体），昼间保持原值
    const keep = 1 - night * 0.55
    if (hemiRef.current) hemiRef.current.intensity = damp(hemiRef.current.intensity, 0.42 * keep, 5, dt)
    if (dirARef.current) dirARef.current.intensity = damp(dirARef.current.intensity, 0.34 * keep, 5, dt)
    if (dirBRef.current) dirBRef.current.intensity = damp(dirBRef.current.intensity, 0.2 * keep, 5, dt)
  })

  // 注册每个实例的距离规格（幂等，重复调用无副作用）
  useMemo(() => {
    BASE_MODELS.forEach((m, i) => {
      manager.register(
        modelKey(m, i),
        LOD_TIERS[m.tier],
        new THREE.Vector3(m.position[0], heightAt(m.position[0], m.position[1]), m.position[1]),
      )
    })
  }, [manager])

  // 把根节点交给管理器（相机位置换算到基地群局部空间）
  useEffect(() => {
    manager.root = groupRef.current
    ;(window as unknown as { __lunaLod?: LunaLodManager }).__lunaLod = manager
    // DEV：把四区布局与校验结果挂 window.__lunaLayout（e2e 探针 / 人工核对）
    publishLayoutDebug()
    return () => {
      manager.root = null
    }
  }, [manager])

  return (
    <group name="luna-base-external" ref={groupRef}>
      <LodController manager={manager} />
      {/* 基地补光（冷调半球光 + 低位补光）：G12 随月相衰减，月夜压到昼间 45% */}
      <hemisphereLight ref={hemiRef} args={['#8ab4d8', '#2a2218', 0.42]} />
        {/* C5 电影还原：参考图 08/09 是近乎黑白灰的月面，原两盏偏蓝补光
            (#cfe0ee / #9ab8d4) 会把舱段、集装箱、储罐整体染成蓝青色，
            与「重工业灰调 + 锈蚀」口径打架。改为中性灰白，只保留明暗塑形，
            彩色留给用户圆形场坪标线与警示件，避免整片基地像塑料模型。 */}
        {/* C5 补光压低：主太阳降到 18–32° 后由它独家塑造长投影，
            两盏中性补光只负责把背光面从纯黑里抬出来，不能冲淡阴影对比。 */}
        <directionalLight ref={dirARef} position={[20, 25, 30]} intensity={0.34} color="#d9dadb" />
        <directionalLight ref={dirBRef} position={[-25, 15, -20]} intensity={0.2} color="#b6b8ba" />

      {/* ================= 全部基地模型实例（合并版 + 远景代理） ================= */}
      {BASE_MODELS.map((m, i) => (
        <BaseModel key={modelKey(m, i)} spec={m} index={i} manager={manager} />
      ))}

      {/* ================= 连片聚落 · 合并模块群（单 Draw Call） ================= */}
      {/* 错峰：idle 窗口再挂载；远距整组剔除（阈值见上方常量） */}
      <IdleDeferred enabled={lunaStaggerOn}>
        <Suspense fallback={null}>
          <FarCull
            center={[-130, 40]}
            hideDist={MODULES_FAR_HIDE}
            enabled={lunaFarOn}
            name="luna-modules-c1"
            proxy={<ModuleProxy position={[-130, 40]} rotY={0.12} scale={1.7} />}
          >
            <LunaModulesCluster position={[-130, 40]} rotY={0.12} scale={1.7} />
          </FarCull>
          <FarCull
            center={[-120, 80]}
            hideDist={MODULES_FAR_HIDE}
            enabled={lunaFarOn}
            name="luna-modules-c2"
            proxy={<ModuleProxy position={[-120, 80]} rotY={0.85} scale={1.5} />}
          >
            <LunaModulesCluster position={[-120, 80]} rotY={0.85} scale={1.5} />
          </FarCull>
          <FarCull
            center={[110, -160]}
            hideDist={MODULES_FAR_HIDE}
            enabled={lunaFarOn}
            name="luna-modules-c3"
            proxy={<ModuleProxy position={[110, -160]} rotY={-0.55} scale={1.6} />}
          >
            <LunaModulesCluster position={[110, -160]} rotY={-0.55} scale={1.6} />
          </FarCull>
        </Suspense>
      </IdleDeferred>

      {/* ================= 试点资产：月面六足货运底盘（D-E 图 2，[12,15]） ================= */}
      <Suspense fallback={null}>
        <HexapodCargoVehicle position={LUNA_LANDMARKS.hexapod} rotY={0.4} />
      </Suspense>

      {/* UEG 人员（T7-05）：SHOW_STATIC_CREW=false 时不挂载，月面不留站桩人形 */}
      {SHOW_STATIC_CREW && (
        <Suspense fallback={null}>
          <CrewFigures />
        </Suspense>
      )}

      {/* ================= my-scifi 外部下载件（路径 A：轿厢/运输车/管道组件） ================= */}
      <Suspense fallback={null}>
        <MyScifiAssets />
      </Suspense>

      {/* ================= G9 工业维修机甲 / G10 救援飞行器（2026-11-07，规格 v1） ================= */}
      <Suspense fallback={null}>
        <G9G10Assets />
      </Suspense>

      {/* ================= 自动化采矿与矿石储运区（2026-11-11） ================= */}
      <Suspense fallback={null}>
        <LunaMiningDistrict />
      </Suspense>

      {/* §258：档案馆 4 盏点光常驻在 FarCull 之外，灯数恒定（馆体本身仍随距离剔除） */}
      <ArchiveLights />
      {/* ================= 高模档案馆（2026-11-27，7 座用户补充高模 + 离线低模代理） ================= */}
      {/* 错峰：idle 窗口再挂载 7 座低模代理；远距整组剔除（阈值见上方常量） */}
      <IdleDeferred enabled={lunaStaggerOn}>
        <FarCull
          center={[72, -112]}
          hideDist={ARCHIVE_FAR_HIDE}
          enabled={lunaFarOn}
          name="luna-archive-far"
          proxy={<ArchiveProxy />}
        >
          <Suspense fallback={null}>
            <LunaHighArchive />
          </Suspense>
        </FarCull>
      </IdleDeferred>

      {/* ================= 舱间与工业区连接通道 ================= */}
      {LUNA_LANDMARKS.corridors.map((c, i) => (
        <Corridor
          key={`corridor-${i}`}
          from={c.from}
          to={c.to}
          radius={i < 3 ? 0.85 : 0.6}
          windowColor={i < 3 ? '#7fe9ff' : '#ffd9a0'}
        />
      ))}

      {/* ================= 环境 · 灯柱与管网 ================= */}
      {/* 基地环形灯柱（照明 + 天际线节奏） */}
      {LUNA_LANDMARKS.lightPoles.map(([x, z], i) => (
        <LightPole key={`pole-${i}`} position={[x, z]} light={i < 4} />
      ))}
      {/* 管网（能源→工业→居住，贴地长管） */}
      <mesh
        geometry={useMemo(
          () =>
            mergedRods([
              // 生活区 → 内建区北缘（供能/供水干线）
              { from: [-52, heightAt(-52, -42) + 0.35, -42], to: [-14, heightAt(-14, -18) + 0.35, -18], radius: 0.18 },
              // 工业区 → 内建区东缘（氦-3 与合金输送）
              { from: [40, heightAt(40, -22) + 0.35, -22], to: [22, heightAt(22, -6) + 0.35, -6], radius: 0.2 },
              // 东西横贯主管（生活区 ↔ 工业区，从内建区北侧绕行）
              { from: [-52, heightAt(-52, -42) + 0.35, -42], to: [110, heightAt(110, -42) + 0.35, -42], radius: 0.24 },
            ]),
          [],
        )}
        raycast={() => null}
      >
        <meshStandardMaterial color="#3d4d58" metalness={0.75} roughness={0.4} />
      </mesh>
      {/* 管道支撑墩（每 6 单位） */}
      <mesh
        geometry={useMemo(() => {
          const s: BoxSpec[] = []
          const z = -42
          for (let i = 0; i <= 8; i++) {
            const x = -52 + i * 20.25
            s.push({ p: [x, heightAt(x, z) + 0.3, z], s: [0.45, 0.6, 0.45] })
          }
          return mergedBoxes(s)
        }, [])}
        raycast={() => null}
      >
        <meshStandardMaterial color="#2a3540" metalness={0.7} roughness={0.45} />
      </mesh>
      {/* 基地边界警示灯（光环） */}
      <GlowRing radius={LUNA_LANDMARKS.glowRingRadius} tube={0.1} color="#ff6a1a" y={heightAt(0, -6) + 0.15} opacity={0.16} />
    </group>
  )
}
