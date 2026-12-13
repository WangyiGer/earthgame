import * as THREE from 'three'
import { useRef, useMemo, type ReactElement } from 'react'
import { useFrame } from '@react-three/fiber'
import type { Facility } from '../../game/types'
import { BUILDING_MAP } from '../../game/constants'
import {
  SeamBand,
  WindowBand,
  WindowRow,
  TrussBeam,
  LatticeTower,
  RadiatorBank,
  Catwalk,
  PipeRun,
  BlinkDot,
  GlowRing,
  PlumeColumn,
  RisingSparks,
  CityLights,
  AntennaMast,
  CoilGate,
  TokamakCage,
  ArmorSkin,
  RivetBand,
  mergedBoxes,
  mergedRods,
  type BoxSpec,
} from './Greebles'
import NavigatorArk from './NavigatorArk'
import EngineArk from './EngineArk'
import ElevatorArk from './ElevatorArk'
import SteeringArk from './SteeringArk'
import DomeArk from './DomeArk'
import HabitatArk from './HabitatArk'
import {
  MassDriverArk, FusionArk, ExcavatorArk, ShipyardArk, LunaEngineArk, SuperconductorArk,
  BatteryArk, DrillArk, StorageArk, ShieldArk,
  UndercityArk, EarthReactorArk, SmelterArk, FactoryArk, CoolingArk, OrbitalRingArk, CiwsTurretArk,
} from './WorkshopArks'
import { weatheredProps } from './WeatheredTextures'
import { surface } from '../materials/palette'
import {
  FusionArrayArkRef,
  GatewayArk,
  He3RefineryArk,
  InterceptorBayArkRef,
  ProximaBaseArkRef,
  SolarBlanketArkRef,
  SubstationRelayArkRef,
} from './FrontierArks'
import {
  MovieCargoRelayArk,
  MovieDampenerBaseArk,
  MovieLumenPantheonArk,
  MovieRegolithPrinterArk,
} from './MovieArks'
import UserHiresBuilding from '../UserHiresBuilding'
import { userHiresBuildingFor } from '../user-hires-buildings'
import { MODEL_ACCENTS, withAccent } from './accent'

/**
 * 《移山计划 · 地月方舟》建筑模型中心文件
 * ----------------------------------------------------------------
 * 所有建筑 / 空间站 / 巨构的 3D 模型统一放在这里（参照《流浪地球》
 * 电影形象程序化建模）。统一接口 ({ facility, color })：
 *   - phase 未完工：灰色半透，纵向 grow
 *   - phase 完工：上主题色 + 发光 + 动画
 * 其余代码通过 MODEL_MAP[defId] 分发到对应模型。
 *
 * 电影级细节语言（Greebles.tsx 提供零件）：
 *   板缝 SeamBand / 舷窗 WindowBand / 桁架 TrussBeam / 天线 AntennaMast /
 *   散热片 RadiatorBank / 检修环 Catwalk / 管道 PipeRun / 航灯 BlinkDot /
 *   光柱 PlumeColumn / 火星 RisingSparks / 城市灯 CityLights
 */

export interface ModelProps {
  facility: Facility
  color: string
}

export type ModelComponent = (props: ModelProps) => ReactElement

/* ---------------- 通用工具 ---------------- */

/** 未完工最低高度，避免完全消失 */
const GROW_MIN = 0.08

/** 从设施实例推出建造进度：grow（纵向比例）+ done（是否完工）。
 * grow 必须封顶 1——否则传入超过 total 的 phase（如装饰用 phase=99）时，
 * 模型会沿 Y 轴被放大数十倍，光柱/缆绳被拉到上百单位，横切俯瞰镜头。 */
function phaseInfo(facility: Facility) {
  const def = BUILDING_MAP[facility.defId]
  const total = def.phases ?? 1
  const raw = facility.phase / total
  return {
    grow: Math.min(1, Math.max(GROW_MIN, raw)),
    done: facility.phase >= total,
  }
}

/** 主体材质：完工后上主题色 + 微发光；未完工灰色半透（发光压低保陶瓷质感） */
function bodyMat(color: string, done: boolean, emissive = 0.6) {
  return (
    <meshStandardMaterial
      color={done ? '#4a5560' : '#5a6068'}
      emissive={done ? new THREE.Color(color) : new THREE.Color('#3a3f46')}
      emissiveIntensity={done ? emissive * 0.4 : 0.25}
      roughness={0.5}
      metalness={0.7}
      transparent={!done}
      opacity={done ? 1 : 0.5}
      {...(weatheredProps(1, 0.55) || {})}
    />
  )
}

/** 金属结构件材质：收敛到材质库钢系/合金预设（steelDark=台基/暗色支撑、steelMid=机械件、metal=亮合金），叠加电影做旧板缝/油污/法线 */
function metalMat(family: 'steelDark' | 'steelMid' | 'metal' = 'steelDark') {
  return (
    <meshStandardMaterial {...surface(family)} {...(weatheredProps(1, 0.5) || {})} />
  )
}

/* ---- 流浪地球视觉 DNA 材质 ---- */

/** 陶瓷装甲面板（流浪地球式灰白硬表面主体：浅灰装甲 + 微金属 + 主题色微发光） */
function armorMat(color: string, done: boolean, emissive = 0.45) {
  return (
    <meshStandardMaterial
      color={done ? '#b8bec6' : '#5a6068'}
      emissive={new THREE.Color(done ? color : '#3a3f46')}
      emissiveIntensity={done ? emissive * 0.38 : 0.2}
      roughness={0.58}
      metalness={0.42}
      envMapIntensity={0.72}
      transparent={!done}
      opacity={done ? 1 : 0.5}
      {...(weatheredProps(1, 0.6) || {})}
    />
  )
}

/** 橙红警示条（流浪地球标志性橙色 #ff6a1a 系，加亮默认 0.8 保证远处可见） */
function warnMat(emissive = 0.8) {
  return (
    <meshStandardMaterial
      color="#ff6a1a"
      emissive={new THREE.Color('#ff5a10')}
      emissiveIntensity={emissive}
      roughness={0.5}
      metalness={0.35}
    />
  )
}

/** 深灰结构钢（桁架/管道/支撑）：收敛到材质库 steelDark 预设，叠加电影做旧板缝/油污/法线 */
function steelMat() {
  return (
    <meshStandardMaterial {...surface('steelDark')} {...(weatheredProps(1, 0.5) || {})} />
  )
}

/** 警示条带（一段橙色装甲条，可旋转贴表面） */
function WarnBar({
  position,
  size,
  rotation,
}: {
  position: [number, number, number]
  size: [number, number, number]
  rotation?: [number, number, number]
}) {
  return (
    <mesh position={position} rotation={rotation}>
      <boxGeometry args={size} />
      {warnMat(0.55)}
    </mesh>
  )
}

/* ================================================================
 * 领航员号方舟 / 环形空间站（earth_ark, L2 奇观）
 * 电影形象：巨大的旋转环形空间站 —— 外圈装甲大环 + 分段舱体 +
 * 桁架辐条 + 中心指挥舱(MOSS) + 太阳能翼 + 对接口阵列。
 * 参照概念图：灰白装甲 + 橙红警示条 + 蜂窝桁架 + 舷窗灯带。
 * ================================================================ */
