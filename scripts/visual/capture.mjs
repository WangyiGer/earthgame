#!/usr/bin/env node
/**
 * 《移山计划 · 地月方舟》视觉基线一键捕获
 * ============================================================================
 * 用法：
 *   node scripts/visual/capture.mjs                    # 跑全部预设
 *   node scripts/visual/capture.mjs title earth polar  # 只跑指定预设
 *   node scripts/visual/capture.mjs --out=screenshots/visual --base=http://127.0.0.1:5190
 *
 * 预设：title / luna / earth / ignition / elevator / elevator-base / port / frozen-city / frozen-street / station / polar
 *
 * 约束（与 AGENTS.md / 用户偏好一致）：
 *   · 只用 Playwright 无头系统 Edge（msedge）+ SwiftShader，不弹窗、不抢屏幕；
 *   · 若 5190 端口没有 dev server 会自动拉起 `npm run dev -- --host 127.0.0.1`，跑完关闭；
 *   · 每个预设新开 page 隔离状态，产物写入 screenshots/visual/<name>.jpg；
 *   · 无头 Pointer Lock 不可用属环境噪声，只记 warning 不计 error；
 *   · 任一 error 以退出码 1 结束，最后打印 JSON 汇总供验收记录。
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
const OUT = path.resolve(ROOT, opt('out', 'screenshots/visual'))
const QUALITY = Number(opt('quality', '82'))
const ALL = ['title', 'luna', 'earth', 'ignition', 'elevator', 'elevator-base', 'port', 'frozen-city', 'frozen-street', 'station', 'polar', 'gallery']
const picked = args.filter((a) => !a.startsWith('--'))
const PRESETS = picked.length ? picked : ALL
const VIEWPORT = { width: 1600, height: 900 }
const LOCK_NOISE = /PointerLockControls: Unable to use Pointer Lock API/

mkdirSync(OUT, { recursive: true })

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
  if (await isUp()) return false
  console.log(`[capture] dev server 未启动，自动拉起：npm run dev -- --host 127.0.0.1 --port 5190`)
  const npmCmd = process.platform === 'win32' ? 'npm.cmd' : 'npm'
  serverChild = spawn(npmCmd, ['run', 'dev', '--', '--host', '127.0.0.1', '--port', '5190', '--strictPort'], {
    cwd: ROOT,
    stdio: 'ignore',
    shell: process.platform === 'win32',
  })
  for (let i = 0; i < 90; i++) {
    await new Promise((r) => setTimeout(r, 1000))
    if (await isUp()) return true
  }
  throw new Error(`dev server 启动超时：${BASE}`)
}
function stopServer() {
  if (!serverChild) return
  const pid = serverChild.pid
  serverChild = null
  if (process.platform === 'win32') {
    spawn('taskkill', ['/pid', String(pid), '/T', '/F'], { stdio: 'ignore' })
  } else {
    try { process.kill(-pid) } catch { /* ignore */ }
  }
}

/* ------------------------------ helpers ------------------------------ */
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function openPage(browser, url = `${BASE}/`) {
  const page = await browser.newPage({ viewport: VIEWPORT, deviceScaleFactor: 1 })
  const errors = []
  const warnings = []
  page.on('pageerror', (e) => errors.push('PAGEERROR ' + String(e).slice(0, 200)))
  page.on('console', (m) => {
    if (m.type() !== 'error') return
    const text = m.text()
    if (/favicon/i.test(text)) return
    if (LOCK_NOISE.test(text)) { warnings.push(text.slice(0, 120)); return }
    errors.push('console:' + text.slice(0, 200))
  })
  // ?nolock=1：内存态 Pointer Lock（见 src/lib/pointerLockNoLock.ts），
  // 保证无头窗口不锁宿主机光标，也不会因 Pointer Lock 被拒弹出"模拟已暂停"。
  const urlWithNoLock = `${url}${url.includes('?') ? '&' : '?'}nolock=1`
  await page.goto(urlWithNoLock, { waitUntil: 'load', timeout: 180_000 })
  return { page, errors, warnings }
}

async function shot(page, name) {
  const file = path.join(OUT, `${name}.jpg`)
  await page.screenshot({ path: file, type: 'jpeg', quality: QUALITY, timeout: 150_000 })
  return path.relative(ROOT, file).replace(/\\/g, '/')
}

async function waitGame(page) {
  await page.waitForFunction(() => !!window.__game, null, { timeout: 180_000 })
  await page.waitForSelector('canvas', { timeout: 180_000 })
}

