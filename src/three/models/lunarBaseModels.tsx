/**
 * 月球基地模型 · 基地设施：He3Excavator / HabitatModule / IceDrill / RegolithPrinter
 * 自 lunarModels.tsx 拆出（2026-12-18），对外经 lunarModels.tsx 统一再导出。
 */

import * as THREE from 'three'
import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { SeamBand, WindowBand, WindowRow, TrussBeam, BlinkDot, RisingSparks, AntennaMast, ArmorSkin, seamMaterial, GLASS_WARM, mergedBoxes, type BoxSpec } from './Greebles'
import { surface } from '../materials/palette'
import type { ModelProps } from './modelKit'
import { phaseInfo, bodyMat, metalMat, armorMat, warnMat, steelMat, WarnBar } from './modelKit'

/* ================================================================
 * 氦-3 斗轮采矿场（luna_excavator, L1 巨构）
 * 电影形象：巨型斗轮 + 输送臂 + 采矿机身（流浪地球重工业语言）。
 *
 * §BV（draw call 合并）：原实现完工态 28 mesh / 28 个内联材质实例（闲置态 9 mesh），
 * 采矿区三台挖掘机每帧各画一遍。现在静态件按材质桶合并（模块级共享几何）：
 *   装甲底盘 1 / 环向板缝 1 / 橙警示条 1 / 暖窗 1 / 冷窗 1 / 履带+钢轮 1 →
 *   加动态件（斗轮组 4、桁架 1、皮带 1、驾驶舱 1、天线 3、航灯 1）共 17 mesh。
 * 斗轮仍整体旋转；警示条两处发光强度统一 0.5（原机身 0.5 / 座舱帽 0.45）。
 * ================================================================ */

type ExcavatorGeos = {
  armor: THREE.BufferGeometry
  seam: THREE.BufferGeometry
  warn: THREE.BufferGeometry | null
  windowWarm: THREE.BufferGeometry | null
  windowCool: THREE.BufferGeometry | null
  crawler: THREE.BufferGeometry
}

let excavatorDoneGeos: ExcavatorGeos | null = null
let excavatorIdleGeos: ExcavatorGeos | null = null

function excavatorBucket(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const merged = mergeGeometries(geos, false)
  geos.forEach((g) => g.dispose())
  return merged ?? new THREE.BoxGeometry(0.01, 0.01, 0.01)
}

/** 斗轮子件的模块级几何（全场景所有挖掘机共用） */
const EXCAVATOR_WHEEL = (() => {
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
  return {
    torus: new THREE.TorusGeometry(1.15, 0.18, 12, 36),
    warnRing: new THREE.TorusGeometry(1.1, 0.04, 8, 28).rotateX(Math.PI / 2),
    teeth: mergedBoxes(specs),
    hub: new THREE.CylinderGeometry(0.22, 0.22, 0.5, 12).rotateX(Math.PI / 2),
  }
})()

