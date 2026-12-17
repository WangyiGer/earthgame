/* eslint-disable react-refresh/only-export-components -- 3D 零件/工具模块：组件与常量函数同文件导出，非 HMR 边界 */
/**
 * 港区发射工位 · 场坪配套：FLOODLIGHTS / Floodlights / LightningMasts / FuelFarm / WaterTower / ControlBunker / CrawlerTransporter / CONTAINERS / Containers / Apron
 * 自 PortLaunchSite.tsx 拆出（2026-12-18），对外经 PortLaunchSite.tsx 统一再导出。
 */

import { useMemo } from 'react'
import { Instance, Instances } from '@react-three/drei'
import { StaticMerge, box, cyl, cone, sphere, torus, type Part } from './port/StaticMerge'
import type { Mats, V3 } from './portLaunchKit'
import { Glow, LightShaft } from './portLaunchKit'

const FLOODLIGHTS: { p: V3; h: number }[] = [
  { p: [-16, 0, -13], h: 17 },
  { p: [16, 0, -13], h: 17 },
  { p: [-16, 0, 13], h: 17 },
  { p: [16, 0, 13], h: 17 },
]

export function Floodlights({ mats }: { mats: Mats }) {
  /** §260 合批：6 座灯塔的杆/横臂/灯箱 30 件 → 钢 1 + 浅钢 1 */
  const parts = useMemo<Part[]>(() => {
    const out: Part[] = []
    for (const { p, h } of FLOODLIGHTS) {
      out.push(cyl([p[0], h / 2, p[2]], 0.16, 0.26, h, 8, mats.steel, 'cast'))
      out.push(box([p[0], h, p[2]], [0.16, 3.0, 0.16], mats.steelLight, 'none', [0, 0, Math.PI / 2]))
      for (const dx of [-0.85, 0.85]) {
        out.push(box([p[0] + dx, h - 0.18, p[2]], [0.6, 0.34, 0.34], mats.steelLight, 'none'))
      }
    }
    return out
  }, [mats])
  return (
    <group name="launch-floodlights">
      <StaticMerge parts={parts} />
      {FLOODLIGHTS.map(({ p, h }, i) => (
        <group key={i} position={p}>
          {[-0.85, 0.85].map((dx) => (
            <Glow key={dx} position={[dx, h - 0.38, 0]} scale={[0.24, 0.16, 0.24]} color="#fff2c0" />
          ))}
          <Glow position={[0, h + 0.1, 0]} scale={[0.9, 0.16, 0.9]} color="#ffd38a" opacity={0.16} />
        </group>
      ))}
      <LightShaft x={-16} />
      <LightShaft x={16} />
      <pointLight position={[16, 15, 0]} intensity={85} distance={48} decay={2} color="#ffd7a0" />
      <pointLight position={[-16, 15, 0]} intensity={85} distance={48} decay={2} color="#ffd7a0" />
    </group>
  )
}

export function LightningMasts({ mats }: { mats: Mats }) {
  /** §260 合批：4 根避雷针 8 件 → 钢 1 + 浅钢 1 */
  const parts = useMemo<Part[]>(() => {
    const out: Part[] = []
    for (const [x, z] of [[-12, -12], [12, -12], [-12, 12], [12, 12]] as const) {
      out.push(cyl([x, 16, z], 0.12, 0.2, 32, 7, mats.steel, 'cast'))
      out.push(cone([x, 32, z], 0.12, 0.8, 7, mats.steelLight))
    }
    return out
  }, [mats])
  return (
    <group name="launch-lightning-masts">
      <StaticMerge parts={parts} />
      {[[-12, -12], [12, -12], [-12, 12], [12, 12]].map(([x, z]) => (
        <Glow key={`${x}-${z}`} position={[x, 32.4, z]} scale={[0.17, 0.17, 0.17]} color="#ff4d36" />
      ))}
    </group>
  )
}

/* ---------------- 燃料 / 水塔 / 掩体 / 车辆 ---------------- */

