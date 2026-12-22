/* eslint-disable react-refresh/only-export-components -- 3D 零件/工具模块：组件与常量函数同文件导出，非 HMR 边界 */
import { useRef, type ReactNode } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { createGlbArk } from './GlbArkFactory'
import { BlinkDot, PlumeColumn, RisingSparks, SteamPlume } from './Greebles'

/**
 * 电影还原工坊 · 批量成品组件（§29，居住舱样板标准）
 * ----------------------------------------------------------------
 * 17 座 Blender 成品经由 GlbArkFactory 配置化接入：
 *   月球 L1/L2：质量加速器 / 托卡马克 / 斗轮采矿场 / 月面船坞 /
 *             护航发动机（+三光柱）/ 超导环线（+巡航舱）
 *   月球 L0：蓄电池 / 冰钻机 / 太阳能毯 / 打印站 / 仓储舱 / 减震基座
 *   地球：地下城 / 冶炼带 / 组件工厂 / 散热塔 / 赤道轨道环（+巡航舱）
 * 带动画的 extras（货舱弹射/扫描光带/光柱/巡航舱）在本文件内联定义。
 *
 * 台账（2026-11-27，审计 P1-9 / G15 / G16 / G17）：本文件内 `SolarArk` / `PrinterArk` /
 * `DampenerArk` 三个工厂组件为**死配置回滚件**，已导出但未被 `Models.tsx` `MODEL_MAP`
 * 引入，运行时不挂对应旧 GLB。主链现状：`luna_solar` 走程序化 `SolarBlanketArkRef`，
 * `luna_printer` 走 movie 高模 `MovieRegolithPrinterArk`，`luna_dampener` 走 movie 高模
 * `MovieDampenerBaseArk`。三者**勿挂回主链**；仅在下方各自行注释写明的回滚触发条件下，
 * 才允许在 `MODEL_MAP` 对应键切回本 Ark。裁决与证据见 `docs/P1资产裁决-20261127.md`。
 */

/** 轨上货舱：沿 X 往复 + 端部淡出（质量加速器） */
function CargoPod({ x0, x1, speed }: { x0: number; x1: number; speed: number }) {
  const ref = useRef<THREE.Group>(null)
  useFrame((s) => {
    if (!ref.current) return
    const t = ((s.clock.elapsedTime * speed) % 1 + 1) % 1
    ref.current.position.x = x0 + t * (x1 - x0)
    ref.current.visible = t < 0.86 || t > 0.97
    ref.current.scale.setScalar(t < 0.86 ? 1 : 1 - (t - 0.86) / 0.11)
  })
  return (
    <group ref={ref}>
      <mesh>
        <boxGeometry args={[0.32, 0.22, 0.26]} />
        <meshBasicMaterial color="#9fe8ff" transparent opacity={0.9} blending={THREE.AdditiveBlending} depthWrite={false} />
      </mesh>
    </group>
  )
}

/** 轨面扫描光带：沿 X 往复移动的青色光条（质量加速器） */
function ScanBand({ x0, x1 }: { x0: number; x1: number }) {
  const ref = useRef<THREE.Mesh>(null)
  useFrame((s) => {
    if (!ref.current) return
    const t = (s.clock.elapsedTime * 0.35) % 1
    ref.current.position.x = x0 + t * (x1 - x0)
    ;(ref.current.material as THREE.MeshBasicMaterial).opacity = 0.3 + 0.4 * Math.sin(t * Math.PI)
  })
  return (
    <mesh ref={ref} position={[0, 0.62, 0]}>
      <boxGeometry args={[0.55, 0.05, 0.4]} />
      <meshBasicMaterial color="#35e0ff" transparent opacity={0.6} blending={THREE.AdditiveBlending} depthWrite={false} />
    </mesh>
  )
}

/** 环上巡航舱：沿环半径 R 巡航（超导环线 / 轨道环），y 为环面高度 */
function RingPod({ r, speed, phase, y = 0.75 }: { r: number; speed: number; phase: number; y?: number }) {
  const ref = useRef<THREE.Group>(null)
  useFrame((s) => {
    if (!ref.current) return
    const t = ((s.clock.elapsedTime * speed + phase) % 1 + 1) % 1
    const a = t * Math.PI * 2
    ref.current.position.set(Math.cos(a) * r, y, Math.sin(a) * r)
    ref.current.rotation.y = -a
  })
  return (
    <group ref={ref}>
      <mesh>
        <boxGeometry args={[0.3, 0.18, 0.16]} />
        <meshStandardMaterial color="#243243" metalness={0.7} roughness={0.4} emissive={new THREE.Color('#ffb98a')} emissiveIntensity={0.6} />
      </mesh>
      <mesh position={[0, 0, 0.1]}>
        <boxGeometry args={[0.16, 0.08, 0.02]} />
        <meshBasicMaterial color="#ffd9a0" />
      </mesh>
    </group>
  )
}

