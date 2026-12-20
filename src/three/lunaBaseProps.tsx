/* eslint-disable react-refresh/only-export-components -- 3D 零件/工具模块：组件与常量函数同文件导出，非 HMR 边界 */
/**
 * 月面基地外部 · 场景陈设：SHOW_STATIC_CREW / DishFoundation / Corridor / LightPole / LunaModulesCluster / HexapodCargoVehicle / CrewFigures / MyScifiAssets / G9G10Assets / BASE_MODELS 与资源 URL 常量
 * 自 LunaBaseExternal.tsx 拆出（2026-12-18），对外经 LunaBaseExternal.tsx 统一再导出。
 */

import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import { clone as skeletonClone } from 'three/examples/jsm/utils/SkeletonUtils.js'
import { heightAt, playerGroundLuna, walkGroundLuna } from './terrainMath'
import { useGame } from '../store/useStore'
import { lunaNightFactor, damp } from './luna/lunaPhaseLight'
import { BlinkDot, mergedBoxes, mergedRods, brightColor, type BoxSpec } from './models/Greebles'
import ModelWrapper from './ModelWrapper'
import { layoutLunaBase, LUNA_LANDMARKS, type PlacedAsset } from './lunaBaseLayout'
import { onG9G10Ready, applyLunarRegolithDust } from './lunaBaseMaterials'

export /**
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

export /**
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

export /*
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

export const optUrl = (path: string) => (OPT_EXCLUDE.has(path) ? `/models/${path}` : `/models/opt/${path}`)

export const lodOptUrl = (path: string) =>
  !USE_LOD_PROXY || OPT_EXCLUDE.has(path) ? null : `/models/opt-lod/${path}`

export /** 实例唯一键：同路径不同摆位要分开算距离 */
const modelKey = (m: PlacedAsset, index: number) => `${m.id}#${index}`

export function Corridor({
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

export function LightPole({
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

export /**
 * 远距整组隐藏阈值（水平距离，世界单位；2026-12-02 月面降载）。
 * 基线俯瞰机位 [0,150,110]：档案馆 [72,-112] ≈273m，三簇聚落 124/147/291m。
 * 超过阈值只切 group.visible（不卸载 GLB / 不注销碰撞），地面走近自动恢复。
 * 聚落三簇均在建造区外的远景背景，110m 外整组收起；档案馆 150m 外收起。
 */
const ARCHIVE_FAR_HIDE = 150

export const MODULES_FAR_HIDE = 110

export /**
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
  // 外围前哨在细地形 ±110 之外：行走面 walkGroundLuna 在外圈被钳到边缘高度，
  // 必须与远景月面同用 playerGroundLuna 才能贴地不悬空（AZ 总平面规划）。
  const y = playerGroundLuna(position[0], position[1])
  const model = useMemo(() => {
    const m = skeletonClone(scene)
    applyLunarRegolithDust(m, y, 2.8)
    return m
  }, [scene, y])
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

export /**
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

export /**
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

export /**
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
      {/* 太空电梯轿厢：地勤整备区东列 [28,90]（归一化 5m，锥形舱体） */}
      <ModelWrapper
        url="/models/my-scifi/command-pod.glb"
        targetSize={5}
        position={LUNA_LANDMARKS.elevatorPod}
        rotY={0.2}
        assetId="my-scifi-elevator-pod"
        interactLabel="太空电梯轿厢"
        mergeStatic
      />
      {/* 重型运输车：地勤整备区西列 [-6,79]，车头朝东北
          （rover-hi.glb = Poly Pizza #tzOLXetacM CC0 by dook，封闭驾驶舱+天线碟+独立六轮；
            旧 rover.glb Quaternius 低模保留为回滚件） */}
      <ModelWrapper
        url="/models/my-scifi/rover-hi.glb"
        targetSize={7}
        position={LUNA_LANDMARKS.rover}
        rotY={0.6}
        assetId="my-scifi-heavy-rover"
        interactLabel="重型运输车"
        mergeStatic
      />
      {/* 发动机管道组件：工业加工区西南空场 [74,-32]（储罐群与冶炼塔之间，AZ 规划迁入） */}
      <ModelWrapper
        url="/models/my-scifi/pipes-a.glb"
        targetSize={3}
        position={LUNA_LANDMARKS.enginePipes}
        rotY={0.25}
        assetId="my-scifi-engine-pipes-main"
        interactLabel="发动机管道组件"
        mergeStatic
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
        mergeStatic
      />
    </>
  )
}

/* ============ G9 工业维修机甲 / G10 救援飞行器（2026-11-07，规格 v1） ============ */

export /**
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
        rotY={Math.atan2(
          LUNA_LANDMARKS.rocket[0] - LUNA_LANDMARKS.g9MechWalker[0],
          LUNA_LANDMARKS.rocket[1] - LUNA_LANDMARKS.g9MechWalker[1],
        )}
        rotX={0}
        anchor="ground"
        collision="circle"
        variant="full"
        offset={[0, 0, 0]}
        assetId="g9-mech-walker"
        interactLabel="G9 工业维修机甲 · 维修工位"
        mergeStatic
        onReady={onG9G10Ready}
      />
      {/* G9 维修臂：3.2m 竖向，臂端朝向主机甲，与主机甲同 interactLabel 成组 */}
      <ModelWrapper
        url="/models/my-scifi/g9-robot-arm.glb"
        targetSize={3.2}
        fit="height"
        position={LUNA_LANDMARKS.g9RobotArm}
        rotY={Math.atan2(
          LUNA_LANDMARKS.g9MechWalker[0] - LUNA_LANDMARKS.g9RobotArm[0],
          LUNA_LANDMARKS.g9MechWalker[1] - LUNA_LANDMARKS.g9RobotArm[1],
        )}
        rotX={0}
        anchor="ground"
        collision="circle"
        variant="full"
        offset={[0, 0, 0]}
        assetId="g9-robot-arm"
        interactLabel="G9 工业维修机甲 · 维修工位"
        mergeStatic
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
        mergeStatic
        onReady={onG9G10Ready}
      />
    </>
  )
}
