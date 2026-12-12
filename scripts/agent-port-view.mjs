// 无头验收：港区视图（?view=port）：轨道观察 → 步行 → 前进 → 发射时序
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
const failed = []
page.on('pageerror', (e) => errors.push(String(e).slice(0, 220)))
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 220)) })
page.on('requestfailed', (r) => failed.push(r.url().slice(-70)))

await page.goto(`http://127.0.0.1:${PORT}/?view=port`, { waitUntil: 'load' })
await page.waitForTimeout(20000)

const orbit = await page.evaluate(() => ({
  canvas: !!document.querySelector('canvas'),
  title: document.body.innerText.includes('地球港区'),
  walkTeleport: typeof window.__walkTeleport,
}))
await page.screenshot({ path: `${OUT}\\port-view.jpg`, type: 'jpeg', quality: 74 })

// 进入步行
await page.getByRole('button', { name: /步行进入港区/ }).click({ timeout: 8000 })
await page.waitForTimeout(2500)
const walking = await page.evaluate(() => ({
  walkTeleport: typeof window.__walkTeleport,
  playerSetView: typeof window.__playerSetView,
}))
await page.screenshot({ path: `${OUT}\\port-walk.jpg`, type: 'jpeg', quality: 74 })

// 按 W 前进 1.6 s（指针锁在无头下拿不到，但键盘位移不需要指针锁）
await page.keyboard.down('KeyW')
await page.waitForTimeout(1600)
await page.keyboard.up('KeyW')
await page.waitForTimeout(400)
await page.screenshot({ path: `${OUT}\\port-walk-forward.jpg`, type: 'jpeg', quality: 74 })

// 回轨道视角再播发射
await page.getByRole('button', { name: /退出步行/ }).click({ timeout: 8000 }).catch(() => null)
await page.waitForTimeout(1200)
await page.getByRole('button', { name: /播放发射时序/ }).click({ timeout: 8000 }).catch(() => null)
await page.waitForTimeout(10000)
await page.screenshot({ path: `${OUT}\\port-view-launch.jpg`, type: 'jpeg', quality: 74 })

await browser.close()
console.log(JSON.stringify({ orbit, walking, errors, failed: failed.slice(0, 8) }, null, 2))
