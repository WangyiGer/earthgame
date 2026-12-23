#!/usr/bin/env node
/**
 * 阶段 CT · 专项功能与交互无头门禁（check-ct.mjs）
 * ---------------------------------------------------------------------------
 * 在生产构建产物（vite preview → dist）上用系统 Edge 无头浏览器验证阶段 CT 新特性：
 *   A. 「模拟已暂停」真暂停：gameState=PAUSED 时 speed 仍为 1 也不推进 day；
 *      正常 FPS_ACTIVE 下 day 随墙钟推进；
 *   B. 设置面板：音乐/音效分组音量、鼠标灵敏度调节 + 默认重置 + localStorage 持久化（刷新后仍在）；
 *   C. 存档管理页签：4 槽卡片渲染、跨槽保存、导出 JSON 下载、导入到另一槽、坏文件导入拒绝且不破坏原槽；
 *   D. 后台隐藏节能：模拟 document.hidden=true 期间模拟时钟不推进，切回前台不补算后台墙钟时间；
 *   E. 画质 auto 档与手动档可切换、console/page 零报错；全路径截图留档 screenshots/ct-optimize/。
 *
 * 用法：node scripts/visual/check-ct.mjs [--port=4186] [--url=http://127.0.0.1:4186]
 */
import { chromium } from 'playwright'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { spawn, spawnSync } from 'node:child_process'
import path from 'node:path'

