/**
 * S0 · WALK 导航锚（纯数据层，不 import three / 不依赖渲染）
 * ================================================================
 * 期 1 登舰方位指引需要「登舰点坐标 + 可交互半径」，但 UI 层按
 * AGENTS.md §7.1 红线不得 import `src/three/` 场景内部变量。
 * 因此把这两个值提到 game 层作单一真相源，`three/lunarLaunch.ts`
 * 与 `ui/ShipBearingHUD.tsx` 同读此处，避免两处硬编码漂移。
 *
 * 值来源：`lunarLaunch.ts` 的 LUNA_ROCKET_BOARD 与
 * `FirstPersonController.tsx` INTERACTIONS.luna[0].range（2.5m）。
 */
export const LUNA_BOARD_NAV = {
  /** 登舰点世界坐标 [x, z]（y 由地形 heightAt 决定，导航只用平面） */
  x: 8,
  z: 11.4,
  /** 原生 E 交互半径（米）：进入后方位指引切换为「按 E 登舰」 */
  range: 2.5,
  /** 指引上显示的目标名 */
  label: '登月火箭',
} as const
