import { test } from '@playwright/test'

/** 排查 v2：投影已知自发光物体 → readPixels 该屏幕点，判定渲染通路 vs 曝光参数 */
test('debug projected glow probes', async ({ page }) => {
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
    const readPx = (x: number, y: number) => {
      const px = new Uint8Array(4)
      gl.readPixels(Math.floor(x), Math.floor(y), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px)
      return Array.from(px)
    }
    // __project 返回 1600x900 逻辑坐标（y 从顶部）；readPixels y 从底部，canvas 物理 3200x1800
    const probe = (label: string, world: [number, number, number]) => {
      const p = (w.__project as (x: number, y: number, z: number) => { x: number; y: number })(
        world[0], world[1], world[2],
      )
      const px = 2 * p.x
      const py = 1800 - 2 * p.y
      return { label, world, screen: p, rgba: readPx(px, py) }
    }
    const probes = [
      probe('corridor-lamp-near', [-6.6, 1.75, 0]),   // 走廊顶部灯带（toneMapped=false 冷白）
      probe('corridor-lamp-far', [-11.3, 1.75, 0]),   // 走廊远端灯带
      probe('bay-lamp', [-1, 1.08, 0]),               // 站厅顶部灯带
      probe('bay-guide', [0, 0.05, 0]),               // 站厅中线青蓝引导灯带
      probe('airlock-door', [-9.3, 0.4, 0]),          // 气闸门叶
      probe('holo-table', [-17, 0.3, 0]),             // 控制室全息台
      probe('earth', [-6.6, 1.9, -5.6]),              // 舷窗外地球
    ]
    const center = readPx(1600, 900)
    const bloom = w.__bloom ? { intensity: (w.__bloom as any).intensity } : null
    return {
      playerPos: w.__playerPosition ?? null,
      probes,
      center,
      bloom,
      r3info: (w.__r3info as () => any)?.() ?? null,
    }
  })
  console.log('==== PROBES ====')
  console.log(JSON.stringify(result, null, 2))
})