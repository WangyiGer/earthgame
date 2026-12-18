import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { STATION_RING } from '../../game/stationLayout'
import { collisionRegistry } from '../collisionRegistry'
import { ASTRO, RBox, CapsulePod, frosted } from './StationAstroneerKit'

/**
 * §202e 站内二期 · 生活分区（餐饮区 75° / 休眠舱区 285°）
 * ================================================================
 * 布局口径（game/stationLayout.ts）：环心 STATION_RING(-7.38, 0)、环廊行走域
 * rIn 4.05 / rOut 6.98、立柱 r5.55@30°k、设备龛 r7.2@60°k+30°。
 * 已占用：龛 30/90/150/210/270/330（EMU/dressing）、识别环 15/165、控制舱 120°、泊位舱 240°。
 * 本组件占用：**75° 柱间**（餐饮）与 **285° 柱间**（休眠）——均不注册碰撞（贴壁不挡动线）。
 *
 * 画风：§223 Token（ASTRO 暖白/亮橙/青绿/蜜黄），几何一律圆角。
 * 全部纯视觉：raycast 关闭、零碰撞注册、不投影（站内照明口径不动）。
 */

const RING = STATION_RING
/** 环形坐标：角度（度，0°=+X 逆时针）→ 世界坐标 */
function at(angleDeg: number, r: number): [number, number, number] {
  const a = (angleDeg * Math.PI) / 180
  return [RING.cx + r * Math.cos(a), 0, RING.cz + r * Math.sin(a)]
}
/** 面朝环心的 yaw：位于角度 a 处，本地 -Z 指向环壁、+Z 指向环心 */
function faceCenterYaw(angleDeg: number): number {
  const a = (angleDeg * Math.PI) / 180
  return -a - Math.PI / 2
}

