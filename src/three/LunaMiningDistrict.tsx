/**
 * 月球基地 · 采矿与矿石储运区（自动化，逻辑联动经济）
 * ================================================================
 * 设计目标（用户 2026-11-11 指令）：
 *   ① 按 1:1 电影尺度补齐「采矿机器 + 自动化运矿车」，位置合理；
 *   ② 逻辑合理 —— 不另起一套经济，而是**镜像真实经济状态**：
 *      · 已完工的月面 mining 类设施数 → 活跃采矿机数量（≤ 放置数）；
 *      · `luna_auto_drone`（T3 无人采矿科技）→ 产能倍率，明显提升活跃度；
 *      · 未完工（idle）的采矿机显示灰白半透 + 斗轮停转（复用 He3Excavator 的
 *        phaseInfo：done=false 即闲置态），完工/激活则彩色 + 斗轮旋转。
 *   这样装饰矿区与玩家建造-科技进度同呼吸，且不与 engine 的逐 tick 产出重复计数。
 *
 * 复用（与玩家建造设施同一套视觉，外观 100% 一致）：
 *   · He3Excavator / IceDrill / RegolithPrinter / StorageDepot（Models.tsx 导出）
 *   · 运矿车用电影还原 SM_Carrier.glb（10m  haul truck），沿矿场→储运站循环行驶，
 *     去程载矿箱、回程空载，频次与产量挂钩。
 *
 * 落点（阶段 AZ 总平面规划）：**自动采矿区**（x 46..104 / z 54..104）——全部坐标来自
 * `LUNA_MINING`（单一真相源）：采矿机 4 台在北（z≈80–97），储运站/打印站在南（z≈63–64），
 * 运矿公路沿 x=64 直线连接「采矿场（北）→ 运输公路 → 储运站（南）」。
 */
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { useGame } from '../store/useStore'
import { He3Excavator, IceDrill, RegolithPrinter, StorageDepot } from './models/Models'
import MiningHauler from './models/MiningHauler'
import { walkGroundLuna } from './terrainMath'
import { collisionRegistry } from './collisionRegistry'
import { BlinkDot, brightColor, mergedBoxes, type BoxSpec } from './models/Greebles'
import DustTrail from './luna/DustTrail'
import { BUILDING_MAP } from '../game/constants'
import { isCompletedFacility } from '../game/workforce'
import type { Facility } from '../game/types'
import { LUNA_MINING } from './lunaBaseLayout'
import { buildRibbonGeometry } from './lunaRibbon'

/** 采矿场（矿区北端），运矿车装矿点（AZ：坐标统一来自 LUNA_MINING） */
const MINE_BAY = LUNA_MINING.bay
/** 储运站（矿区南端），卸矿点 */
const STORAGE = LUNA_MINING.storage

/** 矿区内放置的采矿机（含 1 台冰钻），坐标 + 朝向 + 视觉放大倍率 */
const RIGS = LUNA_MINING.rigs

/** 储运/加工建筑（矿区南缘，邻近运矿终点） */
const PROCESSORS = LUNA_MINING.processors

const MAX_CARRIERS = 3

/** 运矿车环路（装矿点 → 公路中继 → 储运站 → 中继 → 回到装矿点） */
const CARRIER_PATH = LUNA_MINING.carrierPath

/** 运矿公路线形（x=64 直线：装矿点 → 中继 → 储运站） */
const ROAD_LINE: [number, number][] = [MINE_BAY, LUNA_MINING.mid, STORAGE]

/** 合成设施对象（仅供装饰件复用 He3Excavator 等组件的 phaseInfo 逻辑） */
function decFacility(defId: string, done: boolean): Facility {
  return {
    uid: `dec-${defId}-${done ? 'on' : 'off'}`,
    defId,
    planet: 'luna',
    gx: 0,
    gy: 0,
    level: 1,
    phase: done ? 99 : 0,
    active: true,
  } as Facility
}

