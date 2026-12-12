import { useEffect, useLayoutEffect, useRef } from 'react'
import * as THREE from 'three'
import { useThree } from '@react-three/fiber'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'

/**
 * §200 方舟化加装（THE ARK ISS 原型改造）
 * ================================================================
 * 原型：《流浪地球2》方舟国际空间站镜头（用户提供的抖音截图）——
 * 多层同心环 + 放射辐条 + 环带密集舱段挂块 + 标志性金褐色板阵。
 * 领航员站体本体（SM_NavigatorStation.glb，2048 贴图）保持不动，
 * 本组件在其 group 空间内加装巨构元素，使外观与电影原型高度相似。
 *
 * 几何基准：环面在 XY 平面、对接塔沿 +Z、主环半径 15.08
 * （= ApproachTarget 的 approachStation group 空间，1 单位 = 10m）。
 * 挂载到其他空间时用 scale prop 等比缩放（基准 = 主环半径 15.08）。
 *
 * 红线 4：约 250 实例全部 InstancedMesh（10 draw call）；
 * 固定种子伪随机（mulberry32）保证 e2e 截图确定性；
 * 全体 raycast 关闭，不注册碰撞、不投影（不干扰对接 e2e 与暗舱签名）。
 */

/** 主环半径（游戏单位）= 301.61m × 0.1 ÷ 2 */
const R_MAIN = 15.08
/** 内环桁架半径 */
const R_INNER = 9.2
/** 板阵带主/副圈半径 */
const R_PANEL_A = 12.1
const R_PANEL_B = 13.3

/** 固定种子伪随机（确定性纪律：同种子 → 同布局 → e2e 截图可复现） */
function mulberry32(seed: number) {
  let a = seed
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** 布局填充器：useLayoutEffect 里逐实例 setMatrixAt + setColorAt（幂等，StrictMode 双跑安全） */
function useLayout(
  ref: React.RefObject<THREE.InstancedMesh | null>,
  count: number,
  build: (d: THREE.Object3D, c: THREE.Color, rnd: () => number, i: number) => void,
  seed = 199,
) {
  useLayoutEffect(() => {
    const m = ref.current
    if (!m) return
    const d = new THREE.Object3D()
    const c = new THREE.Color()
    const rnd = mulberry32(seed + count)
    for (let i = 0; i < count; i++) {
      d.position.set(0, 0, 0)
      d.rotation.set(0, 0, 0)
      d.scale.set(1, 1, 1)
      build(d, c, rnd, i)
      d.updateMatrix()
      m.setMatrixAt(i, d.matrix)
      m.setColorAt(i, c)
    }
    m.instanceMatrix.needsUpdate = true
    if (m.instanceColor) m.instanceColor.needsUpdate = true
  }, [ref, count, build, seed])
}

/** 方舟配色：银灰机体 / 深灰结构件 / 金褐板阵（与暖橙识别语言同族的做旧铜色） */
const SILVER = '#8892a0'
const DARK = '#3e4854'
const BRONZE = '#8a6636'
const BRONZE_D = '#6b4f2a'

/**
 * 内环居住舱段 ×56：沿内环桁架分布的方舟居住/设备舱（参考图内环 ≈ 主环 0.6 半径）。
 */
function InnerHabitats() {
  const ref = useRef<THREE.InstancedMesh>(null)
  const build = (d: THREE.Object3D, c: THREE.Color, rnd: () => number, i: number) => {
    const a = (i / 56) * Math.PI * 2
    const r = R_INNER + (rnd() - 0.5) * 0.9
    d.position.set(Math.cos(a) * r, Math.sin(a) * r, (rnd() - 0.5) * 0.8)
    d.rotation.z = a + Math.PI / 2 // 长边对齐切向
    d.scale.set(1.0 + rnd() * 0.9, 0.75, 0.55 + rnd() * 0.4)
    c.set(i % 9 === 4 ? '#9a7440' : i % 2 === 0 ? SILVER : DARK)
  }
  useLayout(ref, 56, build, 201)
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, 56]} raycast={() => null}>
      <boxGeometry args={[1, 1, 1]} />
      <meshStandardMaterial metalness={0.6} roughness={0.45} />
    </instancedMesh>
  )
}

