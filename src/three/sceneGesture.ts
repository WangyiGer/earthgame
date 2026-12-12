/**
 * 场景鼠标手势守卫：区分“点击”与“拖拽视角”。
 * Orbit/MapControls 使用右键平移、中键旋转，左键保留给选择/建造；
 * 左键按下到抬起位移超过阈值时，抑制 R3F 的 onClick，避免拖完视角误放建筑。
 */
let downX = 0
let downY = 0
let downButton = -1
let dragged = false

export function beginScenePointer(x: number, y: number, button: number) {
  downX = x
  downY = y
  downButton = button
  dragged = false
}

export function endScenePointer(x: number, y: number) {
  if (downButton !== 0) {
    dragged = false
    return
  }
  dragged = Math.hypot(x - downX, y - downY) > 6
}

export function cancelScenePointer() {
  downButton = -1
  dragged = false
}

/** 场景选择/建造回调入口：拖拽后返回 false。 */
export function isSceneClickAllowed(): boolean {
  return !dragged
}
