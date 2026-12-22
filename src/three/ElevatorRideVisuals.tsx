/* eslint-disable react-refresh/only-export-components -- 3D 零件/工具模块：组件与常量函数同文件导出，非 HMR 边界 */
import { Suspense, useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import * as THREE from 'three'
import { lonLatToPos, EARTH_R } from './earthMath'
import { rideProgress, TETHER_HEIGHT, TERMINAL_Y } from './elevatorRideClock'
import GatewayDock from './models/GatewayDock'

/**
 * 乘坐太空电梯 · 3D 视觉效果（2026-11-05 建；2026-11-29 增下行分镜层）
 * ----------------------------------------------------------------
 * 原 ElevatorRide 只是「相机沿径向平移」，画面里没有任何为乘梯而生的几何体，
 * 观感接近凭空飞天。本组件补齐四层可见内容，全部复用既有资产 + 程序化补件：
 *
 *   A. 缆绳束（TetherBundle）  —— 1 主缆 + 6 周边缆 + 能量光丝 + 12 高度箍环
 *   B. 中途门架（GateStations）—— 5 层环形平台 / 航灯 / 高度刻度
 *   C. 同步轨道终点（OrbitalTerminal）—— **复用现有 GLB**：
 *        SM_OrbitalRing.glb（天枢环）+ SM_NavigatorStation.glb（领航员号对接站）
 *        GLB 载入前用程序化环兜底，不会因 Suspense 让画面空白。
 *   D. 上升流光粒子（RisingParticles）—— 沿缆绳向上流动，速度随进度提升
 *   E. 下行过场层（2026-11-29）： DescentWorld（缆绳束复用 + 导引环 + 对接环 +
 *        穿云雾带夹层 + 下行流尘 + 落点光尘盘）、DescentCabinFx（穿云白闪，相机
 *        子层）、playLandingArrivalFx（落地扬尘圈 + 扩散光环 + 触地 vignette，
 *        rAF 自驱动跨交接）、descentRideR（单调三次 Hermite 高度剖面，幕①释放
 *        → 幕②穿云 → 幕③进近，供 PlayerTravel.EarthElevatorDescent 分镜相机
 *        与云带透明度共用）。
 *
 * 另外导出 ElevatorRideCabin：跟随相机的第一人称轿厢框架（舷窗框 + 控制台 +
 * 发光边条 + 微震），挂 scene 根层；本组件本体必须挂在 EarthScene 的自转 group
 * （rootRef）内部，局部 +Y 即锚点径向，与 ElevatorRide 的 localToWorld 严格对齐。
 *
 * 设计约束：零新增外部下载、零新贴图；仅 elevatorRide=true / travel='station-earth'
 * 时条件挂载，不增加常驻 draw call；全部发光件用 AdditiveBlending + depthWrite=false。
 */

const ANCHOR_LON = Math.PI * 0.6
const ANCHOR_LAT = 0.02

const CYAN = '#45e6ff'
const WARM = '#ffd9a0'

const UP = new THREE.Vector3(0, 1, 0)
/** 帧内临时向量（避免每帧 clone 产生 GC 抖动，§48 帧率红线） */
const SCRATCH = new THREE.Vector3()

/* ------------------------------------------------------------------ */
/* 通用：既不挡视线也不吃光照的发光材质                                  */
/* ------------------------------------------------------------------ */
function GlowMat({ color = CYAN, opacity = 0.6 }: { color?: string; opacity?: number }) {
  return (
    <meshBasicMaterial
      color={color}
      transparent
      opacity={opacity}
      blending={THREE.AdditiveBlending}
      depthWrite={false}
      toneMapped={false}
    />
  )
}

/** 上升流光粒子柔边点贴图（无贴图时 PointsMaterial 渲染成白色方块） */
let rideDotTex: THREE.CanvasTexture | null = null
function getRideDotTex(): THREE.CanvasTexture {
  if (rideDotTex) return rideDotTex
  const c = document.createElement('canvas')
  c.width = 32
  c.height = 32
  const ctx = c.getContext('2d')!
  const g = ctx.createRadialGradient(16, 16, 0, 16, 16, 16)
  g.addColorStop(0, 'rgba(255,255,255,1)')
  g.addColorStop(0.35, 'rgba(200,240,255,0.6)')
  g.addColorStop(1, 'rgba(120,200,255,0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 32, 32)
  rideDotTex = new THREE.CanvasTexture(c)
  rideDotTex.colorSpace = THREE.SRGBColorSpace
  return rideDotTex
}

/* ------------------------------------------------------------------ */
/* A. 缆绳束                                                            */
/* ------------------------------------------------------------------ */
function TetherBundle() {
  const pulse = useRef<THREE.Mesh>(null)
  useFrame((s) => {
    const m = pulse.current
    if (!m) return
    const mat = m.material as THREE.MeshBasicMaterial
    // 能量鞘降为极淡光晕：旧值 0.28±0.1 + 半径 0.125 在 1.75 侧距下读成一根实心青色塑料管
    mat.opacity = 0.11 + Math.sin(s.clock.elapsedTime * 2.6) * 0.04
  })

  const H = TETHER_HEIGHT
  return (
    <group>
      {/* 中央主缆：深色碳纳米管束，自下而上略收分 */}
      <mesh position={[0, H / 2, 0]}>
        <cylinderGeometry args={[0.06, 0.085, H, 10]} />
        <meshStandardMaterial color="#22353e" metalness={0.86} roughness={0.34} />
      </mesh>
      {/* 6 根周边稳定缆 */}
      {Array.from({ length: 6 }, (_, i) => {
        const a = (i / 6) * Math.PI * 2
        return (
          <mesh key={i} position={[Math.cos(a) * 0.46, H / 2, Math.sin(a) * 0.46]}>
            <cylinderGeometry args={[0.02, 0.032, H, 6]} />
            <meshStandardMaterial color="#38535e" metalness={0.9} roughness={0.3} />
          </mesh>
        )
      })}
      {/* 能量光丝包覆（空心套管，additive） */}
      <mesh ref={pulse} position={[0, H / 2, 0]}>
        <cylinderGeometry args={[0.09, 0.09, H, 12, 1, true]} />
        <GlowMat color="#8fe2f5" opacity={0.12} />
      </mesh>
      {/* 高度箍环：给出明确的「正在向上」速度参照 */}
      {Array.from({ length: 12 }, (_, i) => {
        const y = 1.5 + i * 1.9
        return (
          <mesh key={i} position={[0, y, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.46, 0.014, 6, 24]} />
            <GlowMat opacity={0.45} />
          </mesh>
        )
      })}
    </group>
  )
}

/* ------------------------------------------------------------------ */
/* B. 中途门架 / 节点站                                                 */
/* ------------------------------------------------------------------ */
const GATE_HEIGHTS = [3.2, 7.4, 11.6, 15.8, 20.0]

function GateStations() {
  const ringRefs = useRef<(THREE.Mesh | null)[]>([])
  useFrame((s) => {
    const phase = s.clock.elapsedTime * 1.6
    ringRefs.current.forEach((mesh, i) => {
      if (!mesh) return
      const mat = mesh.material as THREE.MeshBasicMaterial
      mat.opacity = 0.35 + 0.35 * Math.max(0, Math.sin(phase - i * 0.7))
    })
  })

  return (
    <group>
      {GATE_HEIGHTS.map((y, i) => (
        <group key={i} position={[0, y, 0]}>
          {/* 结构环 */}
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[1.28, 0.055, 8, 40]} />
            <meshStandardMaterial color="#8ea7b3" metalness={0.82} roughness={0.36} />
          </mesh>
          {/* 发光边环（脉冲） */}
          <mesh ref={(el) => { ringRefs.current[i] = el }} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[1.36, 0.018, 6, 40]} />
            <GlowMat opacity={0.5} />
          </mesh>
          {/* 8 根径向辐条 */}
          {Array.from({ length: 8 }, (_, k) => {
            const a = (k / 8) * Math.PI * 2
            return (
              <mesh key={k} position={[Math.cos(a) * 0.88, 0, Math.sin(a) * 0.88]} rotation={[0, -a, 0]}>
                <boxGeometry args={[0.05, 0.05, 0.82]} />
                <meshStandardMaterial color="#5d7885" metalness={0.8} roughness={0.4} />
              </mesh>
            )
          })}
          {/* 航标灯 */}
          {Array.from({ length: 4 }, (_, k) => {
            const a = ((k + 0.5) / 4) * Math.PI * 2
            return (
              <mesh key={k} position={[Math.cos(a) * 1.3, 0, Math.sin(a) * 1.3]}>
                <sphereGeometry args={[0.065, 8, 8]} />
                <GlowMat color={k % 2 ? WARM : CYAN} opacity={0.9} />
              </mesh>
            )
          })}
        </group>
      ))}
    </group>
  )
}

