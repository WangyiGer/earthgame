/* eslint-disable react-refresh/only-export-components -- 3D 零件/工具模块：组件与常量函数同文件导出，非 HMR 边界 */
/**
 * 港区人工岛 · 预制建筑原语：Tower / Dome / Hangar / Tank / Shed / Pad / Airlock / BuildingPrimitive / BuildingNode
 * 自 EarthPortIsland.tsx 拆出（2026-12-18），对外经 EarthPortIsland.tsx 统一再导出。
 */

import { Suspense, type ReactNode } from 'react'
import * as THREE from 'three'
import { type PortBuilding } from './earthPortLayout'
import PortArk from './PortArk'
import { ENABLE_PORT_1TO1_BUILDINGS, PORT_BUILDING_MODELS } from './portBuildingModels'
import { ALLOY, ALLOY_DARK, CYAN, GOLD, GlowStrip, STEEL, useAlloy } from './portIslandKit'

/** 高耸指挥塔 */
function Tower({ b }: { b: PortBuilding }) {
  const [w, h, d] = b.size
  const mat = useAlloy(ALLOY)
  const dark = useAlloy(STEEL, 0.75, 0.45)
  return (
    <group position={[b.x, 0, b.z]} rotation={[0, b.yaw, 0]}>
      <mesh material={mat} position={[0, h / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[w, h, d]} />
      </mesh>
      {/* 顶部玻璃控制舱 */}
      <mesh material={dark} position={[0, h + 0.8, 0]}>
        <boxGeometry args={[w * 1.3, 1.6, d * 1.3]} />
      </mesh>
      <GlowStrip position={[0, h + 0.8, d * 0.66]} size={[w * 1.1, 0.7, 0.06]} />
      {/* 天线桅杆 */}
      <mesh position={[0, h + 3.2, 0]} raycast={() => null}>
        <cylinderGeometry args={[0.08, 0.12, 4, 6]} />
        <meshStandardMaterial color={ALLOY_DARK} metalness={0.8} roughness={0.4} />
      </mesh>
      {/* 竖向窗带 */}
      <GlowStrip position={[0, h * 0.55, d / 2 + 0.02]} size={[w * 0.4, h * 0.7, 0.05]} opacity={0.55} />
    </group>
  )
}

/** 半球穹顶建筑 */
function Dome({ b }: { b: PortBuilding }) {
  const [w, h] = b.size
  const r = w / 2
  const mat = useAlloy(ALLOY, 0.68, 0.52)
  const base = useAlloy(STEEL, 0.75, 0.45)
  return (
    <group position={[b.x, 0, b.z]} rotation={[0, b.yaw, 0]}>
      {/* 圆柱底座 */}
      <mesh material={base} position={[0, h * 0.32, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[r, r, h * 0.64, 20]} />
      </mesh>
      {/* 半球穹顶 */}
      <mesh material={mat} position={[0, h * 0.32, 0]} castShadow>
        <sphereGeometry args={[r, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
      </mesh>
      {/* 顶部环带灯 */}
      <mesh position={[0, h * 0.32 + r * 0.55, 0]} rotation={[Math.PI / 2, 0, 0]} raycast={() => null}>
        <torusGeometry args={[r * 0.7, 0.08, 6, 24]} />
        <meshBasicMaterial color={CYAN} transparent opacity={0.7} blending={THREE.AdditiveBlending} />
      </mesh>
      {/* 入口门灯 */}
      <GlowStrip position={[0, 1.2, r]} size={[w * 0.28, 2.2, 0.06]} color={GOLD} opacity={0.7} />
    </group>
  )
}

/** 大机库 */
function Hangar({ b }: { b: PortBuilding }) {
  const [w, h, d] = b.size
  const mat = useAlloy(ALLOY_DARK, 0.74, 0.5)
  return (
    <group position={[b.x, 0, b.z]} rotation={[0, b.yaw, 0]}>
      <mesh material={mat} position={[0, h / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[w, h, d]} />
      </mesh>
      {/* 拱形屋顶（半圆柱） */}
      <mesh position={[0, h, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[d / 2, d / 2, w, 16, 1, true, 0, Math.PI]} />
        <meshStandardMaterial color={ALLOY} metalness={0.7} roughness={0.5} side={THREE.DoubleSide} />
      </mesh>
      {/* 正面大门（分扇 + 中缝灯） */}
      <GlowStrip position={[0, h * 0.4, d / 2 + 0.03]} size={[w * 0.85, h * 0.75, 0.05]} opacity={0.18} />
      <GlowStrip position={[0, h * 0.4, d / 2 + 0.05]} size={[0.12, h * 0.7, 0.06]} />
      <GlowStrip position={[-w * 0.3, h - 0.4, d / 2 + 0.05]} size={[w * 0.25, 0.18, 0.06]} color={GOLD} />
    </group>
  )
}

/** 立式储罐 */
function Tank({ b }: { b: PortBuilding }) {
  const [w, h] = b.size
  const r = w / 2
  const mat = useAlloy(ALLOY, 0.72, 0.42)
  return (
    <group position={[b.x, 0, b.z]} rotation={[0, b.yaw, 0]}>
      <mesh material={mat} position={[0, h / 2, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[r, r, h, 16]} />
      </mesh>
      {/* 球顶 */}
      <mesh material={mat} position={[0, h, 0]}>
        <sphereGeometry args={[r, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2]} />
      </mesh>
      {/* 警示箍 */}
      <mesh position={[0, h * 0.6, 0]} rotation={[Math.PI / 2, 0, 0]} raycast={() => null}>
        <torusGeometry args={[r * 1.01, 0.06, 6, 20]} />
        <meshStandardMaterial color="#8a6a32" metalness={0.5} roughness={0.6} />
      </mesh>
    </group>
  )
}

/** 仓储棚屋 */
function Shed({ b }: { b: PortBuilding }) {
  const [w, h, d] = b.size
  const mat = useAlloy(ALLOY, 0.7, 0.5)
  return (
    <group position={[b.x, 0, b.z]} rotation={[0, b.yaw, 0]}>
      <mesh material={mat} position={[0, h / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[w, h, d]} />
      </mesh>
      {/* 双坡屋顶 */}
      <mesh position={[0, h + 0.6, 0]} rotation={[0, 0, 0]} castShadow>
        <boxGeometry args={[w * 1.08, 1.2, d * 1.08]} />
        <meshStandardMaterial color={ALLOY_DARK} metalness={0.72} roughness={0.48} />
      </mesh>
      <GlowStrip position={[0, h * 0.5, d / 2 + 0.03]} size={[w * 0.7, 0.5, 0.05]} opacity={0.5} />
      {/* 侧墙高窗灯带（生活区夜灯氛围） */}
      <GlowStrip position={[w / 2 + 0.03, h * 0.62, 0]} size={[0.05, 0.4, d * 0.62]} color={GOLD} opacity={0.42} />
      <GlowStrip position={[-w / 2 - 0.03, h * 0.62, 0]} size={[0.05, 0.4, d * 0.62]} color={GOLD} opacity={0.42} />
    </group>
  )
}

/** 停机坪（低矮圆盘 + 发光环） */
function Pad({ b }: { b: PortBuilding }) {
  const [w] = b.size
  const r = w / 2
  const mat = useAlloy('#2c3842', 0.5, 0.7)
  return (
    <group name={`port-${b.id}`} position={[b.x, 0, b.z]} rotation={[0, b.yaw, 0]}>
      <mesh material={mat} position={[0, 0.08, 0]} receiveShadow>
        <cylinderGeometry args={[r, r, 0.16, 28]} />
      </mesh>
      <mesh position={[0, 0.18, 0]} rotation={[Math.PI / 2, 0, 0]} raycast={() => null}>
        <torusGeometry args={[r * 0.85, 0.12, 6, 28]} />
        <meshBasicMaterial color={CYAN} transparent opacity={0.65} blending={THREE.AdditiveBlending} />
      </mesh>
      <GlowStrip position={[0, 0.2, 0]} size={[r * 1.4, 0.05, 0.18]} opacity={0.5} />
    </group>
  )
}

/** 太空电梯气闸：门楼式（两侧塔柱 + 横梁，中央留通道，不封死路径） */
function Airlock({ b }: { b: PortBuilding }) {
  const [w, h, d] = b.size
  const mat = useAlloy(ALLOY_DARK, 0.76, 0.44)
  const postW = w * 0.22
  return (
    <group name="port-airlock" position={[b.x, 0, b.z]} rotation={[0, b.yaw, 0]}>
      {[-1, 1].map((sx) => (
        <mesh key={sx} material={mat} position={[sx * (w / 2 - postW / 2), h / 2, 0]} castShadow receiveShadow>
          <boxGeometry args={[postW, h, d]} />
        </mesh>
      ))}
      {/* 顶部横梁 */}
      <mesh material={mat} position={[0, h - 0.6, 0]} castShadow>
        <boxGeometry args={[w, 1.2, d]} />
      </mesh>
      {/* 门柱内侧灯 + 横梁标识灯 */}
      {[-1, 1].map((sx) => (
        <GlowStrip key={sx} position={[sx * (w / 2 - postW), h * 0.5, d / 2 + 0.03]} size={[0.08, h * 0.6, 0.06]} />
      ))}
      <GlowStrip position={[0, h - 0.6, d / 2 + 0.04]} size={[w * 0.5, 0.3, 0.06]} color={GOLD} />
    </group>
  )
}

/** 程序化原语（GLB 缺位时的回退渲染；ENABLE_PORT_1TO1_BUILDINGS=false 时全量回退） */
function BuildingPrimitive({ b }: { b: PortBuilding }): ReactNode {
  switch (b.kind) {
    case 'tower':
      return <Tower b={b} />
    case 'dome':
      return <Dome b={b} />
    case 'hangar':
      return <Hangar b={b} />
    case 'tank':
      return <Tank b={b} />
    case 'shed':
      return <Shed b={b} />
    case 'pad':
      return <Pad b={b} />
    case 'airlock':
      return <Airlock b={b} />
    default:
      return null
  }
}

export /**
 * 建筑节点：有 GLB 的走 1:1 模型，其余保持原语。
 * 加载期间用同款原语兜底（Suspense fallback），避免出现空地；加载完成后原语卸载。
 */
function BuildingNode({ b }: { b: PortBuilding }): ReactNode {
  const model = ENABLE_PORT_1TO1_BUILDINGS ? PORT_BUILDING_MODELS[b.id] : undefined
  if (model) {
    return (
      <Suspense fallback={<BuildingPrimitive b={b} />}>
        <PortArk b={b} model={model} />
      </Suspense>
    )
  }
  return <BuildingPrimitive b={b} />
}

/* ---------------- 碰撞注册 / 探针 ---------------- */