/** 站内铭牌贴图（navy 底 + Token 描边 + 双行文字，§223 屏幕语言） */
function makeQuartersSign(title: string, sub: string, accent: string): THREE.CanvasTexture {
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
  ctx.font = 'bold 40px Arial'
  ctx.textAlign = 'center'
  ctx.fillText(title, 128, 58)
  ctx.fillStyle = '#9fb4c6'
  ctx.font = '22px Arial'
  ctx.fillText(sub, 128, 96)
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

/* ------------------------------------------------------------------ */
/* ① 餐饮休息区（75° 柱间，中带 r5.5）                                    */
/* ------------------------------------------------------------------ */

const DINING_ANGLE = 75
/** 餐饮区落位半径：本轮由 5.5 外移到 5.92 —— 贴外壁后内侧（r 4.05–4.55）留出可通行带，
 *  注册 OBB 碰撞后玩家可以绕行而不会被长桌堵死整条环廊 */
const DINING_R = 5.92
const DINING_HW = 0.92
const DINING_HD = 0.94
const SLEEP_ANGLE = 285
const SLEEP_R = 6.55

function DiningNook() {
  const angle = DINING_ANGLE
  const r = DINING_R
  const pos = at(angle, r)
  const yaw = faceCenterYaw(angle)
  const sign = useMemo(() => makeQuartersSign('GALLEY', '餐饮休息区 · 75', ASTRO.orange), [])
  useEffect(() => {
    const [x, , z] = at(DINING_ANGLE, DINING_R)
    collisionRegistry.register({
      id: 'station-dining-nook',
      x,
      z,
      r: 0.85,
      obb: { cx: x, cz: z, hw: DINING_HW, hd: DINING_HD, rot: faceCenterYaw(DINING_ANGLE) },
    })
    return () => collisionRegistry.unregister('station-dining-nook')
  }, [])
  return (
    <group position={pos} rotation={[0, yaw, 0]} name="station-quarters-dining">
      {/* 暖色地毯（柔边贴片，贴地防 z-fight 抬 1cm） */}
      <mesh position={[0, 0.01, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
        <planeGeometry args={[3.2, 2.0]} />
        <meshBasicMaterial color="#5a4632" transparent opacity={0.55} toneMapped={false} />
      </mesh>
      {/* 长桌：桌面 + 双柱脚 */}
      <RBox size={[1.7, 0.06, 0.8]} position={[0, 0.78, 0]}>
        <meshStandardMaterial {...frosted(ASTRO.warmWhite)} />
      </RBox>
      <RBox size={[0.08, 0.75, 0.6]} position={[-0.6, 0.375, 0]}>
        <meshStandardMaterial {...frosted(ASTRO.softGrey)} />
      </RBox>
      <RBox size={[0.08, 0.75, 0.6]} position={[0.6, 0.375, 0]}>
        <meshStandardMaterial {...frosted(ASTRO.softGrey)} />
      </RBox>
      {/* 条凳 ×2（桌两侧）：座面冷灰（旧版整条橙红在环廊里过于抢眼），前沿一道橙饰条点色 */}
      {[-0.75, 0.75].map((z) => (
        <group key={'bench' + z}>
          <RBox size={[1.5, 0.05, 0.32]} position={[0, 0.45, z]}>
            <meshStandardMaterial {...frosted(ASTRO.warmWhite, { roughness: 0.6 })} />
          </RBox>
          <RBox size={[1.5, 0.016, 0.02]} position={[0, 0.425, z + (z > 0 ? 0.155 : -0.155)]}>
            <meshStandardMaterial {...frosted(ASTRO.orange, { roughness: 0.5 })} />
          </RBox>
          <RBox size={[1.3, 0.42, 0.06]} position={[0, 0.21, z]}>
            <meshStandardMaterial {...frosted(ASTRO.softGrey)} />
          </RBox>
        </group>
      ))}
      {/* 桌面杯具 ×2 */}
      <mesh position={[-0.35, 0.86, 0.1]} raycast={() => null}>
        <cylinderGeometry args={[0.035, 0.03, 0.09, 12]} />
        <meshStandardMaterial color={ASTRO.teal} roughness={0.4} />
      </mesh>
      <mesh position={[0.3, 0.86, -0.12]} raycast={() => null}>
        <cylinderGeometry args={[0.035, 0.03, 0.09, 12]} />
        <meshStandardMaterial color={ASTRO.honey} roughness={0.4} />
      </mesh>
      {/* 头顶蜜黄吊灯：吊线接到环廊天花 y=2.29（旧版 0.5m 短线悬在半空） */}
      <mesh position={[0, 1.81, 0]} raycast={() => null}>
        <cylinderGeometry args={[0.012, 0.012, 0.96, 6]} />
        <meshStandardMaterial color={ASTRO.softGrey} />
      </mesh>
      <mesh position={[0, 1.28, 0]} raycast={() => null}>
        <sphereGeometry args={[0.09, 14, 10]} />
        <meshBasicMaterial color={ASTRO.honey} toneMapped={false} />
      </mesh>
      {/* 区位铭牌：贴外壁（窗带之上 y 1.8），带背板、法线 +Z 朝环心 */}
      <RBox size={[0.58, 0.32, 0.04]} radius={0.015} position={[0, 1.8, -1.11]}>
        <meshStandardMaterial color={ASTRO.navy} roughness={0.5} metalness={0.3} />
      </RBox>
      <mesh position={[0, 1.8, -1.088]} raycast={() => null}>
        <planeGeometry args={[0.52, 0.26]} />
        <meshBasicMaterial map={sign} toneMapped={false} />
      </mesh>
    </group>
  )
}

/* ------------------------------------------------------------------ */
/* ② 休眠舱区（285° 柱间，贴壁 r6.55 面朝环心）                           */
/* ------------------------------------------------------------------ */

/** 呼吸指示灯：错相脉冲（不接光源） */
function BreathDot({ position, phase, color = ASTRO.teal }: { position: [number, number, number]; phase: number; color?: string }) {
  const mat = useRef<THREE.MeshBasicMaterial>(null)
  useFrame((s) => {
    if (mat.current) mat.current.opacity = 0.25 + 0.75 * (0.5 + 0.5 * Math.sin(s.clock.elapsedTime * 1.6 + phase))
  })
  return (
    <mesh position={position} raycast={() => null}>
      <sphereGeometry args={[0.035, 10, 8]} />
      <meshBasicMaterial ref={mat} color={color} transparent toneMapped={false} />
    </mesh>
  )
}

function SleepBay() {
  const angle = SLEEP_ANGLE
  const r = SLEEP_R
  const pos = at(angle, r)
  const yaw = faceCenterYaw(angle)
  const sign = useMemo(() => makeQuartersSign('SLEEP-01', '深度休眠 · 深眠位', ASTRO.teal), [])
  // 碰撞：胶囊舱贴壁（圆形 r0.42，加身体余量后仍留出 r 4.05–5.68 的通行带）
  useEffect(() => {
    const [x, , z] = at(SLEEP_ANGLE, SLEEP_R)
    collisionRegistry.register({ id: 'station-sleep-bay', x, z, r: 0.42 })
    return () => collisionRegistry.unregister('station-sleep-bay')
  }, [])
  return (
    <group position={pos} rotation={[0, yaw, 0]} name="station-quarters-sleep">
      {/* 引导光带：径向条（本地 -Z 指向环壁，从中带引到舱位） */}
      <mesh position={[0, 0.012, -0.75]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
        <planeGeometry args={[0.14, 1.5]} />
        <meshBasicMaterial color={ASTRO.teal} transparent opacity={0.5} toneMapped={false} />
      </mesh>
      {/* 舱位铭牌：贴外壁（窗带之上 y 1.72，带背板、法线 +Z 朝环心；旧版悬在舱前 0.62 且背朝观众） */}
      <RBox size={[0.58, 0.32, 0.04]} radius={0.015} position={[0, 1.72, -0.46]}>
        <meshStandardMaterial color={ASTRO.navy} roughness={0.5} metalness={0.3} />
      </RBox>
      <mesh position={[0, 1.72, -0.438]} raycast={() => null}>
        <planeGeometry args={[0.52, 0.26]} />
        <meshBasicMaterial map={sign} toneMapped={false} />
      </mesh>
      {/* 休眠舱本体：§223 CapsulePod（两舱叠放，原点底部中心，正面 +Z=朝环心） */}
      <CapsulePod />
      {/* 呼吸指示灯 ×2（舱体两侧错相） */}
      <BreathDot position={[-0.42, 0.32, -0.28]} phase={0} />
      <BreathDot position={[0.42, 0.75, -0.28]} phase={Math.PI} />
      {/* 舱区顶灯条（蜜黄，自发光） */}
      <RBox size={[0.5, 0.02, 0.12]} position={[0, 1.32, -0.2]}>
        <meshBasicMaterial color={ASTRO.honey} toneMapped={false} />
      </RBox>
    </group>
  )
}

/* ------------------------------------------------------------------ */

export default function StationQuarters() {
  return (
    <group name="station-quarters">
      <DiningNook />
      <SleepBay />
    </group>
  )
}
