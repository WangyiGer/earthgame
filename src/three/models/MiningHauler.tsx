/**
 * MiningHauler —— 自动运矿车（代码原生，非 GLB）
 * =================================================================
 * 原文件丢失。LunaMiningDistrict 每帧把车放到 CARRIER_PATH 上，
 * 车体局部 +Z 为车头方向，矿斗挂在 z ≈ -1.55（由调用方另加），
 * 因此本组件只造"底盘 + 驾驶室 + 六轮 + 灯"。
 *
 * 世界尺度按月面 1:1 米制：车长 ~5.2 m、宽 ~2.6 m、轮径 1.5 m。
 * rolling 为 true 时按 rollSpeed 转轮；静止时轮子不动但转向灯仍闪。
 *
 * 阶段 BA（试玩修复）· 外观升级
 * ----------------------------------------------------------------
 * 试玩第一人称里这台车原本是一整块「纯白盒子 + 棕色多面体矿块」，
 * 与旁边带 PBR 贴图的轮斗挖掘机 / 储运站放在一起像占位白模。本次补：
 *   · 双色涂装：底漆浅灰 + 侧腰深色警示带 + 车头/车尾橙色斜纹保险杠；
 *   · 驾驶室：防滚架（4 立柱 + 顶部纵梁 / 横梁）、侧窗条、A 柱后视镜、
 *     排气管 ×2、侧梯踏步、车顶灯排（琥珀 + 白）；
 *   · 矿斗：四面挡板围成敞口斗（矿块由调用方挂在斗内 y 2.35）；
 *   · 行走部：每轮外侧轮毂盖 + 轮拱挡泥板；
 *   · 车尾：红色尾灯 ×2 + 橙色反光条。
 *
 * 阶段 BT（draw call 合并）· 静态件按材质桶合并
 * ----------------------------------------------------------------
 * 原实现每个小件都是独立 <mesh> + 独立内联 material → 单车 64 mesh / 64 个材质实例
 * = 64 次 draw call（两辆车 128 次，却只有 2,756 个三角形）。
 * 现在把不动的件（底盘 / 驾驶室 / 防滚架 / 矿斗 / 轮毂盖…）按「材质桶」写进
 * 模块级共享几何（mergeGeometries 合并：8 个桶 = 8 个 mesh），全场景两辆车共用同一份几何；
 * 仍然动态的件保持独立 mesh：6 只轮子（useFrame 转，共用 1 个材质）、信标灯（emissive 呼吸）。
 * 单车 64 → 15 mesh / 10 个材质；两辆车 128 → 30 次 draw call，外观与几何逐件等价
 * （件的位置/尺寸/旋转与原 JSX 一一对应，仅把同色小件的 roughness/metalness 取中值统一）。
 *
 * 阶段 BW（draw call 收尾）· 六轮改 InstancedMesh
 * ----------------------------------------------------------------
 * 6 只轮子同几何同材质同相位自转 → 1 个 InstancedMesh（每帧写 6 个实例矩阵，绕 X 自转 + 轮轴 Y→X），
 * 单车 15 → 10 mesh（两辆同屏 30 → 20），外观与转速不变。
 *
 * 阶段 BY（采矿区渲染热点）· 车队级实例化 HaulerFleet
 * ----------------------------------------------------------------
 * CarrierRig 每辆车各自 10 mesh + 独立材质实例 ×N 辆（默认 2 辆 = 20 mesh / 24 材质 / 12 投影件，
 * 默认 2 辆 = 20 mesh / 24 材质 / 12 投影件，封顶 3 辆 = 30 mesh）。车辆之间只差「整车变换 + 轮转相位（同相）+ 矿斗载/空」，
 * 共享同一套母版几何 → 车队级实例化：
 *   · 8 个静态材质桶 + 琥珀信标：各 1 个 InstancedMesh（实例 = 车数 ≤ 3，矩阵 = 底盘颠簸矩阵）
 *   · 六轮：1 个 InstancedMesh（实例 = 车数 × 6）
 *   · 矿斗：1 个 InstancedMesh（回程空载时缩放 0.0001 隐藏，与原 visible=false 等价）
 *   · 每车 26 粒扬尘 → 合 1 个 Points（n × 26 粒，世界坐标由整车矩阵变换）
 * 两辆车 20 mesh → 10 InstancedMesh + 1 Points；投影件 12 → 7；材质 24 → 12。
 * 路径改为环形闭合 5 点（补回「中继 → 装矿点」回程段，原路径每圈瞬移 14 m）；
 * 载矿判定由 `si % 2 === 0` 改为「前半圈（去程）载矿」，与注释「去程载矿、回程空载」一致。
 * 视锥剔除：实例矩阵每帧移动，three 默认的 InstancedMesh 包围球只算一次会过期 → 给 11 个实例网格
 * 与扬尘几何挂「环路包络球」（覆盖整条环路 + 9 m 余量），矿区在镜头外时整队被剔除（不照发 draw call）。
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { walkGroundLuna } from '../terrainMath'

const ARMOR = '#c6ccd3'
const ARMOR_DARK = '#8e969f'
const DARK = '#2b3640'
const STEEL = '#59636e'
const ORANGE = '#d9622c'
const GLASS = '#9fd9ef'
const TYRE = '#1b2229'
const TAIL = '#ff5a3c'
const WARM = '#fff6dd'

type V3 = [number, number, number]

/** 先按欧拉角（X→Y→Z 单轴/顺序与 mergedBoxes 一致）旋转，再平移到 p */
function place<T extends THREE.BufferGeometry>(g: T, p: V3, r?: V3): T {
  if (r) {
    if (r[0]) g.rotateX(r[0])
    if (r[1]) g.rotateY(r[1])
    if (r[2]) g.rotateZ(r[2])
  }
  g.translate(p[0], p[1], p[2])
  return g
}
const box = (s: V3, p: V3, r?: V3) => place(new THREE.BoxGeometry(s[0], s[1], s[2]), p, r)
const cyl = (rTop: number, rBot: number, h: number, seg: number, p: V3, r?: V3) => place(new THREE.CylinderGeometry(rTop, rBot, h, seg), p, r)

