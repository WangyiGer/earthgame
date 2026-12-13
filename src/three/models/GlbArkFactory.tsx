import { createContext, useContext, Suspense, useLayoutEffect, useMemo, useRef, type ReactNode } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import { clone as skeletonClone } from 'three/examples/jsm/utils/SkeletonUtils.js'
import type { Facility } from '../../game/types'
import type { ModelProps } from './Models'
import { BUILDING_MAP } from '../../game/constants'

/**
 * 电影还原工坊 · GLB 成品通用包装工厂
 * ----------------------------------------------------------------
 * 工坊 Blender 管线的所有成品模型共用同一套包装逻辑：
 *   归一化（底面落地 + XZ 居中 + 按 y 或 x 尺寸缩放）+ 材质逐实例克隆 +
 *   按材质名子串收集动画组（windows/warm/beacon/hazard/glow）+ 未完工半透明生长。
 * 每座模型只需一份配置（GlbArkConfig），杜绝逐座复制 200 行样板。
 */

export interface GlbArkConfig {
  /** GLB 资源路径（/models/xxx.glb） */
  glb: string
  /** 归一化目标尺寸（配合 axis） */
  target: number
  /** 归一化依据轴：'y' 按高度（默认）/ 'x' 按长度（横卧长条建筑） */
  axis?: 'y' | 'x'
  /** 材质名子串 → 动画组（缺省组不动画） */
  match?: {
    windows?: string
    warm?: string
    beacon?: string
    hazard?: string
    glow?: string
  }
  /** 完工态附加子节点（航灯等），在归一化坐标系内 */
  extras?: (color: string) => ReactNode
  /** 加载占位（归一化前的粗剪影） */
  placeholder?: ReactNode
  /**
   * 无贴图外部高模开关：这类 GLB 常残留 metallic=1 的深色 PBR，
   * 环境反射不足时整模发黑（同 studio/materialFixes.enhanceModelMaterials 的坑）。
   * 开启后对无 baseColorTexture 的材质归一化：纯黑抬升、metalness 钳 0.4、
   * roughness 低于 0.35 抬到 0.45。带贴图的自制 SM 模型不要开。
   */
  bareMetal?: boolean
  /** 光效动画基线（可选微调；默认与样板居住舱一致） */
  anim?: Partial<{ windows: number; warm: number; beacon: number; hazard: number; glow: number }>
  /** 是否使用 Draco 压缩网格；解码器走 public/draco，仅新电影高模开启 */
  draco?: boolean
}

interface AnimMats {
  windows: THREE.MeshStandardMaterial[]
  warm: THREE.MeshStandardMaterial[]
  beacon: THREE.MeshStandardMaterial[]
  hazard: THREE.MeshStandardMaterial[]
  glow: THREE.MeshStandardMaterial[]
  all: THREE.MeshStandardMaterial[]
}

const DEFAULT_MATCH = { windows: 'WindowBands', warm: 'WarmGlow', beacon: 'Beacon', hazard: 'WarningHazard', glow: 'Glow' }

/**
 * 电影级材质细节增强（2026-10-28，A/B 验证择优，不达标回退）
 *  - NORMAL_GAIN：放大已有 greeble 法线（板缝/铆钉/格栅），让远观时机械细节更明显；
 *  - ENV_INTENSITY：提高环境反射，让金属/玻璃 PBR 响应更扎实（不是提亮灯光）。
 */
const NORMAL_GAIN = 1.0
const ENV_INTENSITY = 1.18

/**
 * 展示间标记：A/B 证实 env 增强在游戏视图（月球/地球）与方舟上稳定正面，
 * 但在展示间的地球建筑（转向机/电梯/冷却塔/地下城）上会让表面反射过强、显塑料。
 * 故仅在游戏视图（默认 false）应用增强，展示间由 ModelShowroom 置 true 保持基线。
 */
export const InShowroomContext = createContext(false)

function facilityPhase(facility: Facility) {
  const def = BUILDING_MAP[facility.defId]
  // 展示间 demo ID（demo:*）没有 BUILDING_MAP 定义：退回单期完工态（同 EarthClusters.phaseOf）
  const total = def?.phases ?? 1
  const raw = facility.phase / total
  return {
    grow: Math.min(1, Math.max(0.08, raw)),
    done: facility.phase >= total,
  }
}