/** 占位剪影（横卧筒/箱/塔按形状给最低限度，防加载闪空） */
function slabPlaceholder(w: number, h: number): ReactNode {
  return (
    <mesh position={[0, h / 2, 0]}>
      <boxGeometry args={[w, h, w * 0.5]} />
      <meshStandardMaterial color="#5a6068" metalness={0.7} roughness={0.5} transparent opacity={0.5} />
    </mesh>
  )
}

/* ---------------- 月球 L1/L2 ---------------- */

export const MassDriverArk = createGlbArk({
  glb: '/models/SM_MassDriver.glb',
  target: 6.0,
  axis: 'x',
  extras: () => (
    <>
      <CargoPod x0={-2.5} x1={2.6} speed={0.25} />
      <ScanBand x0={-2.7} x1={2.7} />
    </>
  ),
  placeholder: slabPlaceholder(4.5, 0.7),
})

export const FusionArk = createGlbArk({
  glb: '/models/SM_FusionTokamak.glb',
  target: 4.4,
  placeholder: slabPlaceholder(2.6, 2.2),
})

export const ExcavatorArk = createGlbArk({
  glb: '/models/SM_He3Excavator.glb',
  target: 3.4,
  placeholder: slabPlaceholder(3.0, 1.4),
})

export const ShipyardArk = createGlbArk({
  glb: '/models/SM_LunarShipyard.glb',
  target: 6.2,
  axis: 'x',
  placeholder: slabPlaceholder(4.5, 1.6),
})

/** 护航发动机：三柱光柱位置（归一化 scale=5.4/30.5≈0.177，列位 ±8.5/4.9） */
const LNE_S = 5.4 / 30.5
export const LunaEngineArk = createGlbArk({
  glb: '/models/SM_LunaEngine.glb',
  target: 5.4,
  extras: () => (
    <>
      {[[0, 0], [-8.5, 4.9], [8.5, 4.9]].map(([x, y], i) => (
        <group key={i} position={[x * LNE_S, 30.5 * LNE_S, y * LNE_S]}>
          <PlumeColumn height={4.2} rBottom={0.34} rTop={0.2} origin={[0, 0, 0]} coreColor="#e8f6ff" midColor="#80c8ff" haloColor="#4aa8e8" />
        </group>
      ))}
    </>
  ),
  placeholder: slabPlaceholder(2.4, 3.4),
})

/** 超导环线：环半径 26（归一化后 26/54.7×9.5≈4.52） */
const SCL_S = 9.5 / 54.7
export const SuperconductorArk = createGlbArk({
  glb: '/models/SM_SuperconductorLoop.glb',
  target: 9.5,
  axis: 'x',
  extras: () => (
    <>
      <group position={[0, 3.2 * SCL_S, 0]}>
        <RingPod r={26 * SCL_S} speed={0.035} phase={0} />
        <RingPod r={26 * SCL_S} speed={0.035} phase={0.5} />
      </group>
    </>
  ),
  placeholder: slabPlaceholder(5.0, 0.6),
})

/* ---------------- 月球 L0 ---------------- */

