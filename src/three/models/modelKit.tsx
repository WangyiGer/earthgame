/* eslint-disable react-refresh/only-export-components -- 3D 零件/工具模块：组件与常量函数同文件导出，非 HMR 边界 */
/**
 * 建筑模型共享工具（自 Models.tsx 拆出，2026-12-18）
 * ModelProps / ModelComponent 类型 + 阶段进度推断 phaseInfo + 统一材质工厂（bodyMat/metalMat/armorMat/warnMat/steelMat）+ WarnBar 警示条。
 */

import * as THREE from 'three'
import { type ReactElement } from 'react'
import type { Facility } from '../../game/types'
import { BUILDING_MAP } from '../../game/constants'
import { weatheredProps } from './WeatheredTextures'
import { surface } from '../materials/palette'

export interface ModelProps {
  facility: Facility
  color: string
}

export type ModelComponent = (props: ModelProps) => ReactElement

/* ---------------- 通用工具 ---------------- */

/** 未完工最低高度，避免完全消失 */
export const GROW_MIN = 0.08

/** 从设施实例推出建造进度：grow（纵向比例）+ done（是否完工）。
 * grow 必须封顶 1——否则传入超过 total 的 phase（如装饰用 phase=99）时，
 * 模型会沿 Y 轴被放大数十倍，光柱/缆绳被拉到上百单位，横切俯瞰镜头。 */
export function phaseInfo(facility: Facility) {
  const def = BUILDING_MAP[facility.defId]
  const total = def.phases ?? 1
  const raw = facility.phase / total
  return {
    grow: Math.min(1, Math.max(GROW_MIN, raw)),
    done: facility.phase >= total,
  }
}

/** 主体材质：完工后上主题色 + 微发光；未完工灰色半透（发光压低保陶瓷质感） */
export function bodyMat(color: string, done: boolean, emissive = 0.6) {
  return (
    <meshStandardMaterial
      color={done ? '#4a5560' : '#5a6068'}
      emissive={done ? new THREE.Color(color) : new THREE.Color('#3a3f46')}
      emissiveIntensity={done ? emissive * 0.4 : 0.25}
      roughness={0.5}
      metalness={0.7}
      transparent={!done}
      opacity={done ? 1 : 0.5}
      {...(weatheredProps(1, 0.55) || {})}
    />
  )
}

/** 金属结构件材质：收敛到材质库钢系/合金预设（steelDark=台基/暗色支撑、steelMid=机械件、metal=亮合金），叠加电影做旧板缝/油污/法线 */
export function metalMat(family: 'steelDark' | 'steelMid' | 'metal' = 'steelDark') {
  return (
    <meshStandardMaterial {...surface(family)} {...(weatheredProps(1, 0.5) || {})} />
  )
}

/* ---- 流浪地球视觉 DNA 材质 ---- */

/** 陶瓷装甲面板（流浪地球式灰白硬表面主体：浅灰装甲 + 微金属 + 主题色微发光） */
export function armorMat(color: string, done: boolean, emissive = 0.45) {
  return (
    <meshStandardMaterial
      color={done ? '#b8bec6' : '#5a6068'}
      emissive={new THREE.Color(done ? color : '#3a3f46')}
      emissiveIntensity={done ? emissive * 0.38 : 0.2}
      roughness={0.58}
      metalness={0.42}
      envMapIntensity={0.72}
      transparent={!done}
      opacity={done ? 1 : 0.5}
      {...(weatheredProps(1, 0.6) || {})}
    />
  )
}

/** 橙红警示条（流浪地球标志性橙色 #ff6a1a 系，加亮默认 0.8 保证远处可见） */
export function warnMat(emissive = 0.8) {
  return (
    <meshStandardMaterial
      color="#ff6a1a"
      emissive={new THREE.Color('#ff5a10')}
      emissiveIntensity={emissive}
      roughness={0.5}
      metalness={0.35}
    />
  )
}

/** 深灰结构钢（桁架/管道/支撑）：收敛到材质库 steelDark 预设，叠加电影做旧板缝/油污/法线 */
export function steelMat() {
  return (
    <meshStandardMaterial {...surface('steelDark')} {...(weatheredProps(1, 0.5) || {})} />
  )
}

/** 警示条带（一段橙色装甲条，可旋转贴表面） */
export function WarnBar({
  position,
  size,
  rotation,
}: {
  position: [number, number, number]
  size: [number, number, number]
  rotation?: [number, number, number]
}) {
  return (
    <mesh position={position} rotation={rotation}>
      <boxGeometry args={size} />
      {warnMat(0.55)}
    </mesh>
  )
}