const ROOT = path.resolve(import.meta.dirname, '../..')
const argv = Object.fromEntries(
  process.argv.slice(2).map((arg) => {
    const m = arg.match(/^--([^=]+)=(.*)$/)
    return m ? [m[1], m[2]] : [arg.replace(/^--/, ''), true]
  }),
)
const PORT = Number(argv.port ?? 4186)
const EXTERNAL_URL = argv.url ? String(argv.url).replace(/\/$/, '') : null
const BASE = EXTERNAL_URL ?? `http://127.0.0.1:${PORT}`
const OUT = path.resolve(ROOT, String(argv.out ?? 'screenshots/ct-optimize'))
const TMP = path.join(ROOT, '.tmp', 'ct-gate')
mkdirSync(OUT, { recursive: true })
mkdirSync(TMP, { recursive: true })

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const report = { at: new Date().toISOString(), base: BASE, checks: [], errors: [], pageErrors: [], ok: false }
function check(name, ok, detail) {
  report.checks.push({ name, ok: !!ok, detail })
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail !== undefined ? ' ' + JSON.stringify(detail).slice(0, 260) : ''}`)
}

let serverChild = null
async function isUp() {
  try {
    return (await fetch(BASE, { signal: AbortSignal.timeout(1500) })).ok
  } catch {
    return false
  }
}
async function ensureServer() {
  if (EXTERNAL_URL) return
  if (await isUp()) return
  serverChild = spawn(
    'cmd.exe',
    ['/c', 'npx', 'vite', 'preview', '--host', '127.0.0.1', '--port', String(PORT), '--strictPort'],
    { cwd: ROOT, stdio: 'ignore' },
  )
  for (let i = 0; i < 60; i++) {
    await sleep(1000)
    if (await isUp()) return
  }
  throw new Error(`vite preview startup timeout on ${BASE}`)
}
function stopServer() {
  if (process.platform === 'win32') {
    const port = Number(new URL(BASE).port || String(PORT))
    const ps = `Get-NetTCPConnection -LocalPort ${port} -State Listen -ErrorAction SilentlyContinue | Select-Object -ExpandProperty OwningProcess -Unique | ForEach-Object { taskkill /PID $_ /T /F 2>$null }`
    spawnSync('powershell.exe', ['-NoProfile', '-Command', ps], { stdio: 'ignore' })
    if (serverChild?.pid) spawnSync('taskkill', ['/pid', String(serverChild.pid), '/T', '/F'], { stdio: 'ignore' })
  }
  serverChild = null
}

async function shot(page, name) {
  const p = path.join(OUT, name)
  await page.screenshot({ path: p, timeout: 120_000 })
  return p
}

async function setRange(page, testid, value) {
  await page.locator(`[data-testid="${testid}"]`).evaluate((el, v) => {
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
    setter.call(el, v)
    el.dispatchEvent(new Event('input', { bubbles: true }))
    el.dispatchEvent(new Event('change', { bubbles: true }))
  }, String(value))
  await sleep(200)
}

let browser
try {
  await ensureServer()
  const edgePath = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
  const launchArgs = ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=d3d11', '--enable-unsafe-swiftshader']
  browser = await chromium.launch(
    existsSync(edgePath)
      ? { executablePath: edgePath, headless: true, args: launchArgs }
      : { channel: 'msedge', headless: true, args: launchArgs },
  )
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 })
  page.on('pageerror', (e) => report.pageErrors.push(String(e.message).slice(0, 300)))
  page.on('console', (m) => {
    if (m.type() === 'error' && !/favicon/i.test(m.text())) report.errors.push(m.text().slice(0, 300))
  })

  await page.goto(`${BASE}/?nolock`, { waitUntil: 'domcontentloaded', timeout: 180_000 })
  await page.waitForFunction(() => !!window.__game, null, { timeout: 180_000 })
  const startBtn = page.locator('button:not([disabled])', { hasText: '开始远征' }).first()
  await startBtn.waitFor({ state: 'visible', timeout: 150_000 })
  await startBtn.click({ timeout: 150_000 })
  await page.waitForFunction(() => window.__game.getState().started === true, null, { timeout: 90_000 })
  await page.locator('canvas').first().waitFor({ state: 'visible', timeout: 90_000 })
  await page.waitForFunction(() => window.__game.getState().gameState === 'FPS_ACTIVE' && window.__game.getState().speed === 1, null, { timeout: 60_000 })
  await sleep(1500)

  // ── A1. 正常运行时游戏 day 随墙钟推进 ──
  const day0 = await page.evaluate(() => window.__game.getState().day)
  await sleep(2500)
  const day1 = await page.evaluate(() => window.__game.getState().day)
  check('A1 正常运行（speed=1）下游戏 day 随墙钟时间推进', day1 - day0 > 0.3, { day0, day1, delta: day1 - day0 })

  // ── A2. ESC 进入「模拟已暂停」→ speed 仍为 1 但 day 3.5 秒零推进（修复前会继续涨 ~1.75 天）──
  await page.evaluate(() => window.__game.setState({ buildDefId: null, selectedUid: null }))
  await page.keyboard.press('Escape')
  await page.waitForFunction(() => window.__game.getState().gameState === 'PAUSED' && !!document.querySelector('[data-testid="pause-overlay"]'), null, { timeout: 15_000 })
  await sleep(500)
  const pauseBefore = await page.evaluate(() => ({ day: window.__game.getState().day, speed: window.__game.getState().speed }))
  await sleep(3500)
  const pauseAfter = await page.evaluate(() => ({ day: window.__game.getState().day, speed: window.__game.getState().speed }))
  check(
    'A2 PAUSED「模拟已暂停」且 speed 保持 1 期间，3.5 秒内游戏 day 严格零推进',
    pauseAfter.day === pauseBefore.day && pauseBefore.speed === 1 && pauseAfter.speed === 1,
    { pauseBefore, pauseAfter },
  )
  await shot(page, 'ct-03-paused-real-freeze.png')

  // 暂停菜单内手动保存：真实写盘成功反馈 data-save-ok="1" / 「已保存」
  await page.locator('[data-testid="pause-save"]').click({ timeout: 20_000, force: true })
  await page.waitForFunction(() => document.querySelector('[data-testid="pause-save"]')?.getAttribute('data-save-ok') === '1', null, { timeout: 15_000 })
  const saveText = await page.locator('[data-testid="pause-save"]').textContent()
  check('A3 暂停菜单手动保存返回真实成功并显示「已保存」', (saveText ?? '').includes('已保存'), { saveText })

  // ── B. 暂停 → 系统设置：分组音量 + 鼠标灵敏度 + 持久化 ──
  await page.locator('[data-testid="pause-settings"]').click({ timeout: 20_000, force: true })
  await page.locator('[data-testid="system-panel"]').waitFor({ state: 'visible', timeout: 15_000 })
  await sleep(500)
  await setRange(page, 'music-volume-slider', 0.4)
  await setRange(page, 'sfx-volume-slider', 0.7)
  await setRange(page, 'mouse-sensitivity-slider', 1.85)
  const lsGroup = await page.evaluate(() => ({
    music: localStorage.getItem('earthgame-music-volume'),
    sfx: localStorage.getItem('earthgame-sfx-volume'),
    sens: localStorage.getItem('earthgame-mouse-sensitivity'),
  }))
  check('B1 音乐/音效分组音量与鼠标灵敏度实时写入 localStorage', Number(lsGroup.music) === 0.4 && Number(lsGroup.sfx) === 0.7 && Number(lsGroup.sens) === 1.85, lsGroup)
  await shot(page, 'ct-01-settings-group-volume-sens.png')

  await page.locator('[data-testid="mouse-sensitivity-reset"]').click({ timeout: 15_000, force: true })
  await sleep(200)
  const sensReset = await page.locator('[data-testid="mouse-sensitivity-slider"]').inputValue()
  check('B2 鼠标灵敏度「默认」按钮重置为 1', Number(sensReset) === 1, { sensReset })
  await setRange(page, 'mouse-sensitivity-slider', 1.85)

  // ── C. 存档管理页签：保存到槽 2 / 导出槽 2 / 导入到槽 3 / 坏档拒绝 ──
  await page.locator('[data-testid="system-tab-saves"]').click({ timeout: 20_000, force: true })
  await page.locator('[data-testid="save-manager-panel"]').waitFor({ state: 'visible', timeout: 15_000 })
  await sleep(500)
  const slotCardsCount = await page.locator('[data-testid^="save-slot-card-"]').count()
  const slot0Exists = await page.locator('[data-testid="save-slot-card-0"]').getAttribute('data-exists')
  check('C1 存档管理面板渲染 4 个槽位卡片，槽 0 已有刚才保存的进度', slotCardsCount === 4 && slot0Exists === '1', { slotCardsCount, slot0Exists })

  await page.locator('[data-testid="save-slot-save-2"]').click({ timeout: 20_000, force: true })
  await page.waitForFunction(
    () => {
      const m = document.querySelector('[data-testid="save-manager-message"]')
      return m?.getAttribute('data-ok') === 'true' && document.querySelector('[data-testid="save-slot-card-2"]')?.getAttribute('data-exists') === '1'
    },
    null,
    { timeout: 20_000 },
  )
  check('C2 跨槽保存：一键保存当前进度到槽位 2 成功', true)

  const [download] = await Promise.all([
    page.waitForEvent('download', { timeout: 20_000 }),
    page.locator('[data-testid="save-slot-export-2"]').click({ timeout: 20_000, force: true }),
  ])
  const exportedFile = path.join(TMP, 'exported-slot2.json')
  await download.saveAs(exportedFile)
  const exportedJson = JSON.parse(readFileSync(exportedFile, 'utf8'))
  check('C3 导出槽位 2 JSON 文件下载成功且为可解析信封', !!exportedJson && typeof exportedJson === 'object' && download.suggestedFilename().endsWith('.json'), { filename: download.suggestedFilename(), keys: Object.keys(exportedJson).slice(0, 8) })

  await page.locator('[data-testid="save-import-target"]').selectOption('3')
  await page.locator('[data-testid="save-import-file"]').setInputFiles(exportedFile)
  await page.waitForFunction(
    () => {
      const m = document.querySelector('[data-testid="save-manager-message"]')
      return m?.getAttribute('data-ok') === 'true' && document.querySelector('[data-testid="save-slot-card-3"]')?.getAttribute('data-exists') === '1'
    },
    null,
    { timeout: 20_000 },
  )
  check('C4 导入有效 JSON 到槽位 3 成功且卡片刷新为有档', true)
  await shot(page, 'ct-02-save-manager-panel.png')

  const badFile = path.join(TMP, 'corrupt.json')
  writeFileSync(badFile, '{"broken": true, "payload": ', 'utf8')
  await page.locator('[data-testid="save-import-file"]').setInputFiles(badFile)
  await page.waitForFunction(() => document.querySelector('[data-testid="save-manager-message"]')?.getAttribute('data-ok') === 'false', null, { timeout: 20_000 })
  await sleep(400)
  const afterBad = await page.locator('[data-testid="save-slot-card-3"]').getAttribute('data-exists')
  const badMsg = await page.locator('[data-testid="save-manager-message"]').textContent()
  check('C5 损坏 JSON 导入被拒绝并给出错误提示，目标槽 3 原存档完好', afterBad === '1' && !!badMsg, { afterBad, badMsg: (badMsg ?? '').slice(0, 120) })

  // 关闭设置并恢复游戏（点暂停画面重新锁定，回到 FPS_ACTIVE）
  await page.keyboard.press('Escape')
  await sleep(500)
  await page.locator('[data-testid="pause-overlay"]').click({ position: { x: 30, y: 30 }, timeout: 15_000 })
  await page.waitForFunction(() => window.__game.getState().gameState === 'FPS_ACTIVE', null, { timeout: 10_000 })
  await sleep(800)
  const rDay0 = await page.evaluate(() => window.__game.getState().day)
  await sleep(2000)
  const rDay1 = await page.evaluate(() => window.__game.getState().day)
  check('A4 恢复游戏后模拟时钟恢复正常推进', rDay1 - rDay0 > 0.2, { rDay0, rDay1, delta: rDay1 - rDay0 })

  // ── D. 模拟切后台（document.hidden=true）：模拟不偷跑；切回前台不补算后台墙钟 ──
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true })
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' })
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await sleep(300)
  const hDay0 = await page.evaluate(() => window.__game.getState().day)
  await sleep(3000) // 隐藏停留 3 秒
  const hDay1 = await page.evaluate(() => window.__game.getState().day)
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => false })
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' })
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await sleep(1800) // 回前台正常走 1.8 秒
  const hDay2 = await page.evaluate(() => window.__game.getState().day)
  check(
    'D1 页面隐藏期间游戏零推进，切回前台恢复正常且不补算隐藏墙钟',
    hDay1 === hDay0 && hDay2 - hDay1 > 0.5 && hDay2 - hDay1 < 1.3,
    { hiddenDelta: hDay1 - hDay0, resumeDelta: hDay2 - hDay1, expectedResumeAround: 0.9 },
  )

  // ── E. 画质 auto 档切换不报错 + 手动切回 high ──
  await page.evaluate(() => window.__game.getState().setSettingsOpen(true))
  await page.locator('[data-testid="system-panel"]').waitFor({ state: 'visible', timeout: 15_000 })
  await page.locator('[data-testid="system-tab-settings"]').click({ timeout: 15_000, force: true })
  await sleep(300)
  await page.locator('[data-testid="fx-quality-auto"]').click({ timeout: 15_000, force: true })
  await sleep(1500)
  const autoInfo = await page.evaluate(() => ({ fx: window.__game.getState().fxQuality, ls: localStorage.getItem('earthgame-fx-quality'), pr: window.__r3gl ? window.__r3gl.getPixelRatio() : null }))
  check('E1 画质切到 auto 自动档生效并持久化、渲染器正常出帧', autoInfo.fx === 'auto' && autoInfo.ls === 'auto' && (autoInfo.pr ?? 0) > 0, autoInfo)
  await page.locator('[data-testid="fx-quality-high"]').click({ timeout: 15_000, force: true })
  await page.evaluate(() => window.__game.getState().setSettingsOpen(false))

  // ── F. 刷新重载后分组音量与灵敏度完整恢复 ──
  await page.reload({ waitUntil: 'domcontentloaded', timeout: 180_000 })
  await page.waitForFunction(() => !!window.__game, null, { timeout: 180_000 })
  // 直接读取音频引擎与 localStorage（模块级变量在刷新导入时已从 localStorage 初始化）
  const reloadedPrefs = await page.evaluate(() => ({
    lsMusic: localStorage.getItem('earthgame-music-volume'),
    lsSfx: localStorage.getItem('earthgame-sfx-volume'),
    lsSens: localStorage.getItem('earthgame-mouse-sensitivity'),
  }))
  check('F1 刷新页面后音乐音量/音效音量/鼠标灵敏度持久化保留', Number(reloadedPrefs.lsMusic) === 0.4 && Number(reloadedPrefs.lsSfx) === 0.7 && Number(reloadedPrefs.lsSens) === 1.85, reloadedPrefs)

  await sleep(1500)
  check('G1 全流程页面异常（pageerror）为 0', report.pageErrors.length === 0, report.pageErrors)
  check('G2 全流程控制台 error 为 0（favicon 除外）', report.errors.length === 0, report.errors)
} catch (err) {
  report.fatal = String(err?.stack || err).slice(0, 1500)
  console.error('FATAL', report.fatal)
} finally {
  if (browser) await browser.close().catch(() => {})
  stopServer()
  report.ok = !report.fatal && report.checks.length > 0 && report.checks.every((c) => c.ok)
  writeFileSync(path.join(OUT, 'ct-report.json'), JSON.stringify(report, null, 2), 'utf8')
  const passed = report.checks.filter((c) => c.ok).length
  console.log(`\nCT 门禁汇总：${passed}/${report.checks.length} 通过，总结果 ok=${report.ok}`)
}
process.exitCode = report.ok ? 0 : 1