/* ------------------------------------------------------------------ */
/* C. 同步轨道终点站 —— 复用既有 GLB                                     */
/* ------------------------------------------------------------------ */

/** 归一化 GLB：Box3 取最大维 → 等比缩放 → 几何居中；材质双面 + 轻微自发光补光 */
function GlbProp({
  url,
  target,
  position,
  color,
  rotationY = 0,
}: {
  url: string
  target: number
  position: [number, number, number]
  color: string
  rotationY?: number
}) {
  const { scene } = useGLTF(url)
  const obj = useMemo(() => {
    const cloned = scene.clone(true)
    const box = new THREE.Box3().setFromObject(cloned)
    const size = box.getSize(new THREE.Vector3())
    const center = box.getCenter(new THREE.Vector3())
    const maxDim = Math.max(size.x, size.y, size.z) || 1
    const s = target / maxDim
    cloned.scale.setScalar(s)
    cloned.position.copy(center.multiplyScalar(-s))
    cloned.rotation.y = rotationY
    cloned.traverse((child) => {
      const mesh = child as THREE.Mesh
      if (!mesh.isMesh) return
      mesh.castShadow = false
      mesh.receiveShadow = false
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
      mats.forEach((mat) => {
        const std = mat as THREE.MeshStandardMaterial
        if (!std) return
        std.side = THREE.DoubleSide
        if (std.emissive) {
          std.emissive = new THREE.Color(color)
          std.emissiveIntensity = 0.14
        }
      })
    })
    return cloned
  }, [scene, target, color, rotationY])

  return <primitive object={obj} position={position} />
}

/** GLB 载入前的程序化兜底，保证 Suspense 期间画面不空 */
function FallbackTerminal() {
  return (
    <group>
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[3.6, 0.12, 8, 48]} />
        <meshStandardMaterial color="#7f97a3" metalness={0.8} roughness={0.35} />
      </mesh>
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[3.72, 0.03, 6, 48]} />
        <GlowMat opacity={0.7} />
      </mesh>
    </group>
  )
}

