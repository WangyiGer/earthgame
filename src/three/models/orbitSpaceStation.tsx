/**
 * 轨道 / 巨构模型 · 领航员号方舟 / 环形空间站（earth_ark）
 * 自 orbitModels.tsx 拆出（2026-12-18），对外经 orbitModels.tsx 统一再导出。
 */

import * as THREE from 'three'
import { useRef, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import { SeamBand, TrussBeam, BlinkDot, AntennaMast, mergedBoxes, type BoxSpec } from './Greebles'
import { surface } from '../materials/palette'
import type { ModelProps } from './modelKit'
import { phaseInfo, warnMat, steelMat, WarnBar } from './modelKit'

/* ================================================================
 * 领航员号方舟 / 环形空间站（earth_ark, L2 奇观）
 * 电影形象：巨大的旋转环形空间站 —— 外圈装甲大环 + 分段舱体 +
 * 桁架辐条 + 中心指挥舱(MOSS) + 太阳能翼 + 对接口阵列。
 * 参照概念图：灰白装甲 + 橙红警示条 + 蜂窝桁架 + 舷窗灯带。
 * ================================================================ */
export function SpaceStation({ facility, color }: ModelProps) {
  const ringRef = useRef<THREE.Group>(null)
  const { grow, done } = phaseInfo(facility)

  useFrame((_, delta) => {
    if (!ringRef.current) return
    ringRef.current.rotation.z += delta * 0.12
  })

  /** 主环 16 段装甲舱 */
  const ringSegments = useMemo(
    () =>
      Array.from({ length: 16 }).map((_, i) => {
        const a = (i / 16) * Math.PI * 2
        return {
          pos: [Math.cos(a) * 3.0, Math.sin(a) * 3.0, 0] as [number, number, number],
          rot: -a + Math.PI / 2,
          a,
        }
      }),
    [],
  )

  /** 8 根桁架辐条定位 */
  const spokes = useMemo(
    () =>
      Array.from({ length: 8 }).map((_, i) => {
        const a = (i / 8) * Math.PI * 2
        return { pos: [Math.cos(a) * 1.72, Math.sin(a) * 1.72, 0] as [number, number, number], rot: a }
      }),
    [],
  )

  /** 主环径向肋条（外沿结构细节） */
  const ringRibs = useMemo(() => {
    const specs: BoxSpec[] = []
    for (let i = 0; i < 32; i++) {
      const a = (i / 32) * Math.PI * 2
      specs.push({
        p: [Math.cos(a) * 3.42, Math.sin(a) * 3.42, 0],
        s: [0.08, 0.34, 0.62],
        r: [0, 0, -a + Math.PI / 2],
      })
    }
    return mergedBoxes(specs)
  }, [])

  /** 舱段舷窗合并几何（一圈暖光小窗，绕环排布于各舱段外侧面） */
  const segWindows = useMemo(() => {
    const specs: BoxSpec[] = []
    for (let s = 0; s < 16; s++) {
      const a = (s / 16) * Math.PI * 2
      const rot = -a + Math.PI / 2
      for (let w = 0; w < 3; w++) {
        const dx = (w - 1) * 0.26
        // 沿舱段局部 X 偏移换算回环平面
        specs.push({
          p: [Math.cos(a) * 3.0 + dx * Math.sin(a), Math.sin(a) * 3.0 + dx * Math.cos(a), 0.3],
          s: [0.16, 0.09, 0.02],
          r: [0, 0, rot],
        })
      }
    }
    return mergedBoxes(specs)
  }, [])

  return (
    <group scale={[1, grow, 1]}>
      <group ref={ringRef}>
        {/* 主环装甲体（XY 竖直平面） */}
        <mesh>
          <torusGeometry args={[3.0, 0.42, 18, 80]} />
          <meshStandardMaterial
            color={done ? '#b8bec6' : '#5a6068'}
            emissive={new THREE.Color(done ? color : '#3a3f46')}
            emissiveIntensity={done ? 0.3 : 0.2}
            roughness={0.5}
            metalness={0.7}
            transparent={!done}
            opacity={done ? 1 : 0.5}
          />
        </mesh>
        {/* 外沿径向肋条阵列（蜂窝结构感） */}
        <mesh geometry={ringRibs} raycast={() => null}>
          <meshStandardMaterial {...(done ? surface('metal') : { color: '#5a6068', roughness: 0.5, metalness: 0.72 })} transparent={!done} opacity={done ? 1 : 0.5} />
        </mesh>
        {/* 主环警示带：外沿 + 中部 + 内沿三条 */}
        {done && (
          <>
            <mesh>
              <torusGeometry args={[3.0, 0.075, 8, 80]} />
              {warnMat(0.5)}
            </mesh>
            <mesh>
              <torusGeometry args={[2.72, 0.06, 8, 80]} />
              {warnMat(0.45)}
            </mesh>
            <mesh>
              <torusGeometry args={[2.62, 0.075, 8, 80]} />
              {warnMat(0.45)}
            </mesh>
          </>
        )}
        {/* 分段舱体（16 段，顶面橙条 + 侧面细节块） */}
        {ringSegments.map((s, i) => (
          <group key={i} position={s.pos} rotation={[0, 0, s.rot]}>
            <mesh>
              <boxGeometry args={[1.05, 0.44, 0.56]} />
              <meshStandardMaterial {...(done ? surface('steelDark') : { color: '#5a6068', roughness: 0.6, metalness: 0.6 })} transparent={!done} opacity={done ? 1 : 0.5} />
            </mesh>
            {done && (
              <>
                <WarnBar position={[0, 0.26, 0]} size={[1.05, 0.05, 0.16]} />
                {/* 舱段侧板缝 */}
                <mesh position={[0, -0.02, 0.3]}>
                  <boxGeometry args={[1.08, 0.3, 0.03]} />
                  <meshStandardMaterial color="#1a242e" roughness={0.85} metalness={0.35} />
                </mesh>
                {/* 舱段对接环 */}
                <mesh position={[-0.56, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
                  <torusGeometry args={[0.14, 0.035, 6, 14]} />
                  <meshStandardMaterial {...surface('steelMid')} />
                </mesh>
              </>
            )}
          </group>
        ))}
        {/* 舱段舷窗（一圈暖光窗，单 mesh） */}
        {done && (
          <mesh geometry={segWindows} raycast={() => null}>
            <meshBasicMaterial color="#ffd9a0" transparent opacity={0.88} />
          </mesh>
        )}
        {/* 内圈细轨（青蓝发光） */}
        <mesh>
          <torusGeometry args={[2.3, 0.07, 8, 56]} />
          <meshBasicMaterial color={color} transparent opacity={done ? 0.75 : 0.25} blending={THREE.AdditiveBlending} depthWrite={false} />
        </mesh>
        {/* 桁架辐条（X 形桁架） */}
        {spokes.map((s, i) => (
          <group key={i} position={s.pos} rotation={[0, 0, s.rot]}>
            <group rotation={[0, 0, Math.PI / 2]}>
              <TrussBeam length={2.6} height={0.22} width={0.16} segments={4} color={done ? '#3d4f63' : '#4a5058'} />
            </group>
          </group>
        ))}
        {/* 中心指挥舱：球 + 上下锥舱 + 环带窗 */}
        <mesh>
          <sphereGeometry args={[0.62, 28, 28]} />
          <meshStandardMaterial
            color={done ? '#aab2ba' : '#5a6068'}
            metalness={0.8}
            roughness={0.3}
            emissive={new THREE.Color(done ? '#ffd9a0' : '#3a3f46')}
            emissiveIntensity={done ? 0.6 : 0.2}
            transparent={!done}
            opacity={done ? 1 : 0.5}
          />
        </mesh>
        {/* 指挥舱装甲分瓣 */}
        <SeamBand radius={0.63} height={0.5} count={10} width={0.03} depth={0.015} />
        {done && (
          <>
            <mesh position={[0, 0.95, 0]}>
              <coneGeometry args={[0.32, 0.78, 14]} />
              <meshStandardMaterial color="#3a4a55" metalness={0.7} roughness={0.4} emissive={new THREE.Color(color)} emissiveIntensity={0.3} />
            </mesh>
            <mesh position={[0, -0.95, 0]}>
              <coneGeometry args={[0.32, 0.78, 14]} />
              <meshStandardMaterial color="#3a4a55" metalness={0.7} roughness={0.4} emissive={new THREE.Color(color)} emissiveIntensity={0.3} />
            </mesh>
            {/* 上下对接锥警示环 */}
            <mesh position={[0, 0.7, 0]} rotation={[Math.PI / 2, 0, 0]}>
              <torusGeometry args={[0.36, 0.035, 8, 20]} />
              {warnMat(0.5)}
            </mesh>
            <mesh position={[0, -0.7, 0]} rotation={[Math.PI / 2, 0, 0]}>
              <torusGeometry args={[0.36, 0.035, 8, 20]} />
              {warnMat(0.5)}
            </mesh>
          </>
        )}
        {/* 环带窗 */}
        {done && (
          <mesh>
            <torusGeometry args={[0.5, 0.04, 8, 36]} />
            <meshBasicMaterial color="#bfefff" transparent opacity={0.9} />
          </mesh>
        )}
        {/* 太阳能翼板（左右两对 + 板栅格线） */}
        {done && (
          <>
            {[-1, 1].map((side) => (
              <group key={side} position={[side * 1.5, 0, 0]}>
                <mesh>
                  <boxGeometry args={[1.75, 0.025, 0.42]} />
                  <meshStandardMaterial color="#ffd9a0" emissive={new THREE.Color('#ffb066')} emissiveIntensity={0.4} transparent opacity={0.55} metalness={0.5} roughness={0.4} />
                </mesh>
                {/* 翅板栅格 */}
                <mesh>
                  <boxGeometry args={[1.78, 0.012, 0.45]} />
                  <meshBasicMaterial color="#8a6a40" wireframe transparent opacity={0.6} />
                </mesh>
                {/* 翼根铰链 */}
                <mesh position={[-side * 0.95, 0, 0]}>
                  <cylinderGeometry args={[0.055, 0.055, 0.36, 8]} />
                  {steelMat()}
                </mesh>
              </group>
            ))}
          </>
        )}
        {/* 指挥舱顶部天线桅杆 */}
        {done && <AntennaMast position={[0, 1.32, 0]} height={0.85} dishes={2} />}
        {/* MOSS 核心红点 + 航灯 */}
        <mesh position={[0.62, 0.28, 0]}>
          <sphereGeometry args={[0.07, 10, 10]} />
          <meshBasicMaterial color="#ff3b30" />
        </mesh>
        {done && (
          <>
            <BlinkDot position={[0, -1.32, 0]} color="#ff3b30" size={0.05} speed={1.8} />
            <BlinkDot position={[3.45, 0, 0]} color="#ff6a1a" size={0.045} speed={2.4} />
            <BlinkDot position={[-3.45, 0, 0]} color="#ff6a1a" size={0.045} speed={2.4} />
            <mesh position={[0, 0.72, 0]}>
              <boxGeometry args={[0.16, 0.03, 0.16]} />
              {warnMat(0.5)}
            </mesh>
          </>
        )}
      </group>
    </group>
  )
}
