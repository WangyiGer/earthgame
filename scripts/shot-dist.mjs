import { chromium } from 'playwright'

const out = process.argv[2] ?? 'C:/Users/WYG/DoubaoWork/earthgame-recovery/dist-boot.jpg'
const url = process.argv[3] ?? 'http://127.0.0.1:5191/?nolock&capture'

const browser = await chromium.launch({
  channel: 'msedge',
  headless: true,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
})
const page = await browser.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 })
const errors = []
page.on('pageerror', (e) => errors.push(String(e)))
page.on('console', (m) => { if (m.type() === 'error') errors.push('console:' + m.text()) })
await page.goto(url, { waitUntil: 'load', timeout: 90_000 })
await page.waitForTimeout(14_000)
await page.screenshot({ path: out, type: 'jpeg', quality: 82 })
console.log('pageerrors=' + errors.length)
if (errors.length) console.log(errors.slice(0, 5).join('\n'))
await browser.close()
