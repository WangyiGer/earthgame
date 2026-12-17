/**
 * 轨道 / 巨构模型 · 赤道轨道环与环舱（RingPod / OrbitalRing）
 * 自 orbitModels.tsx 拆出（2026-12-18），对外经 orbitModels.tsx 统一再导出。
 */

import * as THREE from 'three'
import { useRef, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import { TrussBeam, BlinkDot, mergedBoxes, type BoxSpec } from './Greebles'
import { surface } from '../materials/palette'
import type { ModelProps } from './modelKit'
import { phaseInfo, metalMat, warnMat, WarnBar } from './modelKit'

/* ================================================================
 * 赤道轨道环（earth_orbitalring, L2 奇观）
 * 电影形象：环绕地球的发光双轨 + 节点船坞/温室挂舱 + 巡航舱。
 * ================================================================ */
function RingPod({ color, phase }: { color: string; phase: number }) {
  const ref = useRef<THREE.Group>(null)
  useFrame((s) => {
    if (!ref.current) return
    const t = ((s.clock.elapsedTime * 0.04 + phase) % 1 + 1) % 1
    const a = t * Math.PI * 2
    ref.current.position.set(Math.cos(a) * 2.6, 0, Math.sin(a) * 2.6)
    ref.current.rotation.y = -a
  })
  return (
    <group ref={ref}>
      <mesh>
        <boxGeometry args={[0.3, 0.14, 0.18]} />
        <meshStandardMaterial color="#243243" metalness={0.7} roughness={0.4} emissive={new THREE.Color(color)} emissiveIntensity={0.5} />
      </mesh>
      <mesh position={[0, 0, 0.1]}>
        <boxGeometry args={[0.16, 0.07, 0.02]} />
        <meshBasicMaterial color="#bfefff" />
      </mesh>
    </group>
  )
}

export function OrbitalRing({ facility, color }: ModelProps) {
  const { grow, done } = phaseInfo(facility)
  const nodes = useMemo(
    () =>
      Array.from({ length: 8 }).map((_, i) => {
        const a = (i / 8) * Math.PI * 2
        return { pos: [Math.cos(a) * 2.6, 0, Math.sin(a) * 2.6] as [number, number, number], rot: a }
      }),
    [],
  )

  /** 轨道枕木（双轨之间的横撑，合并几何） */
  const ties = useMemo(() => {
    const specs: BoxSpec[] = []
    for (let i = 0; i < 56; i++) {
      const a = (i / 56) * Math.PI * 2
      specs.push({ p: [Math.cos(a) * 2.6, 0, Math.sin(a) * 2.6], s: [0.05, 0.05, 0.42], r: [0, -a, 0] })
    }
    return mergedBoxes(specs)
  }, [])

  return (
    <group scale={[1, grow, 1]}>
      {/* 支撑弧腿（桁架） */}
      {[-0.95, 0.95].map((s, i) => (
        <group key={i} position={[s * 2.2, 1.4, 0]} rotation={[0, 0, s * 0.7]}>
          <TrussBeam length={2.4} height={0.16} width={0.12} segments={4} color={done ? '#35455a' : '#4a5058'} />
        </group>
      ))}
      {/* 双轨发光环（完整整环） */}
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[2.6, 0.09, 10, 80]} />
        <meshBasicMaterial color={color} transparent opacity={done ? 0.9 : 0.3} blending={THREE.AdditiveBlending} depthWrite={false} />
      </mesh>
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[2.42, 0.055, 8, 72]} />
        <meshBasicMaterial color="#ffd9a0" transparent opacity={done ? 0.65 : 0.22} blending={THREE.AdditiveBlending} depthWrite={false} />
      </mesh>
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[2.78, 0.055, 8, 72]} />
        <meshBasicMaterial color="#ffd9a0" transparent opacity={done ? 0.65 : 0.22} blending={THREE.AdditiveBlending} depthWrite={false} />
      </mesh>
      {/* 轨枕 */}
      <mesh geometry={ties} raycast={() => null}>
        <meshStandardMaterial {...(done ? surface('steelMid') : { color: '#5a6068', roughness: 0.5, metalness: 0.7 })} transparent={!done} opacity={done ? 1 : 0.5} />
      </mesh>
      {/* 节点船坞 / 温室挂舱（交替） */}
      {done &&
        nodes.map((n, i) => (
          <group key={i} position={n.pos} rotation={[0, -n.rot, 0]}>
            {i % 2 === 0 ? (
              <>
                {/* 船坞节点 */}
                <mesh>
                  <boxGeometry args={[0.38, 0.24, 0.46]} />
                  <meshStandardMaterial color="#3a4a55" emissive={new THREE.Color('#bfefff')} emissiveIntensity={0.55} metalness={0.7} roughness={0.4} />
                </mesh>
                <WarnBar position={[0, 0.14, 0]} size={[0.38, 0.035, 0.1]} />
                <mesh position={[0, 0, 0.26]} rotation={[Math.PI / 2, 0, 0]}>
                  <torusGeometry args={[0.09, 0.028, 6, 12]} />
                  {warnMat(0.5)}
                </mesh>
              </>
            ) : (
              <>
                {/* 温室挂舱 */}
                <mesh>
                  <boxGeometry args={[0.32, 0.18, 0.4]} />
                  {metalMat('steelDark')}
                </mesh>
                <mesh position={[0, 0.14, 0]}>
                  <sphereGeometry args={[0.16, 10, 8, 0, Math.PI * 2, 0, Math.PI / 2]} />
                  <meshStandardMaterial color="#3a5a6a" emissive={new THREE.Color('#bfefff')} emissiveIntensity={0.55} transparent opacity={0.7} side={THREE.DoubleSide} />
                </mesh>
              </>
            )}
          </group>
        ))}
      {/* 巡航舱 */}
      {done && (
        <>
          <RingPod color={color} phase={0} />
          <RingPod color={color} phase={0.5} />
          <BlinkDot position={[2.6, 0.2, 0]} color="#ff3b30" size={0.05} speed={1.8} />
          <BlinkDot position={[-2.6, 0.2, 0]} color="#ff3b30" size={0.05} speed={1.8} />
        </>
      )}
    </group>
  )
}
