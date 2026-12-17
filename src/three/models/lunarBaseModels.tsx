/**
 * 月球基地模型 · 基地设施：He3Excavator / HabitatModule / IceDrill / RegolithPrinter
 * 自 lunarModels.tsx 拆出（2026-12-18），对外经 lunarModels.tsx 统一再导出。
 */

import * as THREE from 'three'
import { useRef, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import { SeamBand, WindowBand, WindowRow, TrussBeam, PipeRun, BlinkDot, RisingSparks, AntennaMast, ArmorSkin, mergedBoxes, type BoxSpec } from './Greebles'
import { surface } from '../materials/palette'
import type { ModelProps } from './modelKit'
import { phaseInfo, bodyMat, metalMat, armorMat, warnMat, steelMat, WarnBar } from './modelKit'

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
