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
 */
import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { STATION_RING } from '../../game/stationLayout'
import { collisionRegistry } from '../collisionRegistry'
import { mergedBeveledBoxes } from '../models/Greebles'
import { useDisposeOnUnmount } from '../useDisposeOnUnmount'
import { ASTRO, FLOOR_TOP, RBox, frosted, glowGlass, resin } from './StationAstroneerKit'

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

function MedPod() {
  return (
    <group name="medcargo-pod">
      {/* 基座（softGrey）+ 舱体（磨砂暖白） */}
      <RBox size={[0.48, 0.12, 0.46]} radius={0.02} position={[POD.x, FLOOR_TOP + 0.06, POD.z]}>
        <meshStandardMaterial {...frosted(ASTRO.softGrey)} />
      </RBox>
      <RBox size={[0.46, 0.82, 0.42]} radius={0.09} position={[POD.x, FLOOR_TOP + 0.52, POD.z]}>
        <meshStandardMaterial {...frosted(ASTRO.warmWhite)} />
      </RBox>
      {/* 观察窗（发光玻璃）+ 青绿十字灯标 */}
      <RBox size={[0.3, 0.4, 0.02]} radius={0.008} position={[POD.x, FLOOR_TOP + 0.6, POD.z + 0.208]}>
        <meshStandardMaterial {...glowGlass(ASTRO.glass, 0.46, 0.75)} />
      </RBox>
      <RBox size={[0.16, 0.036, 0.012]} radius={0.004} position={[POD.x, FLOOR_TOP + 0.6, POD.z + 0.223]}>
        <meshStandardMaterial {...resin(ASTRO.teal, 1.25)} />
      </RBox>
      <RBox size={[0.036, 0.16, 0.012]} radius={0.004} position={[POD.x, FLOOR_TOP + 0.6, POD.z + 0.223]}>
        <meshStandardMaterial {...resin(ASTRO.teal, 1.25)} />
      </RBox>
      {/* 顶部橙饰条 */}
      <RBox size={[0.44, 0.026, 0.03]} radius={0.006} position={[POD.x, FLOOR_TOP + 0.955, POD.z + 0.185]}>
        <meshStandardMaterial {...frosted(ASTRO.orange, { roughness: 0.5 })} />
      </RBox>
    </group>
  )
}

function MedCabinet() {
  return (
    <group name="medcargo-cabinet">
      <RBox size={[0.3, 1.12, 0.32]} radius={0.03} position={[CAB.x, FLOOR_TOP + 0.58, CAB.z]}>
        <meshStandardMaterial {...frosted(ASTRO.warmWhite)} />
      </RBox>
      {/* 三层抽屉面（略浅）+ 拉手槽 */}
      {[0.36, 0.64, 0.92].map((y) => (
        <group key={y}>
          <RBox size={[0.25, 0.24, 0.014]} radius={0.008} position={[CAB.x, FLOOR_TOP + y, CAB.z + 0.166]}>
            <meshStandardMaterial {...frosted('#d9dee3', { roughness: 0.5 })} />
          </RBox>
          <RBox size={[0.12, 0.018, 0.012]} radius={0.004} position={[CAB.x, FLOOR_TOP + y + 0.06, CAB.z + 0.176]}>
            <meshStandardMaterial {...frosted(ASTRO.softGrey, { metalness: 0.5 })} />
          </RBox>
        </group>
      ))}
      {/* 顶部状态条 + 小屏 */}
      <RBox size={[0.24, 0.022, 0.012]} radius={0.004} position={[CAB.x, FLOOR_TOP + 1.095, CAB.z + 0.168]}>
        <meshStandardMaterial {...resin(ASTRO.teal, 1.2)} />
      </RBox>
    </group>
  )
}