function getExcavatorGeos(done: boolean): ExcavatorGeos {
  const hit = done ? excavatorDoneGeos : excavatorIdleGeos
  if (hit) return hit

  /* 装甲底盘机身 */
  const armor = new THREE.BoxGeometry(2.2, 0.9, 1.4).translate(0, 0.55, 0)

  /* 环向板缝（与 <SeamBand radius={1.15} y={0.55} height={0.75} count={1} width={0.02} depth={0.02}> 同公式） */
  const seam = mergedBoxes([
    { p: [1.15 + 0.01, 0.55, 0], s: [0.02, 0.75, 0.02] },
  ])

  /* 履带箱 ×2 + 钢轮 ×8（同 steelDark 做旧钢桶） */
  const steel: THREE.BufferGeometry[] = []
  for (const z of [-0.8, 0.8]) {
    steel.push(new THREE.BoxGeometry(2.4, 0.28, 0.5).translate(0, 0.2, z))
    if (done) {
      for (const x of [-0.85, -0.3, 0.3, 0.85]) {
        steel.push(new THREE.CylinderGeometry(0.12, 0.12, 0.05, 10).rotateX(Math.PI / 2).translate(x, 0.2, z + 0.26))
      }
    }
  }
  const crawler = excavatorBucket(steel)

  let warn: THREE.BufferGeometry | null = null
  let windowWarm: THREE.BufferGeometry | null = null
  let windowCool: THREE.BufferGeometry | null = null
  if (done) {
    /* 机身橙警示条 + 驾驶舱帽警示条（warnMat 0.5 桶） */
    warn = mergedBoxes([
      { p: [0, 0.92, 0], s: [2.2, 0.06, 1.4] },
      { p: [-0.55, 1.62, 0], s: [0.7, 0.06, 0.8] },
    ])
    /* 舷窗排：机身 3 暖窗（GLASS_WARM）+ 驾驶舱 2 冷窗（#bfefff） */
    const warmSpecs: BoxSpec[] = []
    for (let i = 0; i < 3; i++) warmSpecs.push({ p: [-0.32 + i * 0.32, 0.72, 0.72], s: [0.2, 0.12, 0.03] })
    windowWarm = mergedBoxes(warmSpecs)
    const coolSpecs: BoxSpec[] = []
    for (let i = 0; i < 2; i++) coolSpecs.push({ p: [-0.14 + i * 0.28, 1.42, 0.42], s: [0.22, 0.16, 0.03] })
    windowCool = mergedBoxes(coolSpecs)
  }

  const geos: ExcavatorGeos = { armor, seam, warn, windowWarm, windowCool, crawler }
  if (done) excavatorDoneGeos = geos
  else excavatorIdleGeos = geos
  return geos
}

