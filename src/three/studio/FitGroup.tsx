import * as THREE from 'three'
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import type { ViewMetrics } from './viewMetrics'

/**
 * 自动构图 FitGroup
 * ----------------------------------------------------------------
 * 把任意模型（NASA glb / 程序化巨构）统一测量包围盒，再缩放到相机取景框：
 *   - 目标占屏高 ~58%（宽模型用 66% 屏宽兜底，避免左右裁切）
 *   - 居中于 Y 轴；ground 模型底部落在台面（PLATFORM_TOP）
 *   - 顶部安全线预留名称标签空间
 *   - 切换模型时从略小/略低的"投影落位"状态 lerp 到目标（约 0.2s）
 *
 * 构图按「当前相机」的实时视高计算（viewMetrics），App.tsx 相机改动后无需
 * 改这里的魔法数。异步加载（useGLTF suspense）重新挂载后会自动重测；
 * 光柱等加色体计入高度（程序化巨构的光柱是造型的一部分，整束入画更壮）。
 */

export interface FitInfo {
  defId: string
  /** 拟合后的世界高度 */
  h: number
  /** 拟合后的最大水平尺寸（x/z 取大） */
  w: number
  /** 原始最大水平尺寸（未拟合） */
  rawW: number
  /** 原始高度（未拟合） */
  rawH: number
  /** 原始深度（未拟合） */
  rawD: number
  /** 拟合缩放系数 */
  scale: number
  /** 占屏高比例 0~1（按相机取景解析值） */
  screenH: number
  /** 占屏宽比例 0~1 */
  screenW: number
}

/** 展示台面高度（世界 Y）：模型底部落在该平面上 */
export const PLATFORM_TOP = 0.62

/** 目标占屏比例（模型主体，宽模型按屏宽兜底，防止左右裁切） */
const H_FRAC = 0.56
const W_FRAC = 0.58
/** 顶部安全线（视口高的比例，给名称标签留空间） */
const TOP_SAFE = 0.455

const _tmpBox = new THREE.Box3()
const _size = new THREE.Vector3()
const _center = new THREE.Vector3()
const _parentInv = new THREE.Matrix4()

/** 统计模型包围盒：跳过 Points/Line/Sprite 等粒子与标签，其余（含光柱等加色体）全部计入 */
function structureBox(root: THREE.Object3D): THREE.Box3 {
  root.updateMatrixWorld(true)
  const box = new THREE.Box3()
  root.traverse((obj) => {
    const o = obj as THREE.Mesh & {
      isPoints?: boolean
      isLine?: boolean
      isMesh?: boolean
      isSkinnedMesh?: boolean
      isInstancedMesh?: boolean
    }
    if (o.isPoints || o.isLine) return
    if (!o.isMesh && !o.isSkinnedMesh && !o.isInstancedMesh) return
    if (!o.geometry) return
    // 光柱/喷流等不参与构图拟合（电影里光柱伸出画面，实体才是视觉主体）
    if (o.userData?.noFit) return

    if (o.isInstancedMesh) {
      const im = o as unknown as THREE.InstancedMesh
      im.computeBoundingBox()
      if (im.boundingBox) {
        _tmpBox.copy(im.boundingBox).applyMatrix4(im.matrixWorld)
        box.union(_tmpBox)
        return
      }
    }
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox()
    const bb = o.geometry.boundingBox
    if (!bb) return
    _tmpBox.copy(bb).applyMatrix4(o.matrixWorld)
    box.union(_tmpBox)
  })
  return box
}

interface Target {
  s: number
  x: number
  y: number
  z: number
}

interface FitGroupProps {
  defId: string
  view: ViewMetrics
  onFit?: (info: FitInfo | null) => void
  /** 目标占屏高比例，默认 0.56；横向大场景可略放大 */
  hFrac?: number
  /** 目标占屏宽比例，默认 0.58 */
  wFrac?: number
  children: ReactNode
}

