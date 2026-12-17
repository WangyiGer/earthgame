/* eslint-disable react-refresh/only-export-components -- 3D 零件/工具模块：组件与常量函数同文件导出，非 HMR 边界 */
/**
 * 轨道 / 巨构组：领航员号环形空间站、行星发动机、太空电梯、赤道转向阵列、赤道轨道环。
 * 自 Models.tsx 拆出（2026-12-18），对外经 Models.tsx 统一再导出。
 */

import * as THREE from 'three'
import { useRef, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import { SeamBand, TrussBeam, Catwalk, PipeRun, BlinkDot, GlowRing, PlumeColumn, RisingSparks, AntennaMast, ArmorSkin, RivetBand, mergedBoxes, type BoxSpec } from './Greebles'
import { surface } from '../materials/palette'
import type { ModelProps } from './modelKit'
import { phaseInfo, metalMat, armorMat, warnMat, steelMat, WarnBar  } from './modelKit'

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

/* ================================================================
 * 太空电梯（earth_elevator, L2 奇观）
 * 电影形象：赤道金字塔基站 + 六根缆绳直插同步轨道 + 顶端天枢环站。
 * 缆绳上有攀升舱往复巡航。
 * ================================================================ */
function ClimberPod({ color, phase }: { color: string; phase: number }) {
  const ref = useRef<THREE.Group>(null)
  useFrame((s) => {
    if (!ref.current) return
    const t = ((s.clock.elapsedTime * 0.055 + phase) % 1 + 1) % 1
    ref.current.position.y = 2.6 + t * 10.6
    const fade = Math.min(1, Math.sin(t * Math.PI) * 3)
    ref.current.visible = fade > 0.02
    ref.current.scale.setScalar(0.85 + fade * 0.25)
  })
  return (
    <group ref={ref}>
      <mesh>
        <boxGeometry args={[0.16, 0.34, 0.16]} />
        <meshStandardMaterial color="#243243" metalness={0.7} roughness={0.4} emissive={new THREE.Color(color)} emissiveIntensity={0.6} />
      </mesh>
      <mesh position={[0, 0, 0.09]}>
        <boxGeometry args={[0.1, 0.18, 0.02]} />
        <meshBasicMaterial color="#bfefff" />
      </mesh>
    </group>
  )
}

export function SpaceElevator({ facility, color }: ModelProps) {
  const { grow, done } = phaseInfo(facility)
  const baseTop = 1.8

  const cables = useMemo(
    () =>
      Array.from({ length: 6 }).map((_, i) => {
        const a = (i / 6) * Math.PI * 2 + Math.PI / 6
        const r = 0.95
        return { pos: [Math.cos(a) * r, 0, Math.sin(a) * r] as [number, number, number] }
      }),
    [],
  )

  /** 天枢环体外沿肋条（合并几何） */
  const hubRibs = useMemo(() => {
    const specs: BoxSpec[] = []
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2
      specs.push({ p: [Math.cos(a) * 1.52, 0, Math.sin(a) * 1.52], s: [0.07, 0.16, 0.22], r: [0, -a, 0] })
    }
    return mergedBoxes(specs)
  }, [])

  /** 金字塔棱线位置（4 棱） */
  const edges = useMemo(
    () =>
      [0, 1, 2, 3].map((i) => {
        const a = (i / 4) * Math.PI * 2 + Math.PI / 4
        return { a, x: Math.cos(a), z: Math.sin(a) }
      }),
    [],
  )

  return (
    <group scale={[1, grow, 1]}>
      {/* 三层递进基座平台 */}
      <mesh position={[0, 0.1, 0]} rotation={[0, Math.PI / 4, 0]}>
        <boxGeometry args={[4.3, 0.2, 4.3]} />
        {metalMat('steelDark')}
      </mesh>
      <mesh position={[0, 0.28, 0]} rotation={[0, Math.PI / 4, 0]}>
        <boxGeometry args={[3.7, 0.18, 3.7]} />
        {metalMat('steelDark')}
      </mesh>
      {/* 基座着陆坪十字标 + 四角警示灯柱 */}
      {done && (
        <>
          {[0, 1].map((i) => (
            <mesh key={i} position={[0, 0.385, 0]} rotation={[Math.PI / 2, 0, (i * Math.PI) / 2]}>
              <ringGeometry args={[1.15, 1.22, 4, 1, 0, Math.PI * 2]} />
              <meshBasicMaterial color={color} transparent opacity={0.35} side={THREE.DoubleSide} />
            </mesh>
          ))}
          {[-1.85, 1.85].map((sx, i) =>
            [-1.85, 1.85].map((sz, j) => (
              <group key={`${i}-${j}`} position={[sx, 0.3, sz]}>
                <mesh position={[0, 0.12, 0]}>
                  <boxGeometry args={[0.16, 0.24, 0.16]} />
                  {metalMat('steelDark')}
                </mesh>
                <mesh position={[0, 0.28, 0]}>
                  <boxGeometry args={[0.11, 0.12, 0.2]} />
                  {warnMat(0.7)}
                </mesh>
              </group>
            )),
          )}
        </>
      )}
      {/* 金字塔主塔（陡峭四棱锥） */}
      <mesh position={[0, 0.95, 0]}>
        <cylinderGeometry args={[0.95, 2.1, 1.5, 4]} />
        {armorMat(color, done, 0.45)}
      </mesh>
      {/* 塔面舷窗（每面 2 排） */}
      {done && (
        <group>
          {edges.map((e, i) => (
            <group key={i} rotation={[0, -e.a, 0]}>
              <mesh position={[e.x * 1.45, 0.85, e.z * 1.45]}>
                <boxGeometry args={[0.42, 0.09, 0.03]} />
                <meshBasicMaterial color="#ffd9a0" transparent opacity={0.8} />
              </mesh>
              <mesh position={[e.x * 1.32, 1.2, e.z * 1.32]}>
                <boxGeometry args={[0.32, 0.08, 0.03]} />
                <meshBasicMaterial color="#ffd9a0" transparent opacity={0.7} />
              </mesh>
            </group>
          ))}
        </group>
      )}
      {/* 四面发光条 + 板缝 */}
      <SeamBand radius={1.42} y={0.85} height={1.4} count={4} width={0.05} depth={0.03} offset={Math.PI / 4} />
      {done &&
        edges.map((e, i) => (
          <mesh key={i} position={[e.x * 1.38, 0.8, e.z * 1.38]}>
            <boxGeometry args={[0.11, 1.55, 0.09]} />
            <meshBasicMaterial color={color} transparent opacity={0.75} blending={THREE.AdditiveBlending} depthWrite={false} />
          </mesh>
        ))}
      {/* 四面橙色警示条（中段 + 底部） */}
      {done &&
        edges.map((e, i) => (
          <group key={`w${i}`}>
            <WarnBar position={[e.x * 1.48, 0.75, e.z * 1.48]} size={[0.11, 0.8, 0.11]} />
            <WarnBar position={[e.x * 1.48, 0.18, e.z * 1.48]} size={[0.11, 0.35, 0.11]} />
          </group>
        ))}
      {/* 顶部缆绳锚固台 */}
      <mesh position={[0, 1.72, 0]}>
        <cylinderGeometry args={[0.55, 0.78, 0.32, 6]} />
        {metalMat('steelDark')}
      </mesh>
      {done && <GlowRing radius={0.62} tube={0.04} color={color} y={1.88} opacity={0.7} />}
      {/* 6 根缆绳 + 中心主缆 + 能量光丝 */}
      {cables.map((c, i) => (
        <group key={i}>
          <mesh position={[c.pos[0], baseTop + 5.5, c.pos[2]]}>
            <cylinderGeometry args={[0.035, 0.035, 11, 5]} />
            <meshBasicMaterial color="#7a8ca0" transparent opacity={done ? 0.75 : 0.35} />
          </mesh>
          {done && (
            <mesh position={[c.pos[0], baseTop + 5.5, c.pos[2]]}>
              <cylinderGeometry args={[0.012, 0.012, 11, 4]} />
              <meshBasicMaterial color={color} transparent opacity={0.55} blending={THREE.AdditiveBlending} depthWrite={false} />
            </mesh>
          )}
        </group>
      ))}
      <mesh position={[0, baseTop + 5.5, 0]}>
        <cylinderGeometry args={[0.06, 0.06, 11, 5]} />
        <meshBasicMaterial color="#8fa0b4" transparent opacity={done ? 0.9 : 0.4} />
      </mesh>
      {/* 缆绳攀升舱（两台错相巡航） */}
      {done && (
        <>
          <ClimberPod color={color} phase={0} />
          <ClimberPod color={color} phase={0.5} />
        </>
      )}
      {/* 顶端天枢环站：双环 + 枢纽 + 对接节点 + 天线 */}
      {done && (
        <group position={[0, baseTop + 11, 0]}>
          <mesh position={[0, -0.75, 0]}>
            <coneGeometry args={[0.55, 0.9, 14]} />
            <meshStandardMaterial color="#3a4a55" metalness={0.7} roughness={0.4} emissive={new THREE.Color(color)} emissiveIntensity={0.3} />
          </mesh>
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[1.4, 0.13, 10, 42]} />
            <meshBasicMaterial color={color} transparent opacity={0.85} blending={THREE.AdditiveBlending} depthWrite={false} />
          </mesh>
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.9, 0.09, 8, 36]} />
            <meshBasicMaterial color="#ffd9a0" transparent opacity={0.7} blending={THREE.AdditiveBlending} depthWrite={false} />
          </mesh>
          {/* 天枢外环橙警示带 */}
          <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, 0.16]}>
            <torusGeometry args={[1.4, 0.06, 8, 42]} />
            {warnMat(0.5)}
          </mesh>
          {/* 环体装甲外沿肋条 */}
          <mesh geometry={hubRibs} raycast={() => null}>
            <meshStandardMaterial {...surface('steelMid')} />
          </mesh>
          {/* 枢纽核心 */}
          <mesh>
            <icosahedronGeometry args={[0.34, 1]} />
            <meshStandardMaterial color={color} emissive={new THREE.Color(color)} emissiveIntensity={1.4} wireframe />
          </mesh>
          {/* 6 个对接节点舱 */}
          {Array.from({ length: 6 }).map((_, i) => {
            const a = (i / 6) * Math.PI * 2
            return (
              <group key={i} position={[Math.cos(a) * 1.15, Math.sin(a) * 1.15, 0]}>
                <mesh>
                  <boxGeometry args={[0.24, 0.24, 0.34]} />
                  <meshStandardMaterial color="#3a4a55" emissive={new THREE.Color('#bfefff')} emissiveIntensity={0.5} metalness={0.7} roughness={0.4} />
                </mesh>
                <mesh position={[0, 0, 0.19]} rotation={[Math.PI / 2, 0, 0]}>
                  <torusGeometry args={[0.08, 0.022, 6, 12]} />
                  {warnMat(0.5)}
                </mesh>
              </group>
            )
          })}
          {/* 天线桅杆 */}
          <AntennaMast position={[0, 0.42, 0]} height={0.75} dishes={1} />
          <BlinkDot position={[0, -1.25, 0]} color="#ff6a1a" size={0.05} speed={1.6} />
        </group>
      )}
    </group>
  )
}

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

