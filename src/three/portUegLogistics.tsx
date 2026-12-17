/* eslint-disable react-refresh/only-export-components -- 3D 零件/工具模块：组件与常量函数同文件导出，非 HMR 边界 */
/**
 * UEG 地球基地 · 后勤与场站：HangarBlock / FuelTank / FuelFarm / RadarSweep / ControlTower / Warehouse / Vtol / Windsock / Airfield / ContainerYard / GantryCrane / Quay / FenceLine
 * 自 PortUegBase.tsx 拆出（2026-12-18），对外经 PortUegBase.tsx 统一再导出。
 */

import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { Instance, Instances } from '@react-three/drei'
import { type UegBaseBuilding } from './earthPortLayout'
import { BlinkDot } from './models/Greebles'
import { StaticMerge, box, type Part } from './port/StaticMerge'
import { Antenna, Floodlight, HazardBand, MAT, SearchBeam, SignMaterial, WindowStrip, getHazardMaterial } from './portUegKit'
import { SnowEave } from './portUegSnow'

export function HangarBlock({ b, name, big = false }: { b: UegBaseBuilding; name: string; big?: boolean }) {
  const w = b.size[0]
  const h = b.size[1]
  const d = b.size[2]
  /** §260 合批：基座/主体/屋脊/檐口/机库门/门肋/红带 13 件 → 6 件 */
  const parts = useMemo<Part[]>(() => {
    const out: Part[] = [
      box([0, 0.25, 0], [w + 3, 0.5, d + 3], MAT.concreteDark, 'recv'),
      box([0, h / 2 + 0.5, 0], [w, h, d], MAT.concrete, 'both'),
      box([0, h + 0.5 + d / 2 - 0.12, 0], [w + 0.6, 0.14, 0.14], MAT.steelDark, 'cast'),
      box([0, h * 0.58, d / 2 + 0.04], [w * 0.74, h * 0.72, 0.14], MAT.glass),
      box([0, h * 0.88, d / 2 + 0.05], [w * 0.84, 0.32, 0.03], MAT.red),
    ]
    for (const z of [-d / 2 + 0.18, d / 2 - 0.18]) out.push(box([0, h + 0.68, z], [w + 0.4, 0.16, 0.16], MAT.steel, 'cast'))
    for (const x of [-5.4, -1.8, 1.8, 5.4]) out.push(box([x, h * 0.55, d / 2 + 0.13], [0.16, h * 0.58, 0.08], MAT.steelDark))
    return out
  }, [w, h, d])
  return (
    <group name={name} position={[b.x, 0, b.z]} rotation={[0, b.yaw, 0]}>
      <StaticMerge parts={parts} />
      {/* 拱形屋盖：半圆柱沿 X 轴（双面材质单独一件，避免与单面构件混批） */}
      <mesh position={[0, h + 0.5, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[d / 2, d / 2, w, 20, 1, true, 0, Math.PI]} />
        <meshStandardMaterial color="#606965" metalness={0.35} roughness={0.7} side={THREE.DoubleSide} />
      </mesh>
      <HazardBand position={[0, h * 0.18, d / 2 + 0.12]} size={[w * 0.78, 0.45, 0.05]} />
      <mesh position={[0, h * 0.74, d / 2 + 0.18]}>
        <planeGeometry args={[big ? 9 : 7, big ? 2.2 : 1.8]} />
        <SignMaterial />
      </mesh>
      <Floodlight position={[-w * 0.36, 0, d / 2 + 0.4]} height={8.2} />
      <Floodlight position={[w * 0.36, 0, d / 2 + 0.4]} height={8.2} />
      <BlinkDot position={[w * 0.3, h + 0.85, d / 2]} color="#ff3b30" size={0.1} speed={2.4} />
    </group>
  )
}

/* ---------------- 燃料场 ---------------- */

function FuelTank({ b }: { b: UegBaseBuilding }) {
  const r = b.size[0] / 2
  const h = b.size[1]
  return (
    <group name={b.id} position={[b.x, 0, b.z]}>
      <mesh position={[0, 0.3, 0]} receiveShadow>
        <cylinderGeometry args={[r + 0.35, r + 0.5, 0.6, 16]} />
        <primitive object={MAT.concreteDark} attach="material" />
      </mesh>
      <mesh position={[0, h * 0.5 + 0.6, 0]} castShadow receiveShadow>
        <sphereGeometry args={[r, 18, 12]} />
        <primitive object={MAT.white} attach="material" />
      </mesh>
      <mesh position={[0, h * 0.5 + 0.6, 0]} rotation={[Math.PI / 2, 0, 0]} material={getHazardMaterial()} raycast={() => null}>
        <torusGeometry args={[r + 0.02, 0.08, 6, 24]} />
      </mesh>
      <BlinkDot position={[0, h * 0.9, 0]} color="#ff4a36" size={0.12} speed={2.2} />
      {/* 竖向支撑腿 */}
      {Array.from({ length: 4 }, (_, i) => {
        const a = (i / 4) * Math.PI * 2 + Math.PI / 4
        return (
          <mesh key={i} position={[Math.cos(a) * (r + 0.12), 0.3, Math.sin(a) * (r + 0.12)]} castShadow>
            <boxGeometry args={[0.22, 0.6, 0.22]} />
            <primitive object={MAT.steelDark} attach="material" />
          </mesh>
        )
      })}
    </group>
  )
}

export function FuelFarm({ a, b }: { a: UegBaseBuilding; b: UegBaseBuilding }) {
  return (
    <group name="ueg-fuel-farm">
      <FuelTank b={a} />
      <FuelTank b={b} />
      {/* 连接管廊 / 泵房 */}
      <mesh position={[-59.3, 0.65, -42]} rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[0.26, 0.26, 12, 10]} />
        <primitive object={MAT.steel} attach="material" />
      </mesh>
      <mesh position={[-58, 0, -42]} castShadow receiveShadow>
        <boxGeometry args={[7, 3.2, 5]} />
        <primitive object={MAT.concreteLight} attach="material" />
      </mesh>
      <mesh position={[-58, 3.4, -42]} castShadow>
        <boxGeometry args={[7.4, 0.4, 5.4]} />
        <primitive object={MAT.steelDark} attach="material" />
      </mesh>
      <HazardBand position={[-58, 1.1, -39.45]} size={[5.8, 0.35, 0.04]} />
      <BlinkDot position={[-58, 3.8, -42]} color="#ff3b30" size={0.1} speed={2.6} />
    </group>
  )
}

