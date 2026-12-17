/* eslint-disable react-refresh/only-export-components -- 3D 零件/工具模块：组件与常量函数同文件导出，非 HMR 边界 */
/**
 * 地球工业 / 奇观组：地下城入口、合金厂、组件厂、冷却塔、穹顶城、质量加速器、超导环线、磁盾阵列、减灾基座、仓储枢纽。
 * 自 Models.tsx 拆出（2026-12-18），对外经 Models.tsx 统一再导出。
 */

import * as THREE from 'three'
import { useRef, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import { SeamBand, WindowRow, LatticeTower, RadiatorBank, Catwalk, PipeRun, BlinkDot, GlowRing, RisingSparks, CityLights, AntennaMast, CoilGate, ArmorSkin, mergedBoxes, mergedRods, type BoxSpec } from './Greebles'
import { surface } from '../materials/palette'
import type { ModelProps } from './modelKit'
import { phaseInfo, metalMat, armorMat, warnMat, steelMat, WarnBar  } from './modelKit'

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
 * 电磁质量加速器（luna_massdriver, L1 巨构）
 * 电影形象：2km 蓝色电磁轨道 + 两侧导轨 + 支架 + 货舱弹射动画。
 * ================================================================ */
function CargoCar({ color }: { color: string }) {
  const ref = useRef<THREE.Mesh>(null)
  useFrame((state) => {
    if (!ref.current) return
    const t = (state.clock.elapsedTime % 4) / 4
    ref.current.position.x = -2.6 + t * 5.2
    const fade = t > 0.85 ? 1 - (t - 0.85) / 0.15 : 1
    ;(ref.current.material as THREE.MeshBasicMaterial).opacity = 0.9 * fade
  })
  return (
    <mesh ref={ref} position={[0, 0.62, 0]}>
      <boxGeometry args={[0.35, 0.28, 0.5]} />
      <meshBasicMaterial color={color} transparent opacity={0.9} blending={THREE.AdditiveBlending} depthWrite={false} />
    </mesh>
  )
}

/** 导轨扫描光带：沿轨道往复移动的青色光点 */
function ScanLight({ color }: { color: string }) {
  const ref = useRef<THREE.Mesh>(null)
  useFrame((state) => {
    if (!ref.current) return
    const t = (state.clock.elapsedTime * 0.5) % 1
    ref.current.position.x = -2.7 + t * 5.4
    ;(ref.current.material as THREE.MeshBasicMaterial).opacity = 0.35 + 0.45 * Math.sin(t * Math.PI)
  })
  return (
    <mesh ref={ref} position={[0, 0.52, 0]}>
      <boxGeometry args={[0.6, 0.04, 0.42]} />
      <meshBasicMaterial color={color} transparent opacity={0.7} blending={THREE.AdditiveBlending} depthWrite={false} />
    </mesh>
  )
}

export function MassDriver({ facility, color }: ModelProps) {
  const { grow, done } = phaseInfo(facility)

  /** 轨道腹板板缝（合并） */
  const railSeams = useMemo(() => {
    const specs: BoxSpec[] = []
    for (let i = 0; i < 12; i++) {
      const x = -2.75 + i * 0.5
      specs.push({ p: [x, 0.32, 0.44], s: [0.05, 0.26, 0.02] })
      specs.push({ p: [x, 0.32, -0.44], s: [0.05, 0.26, 0.02] })
    }
    return mergedBoxes(specs)
  }, [])

  return (
    <group scale={[1, grow, 1]}>
      {/* 轨道主体（深色金属轨身，电影暗轨质感，避免浅甲板过曝） */}
      <mesh position={[0, 0.32, 0]}>
        <boxGeometry args={[6, 0.3, 0.85]} />
        <meshStandardMaterial
          color={done ? '#2e3944' : '#5a6068'}
          emissive={new THREE.Color(done ? color : '#3a3f46')}
          emissiveIntensity={done ? 0.12 : 0.2}
          roughness={0.52}
          metalness={0.78}
          transparent={!done}
          opacity={done ? 1 : 0.5}
        />
      </mesh>
      {/* 轨面装甲分块（顶面浅灰板 + 深缝，压住大面积过曝） */}
      {done &&
        [-2.45, -1.75, -1.05, -0.35, 0.35, 1.05, 1.75, 2.45].map((x, i) => (
          <mesh key={i} position={[x, 0.475, 0]}>
            <boxGeometry args={[0.62, 0.015, 0.72]} />
            <meshStandardMaterial {...surface('steelMid')} />
          </mesh>
        ))}
      <mesh geometry={railSeams} raycast={() => null}>
        <meshStandardMaterial color="#161e26" roughness={0.85} metalness={0.35} />
      </mesh>
      {/* 轨道端头橙警示块 */}
      {done &&
        [-3.0, 3.0].map((x, i) => (
          <group key={i}>
            <mesh position={[x, 0.42, 0]}>
              <boxGeometry args={[0.18, 0.16, 0.9]} />
              {warnMat(0.65)}
            </mesh>
            {/* 端头磁轭塔 */}
            <mesh position={[x * 1.02, 0.72, 0]}>
              <boxGeometry args={[0.28, 0.5, 0.5]} />
              {metalMat('steelDark')}
            </mesh>
          </group>
        ))}
      {/* 两侧蓝色电磁导轨 */}
      {done &&
        [-0.32, 0.32].map((z) => (
          <mesh key={z} position={[0, 0.5, z]}>
            <boxGeometry args={[6, 0.07, 0.07]} />
            <meshBasicMaterial color={color} transparent opacity={0.85} blending={THREE.AdditiveBlending} depthWrite={false} />
          </mesh>
        ))}
      {/* 大口径电磁线圈门排（货舱从环心穿过） */}
      {done && <CoilGate count={10} span={5.4} radius={0.44} tube={0.035} color={color} y={0.47} opacity={0.75} />}
      {/* 支架 + 警示顶条 */}
      {[-2.2, 0, 2.2].map((x) => (
        <group key={x} position={[x, -0.18, 0]}>
          <mesh>
            <boxGeometry args={[0.24, 0.62, 0.62]} />
            {metalMat('steelDark')}
          </mesh>
          {done && (
            <mesh position={[0, 0.36, 0]}>
              <boxGeometry args={[0.1, 0.06, 0.66]} />
              {warnMat(0.45)}
            </mesh>
          )}
        </group>
      ))}
      {/* 控制舱（轨道侧） */}
      {done && (
        <group position={[1.5, 0, -0.95]}>
          <mesh position={[0, 0.35, 0]}>
            <boxGeometry args={[0.75, 0.7, 0.55]} />
            <meshStandardMaterial {...surface('steelDark')} />
          </mesh>
          <WindowRow count={3} spacing={0.22} y={0.48} z={0.29} w={0.14} h={0.1} />
          <WarnBar position={[0, 0.72, 0]} size={[0.75, 0.045, 0.12]} />
          <AntennaMast position={[0, 0.72, 0]} height={0.55} dishes={1} />
        </group>
      )}
      {/* 货舱弹射 + 扫描光带 */}
      {done && (
        <>
          <CargoCar color={color} />
          <ScanLight color={color} />
          <BlinkDot position={[-3.05, 1.05, 0]} color="#ff3b30" size={0.05} speed={2.4} />
          <BlinkDot position={[3.05, 1.05, 0]} color="#ff3b30" size={0.05} speed={2.4} />
        </>
      )}
    </group>
  )
}

/* ================================================================
 * 环月超导环线（luna_superconductor, L2 奇观）
 * 电影形象：环球超导干线 —— 弧形发光双轨 + 超导节点舱 + 磁舱巡航。
 * ================================================================ */
function LoopPod({ color, phase, arc }: { color: string; phase: number; arc: number }) {
  const ref = useRef<THREE.Group>(null)
  useFrame((s) => {
    if (!ref.current) return
    const t = ((s.clock.elapsedTime * 0.06 + phase) % 1 + 1) % 1
    const a = t * arc
    ref.current.position.set(Math.cos(a) * 2.9, 1.28, Math.sin(a) * 2.9)
    ref.current.rotation.y = -a
    // 缺口处淡入淡出（巡航舱在环线缺口“消失”，从起点重新出现）
    const fade = t > 0.9 ? Math.max(0, 1 - (t - 0.9) / 0.08) : t < 0.04 ? Math.max(0, t / 0.04) : 1
    ref.current.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.Material | undefined
      if (m) {
        m.transparent = true
        m.opacity = fade
      }
    })
  })
  return (
    <group ref={ref}>
      <mesh>
        <boxGeometry args={[0.34, 0.12, 0.16]} />
        <meshStandardMaterial color="#243243" metalness={0.7} roughness={0.4} emissive={new THREE.Color(color)} emissiveIntensity={0.65} />
      </mesh>
      <mesh position={[0, 0, 0.1]}>
        <boxGeometry args={[0.18, 0.06, 0.02]} />
        <meshBasicMaterial color="#bfefff" />
      </mesh>
    </group>
  )
}

