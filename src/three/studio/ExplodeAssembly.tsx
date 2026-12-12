import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import type { ThreeEvent } from '@react-three/fiber'

interface Part {
  obj: THREE.Object3D
  base: THREE.Vector3
  dir: THREE.Vector3
  dist: number
  delay: number
}

interface ProxyBox {
  center: [number, number, number]
  size: [number, number, number]
}

interface ExplodeAssemblyProps {
  children: ReactNode
  active: boolean
  onToggle: () => void
  onParts?: (count: number) => void
}

const MAX_PARTS = 28
const _box = new THREE.Box3()
const _size = new THREE.Vector3()
const _center = new THREE.Vector3()
const _p = new THREE.Vector3()

function isRenderable(o: THREE.Object3D): boolean {
  const any = o as THREE.Object3D & {
    isMesh?: boolean
    isSkinnedMesh?: boolean
    isInstancedMesh?: boolean
    isPoints?: boolean
    isLine?: boolean
  }
  if (any.isPoints || any.isLine) return false
  return !!(any.isMesh || any.isSkinnedMesh || any.isInstancedMesh)
}

function useful(o: THREE.Object3D): boolean {
  if (!o.visible) return false
  if (o.userData?.explodeLocked) return false
  if (o.userData?.noFit) return false
  if (!isRenderable(o) && !(o as THREE.Group).isGroup) return false
  // 空 Group（没有可渲染后代）不参与
  let hasMesh = false
  o.traverse((child) => {
    if (isRenderable(child)) hasMesh = true
  })
  return hasMesh
}

/** 找到「装配层级」：优先直接子件；GLB 单根 group 则下钻到有多个部件的层级。 */
function findContainer(root: THREE.Object3D): THREE.Object3D {
  let c = root
  for (let i = 0; i < 4; i++) {
    const kids = c.children.filter(useful)
    if (kids.length >= 3) break
    if (kids.length === 1 && (kids[0] as THREE.Group).isGroup && kids[0].children.length > 1) {
      c = kids[0]
      continue
    }
    break
  }
  return c
}

function volumeOf(o: THREE.Object3D): number {
  _box.setFromObject(o)
  if (_box.isEmpty()) return 0
  _box.getSize(_size)
  return _size.x * _size.y * _size.z
}

/**
 * 通用爆炸装配层
 * ------------------------------------------------------------
 * 不改任何模型内部代码：在模型外面数一次「装配子件」，记录每个子件的
 * 原始局部位置，然后按「从装配中心向外 + 向上」的方向做位移动画。
 * 对程序化模型是 BasePad / 储罐 / 机库 / 塔架等大件；对 GLB 是场景里的
 * 部件集合；单网格模型退化为网格级拆分。
 *
 * 点击用一层不可见 proxy mesh 接住（程序化模型大量 raycast=null），
 * 空白区域的点击由 proxy 的包围盒负责；拖动超过 6px 不触发，避免 OrbitControls
 * 结束时的误触。
 */