function mergeBucket(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const merged = mergeGeometries(geos, false)
  geos.forEach((g) => g.dispose())
  return merged ?? new THREE.BoxGeometry(0.01, 0.01, 0.01)
}

type HaulerGeos = {
  dark: THREE.BufferGeometry
  steel: THREE.BufferGeometry
  orange: THREE.BufferGeometry
  armor: THREE.BufferGeometry
  armorDark: THREE.BufferGeometry
  glass: THREE.BufferGeometry
  tail: THREE.BufferGeometry
  warm: THREE.BufferGeometry
}

const WHEEL_Z = [-1.65, 0, 1.65]
const WHEEL_X = [-1.18, 1.18]
const WHEEL_Y = 0.75
const WHEEL_COUNT = WHEEL_Z.length * WHEEL_X.length

/**
 * 静态件几何（局部坐标，底盘中心为原点）——按材质桶合并。
 * 模块级缓存：同屏多辆车共用同一份 BufferGeometry，不再每车各建 64 份。
 */
let geosCache: HaulerGeos | null = null
function getHaulerGeos(): HaulerGeos {
  if (geosCache) return geosCache
  /* ---- DARK #2b3640：底盘 / 保险杠 / 腰线 / 防滚架 / 灯罩 / 后视镜 / 天线 / 加强筋 ---- */
  const dark: THREE.BufferGeometry[] = [
    box([2.3, 0.28, 4.4], [0, 0.78, 0]), // 底盘大梁
    box([2.5, 0.34, 0.24], [0, 0.72, 2.44]), // 前保险杠
    box([2.5, 0.34, 0.24], [0, 0.72, -2.44]), // 后保险杠
    // 侧腰深色警示带 ×2
    box([0.03, 0.2, 1.5], [-1.115, 1.3, 1.5]),
    box([0.03, 0.2, 1.5], [1.115, 1.3, 1.5]),
    box([2.24, 0.08, 0.22], [0, 2.13, 2.3]), // 风挡雨眉
    // 防滚架：4 立柱 + 2 纵梁
    cyl(0.045, 0.045, 0.34, 6, [-0.92, 2.32, 0.86]),
    cyl(0.045, 0.045, 0.34, 6, [0.92, 2.32, 0.86]),
    cyl(0.045, 0.045, 0.34, 6, [-0.92, 2.32, 2.02]),
    cyl(0.045, 0.045, 0.34, 6, [0.92, 2.32, 2.02]),
    cyl(0.045, 0.045, 1.3, 6, [-0.92, 2.48, 1.44], [Math.PI / 2, 0, 0]),
    cyl(0.045, 0.045, 1.3, 6, [0.92, 2.48, 1.44], [Math.PI / 2, 0, 0]),
    // 前大灯灯罩 ×2
    box([0.3, 0.2, 0.08], [-0.78, 1.62, 2.28]),
    box([0.3, 0.2, 0.08], [0.78, 1.62, 2.28]),
    // 后视镜：摇臂 + 镜体 ×2
    box([0.03, 0.28, 0.04], [-1.24, 1.82, 2.18]),
    box([0.03, 0.28, 0.04], [1.24, 1.82, 2.18]),
    box([0.14, 0.22, 0.04], [-1.33, 1.98, 2.18]),
    box([0.14, 0.22, 0.04], [1.33, 1.98, 2.18]),
    cyl(0.025, 0.04, 1.1, 6, [-0.9, 2.1, 0.95], [0, 0, 0.18]), // 天线
    // 后闸板加强筋 ×3
    box([0.1, 0.62, 0.06], [-0.72, 1.82, -2.385]),
    box([0.1, 0.62, 0.06], [0, 1.82, -2.385]),
    box([0.1, 0.62, 0.06], [0.72, 1.82, -2.385]),
  ]
  /* ---- STEEL #59636e：裙板 / 横梁 / 排气管 / 侧梯 / 轮毂盖 ---- */
  const steel: THREE.BufferGeometry[] = [
    box([2.36, 0.18, 3.0], [0, 0.72, 0]), // 两侧裙板
    // 防滚架顶部横梁 ×3
    cyl(0.04, 0.04, 1.88, 6, [0, 2.48, 1.0], [0, 0, Math.PI / 2]),
    cyl(0.04, 0.04, 1.88, 6, [0, 2.48, 1.5], [0, 0, Math.PI / 2]),
    cyl(0.04, 0.04, 1.88, 6, [0, 2.48, 1.95], [0, 0, Math.PI / 2]),
    // 排气管 ×2
    cyl(0.07, 0.085, 1.0, 8, [-0.82, 1.95, 0.66]),
    cyl(0.07, 0.085, 1.0, 8, [0.82, 1.95, 0.66]),
    // 驾驶室侧梯 3 级踏步
    box([0.1, 0.04, 0.46], [-1.17, 1.2, 1.28]),
    box([0.1, 0.04, 0.46], [-1.17, 1.45, 1.28]),
    box([0.1, 0.04, 0.46], [-1.17, 1.7, 1.28]),
  ]
  // 轮毂盖 ×6（不随轮转的静态装饰）
  for (const z of WHEEL_Z) {
    for (const x of [-1.41, 1.41]) {
      steel.push(cyl(0.3, 0.34, 0.08, 10, [x, 0.75, z], [0, 0, Math.PI / 2]))
    }
  }
  /* ---- ORANGE #d9622c：保险杠斜纹 ×2 / 驾驶室腰线 / 矿斗底板 ---- */
  const orange: THREE.BufferGeometry[] = [
    box([2.2, 0.16, 0.03], [0, 0.72, 2.57]),
    box([2.2, 0.16, 0.03], [0, 0.72, -2.57]),
    box([2.24, 0.12, 1.54], [0, 1.05, 1.5]),
    box([2.44, 0.1, 2.04], [0, 1.06, -1.35]),
  ]
  /* ---- ARMOR #c6ccd3：驾驶室 / 矿斗底座 / 后闸板 ---- */
  const armor: THREE.BufferGeometry[] = [
    box([2.2, 1.25, 1.5], [0, 1.55, 1.5]), // 驾驶室
    box([2.4, 0.5, 2.0], [0, 1.28, -1.35]), // 矿斗底座
    box([2.28, 0.64, 0.1], [0, 1.82, -2.32]), // 后闸板
  ]
  /* ---- ARMOR_DARK #8e969f：挡泥板 ×2 / 矿斗侧板 ×2 / 前挡板 ---- */
  const armorDark: THREE.BufferGeometry[] = [
    box([0.52, 0.1, 1.5], [-1.2, 1.56, 1.66]),
    box([0.52, 0.1, 1.5], [1.2, 1.56, 1.66]),
    // 左右挡板上沿略外张（旋转方向与原实现一致：sign(x) * -0.14）
    box([0.08, 0.56, 1.96], [-1.12, 1.78, -1.35], [0, 0, 0.14]),
    box([0.08, 0.56, 1.96], [1.12, 1.78, -1.35], [0, 0, -0.14]),
    box([2.28, 0.56, 0.08], [0, 1.78, -0.4]), // 前挡板（靠驾驶室）
  ]
  /* ---- GLASS #9fd9ef（透明）：侧窗 ×2 + 前风挡 ---- */
  const glass: THREE.BufferGeometry[] = [
    box([0.02, 0.42, 0.62], [-1.108, 1.8, 1.74]),
    box([0.02, 0.42, 0.62], [1.108, 1.8, 1.74]),
    place(new THREE.PlaneGeometry(1.9, 0.66), [0, 1.74, 2.265], [-0.1, 0, 0]),
  ]
  /* ---- TAIL 红色尾灯 ×2 / WARM 车顶灯排 + 前大灯灯芯 ×2 ---- */
  const tail: THREE.BufferGeometry[] = [box([0.34, 0.16, 0.06], [-0.84, 1.0, -2.47]), box([0.34, 0.16, 0.06], [0.84, 1.0, -2.47])]
  const warm: THREE.BufferGeometry[] = [
    box([1.3, 0.08, 0.1], [0, 2.34, 2.06]), // 车顶工作灯条
    box([0.24, 0.14, 0.02], [-0.78, 1.62, 2.325]), // 前大灯灯芯 ×2
    box([0.24, 0.14, 0.02], [0.78, 1.62, 2.325]),
  ]

  geosCache = {
    dark: mergeBucket(dark),
    steel: mergeBucket(steel),
    orange: mergeBucket(orange),
    armor: mergeBucket(armor),
    armorDark: mergeBucket(armorDark),
    glass: mergeBucket(glass),
    tail: mergeBucket(tail),
    warm: mergeBucket(warm),
  }
  return geosCache
}

