#!/usr/bin/env node
/**
 * 月面基地 · 展示馆展品入世 无头验收（阶段 AE）
 * ============================================================================
 * 用法：node scripts/visual/check-luna-exhibits.mjs [--base=http://127.0.0.1:5190]
 *
 * 验收项（全程无头系统 Edge + SwiftShader，不弹窗、不抢屏）：
 *   1. 远征开局进入月面，等待 5 件展示馆 GLB 全部 onReady
 *      （window.__lunaExhibits.ready 长度 = 5，由 LunaGalleryExhibits 在 DEV 下写出）
 *   2. 5 件展品各自挂到了全部预期材质名（PBR 贴图 / 信标灯芯 / 居住舱玻璃）
 *   3. 圆形碰撞已注册：每件中心 __blockedProbe(x,z).registry === true，12m 外空地为 false
 *   4. 默认出生点第三人称 HUD 画面截图 00-spawn.jpg（HUD 可见）
 *   5. 5 个近景机位（隐藏 HUD 仅留 canvas）分别对准 5 件展品：
 *      nav-beacon / docking-collar / engine-nozzle / he3-cryo-tank / habitat-module
 *   6. 控制台 0 error（favicon 404 与 PointerLock 无头噪声除外）
 *
 * 产物：screenshots/luna-exhibits/{00-spawn,01-nav-beacon,02-docking-collar,03-engine-nozzle,04-he3-cryo-tank,05-habitat-module}.jpg + report.json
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
const OUT = path.join(ROOT, 'screenshots', 'luna-exhibits')
const VIEWPORT = { width: 1600, height: 900 }
const LOCK_NOISE = /PointerLockControls: Unable to use Pointer Lock API/

/**
 * 展品落点（阶段 AZ 总平面规划后与 src/three/lunaBaseLayout.ts 的 LUNA_EXHIBIT_SPOTS 对齐）。
 * `away` 为显式空地点（12m 偏移已废弃：新落点周边 12m 内多有别的资产/环道）。
 */
const EXPECTED = [
  {
    id: 'exhibit-nav-beacon',
    name: '夜航引导信标',
    at: [30, 78],
    away: [40, 96],
    mats: ['M_BeaconTitanium', 'M_BeaconCopper', 'G_BeaconLamp'],
  },
  {
    id: 'exhibit-docking-collar',
    name: '轨道对接环试验件',
    at: [-29.5, 95],
    away: [-12, 96],
    mats: ['M_CollarTitanium', 'M_CollarCopper'],
  },
  {
    id: 'exhibit-engine-nozzle',
    name: '主引擎喷口试车件',
    at: [50, -13.5],
    away: [44, -6],
    mats: ['M_NozzleTitanium', 'M_NozzleIron', 'M_NozzleCopper'],
  },
  {
    id: 'exhibit-he3-cryo-tank',
    name: '氦-3 低温储罐',
    at: [50, -23],
    away: [44, -34],
    mats: ['M_TankTitanium', 'M_TankCopper', 'M_TankAluminum'],
  },
  {
    id: 'exhibit-habitat-module',
    name: '月面实验居住舱',
    at: [27, -78],
    away: [2, -60],
    mats: ['M_HabPaint', 'M_HabTitanium', 'M_HabCopper', 'M_HabGlass'],
  },
]

/** 近景机位：stand 为玩家落点，look 为展品中心；pitch 为俯仰（正 = 抬头） */
const VIEWS = [
  { file: '01-nav-beacon', id: 'exhibit-nav-beacon', stand: [23.5, 72.5], look: [30, 78], pitch: 0.12 },
  { file: '02-docking-collar', id: 'exhibit-docking-collar', stand: [-19.5, 88], look: [-29.5, 95], pitch: 0.04 },
  { file: '03-engine-nozzle', id: 'exhibit-engine-nozzle', stand: [58.5, -9.5], look: [50, -13.5], pitch: 0.08 },
  { file: '04-he3-cryo-tank', id: 'exhibit-he3-cryo-tank', stand: [57.5, -17], look: [50, -23], pitch: 0.06 },
  // BA：原机位 [16,-70] 站在 3 号连廊（x=18）与展台之间，连廊挡住前景 40% 画面 → 改东南侧
  { file: '05-habitat-module', id: 'exhibit-habitat-module', stand: [33.5, -70.5], look: [27, -78], pitch: 0.05 },
]

mkdirSync(OUT, { recursive: true })
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