export default function ExplodeAssembly({ children, active, onToggle, onParts }: ExplodeAssemblyProps) {
  const root = useRef<THREE.Group>(null)
  const parts = useRef<Part[]>([])
  const progress = useRef(0)
  const [proxy, setProxy] = useState<ProxyBox | null>(null)
  const [ready, setReady] = useState(false)
  const down = useRef<{ x: number; y: number } | null>(null)

  const build = useCallback(() => {
    const g = root.current
    if (!g || !g.parent) return false

    const container = findContainer(g)
    let candidates = container.children.filter(useful)

    if (candidates.length < 2) {
      const meshes: THREE.Object3D[] = []
      g.traverse((o) => {
        if (useful(o) && isRenderable(o)) meshes.push(o)
      })
      candidates = meshes
    }
    if (candidates.length < 2) return false

    _box.setFromObject(g)
    if (_box.isEmpty()) return false
    const parent = g.parent

    // FitGroup 会在外层缩放模型；proxy 作为 root 的子件也会吃到这层缩放。
    // 所以包围盒必须换算到 parent 局部空间，否则缩大型模型会只覆盖中心一小块。
    const localBox = new THREE.Box3()
    const worldMin = _box.min
    const worldMax = _box.max
    for (const x of [worldMin.x, worldMax.x]) {
      for (const y of [worldMin.y, worldMax.y]) {
        for (const z of [worldMin.z, worldMax.z]) {
          localBox.expandByPoint(parent.worldToLocal(_p.set(x, y, z).clone()))
        }
      }
    }
    localBox.getSize(_size)
    localBox.getCenter(_center)
    const localSize = _size.clone()
    const localCenter = _center.clone()
    const maxDim = Math.max(localSize.x, localSize.y, localSize.z, 0.3)
    const centerLocal = container.worldToLocal(localCenter.clone())

    // 太多小零件会让「拆分」变成碎渣；按包围盒体积保留主要装配件。
    const sorted = [...candidates].sort((a, b) => volumeOf(b) - volumeOf(a))
    const chosen = sorted.slice(0, MAX_PARTS)
    const baseDist = Math.max(0.55, maxDim * 0.26)

    const list: Part[] = chosen.map((obj, i) => {
      _p.setFromMatrixPosition(obj.matrixWorld)
      const local = container.worldToLocal(_p.clone())
      const dir = local.clone().sub(centerLocal)
      if (dir.lengthSq() < 1e-6) {
        const a = (i / Math.max(1, chosen.length)) * Math.PI * 2
        dir.set(Math.cos(a), 0.18, Math.sin(a))
      }
      dir.y += 0.16
      if (dir.lengthSq() < 1e-6) dir.set(0, 1, 0.01)
      dir.normalize()
      return {
        obj,
        base: obj.position.clone(),
        dir,
        dist: baseDist * (0.78 + 0.22 * ((i % 3) / 2)),
        delay: (i / Math.max(1, chosen.length)) * 0.14,
      }
    })

    // 点击代理：不用模型自身 raycast，覆盖模型包围盒即可
    const p: ProxyBox = {
      center: [localCenter.x, localCenter.y, localCenter.z],
      size: [Math.max(0.2, localSize.x), Math.max(0.2, localSize.y), Math.max(0.2, localSize.z)],
    }

    parts.current = list
    setProxy(p)
    onParts?.(list.length)
    setReady(true)
    return true
  }, [onParts])

  useEffect(() => {
    parts.current = []
    progress.current = 0
    setReady(false)
    setProxy(null)
    onParts?.(0)
    let cancelled = false
    let tries = 0
    const tick = () => {
      if (cancelled) return
      tries += 1
      if (build() || tries > 80) return
      window.setTimeout(tick, 100)
    }
    tick()
    return () => {
      cancelled = true
    }
  }, [build, onParts])

  useEffect(() => {
    const g = root.current
    if (!g || !active) return
    const tagged = new Map<THREE.Object3D, boolean>()
    g.traverse((o) => {
      if (!isRenderable(o)) return
      if (o.userData?.explodeProxy) return
      if (!o.userData?.noFit) {
        tagged.set(o, false)
        o.userData.noFit = true
      }
    })
    return () => {
      tagged.forEach((_, o) => {
        o.userData.noFit = false
      })
    }
  }, [active])

  useFrame((_, delta) => {
    const target = active ? 1 : 0
    const k = 1 - Math.exp(-Math.min(delta, 0.05) / 0.11)
    progress.current += (target - progress.current) * k
    if (Math.abs(progress.current - target) < 0.001) progress.current = target
    for (const part of parts.current) {
      const t = Math.max(0, Math.min(1, (progress.current - part.delay) / Math.max(0.01, 1 - part.delay)))
      part.obj.position.copy(part.base).addScaledVector(part.dir, part.dist * t)
    }
  })

  const onClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation()
    const d = down.current
    down.current = null
    if (d && Math.hypot(e.clientX - d.x, e.clientY - d.y) > 6) return
    onToggle()
  }

  return (
    <group ref={root}>
      {children}
      {ready && proxy && (
        <mesh
          position={proxy.center}
          onPointerDown={(e) => {
            down.current = { x: e.clientX, y: e.clientY }
          }}
          onClick={onClick}
          userData={{ noFit: true, explodeProxy: true }}
        >
          <boxGeometry args={proxy.size} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} colorWrite={false} />
        </mesh>
      )}
    </group>
  )
}
