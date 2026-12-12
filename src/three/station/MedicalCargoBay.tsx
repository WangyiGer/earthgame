/**
 * §225 医疗舱 + 货舱（105° 柱间）——骨架占位，Agent C 填充
 * ---------------------------------------------------------------------------
 * 主题：医疗舱（白舱体+青绿医疗灯+两列诊断舱位）与货舱（橙边货箱架+检修臂）
 * 组合柱间——Astroneer 画风 strictly Token 表。占位：195° 柱间（已占用：龛 30/90/150/210/270/330、
 * 识别环 15/165、控制舱 120、泊位舱 240、餐饮 75、休眠 285）。
 * 约律：贴壁不挡动线（零碰撞注册、raycast 全关）、中带 r≈5.5、FLOOR_TOP 0.15、
 * 面数预算 ≤1.2 万 tri、Token 只用 ASTRO 表。
 */
import { useMemo } from 'react'
import * as THREE from 'three'
import { ASTRO, FLOOR_TOP, RBox } from './StationAstroneerKit'

export const MEDCARGO_ANGLE = 105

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

export default function MedicalCargoBay() {
  const sign = useMemo(() => makeBaySign('MED+BAY', '医疗·货舱 · 105', ASTRO.orange), [])
  const a = (MEDCARGO_ANGLE * Math.PI) / 180
  const r = 5.5
  return (
    <group position={[Math.cos(a) * r, 0, Math.sin(a) * r]} rotation={[0, -a, 0]}>
      {/* 占位铭牌柱：Agent C 填充诊断舱位/医疗灯/货箱架/检修臂（删除本占位） */}
      <RBox size={[0.08, 0.75, 0.6]} position={[0, FLOOR_TOP + 0.375, 0]} name="medcargo-stub">
        <meshStandardMaterial color={ASTRO.warmWhite} roughness={0.6} metalness={0.35} />
      </RBox>
      <mesh position={[0, FLOOR_TOP + 1.05, 0.31]} raycast={() => null}>
        <planeGeometry args={[0.5, 0.25]} />
        <meshBasicMaterial map={sign} toneMapped={false} />
      </mesh>
    </group>
  )
}
