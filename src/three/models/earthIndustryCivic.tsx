/**
 * 地球工业 / 地表模型 · 地下城与民生：UndercityGate / DomeCity / StorageDepot
 * 自 earthIndustryModels.tsx 拆出（2026-12-18），对外经 earthIndustryModels.tsx 统一再导出。
 */

import * as THREE from 'three'
import { useMemo } from 'react'
import { SeamBand, Catwalk, BlinkDot, GlowRing, CityLights, ArmorSkin, mergedBoxes, mergedRods, type BoxSpec } from './Greebles'
import { surface } from '../materials/palette'
import type { ModelProps } from './modelKit'
import { phaseInfo, metalMat, armorMat, warnMat, steelMat, WarnBar } from './modelKit'

/* ================================================================
 * 地下城集结区（earth_underground, L0 设施）
 * 电影形象：六角形地表入口 + 下陷锥形通道 + 周界灯带与闸门。
 * ================================================================ */
export function UndercityGate({ facility, color }: ModelProps) {
  const { grow, done } = phaseInfo(facility)
  const edgeLights = useMemo(() => {
    const specs: BoxSpec[] = []
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + Math.PI / 6
      specs.push({ p: [Math.cos(a) * 1.28, 0.36, Math.sin(a) * 1.28], s: [0.09, 0.09, 0.09] })
    }
    return mergedBoxes(specs)
  }, [])
  return (
    <group scale={[1, grow, 1]}>
      <mesh position={[0, 0.16, 0]}>
        <cylinderGeometry args={[1.25, 1.45, 0.32, 8]} />
        {armorMat(color, done, 0.4)}
      </mesh>
      {/* 六角面板拼缝 */}
      <SeamBand radius={1.3} y={0.16} height={0.28} count={6} width={0.05} depth={0.03} offset={Math.PI / 6} />
      <mesh position={[0, -0.5, 0]} rotation={[Math.PI, 0, 0]}>
        <coneGeometry args={[0.9, 1.3, 8]} />
        <meshStandardMaterial color="#0a0f16" metalness={0.3} roughness={0.8} />
      </mesh>
      <mesh position={[0, 0.1, 0]}>
        <cylinderGeometry args={[0.82, 0.9, 0.7, 8]} />
        <meshBasicMaterial color="#04070c" />
      </mesh>
      {/* 入口闸门桥（两片装甲门向两侧停开） */}
      {done && (
        <>
          {[-1, 1].map((s) => (
            <mesh key={s} position={[s * 0.98, 0.34, 0]}>
              <boxGeometry args={[0.42, 0.1, 0.86]} />
              <meshStandardMaterial color="#39454f" metalness={0.7} roughness={0.5} emissive={new THREE.Color(color)} emissiveIntensity={0.25} />
            </mesh>
          ))}
          {/* 周界警示环 */}
          <GlowRing radius={1.18} tube={0.045} color={color} y={0.36} opacity={0.6} />
          {/* 入口上方横梁 + 信号灯 */}
          <mesh position={[0, 0.62, -0.98]}>
            <boxGeometry args={[1.5, 0.1, 0.12]} />
            {metalMat('steelDark')}
          </mesh>
          <BlinkDot position={[0, 0.72, -0.98]} color="#ff6a1a" size={0.05} speed={1.6} />
        </>
      )}
      {done && (
        <mesh geometry={edgeLights} raycast={() => null}>
          <meshBasicMaterial color={color} transparent opacity={0.9} blending={THREE.AdditiveBlending} depthWrite={false} />
        </mesh>
      )}
    </group>
  )
}

/* ================================================================
 * 永昼穹顶城市（luna_dome, L2 奇观）
 * 电影形象：六边形玻璃穹顶 + 内部城市灯海 + 分瓣框架 + 极光环。
 * ================================================================ */
