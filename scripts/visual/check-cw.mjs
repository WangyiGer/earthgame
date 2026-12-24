#!/usr/bin/env node
/**
 * 阶段 CW · 离线结算纯净性与坏结局/标题屏存档自救闭环专项无头门禁（check-cw.mjs）
 * ---------------------------------------------------------------------------
 * 在生产构建产物（vite preview → dist）上用系统 Edge 无头浏览器验证：
 *   W1 空槽点击「开始远征」保持一键直进（无任何多余确认弹窗，保持既有 e2e 硬契约）；
 *   W2 非空槽点「开始远征」→ 弹二次确认且未开局 → ESC 取消原档不动 → 确认覆盖后自动写 .prev →
 *      回标题通过「↩ 恢复覆盖前备份」一键找回被覆盖的 day=44.5 原档；
 *   W3 离线 2 小时战役档（eventsEnabled=true，带 activeEvents/eventWarnings）继续存档：
 *      eventsEnabled 保持 true、活动事件/预警不丢、离线报告真实可见且点「确认接收 · RESUME」后恢复 speed=1 与 inputOwner='player'；
 *   W4 离线 2 小时坏结局主档继续存档：day 不被离线推进（保持 59）、offlineReport 为 null、speed=0、
 *      BadEndScene 无幽灵弹窗压屏、inputOwner 正常；再点击终局屏「回到停转前」恢复 25 分钟前写入的 prestop：
 *      精确回到 day=44 快照（不被离线暗推 +180 游戏天到 224），且清掉 badEnding 恢复正常经营；
 *   W5 从标题屏坏结局自救栏直接点「↺ 回到停转前恢复」：跳过终局屏直接恢复本槽 40 分钟前的 prestop（day=44）；
 *      并验证显式指定槽严格不回退污染槽 0 检查点；
 *   W6 全流程 console error / pageerror 为 0。
 *
 * 用法：node scripts/visual/check-cw.mjs [--port=4189] [--url=http://127.0.0.1:4189]
 */
import { chromium } from 'playwright'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { spawn, spawnSync } from 'node:child_process'
import path from 'node:path'

