import { useEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { useGame } from '../store/useStore'
import { aimRangeFor, pickShape, rayHitShape, sameAimTarget, type AimRay, type AimShape, type AimTarget } from '../game/aimShapes'
import { facilityRefs } from './facility/facilityRegistry'
import { aimTargetRefs } from './facility/aimTargetRegistry'
import { collectInteractRoots, interactLabelFor } from './facility/interactRoots'
import { LUNA_AIM_SHAPES, PORT_AIM_SHAPES } from './aimStaticTargets'

/**
 * 准星信息探测（第一人称）
 * ==================================================================
 * 玩家在步行态把准星对准建筑模型时，找出「准星射线最近命中的那个目标」，
 * 把结果写进 store（`aimInfo`），由 AimInfoPanel 显示信息。
 *
 * 四类目标统一取最近命中，互不混淆：
 *   ① 港区/UEG 建筑：布局包围体解析求交（零场景图开销）；
 *   ② 登记了 Object3D 的静态模型（发射场火箭 / 脐带塔）：真实网格 raycast；
 *   ③ 设施模型：真实网格 raycast（精确到三角面）；
 *   ④ 挂了 interactLabel 的静态模型（登月火箭、G9、货运底盘…）：真实网格 raycast，
 *      标签口径与 WalkInteractProbe 完全一致，信息来自 ui/interactCatalog。
 *
 * 性能与不干扰原则：
 *   · 每 120ms 才探测一次（不是每帧），且只在步行态运行；
 *   · 网格目标先做「距离 + 视线锥」预筛，包围半径按对象缓存（5s 刷新）；
 *   · interactLabel 根每 1s 重新收集一次（不是每周期全量 traverse）；
 *   · 只在目标变化时写 store（一次 setState），不产生每帧重渲染；
 *   · 纯读相机与场景，不接管输入、不改相机、不动指针锁，不影响移动与视角。
 */
const PROBE_INTERVAL = 0.12
/** 准星 = 屏幕中心 */
const CENTER_NDC = new THREE.Vector2(0, 0)
/** 视线锥预筛：目标中心与准星方向夹角过大时跳过网格检测（方向余弦） */
const CONE_COS = 0.35
/** 包围半径缓存有效期（秒）：施工中设施会长大，定期重算 */
const RADIUS_TTL = 5
/** interactLabel 根的重新收集周期（秒） */
const ROOTS_TTL = 1

interface RadiusEntry {
  radius: number
  at: number
}

export default function AimInfoProbe() {
  const camera = useThree((s) => s.camera)
  const scene = useThree((s) => s.scene)
  const raycaster = useRef(new THREE.Raycaster())
  const center = useRef(new THREE.Vector3())
  const toTarget = useRef(new THREE.Vector3())
  const box = useRef(new THREE.Box3())
  const sphere = useRef(new THREE.Sphere())
  const radiusCache = useRef(new WeakMap<THREE.Object3D, RadiusEntry>())
  const shapeCache = useRef(new WeakMap<THREE.Object3D, { at: number; shape: AimShape | null }>())
  const roots = useRef<THREE.Object3D[]>([])
  const rootsAt = useRef(-100)
  const lastAt = useRef(-1)
  const current = useRef<AimTarget | null>(null)

  // 组件卸载（切视图）时清空，避免残留面板
  useEffect(
    () => () => {
      if (current.current) {
        current.current = null
        useGame.setState({ aimInfo: null })
      }
    },
    [],
  )

  const radiusOf = (obj: THREE.Object3D, now: number): number => {
    const cached = radiusCache.current.get(obj)
    if (cached && now - cached.at < RADIUS_TTL) return cached.radius
    box.current.setFromObject(obj)
    box.current.getBoundingSphere(sphere.current)
    const radius = Number.isFinite(sphere.current.radius) ? sphere.current.radius : 0
    radiusCache.current.set(obj, { radius, at: now })
    return radius
  }

  /**
   * 登记对象 → 解析包围体（近方正规用圆柱，否则用轴对齐盒）。
   * 之所以不用网格 raycast：这类模型普遍把 raycast 关掉了（StaticMerge 等）。
   */
  const shapeOf = (id: string, obj: THREE.Object3D, now: number): AimShape | null => {
    const cached = shapeCache.current.get(obj)
    if (cached && now - cached.at < RADIUS_TTL) return cached.shape
    box.current.setFromObject(obj)
    let shape: AimShape | null = null
    if (!box.current.isEmpty()) {
      const { min, max } = box.current
      const sx = max.x - min.x
      const sz = max.z - min.z
      const cx = (min.x + max.x) / 2
      const cz = (min.z + max.z) / 2
      const round = Math.abs(sx - sz) < 0.15 * Math.max(sx, sz)
      shape = round
        ? { id, kind: 'cylinder', x: cx, z: cz, yaw: 0, radius: Math.max(sx, sz) / 2, y0: min.y, y1: max.y }
        : { id, kind: 'box', x: cx, z: cz, yaw: 0, halfW: sx / 2, halfD: sz / 2, y0: min.y, y1: max.y }
    }
    shapeCache.current.set(obj, { at: now, shape })
    return shape
  }

  useFrame((state) => {
    const now = state.clock.elapsedTime
    if (now - lastAt.current < PROBE_INTERVAL) return
    lastAt.current = now

    const s = useGame.getState()
    const walking =
      s.playerMode &&
      s.cameraMode === 'WALK' &&
      s.gameState === 'FPS_ACTIVE' &&
      !s.cinematic &&
      !s.travel &&
      !s.moonFlight &&
      !s.elevatorRide

    let next: AimTarget | null = null

    if (walking) {
      // 用 setFromCamera 而不是 ray.set：它会把相机挂到 raycaster 上，
      // 否则命中 Sprite（发光贴片等）时 three 会读 raycaster.camera.matrixWorld 而抛错。
      raycaster.current.setFromCamera(CENTER_NDC, camera)
      const o = raycaster.current.ray.origin
      const d = raycaster.current.ray.direction
      const ray: AimRay = { ox: o.x, oy: o.y, oz: o.z, dx: d.x, dy: d.y, dz: d.z }
      const area: 'luna' | 'earth' | 'port' | 'station' =
        s.view === 'port' ? 'port' : s.view === 'station' ? 'station' : s.planet

      let bestT = Number.POSITIVE_INFINITY

      // ① 解析包围体（港区/UEG 建筑、月面登月火箭）
      const shapes = area === 'port' ? PORT_AIM_SHAPES : area === 'luna' ? LUNA_AIM_SHAPES : []
      if (shapes.length) {
        const shapeHit = pickShape(ray, shapes)
        if (shapeHit && shapeHit.t < bestT) {
          bestT = shapeHit.t
          next = { kind: 'static', id: shapeHit.id }
        }
      }

      /** 网格目标通用检测：预筛 → raycast → 返回最近命中（距离 + 命中对象） */
      const hitMesh = (obj: THREE.Object3D): { t: number; object: THREE.Object3D } | null => {
        obj.getWorldPosition(center.current)
        const radius = radiusOf(obj, now)
        const limit = aimRangeFor(radius)
        const dist = center.current.distanceTo(o)
        if (dist > limit + radius) return null
        toTarget.current.copy(center.current).sub(o)
        const len = toTarget.current.length()
        if (len > 1e-6 && dist > radius && toTarget.current.dot(d) / len < CONE_COS) return null
        raycaster.current.set(o, d)
        raycaster.current.near = 0
        raycaster.current.far = limit
        const hits = raycaster.current.intersectObject(obj, true)
        return hits.length ? { t: hits[0].distance, object: hits[0].object } : null
      }

      // ② 登记了 Object3D 的静态模型（发射工位火箭 / 脐带塔）：
      //    它们的网格（StaticMerge）禁用了 raycast，因此按运行时包围盒派生解析形状
      for (const [id, obj] of aimTargetRefs) {
        if (!id.startsWith(`${area}:`)) continue
        const shape = shapeOf(id, obj, now)
        if (!shape) continue
        const t = rayHitShape(ray, shape)
        if (t === null || t >= bestT) continue
        const radius = shape.kind === 'cylinder' ? (shape.radius ?? 0) : Math.hypot(shape.halfW ?? 0, shape.halfD ?? 0)
        if (t > aimRangeFor(radius)) continue
        bestT = t
        next = { kind: 'static', id }
      }

      // ③ 设施模型
      if (area === 'luna' || area === 'earth') {
        for (const f of s.facilities) {
          if (f.planet !== area) continue
          const obj = facilityRefs.get(f.uid)
          if (!obj) continue
          const hit = hitMesh(obj)
          if (hit && hit.t < bestT) {
            bestT = hit.t
            next = { kind: 'facility', uid: f.uid }
          }
        }
      }

      // ④ 带 interactLabel 的静态模型（与 WalkInteractProbe 同口径，但交互距离更远）
      if (area === 'luna' || area === 'port' || area === 'station') {
        if (now - rootsAt.current > ROOTS_TTL) {
          roots.current = collectInteractRoots(scene)
          rootsAt.current = now
        }
        for (const root of roots.current) {
          if (!root.visible) continue
          const hit = hitMesh(root)
          if (!hit || hit.t >= bestT) continue
          const label = interactLabelFor(hit.object) ?? interactLabelFor(root)
          if (!label) continue
          bestT = hit.t
          next = { kind: 'interact', label }
        }
      }
    }

    if (!sameAimTarget(next, current.current)) {
      current.current = next
      useGame.setState({ aimInfo: next })
    }
  })

  return null
}
