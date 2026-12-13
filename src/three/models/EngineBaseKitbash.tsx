import { Suspense, useContext, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import { clone as skeletonClone } from 'three/examples/jsm/utils/SkeletonUtils.js'
import { InShowroomContext } from './GlbArkFactory'

/**
 * EngineBaseKitbash — 发动机底座机械层（外部模型接管，2026-10-29 用户指令）
 * ----------------------------------------------------------------
 * 资产构成（均外部下载、授权登记 CREDITS.md）：
 *   A. Sketchfab 高模（CC-BY）：IndustrialReactorStructure（25 万面工业反应堆结构）、
 *      SciFiPowerReactor（游戏级科幻反应堆）——外圈/中圈主机械；
 *      第二批（2026-10-29 入库）：Thermal_Power_Plant / Poseidon_Refinery / Cooling_tower /
 *      Isolation_Reactor / Rusted_Tank_storage / old_oil_tank_1/2 / SmokeStack_Pack——
 *      工业巨构与炼化罐区，作外缘工业带 + 中圈反应堆/罐区 + 高烟囱
 *   B. 3DAssets.dev「Factory Conveyor Network」CC0 件：泵/阀/管件/罐——台地与坡面填充
 * 布置：外缘工业带（r≈5.5）+ 外圈主机环（r≈5.1）+ 中圈反应堆/罐区环（r≈4.2）+ 高烟囱
 *       + 台地环（r≈3.6）+ 坡面管束簇（r≈2.8）。
 * 归一化：逐件包围盒等高缩放、XZ 居中、底面落地。
 */

const BASE = '/models/cc0-factory'
const EXT = '/models/ext-machinery'

interface KitSpec {
  url: string
  /** 目标高度（游戏单位；发动机全高 7.6 ≈ 10.9km，1 单位 ≈ 1.43km） */
  h: number
  r: number
  az: number
  y: number
}

const KIT: KitSpec[] = [
  // —— 外缘工业带（r≈5.5，远景背景巨构）：Sketchfab 高模炼化/电厂 x2 ——
  // Poseidon_Refinery（超宽扁殖民地炼化城）与 Thermal_Power_Plant（电厂）作最外缘天际线背景
  { url: `${EXT}/Poseidon_Refinery.glb`, h: 0.6, r: 5.6, az: 255, y: 0.02 },
  { url: `${EXT}/Thermal_Power_Plant.glb`, h: 1.4, r: 5.55, az: 115, y: 0.02 },
  // —— 外缘工业带补充（2026-10-30 第二批高模 x3）：Chernobyl 核电站 / Svalbard 沿海废墟 /
  //    Gas-Oil 炼化储罐群 —— 填充最外缘天际线空隙，作远景剪影（宽扁件压低不抢山体主体）
  { url: `${EXT}/Chernobyl_Nuclear_Power_Plant_Simplified.glb`, h: 0.55, r: 5.7, az: 300, y: 0.02 },
  { url: `${EXT}/Ruin_of_a_power_plant_on_the_coast_of_Svalbard.glb`, h: 0.45, r: 5.75, az: 170, y: 0.02 },
  { url: `${EXT}/Gas_Oil_Tank_Refinery_Storage.glb`, h: 0.7, r: 5.65, az: 75, y: 0.02 },
  // —— 外圈主机环：Sketchfab 高模工业反应堆结构 x3（高 ≈2700m 尺度，巨构量级）——
  { url: `${EXT}/IndustrialReactorStructure.glb`, h: 1.9, r: 5.15, az: 18, y: 0.02 },
  { url: `${EXT}/IndustrialReactorStructure.glb`, h: 1.8, r: 5.05, az: 148, y: 0.02 },
  { url: `${EXT}/IndustrialReactorStructure.glb`, h: 1.85, r: 5.1, az: 272, y: 0.02 },
  // —— 外圈辅助：CC0 锈钢巨机 x5（熔炉/冶炼塔/锅炉）——
  { url: `${BASE}/FoundryFurnace.glb`, h: 1.15, r: 4.75, az: 62, y: 0.02 },
  { url: `${BASE}/OreSmeltingTower.glb`, h: 1.42, r: 4.7, az: 96, y: 0.02 },
  { url: `${BASE}/SteamBoiler.glb`, h: 0.98, r: 4.85, az: 200, y: 0.02 },
  { url: `${BASE}/FoundryFurnace.glb`, h: 1.02, r: 4.75, az: 318, y: 0.02 },
  { url: `${BASE}/OreSmeltingTower.glb`, h: 1.25, r: 4.7, az: 345, y: 0.02 },
  // —— 外圈辅助补充（2026-10-30 第二批高模 x2）：Abandoned 建筑+水泥储罐（宽扁建筑群，填 30°-55° 空隙）、
  //    BULK 传送带框架（细长条，长边沿切线方向，填 120°-145° 空隙）——
  { url: `${EXT}/Abandoned_building_and_cement_storage_tank.glb`, h: 1.15, r: 4.9, az: 42, y: 0.02 },
  { url: `${EXT}/BULK_MATERIAL_HANDLING_CONVEYORS_FRAME.glb`, h: 0.5, r: 4.9, az: 130, y: 0.02 },
  // —— 外圈辅助：Sketchfab 冷却塔群（宽扁，r5.1 填补 200°–272° 空隙）——
  { url: `${EXT}/Cooling_tower.glb`, h: 1.05, r: 5.1, az: 215, y: 0.02 },
  // —— 中圈反应堆环：Sketchfab 科幻反应堆 x5（高 ≈720m）——
  { url: `${EXT}/SciFiPowerReactor.glb`, h: 0.52, r: 4.15, az: 15, y: 0.22 },
  { url: `${EXT}/SciFiPowerReactor.glb`, h: 0.5, r: 4.18, az: 88, y: 0.22 },
  { url: `${EXT}/SciFiPowerReactor.glb`, h: 0.54, r: 4.12, az: 160, y: 0.22 },
  { url: `${EXT}/SciFiPowerReactor.glb`, h: 0.5, r: 4.18, az: 232, y: 0.22 },
  { url: `${EXT}/SciFiPowerReactor.glb`, h: 0.52, r: 4.15, az: 305, y: 0.22 },
  // —— 中圈反应堆环补充（2026-10-30 第二批高模）：Draft 科幻核反应堆（近似立方、21 材质精细件），
  //    填 60°-85° 反应堆环空隙，与 SciFiPowerReactor 同环交错 ——
  { url: `${EXT}/Draft_Sci-fi_Nuclear_Reactor.glb`, h: 0.7, r: 4.15, az: 35, y: 0.22 },
  // —— 中圈辅助：CC0 泵/罐/压缩机 x4 ——
  { url: `${BASE}/MixingVessel.glb`, h: 0.66, r: 4.25, az: 50, y: 0.22 },
  { url: `${BASE}/AirCompressor.glb`, h: 0.5, r: 4.2, az: 120, y: 0.22 },
  { url: `${BASE}/PressureAccumulator.glb`, h: 0.62, r: 4.2, az: 195, y: 0.22 },
  { url: `${BASE}/HydraulicPress.glb`, h: 0.72, r: 4.22, az: 262, y: 0.22 },
  // —— 中圈罐区/反应堆补充：Sketchfab 高模工业件 x4（各填现有环带空隙）——
  // Isolation_Reactor（73 mesh 最精细反应堆）、Rusted_Tank / old_oil_tank 1/2（炼化储罐组）
  // Isolation_Reactor 原件是下载截断的坏件（GLB 头声明 11.4MB、实际 6.4MB，
  // 9 张贴图全被截断 → GLTFLoader 报 9 条 "Couldn't load texture blob"，
  // 且 metallic=1 的材质在没有环境贴图时渲染成纯黑）。
  // 这里用 scripts/repair-glb.mjs 修出的合法版（几何完整、贴图已剥、金属度压到 0.35）。
  { url: `${EXT}/Isolation_Reactor_fixed.glb`, h: 0.72, r: 4.2, az: 348, y: 0.22 },
  { url: `${EXT}/Rusted_Tank_storage.glb`, h: 0.68, r: 4.25, az: 246, y: 0.22 },
  { url: `${EXT}/old_oil_tank_1.glb`, h: 0.58, r: 4.22, az: 282, y: 0.22 },
  { url: `${EXT}/old_oil_tank_2.glb`, h: 0.62, r: 4.2, az: 322, y: 0.22 },
  // —— 高烟囱（r≈4.55，中圈外缘）：Sketchfab 烟囱组（极细高，刺破天际线）——
  { url: `${EXT}/SmokeStack_Pack.glb`, h: 1.35, r: 4.55, az: 212, y: 0.22 },
  // —— 台地环（r≈3.6，下台沿）：CC0 泵/阀 x4 ——
  { url: `${BASE}/TransferPump.glb`, h: 0.5, r: 3.62, az: 22, y: 0.45 },
  { url: `${BASE}/PressureAccumulator.glb`, h: 0.58, r: 3.6, az: 110, y: 0.45 },
  { url: `${BASE}/ShutoffValve.glb`, h: 0.36, r: 3.65, az: 178, y: 0.45 },
  { url: `${BASE}/TransferPump.glb`, h: 0.48, r: 3.63, az: 300, y: 0.45 },
  // —— 坡面管束簇（r≈2.8）：CC0 管件 x5 ——
  { url: `${BASE}/FlangedPipe.glb`, h: 0.46, r: 2.8, az: 60, y: 1.32 },
  { url: `${BASE}/SteamPipe.glb`, h: 0.52, r: 2.75, az: 130, y: 1.3 },
  { url: `${BASE}/PipeRiser.glb`, h: 0.58, r: 2.8, az: 210, y: 1.3 },
  { url: `${BASE}/FlangedPipe.glb`, h: 0.42, r: 2.78, az: 320, y: 1.34 },
  { url: `${BASE}/ShutoffValve.glb`, h: 0.34, r: 2.72, az: 265, y: 1.36 },
]

/** 展示间 B 方案：把 40 件外挂收束成 12 件剪影锚点，其余交给代码原生外环。 */
const SHOWROOM_KIT: KitSpec[] = [
  KIT[0], // Poseidon 炼化城
  KIT[5], // IndustrialReactor 18°
  KIT[15], // Cooling tower
  KIT[16], // SciFiPowerReactor 15°
  KIT[17], // SciFiPowerReactor 88°
  KIT[21], // Draft 科幻核反应堆
  KIT[22], // MixingVessel
  KIT[24], // PressureAccumulator
  KIT[26], // Isolation_Reactor
  KIT[30], // SmokeStack
  KIT[36], // SteamPipe
  KIT[37], // PipeRiser
]
function KitPiece({ url, h, r, az, y, index }: KitSpec & { index: number }) {
  const spinRef = useRef<THREE.Group>(null)
  const { scene } = useGLTF(url)
  const model = useMemo(() => {
    const cloned = skeletonClone(scene)
    cloned.updateMatrixWorld(true)
    const box = new THREE.Box3().setFromObject(cloned)
    const size = new THREE.Vector3()
    const center = new THREE.Vector3()
    box.getSize(size)
    box.getCenter(center)
    const s = h / (size.y || 1)
    cloned.position.set(-center.x, -box.min.y, -center.z)
    cloned.traverse((o) => {
      const m = o as THREE.Mesh
      if (m.isMesh) {
        m.castShadow = true
        m.receiveShadow = true
        // 不参与 FitGroup 取景拟合：保持发动机山体为构图主体（巨构压迫感）
        m.userData.noFit = true
        // 材质逐件克隆 + 压发光（科幻反应堆件自带强 emissive，避免"豆腐块"过曝）
        const mats = Array.isArray(m.material) ? m.material : [m.material]
        const next = mats.map((mm) => {
          const c = (mm as THREE.MeshStandardMaterial).clone() as THREE.MeshStandardMaterial
          if (c.emissiveIntensity > 0.8) c.emissiveIntensity *= 0.38
          return c
        })
        m.material = Array.isArray(m.material) ? next : next[0]
      }
    })
    const wrap = new THREE.Group()
    wrap.scale.setScalar(s)
    wrap.add(cloned)
    return wrap
  }, [scene, h])

  // 电机/泵类轻微缓转（各档错相，微动态）
  const spin = index % 3 === 0

  useFrame((_, delta) => {
    if (spin && spinRef.current) spinRef.current.rotation.y += delta * 0.02
  })

  const rad = (az * Math.PI) / 180
  return (
    <group ref={spinRef} position={[Math.cos(rad) * r, y, Math.sin(rad) * r]} rotation={[0, -rad + (index % 2 ? 0.4 : -0.25), 0]}>
      <primitive object={model} />
    </group>
  )
}

function KitFallback({ h }: { h: number }) {
  return (
    <mesh position={[0, h / 2, 0]}>
      <boxGeometry args={[h * 0.6, h, h * 0.6]} />
      <meshStandardMaterial color="#4a5560" metalness={0.7} roughness={0.5} transparent opacity={0.4} />
    </mesh>
  )
}

/** 底座机械层：游戏视图保留完整 40 件；展示间收束为 12 件锚点 + 代码外环 */
export default function EngineBaseKitbash() {
  const inShowroom = useContext(InShowroomContext)
  const kit = inShowroom ? SHOWROOM_KIT : KIT
  return (
    <group name="engine-base-kitbash">
      {kit.map((k, i) => (
        <Suspense key={`${k.url}-${i}`} fallback={<KitFallback h={k.h} />}>
          <KitPiece {...k} index={i} />
        </Suspense>
      ))}
    </group>
  )
}

