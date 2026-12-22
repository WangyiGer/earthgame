/**
 * §225 医疗舱 + 货舱（105° 柱间槽位）—— Astroneer 画风功能区（本轮站内精修实装）
 * ---------------------------------------------------------------------------
 * 空间约束（stationLayout / StationOutfitting RING_BLOCKED）：105° 柱间实际可用角向楔形是
 * 97.6°（EMU 设备龛止）… 106.8°（控制舱 120° 外壳 r6.3 起），中心约 102.3°；在 r≈6.8 处
 * 可用展宽只有 ±0.47。旧占位把坐标漏加 STATION_RING.cx 落在 r≈7.98 的外筒窗外（45° 舷窗
 * 看到一块漂浮的 MED+BAY 牌），本体重写为贴壁窄槽式「医疗站壁龛」：
 *   ① 背板 + 顶部橙饰条 + 踢脚（封住壁龛后景）；
 *   ② 诊断扫描舱 ×1（磨砂暖白 + 发光观察窗 + 青绿十字灯标 + 顶部橙饰条）；
 *   ③ 器械药品柜 ×1（三层抽屉 + 青绿状态条 + 小屏）；
 *   ④ 货箱 ×2（橙色封条箱 + 暖白箱，落地，占位靠前）；
 *   ⑤ 壁挂检修臂 ×1（背板右上角伸向货箱）；
 *   ⑥ 挂墙铭牌 MED+BAY（背板上沿 y1.82，法线 +Z 朝环心，不再漂浮）+ 地面导视条；
 *   ⑦ 氛围光 ×2（医疗侧冷青 0.55 / 货架侧暖白 0.4，短距）。
 * 碰撞：OBB id=station-medcargo（hw 0.5 / hd 0.55，中心 r=6.45，加身体余量后内缘 ≈5.45 →
 * 行走带 r 4.05–5.45 保留）。raycast 全关、无投影、Token 只用 ASTRO 表。
 *
 * 阶段 CC：整龛 38 mesh → 23 mesh —— 跨「诊断舱 / 器械柜 / 货箱 / 检修臂」按材质签名分桶，
 * 同一桶的圆角盒 / 圆柱 / 球用 mergeGeometries 烘成 1 个几何（全部换算到 station-medcargo
 * 局部坐标后烘焙），材质参数、位置、旋转、圆角半径逐项沿用原值。
 */
import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { STATION_RING } from '../../game/stationLayout'
import { collisionRegistry } from '../collisionRegistry'
import { mergedBeveledBoxes } from '../models/Greebles'
import { useDisposeOnUnmount } from '../useDisposeOnUnmount'
import { ASTRO, FLOOR_TOP, RBox, frosted, glowGlass, resin } from './StationAstroneerKit'
import { registerAimTarget } from '../facility/aimTargetRegistry'
import { STATION_MEDCARGO_KEY } from '../aimStaticTargets'

/** 槽位中心角（97.6°…106.8° 的中线；名义上仍是 105° 柱间） */
export const MEDCARGO_ANGLE = 102.3
const BAY_R = 5.5
const BAY_SUB = '医疗·货舱 · 105'

const RAYCAST_OFF = () => null
const RING = STATION_RING

/** 环形坐标：角度（度，0°=+X 逆时针）→ 世界坐标（同 ObservatoryDome.at） */
function at(angleDeg: number, r: number): [number, number, number] {
  const a = (angleDeg * Math.PI) / 180
  return [RING.cx + r * Math.cos(a), 0, RING.cz + r * Math.sin(a)]
}
/** 面朝环心的 yaw：本地 -Z 指向环壁、+Z 指向环心（同 ObservatoryDome.faceCenterYaw） */
function faceCenterYaw(angleDeg: number): number {
  const a = (angleDeg * Math.PI) / 180
  return -a - Math.PI / 2
}

/** 站内铭牌贴图（navy 底 + Token 描边 + 双行文字） */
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

/* ------------------------------------------------------------------ */
/* 医疗站壁龛（背板 + 诊断舱 + 器械柜 + 货箱 + 检修臂）                    */
/* ------------------------------------------------------------------ */

