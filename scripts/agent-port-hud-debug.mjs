// 诊断：港区 WALK 下 WalkReticle 各子层是否存在
import { chromium } from 'playwright'

const PORT = process.argv[2] ?? '5191'
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
const browser = await chromium.launch({
  executablePath: EDGE,
  headless: true,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
})
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } })
await page.goto(`http://127.0.0.1:${PORT}/?view=port`, { waitUntil: 'load' })
await page.waitForTimeout(18000)
await page.waitForFunction(() => window.__game.getState().cameraMode === 'WALK', null, { timeout: 60000 })
await page.waitForTimeout(2500)
const out = await page.evaluate(() => ({
  reticle: !!document.querySelector('[data-testid="walk-reticle-layer"]'),
  crosshair: !!document.querySelector('[data-testid="walk-crosshair"]'),
  bearing: !!document.querySelector('[data-testid="port-bearing-hud"]'),
  launchControl: !!document.querySelector('[data-testid="port-launch-control"]'),
  bodyClass: document.body.className,
  prompt: document.querySelector('[data-testid="walk-interact-prompt"]')?.textContent ?? null,
  zLayers: [...document.querySelectorAll('[data-testid="walk-reticle-layer"] div')].slice(0, 6).map((d) => d.className),
}))
console.log(JSON.stringify(out, null, 2))
await browser.close()