export function SpaceStation({ facility, color }: ModelProps) {
  const ringRef = useRef<THREE.Group>(null)
  const { grow, done } = phaseInfo(facility)

  useFrame((_, delta) => {
    if (!ringRef.current) return
    ringRef.current.rotation.z += delta * 0.12
  })

  /** 主环 16 段装甲舱 */
  const ringSegments = useMemo(
    () =>
      Array.from({ length: 16 }).map((_, i) => {
        const a = (i / 16) * Math.PI * 2
        return {
          pos: [Math.cos(a) * 3.0, Math.sin(a) * 3.0, 0] as [number, number, number],
          rot: -a + Math.PI / 2,
          a,
        }
      }),
    [],
  )

  /** 8 根桁架辐条定位 */
  const spokes = useMemo(
    () =>
      Array.from({ length: 8 }).map((_, i) => {
        const a = (i / 8) * Math.PI * 2
        return { pos: [Math.cos(a) * 1.72, Math.sin(a) * 1.72, 0] as [number, number, number], rot: a }
      }),
    [],
  )

  /** 主环径向肋条（外沿结构细节） */
  const ringRibs = useMemo(() => {
    const specs: BoxSpec[] = []
    for (let i = 0; i < 32; i++) {
      const a = (i / 32) * Math.PI * 2
      specs.push({
        p: [Math.cos(a) * 3.42, Math.sin(a) * 3.42, 0],
        s: [0.08, 0.34, 0.62],
        r: [0, 0, -a + Math.PI / 2],
      })
    }
    return mergedBoxes(specs)
  }, [])

  /** 舱段舷窗合并几何（一圈暖光小窗，绕环排布于各舱段外侧面） */
  const segWindows = useMemo(() => {
    const specs: BoxSpec[] = []
    for (let s = 0; s < 16; s++) {
      const a = (s / 16) * Math.PI * 2
      const rot = -a + Math.PI / 2
      for (let w = 0; w < 3; w++) {
        const dx = (w - 1) * 0.26
        // 沿舱段局部 X 偏移换算回环平面
        specs.push({
          p: [Math.cos(a) * 3.0 + dx * Math.sin(a), Math.sin(a) * 3.0 + dx * Math.cos(a), 0.3],
          s: [0.16, 0.09, 0.02],
          r: [0, 0, rot],
        })
      }
    }
    return mergedBoxes(specs)
  }, [])

  return (
    <group scale={[1, grow, 1]}>
      <group ref={ringRef}>
        {/* 主环装甲体（XY 竖直平面） */}
        <mesh>
          <torusGeometry args={[3.0, 0.42, 18, 80]} />
          <meshStandardMaterial
            color={done ? '#b8bec6' : '#5a6068'}
            emissive={new THREE.Color(done ? color : '#3a3f46')}
            emissiveIntensity={done ? 0.3 : 0.2}
            roughness={0.5}
            metalness={0.7}
            transparent={!done}
            opacity={done ? 1 : 0.5}
          />
        </mesh>
        {/* 外沿径向肋条阵列（蜂窝结构感） */}
        <mesh geometry={ringRibs} raycast={() => null}>
          <meshStandardMaterial {...(done ? surface('metal') : { color: '#5a6068', roughness: 0.5, metalness: 0.72 })} transparent={!done} opacity={done ? 1 : 0.5} />
        </mesh>
        {/* 主环警示带：外沿 + 中部 + 内沿三条 */}
        {done && (
          <>
            <mesh>
              <torusGeometry args={[3.0, 0.075, 8, 80]} />
              {warnMat(0.5)}
            </mesh>
            <mesh>
              <torusGeometry args={[2.72, 0.06, 8, 80]} />
              {warnMat(0.45)}
            </mesh>
            <mesh>
              <torusGeometry args={[2.62, 0.075, 8, 80]} />
              {warnMat(0.45)}
            </mesh>
          </>
        )}
        {/* 分段舱体（16 段，顶面橙条 + 侧面细节块） */}
        {ringSegments.map((s, i) => (
          <group key={i} position={s.pos} rotation={[0, 0, s.rot]}>
            <mesh>
              <boxGeometry args={[1.05, 0.44, 0.56]} />
              <meshStandardMaterial {...(done ? surface('steelDark') : { color: '#5a6068', roughness: 0.6, metalness: 0.6 })} transparent={!done} opacity={done ? 1 : 0.5} />
            </mesh>
            {done && (
              <>
                <WarnBar position={[0, 0.26, 0]} size={[1.05, 0.05, 0.16]} />
                {/* 舱段侧板缝 */}
                <mesh position={[0, -0.02, 0.3]}>
                  <boxGeometry args={[1.08, 0.3, 0.03]} />
                  <meshStandardMaterial color="#1a242e" roughness={0.85} metalness={0.35} />
                </mesh>
                {/* 舱段对接环 */}
                <mesh position={[-0.56, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
                  <torusGeometry args={[0.14, 0.035, 6, 14]} />
                  <meshStandardMaterial {...surface('steelMid')} />
                </mesh>
              </>
            )}
          </group>
        ))}
        {/* 舱段舷窗（一圈暖光窗，单 mesh） */}
        {done && (
          <mesh geometry={segWindows} raycast={() => null}>
            <meshBasicMaterial color="#ffd9a0" transparent opacity={0.88} />
          </mesh>
        )}
        {/* 内圈细轨（青蓝发光） */}
        <mesh>
          <torusGeometry args={[2.3, 0.07, 8, 56]} />
          <meshBasicMaterial color={color} transparent opacity={done ? 0.75 : 0.25} blending={THREE.AdditiveBlending} depthWrite={false} />
        </mesh>
        {/* 桁架辐条（X 形桁架） */}
        {spokes.map((s, i) => (
          <group key={i} position={s.pos} rotation={[0, 0, s.rot]}>
            <group rotation={[0, 0, Math.PI / 2]}>
              <TrussBeam length={2.6} height={0.22} width={0.16} segments={4} color={done ? '#3d4f63' : '#4a5058'} />
            </group>
          </group>
        ))}
        {/* 中心指挥舱：球 + 上下锥舱 + 环带窗 */}
        <mesh>
          <sphereGeometry args={[0.62, 28, 28]} />
          <meshStandardMaterial
            color={done ? '#aab2ba' : '#5a6068'}
            metalness={0.8}
            roughness={0.3}
            emissive={new THREE.Color(done ? '#ffd9a0' : '#3a3f46')}
            emissiveIntensity={done ? 0.6 : 0.2}
            transparent={!done}
            opacity={done ? 1 : 0.5}
          />
        </mesh>
        {/* 指挥舱装甲分瓣 */}
        <SeamBand radius={0.63} height={0.5} count={10} width={0.03} depth={0.015} />
        {done && (
          <>
            <mesh position={[0, 0.95, 0]}>
              <coneGeometry args={[0.32, 0.78, 14]} />
              <meshStandardMaterial color="#3a4a55" metalness={0.7} roughness={0.4} emissive={new THREE.Color(color)} emissiveIntensity={0.3} />
            </mesh>
            <mesh position={[0, -0.95, 0]}>
              <coneGeometry args={[0.32, 0.78, 14]} />
              <meshStandardMaterial color="#3a4a55" metalness={0.7} roughness={0.4} emissive={new THREE.Color(color)} emissiveIntensity={0.3} />
            </mesh>
            {/* 上下对接锥警示环 */}
            <mesh position={[0, 0.7, 0]} rotation={[Math.PI / 2, 0, 0]}>
              <torusGeometry args={[0.36, 0.035, 8, 20]} />
              {warnMat(0.5)}
            </mesh>
            <mesh position={[0, -0.7, 0]} rotation={[Math.PI / 2, 0, 0]}>
              <torusGeometry args={[0.36, 0.035, 8, 20]} />
              {warnMat(0.5)}
            </mesh>
          </>
        )}
        {/* 环带窗 */}
        {done && (
          <mesh>
            <torusGeometry args={[0.5, 0.04, 8, 36]} />
            <meshBasicMaterial color="#bfefff" transparent opacity={0.9} />
          </mesh>
        )}
        {/* 太阳能翼板（左右两对 + 板栅格线） */}
        {done && (
          <>
            {[-1, 1].map((side) => (
              <group key={side} position={[side * 1.5, 0, 0]}>
                <mesh>
                  <boxGeometry args={[1.75, 0.025, 0.42]} />
                  <meshStandardMaterial color="#ffd9a0" emissive={new THREE.Color('#ffb066')} emissiveIntensity={0.4} transparent opacity={0.55} metalness={0.5} roughness={0.4} />
                </mesh>
                {/* 翅板栅格 */}
                <mesh>
                  <boxGeometry args={[1.78, 0.012, 0.45]} />
                  <meshBasicMaterial color="#8a6a40" wireframe transparent opacity={0.6} />
                </mesh>
                {/* 翼根铰链 */}
                <mesh position={[-side * 0.95, 0, 0]}>
                  <cylinderGeometry args={[0.055, 0.055, 0.36, 8]} />
                  {steelMat()}
                </mesh>
              </group>
            ))}
          </>
        )}
        {/* 指挥舱顶部天线桅杆 */}
        {done && <AntennaMast position={[0, 1.32, 0]} height={0.85} dishes={2} />}
        {/* MOSS 核心红点 + 航灯 */}
        <mesh position={[0.62, 0.28, 0]}>
          <sphereGeometry args={[0.07, 10, 10]} />
          <meshBasicMaterial color="#ff3b30" />
        </mesh>
        {done && (
          <>
            <BlinkDot position={[0, -1.32, 0]} color="#ff3b30" size={0.05} speed={1.8} />
            <BlinkDot position={[3.45, 0, 0]} color="#ff6a1a" size={0.045} speed={2.4} />
            <BlinkDot position={[-3.45, 0, 0]} color="#ff6a1a" size={0.045} speed={2.4} />
            <mesh position={[0, 0.72, 0]}>
              <boxGeometry args={[0.16, 0.03, 0.16]} />
              {warnMat(0.5)}
            </mesh>
          </>
        )}
      </group>
    </group>
  )
}

/* ================================================================
 * 行星发动机（earth_engine, L1 巨构）
 * 电影形象：11km 重聚变巨塔 —— 7 根大斜面支撑腿 + 倒锥台塔身 +
 * 检修环廊 + 顶部喷口总成；点火后蓝白等离子光柱冲天。
 * ================================================================ */
export function PlanetaryEngine({ facility, color }: ModelProps) {
  const { grow, done } = phaseInfo(facility)

  const legs = useMemo(() => {
    const arr: { pos: [number, number, number]; quat: THREE.Quaternion }[] = []
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + Math.PI / 14
      const r0 = 3.45
      const r1 = 1.5
      const y0 = 0.2
      const y1 = 3.9
      const mx = (r0 + r1) / 2
      const my = (y0 + y1) / 2
      const dir = new THREE.Vector3(Math.cos(a) * (r1 - r0), y1 - y0, Math.sin(a) * (r1 - r0)).normalize()
      const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir)
      arr.push({ pos: [Math.cos(a) * mx, my, Math.sin(a) * mx], quat })
    }
    return arr
  }, [])

  /** 塔身 Lathe 轮廓（电影山体比例：底部庞大裙座 → 收腰塔身 → 顶部喷口扩张） */
  const towerGeo = useMemo(() => {
    const pts = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(3.8, 0.0),
      new THREE.Vector2(3.6, 0.35),
      new THREE.Vector2(3.0, 1.0),
      new THREE.Vector2(2.4, 1.8),
      new THREE.Vector2(1.85, 2.7),
      new THREE.Vector2(1.5, 3.4),
      new THREE.Vector2(1.28, 4.0),
      new THREE.Vector2(1.18, 4.5),
      new THREE.Vector2(1.4, 5.15),
    ]
    return new THREE.LatheGeometry(pts, 10)
  }, [])

  /** 塔身轮廓 [y, 半径]（供 ArmorSkin 贴合不规则表面） */
  const towerProfile = useMemo<[number, number][]>(
    () => [
      [0, 3.8],
      [0.35, 3.6],
      [1.0, 3.0],
      [1.8, 2.4],
      [2.7, 1.85],
      [3.4, 1.5],
      [4.0, 1.28],
      [4.5, 1.18],
      [5.15, 1.4],
    ],
    [],
  )

  /** 塔身纵向桁架肋条（8 根，沿山体坡度倾斜） */
  const ribs = useMemo(() => {
    const specs: BoxSpec[] = []
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8
      specs.push({
        p: [Math.cos(a) * 2.25, 2.35, Math.sin(a) * 2.25],
        s: [0.1, 4.9, 0.13],
        r: [0, -a, Math.cos(a) * 0.42],
      })
    }
    return mergedBoxes(specs)
  }, [])

  /** 塔身四面舷窗带（贴各高度实际坡面半径） */
  const towerWindows = useMemo(() => {
    const specs: BoxSpec[] = []
    for (let face = 0; face < 8; face += 2) {
      const a = (face / 8) * Math.PI * 2 + Math.PI / 8
      const rows: [number, number][] = [
        [1.15, 2.78],
        [2.35, 2.02],
        [3.55, 1.47],
      ]
      for (const [y, r] of rows) {
        specs.push({ p: [Math.cos(a) * r, y, Math.sin(a) * r], s: [0.38, 0.11, 0.03], r: [0, -a, 0] })
      }
    }
    return mergedBoxes(specs)
  }, [])

  const nozzles = useMemo(
    () =>
      Array.from({ length: 8 }).map((_, i) => {
        const a = (i / 8) * Math.PI * 2
        return { pos: [Math.cos(a) * 0.55, 0, Math.sin(a) * 0.55] as [number, number, number] }
      }),
    [],
  )

  /** 腿间横撑定位（贴合新腿展开半径） */
  const legBraces = useMemo(() => {
    const arr: { pos: [number, number, number]; rot: [number, number, number]; len: number }[] = []
    for (let i = 0; i < 7; i++) {
      const a0 = (i / 7) * Math.PI * 2 + Math.PI / 14
      const a1 = ((i + 1) / 7) * Math.PI * 2 + Math.PI / 14
      for (const [t, r] of [[0.38, 2.72], [0.7, 2.1]] as const) {
        const x0 = Math.cos(a0) * r, z0 = Math.sin(a0) * r
        const x1 = Math.cos(a1) * r, z1 = Math.sin(a1) * r
        arr.push({
          pos: [(x0 + x1) / 2, 0.2 + t * 3.7, (z0 + z1) / 2],
          rot: [0, -Math.atan2(z1 - z0, x1 - x0), 0],
          len: Math.hypot(x1 - x0, z1 - z0),
        })
      }
    }
    return arr
  }, [])

  return (
    <group scale={[1, grow, 1]}>
      {/* 圆形基座（山体级宽盘）+ 边缘警示环 */}
      <mesh position={[0, 0.12, 0]}>
        <cylinderGeometry args={[3.95, 4.18, 0.3, 24]} />
        {metalMat('steelDark')}
      </mesh>
      {done && (
        <mesh position={[0, 0.3, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[3.82, 0.12, 8, 64]} />
          {warnMat(0.6)}
        </mesh>
      )}
      {/* 基座地面设备舱（4 座 + 管道） */}
      {done &&
        [0, 1, 2, 3].map((i) => {
          const a = (i / 4) * Math.PI * 2 + Math.PI / 4
          const x = Math.cos(a) * 4.55
          const z = Math.sin(a) * 4.55
          return (
            <group key={i} position={[x, 0, z]} rotation={[0, -a, 0]}>
              <mesh position={[0, 0.18, 0]}>
                <boxGeometry args={[0.85, 0.36, 0.6]} />
                {metalMat('steelDark')}
              </mesh>
              <WarnBar position={[0, 0.38, 0]} size={[0.85, 0.04, 0.14]} />
              <PipeRun
                points={[
                  [0, 0.36, 0],
                  [-Math.cos(a) * 0.6, 0.36, -Math.sin(a) * 0.6],
                  [-Math.cos(a) * 1.35, 0.3, -Math.sin(a) * 1.35],
                ]}
                radius={0.05}
                color="#3a4a58"
              />
            </group>
          )
        })}
      {/* 7 根大斜面支撑腿（山体级粗腿）+ 双道肘部警示 + 横撑 */}
      {legs.map((l, i) => (
        <group key={i} position={l.pos} quaternion={l.quat}>
          <mesh>
            <cylinderGeometry args={[0.22, 0.3, 4.35, 10]} />
            <meshStandardMaterial {...(done ? surface('steelMid') : { color: '#5a6068', roughness: 0.45, metalness: 0.75 })} transparent={!done} opacity={done ? 1 : 0.5} />
          </mesh>
          {done && (
            <>
              <mesh position={[0, 1.15, 0]}>
                <cylinderGeometry args={[0.32, 0.32, 0.26, 10]} />
                {warnMat(0.55)}
              </mesh>
              <mesh position={[0, 2.7, 0]}>
                <cylinderGeometry args={[0.3, 0.3, 0.24, 10]} />
                {warnMat(0.5)}
              </mesh>
              {/* 腿身板缝环 */}
              <mesh position={[0, 1.95, 0]}>
                <cylinderGeometry args={[0.28, 0.28, 0.06, 10]} />
                <meshStandardMaterial color="#161e26" roughness={0.85} metalness={0.35} />
              </mesh>
            </>
          )}
        </group>
      ))}
      {/* 腿间横撑 */}
      {done &&
        legBraces.map((b, i) => (
          <mesh key={i} position={b.pos} rotation={b.rot}>
            <boxGeometry args={[b.len * 0.92, 0.09, 0.09]} />
            {steelMat()}
          </mesh>
        ))}
      {/* 主体巨塔（陶瓷装甲） */}
      <mesh position={[0, 0.18, 0]}>
        <primitive object={towerGeo} />
        {armorMat(color, done, 0.5)}
      </mesh>
      {/* 高密度装甲板蒙皮（铺满塔身，带随机缺口/警示板/发光板） */}
      {done && (
        <ArmorSkin
          profile={towerProfile}
          y0={0.45}
          y1={4.8}
          rows={14}
          cols={20}
          gap={0.1}
          protrude={0.1}
          seed={777}
          glowColor={color}
        />
      )}
      {/* 蜂窝网格蒙皮 + 纵向桁架肋条 */}
      {done && (
        <>
          <mesh position={[0, 2.75, 0]}>
            <cylinderGeometry args={[1.2, 3.5, 5.2, 10, 3, true]} />
            <meshBasicMaterial color={color} wireframe transparent opacity={0.22} depthWrite={false} />
          </mesh>
          <mesh geometry={ribs} raycast={() => null}>
            {steelMat()}
          </mesh>
        </>
      )}
      {/* 塔身板缝 */}
      <SeamBand radius={2.2} y={2.3} height={3.6} count={10} width={0.07} depth={0.035} offset={Math.PI / 10} />
      {/* 塔身舷窗带 */}
      {done && (
        <mesh geometry={towerWindows} raycast={() => null}>
          <meshBasicMaterial color="#ffd9a0" transparent opacity={0.85} />
        </mesh>
      )}
      {/* 塔身发光环带 + 橙色警示环（贴坡面半径） */}
      {done &&
        [
          { y: 0.7, r: 3.32 },
          { y: 1.5, r: 2.62 },
          { y: 2.35, r: 2.08 },
          { y: 3.3, r: 1.56 },
          { y: 4.3, r: 1.22 },
        ].map((b, i) => (
          <group key={i} position={[0, b.y, 0]}>
            <GlowRing radius={b.r} tube={0.055} color={color} opacity={0.55} />
            <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, -0.1, 0]}>
              <torusGeometry args={[b.r * 0.93, 0.15, 8, 48]} />
              {warnMat(0.65)}
            </mesh>
          </group>
        ))}
      {/* 检修环廊（两道） + 铆钉环 */}
      {done && (
        <>
          <Catwalk radius={2.85} y={1.85} postCount={20} />
          <Catwalk radius={1.62} y={3.6} postCount={14} />
          <RivetBand radius={3.42} y={0.72} count={64} size={0.04} />
          <RivetBand radius={2.14} y={2.42} count={52} size={0.035} />
          <RivetBand radius={1.32} y={4.32} count={40} size={0.03} />
        </>
      )}
      {/* 顶部喷口总成：外喷口环 + 内喷口 + 导向叶片 */}
      <mesh position={[0, 5.35, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[1.02, 0.19, 12, 32]} />
        <meshStandardMaterial
          color={done ? color : '#5a6068'}
          emissive={new THREE.Color(done ? color : '#3a3f46')}
          emissiveIntensity={done ? 1.3 : 0.3}
          metalness={0.5}
          roughness={0.4}
          transparent={!done}
          opacity={done ? 1 : 0.5}
        />
      </mesh>
      {done && (
        <>
          <mesh position={[0, 5.28, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.7, 0.12, 8, 28]} />
            {warnMat(0.6)}
          </mesh>
          {/* 8 片导向叶片 */}
          {nozzles.map((n, i) => (
            <mesh key={`v${i}`} position={[n.pos[0] * 1.5, 5.42, n.pos[2] * 1.5]} rotation={[0, -Math.atan2(n.pos[2], n.pos[0]), 0.42]}>
              <boxGeometry args={[0.06, 0.38, 0.24]} />
              {steelMat()}
            </mesh>
          ))}
        </>
      )}
      <mesh position={[0, 5.25, 0]}>
        <cylinderGeometry args={[0.76, 0.55, 0.32, 16]} />
        <meshStandardMaterial
          color={done ? '#9fd8ff' : '#5a6068'}
          emissive={new THREE.Color(done ? '#9fd8ff' : '#3a3f46')}
          emissiveIntensity={done ? 1.6 : 0.3}
          metalness={0.4}
          roughness={0.35}
          transparent={!done}
          opacity={done ? 1 : 0.5}
        />
      </mesh>
      {/* 喷口群 */}
      {done &&
        nozzles.map((n, i) => (
          <mesh key={i} position={[n.pos[0], 5.4, n.pos[2]]}>
            <cylinderGeometry args={[0.08, 0.06, 0.16, 8]} />
            <meshBasicMaterial color="#e0f4ff" transparent opacity={0.85} />
          </mesh>
        ))}
      {/* 蓝白等离子光柱（细于塔身，电影比例）+ 上升火星 */}
      {done && (
        <>
          <PlumeColumn height={16} rBottom={0.82} rTop={0.48} origin={[0, 5.55, 0]} />
          <RisingSparks count={56} radius={0.62} height={11} color="#cfeeff" origin={[0, 5.6, 0]} />
          {/* 顶部航灯 */}
          <BlinkDot position={[1.15, 5.65, 0]} color="#ff3b30" size={0.055} speed={2.2} />
          <BlinkDot position={[-1.15, 5.65, 0]} color="#ff3b30" size={0.055} speed={2.2} />
        </>
      )}
    </group>
  )
}

/* ================================================================
 * 太空电梯（earth_elevator, L2 奇观）
 * 电影形象：赤道金字塔基站 + 六根缆绳直插同步轨道 + 顶端天枢环站。
 * 缆绳上有攀升舱往复巡航。
 * ================================================================ */
function ClimberPod({ color, phase }: { color: string; phase: number }) {
  const ref = useRef<THREE.Group>(null)
  useFrame((s) => {
    if (!ref.current) return
    const t = ((s.clock.elapsedTime * 0.055 + phase) % 1 + 1) % 1
    ref.current.position.y = 2.6 + t * 10.6
    const fade = Math.min(1, Math.sin(t * Math.PI) * 3)
    ref.current.visible = fade > 0.02
    ref.current.scale.setScalar(0.85 + fade * 0.25)
  })
  return (
    <group ref={ref}>
      <mesh>
        <boxGeometry args={[0.16, 0.34, 0.16]} />
        <meshStandardMaterial color="#243243" metalness={0.7} roughness={0.4} emissive={new THREE.Color(color)} emissiveIntensity={0.6} />
      </mesh>
      <mesh position={[0, 0, 0.09]}>
        <boxGeometry args={[0.1, 0.18, 0.02]} />
        <meshBasicMaterial color="#bfefff" />
      </mesh>
    </group>
  )
}

export function SpaceElevator({ facility, color }: ModelProps) {
  const { grow, done } = phaseInfo(facility)
  const baseTop = 1.8

  const cables = useMemo(
    () =>
      Array.from({ length: 6 }).map((_, i) => {
        const a = (i / 6) * Math.PI * 2 + Math.PI / 6
        const r = 0.95
        return { pos: [Math.cos(a) * r, 0, Math.sin(a) * r] as [number, number, number] }
      }),
    [],
  )

  /** 天枢环体外沿肋条（合并几何） */
  const hubRibs = useMemo(() => {
    const specs: BoxSpec[] = []
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2
      specs.push({ p: [Math.cos(a) * 1.52, 0, Math.sin(a) * 1.52], s: [0.07, 0.16, 0.22], r: [0, -a, 0] })
    }
    return mergedBoxes(specs)
  }, [])

  /** 金字塔棱线位置（4 棱） */
  const edges = useMemo(
    () =>
      [0, 1, 2, 3].map((i) => {
        const a = (i / 4) * Math.PI * 2 + Math.PI / 4
        return { a, x: Math.cos(a), z: Math.sin(a) }
      }),
    [],
  )

  return (
    <group scale={[1, grow, 1]}>
      {/* 三层递进基座平台 */}
      <mesh position={[0, 0.1, 0]} rotation={[0, Math.PI / 4, 0]}>
        <boxGeometry args={[4.3, 0.2, 4.3]} />
        {metalMat('steelDark')}
      </mesh>
      <mesh position={[0, 0.28, 0]} rotation={[0, Math.PI / 4, 0]}>
        <boxGeometry args={[3.7, 0.18, 3.7]} />
        {metalMat('steelDark')}
      </mesh>
      {/* 基座着陆坪十字标 + 四角警示灯柱 */}
      {done && (
        <>
          {[0, 1].map((i) => (
            <mesh key={i} position={[0, 0.385, 0]} rotation={[Math.PI / 2, 0, (i * Math.PI) / 2]}>
              <ringGeometry args={[1.15, 1.22, 4, 1, 0, Math.PI * 2]} />
              <meshBasicMaterial color={color} transparent opacity={0.35} side={THREE.DoubleSide} />
            </mesh>
          ))}
          {[-1.85, 1.85].map((sx, i) =>
            [-1.85, 1.85].map((sz, j) => (
              <group key={`${i}-${j}`} position={[sx, 0.3, sz]}>
                <mesh position={[0, 0.12, 0]}>
                  <boxGeometry args={[0.16, 0.24, 0.16]} />
                  {metalMat('steelDark')}
                </mesh>
                <mesh position={[0, 0.28, 0]}>
                  <boxGeometry args={[0.11, 0.12, 0.2]} />
                  {warnMat(0.7)}
                </mesh>
              </group>
            )),
          )}
        </>
      )}
      {/* 金字塔主塔（陡峭四棱锥） */}
      <mesh position={[0, 0.95, 0]}>
        <cylinderGeometry args={[0.95, 2.1, 1.5, 4]} />
        {armorMat(color, done, 0.45)}
      </mesh>
      {/* 塔面舷窗（每面 2 排） */}
      {done && (
        <group>
          {edges.map((e, i) => (
            <group key={i} rotation={[0, -e.a, 0]}>
              <mesh position={[e.x * 1.45, 0.85, e.z * 1.45]}>
                <boxGeometry args={[0.42, 0.09, 0.03]} />
                <meshBasicMaterial color="#ffd9a0" transparent opacity={0.8} />
              </mesh>
              <mesh position={[e.x * 1.32, 1.2, e.z * 1.32]}>
                <boxGeometry args={[0.32, 0.08, 0.03]} />
                <meshBasicMaterial color="#ffd9a0" transparent opacity={0.7} />
              </mesh>
            </group>
          ))}
        </group>
      )}
      {/* 四面发光条 + 板缝 */}
      <SeamBand radius={1.42} y={0.85} height={1.4} count={4} width={0.05} depth={0.03} offset={Math.PI / 4} />
      {done &&
        edges.map((e, i) => (
          <mesh key={i} position={[e.x * 1.38, 0.8, e.z * 1.38]}>
            <boxGeometry args={[0.11, 1.55, 0.09]} />
            <meshBasicMaterial color={color} transparent opacity={0.75} blending={THREE.AdditiveBlending} depthWrite={false} />
          </mesh>
        ))}
      {/* 四面橙色警示条（中段 + 底部） */}
      {done &&
        edges.map((e, i) => (
          <group key={`w${i}`}>
            <WarnBar position={[e.x * 1.48, 0.75, e.z * 1.48]} size={[0.11, 0.8, 0.11]} />
            <WarnBar position={[e.x * 1.48, 0.18, e.z * 1.48]} size={[0.11, 0.35, 0.11]} />
          </group>
        ))}
      {/* 顶部缆绳锚固台 */}
      <mesh position={[0, 1.72, 0]}>
        <cylinderGeometry args={[0.55, 0.78, 0.32, 6]} />
        {metalMat('steelDark')}
      </mesh>
      {done && <GlowRing radius={0.62} tube={0.04} color={color} y={1.88} opacity={0.7} />}
      {/* 6 根缆绳 + 中心主缆 + 能量光丝 */}
      {cables.map((c, i) => (
        <group key={i}>
          <mesh position={[c.pos[0], baseTop + 5.5, c.pos[2]]}>
            <cylinderGeometry args={[0.035, 0.035, 11, 5]} />
            <meshBasicMaterial color="#7a8ca0" transparent opacity={done ? 0.75 : 0.35} />
          </mesh>
          {done && (
            <mesh position={[c.pos[0], baseTop + 5.5, c.pos[2]]}>
              <cylinderGeometry args={[0.012, 0.012, 11, 4]} />
              <meshBasicMaterial color={color} transparent opacity={0.55} blending={THREE.AdditiveBlending} depthWrite={false} />
            </mesh>
          )}
        </group>
      ))}
      <mesh position={[0, baseTop + 5.5, 0]}>
        <cylinderGeometry args={[0.06, 0.06, 11, 5]} />
        <meshBasicMaterial color="#8fa0b4" transparent opacity={done ? 0.9 : 0.4} />
      </mesh>
      {/* 缆绳攀升舱（两台错相巡航） */}
      {done && (
        <>
          <ClimberPod color={color} phase={0} />
          <ClimberPod color={color} phase={0.5} />
        </>
      )}
      {/* 顶端天枢环站：双环 + 枢纽 + 对接节点 + 天线 */}
      {done && (
        <group position={[0, baseTop + 11, 0]}>
          <mesh position={[0, -0.75, 0]}>
            <coneGeometry args={[0.55, 0.9, 14]} />
            <meshStandardMaterial color="#3a4a55" metalness={0.7} roughness={0.4} emissive={new THREE.Color(color)} emissiveIntensity={0.3} />
          </mesh>
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[1.4, 0.13, 10, 42]} />
            <meshBasicMaterial color={color} transparent opacity={0.85} blending={THREE.AdditiveBlending} depthWrite={false} />
          </mesh>
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.9, 0.09, 8, 36]} />
            <meshBasicMaterial color="#ffd9a0" transparent opacity={0.7} blending={THREE.AdditiveBlending} depthWrite={false} />
          </mesh>
          {/* 天枢外环橙警示带 */}
          <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, 0.16]}>
            <torusGeometry args={[1.4, 0.06, 8, 42]} />
            {warnMat(0.5)}
          </mesh>
          {/* 环体装甲外沿肋条 */}
          <mesh geometry={hubRibs} raycast={() => null}>
            <meshStandardMaterial {...surface('steelMid')} />
          </mesh>
          {/* 枢纽核心 */}
          <mesh>
            <icosahedronGeometry args={[0.34, 1]} />
            <meshStandardMaterial color={color} emissive={new THREE.Color(color)} emissiveIntensity={1.4} wireframe />
          </mesh>
          {/* 6 个对接节点舱 */}
          {Array.from({ length: 6 }).map((_, i) => {
            const a = (i / 6) * Math.PI * 2
            return (
              <group key={i} position={[Math.cos(a) * 1.15, Math.sin(a) * 1.15, 0]}>
                <mesh>
                  <boxGeometry args={[0.24, 0.24, 0.34]} />
                  <meshStandardMaterial color="#3a4a55" emissive={new THREE.Color('#bfefff')} emissiveIntensity={0.5} metalness={0.7} roughness={0.4} />
                </mesh>
                <mesh position={[0, 0, 0.19]} rotation={[Math.PI / 2, 0, 0]}>
                  <torusGeometry args={[0.08, 0.022, 6, 12]} />
                  {warnMat(0.5)}
                </mesh>
              </group>
            )
          })}
          {/* 天线桅杆 */}
          <AntennaMast position={[0, 0.42, 0]} height={0.75} dishes={1} />
          <BlinkDot position={[0, -1.25, 0]} color="#ff6a1a" size={0.05} speed={1.6} />
        </group>
      )}
    </group>
  )
}

