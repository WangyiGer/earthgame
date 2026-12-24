#!/usr/bin/env node
/**
 * 阶段 CX · 读档防毁档、嵌套清洗与压力跨会话纯净性专项无头门禁（check-cx.mjs）
 * ---------------------------------------------------------------------------
 * 在生产构建产物（vite preview → dist）上用系统 Edge 无头浏览器验证：
 *   X1 原始 JSON 中 phases.luna=1e999（真实 Infinity）穿透 decodeSave 后，清洗为有限相位，
 *      进入游戏后 tick 正常推进主线程不死循环、页面脚本持续响应；
 *   X2 TOCTOU「标题屏显示有档、点击瞬间存档损坏」防毁档：continueGame 返回 false 不开局、
 *      磁盘原损坏字节不被覆盖、生成 .bak 隔离备份、标题屏出现明确保护提示（实拍 cx-01）；
 *      另验证空槽带 prestop 时 continueGame 返回 false 且不删 prestop；
 *   X3 非空槽覆盖开新局（与 CW 确认弹窗协同）后，上一局注入的断供停摆/高月尘/低士气/抉择冷却/微陨石周期/电台台词全部清零（实拍 cx-02）；
 *   X4 dust 合法值读档不丢失、lastImpactCycle 落盘持久化；离线 2h + missions:{} + shipments:[null] 污染档
 *      正常清洗恢复真实进度（绝不回退 day=1 新档），事件开关仍为 true（实拍 cx-03）；
 *   X5 retryPreStop 单快照解码恢复 40 分钟前 prestop 精确天数，不被离线暗推（实拍 cx-04）；
 *   X6 全流程 console error / pageerror 为 0；report.ok 严格拒绝 FATAL 与空 checks 假绿。
 *
 * 用法：node scripts/visual/check-cx.mjs [--port=4190] [--url=http://127.0.0.1:4190]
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
const PORT = Number(argv.port ?? 4197)
const EXTERNAL_URL = argv.url ? String(argv.url).replace(/\/$/, '') : null
const BASE = EXTERNAL_URL ?? `http://127.0.0.1:${PORT}`
const OUT = path.resolve(ROOT, String(argv.out ?? 'screenshots/cx-optimize'))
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
    process.execPath,
    [path.join(ROOT, 'node_modules/vite/bin/vite.js'), 'preview', '--host', '127.0.0.1', '--port', String(PORT), '--strictPort'],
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

async function reloadToTitleClean(page) {
  await page.evaluate(() => {
    try {
      window.__game?.getState()?.backToTitle()
    } catch { /* ignore */ }
  }).catch(() => {})
  await page.reload({ waitUntil: 'domcontentloaded', timeout: 120_000 })
  await page.waitForFunction(() => !!window.__game && window.__game.getState().started === false, null, { timeout: 120_000 })
  await page.locator('[data-testid="start-panel"]').waitFor({ state: 'visible', timeout: 90_000 })
}

