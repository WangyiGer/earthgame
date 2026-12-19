#!/usr/bin/env node
/**
 * 建模展示馆 · 场景短片放映厅无头验收（阶段 AA）
 * ============================================================================
 * 用法：node scripts/visual/check-gallery-player.mjs [--base=http://127.0.0.1:5190]
 *
 * 验收项（全程无头系统 Edge + SwiftShader，不弹窗、不抢屏）：
 *   1. 正常落位 ?view=gallery&capture=1：顶栏「▶ 场景短片」按钮存在；截图 01-closed.jpg
 *   2. 点击按钮 → 放映厅弹层打开（dialog 语义）、默认播 showreel.mp4（23 s）：
 *      video 可解码（readyState ≥ 2、1600×900）、currentTime 推进；截图 02-showreel.jpg
 *   2b. 片目轨 6 张海报缩略图 <img> 全部加载（阶段 AB）
 *   2c. 合辑章节跳转：7 个章节按钮，点「02 试车台点火」→ currentTime ≥ 6.5 s 且章节高亮；截图 05-showreel-chapter.jpg（阶段 AB）
 *   3. 片目条切换「月面试车台点火」→ engine-nozzle.mp4（4.00 s）；截图 03-engine.jpg
 *   4. 片目条切换「月面常驻基地」→ habitat-module.mp4（4.00 s，含「当前展品」角标）；截图 04-habitat.jpg
 *   4b. 底部「下一部」→ nav-beacon.mp4（单场景短片不显示章节条）（阶段 AB）
 *   5. ESC 关闭弹层；关闭后 ← → 仍可切换展品（键盘焦点归还）
 *   6. 深链 ?view=gallery&film=nav-beacon 直接打开并选中 nav-beacon.mp4
 *   7. 6 条 mp4 + 6 张海报经 dev server 全部 200 且体积正常
 *   8. 控制台 0 error（favicon 404 与 PointerLock 无头噪声除外）
 *
 * 产物：screenshots/gallery-player/{01-closed,02-showreel,03-engine,04-habitat,05-showreel-chapter}.jpg + report.json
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
const OUT = path.join(ROOT, 'screenshots', 'gallery-player')
const VIEWPORT = { width: 1600, height: 900 }
const LOCK_NOISE = /PointerLockControls: Unable to use Pointer Lock API/
const FILM_IDS = ['showreel', 'docking-collar', 'engine-nozzle', 'he3-cryo-tank', 'habitat-module', 'nav-beacon']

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
  console.log('[player] dev server 未启动，自动拉起：npm run dev -- --host 127.0.0.1 --port 5190')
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
  console.log(`[player] ${ok ? 'PASS' : 'FAIL'} · ${name}${detail ? ' — ' + detail : ''}`)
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

async function videoState(page) {
  return page.evaluate(() => {
    const v = document.querySelector('[data-testid="gallery-film-video"]')
    if (!v) return null
    return {
      src: v.currentSrc || v.src,
      poster: v.poster,
      readyState: v.readyState,
      networkState: v.networkState,
      duration: Number.isFinite(v.duration) ? Number(v.duration.toFixed(2)) : null,
      currentTime: Number(v.currentTime.toFixed(2)),
      w: v.videoWidth,
      h: v.videoHeight,
      paused: v.paused,
      loop: v.loop,
      error: v.error ? { code: v.error.code, message: v.error.message } : null,
    }
  })
}

async function waitCanPlay(page, timeout = 45_000) {
  try {
    await page.waitForFunction(
      () => {
        const v = document.querySelector('[data-testid="gallery-film-video"]')
        return !!v && v.readyState >= 2 && v.videoWidth > 0
      },
      null,
      { timeout, polling: 250 },
    )
    return true
  } catch {
    return false
  }
}

async function waitSrc(page, id) {
  await page.waitForFunction(
    (want) => {
      const v = document.querySelector('[data-testid="gallery-film-video"]')
      return !!v && (v.currentSrc || v.src).includes(want)
    },
    id,
    { timeout: 15_000, polling: 250 },
  )
}

async function clickFilm(page, title) {
  await page.locator('[data-testid="gallery-film-player"] button', { hasText: title }).first().click()
}

/* ------------------------------ run ------------------------------ */
let browser = null
let exitCode = 0
const report = { base: BASE, generatedAt: new Date().toISOString(), shots: {}, videos: {}, media: [], checks, errors: [], warnings: [] }