const POD = { x: -0.21, z: -1.0 } as const
const CAB = { x: 0.28, z: -1.08 } as const
/** 检修臂挂点（原 medcargo-arm 组的 position；本阶段把臂零件直接烘到壁龛坐标） */
const ARM = { x: -0.4, y: FLOOR_TOP + 1.44, z: -1.24 } as const

type V3 = [number, number, number]
/** 检修臂局部 → 壁龛局部 */
const A = (x: number, y: number, z: number): V3 => [ARM.x + x, ARM.y + y, ARM.z + z]

/** 圆角盒几何（与 RBox 同口径：分段 2、半径钳到最短边 45%、下限 0.002；先旋转后平移） */
function rboxGeo(s: V3, rad: number, p: V3, r?: V3): THREE.BufferGeometry {
  const radius = Math.min(rad, Math.min(s[0], s[1], s[2]) * 0.45)
  const g = new RoundedBoxGeometry(s[0], s[1], s[2], 2, Math.max(0.002, radius))
  if (r) g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(r[0], r[1], r[2])))
  g.translate(p[0], p[1], p[2])
  return g
}

/** 混合几何合并：索引几何先 toNonIndexed（与 RoundedBoxGeometry 的 position/normal/uv 布局一致） */
function mergeParts(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const flat = parts.map((g) => (g.index ? g.toNonIndexed() : g))
  const merged = mergeGeometries(flat, false)
  flat.forEach((g) => g.dispose())
  parts.forEach((g) => g.dispose())
  return merged ?? new THREE.BufferGeometry()
}

/** 圆柱几何（先旋转后平移） */
function cylGeo(rt: number, rb: number, h: number, seg: number, p: V3, r?: V3): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(rt, rb, h, seg)
  if (r) g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(r[0], r[1], r[2])))
  g.translate(p[0], p[1], p[2])
  return g
}

/** 球几何 */
function sphereGeo(radius: number, ws: number, hs: number, p: V3): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(radius, ws, hs)
  g.translate(p[0], p[1], p[2])
  return g
}

/**
 * 阶段 CC：按材质签名分桶（桶内同色同参，可共用一个 mesh）。
 * 返回 11 个合并几何；未列出的单体件（观察窗 / 铭牌 / 状态条 / 白箱 / 灰箱 / 肘环 / 腕环 / 镜头 / 线缆 / 导视）
 * 仍以原 RBox / 基础几何 JSX 声明。
 */