/** 终点站 GLB 归一化目标；展示间 NavigatorArk 的 TARGET_SIZE=7 是同一套局部坐标 */
const TERMINAL_STATION_TARGET = 2.8
const TERMINAL_ARM_SCALE = TERMINAL_STATION_TARGET / 7
/** 与展示间同一条 20° 径向扩展臂，按终点站 2.8 目标等比缩放 */
const TERMINAL_ARM_LENGTH = 1.8 * TERMINAL_ARM_SCALE
const TERMINAL_ARM_RING = 3.48 * TERMINAL_ARM_SCALE
const TERMINAL_ARM_CENTER = TERMINAL_ARM_RING + TERMINAL_ARM_LENGTH / 2
const TERMINAL_ARM_POSITION: [number, number, number] = [
  TERMINAL_ARM_CENTER * Math.cos(Math.PI / 9),
  TERMINAL_ARM_CENTER * Math.sin(Math.PI / 9),
  0,
]

function OrbitalTerminal() {
  const spin = useRef<THREE.Group>(null)
  useFrame((_, dt) => {
    if (spin.current) spin.current.rotation.y += dt * 0.06
  })

  return (
    <group position={[0, TERMINAL_Y, 0]}>
      {/* T2-22 对接信标：乘梯幕3/4 的视觉锚点（脉冲红/白双灯） */}
      <pointLight position={[0, 1.4, 0]} color="#ff6b4a" intensity={1.6} distance={9} decay={1.6} />
      <mesh position={[0, 1.2, 0]}>
        <sphereGeometry args={[0.14, 10, 8]} />
        <meshBasicMaterial color="#ff8a7a" toneMapped={false} />
      </mesh>
      {/* 对接平台：程序化骨架，与 GLB 互补（GLB 贴图在 Tauri 下可能失效） */}
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[2.05, 0.07, 8, 48]} />
        <meshStandardMaterial color="#9db3bd" metalness={0.85} roughness={0.32} />
      </mesh>
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[2.16, 0.02, 6, 48]} />
        <GlowMat opacity={0.7} />
      </mesh>
      {Array.from({ length: 12 }, (_, k) => {
        const a = (k / 12) * Math.PI * 2
        return (
          <mesh key={k} position={[Math.cos(a) * 2.05, 0, Math.sin(a) * 2.05]}>
            <boxGeometry args={[0.07, 0.05, 0.28]} />
            <meshStandardMaterial color="#6d8792" metalness={0.8} roughness={0.4} />
          </mesh>
        )
      })}
      {/* 对外信标 */}
      <pointLight color={CYAN} intensity={2.4} distance={12} decay={2} />

      <group ref={spin}>
        <Suspense fallback={<FallbackTerminal />}>
          <GlbProp
            url="/models/SM_OrbitalRing.glb"
            target={8.2}
            position={[0, 0.6, 0]}
            color={CYAN}
          />
          <GlbProp
            url="/models/SM_NavigatorStation.glb"
            target={TERMINAL_STATION_TARGET}
            position={[2.9, -0.5, 0.4]}
            color={WARM}
            rotationY={0.5}
          />
          {/* 正式场景 · 同步轨道终点：同一空间站 GLB 上补挂 NASA Gateway 扩展臂。
              终点站 GLB 保持 XZ 环面（glTF Y-up），故先把臂的 XY 环面绕 X 转 90°。 */}
          <Suspense fallback={null}>
            <group position={[2.9, -0.5, 0.4]} rotation={[0, 0.5, 0]}>
              <group rotation={[Math.PI / 2, 0, 0]}>
                <GatewayDock length={TERMINAL_ARM_LENGTH} position={TERMINAL_ARM_POSITION} />
              </group>
            </group>
          </Suspense>
        </Suspense>
      </group>
    </group>
  )
}

/* ------------------------------------------------------------------ */
/* D. 上升流光粒子                                                      */
/* ------------------------------------------------------------------ */
function RisingParticles() {
  const COUNT = 280
  const geom = useMemo(() => {
    const g = new THREE.BufferGeometry()
    const pos = new Float32Array(COUNT * 3)
    for (let i = 0; i < COUNT; i++) {
      const a = Math.random() * Math.PI * 2
      const r = 0.75 + Math.random() * 1.5
      pos[i * 3] = Math.cos(a) * r
      pos[i * 3 + 1] = Math.random() * TETHER_HEIGHT
      pos[i * 3 + 2] = Math.sin(a) * r
    }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    return g
  }, [])
  const speeds = useMemo(
    () => Float32Array.from({ length: COUNT }, () => 0.6 + Math.random() * 1.4),
    [],
  )

  useFrame((s, dt) => {
    const p = rideProgress(s.clock.elapsedTime)
    const attr = geom.getAttribute('position') as THREE.BufferAttribute
    const arr = attr.array as Float32Array
    const step = Math.min(dt, 0.05)
    for (let i = 0; i < COUNT; i++) {
      arr[i * 3 + 1] += (2.4 + speeds[i] * 4.2 + p * 9) * step
      if (arr[i * 3 + 1] > TETHER_HEIGHT) arr[i * 3 + 1] = 0
    }
    attr.needsUpdate = true
  })

  return (
    <points geometry={geom}>
      <pointsMaterial
        color="#a8f2ff"
        map={getRideDotTex()}
        alphaTest={0.01}
        size={0.085}
        transparent
        opacity={0.62}
        blending={THREE.AdditiveBlending}
        depthWrite={false}
        sizeAttenuation
        toneMapped={false}
      />
    </points>
  )
}

