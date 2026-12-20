/**
 * T4-10 · WALK 中心射线交互探测（只探测，不执行交互）
 * ================================================================
 * 在 CameraMode === 'WALK' 时，从屏幕中心发射线（Raycaster.far = 3m），
 * 对场景里的可交互根对象做 intersectObjects；命中名称写入轻量总线，
 * 由 ui/InteractPrompt 订阅展示。不写 zustand、不实现任何按 E 业务逻辑。
 *
 * 性能：~120ms 节流 + 只 raycast 可交互根（不遍历整个 4500+ mesh 重场景），
 * 且只有命中名称变化时才通知订阅者。
 */
import { useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { useGame } from '../store/useStore'
import { walkProbeActive } from '../game/viewMachine'
import { walkInteractBus, type WalkInteractHit } from '../lib/walkInteractBus'
import { walkPoseBus } from '../lib/walkPoseBus'
import { audioSpatialBus } from '../lib/audioSpatialBus'

/** 命中距离上限（米） */
export const WALK_INTERACT_RANGE = 3
/** 探测节流（秒） */
const PROBE_INTERVAL = 0.12

/** 已知可交互对象名 → 中文设施名；运行时也支持对象自带 userData.interactLabel */
const NAME_LABELS: Record<string, string> = {
  'luna-base-external': '月面基地设施',
  rocket_hull: '登月火箭',
  rl1_hull: '登月火箭一级',
  'facility-damaged-fx': '月面设施',
}

function labelFor(obj: THREE.Object3D): string | null {
  let o: THREE.Object3D | null = obj
  while (o) {
    const own = o.userData?.interactLabel
    if (typeof own === 'string' && own) return own
    if (NAME_LABELS[o.name]) return NAME_LABELS[o.name]
    o = o.parent
  }
  return null
}

function collectRoots(scene: THREE.Scene): THREE.Object3D[] {
  const roots: THREE.Object3D[] = []
  const seen = new Set<THREE.Object3D>()
  // N-15：遍历所有挂了 interactLabel 的对象（ModelWrapper 自动挂），作为可交互根。
  // 这是最优雅的解耦方式 —— 新增可交互模型无需改白名单。
  // §BM：兼容旧对象（按名字白名单，如 luna-base-external / rocket_hull）并进同一趟 traverse：
  // 旧版对每个白名单名各调一次 scene.getObjectByName()（每个名字最坏再扫一遍全树），
  // 这里按深度优先序取首个同名节点 —— 与 getObjectByName 语义一致，扫描次数 1 + N → 1。
  const byName: Record<string, THREE.Object3D | undefined> = Object.create(null)
  scene.traverse((o) => {
    if (o.userData?.interactLabel && !seen.has(o)) {
      seen.add(o)
      roots.push(o)
    }
    const n = o.name
    if (n && NAME_LABELS[n] && byName[n] === undefined) byName[n] = o
  })
  for (const name of Object.keys(NAME_LABELS)) {
    const o = byName[name]
    if (o && !seen.has(o)) {
      seen.add(o)
      roots.push(o)
    }
  }
  if (!roots.length) {
    for (const child of scene.children) {
      if (child.type === 'Group' && child.visible) roots.push(child)
    }
  }
  return roots
}

export default function WalkInteractProbe() {
  const camera = useThree((s) => s.camera)
  const scene = useThree((s) => s.scene)
  const ray = useMemo(() => new THREE.Raycaster(), [])
  const center = useMemo(() => new THREE.Vector2(0, 0), [])
  // S0：位姿复用向量，避免每帧分配（射线本身已是本探针主要开销）
  const camPos = useMemo(() => new THREE.Vector3(), [])
  const camDir = useMemo(() => new THREE.Vector3(), [])
  const acc = useRef(0)
  const roots = useRef<THREE.Object3D[]>([])

  useFrame((_, delta) => {
    const s = useGame.getState()
    // §BM：非 WALK，或火箭过场序列（含 EVA / 换景：cameraMode 仍是 WALK 但相机已不跟玩家）→ 停探测。
    // 过场里交互提示本就屏蔽，继续每 120ms 全量扫描只会白吃主线程（实测 APPROACH 段 0.16s 长任务）。
    if (!walkProbeActive(s.cameraMode, s.gameState)) {
      if (walkInteractBus.getSnapshot() !== null) walkInteractBus.publish(null)
      // S0：退出 WALK 时清空位姿，方位指引随之隐藏
      walkPoseBus.publish(null)
      return
    }
    acc.current += delta
    if (acc.current < PROBE_INTERVAL) return
    acc.current = 0

    // N-15：每个探测周期**都**重新收集可交互根。
    // 旧版按 0.5s 周期 + 缓存，会在 ModelWrapper 动态(重)挂载的瞬间留下最多 0.5s
    // 的陈旧窗口 —— 射线用旧 roots 命中不到刚挂载的对象（实测六足底盘因此漏识）。
    // 场景约 4500 节点，每 ~0.12s 全量 traverse 一次（≈3.6万次/秒）远低于射线本身开销，
    // 正确性优先于这个微优化。
    roots.current = collectRoots(scene)

    ray.setFromCamera(center, camera)
    ray.far = WALK_INTERACT_RANGE
    const hits = ray.intersectObjects(roots.current, true)
    let next: WalkInteractHit = null
    for (const h of hits) {
      if (h.distance > WALK_INTERACT_RANGE) break
      const label = labelFor(h.object)
      if (label) {
        next = { label, distance: h.distance }
        // T5-04：命中点即交互音源的世界坐标（射线本来就是世界系）。
        // 未命中时保留上一锚点，避免玩家转头瞬间音效掉回 2D。
        audioSpatialBus.publishSource([h.point.x, h.point.y, h.point.z])
        break
      }
    }
    walkInteractBus.publish(next)

    // S0：顺带发布玩家位姿（同一 120ms 周期，零额外射线/遍历成本）。
    // forward 取世界 XZ 分量并归一化；近垂直俯视时 XZ 长度趋 0，用上一帧兜底不合适，
    // 这里退化为 (0,-1)（相机默认朝 -Z），保证方位扇区仍可读。
    camera.getWorldPosition(camPos)
    camera.getWorldDirection(camDir)
    const flat = Math.hypot(camDir.x, camDir.z)
    walkPoseBus.publish({
      x: camPos.x,
      z: camPos.z,
      forwardX: flat > 1e-3 ? camDir.x / flat : 0,
      forwardZ: flat > 1e-3 ? camDir.z / flat : -1,
    })

    if (import.meta.env.DEV) {
      // e2e 探针：roots/names 供 C7 断言「可交互根已收集」，hits 供诊断脚本排查射线。
      // 只读，不写 zustand；生产构建由 import.meta.env.DEV 摇树移除。
      const w = window as unknown as {
        __walkInteract?: WalkInteractHit
        __walkInteractDebug?: { roots: number; names: string[]; hits: number }
      }
      w.__walkInteract = next
      w.__walkInteractDebug = {
        roots: roots.current.length,
        names: roots.current.map((o) => o.name || o.type),
        hits: hits.length,
      }
    }
  })

  return null
}
