// 无头验收：港区北侧巨构基座三件套施工（?view=port）
// 流程：进港即玩家视角（§306）→ 重置 → 依次传送到三座基座 → 按 E 安装 → 检查 3/3 与主梁
import { chromium } from 'playwright'

const PORT = process.argv[2] ?? '5191'
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
const OUT = 'C:\\Users\\WYG\\DoubaoWork\\earthgame-recovery'

const SITES = [
  { id: 'energy', x: -16, z: 48, standZ: 53.6, label: '能源模块' },
  { id: 'cooling', x: 0, z: 54, standZ: 59.6, label: '冷却塔' },
  { id: 'control', x: 16, z: 48, standZ: 53.6, label: '控制中枢' },
]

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
  constructionText: document.body.innerText.includes('巨构基座'),
}))
await page.screenshot({ path: `${OUT}\\port-construction-orbit-before.jpg`, type: 'jpeg', quality: 74 })

// §306 港区只有玩家视角：进港即自动进入 WALK，不再点「步行进入港区」
await page.waitForFunction(() => window.__game.getState().cameraMode === 'WALK', null, { timeout: 60000 })
await page.waitForTimeout(2600)

// 清掉可能存在的上次施工存档，保证断言从 0/3 开始
const resetDebug = await page.evaluate(() => {
  const reset = document.querySelector('[data-testid="port-construction-reset"]')
  if (!reset) return { found: false }
  const r = reset.getBoundingClientRect()
  const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
  reset.click()
  return { found: true, rect: [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)], topTag: top?.tagName ?? null, topText: (top?.textContent ?? '').slice(0, 24) }
})
await page.waitForTimeout(500)

const steps = []
for (const site of SITES) {
  await page.evaluate(({ x, z }) => {
    const w = window
    w.__walkTeleport?.(x, z)
    w.__playerSetView?.(0, -0.08)
  }, { x: site.x, z: site.standZ })
  await page.waitForTimeout(900)
  const nearest = await page.evaluate(() => window.__playerNearest ?? null)
  await page.screenshot({ path: `${OUT}\\port-construction-${site.id}-standby.jpg`, type: 'jpeg', quality: 74 })
  await page.keyboard.press('KeyE')
  await page.waitForTimeout(1100)
  const body = await page.evaluate(() => document.body.innerText)
  const progress = body.match(/([0-3])\/3/)?.[1] ?? '?'
  steps.push({ site: site.id, nearest, progress, promptSeen: body.includes(site.label) })
  await page.screenshot({ path: `${OUT}\\port-construction-${site.id}-built.jpg`, type: 'jpeg', quality: 74 })
}

// 站到西侧远处，一屏收进三座模块与中央主梁
await page.evaluate(() => {
  const w = window
  w.__walkTeleport?.(-28, 74)
  w.__playerSetView?.(-0.86, 0.3)
})
await page.waitForTimeout(1800)
const final = await page.evaluate(() => ({
  progress: document.body.innerText.match(/([0-3])\/3/)?.[0] ?? null,
  onlineRows: (document.body.innerText.match(/ONLINE/g) ?? []).length,
  beamText: document.body.innerText.includes('主梁点亮') || document.body.innerText.includes('主梁已通电'),
}))
await page.screenshot({ path: `${OUT}\\port-construction-complete.jpg`, type: 'jpeg', quality: 74 })

await page.getByRole('button', { name: /返回地球轨道/ }).click({ timeout: 8000 }).catch(() => null)
await page.waitForTimeout(1200)
await page.screenshot({ path: `${OUT}\\port-construction-orbit-after.jpg`, type: 'jpeg', quality: 74 })

// 刷新恢复：施工状态存 localStorage，进港即 WALK（§306）应仍是 3/3
await page.reload({ waitUntil: 'load' })
await page.waitForTimeout(20000)
await page.waitForFunction(() => window.__game.getState().cameraMode === 'WALK', null, { timeout: 60000 })
await page.waitForTimeout(2400)
const restored = await page.evaluate(() => ({
  progress: document.body.innerText.match(/([0-3])\/3/)?.[0] ?? null,
  onlineRows: (document.body.innerText.match(/ONLINE/g) ?? []).length,
  beamText: document.body.innerText.includes('主梁点亮') || document.body.innerText.includes('主梁已通电'),
}))
await page.screenshot({ path: `${OUT}\\port-construction-restored.jpg`, type: 'jpeg', quality: 74 })

await browser.close()
console.log(JSON.stringify({ orbit, resetDebug, steps, final, restored, errors, failed: failed.slice(0, 8) }, null, 2))