/** 放射辐条 ×12：8 根塔基→内环 + 4 根塔基→主环（交错 45°），桁架主杆 + 节点球 */
function Spokes() {
  const rods = useRef<THREE.InstancedMesh>(null)
  const braces = useRef<THREE.InstancedMesh>(null)
  const hubs = useRef<THREE.InstancedMesh>(null)
  const SPOKE = [
    ...[0, 1, 2, 3, 4, 5, 6, 7].map((k) => ({ a: (k / 8) * Math.PI * 2, r: R_INNER })),
    ...[0, 1, 2, 3].map((k) => ({ a: (k / 4) * Math.PI * 2 + Math.PI / 8, r: R_MAIN })),
  ]
  const buildRod = (d: THREE.Object3D, c: THREE.Color, _rnd: () => number, i: number) => {
    const s = SPOKE[i]
    d.position.set(Math.cos(s.a) * (0.6 + s.r) / 2, Math.sin(s.a) * (0.6 + s.r) / 2, 0)
    d.rotation.set(0, 0, s.a - Math.PI / 2) // cylinder Y 轴 → 径向
    d.scale.set(1, s.r - 0.6, 1)
    c.set('#6e7884')
  }
  const buildBrace = (d: THREE.Object3D, c: THREE.Color, _rnd: () => number, i: number) => {
    // 斜撑 ×8：主杆角度偏移 0.09 rad，塔基→内环交叉读作桁架
    const s = SPOKE[i]
    const a2 = s.a + 0.09
    d.position.set(Math.cos(a2) * (0.6 + R_INNER) / 2, Math.sin(a2) * (0.6 + R_INNER) / 2, 0)
    d.rotation.set(0, 0, a2 - Math.PI / 2)
    d.scale.set(0.7, R_INNER - 0.6, 1)
    c.set('#78828e')
  }
  const buildHub = (d: THREE.Object3D, c: THREE.Color, _rnd: () => number, i: number) => {
    const s = SPOKE[i]
    d.position.set(Math.cos(s.a) * s.r, Math.sin(s.a) * s.r, 0)
    c.set('#7e8894')
  }
  useLayout(rods, 12, buildRod, 211)
  useLayout(braces, 8, buildBrace, 263)
  useLayout(hubs, 12, buildHub, 223)
  return (
    <>
      <instancedMesh ref={rods} args={[undefined, undefined, 12]} raycast={() => null}>
        <cylinderGeometry args={[0.11, 0.11, 1, 6]} />
        <meshStandardMaterial metalness={0.5} roughness={0.45} />
      </instancedMesh>
      <instancedMesh ref={braces} args={[undefined, undefined, 8]} raycast={() => null}>
        <cylinderGeometry args={[0.05, 0.05, 1, 5]} />
        <meshStandardMaterial metalness={0.55} roughness={0.45} />
      </instancedMesh>
      <instancedMesh ref={hubs} args={[undefined, undefined, 12]} raycast={() => null}>
        <sphereGeometry args={[0.24, 10, 8]} />
        <meshStandardMaterial metalness={0.5} roughness={0.45} />
      </instancedMesh>
    </>
  )
}

/**
 * 金褐板阵 ×48+36：方舟站的标志性视觉——内环与主环之间的环形太阳翼/散热板带，
 * 双圈错相分布，做旧铜色 + 微弱暖光（#ffb066 同族，emissive 0.05 不破坏夜景）。
 */
