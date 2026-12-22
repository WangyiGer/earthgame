/* eslint-disable react-refresh/only-export-components -- 3D 零件/工具模块：组件与常量函数同文件导出，非 HMR 边界 */
import * as THREE from 'three'
import type { ReactNode } from 'react'
import type { NormBox } from './HiresModel'
import { AntennaMast, Catwalk, RadiatorBank, BlinkDot } from './models/Greebles'

/** 视觉 DNA（与 Models.tsx 一致） */
const WARN = '#ff6a1a'
const STEEL = '#39454f'
const CYAN = '#35e0ff'

/** 展开式太阳能板：深色电池面 + 发光边框 + 撑杆 */
function SolarPanel({
  position,
  rotation,
  w = 1.7,
  h = 1.2,
}: {
  position: [number, number, number]
  rotation?: [number, number, number]
  w?: number
  h?: number
}) {
  return (
    <group position={position} rotation={rotation}>
      {/* 电池面 */}
      <mesh raycast={() => null}>
        <boxGeometry args={[w, h, 0.05]} />
        <meshStandardMaterial
          color="#16283f"
          emissive={new THREE.Color('#0a3550')}
          emissiveIntensity={0.5}
          metalness={0.5}
          roughness={0.45}
        />
      </mesh>
      {/* 内框（浅一圈） */}
      <mesh position={[0, 0, 0.03]} raycast={() => null}>
        <planeGeometry args={[w * 0.9, h * 0.86]} />
        <meshStandardMaterial color="#0e1f36" metalness={0.4} roughness={0.6} />
      </mesh>
      {/* 上下边条 */}
      <mesh position={[0, h / 2, 0.03]} raycast={() => null}>
        <boxGeometry args={[w, 0.05, 0.06]} />
        <meshStandardMaterial color="#2a3a4a" metalness={0.7} roughness={0.4} />
      </mesh>
      <mesh position={[0, -h / 2, 0.03]} raycast={() => null}>
        <boxGeometry args={[w, 0.05, 0.06]} />
        <meshStandardMaterial color="#2a3a4a" metalness={0.7} roughness={0.4} />
      </mesh>
    </group>
  )
}

/** 设备箱（白装甲外壳 + 深色加固条） */
function EquipmentBox({
  position,
  size = [0.8, 0.7, 0.8],
}: {
  position: [number, number, number]
  size?: [number, number, number]
}) {
  return (
    <group position={position}>
      <mesh raycast={() => null}>
        <boxGeometry args={size} />
        <meshStandardMaterial color="#aeb6c0" metalness={0.55} roughness={0.55} />
      </mesh>
      {/* 加固条 */}
      <mesh position={[0, size[1] / 2 - 0.08, 0]} raycast={() => null}>
        <boxGeometry args={[size[0] * 1.02, 0.08, size[2] * 1.02]} />
        <meshStandardMaterial color={STEEL} metalness={0.75} roughness={0.6} />
      </mesh>
      {/* 小指示灯 */}
      <BlinkDot position={[size[0] * 0.3, size[1] / 2 + 0.02, size[2] * 0.4]} color={CYAN} size={0.04} speed={3} />
    </group>
  )
}

/**
 * 月面基站增强：NASA 原始 Base Station 是一个简单圆筒，
 * 这里补上警示环、检修平台、天线桅杆、双侧太阳能板、散热器与警示灯，
 * 让它达到完整的「月面通信/能源基站」电影级密度。
 */
export function BaseStationExtras({ w, h, d }: NormBox): ReactNode {
  const r = Math.max(w, d) / 2
  return (
    <group>
      {/* 底部橙色警示环 */}
      <mesh position={[0, 0.3, 0]} rotation={[Math.PI / 2, 0, 0]} raycast={() => null}>
        <torusGeometry args={[r + 0.01, 0.08, 8, 40]} />
        <meshStandardMaterial
          color={WARN}
          emissive={new THREE.Color('#ff5a10')}
          emissiveIntensity={0.7}
          roughness={0.5}
          metalness={0.35}
        />
      </mesh>
      {/* 中上部橙色细环 */}
      <mesh position={[0, h * 0.82, 0]} rotation={[Math.PI / 2, 0, 0]} raycast={() => null}>
        <torusGeometry args={[r + 0.01, 0.05, 8, 40]} />
        <meshStandardMaterial
          color={WARN}
          emissive={new THREE.Color('#ff5a10')}
          emissiveIntensity={0.6}
          roughness={0.5}
        />
      </mesh>
      {/* 检修环平台（带栏杆） */}
      <Catwalk radius={r + 0.14} y={h * 0.6} postCount={16} />
      {/* 顶部天线桅杆（3 个碟形天线） */}
      <AntennaMast position={[0, h, 0]} height={1.7} dishes={3} />
      {/* 两侧太阳能板（法线沿 x） */}
      <SolarPanel position={[r + 0.95, h * 0.52, 0]} rotation={[0, Math.PI / 2, 0]} />
      <SolarPanel position={[-r - 0.95, h * 0.52, 0]} rotation={[0, Math.PI / 2, 0]} />
      {/* 侧面散热器（+z 方向） */}
      <RadiatorBank position={[0, h * 0.32, r + 0.25]} count={6} w={0.5} h={0.7} glow={CYAN} />
      {/* 侧面管道/设备（-z 方向） */}
      <EquipmentBox position={[r * 0.5, 0.4, r + 0.35]} size={[0.7, 0.8, 0.6]} />
      <EquipmentBox position={[-r * 0.5, 0.4, r + 0.35]} size={[0.7, 0.8, 0.6]} />
      {/* 顶部四角红色警示灯 */}
      <BlinkDot position={[r * 0.62, h * 0.96, r * 0.62]} color="#ff3b30" size={0.06} speed={2.4} />
      <BlinkDot position={[-r * 0.62, h * 0.96, r * 0.62]} color="#ff3b30" size={0.06} speed={2.4} />
      <BlinkDot position={[r * 0.62, h * 0.96, -r * 0.62]} color="#ff3b30" size={0.06} speed={2.4} />
      <BlinkDot position={[-r * 0.62, h * 0.96, -r * 0.62]} color="#ff3b30" size={0.06} speed={2.4} />
    </group>
  )
}