/* ---------------- 雷达 / 塔台 ---------------- */

function RadarSweep() {
  const ref = useRef<THREE.Group>(null)
  useFrame((_, delta) => {
    if (ref.current) ref.current.rotation.y += delta * 0.55
  })
  return (
    <group ref={ref} position={[0, 19.2, 0]}>
      <mesh position={[0, 0.5, 0]} castShadow>
        <cylinderGeometry args={[0.12, 0.2, 1.1, 6]} />
        <primitive object={MAT.steelDark} attach="material" />
      </mesh>
      <mesh position={[0, 1.1, 0]} rotation={[0.3, 0, 0]} castShadow>
        <cylinderGeometry args={[1.25, 0.18, 0.6, 16]} />
        <primitive object={MAT.steel} attach="material" />
      </mesh>
      <BlinkDot position={[0, 1.45, 0]} color="#ff3b30" size={0.12} speed={2.8} />
    </group>
  )
}

export function ControlTower({ b }: { b: UegBaseBuilding }) {
  const h = b.size[1]
  /** §260 合批：基座/塔身/玻璃塔台/顶盖/红条 6 件 → 4 件 */
  const parts = useMemo<Part[]>(
    () => [
      box([0, 0.3, 0], [b.size[0] + 2, 0.6, b.size[2] + 2], MAT.concreteDark, 'recv'),
      box([0, h * 0.52, 0], [3.6, h, 3.6], MAT.concrete, 'both'),
      box([0, h + 1.1, 0], [7.4, 2.2, 7.4], MAT.glass, 'cast'),
      box([0, h + 2.35, 0], [8.4, 0.35, 8.4], MAT.steelDark, 'cast'),
      box([0, h * 0.32, 1.83], [3.1, 0.3, 0.02], MAT.red),
    ],
    [b.size, h],
  )
  return (
    <group name="ueg-control-tower" position={[b.x, 0, b.z]} rotation={[0, b.yaw, 0]}>
      <StaticMerge parts={parts} />
      <HazardBand position={[0, 2.4, 1.83]} size={[5.2, 0.38, 0.05]} />
      <RadarSweep />
      <Antenna position={[2.8, h + 2.6, 1.8]} height={4.5} />
      <Floodlight position={[-3.4, 0, 1.0]} height={h + 1.8} />
      <SearchBeam position={[0, h + 2.6, 0]} rotation={[0.28, 0, 0]} height={22} radius={2.6} opacity={0.045} />
      <BlinkDot position={[-3.4, h + 3.4, 0]} color="#ff4a36" size={0.12} speed={2.2} />
    </group>
  )
}

