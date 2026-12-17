/**
 * 月球基地模型 · 能源：LunaEngine / FusionTokamak / SolarPanel / SolarBlanket / BatteryBank
 * 自 lunarModels.tsx 拆出（2026-12-18），对外经 lunarModels.tsx 统一再导出。
 */

import * as THREE from 'three'
import { useMemo } from 'react'
import { SeamBand, WindowRow, RadiatorBank, Catwalk, BlinkDot, GlowRing, PlumeColumn, RisingSparks, AntennaMast, TokamakCage, ArmorSkin, mergedBoxes, type BoxSpec } from './Greebles'
import { surface } from '../materials/palette'
import type { ModelProps } from './modelKit'
import { phaseInfo, metalMat, armorMat, warnMat, steelMat, WarnBar } from './modelKit'

/* ================================================================
 * 月球护航发动机（luna_engine, L2 奇观）
 * 电影形象：月面三台蓝色巨柱发动机，启航时护航月球。
 * ================================================================ */
export function LunaEngine({ facility, color }: ModelProps) {
  const { grow, done } = phaseInfo(facility)

  /** 三柱间横撑（合并） */
  const braces = useMemo(() => {
    const specs: BoxSpec[] = []
    const pts: [number, number][] = []
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + Math.PI / 6
      pts.push([Math.cos(a) * 1.35, Math.sin(a) * 1.35])
    }
    for (let i = 0; i < 3; i++) {
      const [x0, z0] = pts[i]
      const [x1, z1] = pts[(i + 1) % 3]
      for (const y of [1.1, 2.3]) {
        specs.push({
          p: [(x0 + x1) / 2, y, (z0 + z1) / 2],
          s: [Math.hypot(x1 - x0, z1 - z0) * 0.9, 0.08, 0.08],
          r: [0, -Math.atan2(z1 - z0, x1 - x0), 0],
        })
      }
    }
    return mergedBoxes(specs)
  }, [])

  return (
    <group scale={[1, grow, 1]}>
      {/* 环形基座 */}
      <mesh position={[0, 0.2, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[2.1, 0.14, 8, 8]} />
        {metalMat('steelDark')}
      </mesh>
      {done && (
        <mesh position={[0, 0.26, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[2.1, 0.07, 8, 28]} />
          {warnMat(0.5)}
        </mesh>
      )}
      {/* 三根蓝色巨柱 */}
      {Array.from({ length: 3 }).map((_, i) => {
        const a = (i / 3) * Math.PI * 2 + Math.PI / 6
        return (
          <group key={i} position={[Math.cos(a) * 1.35, 0, Math.sin(a) * 1.35]}>
            <mesh position={[0, 1.8, 0]}>
              <cylinderGeometry args={[0.32, 0.42, 3.6, 8]} />
              {armorMat(color, done, 0.55)}
            </mesh>
            {/* 柱身板缝 + 警示环 */}
            <SeamBand radius={0.38} y={1.8} height={3.2} count={6} width={0.035} depth={0.02} />
            {done && (
              <>
                {/* 柱身装甲板蒙皮 */}
                <ArmorSkin
                  profile={[
                    [0.1, 0.41],
                    [3.5, 0.33],
                  ]}
                  y0={0.25}
                  y1={3.35}
                  rows={8}
                  cols={8}
                  gap={0.12}
                  protrude={0.05}
                  seed={300 + i * 97}
                  glowColor={color}
                />
                <mesh position={[0, 1.2, 0]}>
                  <cylinderGeometry args={[0.42, 0.42, 0.12, 10]} />
                  {warnMat(0.5)}
                </mesh>
                <mesh position={[0, 2.6, 0]}>
                  <cylinderGeometry args={[0.37, 0.37, 0.1, 10]} />
                  {warnMat(0.45)}
                </mesh>
                {/* 柱顶喷口（深色收敛段 + 内芯微光，压住过曝） */}
                <mesh position={[0, 3.68, 0]}>
                  <cylinderGeometry args={[0.26, 0.34, 0.22, 12]} />
                  <meshStandardMaterial color="#2e3944" emissive={new THREE.Color(color)} emissiveIntensity={0.45} metalness={0.7} roughness={0.42} />
                </mesh>
                <mesh position={[0, 3.8, 0]}>
                  <cylinderGeometry args={[0.16, 0.16, 0.06, 12]} />
                  <meshBasicMaterial color={color} transparent opacity={0.7} blending={THREE.AdditiveBlending} depthWrite={false} />
                </mesh>
                <GlowRing radius={0.38} tube={0.04} color={color} y={3.6} opacity={0.5} />
                {/* 柱底基座 */}
                <mesh position={[0, 0.25, 0]}>
                  <cylinderGeometry args={[0.46, 0.5, 0.3, 8]} />
                  {metalMat('steelDark')}
                </mesh>
              </>
            )}
          </group>
        )
      })}
      {/* 柱间横撑 */}
      {done && (
        <mesh geometry={braces} raycast={() => null}>
          {steelMat()}
        </mesh>
      )}
      {/* 中央等离子核心 + 光柱 */}
      {done && (
        <>
          <mesh position={[0, 3.4, 0]}>
            <icosahedronGeometry args={[0.4, 1]} />
            <meshBasicMaterial color="#bfefff" transparent opacity={0.6} blending={THREE.AdditiveBlending} depthWrite={false} />
          </mesh>
          <PlumeColumn height={2.6} rBottom={0.42} rTop={0.22} origin={[0, 3.75, 0]} coreColor="#dff2ff" midColor="#80c8ff" haloColor="#4aa8e8" />
          <RisingSparks count={30} radius={0.5} height={2.2} color="#cfeeff" speed={1.3} origin={[0, 3.8, 0]} />
          <Catwalk radius={1.9} y={0.55} postCount={12} railHeight={0.1} />
          <BlinkDot position={[0, 4.6, 0]} color="#ff3b30" size={0.055} speed={2} />
        </>
      )}
    </group>
  )
}

/* ================================================================
 * 托卡马克聚变电站（luna_fusion, L1 巨构）
 * 电影形象：甜甜圈反应堆 + 磁线圈环 + 中央螺线管 + 冷却管路。
 * ================================================================ */
export function FusionTokamak({ facility, color }: ModelProps) {
  const { grow, done } = phaseInfo(facility)

  /** 冷却管环（水平，20 段弯管合并） */
  const cryoRing = useMemo(() => {
    const specs: BoxSpec[] = []
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * Math.PI * 2
      const a2 = ((i + 1) / 20) * Math.PI * 2
      const x1 = Math.cos(a) * 1.62, z1 = Math.sin(a) * 1.62
      const x2 = Math.cos(a2) * 1.62, z2 = Math.sin(a2) * 1.62
      specs.push({
        p: [(x1 + x2) / 2, 0.55, (z1 + z2) / 2],
        s: [Math.hypot(x2 - x1, z2 - z1), 0.07, 0.07],
        r: [0, -Math.atan2(z2 - z1, x2 - x1), 0],
      })
    }
    return mergedBoxes(specs)
  }, [])

  return (
    <group scale={[1, grow, 1]}>
      {/* 基座 */}
      <mesh position={[0, 0.15, 0]}>
        <cylinderGeometry args={[1.5, 1.65, 0.3, 12]} />
        {metalMat('steelDark')}
      </mesh>
      {done && (
        <mesh position={[0, 0.31, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[1.45, 0.06, 8, 28]} />
          {warnMat(0.5)}
        </mesh>
      )}
      {/* 真空室甜甜圈（水平，陶瓷装甲） */}
      <mesh position={[0, 1.0, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[1.0, 0.38, 16, 44]} />
        {armorMat(color, done, 0.55)}
      </mesh>
      {/* 鸟笼式环向场线圈（12 个竖直大圆环包裹） */}
      <TokamakCage count={12} radius={1.45} tube={0.055} y={1.0} color={done ? '#bfefff' : '#7a8a98'} emissive={done ? 0.3 : 0.1} />
      {/* 中央螺线管 */}
      <mesh position={[0, 1.0, 0]}>
        <cylinderGeometry args={[0.28, 0.28, 1.6, 12]} />
        <meshStandardMaterial {...(done ? surface('steelMid') : { color: '#5a6068', roughness: 0.4, metalness: 0.75 })} transparent={!done} opacity={done ? 1 : 0.5} />
      </mesh>
      {done && (
        <mesh position={[0, 1.82, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.3, 0.04, 8, 20]} />
          <meshBasicMaterial color="#bfefff" />
        </mesh>
      )}
      {/* 外沿水平橙警示环 */}
      {done && (
        <mesh position={[0, 1.0, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[1.55, 0.05, 8, 44]} />
          {warnMat(0.5)}
        </mesh>
      )}
      {/* 冷却管环 + 控制舱 + 散热 + 核心 */}
      {done && (
        <>
          <mesh geometry={cryoRing} raycast={() => null}>
            <meshStandardMaterial {...surface('steelMid')} />
          </mesh>
          <group position={[1.85, 0, 0]}>
            <mesh position={[0, 0.38, 0]}>
              <boxGeometry args={[0.6, 0.76, 0.5]} />
              {metalMat('steelDark')}
            </mesh>
            <WindowRow count={2} spacing={0.22} y={0.55} z={0.27} w={0.15} h={0.1} />
            <WarnBar position={[0, 0.78, 0]} size={[0.6, 0.05, 0.12]} />
            <AntennaMast position={[0, 0.8, 0]} height={0.5} dishes={1} />
          </group>
          <RadiatorBank position={[-1.75, 0.55, 0]} count={4} w={0.5} h={0.42} gap={0.13} glow={color} />
          {/* 等离子核心 */}
          <mesh position={[0, 1.0, 0]}>
            <icosahedronGeometry args={[0.3, 1]} />
            <meshBasicMaterial color="#bfefff" transparent opacity={0.85} blending={THREE.AdditiveBlending} depthWrite={false} />
          </mesh>
          <BlinkDot position={[0, 1.95, 0]} color="#ff6a1a" size={0.05} speed={1.5} />
        </>
      )}
    </group>
  )
}

/* ================================================================
 * 太阳能毯阵列（luna_solar, L0 设施）
 * 电影形象：卷轴展开的超薄光伏毯，月昼发电。
 * ================================================================ */
/** 单块光伏毯面板（深蓝电池片 + 加密分块网格） */
function SolarPanel({ w, d, color, done }: { w: number; d: number; color: string; done: boolean }) {
  const grid = useMemo(() => {
    const specs: BoxSpec[] = []
    const cols = 7
    const rows = 4
    for (let i = 0; i <= cols; i++) {
      const x = -w / 2 + (i / cols) * w
      specs.push({ p: [x, 0.03, 0], s: [0.014, 0.014, d] })
    }
    for (let j = 0; j <= rows; j++) {
      const z = -d / 2 + (j / rows) * d
      specs.push({ p: [0, 0.03, z], s: [w, 0.014, 0.014] })
    }
    return mergedBoxes(specs)
  }, [w, d])
  return (
    <>
      <mesh>
        <boxGeometry args={[w, 0.05, d]} />
        <meshStandardMaterial
          color={done ? '#0d1f3c' : '#5a6068'}
          emissive={new THREE.Color(done ? color : '#3a3f46')}
          emissiveIntensity={done ? 0.5 : 0.2}
          roughness={0.3}
          metalness={0.4}
          transparent={!done}
          opacity={done ? 1 : 0.5}
        />
      </mesh>
      <mesh geometry={grid} raycast={() => null}>
        <meshStandardMaterial
          color={done ? '#2a4060' : '#4a5058'}
          metalness={0.5}
          roughness={0.5}
          emissive={new THREE.Color(done ? color : '#3a3f46')}
          emissiveIntensity={done ? 0.3 : 0.15}
          transparent={!done}
          opacity={done ? 1 : 0.5}
        />
      </mesh>
    </>
  )
}

export function SolarBlanket({ facility, color }: ModelProps) {
  const { grow, done } = phaseInfo(facility)

  return (
    <group scale={[1, grow, 1]}>
      {/* 卷收筒（卷轴展开的超薄光伏毯） */}
      <mesh position={[0, 0.38, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.12, 0.12, 2.4, 12]} />
        {metalMat('metal')}
      </mesh>
      {done &&
        [-1.21, 1.21].map((x, i) => (
          <mesh key={i} position={[x, 0.38, 0]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.15, 0.15, 0.07, 10]} />
            {warnMat(0.6)}
          </mesh>
        ))}
      {/* 第一段展开毯（贴近卷轴，倾斜较大） */}
      <group position={[0, 0.6, -0.5]} rotation={[-0.45, 0, 0]}>
        <SolarPanel w={2.2} d={1.0} color={color} done={done} />
      </group>
      {/* 第二段展开毯（外沿更平，朝天） */}
      <group position={[0, 0.86, -1.45]} rotation={[-0.15, 0, 0]}>
        <SolarPanel w={2.2} d={1.0} color={color} done={done} />
      </group>
      {/* 两段衔接铰链发光条 */}
      <mesh position={[0, 0.78, -0.98]} rotation={[-0.3, 0, 0]}>
        <boxGeometry args={[2.2, 0.04, 0.05]} />
        <meshBasicMaterial color={done ? color : '#3a3f46'} transparent opacity={done ? 0.8 : 0.3} blending={THREE.AdditiveBlending} depthWrite={false} />
      </mesh>
      {/* 卷轴支架 */}
      {[-0.9, 0.9].map((x, i) => (
        <mesh key={i} position={[x, 0.2, 0.05]} rotation={[0.4, 0, 0]}>
          <cylinderGeometry args={[0.03, 0.04, 0.5, 8]} />
          {metalMat('steelDark')}
        </mesh>
      ))}
      {/* 外沿支撑（第二段） */}
      {[-0.9, 0.9].map((x, i) => (
        <mesh key={i} position={[x, 0.45, -1.85]}>
          <cylinderGeometry args={[0.025, 0.035, 0.9, 8]} />
          {metalMat('steelDark')}
        </mesh>
      ))}
      {/* 接线盒 */}
      <group position={[0, 0.16, 0.6]}>
        <mesh>
          <boxGeometry args={[0.34, 0.22, 0.2]} />
          {metalMat('steelDark')}
        </mesh>
        {done && (
          <>
            <WarnBar position={[0, 0.13, 0]} size={[0.34, 0.035, 0.08]} />
            <BlinkDot position={[0, 0.16, 0.12]} color="#7cc8ff" size={0.03} speed={1.2} />
          </>
        )}
      </group>
    </group>
  )
}

/* ================================================================
 * 蓄电池组（luna_battery, L0 设施）
 * 电影形象：半埋月壤的方形储能块，顶部发光条 + 散热肋。
 * ================================================================ */
export function BatteryBank({ facility, color }: ModelProps) {
  const { grow, done } = phaseInfo(facility)

  /** 侧面散热肋（合并） */
  const fins = useMemo(() => {
    const specs: BoxSpec[] = []
    for (let i = 0; i < 7; i++) {
      const x = -0.6 + i * 0.2
      specs.push({ p: [x, 0.32, 0.52], s: [0.05, 0.42, 0.05] })
      specs.push({ p: [x, 0.32, -0.52], s: [0.05, 0.42, 0.05] })
    }
    return mergedBoxes(specs)
  }, [])

  return (
    <group scale={[1, grow, 1]}>
      <mesh position={[0, 0.3, 0]}>
        <boxGeometry args={[1.5, 0.6, 1.0]} />
        {armorMat(color, done, 0.4)}
      </mesh>
      {/* 板缝 */}
      <SeamBand radius={0.8} y={0.3} height={0.5} count={1} width={0.02} depth={0.02} />
      {done && (
        <mesh geometry={fins} raycast={() => null}>
          <meshStandardMaterial {...surface('steelDark')} />
        </mesh>
      )}
      {/* 顶部发光条 */}
      {done &&
        Array.from({ length: 3 }).map((_, i) => (
          <mesh key={i} position={[-0.4 + i * 0.4, 0.62, 0]}>
            <boxGeometry args={[0.24, 0.04, 0.1]} />
            <meshBasicMaterial color={color} transparent opacity={0.85} blending={THREE.AdditiveBlending} depthWrite={false} />
          </mesh>
        ))}
      {/* 基座 + 警示角标 */}
      <mesh position={[0, -0.06, 0]}>
        <boxGeometry args={[1.8, 0.16, 1.3]} />
        {metalMat('steelDark')}
      </mesh>
      {done &&
        [-0.72, 0.72].map((x, i) => (
          <WarnBar key={i} position={[x, 0.62, 0.4]} size={[0.12, 0.05, 0.12]} />
        ))}
      {done && <BlinkDot position={[0, 0.68, -0.35]} color="#7cc8ff" size={0.035} speed={1.1} />}
    </group>
  )
}
