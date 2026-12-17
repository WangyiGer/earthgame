/**
 * 地球工业 / 地表模型 · 工业加工：AlloyWorks / ComponentPlant / CoolingTowers
 * 自 earthIndustryModels.tsx 拆出（2026-12-18），对外经 earthIndustryModels.tsx 统一再导出。
 */

import * as THREE from 'three'
import { useMemo } from 'react'
import { SeamBand, WindowRow, RadiatorBank, PipeRun, BlinkDot, GlowRing, RisingSparks, mergedBoxes, type BoxSpec } from './Greebles'
import { surface } from '../materials/palette'
import type { ModelProps } from './modelKit'
import { phaseInfo, metalMat, armorMat, warnMat, steelMat, WarnBar } from './modelKit'

/* ================================================================
 * 合金冶炼带（earth_smelter, L0 设施）
 * 电影形象：重工业厂房带 —— 长条厂房 + 烟囱群 + 熔炉火光 + 管道。
 * ================================================================ */
export function AlloyWorks({ facility, color }: ModelProps) {
  const { grow, done } = phaseInfo(facility)
  /** 白装甲上的深色加固板 + 侧面立管道（合并） */
  const sideArmor = useMemo(() => {
    const specs: BoxSpec[] = []
    for (let i = 0; i < 3; i++) {
      specs.push({ p: [-0.9 + i * 0.9, 0.45, 0.67], s: [0.72, 0.5, 0.06] })
      specs.push({ p: [-0.9 + i * 0.9, 0.45, -0.67], s: [0.72, 0.5, 0.06] })
    }
    specs.push({ p: [1.42, 0.7, 0.35], s: [0.12, 1.2, 0.12] })
    specs.push({ p: [1.42, 0.7, -0.35], s: [0.12, 1.2, 0.12] })
    return mergedBoxes(specs)
  }, [])
  return (
    <group scale={[1, grow, 1]}>
      <mesh position={[0, 0.62, 0]}>
        <boxGeometry args={[2.8, 1.24, 1.3]} />
        {armorMat(color, done, 0.35)}
      </mesh>
      {/* 深色加固板 + 立管道 */}
      <mesh geometry={sideArmor} raycast={() => null}>
        <meshStandardMaterial {...surface('steelDark')} />
      </mesh>
      {/* 厂房板缝 + 舷窗排 */}
      <SeamBand radius={1.42} y={0.62} height={1.1} count={1} width={0.02} depth={0.02} />
      {done && <WindowRow count={6} spacing={0.42} y={0.92} z={0.67} w={0.24} h={0.12} />}
      {done && <WindowRow count={6} spacing={0.42} y={0.92} z={-0.67} w={0.24} h={0.12} opacity={0.55} />}
      {/* 屋顶设备 + 警示条 */}
      {done && (
        <>
          <WarnBar position={[0, 1.27, 0.58]} size={[2.8, 0.05, 0.12]} />
          <WarnBar position={[0, 1.27, -0.58]} size={[2.8, 0.05, 0.12]} />
          <RadiatorBank position={[-0.9, 1.42, 0]} count={4} w={0.6} h={0.22} gap={0.14} />
        </>
      )}
      {/* 烟囱群 */}
      {[-0.9, 0, 0.9].map((x, i) => (
        <mesh key={i} position={[x, 1.28, 0]}>
          <cylinderGeometry args={[0.11, 0.16, 0.5, 10]} />
          {metalMat('steelDark')}
        </mesh>
      ))}
      {/* 主烟囱 + 环箍 */}
      <mesh position={[1.2, 1.7, 0]}>
        <cylinderGeometry args={[0.14, 0.22, 1.4, 10]} />
        {metalMat('steelDark')}
      </mesh>
      {done && (
        <>
          <mesh position={[1.2, 2.1, 0]}>
            <cylinderGeometry args={[0.17, 0.17, 0.06, 10]} />
            {warnMat(0.55)}
          </mesh>
          <BlinkDot position={[1.2, 2.44, 0]} color="#ff3b30" size={0.045} speed={2.2} />
          {/* 熔炉口火光 */}
          <mesh position={[0.45, 0.8, 0.66]}>
            <sphereGeometry args={[0.13, 10, 10]} />
            <meshBasicMaterial color="#ff7a45" transparent opacity={0.95} />
          </mesh>
          <mesh position={[0.45, 1.05, 0.66]}>
            <coneGeometry args={[0.1, 0.3, 10]} />
            <meshBasicMaterial color="#ff9a4d" transparent opacity={0.6} blending={THREE.AdditiveBlending} depthWrite={false} />
          </mesh>
          {/* 热气上升 */}
          <RisingSparks count={18} radius={0.12} height={1.2} color="#ffb066" speed={1.1} origin={[1.2, 2.4, 0]} />
          {/* 侧面管道 */}
          <PipeRun
            points={[
              [1.2, 0.55, 0.35],
              [0.6, 0.55, 0.55],
              [-0.6, 0.55, 0.55],
              [-1.3, 0.45, 0.35],
            ]}
            radius={0.05}
            color="#3a4a58"
          />
        </>
      )}
    </group>
  )
}

