import { heightAt } from './terrainMath'
import { LUNA_BOARD_NAV } from '../game/walkNav'

/** 月面火箭与登舰点（避开既有阿波罗着陆区/龙门架/爬行车的净空位置）。
 *  登舰点 x/z 与 UI 方位指引共用 `game/walkNav.ts` 单一真相源（S0）。 */
export const LUNA_ROCKET_POS: [number, number, number] = [8, heightAt(8, 9.5), 9.5]
export const LUNA_ROCKET_BOARD: [number, number, number] = [
  LUNA_BOARD_NAV.x,
  heightAt(LUNA_BOARD_NAV.x, LUNA_BOARD_NAV.z),
  LUNA_BOARD_NAV.z,
]
export const LUNA_PLAYER_SPAWN: [number, number, number] = [4.5, 0, 17.8]

/** 发射时间轴（秒）：点火后火箭逐渐加速离地，供火箭与镜头共用。
 *  不给上限：分离后二级还要继续爬升（原来封顶 34 会让二级"停在半空"）。 */
export function rocketLiftAt(t: number): number {
  if (t < 1.25) return 0
  const s = t - 1.25
  return 0.7 * s * s + 1.3 * s
}

/** 推力建立曲线：0.35s 内从 0 升到满推力（点火抖动 + 尾焰铺开），之后保持满推力。 */
export function ignitionRamp(t: number): number {
  if (t <= 0) return 0
  if (t < 0.35) return t / 0.35
  return 1
}