function Panels() {
  const a = useRef<THREE.InstancedMesh>(null)
  const b = useRef<THREE.InstancedMesh>(null)
  const buildA = (d: THREE.Object3D, c: THREE.Color, rnd: () => number, i: number) => {
    const ang = (i / 48) * Math.PI * 2
    d.position.set(Math.cos(ang) * R_PANEL_A, Math.sin(ang) * R_PANEL_A, (rnd() - 0.5) * 0.5)
    d.rotation.z = ang + Math.PI / 2
    d.rotation.x = (rnd() - 0.5) * 0.3 // 板阵活动叶：微倾读作可调角度
    d.scale.set(2.2, 1, 0.9)
    c.set(i % 2 === 0 ? BRONZE : BRONZE_D)
  }
  const buildB = (d: THREE.Object3D, c: THREE.Color, rnd: () => number, i: number) => {
    const ang = (i / 36) * Math.PI * 2 + Math.PI / 36
    d.position.set(Math.cos(ang) * R_PANEL_B, Math.sin(ang) * R_PANEL_B, (rnd() - 0.5) * 0.4)
    d.rotation.z = ang + Math.PI / 2
    d.rotation.x = (rnd() - 0.5) * 0.25
    d.scale.set(1.3, 1, 0.75)
    c.set(i % 3 === 1 ? '#6e5330' : '#8a6a3c')
  }
  useLayout(a, 48, buildA, 227)
  useLayout(b, 36, buildB, 233)
  return (
    <>
      <instancedMesh ref={a} args={[undefined, undefined, 48]} raycast={() => null}>
        <boxGeometry args={[1, 0.05, 1]} />
        <meshStandardMaterial metalness={0.45} roughness={0.48} emissive="#ffb066" emissiveIntensity={0.03} />
      </instancedMesh>
      <instancedMesh ref={b} args={[undefined, undefined, 36]} raycast={() => null}>
        <boxGeometry args={[1, 0.05, 1]} />
        <meshStandardMaterial metalness={0.45} roughness={0.5} emissive="#ffb066" emissiveIntensity={0.03} />
      </instancedMesh>
    </>
  )
}

/**
 * 主环外挂舱段 ×96：主环外侧密布的设备/储物舱块（参考图外环挂件的工业密集感），
 * 8 块暖橙标识舱（#ffb545 微自发光）呼应站体橙色识别语言。
 */
function Pods() {
  const body = useRef<THREE.InstancedMesh>(null)
  const marks = useRef<THREE.InstancedMesh>(null)
  const buildBody = (d: THREE.Object3D, c: THREE.Color, rnd: () => number, i: number) => {
    const ang = (i / 120) * Math.PI * 2
    const r = R_MAIN + 0.32 + rnd() * 0.3 // 贴附主环外缘（不再悬浮）
    d.position.set(Math.cos(ang) * r, Math.sin(ang) * r, (rnd() - 0.5) * 0.8)
    d.rotation.z = ang + Math.PI / 2
    d.scale.set(0.28 + rnd() * 0.42, 0.28 + rnd() * 0.32, 0.25 + rnd() * 0.5)
    c.set(i % 3 === 2 ? DARK : SILVER)
  }
  const buildMark = (d: THREE.Object3D, c: THREE.Color, rnd: () => number, i: number) => {
    const ang = (i / 8) * Math.PI * 2 + Math.PI / 16
    const r = R_MAIN + 0.42 + rnd() * 0.25
    d.position.set(Math.cos(ang) * r, Math.sin(ang) * r, (rnd() - 0.5) * 0.7)
    d.rotation.z = ang + Math.PI / 2
    d.scale.set(0.45 + rnd() * 0.3, 0.4, 0.35 + rnd() * 0.4)
    c.set('#ffb545')
  }
  useLayout(body, 120, buildBody, 239)
  useLayout(marks, 8, buildMark, 241)
  return (
    <>
      <instancedMesh ref={body} args={[undefined, undefined, 120]} raycast={() => null}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial metalness={0.6} roughness={0.48} />
      </instancedMesh>
      <instancedMesh ref={marks} args={[undefined, undefined, 8]} raycast={() => null}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#ffb545" metalness={0.5} roughness={0.4} emissive="#ffb545" emissiveIntensity={0.18} />
      </instancedMesh>
    </>
  )
}

