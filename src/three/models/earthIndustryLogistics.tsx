/**
 * 地球工业 / 地表模型 · 物流与超导环：CargoCar / ScanLight / MassDriver / LoopPod / SuperconductorLoop
 * 自 earthIndustryModels.tsx 拆出（2026-12-18），对外经 earthIndustryModels.tsx 统一再导出。
 */

import * as THREE from 'three'
import { useRef, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import { WindowRow, BlinkDot, AntennaMast, CoilGate, mergedBoxes, type BoxSpec } from './Greebles'
import { surface } from '../materials/palette'
import type { ModelProps } from './modelKit'
import { phaseInfo, metalMat, warnMat, steelMat, WarnBar } from './modelKit'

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

/** §CM：超导环弧长常量提到模块级（原在组件内每次渲染新建 → memo 依赖收不进，只能空依赖） */
const ARC = Math.PI * 1.8

export function SuperconductorLoop({ facility, color }: ModelProps) {
  const { grow, done } = phaseInfo(facility)
  const R = 3.0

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
