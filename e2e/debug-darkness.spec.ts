import { test } from '@playwright/test'

/** 一次性排查：站内画面过暗——dump 游戏状态 / 全屏 DOM 遮罩层 / WebGL 帧缓冲像素 */
test('debug station darkness', async ({ page }) => {
  await page.goto('/?capture')
  await page.waitForSelector('canvas', { timeout: 60000 })
  await page.waitForTimeout(2500)
  await page.evaluate(() => {
    const g = (window as unknown as { __game: { getState: () => any } }).__game.getState()
    if (!g.started) g.startNewGame('sandbox')
    g.setView('station')
  })
  await page.waitForTimeout(3000)
  const dump = await page.evaluate(() => {
    const g = (window as unknown as { __game: { getState: () => any } }).__game.getState()
    const layers: unknown[] = []
    for (const el of Array.from(document.querySelectorAll<HTMLElement>('body *'))) {
      const cs = getComputedStyle(el)
      if ((cs.position === 'fixed' || cs.position === 'absolute') && el.offsetWidth > 1200 && el.offsetHeight > 700) {
        layers.push({
          tag: el.tagName,
          cls: (el.className || '').toString().slice(0, 70),
          opacity: cs.opacity,
          bg: cs.backgroundColor,
          zIndex: cs.zIndex,
          size: `${el.offsetWidth}x${el.offsetHeight}`,
        })
      }
    }
    const w = window as unknown as Record<string, unknown>
    // WebGL 帧缓冲采样：preserveDrawingBuffer 已由 ?capture 开启
    const canvas = document.querySelector('canvas') as HTMLCanvasElement | null
    let glPixels: unknown = null
    if (canvas) {
      const gl = canvas.getContext('webgl2') as WebGL2RenderingContext | null
      if (gl) {
        const pts: unknown[] = []
        const probes: Array<[string, number, number]> = [
          ['center', gl.drawingBufferWidth / 2, gl.drawingBufferHeight / 2],
          ['upper', gl.drawingBufferWidth / 2, gl.drawingBufferHeight * 0.75],
          ['lower', gl.drawingBufferWidth / 2, gl.drawingBufferHeight * 0.25],
          ['left', gl.drawingBufferWidth * 0.25, gl.drawingBufferHeight / 2],
          ['right', gl.drawingBufferWidth * 0.75, gl.drawingBufferHeight / 2],
        ]
        for (const [name, x, y] of probes) {
          const px = new Uint8Array(4)
          gl.readPixels(Math.floor(x), Math.floor(y), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px)
          pts.push({ name, rgba: Array.from(px) })
        }
        glPixels = pts
      }
    }
    return {
      state: {
        view: g.view, gameState: g.gameState, playerMode: g.playerMode,
        started: g.started, systemOpen: g.systemOpen, cinematic: g.cinematic,
        travel: g.travel, speed: g.speed, doors: g.doors,
      },
      player: { position: w.__playerPosition ?? null, nearest: w.__playerNearest ?? null },
      r3info: (w.__r3info as (() => unknown) | undefined)?.() ?? null,
      canvasSize: canvas ? `${canvas.width}x${canvas.height}` : null,
      glPixels,
      overlayLayers: layers,
    }
  })
  console.log('==== DUMP ====')
  console.log(JSON.stringify(dump, null, 2))
})