/* ================================================================
 * 赤道轨道环（earth_orbitalring, L2 奇观）
 * 电影形象：环绕地球的发光双轨 + 节点船坞/温室挂舱 + 巡航舱。
 * ================================================================ */
function RingPod({ color, phase }: { color: string; phase: number }) {
  const ref = useRef<THREE.Group>(null)
  useFrame((s) => {
    if (!ref.current) return
    const t = ((s.clock.elapsedTime * 0.04 + phase) % 1 + 1) % 1
    const a = t * Math.PI * 2
    ref.current.position.set(Math.cos(a) * 2.6, 0, Math.sin(a) * 2.6)
    ref.current.rotation.y = -a
  })
  return (
    <group ref={ref}>
      <mesh>
        <boxGeometry args={[0.3, 0.14, 0.18]} />
        <meshStandardMaterial color="#243243" metalness={0.7} roughness={0.4} emissive={new THREE.Color(color)} emissiveIntensity={0.5} />
      </mesh>
      <mesh position={[0, 0, 0.1]}>
        <boxGeometry args={[0.16, 0.07, 0.02]} />
        <meshBasicMaterial color="#bfefff" />
      </mesh>
    </group>
  )
}

export function OrbitalRing({ facility, color }: ModelProps) {
  const { grow, done } = phaseInfo(facility)
  const nodes = useMemo(
    () =>
      Array.from({ length: 8 }).map((_, i) => {
        const a = (i / 8) * Math.PI * 2
        return { pos: [Math.cos(a) * 2.6, 0, Math.sin(a) * 2.6] as [number, number, number], rot: a }
      }),
    [],
  )

  /** 轨道枕木（双轨之间的横撑，合并几何） */
  const ties = useMemo(() => {
    const specs: BoxSpec[] = []
    for (let i = 0; i < 56; i++) {
      const a = (i / 56) * Math.PI * 2
      specs.push({ p: [Math.cos(a) * 2.6, 0, Math.sin(a) * 2.6], s: [0.05, 0.05, 0.42], r: [0, -a, 0] })
    }
    return mergedBoxes(specs)
  }, [])

  return (
    <group scale={[1, grow, 1]}>
      {/* 支撑弧腿（桁架） */}
      {[-0.95, 0.95].map((s, i) => (
        <group key={i} position={[s * 2.2, 1.4, 0]} rotation={[0, 0, s * 0.7]}>
          <TrussBeam length={2.4} height={0.16} width={0.12} segments={4} color={done ? '#35455a' : '#4a5058'} />
        </group>
      ))}
      {/* 双轨发光环（完整整环） */}
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[2.6, 0.09, 10, 80]} />
        <meshBasicMaterial color={color} transparent opacity={done ? 0.9 : 0.3} blending={THREE.AdditiveBlending} depthWrite={false} />
      </mesh>
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[2.42, 0.055, 8, 72]} />
        <meshBasicMaterial color="#ffd9a0" transparent opacity={done ? 0.65 : 0.22} blending={THREE.AdditiveBlending} depthWrite={false} />
      </mesh>
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[2.78, 0.055, 8, 72]} />
        <meshBasicMaterial color="#ffd9a0" transparent opacity={done ? 0.65 : 0.22} blending={THREE.AdditiveBlending} depthWrite={false} />
      </mesh>
      {/* 轨枕 */}
      <mesh geometry={ties} raycast={() => null}>
        <meshStandardMaterial {...(done ? surface('steelMid') : { color: '#5a6068', roughness: 0.5, metalness: 0.7 })} transparent={!done} opacity={done ? 1 : 0.5} />
      </mesh>
      {/* 节点船坞 / 温室挂舱（交替） */}
      {done &&
        nodes.map((n, i) => (
          <group key={i} position={n.pos} rotation={[0, -n.rot, 0]}>
            {i % 2 === 0 ? (
              <>
                {/* 船坞节点 */}
                <mesh>
                  <boxGeometry args={[0.38, 0.24, 0.46]} />
                  <meshStandardMaterial color="#3a4a55" emissive={new THREE.Color('#bfefff')} emissiveIntensity={0.55} metalness={0.7} roughness={0.4} />
                </mesh>
                <WarnBar position={[0, 0.14, 0]} size={[0.38, 0.035, 0.1]} />
                <mesh position={[0, 0, 0.26]} rotation={[Math.PI / 2, 0, 0]}>
                  <torusGeometry args={[0.09, 0.028, 6, 12]} />
                  {warnMat(0.5)}
                </mesh>
              </>
            ) : (
              <>
                {/* 温室挂舱 */}
                <mesh>
                  <boxGeometry args={[0.32, 0.18, 0.4]} />
                  {metalMat('steelDark')}
                </mesh>
                <mesh position={[0, 0.14, 0]}>
                  <sphereGeometry args={[0.16, 10, 8, 0, Math.PI * 2, 0, Math.PI / 2]} />
                  <meshStandardMaterial color="#3a5a6a" emissive={new THREE.Color('#bfefff')} emissiveIntensity={0.55} transparent opacity={0.7} side={THREE.DoubleSide} />
                </mesh>
              </>
            )}
          </group>
        ))}
      {/* 巡航舱 */}
      {done && (
        <>
          <RingPod color={color} phase={0} />
          <RingPod color={color} phase={0.5} />
          <BlinkDot position={[2.6, 0.2, 0]} color="#ff3b30" size={0.05} speed={1.8} />
          <BlinkDot position={[-2.6, 0.2, 0]} color="#ff3b30" size={0.05} speed={1.8} />
        </>
      )}
    </group>
  )
}