export const BatteryArk = createGlbArk({ glb: '/models/SM_BatteryBank.glb', target: 1.1, placeholder: slabPlaceholder(1.6, 0.7) })
export const DrillArk = createGlbArk({ glb: '/models/SM_IceDrill.glb', target: 2.2, placeholder: slabPlaceholder(1.2, 1.6) })
// [P1-9 / G15 · 勿挂回主链] 死配置回滚件：luna_solar 主链走程序化 SolarBlanketArkRef
// （Models.tsx:3203），本 Ark 与 SM_SolarBlanket.glb 未被 MODEL_MAP 引入。
// 回滚触发条件（需同时满足 + 评审确认）：程序化太阳能毯外观被评审否决，且确认不再补高模；
// 切回时在 MODEL_MAP.luna_solar 用本 Ark 替换 SolarBlanketArkRef，并补 MODEL_VISUAL_SCALE
// 倍率与 MODEL_LABEL_Y 标签高度。除此之外禁止按文件名检索把旧 GLB 挂回主链。
export const SolarArk = createGlbArk({ glb: '/models/SM_SolarBlanket.glb', target: 1.3, axis: 'x', placeholder: slabPlaceholder(2.4, 0.5) })
// [P1-9 / G16 · 勿挂回主链] 死配置回滚件：luna_printer 主链走 movie 高模
// MovieRegolithPrinterArk（Models.tsx:3209），本 Ark 与 SM_RegolithPrinter.glb 未被引入。
// 回滚触发条件：movie 高模在 Tauri 外置资源协议下加载失败/404，且短期无法补齐；切回时在
// MODEL_MAP.luna_printer 用本 Ark 替换 MovieRegolithPrinterArk，并核对 LOD 包装与标签高度。
// 除此之外禁止把旧打印站 GLB 挂回主链。
export const PrinterArk = createGlbArk({ glb: '/models/SM_RegolithPrinter.glb', target: 2.2, placeholder: slabPlaceholder(2.2, 1.2) })
export const StorageArk = createGlbArk({ glb: '/models/SM_StorageDepot.glb', target: 1.9, axis: 'x', placeholder: slabPlaceholder(2.6, 0.9) })
// [P1-9 / G17 · 勿挂回主链] 死配置回滚件：luna_dampener 主链走 movie 高模
// MovieDampenerBaseArk（Models.tsx:3211），本 Ark 与 SM_DampenerBase.glb 未被引入。
// 回滚触发条件：同 PrinterArk —— movie 高模加载失败/404 且短期无法补齐；切回时在
// MODEL_MAP.luna_dampener 用本 Ark 替换 MovieDampenerBaseArk，并核对 LOD 包装与标签高度。
// 除此之外禁止把旧减震基座 GLB 挂回主链。
export const DampenerArk = createGlbArk({ glb: '/models/SM_DampenerBase.glb', target: 1.7, placeholder: slabPlaceholder(1.8, 1.0) })

/** 月盾阵列（luna_shield）：双塔发射器 + 六边形场线幕；归一化等高 2.2（塔顶 ±0.91 处航灯） */
export const ShieldArk = createGlbArk({
  glb: '/models/SM_MagnetShield.glb',
  target: 2.2,
  extras: () => (
    <>
      <BlinkDot position={[0.91, 2.06, 0]} color="#ff3b30" size={0.045} speed={2.4} />
      <BlinkDot position={[-0.91, 2.06, 0]} color="#ff6a1a" size={0.04} speed={1.8} />
    </>
  ),
  placeholder: slabPlaceholder(2.6, 1.4),
})

/* ---------------- 地球 ----------------
 * 尺寸口径按 2026-10-25 实际 GLB（电影还原工坊 Blender 管线实测包围盒）：
 *   地下城 v2 64×44×39.3m（锈蚀重工业版）/ 聚变机组 46×34×26.2m /
 *   冶炼带 96×26×48.9m / 组件工厂 52×30×36.5m / 散热塔 56×46×53.2m /
 *   轨道环 Ø128.6×18.4m（环面 z16）
 * 实用主义灯光口径（用户 2026-10-25 指示）：灯只为照明/警示（暖白/红/琥珀），
 * 无装饰性青蓝辉光。
 */

export const UndercityArk = createGlbArk({
  glb: '/models/SM_UndercityGate.glb',
  target: 2.3,
  placeholder: slabPlaceholder(3.0, 1.6),
})

/**
 * 聚变发电机组（earth_reactor）：归一化等高 2.6。
 * 2026-11-05 外部资产 A/B 评审（screenshots/ext-preview + self-preview）：
 * 20 个外部候选中仅 Draft Sci-fi Nuclear Reactor（CC-BY，19vitali99）综合品质
 * 胜出自制 SM_EarthFusionPlant（球形反应堆造型辨识度 + 7.3 万面几何细节），
 * 故改用 build-base-lod 管线的合并优化版（原件 32.6 万面/15MB → opt 7.3 万面/0.64MB）。
 * 原自制模型保留在 /models/SM_EarthFusionPlant.glb 以备回退；该外部件无贴图、
 * 无 Window/Beacon 命名材质，故不挂发光动画；开启 bareMetal 把 metallic=1 的
 * 深色材质归一化到 0.4，避免只靠环境反射时整模发黑。
 */
