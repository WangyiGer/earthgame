/* eslint-disable react-refresh/only-export-components -- 3D 零件/工具模块：组件与常量函数同文件导出，非 HMR 边界 */
/**
 * 月面基地组：月面发动机、氦-3 采掘机、聚变托卡马克、太阳能毯阵列、电池组、居住舱、水冰钻井、月壤打印机、月球船坞。
 * 自 Models.tsx 拆出（2026-12-18），对外经 Models.tsx 统一再导出。
 */

import * as THREE from 'three'
import { useRef, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import { SeamBand, WindowBand, WindowRow, TrussBeam, LatticeTower, RadiatorBank, Catwalk, PipeRun, BlinkDot, GlowRing, PlumeColumn, RisingSparks, AntennaMast, TokamakCage, ArmorSkin, mergedBoxes, type BoxSpec } from './Greebles'
import { surface } from '../materials/palette'
import type { ModelProps } from './modelKit'
import { phaseInfo, bodyMat, metalMat, armorMat, warnMat, steelMat, WarnBar  } from './modelKit'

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
 * 氦-3 斗轮采矿场（luna_excavator, L1 巨构）
 * 电影形象：巨型斗轮 + 输送臂 + 采矿机身（流浪地球重工业语言）。
 * ================================================================ */
export function He3Excavator({ facility, color }: ModelProps) {
  const { grow, done } = phaseInfo(facility)
  const wheelRef = useRef<THREE.Group>(null)
  useFrame((_, delta) => {
    if (wheelRef.current && done) wheelRef.current.rotation.z -= delta * 0.55
  })

  const teeth = useMemo(() => {
    const specs: BoxSpec[] = []
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2
      specs.push({ p: [Math.cos(a) * 1.15, Math.sin(a) * 1.15, 0], s: [0.18, 0.4, 0.16], r: [0, 0, a] })
    }
    // 轮辐
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2
      specs.push({ p: [Math.cos(a) * 0.58, Math.sin(a) * 0.58, 0], s: [1.1, 0.07, 0.07], r: [0, 0, a] })
    }
    return mergedBoxes(specs)
  }, [])

  return (
    <group scale={[1, grow, 1]}>
      {/* 底盘机身（陶瓷装甲） */}
      <mesh position={[0, 0.55, 0]}>
        <boxGeometry args={[2.2, 0.9, 1.4]} />
        {armorMat(color, done, 0.4)}
      </mesh>
      <SeamBand radius={1.15} y={0.55} height={0.75} count={1} width={0.02} depth={0.02} />
      {/* 机身橙警示条 */}
      {done && (
        <>
          <mesh position={[0, 0.92, 0]}>
            <boxGeometry args={[2.2, 0.06, 1.4]} />
            {warnMat(0.5)}
          </mesh>
          <WindowRow count={3} spacing={0.32} y={0.72} z={0.72} w={0.2} h={0.12} />
        </>
      )}
      {/* 履带（轮组细节） */}
      {[-0.8, 0.8].map((z, i) => (
        <group key={i} position={[0, 0.2, z]}>
          <mesh>
            <boxGeometry args={[2.4, 0.28, 0.5]} />
            {metalMat('steelDark')}
          </mesh>
          {done &&
            [-0.85, -0.3, 0.3, 0.85].map((x, j) => (
              <mesh key={j} position={[x, 0, 0.26]} rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[0.12, 0.12, 0.05, 10]} />
                {steelMat()}
              </mesh>
            ))}
        </group>
      ))}
      {/* 斗轮（旋转组） */}
      <group ref={wheelRef} position={[1.1, 1.4, 0]}>
        <mesh>
          <torusGeometry args={[1.15, 0.18, 12, 36]} />
          <meshStandardMaterial {...(done ? surface('steelMid') : { color: '#5a6068', roughness: 0.4, metalness: 0.8 })} transparent={!done} opacity={done ? 1 : 0.5} />
        </mesh>
        {done && (
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[1.1, 0.04, 8, 28]} />
            {warnMat(0.45)}
          </mesh>
        )}
        {done && (
          <mesh geometry={teeth} raycast={() => null}>
            <meshStandardMaterial {...surface('steelDark')} />
          </mesh>
        )}
        {/* 轮毂 */}
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.22, 0.22, 0.5, 12]} />
          {steelMat()}
        </mesh>
      </group>
      {/* 输送臂（桁架 + 皮带） */}
      <group position={[0.55, 2.6, 0]} rotation={[0, 0, -0.4]}>
        <TrussBeam length={2.6} height={0.2} width={0.16} segments={5} color={done ? '#39454f' : '#4a5058'} />
        {done && (
          <mesh position={[0, 0.12, 0]}>
            <boxGeometry args={[2.5, 0.03, 0.3]} />
            <meshStandardMaterial color="#243243" metalness={0.5} roughness={0.7} emissive={new THREE.Color('#ffb066')} emissiveIntensity={0.25} />
          </mesh>
        )}
      </group>
      {/* 驾驶舱 */}
      <mesh position={[-0.55, 1.35, 0]}>
        <boxGeometry args={[0.7, 0.5, 0.8]} />
        <meshStandardMaterial color="#35455a" metalness={0.6} roughness={0.4} emissive={new THREE.Color(done ? '#bfefff' : '#3a3f46')} emissiveIntensity={done ? 0.6 : 0.2} />
      </mesh>
      {done && (
        <>
          <mesh position={[-0.55, 1.62, 0]}>
            <boxGeometry args={[0.7, 0.06, 0.8]} />
            {warnMat(0.45)}
          </mesh>
          <WindowRow count={2} spacing={0.28} y={1.42} z={0.42} w={0.22} h={0.16} color="#bfefff" />
          <AntennaMast position={[-0.55, 1.66, -0.25]} height={0.6} dishes={1} />
          <BlinkDot position={[-0.95, 1.72, 0.35]} color="#ff6a1a" size={0.045} speed={2} />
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

/* ================================================================
 * 居住舱（luna_habitat, L0 设施）
 * 电影形象：圆筒舱段横卧 + 两端舱盖 + 舷窗排 + 气闸节点。
 * ================================================================ */
export function HabitatModule({ facility, color }: ModelProps) {
  const { grow, done } = phaseInfo(facility)
  return (
    <group scale={[1, grow, 1]}>
      <mesh position={[0, 0.5, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.52, 0.52, 2.4, 20]} />
        {armorMat(color, done, 0.35)}
      </mesh>
      {/* 环向板缝 */}
      {done &&
        [-0.75, 0, 0.75].map((x, i) => (
          <mesh key={i} position={[x, 0.5, 0]} rotation={[0, 0, Math.PI / 2]}>
            <torusGeometry args={[0.525, 0.02, 6, 24]} />
            <meshStandardMaterial color="#161e26" roughness={0.85} metalness={0.35} />
          </mesh>
        ))}
      {/* 筒身高密度装甲板蒙皮（横卧，轴线沿 x） */}
      {done && (
        <group position={[0, 0.5, 0]}>
          <ArmorSkin
            axis="x"
            profile={[
              [-1.05, 0.52],
              [1.05, 0.52],
            ]}
            y0={-1.05}
            y1={1.05}
            rows={6}
            cols={16}
            gap={0.14}
            protrude={0.05}
            seed={512}
            glowColor={color}
          />
        </group>
      )}
      {/* 两端舱盖 */}
      {[-1.2, 1.2].map((x, i) => (
        <mesh key={i} position={[x, 0.5, 0]} rotation={[0, 0, x > 0 ? Math.PI / 2 : -Math.PI / 2]}>
          <sphereGeometry args={[0.52, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
          {metalMat('steelDark')}
        </mesh>
      ))}
      {/* 舷窗排（正背两列） */}
      {done && (
        <>
          <WindowBand radius={0.53} y={0.5} count={9} w={0.14} h={0.1} />
          <WindowRow count={3} spacing={0.7} y={0.5} z={0.52} w={0.3} h={0.16} />
          <WindowRow count={3} spacing={0.7} y={0.5} z={-0.52} w={0.3} h={0.16} opacity={0.5} />
        </>
      )}
      {/* 支腿 + 气闸舱 */}
      {[-0.7, 0.7].map((x, i) => (
        <mesh key={i} position={[x, 0.12, 0]}>
          <boxGeometry args={[0.3, 0.24, 0.4]} />
          {metalMat('steelDark')}
        </mesh>
      ))}
      {done && (
        <group position={[0, 0.5, 0.62]}>
          <mesh>
            <boxGeometry args={[0.42, 0.38, 0.3]} />
            {metalMat('steelMid')}
          </mesh>
          <mesh position={[0, 0, 0.18]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.12, 0.03, 6, 14]} />
            {warnMat(0.5)}
          </mesh>
        </group>
      )}
      {/* 顶部天线 + 警示条 */}
      {done && (
        <>
          <WarnBar position={[0, 1.03, 0]} size={[1.6, 0.05, 0.1]} />
          <AntennaMast position={[0.6, 1.05, 0]} height={0.55} dishes={1} />
          <BlinkDot position={[-0.85, 1.05, 0]} color="#ff6a1a" size={0.04} speed={1.8} />
        </>
      )}
    </group>
  )
}

/* ================================================================
 * 极地水冰钻机（luna_drill, L0 设施 · 极区限定）
 * 电影形象：三脚钻井架 + 垂直钻柱 + 冰蓝钻头 + 管汇。
 * ================================================================ */
export function IceDrill({ facility, color }: ModelProps) {
  const { grow, done } = phaseInfo(facility)
  const legs = useMemo(
    () =>
      Array.from({ length: 3 }).map((_, i) => {
        const a = (i / 3) * Math.PI * 2 + Math.PI / 6
        return {
          pos: [Math.cos(a) * 0.62, 0.75, Math.sin(a) * 0.62] as [number, number, number],
          rot: [0, 0, -Math.cos(a) * 0.55] as [number, number, number],
        }
      }),
    [],
  )

  /** 井架横撑（合并） */
  const derrickBraces = useMemo(() => {
    const specs: BoxSpec[] = []
    for (let ring = 0; ring < 2; ring++) {
      const y = 0.7 + ring * 0.6
      for (let i = 0; i < 3; i++) {
        const a0 = (i / 3) * Math.PI * 2 + Math.PI / 6
        const a1 = ((i + 1) / 3) * Math.PI * 2 + Math.PI / 6
        const r = 0.55 - ring * 0.12
        const x0 = Math.cos(a0) * r, z0 = Math.sin(a0) * r
        const x1 = Math.cos(a1) * r, z1 = Math.sin(a1) * r
        specs.push({
          p: [(x0 + x1) / 2, y, (z0 + z1) / 2],
          s: [Math.hypot(x1 - x0, z1 - z0), 0.04, 0.04],
          r: [0, -Math.atan2(z1 - z0, x1 - x0), 0],
        })
      }
    }
    return mergedBoxes(specs)
  }, [])

  return (
    <group scale={[1, grow, 1]}>
      {/* 冰蓝底座（水冰特征色） */}
      <mesh position={[0, 0.12, 0]}>
        <cylinderGeometry args={[0.9, 1.0, 0.24, 8]} />
        <meshStandardMaterial
          color={done ? '#7cc8ff' : '#5a6068'}
          emissive={new THREE.Color(done ? '#5fa8ff' : '#3a3f46')}
          emissiveIntensity={done ? 0.5 : 0.2}
          metalness={0.4}
          roughness={0.4}
          transparent={!done}
          opacity={done ? 1 : 0.5}
        />
      </mesh>
      {/* 三脚架 */}
      {legs.map((l, i) => (
        <mesh key={i} position={l.pos} rotation={l.rot}>
          <cylinderGeometry args={[0.05, 0.06, 1.2, 8]} />
          {metalMat('steelDark')}
        </mesh>
      ))}
      {/* 井架横撑 */}
      {done && (
        <mesh geometry={derrickBraces} raycast={() => null}>
          {steelMat()}
        </mesh>
      )}
      {/* 钻柱 */}
      <mesh position={[0, 1.15, 0]}>
        <cylinderGeometry args={[0.1, 0.14, 1.7, 10]} />
        {bodyMat(color, done, 0.6)}
      </mesh>
      {/* 钻杆节环 */}
      {done &&
        [0.65, 1.15, 1.65].map((y, i) => (
          <mesh key={i} position={[0, y, 0]}>
            <cylinderGeometry args={[0.145, 0.145, 0.05, 10]} />
            {warnMat(0.45)}
          </mesh>
        ))}
      {/* 井口环 */}
      <mesh position={[0, 0.32, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.16, 0.03, 8, 18]} />
        {metalMat('metal')}
      </mesh>
      {/* 钻头冰光 + 管汇 */}
      {done && (
        <>
          <mesh position={[0, 0.35, 0]}>
            <sphereGeometry args={[0.14, 10, 10]} />
            <meshBasicMaterial color="#bfefff" transparent opacity={0.8} blending={THREE.AdditiveBlending} depthWrite={false} />
          </mesh>
          <group position={[0.85, 0, 0.3]}>
            <mesh position={[0, 0.22, 0]}>
              <boxGeometry args={[0.36, 0.32, 0.26]} />
              {metalMat('steelDark')}
            </mesh>
            <WarnBar position={[0, 0.4, 0]} size={[0.36, 0.04, 0.1]} />
            <PipeRun
              points={[
                [0, 0.3, 0],
                [-0.45, 0.3, -0.1],
                [-0.8, 0.28, -0.22],
              ]}
              radius={0.035}
              color="#3a4a58"
            />
          </group>
          <BlinkDot position={[0, 2.1, 0]} color="#7cc8ff" size={0.04} speed={1.3} />
        </>
      )}
    </group>
  )
}

/* ================================================================
 * 月壤打印站（luna_printer, L0 设施）
 * 电影形象：月壤就地打印建材 —— 方盒机体 + 两段机械臂 + 打印喷嘴。
 * ================================================================ */
export function RegolithPrinter({ facility, color }: ModelProps) {
  const { grow, done } = phaseInfo(facility)
  return (
    <group scale={[1, grow, 1]}>
      <mesh position={[0, 0.55, 0]}>
        <boxGeometry args={[1.7, 1.1, 1.3]} />
        {armorMat(color, done, 0.4)}
      </mesh>
      {/* 板缝 + 警示顶条 */}
      <SeamBand radius={0.95} y={0.55} height={0.95} count={1} width={0.02} depth={0.02} />
      {done && (
        <>
          <mesh position={[0, 1.12, 0]}>
            <boxGeometry args={[0.6, 0.06, 0.8]} />
            <meshBasicMaterial color={color} transparent opacity={0.8} blending={THREE.AdditiveBlending} depthWrite={false} />
          </mesh>
          <WarnBar position={[0, 1.13, 0.55]} size={[1.7, 0.05, 0.1]} />
          <WindowRow count={2} spacing={0.4} y={0.75} z={0.67} w={0.26} h={0.14} color="#bfefff" />
        </>
      )}
      {/* 两段打印臂（关节 + 喷嘴） */}
      <mesh position={[0.45, 1.0, 0]} rotation={[0, 0, -0.5]}>
        <boxGeometry args={[1.3, 0.13, 0.22]} />
        {metalMat('steelDark')}
      </mesh>
      <mesh position={[1.2, 1.6, 0]} rotation={[0, 0, 0.85]}>
        <boxGeometry args={[0.85, 0.11, 0.2]} />
        {metalMat('steelDark')}
      </mesh>
      {/* 关节 */}
      <mesh position={[0.95, 1.32, 0]}>
        <sphereGeometry args={[0.11, 10, 10]} />
        {steelMat()}
      </mesh>
      <mesh position={[1.55, 1.85, 0]}>
        <coneGeometry args={[0.09, 0.2, 10]} />
        {metalMat('metal')}
      </mesh>
      {/* 打印喷嘴光 + 成品堆 */}
      {done && (
        <>
          <mesh position={[1.55, 1.7, 0]}>
            <coneGeometry args={[0.07, 0.22, 10]} />
            <meshBasicMaterial color={color} transparent opacity={0.7} blending={THREE.AdditiveBlending} depthWrite={false} />
          </mesh>
          <RisingSparks count={12} radius={0.08} height={0.5} color={color} speed={1.2} origin={[1.55, 1.35, 0]} />
          {/* 打印出的砖块堆（合并） */}
          <mesh
            geometry={mergedBoxes([
              { p: [1.5, 0.12, 0.55], s: [0.3, 0.22, 0.22] },
              { p: [1.5, 0.34, 0.55], s: [0.26, 0.2, 0.2] },
              { p: [1.2, 0.11, 0.72], s: [0.22, 0.2, 0.18] },
            ])}
            raycast={() => null}
          >
            <meshStandardMaterial color="#6a7684" metalness={0.4} roughness={0.8} />
          </mesh>
          <BlinkDot position={[-0.6, 1.18, 0.45]} color="#ff6a1a" size={0.04} speed={1.9} />
        </>
      )}
    </group>
  )
}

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