function buildMergedParts() {
  const ft = FLOOR_TOP
  // ① 橙饰条（frosted(orange,{roughness:0.5})）：壁龛顶部橙饰条 + 诊断舱顶部橙饰条
  const orangeTrim = mergeParts([
    rboxGeo([0.92, 0.03, 0.05], 0.008, [0, ft + 1.81, -1.29]),
    rboxGeo([0.44, 0.026, 0.03], 0.006, [POD.x, ft + 0.955, POD.z + 0.185]),
  ])
  // ② 踢脚（frosted(softGrey,{metalness:0.45})）：壁龛踢脚 + 检修臂壁挂座
  const greyMetal45 = mergeParts([
    rboxGeo([0.92, 0.1, 0.045], 0.01, [0, ft + 0.05, -1.29]),
    rboxGeo([0.13, 0.17, 0.05], 0.015, A(0, -0.01, -0.005)),
  ])
  // ③ 青绿树脂 1.1（resin(teal,1.1)）：背板青绿灯条 ×2 + 检修臂工具头
  const tealGlow = mergeParts([
    rboxGeo([0.022, 0.7, 0.014], 0.005, [-0.43, ft + 0.85, -1.275]),
    rboxGeo([0.022, 0.7, 0.014], 0.005, [0.43, ft + 0.85, -1.275]),
    rboxGeo([0.06, 0.06, 0.065], 0.018, A(-0.02, -0.075, 0.295)),
  ])
  // ④ 柔灰默认（frosted(softGrey)）：诊断舱基座 + 检修臂前臂（带旋转）
  const greyDefault = mergeParts([
    rboxGeo([0.48, 0.12, 0.46], 0.02, [POD.x, ft + 0.06, POD.z]),
    rboxGeo([0.036, 0.26, 0.036], 0.011, A(0.01, 0.045, 0.2), [0.9, 0, 0.2]),
  ])
  // ⑤ 暖白默认（frosted(warmWhite)）：诊断舱舱体 + 器械柜柜体 + 检修臂上臂（带旋转）
  const whiteDefault = mergeParts([
    rboxGeo([0.46, 0.82, 0.42], 0.09, [POD.x, ft + 0.52, POD.z]),
    rboxGeo([0.3, 1.12, 0.32], 0.03, [CAB.x, ft + 0.58, CAB.z]),
    rboxGeo([0.042, 0.24, 0.042], 0.012, A(0.06, 0.045, 0.075), [0.5, 0, -0.5]),
  ])
  // ⑥ 青绿十字灯标（resin(teal,1.25)）：横竖两笔
  const tealCross = mergeParts([
    rboxGeo([0.16, 0.036, 0.012], 0.004, [POD.x, ft + 0.6, POD.z + 0.223]),
    rboxGeo([0.036, 0.16, 0.012], 0.004, [POD.x, ft + 0.6, POD.z + 0.223]),
  ])
  // ⑦ 抽屉面 ×3（frosted('#d9dee3',{roughness:0.5})）
  const drawers = mergeParts(
    [0.36, 0.64, 0.92].map((y) => rboxGeo([0.25, 0.24, 0.014], 0.008, [CAB.x, ft + y, CAB.z + 0.166])),
  )
  // ⑧ 拉手槽 ×3（frosted(softGrey,{metalness:0.5})）
  const handles = mergeParts(
    [0.36, 0.64, 0.92].map((y) => rboxGeo([0.12, 0.018, 0.012], 0.004, [CAB.x, ft + y + 0.06, CAB.z + 0.176])),
  )
  // ⑨ 货箱橙件（paint(orange)：橙箱 + 橙箱盖）
  const crateOrange = mergeParts([
    rboxGeo([0.3, 0.26, 0.28], 0.02, [0.3, ft + 0.13, -0.5]),
    rboxGeo([0.23, 0.022, 0.23], 0.006, [0.29, ft + 0.44, -0.52]),
  ])
  // ⑩ 检修臂螺栓帽 ×2（frosted(warmWhite,{metalness:0.5})，圆柱绕 X 转 90°）
  const bolts = mergeParts([
    cylGeo(0.01, 0.01, 0.012, 8, A(-0.045, 0.055, 0.022), [Math.PI / 2, 0, 0]),
    cylGeo(0.01, 0.01, 0.012, 8, A(0.045, 0.055, 0.022), [Math.PI / 2, 0, 0]),
  ])
  // ⑪ 检修臂关节球 ×2（frosted(softGrey,{metalness:0.4})）
  const joints = mergeParts([
    sphereGeo(0.036, 14, 10, A(0.015, 0.0, 0.04)),
    sphereGeo(0.032, 14, 10, A(0.045, 0.125, 0.128)),
  ])
  return { orangeTrim, greyMetal45, tealGlow, greyDefault, whiteDefault, tealCross, drawers, handles, crateOrange, bolts, joints }
}
type MergedParts = ReturnType<typeof buildMergedParts>

/** 货箱漆面（低金属度 + 高环境反射，避免 N8AO 近接触 AO 把箱体压黑） */
const paint = (color: string) => ({ color, roughness: 0.55, metalness: 0.06, envMapIntensity: 1.25 })

function GuidePath() {
  const geo = useMemo(
    () =>
      mergedBeveledBoxes(
        [
          { p: [0, 0.186, 0.56], s: [0.14, 0.008, 0.42], r: [0, 0, 0] },
          { p: [0, 0.186, 0.1], s: [0.14, 0.008, 0.42], r: [0, 0, 0] },
          { p: [0, 0.186, -0.28], s: [0.3, 0.008, 0.2], r: [0, 0, 0] },
        ],
        0.003,
      ),
    [],
  )
  useDisposeOnUnmount(geo)
  return (
    <mesh geometry={geo} name="medcargo-guide" raycast={RAYCAST_OFF}>
      <meshBasicMaterial color={ASTRO.teal} transparent opacity={0.38} toneMapped={false} depthWrite={false} />
    </mesh>
  )
}

/* ------------------------------------------------------------------ */