const noRay = () => null

export default function MiningHauler({
  rolling = true,
  rollSpeed = 2.2,
}: {
  rolling?: boolean
  rollSpeed?: number
}) {
  // §BW：六轮由 6 个独立 mesh 改为 1 个 InstancedMesh（共用轮几何 + 轮胎材质，每帧只更新 6 个实例矩阵）
  const wheelRef = useRef<THREE.InstancedMesh>(null)
  const wheelAngle = useRef(0)
  const dummy = useMemo(() => new THREE.Object3D(), [])
  const beacon = useRef<THREE.MeshStandardMaterial>(null)
  const chassis = useRef<THREE.Group>(null)
  const geos = useMemo(getHaulerGeos, [])
  const wheelGeo = useMemo(() => new THREE.CylinderGeometry(0.75, 0.75, 0.42, 14), [])
  const wheelMat = useMemo(() => new THREE.MeshStandardMaterial({ color: TYRE, roughness: 0.9, metalness: 0.1 }), [])
  useEffect(
    () => () => {
      wheelGeo.dispose()
      wheelMat.dispose()
    },
    [wheelGeo, wheelMat],
  )

  const writeWheels = useCallback(() => {
    const mesh = wheelRef.current
    if (!mesh) return
    const a = wheelAngle.current
    // 原实现：mesh.rotation = Euler(angle, 0, π/2, 'XYZ')（先把轮轴从 Y 转到 X，再绕 X 自转）
    for (let row = 0; row < WHEEL_Z.length; row++) {
      for (let side = 0; side < WHEEL_X.length; side++) {
        dummy.position.set(WHEEL_X[side], WHEEL_Y, WHEEL_Z[row])
        dummy.rotation.set(a, 0, Math.PI / 2)
        dummy.updateMatrix()
        mesh.setMatrixAt(row * WHEEL_X.length + side, dummy.matrix)
      }
    }
    mesh.instanceMatrix.needsUpdate = true
  }, [dummy])

  useLayoutEffect(() => {
    writeWheels()
    // 实例分散在 ±1.18 / ±1.65：先按初始矩阵算好包围球，避免首帧按单位几何半径误剔除
    wheelRef.current?.computeBoundingSphere()
  }, [writeWheels])

  useFrame((state, dt) => {
    if (rolling) {
      wheelAngle.current += rollSpeed * dt
      writeWheels()
    }
    if (beacon.current) {
      beacon.current.emissiveIntensity = 0.4 + Math.sin(state.clock.elapsedTime * 3.2) * 0.3
    }
    // 悬挂轻微颠簸，让车"有重量"
    if (chassis.current) {
      chassis.current.position.y = 0.06 + Math.sin(state.clock.elapsedTime * 2.1) * 0.012
    }
  })

  return (
    <group name="mining-hauler">
      {/* ============ 静态件：8 个材质桶各 1 个 merged mesh ============ */}
      <group ref={chassis}>
        <mesh geometry={geos.dark} castShadow raycast={noRay}>
          <meshStandardMaterial color={DARK} roughness={0.55} metalness={0.6} />
        </mesh>
        <mesh geometry={geos.steel} castShadow raycast={noRay}>
          <meshStandardMaterial color={STEEL} roughness={0.5} metalness={0.65} />
        </mesh>
        <mesh geometry={geos.orange} castShadow raycast={noRay}>
          <meshStandardMaterial color={ORANGE} roughness={0.55} metalness={0.3} />
        </mesh>
        <mesh geometry={geos.armor} castShadow raycast={noRay}>
          <meshStandardMaterial color={ARMOR} roughness={0.72} metalness={0.28} />
        </mesh>
        <mesh geometry={geos.armorDark} castShadow raycast={noRay}>
          <meshStandardMaterial color={ARMOR_DARK} roughness={0.72} metalness={0.3} />
        </mesh>
        <mesh geometry={geos.tail} raycast={noRay}>
          <meshStandardMaterial color={TAIL} emissive="#ff3b1f" emissiveIntensity={0.85} roughness={0.4} />
        </mesh>
        <mesh geometry={geos.warm} raycast={noRay}>
          <meshStandardMaterial color={WARM} emissive="#ffedc2" emissiveIntensity={0.85} />
        </mesh>
        {/* 琥珀信标（emissive 呼吸动画 → 独立材质） */}
        <mesh position={[0, 2.26, 1.24]} raycast={noRay}>
          <cylinderGeometry args={[0.1, 0.1, 0.12, 10]} />
          <meshStandardMaterial ref={beacon} color={ORANGE} emissive={ORANGE} emissiveIntensity={0.6} />
        </mesh>
        {/* 透明玻璃单独一个桶（不投影，避免透明件写阴影贴图；放在 chassis 内随悬挂同起落） */}
        <mesh geometry={geos.glass} raycast={noRay}>
          <meshStandardMaterial color={GLASS} roughness={0.18} metalness={0.15} transparent opacity={0.6} />
        </mesh>
      </group>

      {/* ============ 六轮：三轴 × 双侧，轮轴沿 X（InstancedMesh 1 次 draw call，每帧原地自转） ============ */}
      <instancedMesh ref={wheelRef} args={[wheelGeo, wheelMat, WHEEL_COUNT]} castShadow raycast={noRay} />
    </group>
  )
}