/* ------------------------------------------------------------------ */
/* E. 下行过场（station-earth）· 分镜时间轴与相机高度剖面                  */
/* ------------------------------------------------------------------ */
/**
 * 电梯下行 3 幕分镜（2026-11-29）——与 PlayerTravel.EarthElevatorDescent 配对：
 *
 *   幕1 释放段 [0, 2.2)   脱离终点站：对接环从视野上方掠过渐远，视线由水平
 *                        （世界 -Z）压向缆绳正下方，微震收敛；
 *   幕2 穿云段 [2.2, 4.4) 两层半透明云带夹层（7.9 / 7.1）迎面渐入、穿越后
 *                        渐出，中心穿越 ~3.6s 处配 0.4s 白闪（DescentCabinFx）；
 *   幕3 进近段 [4.4, 8.2] 相机离开缆绳轴、向落地交接位收敛，港区/落点标线
 *                        迎面放大；末 0.6s（≥7.6s）触地缓冲：下沉-回弹双相
 *                        阻尼，落地瞬间扬尘 + 光环 + vignette 压暗。
 *
 * 高度剖面用单调三次 Hermite（Fritsch–Carlson）过关键帧：全局 C1、关键帧间
 * 不过冲（相机高度严格单调递减，§48 抖动红线 + e2e __descentTrace 契约），
 * 两端切速为 0（脱离站体软起、触地软停）。总时长 8.2s 与 §202d 契约一致，
 * __travelSeek 钳 7.6 落在缓冲段起点，快进语义不变。
 */

/** 下行总时长（s）：travel 时序契约值，勿改 */
export const DESCENT_DURATION = 8.2
/** 幕界：释放段结束 / 穿云段结束 */
export const DESCENT_ACT1_END = 2.2
export const DESCENT_ACT2_END = 4.4
/** 触地缓冲起点（与 PlayerTravel.__travelSeek 的 7.6 钳值对齐） */
export const DESCENT_BUFFER_T0 = 7.6
/** 云带夹层两层高度（锚点径向）：相机从上层穿入、下层穿出 */
export const DESCENT_CLOUD_HIGH = 7.9
export const DESCENT_CLOUD_LOW = 7.1
/** 白闪窗口：对齐云带夹层中心（≈7.5，t≈3.67 穿越）时刻 */
export const DESCENT_FLASH_T0 = 3.47
export const DESCENT_FLASH_LEN = 0.4

/** 下行高度关键帧：(t, 距锚点径向高度)。严格递减；末段 0.45/0.6s 是缓冲减速 */
const DESCENT_KEYS: [number, number][] = [
  [0, 17.2],
  [1.6, 13.2],
  [3.0, 9.2],
  [4.4, 5.9],
  [6.2, 3.0],
  [7.6, 1.5],
  [8.2, 1.05],
]

/**
 * 单调三次 Hermite 插值（Fritsch–Carlson 限幅 + 端点零切速）。
 * 相机高度只允许用这类保单调的曲线——普通 CatmullRom 在不等距关键帧间会
 * 过冲回弹（实测高度先降后升），直接违反 §48 与下降探针的单调契约。
 */
function buildMonotoneSpline(keys: [number, number][]): (t: number) => number {
  const n = keys.length
  const xs = keys.map((k) => k[0])
  const ys = keys.map((k) => k[1])
  const sec: number[] = []
  for (let i = 0; i < n - 1; i++) sec.push((ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]))
  const ms: number[] = new Array(n).fill(0)
  ms[0] = 0
  ms[n - 1] = 0
  for (let i = 1; i < n - 1; i++) {
    if (sec[i - 1] * sec[i] <= 0) {
      ms[i] = 0
    } else {
      const w1 = 2 * (xs[i + 1] - xs[i]) + (xs[i] - xs[i - 1])
      const w2 = (xs[i + 1] - xs[i]) + 2 * (xs[i] - xs[i - 1])
      ms[i] = (w1 + w2) / (w1 / sec[i - 1] + w2 / sec[i])
    }
  }
  for (let i = 0; i < n - 1; i++) {
    const s = sec[i]
    if (s === 0) {
      ms[i] = 0
      ms[i + 1] = 0
      continue
    }
    const a = ms[i] / s
    const b = ms[i + 1] / s
    if (a * a + b * b > 9) {
      const tau = 3 / Math.hypot(a, b)
      ms[i] = tau * a * s
      ms[i + 1] = tau * b * s
    }
  }
  return (t) => {
    if (t <= xs[0]) return ys[0]
    if (t >= xs[n - 1]) return ys[n - 1]
    let i = 0
    while (i < n - 2 && t > xs[i + 1]) i++
    const h = xs[i + 1] - xs[i]
    const u = (t - xs[i]) / h
    const h00 = (1 + 2 * u) * (1 - u) * (1 - u)
    const h10 = u * (1 - u) * (1 - u)
    const h01 = u * u * (3 - 2 * u)
    // 注意 h11 = u³−u²（u∈(0,1) 为负）；写成 u²(1−u) 会翻转切向项造成过冲回弹
    const h11 = u * u * (u - 1)
    return h00 * ys[i] + h10 * h * ms[i] + h01 * ys[i + 1] + h11 * h * ms[i + 1]
  }
}

const descentRideRSpline = buildMonotoneSpline(DESCENT_KEYS)

/** 下行相机在 t 时刻距锚点的径向高度（世界层云带透明度与相机共用同一曲线） */
export function descentRideR(t: number): number {
  return descentRideRSpline(t)
}

