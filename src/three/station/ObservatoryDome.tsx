/**
 * §225 观测温室舱（195° 柱间）——Astroneer 画风功能区（Agent A 填充）
 * ---------------------------------------------------------------------------
 * 主题：透明穹顶温室/观景舱（glowGlass 半椭球罩 + 3 道半拱肋 + 植栽台 +
 * 生长灯 + 观景舷窗 + 引导条 + 入口球灯门户）。柱间占用：195°（已占用：
 * 龛 30/90/150/210/270/330、识别环 15/165、控制舱 120、泊位舱 240、餐饮 75、休眠 285）。
 *
 * 布局（本地系同 StationQuarters：+Z 朝环心 / -Z 朝外壁；设备带 r 5.6–7.4，
 * 行走带 r 4.05–5.5 让空；柱间 180°/210° 柱在本地 x ±1.45，全部构件 |x| ≤ 0.95）：
 *   ① 穹顶罩：r0.92 半椭球 glowGlass（y ×1.06，弱发光 0.3），圆心 (0, 0.15, -0.95)；
 *      3 道经线半拱肋（Torus r0.92 / 管 0.05，0°/60°/120°）+ 底环，合并单 mesh；
 *   ② 植栽区：5 台（后排 z-1.18 ×3 + 前排 z-0.72 ×2）RBox 台体 + 深土色衬床；
 *      植株 = 3 胶囊合并抽象植物 ×InstancedMesh(10)（3 种尺寸 / 青绿渐变 + 3 蜜黄花点）；
 *   ③ 生长灯：2 组灯条（冷白 / 淡青 resin 1.5/1.4）+ 4 立杆（softGrey）+ 4 橙端架；
 *   ④ 观景舷窗：外壁 r7.30（本地 z-1.80）1.2×0.8 发光玻璃
 *      （程序化 CanvasTexture：深空星野 + 地球剪影，配窗框 / 窗台 / 青绿饰条）；
 *   ⑤ 入口门户：2 蜜黄球灯（OrbLamps 口径 r0.09 resin honey 1.5）+ 横梁 + 铭牌；
 *   ⑥ 引导条：4 段圆角地贴（青绿 0.5）从走廊（本地 x-1.0）弯入穹顶前缘；
 *   ⑦ 氛围光：1 × PointLight 淡青白 0.6 / dist 3.0 / decay 2（站内曝光 0.82 口径）。
 *
 * 约律：贴壁不挡动线、零碰撞注册、raycast 全关、无投影；重复件 InstancedMesh /
 * mergeGeometries 合并（本组件 ~20 draw call、预算 ≤1.2 万 tri）；Token 只用
 * ASTRO 表（土棕 #4a3728 为 Quarters 地毯 #5a4632 同族的程序化深土色）。
 */
import { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { STATION_RING } from '../../game/stationLayout'
import { useDisposeOnUnmount } from '../useDisposeOnUnmount'
import { mergedBeveledBoxes } from '../models/Greebles'
import { ASTRO, FLOOR_TOP, RBox, frosted, glowGlass, resin } from './StationAstroneerKit'
import { registerAimTarget } from '../facility/aimTargetRegistry'
import { STATION_OBSERVATORY_KEY } from '../aimStaticTargets'

export const OBS_ANGLE = 195

const RAYCAST_OFF = () => null
const RING = STATION_RING
const BAY_R = 5.5

/** 环形坐标：角度（度，0°=+X 逆时针）→ 世界坐标（同 StationQuarters.at） */
function at(angleDeg: number, r: number): [number, number, number] {
  const a = (angleDeg * Math.PI) / 180
  return [RING.cx + r * Math.cos(a), 0, RING.cz + r * Math.sin(a)]
}
/** 面朝环心的 yaw：本地 -Z 指向环壁、+Z 指向环心（同 StationQuarters.faceCenterYaw） */
function faceCenterYaw(angleDeg: number): number {
  const a = (angleDeg * Math.PI) / 180
  return -a - Math.PI / 2
}

/** 站内铭牌贴图（navy 底 + Token 描边 + 双行文字，§223 屏幕语言；骨架版保留） */
function makeBaySign(title: string, sub: string, accent: string): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 128
  const ctx = c.getContext('2d')!
  ctx.fillStyle = ASTRO.navy
  ctx.fillRect(0, 0, 256, 128)
  ctx.strokeStyle = accent
  ctx.lineWidth = 6
  ctx.strokeRect(8, 8, 240, 112)
  ctx.fillStyle = accent
  ctx.font = 'bold 34px Arial'
  ctx.textAlign = 'center'
  ctx.fillText(title, 128, 56)
  ctx.fillStyle = '#cfe3f2'
  ctx.font = '22px Arial'
  ctx.fillText(sub, 128, 96)
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

/** 观景舷窗贴图：深空星野 + 地球剪影（全程序化 Canvas，零外部贴图） */
function makeViewportTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 160
  const ctx = c.getContext('2d')!
  // 深空底：navy 系纵向渐变
  const bg = ctx.createLinearGradient(0, 0, 0, 160)
  bg.addColorStop(0, '#0a1526')
  bg.addColorStop(1, '#122440')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, 256, 160)
  // 星点：固定种子伪随机（确定性出图）
  let seed = 7
  const rnd = () => {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
  ctx.fillStyle = '#dfeeff'
  for (let i = 0; i < 70; i++) {
    const x = rnd() * 256
    const y = rnd() * 140
    const r = rnd() < 0.85 ? 1 : 2
    ctx.globalAlpha = 0.35 + rnd() * 0.65
    ctx.fillRect(x, y, r, r)
  }
  ctx.globalAlpha = 1
  // 地球剪影：右下弧 + 大气缘光 + 云带
  ctx.fillStyle = '#3e8fc9'
  ctx.beginPath()
  ctx.arc(212, 180, 54, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = 'rgba(190,228,255,0.85)'
  ctx.lineWidth = 3
  ctx.beginPath()
  ctx.arc(212, 180, 54, 0, Math.PI * 2)
  ctx.stroke()
  ctx.fillStyle = 'rgba(235,246,255,0.55)'
  ctx.beginPath()
  ctx.ellipse(196, 150, 26, 8, -0.35, 0, Math.PI * 2)
  ctx.fill()
  ctx.beginPath()
  ctx.ellipse(230, 166, 20, 6, 0.2, 0, Math.PI * 2)
  ctx.fill()
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

/* ------------------------------------------------------------------ */
/* 布局常量                                                            */
/* ------------------------------------------------------------------ */

/** 穹顶：圆心本地 (0, FLOOR_TOP, DOME_Z)，落地半径 DOME_R，纵向拉伸 DOME_H
 *  （前缘 r≈5.53 贴行走带外沿、后缘 r≈7.37 贴外壁；台体/土衬/植株全部收在玻璃内） */
const DOME_Z = -0.95
const DOME_R = 0.92
const DOME_H = 1.06

/** 种植台 ×5（后排贴壁 ×3 + 前排 ×2）：台体 0.15–0.55，土衬床顶 0.62
 *  （台位半径 ≤0.51，保证台角/土衬角在穹顶收分后仍在玻璃内） */
const TABLES: { x: number; z: number }[] = [
  { x: -0.48, z: -1.18 },
  { x: 0, z: -1.18 },
  { x: 0.48, z: -1.18 },
  { x: -0.42, z: -0.72 },
  { x: 0.42, z: -0.72 },
]
const LINER_TOP = 0.62

type PlantSpec = { p: [number, number, number]; s: number; t: number }
/** 植株 ×10（每台 2 株）：s = 3 种尺寸（0.8/1.1/1.3），t = 青绿→淡青插值
 *  （穹顶随高度收分：高株 1.3 居中台、矮株 0.8 靠玻璃缘，株顶不穿罩） */
const PLANTS: PlantSpec[] = [
  { p: [-0.1, LINER_TOP, -1.26], s: 1.3, t: 0.15 },
  { p: [0.12, LINER_TOP, -1.1], s: 1.3, t: 0.55 },
  { p: [-0.58, LINER_TOP, -1.24], s: 0.8, t: 0.4 },
  { p: [-0.38, LINER_TOP, -1.12], s: 0.8, t: 0.7 },
  { p: [0.38, LINER_TOP, -1.12], s: 0.8, t: 0.25 },
  { p: [0.58, LINER_TOP, -1.24], s: 0.8, t: 0.8 },
  { p: [-0.52, LINER_TOP, -0.78], s: 1.1, t: 0.5 },
  { p: [-0.32, LINER_TOP, -0.66], s: 1.1, t: 0.2 },
  { p: [0.32, LINER_TOP, -0.78], s: 1.1, t: 0.65 },
  { p: [0.52, LINER_TOP, -0.66], s: 1.1, t: 0.35 },
]
/** 蜜黄花点 ×3：挂在茎顶（基座 + 0.28×尺寸） */
const FLOWER_DOTS: [number, number, number][] = [3, 5, 7].map((i) => {
  const pl = PLANTS[i]
  return [pl.p[0], LINER_TOP + 0.28 * pl.s, pl.p[2]]
})

/* ------------------------------------------------------------------ */
/* ① 穹顶罩：半椭球 glowGlass + 3 道经线半拱肋 + 底环（合并单 mesh）     */
/* ------------------------------------------------------------------ */

function GreenhouseDome() {
  const glassGeo = useMemo(() => {
    const g = new THREE.SphereGeometry(DOME_R, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2)
    g.scale(1, DOME_H, 1)
    return g
  }, [])
  const frameGeo = useMemo(() => {
    const geos = [0, Math.PI / 3, (2 * Math.PI) / 3].map((phi) => {
      // 单位经线拱：XY 半圆 → 立起贴 ZY 面 → 纵向拉伸随穹顶 → 绕 Y 散开 → 落位
      const rib = new THREE.TorusGeometry(DOME_R + 0.04, 0.05, 8, 14, Math.PI)
      rib.rotateY(Math.PI / 2)
      rib.scale(1, DOME_H, 1)
      rib.rotateY(phi)
      rib.translate(0, FLOOR_TOP, DOME_Z)
      return rib
    })
    const ring = new THREE.TorusGeometry(DOME_R + 0.005, 0.035, 8, 24)
    ring.rotateX(Math.PI / 2)
    ring.translate(0, FLOOR_TOP + 0.02, DOME_Z)
    geos.push(ring)
    const merged = mergeGeometries(geos, false)
    geos.forEach((g) => g.dispose())
    return merged ?? new THREE.BufferGeometry()
  }, [])
  useDisposeOnUnmount(glassGeo, frameGeo)
  return (
    <group name="observatory-dome">
      <mesh geometry={glassGeo} position={[0, FLOOR_TOP, DOME_Z]} name="observatory-dome-glass" raycast={RAYCAST_OFF}>
        <meshStandardMaterial {...glowGlass(ASTRO.glass, 0.32, 0.3)} />
      </mesh>
      <mesh geometry={frameGeo} name="observatory-dome-ribs" raycast={RAYCAST_OFF}>
        <meshStandardMaterial {...frosted(ASTRO.warmWhite)} />
      </mesh>
    </group>
  )
}

/* ------------------------------------------------------------------ */
/* ② 植栽区：合并台体/土衬/导视条 + 植株 InstancedMesh + 花点           */
/*    ③ 生长灯：2 组灯条 + 合并立杆 + 橙色端架                          */
/* ------------------------------------------------------------------ */

function PlanterBeds() {
  const planterGeo = useMemo(
    () =>
      mergedBeveledBoxes(
        TABLES.map((t) => ({ p: [t.x, FLOOR_TOP + 0.2, t.z], s: [0.5, 0.4, 0.44] })),
        0.05,
      ),
    [],
  )
  const linerGeo = useMemo(
    () =>
      mergedBeveledBoxes(
        TABLES.map((t) => ({ p: [t.x, FLOOR_TOP + 0.435, t.z], s: [0.44, 0.07, 0.38] })),
        0.03,
      ),
    [],
  )
  const stripGeo = useMemo(
    () =>
      mergedBeveledBoxes(
        TABLES.map((t) => ({ p: [t.x, FLOOR_TOP + 0.25, t.z + 0.228], s: [0.3, 0.05, 0.016] })),
        0.005,
      ),
    [],
  )
  // 抽象植物：竖茎 + 三片斜叶胶囊合并（段数压低 cap2/rad8），单几何 ×10 实例
  const plantGeo = useMemo(() => {
    const stem = new THREE.CapsuleGeometry(0.034, 0.2, 2, 8)
    stem.translate(0, 0.132, 0)
    const leafA = new THREE.CapsuleGeometry(0.026, 0.16, 2, 8)
    leafA.rotateZ(-0.85)
    leafA.translate(0.055, 0.17, 0.03)
    const leafB = new THREE.CapsuleGeometry(0.024, 0.13, 2, 8)
    leafB.rotateZ(0.75)
    leafB.rotateY(2.1)
    leafB.translate(-0.05, 0.14, -0.03)
    const leafC = new THREE.CapsuleGeometry(0.02, 0.11, 2, 8)
    leafC.rotateZ(-0.55)
    leafC.rotateY(-1.9)
    leafC.translate(-0.02, 0.2, 0.05)
    const merged = mergeGeometries([stem, leafA, leafB, leafC], false)
    ;[stem, leafA, leafB, leafC].forEach((g) => g.dispose())
    return merged ?? new THREE.BufferGeometry()
  }, [])
  const postGeo = useMemo(() => {
    // 生长灯立杆 ×4：灯条底沿到地面
    const mk = (x: number, h: number, z: number) => {
      const g = new THREE.CylinderGeometry(0.016, 0.016, h, 6)
      g.translate(x, FLOOR_TOP + h / 2, z)
      return g
    }
    const geos = [mk(-0.4, 0.775, -1.18), mk(0.4, 0.775, -1.18), mk(-0.4, 0.735, -0.72), mk(0.4, 0.735, -0.72)]
    const merged = mergeGeometries(geos, false)
    geos.forEach((g) => g.dispose())
    return merged ?? new THREE.BufferGeometry()
  }, [])
  const bracketGeo = useMemo(
    () =>
      mergedBeveledBoxes(
        [
          { p: [-0.44, 0.94, -1.18], s: [0.05, 0.06, 0.095] },
          { p: [0.44, 0.94, -1.18], s: [0.05, 0.06, 0.095] },
          { p: [-0.44, 0.9, -0.72], s: [0.05, 0.06, 0.095] },
          { p: [0.44, 0.9, -0.72], s: [0.05, 0.06, 0.095] },
        ],
        0.02,
      ),
    [],
  )
  useDisposeOnUnmount(planterGeo, linerGeo, stripGeo, plantGeo, postGeo, bracketGeo)

  const plantRef = useRef<THREE.InstancedMesh>(null)
  const dotRef = useRef<THREE.InstancedMesh>(null)
  useLayoutEffect(() => {
    const m = plantRef.current
    if (!m) return
    const d = new THREE.Object3D()
    const teal = new THREE.Color(ASTRO.teal)
    const pale = new THREE.Color('#57c7b4')
    const c = new THREE.Color()
    PLANTS.forEach((pl, i) => {
      d.position.set(pl.p[0], pl.p[1], pl.p[2])
      d.rotation.set(0, (i * 2.399) % (Math.PI * 2), 0) // 黄金角散布朝向
      d.scale.setScalar(pl.s)
      d.updateMatrix()
      m.setMatrixAt(i, d.matrix)
      m.setColorAt(i, c.copy(teal).lerp(pale, pl.t))
    })
    m.instanceMatrix.needsUpdate = true
    if (m.instanceColor) m.instanceColor.needsUpdate = true
  }, [])
  useLayoutEffect(() => {
    const m = dotRef.current
    if (!m) return
    const d = new THREE.Object3D()
    FLOWER_DOTS.forEach((p, i) => {
      d.position.set(p[0], p[1], p[2])
      d.updateMatrix()
      m.setMatrixAt(i, d.matrix)
    })
    m.instanceMatrix.needsUpdate = true
  }, [])

  return (
    <group name="observatory-planters">
      {/* 台体 ×5（暖白）+ 土衬床 ×5（深土色）+ 台面导视条 ×5（青绿树脂） */}
      <mesh geometry={planterGeo} name="observatory-planters-shell" raycast={RAYCAST_OFF}>
        <meshStandardMaterial {...frosted(ASTRO.warmWhite)} />
      </mesh>
      <mesh geometry={linerGeo} name="observatory-planters-soil" raycast={RAYCAST_OFF}>
        <meshStandardMaterial color="#4a3728" roughness={0.9} metalness={0} />
      </mesh>
      <mesh geometry={stripGeo} name="observatory-planters-strips" raycast={RAYCAST_OFF}>
        <meshStandardMaterial {...resin(ASTRO.teal, 1.1)} />
      </mesh>
      {/* 植株 ×10（青绿为主，实例色渐变）+ 蜜黄花点 ×3 */}
      <instancedMesh
        ref={plantRef}
        args={[plantGeo, undefined, PLANTS.length]}
        name="observatory-plants"
        raycast={RAYCAST_OFF}
        frustumCulled={false}
      >
        <meshStandardMaterial color="#ffffff" roughness={0.55} metalness={0} emissive="#0f5a52" emissiveIntensity={0.3} />
      </instancedMesh>
      <instancedMesh
        ref={dotRef}
        args={[undefined, undefined, FLOWER_DOTS.length]}
        name="observatory-flowers"
        raycast={RAYCAST_OFF}
        frustumCulled={false}
      >
        <sphereGeometry args={[0.034, 8, 6]} />
        <meshStandardMaterial {...resin(ASTRO.honey, 1.3)} />
      </instancedMesh>
      {/* 生长灯 ×2 组：冷白 / 淡青 灯条 + softGrey 立杆 + 亮橙端架（15% 橙点缀） */}
      <RBox size={[0.92, 0.03, 0.075]} position={[0, 0.94, -1.18]} name="observatory-growbar-a">
        <meshStandardMaterial {...resin('#e8f4ff', 1.6)} />
      </RBox>
      <RBox size={[0.92, 0.03, 0.075]} position={[0, 0.9, -0.72]} name="observatory-growbar-b">
        <meshStandardMaterial {...resin('#c9efe8', 1.5)} />
      </RBox>
      <mesh geometry={postGeo} name="observatory-growbar-posts" raycast={RAYCAST_OFF}>
        <meshStandardMaterial {...frosted(ASTRO.softGrey)} />
      </mesh>
      <mesh geometry={bracketGeo} name="observatory-growbar-brackets" raycast={RAYCAST_OFF}>
        <meshStandardMaterial {...frosted(ASTRO.orange, { roughness: 0.5 })} />
      </mesh>
    </group>
  )
}

/* ------------------------------------------------------------------ */
/* ④ 观景舷窗：窗框 + 星野地球发光玻璃 + 窗台 + 青绿饰条                */
/* ------------------------------------------------------------------ */

function Viewport() {
  const tex = useMemo(makeViewportTexture, [])
  useDisposeOnUnmount(tex)
  return (
    <group name="observatory-viewport">
      <RBox size={[1.34, 0.94, 0.06]} radius={0.03} position={[0, 1.26, -1.8]} name="observatory-window-frame">
        <meshStandardMaterial {...frosted(ASTRO.warmWhite)} />
      </RBox>
      <mesh position={[0, 1.26, -1.766]} name="observatory-window-pane" raycast={RAYCAST_OFF}>
        <planeGeometry args={[1.2, 0.8]} />
        <meshBasicMaterial map={tex} toneMapped={false} />
      </mesh>
      <RBox size={[1.24, 0.05, 0.14]} position={[0, 0.785, -1.72]} name="observatory-window-sill">
        <meshStandardMaterial {...frosted(ASTRO.softGrey)} />
      </RBox>
      <RBox size={[1.24, 0.02, 0.016]} position={[0, 0.802, -1.649]} name="observatory-window-trim">
        <meshStandardMaterial {...resin(ASTRO.teal, 1.2)} />
      </RBox>
    </group>
  )
}

/* ------------------------------------------------------------------ */
/* ⑤ 入口门户：双蜜黄球灯立柱 + 横梁 + 背板 + 铭牌                      */
/* ------------------------------------------------------------------ */

function EntrancePortal({ sign }: { sign: THREE.CanvasTexture }) {
  const postGeo = useMemo(() => {
    const mk = (x: number) => {
      const g = new THREE.CylinderGeometry(0.024, 0.024, 1.27, 8)
      g.translate(x, FLOOR_TOP + 0.635, -0.05)
      return g
    }
    const geos = [mk(-0.8), mk(0.8)]
    const merged = mergeGeometries(geos, false)
    geos.forEach((g) => g.dispose())
    return merged ?? new THREE.BufferGeometry()
  }, [])
  const orbGeo = useMemo(() => new THREE.SphereGeometry(0.09, 12, 8), [])
  useDisposeOnUnmount(postGeo, orbGeo)
  return (
    <group name="observatory-portal">
      <mesh geometry={postGeo} name="observatory-portal-posts" raycast={RAYCAST_OFF}>
        <meshStandardMaterial {...frosted(ASTRO.softGrey)} />
      </mesh>
      {[-0.8, 0.8].map((x) => (
        <mesh key={x} geometry={orbGeo} position={[x, 1.42, -0.05]} raycast={RAYCAST_OFF}>
          <meshStandardMaterial {...resin(ASTRO.honey, 1.5)} />
        </mesh>
      ))}
      <RBox size={[1.72, 0.035, 0.035]} position={[0, 1.64, -0.05]} name="observatory-portal-beam">
        <meshStandardMaterial {...frosted(ASTRO.warmWhite)} />
      </RBox>
      <RBox size={[0.56, 0.3, 0.014]} position={[0, 1.47, -0.034]} name="observatory-plate">
        <meshStandardMaterial {...frosted(ASTRO.warmWhite)} />
      </RBox>
      {/* 铭牌：法线 +Z 朝环心（走廊来向），贴在背板走廊侧 */}
      <mesh position={[0, 1.47, -0.023]} name="observatory-sign" raycast={RAYCAST_OFF}>
        <planeGeometry args={[0.52, 0.26]} />
        <meshBasicMaterial map={sign} toneMapped={false} />
      </mesh>
    </group>
  )
}

/* ------------------------------------------------------------------ */
/* ⑥ 引导条：4 段圆角地贴从走廊弯入穹顶前缘（青绿 0.5，行走带上空让位）  */
/* ------------------------------------------------------------------ */

const GUIDE_TILES: { p: [number, number, number]; yaw: number; len: number }[] = [
  { p: [-1.02, 0.186, 0.55], yaw: 0.15, len: 0.55 },
  { p: [-0.58, 0.186, 0.4], yaw: 0.5, len: 0.55 },
  { p: [-0.22, 0.186, 0.12], yaw: 0.95, len: 0.5 },
  { p: [0, 0.186, -0.3], yaw: Math.PI / 2, len: 0.5 },
]

function GuidePath() {
  const geo = useMemo(
    () =>
      mergedBeveledBoxes(
        GUIDE_TILES.map((t) => ({ p: t.p, s: [t.len, 0.008, 0.16], r: [0, t.yaw, 0] })),
        0.003,
      ),
    [],
  )
  useDisposeOnUnmount(geo)
  return (
    <mesh geometry={geo} name="observatory-guide" raycast={RAYCAST_OFF}>
      <meshBasicMaterial color={ASTRO.teal} transparent opacity={0.5} toneMapped={false} depthWrite={false} />
    </mesh>
  )
}

/* ------------------------------------------------------------------ */

export default function ObservatoryDome() {
  const sign = useMemo(() => makeBaySign('OBSERVATORY', '观测温室舱 · 195', ASTRO.teal), [])
  useDisposeOnUnmount(sign)
  return (
    <group ref={(g) => registerAimTarget(STATION_OBSERVATORY_KEY, g)} position={at(OBS_ANGLE, BAY_R)} rotation={[0, faceCenterYaw(OBS_ANGLE), 0]} name="station-observatory">
      <GreenhouseDome />
      <PlanterBeds />
      <Viewport />
      <EntrancePortal sign={sign} />
      <GuidePath />
      {/* 氛围光 ×1：淡青白，罩内植栽补光（站内曝光 0.82 口径，不过曝） */}
      <pointLight position={[0, 1.05, DOME_Z]} color="#dcf5ee" intensity={0.6} distance={3.0} decay={2} />
    </group>
  )
}
