/* eslint-disable react-refresh/only-export-components -- 3D 零件/工具模块：组件与常量函数同文件导出，非 HMR 边界 */
/**
 * UEG 地球基地 · 核心区建筑群：UegGround / Checkpoint / CommandCenter / Barracks / FieldHospital / OperationsAnnex / Armory / GuardTower / WaterTower / CommsMast / UegPlaza
 * 自 PortUegBase.tsx 拆出（2026-12-18），对外经 PortUegBase.tsx 统一再导出。
 */

import { useMemo } from 'react'
import * as THREE from 'three'
import { Instance, Instances } from '@react-three/drei'
import { type UegBaseBuilding } from './earthPortLayout'
import { BlinkDot } from './models/Greebles'
import { StaticMerge, box, cyl, sphere, type Part } from './port/StaticMerge'
import { Antenna, FlagMaterial, Floodlight, GlowStrip, HazardBand, MAT, RADIAL_LINES, SatelliteDish, SearchBeam, SignMaterial, UegEmblemMaterial, WindowStrip, getHazardMaterial } from './portUegKit'
import { SnowEave } from './portUegSnow'

export function UegGround() {
  return (
    <group name="ueg-ground">
      {/* 南侧 UEG 场坪；比港区地面高 0.05，避免 z-fight */}
      <mesh position={[0, 0.05, -47]} receiveShadow>
        <boxGeometry args={[126, 0.1, 52]} />
        <primitive object={MAT.asphalt} attach="material" />
      </mesh>

      {/* 中央进场道路：贯穿检查站，通向发射工位方向 */}
      <mesh position={[0, 0.115, -44]} receiveShadow>
        <boxGeometry args={[13, 0.02, 58]} />
        <primitive object={MAT.concreteDark} attach="material" />
      </mesh>
      {[-5.3, 5.3].map((x) => (
        <mesh key={x} position={[x, 0.13, -44]} material={MAT.lineYellow} raycast={() => null}>
          <boxGeometry args={[0.16, 0.012, 56]} />
        </mesh>
      ))}

      {/* 检查站前的横向警示带 */}
      <mesh position={[0, 0.135, -37.2]} rotation={[0, 0, 0]} material={MAT.lineWhite} raycast={() => null}>
        <boxGeometry args={[26, 0.012, 0.34]} />
      </mesh>

      {/* UEG 圆形场坪 + 七条放射线（行星发动机七腿的平面转译） */}
      <mesh position={[0, 0.14, -54]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
        <ringGeometry args={[8.9, 9.6, 64]} />
        <primitive object={MAT.lineWhite} attach="material" />
      </mesh>
      <mesh position={[0, 0.14, -54]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
        <ringGeometry args={[6.7, 6.9, 64]} />
        <primitive object={MAT.lineYellow} attach="material" />
      </mesh>
      {RADIAL_LINES.map((r, i) => (
        <mesh
          key={i}
          position={[r.x, 0.145, -54 + r.z]}
          rotation={[0, r.yaw, 0]}
          material={MAT.lineYellow}
          raycast={() => null}
        >
          <boxGeometry args={[7.8, 0.012, 0.14]} />
        </mesh>
      ))}

      {/* 左侧营区/机库前场坪（向西扩展覆盖医疗站） */}
      <mesh position={[-56, 0.1, -44]} receiveShadow>
        <boxGeometry args={[44, 0.08, 68]} />
        <primitive object={MAT.concreteDark} attach="material" />
      </mesh>
      {/* 右侧机场/仓库前场坪 */}
      <mesh position={[54, 0.1, -28]} receiveShadow>
        <boxGeometry args={[36, 0.08, 42]} />
        <primitive object={MAT.concreteDark} attach="material" />
      </mesh>
      {/* 北侧营房独立场坪（让东营房落在混凝土上，而不是草地上） */}
      <mesh position={[54, 0.08, 6]} receiveShadow>
        <boxGeometry args={[28, 0.08, 20]} />
        <primitive object={MAT.concreteDark} attach="material" />
      </mesh>
      {/* 西侧水塔/后勤角场坪 */}
      <mesh position={[-78, 0.1, -26]} receiveShadow>
        <boxGeometry args={[12, 0.08, 12]} />
        <primitive object={MAT.concreteDark} attach="material" />
      </mesh>
    </group>
  )
}

/* ---------------- 检查站 ---------------- */

export function Checkpoint({
  west,
  east,
}: {
  west: UegBaseBuilding
  east: UegBaseBuilding
}) {
  /** §260 合批：两个岗亭各 6 件 → 3 件；门架立柱/横梁/标识背板各并 1 件 */
  const booths = useMemo(
    () =>
      [west, east].map((b) => ({
        b,
        parts: [
          box([0, 0.3, 0], [b.size[0] + 1.2, 0.6, b.size[2] + 1.2], MAT.concreteDark, 'recv'),
          box([0, b.size[1] / 2 + 0.6, 0], b.size, MAT.concreteLight, 'both'),
          box([0, b.size[1] * 0.66, b.size[2] / 2 + 0.02], [b.size[0] * 0.76, 0.65, 0.08], MAT.glass),
          box([b.size[0] / 2 + 0.02, b.size[1] * 0.66, 0], [0.08, 0.5, b.size[2] * 0.62], MAT.glass),
          box([0, b.size[1] + 0.82, 0], [b.size[0] * 0.94, 0.42, b.size[2] * 0.9], MAT.steelDark, 'cast'),
          box([0, b.size[1] * 0.3, b.size[2] / 2 + 0.045], [b.size[0] * 0.85, 0.28, 0.02], MAT.red),
        ] as Part[],
      })),
    [west, east],
  )
  const gateParts = useMemo<Part[]>(() => {
    const out: Part[] = []
    for (const x of [-10.6, 10.6]) {
      out.push(box([x, 5.4, -38], [1.15, 10.8, 1.15], MAT.steel, 'cast'))
      out.push(box([x, 10.9, -38], [1.3, 0.55, 1.3], MAT.steelDark, 'cast'))
    }
    out.push(box([0, 10.2, -38], [22.4, 0.42, 0.42], MAT.steel, 'cast'))
    out.push(box([0, 8.45, -37.78], [21.2, 4.3, 0.12], MAT.steelDark))
    for (const x of [-5.5, 5.5]) {
      out.push(cyl([x, 0.8, -35.6], 0.28, 0.34, 0.22, 10, MAT.steelDark))
    }
    return out
  }, [])
  return (
    <group name="ueg-checkpoint">
      {booths.map(({ b, parts }, i) => (
        <group key={b.id} position={[b.x, 0, b.z]} rotation={[0, b.yaw, 0]}>
          <StaticMerge parts={parts} />
          <Floodlight position={[i === 0 ? 1.4 : -1.4, b.size[1] + 0.15, 0]} height={2.7} />
          <BlinkDot position={[0, b.size[1] + 1.28, 0]} color="#ff3b30" size={0.12} speed={2.7} />
        </group>
      ))}

      <StaticMerge parts={gateParts} />
      <mesh position={[0, 8.45, -37.7]}>
        <planeGeometry args={[20.4, 5.1]} />
        <SignMaterial />
      </mesh>

      {/* 红白拦车杆（竖起时代表放行姿态，不封路） */}
      {[-5.5, 5.5].map((x) => (
        <group key={x} position={[x, 0.7, -35.6]}>
          <mesh position={[0, 2.5, 0]} rotation={[0, 0, 0.06]} material={getHazardMaterial()} raycast={() => null}>
            <boxGeometry args={[0.28, 5, 0.28]} />
          </mesh>
          <BlinkDot position={[0, 5.05, 0]} color="#ff4a36" size={0.12} speed={3.1} />
        </group>
      ))}

      {/* 两侧泛光灯 + 顶灯 */}
      <Floodlight position={[-13.2, 0, -35.4]} height={8.8} />
      <Floodlight position={[13.2, 0, -35.4]} height={8.8} />
      <SearchBeam position={[-13.2, 9.0, -35.4]} rotation={[0.34, 0, -0.18]} height={18} radius={2.2} opacity={0.05} />
      <SearchBeam position={[13.2, 9.0, -35.4]} rotation={[0.34, 0, 0.18]} height={18} radius={2.2} opacity={0.05} />
      <GlowStrip position={[0, 10.55, -37.9]} size={[20.5, 0.1, 0.15]} material={MAT.glowCyan} />
    </group>
  )
}

/* ---------------- 指挥楼 ---------------- */

export function CommandCenter({ b }: { b: UegBaseBuilding }) {
  const w = b.size[0]
  const h = b.size[1]
  const d = b.size[2]
  const glassRows = [2.4, 4.2, 5.9]
  /** §260 合批：主体/窗带/腰带/雨棚/屋顶设备 从 15 件并到 6 件 */
  const parts = useMemo<Part[]>(() => {
    const out: Part[] = [
      box([0, 0.25, 0], [w + 3, 0.5, d + 3], MAT.concreteDark, 'recv'),
      box([0, h / 2 + 0.5, 0], [w, h, d], MAT.concreteLight, 'both'),
      box([0, h * 0.42, d / 2 + 0.04], [w * 0.9, 0.34, 0.03], MAT.red),
      box([0, 1.2, d / 2 + 0.1], [4.4, 2.4, 0.22], MAT.glass),
      box([0, 2.7, d / 2 + 1.0], [7.2, 0.26, 2.2], MAT.steel, 'cast'),
      box([0, h + 0.82, 0], [w * 0.96, 0.42, d * 0.9], MAT.steelDark, 'cast'),
    ]
    for (const y of glassRows) out.push(box([0, y, d / 2 + 0.03], [w * 0.84, 0.58, 0.08], MAT.glass))
    out.push(box([w / 2 + 0.03, h * 0.62, 0], [0.08, 0.62, d * 0.72], MAT.glass))
    ;[-6.4, 0, 6.4].forEach((x, i) => {
      out.push(box([x, h + 1.45, i === 1 ? 2.5 : -2.5], [2.2, 1.1, 1.6], MAT.steel, 'cast'))
    })
    return out
  }, [w, h, d])
  return (
    <group name="ueg-command" position={[b.x, 0, b.z]} rotation={[0, b.yaw, 0]}>
      <StaticMerge parts={parts} />
      <SnowEave w={w} d={d} y={h + 0.5} seed={11} icicles={18} lumps={6} />
      <mesh position={[0, 3.4, d / 2 + 1.28]}>
        <planeGeometry args={[6.4, 1.6]} />
        <SignMaterial />
      </mesh>
      <Antenna position={[w * 0.38, h + 0.9, 0]} height={6.4} />
      <Floodlight position={[-w * 0.4, 0, d / 2 + 0.3]} height={7.4} />
      <BlinkDot position={[-w / 2 + 0.4, h + 1.1, d / 2]} color="#ff3b30" size={0.12} speed={2.2} />
    </group>
  )
}

/* ---------------- 营房 ---------------- */

export function Barracks({ b, label }: { b: UegBaseBuilding; label?: string }) {
  const w = b.size[0]
  const h = b.size[1]
  const d = b.size[2]
  return (
    <group name={label ?? 'ueg-barracks'} position={[b.x, 0, b.z]} rotation={[0, b.yaw, 0]}>
      <mesh position={[0, 0.2, 0]} receiveShadow>
        <boxGeometry args={[w + 2, 0.4, d + 2]} />
        <primitive object={MAT.concreteDark} attach="material" />
      </mesh>
      <mesh position={[0, h / 2 + 0.4, 0]} castShadow receiveShadow>
        <boxGeometry args={[w, h, d]} />
        <primitive object={MAT.concreteLight} attach="material" />
      </mesh>
      {[1.8, 3.4].map((y) => (
        <WindowStrip key={y} position={[0, y, d / 2 + 0.03]} size={[w * 0.86, 0.5, 0.07]} />
      ))}
      <mesh position={[0, h - 0.1, 0]} material={MAT.red} raycast={() => null}>
        <boxGeometry args={[w * 0.98, 0.22, d * 0.98]} />
      </mesh>
      <mesh position={[0, h + 0.22, 0]} castShadow>
        <boxGeometry args={[w * 0.86, 0.3, d * 0.82]} />
        <primitive object={MAT.steelDark} attach="material" />
      </mesh>
      <SnowEave w={w} d={d} y={h + 0.4} seed={13} icicles={14} lumps={5} />
      {[-5.5, 0, 5.5].map((x) => (
        <mesh key={x} position={[x, h + 0.6, 0]} castShadow>
          <boxGeometry args={[1.4, 0.7, 1.0]} />
          <primitive object={MAT.steel} attach="material" />
        </mesh>
      ))}
      <BlinkDot position={[w * 0.42, h + 0.75, d / 2]} color="#ff3b30" size={0.1} speed={2.4} />
    </group>
  )
}

/* ---------------- 基地医疗站 ---------------- */

export function FieldHospital({ b }: { b: UegBaseBuilding }) {
  const w = b.size[0]
  const h = b.size[1]
  const d = b.size[2]
  return (
    <group name="ueg-hospital" position={[b.x, 0, b.z]} rotation={[0, b.yaw, 0]}>
      <mesh position={[0, 0.2, 0]} receiveShadow>
        <boxGeometry args={[w + 2.2, 0.4, d + 2.2]} />
        <primitive object={MAT.concreteDark} attach="material" />
      </mesh>
      <mesh position={[0, h / 2 + 0.4, 0]} castShadow receiveShadow>
        <boxGeometry args={[w, h, d]} />
        <primitive object={MAT.white} attach="material" />
      </mesh>
      {/* 正面红十字 + 屋顶航空识别十字 */}
      <mesh position={[0, 2.9, d / 2 + 0.05]} material={MAT.red} raycast={() => null}>
        <boxGeometry args={[2.6, 0.34, 0.04]} />
      </mesh>
      <mesh position={[0, 2.9, d / 2 + 0.06]} material={MAT.red} raycast={() => null}>
        <boxGeometry args={[0.34, 2.6, 0.04]} />
      </mesh>
      <mesh position={[0, h + 0.46, 0]} rotation={[-Math.PI / 2, 0, 0]} material={MAT.red} raycast={() => null}>
        <planeGeometry args={[5.2, 0.8]} />
      </mesh>
      <mesh position={[0, h + 0.47, 0]} rotation={[-Math.PI / 2, 0, 0]} material={MAT.red} raycast={() => null}>
        <planeGeometry args={[0.8, 5.2]} />
      </mesh>
      <SnowEave w={w} d={d} y={h + 0.4} seed={17} icicles={12} lumps={4} />
      <WindowStrip position={[0, 1.55, d / 2 + 0.03]} size={[w * 0.58, 0.7, 0.07]} />
      {/* 入口雨棚与担架坡道 */}
      <mesh position={[0, 2.2, d / 2 + 1.05]} castShadow>
        <boxGeometry args={[5.2, 0.24, 1.9]} />
        <primitive object={MAT.steel} attach="material" />
      </mesh>
      <mesh position={[0, 1.0, d / 2 + 0.12]} material={MAT.glass} raycast={() => null}>
        <boxGeometry args={[3.6, 2.0, 0.18]} />
      </mesh>
      <mesh position={[0, 0.55, d / 2 + 1.8]} rotation={[0.22, 0, 0]} castShadow>
        <boxGeometry args={[4.4, 0.12, 2.4]} />
        <primitive object={MAT.concreteLight} attach="material" />
      </mesh>
      <BlinkDot position={[w * 0.42, h + 0.9, d / 2]} color="#ff5a48" size={0.1} speed={2.0} />
    </group>
  )
}

/* ---------------- 指挥楼附属 / 后勤 ---------------- */

export function OperationsAnnex({ b }: { b: UegBaseBuilding }) {
  const w = b.size[0]
  const h = b.size[1]
  const d = b.size[2]
  /** §260 合批：基座/主体/窗带/腰带/门洞/雨棚/屋顶 10 件 → 5 件 */
  const parts = useMemo<Part[]>(() => {
    const out: Part[] = [
      box([0, 0.2, 0], [w + 2.4, 0.4, d + 2.4], MAT.concreteDark, 'recv'),
      box([0, h / 2 + 0.4, 0], [w, h, d], MAT.concreteLight, 'both'),
      box([0, h * 0.38, d / 2 + 0.04], [w * 0.86, 0.3, 0.03], MAT.red),
      box([0, 1.15, d / 2 + 0.1], [3.8, 2.2, 0.18], MAT.glass),
      box([0, 2.5, d / 2 + 0.9], [5.8, 0.22, 1.8], MAT.steel, 'cast'),
      box([0, h + 0.38, 0], [w * 0.9, 0.35, d * 0.86], MAT.steelDark, 'cast'),
    ]
    for (const y of [2.0, 4.1]) out.push(box([0, y, d / 2 + 0.03], [w * 0.82, 0.55, 0.07], MAT.glass))
    out.push(box([w / 2 + 0.03, h * 0.62, 0], [0.07, 0.58, d * 0.7], MAT.glass))
    return out
  }, [w, h, d])
  return (
    <group name="ueg-operations" position={[b.x, 0, b.z]} rotation={[0, b.yaw, 0]}>
      <StaticMerge parts={parts} />
      <SnowEave w={w} d={d} y={h + 0.42} seed={19} icicles={14} lumps={5} />
      <SatelliteDish position={[2.9, h + 0.5, -2.2]} radius={0.85} yaw={-0.7} />
      <Antenna position={[-3.6, h + 0.5, 2.0]} height={4.2} />
      <Floodlight position={[-w * 0.4, 0, d / 2 + 0.5]} height={5.8} />
      <HazardBand position={[0, 0.8, d / 2 + 0.08]} size={[w * 0.55, 0.3, 0.04]} />
      <BlinkDot position={[w * 0.4, h + 0.85, d / 2]} color="#ff3b30" size={0.1} speed={2.5} />
    </group>
  )
}

export function Armory({ b }: { b: UegBaseBuilding }) {
  const w = b.size[0]
  const h = b.size[1]
  const d = b.size[2]
  const sandbags = useMemo(
    () =>
      Array.from({ length: 10 }, (_, i) => ({
        x: -w / 2 - 1.0 + (i % 5) * 1.15,
        y: 0.28 + Math.floor(i / 5) * 0.36,
        z: d / 2 + 1.4,
      })),
    [w, d],
  )
  return (
    <group name="ueg-armory" position={[b.x, 0, b.z]} rotation={[0, b.yaw, 0]}>
      <mesh position={[0, 0.2, 0]} receiveShadow>
        <boxGeometry args={[w + 2, 0.4, d + 2]} />
        <primitive object={MAT.concreteDark} attach="material" />
      </mesh>
      <mesh position={[0, h / 2 + 0.4, 0]} castShadow receiveShadow>
        <boxGeometry args={[w, h, d]} />
        <primitive object={MAT.concrete} attach="material" />
      </mesh>
      <mesh position={[0, h + 0.28, 0]} castShadow>
        <boxGeometry args={[w * 0.94, 0.35, d * 0.9]} />
        <primitive object={MAT.olive} attach="material" />
      </mesh>
      <SnowEave w={w} d={d} y={h + 0.42} seed={23} icicles={10} lumps={3} />
      <HazardBand position={[0, 1.05, d / 2 + 0.06]} size={[w * 0.72, 0.32, 0.04]} />
      <mesh position={[0, 2.25, d / 2 + 0.05]} material={MAT.glass} raycast={() => null}>
        <boxGeometry args={[2.4, 0.5, 0.06]} />
      </mesh>
      <Instances limit={sandbags.length} frustumCulled={false}>
        <boxGeometry args={[0.94, 0.28, 0.42]} />
        <meshStandardMaterial color="#8a8164" roughness={0.96} metalness={0.02} />
        {sandbags.map((s, i) => (
          <Instance key={i} position={[s.x, s.y, s.z]} rotation={[0, i * 0.12, 0]} />
        ))}
      </Instances>
      {[-w * 0.35, w * 0.35].map((x) => (
        <Floodlight key={x} position={[x, 0, d / 2 + 0.3]} height={4.5} light={false} />
      ))}
      <BlinkDot position={[w * 0.3, h + 0.55, d / 2]} color="#ff3b30" size={0.09} speed={2.2} />
    </group>
  )
}

export function GuardTower({ b }: { b: UegBaseBuilding }) {
  const h = b.size[1]
  return (
    <group name={`ueg-${b.id}`} position={[b.x, 0, b.z]}>
      <mesh position={[0, 0.3, 0]} receiveShadow>
        <cylinderGeometry args={[2.4, 2.8, 0.6, 12]} />
        <primitive object={MAT.concreteDark} attach="material" />
      </mesh>
      <mesh position={[0, h / 2, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[1.35, 1.8, h, 10]} />
        <primitive object={MAT.concrete} attach="material" />
      </mesh>
      <mesh position={[0, h + 1.0, 0]} castShadow>
        <boxGeometry args={[3.8, 1.9, 3.8]} />
        <primitive object={MAT.concreteLight} attach="material" />
      </mesh>
      <mesh position={[0, h + 1.0, 1.92]} material={MAT.glass} raycast={() => null}>
        <boxGeometry args={[1.8, 0.7, 0.08]} />
      </mesh>
      <mesh position={[0, h + 2.15, 0]} castShadow>
        <boxGeometry args={[4.4, 0.3, 4.4]} />
        <primitive object={MAT.steelDark} attach="material" />
      </mesh>
      <Floodlight position={[0, h + 2.2, 0]} height={2.2} />
      <SearchBeam position={[0, h + 2.4, 0]} rotation={[0.42, 0, 0]} height={16} radius={1.8} opacity={0.055} />
      <HazardBand position={[0, h * 0.55, 1.72]} size={[2.1, 0.3, 0.04]} />
      <BlinkDot position={[0, h + 2.35, 0]} color="#ff3b30" size={0.1} speed={2.6} />
    </group>
  )
}

export function WaterTower({ b }: { b: UegBaseBuilding }) {
  const h = b.size[1]
  const r = 2.9
  /** §260 合批：基座/四组支腿/环盘/水球/避雷针 13 件 → 钢 1 + 暗钢 1 + 混凝土 1 + 白球 1 */
  const parts = useMemo<Part[]>(() => {
    const out: Part[] = [cyl([0, 0.22, 0], 3.6, 4.0, 0.44, 16, MAT.concreteDark, 'recv')]
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4
      const x = Math.cos(a) * 2.2
      const z = Math.sin(a) * 2.2
      out.push(box([x, h / 2, z], [0.34, h, 0.34], MAT.steel, 'cast', [Math.sin(a) * 0.08, 0, -Math.cos(a) * 0.08]))
      out.push(
        box(
          [x * 0.55, h * 0.45, z * 0.55],
          [0.14, h * 0.55, 0.14],
          MAT.steelDark,
          'none',
          [Math.sin(a) * 0.4, 0, -Math.cos(a) * 0.4],
        ),
      )
    }
    out.push(cyl([0, h + 0.4, 0], 1.6, 2.4, 1.0, 12, MAT.steel, 'cast'))
    out.push(sphere([0, h + 1.4 + r * 0.55, 0], r, MAT.white, 'both', 20, 14))
    out.push(box([0, h + 1.2, 2.1], [0.16, 8.4, 0.16], MAT.steelDark, 'none', [0.5, 0, 0]))
    return out
  }, [h, r])
  return (
    <group name="ueg-water-tower" position={[b.x, 0, b.z]}>
      <StaticMerge parts={parts} />
      <mesh
        position={[0, h + 1.4 + r * 0.55, 0]}
        rotation={[Math.PI / 2, 0, 0]}
        material={getHazardMaterial()}
        raycast={() => null}
      >
        <torusGeometry args={[r + 0.03, 0.1, 6, 24]} />
      </mesh>
      <Antenna position={[0, h + 2.1 + r, 0]} height={3.2} />
      <BlinkDot position={[0, h + 2.7 + r, 0]} color="#ff3b30" size={0.12} speed={2.2} />
    </group>
  )
}

export function CommsMast({ b }: { b: UegBaseBuilding }) {
  const h = b.size[1]
  return (
    <group name="ueg-comms" position={[b.x, 0, b.z]}>
      <mesh position={[0, 0.22, 0]} receiveShadow>
        <boxGeometry args={[4.6, 0.44, 4.6]} />
        <primitive object={MAT.concreteDark} attach="material" />
      </mesh>
      <mesh position={[0, h / 2, 0]} castShadow>
        <boxGeometry args={[0.62, h, 0.62]} />
        <primitive object={MAT.steel} attach="material" />
      </mesh>
      {[0.45, 0.68, 0.88].map((t) => (
        <mesh key={t} position={[0, h * t, 0]} castShadow>
          <boxGeometry args={[3.2, 0.12, 0.12]} />
          <primitive object={MAT.steelDark} attach="material" />
        </mesh>
      ))}
      <SatelliteDish position={[1.4, h * 0.62, 0.7]} radius={1.1} yaw={0.8} />
      <SatelliteDish position={[-1.3, h * 0.45, -0.6]} radius={0.8} yaw={-1.4} />
      <Antenna position={[0, h * 0.78, 0]} height={5.2} />
      <SearchBeam position={[0, h + 2.2, 0]} rotation={[0.18, 0, 0]} height={24} radius={2.8} opacity={0.045} />
      <HazardBand position={[0, 1.0, 2.28]} size={[3.4, 0.28, 0.04]} />
      <BlinkDot position={[0, h + 0.2, 0]} color="#ff4a36" size={0.14} speed={2.8} />
    </group>
  )
}

export function UegPlaza() {
  return (
    <group name="ueg-plaza">
      <mesh position={[0, 0.17, -54]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
        <planeGeometry args={[13, 13]} />
        <UegEmblemMaterial />
      </mesh>
      <mesh position={[-14, 0.2, -54]} receiveShadow>
        <cylinderGeometry args={[1.5, 1.8, 0.4, 12]} />
        <primitive object={MAT.concreteDark} attach="material" />
      </mesh>
      <mesh position={[-14, 5.4, -54]} castShadow>
        <cylinderGeometry args={[0.1, 0.16, 10, 8]} />
        <primitive object={MAT.steelDark} attach="material" />
      </mesh>
      <mesh position={[-12.65, 8.0, -54]} rotation={[0, 0.12, 0]}>
        <planeGeometry args={[2.8, 1.55]} />
        <FlagMaterial />
      </mesh>
      <mesh position={[-12.65, 6.2, -54]} rotation={[0, 0.12, 0]}>
        <planeGeometry args={[1.9, 0.9]} />
        <meshStandardMaterial color="#a93a2e" roughness={0.8} side={THREE.DoubleSide} />
      </mesh>
      <Floodlight position={[-10.2, 0, -50.4]} height={6.5} />
      <BlinkDot position={[-14, 10.2, -54]} color="#ff3b30" size={0.12} speed={2.4} />
    </group>
  )
}

/* ---------------- 机库 / 拱顶 ---------------- */