/**
 * 球形雷达罩增强：NASA 原始 Radome 是低多边形球 + 圆柱底座，
 * 补上外围围栏、设备箱、避雷针天线与警示灯，让它成为完整的地面站。
 */
export function RadomeExtras({ w, h, d }: NormBox): ReactNode {
  const r = Math.max(w, d) / 2
  // 球罩大致占模型上部，底座在下部
  const baseTop = h * 0.32
  return (
    <group>
      {/* 外围围栏环（半径更大，圈出整个地面站） */}
      <Catwalk radius={r + 0.75} y={0.12} postCount={22} railHeight={0.18} />
      {/* 球顶避雷针/天线 */}
      <AntennaMast position={[0, h, 0]} height={1.2} dishes={1} color="#9aa6b4" />
      {/* 底座橙色警示环 */}
      <mesh position={[0, baseTop, 0]} rotation={[Math.PI / 2, 0, 0]} raycast={() => null}>
        <torusGeometry args={[r * 0.55, 0.07, 8, 36]} />
        <meshStandardMaterial
          color={WARN}
          emissive={new THREE.Color('#ff5a10')}
          emissiveIntensity={0.6}
          roughness={0.5}
        />
      </mesh>
      {/* 围栏内设备箱（四角） */}
      <EquipmentBox position={[r + 0.35, 0.4, r * 0.5]} size={[0.7, 0.8, 0.7]} />
      <EquipmentBox position={[-r - 0.35, 0.4, r * 0.5]} size={[0.7, 0.8, 0.7]} />
      <EquipmentBox position={[r + 0.35, 0.4, -r * 0.5]} size={[0.7, 0.8, 0.7]} />
      <EquipmentBox position={[-r - 0.35, 0.4, -r * 0.5]} size={[0.7, 0.8, 0.7]} />
      {/* 围栏警示灯（四边） */}
      <BlinkDot position={[r + 0.75, 0.4, 0]} color="#ff3b30" size={0.06} speed={2.2} />
      <BlinkDot position={[-r - 0.75, 0.4, 0]} color="#ff3b30" size={0.06} speed={2.2} />
      <BlinkDot position={[0, 0.4, r + 0.75]} color="#ff3b30" size={0.06} speed={2.2} />
      <BlinkDot position={[0, 0.4, -r - 0.75]} color="#ff3b30" size={0.06} speed={2.2} />
    </group>
  )
}

/** 按 hires id 取增强组件（无增强返回 undefined） */
export function hiresExtrasFor(id: string): ((box: NormBox) => ReactNode) | undefined {
  if (id === 'base-station') return BaseStationExtras
  if (id === 'radome') return RadomeExtras
  if (id === 'canadarm') return CanadarmExtras
  if (id === 'dish70m') return Dish70mExtras
  return undefined
}

/**
 * 加拿大机械臂增强：NASA 原始 Canadarm 是一根白棍——补上
 * 多段式关节电机组（肘/腕双枢轴鼓）+ 折叠液压杆 + 黑色包裹管线束
 * + 黄色"禁止攀爬"警示贴块。
 */