export function FuelFarm({ mats }: { mats: Mats }) {
  /** §260 合批：14 件 → 混凝土 1 + 白体 1 + 浅钢 1 + 橙 1 */
  const parts = useMemo<Part[]>(() => {
    const out: Part[] = [box([0, 0.12, 0], [13, 0.24, 9], mats.concrete, 'recv')]
    for (const z of [-3.2, 0, 3.2]) {
      out.push(cyl([0, 1.6, z], 0.95, 0.95, 6.4, 12, mats.white, 'cast', [0, 0, Math.PI / 2]))
      out.push(cyl([-1.8, 1.6, z], 0.97, 0.97, 0.18, 12, mats.orange, 'none', [0, 0, Math.PI / 2]))
      out.push(box([0, 0.5, z], [4.6, 0.8, 1.2], mats.steelLight))
      out.push(box([1.9, 3.2, z], [0.5, 1.3, 0.5], mats.orange, 'none', [0, 0, Math.PI / 2]))
    }
    out.push(cyl([-8.2, 0.65, 0], 0.3, 0.3, 8.5, 10, mats.orange, 'none', [0, 0, Math.PI / 2]))
    out.push(cyl([-12.0, 0.65, 0], 0.38, 0.38, 3.0, 8, mats.steelLight, 'none', [0, 0, Math.PI / 2]))
    return out
  }, [mats])
  return (
    <group name="launch-fuel-farm" position={[20, 0, -10]}>
      <StaticMerge parts={parts} />
    </group>
  )
}

export function WaterTower({ mats }: { mats: Mats }) {
  /** §260 合批：8 件 → 钢 1 + 浅钢 1 + 白球 1 + 橙环 1 */
  const parts = useMemo<Part[]>(() => {
    const out: Part[] = []
    for (const [x, z] of [[-2.2, -2.2], [2.2, -2.2], [-2.2, 2.2], [2.2, 2.2]] as const) {
      out.push(cyl([x, 4, z], 0.16, 0.24, 8, 8, mats.steel, 'cast'))
    }
    out.push(box([0, 8.2, 0], [5.6, 0.35, 5.6], mats.steelLight))
    out.push(sphere([0, 11.2, 0], 3.2, mats.white, 'cast', 18, 12))
    out.push(torus([0, 11.2, 0], 3.2, 0.14, mats.orange, 'none', 6, 24, [Math.PI / 2, 0, 0]))
    out.push(cyl([0, 14.4, 0], 0.9, 1.1, 0.7, 10, mats.steelLight))
    return out
  }, [mats])
  return (
    <group name="launch-water-tower" position={[-18, 0, 12]}>
      <StaticMerge parts={parts} />
      <Glow position={[0, 14.9, 0]} scale={[0.22, 0.22, 0.22]} color="#ff4f39" />
    </group>
  )
}

export function ControlBunker({ mats }: { mats: Mats }) {
  /** §260 合批：6 件 → 混凝土 1 + 钢 1 + 玻璃 1 + 浅钢 1 + 橙 1 */
  const parts = useMemo<Part[]>(
    () => [
      box([0, 1.8, 0], [9, 3.6, 6.4], mats.concrete, 'both'),
      box([0, 4.4, 0], [9.8, 0.7, 7.0], mats.steel, 'cast', [0, 0, -0.18]),
      box([0, 2.1, 3.23], [5.2, 0.7, 0.06], mats.glass),
      cyl([0, 5.4, 0], 0.35, 0.5, 1.6, 8, mats.steelLight, 'cast'),
      box([2.8, 4.0, 2.3], [0.7, 0.45, 0.06], mats.orange),
    ],
    [mats],
  )
  return (
    <group name="launch-control-bunker" position={[-18, 0, -8]}>
      <StaticMerge parts={parts} />
      <Glow position={[0, 6.3, 0]} scale={[0.2, 0.2, 0.2]} color="#5dd9ff" />
    </group>
  )
}