export function SuperconductorLoop({ facility, color }: ModelProps) {
  const { grow, done } = phaseInfo(facility)
  const R = 3.0
  const ARC = Math.PI * 1.8

  /** 沿环支撑塔（立柱 + 顶部托架 + 斜撑，合并） */
  const towers = useMemo(() => {
    const specs: BoxSpec[] = []
    const TOWER_N = 8
    for (let i = 0; i < TOWER_N; i++) {
      const a = (i / (TOWER_N - 1)) * ARC
      const cx = Math.cos(a) * R
      const cz = Math.sin(a) * R
      specs.push({ p: [cx, 0.5, cz], s: [0.18, 1.0, 0.3], r: [0, -a, 0] })
      specs.push({ p: [cx, 1.02, cz], s: [0.34, 0.12, 0.52], r: [0, -a, 0] })
      specs.push({ p: [cx + Math.cos(a) * 0.3, 0.35, cz + Math.sin(a) * 0.3], s: [0.07, 0.7, 0.07], r: [0, -a, 0.6] })
      specs.push({ p: [cx - Math.cos(a) * 0.3, 0.35, cz - Math.sin(a) * 0.3], s: [0.07, 0.7, 0.07], r: [0, -a, -0.6] })
    }
    return mergedBoxes(specs)
  }, [])

  /** 沿环节点舱（合并）+ 节点发光窗（合并） */
  const { nodes, nodeLights } = useMemo(() => {
    const nodes: BoxSpec[] = []
    const nodeLights: BoxSpec[] = []
    const NODE_N = 12
    for (let i = 0; i < NODE_N; i++) {
      const a = (i / (NODE_N - 1)) * ARC
      nodes.push({ p: [Math.cos(a) * R, 1.12, Math.sin(a) * R], s: [0.26, 0.24, 0.34], r: [0, -a, 0] })
      nodeLights.push({
        p: [Math.cos(a) * (R + 0.19), 1.12, Math.sin(a) * (R + 0.19)],
        s: [0.04, 0.09, 0.12],
        r: [0, -a, 0],
      })
    }
    return { nodes: mergedBoxes(nodes), nodeLights: mergedBoxes(nodeLights) }
  }, [])

  return (
    <group scale={[1, grow, 1]}>
      {/* 沿环支撑塔 */}
      <mesh geometry={towers} raycast={() => null}>
        {steelMat()}
      </mesh>
      {/* 轨道桁架背衬 */}
      <mesh position={[0, 1.02, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[R, 0.14, 6, 120, ARC]} />
        <meshStandardMaterial {...surface('steelDark')} />
      </mesh>
      {/* 弧形发光双轨 */}
      <mesh position={[0, 1.1, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[R, 0.09, 10, 120, ARC]} />
        <meshBasicMaterial color={color} transparent opacity={done ? 0.9 : 0.3} blending={THREE.AdditiveBlending} depthWrite={false} />
      </mesh>
      {done && (
        <mesh position={[0, 1.16, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[R - 0.26, 0.06, 8, 120, ARC]} />
          <meshBasicMaterial color="#ffd9a0" transparent opacity={0.7} blending={THREE.AdditiveBlending} depthWrite={false} />
        </mesh>
      )}
      {/* 节点舱 + 发光窗 */}
      {done && (
        <>
          <mesh geometry={nodes} raycast={() => null}>
            <meshStandardMaterial color="#3a4a55" emissive="#bfefff" emissiveIntensity={0.35} metalness={0.7} roughness={0.4} />
          </mesh>
          <mesh geometry={nodeLights} raycast={() => null}>
            <meshBasicMaterial color="#bfefff" />
          </mesh>
        </>
      )}
      {/* 磁舱巡航（缺口处淡入淡出） */}
      {done && (
        <>
          <LoopPod color={color} arc={ARC} phase={0} />
          <LoopPod color={color} arc={ARC} phase={0.5} />
          <BlinkDot position={[R, 1.32, 0]} color="#ff3b30" size={0.05} speed={1.6} />
          <BlinkDot position={[Math.cos(ARC) * R, 1.32, Math.sin(ARC) * R]} color="#ff6a1a" size={0.05} speed={1.6} />
        </>
      )}
    </group>
  )
}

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