/* ================================================================== *
 * §BY 运矿车队（实例化）
 * ================================================================== */

/** 车队实例槽位上限（与 LunaMiningDistrict 的 MAX_CARRIERS 一致）：一次分配，按 count 截断绘制 */
export const MAX_HAULERS = 3

/** 矿斗局部落点（车体局部坐标：车头 +Z，矿斗在驾驶室后方 z = -1.55） */
const ORE_OFFSET: V3 = [0, 2.35, -1.55]

/** 车队共享几何（模块级常量）：六轮 / 信标（已烘焙底盘偏移 0,2.26,1.24）/ 矿斗 */
const FLEET_WHEEL_GEO = new THREE.CylinderGeometry(0.75, 0.75, 0.42, 14)
const FLEET_BEACON_GEO = new THREE.CylinderGeometry(0.1, 0.1, 0.12, 10).translate(0, 2.26, 1.24)
const FLEET_ORE_GEO = new THREE.DodecahedronGeometry(0.95, 1)

/** 扬尘参数：与 DustTrail 默认值一致（26 粒 / 锚点 [0,0.4,-5.2] / -Z 漂移 / 寿命 2.2s） */
const DUST_COUNT = 26
const DUST_ANCHOR: V3 = [0, 0.4, -5.2]
const DUST_DRIFT_Z = -1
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