/* ---------------- 机库 / 仓库 ---------------- */

export function Warehouse({ b }: { b: UegBaseBuilding }) {
  const w = b.size[0]
  const h = b.size[1]
  const d = b.size[2]
  return (
    <group name="ueg-warehouse" position={[b.x, 0, b.z]} rotation={[0, b.yaw, 0]}>
      <mesh position={[0, 0.2, 0]} receiveShadow>
        <boxGeometry args={[w + 2, 0.4, d + 2]} />
        <primitive object={MAT.concreteDark} attach="material" />
      </mesh>
      <mesh position={[0, h / 2 + 0.4, 0]} castShadow receiveShadow>
        <boxGeometry args={[w, h, d]} />
        <primitive object={MAT.concreteLight} attach="material" />
      </mesh>
      {[1.7, 3.3, 4.9].map((y) => (
        <WindowStrip key={y} position={[0, y, d / 2 + 0.03]} size={[w * 0.8, 0.5, 0.06]} />
      ))}
      <mesh position={[0, h - 0.08, 0]} material={MAT.olive} raycast={() => null}>
        <boxGeometry args={[w * 0.98, 0.2, d * 0.98]} />
      </mesh>
      <HazardBand position={[0, 1.0, d / 2 + 0.1]} size={[w * 0.7, 0.35, 0.04]} />
      <mesh position={[0, h + 0.5, 0]} castShadow>
        <boxGeometry args={[w * 0.7, 0.55, d * 0.55]} />
        <primitive object={MAT.steel} attach="material" />
      </mesh>
      <SnowEave w={w} d={d} y={h + 0.4} seed={29} icicles={16} lumps={5} />
      <BlinkDot position={[w * 0.3, h + 0.85, d / 2]} color="#ff3b30" size={0.1} speed={2.5} />
    </group>
  )
}

/* ---------------- 机场 / VTOL ---------------- */

function Vtol({ position }: { position: [number, number, number] }) {
  return (
    <group name="ueg-vtol" position={position}>
      <mesh position={[0, 1.4, 0]} castShadow>
        <boxGeometry args={[7, 1.15, 3.5]} />
        <primitive object={MAT.white} attach="material" />
      </mesh>
      <mesh position={[0, 2.1, 0]} castShadow>
        <boxGeometry args={[3.2, 0.6, 2.9]} />
        <primitive object={MAT.steelDark} attach="material" />
      </mesh>
      <mesh position={[0, 2.1, 1.35]} material={MAT.glass} raycast={() => null}>
        <boxGeometry args={[2.2, 0.42, 0.16]} />
      </mesh>
      <mesh position={[0, 1.9, -2.0]} material={MAT.red} raycast={() => null}>
        <boxGeometry args={[1.3, 0.2, 0.8]} />
      </mesh>
      {/* 四旋翼环 */}
      {[-2.2, 2.2].map((x) =>
        [-1.05, 1.05].map((z) => (
          <group key={`${x}-${z}`} position={[x, 2.5, z]}>
            <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
              <torusGeometry args={[0.7, 0.08, 6, 18]} />
              <primitive object={MAT.steelDark} attach="material" />
            </mesh>
            <mesh position={[0, 0.02, 0]} material={MAT.glowCyan} raycast={() => null}>
              <cylinderGeometry args={[0.2, 0.2, 0.03, 12]} />
            </mesh>
          </group>
        )),
      )}
      {/* 起落架 */}
      {[-2.4, 2.4].map((x) => (
        <mesh key={x} position={[x, 0.55, 0]} castShadow>
          <boxGeometry args={[0.16, 1.0, 0.16]} />
          <primitive object={MAT.steelDark} attach="material" />
        </mesh>
      ))}
    </group>
  )
}