try {
  await ensureServer()
  browser = await chromium.launch({
    channel: 'msedge',
    headless: true,
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  })
  const page = await browser.newPage({ viewport: VIEWPORT, deviceScaleFactor: 1 })
  const { errors, warnings } = attachLogs(page)

  // 1. 正常落位
  await page.goto(`${BASE}/?view=gallery&capture=1&nolock=1`, { waitUntil: 'load', timeout: 180_000 })
  await page.waitForFunction(() => !!window.__game, null, { timeout: 180_000 })
  await page.waitForSelector('canvas', { timeout: 180_000 })
  await sleep(20_000)
  const openBtn = page.locator('[data-testid="gallery-open-player"]')
  const openBtnVisible = await openBtn.isVisible()
  const openBtnText = openBtnVisible ? (await openBtn.innerText()).trim() : ''
  record('顶栏「▶ 场景短片」入口存在', openBtnVisible && openBtnText.includes('场景短片'), openBtnText)
  report.shots.closed = await shot(page, '01-closed')

  // 2. 打开放映厅 → 默认 showreel
  await openBtn.click()
  await page.waitForSelector('[data-testid="gallery-film-player"]', { timeout: 10_000 })
  const semantic = await page.evaluate(() => {
    const d = document.querySelector('[data-testid="gallery-film-player"]')
    return { role: d?.getAttribute('role'), modal: d?.getAttribute('aria-modal'), label: d?.getAttribute('aria-label') }
  })
  record('弹层 dialog 语义', semantic.role === 'dialog' && semantic.modal === 'true' && semantic.label === '场景短片放映厅', JSON.stringify(semantic))
  const reelOk = await waitCanPlay(page)
  await sleep(1600)
  const reel = await videoState(page)
  report.videos.showreel = reel
  report.shots.showreel = await shot(page, '02-showreel')
  record(
    '合辑 showreel 可解码播放（23 s / 1600×900 / 时间推进）',
    reelOk && !!reel && reel.src.includes('showreel.mp4') && reel.duration === 23 && reel.w === 1600 && reel.h === 900 && reel.currentTime > 0.3,
    JSON.stringify({ dur: reel?.duration, t: reel?.currentTime, size: `${reel?.w}x${reel?.h}`, paused: reel?.paused, err: reel?.error }),
  )

  // 2b. 片目轨缩略图（6 张海报 <img> 全部加载）
  const thumbs = await page.evaluate(() => {
    const imgs = Array.from(document.querySelectorAll('[data-testid="gallery-film-player"] img'))
    return {
      count: imgs.length,
      loaded: imgs.filter((i) => i.complete && i.naturalWidth > 0).length,
      widths: imgs.map((i) => i.naturalWidth),
    }
  })
  record('片目轨 6 张海报缩略图全部加载', thumbs.count === 6 && thumbs.loaded === 6, JSON.stringify(thumbs))

  // 2c. 合辑章节跳转：点到「02 试车台点火」→ currentTime ≥ 6.5 且章节按钮高亮
  await page.locator('[aria-label="章节跳转：02 试车台点火"]').click()
  await sleep(700)
  const afterJump = await videoState(page)
  const chapterPressed = await page.evaluate(() =>
    document.querySelector('[aria-label="章节跳转：02 试车台点火"]')?.getAttribute('aria-pressed'),
  )
  const chapterCount = await page.locator('[data-testid="showreel-chapters"] button').count()
  report.videos.showreelAfterJump = afterJump
  // 定格留档：暂停 → 精确 seek 到 7.0 → 等 seeked + 新帧呈现 → 截图
  // （无头 SwiftShader 播放中截图会出现 DOM 高亮与视频合成层不同步，定格后三者一致：00:07 / 02 场景 / 02 章节高亮）
  const frozen = await page.evaluate(async () => {
    const v = document.querySelector('[data-testid="gallery-film-video"]')
    if (!v) return null
    v.pause()
    await new Promise((res) => {
      const done = () => {
        v.removeEventListener('seeked', done)
        res()
      }
      v.addEventListener('seeked', done)
      v.currentTime = 7.0
    })
    await new Promise((res) => {
      if (v.requestVideoFrameCallback) v.requestVideoFrameCallback(() => res())
      else setTimeout(res, 500)
      setTimeout(res, 2500)
    })
    v.dispatchEvent(new Event('timeupdate'))
    return { t: v.currentTime, paused: v.paused }
  })
  await sleep(1200)
  report.videos.chapterFrozen = frozen
  report.shots.chapter = await shot(page, '05-showreel-chapter')
  record(
    '合辑章节跳转 → 02 试车台点火（7 个章节按钮 / t≥6.5 s / 章节高亮）',
    chapterCount === 7 && !!afterJump && afterJump.currentTime >= 6.5 && afterJump.currentTime < 10 && chapterPressed === 'true',
    JSON.stringify({ t: afterJump?.currentTime, chapterPressed, chapterCount }),
  )

  // 3. 切到 02 月面试车台点火
  await clickFilm(page, '月面试车台点火')
  await waitSrc(page, 'engine-nozzle.mp4')
  const engOk = await waitCanPlay(page)
  await sleep(900)
  const eng = await videoState(page)
  report.videos.engineNozzle = eng
  report.shots.engine = await shot(page, '03-engine')
  record(
    '片目切换 → engine-nozzle.mp4（4.00 s / 可解码）',
    engOk && !!eng && eng.duration === 4 && eng.w === 1600 && eng.h === 900 && eng.currentTime > 0.2,
    JSON.stringify({ dur: eng?.duration, t: eng?.currentTime, size: `${eng?.w}x${eng?.h}`, err: eng?.error }),
  )

  // 4. 切到 04 月面常驻基地（同时验证「当前展品」角标）
  await clickFilm(page, '月面常驻基地')
  await waitSrc(page, 'habitat-module.mp4')
  const habOk = await waitCanPlay(page)
  await sleep(900)
  const hab = await videoState(page)
  report.videos.habitat = hab
  report.shots.habitat = await shot(page, '04-habitat')
  const badgeCount = await page.locator('[data-testid="gallery-film-player"] button', { hasText: '当前展品' }).count()
  record(
    '片目切换 → habitat-module.mp4（4.00 s）+ 当前展品角标',
    habOk && !!hab && hab.duration === 4 && hab.w === 1600 && hab.h === 900 && badgeCount === 1,
    JSON.stringify({ dur: hab?.duration, t: hab?.currentTime, badgeCount }),
  )

  // 4b. 底部「下一部」→ nav-beacon.mp4（单场景短片不显示章节条）
  await page.locator('[aria-label="下一部短片"]').click()
  await waitSrc(page, 'nav-beacon.mp4')
  const navSceneOk = await waitCanPlay(page)
  await sleep(600)
  const navScene = await videoState(page)
  const chapterStrip = await page.locator('[data-testid="showreel-chapters"]').count()
  report.videos.nextNavBeacon = navScene
  record(
    '底部「下一部」→ nav-beacon.mp4（单场景无章节条）',
    navSceneOk && !!navScene && navScene.duration === 4 && chapterStrip === 0,
    JSON.stringify({ dur: navScene?.duration, chapterStrip }),
  )

  // 5. ESC 关闭，键盘归还
  const activeBefore = await page.evaluate(() => document.querySelector('.holo-btn.active')?.innerText.replace(/\s+/g, ' ').slice(0, 40) ?? null)
  await page.keyboard.press('Escape')
  await page.waitForSelector('[data-testid="gallery-film-player"]', { state: 'detached', timeout: 10_000 })
  await sleep(500)
  const closedOk = (await page.locator('[data-testid="gallery-film-player"]').count()) === 0
  await page.keyboard.press('ArrowRight')
  await sleep(800)
  const activeAfter = await page.evaluate(() => document.querySelector('.holo-btn.active')?.innerText.replace(/\s+/g, ' ').slice(0, 40) ?? null)
  record('ESC 关闭弹层后 ← → 键盘归还（展品切换生效）', closedOk && !!activeAfter && activeBefore !== activeAfter, `${activeBefore} → ${activeAfter}`)

  // 6. 媒体可访问性（HEAD 6 mp4 + 6 海报）
  const media = await page.evaluate(async (ids) => {
    const out = []
    const urls = ids.flatMap((id) => [`/showcase/motion/${id}.mp4`, `/showcase/posters/${id}.jpg`])
    for (const u of urls) {
      try {
        const r = await fetch(u, { method: 'HEAD' })
        out.push({ url: u, status: r.status, type: r.headers.get('content-type'), len: Number(r.headers.get('content-length') || 0) })
      } catch (e) {
        out.push({ url: u, status: 0, error: String(e).slice(0, 80) })
      }
    }
    return out
  }, FILM_IDS)
  report.media = media
  // 阈值 20 KB：暗场海报（nav-beacon 约 32 KB）在 q:v 4 下体积最小，仍足以排除空文件 / 404 占位
  const mediaOk = media.every((m) => m.status === 200 && m.len > 20_000 && /video\/mp4|image\/jpeg/.test(m.type || ''))
  record('6 条 mp4 + 6 张海报均 200 且体积正常', mediaOk, media.map((m) => `${m.status}:${(m.len / 1024).toFixed(0)}K`).join(' '))

  // 7. 深链 ?film=nav-beacon（先关掉第一页，避免无头 SwiftShader 双页并行抢占解码 / rAF）
  await page.close()
  const page2 = await browser.newPage({ viewport: VIEWPORT, deviceScaleFactor: 1 })
  const logs2 = attachLogs(page2)
  await page2.goto(`${BASE}/?view=gallery&film=nav-beacon&nolock=1`, { waitUntil: 'load', timeout: 180_000 })
  await page2.waitForSelector('[data-testid="gallery-film-player"]', { timeout: 30_000 })
  await waitSrc(page2, 'nav-beacon.mp4')
  const navOk = await waitCanPlay(page2, 30_000)
  const nav = await videoState(page2)
  report.videos.deepLinkNav = nav
  record('深链 ?view=gallery&film=nav-beacon 直达并选中对应短片', navOk && !!nav && nav.src.includes('nav-beacon.mp4') && nav.duration === 4, JSON.stringify({ dur: nav?.duration, size: `${nav?.w}x${nav?.h}` }))
  await page2.close()
  report.errors = errors.concat(logs2.errors)
  report.warnings = warnings.concat(logs2.warnings)
  record('控制台 0 error', report.errors.length === 0, report.errors.slice(0, 3).join(' | ') || 'errors=0')
} catch (e) {
  console.error('[player] fatal:', e)
  report.errors.push('FATAL ' + String(e).slice(0, 300))
  exitCode = 1
} finally {
  if (browser) await browser.close().catch(() => {})
  stopServer()
  const failed = checks.filter((c) => !c.ok)
  if (failed.length) exitCode = 1
  report.ok = exitCode === 0
  writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2))
  console.log(`[player] ${exitCode === 0 ? 'ALL PASS' : 'FAILED'} · checks=${checks.length} failed=${failed.length} · report -> screenshots/gallery-player/report.json`)
}
process.exit(exitCode)