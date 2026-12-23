#!/usr/bin/env node
/**
 * 阶段 CU · 存档数据安全与多槽闭环专项无头门禁（check-cu.mjs）
 * ---------------------------------------------------------------------------
 * 在生产构建产物（vite preview → dist）上用系统 Edge 无头浏览器验证阶段 CU：
 *   U1 空槽「载入」禁用与 4 卡渲染；
 *   U2 空槽一键直存（保持 CT 兼容，无多余确认框）；
 *   U3 覆盖已有存档弹二次确认：未确认绝不落盘；确认框排版不溢出；ESC 只关确认框而不关系统设置面板；
 *   U4 确认覆盖生成 .prev 安全备份；「撤销上次覆盖」精确回滚原档；
 *   U5 导入 JSON 到当前激活槽 → 确认后自动 loadSlot 切到新进度 → 跨 5 秒自动存档周期旧内存绝不回冲；
 *   U6 游戏内「载入」跨槽读取任意槽，当前原槽存档不被污染；
 *   U7 恶意篡改 JSON（注入 settingsOpen/cinematic/gameState、1e999→Infinity、非数组 log、负数 day）
 *      导入并载入后白名单清洗兜底，游戏保持 FPS_ACTIVE 正常可玩；
 *   U8 全流程 console error / pageerror 为 0。
 *
 * 用法：node scripts/visual/check-cu.mjs [--port=4187] [--url=http://127.0.0.1:4187]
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
const PORT = Number(argv.port ?? 4187)
const EXTERNAL_URL = argv.url ? String(argv.url).replace(/\/$/, '') : null
const BASE = EXTERNAL_URL ?? `http://127.0.0.1:${PORT}`
const OUT = path.resolve(ROOT, String(argv.out ?? 'screenshots/cu-optimize'))
const TMP = path.join(ROOT, '.tmp', 'cu-gate')
mkdirSync(OUT, { recursive: true })
mkdirSync(TMP, { recursive: true })

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const report = { at: new Date().toISOString(), base: BASE, checks: [], errors: [], pageErrors: [], ok: false }
function check(name, ok, detail) {
  report.checks.push({ name, ok: !!ok, detail })
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail !== undefined ? ' ' + JSON.stringify(detail).slice(0, 280) : ''}`)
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

async function readSlotDay(page, slot) {
  return page.evaluate((k) => {
    const raw = localStorage.getItem(k)
    if (!raw) return null
    try {
      return JSON.parse(raw)?.payload?.day ?? null
    } catch {
      return null
    }
  }, SLOT_KEY(slot))
}

async function openSavePanel(page) {
  await page.evaluate(() => {
    window.__game.setState({ settingsOpen: false, gameState: 'FPS_ACTIVE' })
    window.__game.getState().setSettingsOpen(true)
  })
  await page.locator('[data-testid="system-panel"]').waitFor({ state: 'visible', timeout: 20_000 })
  await page.locator('[data-testid="system-tab-saves"]').click({ timeout: 20_000, force: true })
  await page.locator('[data-testid="save-manager-panel"]').waitFor({ state: 'visible', timeout: 15_000 })
  await sleep(600)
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
  globalThis.__cuPage = page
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

  // ── U1 初始 4 槽卡片与空槽「载入」禁用 ──
  await openSavePanel(page)
  const slotCardsCount = await page.locator('[data-testid^="save-slot-card-"]').count()
  const load1Disabled = await page.locator('[data-testid="save-slot-load-1"]').isDisabled()
  check('U1 存档管理 4 槽渲染，空槽 1 的「载入」按钮禁用', slotCardsCount === 4 && load1Disabled, { slotCardsCount, load1Disabled })

  // ── U2 空槽一键直存兼容 ──
  await page.locator('[data-testid="save-slot-save-2"]').click({ timeout: 20_000, force: true })
  await page.waitForFunction(
    () => document.querySelector('[data-testid="save-slot-card-2"]')?.getAttribute('data-exists') === '1',
    null,
    { timeout: 20_000 },
  )
  await sleep(400)
  const confirmAfterEmptySave = await page.locator('[data-testid="save-confirm-box"]').count()
  const msgOkAfterEmpty = await page.locator('[data-testid="save-manager-message"]').getAttribute('data-ok')
  const slot2DayInit = await readSlotDay(page, 2)
  check(
    'U2 空槽 2 保存一键直写成功、不弹确认框（向后兼容 CT 交互）',
    confirmAfterEmptySave === 0 && msgOkAfterEmpty === 'true' && typeof slot2DayInit === 'number',
    { confirmAfterEmptySave, msgOkAfterEmpty, slot2DayInit },
  )

  // ── U3 覆盖已有槽弹确认、未确认不落盘、ESC 只关确认框不误关设置面板 ──
  await page.evaluate(() => window.__game.setState({ day: 42 }))
  await sleep(200)
  await page.locator('[data-testid="save-slot-save-2"]').click({ timeout: 20_000, force: true })
  await page.locator('[data-testid="save-confirm-box"]').waitFor({ state: 'visible', timeout: 15_000 })
  await sleep(300)
  const diskDayBeforeConfirm = await readSlotDay(page, 2)
  check('U3a 覆盖已有存档先弹二次确认，未确认时磁盘原档不被写入', diskDayBeforeConfirm === slot2DayInit, { diskDayBeforeConfirm, slot2DayInit })

  await shot(page, 'cu-01-overwrite-confirm-layout.png')
  const layoutCheck = await page.evaluate(() => {
    const box = document.querySelector('[data-testid="save-confirm-box"]').getBoundingClientRect()
    const panel = document.querySelector('[data-testid="system-panel"]').getBoundingClientRect()
    const confirmBtns = Array.from(document.querySelectorAll('[data-testid="save-confirm-box"] button')).map((b) => ({
      text: b.textContent.trim(),
      h: b.getBoundingClientRect().height,
      overflow: b.scrollWidth > b.clientWidth + 2,
    }))
    const slotBtns = Array.from(document.querySelectorAll('[data-testid^="save-slot-save-"], [data-testid^="save-slot-export-"], [data-testid^="save-slot-load-"]')).map((b) => ({
      id: b.getAttribute('data-testid'),
      h: b.getBoundingClientRect().height,
      overflow: b.scrollWidth > b.clientWidth + 2,
    }))
    return {
      insidePanel: box.left >= panel.left - 1 && box.right <= panel.right + 1,
      boxWidth: box.width,
      panelWidth: panel.width,
      confirmBtns,
      slotBtnsBad: slotBtns.filter((b) => b.h >= 32 || b.overflow),
    }
  })
  check(
    'U3b 确认框在 348px 系统面板内不溢出，确认按钮与槽位「保存/导出/载入」全部单行无折行挤压',
    layoutCheck.insidePanel && layoutCheck.confirmBtns.every((b) => b.h < 32 && !b.overflow) && layoutCheck.slotBtnsBad.length === 0,
    layoutCheck,
  )

  await page.keyboard.press('Escape')
  await sleep(400)
  const afterEscConfirm = await page.evaluate(() => ({
    confirmCount: document.querySelectorAll('[data-testid="save-confirm-box"]').length,
    settingsOpen: window.__game.getState().settingsOpen,
    gameState: window.__game.getState().gameState,
  }))
  const diskDayAfterEsc = await readSlotDay(page, 2)
  check(
    'U3c 确认框按 ESC 只关闭确认框：系统设置面板保持打开、不进入暂停、磁盘仍不动',
    afterEscConfirm.confirmCount === 0 && afterEscConfirm.settingsOpen === true && afterEscConfirm.gameState !== 'PAUSED' && diskDayAfterEsc === slot2DayInit,
    { ...afterEscConfirm, diskDayAfterEsc },
  )

  // ── U4 确认覆盖自动备份 + 撤销上次覆盖回滚 ──
  await page.locator('[data-testid="save-slot-save-2"]').click({ timeout: 20_000, force: true })
  await page.locator('[data-testid="save-confirm-ok"]').click({ timeout: 20_000, force: true })
  await page.waitForFunction(
    () => document.querySelectorAll('[data-testid="save-confirm-box"]').length === 0 && document.querySelector('[data-testid="save-slot-card-2"]')?.getAttribute('data-has-prev') === '1',
    null,
    { timeout: 20_000 },
  )
  const diskDayOverwritten = await readSlotDay(page, 2)
  check(
    'U4a 确认覆盖后新进度（第 42 天）写入槽 2 并生成 .prev 安全备份',
    typeof diskDayOverwritten === 'number' && Math.abs(diskDayOverwritten - 42) < 2,
    { diskDayOverwritten },
  )

  await page.locator('[data-testid="save-slot-undo-2"]').click({ timeout: 20_000, force: true })
  await page.waitForFunction(
    () => document.querySelector('[data-testid="save-slot-card-2"]')?.getAttribute('data-has-prev') === '0',
    null,
    { timeout: 20_000 },
  )
  await sleep(300)
  const diskDayRolledBack = await readSlotDay(page, 2)
  check('U4b 点击「撤销上次覆盖」一键把槽 2 回滚为覆盖前原档', diskDayRolledBack === slot2DayInit, { diskDayRolledBack, slot2DayInit })

  // ── U5 核心 P0：导入到当前激活槽 → 自动载入新进度 → 跨 5 秒自动存档旧内存绝不回冲 ──
  // 先在槽 3 造一份干净信封模板供构造导入文件
  await page.evaluate(async () => {
    window.__game.setState({ day: 5 })
    await window.__game.getState().save(3)
  })
  await sleep(500)
  const templateEnv = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)), SLOT_KEY(3))
  const import77 = { ...templateEnv, savedAt: Date.now(), payload: { ...templateEnv.payload, day: 77 } }
  const file77 = path.join(TMP, 'import-day77.json')
  writeFileSync(file77, JSON.stringify(import77, null, 2), 'utf8')

  await openSavePanel(page)
  await page.locator('[data-testid="save-import-target"]').selectOption('0')
  await page.locator('[data-testid="save-import-file"]').setInputFiles(file77)
  await page.locator('[data-testid="save-confirm-box"]').waitFor({ state: 'visible', timeout: 15_000 })
  await sleep(300)
  const confirm0Text = await page.locator('[data-testid="save-confirm-box"]').textContent()
  await shot(page, 'cu-02-import-current-slot-confirm.png')
  check('U5a 导入目标为当前会话槽（AUTO）时弹出保护确认并提示自动载入防回冲', /当前游玩槽/.test(confirm0Text || '') && /导入并载入/.test(confirm0Text || ''), { text: (confirm0Text || '').slice(0, 120) })

  const tImportStart = Date.now()
  await page.locator('[data-testid="save-confirm-ok"]').click({ timeout: 60_000, force: true })
  await page.waitForFunction(
    () => {
      const s = window.__game.getState()
      return s.day >= 76.9 && s.day < 80.5 && s.settingsOpen === false && s.activeSlot === 0 && s.gameState === 'FPS_ACTIVE'
    },
    null,
    { timeout: 60_000 },
  )
  const loadedMemDay = await page.evaluate(() => window.__game.getState().day)
  // 在页面内安装写入计数器并等待至少跨过一次 5s 自动存档真实写盘（软渲染长帧下可能需 6~20s）
  await page.evaluate(() => {
    window.__cuWrites = []
    const orig = Storage.prototype.setItem
    Storage.prototype.setItem = function (k, v) {
      if (k === 'earthgame-save-v2') {
        try { window.__cuWrites.push(JSON.parse(v)?.payload?.day) } catch { /* ignore */ }
      }
      return orig.call(this, k, v)
    }
  })
  await page.waitForFunction(
    () => Array.isArray(window.__cuWrites) && window.__cuWrites.some((d) => typeof d === 'number' && d > 77),
    null,
    { timeout: 90_000 },
  )
  // 单次同步 JS 原子快照：同时读取内存 day、磁盘 day 与已观测到的所有自动存档写入 day，杜绝跨 CDP 往返竞态
  const snapAuto = await page.evaluate(() => {
    const raw = localStorage.getItem('earthgame-save-v2')
    const diskDay = raw ? JSON.parse(raw)?.payload?.day : null
    return { memDay: window.__game.getState().day, diskDay, writes: window.__cuWrites.slice() }
  })
  const memDayAfterAutoSave = snapAuto.memDay
  const diskDayAfterAutoSave = snapAuto.diskDay
  check(
    'U5b 导入当前槽后自动载入第 77 天新档，跨 5 秒自动存档周期后磁盘仍为新进度未被旧第 5 天内存回冲',
    loadedMemDay >= 76.9 &&
      typeof diskDayAfterAutoSave === 'number' &&
      diskDayAfterAutoSave > 76 &&
      diskDayAfterAutoSave <= memDayAfterAutoSave + 0.01 &&
      snapAuto.writes.every((d) => d > 76),
    { loadedMemDay, memDayAfterAutoSave, diskDayAfterAutoSave, autoSaveWrites: snapAuto.writes },
  )
  await sleep(500)
  await shot(page, 'cu-03-imported-loaded-in-game.png')

  // ── U6 游戏内「载入」跨槽切换且互不污染 ──
  await openSavePanel(page)
  await page.locator('[data-testid="save-slot-load-2"]').click({ timeout: 60_000, force: true })
  await page.waitForFunction(
    (expected) => {
      const s = window.__game.getState()
      return s.activeSlot === 2 && Math.abs(s.day - expected) < 0.5 && s.settingsOpen === false
    },
    slot2DayInit,
    { timeout: 25_000 },
  )
  const slot0DayAfterSwitch = await readSlotDay(page, 0)
  const slot2DayNow = await page.evaluate(() => window.__game.getState().day)
  check(
    'U6 游戏内一键「载入」槽 2 立即切到该槽进度并关闭设置面板，原槽 0 存档未被污染',
    slot0DayAfterSwitch > 76 && Math.abs(slot2DayNow - slot2DayInit) < 0.5,
    { activeSlot: 2, slot2DayNow, slot0DayAfterSwitch },
  )

  // ── U7 恶意篡改 JSON 清洗 + 载入后正常可玩 ──
  const evilObj = {
    ...templateEnv,
    savedAt: Date.now(),
    payload: {
      ...templateEnv.payload,
      settingsOpen: true,
      cinematic: { kind: 'departure', phase: 0 },
      gameState: 'PAUSED',
      log: 12345,
      day: -888,
      speed: 999,
    },
  }
  // 字符串级注入 1e999（JSON.parse 会将其解析为 Infinity）
  const evilRaw = JSON.stringify(evilObj).replace(/("he3":\s*)[-0-9.e+]+/, (_m, p1) => `${p1}1e999`)
  const evilFile = path.join(TMP, 'evil-import.json')
  writeFileSync(evilFile, evilRaw, 'utf8')

  await openSavePanel(page)
  await page.locator('[data-testid="save-import-target"]').selectOption('1')
  await page.locator('[data-testid="save-import-file"]').setInputFiles(evilFile)
  await page.waitForFunction(
    () => document.querySelector('[data-testid="save-slot-card-1"]')?.getAttribute('data-exists') === '1',
    null,
    { timeout: 20_000 },
  )
  await sleep(400)
  await page.locator('[data-testid="save-slot-load-1"]').click({ timeout: 20_000, force: true })
  await page.waitForFunction(
    () => {
      const s = window.__game.getState()
      return s.activeSlot === 1 && s.settingsOpen === false
    },
    null,
    { timeout: 25_000 },
  )
  await sleep(1200)
  const safeState = await page.evaluate(() => {
    const s = window.__game.getState()
    return {
      activeSlot: s.activeSlot,
      gameState: s.gameState,
      day: s.day,
      cinematicIsNull: s.cinematic === null,
      settingsOpen: s.settingsOpen,
      he3IsFinite: Number.isFinite(s.resources.he3),
      he3Val: s.resources.he3,
      logIsArray: Array.isArray(s.log),
      started: s.started,
    }
  })
  check(
    'U7a 恶意导入字段全部中和：未注入 settingsOpen/cinematic/PAUSED、负数 day 与 Infinity 资源被清洗',
    safeState.started === true &&
      safeState.activeSlot === 1 &&
      safeState.gameState === 'FPS_ACTIVE' &&
      safeState.cinematicIsNull &&
      safeState.settingsOpen === false &&
      safeState.day >= 1 &&
      safeState.he3IsFinite &&
      safeState.logIsArray,
    safeState,
  )
  await shot(page, 'cu-04-sanitized-malicious-loaded.png')

  check('U8a 全流程页面异常（pageerror）为 0', report.pageErrors.length === 0, report.pageErrors)
  check('U8b 全流程控制台 error 为 0（favicon 除外）', report.errors.length === 0, report.errors)
} catch (err) {
  report.fatal = String(err?.stack || err).slice(0, 1500)
  console.error('FATAL', report.fatal)
  if (report && globalThis.__cuPage) {
    try {
      await globalThis.__cuPage.screenshot({ path: path.join(OUT, 'cu-fatal.png'), timeout: 15_000 }).catch(() => {})
      const snap = await globalThis.__cuPage.evaluate(() => {
        const s = window.__game?.getState()
        return {
          view: s?.view, gameState: s?.gameState, started: s?.started, settingsOpen: s?.settingsOpen,
          systemOpen: s?.systemOpen, offlineReport: !!s?.offlineReport, cinematic: s?.cinematic?.kind ?? null,
          day: s?.day, activeSlot: s?.activeSlot,
          testids: Array.from(document.querySelectorAll('[data-testid]')).map((e) => e.getAttribute('data-testid')).filter((x) => /system|save/.test(x)),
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
  writeFileSync(path.join(OUT, 'cu-report.json'), JSON.stringify(report, null, 2), 'utf8')
  const passed = report.checks.filter((c) => c.ok).length
  console.log(`\nCU 门禁汇总：${passed}/${report.checks.length} 通过，总结果 ok=${report.ok}`)
}
process.exitCode = report.ok ? 0 : 1