export function He3Excavator({ facility, color }: ModelProps) {
  const { grow, done } = phaseInfo(facility)
  const wheelRef = useRef<THREE.Group>(null)
  useFrame((_, delta) => {
    if (wheelRef.current && done) wheelRef.current.rotation.z -= delta * 0.55
  })
  const geo = done ? getExcavatorGeos(true) : getExcavatorGeos(false)

  return (
    <group scale={[1, grow, 1]}>
      {/* 底盘机身（陶瓷装甲） */}
      <mesh geometry={geo.armor} raycast={() => null}>
        {armorMat(color, done, 0.4)}
      </mesh>
      <mesh geometry={geo.seam} raycast={() => null}>
        {seamMaterial()}
      </mesh>
      {/* 机身橙警示条 + 驾驶舱帽警示条 */}
      {done && geo.warn && (
        <mesh geometry={geo.warn} raycast={() => null}>
          {warnMat(0.5)}
        </mesh>
      )}
      {done && geo.windowWarm && geo.windowCool && (
        <>
          <mesh geometry={geo.windowWarm} raycast={() => null}>
            <meshBasicMaterial color={GLASS_WARM} transparent opacity={0.9} />
          </mesh>
          <mesh geometry={geo.windowCool} raycast={() => null}>
            <meshBasicMaterial color="#bfefff" transparent opacity={0.9} />
          </mesh>
        </>
      )}
      {/* 履带（箱体）+ 钢轮（8 只） */}
      <mesh geometry={geo.crawler} raycast={() => null}>
        {steelMat()}
      </mesh>
      {/* 斗轮（旋转组：钢圈 / 橙细环 / 轮齿 / 轮毂） */}
      <group ref={wheelRef} position={[1.1, 1.4, 0]}>
        <mesh geometry={EXCAVATOR_WHEEL.torus} raycast={() => null}>
          <meshStandardMaterial {...(done ? surface('steelMid') : { color: '#5a6068', roughness: 0.4, metalness: 0.8 })} transparent={!done} opacity={done ? 1 : 0.5} />
        </mesh>
        {done && (
          <mesh geometry={EXCAVATOR_WHEEL.warnRing} raycast={() => null}>
            {warnMat(0.45)}
          </mesh>
        )}
        {done && (
          <mesh geometry={EXCAVATOR_WHEEL.teeth} raycast={() => null}>
            <meshStandardMaterial {...surface('steelDark')} />
          </mesh>
        )}
        {/* 轮毂 */}
        <mesh geometry={EXCAVATOR_WHEEL.hub} raycast={() => null}>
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
 *
 * §BV（draw call 合并）：原实现完工态 16 mesh / 16 个内联材质实例（闲置态 7 mesh）。
 * 静态件合并为：底座 1 / 钢架（三脚架 + 井架横撑 + 管汇箱）1 / 钻柱 1 / 钻杆节环 1 /
 * 井口环 1 / 冰光球 1 / 警示条 1 / 管汇管 1，加 BlinkDot 共 9 mesh（闲置态 5 mesh）。
 * ================================================================ */

type IceDrillGeos = {
  base: THREE.BufferGeometry
  steel: THREE.BufferGeometry | null
  column: THREE.BufferGeometry
  rings: THREE.BufferGeometry | null
  wellhead: THREE.BufferGeometry
  warnBar: THREE.BufferGeometry | null
  pipe: THREE.BufferGeometry | null
}

const DRILL_ICE_SPHERE = new THREE.SphereGeometry(0.14, 10, 10).translate(0, 0.35, 0)

let drillDoneGeos: IceDrillGeos | null = null
let drillIdleGeos: IceDrillGeos | null = null

function drillBucket(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const merged = mergeGeometries(geos, false)
  geos.forEach((g) => g.dispose())
  return merged ?? new THREE.BoxGeometry(0.01, 0.01, 0.01)
}

function getDrillGeos(done: boolean): IceDrillGeos {
  const hit = done ? drillDoneGeos : drillIdleGeos
  if (hit) return hit

  /* 冰蓝底座 */
  const base = new THREE.CylinderGeometry(0.9, 1.0, 0.24, 8).translate(0, 0.12, 0)

  /* steelDark 做旧钢桶：三脚架（3 腿）+ 井架横撑（完工）+ 管汇箱（完工） */
  const steel: THREE.BufferGeometry[] = []
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + Math.PI / 6
    steel.push(
      new THREE.CylinderGeometry(0.05, 0.06, 1.2, 8)
        .rotateZ(-Math.cos(a) * 0.55)
        .translate(Math.cos(a) * 0.62, 0.75, Math.sin(a) * 0.62),
    )
  }
  if (done) {
    /* 井架横撑（与 derrickBraces 同公式） */
    const braceSpecs: BoxSpec[] = []
    for (let ring = 0; ring < 2; ring++) {
      const y = 0.7 + ring * 0.6
      for (let i = 0; i < 3; i++) {
        const a0 = (i / 3) * Math.PI * 2 + Math.PI / 6
        const a1 = ((i + 1) / 3) * Math.PI * 2 + Math.PI / 6
        const r = 0.55 - ring * 0.12
        const x0 = Math.cos(a0) * r, z0 = Math.sin(a0) * r
        const x1 = Math.cos(a1) * r, z1 = Math.sin(a1) * r
        braceSpecs.push({
          p: [(x0 + x1) / 2, y, (z0 + z1) / 2],
          s: [Math.hypot(x1 - x0, z1 - z0), 0.04, 0.04],
          r: [0, -Math.atan2(z1 - z0, x1 - x0), 0],
        })
      }
    }
    steel.push(mergedBoxes(braceSpecs))
    /* 管汇箱（原 <group position={[0.85, 0, 0.3]}><mesh position={[0, 0.22, 0]}>） */
    steel.push(new THREE.BoxGeometry(0.36, 0.32, 0.26).translate(0.85, 0.22, 0.3))
  }
  const steelGeo = drillBucket(steel)

  /* 钻柱 */
  const column = new THREE.CylinderGeometry(0.1, 0.14, 1.7, 10).translate(0, 1.15, 0)

  let rings: THREE.BufferGeometry | null = null
  let warnBar: THREE.BufferGeometry | null = null
  let pipe: THREE.BufferGeometry | null = null
  if (done) {
    /* 钻杆节环 ×3（warnMat 0.45 桶） */
    rings = drillBucket([0.65, 1.15, 1.65].map((y) => new THREE.CylinderGeometry(0.145, 0.145, 0.05, 10).translate(0, y, 0)))
    /* 管汇箱顶警示条（WarnBar position=[0,0.4,0] size=[0.36,0.04,0.1]，组偏移 [0.85,0,0.3]） */
    warnBar = new THREE.BoxGeometry(0.36, 0.04, 0.1).translate(0.85, 0.4, 0.3)
    /* 管汇管（原 PipeRun 两段折线，半径 0.035，8 边，组偏移 [0.85,0,0.3]） */
    const pts: [number, number, number][] = [
      [0, 0.3, 0],
      [-0.45, 0.3, -0.1],
      [-0.8, 0.28, -0.22],
    ]
    const segs: THREE.BufferGeometry[] = []
    const up = new THREE.Vector3(0, 1, 0)
    for (let i = 0; i < pts.length - 1; i++) {
      const a = new THREE.Vector3(...pts[i])
      const b = new THREE.Vector3(...pts[i + 1])
      const dir = b.clone().sub(a)
      const len = dir.length() || 0.001
      const g = new THREE.CylinderGeometry(0.035, 0.035, len, 8)
      g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, dir.normalize()))
      g.translate((a.x + b.x) / 2 + 0.85, (a.y + b.y) / 2, (a.z + b.z) / 2 + 0.3)
      segs.push(g)
    }
    pipe = drillBucket(segs)
  }

  /* 井口环 */
  const wellhead = new THREE.TorusGeometry(0.16, 0.03, 8, 18).rotateX(Math.PI / 2).translate(0, 0.32, 0)

  const geos: IceDrillGeos = { base, steel: steelGeo, column, rings, wellhead, warnBar, pipe }
  if (done) drillDoneGeos = geos
  else drillIdleGeos = geos
  return geos
}