/* ================================================================
 * 赤道转向发动机（earth_steering, L1 巨构）
 * 电影形象：斜塔 + 大型侧向喷口，成链切向喷流驱动地球停转。
 * ================================================================ */
export function SteeringArray({ facility, color }: ModelProps) {
  const { grow, done } = phaseInfo(facility)

  /** 塔身板缝（塔身局部系：随收腰半径 1.05→0.52） */
  const towerSeams = useMemo(() => {
    const specs: BoxSpec[] = []
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2
      for (const ly of [-1.5, -0.5, 0.5, 1.5]) {
        const r = 1.05 + (0.52 - 1.05) * ((ly + 2.3) / 4.6)
        specs.push({ p: [Math.cos(a) * (r + 0.015), ly, Math.sin(a) * (r + 0.015)], s: [0.035, 0.85, 0.06], r: [0, -a, 0] })
      }
    }
    return mergedBoxes(specs)
  }, [])

  /** 塔身舷窗（塔身局部系） */
  const towerWindows = useMemo(() => {
    const specs: BoxSpec[] = []
    for (let face = 0; face < 6; face++) {
      const a = (face / 6) * Math.PI * 2
      const rows = [-1.3, -0.25, 0.8]
      for (const ly of rows) {
        const r = 1.05 + (0.52 - 1.05) * ((ly + 2.3) / 4.6)
        specs.push({ p: [Math.cos(a) * (r + 0.02), ly, Math.sin(a) * (r + 0.02)], s: [0.18, 0.09, 0.025], r: [0, -a, 0] })
      }
    }
    return mergedBoxes(specs)
  }, [])

  return (
    <group scale={[1, grow, 1]} rotation={[0, 0.35, 0]}>
      {/* 环形基座 + 中央圆盘 */}
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0.18, 0]}>
        <torusGeometry args={[1.35, 0.16, 10, 36]} />
        {metalMat('steelDark')}
      </mesh>
      {done && (
        <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0.24, 0]}>
          <torusGeometry args={[1.35, 0.08, 8, 36]} />
          {warnMat(0.6)}
        </mesh>
      )}
      <mesh position={[0, 0.2, 0]}>
        <cylinderGeometry args={[1.15, 1.4, 0.4, 10]} />
        {metalMat('steelDark')}
      </mesh>
      {/* 基座检修环 */}
      {done && <Catwalk radius={1.28} y={0.42} postCount={12} />}
      {/* 倾斜主塔（陶瓷装甲） */}
      <mesh position={[0.3, 2.4, 0]} rotation={[0, 0, 0.3]}>
        <cylinderGeometry args={[0.52, 1.05, 4.6, 8]} />
        {armorMat(color, done, 0.5)}
      </mesh>
      {/* 塔身蜂窝线框 */}
      {done && (
        <mesh position={[0.3, 2.4, 0]} rotation={[0, 0, 0.3]}>
          <cylinderGeometry args={[0.55, 1.08, 4.62, 8, 2, true]} />
          <meshBasicMaterial color={color} wireframe transparent opacity={0.18} depthWrite={false} />
        </mesh>
      )}
      {/* 塔身高密度装甲板蒙皮（随塔身倾斜，profile 与收腰一致） */}
      {done && (
        <group position={[0.3, 2.4, 0]} rotation={[0, 0, 0.3]}>
          <ArmorSkin
            profile={[
              [-2.3, 1.05],
              [2.3, 0.52],
            ]}
            y0={-2.15}
            y1={2.15}
            rows={10}
            cols={16}
            gap={0.12}
            protrude={0.06}
            seed={421}
            glowColor={color}
          />
        </group>
      )}
      {/* 塔身板缝 + 舷窗（塔身倾斜局部系，贴收腰半径） */}
      <group position={[0.3, 2.4, 0]} rotation={[0, 0, 0.3]}>
        <mesh geometry={towerSeams} raycast={() => null}>
          <meshStandardMaterial color="#161e26" roughness={0.85} metalness={0.35} />
        </mesh>
        {done && (
          <mesh geometry={towerWindows} raycast={() => null}>
            <meshBasicMaterial color="#ffd9a0" transparent opacity={0.82} />
          </mesh>
        )}
      </group>
      {/* 塔身发光环带 + 橙警示带（塔身局部系：贴收腰半径 1.05→0.52，消除浮空） */}
      {done && (
        <group position={[0.3, 2.4, 0]} rotation={[0, 0, 0.3]}>
          {[-1.85, -1.05, -0.25, 0.55, 1.35, 2.05].map((ly, i) => {
            const r = 1.05 + (0.52 - 1.05) * ((ly + 2.3) / 4.6)
            return (
              <group key={i} position={[0, ly, 0]}>
                <GlowRing radius={r + 0.045} tube={0.05} color={color} opacity={0.5} />
                <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, -0.07, 0]}>
                  <torusGeometry args={[r + 0.02, 0.1, 8, 28]} />
                  {warnMat(0.55)}
                </mesh>
              </group>
            )
          })}
          {/* 塔顶天线（局部系，随塔倾斜） */}
          <AntennaMast position={[0, 2.42, 0]} height={0.8} dishes={2} />
        </group>
      )}
      {/* 大型侧喷口（朝 -X 切向） */}
      <mesh position={[-0.88, 3.1, 0]} rotation={[0, 0, -Math.PI / 2]}>
        <cylinderGeometry args={[0.36, 0.5, 0.5, 12]} />
        <meshStandardMaterial
          color={done ? color : '#5a6068'}
          emissive={new THREE.Color(done ? color : '#3a3f46')}
          emissiveIntensity={done ? 1.2 : 0.3}
          metalness={0.5}
          roughness={0.4}
          transparent={!done}
          opacity={done ? 1 : 0.5}
        />
      </mesh>
      {done && (
        <mesh position={[-0.88, 3.1, 0]} rotation={[0, 0, -Math.PI / 2]}>
          <torusGeometry args={[0.52, 0.08, 8, 24]} />
          {warnMat(0.55)}
        </mesh>
      )}
      {/* 塔肩副喷口 */}
      <mesh position={[-0.1, 4.0, 0]} rotation={[0, 0, -Math.PI / 2 - 0.3]}>
        <cylinderGeometry args={[0.2, 0.28, 0.4, 10]} />
        <meshStandardMaterial
          color={done ? color : '#5a6068'}
          emissive={new THREE.Color(done ? color : '#3a3f46')}
          emissiveIntensity={done ? 1.0 : 0.3}
          metalness={0.5}
          roughness={0.4}
          transparent={!done}
          opacity={done ? 1 : 0.5}
        />
      </mesh>
      {/* 冷却管路（塔侧） */}
      {done && (
        <PipeRun
          points={[
            [0.75, 0.5, 0.55],
            [0.95, 1.8, 0.55],
            [0.55, 3.4, 0.5],
            [-0.4, 3.55, 0.42],
          ]}
          radius={0.055}
          color="#3a4a58"
          emissive={color}
        />
      )}
      {/* 切向喷流（水平向 -X 喷出，电影转向机形态）+ 底部光晕 */}
      {done && (
        <>
          <group position={[-1.15, 3.1, 0]} rotation={[0, 0, Math.PI / 2]}>
            <PlumeColumn height={4.6} rBottom={0.68} rTop={0.3} origin={[0, 0, 0]} coreColor="#e8f6ff" midColor="#80c8ff" haloColor="#4aa8e8" />
            <RisingSparks count={36} radius={0.42} height={4.0} color="#cfeeff" speed={2.2} origin={[0, 0.1, 0]} />
          </group>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.06, 0]}>
            <ringGeometry args={[1.1, 2.0, 28]} />
            <meshBasicMaterial color={color} transparent opacity={0.2} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} />
          </mesh>
        </>
      )}
    </group>
  )
}

/* ================================================================
 * 赤道轨道环（earth_orbitalring, L2 奇观）
 * 电影形象：环绕地球的发光双轨 + 节点船坞/温室挂舱 + 巡航舱。
 * ================================================================ */
function RingPod({ color, phase }: { color: string; phase: number }) {
  const ref = useRef<THREE.Group>(null)
  useFrame((s) => {
    if (!ref.current) return
    const t = ((s.clock.elapsedTime * 0.04 + phase) % 1 + 1) % 1
    const a = t * Math.PI * 2
    ref.current.position.set(Math.cos(a) * 2.6, 0, Math.sin(a) * 2.6)
    ref.current.rotation.y = -a
  })
  return (
    <group ref={ref}>
      <mesh>
        <boxGeometry args={[0.3, 0.14, 0.18]} />
        <meshStandardMaterial color="#243243" metalness={0.7} roughness={0.4} emissive={new THREE.Color(color)} emissiveIntensity={0.5} />
      </mesh>
      <mesh position={[0, 0, 0.1]}>
        <boxGeometry args={[0.16, 0.07, 0.02]} />
        <meshBasicMaterial color="#bfefff" />
      </mesh>
    </group>
  )
}

export function OrbitalRing({ facility, color }: ModelProps) {
  const { grow, done } = phaseInfo(facility)
  const nodes = useMemo(
    () =>
      Array.from({ length: 8 }).map((_, i) => {
        const a = (i / 8) * Math.PI * 2
        return { pos: [Math.cos(a) * 2.6, 0, Math.sin(a) * 2.6] as [number, number, number], rot: a }
      }),
    [],
  )

  /** 轨道枕木（双轨之间的横撑，合并几何） */
  const ties = useMemo(() => {
    const specs: BoxSpec[] = []
    for (let i = 0; i < 56; i++) {
      const a = (i / 56) * Math.PI * 2
      specs.push({ p: [Math.cos(a) * 2.6, 0, Math.sin(a) * 2.6], s: [0.05, 0.05, 0.42], r: [0, -a, 0] })
    }
    return mergedBoxes(specs)
  }, [])

  return (
    <group scale={[1, grow, 1]}>
      {/* 支撑弧腿（桁架） */}
      {[-0.95, 0.95].map((s, i) => (
        <group key={i} position={[s * 2.2, 1.4, 0]} rotation={[0, 0, s * 0.7]}>
          <TrussBeam length={2.4} height={0.16} width={0.12} segments={4} color={done ? '#35455a' : '#4a5058'} />
        </group>
      ))}
      {/* 双轨发光环（完整整环） */}
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[2.6, 0.09, 10, 80]} />
        <meshBasicMaterial color={color} transparent opacity={done ? 0.9 : 0.3} blending={THREE.AdditiveBlending} depthWrite={false} />
      </mesh>
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[2.42, 0.055, 8, 72]} />
        <meshBasicMaterial color="#ffd9a0" transparent opacity={done ? 0.65 : 0.22} blending={THREE.AdditiveBlending} depthWrite={false} />
      </mesh>
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[2.78, 0.055, 8, 72]} />
        <meshBasicMaterial color="#ffd9a0" transparent opacity={done ? 0.65 : 0.22} blending={THREE.AdditiveBlending} depthWrite={false} />
      </mesh>
      {/* 轨枕 */}
      <mesh geometry={ties} raycast={() => null}>
        <meshStandardMaterial {...(done ? surface('steelMid') : { color: '#5a6068', roughness: 0.5, metalness: 0.7 })} transparent={!done} opacity={done ? 1 : 0.5} />
      </mesh>
      {/* 节点船坞 / 温室挂舱（交替） */}
      {done &&
        nodes.map((n, i) => (
          <group key={i} position={n.pos} rotation={[0, -n.rot, 0]}>
            {i % 2 === 0 ? (
              <>
                {/* 船坞节点 */}
                <mesh>
                  <boxGeometry args={[0.38, 0.24, 0.46]} />
                  <meshStandardMaterial color="#3a4a55" emissive={new THREE.Color('#bfefff')} emissiveIntensity={0.55} metalness={0.7} roughness={0.4} />
                </mesh>
                <WarnBar position={[0, 0.14, 0]} size={[0.38, 0.035, 0.1]} />
                <mesh position={[0, 0, 0.26]} rotation={[Math.PI / 2, 0, 0]}>
                  <torusGeometry args={[0.09, 0.028, 6, 12]} />
                  {warnMat(0.5)}
                </mesh>
              </>
            ) : (
              <>
                {/* 温室挂舱 */}
                <mesh>
                  <boxGeometry args={[0.32, 0.18, 0.4]} />
                  {metalMat('steelDark')}
                </mesh>
                <mesh position={[0, 0.14, 0]}>
                  <sphereGeometry args={[0.16, 10, 8, 0, Math.PI * 2, 0, Math.PI / 2]} />
                  <meshStandardMaterial color="#3a5a6a" emissive={new THREE.Color('#bfefff')} emissiveIntensity={0.55} transparent opacity={0.7} side={THREE.DoubleSide} />
                </mesh>
              </>
            )}
          </group>
        ))}
      {/* 巡航舱 */}
      {done && (
        <>
          <RingPod color={color} phase={0} />
          <RingPod color={color} phase={0.5} />
          <BlinkDot position={[2.6, 0.2, 0]} color="#ff3b30" size={0.05} speed={1.8} />
          <BlinkDot position={[-2.6, 0.2, 0]} color="#ff3b30" size={0.05} speed={1.8} />
        </>
      )}
    </group>
  )
}

/* ================================================================
 * 地下城集结区（earth_underground, L0 设施）
 * 电影形象：六角形地表入口 + 下陷锥形通道 + 周界灯带与闸门。
 * ================================================================ */
export function UndercityGate({ facility, color }: ModelProps) {
  const { grow, done } = phaseInfo(facility)
  const edgeLights = useMemo(() => {
    const specs: BoxSpec[] = []
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + Math.PI / 6
      specs.push({ p: [Math.cos(a) * 1.28, 0.36, Math.sin(a) * 1.28], s: [0.09, 0.09, 0.09] })
    }
    return mergedBoxes(specs)
  }, [])
  return (
    <group scale={[1, grow, 1]}>
      <mesh position={[0, 0.16, 0]}>
        <cylinderGeometry args={[1.25, 1.45, 0.32, 8]} />
        {armorMat(color, done, 0.4)}
      </mesh>
      {/* 六角面板拼缝 */}
      <SeamBand radius={1.3} y={0.16} height={0.28} count={6} width={0.05} depth={0.03} offset={Math.PI / 6} />
      <mesh position={[0, -0.5, 0]} rotation={[Math.PI, 0, 0]}>
        <coneGeometry args={[0.9, 1.3, 8]} />
        <meshStandardMaterial color="#0a0f16" metalness={0.3} roughness={0.8} />
      </mesh>
      <mesh position={[0, 0.1, 0]}>
        <cylinderGeometry args={[0.82, 0.9, 0.7, 8]} />
        <meshBasicMaterial color="#04070c" />
      </mesh>
      {/* 入口闸门桥（两片装甲门向两侧停开） */}
      {done && (
        <>
          {[-1, 1].map((s) => (
            <mesh key={s} position={[s * 0.98, 0.34, 0]}>
              <boxGeometry args={[0.42, 0.1, 0.86]} />
              <meshStandardMaterial color="#39454f" metalness={0.7} roughness={0.5} emissive={new THREE.Color(color)} emissiveIntensity={0.25} />
            </mesh>
          ))}
          {/* 周界警示环 */}
          <GlowRing radius={1.18} tube={0.045} color={color} y={0.36} opacity={0.6} />
          {/* 入口上方横梁 + 信号灯 */}
          <mesh position={[0, 0.62, -0.98]}>
            <boxGeometry args={[1.5, 0.1, 0.12]} />
            {metalMat('steelDark')}
          </mesh>
          <BlinkDot position={[0, 0.72, -0.98]} color="#ff6a1a" size={0.05} speed={1.6} />
        </>
      )}
      {done && (
        <mesh geometry={edgeLights} raycast={() => null}>
          <meshBasicMaterial color={color} transparent opacity={0.9} blending={THREE.AdditiveBlending} depthWrite={false} />
        </mesh>
      )}
    </group>
  )
}

