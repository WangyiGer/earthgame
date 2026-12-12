import { test } from '@playwright/test'

/** 排查 v3：全画布 readPixels 网格 + 相机/雾/场景树 dump —— 定位黑区形状 */
test('debug full-frame grid + scene tree', async ({ page }) => {
  await page.goto('/?capture')
  await page.waitForSelector('canvas', { timeout: 60000 })
  await page.waitForTimeout(2500)
  await page.evaluate(() => {
    const g = (window as unknown as { __game: { getState: () => any } }).__game.getState()
    if (!g.started) g.startNewGame('sandbox')
    g.setView('station')
  })
  await page.waitForTimeout(3000)
  const result = await page.evaluate(() => {
    const w = window as unknown as Record<string, any>
    const canvas = document.querySelector('canvas') as HTMLCanvasElement | null
    if (!canvas) return { error: 'no canvas' }
    const gl = canvas.getContext('webgl2') as WebGL2RenderingContext | null
    if (!gl) return { error: 'no webgl2' }
    const W = gl.drawingBufferWidth
    const H = gl.drawingBufferHeight
    // 12×6 readPixels 网格（物理坐标）
    const grid: Array<{ gx: number; gy: number; rgba: number[]; lum: number }> = []
    for (let gy = 0; gy < 6; gy++) {
      for (let gx = 0; gx < 12; gx++) {
        const x = Math.floor(((gx + 0.5) / 12) * W)
        const y = Math.floor(((gy + 0.5) / 6) * H)
        const px = new Uint8Array(4)
        gl.readPixels(x, y, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px)
        const lum = px[0] * 0.3 + px[1] * 0.59 + px[2] * 0.11
        grid.push({ gx, gy, rgba: Array.from(px), lum: Math.round(lum) })
      }
    }
    // 相机与雾
    const scene = w.__r3scene
    const camera = w.__r3camera
    const camInfo = camera
      ? {
          pos: camera.position.toArray().map((n: number) => Number(n.toFixed(3))),
          fov: camera.fov,
          aspect: Number(camera.aspect.toFixed(3)),
          near: camera.near,
          far: camera.far,
          quat: camera.quaternion.toArray().map((n: number) => Number(n.toFixed(3))),
        }
      : null
    const fog = scene?.fog ? { type: scene.fog.type, color: scene.fog.color?.getHexString?.(), density: scene.fog.density } : null
    // 场景树前两层
    const tree =
      scene?.children?.slice(0, 30).map((c: any) => ({
        type: c.type,
        name: (c.name || '').slice(0, 24),
        visible: c.visible,
        children: c.children?.length ?? 0,
        pos: c.position ? c.position.toArray().map((n: number) => Number(n.toFixed(2))) : null,
      })) ?? null
    return { W, H, grid, camInfo, fog, tree, playerPos: w.__playerPosition ?? null }
  })
  console.log('==== GRID + TREE ====')
  console.log(JSON.stringify(result, null, 2))
})