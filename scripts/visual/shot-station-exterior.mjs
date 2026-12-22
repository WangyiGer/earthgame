#!/usr/bin/env node
/**
 * 空间站外观验收截图（交会段 · 固定距离 + 外部自由机位）
 * =====================================================================
 * 用法：
 *   node scripts/visual/shot-station-exterior.mjs --tag=before
 *   node scripts/visual/shot-station-exterior.mjs --tag=after --out=screenshots/station-exterior-after
 *
 * 做什么：
 *   1. 拉起（或复用）dev 服 :5190，无头 Edge 进入「月面 → 空间站」交会段；
 *   2. 通过 dev 模块图直接改写 approach 状态（mode='idle' + 指定 range）把站体冻结在
 *      若干距离，拍座舱视角；
 *   3. 用 DevFreeCamera（window.__c5FreeCam）绕站体拍外部机位，HUD 全部隐藏；
 *   4. 记录 draw call / 三角形 / 贴图数与控制台错误，输出 report.json。
 *
 * 只读验收脚本：不改 src、不写存档（沙盒新档，结束后页面即关闭）。
 */
import { spawn } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const args = process.argv.slice(2)
const opt = (key, fallback) => {
  const hit = args.find((a) => a.startsWith(`--${key}=`))
  return hit ? hit.slice(key.length + 3) : fallback
}
const BASE = opt('base', 'http://127.0.0.1:5190').replace(/\/$/, '')
const TAG = opt('tag', 'shot')
const OUT = path.resolve(ROOT, opt('out', `screenshots/station-exterior-${TAG}`))
const RANGES = opt('ranges', '12000,6000,3000,1200,400').split(',').map(Number)
const LOCK_NOISE = /PointerLockControls: Unable to use Pointer Lock API/

mkdirSync(OUT, { recursive: true })
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

let serverChild = null
async function isUp() {
  try {
    const res = await fetch(BASE, { signal: AbortSignal.timeout(1500) })
    return res.ok
  } catch {
    return false
  }
}
async function ensureServer() {
  if (await isUp()) return 'reused'
  console.log('[station-exterior] dev server 未启动，自动拉起')
  const npmCmd = process.platform === 'win32' ? 'npm.cmd' : 'npm'
  serverChild = spawn(npmCmd, ['run', 'dev', '--', '--host', '127.0.0.1', '--port', '5190', '--strictPort'], {
    cwd: ROOT,
    stdio: 'ignore',
    shell: process.platform === 'win32',
  })
  for (let i = 0; i < 90; i++) {
    await sleep(1000)
    if (await isUp()) return 'spawned'
  }
  throw new Error('dev server 启动超时')
}
function stopServer() {
  if (!serverChild) return
  const pid = serverChild.pid
  serverChild = null
  if (process.platform === 'win32') spawn('taskkill', ['/pid', String(pid), '/T', '/F'], { stdio: 'ignore' })
  else {
    try { process.kill(-pid) } catch { /* ignore */ }
  }
}

const report = { at: new Date().toISOString(), base: BASE, tag: TAG, ranges: RANGES, shots: [], errors: [], warnings: [], info: null }
let browser = null
let exitCode = 0

/** 隐藏 HUD：保留 Canvas 及其祖先链，其余同级节点全部 visibility:hidden */
const hideHud = (page) =>
  page.evaluate(() => {
    const canvas = document.querySelector('canvas')
    if (!canvas) return false
    let node = canvas
    while (node.parentElement && node.parentElement !== document.body) {
      const parent = node.parentElement
      if (parent.children.length > 1) {
        for (const child of parent.children) {
          if (child !== node) child.style.visibility = 'hidden'
        }
      }
      node = parent
    }
    return true
  })

