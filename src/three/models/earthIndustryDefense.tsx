/**
 * 地球工业 / 地表模型 · 行星防御：MagnetShieldArray / DampenerBase
 * 自 earthIndustryModels.tsx 拆出（2026-12-18），对外经 earthIndustryModels.tsx 统一再导出。
 */

import * as THREE from 'three'
import { useRef, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import { SeamBand, LatticeTower, Catwalk, BlinkDot, GlowRing, mergedRods } from './Greebles'
import type { ModelProps } from './modelKit'
import { phaseInfo, metalMat, armorMat, warnMat, steelMat, WarnBar } from './modelKit'

/* ================================================================
 * 磁层护盾阵列（luna_shield, L1 巨构 · v1.0 太阳风暴/陨石雨对策）
 * 电影形象：双塔人工磁层发射器 + 塔间六边形能量幕 + 罩住基地的
 * 半球磁层光罩。完工后能量幕脉动、场线缓慢旋转（青蓝冷光），
 * 基座橙色警示条与红色航灯保持"重型工业设施"读感。
 * ================================================================ */
export function MagnetShieldArray({ facility, color }: ModelProps) {
  const { grow, done } = phaseInfo(facility)
  const curtainRef = useRef<THREE.MeshBasicMaterial>(null)
  const fieldRef = useRef<THREE.Group>(null)
  const domeRef = useRef<THREE.Group>(null)

  /** 塔间六边形场线（3 道环 + 6 根立柱，合并为单 mesh） */
  const fieldGeo = useMemo(() => {
    const segs: { from: [number, number, number]; to: [number, number, number]; radius: number }[] = []
    const R = 0.8
    for (const y of [0.62, 1.12, 1.62]) {
      for (let i = 0; i < 6; i++) {
        const a0 = (i / 6) * Math.PI * 2 + Math.PI / 6
        const a1 = ((i + 1) / 6) * Math.PI * 2 + Math.PI / 6
        segs.push({
          from: [Math.cos(a0) * R, y, Math.sin(a0) * R],
          to: [Math.cos(a1) * R, y, Math.sin(a1) * R],
          radius: 0.012,
        })
      }
    }
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + Math.PI / 6
      segs.push({
        from: [Math.cos(a) * R, 0.62, Math.sin(a) * R],
        to: [Math.cos(a) * R, 1.62, Math.sin(a) * R],
        radius: 0.012,
      })
    }
    return mergedRods(segs)
  }, [])

  /** 双塔发射光柱（合并为单 mesh，从发射器顶端射入磁层） */
  const beamGeo = useMemo(
    () =>
      mergedRods(
        [-1.15, 1.15].map((x) => ({
          from: [x, 1.75, 0] as [number, number, number],
          to: [x, 2.25, 0] as [number, number, number],
          radius: 0.016,
        })),
      ),
    [],
  )

  useFrame((s) => {
    const t = s.clock.elapsedTime
    if (curtainRef.current) curtainRef.current.opacity = 0.1 + 0.06 * Math.sin(t * 2.1)
    if (fieldRef.current) fieldRef.current.rotation.y = t * 0.22
    if (domeRef.current) domeRef.current.rotation.y = -t * 0.06
  })

  return (
    <group scale={[1, grow, 1]}>
      {/* 八角基座 + 装甲甲板 */}
      <mesh position={[0, 0.1, 0]}>
        <cylinderGeometry args={[1.5, 1.62, 0.2, 8]} />
        {steelMat()}
      </mesh>
      <mesh position={[0, 0.24, 0]}>
        <cylinderGeometry args={[1.3, 1.42, 0.1, 8]} />
        {armorMat(color, done, 0.3)}
      </mesh>
      {done && <Catwalk radius={1.34} y={0.32} postCount={14} railHeight={0.1} />}
      <WarnBar position={[0, 0.31, 1.18]} size={[2.0, 0.05, 0.06]} />
      {/* 双塔发射器 */}
      {[-1.15, 1.15].map((x, i) => (
        <group key={i} position={[x, 0.28, 0]}>
          <mesh position={[0, 0.9, 0]}>
            <cylinderGeometry args={[0.19, 0.3, 1.8, 10]} />
            {armorMat(color, done, 0.35)}
          </mesh>
          <SeamBand radius={0.27} y={0.9} height={1.6} count={6} width={0.04} depth={0.02} />
          <LatticeTower height={1.85} baseR={0.3} topR={0.16} />
          {done && (
            <>
              <mesh position={[0, 1.86, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                <torusGeometry args={[0.3, 0.026, 8, 24]} />
                <meshBasicMaterial color="#7fe9ff" transparent opacity={0.9} blending={THREE.AdditiveBlending} depthWrite={false} />
              </mesh>
              <mesh position={[0, 1.98, 0]}>
                <coneGeometry args={[0.12, 0.26, 8]} />
                <meshStandardMaterial
                  color="#8fa0b4"
                  metalness={0.85}
                  roughness={0.32}
                  emissive={new THREE.Color(color)}
                  emissiveIntensity={0.6}
                />
              </mesh>
            </>
          )}
          <BlinkDot position={[0, 1.72, 0.2]} color="#ff3b30" size={0.036} speed={2.4} />
        </group>
      ))}
      {/* 塔间六边形能量幕 + 场线（完工态） */}
      {done && (
        <group position={[0, 0.37, 0]}>
          <mesh position={[0, 1.12, 0]}>
            <cylinderGeometry args={[0.8, 0.8, 1.1, 6, 1, true]} />
            <meshBasicMaterial
              ref={curtainRef}
              color={color}
              transparent
              opacity={0.12}
              side={THREE.DoubleSide}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
            />
          </mesh>
          <group ref={fieldRef}>
            <mesh geometry={fieldGeo} raycast={() => null}>
              <meshBasicMaterial color="#7fe9ff" transparent opacity={0.55} blending={THREE.AdditiveBlending} depthWrite={false} />
            </mesh>
          </group>
          <mesh geometry={beamGeo} raycast={() => null}>
            <meshBasicMaterial color="#a8f0ff" transparent opacity={0.5} blending={THREE.AdditiveBlending} depthWrite={false} />
          </mesh>
        </group>
      )}
      {/* 半球磁层光罩：内层淡青光壳 + 旋转场线网格 */}
      {done && (
        <group ref={domeRef} position={[0, 0.2, 0]}>
          <mesh raycast={() => null}>
            <sphereGeometry args={[2.3, 32, 18, 0, Math.PI * 2, 0, Math.PI / 2]} />
            <meshBasicMaterial
              color={color}
              transparent
              opacity={0.055}
              side={THREE.DoubleSide}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
            />
          </mesh>
          <mesh raycast={() => null}>
            <sphereGeometry args={[2.31, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2]} />
            <meshBasicMaterial color="#4ad8ff" wireframe transparent opacity={0.12} blending={THREE.AdditiveBlending} depthWrite={false} />
          </mesh>
          <GlowRing radius={2.28} tube={0.018} color="#7fe9ff" y={0.02} opacity={0.5} />
        </group>
      )}
    </group>
  )
}

/* ================================================================
 * 减震基座（luna_dampener, L0 设施 · v1.0 月震对策）
 * 电影形象：宽大的八角配重基座 + 四条液压腿悬吊的装甲平台，
 * 完工后地面稳定环与四角航灯亮起（青蓝），腿部橙色警示块。
 * ================================================================ */
export function DampenerBase({ facility, color }: ModelProps) {
  const { grow, done } = phaseInfo(facility)

  /** 四条液压腿（合并）+ 活塞套筒（合并）：平台四角 → 基座四角 */
  const { legs, pistons } = useMemo(() => {
    const legs: { from: [number, number, number]; to: [number, number, number]; radius: number }[] = []
    const pistons: { from: [number, number, number]; to: [number, number, number]; radius: number }[] = []
    const corners: [number, number][] = [
      [0.72, 0.72],
      [-0.72, 0.72],
      [0.72, -0.72],
      [-0.72, -0.72],
    ]
    for (const [x, z] of corners) {
      const sx = Math.sign(x)
      const sz = Math.sign(z)
      const a: [number, number, number] = [sx * 1.16, 0.18, sz * 1.16]
      const b: [number, number, number] = [x, 0.82, z]
      legs.push({ from: a, to: b, radius: 0.048 })
      const lerp = (t: number): [number, number, number] => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
      pistons.push({ from: lerp(0.18), to: lerp(0.62), radius: 0.085 })
    }
    return { legs: mergedRods(legs), pistons: mergedRods(pistons) }
  }, [])

  return (
    <group scale={[1, grow, 1]}>
      {/* 八角配重基座 + 装甲甲板 */}
      <mesh position={[0, 0.11, 0]}>
        <cylinderGeometry args={[1.42, 1.55, 0.22, 8]} />
        {steelMat()}
      </mesh>
      <mesh position={[0, 0.26, 0]}>
        <cylinderGeometry args={[1.2, 1.34, 0.1, 8]} />
        {armorMat(color, done, 0.3)}
      </mesh>
      {/* 中央液压柱 */}
      <mesh position={[0, 0.5, 0]}>
        <cylinderGeometry args={[0.3, 0.42, 0.5, 10]} />
        {armorMat(color, done, 0.35)}
      </mesh>
      <SeamBand radius={0.34} y={0.5} height={0.4} count={8} width={0.03} depth={0.02} />
      {/* 液压腿 + 活塞套筒 */}
      <mesh geometry={legs} raycast={() => null}>
        {steelMat()}
      </mesh>
      <mesh geometry={pistons} raycast={() => null}>
        {metalMat('metal')}
      </mesh>
      {/* 悬吊装甲平台 */}
      <mesh position={[0, 0.84, 0]}>
        <boxGeometry args={[1.72, 0.14, 1.72]} />
        {armorMat(color, done, 0.4)}
      </mesh>
      <mesh position={[0, 0.94, 0]}>
        <boxGeometry args={[1.3, 0.06, 1.3]} />
        {metalMat('steelDark')}
      </mesh>
      {/* 平台角部橙色警示块 */}
      {([
        [0.82, 0.82],
        [-0.82, 0.82],
        [0.82, -0.82],
        [-0.82, -0.82],
      ] as [number, number][]).map(([x, z], i) => (
        <mesh key={i} position={[x, 0.94, z]}>
          <boxGeometry args={[0.16, 0.08, 0.16]} />
          {warnMat(0.5)}
        </mesh>
      ))}
      <WarnBar position={[0, 1.02, 0.6]} size={[0.8, 0.03, 0.03]} />
      {/* 完工：地面稳定发光环 + 航灯 */}
      {done && (
        <>
          <GlowRing radius={1.16} tube={0.035} color={color} y={0.05} opacity={0.75} />
          <GlowRing radius={0.72} tube={0.02} color="#7fe9ff" y={0.06} opacity={0.45} />
          <BlinkDot position={[0.82, 1.04, 0.82]} color="#7cc8ff" size={0.032} speed={1.3} />
          <BlinkDot position={[-0.82, 1.04, -0.82]} color="#7cc8ff" size={0.032} speed={1.5} />
        </>
      )}
    </group>
  )
}