/** 主页点「开始远征」并等资源装载完成 */
async function startExpedition(page) {
  const btn = page.locator('button', { hasText: '开始远征' }).first()
  await btn.waitFor({ state: 'visible', timeout: 60_000 })
  for (let i = 0; i < 60; i++) {
    if (await btn.isEnabled()) break
    await sleep(2000)
  }
  await btn.click()
  await page.waitForFunction(() => window.__game?.getState().started, null, { timeout: 60_000 })
}

/** 进入地球轨道并等展示镜头就位；隐藏首次事件教学避免挡住取景 */
async function gotoEarthOrbit(page, wait = 12_000) {
  await startExpedition(page)
  await sleep(wait)
  await page.addStyleTag({ content: '[data-testid="event-tutorial"]{display:none!important}' })
  await page.evaluate(() => window.__game.getState().setPlanet('earth'))
  await sleep(wait)
}

async function hideChrome(page) {
  await page.addStyleTag({ content: 'html,body{background:#03050a!important} *{visibility:hidden!important} canvas{visibility:visible!important}' })
}

async function waitFor(page, fn, timeout = 60_000, step = 500) {
  const t0 = Date.now()
  while (Date.now() - t0 < timeout) {
    if (await page.evaluate(fn)) return true
    await sleep(step)
  }
  return false
}