/* ================================================================
 * 合金冶炼带（earth_smelter, L0 设施）
 * 电影形象：重工业厂房带 —— 长条厂房 + 烟囱群 + 熔炉火光 + 管道。
 * ================================================================ */
export function AlloyWorks({ facility, color }: ModelProps) {
  const { grow, done } = phaseInfo(facility)
  /** 白装甲上的深色加固板 + 侧面立管道（合并） */
  const sideArmor = useMemo(() => {
    const specs: BoxSpec[] = []
    for (let i = 0; i < 3; i++) {
      specs.push({ p: [-0.9 + i * 0.9, 0.45, 0.67], s: [0.72, 0.5, 0.06] })
      specs.push({ p: [-0.9 + i * 0.9, 0.45, -0.67], s: [0.72, 0.5, 0.06] })
    }
    specs.push({ p: [1.42, 0.7, 0.35], s: [0.12, 1.2, 0.12] })
    specs.push({ p: [1.42, 0.7, -0.35], s: [0.12, 1.2, 0.12] })
    return mergedBoxes(specs)
  }, [])
  return (
    <group scale={[1, grow, 1]}>
      <mesh position={[0, 0.62, 0]}>
        <boxGeometry args={[2.8, 1.24, 1.3]} />
        {armorMat(color, done, 0.35)}
      </mesh>
      {/* 深色加固板 + 立管道 */}
      <mesh geometry={sideArmor} raycast={() => null}>
        <meshStandardMaterial {...surface('steelDark')} />
      </mesh>
      {/* 厂房板缝 + 舷窗排 */}
      <SeamBand radius={1.42} y={0.62} height={1.1} count={1} width={0.02} depth={0.02} />
      {done && <WindowRow count={6} spacing={0.42} y={0.92} z={0.67} w={0.24} h={0.12} />}
      {done && <WindowRow count={6} spacing={0.42} y={0.92} z={-0.67} w={0.24} h={0.12} opacity={0.55} />}
      {/* 屋顶设备 + 警示条 */}
      {done && (
        <>
          <WarnBar position={[0, 1.27, 0.58]} size={[2.8, 0.05, 0.12]} />
          <WarnBar position={[0, 1.27, -0.58]} size={[2.8, 0.05, 0.12]} />
          <RadiatorBank position={[-0.9, 1.42, 0]} count={4} w={0.6} h={0.22} gap={0.14} />
        </>
      )}
      {/* 烟囱群 */}
      {[-0.9, 0, 0.9].map((x, i) => (
        <mesh key={i} position={[x, 1.28, 0]}>
          <cylinderGeometry args={[0.11, 0.16, 0.5, 10]} />
          {metalMat('steelDark')}
        </mesh>
      ))}
      {/* 主烟囱 + 环箍 */}
      <mesh position={[1.2, 1.7, 0]}>
        <cylinderGeometry args={[0.14, 0.22, 1.4, 10]} />
        {metalMat('steelDark')}
      </mesh>
      {done && (
        <>
          <mesh position={[1.2, 2.1, 0]}>
            <cylinderGeometry args={[0.17, 0.17, 0.06, 10]} />
            {warnMat(0.55)}
          </mesh>
          <BlinkDot position={[1.2, 2.44, 0]} color="#ff3b30" size={0.045} speed={2.2} />
          {/* 熔炉口火光 */}
          <mesh position={[0.45, 0.8, 0.66]}>
            <sphereGeometry args={[0.13, 10, 10]} />
            <meshBasicMaterial color="#ff7a45" transparent opacity={0.95} />
          </mesh>
          <mesh position={[0.45, 1.05, 0.66]}>
            <coneGeometry args={[0.1, 0.3, 10]} />
            <meshBasicMaterial color="#ff9a4d" transparent opacity={0.6} blending={THREE.AdditiveBlending} depthWrite={false} />
          </mesh>
          {/* 热气上升 */}
          <RisingSparks count={18} radius={0.12} height={1.2} color="#ffb066" speed={1.1} origin={[1.2, 2.4, 0]} />
          {/* 侧面管道 */}
          <PipeRun
            points={[
              [1.2, 0.55, 0.35],
              [0.6, 0.55, 0.55],
              [-0.6, 0.55, 0.55],
              [-1.3, 0.45, 0.35],
            ]}
            radius={0.05}
            color="#3a4a58"
          />
        </>
      )}
    </group>
  )
}

/* ================================================================
 * 组件工厂（earth_factory, L1 巨构）
 * 电影形象：精密组件产线 —— 厂房主体 + 圆顶洁净舱 + 传送门廊。
 * ================================================================ */
export function ComponentPlant({ facility, color }: ModelProps) {
  const { grow, done } = phaseInfo(facility)
  /** 白装甲上的深色加固板 + 侧面立管道（合并） */
  const sideArmor = useMemo(() => {
    const specs: BoxSpec[] = []
    specs.push({ p: [-0.6, 0.4, 0.82], s: [0.9, 0.45, 0.06] })
    specs.push({ p: [0.6, 0.4, 0.82], s: [0.9, 0.45, 0.06] })
    specs.push({ p: [-0.6, 0.4, -0.82], s: [0.9, 0.45, 0.06] })
    specs.push({ p: [0.6, 0.4, -0.82], s: [0.9, 0.45, 0.06] })
    specs.push({ p: [-1.18, 0.65, 0.5], s: [0.1, 1.0, 0.1] })
    specs.push({ p: [-1.18, 0.65, -0.5], s: [0.1, 1.0, 0.1] })
    return mergedBoxes(specs)
  }, [])
  return (
    <group scale={[1, grow, 1]}>
      <mesh position={[0, 0.6, 0]}>
        <boxGeometry args={[2.3, 1.2, 1.6]} />
        {armorMat(color, done, 0.35)}
      </mesh>
      {/* 深色加固板 + 立管道 */}
      <mesh geometry={sideArmor} raycast={() => null}>
        <meshStandardMaterial {...surface('steelDark')} />
      </mesh>
      {/* 板缝 + 舷窗 */}
      {done && <WindowRow count={5} spacing={0.4} y={0.78} z={0.82} w={0.22} h={0.14} color="#bfefff" />}
      {done && <WarnBar position={[0, 1.22, 0.72]} size={[2.3, 0.05, 0.1]} />}
      {done && (
        <>
          <mesh position={[0.62, 1.25, 0]}>
            <sphereGeometry args={[0.52, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2]} />
            <meshStandardMaterial color="#3a5a6a" emissive={new THREE.Color('#bfefff')} emissiveIntensity={0.6} transparent opacity={0.6} side={THREE.DoubleSide} />
          </mesh>
          <mesh position={[0.62, 1.15, 0]}>
            <sphereGeometry args={[0.3, 12, 10, 0, Math.PI * 2, 0, Math.PI / 2]} />
            <meshBasicMaterial color="#bfefff" transparent opacity={0.7} blending={THREE.AdditiveBlending} depthWrite={false} />
          </mesh>
          {/* 洁净舱骨架 */}
          <mesh position={[0.62, 1.25, 0]}>
            <sphereGeometry args={[0.55, 8, 6, 0, Math.PI * 2, 0, Math.PI / 2]} />
            <meshBasicMaterial color={color} wireframe transparent opacity={0.3} />
          </mesh>
          {/* 屋顶空调/排气 */}
          <RadiatorBank position={[-0.7, 1.35, -0.4]} count={3} w={0.5} h={0.2} gap={0.15} />
        </>
      )}
      {/* 传送门廊 */}
      <mesh position={[0, 0.12, 0]}>
        <boxGeometry args={[2.7, 0.2, 0.7]} />
        {metalMat('steelDark')}
      </mesh>
      {done && (
        <>
          {[-0.9, 0, 0.9].map((x, i) => (
            <mesh key={i} position={[x, 0.16, 0]}>
              <boxGeometry args={[0.4, 0.04, 0.06]} />
              <meshBasicMaterial color={color} transparent opacity={0.8} blending={THREE.AdditiveBlending} depthWrite={false} />
            </mesh>
          ))}
          {/* 传送带货物块（3 个，合并） */}
          <mesh
            geometry={mergedBoxes([
              { p: [-1.05, 0.3, 0], s: [0.22, 0.16, 0.22] },
              { p: [-0.55, 0.3, 0], s: [0.22, 0.16, 0.22] },
              { p: [-0.05, 0.3, 0], s: [0.22, 0.16, 0.22] },
            ])}
            raycast={() => null}
          >
            <meshStandardMaterial color="#243243" metalness={0.65} roughness={0.5} emissive={new THREE.Color('#c79bff')} emissiveIntensity={0.35} />
          </mesh>
          {/* 侧管道 */}
          <PipeRun
            points={[
              [-1.15, 1.0, -0.6],
              [-1.15, 1.0, 0.4],
              [0.2, 1.0, 0.75],
            ]}
            radius={0.045}
            color="#3a4a58"
          />
        </>
      )}
    </group>
  )
}

/* ================================================================
 * 散热塔阵列（earth_cooling, L1 巨构）
 * 电影形象：双曲线冷却塔群（LatheGeometry 曲面轮廓）+ 爬梯 + 蒸汽。
 * ================================================================ */
export function CoolingTowers({ facility, color }: ModelProps) {
  const { grow, done } = phaseInfo(facility)
  const towerGeo = useMemo(() => {
    const pts = [
      new THREE.Vector2(0.72, 0),
      new THREE.Vector2(0.85, 0.35),
      new THREE.Vector2(0.82, 0.75),
      new THREE.Vector2(0.68, 1.2),
      new THREE.Vector2(0.56, 1.5),
    ]
    return new THREE.LatheGeometry(pts, 18)
  }, [])

  /** 塔身纵向肋条（合并） */
  const towerRibs = useMemo(() => {
    const specs: BoxSpec[] = []
    for (let t = 0; t < 3; t++) {
      const x = -0.75 + t * 0.75
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2
        specs.push({ p: [x + Math.cos(a) * 0.8, 0.75, Math.sin(a) * 0.8], s: [0.035, 1.35, 0.05], r: [0, -a, 0] })
      }
    }
    return mergedBoxes(specs)
  }, [])

  /** 塔底泵组/设备箱（合并） */
  const pumps = useMemo(() => {
    const specs: BoxSpec[] = []
    for (let t = 0; t < 3; t++) {
      const x = -0.75 + t * 0.75
      specs.push({ p: [x, 0.32, 0.72], s: [0.26, 0.34, 0.26] })
      specs.push({ p: [x, 0.28, -0.72], s: [0.2, 0.26, 0.2] })
    }
    specs.push({ p: [-1.25, 0.26, 0], s: [0.3, 0.3, 0.5] })
    specs.push({ p: [1.25, 0.26, 0], s: [0.3, 0.3, 0.5] })
    return mergedBoxes(specs)
  }, [])

  return (
    <group scale={[1, grow, 1]}>
      {/* 共用设备基座 */}
      <mesh position={[0, 0.1, 0]}>
        <boxGeometry args={[2.7, 0.2, 1.7]} />
        {metalMat('steelDark')}
      </mesh>
      {done && (
        <mesh geometry={pumps} raycast={() => null}>
          <meshStandardMaterial {...surface('steelMid')} />
        </mesh>
      )}
      {[-0.75, 0, 0.75].map((x, i) => (
        <group key={i} position={[x, 0, 0]}>
          <mesh position={[0, 0.75, 0]}>
            <primitive object={towerGeo} />
            {armorMat(color, done, 0.3)}
          </mesh>
          {/* 塔底橙警示环 */}
          {done && (
            <mesh position={[0, 0.16, 0]} rotation={[Math.PI / 2, 0, 0]}>
              <torusGeometry args={[0.82, 0.05, 8, 24]} />
              {warnMat(0.45)}
            </mesh>
          )}
          {/* 塔顶发光环 */}
          {done && <GlowRing radius={0.56} tube={0.04} color={color} y={1.55} opacity={0.8} />}
          {/* 塔口蒸汽（半透锥） */}
          {done && (
            <mesh position={[0, 1.85, 0]}>
              <cylinderGeometry args={[0.34, 0.58, 0.75, 12, 1, true]} />
              <meshBasicMaterial color="#cfe4f2" transparent opacity={0.14} depthWrite={false} side={THREE.DoubleSide} />
            </mesh>
          )}
          {/* 爬梯（窄条） */}
          {done && (
            <mesh position={[0.83, 0.75, 0]}>
              <boxGeometry args={[0.05, 1.35, 0.12]} />
              {steelMat()}
            </mesh>
          )}
        </group>
      ))}
      {/* 塔身肋条 */}
      <mesh geometry={towerRibs} raycast={() => null}>
        <meshStandardMaterial {...(done ? surface('metal') : { color: '#5a6068', roughness: 0.55, metalness: 0.68 })} transparent={!done} opacity={done ? 1 : 0.5} />
      </mesh>
      {/* 塔间管道走廊 */}
      {done && (
        <>
          <PipeRun
            points={[
              [-0.75, 0.35, 0.6],
              [0, 0.35, 0.72],
              [0.75, 0.35, 0.6],
            ]}
            radius={0.06}
            color="#3a4a58"
          />
          <BlinkDot position={[0, 0.5, 0.85]} color="#ff6a1a" size={0.045} speed={1.5} />
        </>
      )}
    </group>
  )
}

/* ================================================================
 * 永昼穹顶城市（luna_dome, L2 奇观）
 * 电影形象：六边形玻璃穹顶 + 内部城市灯海 + 分瓣框架 + 极光环。
 * ================================================================ */