try {
  report.server = await ensureServer()
  browser = await chromium.launch({
    channel: 'msedge',
    headless: true,
    args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-gpu-rasterization', '--disable-frame-rate-limit'],
  })
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 })
  page.on('pageerror', (e) => report.errors.push('PAGEERROR ' + String(e).slice(0, 300)))
  page.on('console', (m) => {
    if (m.type() !== 'error') return
    const text = m.text()
    if (/favicon/i.test(text)) return
    if (LOCK_NOISE.test(text)) { report.warnings.push(text.slice(0, 120)); return }
    report.errors.push('console:' + text.slice(0, 300))
  })

  await page.goto(`${BASE}/?infinite=1&nolock=1`, { waitUntil: 'load', timeout: 240_000 })
  await page.waitForFunction(() => !!window.__game && !!window.__r3gl, null, { timeout: 240_000 })
  await page.waitForSelector('canvas', { timeout: 240_000 })
  await sleep(3000)

  await page.evaluate(() => {
    const g = window.__game
    g.getState().startNewGame('sandbox', 0)
    g.setState({ planet: 'luna', speed: 0, eventsEnabled: false })
  })
  await sleep(5000)
  await page.evaluate(() => window.__game.getState().startRocket('luna-station'))
  await page.waitForFunction(() => window.__game.getState().gameState === 'ROCKET_APPROACH', null, { timeout: 300_000 })
  await sleep(3500) // 等交会白闪淡出

  // 冻结站体：mode='idle' 时 stepApproach 直接 return，range 不再被推进
  const freeze = async (range) => {
    const ok = await page.evaluate(async (r) => {
      const mod = await import('/src/three/rocket/approach.ts')
      const a = mod.approach
      a.mode = 'idle'
      a.range = r
      a.rate = 0
      a.lateral = 0
      return a.range
    }, range)
    await sleep(1400)
    const snap = await page.evaluate(() => window.__approach ?? null)
    return { requested: range, moduleReturned: ok, snapshotRange: snap?.range ?? null, mode: snap?.mode ?? null }
  }
  report.freeze = []

  report.hudHidden = await hideHud(page)

  for (const range of RANGES) {
    const f = await freeze(range)
    report.freeze.push(f)
    const file = path.join(OUT, `${TAG}-cockpit-${String(range).padStart(5, '0')}m.jpg`)
    await page.screenshot({ path: file, type: 'jpeg', quality: 88, timeout: 120_000 })
    report.shots.push(path.relative(ROOT, file).replace(/\\/g, '/'))
  }

  // 外部自由机位：把相机摆到站体坐标系（+Z 朝飞船、环面 XY）的若干方位
  await freeze(3000)
  const cams = [
    { name: 'front35', dir: [0.574, 0.12, 0.819], dist: 1750, fov: 34, look: [0, 0, 0] },
    { name: 'side', dir: [0.985, 0.05, 0.17], dist: 1900, fov: 34, look: [0, 0, 0] },
    { name: 'back25', dir: [-0.40, 0.28, -0.87], dist: 1800, fov: 34, look: [0, 0, -60] },
    { name: 'ring-close', dir: [0.50, 0.52, 0.69], dist: 760, fov: 40, look: [0.62, 0.62, 0] },
    { name: 'dock-close', dir: [0.36, 0.24, 0.90], dist: 470, fov: 38, look: [0, 0, 170] },
  ]
  report.exterior = []
  for (const c of cams) {
    const placed = await page.evaluate((cfg) => {
      const THREE = window.__THREE
      const st = window.__r3scene.getObjectByName('approachStation')
      if (!st || !window.__c5FreeCam) return null
      st.updateWorldMatrix(true, false)
      const center = new THREE.Vector3().setFromMatrixPosition(st.matrixWorld)
      const q = new THREE.Quaternion().setFromRotationMatrix(st.matrixWorld)
      const n = new THREE.Vector3(...cfg.dir).normalize().applyQuaternion(q)
      const look = new THREE.Vector3(...cfg.look).applyQuaternion(q).add(center)
      const pos = center.clone().addScaledVector(n, cfg.dist)
      window.__c5FreeCam(pos.toArray(), look.toArray(), cfg.fov)
      return { center: center.toArray().map((v) => +v.toFixed(1)), pos: pos.toArray().map((v) => +v.toFixed(1)) }
    }, c)
    if (!placed) { report.exterior.push({ name: c.name, error: 'station group or free cam missing' }); continue }
    await sleep(1600)
    const file = path.join(OUT, `${TAG}-ext-${c.name}.jpg`)
    await page.screenshot({ path: file, type: 'jpeg', quality: 88, timeout: 120_000 })
    report.shots.push(path.relative(ROOT, file).replace(/\\/g, '/'))
    report.exterior.push({ name: c.name, ...placed })
  }
  await page.evaluate(() => window.__c5FreeCamOff?.())

  report.info = await page.evaluate(() => window.__r3info?.() ?? null)
  report.camState = await page.evaluate(() => window.__c5CamState ?? null)
  console.log(JSON.stringify({ shots: report.shots.length, freeze: report.freeze, info: report.info, errors: report.errors.length }, null, 2))
  if (report.errors.length) { console.log(report.errors.slice(0, 8).join('\n')); exitCode = 1 }
} catch (e) {
  console.error('[station-exterior] fatal:', e)
  report.fatal = String(e)
  exitCode = 1
} finally {
  if (browser) await browser.close().catch(() => {})
  stopServer()
  writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2))
  console.log(`[station-exterior] report -> ${path.relative(ROOT, path.join(OUT, 'report.json')).replace(/\\/g, '/')} (exit ${exitCode})`)
}
process.exit(exitCode)