export function DomeCity({ facility, color }: ModelProps) {
  const { grow, done } = phaseInfo(facility)
  return (
    <group scale={[1, grow, 1]}>
      {/* 底座环 + 警示环 */}
      <mesh position={[0, 0.1, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[2.1, 0.12, 8, 8]} />
        {metalMat('steelDark')}
      </mesh>
      {done && (
        <mesh position={[0, 0.12, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[2.1, 0.07, 8, 28]} />
          {warnMat(0.55)}
        </mesh>
      )}
      {/* 底座侧板缝 */}
      <SeamBand radius={2.12} y={0.1} height={0.2} count={12} width={0.04} depth={0.02} />
      {/* 穹顶（六面体球冠，faceted 玻璃） */}
      <mesh position={[0, 1.25, 0]}>
        <sphereGeometry args={[2.1, 6, 4, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshStandardMaterial
          color={done ? '#3a5a6a' : '#5a6068'}
          emissive={new THREE.Color(done ? '#ffd9a0' : '#3a3f46')}
          emissiveIntensity={done ? 0.7 : 0.3}
          roughness={0.2}
          metalness={0.1}
          transparent
          opacity={done ? 0.55 : 0.4}
          side={THREE.DoubleSide}
        />
      </mesh>
      {/* 穹顶网格线 + 分瓣橙框 */}
      {done && (
        <>
          <mesh position={[0, 1.25, 0]}>
            <sphereGeometry args={[2.1, 6, 4, 0, Math.PI * 2, 0, Math.PI / 2]} />
            <meshBasicMaterial color={color} wireframe transparent opacity={0.35} />
          </mesh>
          <mesh position={[0, 1.25, 0]}>
            <sphereGeometry args={[2.16, 6, 4, 0, Math.PI * 2, 0, Math.PI / 2]} />
            <meshBasicMaterial color="#ff6a1a" wireframe transparent opacity={0.45} />
          </mesh>
        </>
      )}
      {/* 内部：城市灯海 + 核心暖光 + 中央塔 */}
      {done && (
        <>
          <mesh position={[0, 0.8, 0]}>
            <icosahedronGeometry args={[0.85, 1]} />
            <meshBasicMaterial color="#ffd9a0" transparent opacity={0.5} blending={THREE.AdditiveBlending} depthWrite={false} />
          </mesh>
          <CityLights count={90} radius={1.75} yMin={0.14} yMax={0.85} color="#ffd9a0" size={0.08} />
          <CityLights count={50} radius={1.45} yMin={0.14} yMax={0.55} color="#9fe8ff" size={0.055} />
          {/* 中央塔 */}
          <mesh position={[0, 0.95, 0]}>
            <cylinderGeometry args={[0.14, 0.22, 1.7, 8]} />
            <meshStandardMaterial color="#b8bec6" metalness={0.7} roughness={0.45} emissive={new THREE.Color(color)} emissiveIntensity={0.5} />
          </mesh>
          <GlowRing radius={0.2} tube={0.03} color={color} y={1.85} opacity={0.85} />
          {/* 环形步道（内圈） */}
          <Catwalk radius={1.2} y={0.42} postCount={10} railHeight={0.08} />
        </>
      )}
      {/* 顶部极光环 */}
      {done && (
        <>
          <GlowRing radius={0.42} tube={0.04} color={color} y={2.4} opacity={0.8} />
          <mesh position={[0, 2.4, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.42, 0.08, 8, 28]} />
            {warnMat(0.4)}
          </mesh>
          <BlinkDot position={[0, 2.62, 0]} color="#ff6a1a" size={0.05} speed={1.4} />
        </>
      )}
    </group>
  )
}

/* ================================================================
 * 月壤仓储舱（luna_storage, L0 设施 · v1.0 容量建筑）
 * 电影形象：三只横卧加压圆筒罐 + 鞍座滑橇 + 顶部管汇 + 橙色
 * 警示环带 + 顶部红色航灯（完工后罐顶灯带亮起）。
 * ================================================================ */
export function StorageDepot({ facility, color }: ModelProps) {
  const { grow, done } = phaseInfo(facility)
  const TANKS = [-0.62, 0, 0.62]

  /** 滑橇 + 鞍座 + 端部检修平台（合并） */
  const frameGeo = useMemo(() => {
    const specs: BoxSpec[] = []
    specs.push({ p: [0, 0.07, 0.72], s: [2.2, 0.14, 0.16] })
    specs.push({ p: [0, 0.07, -0.72], s: [2.2, 0.14, 0.16] })
    for (const z of [-0.62, 0, 0.62]) {
      for (const x of [-0.62, 0.62]) specs.push({ p: [x, 0.26, z], s: [0.16, 0.34, 0.18] })
    }
    specs.push({ p: [0.98, 0.34, 0], s: [0.1, 0.6, 1.5] })
    return mergedBoxes(specs)
  }, [])

  /** 顶部管汇（合并圆管）：三罐集管 + 横向联络管 + 下料管 */
  const pipesGeo = useMemo(() => {
    const segs: { from: [number, number, number]; to: [number, number, number]; radius: number }[] = []
    for (const z of TANKS) segs.push({ from: [-0.86, 1.0, z], to: [0.86, 1.0, z], radius: 0.042 })
    for (const x of [-0.66, 0.66]) segs.push({ from: [x, 0.97, -0.62], to: [x, 0.97, 0.62], radius: 0.034 })
    segs.push({ from: [0.86, 1.0, 0.62], to: [1.02, 0.42, 0.62], radius: 0.042 })
    segs.push({ from: [0.86, 1.0, -0.62], to: [1.02, 0.42, -0.62], radius: 0.042 })
    return mergedRods(segs)
  }, [])

  return (
    <group scale={[1, grow, 1]}>
      {/* 底座滑橇 */}
      <mesh position={[0, 0.03, 0]}>
        <boxGeometry args={[2.35, 0.08, 1.9]} />
        {metalMat('steelDark')}
      </mesh>
      <mesh geometry={frameGeo} raycast={() => null}>
        {steelMat()}
      </mesh>
      {/* 三只横卧加压罐 */}
      {TANKS.map((z, i) => (
        <group key={i}>
          <mesh position={[0, 0.62, z]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.4, 0.4, 1.7, 18]} />
            {armorMat(color, done, 0.3)}
          </mesh>
          {/* 端盖与封头环 */}
          {[-0.86, 0.86].map((x, j) => (
            <mesh key={j} position={[x, 0.62, z]} rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[0.41, 0.41, 0.05, 18]} />
              {metalMat('steelDark')}
            </mesh>
          ))}
          {/* 罐身高密度装甲板蒙皮（横卧，轴线沿 x） */}
          {done && (
            <group position={[0, 0.62, z]}>
              <ArmorSkin
                axis="x"
                profile={[
                  [-0.8, 0.4],
                  [0.8, 0.4],
                ]}
                y0={-0.8}
                y1={0.8}
                rows={5}
                cols={12}
                gap={0.14}
                protrude={0.04}
                seed={600 + i * 83}
                glowColor={color}
              />
            </group>
          )}
          {/* 橙色警示环带 */}
          {done && (
            <mesh position={[0.5, 0.62, z]} rotation={[0, Math.PI / 2, 0]}>
              <torusGeometry args={[0.41, 0.036, 8, 24]} />
              {warnMat(0.6)}
            </mesh>
          )}
          {/* 罐顶发光灯带 */}
          {done && (
            <mesh position={[0, 1.01, z]}>
              <boxGeometry args={[1.6, 0.015, 0.03]} />
              <meshBasicMaterial color={color} transparent opacity={0.8} blending={THREE.AdditiveBlending} depthWrite={false} />
            </mesh>
          )}
        </group>
      ))}
      {/* 顶部管汇 */}
      <mesh geometry={pipesGeo} raycast={() => null}>
        <meshStandardMaterial {...surface('steelMid')} />
      </mesh>
      {/* 顶部航灯 + 罐顶警示块 */}
      {done && (
        <>
          <BlinkDot position={[-0.86, 1.12, 0.62]} color="#ff3b30" size={0.04} speed={2.2} />
          <BlinkDot position={[0.86, 1.12, -0.62]} color="#ff3b30" size={0.04} speed={2.6} />
          <BlinkDot position={[0, 1.1, 0]} color="#7cc8ff" size={0.032} speed={1.4} />
          <WarnBar position={[0.98, 0.66, 0]} size={[0.05, 0.05, 1.5]} />
        </>
      )}
    </group>
  )
}
