// 验收：港区步行到发射工位，E 触发发射时序
import { chromium } from 'playwright'

const PORT = process.argv[2] ?? '5191'
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
const OUT = 'C:\\Users\\WYG\\DoubaoWork\\earthgame-recovery'

const browser = await chromium.launch({
  executablePath: EDGE,
  headless: true,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
})
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } })
const errors = []
page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)))

await page.goto(`http://127.0.0.1:${PORT}/?view=port`, { waitUntil: 'load' })
await page.waitForTimeout(18000)
await page.waitForFunction(() => window.__game.getState().cameraMode === 'WALK', null, { timeout: 60000 })
await page.waitForTimeout(2200)

// 传送到发射工位南侧 9 m，正对工位（-Z 方向）
await page.evaluate(() => {
  window.__walkTeleport(18, -55)
  window.__playerSetView(0, -0.05)
})
await page.waitForTimeout(1200)
const near = await page.evaluate(() => ({
  control: !!document.querySelector('[data-testid="port-launch-control"]'),
  prompt: document.querySelector('[data-testid="walk-interact-prompt"]')?.textContent ?? null,
}))
await page.screenshot({ path: `${OUT}\\port-launch-near.jpg`, type: 'jpeg', quality: 74 })

// 按 E 点火
await page.keyboard.press('KeyE')
await page.waitForTimeout(9000)
await page.screenshot({ path: `${OUT}\\port-launch-e.jpg`, type: 'jpeg', quality: 74 })
const after = await page.evaluate(() => ({
  launching: !!document.querySelector('button[title*="中止"]'),
  prompt: document.querySelector('[data-testid="walk-interact-prompt"]')?.textContent ?? null,
}))

await browser.close()
console.log(JSON.stringify({ near, after, errors }, null, 2))