/* ================================================================
 * 组件工厂（earth_factory, L1 巨构）
 * 电影形象：精密组件产线 —— 厂房主体 + 圆顶洁净舱 + 传送门廊。
 * ================================================================ */
export function ComponentPlant({ facility, color }: ModelProps) {
  const { grow, done } = phaseInfo(facility)
  /** 白装甲上的深色加固板 + 侧面立管道（合并） */
  const sideArmor = useMemo(() => {
    const specs: BoxSpec[] = []
    specs.push({ p: [-0.6, 0.4, 0.82], s: [0.9, 0.45, 0.06] })
    specs.push({ p: [0.6, 0.4, 0.82], s: [0.9, 0.45, 0.06] })
    specs.push({ p: [-0.6, 0.4, -0.82], s: [0.9, 0.45, 0.06] })
    specs.push({ p: [0.6, 0.4, -0.82], s: [0.9, 0.45, 0.06] })
    specs.push({ p: [-1.18, 0.65, 0.5], s: [0.1, 1.0, 0.1] })
    specs.push({ p: [-1.18, 0.65, -0.5], s: [0.1, 1.0, 0.1] })
    return mergedBoxes(specs)
  }, [])
  return (
    <group scale={[1, grow, 1]}>
      <mesh position={[0, 0.6, 0]}>
        <boxGeometry args={[2.3, 1.2, 1.6]} />
        {armorMat(color, done, 0.35)}
      </mesh>
      {/* 深色加固板 + 立管道 */}
      <mesh geometry={sideArmor} raycast={() => null}>
        <meshStandardMaterial {...surface('steelDark')} />
      </mesh>
      {/* 板缝 + 舷窗 */}
      {done && <WindowRow count={5} spacing={0.4} y={0.78} z={0.82} w={0.22} h={0.14} color="#bfefff" />}
      {done && <WarnBar position={[0, 1.22, 0.72]} size={[2.3, 0.05, 0.1]} />}
      {done && (
        <>
          <mesh position={[0.62, 1.25, 0]}>
            <sphereGeometry args={[0.52, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2]} />
            <meshStandardMaterial color="#3a5a6a" emissive={new THREE.Color('#bfefff')} emissiveIntensity={0.6} transparent opacity={0.6} side={THREE.DoubleSide} />
          </mesh>
          <mesh position={[0.62, 1.15, 0]}>
            <sphereGeometry args={[0.3, 12, 10, 0, Math.PI * 2, 0, Math.PI / 2]} />
            <meshBasicMaterial color="#bfefff" transparent opacity={0.7} blending={THREE.AdditiveBlending} depthWrite={false} />
          </mesh>
          {/* 洁净舱骨架 */}
          <mesh position={[0.62, 1.25, 0]}>
            <sphereGeometry args={[0.55, 8, 6, 0, Math.PI * 2, 0, Math.PI / 2]} />
            <meshBasicMaterial color={color} wireframe transparent opacity={0.3} />
          </mesh>
          {/* 屋顶空调/排气 */}
          <RadiatorBank position={[-0.7, 1.35, -0.4]} count={3} w={0.5} h={0.2} gap={0.15} />
        </>
      )}
      {/* 传送门廊 */}
      <mesh position={[0, 0.12, 0]}>
        <boxGeometry args={[2.7, 0.2, 0.7]} />
        {metalMat('steelDark')}
      </mesh>
      {done && (
        <>
          {[-0.9, 0, 0.9].map((x, i) => (
            <mesh key={i} position={[x, 0.16, 0]}>
              <boxGeometry args={[0.4, 0.04, 0.06]} />
              <meshBasicMaterial color={color} transparent opacity={0.8} blending={THREE.AdditiveBlending} depthWrite={false} />
            </mesh>
          ))}
          {/* 传送带货物块（3 个，合并） */}
          <mesh
            geometry={mergedBoxes([
              { p: [-1.05, 0.3, 0], s: [0.22, 0.16, 0.22] },
              { p: [-0.55, 0.3, 0], s: [0.22, 0.16, 0.22] },
              { p: [-0.05, 0.3, 0], s: [0.22, 0.16, 0.22] },
            ])}
            raycast={() => null}
          >
            <meshStandardMaterial color="#243243" metalness={0.65} roughness={0.5} emissive={new THREE.Color('#c79bff')} emissiveIntensity={0.35} />
          </mesh>
          {/* 侧管道 */}
          <PipeRun
            points={[
              [-1.15, 1.0, -0.6],
              [-1.15, 1.0, 0.4],
              [0.2, 1.0, 0.75],
            ]}
            radius={0.045}
            color="#3a4a58"
          />
        </>
      )}
    </group>
  )
}

