import { chromium } from 'playwright'

const out = process.argv[2] ?? 'C:/Users/WYG/DoubaoWork/earthgame-recovery/boot-luna.jpg'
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
await page.goto(url, { waitUntil: 'load', timeout: 90_000 })
await page.waitForTimeout(6_000)
// 进入远征（跳过标题屏）
const start = page.getByText('开始远征', { exact: false }).first()
if (await start.count()) {
  await start.click({ timeout: 10_000 }).catch(() => {})
}
await page.waitForTimeout(16_000)
await page.screenshot({ path: out, type: 'jpeg', quality: 82 })
console.log('pageerrors=' + errors.length)
if (errors.length) console.log(errors.slice(0, 6).join('\n'))
console.log('probe=' + JSON.stringify(await page.evaluate(() => ({
  view: globalThis.__view ?? null,
  planet: globalThis.__planet ?? null,
  port: globalThis.__portActive ?? null,
  dig: !!globalThis.__digChunk,
})).catch(() => null)))
await browser.close()