/* ------------------------------ presets ------------------------------ */
const PRESET_FN = {
  async title(browser) {
    const { page, errors, warnings } = await openPage(browser)
    await sleep(5000)
    const probe = await page.evaluate(() => ({
      start: !!document.querySelector('[data-testid="start-panel"]'),
      slots: !!document.querySelector('[data-testid="save-slots"]'),
      progress: !!document.querySelector('[data-testid="asset-progress"]'),
    }))
    const shots = [await shot(page, 'title')]
    await page.close()
    return { shots, probe, errors, warnings }
  },

  async luna(browser) {
    const { page, errors, warnings } = await openPage(browser)
    await sleep(4000)
    await startExpedition(page)
    await sleep(20_000)
    // BA：luna 基线原本「随进入时刻漂移」——同一份代码连拍两次 luma 差 12.7%，
    // visual:diff 因此偶尔误报 CHANGED。这里像 earth 预设一样把月相钉死并把时间流停表，
    // 让太阳方位 / 补光 / 阴影缓存都稳定后再拍（只影响截图，不改游戏本身）。
    await page.evaluate(() => {
      const g = window.__game
      g.getState().setSpeed(0)
      g.setState((s) => ({ phases: { ...s.phases, luna: 0.5 } }))
    })
    await sleep(3500)
    const probe = await page.evaluate(() => ({
      view: window.__game.getState().view,
      planet: window.__game.getState().planet,
      objective: !!document.querySelector('[data-testid="objective-toggle"]'),
    }))
    const shots = [await shot(page, 'luna')]
    await page.close()
    return { shots, probe, errors, warnings }
  },

  async earth(browser) {
    const { page, errors, warnings } = await openPage(browser)
    await sleep(3000)
    await gotoEarthOrbit(page)
    const cam = () => page.evaluate(() => {
      const c = window.__r3camera
      const g = window.__game?.getState()
      return c ? {
        pos: [+c.position.x.toFixed(2), +c.position.y.toFixed(2), +c.position.z.toFixed(2)],
        fov: +(c.fov ?? 0).toFixed(1),
        phase: g?.phases?.earth != null ? +g.phases.earth.toFixed(3) : null,
        r3: window.__r3info?.(),
      } : null
    })
    const shots = [await shot(page, 'earth-hud')]
    await page.evaluate(() => window.__game.getState().setSpeed(0))
    await hideChrome(page)
    await page.evaluate(() => window.__game.setState((s) => ({ phases: { ...s.phases, earth: 0.25 } })))
    await sleep(13_000)
    shots.push(await shot(page, 'earth-day'))
    const noon = await cam()
    await page.evaluate(() => window.__game.setState((s) => ({ phases: { ...s.phases, earth: 0.78 } })))
    await sleep(13_000)
    shots.push(await shot(page, 'earth-night'))
    const midnight = await cam()
    await page.close()
    return { shots, probe: { noon, midnight }, errors, warnings }
  },

  async ignition(browser) {
    const { page, errors, warnings } = await openPage(browser)
    await sleep(3000)
    await gotoEarthOrbit(page, 11_000)
    await page.evaluate(() => window.__game.setState((s) => ({ phases: { ...s.phases, earth: 0.25 } })))
    await sleep(10_000) // 等正午光位稳定后再点火（HUD 保留，验收左上角点火面板）
    await page.evaluate(() => {
      const g = window.__game
      g.getState().setSpeed(0)
      g.setState((s) => ({ milestones: { ...s.milestones, firstIgnition: true } }))
      g.getState().startCinematic('ignition')
    })
    const shots = []
    const hit = await waitFor(page, () => (window.__cine?.elapsed ?? 0) >= 2.2, 40_000, 600)
    shots.push(await shot(page, 'ignition-a'))
    const hit2 = await waitFor(page, () => (window.__cine?.elapsed ?? 0) >= 4.8, 30_000, 600)
    shots.push(await shot(page, 'ignition-b'))
    const probe = await page.evaluate(() => ({ cine: window.__cine ?? null }))
    probe.hitA = hit
    probe.hitB = hit2
    await page.close()
    return { shots, probe, errors, warnings }
  },

  async elevator(browser) {
    const { page, errors, warnings } = await openPage(browser)
    await sleep(3000)
    await gotoEarthOrbit(page, 11_000)
    await page.evaluate(() => {
      const g = window.__game
      g.getState().setSpeed(0)
      g.getState().setPlayerMode(false)
      g.getState().startElevatorRide()
    })
    const r = () => page.evaluate(() => +(window.__r3camera?.position.length() ?? 0).toFixed(2))
    await waitFor(page, () => (window.__r3camera?.position.length() ?? 0) >= 12, 45_000, 500)
    const shots = [await shot(page, 'elevator-a')]
    const rA = await r()
    await waitFor(page, () => (window.__r3camera?.position.length() ?? 0) >= 24, 45_000, 500)
    shots.push(await shot(page, 'elevator-b'))
    const rB = await r()
    const arrived = await waitFor(page, () => {
      const s = window.__game.getState()
      return !s.elevatorRide && s.view === 'station'
    }, 90_000, 1000)
    const probe = { rA, rB, arrived }
    await page.close()
    return { shots, probe, errors, warnings }
  },

  async 'elevator-base'(browser) {
    // 外部低机位逆光构图：气闸基站 + 压雪檐口/冰挂 + 太阳光晕 + 天梯缆索同框
    const { page, errors, warnings } = await openPage(browser, `${BASE}/?view=port`)
    await waitGame(page)
    await sleep(13_000)
    await page.evaluate(() => {
      window.__playerTeleport?.(14, 10)
      window.__playerSetView?.(0.9, 0.26)
    })
    await sleep(4500)
    const shots = [await shot(page, 'elevator-base')]
    const probe = await page.evaluate(() => ({
      player: window.__playerPosition ?? null,
      tether: !!window.__r3scene?.getObjectByName('port-environment'),
    }))
    await page.close()
    return { shots, probe, errors, warnings }
  },

  async port(browser) {
    const { page, errors, warnings } = await openPage(browser, `${BASE}/?view=port`)
    await waitGame(page)
    await sleep(14_000)
    const shots = [await shot(page, 'port')]
    const probe = await page.evaluate(() => {
      const names = []
      window.__r3scene?.traverse((o) => {
        if (o.name && /^(ueg-|port-ark-|port-launch)/.test(o.name)) names.push(o.name)
      })
      return { view: window.__game.getState().view, names: names.length, sample: names.slice(0, 10) }
    })
    await page.close()
    return { shots, probe, errors, warnings }
  },

  async 'frozen-city'(browser) {
    const { page, errors, warnings } = await openPage(browser, `${BASE}/?view=port`)
    await waitGame(page)
    await sleep(12_000)
    const probe = await page.evaluate(() => {
      const g = window.__r3scene?.getObjectByName('port-frozen-city')
      let meshes = 0
      g?.traverse((o) => { if (o.isMesh) meshes++ })
      // 西南海堤内侧开阔点：避开 UEG 指挥中心/机库遮挡，越过雪堤正对冰封城市天际线
      window.__playerTeleport?.(-60, -56)
      window.__playerSetView?.(0.75, -0.02)
      return { frozenCity: !!g, meshes, player: window.__playerPosition ?? null }
    })
    await sleep(5000)
    const shots = [await shot(page, 'frozen-city')]
    await page.close()
    return { shots, probe, errors, warnings }
  },

  async 'frozen-street'(browser) {
    // 冰封城市近景街区（东南侧翼）：站在街口沿街纵深看残楼/冻车/街灯/高架
    const { page, errors, warnings } = await openPage(browser, `${BASE}/?view=port`)
    await waitGame(page)
    await sleep(12_000)
    const probe = await page.evaluate(() => {
      const g = window.__r3scene?.getObjectByName('port-frozen-district')
      let meshes = 0
      g?.traverse((o) => { if (o.isMesh) meshes++ })
      const A0 = 0.78
      const R0 = 66
      const c = Math.cos(A0)
      const s = Math.sin(A0)
      const cx = c * R0
      const cz = s * R0
      const lx = 0.4
      const lz = -20.6
      const px = cx + lx * c - lz * s
      const pz = cz + lx * s + lz * c
      window.__playerTeleport?.(px, pz)
      window.__playerSetView?.(Math.PI - A0, 0.015)
      const colliders = window.__collisionRegistry?.snapshot?.().filter((it) => it.id.startsWith('frozen-district:')).length ?? -1
      return { district: !!g, meshes, colliders }
    })
    await sleep(5000)
    const shots = [await shot(page, 'frozen-street')]
    await page.close()
    return { shots, probe, errors, warnings }
  },

  async station(browser) {
    const { page, errors, warnings } = await openPage(browser)
    await sleep(4000)
    await startExpedition(page)
    await sleep(16_000)
    await page.evaluate(() => window.__game.getState().setView('station'))
    await sleep(18_000)
    const probe = await page.evaluate(() => ({
      view: window.__game.getState().view,
      gameState: window.__game.getState().gameState,
      ready: window.__stationSceneReady ?? null,
    }))
    const shots = [await shot(page, 'station')]
    await page.close()
    return { shots, probe, errors, warnings }
  },

  async polar(browser) {
    const { page, errors, warnings } = await openPage(browser, `${BASE}/?view=polar`)
    await waitGame(page)
    await sleep(16_000)
    const shots = [await shot(page, 'polar')]
    const probe = await page.evaluate(() => ({
      view: window.__game.getState().view,
      canvas: !!document.querySelector('canvas'),
    }))
    await page.close()
    return { shots, probe, errors, warnings }
  },

  async gallery(browser) {
    // 建模展示馆（Blender Atelier）：默认落位 01 对接环组件（选中态 = 顶光光锥 + 自转 + 名称标签）
    const { page, errors, warnings } = await openPage(browser, `${BASE}/?view=gallery&capture=1`)
    await waitGame(page)
    await sleep(24_000)
    const shots = [await shot(page, 'gallery')]
    const probe = await page.evaluate(() => ({
      view: window.__game.getState().view,
      active: document.querySelector('button.active')?.innerText.replace(/\n+/g, ' ').slice(0, 48) ?? null,
      r3: window.__r3info?.(),
    }))
    await page.close()
    return { shots, probe, errors, warnings }
  },
}