/* ------------------------------ dev server ------------------------------ */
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
  if (await isUp()) return
  console.log('[exhibits] dev server 未启动，自动拉起：npm run dev -- --host 127.0.0.1 --port 5190')
  const npmCmd = process.platform === 'win32' ? 'npm.cmd' : 'npm'
  serverChild = spawn(npmCmd, ['run', 'dev', '--', '--host', '127.0.0.1', '--port', '5190', '--strictPort'], {
    cwd: ROOT,
    stdio: 'ignore',
    shell: process.platform === 'win32',
  })
  for (let i = 0; i < 90; i++) {
    await sleep(1000)
    if (await isUp()) return
  }
  throw new Error('dev server 启动超时：' + BASE)
}
function stopServer() {
  if (!serverChild) return
  const pid = serverChild.pid
  serverChild = null
  if (process.platform === 'win32') spawn('taskkill', ['/pid', String(pid), '/T', '/F'], { stdio: 'ignore' })
  else {
    try {
      process.kill(-pid)
    } catch {
      /* ignore */
    }
  }
}

/* ------------------------------ checks ------------------------------ */
const checks = []
const record = (name, ok, detail) => {
  checks.push({ name, ok, detail })
  console.log(`[exhibits] ${ok ? 'PASS' : 'FAIL'} · ${name}${detail ? ' — ' + detail : ''}`)
}

function attachLogs(page) {
  const errors = []
  const warnings = []
  page.on('pageerror', (e) => errors.push('PAGEERROR ' + String(e).slice(0, 200)))
  page.on('console', (m) => {
    if (m.type() !== 'error') return
    const text = m.text()
    if (/favicon/i.test(text)) return
    if (LOCK_NOISE.test(text)) {
      warnings.push(text.slice(0, 120))
      return
    }
    errors.push('console:' + text.slice(0, 200))
  })
  return { errors, warnings }
}

async function shot(page, name) {
  const file = path.join(OUT, name + '.jpg')
  await page.screenshot({ path: file, type: 'jpeg', quality: 84, timeout: 150_000 })
  return path.relative(ROOT, file).replace(/\\/g, '/')
}

function yawTo(sx, sz, tx, tz) {
  // FirstPersonController：forward = (-sin yaw, -cos yaw)
  return Math.atan2(-(tx - sx), -(tz - sz))
}

/* ------------------------------ run ------------------------------ */
let browser = null
let exitCode = 0
const report = { base: BASE, generatedAt: new Date().toISOString(), shots: {}, probes: {}, checks, errors: [], warnings: [] }

