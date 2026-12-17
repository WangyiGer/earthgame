/**
 * 轨道 / 巨构模型 · 行星发动机（planetary engine）
 * 自 orbitModels.tsx 拆出（2026-12-18），对外经 orbitModels.tsx 统一再导出。
 */

import * as THREE from 'three'
import { useMemo } from 'react'
import { SeamBand, Catwalk, PipeRun, BlinkDot, GlowRing, PlumeColumn, RisingSparks, ArmorSkin, RivetBand, mergedBoxes, type BoxSpec } from './Greebles'
import { surface } from '../materials/palette'
import type { ModelProps } from './modelKit'
import { phaseInfo, metalMat, armorMat, warnMat, steelMat, WarnBar } from './modelKit'

/* ================================================================
 * 行星发动机（earth_engine, L1 巨构）
 * 电影形象：11km 重聚变巨塔 —— 7 根大斜面支撑腿 + 倒锥台塔身 +
 * 检修环廊 + 顶部喷口总成；点火后蓝白等离子光柱冲天。
 * ================================================================ */
export function PlanetaryEngine({ facility, color }: ModelProps) {
  const { grow, done } = phaseInfo(facility)

  const legs = useMemo(() => {
    const arr: { pos: [number, number, number]; quat: THREE.Quaternion }[] = []
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + Math.PI / 14
      const r0 = 3.45
      const r1 = 1.5
      const y0 = 0.2
      const y1 = 3.9
      const mx = (r0 + r1) / 2
      const my = (y0 + y1) / 2
      const dir = new THREE.Vector3(Math.cos(a) * (r1 - r0), y1 - y0, Math.sin(a) * (r1 - r0)).normalize()
      const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir)
      arr.push({ pos: [Math.cos(a) * mx, my, Math.sin(a) * mx], quat })
    }
    return arr
  }, [])

  /** 塔身 Lathe 轮廓（电影山体比例：底部庞大裙座 → 收腰塔身 → 顶部喷口扩张） */
  const towerGeo = useMemo(() => {
    const pts = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(3.8, 0.0),
      new THREE.Vector2(3.6, 0.35),
      new THREE.Vector2(3.0, 1.0),
      new THREE.Vector2(2.4, 1.8),
      new THREE.Vector2(1.85, 2.7),
      new THREE.Vector2(1.5, 3.4),
      new THREE.Vector2(1.28, 4.0),
      new THREE.Vector2(1.18, 4.5),
      new THREE.Vector2(1.4, 5.15),
    ]
    return new THREE.LatheGeometry(pts, 10)
  }, [])

  /** 塔身轮廓 [y, 半径]（供 ArmorSkin 贴合不规则表面） */
  const towerProfile = useMemo<[number, number][]>(
    () => [
      [0, 3.8],
      [0.35, 3.6],
      [1.0, 3.0],
      [1.8, 2.4],
      [2.7, 1.85],
      [3.4, 1.5],
      [4.0, 1.28],
      [4.5, 1.18],
      [5.15, 1.4],
    ],
    [],
  )

  /** 塔身纵向桁架肋条（8 根，沿山体坡度倾斜） */
  const ribs = useMemo(() => {
    const specs: BoxSpec[] = []
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8
      specs.push({
        p: [Math.cos(a) * 2.25, 2.35, Math.sin(a) * 2.25],
        s: [0.1, 4.9, 0.13],
        r: [0, -a, Math.cos(a) * 0.42],
      })
    }
    return mergedBoxes(specs)
  }, [])

  /** 塔身四面舷窗带（贴各高度实际坡面半径） */
  const towerWindows = useMemo(() => {
    const specs: BoxSpec[] = []
    for (let face = 0; face < 8; face += 2) {
      const a = (face / 8) * Math.PI * 2 + Math.PI / 8
      const rows: [number, number][] = [
        [1.15, 2.78],
        [2.35, 2.02],
        [3.55, 1.47],
      ]
      for (const [y, r] of rows) {
        specs.push({ p: [Math.cos(a) * r, y, Math.sin(a) * r], s: [0.38, 0.11, 0.03], r: [0, -a, 0] })
      }
    }
    return mergedBoxes(specs)
  }, [])

  const nozzles = useMemo(
    () =>
      Array.from({ length: 8 }).map((_, i) => {
        const a = (i / 8) * Math.PI * 2
        return { pos: [Math.cos(a) * 0.55, 0, Math.sin(a) * 0.55] as [number, number, number] }
      }),
    [],
  )

  /** 腿间横撑定位（贴合新腿展开半径） */
  const legBraces = useMemo(() => {
    const arr: { pos: [number, number, number]; rot: [number, number, number]; len: number }[] = []
    for (let i = 0; i < 7; i++) {
      const a0 = (i / 7) * Math.PI * 2 + Math.PI / 14
      const a1 = ((i + 1) / 7) * Math.PI * 2 + Math.PI / 14
      for (const [t, r] of [[0.38, 2.72], [0.7, 2.1]] as const) {
        const x0 = Math.cos(a0) * r, z0 = Math.sin(a0) * r
        const x1 = Math.cos(a1) * r, z1 = Math.sin(a1) * r
        arr.push({
          pos: [(x0 + x1) / 2, 0.2 + t * 3.7, (z0 + z1) / 2],
          rot: [0, -Math.atan2(z1 - z0, x1 - x0), 0],
          len: Math.hypot(x1 - x0, z1 - z0),
        })
      }
    }
    return arr
  }, [])

  return (
    <group scale={[1, grow, 1]}>
      {/* 圆形基座（山体级宽盘）+ 边缘警示环 */}
      <mesh position={[0, 0.12, 0]}>
        <cylinderGeometry args={[3.95, 4.18, 0.3, 24]} />
        {metalMat('steelDark')}
      </mesh>
      {done && (
        <mesh position={[0, 0.3, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[3.82, 0.12, 8, 64]} />
          {warnMat(0.6)}
        </mesh>
      )}
      {/* 基座地面设备舱（4 座 + 管道） */}
      {done &&
        [0, 1, 2, 3].map((i) => {
          const a = (i / 4) * Math.PI * 2 + Math.PI / 4
          const x = Math.cos(a) * 4.55
          const z = Math.sin(a) * 4.55
          return (
            <group key={i} position={[x, 0, z]} rotation={[0, -a, 0]}>
              <mesh position={[0, 0.18, 0]}>
                <boxGeometry args={[0.85, 0.36, 0.6]} />
                {metalMat('steelDark')}
              </mesh>
              <WarnBar position={[0, 0.38, 0]} size={[0.85, 0.04, 0.14]} />
              <PipeRun
                points={[
                  [0, 0.36, 0],
                  [-Math.cos(a) * 0.6, 0.36, -Math.sin(a) * 0.6],
                  [-Math.cos(a) * 1.35, 0.3, -Math.sin(a) * 1.35],
                ]}
                radius={0.05}
                color="#3a4a58"
              />
            </group>
          )
        })}
      {/* 7 根大斜面支撑腿（山体级粗腿）+ 双道肘部警示 + 横撑 */}
      {legs.map((l, i) => (
        <group key={i} position={l.pos} quaternion={l.quat}>
          <mesh>
            <cylinderGeometry args={[0.22, 0.3, 4.35, 10]} />
            <meshStandardMaterial {...(done ? surface('steelMid') : { color: '#5a6068', roughness: 0.45, metalness: 0.75 })} transparent={!done} opacity={done ? 1 : 0.5} />
          </mesh>
          {done && (
            <>
              <mesh position={[0, 1.15, 0]}>
                <cylinderGeometry args={[0.32, 0.32, 0.26, 10]} />
                {warnMat(0.55)}
              </mesh>
              <mesh position={[0, 2.7, 0]}>
                <cylinderGeometry args={[0.3, 0.3, 0.24, 10]} />
                {warnMat(0.5)}
              </mesh>
              {/* 腿身板缝环 */}
              <mesh position={[0, 1.95, 0]}>
                <cylinderGeometry args={[0.28, 0.28, 0.06, 10]} />
                <meshStandardMaterial color="#161e26" roughness={0.85} metalness={0.35} />
              </mesh>
            </>
          )}
        </group>
      ))}
      {/* 腿间横撑 */}
      {done &&
        legBraces.map((b, i) => (
          <mesh key={i} position={b.pos} rotation={b.rot}>
            <boxGeometry args={[b.len * 0.92, 0.09, 0.09]} />
            {steelMat()}
          </mesh>
        ))}
      {/* 主体巨塔（陶瓷装甲） */}
      <mesh position={[0, 0.18, 0]}>
        <primitive object={towerGeo} />
        {armorMat(color, done, 0.5)}
      </mesh>
      {/* 高密度装甲板蒙皮（铺满塔身，带随机缺口/警示板/发光板） */}
      {done && (
        <ArmorSkin
          profile={towerProfile}
          y0={0.45}
          y1={4.8}
          rows={14}
          cols={20}
          gap={0.1}
          protrude={0.1}
          seed={777}
          glowColor={color}
        />
      )}
      {/* 蜂窝网格蒙皮 + 纵向桁架肋条 */}
      {done && (
        <>
          <mesh position={[0, 2.75, 0]}>
            <cylinderGeometry args={[1.2, 3.5, 5.2, 10, 3, true]} />
            <meshBasicMaterial color={color} wireframe transparent opacity={0.22} depthWrite={false} />
          </mesh>
          <mesh geometry={ribs} raycast={() => null}>
            {steelMat()}
          </mesh>
        </>
      )}
      {/* 塔身板缝 */}
      <SeamBand radius={2.2} y={2.3} height={3.6} count={10} width={0.07} depth={0.035} offset={Math.PI / 10} />
      {/* 塔身舷窗带 */}
      {done && (
        <mesh geometry={towerWindows} raycast={() => null}>
          <meshBasicMaterial color="#ffd9a0" transparent opacity={0.85} />
        </mesh>
      )}
      {/* 塔身发光环带 + 橙色警示环（贴坡面半径） */}
      {done &&
        [
          { y: 0.7, r: 3.32 },
          { y: 1.5, r: 2.62 },
          { y: 2.35, r: 2.08 },
          { y: 3.3, r: 1.56 },
          { y: 4.3, r: 1.22 },
        ].map((b, i) => (
          <group key={i} position={[0, b.y, 0]}>
            <GlowRing radius={b.r} tube={0.055} color={color} opacity={0.55} />
            <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, -0.1, 0]}>
              <torusGeometry args={[b.r * 0.93, 0.15, 8, 48]} />
              {warnMat(0.65)}
            </mesh>
          </group>
        ))}
      {/* 检修环廊（两道） + 铆钉环 */}
      {done && (
        <>
          <Catwalk radius={2.85} y={1.85} postCount={20} />
          <Catwalk radius={1.62} y={3.6} postCount={14} />
          <RivetBand radius={3.42} y={0.72} count={64} size={0.04} />
          <RivetBand radius={2.14} y={2.42} count={52} size={0.035} />
          <RivetBand radius={1.32} y={4.32} count={40} size={0.03} />
        </>
      )}
      {/* 顶部喷口总成：外喷口环 + 内喷口 + 导向叶片 */}
      <mesh position={[0, 5.35, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[1.02, 0.19, 12, 32]} />
        <meshStandardMaterial
          color={done ? color : '#5a6068'}
          emissive={new THREE.Color(done ? color : '#3a3f46')}
          emissiveIntensity={done ? 1.3 : 0.3}
          metalness={0.5}
          roughness={0.4}
          transparent={!done}
          opacity={done ? 1 : 0.5}
        />
      </mesh>
      {done && (
        <>
          <mesh position={[0, 5.28, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.7, 0.12, 8, 28]} />
            {warnMat(0.6)}
          </mesh>
          {/* 8 片导向叶片 */}
          {nozzles.map((n, i) => (
            <mesh key={`v${i}`} position={[n.pos[0] * 1.5, 5.42, n.pos[2] * 1.5]} rotation={[0, -Math.atan2(n.pos[2], n.pos[0]), 0.42]}>
              <boxGeometry args={[0.06, 0.38, 0.24]} />
              {steelMat()}
            </mesh>
          ))}
        </>
      )}
      <mesh position={[0, 5.25, 0]}>
        <cylinderGeometry args={[0.76, 0.55, 0.32, 16]} />
        <meshStandardMaterial
          color={done ? '#9fd8ff' : '#5a6068'}
          emissive={new THREE.Color(done ? '#9fd8ff' : '#3a3f46')}
          emissiveIntensity={done ? 1.6 : 0.3}
          metalness={0.4}
          roughness={0.35}
          transparent={!done}
          opacity={done ? 1 : 0.5}
        />
      </mesh>
      {/* 喷口群 */}
      {done &&
        nozzles.map((n, i) => (
          <mesh key={i} position={[n.pos[0], 5.4, n.pos[2]]}>
            <cylinderGeometry args={[0.08, 0.06, 0.16, 8]} />
            <meshBasicMaterial color="#e0f4ff" transparent opacity={0.85} />
          </mesh>
        ))}
      {/* 蓝白等离子光柱（细于塔身，电影比例）+ 上升火星 */}
      {done && (
        <>
          <PlumeColumn height={16} rBottom={0.82} rTop={0.48} origin={[0, 5.55, 0]} />
          <RisingSparks count={56} radius={0.62} height={11} color="#cfeeff" origin={[0, 5.6, 0]} />
          {/* 顶部航灯 */}
          <BlinkDot position={[1.15, 5.65, 0]} color="#ff3b30" size={0.055} speed={2.2} />
          <BlinkDot position={[-1.15, 5.65, 0]} color="#ff3b30" size={0.055} speed={2.2} />
        </>
      )}
    </group>
  )
}
