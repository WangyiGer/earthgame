/**
 * 月球基地模型 · 登月造船厂：LunarShipyard
 * 自 lunarModels.tsx 拆出（2026-12-18），对外经 lunarModels.tsx 统一再导出。
 */

import { useMemo } from 'react'
import { TrussBeam, LatticeTower, BlinkDot, AntennaMast, mergedBoxes, type BoxSpec } from './Greebles'
import type { ModelProps } from './modelKit'
import { phaseInfo, metalMat, armorMat, warnMat, steelMat, WarnBar } from './modelKit'

/* ================================================================
 * 月面船坞（luna_shipyard, L1 巨构）
 * 电影形象：龙门吊总装运输船 —— 船坞平台 + 龙门吊 + 在建船体。
 * ================================================================ */
export function LunarShipyard({ facility, color }: ModelProps) {
  const { grow, done } = phaseInfo(facility)

  /** 脚手架立柱（合并） */
  const scaffold = useMemo(() => {
    const specs: BoxSpec[] = []
    for (const x of [-1.05, -0.55, 0.55, 1.05]) {
      for (const z of [-0.65, 0.65]) {
        specs.push({ p: [x, 1.0, z], s: [0.05, 1.5, 0.05] })
      }
    }
    // 横杆
    for (const y of [0.6, 1.2, 1.75]) {
      specs.push({ p: [0, y, 0.65], s: [2.3, 0.04, 0.04] })
      specs.push({ p: [0, y, -0.65], s: [2.3, 0.04, 0.04] })
    }
    return mergedBoxes(specs)
  }, [])

  return (
    <group scale={[1, grow, 1]}>
      <mesh position={[0, 0.14, 0]}>
        <boxGeometry args={[3.2, 0.28, 2.0]} />
        {metalMat('steelDark')}
      </mesh>
      {done && (
        <mesh position={[0, 0.29, 0]}>
          <boxGeometry args={[3.2, 0.06, 2.0]} />
          {warnMat(0.45)}
        </mesh>
      )}
      {/* 龙门吊立柱 */}
      {[-1.35, 1.35].map((x, i) => (
        <group key={i} position={[x, 1.1, 0]}>
          <mesh>
            <boxGeometry args={[0.2, 2.2, 0.2]} />
            {metalMat('steelDark')}
          </mesh>
          {done && <WarnBar position={[0, 1.15, 0]} size={[0.24, 0.08, 0.24]} />}
        </group>
      ))}
      {/* 龙门横梁（桁架） */}
      <group position={[0, 2.2, 0]}>
        <TrussBeam length={3.1} height={0.24} width={0.18} segments={6} color={done ? '#39454f' : '#4a5058'} />
      </group>
      {/* 吊钩小车 */}
      {done && (
        <group position={[0.5, 2.05, 0]}>
          <mesh>
            <boxGeometry args={[0.3, 0.16, 0.24]} />
            {metalMat('steelDark')}
          </mesh>
          <mesh position={[0, -0.28, 0]}>
            <boxGeometry args={[0.04, 0.42, 0.04]} />
            {steelMat()}
          </mesh>
          <mesh position={[0, -0.52, 0]}>
            <boxGeometry args={[0.16, 0.1, 0.12]} />
            {warnMat(0.6)}
          </mesh>
        </group>
      )}
      {/* 在建船体 */}
      <mesh position={[0, 0.85, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.24, 0.58, 2.3, 14]} />
        {armorMat(color, done, 0.5)}
      </mesh>
      <mesh position={[1.25, 0.85, 0]} rotation={[0, 0, Math.PI / 2]}>
        <coneGeometry args={[0.24, 0.55, 14]} />
        {armorMat(color, done, 0.5)}
      </mesh>
      {/* 船体板缝 */}
      {done &&
        [-0.6, 0, 0.6].map((x, i) => (
          <mesh key={i} position={[x, 0.85, 0]} rotation={[0, 0, Math.PI / 2]}>
            <torusGeometry args={[0.4, 0.018, 6, 18]} />
            <meshStandardMaterial color="#161e26" roughness={0.85} metalness={0.35} />
          </mesh>
        ))}
      {done &&
        [-0.4, 0.3].map((x, i) => (
          <mesh key={i} position={[x, 0.85, 0.3]}>
            <boxGeometry args={[0.3, 0.2, 0.05]} />
            <meshBasicMaterial color="#bfefff" transparent opacity={0.85} />
          </mesh>
        ))}
      {/* 脚手架 */}
      {done && (
        <mesh geometry={scaffold} raycast={() => null}>
          {steelMat()}
        </mesh>
      )}
      {done && (
        <>
          <group position={[-1.1, 0, 1.15]}>
            <mesh position={[0, 0.22, 0]}>
              <boxGeometry args={[0.5, 0.42, 0.36]} />
              {metalMat('steelDark')}
            </mesh>
            <WarnBar position={[0, 0.46, 0]} size={[0.5, 0.05, 0.1]} />
          </group>
          {/* 通信桁架塔 + 桅灯 */}
          <group position={[1.35, 0.3, 1.15]}>
            <LatticeTower height={1.7} baseR={0.2} topR={0.08} />
            <AntennaMast position={[0, 1.72, 0]} height={0.5} dishes={1} />
          </group>
          <BlinkDot position={[0.7, 1.4, 0]} color="#ffd9a0" size={0.05} speed={1.2} />
        </>
      )}
    </group>
  )
}
