/**
 * 轨道 / 巨构模型 · 赤道转向阵列（SteeringArray）
 * 自 orbitModels.tsx 拆出（2026-12-18），对外经 orbitModels.tsx 统一再导出。
 */

import * as THREE from 'three'
import { useMemo } from 'react'
import { Catwalk, PipeRun, GlowRing, PlumeColumn, RisingSparks, AntennaMast, ArmorSkin, mergedBoxes, type BoxSpec } from './Greebles'
import type { ModelProps } from './modelKit'
import { phaseInfo, metalMat, armorMat, warnMat } from './modelKit'

/* ================================================================
 * 赤道转向发动机（earth_steering, L1 巨构）
 * 电影形象：斜塔 + 大型侧向喷口，成链切向喷流驱动地球停转。
 * ================================================================ */
export function SteeringArray({ facility, color }: ModelProps) {
  const { grow, done } = phaseInfo(facility)

  /** 塔身板缝（塔身局部系：随收腰半径 1.05→0.52） */
  const towerSeams = useMemo(() => {
    const specs: BoxSpec[] = []
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2
      for (const ly of [-1.5, -0.5, 0.5, 1.5]) {
        const r = 1.05 + (0.52 - 1.05) * ((ly + 2.3) / 4.6)
        specs.push({ p: [Math.cos(a) * (r + 0.015), ly, Math.sin(a) * (r + 0.015)], s: [0.035, 0.85, 0.06], r: [0, -a, 0] })
      }
    }
    return mergedBoxes(specs)
  }, [])

  /** 塔身舷窗（塔身局部系） */
  const towerWindows = useMemo(() => {
    const specs: BoxSpec[] = []
    for (let face = 0; face < 6; face++) {
      const a = (face / 6) * Math.PI * 2
      const rows = [-1.3, -0.25, 0.8]
      for (const ly of rows) {
        const r = 1.05 + (0.52 - 1.05) * ((ly + 2.3) / 4.6)
        specs.push({ p: [Math.cos(a) * (r + 0.02), ly, Math.sin(a) * (r + 0.02)], s: [0.18, 0.09, 0.025], r: [0, -a, 0] })
      }
    }
    return mergedBoxes(specs)
  }, [])

  return (
    <group scale={[1, grow, 1]} rotation={[0, 0.35, 0]}>
      {/* 环形基座 + 中央圆盘 */}
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0.18, 0]}>
        <torusGeometry args={[1.35, 0.16, 10, 36]} />
        {metalMat('steelDark')}
      </mesh>
      {done && (
        <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0.24, 0]}>
          <torusGeometry args={[1.35, 0.08, 8, 36]} />
          {warnMat(0.6)}
        </mesh>
      )}
      <mesh position={[0, 0.2, 0]}>
        <cylinderGeometry args={[1.15, 1.4, 0.4, 10]} />
        {metalMat('steelDark')}
      </mesh>
      {/* 基座检修环 */}
      {done && <Catwalk radius={1.28} y={0.42} postCount={12} />}
      {/* 倾斜主塔（陶瓷装甲） */}
      <mesh position={[0.3, 2.4, 0]} rotation={[0, 0, 0.3]}>
        <cylinderGeometry args={[0.52, 1.05, 4.6, 8]} />
        {armorMat(color, done, 0.5)}
      </mesh>
      {/* 塔身蜂窝线框 */}
      {done && (
        <mesh position={[0.3, 2.4, 0]} rotation={[0, 0, 0.3]}>
          <cylinderGeometry args={[0.55, 1.08, 4.62, 8, 2, true]} />
          <meshBasicMaterial color={color} wireframe transparent opacity={0.18} depthWrite={false} />
        </mesh>
      )}
      {/* 塔身高密度装甲板蒙皮（随塔身倾斜，profile 与收腰一致） */}
      {done && (
        <group position={[0.3, 2.4, 0]} rotation={[0, 0, 0.3]}>
          <ArmorSkin
            profile={[
              [-2.3, 1.05],
              [2.3, 0.52],
            ]}
            y0={-2.15}
            y1={2.15}
            rows={10}
            cols={16}
            gap={0.12}
            protrude={0.06}
            seed={421}
            glowColor={color}
          />
        </group>
      )}
      {/* 塔身板缝 + 舷窗（塔身倾斜局部系，贴收腰半径） */}
      <group position={[0.3, 2.4, 0]} rotation={[0, 0, 0.3]}>
        <mesh geometry={towerSeams} raycast={() => null}>
          <meshStandardMaterial color="#161e26" roughness={0.85} metalness={0.35} />
        </mesh>
        {done && (
          <mesh geometry={towerWindows} raycast={() => null}>
            <meshBasicMaterial color="#ffd9a0" transparent opacity={0.82} />
          </mesh>
        )}
      </group>
      {/* 塔身发光环带 + 橙警示带（塔身局部系：贴收腰半径 1.05→0.52，消除浮空） */}
      {done && (
        <group position={[0.3, 2.4, 0]} rotation={[0, 0, 0.3]}>
          {[-1.85, -1.05, -0.25, 0.55, 1.35, 2.05].map((ly, i) => {
            const r = 1.05 + (0.52 - 1.05) * ((ly + 2.3) / 4.6)
            return (
              <group key={i} position={[0, ly, 0]}>
                <GlowRing radius={r + 0.045} tube={0.05} color={color} opacity={0.5} />
                <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, -0.07, 0]}>
                  <torusGeometry args={[r + 0.02, 0.1, 8, 28]} />
                  {warnMat(0.55)}
                </mesh>
              </group>
            )
          })}
          {/* 塔顶天线（局部系，随塔倾斜） */}
          <AntennaMast position={[0, 2.42, 0]} height={0.8} dishes={2} />
        </group>
      )}
      {/* 大型侧喷口（朝 -X 切向） */}
      <mesh position={[-0.88, 3.1, 0]} rotation={[0, 0, -Math.PI / 2]}>
        <cylinderGeometry args={[0.36, 0.5, 0.5, 12]} />
        <meshStandardMaterial
          color={done ? color : '#5a6068'}
          emissive={new THREE.Color(done ? color : '#3a3f46')}
          emissiveIntensity={done ? 1.2 : 0.3}
          metalness={0.5}
          roughness={0.4}
          transparent={!done}
          opacity={done ? 1 : 0.5}
        />
      </mesh>
      {done && (
        <mesh position={[-0.88, 3.1, 0]} rotation={[0, 0, -Math.PI / 2]}>
          <torusGeometry args={[0.52, 0.08, 8, 24]} />
          {warnMat(0.55)}
        </mesh>
      )}
      {/* 塔肩副喷口 */}
      <mesh position={[-0.1, 4.0, 0]} rotation={[0, 0, -Math.PI / 2 - 0.3]}>
        <cylinderGeometry args={[0.2, 0.28, 0.4, 10]} />
        <meshStandardMaterial
          color={done ? color : '#5a6068'}
          emissive={new THREE.Color(done ? color : '#3a3f46')}
          emissiveIntensity={done ? 1.0 : 0.3}
          metalness={0.5}
          roughness={0.4}
          transparent={!done}
          opacity={done ? 1 : 0.5}
        />
      </mesh>
      {/* 冷却管路（塔侧） */}
      {done && (
        <PipeRun
          points={[
            [0.75, 0.5, 0.55],
            [0.95, 1.8, 0.55],
            [0.55, 3.4, 0.5],
            [-0.4, 3.55, 0.42],
          ]}
          radius={0.055}
          color="#3a4a58"
          emissive={color}
        />
      )}
      {/* 切向喷流（水平向 -X 喷出，电影转向机形态）+ 底部光晕 */}
      {done && (
        <>
          <group position={[-1.15, 3.1, 0]} rotation={[0, 0, Math.PI / 2]}>
            <PlumeColumn height={4.6} rBottom={0.68} rTop={0.3} origin={[0, 0, 0]} coreColor="#e8f6ff" midColor="#80c8ff" haloColor="#4aa8e8" />
            <RisingSparks count={36} radius={0.42} height={4.0} color="#cfeeff" speed={2.2} origin={[0, 0.1, 0]} />
          </group>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.06, 0]}>
            <ringGeometry args={[1.1, 2.0, 28]} />
            <meshBasicMaterial color={color} transparent opacity={0.2} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} />
          </mesh>
        </>
      )}
    </group>
  )
}
