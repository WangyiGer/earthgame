#!/usr/bin/env node
/** 生产包冒烟：vite preview → 标题屏 → 开始远征 → 月面场景 → 控制台零报错。 */
import { chromium } from 'playwright'
import { mkdirSync, writeFileSync } from 'node:fs'
import { spawn, spawnSync } from 'node:child_process'
import path from 'node:path'

const ROOT = path.resolve(import.meta.dirname, '../..')
const argv = Object.fromEntries(
  process.argv.slice(2).map((arg) => {
    const match = arg.match(/^--([^=]+)=(.*)$/)
    return match ? [match[1], match[2]] : [arg.replace(/^--/, ''), true]
  }),
)
const BASE = String(argv.base ?? 'http://127.0.0.1:4173').replace(/\/$/, '')
const OUT = path.resolve(ROOT, String(argv.out ?? 'screenshots/release-verify'))
const TAG = String(argv.tag ?? 'prod')
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
mkdirSync(OUT, { recursive: true })

let serverChild = null
async function isUp() {
  try {
    return (await fetch(BASE, { signal: AbortSignal.timeout(1500) })).ok
  } catch {
    return false
  }
}
async function ensureServer() {
  if (await isUp()) return
  const port = new URL(BASE).port || '4173'
  const npmCmd = process.platform === 'win32' ? 'npm.cmd' : 'npm'
  serverChild = spawn(
    npmCmd,
    ['run', 'preview', '--', '--host', '127.0.0.1', '--port', port, '--strictPort'],
    {
      cwd: ROOT,
      stdio: 'ignore',
      shell: process.platform === 'win32',
    },
  )
  for (let i = 0; i < 90; i++) {
    await sleep(1000)
    if (await isUp()) return
  }
  throw new Error(`preview server startup timeout: ${BASE}`)
}
function stopServer() {
  if (process.platform === 'win32') {
    // 阶段 CS：必须同步等待 taskkill 完成；原异步 spawn 紧跟 process.exit 会让 taskkill 未执行就被杀掉，
    // 导致 vite preview 孤儿进程常驻 4173。按「自身子进程树 + 端口实际监听 PID」双保险清理。
    const port = Number(new URL(BASE).port || '4173')
    const ps = `Get-NetTCPConnection -LocalPort ${port} -State Listen -ErrorAction SilentlyContinue | Select-Object -ExpandProperty OwningProcess -Unique | ForEach-Object { taskkill /PID $_ /T /F 2>$null }`
    spawnSync('powershell.exe', ['-NoProfile', '-Command', ps], { stdio: 'ignore' })
    if (serverChild?.pid)
      spawnSync('taskkill', ['/pid', String(serverChild.pid), '/T', '/F'], { stdio: 'ignore' })
  } else if (serverChild?.pid) {
    try {
      process.kill(-serverChild.pid)
    } catch {
      /* ignore */
    }
  }
  serverChild = null
}

const report = { at: new Date().toISOString(), base: BASE, steps: {}, errors: [], shots: [], ok: false }
let browser
try {
  await ensureServer()
  browser = await chromium.launch({
    channel: 'msedge',
    headless: true,
    args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=d3d11', '--enable-unsafe-swiftshader'],
  })
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 })
  page.on('pageerror', (error) => report.errors.push(`PAGEERROR ${String(error.message).slice(0, 300)}`))
  page.on('console', (message) => {
    if (message.type() === 'error' && !/favicon/i.test(message.text())) {
      report.errors.push(`CONSOLE ${message.text().slice(0, 300)}`)
    }
  })

  await page.goto(`${BASE}/?nolock`, { waitUntil: 'domcontentloaded', timeout: 180_000 })
  await page.waitForFunction(() => !!window.__game, null, { timeout: 180_000 })
  await page
    .locator('button:not([disabled])', { hasText: '开始远征' })
    .first()
    .waitFor({ state: 'visible', timeout: 150_000 })
  await page.waitForTimeout(3000)
  report.steps.title = await page.evaluate(() => {
    const state = window.__game.getState()
    const canvas = document.querySelector('canvas')
    return {
      started: state.started,
      view: state.view,
      planet: state.planet,
      canvas: canvas ? { width: canvas.width, height: canvas.height } : null,
    }
  })
  const titleShot = path.join(OUT, `${TAG}-01-title.png`)
  await page.screenshot({ path: titleShot, timeout: 120_000 })
  report.shots.push(path.relative(ROOT, titleShot).replace(/\\/g, '/'))

  await page.locator('button:not([disabled])', { hasText: '开始远征' }).first().click({ timeout: 150_000 })
  await page.waitForFunction(() => window.__game.getState().started === true, null, { timeout: 90_000 })
  await page.locator('canvas').first().waitFor({ state: 'visible', timeout: 90_000 })
  await page.waitForTimeout(5000)
  report.steps.started = await page.evaluate(() => {
    const state = window.__game.getState()
    return {
      started: state.started,
      view: state.view,
      planet: state.planet,
      gameState: state.gameState,
      playerMode: state.playerMode,
    }
  })
  report.fps = await page.evaluate(async () => {
    const gaps = []
    await new Promise((resolve) => {
      let last = performance.now()
      const frame = (now) => {
        gaps.push(now - last)
        last = now
        if (gaps.length >= 60) resolve()
        else requestAnimationFrame(frame)
      }
      requestAnimationFrame(frame)
    })
    gaps.shift()
    return Math.round(1000 / (gaps.reduce((sum, value) => sum + value, 0) / gaps.length))
  })
  const gameShot = path.join(OUT, `${TAG}-02-game.png`)
  await page.screenshot({ path: gameShot, timeout: 120_000 })
  report.shots.push(path.relative(ROOT, gameShot).replace(/\\/g, '/'))

  report.ok =
    report.errors.length === 0 &&
    report.steps.started.started &&
    report.steps.started.view === 'game' &&
    report.steps.started.planet === 'luna' &&
    !!report.steps.title.canvas
} catch (error) {
  report.error = String(error && error.message ? error.message : error).slice(0, 500)
} finally {
  await browser?.close()
  stopServer()
}

const reportPath = path.join(OUT, `${TAG}-report.json`)
writeFileSync(reportPath, `${JSON.stringify(report, null, 2)}\n`)
console.log(
  JSON.stringify({ ...report, report: path.relative(ROOT, reportPath).replace(/\\/g, '/') }, null, 2),
)
process.exitCode = report.ok ? 0 : 1
