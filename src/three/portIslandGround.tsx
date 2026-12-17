/* eslint-disable react-refresh/only-export-components -- 3D 零件/工具模块：组件与常量函数同文件导出，非 HMR 边界 */
/**
 * 港区人工岛 · 地表陈设：LandingZone / FloodlightTower / BeaconLighthouse / CargoStack / CableTrayRun / WindTurbine / ServiceVehicle / AntennaPost / PortGroundLayer
 * 自 EarthPortIsland.tsx 拆出（2026-12-18），对外经 EarthPortIsland.tsx 统一再导出。
 */

import { useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { HazardBand, getHazardTex, getPadDecalTex } from './portIslandKit'

/**
 * 电梯落位坪（落地坪仪式感）：E-01 双圈标线 + 四角引导灯柱 + 黄黑警示框
 * + 主路停止线。玩家出生在坪中心（岛局部 [0,0,0]），面朝 -Z 气闸。
 */
function LandingZone() {
  const decal = useMemo(() => getPadDecalTex(), [])
  const posts: [number, number][] = [
    [5.9, 5.9],
    [-5.9, 5.9],
    [5.9, -5.9],
    [-5.9, -5.9],
  ]
  return (
    <group name="port-landing-zone">
      {/* E-01 双圈标线（15m 贴图平面，含四角角标） */}
      <mesh position={[0, 0.045, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
        <planeGeometry args={[15, 15]} />
        <meshBasicMaterial
          map={decal}
          transparent
          opacity={0.92}
          toneMapped={false}
          depthWrite={false}
          polygonOffset
          polygonOffsetFactor={-2}
        />
      </mesh>
      {/* 警示框（±12.6m，避开 ±7.6m 草坪带；北侧留主路豁口） */}
      <HazardBand position={[0, 0.03, 12.6]} size={[25.6, 0.012, 0.36]} rep={16} />
      <HazardBand position={[-12.6, 0.03, 0]} size={[25.2, 0.012, 0.36]} rotY={Math.PI / 2} rep={15} />
      <HazardBand position={[12.6, 0.03, 0]} size={[25.2, 0.012, 0.36]} rotY={Math.PI / 2} rep={15} />
      <HazardBand position={[-8.2, 0.03, -12.6]} size={[9.2, 0.012, 0.36]} rep={6} />
      <HazardBand position={[8.2, 0.03, -12.6]} size={[9.2, 0.012, 0.36]} rep={6} />
      {/* 主路进入落位坪的停止线（x ∈ [-3.8,3.8] 路口） */}
      <HazardBand position={[0, 0.03, -8.9]} size={[7.6, 0.012, 0.3]} rep={4} />
      {/* 四角引导灯柱：暖琥珀灯头 + 顶置光晕 */}
      {posts.map(([x, z], i) => (
        <group key={i} position={[x, 0, z]}>
          <mesh position={[0, 0.55, 0]} castShadow raycast={() => null}>
            <cylinderGeometry args={[0.06, 0.09, 1.1, 8]} />
            <meshStandardMaterial color="#39454f" metalness={0.7} roughness={0.45} />
          </mesh>
          <mesh position={[0, 1.16, 0]} raycast={() => null}>
            <cylinderGeometry args={[0.09, 0.09, 0.16, 10]} />
            <meshBasicMaterial color="#ffb040" toneMapped={false} />
          </mesh>
          <mesh position={[0, 1.27, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
            <circleGeometry args={[0.32, 12]} />
            <meshBasicMaterial color="#ffb040" transparent opacity={0.25} blending={THREE.AdditiveBlending} depthWrite={false} />
          </mesh>
        </group>
      ))}
    </group>
  )
}

/** 泛光灯塔：混凝土基座 + 双段锥杆 + 检修平台 + 三联灯头（自发光），可选 SpotLight 照落位坪 */
function FloodlightTower({
  x,
  z,
  rotY = 0,
  withLight = false,
  lightTarget,
}: {
  x: number
  z: number
  rotY?: number
  withLight?: boolean
  lightTarget?: THREE.Object3D
}) {
  return (
    <group position={[x, 0, z]} rotation={[0, rotY, 0]}>
      {/* 基座 + 警示护边 */}
      <mesh position={[0, 0.25, 0]} castShadow receiveShadow raycast={() => null}>
        <boxGeometry args={[2.2, 0.5, 2.2]} />
        <meshStandardMaterial color="#414c56" roughness={0.9} metalness={0.06} />
      </mesh>
      <mesh position={[0, 0.52, 0]} raycast={() => null}>
        <boxGeometry args={[1.3, 0.08, 1.3]} />
        <meshStandardMaterial map={getHazardTex()} roughness={0.8} metalness={0.1} />
      </mesh>
      {/* 双段锥杆 */}
      <mesh position={[0, 4.4, 0]} castShadow raycast={() => null}>
        <cylinderGeometry args={[0.13, 0.2, 8, 8]} />
        <meshStandardMaterial color="#39454f" metalness={0.7} roughness={0.45} />
      </mesh>
      <mesh position={[0, 10.6, 0]} castShadow raycast={() => null}>
        <cylinderGeometry args={[0.09, 0.13, 5.2, 8]} />
        <meshStandardMaterial color="#39454f" metalness={0.7} roughness={0.45} />
      </mesh>
      {/* 检修平台 */}
      <mesh position={[0, 13.4, 0]} raycast={() => null}>
        <cylinderGeometry args={[0.52, 0.52, 0.08, 10]} />
        <meshStandardMaterial color="#2c363f" metalness={0.7} roughness={0.5} />
      </mesh>
      {/* 灯头横臂 + 三灯面板（面板朝局部 -Z，rotY 转向落位坪） */}
      <mesh position={[0, 14.1, -0.35]} castShadow raycast={() => null}>
        <boxGeometry args={[1.9, 0.55, 0.5]} />
        <meshStandardMaterial color="#2c363f" metalness={0.72} roughness={0.48} />
      </mesh>
      {[-0.62, 0, 0.62].map((dx) => (
        <mesh key={dx} position={[dx, 14.1, -0.62]} raycast={() => null}>
          <planeGeometry args={[0.5, 0.36]} />
          <meshBasicMaterial color="#ffe9c0" toneMapped={false} />
        </mesh>
      ))}
      {/* 顶部航标 */}
      <mesh position={[0, 14.9, 0]} raycast={() => null}>
        <sphereGeometry args={[0.1, 8, 6]} />
        <meshBasicMaterial color="#ff3b30" toneMapped={false} />
      </mesh>
      {withLight && lightTarget && (
        <spotLight
          position={[0, 14.0, -0.6]}
          target={lightTarget}
          angle={0.62}
          penumbra={0.55}
          intensity={1200}
          distance={48}
          decay={2}
          color="#ffe2b0"
        />
      )}
    </group>
  )
}

/** 港口灯塔：红白条带塔身 + 灯室（地平剪影级装饰） */
function BeaconLighthouse({ x, z }: { x: number; z: number }) {
  const bands = [
    { y: 4.0, h: 6, r0: 1.5, r1: 1.2, col: '#c8ccd0' },
    { y: 9.5, h: 5, r0: 1.2, r1: 0.95, col: '#b23a2c' },
    { y: 13.3, h: 3.6, r0: 0.95, r1: 0.8, col: '#c8ccd0' },
  ]
  return (
    <group position={[x, 0, z]}>
      <mesh position={[0, 0.5, 0]} castShadow receiveShadow raycast={() => null}>
        <cylinderGeometry args={[2.2, 2.6, 1, 14]} />
        <meshStandardMaterial color="#3d474f" roughness={0.9} metalness={0.08} />
      </mesh>
      {bands.map((s, i) => (
        <mesh key={i} position={[0, s.y, 0]} castShadow raycast={() => null}>
          <cylinderGeometry args={[s.r1, s.r0, s.h, 14]} />
          <meshStandardMaterial color={s.col} roughness={0.82} metalness={0.05} />
        </mesh>
      ))}
      {/* 灯室 + 暖光灯芯 + 顶盖 */}
      <mesh position={[0, 15.5, 0]} raycast={() => null}>
        <cylinderGeometry args={[0.85, 0.85, 1.5, 12]} />
        <meshStandardMaterial color="#1c2830" metalness={0.6} roughness={0.35} />
      </mesh>
      <mesh position={[0, 15.5, 0]} raycast={() => null}>
        <cylinderGeometry args={[0.62, 0.62, 1.56, 10]} />
        <meshBasicMaterial color="#ffd9a0" toneMapped={false} />
      </mesh>
      <mesh position={[0, 16.5, 0]} raycast={() => null}>
        <coneGeometry args={[0.95, 0.7, 12]} />
        <meshStandardMaterial color="#b23a2c" roughness={0.7} metalness={0.2} />
      </mesh>
      <mesh position={[0, 17.1, 0]} raycast={() => null}>
        <sphereGeometry args={[0.1, 8, 6]} />
        <meshBasicMaterial color="#ff3b30" toneMapped={false} />
      </mesh>
    </group>
  )
}

/** 货箱堆：集装箱（6.1×2.6×2.5m）+ 木箱组合，确定性错位（工业生活感主道具） */
function CargoStack({
  x,
  z,
  rotY = 0,
  variant = 0,
}: {
  x: number
  z: number
  rotY?: number
  variant?: number
}) {
  const items = useMemo(() => {
    const COLORS = ['#3a5a72', '#7a4a30', '#3a6a52', '#5a4a6a', '#6a6a72']
    type Item = { p: [number, number, number]; s: [number, number, number]; ry: number; col: string }
    const out: Item[] = []
    let seed = 77 + variant * 131
    const rnd = () => {
      seed = (seed * 16807) % 2147483647
      return seed / 2147483647
    }
    const L = 6.1
    const W = 2.5
    const H = 2.6
    // 底层 3 箱（长边沿 X）
    for (let i = 0; i < 3; i++) {
      out.push({
        p: [(i - 1) * (L + 0.35) + (rnd() - 0.5) * 0.5, 0, (rnd() - 0.5) * 0.6],
        s: [L, H, W],
        ry: (rnd() - 0.5) * 0.16,
        col: COLORS[(variant * 3 + i) % COLORS.length],
      })
    }
    // 二层 2 箱
    for (let i = 0; i < 2; i++) {
      out.push({
        p: [(i - 0.5) * (L + 0.3) + (rnd() - 0.5) * 0.4, H, (rnd() - 0.5) * 0.5],
        s: [L, H, W],
        ry: (rnd() - 0.5) * 0.2,
        col: COLORS[(variant * 2 + i + 2) % COLORS.length],
      })
    }
    // 木箱托盘 2 只
    for (let i = 0; i < 2; i++) {
      const s = 1.1 + rnd() * 0.5
      out.push({
        p: [(rnd() - 0.5) * 12, 0, 2.4 + rnd() * 1.2],
        s: [s, s * 0.8, s],
        ry: rnd() * Math.PI,
        col: '#8a6a42',
      })
    }
    return out
  }, [variant])
  return (
    <group position={[x, 0, z]} rotation={[0, rotY, 0]}>
      {items.map((b, i) => (
        <group key={i} position={b.p} rotation={[0, b.ry, 0]}>
          <mesh position={[0, b.s[1] / 2 + 0.02, 0]} castShadow receiveShadow raycast={() => null}>
            <boxGeometry args={b.s} />
            <meshStandardMaterial color={b.col} metalness={0.5} roughness={0.62} />
          </mesh>
          {/* 门端竖缝（识别度） */}
          <mesh position={[b.s[0] / 2 + 0.02, b.s[1] / 2 + 0.02, 0]} raycast={() => null}>
            <boxGeometry args={[0.05, b.s[1] * 0.84, 0.09]} />
            <meshStandardMaterial color="#2c363f" metalness={0.6} roughness={0.5} />
          </mesh>
        </group>
      ))}
    </group>
  )
}

/** 电缆桥架 / 管线槽：地面长槽 + 盖板横筋（InstancedMesh）+ 接线箱 + 通风立管 */
function CableTrayRun({ x, z0, z1 }: { x: number; z0: number; z1: number }) {
  const len = Math.abs(z1 - z0)
  const mid = (z0 + z1) / 2
  const n = Math.max(2, Math.floor(len / 2))
  const ribs = useRef<THREE.InstancedMesh>(null)
  useLayoutEffect(() => {
    const d = new THREE.Object3D()
    for (let i = 0; i < n; i++) {
      d.position.set(x, 0.33, z0 + ((i + 0.5) / n) * len)
      d.rotation.set(0, 0, 0)
      d.updateMatrix()
      ribs.current?.setMatrixAt(i, d.matrix)
    }
    if (ribs.current) ribs.current.instanceMatrix.needsUpdate = true
  }, [n, x, z0, len])
  return (
    <group name="port-cable-tray">
      {/* 槽体 + 内槽暗缘 */}
      <mesh position={[x, 0.16, mid]} castShadow receiveShadow raycast={() => null}>
        <boxGeometry args={[0.72, 0.28, len]} />
        <meshStandardMaterial color="#3c4854" metalness={0.6} roughness={0.55} />
      </mesh>
      <mesh position={[x, 0.315, mid]} raycast={() => null}>
        <boxGeometry args={[0.62, 0.05, len - 0.2]} />
        <meshStandardMaterial color="#1f2933" roughness={0.9} metalness={0.2} />
      </mesh>
      {/* 盖板横筋 */}
      <instancedMesh ref={ribs} args={[undefined, undefined, n]} raycast={() => null}>
        <boxGeometry args={[0.8, 0.06, 0.14]} />
        <meshStandardMaterial color="#2f3a44" metalness={0.7} roughness={0.5} />
      </instancedMesh>
      {/* 接线箱 ×2 */}
      {[0.25, 0.75].map((t, i) => (
        <mesh key={i} position={[x, 0.42, z0 + t * len]} castShadow raycast={() => null}>
          <boxGeometry args={[0.9, 0.36, 0.7]} />
          <meshStandardMaterial color="#46525e" metalness={0.55} roughness={0.6} />
        </mesh>
      ))}
      {/* 端头通风立管 */}
      <mesh position={[x + 0.85, 0.55, z1]} castShadow raycast={() => null}>
        <cylinderGeometry args={[0.12, 0.12, 1.1, 8]} />
        <meshStandardMaterial color="#55636f" metalness={0.7} roughness={0.45} />
      </mesh>
    </group>
  )
}

/** 小型风机：白塔杆 + 机舱 + 三叶缓慢旋转（生命感，纯视觉） */
function WindTurbine({ x, z, phase = 0 }: { x: number; z: number; phase?: number }) {
  const blades = useRef<THREE.Group>(null)
  useFrame((st) => {
    if (blades.current) blades.current.rotation.z = st.clock.elapsedTime * 0.9 + phase
  })
  return (
    <group position={[x, 0, z]}>
      <mesh position={[0, 4.5, 0]} castShadow raycast={() => null}>
        <cylinderGeometry args={[0.12, 0.24, 9, 8]} />
        <meshStandardMaterial color="#cdd3d8" roughness={0.6} metalness={0.2} />
      </mesh>
      <mesh position={[0, 9.15, 0]} castShadow raycast={() => null}>
        <boxGeometry args={[0.5, 0.42, 1.4]} />
        <meshStandardMaterial color="#dde2e6" roughness={0.5} metalness={0.3} />
      </mesh>
      <group ref={blades} position={[0, 9.15, 0.72]}>
        {[0, 1, 2].map((i) => (
          <group key={i} rotation={[0, 0, (i / 3) * Math.PI * 2]}>
            <mesh position={[0, 1.75, 0]} raycast={() => null}>
              <boxGeometry args={[0.36, 3.3, 0.06]} />
              <meshStandardMaterial color="#e8ecef" roughness={0.55} metalness={0.1} />
            </mesh>
          </group>
        ))}
        <mesh raycast={() => null}>
          <sphereGeometry args={[0.18, 8, 8]} />
          <meshStandardMaterial color="#39454f" metalness={0.7} roughness={0.4} />
        </mesh>
      </group>
      {/* 机舱警示灯 */}
      <mesh position={[0, 9.5, 0]} raycast={() => null}>
        <sphereGeometry args={[0.07, 6, 6]} />
        <meshBasicMaterial color="#ff3b30" toneMapped={false} />
      </mesh>
    </group>
  )
}

/** 地面服务车：橙色拖头 + 平板拖车（剪影级） */
function ServiceVehicle({ x, z, rotY = 0 }: { x: number; z: number; rotY?: number }) {
  return (
    <group position={[x, 0, z]} rotation={[0, rotY, 0]}>
      <mesh position={[0, 0.5, -2.2]} castShadow raycast={() => null}>
        <boxGeometry args={[1.4, 0.7, 2.2]} />
        <meshStandardMaterial color="#c96a1e" roughness={0.6} metalness={0.3} />
      </mesh>
      <mesh position={[0, 1.12, -1.6]} castShadow raycast={() => null}>
        <boxGeometry args={[1.3, 0.62, 1.0]} />
        <meshStandardMaterial color="#2c363f" metalness={0.5} roughness={0.5} />
      </mesh>
      {/* 平板拖车 + 载箱 */}
      <mesh position={[0, 0.55, 1.6]} castShadow raycast={() => null}>
        <boxGeometry args={[1.5, 0.25, 4.2]} />
        <meshStandardMaterial color="#39454f" metalness={0.6} roughness={0.55} />
      </mesh>
      <mesh position={[0, 1.02, 1.9]} castShadow raycast={() => null}>
        <boxGeometry args={[1.3, 0.68, 1.6]} />
        <meshStandardMaterial color="#3a5a72" metalness={0.5} roughness={0.6} />
      </mesh>
      {/* 轮组 */}
      {[-2.2, -0.6, 0.8, 2.4].map((dz, i) => (
        <mesh key={i} position={[0, 0.26, dz]} raycast={() => null}>
          <boxGeometry args={[0.3, 0.52, 0.52]} />
          <meshStandardMaterial color="#141a20" roughness={0.9} />
        </mesh>
      ))}
      {/* 车顶警灯 */}
      <mesh position={[0, 1.5, -1.6]} raycast={() => null}>
        <boxGeometry args={[0.5, 0.12, 0.3]} />
        <meshBasicMaterial color="#ffb040" toneMapped={false} />
      </mesh>
    </group>
  )
}

/** 通信天线杆：杆 + 双横臂 + 抛物面 + 顶灯 */
function AntennaPost({ x, z }: { x: number; z: number }) {
  return (
    <group position={[x, 0, z]}>
      <mesh position={[0, 3.2, 0]} castShadow raycast={() => null}>
        <cylinderGeometry args={[0.07, 0.12, 6.4, 8]} />
        <meshStandardMaterial color="#46525e" metalness={0.7} roughness={0.45} />
      </mesh>
      {[
        [2.6, 1.1],
        [3.8, 0.9],
      ].map(([y, w], i) => (
        <mesh key={i} position={[0, y, 0]} raycast={() => null}>
          <boxGeometry args={[w, 0.08, 0.08]} />
          <meshStandardMaterial color="#46525e" metalness={0.7} roughness={0.45} />
        </mesh>
      ))}
      <mesh position={[0.5, 5.0, 0]} rotation={[0, 0, -0.6]} castShadow raycast={() => null}>
        <cylinderGeometry args={[0.55, 0.55, 0.12, 14]} />
        <meshStandardMaterial color="#d6dbdf" roughness={0.5} metalness={0.3} />
      </mesh>
      <mesh position={[0, 6.5, 0]} raycast={() => null}>
        <sphereGeometry args={[0.07, 6, 6]} />
        <meshBasicMaterial color="#ff3b30" toneMapped={false} />
      </mesh>
    </group>
  )
}

export /**
 * 港区地面层总成（纯视觉零碰撞，建筑足迹/草坪带/主路全部避让）：
 * 落位坪 + 3 泛光灯塔（2 座带 SpotLight 照落位坪）+ 灯塔 + 货箱堆×3
 * + 电缆桥架×3 + 风机×2 + 服务车×2 + 天线杆。
 */
function PortGroundLayer() {
  const lightTarget = useMemo(() => new THREE.Object3D(), [])
  return (
    <group name="port-ground-layer">
      <primitive object={lightTarget} position={[0, 0, -2]} />
      <LandingZone />
      {/* 泛光灯塔：西南 / 东南（带灯），东北（纯剪影） */}
      <FloodlightTower x={-12.5} z={9} rotY={0.5} withLight lightTarget={lightTarget} />
      <FloodlightTower x={14} z={6} rotY={-0.45} withLight lightTarget={lightTarget} />
      <FloodlightTower x={12} z={-18} rotY={2.6} />
      {/* 港口灯塔（东侧码头缘） */}
      <BeaconLighthouse x={64} z={-30} />
      {/* 货箱堆：机库前坪 / 东侧穹顶间 / 西南罐区旁 */}
      <CargoStack x={-20} z={10} rotY={0.1} variant={0} />
      <CargoStack x={34} z={12} rotY={-0.35} variant={1} />
      <CargoStack x={-34} z={-14} rotY={0.55} variant={2} />
      {/* 电缆桥架：主路两侧（气闸门楼前后分段避让） */}
      <CableTrayRun x={-5.6} z0={-2} z1={-7.5} />
      <CableTrayRun x={-5.6} z0={-16.5} z1={-34} />
      {/* 东侧桥架再外移到主路肩（x=4.3）：旧 x=6.8/5.55 都被向外鼓出的雪包（半径可达 1.7m）盖住，
          桥架压块从雪面钻出成一排黑条 */}
      <CableTrayRun x={4.3} z0={-4} z1={-30} />
      {/* 风机（岛缘，生命感） */}
      <WindTurbine x={-44} z={30} phase={0.7} />
      <WindTurbine x={46} z={26} phase={2.1} />
      {/* 地面服务车 ×2 */}
      <ServiceVehicle x={-19} z={10.5} rotY={0.3} />
      <ServiceVehicle x={14} z={22} rotY={-1.2} />
      {/* 通信天线杆 */}
      <AntennaPost x={-10} z={-30} />
    </group>
  )
}

/* ---------------- 各建筑渲染（视觉足迹 ≤ 碰撞足迹） ---------------- */