export const EarthReactorArk = createGlbArk({
  glb: '/models/opt/ext-machinery/Draft_Sci-fi_Nuclear_Reactor.glb',
  target: 2.6,
  bareMetal: true,
  placeholder: slabPlaceholder(3.4, 1.6),
})

/** 冶炼带：归一化长度 4.2 → 高 2.14（高炉地标）；烟囱/炉顶火星 + 烟囱信标 */
const ALW_S = 4.2 / 96
export const SmelterArk = createGlbArk({
  glb: '/models/SM_AlloyWorks.glb',
  target: 4.2,
  axis: 'x',
  extras: () => (
    <>
      <RisingSparks count={14} radius={0.07} height={0.4} color="#ffb066" speed={1.0} origin={[-40 * ALW_S, 39.6 * ALW_S, -11 * ALW_S]} />
      <RisingSparks count={16} radius={0.09} height={0.5} color="#ff9a4d" speed={0.8} origin={[26 * ALW_S, 49 * ALW_S, 2 * ALW_S]} />
      <BlinkDot position={[-40 * ALW_S, 39.6 * ALW_S + 0.06, -11 * ALW_S]} color="#ff3b30" size={0.04} speed={2.2} />
    </>
  ),
  placeholder: slabPlaceholder(3.6, 1.2),
})

/** 组件工厂：归一化等高 2.1 → 场面 2.99×1.73（洁净穹顶 + 高跨龙门吊） */
export const FactoryArk = createGlbArk({
  glb: '/models/SM_ComponentPlant.glb',
  target: 2.1,
  placeholder: slabPlaceholder(2.8, 1.4),
})

/** 散热塔阵列：归一化等高 2.9 → 场面 3.05×2.51；塔口自然飘散蒸汽 x3 */
const CLG_S = 2.9 / 53.2
export const CoolingArk = createGlbArk({
  glb: '/models/SM_CoolingTowers.glb',
  target: 2.9,
  extras: () => (
    <>
      <SteamPlume origin={[-12.5 * CLG_S, 52.8 * CLG_S, (4 + 3) * CLG_S]} rise={1.3} size={0.56} count={8} duration={3.8} />
      <SteamPlume origin={[12.5 * CLG_S, 52.8 * CLG_S, (4 + 3) * CLG_S]} rise={1.3} size={0.56} count={8} duration={3.8} />
      <SteamPlume origin={[0, 52.8 * CLG_S, (-11 + 3) * CLG_S]} rise={1.3} size={0.56} count={8} duration={3.8} />
    </>
  ),
  placeholder: slabPlaceholder(3.0, 1.8),
})

/** 赤道轨道环：归一化直径 5.6 → 环半径 2.61 / 环面高 0.70；巡航舱 x2 贴环 */
const ORB_S = 5.6 / 128.6
export const OrbitalRingArk = createGlbArk({
  glb: '/models/SM_OrbitalRing.glb',
  target: 5.6,
  axis: 'x',
  extras: () => (
    <>
      <RingPod r={60 * ORB_S} speed={0.03} phase={0} y={16 * ORB_S + 0.09} />
      <RingPod r={60 * ORB_S} speed={0.03} phase={0.5} y={16 * ORB_S + 0.09} />
    </>
  ),
  placeholder: slabPlaceholder(4.5, 0.6),
})

/**
 * 近防炮塔（§203）：此前 `luna_turret` 一直落到 FallbackModel；
 * 复用已经入库的 SM_Turret.glb（Blender I/O 5.2.40 / 9,102 render vertices），
 * 只补顶部红色航灯与炮座琥珀灯。放在本文件而不是 FrontierArks，
 * 避免 Models → FrontierArks → GlbArkFactory → type Models 的直环。
 */
export const CiwsTurretArk = createGlbArk({
  glb: '/models/SM_Turret.glb',
  target: 1.18,
  extras: () => (
    <>
      <BlinkDot position={[0, 1.36, 0]} color="#ff3b30" size={0.045} speed={2.8} />
      <BlinkDot position={[0.3, 0.52, 0.2]} color="#ffb45e" size={0.035} speed={1.7} />
    </>
  ),
  placeholder: slabPlaceholder(1.2, 0.8),
})
