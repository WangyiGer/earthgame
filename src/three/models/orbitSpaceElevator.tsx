/**
 * 轨道 / 巨构模型 · 太空电梯与轿厢（ClimberPod / SpaceElevator）
 * 自 orbitModels.tsx 拆出（2026-12-18），对外经 orbitModels.tsx 统一再导出。
 */

import * as THREE from 'three'
import { useRef, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import { SeamBand, BlinkDot, GlowRing, AntennaMast, mergedBoxes, type BoxSpec } from './Greebles'
import { surface } from '../materials/palette'
import type { ModelProps } from './modelKit'
import { phaseInfo, metalMat, armorMat, warnMat, WarnBar } from './modelKit'

/* ================================================================
 * 太空电梯（earth_elevator, L2 奇观）
 * 电影形象：赤道金字塔基站 + 六根缆绳直插同步轨道 + 顶端天枢环站。
 * 缆绳上有攀升舱往复巡航。
 * ================================================================ */
function ClimberPod({ color, phase }: { color: string; phase: number }) {
  const ref = useRef<THREE.Group>(null)
  useFrame((s) => {
    if (!ref.current) return
    const t = ((s.clock.elapsedTime * 0.055 + phase) % 1 + 1) % 1
    ref.current.position.y = 2.6 + t * 10.6
    const fade = Math.min(1, Math.sin(t * Math.PI) * 3)
    ref.current.visible = fade > 0.02
    ref.current.scale.setScalar(0.85 + fade * 0.25)
  })
  return (
    <group ref={ref}>
      <mesh>
        <boxGeometry args={[0.16, 0.34, 0.16]} />
        <meshStandardMaterial color="#243243" metalness={0.7} roughness={0.4} emissive={new THREE.Color(color)} emissiveIntensity={0.6} />
      </mesh>
      <mesh position={[0, 0, 0.09]}>
        <boxGeometry args={[0.1, 0.18, 0.02]} />
        <meshBasicMaterial color="#bfefff" />
      </mesh>
    </group>
  )
}

export function SpaceElevator({ facility, color }: ModelProps) {
  const { grow, done } = phaseInfo(facility)
  const baseTop = 1.8

  const cables = useMemo(
    () =>
      Array.from({ length: 6 }).map((_, i) => {
        const a = (i / 6) * Math.PI * 2 + Math.PI / 6
        const r = 0.95
        return { pos: [Math.cos(a) * r, 0, Math.sin(a) * r] as [number, number, number] }
      }),
    [],
  )

  /** 天枢环体外沿肋条（合并几何） */
  const hubRibs = useMemo(() => {
    const specs: BoxSpec[] = []
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2
      specs.push({ p: [Math.cos(a) * 1.52, 0, Math.sin(a) * 1.52], s: [0.07, 0.16, 0.22], r: [0, -a, 0] })
    }
    return mergedBoxes(specs)
  }, [])

  /** 金字塔棱线位置（4 棱） */
  const edges = useMemo(
    () =>
      [0, 1, 2, 3].map((i) => {
        const a = (i / 4) * Math.PI * 2 + Math.PI / 4
        return { a, x: Math.cos(a), z: Math.sin(a) }
      }),
    [],
  )

  return (
    <group scale={[1, grow, 1]}>
      {/* 三层递进基座平台 */}
      <mesh position={[0, 0.1, 0]} rotation={[0, Math.PI / 4, 0]}>
        <boxGeometry args={[4.3, 0.2, 4.3]} />
        {metalMat('steelDark')}
      </mesh>
      <mesh position={[0, 0.28, 0]} rotation={[0, Math.PI / 4, 0]}>
        <boxGeometry args={[3.7, 0.18, 3.7]} />
        {metalMat('steelDark')}
      </mesh>
      {/* 基座着陆坪十字标 + 四角警示灯柱 */}
      {done && (
        <>
          {[0, 1].map((i) => (
            <mesh key={i} position={[0, 0.385, 0]} rotation={[Math.PI / 2, 0, (i * Math.PI) / 2]}>
              <ringGeometry args={[1.15, 1.22, 4, 1, 0, Math.PI * 2]} />
              <meshBasicMaterial color={color} transparent opacity={0.35} side={THREE.DoubleSide} />
            </mesh>
          ))}
          {[-1.85, 1.85].map((sx, i) =>
            [-1.85, 1.85].map((sz, j) => (
              <group key={`${i}-${j}`} position={[sx, 0.3, sz]}>
                <mesh position={[0, 0.12, 0]}>
                  <boxGeometry args={[0.16, 0.24, 0.16]} />
                  {metalMat('steelDark')}
                </mesh>
                <mesh position={[0, 0.28, 0]}>
                  <boxGeometry args={[0.11, 0.12, 0.2]} />
                  {warnMat(0.7)}
                </mesh>
              </group>
            )),
          )}
        </>
      )}
      {/* 金字塔主塔（陡峭四棱锥） */}
      <mesh position={[0, 0.95, 0]}>
        <cylinderGeometry args={[0.95, 2.1, 1.5, 4]} />
        {armorMat(color, done, 0.45)}
      </mesh>
      {/* 塔面舷窗（每面 2 排） */}
      {done && (
        <group>
          {edges.map((e, i) => (
            <group key={i} rotation={[0, -e.a, 0]}>
              <mesh position={[e.x * 1.45, 0.85, e.z * 1.45]}>
                <boxGeometry args={[0.42, 0.09, 0.03]} />
                <meshBasicMaterial color="#ffd9a0" transparent opacity={0.8} />
              </mesh>
              <mesh position={[e.x * 1.32, 1.2, e.z * 1.32]}>
                <boxGeometry args={[0.32, 0.08, 0.03]} />
                <meshBasicMaterial color="#ffd9a0" transparent opacity={0.7} />
              </mesh>
            </group>
          ))}
        </group>
      )}
      {/* 四面发光条 + 板缝 */}
      <SeamBand radius={1.42} y={0.85} height={1.4} count={4} width={0.05} depth={0.03} offset={Math.PI / 4} />
      {done &&
        edges.map((e, i) => (
          <mesh key={i} position={[e.x * 1.38, 0.8, e.z * 1.38]}>
            <boxGeometry args={[0.11, 1.55, 0.09]} />
            <meshBasicMaterial color={color} transparent opacity={0.75} blending={THREE.AdditiveBlending} depthWrite={false} />
          </mesh>
        ))}
      {/* 四面橙色警示条（中段 + 底部） */}
      {done &&
        edges.map((e, i) => (
          <group key={`w${i}`}>
            <WarnBar position={[e.x * 1.48, 0.75, e.z * 1.48]} size={[0.11, 0.8, 0.11]} />
            <WarnBar position={[e.x * 1.48, 0.18, e.z * 1.48]} size={[0.11, 0.35, 0.11]} />
          </group>
        ))}
      {/* 顶部缆绳锚固台 */}
      <mesh position={[0, 1.72, 0]}>
        <cylinderGeometry args={[0.55, 0.78, 0.32, 6]} />
        {metalMat('steelDark')}
      </mesh>
      {done && <GlowRing radius={0.62} tube={0.04} color={color} y={1.88} opacity={0.7} />}
      {/* 6 根缆绳 + 中心主缆 + 能量光丝 */}
      {cables.map((c, i) => (
        <group key={i}>
          <mesh position={[c.pos[0], baseTop + 5.5, c.pos[2]]}>
            <cylinderGeometry args={[0.035, 0.035, 11, 5]} />
            <meshBasicMaterial color="#7a8ca0" transparent opacity={done ? 0.75 : 0.35} />
          </mesh>
          {done && (
            <mesh position={[c.pos[0], baseTop + 5.5, c.pos[2]]}>
              <cylinderGeometry args={[0.012, 0.012, 11, 4]} />
              <meshBasicMaterial color={color} transparent opacity={0.55} blending={THREE.AdditiveBlending} depthWrite={false} />
            </mesh>
          )}
        </group>
      ))}
      <mesh position={[0, baseTop + 5.5, 0]}>
        <cylinderGeometry args={[0.06, 0.06, 11, 5]} />
        <meshBasicMaterial color="#8fa0b4" transparent opacity={done ? 0.9 : 0.4} />
      </mesh>
      {/* 缆绳攀升舱（两台错相巡航） */}
      {done && (
        <>
          <ClimberPod color={color} phase={0} />
          <ClimberPod color={color} phase={0.5} />
        </>
      )}
      {/* 顶端天枢环站：双环 + 枢纽 + 对接节点 + 天线 */}
      {done && (
        <group position={[0, baseTop + 11, 0]}>
          <mesh position={[0, -0.75, 0]}>
            <coneGeometry args={[0.55, 0.9, 14]} />
            <meshStandardMaterial color="#3a4a55" metalness={0.7} roughness={0.4} emissive={new THREE.Color(color)} emissiveIntensity={0.3} />
          </mesh>
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[1.4, 0.13, 10, 42]} />
            <meshBasicMaterial color={color} transparent opacity={0.85} blending={THREE.AdditiveBlending} depthWrite={false} />
          </mesh>
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.9, 0.09, 8, 36]} />
            <meshBasicMaterial color="#ffd9a0" transparent opacity={0.7} blending={THREE.AdditiveBlending} depthWrite={false} />
          </mesh>
          {/* 天枢外环橙警示带 */}
          <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, 0.16]}>
            <torusGeometry args={[1.4, 0.06, 8, 42]} />
            {warnMat(0.5)}
          </mesh>
          {/* 环体装甲外沿肋条 */}
          <mesh geometry={hubRibs} raycast={() => null}>
            <meshStandardMaterial {...surface('steelMid')} />
          </mesh>
          {/* 枢纽核心 */}
          <mesh>
            <icosahedronGeometry args={[0.34, 1]} />
            <meshStandardMaterial color={color} emissive={new THREE.Color(color)} emissiveIntensity={1.4} wireframe />
          </mesh>
          {/* 6 个对接节点舱 */}
          {Array.from({ length: 6 }).map((_, i) => {
            const a = (i / 6) * Math.PI * 2
            return (
              <group key={i} position={[Math.cos(a) * 1.15, Math.sin(a) * 1.15, 0]}>
                <mesh>
                  <boxGeometry args={[0.24, 0.24, 0.34]} />
                  <meshStandardMaterial color="#3a4a55" emissive={new THREE.Color('#bfefff')} emissiveIntensity={0.5} metalness={0.7} roughness={0.4} />
                </mesh>
                <mesh position={[0, 0, 0.19]} rotation={[Math.PI / 2, 0, 0]}>
                  <torusGeometry args={[0.08, 0.022, 6, 12]} />
                  {warnMat(0.5)}
                </mesh>
              </group>
            )
          })}
          {/* 天线桅杆 */}
          <AntennaMast position={[0, 0.42, 0]} height={0.75} dishes={1} />
          <BlinkDot position={[0, -1.25, 0]} color="#ff6a1a" size={0.05} speed={1.6} />
        </group>
      )}
    </group>
  )
}
