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
 * 落点：工业区东侧开阔带（x≥110，避开 lunaBaseLayout 货架排版与既有地标），
 * 形成「采矿场（北）→ 运输公路 → 储运站/打印站（南）」的合理物流动线。
 */
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { useGame } from '../store/useStore'
import { He3Excavator, IceDrill, RegolithPrinter, StorageDepot } from './models/Models'
import MiningHauler from './models/MiningHauler'
import { walkGroundLuna } from './terrainMath'
import { collisionRegistry } from './collisionRegistry'
import { BlinkDot, brightColor, mergedBoxes, mergedRods, type BoxSpec } from './models/Greebles'
import DustTrail from './luna/DustTrail'
import { BUILDING_MAP } from '../game/constants'
import { isCompletedFacility } from '../game/workforce'
import type { Facility } from '../game/types'

/** 采矿场中心（矿区北缘），运矿车装矿点 */
const MINE_BAY: [number, number] = [118, 17]
/** 储运站（矿区南缘），卸矿点 */
const STORAGE: [number, number] = [114, 4]

/** 矿区内放置的采矿机（含 1 台冰钻），坐标 + 朝向 + 视觉放大倍率 */
const RIGS: {
  kind: 'excavator' | 'drill'
  pos: [number, number]
  rotY: number
  s: number
}[] = [
  { kind: 'excavator', pos: [120, 30], rotY: 0.3, s: 1.6 },
  { kind: 'excavator', pos: [129, 37], rotY: -0.5, s: 1.5 },
  { kind: 'excavator', pos: [112, 39], rotY: 0.9, s: 1.7 },
  { kind: 'drill', pos: [125, 23], rotY: 0.2, s: 1.5 },
]

/** 储运/加工建筑（矿区南缘，邻近运矿终点） */
const PROCESSORS: { kind: 'storage' | 'printer'; pos: [number, number]; rotY: number; s: number }[] = [
  { kind: 'storage', pos: [116, 2], rotY: -0.2, s: 1.5 },
  { kind: 'printer', pos: [110, 8], rotY: 0.1, s: 1.5 },
]

const MAX_CARRIERS = 3

/** 运矿车环路（装矿点 → 公路 → 储运站 → 公路 → 回到装矿点） */
const CARRIER_PATH: [number, number][] = [
  MINE_BAY,
  [118, 9],
  STORAGE,
  [118, 9],
]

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

/** 运矿公路（深色带 + 中央虚线），连接采矿场与储运站 */
function HaulRoad() {
  const geo = useMemo(() => {
    const specs: BoxSpec[] = []
    // 主路带
    const a = MINE_BAY
    const b: [number, number] = [118, 9]
    const c = STORAGE
    const segs: { from: [number, number, number]; to: [number, number, number]; radius: number }[] = [
      { from: [a[0], walkGroundLuna(a[0], a[1]) + 0.06, a[1]], to: [b[0], walkGroundLuna(b[0], b[1]) + 0.06, b[1]], radius: 2.6 },
      { from: [b[0], walkGroundLuna(b[0], b[1]) + 0.06, b[1]], to: [c[0], walkGroundLuna(c[0], c[1]) + 0.06, c[1]], radius: 2.6 },
    ]
    // 中央虚线
    for (const seg of segs) {
      const dx = seg.to[0] - seg.from[0]
      const dz = seg.to[2] - seg.from[2]
      const len = Math.hypot(dx, dz)
      const n = Math.floor(len / 2.2)
      for (let i = 0; i < n; i++) {
        const t = i / n + 0.02
        specs.push({
          p: [seg.from[0] + dx * t, seg.from[1] + 0.04, seg.from[2] + dz * t],
          s: [0.22, 0.02, 0.9],
        })
      }
    }
    return { road: mergedRods(segs), dash: mergedBoxes(specs) }
  }, [])
  return (
    <group raycast={() => null}>
      <mesh geometry={geo.road}>
        <meshStandardMaterial color="#2c333b" metalness={0.4} roughness={0.92} />
      </mesh>
      <mesh geometry={geo.dash}>
        <meshBasicMaterial color={brightColor('#ffd9a0', 1.4)} transparent opacity={0.5} />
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