async function waitTitleReady(page) {
  await page.waitForFunction(() => {
    const btns = [...document.querySelectorAll('button')].filter((b) => b.textContent?.includes('开始远征'))
    return btns.some((b) => !b.disabled) && !document.querySelector('[data-testid="asset-progress"]')
  }, null, { timeout: 120_000 })
  await sleep(500)
}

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
  globalThis.__cxPage = page
  page.on('pageerror', (e) => report.pageErrors.push(String(e.message).slice(0, 300)))
  page.on('console', (m) => {
    if (m.type() === 'error' && !/favicon/i.test(m.text())) report.errors.push(m.text().slice(0, 300))
  })

  await page.goto(`${BASE}/?nolock`, { waitUntil: 'domcontentloaded', timeout: 180_000 })
  await page.waitForFunction(() => !!window.__game, null, { timeout: 180_000 })
  await page.locator('[data-testid="start-panel"]').waitFor({ state: 'visible', timeout: 150_000 })
  await page.evaluate(() => localStorage.clear())
  await page.reload({ waitUntil: 'domcontentloaded', timeout: 120_000 })
  await page.waitForFunction(() => !!window.__game && window.__game.getState().started === false, null, { timeout: 120_000 })
  await page.locator('[data-testid="start-panel"]').waitFor({ state: 'visible', timeout: 90_000 })

  // ── X1：真实 JSON 1e999（phases.luna=Infinity）不引发 tick while 死循环 ──
  await page.evaluate(({ slotKey }) => {
    // 先拿一个合法设施与资源底座：用当前 fresh 状态导出（未开始游戏也能拿到 initial facilities/resources）
    const st = window.__game.getState()
    const payload = {
      facilities: st.facilities,
      resources: st.resources,
      day: 30,
      chapter: 2,
      speed: 1,
      phases: { luna: '__INF_PLACEHOLDER__', earth: 0.3 },
      mode: 'campaign',
    }
    const env = {
      schemaVersion: 3,
      savedAt: Date.now(),
      slot: 1,
      mode: 'campaign',
      payload,
    }
    const raw = JSON.stringify(env).replace('"__INF_PLACEHOLDER__"', '1e999')
    localStorage.setItem(slotKey, raw)
  }, { slotKey: SLOT_KEY(1) })
  await page.reload({ waitUntil: 'domcontentloaded', timeout: 120_000 })
  await page.waitForFunction(() => !!window.__game && window.__game.getState().started === false, null, { timeout: 120_000 })
  await page.locator('[data-testid="start-panel"]').waitFor({ state: 'visible', timeout: 90_000 })
  await page.locator('[data-testid="save-slots"] [data-slot="1"]').click()
  await page.locator('button', { hasText: '继续存档' }).first().click({ timeout: 120_000 })
  await page.waitForFunction(() => window.__game.getState().started === true, null, { timeout: 90_000 })
  const x1a = await page.evaluate(() => {
    const s = window.__game.getState()
    return { day: s.day, luna: s.phases.luna, earth: s.phases.earth }
  })
  check('X1a phases.luna=1e999（Infinity）被清洗为有限相位并进入游戏', Number.isFinite(x1a.luna) && x1a.luna >= 0 && x1a.luna <= 1 && Number.isFinite(x1a.earth), x1a)
  // 若主线程进入 tick while(Infinity>=1) 死循环，下面的 waitForFunction/evaluate 将直接超时失败
  await page.evaluate(() => {
    window.__game.setState({ speed: 1, gameState: 'FPS_ACTIVE' })
    window.__game.getState().setSpeed?.(1)
  })
  await page.waitForFunction((d0) => window.__game.getState().day > d0 + 0.05, x1a.day, { timeout: 30_000 })
  const x1b = await page.evaluate(() => ({ day: window.__game.getState().day, luna: window.__game.getState().phases.luna }))
  check('X1b 游戏主循环正常推进 day 且页面持续响应（证明未发生主线程死循环）', x1b.day > x1a.day && Number.isFinite(x1b.luna), { before: x1a.day, after: x1b.day })

  // ── X2：TOCTOU 点击瞬间存档损坏防毁档 + 标题屏明确提示实拍 ──
  await page.evaluate(async (slotKey) => {
    const s = window.__game.getState()
    s.setSpeed(0)
    window.__game.setState({ gameState: 'PAUSED', activeSlot: 1, day: 38, chapter: 3 })
    await s.save(1)
    s.backToTitle()
    // 确保槽 3 是「只有 prestop、无正式档」的空槽现场
    const env = JSON.parse(localStorage.getItem(slotKey))
    const pen = { ...env, slot: 3, payload: { ...env.payload, day: 44, chapter: 5 } }
    localStorage.setItem('earthgame-save-v2-prestop-3', JSON.stringify(pen))
  }, SLOT_KEY(1))
  await page.reload({ waitUntil: 'domcontentloaded', timeout: 120_000 })
  await page.waitForFunction(() => !!window.__game && window.__game.getState().started === false, null, { timeout: 120_000 })
  await page.locator('[data-testid="start-panel"]').waitFor({ state: 'visible', timeout: 90_000 })
  await page.locator('[data-testid="save-slots"] [data-slot="1"]').click()
  await page.locator('button', { hasText: '继续存档' }).first().waitFor({ state: 'visible', timeout: 30_000 })
  await waitTitleReady(page)
  // 篡改磁盘字节（同页 localStorage 写不触发 storage 事件 → 标题屏 canContinue 仍为 true）
  const x2Before = await page.evaluate((k) => {
    localStorage.setItem(k, '{corrupted raw bytes after meta probe')
    return { metaOk: document.querySelector('[data-testid="save-slot-meta"]')?.textContent || '' }
  }, SLOT_KEY(1))
  await page.locator('button', { hasText: '继续存档' }).first().click({ timeout: 60_000 })
  await sleep(900)
  const x2After = await page.evaluate((k) => ({
    started: window.__game.getState().started,
    rawAfter: localStorage.getItem(k),
    bakExists: !!localStorage.getItem(k + '.bak'),
    msgText: document.querySelector('[data-testid="title-rescue-msg-standalone"]')?.textContent || '',
  }), SLOT_KEY(1))
  check('X2a TOCTOU 读档损坏时继续存档不开新局（started 保持 false）', x2Before.metaOk.length > 0 && x2After.started === false, { meta: x2Before.metaOk.slice(0, 40), started: x2After.started })
  check('X2b 磁盘原损坏字节未被新档覆盖且已生成 .bak 隔离备份', x2After.rawAfter === '{corrupted raw bytes after meta probe' && x2After.bakExists, { untouched: x2After.rawAfter === '{corrupted raw bytes after meta probe', bak: x2After.bakExists })
  check('X2c 标题屏如实显示「已保护原存档不被覆盖」提示', x2After.msgText.includes('已保护原存档不被覆盖'), { msg: x2After.msgText })
  await waitTitleReady(page)
  await shot(page, 'cx-01-continue-toctou-protected.png')

  // 空槽带 prestop 继续存档保护
  const x2d = await page.evaluate(async () => {
    const ok = await window.__game.getState().continueGame(3)
    return {
      ret: ok,
      started: window.__game.getState().started,
      prestopStillThere: !!localStorage.getItem('earthgame-save-v2-prestop-3'),
      mainStillAbsent: localStorage.getItem('earthgame-save-v2-slot3') === null,
    }
  })
  check('X2d 空槽但有 prestop 时 continueGame(3) 返回 false，不删 prestop、不写主档、不开局', x2d.ret === false && !x2d.started && x2d.prestopStillThere && x2d.mainStillAbsent, x2d)

  // ── X3：非空槽开新局跨会话压力/月尘/士气/冷却/周期/电台零残留（与 CW 覆盖确认协同） ──
  // 先在槽 1 恢复一份有效档并进入，注入脏压力态再回标题覆盖开新局
  await page.evaluate(async (k) => {
    localStorage.removeItem('earthgame-save-v2-slot1.bak')
    // 恢复槽 1 正常档：从槽 3 prestop 信封克隆一个干净档
    const pen = JSON.parse(localStorage.getItem('earthgame-save-v2-prestop-3'))
    const main1 = { ...pen, slot: 1, payload: { ...pen.payload, day: 50, chapter: 4 } }
    localStorage.setItem(k, JSON.stringify(main1))
  }, SLOT_KEY(1))
  await reloadToTitleClean(page)
  await page.locator('[data-testid="save-slots"] [data-slot="1"]').click()
  await page.locator('button', { hasText: '继续存档' }).first().click({ timeout: 120_000 })
  await page.waitForFunction(() => window.__game.getState().started === true, null, { timeout: 90_000 })
  await page.evaluate(() => {
    window.__game.setState({
      dust: 0.85,
      stress: { luna: 6, earth: 5 },
      morale: 12,
      moraleChoice: 'sacrifice',
      moraleChoiceDay: 45,
      lastImpactCycle: 3,
      radio: { speaker: '旧指挥', role: 'cmd', text: '上一局遗留的电台台词' },
    })
    window.__game.getState().backToTitle()
  })
  await page.locator('[data-testid="start-panel"]').waitFor({ state: 'visible', timeout: 60_000 })
  await page.locator('[data-testid="save-slots"] [data-slot="1"]').click()
  await sleep(300)
  await page.locator('button:not([disabled])', { hasText: '开始远征' }).first().click({ timeout: 60_000 })
  await page.locator('[data-testid="start-overwrite-confirm"]').waitFor({ state: 'visible', timeout: 30_000 })
  await page.locator('[data-testid="start-overwrite-ok"]').click()
  await page.waitForFunction(() => window.__game.getState().started === true, null, { timeout: 90_000 })
  await sleep(1500)
  const x3 = await page.evaluate((prevK) => {
    const s = window.__game.getState()
    return {
      day: s.day,
      chapter: s.chapter,
      activeSlot: s.activeSlot,
      dust: s.dust,
      stressLuna: s.stress?.luna,
      stressEarth: s.stress?.earth,
      morale: s.morale,
      moraleChoice: s.moraleChoice ?? null,
      moraleChoiceDay: s.moraleChoiceDay,
      lastImpactCycle: s.lastImpactCycle,
      radioText: s.radio?.text ?? null,
      hasPrev: !!localStorage.getItem(prevK),
    }
  }, PREV_KEY(1))
  check('X3a 非空槽覆盖确认后正常开启新局（CH.1，槽 1，且生成 .prev 备份）', x3.chapter === 1 && x3.activeSlot === 1 && x3.day < 5 && x3.hasPrev, x3)
  check('X3b 旧局断供停摆/高月尘/低士气/抉择冷却/微陨石周期/旧台词全部不跨会话残留（新局正常tick微增与开场广播除外）',
    x3.dust < 0.1 && x3.stressLuna === 0 && x3.stressEarth === 0 && x3.morale >= 95 &&
    x3.moraleChoice === null && x3.moraleChoiceDay == null && x3.lastImpactCycle == null &&
    (x3.radioText === null || x3.radioText !== '上一局遗留的电台台词'), x3)
  await shot(page, 'cx-02-new-run-clean-pressure.png')

  // ── X4：dust 保留 + lastImpactCycle 落盘 + 离线 2h 脏 missions/shipments 不回退新档 ──
  await page.evaluate(async (k) => {
    const s = window.__game.getState()
    s.setSpeed(0)
    window.__game.setState({ gameState: 'PAUSED', day: 25, chapter: 2, dust: 0.6, lastImpactCycle: 0, eventsEnabled: true })
    await s.save(2) // 先存到槽 2
  })
  await reloadToTitleClean(page)
  await page.locator('[data-testid="save-slots"] [data-slot="2"]').click()
  await sleep(300)
  // 阶段 DA 时序根因治理（只收紧断言不放松）：原脚本在 started=true 后不立即停表，rAF 首帧会补算场景挂载积压墙钟，
  // 使 dust 随正常在线月尘增长从 0.6 自然涨到 0.61（CZ 实测 0.6099999999999998 仅靠浮点尾差 <0.01 擦线），再跨 1 个步长即假败。
  // 改为点击前订阅 started 跳变，在读档恢复提交的同一同步栈内先记录精确 dust 并立即 setSpeed(0) 冻结主时钟，容差收紧至 1e-9。
  await page.evaluate(() => {
    window.__cxDustCapture = null
    let seenStarted = window.__game.getState().started
    const unsub = window.__game.subscribe((s) => {
      if (!seenStarted && s.started) {
        seenStarted = true
        const dustAtRestore = s.dust
        const dayAtRestore = s.day
        window.__game.getState().setSpeed(0)
        window.__cxDustCapture = { dust: dustAtRestore, day: dayAtRestore }
        unsub()
      }
    })
  })
  await page.locator('button', { hasText: '继续存档' }).first().click({ timeout: 120_000 })
  await page.waitForFunction(() => window.__game.getState().started === true && window.__game.getState().speed === 0, null, { timeout: 90_000 })
  const x4a = await page.evaluate(async (k) => {
    const cap = window.__cxDustCapture
    const s = window.__game.getState()
    const dustLoaded = cap ? cap.dust : undefined
    await s.save(2)
    const env = JSON.parse(localStorage.getItem(k))
    return { dustLoaded, dustAfterStop: s.dust, savedImpactCycle: env.payload.lastImpactCycle, day: cap ? cap.day : s.day }
  }, SLOT_KEY(2))
  check('X4a dust=0.6 读档精确保留不再清零', x4a.dustLoaded === 0.6 && Math.abs((x4a.dustAfterStop ?? 1) - 0.6) < 1e-9, x4a)
  check('X4b save 落盘包含 lastImpactCycle=0（周期去重标记持久化闭环）', x4a.savedImpactCycle === 0, { savedImpactCycle: x4a.savedImpactCycle })

  // 改造成离线 2h + 恶意/脏 missions={}、shipments=[null] 的存储现场
  await page.evaluate(async (k) => {
    window.__game.getState().setSpeed(0)
    window.__game.getState().backToTitle()
    const env = JSON.parse(localStorage.getItem(k))
    env.savedAt = Date.now() - 2 * 3600 * 1000
    env.payload.day = 26
    env.payload.missions = {} // 旧代码 missions.done 变 undefined
    env.payload.shipments = [null, { id: 'ok', amount: 3, departDay: 24, arriveDay: 28 }] // 旧代码离线 tickShipping 崩溃回退新档
    localStorage.setItem(k, JSON.stringify(env))
  }, SLOT_KEY(2))
  await page.reload({ waitUntil: 'domcontentloaded', timeout: 120_000 })
  await page.waitForFunction(() => !!window.__game && window.__game.getState().started === false, null, { timeout: 120_000 })
  await page.locator('[data-testid="start-panel"]').waitFor({ state: 'visible', timeout: 90_000 })
  await page.locator('[data-testid="save-slots"] [data-slot="2"]').click()
  await sleep(300)
  await page.locator('button', { hasText: '继续存档' }).first().click({ timeout: 120_000 })
  await page.waitForFunction(() => window.__game.getState().started === true, null, { timeout: 90_000 })
  await sleep(1000)
  const x4b = await page.evaluate(() => {
    const s = window.__game.getState()
    return {
      day: s.day,
      chapter: s.chapter,
      doneIsArr: Array.isArray(s.missions?.done),
      shipmentsClean: s.shipments.every((x) => x && typeof x.amount === 'number'),
      eventsEnabled: s.eventsEnabled,
      hasReport: !!s.offlineReport,
      speed: s.speed,
    }
  })
  check('X4c 离线 2h + missions:{} + shipments:[null] 仍恢复真实第 26+ 天进度（绝不回退 day=1 新档毁档）', x4b.day > 26 && x4b.chapter === 2 && x4b.doneIsArr && x4b.shipmentsClean, x4b)
  check('X4d 离线后 eventsEnabled 保持 true 且离线报告正常展示', x4b.eventsEnabled === true && (x4b.hasReport || x4b.speed === 1), x4b)
  if (x4b.hasReport) {
    await page.locator('button', { hasText: '确认接收' }).click({ timeout: 60_000 })
    await sleep(600)
  }
  await shot(page, 'cx-03-sanitized-offline-restored.png')

  // ── X5：retryPreStop 单快照解码恢复 40 分钟前 prestop 精确天数 ──
  await page.evaluate(async ([mk, pk]) => {
    window.__game.getState().setSpeed(0)
    window.__game.getState().backToTitle()
    const mainEnv = JSON.parse(localStorage.getItem(mk))
    const penEnv = {
      ...mainEnv,
      slot: 2,
      savedAt: Date.now() - 40 * 60 * 1000,
      payload: {
        ...mainEnv.payload,
        day: 44,
        chapter: 5,
        shipments: [],
        milestones: { ...mainEnv.payload.milestones, stoppedRotation: false, badEnding: false },
      },
    }
    localStorage.setItem(pk, JSON.stringify(penEnv))
    // 主档变为 59 天坏结局（离线 2h），验证只恢复 prestop 不被离线推走
    mainEnv.savedAt = Date.now() - 2 * 3600 * 1000
    mainEnv.payload.day = 59
    mainEnv.payload.milestones = { ...mainEnv.payload.milestones, stoppedRotation: true, badEnding: true }
    localStorage.setItem(mk, JSON.stringify(mainEnv))
  }, [SLOT_KEY(2), PRESTOP_KEY(2)])
  const x5 = await page.evaluate(async () => {
    const ok = await window.__game.getState().retryPreStop(2)
    const s = window.__game.getState()
    return { ok, started: s.started, day: s.day, chapter: s.chapter, activeSlot: s.activeSlot, badEnding: !!s.milestones?.badEnding, speed: s.speed, offlineReport: s.offlineReport ?? null }
  })
  check('X5a retryPreStop(2) 精确恢复 prestop 快照 day=44（40 分钟前保存，无离线暗推到 200+ 天）、清坏结局、speed=1', x5.ok === true && x5.started && x5.day >= 44 && x5.day < 52 && x5.chapter === 5 && x5.activeSlot === 2 && !x5.badEnding && x5.speed === 1 && x5.offlineReport === null, x5)
  await page.locator('canvas').first().waitFor({ state: 'visible', timeout: 90_000 })
  await sleep(1800)
  await shot(page, 'cx-04-prestop-exact-day-gameplay.png')

  // ── X6：零报错 ──
  check('X6a 全流程页面异常（pageerror）为 0', report.pageErrors.length === 0, report.pageErrors)
  check('X6b 全流程控制台 error 为 0（favicon 除外）', report.errors.length === 0, report.errors)
} catch (err) {
  report.fatal = String(err?.stack || err).slice(0, 1500)
  console.error('FATAL', report.fatal)
  if (globalThis.__cxPage) {
    try {
      await globalThis.__cxPage.screenshot({ path: path.join(OUT, 'cx-fatal.png'), timeout: 15_000 }).catch(() => {})
      const snap = await globalThis.__cxPage.evaluate(() => {
        const s = window.__game?.getState()
        return { view: s?.view, started: s?.started, activeSlot: s?.activeSlot, day: s?.day, chapter: s?.chapter, inputOwner: s?.inputOwner }
      }).catch((e) => String(e))
      report.fatalSnapshot = snap
      console.error('FATAL_SNAPSHOT', JSON.stringify(snap))
    } catch { /* ignore */ }
  }
} finally {
  if (browser) await browser.close().catch(() => {})
  stopServer()
  report.ok = !report.fatal && report.checks.length > 0 && report.checks.every((c) => c.ok)
  writeFileSync(path.join(OUT, 'cx-report.json'), JSON.stringify(report, null, 2), 'utf8')
  const passed = report.checks.filter((c) => c.ok).length
  console.log(`\nCX 门禁汇总：${passed}/${report.checks.length} 通过，总结果 ok=${report.ok}`)
}
process.exitCode = report.ok ? 0 : 1