/** 创建一座工坊成品的包装组件（配置驱动） */
export function createGlbArk(cfg: GlbArkConfig) {
  const match = { ...DEFAULT_MATCH, ...cfg.match }

  function GlbBody({ facility }: ModelProps) {
    const animRef = useRef<AnimMats>({ windows: [], warm: [], beacon: [], hazard: [], glow: [], all: [] })
    const inShowroom = useContext(InShowroomContext)
    const { done } = facilityPhase(facility)
    const { scene } = useGLTF(cfg.glb, cfg.draco ? '/draco/' : undefined)

    const model = useMemo(() => {
      const cloned = skeletonClone(scene)
      cloned.updateMatrixWorld(true)

      const box = new THREE.Box3().setFromObject(cloned)
      const size = new THREE.Vector3()
      const center = new THREE.Vector3()
      box.getSize(size)
      box.getCenter(center)
      const ref = cfg.axis === 'x' ? size.x : size.y
      const s = cfg.target / (ref || 1)

      cloned.position.set(-center.x, -box.min.y, -center.z)

      const wrap = new THREE.Group()
      wrap.scale.setScalar(s)
      wrap.add(cloned)

      const anim: AnimMats = { windows: [], warm: [], beacon: [], hazard: [], glow: [], all: [] }
      cloned.traverse((o) => {
        const mesh = o as THREE.Mesh
        if (!mesh.isMesh) return
        mesh.castShadow = true
        mesh.receiveShadow = true
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
        const next = mats.map((m) => {
          const c = m.clone() as THREE.MeshStandardMaterial
          // 电影级细节增强：板缝/铆钉/格栅法线 + 环境反射；展示间保持基线（影棚反射会显塑料）
          if (c.normalMap) c.normalScale.multiplyScalar(NORMAL_GAIN)
          // 无贴图外部高模：深色全金属 PBR 归一化，否则金属件只靠环境反射会发黑
          if (cfg.bareMetal && !c.map) {
            if (c.color.getHex() === 0x000000) c.color.set('#2a3742')
            if (c.metalness > 0.55 && !c.metalnessMap) c.metalness = 0.4
            if (c.roughness < 0.35 && !c.roughnessMap) c.roughness = 0.45
          }
          if (!inShowroom) c.envMapIntensity = cfg.bareMetal ? 0.85 : ENV_INTENSITY
          const n = c.name ?? ''
          if (match.windows && n.includes(match.windows)) anim.windows.push(c)
          else if (match.warm && n.includes(match.warm)) anim.warm.push(c)
          else if (match.beacon && n.includes(match.beacon)) anim.beacon.push(c)
          else if (match.hazard && n.includes(match.hazard)) anim.hazard.push(c)
          else if (match.glow && n.includes(match.glow) && !n.includes(match.windows)) anim.glow.push(c)
          anim.all.push(c)
          return c
        })
        mesh.material = Array.isArray(mesh.material) ? next : next[0]
      })
      animRef.current = anim
      return wrap
    }, [scene, inShowroom])

    useLayoutEffect(() => {
      const anim = animRef.current
      for (const m of anim.all) {
        m.transparent = !done
        m.opacity = done ? 1 : 0.5
        m.needsUpdate = true
      }
    }, [done, model])

    useFrame((state) => {
      const anim = animRef.current
      const t = state.clock.elapsedTime
      const base = { windows: 2.6, warm: 1.6, beacon: 1.6, hazard: 0.55, glow: 2.4, ...cfg.anim }
      for (const m of anim.windows) m.emissiveIntensity = done ? base.windows + Math.sin(t * 0.9) * 0.5 : 0.3
      for (const m of anim.warm) m.emissiveIntensity = done ? base.warm + Math.sin(t * 1.4) * 0.4 : 0.25
      for (const m of anim.beacon) m.emissiveIntensity = done ? base.beacon + 2.6 * (0.5 + 0.5 * Math.sin(t * 3.1)) : 0.25
      for (const m of anim.hazard) m.emissiveIntensity = done ? base.hazard + Math.sin(t * 1.6) * 0.12 : 0.12
      for (const m of anim.glow) m.emissiveIntensity = done ? base.glow + Math.sin(t * 2.2) * 0.8 : 0.25
    })

    return <primitive object={model} />
  }

  function Ark({ facility, color }: ModelProps) {
    const { grow, done } = facilityPhase(facility)
    return (
      <group scale={[1, grow, 1]}>
        <Suspense fallback={cfg.placeholder ?? null}>
          <GlbBody facility={facility} color={color} />
        </Suspense>
        {done && cfg.extras ? cfg.extras(color) : null}
      </group>
    )
  }

  return Ark
}