export function IceDrill({ facility, color }: ModelProps) {
  const { grow, done } = phaseInfo(facility)
  const geo = done ? getDrillGeos(true) : getDrillGeos(false)

  return (
    <group scale={[1, grow, 1]}>
      {/* 冰蓝底座（水冰特征色） */}
      <mesh geometry={geo.base} raycast={() => null}>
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
      {/* 三脚架 + 井架横撑 + 管汇箱 */}
      {geo.steel && (
        <mesh geometry={geo.steel} raycast={() => null}>
          {steelMat()}
        </mesh>
      )}
      {/* 钻柱 */}
      <mesh geometry={geo.column} raycast={() => null}>
        {bodyMat(color, done, 0.6)}
      </mesh>
      {/* 钻杆节环 ×3 */}
      {done && geo.rings && (
        <mesh geometry={geo.rings} raycast={() => null}>
          {warnMat(0.45)}
        </mesh>
      )}
      {/* 井口环 */}
      <mesh geometry={geo.wellhead} raycast={() => null}>
        {metalMat('metal')}
      </mesh>
      {/* 钻头冰光 + 管汇 */}
      {done && geo.warnBar && geo.pipe && (
        <>
          <mesh geometry={DRILL_ICE_SPHERE} raycast={() => null}>
            <meshBasicMaterial color="#bfefff" transparent opacity={0.8} blending={THREE.AdditiveBlending} depthWrite={false} />
          </mesh>
          <mesh geometry={geo.warnBar} raycast={() => null}>
            {warnMat(0.55)}
          </mesh>
          <mesh geometry={geo.pipe} raycast={() => null}>
            <meshStandardMaterial {...surface('steelMid', { color: '#3a4a58', emissive: '#000000', emissiveIntensity: 0 })} />
          </mesh>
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