export default function MedicalCargoBay() {
  const sign = useMemo(() => makeBaySign('MED+BAY', BAY_SUB, ASTRO.orange), [])
  const parts: MergedParts = useMemo(buildMergedParts, [])
  useDisposeOnUnmount(sign, Object.values(parts))

  // 碰撞：OBB 跟随壁龛（本地中心 (0, -0.95) → 世界 r = 5.5 + 0.95 = 6.45；hw 0.5 / hd 0.55）
  useEffect(() => {
    const a = (MEDCARGO_ANGLE * Math.PI) / 180
    const r = BAY_R + 0.95
    const cx = RING.cx + r * Math.cos(a)
    const cz = RING.cz + r * Math.sin(a)
    collisionRegistry.register({
      id: 'station-medcargo',
      x: cx,
      z: cz,
      r: 0.5,
      obb: { cx, cz, hw: 0.5, hd: 0.55, rot: faceCenterYaw(MEDCARGO_ANGLE) },
    })
    return () => collisionRegistry.unregister('station-medcargo')
  }, [])

  return (
    <group ref={(g) => registerAimTarget(STATION_MEDCARGO_KEY, g)} position={at(MEDCARGO_ANGLE, BAY_R)} rotation={[0, faceCenterYaw(MEDCARGO_ANGLE), 0]} name="station-medcargo">
      {/* ① 壁龛背板（封住后景，贴外筒壁 z=-1.3 → r 6.8）+ 顶部橙饰条 + 踢脚 */}
      <RBox size={[0.92, 1.8, 0.04]} radius={0.015} position={[0, FLOOR_TOP + 0.9, -1.3]}>
        <meshStandardMaterial {...frosted(ASTRO.warmWhite, { roughness: 0.55 })} />
      </RBox>
      <mesh name="medcargo-orange-trim" geometry={parts.orangeTrim} raycast={RAYCAST_OFF}>
        <meshStandardMaterial {...frosted(ASTRO.orange, { roughness: 0.5 })} />
      </mesh>
      <mesh name="medcargo-grey-metal45" geometry={parts.greyMetal45} raycast={RAYCAST_OFF}>
        <meshStandardMaterial {...frosted(ASTRO.softGrey, { metalness: 0.45 })} />
      </mesh>
      {/* ② 背板青绿灯条 ×2 + 检修臂工具头（resin(teal,1.1) 同桶） */}
      <mesh name="medcargo-teal-glow" geometry={parts.tealGlow} raycast={RAYCAST_OFF}>
        <meshStandardMaterial {...resin(ASTRO.teal, 1.1)} />
      </mesh>
      {/* 诊断扫描舱：基座 + 舱体 + 观察窗 + 青绿十字灯标 + 顶部橙饰条（见上合并桶） */}
      <RBox size={[0.3, 0.4, 0.02]} radius={0.008} position={[POD.x, FLOOR_TOP + 0.6, POD.z + 0.208]}>
        <meshStandardMaterial {...glowGlass(ASTRO.glass, 0.46, 0.75)} />
      </RBox>
      <mesh name="medcargo-grey-default" geometry={parts.greyDefault} raycast={RAYCAST_OFF}>
        <meshStandardMaterial {...frosted(ASTRO.softGrey)} />
      </mesh>
      <mesh name="medcargo-white-default" geometry={parts.whiteDefault} raycast={RAYCAST_OFF}>
        <meshStandardMaterial {...frosted(ASTRO.warmWhite)} />
      </mesh>
      <mesh name="medcargo-teal-cross" geometry={parts.tealCross} raycast={RAYCAST_OFF}>
        <meshStandardMaterial {...resin(ASTRO.teal, 1.25)} />
      </mesh>
      {/* 器械药品柜：柜体已并入暖白桶；三层抽屉面 + 拉手槽各自合并；顶部状态条单列 */}
      <mesh name="medcargo-drawers" geometry={parts.drawers} raycast={RAYCAST_OFF}>
        <meshStandardMaterial {...frosted('#d9dee3', { roughness: 0.5 })} />
      </mesh>
      <mesh name="medcargo-handles" geometry={parts.handles} raycast={RAYCAST_OFF}>
        <meshStandardMaterial {...frosted(ASTRO.softGrey, { metalness: 0.5 })} />
      </mesh>
      <RBox size={[0.24, 0.022, 0.012]} radius={0.004} position={[CAB.x, FLOOR_TOP + 1.095, CAB.z + 0.168]}>
        <meshStandardMaterial {...resin(ASTRO.teal, 1.2)} />
      </RBox>
      {/* ④ 货箱：橙箱 + 橙盖同桶；暖白箱 / 灰箱单列（贴地摆在壁龛角落，颜色靠 paint 低金属度读出来） */}
      <mesh name="medcargo-crate-orange" geometry={parts.crateOrange} raycast={RAYCAST_OFF}>
        <meshStandardMaterial {...paint(ASTRO.orange)} />
      </mesh>
      <RBox size={[0.22, 0.17, 0.22]} radius={0.018} position={[0.29, FLOOR_TOP + 0.345, -0.52]}>
        <meshStandardMaterial {...paint(ASTRO.warmWhite)} />
      </RBox>
      <RBox size={[0.24, 0.18, 0.22]} radius={0.018} position={[-0.33, FLOOR_TOP + 0.09, -0.48]}>
        <meshStandardMaterial {...paint(ASTRO.softGrey)} />
      </RBox>
      {/* ⑤ 壁挂检修臂：壁挂座/上臂/前臂/工具头/螺栓/关节球已并入对应材质桶；肘环 / 腕环 / 镜头 / 线缆单列 */}
      <mesh position={A(0.045, 0.125, 0.128)} raycast={RAYCAST_OFF}>
        <torusGeometry args={[0.034, 0.007, 6, 18]} />
        <meshStandardMaterial {...frosted(ASTRO.orange, { roughness: 0.5 })} />
      </mesh>
      <mesh position={A(-0.015, -0.035, 0.275)} raycast={RAYCAST_OFF}>
        <torusGeometry args={[0.03, 0.008, 6, 16]} />
        <meshStandardMaterial {...frosted(ASTRO.softGrey, { metalness: 0.5 })} />
      </mesh>
      <mesh name="medcargo-bolts" geometry={parts.bolts} raycast={RAYCAST_OFF}>
        <meshStandardMaterial {...frosted(ASTRO.warmWhite, { metalness: 0.5 })} />
      </mesh>
      <mesh name="medcargo-joints" geometry={parts.joints} raycast={RAYCAST_OFF}>
        <meshStandardMaterial {...frosted(ASTRO.softGrey, { metalness: 0.4 })} />
      </mesh>
      <RBox size={[0.024, 0.018, 0.024]} radius={0.006} position={A(-0.02, -0.112, 0.3)}>
        <meshStandardMaterial {...resin(ASTRO.teal, 1.7)} />
      </RBox>
      <RBox size={[0.012, 0.012, 0.2]} radius={0.004} position={A(-0.07, 0.05, 0.04)} rotation={[0.2, 0.3, 0]}>
        <meshStandardMaterial {...frosted(ASTRO.navy, { roughness: 0.6, metalness: 0.2 })} />
      </RBox>
      <GuidePath />
      {/* ⑥ 挂墙铭牌（背板上沿 y1.64，带背板、法线 +Z 朝环心） */}
      <RBox size={[0.6, 0.28, 0.04]} radius={0.015} position={[0, 1.64, -1.27]}>
        <meshStandardMaterial color={ASTRO.navy} roughness={0.5} metalness={0.3} />
      </RBox>
      <mesh position={[0, 1.64, -1.248]} raycast={RAYCAST_OFF}>
        <planeGeometry args={[0.54, 0.25]} />
        <meshBasicMaterial map={sign} toneMapped={false} />
      </mesh>
      {/* ⑦ 氛围光 ×2：医疗侧冷青、货箱侧暖白（低强度短距，站内曝光 0.82 口径）。
          两个光源都必须落在展品「前方」（local z > -0.4）—— 之前暖光埋在货箱体内(z=-0.56)，
          正面朝环心的橙箱/白箱完全吃不到光，读成两个黑方块。 */}
      <pointLight position={[-0.15, FLOOR_TOP + 0.95, -0.3]} color="#a9e4ee" intensity={0.42} distance={2.4} decay={2} />
      {/* 暖补光放在货箱前上方（local z=+0.2 才在展品前方）：原 0.5/dist2.0 太弱，
          上方白箱在橙箱正面的投影把橙箱读成半截黑块；提到 0.95/dist2.6 填平投影区 */}
      <pointLight position={[0.22, FLOOR_TOP + 0.55, 0.2]} color="#ffe2b8" intensity={0.95} distance={2.6} decay={2} />
    </group>
  )
}