/* ================================================================
 * 散热塔阵列（earth_cooling, L1 巨构）
 * 电影形象：双曲线冷却塔群（LatheGeometry 曲面轮廓）+ 爬梯 + 蒸汽。
 * ================================================================ */
export function CoolingTowers({ facility, color }: ModelProps) {
  const { grow, done } = phaseInfo(facility)
  const towerGeo = useMemo(() => {
    const pts = [
      new THREE.Vector2(0.72, 0),
      new THREE.Vector2(0.85, 0.35),
      new THREE.Vector2(0.82, 0.75),
      new THREE.Vector2(0.68, 1.2),
      new THREE.Vector2(0.56, 1.5),
    ]
    return new THREE.LatheGeometry(pts, 18)
  }, [])

  /** 塔身纵向肋条（合并） */
  const towerRibs = useMemo(() => {
    const specs: BoxSpec[] = []
    for (let t = 0; t < 3; t++) {
      const x = -0.75 + t * 0.75
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2
        specs.push({ p: [x + Math.cos(a) * 0.8, 0.75, Math.sin(a) * 0.8], s: [0.035, 1.35, 0.05], r: [0, -a, 0] })
      }
    }
    return mergedBoxes(specs)
  }, [])

  /** 塔底泵组/设备箱（合并） */
  const pumps = useMemo(() => {
    const specs: BoxSpec[] = []
    for (let t = 0; t < 3; t++) {
      const x = -0.75 + t * 0.75
      specs.push({ p: [x, 0.32, 0.72], s: [0.26, 0.34, 0.26] })
      specs.push({ p: [x, 0.28, -0.72], s: [0.2, 0.26, 0.2] })
    }
    specs.push({ p: [-1.25, 0.26, 0], s: [0.3, 0.3, 0.5] })
    specs.push({ p: [1.25, 0.26, 0], s: [0.3, 0.3, 0.5] })
    return mergedBoxes(specs)
  }, [])

  return (
    <group scale={[1, grow, 1]}>
      {/* 共用设备基座 */}
      <mesh position={[0, 0.1, 0]}>
        <boxGeometry args={[2.7, 0.2, 1.7]} />
        {metalMat('steelDark')}
      </mesh>
      {done && (
        <mesh geometry={pumps} raycast={() => null}>
          <meshStandardMaterial {...surface('steelMid')} />
        </mesh>
      )}
      {[-0.75, 0, 0.75].map((x, i) => (
        <group key={i} position={[x, 0, 0]}>
          <mesh position={[0, 0.75, 0]}>
            <primitive object={towerGeo} />
            {armorMat(color, done, 0.3)}
          </mesh>
          {/* 塔底橙警示环 */}
          {done && (
            <mesh position={[0, 0.16, 0]} rotation={[Math.PI / 2, 0, 0]}>
              <torusGeometry args={[0.82, 0.05, 8, 24]} />
              {warnMat(0.45)}
            </mesh>
          )}
          {/* 塔顶发光环 */}
          {done && <GlowRing radius={0.56} tube={0.04} color={color} y={1.55} opacity={0.8} />}
          {/* 塔口蒸汽（半透锥） */}
          {done && (
            <mesh position={[0, 1.85, 0]}>
              <cylinderGeometry args={[0.34, 0.58, 0.75, 12, 1, true]} />
              <meshBasicMaterial color="#cfe4f2" transparent opacity={0.14} depthWrite={false} side={THREE.DoubleSide} />
            </mesh>
          )}
          {/* 爬梯（窄条） */}
          {done && (
            <mesh position={[0.83, 0.75, 0]}>
              <boxGeometry args={[0.05, 1.35, 0.12]} />
              {steelMat()}
            </mesh>
          )}
        </group>
      ))}
      {/* 塔身肋条 */}
      <mesh geometry={towerRibs} raycast={() => null}>
        <meshStandardMaterial {...(done ? surface('metal') : { color: '#5a6068', roughness: 0.55, metalness: 0.68 })} transparent={!done} opacity={done ? 1 : 0.5} />
      </mesh>
      {/* 塔间管道走廊 */}
      {done && (
        <>
          <PipeRun
            points={[
              [-0.75, 0.35, 0.6],
              [0, 0.35, 0.72],
              [0.75, 0.35, 0.6],
            ]}
            radius={0.06}
            color="#3a4a58"
          />
          <BlinkDot position={[0, 0.5, 0.85]} color="#ff6a1a" size={0.045} speed={1.5} />
        </>
      )}
    </group>
  )
}
