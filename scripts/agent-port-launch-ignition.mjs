// 验收：港区轨道视图播放发射时序，点火阶段的降噪水雾 / 地面烟团 / 火花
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
await page.getByRole('button', { name: /播放发射时序/ }).click({ timeout: 8000 })

await page.waitForTimeout(950)
await page.screenshot({ path: `${OUT}\\port-launch-ignition-1s.jpg`, type: 'jpeg', quality: 74 })
await page.waitForTimeout(900)
await page.screenshot({ path: `${OUT}\\port-launch-ignition-2s.jpg`, type: 'jpeg', quality: 74 })
await page.waitForTimeout(7000)
await page.screenshot({ path: `${OUT}\\port-launch-ignition-9s.jpg`, type: 'jpeg', quality: 74 })

const state = await page.evaluate(() => ({
  launching: !!document.querySelector('button[title*="中止"]'),
  control: document.querySelector('[data-testid="port-launch-control"]')?.textContent ?? null,
}))
await browser.close()
console.log(JSON.stringify({ state, errors }, null, 2))