/** 天线散件 ×12：主环外缘随机伸出的细杆 + 端头（参考图「在建」的散乱细节感） */
function Antennas() {
  const rods = useRef<THREE.InstancedMesh>(null)
  const tips = useRef<THREE.InstancedMesh>(null)
  const buildRod = (d: THREE.Object3D, c: THREE.Color, rnd: () => number, i: number) => {
    const ang = mulberry32(251 + i)() * Math.PI * 2
    const len = 1.2 + rnd() * 1.4
    const r = R_MAIN + 1.3 + len / 2
    d.position.set(Math.cos(ang) * r, Math.sin(ang) * r, (rnd() - 0.5) * 0.8)
    d.rotation.set(0, 0, ang - Math.PI / 2)
    d.scale.set(1, len, 1)
    c.set('#6e7884')
  }
  const buildTip = (d: THREE.Object3D, c: THREE.Color, _rnd: () => number, i: number) => {
    const ang = mulberry32(251 + i)() * Math.PI * 2
    const len = 1.2 + ((i * 7) % 14) / 10 // 与 buildRod 同分布
    const r = R_MAIN + 1.3 + len
    d.position.set(Math.cos(ang) * r, Math.sin(ang) * r, 0)
    c.set('#9aa4b0')
  }
  useLayout(rods, 12, buildRod, 251)
  useLayout(tips, 12, buildTip, 257)
  return (
    <>
      <instancedMesh ref={rods} args={[undefined, undefined, 12]} raycast={() => null}>
        <cylinderGeometry args={[0.028, 0.028, 1, 5]} />
        <meshStandardMaterial metalness={0.8} roughness={0.4} />
      </instancedMesh>
      <instancedMesh ref={tips} args={[undefined, undefined, 12]} raycast={() => null}>
        <sphereGeometry args={[0.08, 8, 6]} />
        <meshStandardMaterial metalness={0.7} roughness={0.4} />
      </instancedMesh>
    </>
  )
}

/**
 * 方舟化加装组（默认 scale=1：挂 approachStation group，几何即游戏单位）。
 * StationWindowISS（站内舷窗外）挂载：模型空间（主环 XZ、塔 +Y、显示半径 75.4）
 * → 外层包 rotation.x=-90° + scale=5（15.08×5=75.4 对齐站体显示尺寸）。
 */
export default function ArkUpgrade({ scale = 1 }: { scale?: number }) {
  const rootRef = useRef<THREE.Group>(null)
  const gl = useThree((s) => s.gl)
  // §200 本组反射环境：金属件获得柔和高光（逆光不再黑杆），不污染全局场景
  useEffect(() => {
    const root = rootRef.current
    if (!root) return
    const pmrem = new THREE.PMREMGenerator(gl)
    const envScene = new RoomEnvironment()
    const env = pmrem.fromScene(envScene, 0.04).texture
    root.traverse((o) => {
      const mesh = o as THREE.Mesh
      if (!mesh.isMesh) return
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
      for (const m of mats) {
        if (m instanceof THREE.MeshStandardMaterial) {
          m.envMap = env
          m.envMapIntensity = 0.22
          m.needsUpdate = true
        }
      }
    })
    pmrem.dispose()
    return () => {
      root.traverse((o) => {
        const mesh = o as THREE.Mesh
        if (!mesh.isMesh) return
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
        for (const m of mats) if (m instanceof THREE.MeshStandardMaterial) m.envMap = null
      })
      env.dispose()
      ;(envScene as unknown as { dispose?: () => void }).dispose?.()
    }
  }, [gl])
  return (
    <group ref={rootRef} name="ark-upgrade" scale={scale}>
      {/* 内环桁架 ×2（串住舱段带与板阵带外缘） */}
      <mesh raycast={() => null}>
        <torusGeometry args={[R_INNER, 0.09, 8, 96]} />
        <meshStandardMaterial color="#59636e" metalness={0.5} roughness={0.48} />
      </mesh>
      <mesh raycast={() => null}>
        <torusGeometry args={[R_PANEL_B + 0.6, 0.06, 8, 96]} />
        <meshStandardMaterial color="#4e5863" metalness={0.5} roughness={0.48} />
      </mesh>
      <InnerHabitats />
      <Spokes />
      <Panels />
      <Pods />
      <Antennas />
    </group>
  )
}
