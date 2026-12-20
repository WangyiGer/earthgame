import { useCallback, useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { surface } from './materials/palette'
import { mergedBoxes, type BoxSpec } from './models/Greebles'
import { heightAt } from './terrainMath'

export interface TransportVehicleProps {
  /** 巡航圆半径（无 path 时生效） */
  radius?: number
  /** 角速度（无 path 时生效） */
  speed?: number
  scale?: number
  color?: string
  /** 起始相位（无 path 时 = 角度；path 模式下 = 弧长占比 phase/2π 的初始偏移） */
  phase?: number
  /**
   * AZ 总平面：闭环路径（世界坐标 [x,z] 折线，末点自动连回起点）。
   * 给出后沿路径按 `pathSpeed`（m/s）匀速巡航（环道含绕行段，弧长不均匀 → 必须按弧长参数化），
   * 忽略 radius/speed。数组引用须稳定（模块常量或 useMemo）。
   */
  path?: [number, number][]
  /** 路径巡航速度（m/s，默认 3.6） */
  pathSpeed?: number
}

/* ---------------- 母版静态几何（模块级共享：同材质合并成单 draw call） ---------------- */

/** 4 轴 × 2 侧 = 8 轮 */
const AXLES = [-1.12, -0.42, 0.34, 1.14]
const WHEEL_Z = [-0.65, 0.65]
const WHEEL_R = 0.34
const WHEEL_Y = WHEEL_R
const WHEEL_SPECS: [number, number][] = AXLES.flatMap((x) => WHEEL_Z.map((z) => [x, z] as [number, number]))
const WHEELS_PER_CAR = WHEEL_SPECS.length

const DARK_SPECS: BoxSpec[] = [
  // 大梁 + 底部裙边
  { p: [0, 0.5, 0], s: [3.06, 0.16, 1.16] },
  { p: [0, 0.34, -0.44], s: [2.78, 0.12, 0.14] },
  { p: [0, 0.34, 0.44], s: [2.78, 0.12, 0.14] },
  // 货柜主体（-X 为车尾）
  { p: [-0.35, 1.28, 0], s: [1.92, 1.06, 1.26] },
  // 驾驶舱顶檐 / 遮阳板
  { p: [1.56, 1.72, 0], s: [0.22, 0.05, 1.08] },
  // 尾部工具箱
  { p: [-1.45, 0.68, 0.34], s: [0.26, 0.28, 0.34] },
  { p: [-1.45, 0.68, -0.34], s: [0.26, 0.28, 0.34] },
]

const STEEL_SPECS: BoxSpec[] = [
  // 前后保险杠 + 侧踏板
  { p: [1.64, 0.5, 0], s: [0.18, 0.34, 1.3] },
  { p: [-1.62, 0.5, 0], s: [0.16, 0.3, 1.3] },
  { p: [0.9, 0.42, 0.7], s: [0.5, 0.06, 0.16] },
  { p: [0.9, 0.42, -0.7], s: [0.5, 0.06, 0.16] },
  // 货柜底架 / 顶盖 / 加强筋
  { p: [-0.35, 0.68, 0], s: [2.02, 0.18, 1.04] },
  { p: [-0.35, 1.84, 0], s: [1.98, 0.08, 1.32] },
  ...[-1.22, -0.86, -0.5, -0.14, 0.22, 0.58].flatMap((x) => [
    { p: [x, 1.28, 0.645] as [number, number, number], s: [0.07, 1.02, 0.04] as [number, number, number] },
    { p: [x, 1.28, -0.645] as [number, number, number], s: [0.07, 1.02, 0.04] as [number, number, number] },
  ]),
  // 货柜尾门 + 门闩
  { p: [-1.325, 1.28, 0], s: [0.05, 0.94, 1.1] },
  { p: [-1.355, 1.28, -0.26], s: [0.03, 0.86, 0.04] },
  { p: [-1.355, 1.28, 0.26], s: [0.03, 0.86, 0.04] },
  // 车顶行李架横梁
  { p: [-0.92, 1.9, 0.48], s: [0.05, 0.05, 0.32] },
  { p: [-0.92, 1.9, -0.48], s: [0.05, 0.05, 0.32] },
  { p: [-0.18, 1.9, 0.48], s: [0.05, 0.05, 0.32] },
  { p: [-0.18, 1.9, -0.48], s: [0.05, 0.05, 0.32] },
  { p: [-0.55, 1.9, 0.48], s: [0.9, 0.05, 0.05] },
  { p: [-0.55, 1.9, -0.48], s: [0.9, 0.05, 0.05] },
  // 车顶设备箱
  { p: [-0.9, 2.04, 0.28], s: [0.5, 0.26, 0.4] },
  { p: [-0.18, 2.02, -0.28], s: [0.68, 0.24, 0.36] },
  // 天线桅杆
  { p: [-1.02, 2.24, -0.42], s: [0.03, 0.62, 0.03] },
  // 驾驶舱下车体 / 上车体 / 格栅
  { p: [1.3, 1.0, 0], s: [0.84, 0.7, 1.12] },
  { p: [1.24, 1.52, 0], s: [0.68, 0.36, 1.02] },
  { p: [1.735, 0.98, 0], s: [0.04, 0.3, 0.68] },
  // 排气管（驾驶舱后侧两根）
  { p: [0.88, 1.62, 0.4], s: [0.08, 0.74, 0.08] },
  { p: [0.88, 1.62, -0.4], s: [0.08, 0.74, 0.08] },
  { p: [0.88, 2.0, 0.4], s: [0.12, 0.06, 0.12] },
  { p: [0.88, 2.0, -0.4], s: [0.12, 0.06, 0.12] },
  // 轮眉（4 轴 × 2 侧）
  ...AXLES.flatMap((x) => [
    { p: [x, 0.66, 0.68] as [number, number, number], s: [0.78, 0.09, 0.18] as [number, number, number] },
    { p: [x, 0.66, -0.68] as [number, number, number], s: [0.78, 0.09, 0.18] as [number, number, number] },
  ]),
  // 侧置燃油罐
  { p: [0.36, 0.66, 0.72], s: [0.62, 0.2, 0.2] },
  { p: [0.36, 0.66, -0.72], s: [0.62, 0.2, 0.2] },
]

const WARN_SPECS: BoxSpec[] = [
  // 前后保险杠警示条
  { p: [1.735, 0.48, 0], s: [0.035, 0.1, 1.2] },
  { p: [-1.705, 0.48, 0], s: [0.03, 0.09, 1.18] },
  // 货柜两侧橙色工程警示块
  ...[-1.08, 0.36].flatMap((x) => [
    { p: [x, 1.04, 0.665] as [number, number, number], s: [0.26, 0.14, 0.025] as [number, number, number] },
    { p: [x, 1.04, -0.665] as [number, number, number], s: [0.26, 0.14, 0.025] as [number, number, number] },
  ]),
  // 车顶警示灯条 + 排气管警示环
  { p: [1.2, 1.8, 0], s: [0.14, 0.06, 0.52] },
  { p: [0.88, 1.4, 0.4], s: [0.11, 0.08, 0.11] },
  { p: [0.88, 1.4, -0.4], s: [0.11, 0.08, 0.11] },
]

const SNOW_SPECS: BoxSpec[] = [
  // 车顶设备箱积雪
  { p: [-0.9, 2.19, 0.28], s: [0.52, 0.06, 0.42] },
  { p: [-0.18, 2.16, -0.28], s: [0.7, 0.06, 0.38] },
  // 货柜顶沿残雪
  { p: [-0.55, 1.9, 0.52], s: [1.5, 0.05, 0.18] },
  { p: [-0.55, 1.9, -0.52], s: [1.5, 0.05, 0.18] },
  // 驾驶舱顶残雪
  { p: [1.08, 1.74, 0], s: [0.34, 0.045, 0.78] },
]

const GLASS_SPECS: BoxSpec[] = [
  // 前挡风玻璃（前倾）
  { p: [1.6, 1.5, 0], s: [0.05, 0.36, 0.88], r: [0, 0, -0.2] },
  // 侧窗
  { p: [1.3, 1.5, 0.525], s: [0.44, 0.24, 0.03] },
  { p: [1.3, 1.5, -0.525], s: [0.44, 0.24, 0.03] },
]

const GEO_DARK = mergedBoxes(DARK_SPECS)
const GEO_STEEL = mergedBoxes(STEEL_SPECS)
const GEO_WARN = mergedBoxes(WARN_SPECS)
const GEO_SNOW = mergedBoxes(SNOW_SPECS)
const GEO_GLASS = mergedBoxes(GLASS_SPECS)

/** 轮组几何：圆柱轴预旋转到 Z 轴，实例矩阵只需绕 Z 轴滚动 */
const TIRE_GEO = new THREE.CylinderGeometry(WHEEL_R, WHEEL_R, 0.26, 16).rotateX(Math.PI / 2)
const RIM_GEO = new THREE.CylinderGeometry(0.18, 0.18, 0.272, 12).rotateX(Math.PI / 2)
const HUB_GEO = new THREE.CylinderGeometry(0.065, 0.065, 0.288, 8).rotateX(Math.PI / 2)

const HEAD_SPECS: BoxSpec[] = [
  { p: [1.757, 1.0, 0.38], s: [0.025, 0.14, 0.16] },
  { p: [1.757, 1.0, -0.38], s: [0.025, 0.14, 0.16] },
]
const TAIL_SPECS: BoxSpec[] = [
  { p: [-1.65, 0.88, 0.44], s: [0.025, 0.1, 0.14] },
  { p: [-1.65, 0.88, -0.44], s: [0.025, 0.1, 0.14] },
  // §BX：车顶红色航灯并入尾灯桶（原为独立 0.05³ 小方块、颜色 #ff4a3a，统一为尾灯红 #ff3b30）
  { p: [-1.02, 2.58, -0.42], s: [0.05, 0.05, 0.05] },
]
const GEO_HEAD = mergedBoxes(HEAD_SPECS)
const GEO_TAIL = mergedBoxes(TAIL_SPECS)

/* ---------------- §BX 车队实例化 ---------------- */

/** 扬尘粒子参数：与 DustTrail 默认值一致（26 粒 / 锚点 [-1.72,0.22,0] / -X 漂移） */
const DUST_COUNT = 26
const DUST_ANCHOR: [number, number, number] = [-1.72, 0.22, 0]
const DUST_DRIFT_X = -1
const DUST_LIFE = 2.2

const dustRnd = (i: number, k: number) => {
  const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453
  return v - Math.floor(v) - 0.5
}
/** 每辆车 26 粒的局部基准坐标（模块级：与挂载时刻无关的确定性分布） */
const DUST_BASE = (() => {
  const a = new Float32Array(DUST_COUNT * 3)
  for (let i = 0; i < DUST_COUNT; i++) {
    a[i * 3] = DUST_ANCHOR[0] + dustRnd(i, 1) * 0.9
    a[i * 3 + 1] = DUST_ANCHOR[1] + dustRnd(i, 2) * 0.5
    a[i * 3 + 2] = DUST_ANCHOR[2] + dustRnd(i, 3) * 0.9
  }
  return a
})()

interface FleetCar {
  track: { cum: number[]; total: number } | null
  path: [number, number][] | null
  pathSpeed: number
  radius: number
  speed: number
  scale: number
  phase: number
  color: string
}

function buildTrack(path: [number, number][] | undefined) {
  if (!path || path.length < 2) return null
  const cum: number[] = [0]
  for (let i = 0; i < path.length; i++) {
    const a = path[i]
    const b = path[(i + 1) % path.length]
    cum.push(cum[i] + Math.hypot(b[0] - a[0], b[1] - a[1]))
  }
  return { cum, total: cum[path.length] }
}

export interface TransportFleetProps {
  /** 车队配置（数组引用须稳定，如模块级常量） */
  vehicles: TransportVehicleProps[]
}

/**
 * §BX UEG 重型运载车队（实例化）。
 * ------------------------------------------------------------------
 * 原实现 4 辆车各自 11 mesh（5 静态桶 + 头灯 / 尾灯 / 车顶航灯 + 3 组轮子 InstancedMesh）
 * + 1 个 DustTrail Points = 4 × 12 = 48 次 draw call、28+ 个重复材质实例。
 * 车辆之间只差「整车变换 + 轮组自转相位」，共享同一套母版几何 → 车队级实例化：
 *   · 7 个静态材质桶：每桶 1 个 InstancedMesh（实例 = 车数 4）
 *   · 轮胎 / 轮毂 / 橙色轮心：各 1 个 InstancedMesh（实例 = 车数 × 8 轮 = 32）
 *   · 4 条扬尘尾迹合成 1 个 Points（4 × 26 = 104 粒，世界坐标由整车矩阵变换）
 * 每帧只写实例矩阵（4 + 32×3 组），不再有独立车的 Group / 材质。
 */
export function TransportFleet({ vehicles }: TransportFleetProps) {
  const n = vehicles.length
  const wheelTotal = n * WHEELS_PER_CAR

  const cfg = useMemo<FleetCar[]>(
    () =>
      vehicles.map((v) => {
        const track = buildTrack(v.path)
        return {
          track,
          path: track ? v.path! : null,
          pathSpeed: v.pathSpeed ?? 3.6,
          radius: v.radius ?? 4,
          speed: v.speed ?? 0.3,
          scale: v.scale ?? 0.6,
          phase: v.phase ?? 0,
          color: v.color ?? '#ffd9a0',
        }
      }),
    [vehicles],
  )

  const dark = useRef<THREE.InstancedMesh>(null)
  const steel = useRef<THREE.InstancedMesh>(null)
  const warn = useRef<THREE.InstancedMesh>(null)
  const snow = useRef<THREE.InstancedMesh>(null)
  const glass = useRef<THREE.InstancedMesh>(null)
  const head = useRef<THREE.InstancedMesh>(null)
  const tail = useRef<THREE.InstancedMesh>(null)
  const tire = useRef<THREE.InstancedMesh>(null)
  const rim = useRef<THREE.InstancedMesh>(null)
  const hub = useRef<THREE.InstancedMesh>(null)
  const dust = useRef<THREE.Points>(null)

  /** 每帧写矩阵时复用的临时对象（不 new） */
  const tmp = useMemo(
    () => ({
      car: new THREE.Object3D(),
      wheel: new THREE.Object3D(),
      mat: new THREE.Matrix4(),
      vec: new THREE.Vector3(),
      bases: Array.from({ length: Math.max(1, n) }, () => new THREE.Matrix4()),
      color: new THREE.Color(),
    }),
    [n],
  )
  const dustGeo = useMemo(() => {
    const g = new THREE.BufferGeometry()
    const pos = new Float32Array(Math.max(1, n) * DUST_COUNT * 3)
    const attr = new THREE.BufferAttribute(pos, 3)
    attr.setUsage(THREE.DynamicDrawUsage)
    g.setAttribute('position', attr)
    return g
  }, [n])
  const dustMat = useMemo(
    () =>
      new THREE.PointsMaterial({
        color: '#cfd2d4',
        size: 0.26,
        transparent: true,
        opacity: 0.22 * 0.9,
        depthWrite: false,
        sizeAttenuation: true,
      }),
    [],
  )
  useEffect(
    () => () => {
      dustGeo.dispose()
      dustMat.dispose()
    },
    [dustGeo, dustMat],
  )

  const dustT = useRef(0)

  const writeFleet = useCallback(
    (elapsed: number, dt: number) => {
      const { car, wheel, mat, vec, bases } = tmp
      const statics = [dark, steel, warn, snow, glass, head, tail]
      for (let i = 0; i < n; i++) {
        const c = cfg[i]
        let x: number
        let z: number
        let heading: number
        let travel: number
        if (c.track && c.path) {
          // 路径模式（AZ 环道）：按弧长匀速——绕行段是折线，等角速度会让车在直段忽快忽慢
          const total = c.track.total || 1
          const dist = (((elapsed * c.pathSpeed + (c.phase / (Math.PI * 2)) * total) % total) + total) % total
          let k = 0
          while (k < c.path.length - 1 && c.track.cum[k + 1] <= dist) k++
          const a = c.path[k]
          const b = c.path[(k + 1) % c.path.length]
          const seg = c.track.cum[k + 1] - c.track.cum[k] || 1
          const lt = (dist - c.track.cum[k]) / seg
          x = a[0] + (b[0] - a[0]) * lt
          z = a[1] + (b[1] - a[1]) * lt
          // 车头 +X 指向行驶方向 (dx,dz)：Y 轴旋转 θ 后 +X → (cosθ, -sinθ) ⇒ θ = atan2(-dz, dx)
          heading = Math.atan2(-(b[1] - a[1]), b[0] - a[0])
          travel = elapsed * c.pathSpeed
        } else {
          const t = elapsed * c.speed + c.phase
          x = Math.cos(t) * c.radius
          z = Math.sin(t) * c.radius
          heading = Math.atan2(-Math.cos(t), -Math.sin(t))
          travel = elapsed * c.speed * c.radius
        }
        // 整车世界矩阵 = T(x, heightAt, z) · Ry(heading) · S(scale)
        car.position.set(x, heightAt(x, z), z)
        car.rotation.set(0, heading, 0)
        car.scale.setScalar(c.scale)
        car.updateMatrix()
        bases[i].copy(car.matrix)
        for (const r of statics) r.current?.setMatrixAt(i, car.matrix)

        // 轮组：整车矩阵 × 局部（4 轴 × 2 侧，绕 Z 轴滚动）
        const spin = -travel / WHEEL_R
        for (let w = 0; w < WHEELS_PER_CAR; w++) {
          const [wx, wz] = WHEEL_SPECS[w]
          wheel.position.set(wx, WHEEL_Y, wz)
          wheel.rotation.set(0, 0, spin)
          wheel.scale.set(1, 1, 1)
          wheel.updateMatrix()
          mat.multiplyMatrices(car.matrix, wheel.matrix)
          const idx = i * WHEELS_PER_CAR + w
          tire.current?.setMatrixAt(idx, mat)
          rim.current?.setMatrixAt(idx, mat)
          hub.current?.setMatrixAt(idx, mat)
        }
      }
      for (const r of statics) if (r.current) r.current.instanceMatrix.needsUpdate = true
      if (tire.current) tire.current.instanceMatrix.needsUpdate = true
      if (rim.current) rim.current.instanceMatrix.needsUpdate = true
      if (hub.current) hub.current.instanceMatrix.needsUpdate = true

      // 扬尘尾迹：单 Points 承载全部车辆的粒子（局部基准 → 整车矩阵变换到世界）
      dustT.current += dt
      const t = dustT.current
      const attr = dustGeo.getAttribute('position') as THREE.BufferAttribute
      const arr = attr.array as Float32Array
      for (let i = 0; i < n; i++) {
        const B = bases[i]
        for (let p = 0; p < DUST_COUNT; p++) {
          const age = (t + p * 0.13) % DUST_LIFE
          const k = age / DUST_LIFE
          const j = p * 3
          vec.set(
            DUST_BASE[j] + DUST_DRIFT_X * k * 1.6,
            DUST_BASE[j + 1] + 0.06 * Math.sin(t * 2 + p),
            DUST_BASE[j + 2],
          ).applyMatrix4(B)
          const o = (i * DUST_COUNT + p) * 3
          arr[o] = vec.x
          arr[o + 1] = vec.y
          arr[o + 2] = vec.z
        }
      }
      attr.needsUpdate = true
      dustGeo.computeBoundingSphere()
    },
    [cfg, n, tmp, dustGeo],
  )

  /** 初始矩阵 + 头灯实例色：挂载即写，避免首帧全部堆在原点 */
  useLayoutEffect(() => {
    writeFleet(0, 0)
    const m = head.current
    if (!m) return
    for (let i = 0; i < cfg.length; i++) m.setColorAt(i, tmp.color.set(cfg[i].color))
    if (m.instanceColor) m.instanceColor.needsUpdate = true
  }, [writeFleet, cfg, tmp])

  useFrame((state, dt) => {
    writeFleet(state.clock.elapsedTime, dt)
  })

  return (
    <group name="transport-fleet">
      {/* 深色结构 / 货柜主体 */}
      <instancedMesh ref={dark} args={[GEO_DARK, undefined, n]} castShadow receiveShadow frustumCulled={false} raycast={() => null}>
        <meshStandardMaterial {...surface('paintDark')} flatShading />
      </instancedMesh>
      {/* 钢构件：保险杠 / 加强筋 / 驾驶舱 / 设备箱 / 轮眉 */}
      <instancedMesh ref={steel} args={[GEO_STEEL, undefined, n]} castShadow receiveShadow frustumCulled={false} raycast={() => null}>
        <meshStandardMaterial {...surface('steelMid')} />
      </instancedMesh>
      {/* 橙色工程警示条 */}
      <instancedMesh ref={warn} args={[GEO_WARN, undefined, n]} frustumCulled={false} raycast={() => null}>
        <meshStandardMaterial color="#ff6a1a" emissive="#ff5a10" emissiveIntensity={0.55} roughness={0.5} metalness={0.35} />
      </instancedMesh>
      {/* 车顶与顶沿积雪 */}
      <instancedMesh ref={snow} args={[GEO_SNOW, undefined, n]} frustumCulled={false} raycast={() => null}>
        <meshStandardMaterial color="#dfeaf4" roughness={0.92} metalness={0.02} />
      </instancedMesh>
      {/* 车窗玻璃 */}
      <instancedMesh ref={glass} args={[GEO_GLASS, undefined, n]} frustumCulled={false} raycast={() => null}>
        <meshStandardMaterial color="#16344a" roughness={0.16} metalness={0.55} emissive="#0a2233" emissiveIntensity={0.4} />
      </instancedMesh>
      {/* 头灯（实例色 = 每车 color）/ 尾灯 + 车顶航灯 */}
      <instancedMesh ref={head} args={[GEO_HEAD, undefined, n]} frustumCulled={false} raycast={() => null}>
        <meshBasicMaterial color="#ffffff" />
      </instancedMesh>
      <instancedMesh ref={tail} args={[GEO_TAIL, undefined, n]} frustumCulled={false} raycast={() => null}>
        <meshBasicMaterial color="#ff3b30" />
      </instancedMesh>

      {/* 8 轮 × 车数：轮胎 + 金属轮毂 + 橙色轮心（3 draw calls） */}
      <instancedMesh ref={tire} args={[TIRE_GEO, undefined, wheelTotal]} castShadow frustumCulled={false} raycast={() => null}>
        <meshStandardMaterial {...surface('rubber')} />
      </instancedMesh>
      <instancedMesh ref={rim} args={[RIM_GEO, undefined, wheelTotal]} frustumCulled={false} raycast={() => null}>
        <meshStandardMaterial {...surface('metal')} />
      </instancedMesh>
      <instancedMesh ref={hub} args={[HUB_GEO, undefined, wheelTotal]} frustumCulled={false} raycast={() => null}>
        <meshStandardMaterial color="#ff7a22" emissive="#ff5a10" emissiveIntensity={0.3} roughness={0.5} metalness={0.4} />
      </instancedMesh>

      {/* 车队扬尘尾迹：旧 DustTrail ×4 合并为 1 个 Points（4 × 26 = 104 粒） */}
      <points ref={dust} name="transport-dust" geometry={dustGeo} material={dustMat} frustumCulled={false} raycast={() => null} />
    </group>
  )
}

/**
 * UEG 重型运载车（单车）—— 兼容入口：内部委托给 `TransportFleet`（单实例车队）。
 * 月面环道车队请直接使用 `TransportFleet`（一次挂 4 辆，共享实例化桶）。
 * 多轴巨型车头（4 轴 8 轮）+ 货柜加强筋/尾门 + 车顶设备箱与残雪 + 橙色工程警示条 +
 * 头灯/尾灯 + 车顶灯。静态件按材质合并几何；轮组用 InstancedMesh 并随行驶滚动。
 * 沿路径（或圆）巡航，车头始终朝前进方向。参考《流浪地球》运载车。
 */
export default function TransportVehicle(props: TransportVehicleProps) {
  const { radius, speed, scale, color, phase, path, pathSpeed } = props
  const vehicles = useMemo(
    () => [{ radius, speed, scale, color, phase, path, pathSpeed }],
    [radius, speed, scale, color, phase, path, pathSpeed],
  )
  return <TransportFleet vehicles={vehicles} />
}