/** 从真实经济状态推导矿区活跃度（与玩家建造/科技同呼吸） */
function useMiningLogic() {
  const facilities = useGame((s) => s.facilities)
  const unlocked = useGame((s) => s.techTree.unlockedTechs)
  return useMemo(() => {
    const miningBuilt = facilities.filter(
      (f) =>
        f.planet === 'luna' &&
        isCompletedFacility(f) &&
        BUILDING_MAP[f.defId]?.category === 'mining',
    ).length
    const autoDrone = unlocked.includes('luna_auto_drone')
    // 基线 1 台始终作业（基地预置产能，保证场景有活力）；
    // 每多 1 座完工采矿设施 +1，解锁无人采矿科技再 +1，封顶放置数。
    const rigsActive = Math.min(RIGS.length, 1 + miningBuilt + (autoDrone ? 1 : 0))
    // 运矿车：基线 1 台，产量越高车越多、跑得越快、载得越满
    const carriers = Math.min(MAX_CARRIERS, 1 + Math.floor(miningBuilt / 1) + (autoDrone ? 1 : 0))
    const throughput = (autoDrone ? 1.6 : 1) * (1 + miningBuilt * 0.35)
    return { miningBuilt, autoDrone, rigsActive, carriers, throughput }
  }, [facilities, unlocked])
}

/** 单个采矿机（复用官方 He3Excavator / IceDrill；done 控制闲置↔作业视觉） */
function Rig({ defId, done, pos, rotY, s, accent }: {
  defId: string
  done: boolean
  pos: [number, number]
  rotY: number
  s: number
  accent: string
}) {
  const y = walkGroundLuna(pos[0], pos[1])
  const Model = defId === 'luna_drill' ? IceDrill : He3Excavator
  return (
    <group position={[pos[0], y, pos[1]]} rotation={[0, rotY, 0]} scale={s}>
      <Model facility={decFacility(defId, done)} color={accent} />
      {/* 作业态绿灯 / 闲置态琥珀灯：直观的逻辑指示 */}
      <BlinkDot position={[0, 4.4 * s, 0]} color={done ? '#39ff9e' : '#ffb24a'} size={0.12 * s} speed={done ? 3.2 : 1.2} />
    </group>
  )
}

/** 单个储运/加工建筑（复用官方 StorageDepot / RegolithPrinter） */
function Processor({ kind, pos, rotY, s }: {
  kind: 'storage' | 'printer'
  pos: [number, number]
  rotY: number
  s: number
}) {
  const y = walkGroundLuna(pos[0], pos[1])
  const Model = kind === 'storage' ? StorageDepot : RegolithPrinter
  return (
    <group position={[pos[0], y, pos[1]]} rotation={[0, rotY, 0]} scale={s}>
      <Model facility={decFacility(kind === 'storage' ? 'luna_storage' : 'luna_printer', true)} color="#ff8a3c" />
    </group>
  )
}

/** 运矿公路（贴地带状路面 + 轮迹磨耗顶点色 + 中央虚线），连接采矿场与储运站 */
function HaulRoad() {
  const geo = useMemo(() => {
    const road = buildRibbonGeometry(ROAD_LINE, walkGroundLuna, { halfWidth: 2.6, yOffset: 0.07, closed: false, maxSeg: 2, wear: true })
    // 中央虚线（2.2m 间距 / 0.9m 线），沿弧长等距布设并逐段对齐切线
    const specs: BoxSpec[] = []
    let acc = 0
    let next = 1.3
    const SPACING = 2.2
    for (let i = 0; i < ROAD_LINE.length - 1; i++) {
      const a = ROAD_LINE[i]
      const b = ROAD_LINE[i + 1]
      const dx = b[0] - a[0]
      const dz = b[1] - a[1]
      const segLen = Math.hypot(dx, dz)
      if (segLen < 0.05) continue
      const ang = Math.atan2(dx, dz)
      while (next <= acc + segLen) {
        const t = (next - acc) / segLen
        const x = a[0] + dx * t
        const z = a[1] + dz * t
        specs.push({ p: [x, walkGroundLuna(x, z) + 0.1, z], s: [0.22, 0.02, 0.9], r: [0, ang, 0] })
        next += SPACING
      }
      acc += segLen
    }
    return { road, dash: mergedBoxes(specs) }
  }, [])
  return (
    <group raycast={() => null}>
      <mesh geometry={geo.road} receiveShadow>
        <meshStandardMaterial
          color="#2c333b"
          metalness={0.35}
          roughness={0.94}
          vertexColors
          polygonOffset
          polygonOffsetFactor={-2}
          polygonOffsetUnits={-2}
        />
      </mesh>
      <mesh geometry={geo.dash}>
        <meshBasicMaterial color={brightColor('#ffd9a0', 1.4)} transparent opacity={0.5} polygonOffset polygonOffsetFactor={-4} polygonOffsetUnits={-4} />
      </mesh>
    </group>
  )
}

