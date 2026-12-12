import { chromium } from 'playwright'

const out = process.argv[2] ?? 'C:/Users/WYG/DoubaoWork/earthgame-recovery/showroom-before.jpg'
const browser = await chromium.launch({
  channel: 'msedge',
  headless: true,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
})
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } })
const logs = []
page.on('pageerror', (e) => logs.push('ERR ' + e.message))
await page.goto('http://127.0.0.1:5191/?nolock&capture', { waitUntil: 'load', timeout: 90_000 })
await page.waitForTimeout(6000)

// 进游戏
for (const t of ['开始远征', '开始远征']) {
  const btn = page.getByText(t, { exact: false }).first()
  if (await btn.count()) { await btn.click().catch(() => {}); break }
}
await page.waitForTimeout(6000)

// 打开模型展示间
const modelBtn = page.getByText('模型', { exact: false }).first()
if (await modelBtn.count()) {
  await modelBtn.click().catch(() => {})
} else {
  logs.push('model button not found')
}
await page.waitForTimeout(9000)
await page.screenshot({ path: out, type: 'jpeg', quality: 85 })
console.log(logs.slice(0, 5).join('\n'))
console.log('shot ->', out)
await browser.close()
