import { chromium } from 'playwright'

const model = process.argv[2] ?? 'SM_PlanetaryEngineV82.glb'
const out = process.argv[3] ?? 'C:/Users/WYG/DoubaoWork/earthgame-recovery/viewer.jpg'
const extra = process.argv[4] ?? ''

const browser = await chromium.launch({
  channel: 'msedge',
  headless: true,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
})
const page = await browser.newPage({ viewport: { width: 1280, height: 860 } })
const errs = []
page.on('pageerror', (e) => errs.push('PAGE ' + e.message))
page.on('console', (m) => { if (m.type() === 'error') errs.push('CONSOLE ' + m.text().slice(0, 200)) })
page.on('requestfailed', (r) => errs.push('REQ ' + r.url().slice(0, 120)))
await page.goto('http://127.0.0.1:5191/viewer.html?m=' + encodeURIComponent(model) + extra, {
  waitUntil: 'load',
  timeout: 60_000,
})
await page.waitForTimeout(9000)
const ready = await page.evaluate(() => window.__viewerReady === true)
const err = await page.evaluate(() => window.__viewerError ?? '')
const hud = await page.evaluate(() => document.getElementById('hud')?.textContent ?? '')
await page.screenshot({ path: out, type: 'jpeg', quality: 88 })
console.log('ready=' + ready, 'hud=' + hud, err ? 'err=' + err : '', errs.slice(0, 3).join(' | '))
await browser.close()