export interface HaulerFleetProps {
  /** 环路顶点（世界坐标 [x,z] 折线，首尾相接成环；须为稳定引用，如 LUNA_MINING.carrierPath） */
  path: [number, number][]
  /** 车辆数（1..MAX_HAULERS） */
  count: number
  /** 环路速度（圈/秒，= carrierSpeed） */
  speed: number
  /** 矿斗缩放（= carrierLoad） */
  loadScale?: number
  /** 是否滚动轮子（默认 true） */
  rolling?: boolean
  /** 轮子角速度（rad/s，默认 2.2） */
  rollSpeed?: number
}

/**
 * 运矿车队（实例化）：复刻 `CarrierRig` ×N 的环路运动 / 悬挂颠簸 / 六轮自转 / 信标呼吸 / 扬尘尾迹。
 * 运动学与原实现逐帧一致：`t = (elapsed·speed + i/count) % 1`，逐段线性插值 + 0.15 系数平滑转向；
 * 去程（路径前半圈）载矿、回程空载；扬尘粒子相位从挂载起累加 dt。
 */
export function HaulerFleet({
  path,
  count,
  speed,
  loadScale = 1,
  rolling = true,
  rollSpeed = 2.2,
}: HaulerFleetProps) {
  const n = Math.min(MAX_HAULERS, Math.max(1, Math.floor(count)))
  const geos = useMemo(getHaulerGeos, [])
  /**
   * 环路包络球（车队组在原点，局部 = 世界）：挂到每个实例网格的 `boundingSphere` 与扬尘几何上，
   * 让 three 的视锥剔除对「每帧移动的实例矩阵」依然正确（默认的 InstancedMesh 包围球只算一次会过期）。
   * 不能图省事写 frustumCulled=false：那样矿区在镜头背后时也照发 12 次 draw call（实测 archivefar +8）。
   */
  const loopSphere = useMemo(() => {
    let x0 = Infinity
    let x1 = -Infinity
    let z0 = Infinity
    let z1 = -Infinity
    let y0 = Infinity
    let y1 = -Infinity
    for (const [x, z] of path) {
      x0 = Math.min(x0, x)
      x1 = Math.max(x1, x)
      z0 = Math.min(z0, z)
      z1 = Math.max(z1, z)
      const y = walkGroundLuna(x, z)
      y0 = Math.min(y0, y)
      y1 = Math.max(y1, y)
    }
    const cx = (x0 + x1) / 2
    const cy = (y0 + y1) / 2
    const cz = (z0 + z1) / 2
    let r = 0
    for (const [x, z] of path) r = Math.max(r, Math.hypot(x - cx, z - cz))
    // 余量 9 m：车长 ±2.6 m + 扬尘尾迹最远伸出车尾 ~7.3 m + 地面起伏
    return new THREE.Sphere(new THREE.Vector3(cx, cy, cz), r + 9)
  }, [path])

  const darkRef = useRef<THREE.InstancedMesh>(null)
  const steelRef = useRef<THREE.InstancedMesh>(null)
  const orangeRef = useRef<THREE.InstancedMesh>(null)
  const armorRef = useRef<THREE.InstancedMesh>(null)
  const armorDarkRef = useRef<THREE.InstancedMesh>(null)
  const tailRef = useRef<THREE.InstancedMesh>(null)
  const warmRef = useRef<THREE.InstancedMesh>(null)
  const beaconRef = useRef<THREE.InstancedMesh>(null)
  const glassRef = useRef<THREE.InstancedMesh>(null)
  const wheelRef = useRef<THREE.InstancedMesh>(null)
  const oreRef = useRef<THREE.InstancedMesh>(null)
  const beaconMat = useRef<THREE.MeshStandardMaterial>(null)

  const tmp = useMemo(
    () => ({
      /** 整车矩阵（无悬挂颠簸：轮组 / 矿斗 / 扬尘用） */
      car: new THREE.Object3D(),
      /** 部件局部矩阵（底盘颠簸 / 单轮 / 矿斗缩放） */
      part: new THREE.Object3D(),
      mat: new THREE.Matrix4(),
      bases: Array.from({ length: MAX_HAULERS }, () => new THREE.Matrix4()),
      vec: new THREE.Vector3(),
    }),
    [],
  )
  /** 每辆车的平滑朝向（初值 0，与原 CarrierRig 的 g.rotation.y 初始值一致） */
  const rots = useRef<number[]>(Array.from({ length: MAX_HAULERS }, () => 0))
  const wheelAngle = useRef(0)
  const dustT = useRef(0)

  const dustGeo = useMemo(() => {
    const g = new THREE.BufferGeometry()
    const attr = new THREE.BufferAttribute(new Float32Array(MAX_HAULERS * DUST_COUNT * 3), 3)
    attr.setUsage(THREE.DynamicDrawUsage)
    g.setAttribute('position', attr)
    g.setDrawRange(0, 0)
    return g
  }, [])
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

  const writeFleet = useCallback(
    (elapsed: number, dt: number) => {
      const { car, part, mat, bases, vec } = tmp
      const segCount = Math.max(1, path.length - 1)
      if (rolling) wheelAngle.current += rollSpeed * dt
      const a = wheelAngle.current
      // 悬挂轻微颠簸（与原 chassis.position.y 同公式）——同相，所有车共用同一偏移
      const bob = 0.06 + Math.sin(elapsed * 2.1) * 0.012
      const statics = [
        darkRef.current,
        steelRef.current,
        orangeRef.current,
        armorRef.current,
        armorDarkRef.current,
        tailRef.current,
        warmRef.current,
        glassRef.current,
        beaconRef.current,
      ]
      const wheelMesh = wheelRef.current
      const oreMesh = oreRef.current

      for (let i = 0; i < n; i++) {
        // 复刻 CarrierRig：等相位沿环路推进
        const t = (elapsed * speed + i / Math.max(1, count)) % 1
        const fp = t * segCount
        const si = Math.min(segCount - 1, Math.floor(fp))
        const lt = fp - si
        const p0 = path[si]
        const p1 = path[si + 1]
        const x = p0[0] + (p1[0] - p0[0]) * lt
        const z = p0[1] + (p1[1] - p0[1]) * lt
        const y = walkGroundLuna(x, z)
        const heading = Math.atan2(p1[0] - p0[0], p1[1] - p0[1])
        // 平滑转向：cur + diff × 0.15（diff 归一到 [-π, π]）
        let diff = heading - rots.current[i]
        while (diff > Math.PI) diff -= Math.PI * 2
        while (diff < -Math.PI) diff += Math.PI * 2
        const rot = rots.current[i] + diff * 0.15
        rots.current[i] = rot

        car.position.set(x, y, z)
        car.rotation.set(0, rot, 0)
        car.scale.set(1, 1, 1)
        car.updateMatrix()
        bases[i].copy(car.matrix)

        // 静态桶 + 信标：挂底盘（随悬挂颠簸同起落）
        part.position.set(x, y + bob, z)
        part.rotation.set(0, rot, 0)
        part.scale.set(1, 1, 1)
        part.updateMatrix()
        for (const m of statics) m?.setMatrixAt(i, part.matrix)

        // 矿斗：去程（前半圈）载矿，回程缩放 0.0001 隐藏（不写 0 缩放，避免法线退化）
        const loaded = si * 2 < segCount
        part.position.set(ORE_OFFSET[0], ORE_OFFSET[1], ORE_OFFSET[2])
        part.rotation.set(0, 0, 0)
        part.scale.setScalar(loaded ? loadScale : 0.0001)
        part.updateMatrix()
        mat.multiplyMatrices(bases[i], part.matrix)
        oreMesh?.setMatrixAt(i, mat)

        // 六轮：整车矩阵 × 局部（三轴 × 双侧，Euler(a, 0, π/2) 绕 X 自转）
        for (let w = 0; w < WHEEL_COUNT; w++) {
          const row = Math.floor(w / WHEEL_X.length)
          const side = w % WHEEL_X.length
          part.position.set(WHEEL_X[side], WHEEL_Y, WHEEL_Z[row])
          part.rotation.set(a, 0, Math.PI / 2)
          part.scale.set(1, 1, 1)
          part.updateMatrix()
          mat.multiplyMatrices(bases[i], part.matrix)
          wheelMesh?.setMatrixAt(i * WHEEL_COUNT + w, mat)
        }
      }

      for (const m of statics) {
        if (!m) continue
        m.count = n
        m.instanceMatrix.needsUpdate = true
      }
      if (wheelMesh) {
        wheelMesh.count = n * WHEEL_COUNT
        wheelMesh.instanceMatrix.needsUpdate = true
      }
      if (oreMesh) {
        oreMesh.count = n
        oreMesh.instanceMatrix.needsUpdate = true
      }
      // 信标呼吸（原每车一个同公式材质，同相）→ 共享 1 个材质
      if (beaconMat.current) beaconMat.current.emissiveIntensity = 0.4 + Math.sin(elapsed * 3.2) * 0.3

      // 扬尘尾迹：n × 26 粒合成 1 个 Points（局部基准 + 漂移 → 整车矩阵变换到世界）
      dustT.current += dt
      const tt = dustT.current
      const attr = dustGeo.getAttribute('position') as THREE.BufferAttribute
      const arr = attr.array as Float32Array
      for (let i = 0; i < n; i++) {
        const B = bases[i]
        for (let p = 0; p < DUST_COUNT; p++) {
          const age = (tt + p * 0.13) % DUST_LIFE
          const k = age / DUST_LIFE
          const j = p * 3
          vec
            .set(DUST_BASE[j], DUST_BASE[j + 1] + 0.06 * Math.sin(tt * 2 + p), DUST_BASE[j + 2] + DUST_DRIFT_Z * k * 1.6)
            .applyMatrix4(B)
          const o = (i * DUST_COUNT + p) * 3
          arr[o] = vec.x
          arr[o + 1] = vec.y
          arr[o + 2] = vec.z
        }
      }
      attr.needsUpdate = true
      dustGeo.setDrawRange(0, n * DUST_COUNT)
    },
    [path, count, speed, loadScale, rolling, rollSpeed, n, tmp, dustGeo],
  )

  /** 初始矩阵 + 包络球：挂载即写，避免首帧车辆堆在原点 */
  useLayoutEffect(() => {
    const meshes = [
      darkRef.current,
      steelRef.current,
      orangeRef.current,
      armorRef.current,
      armorDarkRef.current,
      tailRef.current,
      warmRef.current,
      beaconRef.current,
      glassRef.current,
      wheelRef.current,
      oreRef.current,
    ]
    for (const m of meshes) if (m) m.boundingSphere = loopSphere
    dustGeo.boundingSphere = loopSphere
    writeFleet(0, 0)
  }, [writeFleet, loopSphere, dustGeo])

  useFrame((state, dt) => {
    writeFleet(state.clock.elapsedTime, dt)
  })

  return (
    <group name="mining-hauler">
      {/* ============ 静态材质桶 + 信标：各 1 个 InstancedMesh（实例 = 车数） ============ */}
      <instancedMesh ref={darkRef} args={[geos.dark, undefined, MAX_HAULERS]} castShadow raycast={noRay}>
        <meshStandardMaterial color={DARK} roughness={0.55} metalness={0.6} />
      </instancedMesh>
      <instancedMesh ref={steelRef} args={[geos.steel, undefined, MAX_HAULERS]} castShadow raycast={noRay}>
        <meshStandardMaterial color={STEEL} roughness={0.5} metalness={0.65} />
      </instancedMesh>
      <instancedMesh ref={orangeRef} args={[geos.orange, undefined, MAX_HAULERS]} castShadow raycast={noRay}>
        <meshStandardMaterial color={ORANGE} roughness={0.55} metalness={0.3} />
      </instancedMesh>
      <instancedMesh ref={armorRef} args={[geos.armor, undefined, MAX_HAULERS]} castShadow raycast={noRay}>
        <meshStandardMaterial color={ARMOR} roughness={0.72} metalness={0.28} />
      </instancedMesh>
      <instancedMesh ref={armorDarkRef} args={[geos.armorDark, undefined, MAX_HAULERS]} castShadow raycast={noRay}>
        <meshStandardMaterial color={ARMOR_DARK} roughness={0.72} metalness={0.3} />
      </instancedMesh>
      <instancedMesh ref={tailRef} args={[geos.tail, undefined, MAX_HAULERS]} raycast={noRay}>
        <meshStandardMaterial color={TAIL} emissive="#ff3b1f" emissiveIntensity={0.85} roughness={0.4} />
      </instancedMesh>
      <instancedMesh ref={warmRef} args={[geos.warm, undefined, MAX_HAULERS]} raycast={noRay}>
        <meshStandardMaterial color={WARM} emissive="#ffedc2" emissiveIntensity={0.85} />
      </instancedMesh>
      <instancedMesh ref={beaconRef} args={[FLEET_BEACON_GEO, undefined, MAX_HAULERS]} raycast={noRay}>
        <meshStandardMaterial ref={beaconMat} color={ORANGE} emissive={ORANGE} emissiveIntensity={0.6} />
      </instancedMesh>
      <instancedMesh ref={glassRef} args={[geos.glass, undefined, MAX_HAULERS]} raycast={noRay}>
        <meshStandardMaterial color={GLASS} roughness={0.18} metalness={0.15} transparent opacity={0.6} />
      </instancedMesh>

      {/* ============ 六轮（车数 × 6）+ 矿斗（车数） ============ */}
      <instancedMesh ref={wheelRef} args={[FLEET_WHEEL_GEO, undefined, MAX_HAULERS * WHEEL_COUNT]} castShadow raycast={noRay}>
        <meshStandardMaterial color={TYRE} roughness={0.9} metalness={0.1} />
      </instancedMesh>
      <instancedMesh ref={oreRef} args={[FLEET_ORE_GEO, undefined, MAX_HAULERS]} castShadow raycast={noRay}>
        <meshStandardMaterial color="#6e5940" metalness={0.15} roughness={0.92} />
      </instancedMesh>

      {/* ============ 车队扬尘尾迹：单车 26 粒 × 车数 → 1 个 Points ============ */}
      <points name="carrier-dust" geometry={dustGeo} material={dustMat} raycast={noRay} />
    </group>
  )
}