/** 自动运矿车（代码原生 MiningHauler，沿环路行驶；去程载矿、回程空载） */
function CarrierRig({
  offset,
  speed,
  loadScale,
}: {
  offset: number
  speed: number
  loadScale: number
}) {
  const groupRef = useRef<THREE.Group>(null)
  const containerRef = useRef<THREE.Mesh>(null)

  useFrame((state) => {
    const g = groupRef.current
    if (!g) return
    const t = (state.clock.elapsedTime * speed + offset) % 1
    const segCount = CARRIER_PATH.length - 1
    const fp = t * segCount
    const si = Math.min(segCount - 1, Math.floor(fp))
    const lt = fp - si
    const p0 = CARRIER_PATH[si]
    const p1 = CARRIER_PATH[si + 1]
    const x = p0[0] + (p1[0] - p0[0]) * lt
    const z = p0[1] + (p1[1] - p0[1]) * lt
    const y = walkGroundLuna(x, z)
    const heading = Math.atan2(p1[0] - p0[0], p1[1] - p0[1])
    g.position.set(x, y, z)
    // 平滑转向
    const cur = g.rotation.y
    let diff = heading - cur
    while (diff > Math.PI) diff -= Math.PI * 2
    while (diff < -Math.PI) diff += Math.PI * 2
    g.rotation.y = cur + diff * 0.15
    // 去程（偶数段：装矿点→储运站）载矿；回程（奇数段）空载
    if (containerRef.current) containerRef.current.visible = si % 2 === 0
  })

  return (
    <group ref={groupRef}>
      <MiningHauler rolling rollSpeed={2.2} />
      {/* 矿石：去程载矿、回程空载，由 useFrame 按路段切换可见性 */}
      <mesh ref={containerRef} position={[0, 2.35, -1.55]} scale={loadScale} castShadow raycast={() => null}>
        <dodecahedronGeometry args={[0.95, 1]} />
        <meshStandardMaterial color="#6e5940" metalness={0.15} roughness={0.92} />
      </mesh>
      {/* G13 运矿车扬尘：车尾（-Z）低速尾迹，随车速变透明，远距隐藏 */}
      <DustTrail anchor={[0, 0.4, -5.2]} drift={[0, 0, -1]} label="carrier-dust" />
    </group>
  )
}

export default function LunaMiningDistrict() {
  const { rigsActive, carriers, throughput } = useMiningLogic()

  // 静态碰撞足迹：玩家第一人称不穿模（采矿机/储运站体积较大）
  useEffect(() => {
    const regs: { id: string; x: number; z: number; r: number }[] = []
    RIGS.forEach((r, i) => regs.push({ id: `mining-rig-${i}`, x: r.pos[0], z: r.pos[1], r: 6 }))
    PROCESSORS.forEach((p, i) => regs.push({ id: `mining-proc-${i}`, x: p.pos[0], z: p.pos[1], r: p.kind === 'storage' ? 8 : 6 }))
    regs.forEach((c) => collisionRegistry.register({ id: c.id, x: c.x, z: c.z, r: c.r }))
    return () => regs.forEach((c) => collisionRegistry.unregister(c.id))
  }, [])

  const carrierSpeed = 0.05 * throughput
  const carrierLoad = Math.min(1.8, 0.9 + throughput * 0.18)

  return (
    <group name="luna-mining-district">
      <HaulRoad />

      {/* 采矿机：前 rigsActive 台作业（彩色+斗轮转），其余闲置（灰白半透） */}
      {RIGS.map((r, i) => (
        <Rig
          key={`rig-${i}`}
          defId={r.kind === 'drill' ? 'luna_drill' : 'luna_excavator'}
          done={i < rigsActive}
          pos={r.pos}
          rotY={r.rotY}
          s={r.s}
          accent="#ff8a3c"
        />
      ))}

      {/* 储运/加工建筑 */}
      {PROCESSORS.map((p, i) => (
        <Processor key={`proc-${i}`} kind={p.kind} pos={p.pos} rotY={p.rotY} s={p.s} />
      ))}

      {/* 自动化运矿车：环路循环，数量/速度/载货随产量提升 */}
      {Array.from({ length: carriers }).map((_, i) => (
        <CarrierRig key={`carrier-${i}`} offset={i / Math.max(1, carriers)} speed={carrierSpeed} loadScale={carrierLoad} />
      ))}
    </group>
  )
}
