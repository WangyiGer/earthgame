// 无头验收：展示间 demo:* 分支（地球侧 6 个集群）
// 用法：node scripts/agent-showroom-demo.mjs
// 依赖：vite preview 已在 5191 端口运行
import { chromium } from 'playwright'

const IDS = [
  'demo:earth_four_ring',
  'demo:earth_twin_ring',
  'demo:earth_orbital_port',
  'demo:earth_launch_base',
  'demo:station_base',
  'demo:earth_industrial_base',
]

const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'

const browser = await chromium.launch({
  executablePath: EDGE,
  headless: true,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
})

const report = []
for (const id of IDS) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  const errors = []
  page.on('pageerror', (e) => errors.push(String(e)).slice(0, 200))
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 200)) })
  await page.goto(`http://127.0.0.1:5191/?view=showroom&model=${encodeURIComponent(id)}`, { waitUntil: 'load' })
  await page.waitForTimeout(9000)
  const tag = id.replace(/[^a-z0-9]+/gi, '_')
  await page.screenshot({ path: `C:\\Users\\WYG\\DoubaoWork\\earthgame-recovery\\demo-${tag}.jpg`, type: 'jpeg', quality: 72 })
  report.push({ id, errors })
  await page.close()
}

await browser.close()
console.log(JSON.stringify({ ok: report.every((r) => r.errors.length === 0), report }, null, 2))