try {
  await ensureServer()
  browser = await chromium.launch({
    channel: 'msedge',
    headless: true,
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  })
  const page = await browser.newPage({ viewport: VIEWPORT, deviceScaleFactor: 1 })
  const { errors, warnings } = attachLogs(page)

  await page.goto(`${BASE}/?nolock=1`, { waitUntil: 'load', timeout: 180_000 })
  await page.waitForFunction(() => !!window.__game, null, { timeout: 180_000 })
  await page.waitForSelector('canvas', { timeout: 180_000 })

  const btn = page.locator('button', { hasText: '开始远征' }).first()
  await btn.waitFor({ state: 'visible', timeout: 60_000 })
  for (let i = 0; i < 60; i++) {
    if (await btn.isEnabled()) break
    await sleep(2000)
  }
  await btn.click()
  await page.waitForFunction(() => window.__game?.getState().started, null, { timeout: 60_000 })
  await sleep(1000)
  await page.addStyleTag({ content: '[data-testid="event-tutorial"]{display:none!important}' })

  // 1. 等 5 件展品全部 onReady（SwiftShader 首帧编译慢，给足 180 s）
  let ready = false
  try {
    await page.waitForFunction(() => (window.__lunaExhibits?.ready?.length ?? 0) >= 5, null, { timeout: 180_000, polling: 1000 })
    ready = true
  } catch {
    ready = false
  }
  await sleep(16_000) // 等月面场景稳定（光照 / 阴影 / 材质）
  const state = await page.evaluate(() => ({
    exhibits: window.__lunaExhibits ?? null,
    view: window.__game?.getState().view ?? null,
    planet: window.__game?.getState().planet ?? null,
    hasTeleport: typeof window.__playerSetView === 'function' && typeof window.__playerTeleport === 'function',
  }))
  report.exhibits = state.exhibits
  record(
    '5 件展示馆展品全部 onReady',
    ready && (state.exhibits?.ready?.length ?? 0) === 5,
    JSON.stringify({ ready: state.exhibits?.ready ?? [], meshes: state.exhibits?.meshes ?? {} }),
  )

  // 2. 材质逐件核对
  const matProblems = []
  for (const exp of EXPECTED) {
    const got = state.exhibits?.materials?.[exp.id] ?? []
    const missing = exp.mats.filter((m) => !got.includes(m))
    if ((state.exhibits?.meshes?.[exp.id] ?? 0) <= 0 || missing.length) matProblems.push(`${exp.id}: missing ${missing.join(',') || 'meshes'}`)
  }
  record('5 件展品网格 / 材质名齐全（PBR + 信标灯芯 + 居住舱玻璃）', matProblems.length === 0, matProblems.join(' | ') || 'materials ok')

  // 4. 默认出生点画面（含 HUD）
  report.shots.spawn = await shot(page, '00-spawn')

  // 4b. 进入 WALK 第一人称（KeyV 等价）：FirstPersonController 激活后才挂出
  //     __walkTeleport / __playerSetView / __blockedProbe 三个无头钩子
  await page.evaluate(() => window.__game.getState().enterWalk())
  let hooksOk = false
  try {
    await page.waitForFunction(
      () =>
        typeof window.__playerSetView === 'function' &&
        typeof window.__playerTeleport === 'function' &&
        typeof window.__walkTeleport === 'function' &&
        typeof window.__blockedProbe === 'function',
      null,
      { timeout: 30_000, polling: 300 },
    )
    hooksOk = true
  } catch {
    hooksOk = false
  }
  await sleep(1500)
  const hookState = await page.evaluate(() => ({
    cameraMode: window.__game?.getState().cameraMode ?? null,
    walkTeleport: typeof window.__walkTeleport,
    setView: typeof window.__playerSetView,
    blockedProbe: typeof window.__blockedProbe,
  }))
  record('进入 WALK 后无头传送 / 视角 / 碰撞探针钩子可用', hooksOk, JSON.stringify(hookState))

  // 3. 圆形碰撞已注册
  const coll = await page.evaluate((list) => {
    const probe = window.__blockedProbe
    if (typeof probe !== 'function') return { supported: false, rows: [] }
    const rows = list.map((it) => ({
      id: it.id,
      center: !!probe(it.at[0], it.at[1])?.registry,
      away: !!probe(it.away[0], it.away[1])?.registry,
    }))
    return { supported: true, rows }
  }, EXPECTED)
  report.collision = coll
  const collOk = coll.supported && coll.rows.every((r) => r.center && !r.away)
  record('圆形碰撞注册（展品中心 blocked，显式空地 away free）', collOk, JSON.stringify(coll.rows.map((r) => `${r.id.split('-').pop()}:${r.center ? 1 : 0}/${r.away ? 1 : 0}`)))

  // 5. 隐藏 HUD 后逐件近景截图
  await page.addStyleTag({ content: 'html,body{background:#03050a!important} *{visibility:hidden!important} canvas{visibility:visible!important}' })
  for (const v of VIEWS) {
    const yaw = yawTo(v.stand[0], v.stand[1], v.look[0], v.look[1])
    await page.evaluate(
      ({ x, z, yaw, pitch }) => {
        window.__walkTeleport?.(x, z)
        window.__playerTeleport?.(x, z)
        window.__playerSetView?.(yaw, pitch)
      },
      { x: v.stand[0], z: v.stand[1], yaw, pitch: v.pitch },
    )
    await sleep(4500)
    report.shots[v.file] = await shot(page, v.file)
    report.probes[v.id] = await page.evaluate(() => ({
      pos: window.__playerPosition ?? null,
      nearest: window.__playerNearest ?? null,
    }))
  }

  // 6. 控制台
  report.errors = errors
  report.warnings = warnings
  record('控制台 0 error', errors.length === 0, errors.slice(0, 3).join(' | ') || 'errors=0')
} catch (e) {
  console.error('[exhibits] fatal:', e)
  report.errors.push('FATAL ' + String(e).slice(0, 300))
  exitCode = 1
} finally {
  if (browser) await browser.close().catch(() => {})
  stopServer()
  const failed = checks.filter((c) => !c.ok)
  if (failed.length) exitCode = 1
  report.ok = exitCode === 0
  writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2))
  console.log(`[exhibits] ${exitCode === 0 ? 'ALL PASS' : 'FAILED'} · checks=${checks.length} failed=${failed.length} · report -> screenshots/luna-exhibits/report.json`)
  process.exit(exitCode)
}