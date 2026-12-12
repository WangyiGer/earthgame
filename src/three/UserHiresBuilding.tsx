import { Suspense, useContext, useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { useFrame, useThree } from '@react-three/fiber'
import type { Facility } from '../game/types'
import { BUILDING_MAP } from '../game/constants'
import HiresModel, { type NormBox } from './HiresModel'
import { InShowroomContext } from './models/GlbArkFactory'
import MassDriverTrack from './models/MassDriverTrack'
import { userHiresForBuilding } from './user-hires-assets'
import {
  userHiresBuildingAsset,
  userHiresBuildingFor,
  type UserHiresBuildingBinding,
} from './user-hires-buildings'
import {
  planHiresBudget,
  DEFAULT_HIRES_BUDGET,
  HIRES_HIGH_TRIS,
  type HiresBudgetCandidate,
  type HiresBudgetConfig,
  type HiresBudgetVerdict,
  type HiresDemoteReason,
} from './hiresBudget'

interface UserHiresBuildingProps {
  facility: Facility
  color: string
}

const DISTANCE_CHECK_MS = 260
const GROW_MIN = 0.08

function phaseOf(facility: Facility) {
  const def = BUILDING_MAP[facility.defId]
  const total = Math.max(1, def?.phases ?? 1)
  const done = facility.phase >= total
  return {
    total,
    done,
    grow: done ? 1 : Math.max(GROW_MIN, facility.phase / total),
  }
}

type BudgetVerdictLabel = 'promote' | 'keep' | 'demote' | 'standby'

interface HiresDebugRecord {
  uid: string
  defId: string
  assetId: string
  targetSize: number
  rotY: number
  phase: number
  totalPhases: number
  done: boolean
  distance: number
  highRequested: boolean
  highReady: boolean
  variant: 'low' | 'high-loading' | 'high'
  size?: NormBox
  /** 全局预算对本座的裁决标签（DEV 调试用，不影响既有 variant 语义） */
  budgetVerdict?: BudgetVerdictLabel
  /** 未被全局预算放行的原因（DEV 调试用） */
  budgetReason?: HiresDemoteReason | null
}

/**
 * 全局候选注册表：每座组件在自己的 260ms 节流 tick 上写入一条候选，
 * 纯函数 `planHiresBudget` 据此做全局裁决。模块级 Map，不进 React 状态，
 * 避免每帧重渲染；卸载时删除对应条目。
 */
const hiresRegistry = new Map<string, HiresBudgetCandidate>()

interface BudgetBuildingSnapshot {
  uid: string
  defId: string
  distance: number
  wantsHigh: boolean
  high: boolean
  reason: HiresDemoteReason | null
}

interface HiresBudgetSnapshot {
  config: HiresBudgetConfig
  activeHighCount: number
  activeHighTris: number
  activeHigh: string[]
  promote: string[]
  demote: string[]
  buildings: BudgetBuildingSnapshot[]
}

/** DEV 只读快照：全局预算占用与每座裁决原因（生产构建随 DEV 分支摇树移除） */
function publishBudgetSnapshot(verdict: HiresBudgetVerdict) {
  if (!import.meta.env.DEV) return
  const w = window as unknown as { __hiresBudget?: HiresBudgetSnapshot }
  const activeSet = new Set(verdict.activeHigh)
  w.__hiresBudget = {
    config: DEFAULT_HIRES_BUDGET,
    activeHighCount: verdict.activeHighCount,
    activeHighTris: verdict.activeHighTris,
    activeHigh: verdict.activeHigh,
    promote: verdict.promote,
    demote: verdict.demote,
    buildings: [...hiresRegistry.values()]
      .slice()
      .sort((a, b) => a.uid.localeCompare(b.uid))
      .map((e) => ({
        uid: e.uid,
        defId: e.defId,
        distance: +e.distance.toFixed(2),
        wantsHigh: e.wantsHigh,
        high: activeSet.has(e.uid),
        reason: verdict.reasons[e.uid] ?? null,
      })),
  }
}

function UserHiresBuildingBody({
  facility,
  binding,
}: {
  facility: Facility
  binding: UserHiresBuildingBinding
}) {
  const def = BUILDING_MAP[facility.defId]
  const base = userHiresForBuilding(facility.defId)
  const lowAsset = useMemo(() => userHiresBuildingAsset(facility.defId, 'low'), [facility.defId])
  const highAsset = useMemo(() => userHiresBuildingAsset(facility.defId, 'high'), [facility.defId])
  const groupRef = useRef<THREE.Group>(null)
  const lastCheck = useRef(0)
  const lastDistance = useRef(0)
  const highRef = useRef(false)
  const lastBudgetVerdict = useRef<BudgetVerdictLabel>('standby')
  const lastBudgetReason = useRef<HiresDemoteReason | null>(null)
  const camera = useThree((s) => s.camera)
  const inShowroom = useContext(InShowroomContext)
  const worldCamera = useMemo(() => new THREE.Vector3(), [])
  const worldGroup = useMemo(() => new THREE.Vector3(), [])
  const [highRequested, setHighRequested] = useState(false)
  const [highReady, setHighReady] = useState(false)
  const phase = phaseOf(facility)
  const ghost = !phase.done
  const debugKey = facility.uid

  useEffect(() => {
    if (!import.meta.env.DEV) return
    const map = ((window as unknown as { __userHiresBuildings?: Record<string, HiresDebugRecord> })
      .__userHiresBuildings ??= {})
    return () => {
      delete map[debugKey]
      hiresRegistry.delete(debugKey)
    }
  }, [debugKey])

  const publishDebug = (
    distance: number,
    budgetVerdict: BudgetVerdictLabel,
    budgetReason: HiresDemoteReason | null,
  ) => {
    if (!import.meta.env.DEV) return
    const map = ((window as unknown as { __userHiresBuildings?: Record<string, HiresDebugRecord> })
      .__userHiresBuildings ??= {})
    map[debugKey] = {
      uid: facility.uid,
      defId: facility.defId,
      assetId: binding.assetId,
      targetSize: binding.targetSize,
      rotY: binding.rotY ?? 0,
      phase: facility.phase,
      totalPhases: phase.total,
      done: phase.done,
      distance: +distance.toFixed(2),
      highRequested,
      highReady,
      variant: highRequested && highReady ? 'high' : highRequested ? 'high-loading' : 'low',
      budgetVerdict,
      budgetReason,
    }
  }

  const setVariant = (next: boolean) => {
    if (highRef.current === next) return
    highRef.current = next
    setHighRequested(next)
    setHighReady(false)
  }

  useFrame(() => {
    const now = performance.now()
    if (now - lastCheck.current < DISTANCE_CHECK_MS) return
    lastCheck.current = now
    const group = groupRef.current
    if (!group) return
    camera.getWorldPosition(worldCamera)
    group.getWorldPosition(worldGroup)
    const distance = worldCamera.distanceTo(worldGroup)
    lastDistance.current = distance

    // 单座迟滞：仍在高模态时用退出距离 44m（u05 46m），未升高时用进入距离 34m（u05 36m）。
    // 这里只产出"想不想升高"的本地意愿，最终挂高模与否交全局预算裁决。
    const wantsHigh = highRef.current
      ? distance <= binding.highExitDistance
      : distance <= binding.highDistance

    hiresRegistry.set(debugKey, {
      uid: debugKey,
      defId: facility.defId,
      distance,
      highTris: HIRES_HIGH_TRIS[facility.defId] ?? 0,
      wantsHigh,
      currentlyHigh: highRef.current,
    })

    const verdict = planHiresBudget([...hiresRegistry.values()], DEFAULT_HIRES_BUDGET)
    const wasHigh = highRef.current
    const admitted = verdict.activeHigh.includes(debugKey)
    const budgetVerdict: BudgetVerdictLabel = admitted
      ? wasHigh
        ? 'keep'
        : 'promote'
      : wasHigh
        ? 'demote'
        : 'standby'
    lastBudgetVerdict.current = budgetVerdict
    lastBudgetReason.current = verdict.reasons[debugKey] ?? null
    setVariant(admitted)
    publishDebug(distance, budgetVerdict, lastBudgetReason.current)
    publishBudgetSnapshot(verdict)
  })

  if (!def || !base || !lowAsset || !highAsset) return null

  return (
    <group
      ref={groupRef}
      name={`uhires-building-${facility.defId}-${facility.uid}`}
      userData={{
        defId: facility.defId,
        hiresAsset: base.id,
        buildingHires: true,
        targetSize: binding.targetSize,
      }}
    >
      <group
        position={[0, binding.offsetY, 0]}
        rotation={[binding.rotX ?? 0, binding.rotY ?? 0, binding.rotZ ?? 0]}
      >
        {!inShowroom && facility.defId === 'luna_massdriver' ? (
          <MassDriverTrack done={phase.done} />
        ) : null}
        <group scale={[1, phase.grow, 1]}>
          <Suspense
            fallback={lowAsset ? <HiresModel asset={lowAsset} ghost={ghost} /> : null}
          >
            {highRequested && highAsset ? (
              <HiresModel
                asset={highAsset}
                ghost={ghost}
                onReady={() => {
                  setHighReady(true)
                  publishDebug(lastDistance.current, lastBudgetVerdict.current, lastBudgetReason.current)
                }}
              />
            ) : lowAsset ? (
              <HiresModel asset={lowAsset} ghost={ghost} />
            ) : null}
          </Suspense>
        </group>
      </group>
    </group>
  )
}

export default function UserHiresBuilding({ facility }: UserHiresBuildingProps) {
  const binding = userHiresBuildingFor(facility.defId)
  if (!binding) return <group />
  return <UserHiresBuildingBody facility={facility} binding={binding} />
}