function CargoCrates() {
  // 货箱贴地摆在壁龛角落：N8AO 接触 AO 很近，frosted 默认 metalness 0.35 + envMap 0.5 会把
  // 箱体正面压成近黑方块；改为低金属度 + 高环境反射，颜色才读得出来。
  const paint = (color: string) => ({ color, roughness: 0.55, metalness: 0.06, envMapIntensity: 1.25 })
  return (
    <group name="medcargo-crates">
      {/* 橙框货箱（右前，落地，矮一档不挡器械柜抽屉） */}
      <RBox size={[0.3, 0.26, 0.28]} radius={0.02} position={[0.3, FLOOR_TOP + 0.13, -0.5]}>
        <meshStandardMaterial {...paint(ASTRO.orange)} />
      </RBox>
      {/* 暖白货箱（叠在上方，橙色箱盖） */}
      <RBox size={[0.22, 0.17, 0.22]} radius={0.018} position={[0.29, FLOOR_TOP + 0.345, -0.52]}>
        <meshStandardMaterial {...paint(ASTRO.warmWhite)} />
      </RBox>
      <RBox size={[0.23, 0.022, 0.23]} radius={0.006} position={[0.29, FLOOR_TOP + 0.44, -0.52]}>
        <meshStandardMaterial {...paint(ASTRO.orange)} />
      </RBox>
      {/* 地面小货箱（左前，softGrey） */}
      <RBox size={[0.24, 0.18, 0.22]} radius={0.018} position={[-0.33, FLOOR_TOP + 0.09, -0.48]}>
        <meshStandardMaterial {...paint(ASTRO.softGrey)} />
      </RBox>
    </group>
  )
}

