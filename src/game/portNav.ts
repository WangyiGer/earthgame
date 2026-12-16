/**
 * portNav —— 港区 WALK 导航锚（纯数据层）
 * ================================================================
 * UI 层按红线不 import `src/three/` 场景内部变量，而港区方位面板
 * （PortBearingHUD / PortLaunchControl）需要"电梯 / 发射工位"的坐标。
 * 因此在这里复制一份与 `three/earthPortLayout.ts` 同口径的常量：
 *   PORT_SPAWN = [0,0,0]（岛局部原点锚；§306 起 WALK 出生点在 (6,16) 面向发射工位，
 *                        见 FirstPersonController.initialPlayerState('port')）
 *   PORT_DOOR_LOCAL = [0,0,-6]（气闸门 / 升降梯回轨道）
 *   PORT_LAUNCH_PAD_LOCAL = [18,-64]（南侧轨道发射工位）
 * 两侧数值改动时必须同步（earthPortLayout.ts 顶部有同样的注释）。
 */
export const PORT_NAV = {
  elevator: { x: 0, z: -6, range: 4, label: '升降梯 · 回轨道' },
  launchPad: { x: 18, z: -64, range: 10, label: '发射工位' },
} as const
