import { Suspense, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import { clone as skeletonClone } from 'three/examples/jsm/utils/SkeletonUtils.js'
import type { WeaponAsset } from '../weapon-assets'

/**
 * 武器库 · GLB 展示组件（工业实用主义灯效）
 * ----------------------------------------------------------------
 * 与 GlbArkFactory 同一工坊管线约定：材质逐实例克隆（不污染 GLTF 缓存）。
 * 灯只做照明或警示，不做装饰发光：
 *   - LampWhite：常亮白光（照明，带极轻微抖动）
 *   - LampAmber：黄色警示灯（慢闪）
 *   - Beacon / LampRed：红色警示灯（快闪）
 * 缩放 / 落地 / 居中交给外层 FitGroup，这里只渲染本体。
 */

function WeaponBody({ asset }: { asset: WeaponAsset }) {
  const white = useRef<THREE.MeshStandardMaterial[]>([])
  const amber = useRef<THREE.MeshStandardMaterial[]>([])
  const red = useRef<THREE.MeshStandardMaterial[]>([])
  const { scene } = useGLTF(asset.glb)

  const model = useMemo(() => {
    const cloned = skeletonClone(scene)
    const w: THREE.MeshStandardMaterial[] = []
    const a: THREE.MeshStandardMaterial[] = []
    const r: THREE.MeshStandardMaterial[] = []
    cloned.traverse((o) => {
      const mesh = o as THREE.Mesh
      if (!mesh.isMesh) return
      mesh.castShadow = true
      mesh.receiveShadow = true
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
      const next = mats.map((m) => {
        const c = m.clone() as THREE.MeshStandardMaterial
        const n = c.name ?? ''
        if (n.includes('LampWhite')) w.push(c)
        else if (n.includes('LampAmber')) a.push(c)
        else if (n.includes('Beacon') || n.includes('LampRed')) r.push(c)
        return c
      })
      mesh.material = Array.isArray(mesh.material) ? next : next[0]
    })
    white.current = w
    amber.current = a
    red.current = r
    return cloned
  }, [scene])

  useFrame((state) => {
    const t = state.clock.elapsedTime
    for (const m of white.current) m.emissiveIntensity = 2.1 + Math.sin(t * 9.7) * 0.08
    for (const m of amber.current) m.emissiveIntensity = t % 1.7 < 0.9 ? 2.6 : 0.12
    for (const m of red.current) m.emissiveIntensity = t % 1.1 < 0.42 ? 3.4 : 0.12
  })

  return <primitive object={model} />
}

export default function WeaponModel({ asset }: { asset: WeaponAsset }) {
  return (
    <Suspense fallback={null}>
      <WeaponBody asset={asset} />
    </Suspense>
  )
}
