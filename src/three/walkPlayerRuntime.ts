/**
 * 第一人称玩家位姿广播（T2-15 月面小地图）
 * ----------------------------------------------------------------
 * 与 stationRuntime 同款的「模块级可变对象」口径：控制器每帧写、UI 层低频读
 * （150ms interval），避免每帧 setState 打爆渲染。
 */
export const walkPlayer = { x: 0, z: 0, yaw: 0, area: '' }

/**
 * ORBIT 悬停平移目标（T2-18 · 小地图点击聚焦）：
 * LunaMinimap 写、PlayerController 悬停分支每帧向其 lerp；到位后由控制器清 active。
 * 非 playerMode（纯 OrbitControls）时不走这里，走 store.focusCamera。
 */
export const orbitPan = { x: 0, z: 0, active: false }
