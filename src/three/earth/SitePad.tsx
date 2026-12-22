/* eslint-disable react-refresh/only-export-components -- 3D 零件/工具模块：组件与常量函数同文件导出，非 HMR 边界 */
import { useEffect, useMemo } from 'react'
import { mergedBoxes, type BoxSpec } from '../models/Greebles'
import { getHazardBandTexture } from '../studio/studioTextures'

/**
 * 设施场地包（地球主场景 · 2026-10-25 美术指令：环境搬进主场景）
 * ----------------------------------------------------------------
 * 玩家建造的每座设施脚下的工地印记：黄黑警示涂装机坪 + 边缘警示环带
 * + 微型重型运载车 + 工人剪影——太空俯瞰下的巨物尺度锚点（电影同款
 * 「万机之下车如蚁」构图）。全部确定性（uid 哈希驱动布局），mergedBoxes
 * 单 mesh，成本可忽略。本地坐标系：+Y 沿径向朝天，机坪躺 XZ 平面。
 */

/** 微型重型运载车（六轮三轴箱式，box 级剪影） */
const TRUCK_SPECS: BoxSpec[] = [
  { p: [0, 0.012, 0], s: [0.26, 0.016, 0.05], r: [0, 0, 0] }, // 车架
  { p: [0.08, 0.028, 0], s: [0.08, 0.024, 0.046], r: [0, 0, 0] }, // 驾驶室
  { p: [-0.05, 0.03, 0], s: [0.14, 0.026, 0.05], r: [0, 0, 0] }, // 货厢
  { p: [0.093, 0.045, 0], s: [0.012, 0.012, 0.03], r: [0, 0, 0] }, // 警示灯
  { p: [0.1, 0.028, 0.027], s: [0.014, 0.008, 0.008], r: [0, 0, 0] }, // 大灯 L
  { p: [0.1, 0.028, -0.027], s: [0.014, 0.008, 0.008], r: [0, 0, 0] }, // 大灯 R
]
const TRUCK_WHEELS: BoxSpec[] = [
  { p: [0.085, 0.007, 0.028], s: [0.03, 0.014, 0.008], r: [0, 0, 0] },
  { p: [0, 0.007, 0.028], s: [0.03, 0.014, 0.008], r: [0, 0, 0] },
  { p: [-0.085, 0.007, 0.028], s: [0.03, 0.014, 0.008], r: [0, 0, 0] },
  { p: [0.085, 0.007, -0.028], s: [0.03, 0.014, 0.008], r: [0, 0, 0] },
  { p: [0, 0.007, -0.028], s: [0.03, 0.014, 0.008], r: [0, 0, 0] },
  { p: [-0.085, 0.007, -0.028], s: [0.03, 0.014, 0.008], r: [0, 0, 0] },
]

/** 工人剪影（0.035 单位，箱块小人） */
function figureSpec(x: number, z: number, rot: number): BoxSpec[] {
  return [
    { p: [x, 0.009, z], s: [0.007, 0.018, 0.009], r: [0, rot, 0] },
    { p: [x, 0.024, z], s: [0.009, 0.014, 0.007], r: [0, rot, 0] },
    { p: [x, 0.034, z], s: [0.006, 0.005, 0.006], r: [0, rot, 0] },
  ]
}

function uidHash(uid: string): number {
  let h = 0
  for (let i = 0; i < uid.length; i++) h = (Math.imul(h, 31) + uid.charCodeAt(i)) >>> 0
  return h
}

/** 各层级机坪半径（L0 / L1 / L2）；远景灯群复用同一口径 */
export const SITE_PAD_R = [0.52, 0.78, 1.05]
const PAD_R = SITE_PAD_R

export default function SitePad({ tier, uid }: { tier: number; uid: string }) {
  const hazard = useMemo(() => {
    const tex = getHazardBandTexture()
    tex.repeat.set(10 + tier * 6, 1)
    return tex
  }, [tier])

  const truckGeo = useMemo(() => mergedBoxes([...TRUCK_SPECS, ...TRUCK_WHEELS]), [])
  const figuresGeo = useMemo(() => {
    const h = uidHash(uid)
    const a1 = ((h % 360) * Math.PI) / 180
    const a2 = a1 + 0.9
    return mergedBoxes([...figureSpec(Math.cos(a1) * 0.16, Math.sin(a1) * 0.16, a1), ...figureSpec(Math.cos(a2) * 0.2, Math.sin(a2) * 0.2, a2)])
  }, [uid])
  useEffect(() => () => { truckGeo.dispose(); figuresGeo.dispose() }, [truckGeo, figuresGeo])

  const r = PAD_R[tier] ?? PAD_R[0]
  const h = uidHash(uid)
  const truckA = ((h % 17) / 17) * Math.PI * 2
  const truckX = Math.cos(truckA) * (r * 0.62)
  const truckZ = Math.sin(truckA) * (r * 0.62)

  return (
    <group name="site-pad">
      {/* 机坪底盘（深色工地铺面） */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.004, 0]} raycast={() => null}>
        <circleGeometry args={[r, 28]} />
        <meshStandardMaterial color="#242b32" roughness={0.92} metalness={0.05} />
      </mesh>
      {/* 黄黑警示环带（涂装） */}
      <mesh position={[0, 0.012, 0]} raycast={() => null}>
        <cylinderGeometry args={[r, r, 0.02, 36, 1, true]} />
        <meshStandardMaterial map={hazard} roughness={0.8} metalness={0.1} />
      </mesh>
      {/* 微型运载车 + 工人剪影（尺度锚点） */}
      <group position={[truckX, 0, truckZ]} rotation={[0, -truckA + Math.PI / 2 + ((h >> 5) % 40) * 0.01, 0]}>
        <mesh geometry={truckGeo} raycast={() => null} castShadow>
          <meshStandardMaterial color="#2e3a44" metalness={0.6} roughness={0.5} />
        </mesh>
      </group>
      <mesh geometry={figuresGeo} raycast={() => null}>
        <meshStandardMaterial color="#161d24" roughness={0.9} />
      </mesh>
    </group>
  )
}