export function CrawlerTransporter({ mats }: { mats: Mats }) {
  /** §260 合批：14 件 → 钢 2（both / none）+ 浅钢 2 + 橙 1 */
  const parts = useMemo<Part[]>(() => {
    const out: Part[] = [
      box([0, 1.5, 0], [8.4, 1.4, 4.6], mats.steel, 'both'),
      box([0, 2.6, 0], [6.6, 1.2, 3.4], mats.orange, 'cast'),
      box([0, 3.4, 0], [4.8, 0.35, 2.6], mats.steelLight),
    ]
    for (const z of [-2.5, 2.5]) {
      out.push(box([0, 0.55, z], [7.6, 1.0, 1.05], mats.steelLight, 'cast'))
      for (const x of [-3.1, -1.55, 0, 1.55, 3.1]) {
        out.push(cyl([x, 0.45, z], 0.55, 0.55, 1.1, 10, mats.steel, 'none', [Math.PI / 2, 0, 0]))
      }
    }
    return out
  }, [mats])
  return (
    <group name="launch-crawler" position={[-12, 0, 15]} rotation={[0, 0.25, 0]}>
      <StaticMerge parts={parts} />
      <Glow position={[2.7, 3.2, 0]} scale={[0.2, 0.2, 0.2]} color="#ffcf78" />
    </group>
  )
}

const CONTAINERS: { p: V3; c: string; s: V3 }[] = [
  { p: [13, 1.4, 11], c: '#9a563c', s: [5.6, 2.6, 2.4] },
  { p: [13, 4.2, 11], c: '#3f6573', s: [5.6, 2.6, 2.4] },
  { p: [13, 1.4, 14], c: '#6e7447', s: [5.6, 2.6, 2.4] },
  { p: [6.8, 1.4, 14], c: '#8b6a38', s: [2.4, 2.6, 2.4] },
]

export function Containers({ mats }: { mats: Mats }) {
  return (
    <group name="launch-containers">
      <Instances limit={CONTAINERS.length} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <primitive object={mats.steelLight} attach="material" />
        {CONTAINERS.map((c, i) => (
          <Instance key={i} position={[c.p[0], c.p[1], c.p[2]]} scale={c.s} color={c.c} />
        ))}
      </Instances>
    </group>
  )
}

/* ---------------- 场坪 / 服务道路 ---------------- */

export function Apron({ mats }: { mats: Mats }) {
  return (
    <group name="launch-apron">
      {/* 发射区大铺装 */}
      <mesh position={[0, 0.04, 0]} receiveShadow>
        <boxGeometry args={[46, 0.08, 40]} />
        <meshStandardMaterial color="#3a3e40" roughness={0.92} metalness={0.08} />
      </mesh>
      {/* 东侧服务道路 */}
      <mesh position={[25, 0.06, 0]} receiveShadow>
        <boxGeometry args={[18, 0.12, 8]} />
        <meshStandardMaterial color="#24282b" roughness={0.95} metalness={0.05} />
      </mesh>
      {/* 道路边线：短段发光条 */}
      <Instances limit={12} frustumCulled={false}>
        <boxGeometry args={[1, 0.04, 0.12]} />
        <primitive object={mats.glowOrange} attach="material" />
        {[-2.5, 0, 2.5].map((z, zi) =>
          [17.0, 22.0, 27.0, 32.0].map((x, xi) => (
            <Instance key={`${zi}-${xi}`} position={[x, 0.14, z]} scale={[1.8, 1, 2.2]} />
          )),
        )}
      </Instances>
      {/* 场坪警示黄线 */}
      <mesh position={[0, 0.1, 19.2]} rotation={[0, 0, 0]} material={mats.orange} raycast={() => null}>
        <boxGeometry args={[18, 0.03, 0.16]} />
      </mesh>
      <mesh position={[0, 0.1, -19.2]} rotation={[0, 0, 0]} material={mats.orange} raycast={() => null}>
        <boxGeometry args={[18, 0.03, 0.16]} />
      </mesh>
    </group>
  )
}

/* ---------------- 主组件 ---------------- */