export function DomeCity({ facility, color }: ModelProps) {
  const { grow, done } = phaseInfo(facility)
  return (
    <group scale={[1, grow, 1]}>
      {/* 底座环 + 警示环 */}
      <mesh position={[0, 0.1, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[2.1, 0.12, 8, 8]} />
        {metalMat('steelDark')}
      </mesh>
      {done && (
        <mesh position={[0, 0.12, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[2.1, 0.07, 8, 28]} />
          {warnMat(0.55)}
        </mesh>
      )}
      {/* 底座侧板缝 */}
      <SeamBand radius={2.12} y={0.1} height={0.2} count={12} width={0.04} depth={0.02} />
      {/* 穹顶（六面体球冠，faceted 玻璃） */}
      <mesh position={[0, 1.25, 0]}>
        <sphereGeometry args={[2.1, 6, 4, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshStandardMaterial
          color={done ? '#3a5a6a' : '#5a6068'}
          emissive={new THREE.Color(done ? '#ffd9a0' : '#3a3f46')}
          emissiveIntensity={done ? 0.7 : 0.3}
          roughness={0.2}
          metalness={0.1}
          transparent
          opacity={done ? 0.55 : 0.4}
          side={THREE.DoubleSide}
        />
      </mesh>
      {/* 穹顶网格线 + 分瓣橙框 */}
      {done && (
        <>
          <mesh position={[0, 1.25, 0]}>
            <sphereGeometry args={[2.1, 6, 4, 0, Math.PI * 2, 0, Math.PI / 2]} />
            <meshBasicMaterial color={color} wireframe transparent opacity={0.35} />
          </mesh>
          <mesh position={[0, 1.25, 0]}>
            <sphereGeometry args={[2.16, 6, 4, 0, Math.PI * 2, 0, Math.PI / 2]} />
            <meshBasicMaterial color="#ff6a1a" wireframe transparent opacity={0.45} />
          </mesh>
        </>
      )}
      {/* 内部：城市灯海 + 核心暖光 + 中央塔 */}
      {done && (
        <>
          <mesh position={[0, 0.8, 0]}>
            <icosahedronGeometry args={[0.85, 1]} />
            <meshBasicMaterial color="#ffd9a0" transparent opacity={0.5} blending={THREE.AdditiveBlending} depthWrite={false} />
          </mesh>
          <CityLights count={90} radius={1.75} yMin={0.14} yMax={0.85} color="#ffd9a0" size={0.08} />
          <CityLights count={50} radius={1.45} yMin={0.14} yMax={0.55} color="#9fe8ff" size={0.055} />
          {/* 中央塔 */}
          <mesh position={[0, 0.95, 0]}>
            <cylinderGeometry args={[0.14, 0.22, 1.7, 8]} />
            <meshStandardMaterial color="#b8bec6" metalness={0.7} roughness={0.45} emissive={new THREE.Color(color)} emissiveIntensity={0.5} />
          </mesh>
          <GlowRing radius={0.2} tube={0.03} color={color} y={1.85} opacity={0.85} />
          {/* 环形步道（内圈） */}
          <Catwalk radius={1.2} y={0.42} postCount={10} railHeight={0.08} />
        </>
      )}
      {/* 顶部极光环 */}
      {done && (
        <>
          <GlowRing radius={0.42} tube={0.04} color={color} y={2.4} opacity={0.8} />
          <mesh position={[0, 2.4, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.42, 0.08, 8, 28]} />
            {warnMat(0.4)}
          </mesh>
          <BlinkDot position={[0, 2.62, 0]} color="#ff6a1a" size={0.05} speed={1.4} />
        </>
      )}
    </group>
  )
}

/* ================================================================
 * 电磁质量加速器（luna_massdriver, L1 巨构）
 * 电影形象：2km 蓝色电磁轨道 + 两侧导轨 + 支架 + 货舱弹射动画。
 * ================================================================ */
function CargoCar({ color }: { color: string }) {
  const ref = useRef<THREE.Mesh>(null)
  useFrame((state) => {
    if (!ref.current) return
    const t = (state.clock.elapsedTime % 4) / 4
    ref.current.position.x = -2.6 + t * 5.2
    const fade = t > 0.85 ? 1 - (t - 0.85) / 0.15 : 1
    ;(ref.current.material as THREE.MeshBasicMaterial).opacity = 0.9 * fade
  })
  return (
    <mesh ref={ref} position={[0, 0.62, 0]}>
      <boxGeometry args={[0.35, 0.28, 0.5]} />
      <meshBasicMaterial color={color} transparent opacity={0.9} blending={THREE.AdditiveBlending} depthWrite={false} />
    </mesh>
  )
}

/** 导轨扫描光带：沿轨道往复移动的青色光点 */
function ScanLight({ color }: { color: string }) {
  const ref = useRef<THREE.Mesh>(null)
  useFrame((state) => {
    if (!ref.current) return
    const t = (state.clock.elapsedTime * 0.5) % 1
    ref.current.position.x = -2.7 + t * 5.4
    ;(ref.current.material as THREE.MeshBasicMaterial).opacity = 0.35 + 0.45 * Math.sin(t * Math.PI)
  })
  return (
    <mesh ref={ref} position={[0, 0.52, 0]}>
      <boxGeometry args={[0.6, 0.04, 0.42]} />
      <meshBasicMaterial color={color} transparent opacity={0.7} blending={THREE.AdditiveBlending} depthWrite={false} />
    </mesh>
  )
}

export function MassDriver({ facility, color }: ModelProps) {
  const { grow, done } = phaseInfo(facility)

  /** 轨道腹板板缝（合并） */
  const railSeams = useMemo(() => {
    const specs: BoxSpec[] = []
    for (let i = 0; i < 12; i++) {
      const x = -2.75 + i * 0.5
      specs.push({ p: [x, 0.32, 0.44], s: [0.05, 0.26, 0.02] })
      specs.push({ p: [x, 0.32, -0.44], s: [0.05, 0.26, 0.02] })
    }
    return mergedBoxes(specs)
  }, [])

  return (
    <group scale={[1, grow, 1]}>
      {/* 轨道主体（深色金属轨身，电影暗轨质感，避免浅甲板过曝） */}
      <mesh position={[0, 0.32, 0]}>
        <boxGeometry args={[6, 0.3, 0.85]} />
        <meshStandardMaterial
          color={done ? '#2e3944' : '#5a6068'}
          emissive={new THREE.Color(done ? color : '#3a3f46')}
          emissiveIntensity={done ? 0.12 : 0.2}
          roughness={0.52}
          metalness={0.78}
          transparent={!done}
          opacity={done ? 1 : 0.5}
        />
      </mesh>
      {/* 轨面装甲分块（顶面浅灰板 + 深缝，压住大面积过曝） */}
      {done &&
        [-2.45, -1.75, -1.05, -0.35, 0.35, 1.05, 1.75, 2.45].map((x, i) => (
          <mesh key={i} position={[x, 0.475, 0]}>
            <boxGeometry args={[0.62, 0.015, 0.72]} />
            <meshStandardMaterial {...surface('steelMid')} />
          </mesh>
        ))}
      <mesh geometry={railSeams} raycast={() => null}>
        <meshStandardMaterial color="#161e26" roughness={0.85} metalness={0.35} />
      </mesh>
      {/* 轨道端头橙警示块 */}
      {done &&
        [-3.0, 3.0].map((x, i) => (
          <group key={i}>
            <mesh position={[x, 0.42, 0]}>
              <boxGeometry args={[0.18, 0.16, 0.9]} />
              {warnMat(0.65)}
            </mesh>
            {/* 端头磁轭塔 */}
            <mesh position={[x * 1.02, 0.72, 0]}>
              <boxGeometry args={[0.28, 0.5, 0.5]} />
              {metalMat('steelDark')}
            </mesh>
          </group>
        ))}
      {/* 两侧蓝色电磁导轨 */}
      {done &&
        [-0.32, 0.32].map((z) => (
          <mesh key={z} position={[0, 0.5, z]}>
            <boxGeometry args={[6, 0.07, 0.07]} />
            <meshBasicMaterial color={color} transparent opacity={0.85} blending={THREE.AdditiveBlending} depthWrite={false} />
          </mesh>
        ))}
      {/* 大口径电磁线圈门排（货舱从环心穿过） */}
      {done && <CoilGate count={10} span={5.4} radius={0.44} tube={0.035} color={color} y={0.47} opacity={0.75} />}
      {/* 支架 + 警示顶条 */}
      {[-2.2, 0, 2.2].map((x) => (
        <group key={x} position={[x, -0.18, 0]}>
          <mesh>
            <boxGeometry args={[0.24, 0.62, 0.62]} />
            {metalMat('steelDark')}
          </mesh>
          {done && (
            <mesh position={[0, 0.36, 0]}>
              <boxGeometry args={[0.1, 0.06, 0.66]} />
              {warnMat(0.45)}
            </mesh>
          )}
        </group>
      ))}
      {/* 控制舱（轨道侧） */}
      {done && (
        <group position={[1.5, 0, -0.95]}>
          <mesh position={[0, 0.35, 0]}>
            <boxGeometry args={[0.75, 0.7, 0.55]} />
            <meshStandardMaterial {...surface('steelDark')} />
          </mesh>
          <WindowRow count={3} spacing={0.22} y={0.48} z={0.29} w={0.14} h={0.1} />
          <WarnBar position={[0, 0.72, 0]} size={[0.75, 0.045, 0.12]} />
          <AntennaMast position={[0, 0.72, 0]} height={0.55} dishes={1} />
        </group>
      )}
      {/* 货舱弹射 + 扫描光带 */}
      {done && (
        <>
          <CargoCar color={color} />
          <ScanLight color={color} />
          <BlinkDot position={[-3.05, 1.05, 0]} color="#ff3b30" size={0.05} speed={2.4} />
          <BlinkDot position={[3.05, 1.05, 0]} color="#ff3b30" size={0.05} speed={2.4} />
        </>
      )}
    </group>
  )
}

/* ================================================================
 * 环月超导环线（luna_superconductor, L2 奇观）
 * 电影形象：环球超导干线 —— 弧形发光双轨 + 超导节点舱 + 磁舱巡航。
 * ================================================================ */
function LoopPod({ color, phase, arc }: { color: string; phase: number; arc: number }) {
  const ref = useRef<THREE.Group>(null)
  useFrame((s) => {
    if (!ref.current) return
    const t = ((s.clock.elapsedTime * 0.06 + phase) % 1 + 1) % 1
    const a = t * arc
    ref.current.position.set(Math.cos(a) * 2.9, 1.28, Math.sin(a) * 2.9)
    ref.current.rotation.y = -a
    // 缺口处淡入淡出（巡航舱在环线缺口“消失”，从起点重新出现）
    const fade = t > 0.9 ? Math.max(0, 1 - (t - 0.9) / 0.08) : t < 0.04 ? Math.max(0, t / 0.04) : 1
    ref.current.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.Material | undefined
      if (m) {
        m.transparent = true
        m.opacity = fade
      }
    })
  })
  return (
    <group ref={ref}>
      <mesh>
        <boxGeometry args={[0.34, 0.12, 0.16]} />
        <meshStandardMaterial color="#243243" metalness={0.7} roughness={0.4} emissive={new THREE.Color(color)} emissiveIntensity={0.65} />
      </mesh>
      <mesh position={[0, 0, 0.1]}>
        <boxGeometry args={[0.18, 0.06, 0.02]} />
        <meshBasicMaterial color="#bfefff" />
      </mesh>
    </group>
  )
}

export function SuperconductorLoop({ facility, color }: ModelProps) {
  const { grow, done } = phaseInfo(facility)
  const R = 3.0
  const ARC = Math.PI * 1.8

  /** 沿环支撑塔（立柱 + 顶部托架 + 斜撑，合并） */
  const towers = useMemo(() => {
    const specs: BoxSpec[] = []
    const TOWER_N = 8
    for (let i = 0; i < TOWER_N; i++) {
      const a = (i / (TOWER_N - 1)) * ARC
      const cx = Math.cos(a) * R
      const cz = Math.sin(a) * R
      specs.push({ p: [cx, 0.5, cz], s: [0.18, 1.0, 0.3], r: [0, -a, 0] })
      specs.push({ p: [cx, 1.02, cz], s: [0.34, 0.12, 0.52], r: [0, -a, 0] })
      specs.push({ p: [cx + Math.cos(a) * 0.3, 0.35, cz + Math.sin(a) * 0.3], s: [0.07, 0.7, 0.07], r: [0, -a, 0.6] })
      specs.push({ p: [cx - Math.cos(a) * 0.3, 0.35, cz - Math.sin(a) * 0.3], s: [0.07, 0.7, 0.07], r: [0, -a, -0.6] })
    }
    return mergedBoxes(specs)
  }, [])

  /** 沿环节点舱（合并）+ 节点发光窗（合并） */
  const { nodes, nodeLights } = useMemo(() => {
    const nodes: BoxSpec[] = []
    const nodeLights: BoxSpec[] = []
    const NODE_N = 12
    for (let i = 0; i < NODE_N; i++) {
      const a = (i / (NODE_N - 1)) * ARC
      nodes.push({ p: [Math.cos(a) * R, 1.12, Math.sin(a) * R], s: [0.26, 0.24, 0.34], r: [0, -a, 0] })
      nodeLights.push({
        p: [Math.cos(a) * (R + 0.19), 1.12, Math.sin(a) * (R + 0.19)],
        s: [0.04, 0.09, 0.12],
        r: [0, -a, 0],
      })
    }
    return { nodes: mergedBoxes(nodes), nodeLights: mergedBoxes(nodeLights) }
  }, [])

  return (
    <group scale={[1, grow, 1]}>
      {/* 沿环支撑塔 */}
      <mesh geometry={towers} raycast={() => null}>
        {steelMat()}
      </mesh>
      {/* 轨道桁架背衬 */}
      <mesh position={[0, 1.02, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[R, 0.14, 6, 120, ARC]} />
        <meshStandardMaterial {...surface('steelDark')} />
      </mesh>
      {/* 弧形发光双轨 */}
      <mesh position={[0, 1.1, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[R, 0.09, 10, 120, ARC]} />
        <meshBasicMaterial color={color} transparent opacity={done ? 0.9 : 0.3} blending={THREE.AdditiveBlending} depthWrite={false} />
      </mesh>
      {done && (
        <mesh position={[0, 1.16, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[R - 0.26, 0.06, 8, 120, ARC]} />
          <meshBasicMaterial color="#ffd9a0" transparent opacity={0.7} blending={THREE.AdditiveBlending} depthWrite={false} />
        </mesh>
      )}
      {/* 节点舱 + 发光窗 */}
      {done && (
        <>
          <mesh geometry={nodes} raycast={() => null}>
            <meshStandardMaterial color="#3a4a55" emissive="#bfefff" emissiveIntensity={0.35} metalness={0.7} roughness={0.4} />
          </mesh>
          <mesh geometry={nodeLights} raycast={() => null}>
            <meshBasicMaterial color="#bfefff" />
          </mesh>
        </>
      )}
      {/* 磁舱巡航（缺口处淡入淡出） */}
      {done && (
        <>
          <LoopPod color={color} arc={ARC} phase={0} />
          <LoopPod color={color} arc={ARC} phase={0.5} />
          <BlinkDot position={[R, 1.32, 0]} color="#ff3b30" size={0.05} speed={1.6} />
          <BlinkDot position={[Math.cos(ARC) * R, 1.32, Math.sin(ARC) * R]} color="#ff6a1a" size={0.05} speed={1.6} />
        </>
      )}
    </group>
  )
}

/* ================================================================
 * 月球护航发动机（luna_engine, L2 奇观）
 * 电影形象：月面三台蓝色巨柱发动机，启航时护航月球。
 * ================================================================ */
export function LunaEngine({ facility, color }: ModelProps) {
  const { grow, done } = phaseInfo(facility)

  /** 三柱间横撑（合并） */
  const braces = useMemo(() => {
    const specs: BoxSpec[] = []
    const pts: [number, number][] = []
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + Math.PI / 6
      pts.push([Math.cos(a) * 1.35, Math.sin(a) * 1.35])
    }
    for (let i = 0; i < 3; i++) {
      const [x0, z0] = pts[i]
      const [x1, z1] = pts[(i + 1) % 3]
      for (const y of [1.1, 2.3]) {
        specs.push({
          p: [(x0 + x1) / 2, y, (z0 + z1) / 2],
          s: [Math.hypot(x1 - x0, z1 - z0) * 0.9, 0.08, 0.08],
          r: [0, -Math.atan2(z1 - z0, x1 - x0), 0],
        })
      }
    }
    return mergedBoxes(specs)
  }, [])

  return (
    <group scale={[1, grow, 1]}>
      {/* 环形基座 */}
      <mesh position={[0, 0.2, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[2.1, 0.14, 8, 8]} />
        {metalMat('steelDark')}
      </mesh>
      {done && (
        <mesh position={[0, 0.26, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[2.1, 0.07, 8, 28]} />
          {warnMat(0.5)}
        </mesh>
      )}
      {/* 三根蓝色巨柱 */}
      {Array.from({ length: 3 }).map((_, i) => {
        const a = (i / 3) * Math.PI * 2 + Math.PI / 6
        return (
          <group key={i} position={[Math.cos(a) * 1.35, 0, Math.sin(a) * 1.35]}>
            <mesh position={[0, 1.8, 0]}>
              <cylinderGeometry args={[0.32, 0.42, 3.6, 8]} />
              {armorMat(color, done, 0.55)}
            </mesh>
            {/* 柱身板缝 + 警示环 */}
            <SeamBand radius={0.38} y={1.8} height={3.2} count={6} width={0.035} depth={0.02} />
            {done && (
              <>
                {/* 柱身装甲板蒙皮 */}
                <ArmorSkin
                  profile={[
                    [0.1, 0.41],
                    [3.5, 0.33],
                  ]}
                  y0={0.25}
                  y1={3.35}
                  rows={8}
                  cols={8}
                  gap={0.12}
                  protrude={0.05}
                  seed={300 + i * 97}
                  glowColor={color}
                />
                <mesh position={[0, 1.2, 0]}>
                  <cylinderGeometry args={[0.42, 0.42, 0.12, 10]} />
                  {warnMat(0.5)}
                </mesh>
                <mesh position={[0, 2.6, 0]}>
                  <cylinderGeometry args={[0.37, 0.37, 0.1, 10]} />
                  {warnMat(0.45)}
                </mesh>
                {/* 柱顶喷口（深色收敛段 + 内芯微光，压住过曝） */}
                <mesh position={[0, 3.68, 0]}>
                  <cylinderGeometry args={[0.26, 0.34, 0.22, 12]} />
                  <meshStandardMaterial color="#2e3944" emissive={new THREE.Color(color)} emissiveIntensity={0.45} metalness={0.7} roughness={0.42} />
                </mesh>
                <mesh position={[0, 3.8, 0]}>
                  <cylinderGeometry args={[0.16, 0.16, 0.06, 12]} />
                  <meshBasicMaterial color={color} transparent opacity={0.7} blending={THREE.AdditiveBlending} depthWrite={false} />
                </mesh>
                <GlowRing radius={0.38} tube={0.04} color={color} y={3.6} opacity={0.5} />
                {/* 柱底基座 */}
                <mesh position={[0, 0.25, 0]}>
                  <cylinderGeometry args={[0.46, 0.5, 0.3, 8]} />
                  {metalMat('steelDark')}
                </mesh>
              </>
            )}
          </group>
        )
      })}
      {/* 柱间横撑 */}
      {done && (
        <mesh geometry={braces} raycast={() => null}>
          {steelMat()}
        </mesh>
      )}
      {/* 中央等离子核心 + 光柱 */}
      {done && (
        <>
          <mesh position={[0, 3.4, 0]}>
            <icosahedronGeometry args={[0.4, 1]} />
            <meshBasicMaterial color="#bfefff" transparent opacity={0.6} blending={THREE.AdditiveBlending} depthWrite={false} />
          </mesh>
          <PlumeColumn height={2.6} rBottom={0.42} rTop={0.22} origin={[0, 3.75, 0]} coreColor="#dff2ff" midColor="#80c8ff" haloColor="#4aa8e8" />
          <RisingSparks count={30} radius={0.5} height={2.2} color="#cfeeff" speed={1.3} origin={[0, 3.8, 0]} />
          <Catwalk radius={1.9} y={0.55} postCount={12} railHeight={0.1} />
          <BlinkDot position={[0, 4.6, 0]} color="#ff3b30" size={0.055} speed={2} />
        </>
      )}
    </group>
  )
}

/* ================================================================
 * 氦-3 斗轮采矿场（luna_excavator, L1 巨构）
 * 电影形象：巨型斗轮 + 输送臂 + 采矿机身（流浪地球重工业语言）。
 * ================================================================ */
export function He3Excavator({ facility, color }: ModelProps) {
  const { grow, done } = phaseInfo(facility)
  const wheelRef = useRef<THREE.Group>(null)
  useFrame((_, delta) => {
    if (wheelRef.current && done) wheelRef.current.rotation.z -= delta * 0.55
  })

  const teeth = useMemo(() => {
    const specs: BoxSpec[] = []
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2
      specs.push({ p: [Math.cos(a) * 1.15, Math.sin(a) * 1.15, 0], s: [0.18, 0.4, 0.16], r: [0, 0, a] })
    }
    // 轮辐
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2
      specs.push({ p: [Math.cos(a) * 0.58, Math.sin(a) * 0.58, 0], s: [1.1, 0.07, 0.07], r: [0, 0, a] })
    }
    return mergedBoxes(specs)
  }, [])

  return (
    <group scale={[1, grow, 1]}>
      {/* 底盘机身（陶瓷装甲） */}
      <mesh position={[0, 0.55, 0]}>
        <boxGeometry args={[2.2, 0.9, 1.4]} />
        {armorMat(color, done, 0.4)}
      </mesh>
      <SeamBand radius={1.15} y={0.55} height={0.75} count={1} width={0.02} depth={0.02} />
      {/* 机身橙警示条 */}
      {done && (
        <>
          <mesh position={[0, 0.92, 0]}>
            <boxGeometry args={[2.2, 0.06, 1.4]} />
            {warnMat(0.5)}
          </mesh>
          <WindowRow count={3} spacing={0.32} y={0.72} z={0.72} w={0.2} h={0.12} />
        </>
      )}
      {/* 履带（轮组细节） */}
      {[-0.8, 0.8].map((z, i) => (
        <group key={i} position={[0, 0.2, z]}>
          <mesh>
            <boxGeometry args={[2.4, 0.28, 0.5]} />
            {metalMat('steelDark')}
          </mesh>
          {done &&
            [-0.85, -0.3, 0.3, 0.85].map((x, j) => (
              <mesh key={j} position={[x, 0, 0.26]} rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[0.12, 0.12, 0.05, 10]} />
                {steelMat()}
              </mesh>
            ))}
        </group>
      ))}
      {/* 斗轮（旋转组） */}
      <group ref={wheelRef} position={[1.1, 1.4, 0]}>
        <mesh>
          <torusGeometry args={[1.15, 0.18, 12, 36]} />
          <meshStandardMaterial {...(done ? surface('steelMid') : { color: '#5a6068', roughness: 0.4, metalness: 0.8 })} transparent={!done} opacity={done ? 1 : 0.5} />
        </mesh>
        {done && (
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[1.1, 0.04, 8, 28]} />
            {warnMat(0.45)}
          </mesh>
        )}
        {done && (
          <mesh geometry={teeth} raycast={() => null}>
            <meshStandardMaterial {...surface('steelDark')} />
          </mesh>
        )}
        {/* 轮毂 */}
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.22, 0.22, 0.5, 12]} />
          {steelMat()}
        </mesh>
      </group>
      {/* 输送臂（桁架 + 皮带） */}
      <group position={[0.55, 2.6, 0]} rotation={[0, 0, -0.4]}>
        <TrussBeam length={2.6} height={0.2} width={0.16} segments={5} color={done ? '#39454f' : '#4a5058'} />
        {done && (
          <mesh position={[0, 0.12, 0]}>
            <boxGeometry args={[2.5, 0.03, 0.3]} />
            <meshStandardMaterial color="#243243" metalness={0.5} roughness={0.7} emissive={new THREE.Color('#ffb066')} emissiveIntensity={0.25} />
          </mesh>
        )}
      </group>
      {/* 驾驶舱 */}
      <mesh position={[-0.55, 1.35, 0]}>
        <boxGeometry args={[0.7, 0.5, 0.8]} />
        <meshStandardMaterial color="#35455a" metalness={0.6} roughness={0.4} emissive={new THREE.Color(done ? '#bfefff' : '#3a3f46')} emissiveIntensity={done ? 0.6 : 0.2} />
      </mesh>
      {done && (
        <>
          <mesh position={[-0.55, 1.62, 0]}>
            <boxGeometry args={[0.7, 0.06, 0.8]} />
            {warnMat(0.45)}
          </mesh>
          <WindowRow count={2} spacing={0.28} y={1.42} z={0.42} w={0.22} h={0.16} color="#bfefff" />
          <AntennaMast position={[-0.55, 1.66, -0.25]} height={0.6} dishes={1} />
          <BlinkDot position={[-0.95, 1.72, 0.35]} color="#ff6a1a" size={0.045} speed={2} />
        </>
      )}
    </group>
  )
}