export default function FitGroup({ defId, view, onFit, hFrac = H_FRAC, wFrac = W_FRAC, children }: FitGroupProps) {
  const groupRef = useRef<THREE.Group>(null)
  const camera = useThree((s) => s.camera)
  const anim = useRef<Target>({ s: 1, x: 0, y: 0, z: 0 })
  const target = useRef<Target>({ s: 1, x: 0, y: 0, z: 0 })
  const readyRef = useRef(false)
  const [ready, setReady] = useState(false)

  // dev 调试钩子：把当前模型的真实投影包围盒（像素）暴露给截图脚本，
  // 用来核对「自动构图是否真的落在 55~65% 屏高、且没有被右侧 UI 压住」。
  useEffect(() => {
    if (!import.meta.env.DEV) return
    ;(window as unknown as { __fitScreen?: () => unknown }).__fitScreen = () => {
      const g = groupRef.current
      if (!g) return null
      g.updateMatrixWorld(true)
      const v = new THREE.Vector3()
      let minX = Infinity
      let maxX = -Infinity
      let minY = Infinity
      let maxY = -Infinity
      let count = 0
      g.traverse((obj) => {
        const o = obj as THREE.Mesh & {
          isPoints?: boolean
          isLine?: boolean
          isMesh?: boolean
          isSkinnedMesh?: boolean
          isInstancedMesh?: boolean
        }
        if (o.isPoints || o.isLine) return
        if (!o.isMesh && !o.isSkinnedMesh && !o.isInstancedMesh) return
        if (!o.geometry) return
        if (!o.geometry.boundingBox) o.geometry.computeBoundingBox()
        const bb = o.geometry.boundingBox
        if (!bb) return
        for (let i = 0; i < 8; i++) {
          v.set(i & 1 ? bb.max.x : bb.min.x, i & 2 ? bb.max.y : bb.min.y, i & 4 ? bb.max.z : bb.min.z)
          v.applyMatrix4(o.matrixWorld).project(camera)
          if (!isFinite(v.x) || !isFinite(v.y) || v.z > 1) continue
          minX = Math.min(minX, v.x)
          maxX = Math.max(maxX, v.x)
          minY = Math.min(minY, v.y)
          maxY = Math.max(maxY, v.y)
          count++
        }
      })
      if (!count) return null
      const holder = window as unknown as { innerWidth: number; innerHeight: number }
      const width = holder.innerWidth
      const height = holder.innerHeight
      const toPxX = (n: number) => Math.round((n * 0.5 + 0.5) * width)
      const toPxY = (n: number) => Math.round((-n * 0.5 + 0.5) * height)
      return {
        count,
        left: toPxX(minX),
        right: toPxX(maxX),
        top: toPxY(maxY),
        bottom: toPxY(minY),
        pctH: (toPxY(minY) - toPxY(maxY)) / height,
        pctW: (toPxX(maxX) - toPxX(minX)) / width,
        centerX: (toPxX(minX) + toPxX(maxX)) / 2,
        centerY: (toPxY(minY) + toPxY(maxY)) / 2,
      }
    }
  }, [camera])

  const measure = useCallback((): { target: Target; info: FitInfo } | null => {
    const g = groupRef.current
    if (!g) return null
    const prevS = g.scale.x
    const prevPos = g.position.clone()
    g.scale.setScalar(1)
    g.position.set(0, 0, 0)
    const worldBox = structureBox(g)
    g.scale.setScalar(prevS)
    g.position.copy(prevPos)
    g.updateMatrixWorld(true)
    if (worldBox.isEmpty()) return null

    // 世界包围盒 → 直接父级坐标系（剔除 turnRef 旋转/外层位移）
    if (g.parent) {
      g.parent.updateMatrixWorld(true)
      _parentInv.copy(g.parent.matrixWorld).invert()
      worldBox.applyMatrix4(_parentInv)
    }
    worldBox.getSize(_size)
    worldBox.getCenter(_center)
    const rawH = Math.max(_size.y, 0.05)
    const rawW = Math.max(_size.x, _size.z, 0.05)
    const rawD = Math.max(_size.z, 0.05)

    // 相机取景约束：模型顶部 + 名称标签不越过顶部安全线
    const frameTop = view.targetY + view.visibleH * TOP_SAFE
    const hLimit = Math.max(0.9, (frameTop - PLATFORM_TOP - 0.38) / 1.11)

    // 透视补偿：模型近侧比中心平面更靠近相机，投影会放大约 10~40%。
    // 用「近侧可视高度/宽度」迭代求解缩放，保证真实投影（而非中心平面解析值）
    // 落在目标占屏比例内——否则高而深的模型（SEV、VAB）会顶出画面。
    let s = Math.min(hLimit / rawH, (view.visibleW * wFrac) / rawW)
    for (let i = 0; i < 3; i++) {
      const nearDist = Math.max(1.2, view.distance - 0.5 * rawD * s)
      const nearVisH = 2 * nearDist * view.tanHalf
      s = Math.min(
        hLimit / rawH,
        (nearVisH * hFrac) / rawH,
        (nearVisH * view.aspect * wFrac) / rawW,
      )
    }

    const t: Target = { s, x: -_center.x * s, y: -worldBox.min.y * s, z: -_center.z * s }
    const info: FitInfo = {
      defId,
      h: rawH * s,
      w: rawW * s,
      rawW,
      rawH,
      rawD,
      scale: s,
      screenH: (rawH * s) / view.visibleH,
      screenW: (rawW * s) / view.visibleW,
    }
    return { target: t, info }
  }, [defId, view, hFrac, wFrac])

  useLayoutEffect(() => {
    readyRef.current = false
    setReady(false)
    onFit?.(null)
    let cancelled = false
    let timer: number | undefined
    let lastScale = 0
    const t0 = performance.now()

    const attempt = () => {
      if (cancelled) return
      const m = measure()
      if (m) {
        lastScale = m.target.s
        target.current = m.target
        if (!readyRef.current) {
          readyRef.current = true
          // 出现时略小、略低 → lerp 到构图位（"全息投影落位"式的平滑过渡）
          anim.current = { s: m.target.s * 0.9, x: m.target.x, y: m.target.y - 0.16, z: m.target.z }
          setReady(true)
        }
        onFit?.(m.info)
        if (import.meta.env.DEV) {
          ;(window as unknown as { __fitInfo?: FitInfo & { at: number } }).__fitInfo = { ...m.info, at: performance.now() }
        }
      }
      // 异步 GLB（尤其带 Draco 的 1.5M 面电影高模）可能在首帧 fallback 之后
      // 才换入真实几何；因此 8 秒窗口内持续重测，而不是在 2 次稳定后提前停止。
      // 这里只遍历已计算好的 geometry.boundingBox，不重建几何，开销可控。
      if (lastScale > 0 && performance.now() - t0 > 8000) return
      if (performance.now() - t0 < 8000) timer = window.setTimeout(attempt, 160)
    }
    attempt()
    return () => {
      cancelled = true
      if (timer) window.clearTimeout(timer)
    }
  }, [measure, onFit])

  useFrame((_, delta) => {
    const g = groupRef.current
    if (!g) return
    const k = 1 - Math.exp(-Math.min(delta, 0.05) / 0.075)
    const a = anim.current
    const t = target.current
    a.s += (t.s - a.s) * k
    a.x += (t.x - a.x) * k
    a.y += (t.y - a.y) * k
    a.z += (t.z - a.z) * k
    g.scale.setScalar(a.s)
    g.position.set(a.x, a.y, a.z)
  })

  return (
    <group ref={groupRef} visible={ready}>
      {children}
    </group>
  )
}