function Windsock({ position }: { position: [number, number, number] }) {
  return (
    <group name="ueg-windsock" position={position}>
      <mesh position={[0, 3.2, 0]} castShadow>
        <cylinderGeometry args={[0.08, 0.12, 6.4, 6]} />
        <primitive object={MAT.steelDark} attach="material" />
      </mesh>
      <mesh position={[0.95, 5.9, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
        <coneGeometry args={[0.36, 1.8, 12, 1, true]} />
        <meshStandardMaterial color="#ff7a2f" roughness={0.8} side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[0.25, 5.9, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.37, 0.37, 0.32, 12, 1, true]} />
        <meshStandardMaterial color="#e5e8e1" roughness={0.8} side={THREE.DoubleSide} />
      </mesh>
      <BlinkDot position={[0, 6.5, 0]} color="#ff3b30" size={0.09} speed={2.3} />
    </group>
  )
}

export function Airfield() {
  const lights = useMemo(
    () =>
      Array.from({ length: 14 }, (_, i) => ({
        x: -9 + (i % 7) * 3.0,
        z: i < 7 ? -8.0 : 8.0,
      })),
    [],
  )
  return (
    <group name="ueg-airfield" position={[46, 0, -24]}>
      <mesh position={[0, 0.18, 0]} receiveShadow>
        <boxGeometry args={[28, 0.16, 20]} />
        <primitive object={MAT.concreteDark} attach="material" />
      </mesh>
      <mesh position={[0, 0.28, 0]} material={MAT.lineYellow} raycast={() => null}>
        <boxGeometry args={[0.22, 0.012, 17]} />
      </mesh>
      <mesh position={[-7, 0.28, 0]} material={MAT.lineWhite} raycast={() => null}>
        <boxGeometry args={[0.18, 0.012, 17]} />
      </mesh>
      {/* 停机坪 H */}
      <group position={[-3.5, 0.29, 0]}>
        <mesh rotation={[-Math.PI / 2, 0, 0]} material={MAT.lineWhite} raycast={() => null}>
          <ringGeometry args={[3.2, 3.55, 40]} />
        </mesh>
        <mesh position={[-1.1, 0, 0]} material={MAT.lineWhite} raycast={() => null}>
          <boxGeometry args={[0.4, 0.012, 4.6]} />
        </mesh>
        <mesh position={[1.1, 0, 0]} material={MAT.lineWhite} raycast={() => null}>
          <boxGeometry args={[0.4, 0.012, 4.6]} />
        </mesh>
        <mesh material={MAT.lineWhite} raycast={() => null}>
          <boxGeometry args={[2.2, 0.012, 0.4]} />
        </mesh>
      </group>
      <Instances limit={lights.length} frustumCulled={false}>
        <sphereGeometry args={[0.16, 8, 6]} />
        <primitive object={MAT.glowCyan} attach="material" />
        {lights.map((p, i) => (
          <Instance key={i} position={[p.x, 0.3, p.z]} />
        ))}
      </Instances>
      <Vtol position={[4.6, 0.22, 2.0]} />
      <Windsock position={[13, 0, -9]} />
      {[
        [-12.5, -8.5],
        [12.5, -8.5],
        [-12.5, 8.5],
        [12.5, 8.5],
      ].map(([x, z], i) => (
        <group key={i} position={[x, 0, z]}>
          <mesh position={[0, 2.4, 0]} castShadow>
            <cylinderGeometry args={[0.08, 0.12, 4.8, 6]} />
            <primitive object={MAT.steelDark} attach="material" />
          </mesh>
          <BlinkDot position={[0, 4.9, 0]} color={i % 2 === 0 ? '#ff3b30' : '#dff6ff'} size={0.12} speed={2.2} />
        </group>
      ))}
    </group>
  )
}

/* ---------------- 集装箱 / 码头 ---------------- */

const CONTAINERS = [
  { p: [44.0, 1.45, -4.5] as [number, number, number], s: [6, 2.6, 2.5] as [number, number, number], c: '#52685f' },
  { p: [44.0, 4.1, -4.5] as [number, number, number], s: [6, 2.6, 2.5] as [number, number, number], c: '#7a5b49' },
  { p: [44.0, 1.45, -7.3] as [number, number, number], s: [6, 2.6, 2.5] as [number, number, number], c: '#3e5c72' },
  { p: [51.0, 1.45, -4.5] as [number, number, number], s: [6, 2.6, 2.5] as [number, number, number], c: '#6c6b58' },
  { p: [51.0, 4.1, -4.5] as [number, number, number], s: [6, 2.6, 2.5] as [number, number, number], c: '#5d665e' },
  { p: [80.0, 1.55, -18.5] as [number, number, number], s: [6, 2.6, 2.5] as [number, number, number], c: '#4d5d70' },
  { p: [80.0, 4.2, -18.5] as [number, number, number], s: [6, 2.6, 2.5] as [number, number, number], c: '#75614c' },
  { p: [80.0, 1.55, -21.3] as [number, number, number], s: [6, 2.6, 2.5] as [number, number, number], c: '#5f6d5e' },
]

export function ContainerYard() {
  return (
    <group name="ueg-container-yard">
      <Instances limit={CONTAINERS.length} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#56645f" metalness={0.45} roughness={0.62} />
        {CONTAINERS.map((c, i) => (
          <Instance key={i} position={c.p} scale={c.s} color={c.c} />
        ))}
      </Instances>
    </group>
  )
}

function GantryCrane({ position, yaw }: { position: [number, number, number]; yaw: number }) {
  return (
    <group name="ueg-gantry-crane" position={position} rotation={[0, yaw, 0]}>
      {[-4.6, 4.6].map((x) => (
        <group key={x} position={[x, 0, 0]}>
          <mesh position={[0, 12, 0]} castShadow>
            <boxGeometry args={[0.55, 24, 0.55]} />
            <primitive object={MAT.steel} attach="material" />
          </mesh>
          <mesh position={[0, 1.2, 0]} castShadow>
            <boxGeometry args={[1.2, 0.6, 5.4]} />
            <primitive object={MAT.steelDark} attach="material" />
          </mesh>
        </group>
      ))}
      <mesh position={[0, 24.2, 0]} castShadow>
        <boxGeometry args={[10, 0.75, 1.1]} />
        <primitive object={MAT.steel} attach="material" />
      </mesh>
      <mesh position={[0, 20.4, 0]} castShadow>
        <boxGeometry args={[8.4, 0.24, 0.8]} />
        <primitive object={MAT.steelDark} attach="material" />
      </mesh>
      <mesh position={[0, 18.2, 0]} castShadow>
        <boxGeometry args={[1.7, 3.2, 1.6]} />
        <primitive object={MAT.concreteLight} attach="material" />
      </mesh>
      <mesh position={[0, 15.8, 0]} castShadow>
        <boxGeometry args={[0.18, 3.4, 0.18]} />
        <primitive object={MAT.steelDark} attach="material" />
      </mesh>
      <mesh position={[0, 13.9, 0]} castShadow>
        <boxGeometry args={[2.6, 0.28, 2.6]} />
        <primitive object={MAT.steel} attach="material" />
      </mesh>
      <HazardBand position={[6.8, 2.1, 0]} size={[3.2, 0.4, 0.05]} />
      <BlinkDot position={[0, 25.0, 0]} color="#ff4a36" size={0.16} speed={2.8} />
    </group>
  )
}

export function Quay() {
  return (
    <group name="ueg-quay">
      <mesh position={[84, 0.22, -12]} receiveShadow>
        <boxGeometry args={[10, 0.28, 34]} />
        <primitive object={MAT.concrete} attach="material" />
      </mesh>
      <HazardBand position={[84, 0.38, -12]} size={[9.4, 0.3, 0.05]} />
      <GantryCrane position={[80.5, 0, -18]} yaw={Math.PI / 2} />
      <GantryCrane position={[80.5, 0, -2]} yaw={Math.PI / 2} />
      <BlinkDot position={[78, 1.2, 8]} color="#ff3b30" size={0.16} speed={2.2} />
    </group>
  )
}

/* ---------------- 安全围栏 ---------------- */

export function FenceLine({
  from,
  to,
  height = 1.8,
}: {
  from: [number, number]
  to: [number, number]
  height?: number
}) {
  const { posts, len, mid, yaw } = useMemo(() => {
    const dx = to[0] - from[0]
    const dz = to[1] - from[1]
    const length = Math.hypot(dx, dz)
    const count = Math.max(2, Math.floor(length / 2.6) + 1)
    const p = Array.from({ length: count }, (_, i) => {
      const t = i / (count - 1)
      return [from[0] + dx * t, from[1] + dz * t] as [number, number]
    })
    return {
      posts: p,
      len: length,
      mid: [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2] as [number, number],
      yaw: Math.atan2(dz, dx),
    }
  }, [from, to])

  return (
    <group name="ueg-fence">
      <Instances limit={posts.length} frustumCulled={false}>
        <boxGeometry args={[0.1, 1, 0.1]} />
        <meshStandardMaterial color="#3d474b" metalness={0.62} roughness={0.54} />
        {posts.map((p, i) => (
          <Instance key={i} position={[p[0], height / 2, p[1]]} scale={[1, height, 1]} />
        ))}
      </Instances>
      <mesh position={[mid[0], height * 0.65, mid[1]]} rotation={[0, -yaw, 0]} castShadow>
        <boxGeometry args={[len, 0.06, 0.06]} />
        <primitive object={MAT.steel} attach="material" />
      </mesh>
      <mesh position={[mid[0], height * 0.32, mid[1]]} rotation={[0, -yaw, 0]}>
        <boxGeometry args={[len, 0.04, 0.04]} />
        <primitive object={MAT.steelDark} attach="material" />
      </mesh>
    </group>
  )
}

/* ---------------- 碰撞注册 / 探针 ---------------- */