export function CanadarmExtras({ w, h, d }: NormBox): ReactNode {
  const long = Math.max(w, h, d)
  const r = long * 0.05
  const joints: [number, number, number][] =
    h >= Math.max(w, d)
      ? [[0, h * 0.3, 0], [0, h * 0.7, 0]]
      : [[w * 0.3, h * 0.5, 0], [w * 0.7, h * 0.5, 0]]
  return (
    <group>
      {joints.map((p, i) => (
        <group key={i} position={p}>
          {/* 关节电机鼓（双盘） */}
          <mesh rotation={[0, 0, h >= Math.max(w, d) ? Math.PI / 2 : 0]} raycast={() => null}>
            <cylinderGeometry args={[r * 1.5, r * 1.5, r * 1.1, 16]} />
            <meshStandardMaterial color={STEEL} metalness={0.8} roughness={0.4} />
          </mesh>
          <mesh position={[0, r * 0.62, 0]} rotation={[0, 0, h >= Math.max(w, d) ? Math.PI / 2 : 0]} raycast={() => null}>
            <cylinderGeometry args={[r * 1.65, r * 1.65, r * 0.2, 16]} />
            <meshStandardMaterial color="#2a333c" metalness={0.85} roughness={0.35} />
          </mesh>
          {/* 液压杆（斜向折叠） */}
          <mesh position={[0, 0, r * 1.6]} rotation={[0.5, 0, 0]} raycast={() => null}>
            <cylinderGeometry args={[r * 0.28, r * 0.34, r * 3.2, 8]} />
            <meshStandardMaterial color="#4a5560" metalness={0.85} roughness={0.3} />
          </mesh>
          {/* 黑色管线束（贴臂侧） */}
          <mesh position={[r * 1.05, 0, 0]} rotation={[0, 0, h >= Math.max(w, d) ? Math.PI / 2 : 0]} raycast={() => null}>
            <cylinderGeometry args={[r * 0.3, r * 0.3, r * 4.5, 6]} />
            <meshStandardMaterial color="#14181d" roughness={0.85} metalness={0.2} />
          </mesh>
        </group>
      ))}
      {/* 黄色禁止攀爬贴块（臂身两处） */}
      {[0.45, 0.85].map((t, i) => {
        const p = h >= Math.max(w, d) ? [0, h * t, r * 1.02] : [w * t, h * 0.5 + r * 1.02, 0]
        return (
          <mesh key={`warn-${i}`} position={p as [number, number, number]} raycast={() => null}>
            <planeGeometry args={[long * 0.09, long * 0.05]} />
            <meshStandardMaterial color="#e0a020" roughness={0.6} side={THREE.DoubleSide} />
          </mesh>
        )
      })}
    </group>
  )
}

/**
 * 70m 深空天线增强：支架单薄——补上
 * 锅面背面网状桁架环 + 转轴中心液压电机组（双鼓）+ 基座电缆束 + 检修楼梯。
 */
export function Dish70mExtras({ w, h, d }: NormBox): ReactNode {
  const r = Math.max(w, d) / 2
  const hubY = h * 0.42
  return (
    <group>
      {/* 锅面背面网状桁架：双同心环 + 12 根径向辐条 */}
      {[0.52, 0.78].map((t, ri) => (
        <mesh key={ri} position={[0, h * (0.55 + ri * 0.06), 0]} rotation={[Math.PI / 2, 0, 0]} raycast={() => null}>
          <torusGeometry args={[r * t, 0.018, 6, 36]} />
          <meshStandardMaterial color={STEEL} metalness={0.75} roughness={0.5} />
        </mesh>
      ))}
      {Array.from({ length: 12 }).map((_, i) => {
        const a = (i / 12) * Math.PI * 2
        return (
          <mesh
            key={`spoke-${i}`}
            position={[Math.cos(a) * r * 0.66, h * 0.6, Math.sin(a) * r * 0.66]}
            rotation={[Math.PI / 2 - 0.35, 0, -a]}
            raycast={() => null}
          >
            <boxGeometry args={[0.022, r * 0.62, 0.022]} />
            <meshStandardMaterial color={STEEL} metalness={0.75} roughness={0.5} />
          </mesh>
        )
      })}
      {/* 转轴中心液压电机组（仰角驱动双鼓 + 底座） */}
      <group position={[0, hubY, -r * 0.32]}>
        <mesh rotation={[0.9, 0, 0]} raycast={() => null}>
          <cylinderGeometry args={[r * 0.1, r * 0.12, r * 0.34, 12]} />
          <meshStandardMaterial color="#2a333c" metalness={0.85} roughness={0.35} />
        </mesh>
        <mesh position={[0, -r * 0.1, 0]} raycast={() => null}>
          <boxGeometry args={[r * 0.26, r * 0.16, r * 0.3]} />
          <meshStandardMaterial color={STEEL} metalness={0.8} roughness={0.4} />
        </mesh>
      </group>
      {/* 基座电缆束（两根粗缆沿底座下行） */}
      {[0.5, -0.5].map((s, i) => (
        <mesh key={i} position={[s * r * 0.3, h * 0.14, r * 0.34]} rotation={[0.25, 0, 0]} raycast={() => null}>
          <cylinderGeometry args={[0.02, 0.024, h * 0.3, 6]} />
          <meshStandardMaterial color="#14181d" roughness={0.9} />
        </mesh>
      ))}
      {/* 检修楼梯（绕基座半圈，简化为三段斜梯） */}
      {[0.35, 0.62, 0.89].map((t, i) => (
        <mesh
          key={`stair-${i}`}
          position={[r * 0.72, h * 0.3 * t, r * 0.3 - i * r * 0.28]}
          rotation={[0, -0.6, 0.5]}
          raycast={() => null}
        >
          <boxGeometry args={[0.05, 0.02, r * 0.42]} />
          <meshStandardMaterial color="#4a5560" metalness={0.7} roughness={0.5} />
        </mesh>
      ))}
    </group>
  )
}