/* ================================================================
 * 托卡马克聚变电站（luna_fusion, L1 巨构）
 * 电影形象：甜甜圈反应堆 + 磁线圈环 + 中央螺线管 + 冷却管路。
 * ================================================================ */
export function FusionTokamak({ facility, color }: ModelProps) {
  const { grow, done } = phaseInfo(facility)

  /** 冷却管环（水平，20 段弯管合并） */
  const cryoRing = useMemo(() => {
    const specs: BoxSpec[] = []
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * Math.PI * 2
      const a2 = ((i + 1) / 20) * Math.PI * 2
      const x1 = Math.cos(a) * 1.62, z1 = Math.sin(a) * 1.62
      const x2 = Math.cos(a2) * 1.62, z2 = Math.sin(a2) * 1.62
      specs.push({
        p: [(x1 + x2) / 2, 0.55, (z1 + z2) / 2],
        s: [Math.hypot(x2 - x1, z2 - z1), 0.07, 0.07],
        r: [0, -Math.atan2(z2 - z1, x2 - x1), 0],
      })
    }
    return mergedBoxes(specs)
  }, [])

  return (
    <group scale={[1, grow, 1]}>
      {/* 基座 */}
      <mesh position={[0, 0.15, 0]}>
        <cylinderGeometry args={[1.5, 1.65, 0.3, 12]} />
        {metalMat('steelDark')}
      </mesh>
      {done && (
        <mesh position={[0, 0.31, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[1.45, 0.06, 8, 28]} />
          {warnMat(0.5)}
        </mesh>
      )}
      {/* 真空室甜甜圈（水平，陶瓷装甲） */}
      <mesh position={[0, 1.0, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[1.0, 0.38, 16, 44]} />
        {armorMat(color, done, 0.55)}
      </mesh>
      {/* 鸟笼式环向场线圈（12 个竖直大圆环包裹） */}
      <TokamakCage count={12} radius={1.45} tube={0.055} y={1.0} color={done ? '#bfefff' : '#7a8a98'} emissive={done ? 0.3 : 0.1} />
      {/* 中央螺线管 */}
      <mesh position={[0, 1.0, 0]}>
        <cylinderGeometry args={[0.28, 0.28, 1.6, 12]} />
        <meshStandardMaterial {...(done ? surface('steelMid') : { color: '#5a6068', roughness: 0.4, metalness: 0.75 })} transparent={!done} opacity={done ? 1 : 0.5} />
      </mesh>
      {done && (
        <mesh position={[0, 1.82, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.3, 0.04, 8, 20]} />
          <meshBasicMaterial color="#bfefff" />
        </mesh>
      )}
      {/* 外沿水平橙警示环 */}
      {done && (
        <mesh position={[0, 1.0, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[1.55, 0.05, 8, 44]} />
          {warnMat(0.5)}
        </mesh>
      )}
      {/* 冷却管环 + 控制舱 + 散热 + 核心 */}
      {done && (
        <>
          <mesh geometry={cryoRing} raycast={() => null}>
            <meshStandardMaterial {...surface('steelMid')} />
          </mesh>
          <group position={[1.85, 0, 0]}>
            <mesh position={[0, 0.38, 0]}>
              <boxGeometry args={[0.6, 0.76, 0.5]} />
              {metalMat('steelDark')}
            </mesh>
            <WindowRow count={2} spacing={0.22} y={0.55} z={0.27} w={0.15} h={0.1} />
            <WarnBar position={[0, 0.78, 0]} size={[0.6, 0.05, 0.12]} />
            <AntennaMast position={[0, 0.8, 0]} height={0.5} dishes={1} />
          </group>
          <RadiatorBank position={[-1.75, 0.55, 0]} count={4} w={0.5} h={0.42} gap={0.13} glow={color} />
          {/* 等离子核心 */}
          <mesh position={[0, 1.0, 0]}>
            <icosahedronGeometry args={[0.3, 1]} />
            <meshBasicMaterial color="#bfefff" transparent opacity={0.85} blending={THREE.AdditiveBlending} depthWrite={false} />
          </mesh>
          <BlinkDot position={[0, 1.95, 0]} color="#ff6a1a" size={0.05} speed={1.5} />
        </>
      )}
    </group>
  )
}

/* ================================================================
 * 太阳能毯阵列（luna_solar, L0 设施）
 * 电影形象：卷轴展开的超薄光伏毯，月昼发电。
 * ================================================================ */
/** 单块光伏毯面板（深蓝电池片 + 加密分块网格） */
function SolarPanel({ w, d, color, done }: { w: number; d: number; color: string; done: boolean }) {
  const grid = useMemo(() => {
    const specs: BoxSpec[] = []
    const cols = 7
    const rows = 4
    for (let i = 0; i <= cols; i++) {
      const x = -w / 2 + (i / cols) * w
      specs.push({ p: [x, 0.03, 0], s: [0.014, 0.014, d] })
    }
    for (let j = 0; j <= rows; j++) {
      const z = -d / 2 + (j / rows) * d
      specs.push({ p: [0, 0.03, z], s: [w, 0.014, 0.014] })
    }
    return mergedBoxes(specs)
  }, [w, d])
  return (
    <>
      <mesh>
        <boxGeometry args={[w, 0.05, d]} />
        <meshStandardMaterial
          color={done ? '#0d1f3c' : '#5a6068'}
          emissive={new THREE.Color(done ? color : '#3a3f46')}
          emissiveIntensity={done ? 0.5 : 0.2}
          roughness={0.3}
          metalness={0.4}
          transparent={!done}
          opacity={done ? 1 : 0.5}
        />
      </mesh>
      <mesh geometry={grid} raycast={() => null}>
        <meshStandardMaterial
          color={done ? '#2a4060' : '#4a5058'}
          metalness={0.5}
          roughness={0.5}
          emissive={new THREE.Color(done ? color : '#3a3f46')}
          emissiveIntensity={done ? 0.3 : 0.15}
          transparent={!done}
          opacity={done ? 1 : 0.5}
        />
      </mesh>
    </>
  )
}

export function SolarBlanket({ facility, color }: ModelProps) {
  const { grow, done } = phaseInfo(facility)

  return (
    <group scale={[1, grow, 1]}>
      {/* 卷收筒（卷轴展开的超薄光伏毯） */}
      <mesh position={[0, 0.38, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.12, 0.12, 2.4, 12]} />
        {metalMat('metal')}
      </mesh>
      {done &&
        [-1.21, 1.21].map((x, i) => (
          <mesh key={i} position={[x, 0.38, 0]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.15, 0.15, 0.07, 10]} />
            {warnMat(0.6)}
          </mesh>
        ))}
      {/* 第一段展开毯（贴近卷轴，倾斜较大） */}
      <group position={[0, 0.6, -0.5]} rotation={[-0.45, 0, 0]}>
        <SolarPanel w={2.2} d={1.0} color={color} done={done} />
      </group>
      {/* 第二段展开毯（外沿更平，朝天） */}
      <group position={[0, 0.86, -1.45]} rotation={[-0.15, 0, 0]}>
        <SolarPanel w={2.2} d={1.0} color={color} done={done} />
      </group>
      {/* 两段衔接铰链发光条 */}
      <mesh position={[0, 0.78, -0.98]} rotation={[-0.3, 0, 0]}>
        <boxGeometry args={[2.2, 0.04, 0.05]} />
        <meshBasicMaterial color={done ? color : '#3a3f46'} transparent opacity={done ? 0.8 : 0.3} blending={THREE.AdditiveBlending} depthWrite={false} />
      </mesh>
      {/* 卷轴支架 */}
      {[-0.9, 0.9].map((x, i) => (
        <mesh key={i} position={[x, 0.2, 0.05]} rotation={[0.4, 0, 0]}>
          <cylinderGeometry args={[0.03, 0.04, 0.5, 8]} />
          {metalMat('steelDark')}
        </mesh>
      ))}
      {/* 外沿支撑（第二段） */}
      {[-0.9, 0.9].map((x, i) => (
        <mesh key={i} position={[x, 0.45, -1.85]}>
          <cylinderGeometry args={[0.025, 0.035, 0.9, 8]} />
          {metalMat('steelDark')}
        </mesh>
      ))}
      {/* 接线盒 */}
      <group position={[0, 0.16, 0.6]}>
        <mesh>
          <boxGeometry args={[0.34, 0.22, 0.2]} />
          {metalMat('steelDark')}
        </mesh>
        {done && (
          <>
            <WarnBar position={[0, 0.13, 0]} size={[0.34, 0.035, 0.08]} />
            <BlinkDot position={[0, 0.16, 0.12]} color="#7cc8ff" size={0.03} speed={1.2} />
          </>
        )}
      </group>
    </group>
  )
}

/* ================================================================
 * 蓄电池组（luna_battery, L0 设施）
 * 电影形象：半埋月壤的方形储能块，顶部发光条 + 散热肋。
 * ================================================================ */
export function BatteryBank({ facility, color }: ModelProps) {
  const { grow, done } = phaseInfo(facility)

  /** 侧面散热肋（合并） */
  const fins = useMemo(() => {
    const specs: BoxSpec[] = []
    for (let i = 0; i < 7; i++) {
      const x = -0.6 + i * 0.2
      specs.push({ p: [x, 0.32, 0.52], s: [0.05, 0.42, 0.05] })
      specs.push({ p: [x, 0.32, -0.52], s: [0.05, 0.42, 0.05] })
    }
    return mergedBoxes(specs)
  }, [])

  return (
    <group scale={[1, grow, 1]}>
      <mesh position={[0, 0.3, 0]}>
        <boxGeometry args={[1.5, 0.6, 1.0]} />
        {armorMat(color, done, 0.4)}
      </mesh>
      {/* 板缝 */}
      <SeamBand radius={0.8} y={0.3} height={0.5} count={1} width={0.02} depth={0.02} />
      {done && (
        <mesh geometry={fins} raycast={() => null}>
          <meshStandardMaterial {...surface('steelDark')} />
        </mesh>
      )}
      {/* 顶部发光条 */}
      {done &&
        Array.from({ length: 3 }).map((_, i) => (
          <mesh key={i} position={[-0.4 + i * 0.4, 0.62, 0]}>
            <boxGeometry args={[0.24, 0.04, 0.1]} />
            <meshBasicMaterial color={color} transparent opacity={0.85} blending={THREE.AdditiveBlending} depthWrite={false} />
          </mesh>
        ))}
      {/* 基座 + 警示角标 */}
      <mesh position={[0, -0.06, 0]}>
        <boxGeometry args={[1.8, 0.16, 1.3]} />
        {metalMat('steelDark')}
      </mesh>
      {done &&
        [-0.72, 0.72].map((x, i) => (
          <WarnBar key={i} position={[x, 0.62, 0.4]} size={[0.12, 0.05, 0.12]} />
        ))}
      {done && <BlinkDot position={[0, 0.68, -0.35]} color="#7cc8ff" size={0.035} speed={1.1} />}
    </group>
  )
}

/* ================================================================
 * 居住舱（luna_habitat, L0 设施）
 * 电影形象：圆筒舱段横卧 + 两端舱盖 + 舷窗排 + 气闸节点。
 * ================================================================ */
export function HabitatModule({ facility, color }: ModelProps) {
  const { grow, done } = phaseInfo(facility)
  return (
    <group scale={[1, grow, 1]}>
      <mesh position={[0, 0.5, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.52, 0.52, 2.4, 20]} />
        {armorMat(color, done, 0.35)}
      </mesh>
      {/* 环向板缝 */}
      {done &&
        [-0.75, 0, 0.75].map((x, i) => (
          <mesh key={i} position={[x, 0.5, 0]} rotation={[0, 0, Math.PI / 2]}>
            <torusGeometry args={[0.525, 0.02, 6, 24]} />
            <meshStandardMaterial color="#161e26" roughness={0.85} metalness={0.35} />
          </mesh>
        ))}
      {/* 筒身高密度装甲板蒙皮（横卧，轴线沿 x） */}
      {done && (
        <group position={[0, 0.5, 0]}>
          <ArmorSkin
            axis="x"
            profile={[
              [-1.05, 0.52],
              [1.05, 0.52],
            ]}
            y0={-1.05}
            y1={1.05}
            rows={6}
            cols={16}
            gap={0.14}
            protrude={0.05}
            seed={512}
            glowColor={color}
          />
        </group>
      )}
      {/* 两端舱盖 */}
      {[-1.2, 1.2].map((x, i) => (
        <mesh key={i} position={[x, 0.5, 0]} rotation={[0, 0, x > 0 ? Math.PI / 2 : -Math.PI / 2]}>
          <sphereGeometry args={[0.52, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
          {metalMat('steelDark')}
        </mesh>
      ))}
      {/* 舷窗排（正背两列） */}
      {done && (
        <>
          <WindowBand radius={0.53} y={0.5} count={9} w={0.14} h={0.1} />
          <WindowRow count={3} spacing={0.7} y={0.5} z={0.52} w={0.3} h={0.16} />
          <WindowRow count={3} spacing={0.7} y={0.5} z={-0.52} w={0.3} h={0.16} opacity={0.5} />
        </>
      )}
      {/* 支腿 + 气闸舱 */}
      {[-0.7, 0.7].map((x, i) => (
        <mesh key={i} position={[x, 0.12, 0]}>
          <boxGeometry args={[0.3, 0.24, 0.4]} />
          {metalMat('steelDark')}
        </mesh>
      ))}
      {done && (
        <group position={[0, 0.5, 0.62]}>
          <mesh>
            <boxGeometry args={[0.42, 0.38, 0.3]} />
            {metalMat('steelMid')}
          </mesh>
          <mesh position={[0, 0, 0.18]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.12, 0.03, 6, 14]} />
            {warnMat(0.5)}
          </mesh>
        </group>
      )}
      {/* 顶部天线 + 警示条 */}
      {done && (
        <>
          <WarnBar position={[0, 1.03, 0]} size={[1.6, 0.05, 0.1]} />
          <AntennaMast position={[0.6, 1.05, 0]} height={0.55} dishes={1} />
          <BlinkDot position={[-0.85, 1.05, 0]} color="#ff6a1a" size={0.04} speed={1.8} />
        </>
      )}
    </group>
  )
}

/* ================================================================
 * 极地水冰钻机（luna_drill, L0 设施 · 极区限定）
 * 电影形象：三脚钻井架 + 垂直钻柱 + 冰蓝钻头 + 管汇。
 * ================================================================ */
export function IceDrill({ facility, color }: ModelProps) {
  const { grow, done } = phaseInfo(facility)
  const legs = useMemo(
    () =>
      Array.from({ length: 3 }).map((_, i) => {
        const a = (i / 3) * Math.PI * 2 + Math.PI / 6
        return {
          pos: [Math.cos(a) * 0.62, 0.75, Math.sin(a) * 0.62] as [number, number, number],
          rot: [0, 0, -Math.cos(a) * 0.55] as [number, number, number],
        }
      }),
    [],
  )

  /** 井架横撑（合并） */
  const derrickBraces = useMemo(() => {
    const specs: BoxSpec[] = []
    for (let ring = 0; ring < 2; ring++) {
      const y = 0.7 + ring * 0.6
      for (let i = 0; i < 3; i++) {
        const a0 = (i / 3) * Math.PI * 2 + Math.PI / 6
        const a1 = ((i + 1) / 3) * Math.PI * 2 + Math.PI / 6
        const r = 0.55 - ring * 0.12
        const x0 = Math.cos(a0) * r, z0 = Math.sin(a0) * r
        const x1 = Math.cos(a1) * r, z1 = Math.sin(a1) * r
        specs.push({
          p: [(x0 + x1) / 2, y, (z0 + z1) / 2],
          s: [Math.hypot(x1 - x0, z1 - z0), 0.04, 0.04],
          r: [0, -Math.atan2(z1 - z0, x1 - x0), 0],
        })
      }
    }
    return mergedBoxes(specs)
  }, [])

  return (
    <group scale={[1, grow, 1]}>
      {/* 冰蓝底座（水冰特征色） */}
      <mesh position={[0, 0.12, 0]}>
        <cylinderGeometry args={[0.9, 1.0, 0.24, 8]} />
        <meshStandardMaterial
          color={done ? '#7cc8ff' : '#5a6068'}
          emissive={new THREE.Color(done ? '#5fa8ff' : '#3a3f46')}
          emissiveIntensity={done ? 0.5 : 0.2}
          metalness={0.4}
          roughness={0.4}
          transparent={!done}
          opacity={done ? 1 : 0.5}
        />
      </mesh>
      {/* 三脚架 */}
      {legs.map((l, i) => (
        <mesh key={i} position={l.pos} rotation={l.rot}>
          <cylinderGeometry args={[0.05, 0.06, 1.2, 8]} />
          {metalMat('steelDark')}
        </mesh>
      ))}
      {/* 井架横撑 */}
      {done && (
        <mesh geometry={derrickBraces} raycast={() => null}>
          {steelMat()}
        </mesh>
      )}
      {/* 钻柱 */}
      <mesh position={[0, 1.15, 0]}>
        <cylinderGeometry args={[0.1, 0.14, 1.7, 10]} />
        {bodyMat(color, done, 0.6)}
      </mesh>
      {/* 钻杆节环 */}
      {done &&
        [0.65, 1.15, 1.65].map((y, i) => (
          <mesh key={i} position={[0, y, 0]}>
            <cylinderGeometry args={[0.145, 0.145, 0.05, 10]} />
            {warnMat(0.45)}
          </mesh>
        ))}
      {/* 井口环 */}
      <mesh position={[0, 0.32, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.16, 0.03, 8, 18]} />
        {metalMat('metal')}
      </mesh>
      {/* 钻头冰光 + 管汇 */}
      {done && (
        <>
          <mesh position={[0, 0.35, 0]}>
            <sphereGeometry args={[0.14, 10, 10]} />
            <meshBasicMaterial color="#bfefff" transparent opacity={0.8} blending={THREE.AdditiveBlending} depthWrite={false} />
          </mesh>
          <group position={[0.85, 0, 0.3]}>
            <mesh position={[0, 0.22, 0]}>
              <boxGeometry args={[0.36, 0.32, 0.26]} />
              {metalMat('steelDark')}
            </mesh>
            <WarnBar position={[0, 0.4, 0]} size={[0.36, 0.04, 0.1]} />
            <PipeRun
              points={[
                [0, 0.3, 0],
                [-0.45, 0.3, -0.1],
                [-0.8, 0.28, -0.22],
              ]}
              radius={0.035}
              color="#3a4a58"
            />
          </group>
          <BlinkDot position={[0, 2.1, 0]} color="#7cc8ff" size={0.04} speed={1.3} />
        </>
      )}
    </group>
  )
}

/* ================================================================
 * 月壤打印站（luna_printer, L0 设施）
 * 电影形象：月壤就地打印建材 —— 方盒机体 + 两段机械臂 + 打印喷嘴。
 * ================================================================ */
export function RegolithPrinter({ facility, color }: ModelProps) {
  const { grow, done } = phaseInfo(facility)
  return (
    <group scale={[1, grow, 1]}>
      <mesh position={[0, 0.55, 0]}>
        <boxGeometry args={[1.7, 1.1, 1.3]} />
        {armorMat(color, done, 0.4)}
      </mesh>
      {/* 板缝 + 警示顶条 */}
      <SeamBand radius={0.95} y={0.55} height={0.95} count={1} width={0.02} depth={0.02} />
      {done && (
        <>
          <mesh position={[0, 1.12, 0]}>
            <boxGeometry args={[0.6, 0.06, 0.8]} />
            <meshBasicMaterial color={color} transparent opacity={0.8} blending={THREE.AdditiveBlending} depthWrite={false} />
          </mesh>
          <WarnBar position={[0, 1.13, 0.55]} size={[1.7, 0.05, 0.1]} />
          <WindowRow count={2} spacing={0.4} y={0.75} z={0.67} w={0.26} h={0.14} color="#bfefff" />
        </>
      )}
      {/* 两段打印臂（关节 + 喷嘴） */}
      <mesh position={[0.45, 1.0, 0]} rotation={[0, 0, -0.5]}>
        <boxGeometry args={[1.3, 0.13, 0.22]} />
        {metalMat('steelDark')}
      </mesh>
      <mesh position={[1.2, 1.6, 0]} rotation={[0, 0, 0.85]}>
        <boxGeometry args={[0.85, 0.11, 0.2]} />
        {metalMat('steelDark')}
      </mesh>
      {/* 关节 */}
      <mesh position={[0.95, 1.32, 0]}>
        <sphereGeometry args={[0.11, 10, 10]} />
        {steelMat()}
      </mesh>
      <mesh position={[1.55, 1.85, 0]}>
        <coneGeometry args={[0.09, 0.2, 10]} />
        {metalMat('metal')}
      </mesh>
      {/* 打印喷嘴光 + 成品堆 */}
      {done && (
        <>
          <mesh position={[1.55, 1.7, 0]}>
            <coneGeometry args={[0.07, 0.22, 10]} />
            <meshBasicMaterial color={color} transparent opacity={0.7} blending={THREE.AdditiveBlending} depthWrite={false} />
          </mesh>
          <RisingSparks count={12} radius={0.08} height={0.5} color={color} speed={1.2} origin={[1.55, 1.35, 0]} />
          {/* 打印出的砖块堆（合并） */}
          <mesh
            geometry={mergedBoxes([
              { p: [1.5, 0.12, 0.55], s: [0.3, 0.22, 0.22] },
              { p: [1.5, 0.34, 0.55], s: [0.26, 0.2, 0.2] },
              { p: [1.2, 0.11, 0.72], s: [0.22, 0.2, 0.18] },
            ])}
            raycast={() => null}
          >
            <meshStandardMaterial color="#6a7684" metalness={0.4} roughness={0.8} />
          </mesh>
          <BlinkDot position={[-0.6, 1.18, 0.45]} color="#ff6a1a" size={0.04} speed={1.9} />
        </>
      )}
    </group>
  )
}

/* ================================================================
 * 月面船坞（luna_shipyard, L1 巨构）
 * 电影形象：龙门吊总装运输船 —— 船坞平台 + 龙门吊 + 在建船体。
 * ================================================================ */
export function LunarShipyard({ facility, color }: ModelProps) {
  const { grow, done } = phaseInfo(facility)

  /** 脚手架立柱（合并） */
  const scaffold = useMemo(() => {
    const specs: BoxSpec[] = []
    for (const x of [-1.05, -0.55, 0.55, 1.05]) {
      for (const z of [-0.65, 0.65]) {
        specs.push({ p: [x, 1.0, z], s: [0.05, 1.5, 0.05] })
      }
    }
    // 横杆
    for (const y of [0.6, 1.2, 1.75]) {
      specs.push({ p: [0, y, 0.65], s: [2.3, 0.04, 0.04] })
      specs.push({ p: [0, y, -0.65], s: [2.3, 0.04, 0.04] })
    }
    return mergedBoxes(specs)
  }, [])

  return (
    <group scale={[1, grow, 1]}>
      <mesh position={[0, 0.14, 0]}>
        <boxGeometry args={[3.2, 0.28, 2.0]} />
        {metalMat('steelDark')}
      </mesh>
      {done && (
        <mesh position={[0, 0.29, 0]}>
          <boxGeometry args={[3.2, 0.06, 2.0]} />
          {warnMat(0.45)}
        </mesh>
      )}
      {/* 龙门吊立柱 */}
      {[-1.35, 1.35].map((x, i) => (
        <group key={i} position={[x, 1.1, 0]}>
          <mesh>
            <boxGeometry args={[0.2, 2.2, 0.2]} />
            {metalMat('steelDark')}
          </mesh>
          {done && <WarnBar position={[0, 1.15, 0]} size={[0.24, 0.08, 0.24]} />}
        </group>
      ))}
      {/* 龙门横梁（桁架） */}
      <group position={[0, 2.2, 0]}>
        <TrussBeam length={3.1} height={0.24} width={0.18} segments={6} color={done ? '#39454f' : '#4a5058'} />
      </group>
      {/* 吊钩小车 */}
      {done && (
        <group position={[0.5, 2.05, 0]}>
          <mesh>
            <boxGeometry args={[0.3, 0.16, 0.24]} />
            {metalMat('steelDark')}
          </mesh>
          <mesh position={[0, -0.28, 0]}>
            <boxGeometry args={[0.04, 0.42, 0.04]} />
            {steelMat()}
          </mesh>
          <mesh position={[0, -0.52, 0]}>
            <boxGeometry args={[0.16, 0.1, 0.12]} />
            {warnMat(0.6)}
          </mesh>
        </group>
      )}
      {/* 在建船体 */}
      <mesh position={[0, 0.85, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.24, 0.58, 2.3, 14]} />
        {armorMat(color, done, 0.5)}
      </mesh>
      <mesh position={[1.25, 0.85, 0]} rotation={[0, 0, Math.PI / 2]}>
        <coneGeometry args={[0.24, 0.55, 14]} />
        {armorMat(color, done, 0.5)}
      </mesh>
      {/* 船体板缝 */}
      {done &&
        [-0.6, 0, 0.6].map((x, i) => (
          <mesh key={i} position={[x, 0.85, 0]} rotation={[0, 0, Math.PI / 2]}>
            <torusGeometry args={[0.4, 0.018, 6, 18]} />
            <meshStandardMaterial color="#161e26" roughness={0.85} metalness={0.35} />
          </mesh>
        ))}
      {done &&
        [-0.4, 0.3].map((x, i) => (
          <mesh key={i} position={[x, 0.85, 0.3]}>
            <boxGeometry args={[0.3, 0.2, 0.05]} />
            <meshBasicMaterial color="#bfefff" transparent opacity={0.85} />
          </mesh>
        ))}
      {/* 脚手架 */}
      {done && (
        <mesh geometry={scaffold} raycast={() => null}>
          {steelMat()}
        </mesh>
      )}
      {done && (
        <>
          <group position={[-1.1, 0, 1.15]}>
            <mesh position={[0, 0.22, 0]}>
              <boxGeometry args={[0.5, 0.42, 0.36]} />
              {metalMat('steelDark')}
            </mesh>
            <WarnBar position={[0, 0.46, 0]} size={[0.5, 0.05, 0.1]} />
          </group>
          {/* 通信桁架塔 + 桅灯 */}
          <group position={[1.35, 0.3, 1.15]}>
            <LatticeTower height={1.7} baseR={0.2} topR={0.08} />
            <AntennaMast position={[0, 1.72, 0]} height={0.5} dishes={1} />
          </group>
          <BlinkDot position={[0.7, 1.4, 0]} color="#ffd9a0" size={0.05} speed={1.2} />
        </>
      )}
    </group>
  )
}

/* ================================================================
 * 磁层护盾阵列（luna_shield, L1 巨构 · v1.0 太阳风暴/陨石雨对策）
 * 电影形象：双塔人工磁层发射器 + 塔间六边形能量幕 + 罩住基地的
 * 半球磁层光罩。完工后能量幕脉动、场线缓慢旋转（青蓝冷光），
 * 基座橙色警示条与红色航灯保持"重型工业设施"读感。
 * ================================================================ */
export function MagnetShieldArray({ facility, color }: ModelProps) {
  const { grow, done } = phaseInfo(facility)
  const curtainRef = useRef<THREE.MeshBasicMaterial>(null)
  const fieldRef = useRef<THREE.Group>(null)
  const domeRef = useRef<THREE.Group>(null)

  /** 塔间六边形场线（3 道环 + 6 根立柱，合并为单 mesh） */
  const fieldGeo = useMemo(() => {
    const segs: { from: [number, number, number]; to: [number, number, number]; radius: number }[] = []
    const R = 0.8
    for (const y of [0.62, 1.12, 1.62]) {
      for (let i = 0; i < 6; i++) {
        const a0 = (i / 6) * Math.PI * 2 + Math.PI / 6
        const a1 = ((i + 1) / 6) * Math.PI * 2 + Math.PI / 6
        segs.push({
          from: [Math.cos(a0) * R, y, Math.sin(a0) * R],
          to: [Math.cos(a1) * R, y, Math.sin(a1) * R],
          radius: 0.012,
        })
      }
    }
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + Math.PI / 6
      segs.push({
        from: [Math.cos(a) * R, 0.62, Math.sin(a) * R],
        to: [Math.cos(a) * R, 1.62, Math.sin(a) * R],
        radius: 0.012,
      })
    }
    return mergedRods(segs)
  }, [])

  /** 双塔发射光柱（合并为单 mesh，从发射器顶端射入磁层） */
  const beamGeo = useMemo(
    () =>
      mergedRods(
        [-1.15, 1.15].map((x) => ({
          from: [x, 1.75, 0] as [number, number, number],
          to: [x, 2.25, 0] as [number, number, number],
          radius: 0.016,
        })),
      ),
    [],
  )

  useFrame((s) => {
    const t = s.clock.elapsedTime
    if (curtainRef.current) curtainRef.current.opacity = 0.1 + 0.06 * Math.sin(t * 2.1)
    if (fieldRef.current) fieldRef.current.rotation.y = t * 0.22
    if (domeRef.current) domeRef.current.rotation.y = -t * 0.06
  })

  return (
    <group scale={[1, grow, 1]}>
      {/* 八角基座 + 装甲甲板 */}
      <mesh position={[0, 0.1, 0]}>
        <cylinderGeometry args={[1.5, 1.62, 0.2, 8]} />
        {steelMat()}
      </mesh>
      <mesh position={[0, 0.24, 0]}>
        <cylinderGeometry args={[1.3, 1.42, 0.1, 8]} />
        {armorMat(color, done, 0.3)}
      </mesh>
      {done && <Catwalk radius={1.34} y={0.32} postCount={14} railHeight={0.1} />}
      <WarnBar position={[0, 0.31, 1.18]} size={[2.0, 0.05, 0.06]} />
      {/* 双塔发射器 */}
      {[-1.15, 1.15].map((x, i) => (
        <group key={i} position={[x, 0.28, 0]}>
          <mesh position={[0, 0.9, 0]}>
            <cylinderGeometry args={[0.19, 0.3, 1.8, 10]} />
            {armorMat(color, done, 0.35)}
          </mesh>
          <SeamBand radius={0.27} y={0.9} height={1.6} count={6} width={0.04} depth={0.02} />
          <LatticeTower height={1.85} baseR={0.3} topR={0.16} />
          {done && (
            <>
              <mesh position={[0, 1.86, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                <torusGeometry args={[0.3, 0.026, 8, 24]} />
                <meshBasicMaterial color="#7fe9ff" transparent opacity={0.9} blending={THREE.AdditiveBlending} depthWrite={false} />
              </mesh>
              <mesh position={[0, 1.98, 0]}>
                <coneGeometry args={[0.12, 0.26, 8]} />
                <meshStandardMaterial
                  color="#8fa0b4"
                  metalness={0.85}
                  roughness={0.32}
                  emissive={new THREE.Color(color)}
                  emissiveIntensity={0.6}
                />
              </mesh>
            </>
          )}
          <BlinkDot position={[0, 1.72, 0.2]} color="#ff3b30" size={0.036} speed={2.4} />
        </group>
      ))}
      {/* 塔间六边形能量幕 + 场线（完工态） */}
      {done && (
        <group position={[0, 0.37, 0]}>
          <mesh position={[0, 1.12, 0]}>
            <cylinderGeometry args={[0.8, 0.8, 1.1, 6, 1, true]} />
            <meshBasicMaterial
              ref={curtainRef}
              color={color}
              transparent
              opacity={0.12}
              side={THREE.DoubleSide}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
            />
          </mesh>
          <group ref={fieldRef}>
            <mesh geometry={fieldGeo} raycast={() => null}>
              <meshBasicMaterial color="#7fe9ff" transparent opacity={0.55} blending={THREE.AdditiveBlending} depthWrite={false} />
            </mesh>
          </group>
          <mesh geometry={beamGeo} raycast={() => null}>
            <meshBasicMaterial color="#a8f0ff" transparent opacity={0.5} blending={THREE.AdditiveBlending} depthWrite={false} />
          </mesh>
        </group>
      )}
      {/* 半球磁层光罩：内层淡青光壳 + 旋转场线网格 */}
      {done && (
        <group ref={domeRef} position={[0, 0.2, 0]}>
          <mesh raycast={() => null}>
            <sphereGeometry args={[2.3, 32, 18, 0, Math.PI * 2, 0, Math.PI / 2]} />
            <meshBasicMaterial
              color={color}
              transparent
              opacity={0.055}
              side={THREE.DoubleSide}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
            />
          </mesh>
          <mesh raycast={() => null}>
            <sphereGeometry args={[2.31, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2]} />
            <meshBasicMaterial color="#4ad8ff" wireframe transparent opacity={0.12} blending={THREE.AdditiveBlending} depthWrite={false} />
          </mesh>
          <GlowRing radius={2.28} tube={0.018} color="#7fe9ff" y={0.02} opacity={0.5} />
        </group>
      )}
    </group>
  )
}

/* ================================================================
 * 减震基座（luna_dampener, L0 设施 · v1.0 月震对策）
 * 电影形象：宽大的八角配重基座 + 四条液压腿悬吊的装甲平台，
 * 完工后地面稳定环与四角航灯亮起（青蓝），腿部橙色警示块。
 * ================================================================ */
export function DampenerBase({ facility, color }: ModelProps) {
  const { grow, done } = phaseInfo(facility)

  /** 四条液压腿（合并）+ 活塞套筒（合并）：平台四角 → 基座四角 */
  const { legs, pistons } = useMemo(() => {
    const legs: { from: [number, number, number]; to: [number, number, number]; radius: number }[] = []
    const pistons: { from: [number, number, number]; to: [number, number, number]; radius: number }[] = []
    const corners: [number, number][] = [
      [0.72, 0.72],
      [-0.72, 0.72],
      [0.72, -0.72],
      [-0.72, -0.72],
    ]
    for (const [x, z] of corners) {
      const sx = Math.sign(x)
      const sz = Math.sign(z)
      const a: [number, number, number] = [sx * 1.16, 0.18, sz * 1.16]
      const b: [number, number, number] = [x, 0.82, z]
      legs.push({ from: a, to: b, radius: 0.048 })
      const lerp = (t: number): [number, number, number] => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
      pistons.push({ from: lerp(0.18), to: lerp(0.62), radius: 0.085 })
    }
    return { legs: mergedRods(legs), pistons: mergedRods(pistons) }
  }, [])

  return (
    <group scale={[1, grow, 1]}>
      {/* 八角配重基座 + 装甲甲板 */}
      <mesh position={[0, 0.11, 0]}>
        <cylinderGeometry args={[1.42, 1.55, 0.22, 8]} />
        {steelMat()}
      </mesh>
      <mesh position={[0, 0.26, 0]}>
        <cylinderGeometry args={[1.2, 1.34, 0.1, 8]} />
        {armorMat(color, done, 0.3)}
      </mesh>
      {/* 中央液压柱 */}
      <mesh position={[0, 0.5, 0]}>
        <cylinderGeometry args={[0.3, 0.42, 0.5, 10]} />
        {armorMat(color, done, 0.35)}
      </mesh>
      <SeamBand radius={0.34} y={0.5} height={0.4} count={8} width={0.03} depth={0.02} />
      {/* 液压腿 + 活塞套筒 */}
      <mesh geometry={legs} raycast={() => null}>
        {steelMat()}
      </mesh>
      <mesh geometry={pistons} raycast={() => null}>
        {metalMat('metal')}
      </mesh>
      {/* 悬吊装甲平台 */}
      <mesh position={[0, 0.84, 0]}>
        <boxGeometry args={[1.72, 0.14, 1.72]} />
        {armorMat(color, done, 0.4)}
      </mesh>
      <mesh position={[0, 0.94, 0]}>
        <boxGeometry args={[1.3, 0.06, 1.3]} />
        {metalMat('steelDark')}
      </mesh>
      {/* 平台角部橙色警示块 */}
      {([
        [0.82, 0.82],
        [-0.82, 0.82],
        [0.82, -0.82],
        [-0.82, -0.82],
      ] as [number, number][]).map(([x, z], i) => (
        <mesh key={i} position={[x, 0.94, z]}>
          <boxGeometry args={[0.16, 0.08, 0.16]} />
          {warnMat(0.5)}
        </mesh>
      ))}
      <WarnBar position={[0, 1.02, 0.6]} size={[0.8, 0.03, 0.03]} />
      {/* 完工：地面稳定发光环 + 航灯 */}
      {done && (
        <>
          <GlowRing radius={1.16} tube={0.035} color={color} y={0.05} opacity={0.75} />
          <GlowRing radius={0.72} tube={0.02} color="#7fe9ff" y={0.06} opacity={0.45} />
          <BlinkDot position={[0.82, 1.04, 0.82]} color="#7cc8ff" size={0.032} speed={1.3} />
          <BlinkDot position={[-0.82, 1.04, -0.82]} color="#7cc8ff" size={0.032} speed={1.5} />
        </>
      )}
    </group>
  )
}

/* ================================================================
 * 月壤仓储舱（luna_storage, L0 设施 · v1.0 容量建筑）
 * 电影形象：三只横卧加压圆筒罐 + 鞍座滑橇 + 顶部管汇 + 橙色
 * 警示环带 + 顶部红色航灯（完工后罐顶灯带亮起）。
 * ================================================================ */
export function StorageDepot({ facility, color }: ModelProps) {
  const { grow, done } = phaseInfo(facility)
  const TANKS = [-0.62, 0, 0.62]

  /** 滑橇 + 鞍座 + 端部检修平台（合并） */
  const frameGeo = useMemo(() => {
    const specs: BoxSpec[] = []
    specs.push({ p: [0, 0.07, 0.72], s: [2.2, 0.14, 0.16] })
    specs.push({ p: [0, 0.07, -0.72], s: [2.2, 0.14, 0.16] })
    for (const z of [-0.62, 0, 0.62]) {
      for (const x of [-0.62, 0.62]) specs.push({ p: [x, 0.26, z], s: [0.16, 0.34, 0.18] })
    }
    specs.push({ p: [0.98, 0.34, 0], s: [0.1, 0.6, 1.5] })
    return mergedBoxes(specs)
  }, [])

  /** 顶部管汇（合并圆管）：三罐集管 + 横向联络管 + 下料管 */
  const pipesGeo = useMemo(() => {
    const segs: { from: [number, number, number]; to: [number, number, number]; radius: number }[] = []
    for (const z of TANKS) segs.push({ from: [-0.86, 1.0, z], to: [0.86, 1.0, z], radius: 0.042 })
    for (const x of [-0.66, 0.66]) segs.push({ from: [x, 0.97, -0.62], to: [x, 0.97, 0.62], radius: 0.034 })
    segs.push({ from: [0.86, 1.0, 0.62], to: [1.02, 0.42, 0.62], radius: 0.042 })
    segs.push({ from: [0.86, 1.0, -0.62], to: [1.02, 0.42, -0.62], radius: 0.042 })
    return mergedRods(segs)
  }, [])

  return (
    <group scale={[1, grow, 1]}>
      {/* 底座滑橇 */}
      <mesh position={[0, 0.03, 0]}>
        <boxGeometry args={[2.35, 0.08, 1.9]} />
        {metalMat('steelDark')}
      </mesh>
      <mesh geometry={frameGeo} raycast={() => null}>
        {steelMat()}
      </mesh>
      {/* 三只横卧加压罐 */}
      {TANKS.map((z, i) => (
        <group key={i}>
          <mesh position={[0, 0.62, z]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.4, 0.4, 1.7, 18]} />
            {armorMat(color, done, 0.3)}
          </mesh>
          {/* 端盖与封头环 */}
          {[-0.86, 0.86].map((x, j) => (
            <mesh key={j} position={[x, 0.62, z]} rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[0.41, 0.41, 0.05, 18]} />
              {metalMat('steelDark')}
            </mesh>
          ))}
          {/* 罐身高密度装甲板蒙皮（横卧，轴线沿 x） */}
          {done && (
            <group position={[0, 0.62, z]}>
              <ArmorSkin
                axis="x"
                profile={[
                  [-0.8, 0.4],
                  [0.8, 0.4],
                ]}
                y0={-0.8}
                y1={0.8}
                rows={5}
                cols={12}
                gap={0.14}
                protrude={0.04}
                seed={600 + i * 83}
                glowColor={color}
              />
            </group>
          )}
          {/* 橙色警示环带 */}
          {done && (
            <mesh position={[0.5, 0.62, z]} rotation={[0, Math.PI / 2, 0]}>
              <torusGeometry args={[0.41, 0.036, 8, 24]} />
              {warnMat(0.6)}
            </mesh>
          )}
          {/* 罐顶发光灯带 */}
          {done && (
            <mesh position={[0, 1.01, z]}>
              <boxGeometry args={[1.6, 0.015, 0.03]} />
              <meshBasicMaterial color={color} transparent opacity={0.8} blending={THREE.AdditiveBlending} depthWrite={false} />
            </mesh>
          )}
        </group>
      ))}
      {/* 顶部管汇 */}
      <mesh geometry={pipesGeo} raycast={() => null}>
        <meshStandardMaterial {...surface('steelMid')} />
      </mesh>
      {/* 顶部航灯 + 罐顶警示块 */}
      {done && (
        <>
          <BlinkDot position={[-0.86, 1.12, 0.62]} color="#ff3b30" size={0.04} speed={2.2} />
          <BlinkDot position={[0.86, 1.12, -0.62]} color="#ff3b30" size={0.04} speed={2.6} />
          <BlinkDot position={[0, 1.1, 0]} color="#7cc8ff" size={0.032} speed={1.4} />
          <WarnBar position={[0.98, 0.66, 0]} size={[0.05, 0.05, 1.5]} />
        </>
      )}
    </group>
  )
}

/* ================================================================
 * 通用兜底模型（理论上全部建筑已精修，此处兜底防御）
 * ================================================================ */
function FallbackModel({ facility, color }: ModelProps) {
  const { grow, done } = phaseInfo(facility)
  const def = BUILDING_MAP[facility.defId]
  if (def.tier === 0) {
    return (
      <mesh scale={[1, grow, 1]}>
        <octahedronGeometry args={[0.62, 0]} />
        {bodyMat(color, done, 0.9)}
      </mesh>
    )
  }
  return (
    <group scale={[1, grow, 1]}>
      <mesh position={[0, 0.12, 0]}>
        <cylinderGeometry args={[0.85, 1.0, 0.24, 8]} />
        {metalMat('steelDark')}
      </mesh>
      <mesh position={[0, 1.25, 0]}>
        <cylinderGeometry args={[0.32, 0.5, 2.4, 8]} />
        {bodyMat(color, done, 0.6)}
      </mesh>
      <SeamBand radius={0.42} y={1.25} height={2.2} count={6} width={0.035} depth={0.02} />
      <mesh position={[0, 2.55, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.62, 0.05, 8, 32]} />
        <meshBasicMaterial color={color} transparent opacity={done ? 0.95 : 0.3} />
      </mesh>
    </group>
  )
}

/* ================================================================
 * 模型分发表：defId -> 模型组件（全部 21 种建筑）
 * ================================================================ */
export const MODEL_MAP: Record<string, ModelComponent> = {
  // —— 月球 L0 设施 ——
  luna_solar: withAccent(SolarBlanketArkRef, MODEL_ACCENTS.solar),
  /** 工坊成品（§29） */
  luna_battery: BatteryArk,
  /** 成品模型：SM_HabitatModule.glb（Blender 电影级·标准样板）（HabitatArk.tsx） */
  luna_habitat: HabitatArk,
  luna_drill: DrillArk,
  luna_printer: withAccent(MovieRegolithPrinterArk, MODEL_ACCENTS.printer),
  luna_storage: StorageArk,
  luna_dampener: withAccent(MovieDampenerBaseArk, MODEL_ACCENTS.dampener),
  luna_he3_refinery: He3RefineryArk,
  luna_turret: CiwsTurretArk,
  luna_drone: withAccent(InterceptorBayArkRef, MODEL_ACCENTS.interceptor),
  luna_substation: withAccent(SubstationRelayArkRef, MODEL_ACCENTS.substation),
  luna_relay: withAccent(MovieCargoRelayArk, MODEL_ACCENTS.relay),
  // —— 月球 L1 巨构 ——
  luna_excavator: ExcavatorArk,
  /** 成品模型：SM_MagnetShield.glb（Blender 电影级：双塔发射器 + 六边形场线幕）（WorkshopArks.tsx） */
  luna_shield: ShieldArk,
  luna_fusion: FusionArk,
  luna_massdriver: MassDriverArk,
  luna_shipyard: ShipyardArk,
  // —— 月球 L2 奇观 ——
  /** 成品模型：SM_DomeCity.glb（Blender 电影级：玻璃穹顶 + 内部暖光城市）（DomeArk.tsx） */
  luna_dome: DomeArk,
  luna_superconductor: SuperconductorArk,
  luna_engine: LunaEngineArk,
  // —— 地球 L0/L1 ——
  earth_underground: UndercityArk,
  earth_reactor: EarthReactorArk,
  earth_smelter: SmelterArk,
  earth_factory: FactoryArk,
  earth_cooling: CoolingArk,
  // —— 地球 L1/L2 巨构与奇观 ——
  /** 成品模型：SM_PlanetaryEngine.glb（电影原型复刻山体巨构）+ 光柱包装（EngineArk.tsx） */
  earth_engine: EngineArk,
  /** 成品模型：SM_SteeringEngine.glb（电影原型复刻斜塔 + 侧喷口）+ 切向喷流包装（SteeringArk.tsx） */
  earth_steering: SteeringArk,
  /** 成品模型：SM_SpaceElevator.glb（电影原型复刻基站 + 缆绳 + 天枢环站）+ 攀升舱巡航（ElevatorArk.tsx） */
  earth_elevator: ElevatorArk,
  earth_orbitalring: OrbitalRingArk,
  /** 参考图重建完整站体：48 段主环 + 内环 + 开放桁架 + 长脊柱 + 独立缓转（NavigatorStationModel.tsx） */
  earth_ark: NavigatorArk,
  // —— T2-23 比邻星内容（独立建模，不再借用领航员/电梯） ——
  earth_proxima_base: withAccent(ProximaBaseArkRef, MODEL_ACCENTS.proxima),
  earth_proxima_array: withAccent(FusionArrayArkRef, MODEL_ACCENTS.fusion),
  proxima_gateway: GatewayArk,
  proxima_pantheon: withAccent(MovieLumenPantheonArk, MODEL_ACCENTS.pantheon),
}

/** 取某设施对应的模型组件（兜底防御）
 *
 * 2026-11-07：月面设施在这里统一套一层 `<group scale={MODEL_VISUAL_SCALE}>`。
 * 放在 `modelFor` 而不是 `FacilityMarkers` 里，有两个理由：
 *   1. 渲染入口只有这一个，所有调用方（设施标记 / 建造预览 / 工坊展示）自动同倍率；
 *   2. `FacilityMarkers.tsx` 正被并行会话重构，把缩放写在那里会被覆盖掉。
 * 组件按 defId 缓存，避免每次 render 生成新组件导致 React 整棵子树重挂载。
 */
const scaledModelCache = new Map<string, ModelComponent>()

export function modelFor(facility: Facility): ModelComponent {
  const id = facility.defId
  // 建筑级高模样板：登记在 USER_HIRES_BUILDING_BINDINGS 里的建筑直接接管外观；
  // 未登记/关闭时继续走 MODEL_MAP，不影响其余 6 座待接入建筑。
  if (userHiresBuildingFor(id)) return UserHiresBuilding
  const k = MODEL_VISUAL_SCALE[id] ?? 1
  if (k === 1) return MODEL_MAP[id] ?? FallbackModel

  const cached = scaledModelCache.get(id)
  if (cached) return cached

  const Base = MODEL_MAP[id] ?? FallbackModel
  const Scaled: ModelComponent = (props) => (
    <group scale={k}>
      <Base {...props} />
    </group>
  )
  scaledModelCache.set(id, Scaled)
  return Scaled
}

/** 各模型的名称标签锚点高度（供 FacilityMarkers 定位标签） */
export const MODEL_LABEL_Y: Record<string, number> = {
  luna_solar: 2.8,
  luna_battery: 1.2,
  luna_habitat: 1.6,
  luna_drill: 2.2,
  luna_printer: 2.2,
  luna_storage: 1.8,
  luna_dampener: 2.2,
  luna_he3_refinery: 3.8,
  luna_turret: 2.2,
  luna_drone: 2.2,
  luna_substation: 2.8,
  luna_relay: 2.2,
  luna_excavator: 4.0,
  luna_shield: 3.6,
  luna_fusion: 3.0,
  luna_massdriver: 3.4,
  luna_shipyard: 3.0,
  luna_dome: 2.6,
  luna_superconductor: 1.2,
  luna_engine: 5.0,
  earth_underground: 2.3,
  earth_reactor: 2.9,
  earth_smelter: 2.5,
  earth_factory: 2.4,
  earth_cooling: 3.1,
  earth_engine: 21,
  earth_steering: 6.0,
  earth_elevator: 13,
  earth_orbitalring: 2.0,
  earth_ark: 6.0,
  earth_proxima_base: 3.4,
  earth_proxima_array: 3.4,
  proxima_gateway: 4.0,
  proxima_pantheon: 3.3,
}

/**
 * 月面设施的视觉放大倍率（2026-11-07 巨物化改造）
 * ----------------------------------------------------------------
 * 原模型是「微缩沙盘」尺度：居住舱 2.4m 长 × 1.6m 高（比玩家眼高 1.65m 还矮），
 * 穹顶城市 4.2m 宽，质量加速器 5.2m —— 玩家走进去像儿童乐园，不是重工业基地。
 *
 * 做法：`FacilityMarkers` 在 `MarkerShape` 外层统一套 `<group scale={k}>`，
 * 不改 20 个模型组件内部的任何尺寸常量；`size` 同步放大后，
 * 视觉占地与建造占地一致，碰撞体由 FirstPersonController 的 OBB 按 size 派生。
 *
 * 只作用于月面（地球是微缩比例，1 单位≈7.5m，不能套）。
 */
export const MODEL_VISUAL_SCALE: Record<string, number> = {
  luna_solar: 2.3,          // 3.1m 直径 → 7.1m 光伏阵列
  luna_battery: 2.4,        // 1.2m → 2.9m 储能块
  luna_habitat: 3.2,        // 1.6m 高 → 5.1m；长 2.4m → 7.7m
  luna_drill: 2.4,
  luna_printer: 2.4,        // 2.5m 宽 → 6m 打印龙门
  luna_storage: 3.0,
  luna_dampener: 1.6,       // 2.8m 八腿平台 → 4.5m
  luna_excavator: 3.0,      // 斗轮采矿场 ≈ 9m
  luna_he3_refinery: 2.6,
  luna_turret: 2.6,         // 近防炮塔 ≈ 3.1m
  luna_drone: 2.2,          // 3.3m 三机位机库 → 7.3m
  luna_substation: 1.4,     // 1×1 变电站 ≈ 3.9m，和玩家肩高拉开
  luna_relay: 1.6,          // 1×1 货运中继 ≈ 3.4m 龙门吊
  luna_shield: 3.4,         // 磁层护盾双塔 ≈ 12m
  luna_fusion: 2.8,         // 托卡马克 ≈ 8.4m
  luna_massdriver: 3.2,     // 5.2m → 16.6m 加速器段
  luna_shipyard: 3.0,
  luna_dome: 3.6,           // 4.2×3.4m → 15×12m 穹顶
  luna_superconductor: 2.4,
  luna_engine: 3.4,         // 护航发动机 ≈ 10m
}

/** 取某设施模型的视觉倍率（地球设施恒为 1） */
export function visualScaleFor(defId: string): number {
  return MODEL_VISUAL_SCALE[defId] ?? 1
}
