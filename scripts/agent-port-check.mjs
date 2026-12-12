import { chromium } from 'playwright'

const out = process.argv[2] ?? 'C:/Users/WYG/DoubaoWork/earthgame-recovery/port-check.jpg'
const url = process.argv[3] ?? 'http://127.0.0.1:5191/?nolock&capture'

const browser = await chromium.launch({
  channel: 'msedge',
  headless: true,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
})
const page = await browser.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 })
const errors = []
page.on('pageerror', (e) => errors.push(String(e)))
page.on('console', (m) => {
  if (m.type() === 'error') errors.push('console:' + m.text())
})
const missing = []
page.on('response', (r) => {
  if (r.status() >= 400) missing.push(r.status() + ' ' + r.url())
})

await page.goto(url, { waitUntil: 'load', timeout: 90_000 })
await page.waitForTimeout(6_000)
const start = page.getByText('开始远征', { exact: false }).first()
if (await start.count()) await start.click({ timeout: 10_000 }).catch(() => {})
await page.waitForTimeout(8_000)
// 顶栏星球切换按钮（FPS 下会被暂停遮罩挡住，force 直达按钮本身）
const earth = page.locator('button', { hasText: '地球' }).first()
if (await earth.count()) await earth.click({ timeout: 10_000, force: true }).catch(() => {})
await page.waitForTimeout(12_000)
// V 进入行走（地球侧落到港区）
await page.keyboard.press('v').catch(() => {})
await page.waitForTimeout(16_000)
await page.screenshot({ path: out, type: 'jpeg', quality: 82 })
console.log('pageerrors=' + errors.length)
if (errors.length) console.log(errors.slice(0, 8).join('\n'))
console.log('http4xx=' + missing.length)
if (missing.length) console.log(missing.slice(0, 8).join('\n'))
console.log('probe=' + JSON.stringify(await page.evaluate(() => ({
  port: globalThis.__portActive ?? null,
  earthReady: globalThis.__earthReady ?? null,
})).catch(() => null)))
await browser.close()