/* ------------------------------ runner ------------------------------ */
const unknown = PRESETS.filter((p) => !PRESET_FN[p])
if (unknown.length) {
  console.error(`[capture] 未知预设：${unknown.join(', ')}；可用：${ALL.join(', ')}`)
  process.exit(2)
}

let browser = null
let exitCode = 0
const summary = { base: BASE, out: path.relative(ROOT, OUT).replace(/\\/g, '/'), results: [] }

try {
  await ensureServer()
  browser = await chromium.launch({
    channel: 'msedge',
    headless: true,
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  })
  for (const preset of PRESETS) {
    const t0 = Date.now()
    const res = await PRESET_FN[preset](browser)
    const sec = ((Date.now() - t0) / 1000).toFixed(1)
    summary.results.push({ preset, ...res })
    console.log(`[${preset}] ${res.errors.length ? 'FAIL' : 'ok'} shots=${res.shots.length} errors=${res.errors.length} warnings=${res.warnings.length} (${sec}s) -> ${res.shots.join(', ')}`)
    for (const e of res.errors.slice(0, 5)) console.log(`  ! ${e}`)
    if (res.errors.length) exitCode = 1
  }
} catch (e) {
  console.error('[capture] fatal:', e)
  exitCode = 1
} finally {
  if (browser) await browser.close().catch(() => {})
  stopServer()
  writeFileSync(path.join(OUT, 'summary.json'), JSON.stringify(summary, null, 2))
  console.log(`[capture] summary -> ${path.relative(ROOT, path.join(OUT, 'summary.json')).replace(/\\/g, '/')} (exit ${exitCode})`)
}
process.exit(exitCode)