/** 白闪强度：0.4s 正弦窗口，峰值 0.88（穿云瞬间的「蒙白」过渡） */
export function descentFlashOpacity(t: number): number {
  const u = (t - DESCENT_FLASH_T0) / DESCENT_FLASH_LEN
  if (u <= 0 || u >= 1) return 0
  return 0.88 * Math.sin(Math.PI * u) ** 1.5
}

/* ------------------------------------------------------------------ */
/* E1. 下行对接环（幕1：脱离终点站，站体从头顶掠过渐远）                   */
/* ------------------------------------------------------------------ */
function DockRing() {
  const pulse = useRef<THREE.Mesh>(null)
  useFrame((s) => {
    const m = pulse.current
    if (!m) return
    const mat = m.material as THREE.MeshBasicMaterial
    mat.opacity = 0.5 + Math.sin(s.clock.elapsedTime * 2.2) * 0.16
  })
  return (
    <group position={[0, 17.55, 0]}>
      {/* 对接平台主环：相机起始高度正上方 0.35，下降时从视野上缘掠出 */}
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[2.6, 0.075, 8, 40]} />
        <meshStandardMaterial color="#9db3bd" metalness={0.85} roughness={0.32} />
      </mesh>
      <mesh ref={pulse} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[2.72, 0.02, 6, 40]} />
        <GlowMat opacity={0.6} />
      </mesh>
      {/* 8 根对接辐条 */}
      {Array.from({ length: 8 }, (_, k) => {
        const a = (k / 8) * Math.PI * 2
        return (
          <mesh key={k} position={[Math.cos(a) * 2.28, 0, Math.sin(a) * 2.28]} rotation={[0, -a, 0]}>
            <boxGeometry args={[0.07, 0.05, 0.62]} />
            <meshStandardMaterial color="#6d8792" metalness={0.8} roughness={0.4} />
          </mesh>
        )
      })}
      {/* 对接信标：脱离瞬间最后的暖光记忆点 */}
      {Array.from({ length: 4 }, (_, k) => {
        const a = ((k + 0.5) / 4) * Math.PI * 2
        return (
          <mesh key={k} position={[Math.cos(a) * 2.6, 0.05, Math.sin(a) * 2.6]}>
            <sphereGeometry args={[0.055, 8, 6]} />
            <GlowMat color={k % 2 ? WARM : CYAN} opacity={0.9} />
          </mesh>
        )
      })}
    </group>
  )
}

/* ------------------------------------------------------------------ */
/* E2. 下行导引环（沿缆绳 5 层 slim 环：下降速度参照）                     */
/* ------------------------------------------------------------------ */
function DescentGateRings() {
  const rings = useRef<(THREE.Mesh | null)[]>([])
  useFrame((s) => {
    const phase = s.clock.elapsedTime * 1.6
    rings.current.forEach((mesh, i) => {
      if (!mesh) return
      const mat = mesh.material as THREE.MeshBasicMaterial
      mat.opacity = 0.3 + 0.3 * Math.max(0, Math.sin(phase - i * 0.7))
    })
  })
  return (
    <group>
      {GATE_HEIGHTS.map((y, i) => (
        <mesh
          key={y}
          ref={(el) => { rings.current[i] = el }}
          position={[0, y, 0]}
          rotation={[Math.PI / 2, 0, 0]}
        >
          <torusGeometry args={[1.28, 0.02, 6, 30]} />
          <GlowMat opacity={0.5} />
        </mesh>
      ))}
    </group>
  )
}

/* ------------------------------------------------------------------ */
/* E3. 穿云雾带（幕2：两层夹层，随相机径向高度渐入渐出）                   */
/* ------------------------------------------------------------------ */
function setCloudOpacity(mesh: THREE.Mesh | null, d: number) {
  if (!mesh) return
  const mat = mesh.material as THREE.MeshBasicMaterial
  const x = Math.max(0, 1 - Math.abs(d) / 4.5)
  mat.opacity = 0.34 * x * x ** 0.4
}

/* ------------------------------------------------------------------ */
/* E4. 下行流尘（沿缆绳慢速下坠的微尘：相机下行时读作向上掠过的速度线）      */
/* ------------------------------------------------------------------ */
function DescentSparks() {
  const COUNT = 240
  const geom = useMemo(() => {
    const g = new THREE.BufferGeometry()
    const pos = new Float32Array(COUNT * 3)
    for (let i = 0; i < COUNT; i++) {
      const a = Math.random() * Math.PI * 2
      const r = 0.7 + Math.random() * 2.5
      pos[i * 3] = Math.cos(a) * r
      pos[i * 3 + 1] = Math.random() * TETHER_HEIGHT
      pos[i * 3 + 2] = Math.sin(a) * r
    }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    return g
  }, [])
  const seeds = useMemo(
    () => Float32Array.from({ length: COUNT }, () => 0.4 + Math.random() * 0.9),
    [],
  )

  useFrame((_, dt) => {
    const attr = geom.getAttribute('position') as THREE.BufferAttribute
    const arr = attr.array as Float32Array
    const step = Math.min(dt, 0.05)
    for (let i = 0; i < COUNT; i++) {
      arr[i * 3 + 1] -= (0.55 + seeds[i] * 1.1) * step
      if (arr[i * 3 + 1] < 0) arr[i * 3 + 1] = TETHER_HEIGHT
    }
    attr.needsUpdate = true
  })

  return (
    <points geometry={geom} frustumCulled={false}>
      <pointsMaterial
        color="#9fd9ef"
        size={0.05}
        transparent
        opacity={0.7}
        blending={THREE.AdditiveBlending}
        depthWrite={false}
        sizeAttenuation
        toneMapped={false}
      />
    </points>
  )
}

