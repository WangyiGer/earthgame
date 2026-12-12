// §181 M2 硬约束：月尘区/陨石坑禁建。只影响"能否放置"，不进 tick，保住单测可预测性。
// 纯函数，无 DOM/React/three。区域避开种子/loop/4paths/e2e 常用坐标，基线零回归。
import type { BuildingDef } from './types'

export interface NoBuildZone {
  kind: 'dust' | 'crater'
  cx: number
  cy: number
  r: number
  label: string
}

export const LUNA_NO_BUILD: NoBuildZone[] = [
  { kind: 'dust', cx: 25, cy: -20, r: 4, label: '月尘沉积区' },
  { kind: 'crater', cx: -25, cy: 20, r: 4, label: '陨石坑' },
]

/** 硬约束校验：落在禁建区→拒绝（仅月面）。 */
export function noBuildCheck(def: BuildingDef, gx: number, gy: number): { ok: boolean; reason?: string } {
  if (def.planet !== 'luna') return { ok: true }
  for (const z of LUNA_NO_BUILD) {
    if (Math.abs(gx - z.cx) + Math.abs(gy - z.cy) <= z.r) {
      return { ok: false, reason: `${z.label}不可建` }
    }
  }
  return { ok: true }
}