function ServiceArm() {
  // 阶段 P：壁挂检修臂重做 —— 壁挂座 + 肩球关节 + 上臂 → 肘关节（橙色关节箍）→ 前臂 →
  // 腕环 → 青绿工具头（发光线圈 + 镜头），外加一根贴背上沿垂下的线缆。
  return (
    <group name="medcargo-arm" position={[-0.4, FLOOR_TOP + 1.44, -1.24]}>
      {/* 壁挂座（带螺栓帽的厚背板） */}
      <RBox size={[0.13, 0.17, 0.05]} radius={0.015} position={[0, -0.01, -0.005]}>
        <meshStandardMaterial {...frosted(ASTRO.softGrey, { metalness: 0.45 })} />
      </RBox>
      <mesh position={[-0.045, 0.055, 0.022]} rotation={[Math.PI / 2, 0, 0]} raycast={RAYCAST_OFF}>
        <cylinderGeometry args={[0.01, 0.01, 0.012, 8]} />
        <meshStandardMaterial {...frosted(ASTRO.warmWhite, { metalness: 0.5 })} />
      </mesh>
      <mesh position={[0.045, 0.055, 0.022]} rotation={[Math.PI / 2, 0, 0]} raycast={RAYCAST_OFF}>
        <cylinderGeometry args={[0.01, 0.01, 0.012, 8]} />
        <meshStandardMaterial {...frosted(ASTRO.warmWhite, { metalness: 0.5 })} />
      </mesh>
      {/* 肩关节球 */}
      <mesh position={[0.015, 0.0, 0.04]} raycast={RAYCAST_OFF}>
        <sphereGeometry args={[0.036, 14, 10]} />
        <meshStandardMaterial {...frosted(ASTRO.softGrey, { metalness: 0.4 })} />
      </mesh>
      {/* 上臂：肩 → 肘（斜向上外） */}
      <RBox size={[0.042, 0.24, 0.042]} radius={0.012} position={[0.06, 0.045, 0.075]} rotation={[0.5, 0, -0.5]}>
        <meshStandardMaterial {...frosted(ASTRO.warmWhite)} />
      </RBox>
      {/* 肘关节球 + 橙色关节箍 */}
      <mesh position={[0.045, 0.125, 0.128]} raycast={RAYCAST_OFF}>
        <sphereGeometry args={[0.032, 14, 10]} />
        <meshStandardMaterial {...frosted(ASTRO.softGrey, { metalness: 0.4 })} />
      </mesh>
      <mesh position={[0.045, 0.125, 0.128]} raycast={RAYCAST_OFF}>
        <torusGeometry args={[0.034, 0.007, 6, 18]} />
        <meshStandardMaterial {...frosted(ASTRO.orange, { roughness: 0.5 })} />
      </mesh>
      {/* 前臂：肘 → 腕（向前下方伸向货箱上方） */}
      <RBox size={[0.036, 0.26, 0.036]} radius={0.011} position={[0.01, 0.045, 0.2]} rotation={[0.9, 0, 0.2]}>
        <meshStandardMaterial {...frosted(ASTRO.softGrey)} />
      </RBox>
      {/* 腕环 + 工具头（青绿发光树脂） */}
      <mesh position={[-0.015, -0.035, 0.275]} raycast={RAYCAST_OFF}>
        <torusGeometry args={[0.03, 0.008, 6, 16]} />
        <meshStandardMaterial {...frosted(ASTRO.softGrey, { metalness: 0.5 })} />
      </mesh>
      <RBox size={[0.06, 0.06, 0.065]} radius={0.018} position={[-0.02, -0.075, 0.295]}>
        <meshStandardMaterial {...resin(ASTRO.teal, 1.1)} />
      </RBox>
      {/* 工具头镜头（青绿亮点，朝下） */}
      <RBox size={[0.024, 0.018, 0.024]} radius={0.006} position={[-0.02, -0.112, 0.3]}>
        <meshStandardMaterial {...resin(ASTRO.teal, 1.7)} />
      </RBox>
      {/* 线缆：贴背板上沿垂下，弯进上臂根部 */}
      <RBox size={[0.012, 0.012, 0.2]} radius={0.004} position={[-0.07, 0.05, 0.04]} rotation={[0.2, 0.3, 0]}>
        <meshStandardMaterial {...frosted(ASTRO.navy, { roughness: 0.6, metalness: 0.2 })} />
      </RBox>
    </group>
  )
}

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
  useDisposeOnUnmount(sign)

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
    <group position={at(MEDCARGO_ANGLE, BAY_R)} rotation={[0, faceCenterYaw(MEDCARGO_ANGLE), 0]} name="station-medcargo">
      {/* ① 壁龛背板（封住后景，贴外筒壁 z=-1.3 → r 6.8）+ 顶部橙饰条 + 踢脚 */}
      <RBox size={[0.92, 1.8, 0.04]} radius={0.015} position={[0, FLOOR_TOP + 0.9, -1.3]}>
        <meshStandardMaterial {...frosted(ASTRO.warmWhite, { roughness: 0.55 })} />
      </RBox>
      <RBox size={[0.92, 0.03, 0.05]} radius={0.008} position={[0, FLOOR_TOP + 1.81, -1.29]}>
        <meshStandardMaterial {...frosted(ASTRO.orange, { roughness: 0.5 })} />
      </RBox>
      <RBox size={[0.92, 0.1, 0.045]} radius={0.01} position={[0, FLOOR_TOP + 0.05, -1.29]}>
        <meshStandardMaterial {...frosted(ASTRO.softGrey, { metalness: 0.45 })} />
      </RBox>
      {/* 背板青绿灯条 ×2（贴着诊断舱两侧，照亮轮廓） */}
      <RBox size={[0.022, 0.7, 0.014]} radius={0.005} position={[-0.43, FLOOR_TOP + 0.85, -1.275]}>
        <meshStandardMaterial {...resin(ASTRO.teal, 1.1)} />
      </RBox>
      <RBox size={[0.022, 0.7, 0.014]} radius={0.005} position={[0.43, FLOOR_TOP + 0.85, -1.275]}>
        <meshStandardMaterial {...resin(ASTRO.teal, 1.1)} />
      </RBox>
      <MedPod />
      <MedCabinet />
      <CargoCrates />
      <ServiceArm />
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