/* ------------------------------------------------------------------ */
/* E5. 下行世界层主体：挂在 EarthElevatorDescent 内（锚点径向坐标系）      */
/* ------------------------------------------------------------------ */
export function DescentWorld({
  tRef,
  rootRef,
}: {
  tRef: React.MutableRefObject<number>
  rootRef: React.RefObject<THREE.Group | null>
}) {
  const group = useRef<THREE.Group>(null)
  const cloudHigh = useRef<THREE.Mesh>(null)
  const cloudLow = useRef<THREE.Mesh>(null)
  const work = useMemo(() => new THREE.Vector3(), [])

  useFrame(() => {
    const g = group.current
    const root = rootRef.current
    if (!g || !root) return
    // 与相机（EarthElevatorDescent）同口径的锚点/径向：rootRef 自转 frame 内
    work.set(...lonLatToPos(ANCHOR_LON, ANCHOR_LAT, EARTH_R))
    root.localToWorld(work)
    g.position.copy(work)
    g.quaternion.setFromUnitVectors(UP, SCRATCH.copy(work).normalize())
    // 云带透明度：相机径向高度逼近时渐入、穿越后渐出（夹层三明治）
    const r = descentRideR(tRef.current)
    setCloudOpacity(cloudHigh.current, r - DESCENT_CLOUD_HIGH)
    setCloudOpacity(cloudLow.current, r - DESCENT_CLOUD_LOW)
  })

  return (
    <group ref={group}>
      {/* 缆绳束（复用上行资产）：下行的速度参照与构图主线 */}
      <TetherBundle />
      <DescentGateRings />
      <DockRing />
      <DescentSparks />
      {/* 穿云雾带：两层大直径圆盘，法线沿径向 */}
      <mesh ref={cloudHigh} position={[0, DESCENT_CLOUD_HIGH, 0]} rotation={[Math.PI / 2, 0, 0]} renderOrder={4}>
        <circleGeometry args={[26, 40]} />
        <meshBasicMaterial color="#dfeaf2" transparent opacity={0} side={THREE.DoubleSide} depthWrite={false} toneMapped={false} />
      </mesh>
      <mesh ref={cloudLow} position={[0, DESCENT_CLOUD_LOW, 0]} rotation={[Math.PI / 2, 0, 0]} renderOrder={5}>
        <circleGeometry args={[26, 40]} />
        <meshBasicMaterial color="#cfdcea" transparent opacity={0} side={THREE.DoubleSide} depthWrite={false} toneMapped={false} />
      </mesh>
      {/* 落点光尘盘：进近段远处即见的着陆标记（配合港区双圈标线） */}
      <mesh position={[0, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={3}>
        <circleGeometry args={[1.5, 32]} />
        <GlowMat opacity={0.14} />
      </mesh>
      {/* 落点补光：穿云后地表读得出港区结构 */}
      <pointLight position={[0, 6, 2]} color={CYAN} intensity={1.4} distance={14} decay={2} />
    </group>
  )
}

/* ------------------------------------------------------------------ */
/* E6. 下行舱内层（相机子层）：穿云白闪                                    */
/* ------------------------------------------------------------------ */
export function DescentCabinFx({ tRef }: { tRef: React.MutableRefObject<number> }) {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera
  const flash = useRef<THREE.Mesh | null>(null)

  // 白闪板挂在相机上（z=-0.5 全覆盖），随下行时间轴驱动透明度；卸载时自清理
  useEffect(() => {
    const halfH = Math.tan(THREE.MathUtils.degToRad(38)) * 0.5 * 1.3
    const halfW = halfH * (camera.aspect || 1.6)
    const mat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    })
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(halfW * 2, halfH * 2), mat)
    mesh.position.set(0, 0, -0.5)
    mesh.renderOrder = 30
    camera.add(mesh)
    flash.current = mesh
    return () => {
      camera.remove(mesh)
      mesh.geometry.dispose()
      mat.dispose()
      flash.current = null
    }
  }, [camera])

  useFrame(() => {
    const m = flash.current
    if (!m) return
    ;(m.material as THREE.MeshBasicMaterial).opacity = descentFlashOpacity(tRef.current)
  })

  return null
}

/* ------------------------------------------------------------------ */
/* E7. 落地瞬间演出：扬尘圈 + 扩散光环 + 触地 vignette（跨交接自驱动）      */
/* ------------------------------------------------------------------ */
/**
 * 在 endTravel 交接帧同步起播（相机即将被 PlayerController 重挂到玩家组，
 * vignette 以相机子层身份跟随）；rAF 自驱动 ~1.35s 后移除并释放全部资源，
 * 不依赖任何 React 生命周期，不阻塞交接时序。
 */