const ROOT = path.resolve(import.meta.dirname, '../..')
const argv = Object.fromEntries(
  process.argv.slice(2).map((arg) => {
    const m = arg.match(/^--([^=]+)=(.*)$/)
    return m ? [m[1], m[2]] : [arg.replace(/^--/, ''), true]
  }),
)
const PORT = Number(argv.port ?? 4189)
const EXTERNAL_URL = argv.url ? String(argv.url).replace(/\/$/, '') : null
const BASE = EXTERNAL_URL ?? `http://127.0.0.1:${PORT}`
const OUT = path.resolve(ROOT, String(argv.out ?? 'screenshots/cw-optimize'))
mkdirSync(OUT, { recursive: true })

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const report = { at: new Date().toISOString(), base: BASE, checks: [], errors: [], pageErrors: [], ok: false }
function check(name, ok, detail) {
  report.checks.push({ name, ok: !!ok, detail })
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail !== undefined ? ' ' + JSON.stringify(detail).slice(0, 360) : ''}`)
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

const SLOT_KEY = (slot) => (slot === 0 ? 'earthgame-save-v2' : `earthgame-save-v2-slot${slot}`)
const PREV_KEY = (slot) => `${SLOT_KEY(slot)}.prev`
const PRESTOP_KEY = (slot) => (slot === 0 ? 'earthgame-save-v2-prestop' : `earthgame-save-v2-prestop-${slot}`)

let browser
let page
try {
  await ensureServer()
  const edgePath = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
  const launchArgs = ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=d3d11', '--enable-unsafe-swiftshader']
  browser = await chromium.launch(
    existsSync(edgePath)
      ? { executablePath: edgePath, headless: true, args: launchArgs }
      : { channel: 'msedge', headless: true, args: launchArgs },
  )
  page = await browser.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 })
  globalThis.__cwPage = page
  page.on('pageerror', (e) => report.pageErrors.push(String(e.message).slice(0, 300)))
  page.on('console', (m) => {
    if (m.type() === 'error' && !/favicon/i.test(m.text())) report.errors.push(m.text().slice(0, 300))
  })

  await page.goto(`${BASE}/?nolock`, { waitUntil: 'domcontentloaded', timeout: 180_000 })
  await page.waitForFunction(() => !!window.__game, null, { timeout: 180_000 })

  // ── W1：空槽点「开始远征」一键直进（硬契约兼容） ──
  const startBtn = page.locator('button:not([disabled])', { hasText: '开始远征' }).first()
  await startBtn.waitFor({ state: 'visible', timeout: 150_000 })
  await startBtn.click({ timeout: 150_000 })
  await page.waitForFunction(() => window.__game.getState().started === true, null, { timeout: 90_000 })
  await page.locator('canvas').first().waitFor({ state: 'visible', timeout: 90_000 })
  await sleep(1500)
  const w1ConfirmCount = await page.locator('[data-testid="start-overwrite-confirm"]').count()
  check('W1a 空槽点击「开始远征」一键直进游戏且无多余覆盖确认弹窗', w1ConfirmCount === 0 && (await page.evaluate(() => window.__game.getState().started)) === true, { confirmDialogs: w1ConfirmCount })

  // 确保首次自动开局落盘完成后清掉测试用不到的槽 0 备份残留（空槽开局本不应写 .prev）
  const prevKeyForSlot0 = await page.evaluate(() => localStorage.getItem('earthgame-save-v2.prev'))
  check('W1b 空槽首次开局不会在磁盘写入虚假的 .prev 覆盖前备份', prevKeyForSlot0 === null, { prevSlot0: prevKeyForSlot0 === null })

  // ── W2：非空槽覆盖确认 + ESC 取消 + .prev 自动备份 + 标题屏一键恢复 .prev ──
  await page.evaluate(async () => {
    const g = window.__game.getState()
    g.setSpeed(0)
    window.__game.setState({ gameState: 'PAUSED', activeSlot: 1, day: 44.5, chapter: 5 })
    await window.__game.getState().save(1)
    window.__game.getState().backToTitle()
  })
  await page.locator('[data-testid="start-panel"]').waitFor({ state: 'visible', timeout: 60_000 })
  await page.locator('[data-testid="save-slots"] [data-slot="1"]').click()
  await page.waitForFunction(() => document.querySelector('[data-testid="save-slot-meta"]')?.textContent?.includes('SLOT 1'), null, { timeout: 30_000 })
  await sleep(400)
  const w2a = await page.evaluate(() => ({
    metaText: document.querySelector('[data-testid="save-slot-meta"]')?.textContent || '',
    badBarCount: document.querySelectorAll('[data-testid="title-bad-ending-bar"]').length,
    started: window.__game.getState().started,
  }))
  check('W2a 非空普通槽如实显示 CH.5 覆盖提示且不出现坏结局专属自救栏', w2a.metaText.includes('CH.5') && w2a.metaText.includes('新开局将覆盖此槽') && w2a.badBarCount === 0 && !w2a.started, w2a)

  await page.locator('button:not([disabled])', { hasText: '开始远征' }).first().click()
  await page.locator('[data-testid="start-overwrite-confirm"]').waitFor({ state: 'visible', timeout: 30_000 })
  await sleep(300)
  const w2bStarted = await page.evaluate(() => window.__game.getState().started)
  check('W2b 非空槽点「开始远征」弹出二次确认且未直接覆盖开局', w2bStarted === false, { started: w2bStarted })
  await shot(page, 'cw-01-overwrite-confirm-dialog.png')

  await page.keyboard.press('Escape')
  await sleep(300)
  const w2c = await page.evaluate((k) => {
    const env = JSON.parse(localStorage.getItem(k) || 'null')
    return {
      confirmCount: document.querySelectorAll('[data-testid="start-overwrite-confirm"]').length,
      started: window.__game.getState().started,
      diskDay: env?.payload?.day ?? null,
    }
  }, SLOT_KEY(1))
  check('W2c 按 ESC 关闭覆盖确认弹层后仍在标题屏，原槽 day=44.5 分毫未动', w2c.confirmCount === 0 && !w2c.started && w2c.diskDay === 44.5, w2c)

  await page.locator('button:not([disabled])', { hasText: '开始远征' }).first().click()
  await page.locator('[data-testid="start-overwrite-confirm"]').waitFor({ state: 'visible', timeout: 30_000 })
  await page.locator('[data-testid="start-overwrite-ok"]').click({ timeout: 150_000 })
  await page.waitForFunction(() => window.__game.getState().started === true, null, { timeout: 90_000 })
  await sleep(1500)
  const w2d = await page.evaluate((k) => {
    const s = window.__game.getState()
    const prev = JSON.parse(localStorage.getItem(k) || 'null')
    return { activeSlot: s.activeSlot, day: s.day, chapter: s.chapter, badEnding: !!s.milestones?.badEnding, prevDay: prev?.payload?.day ?? null }
  }, PREV_KEY(1))
  check('W2d 确认覆盖后开启新局（day 小、CH.1），且原档 day=44.5 已自动备份到 .prev', w2d.activeSlot === 1 && w2d.day < 10 && w2d.chapter === 1 && !w2d.badEnding && w2d.prevDay === 44.5, w2d)

  // 把覆盖后的新局写进槽 1 并回标题，验证从标题一键「恢复覆盖前备份」找回 day=44.5
  await page.evaluate(async () => {
    window.__game.setState({ gameState: 'PAUSED', day: 1.5 })
    await window.__game.getState().save(1)
    window.__game.getState().backToTitle()
  })
  await page.locator('[data-testid="start-panel"]').waitFor({ state: 'visible', timeout: 60_000 })
  await page.locator('[data-testid="save-slots"] [data-slot="1"]').click()
  await page.locator('[data-testid="title-restore-prev"]').waitFor({ state: 'visible', timeout: 30_000 })
  await page.locator('[data-testid="title-restore-prev"]').click({ timeout: 150_000 })
  await page.waitForFunction(() => window.__game.getState().started === true, null, { timeout: 90_000 })
  await sleep(600)
  const w2e = await page.evaluate(({ mainK, prevK }) => {
    const s = window.__game.getState()
    return {
      activeSlot: s.activeSlot,
      day: s.day,
      chapter: s.chapter,
      prevConsumed: localStorage.getItem(prevK) === null,
      diskDay: JSON.parse(localStorage.getItem(mainK) || 'null')?.payload?.day ?? null,
    }
  }, { mainK: SLOT_KEY(1), prevK: PREV_KEY(1) })
  check('W2e 标题屏「恢复覆盖前备份」将误覆盖原档精确写回并载入，day≈44.5 且消费 .prev', w2e.activeSlot === 1 && Math.abs(w2e.day - 44.5) < 1 && w2e.chapter === 5 && w2e.prevConsumed, w2e)

  // ── W3：离线 2 小时战役档（带活动事件/预警）读档后事件开关与活动事件完整保留 ──
  await page.evaluate(async () => {
    window.__game.getState().backToTitle()
    const st = window.__game.getState()
    st.startNewGame('campaign', 3)
  })
  await page.waitForFunction(() => window.__game.getState().started === true, null, { timeout: 60_000 })
  await page.evaluate(async () => {
    window.__game.setState({
      gameState: 'PAUSED',
      day: 25,
      chapter: 3,
      eventsEnabled: true,
      activeEvents: [{ id: 'solar_storm', startDay: 23, endDay: 31 }],
      eventWarnings: [{ id: 'meteor', atDay: 26 }],
      facilities: window.__game.getState().facilities,
    })
    await window.__game.getState().save(3)
    window.__game.getState().backToTitle()
    // 把磁盘槽 3 信封改成「2 小时前保存的」真实离线现场
    const key = 'earthgame-save-v2-slot3'
    const env = JSON.parse(localStorage.getItem(key))
    env.savedAt = Date.now() - 2 * 3600 * 1000
    env.payload.eventsEnabled = true
    localStorage.setItem(key, JSON.stringify(env))
  })
  await page.waitForTimeout(400)
  await page.locator('[data-testid="save-slots"] [data-slot="3"]').click()
  await page.waitForFunction(() => document.querySelector('[data-testid="save-slot-meta"]')?.textContent?.includes('SLOT 3'), null, { timeout: 30_000 })
  await page.locator('button', { hasText: '继续存档' }).first().click({ timeout: 150_000 })
  await page.waitForFunction(() => window.__game.getState().started === true, null, { timeout: 90_000 })
  await sleep(1200)
  const w3a = await page.evaluate(() => {
    const s = window.__game.getState()
    return {
      day: s.day,
      eventsEnabled: s.eventsEnabled,
      activeCount: s.activeEvents.length,
      activeIds: s.activeEvents.map((e) => e.id),
      warnCount: s.eventWarnings.length,
      hasReport: !!s.offlineReport,
      speed: s.speed,
      inputOwner: s.inputOwner,
    }
  })
  check('W3a 离线 2 小时战役档读档后 eventsEnabled 仍为 true（核心 P0 修复验证）', w3a.eventsEnabled === true, w3a)
  check('W3b 离线前正在进行的 activeEvents / eventWarnings 未被清空抹除', w3a.activeCount === 1 && w3a.activeIds[0] === 'solar_storm' && w3a.warnCount === 1, { activeIds: w3a.activeIds, warnCount: w3a.warnCount })
  check('W3c 正常离线收益报告可见且未被吞掉（day 已推进，speed=0，inputOwner=none）', w3a.hasReport && w3a.day > 25 && w3a.speed === 0 && w3a.inputOwner === 'none', w3a)
  await page.locator('button', { hasText: '确认接收' }).click()
  await sleep(400)
  const w3d = await page.evaluate(() => {
    const s = window.__game.getState()
    return { report: s.offlineReport, speed: s.speed, inputOwner: s.inputOwner, eventsEnabled: s.eventsEnabled }
  })
  check('W3d 真实点击「确认接收 · RESUME」关闭离线报告后 speed=1、inputOwner 归还玩家且事件开关仍开启', w3d.report === null && w3d.speed === 1 && w3d.inputOwner === 'player' && w3d.eventsEnabled === true, w3d)

  // ── W4：离线 2 小时坏结局主档继续存档零污染 + prestop 25 分钟前精确恢复（核心 P0 门禁） ──
  await page.evaluate(async () => {
    window.__game.getState().backToTitle()
    // 先用 CH.5 正常态保存槽 2，让引擎自身锚定本槽 prestop（day=44）
    window.__game.setState({
      started: true,
      chapter: 5,
      day: 44,
      eventsEnabled: true,
      activeEvents: [],
      eventWarnings: [],
      milestones: { ...window.__game.getState().milestones, stoppedRotation: false, badEnding: false },
    })
    await window.__game.getState().save(2)
    // 将 prestop 的 savedAt 拨到 25 分钟前（模拟玩家锚定检查点后玩了 25 分钟才失败的真实场景）
    const pk = 'earthgame-save-v2-prestop-2'
    const pen = JSON.parse(localStorage.getItem(pk))
    pen.savedAt = Date.now() - 25 * 60 * 1000
    localStorage.setItem(pk, JSON.stringify(pen))
    // 构造坏结局主档（day=59，2 小时前写入）
    const mk = 'earthgame-save-v2-slot2'
    const men = JSON.parse(localStorage.getItem(mk))
    men.savedAt = Date.now() - 2 * 3600 * 1000
    men.payload.day = 59
    men.payload.chapter = 6
    men.payload.milestones = { ...men.payload.milestones, stoppedRotation: true, badEnding: true }
    men.payload.speed = 1
    localStorage.setItem(mk, JSON.stringify(men))
    window.__game.getState().backToTitle()
  })
  await page.locator('[data-testid="start-panel"]').waitFor({ state: 'visible', timeout: 60_000 })
  await page.locator('[data-testid="save-slots"] [data-slot="2"]').click()
  await page.locator('[data-testid="title-bad-ending-bar"]').waitFor({ state: 'visible', timeout: 30_000 })
  // 等资产装载状态位彻底就绪（开始远征解除禁用、底部 asset-progress 切换为 READY 稳态），避免拍到禁用半透明与 100% VERIFY 过渡帧
  await page.waitForFunction(() => {
    const btn = [...document.querySelectorAll('button')].find((b) => b.textContent?.includes('开始远征'))
    return !!btn && !btn.disabled && !document.querySelector('[data-testid="asset-progress"]')
  }, null, { timeout: 90_000 })
  await sleep(600)
  const w4a = await page.evaluate(() => ({
    badAttr: document.querySelector('[data-testid="save-slots"] [data-slot="2"]')?.getAttribute('data-bad-ending'),
    meta: document.querySelector('[data-testid="save-slot-meta"]')?.textContent || '',
    hasPrestopBtn: document.querySelectorAll('[data-testid="title-retry-prestop"]').length,
    retryPrevTotalCount: document.querySelectorAll('[data-testid="title-restore-prev"]').length,
  }))
  check('W4a 标题屏如实标识坏结局主档（卡片红色徽标属性+元信息+本槽 prestop 自救按钮，testid 无重复）', w4a.badAttr === '1' && w4a.meta.includes('坏结局主档') && w4a.hasPrestopBtn === 1 && w4a.retryPrevTotalCount <= 1, w4a)
  await shot(page, 'cw-02-bad-ending-title-rescue-bar.png')

  // 路径 A：点「继续存档」进入坏结局终局屏（验证离线 2h 坏结局主档不被离线结算、无幽灵离线报告压屏）
  await page.locator('button', { hasText: '继续存档' }).first().click({ timeout: 150_000 })
  await page.locator('[data-testid="bad-ending"]').waitFor({ state: 'visible', timeout: 90_000 })
  await sleep(1600)
  const w4b = await page.evaluate(() => {
    const s = window.__game.getState()
    return {
      day: s.day,
      speed: s.speed,
      offlineReport: s.offlineReport ?? null,
      badEnding: !!s.milestones?.badEnding,
      inputOwner: s.inputOwner,
      offlineReportVisible: !!document.querySelector('[data-testid="offline-report-overlay"]'),
      retryDisabled: document.querySelector('[data-testid="bad-ending-retry"]')?.disabled ?? null,
    }
  })
  check('W4b 离线 2h 坏结局档点继续后 day=59 不被离线推进、无幽灵离线报告压屏、speed=0 且 inputOwner 未被卡死为 none', Math.abs(w4b.day - 59) < 1 && w4b.speed === 0 && w4b.offlineReport === null && w4b.badEnding && w4b.inputOwner !== 'none' && !w4b.offlineReportVisible, w4b)
  await shot(page, 'cw-03-bad-ending-clean-screen.png')

  // 路径 B：终局屏点「↺ 回到停转前」恢复 25 分钟前的 prestop（验证不被离线暗推天数）
  await page.locator('[data-testid="bad-ending-retry"]').click({ timeout: 150_000 })
  await page.waitForFunction(() => window.__game.getState().started === true && !window.__game.getState().milestones?.badEnding, null, { timeout: 90_000 })
  const w4cImmediate = await page.evaluate(() => {
    const s = window.__game.getState()
    return { day: s.day, speed: s.speed, activeSlot: s.activeSlot, offlineReport: s.offlineReport ?? null, badEnding: !!s.milestones?.badEnding }
  })
  check('W4c 核心 P0：恢复 25 分钟前的 prestop 精确回到快照 day≈44（不被离线暗推至 ~269 天）、清 badEnding 且 speed=1', Math.abs(w4cImmediate.day - 44) < 0.6 && w4cImmediate.speed === 1 && w4cImmediate.activeSlot === 2 && w4cImmediate.offlineReport === null && !w4cImmediate.badEnding, w4cImmediate)

  // 等启动遮罩消退、左下电台稳定，拍一张干净的 T+44d 月面重试实景
  await page.locator('[data-testid="boot-overlay"]').waitFor({ state: 'detached', timeout: 45_000 }).catch(() => {})
  await sleep(3500)
  const w4cHud = await page.evaluate(() => ({ day: window.__game.getState().day, chapter: window.__game.getState().chapter, speed: window.__game.getState().speed }))
  await shot(page, 'cw-04-prestop-exact-day-gameplay.png')

  // ── W5：从标题屏坏结局自救栏直接恢复本槽 prestop（40 分钟前快照，跳过终局屏） ──
  await page.evaluate(async () => {
    // 再造一个 40 分钟前 savedAt 的槽 2 prestop（day=44），主档写坏结局 day=59
    window.__game.setState({ milestones: { ...window.__game.getState().milestones, badEnding: false, stoppedRotation: false } })
    window.__game.getState().backToTitle()
    const pk = 'earthgame-save-v2-prestop-2'
    const pen = JSON.parse(localStorage.getItem(pk))
    pen.savedAt = Date.now() - 40 * 60 * 1000
    localStorage.setItem(pk, JSON.stringify(pen))
    const mk = 'earthgame-save-v2-slot2'
    const men = JSON.parse(localStorage.getItem(mk))
    men.savedAt = Date.now() - 5 * 60 * 1000
    men.payload.day = 59
    men.payload.chapter = 6
    men.payload.milestones = { ...men.payload.milestones, stoppedRotation: true, badEnding: true }
    localStorage.setItem(mk, JSON.stringify(men))
    // 在标题屏手动触发一次刷新（storage 事件同页不自动触发，这里先切走 view 再回来或重进页面清状态最干净——直接重载页面模拟真实重开标题）
  })
  await page.reload({ waitUntil: 'domcontentloaded', timeout: 120_000 })
  await page.waitForFunction(() => !!window.__game && window.__game.getState().started === false, null, { timeout: 120_000 })
  await page.locator('[data-testid="start-panel"]').waitFor({ state: 'visible', timeout: 90_000 })
  await page.locator('[data-testid="save-slots"] [data-slot="2"]').click()
  await page.locator('[data-testid="title-retry-prestop"]').waitFor({ state: 'visible', timeout: 60_000 })
  await page.locator('[data-testid="title-retry-prestop"]').click({ timeout: 150_000 })
  await page.waitForFunction(() => window.__game.getState().started === true && !window.__game.getState().milestones?.badEnding, null, { timeout: 90_000 })
  const w5a = await page.evaluate(() => {
    const s = window.__game.getState()
    return { day: s.day, activeSlot: s.activeSlot, speed: s.speed, badEnding: !!s.milestones?.badEnding, offlineReport: s.offlineReport ?? null }
  })
  check('W5a 标题屏自救栏「↺ 回到停转前恢复」跳过终局屏直接恢复 40 分钟前的 prestop（自 day=44 起仅正常时钟流动，不被离线暗推至 400+ 天）', w5a.day >= 44 && w5a.day < 52 && w5a.activeSlot === 2 && w5a.speed === 1 && !w5a.badEnding && w5a.offlineReport === null, w5a)

  // 严格本槽不跨槽回退验证：槽 2 删 prestop、槽 0 留 day=12 检查点，指定槽 2 恢复必须返回 false 且不动槽 0
  const w5b = await page.evaluate(async () => {
    window.__game.getState().backToTitle()
    localStorage.removeItem('earthgame-save-v2-prestop-2')
    // 把槽 0 主档造一个 prestop
    const env0 = JSON.parse(localStorage.getItem('earthgame-save-v2-slot1'))
    env0.payload.day = 12
    localStorage.setItem('earthgame-save-v2-prestop', JSON.stringify(env0))
    const before0 = localStorage.getItem('earthgame-save-v2-prestop')
    const ok = await window.__game.getState().retryPreStop(2)
    return { ok, started: window.__game.getState().started, slot0PrestopUntouched: localStorage.getItem('earthgame-save-v2-prestop') === before0 }
  })
  check('W5b 显式指定槽 2 无 prestop 时严格返回 false，绝不跨槽回退偷换槽 0 检查点', w5b.ok === false && w5b.started === false && w5b.slot0PrestopUntouched, w5b)

  // ── W6：控制台零报错 ──
  check('W6a 全流程页面异常（pageerror）为 0', report.pageErrors.length === 0, report.pageErrors)
  check('W6b 全流程控制台 error 为 0（favicon 除外）', report.errors.length === 0, report.errors)
  void w4cHud
  void PRESTOP_KEY
} catch (err) {
  report.fatal = String(err?.stack || err).slice(0, 1500)
  console.error('FATAL', report.fatal)
  if (globalThis.__cwPage) {
    try {
      await globalThis.__cwPage.screenshot({ path: path.join(OUT, 'cw-fatal.png'), timeout: 15_000 }).catch(() => {})
      const snap = await globalThis.__cwPage.evaluate(() => {
        const s = window.__game?.getState()
        return {
          view: s?.view, started: s?.started, activeSlot: s?.activeSlot, day: s?.day,
          chapter: s?.chapter, badEnding: s?.milestones?.badEnding, inputOwner: s?.inputOwner,
        }
      }).catch((e) => String(e))
      report.fatalSnapshot = snap
      console.error('FATAL_SNAPSHOT', JSON.stringify(snap))
    } catch { /* ignore */ }
  }
} finally {
  if (browser) await browser.close().catch(() => {})
  stopServer()
  report.ok = !report.fatal && report.checks.length > 0 && report.checks.every((c) => c.ok)
  writeFileSync(path.join(OUT, 'cw-report.json'), JSON.stringify(report, null, 2), 'utf8')
  const passed = report.checks.filter((c) => c.ok).length
  console.log(`\nCW 门禁汇总：${passed}/${report.checks.length} 通过，总结果 ok=${report.ok}`)
}
process.exitCode = report.ok ? 0 : 1