export function playLandingArrivalFx(
  scene: THREE.Scene,
  camera: THREE.Camera,
  ground: THREE.Vector3,
  forward: THREE.Vector3,
) {
  const t0 = performance.now()
  const DUST = 150
  const DUST_LIFE = 1.15
  const RING_LIFE = 0.75
  const VIG_LIFE = 1.1
  const LIFE = 1.35

  // 扬尘粒子：落点圆环内向外的抛洒 + 重力沉降（Points，零三角面）。
  // 第一人称眼高 1.65 平视时画面下缘落在脚前 ~2.3m 的地面（fov70、pitch 0），
  // 以落点为圆心的对称尘环整体藏在视平线下——圆心沿视线前移 0.9m、外扩速度
  // 给足 1.6~3.2，让前向弧的尘头在 0.3~0.8s 内扫过可见地面带才算「看得见」。
  const pos = new Float32Array(DUST * 3)
  const vel = new Float32Array(DUST * 3)
  const cx = ground.x + forward.x * 0.9
  const cz = ground.z + forward.z * 0.9
  for (let i = 0; i < DUST; i++) {
    const a = Math.random() * Math.PI * 2
    const r = 0.3 + Math.random() * 0.6
    pos[i * 3] = cx + Math.cos(a) * r
    pos[i * 3 + 1] = ground.y + 0.05
    pos[i * 3 + 2] = cz + Math.sin(a) * r
    const sp = 1.6 + Math.random() * 1.6
    vel[i * 3] = Math.cos(a) * sp
    vel[i * 3 + 1] = 1.4 + Math.random() * 1.2
    vel[i * 3 + 2] = Math.sin(a) * sp
  }
  const dustGeom = new THREE.BufferGeometry()
  dustGeom.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  const dustMat = new THREE.PointsMaterial({
    color: '#d3c4a6',
    size: 0.12,
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
    sizeAttenuation: true,
  })
  const dust = new THREE.Points(dustGeom, dustMat)
  dust.frustumCulled = false
  scene.add(dust)

  // 扩散光环：落地坪上向外荡开的一圈暖光
  const ringGeom = new THREE.RingGeometry(0.55, 0.72, 40, 1)
  const ringMat = new THREE.MeshBasicMaterial({
    color: '#ffe6bb',
    transparent: true,
    opacity: 0.55,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  })
  const ring = new THREE.Mesh(ringGeom, ringMat)
  ring.rotation.x = -Math.PI / 2
  ring.position.set(cx, ground.y + 0.06, cz)
  ring.renderOrder = 6
  scene.add(ring)

  // 触地 vignette：四周压暗一拍再松开（「接触阴影加深」，相机子层跨交接存活）
  const vigMat = new THREE.ShaderMaterial({
    uniforms: { uOpacity: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float uOpacity; varying vec2 vUv;
      void main(){
        float d = length(vUv - 0.5) * 1.414;
        float a = smoothstep(0.3, 0.98, d) * uOpacity;
        gl_FragColor = vec4(0.012, 0.02, 0.03, a);
      }`,
    transparent: true,
    depthTest: false,
    depthWrite: false,
  })
  const halfH = Math.tan(THREE.MathUtils.degToRad(38)) * 0.5 * 1.3
  const halfW = halfH * (camera instanceof THREE.PerspectiveCamera ? camera.aspect || 1.6 : 1.6)
  const vig = new THREE.Mesh(new THREE.PlaneGeometry(halfW * 2, halfH * 2), vigMat)
  vig.position.set(0, 0, -0.5)
  vig.renderOrder = 31
  camera.add(vig)

  let raf = 0
  let prev = t0
  const cleanup = () => {
    cancelAnimationFrame(raf)
    scene.remove(dust)
    scene.remove(ring)
    camera.remove(vig)
    dustGeom.dispose()
    dustMat.dispose()
    ringGeom.dispose()
    ringMat.dispose()
    vig.geometry.dispose()
    vigMat.dispose()
  }
  const tick = (now: number) => {
    const el = (now - t0) / 1000
    const dt = Math.min((now - prev) / 1000, 0.05)
    prev = now
    if (el >= LIFE || !dust.parent || !vig.parent) {
      cleanup()
      return
    }
    // 扬尘：外抛 + 重力，透明度随生命周期收口
    const arr = dustGeom.getAttribute('position').array as Float32Array
    for (let i = 0; i < DUST; i++) {
      vel[i * 3 + 1] -= 3.4 * dt
      arr[i * 3] += vel[i * 3] * dt
      arr[i * 3 + 1] += vel[i * 3 + 1] * dt
      arr[i * 3 + 2] += vel[i * 3 + 2] * dt
      if (arr[i * 3 + 1] < ground.y + 0.02) arr[i * 3 + 1] = ground.y + 0.02
    }
    dustGeom.getAttribute('position').needsUpdate = true
    dustMat.opacity = 0.85 * Math.max(0, 1 - el / DUST_LIFE) ** 1.2
    // 光环：easeOut 荡开
    const ru = Math.min(el / RING_LIFE, 1)
    const ease = 1 - (1 - ru) ** 2
    ring.scale.setScalar(0.7 + 2.1 * ease)
    ringMat.opacity = 0.55 * (1 - ru)
    // vignette：0.1s 压暗到 0.42 → 1.1s 松开归零
    const vo = el < 0.1 ? (el / 0.1) * 0.42 : Math.max(0, 0.42 * (1 - (el - 0.1) / (VIG_LIFE - 0.1)))
    vigMat.uniforms.uOpacity.value = vo
    raf = requestAnimationFrame(tick)
  }
  raf = requestAnimationFrame(tick)
}

/* ------------------------------------------------------------------ */
/* 世界空间主体：挂在 EarthScene 的 rootRef group 内                     */
/* ------------------------------------------------------------------ */
export function ElevatorRideWorld() {
  const anchor = useMemo(
    () => new THREE.Vector3(...lonLatToPos(ANCHOR_LON, ANCHOR_LAT, EARTH_R)),
    [],
  )
  const quaternion = useMemo(
    () => new THREE.Quaternion().setFromUnitVectors(UP, anchor.clone().normalize()),
    [anchor],
  )

  return (
    <group position={anchor} quaternion={quaternion}>
      <TetherBundle />
      <GateStations />
      <OrbitalTerminal />
      <RisingParticles />
      {/* 缆绳补光：保证深色缆体在夜侧也读得出结构 */}
      <pointLight position={[0, 2, 2]} color={CYAN} intensity={1.6} distance={9} decay={2} />
    </group>
  )
}

/* ------------------------------------------------------------------ */
/* 舱内视角：跟随相机，挂 scene 根层                                     */
/* ------------------------------------------------------------------ */
export function ElevatorRideCabin() {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera
  const outer = useRef<THREE.Group>(null)
  const inner = useRef<THREE.Group>(null)

  const z = -1.8
  // 内收 12%：过场期间 FOV 会被 ElevatorRide 动态改写，留出余量保证四边框稳定入画
  const rawH = Math.tan(THREE.MathUtils.degToRad((camera.fov || 50) / 2)) * Math.abs(z)
  const halfH = rawH * 0.88
  const halfW = rawH * (camera.aspect || 1.6) * 0.88

  useFrame((s) => {
    if (!outer.current || !inner.current) return
    // 相机可能挂在玩家 Group / scene 等不同父级，只 copy 局部 position+quaternion
    // 会漏掉父级变换，导致舱体框架整体跑出视野。直接对齐世界矩阵最可靠。
    camera.updateMatrixWorld()
    outer.current.matrix.copy(camera.matrixWorld)
    outer.current.matrixWorldNeedsUpdate = true
    const p = rideProgress(s.clock.elapsedTime)
    // 低速轻微震动：离站/加速段最明显，进入轨道后收敛
    const amp = 0.0035 * (1 - p * 0.75)
    const t = s.clock.elapsedTime
    inner.current.position.set(
      Math.sin(t * 21.3) * amp,
      Math.sin(t * 17.9) * amp * 1.4,
      0,
    )
  })

  // 舱框收细：旧版 0.115 梁宽 + 0.036 竖梃在 16:9 下吃掉近三成画面，远景地球被切成窄条
  const beam = 0.072
  // 舱内框架位于相机前 1.8 单位，场景方向光/环境光照不到；用 basic 自发光材质
  // 保证在纯黑太空背景下轮廓稳定可读，不依赖任何外部光源。
  const frameMat = () => (
    <meshBasicMaterial color="#5e8796" side={THREE.DoubleSide} toneMapped={false} />
  )

  return (
    <group ref={outer} matrixAutoUpdate={false}>
      <group ref={inner}>
        {/* 舷窗四边框 */}
        <mesh position={[-halfW + beam / 2, 0, z]}>
          <boxGeometry args={[beam, halfH * 2, beam]} />
          {frameMat()}
        </mesh>
        <mesh position={[halfW - beam / 2, 0, z]}>
          <boxGeometry args={[beam, halfH * 2, beam]} />
          {frameMat()}
        </mesh>
        <mesh position={[0, halfH - beam / 2, z]}>
          <boxGeometry args={[halfW * 2, beam, beam]} />
          {frameMat()}
        </mesh>
        <mesh position={[0, -halfH + beam / 2, z]}>
          <boxGeometry args={[halfW * 2, beam, beam]} />
          {frameMat()}
        </mesh>

        {/* 两根竖梃：把舷窗分成三块，强化「舱内」构图 */}
        {[-1, 1].map((sign) => (
          <mesh key={sign} position={[sign * halfW * 0.34, 0, z]}>
            <boxGeometry args={[0.022, halfH * 2, 0.05]} />
            <meshBasicMaterial color="#416878" side={THREE.DoubleSide} toneMapped={false} />
          </mesh>
        ))}

        {/* 内缘青色灯带（加粗，暗背景下勾出舱体轮廓） */}
        <mesh position={[-halfW + beam, 0, z + 0.05]}>
          <boxGeometry args={[0.014, halfH * 1.94, 0.014]} />
          <GlowMat opacity={0.95} />
        </mesh>
        <mesh position={[halfW - beam, 0, z + 0.05]}>
          <boxGeometry args={[0.014, halfH * 1.94, 0.014]} />
          <GlowMat opacity={0.95} />
        </mesh>
        <mesh position={[0, halfH - beam, z + 0.05]}>
          <boxGeometry args={[halfW * 1.94, 0.015, 0.015]} />
          <GlowMat opacity={0.8} />
        </mesh>
        <mesh position={[0, -halfH + beam, z + 0.05]}>
          <boxGeometry args={[halfW * 1.94, 0.015, 0.015]} />
          <GlowMat color={WARM} opacity={0.55} />
        </mesh>

        {/* 底部控制台剪影 + 仪表光带 */}
        <mesh position={[0, -halfH + 0.17, z + 0.12]}>
          <boxGeometry args={[halfW * 1.5, 0.28, 0.3]} />
          <meshBasicMaterial color="#24404c" toneMapped={false} />
        </mesh>
        <mesh position={[0, -halfH + 0.3, z + 0.28]}>
          <boxGeometry args={[halfW * 1.28, 0.014, 0.014]} />
          <GlowMat color={WARM} opacity={0.8} />
        </mesh>

        {/* 顶部状态灯 */}
        {[-0.24, 0, 0.24].map((dx, i) => (
          <mesh key={dx} position={[dx, halfH - 0.16, z + 0.06]}>
            <sphereGeometry args={[0.016, 8, 8]} />
            <GlowMat color={i === 2 ? WARM : CYAN} opacity={0.9} />
          </mesh>
        ))}
      </group>
    </group>
  )
}

export default ElevatorRideWorld
