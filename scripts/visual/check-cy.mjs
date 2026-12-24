#!/usr/bin/env node
/**
 * 阶段 CY · 离线灾变时间锚点与检查点/信封元数据防毁档专项无头门禁（check-cy.mjs）
 * ---------------------------------------------------------------------------
 * 在生产构建产物（vite preview → dist）上用系统 Edge 无头浏览器验证：
 *   Y1 离线 2h（day 净推进数百游戏天）后 eventWarnings / activeEvents / nextEventDay 时间锚点平移保持
 *      剩余倒计时与持续时长不变；关闭离线报告恢复 speed=1 后真实 rAF 帧不瞬间原地引爆、不提前平息；
 *      到达平移后的预警时刻仍能正常触发（保留预警而非吞掉预警）（实拍 cy-01 / cy-02）；
 *   Y2 retryPreStop 防毁档三连：可解码但有效设施为空的 prestop 恢复失败时磁盘原 day=50 主档零覆写；
 *      标题屏坏结局自救按钮真实点击恢复 prestop day=41；成功后立即回标题再「继续存档」不被 2h 前旧 savedAt
 *      二次离线暗推（实拍 cy-03）；
 *   Y3 本槽 prestop 损坏时 CH.5 正常 save 自动覆盖自愈生成可恢复的新检查点（非自欺摆设）；
 *   Y4 非空槽覆盖开新局 .prev 精确备份原档 day=80，回标题点「恢复覆盖前备份」真实按钮一键撤销找回原档（实拍 cy-04）；
 *   Y5 原始 JSON 信封 savedAt=1e999（Infinity）与 day=1e999 收敛为有限值，标题屏 tooltip/元信息无
 *      Infinity / NaN / 假「刚刚」，继续存档后正常从收敛天数开局（实拍 cy-05）；
 *   Y6 全流程 console error / pageerror 为 0；report.ok 严格拒绝 FATAL 与空 checks 假绿。
 *
 * 用法：node scripts/visual/check-cy.mjs [--port=4195] [--url=http://127.0.0.1:4195]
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
const PORT = Number(argv.port ?? 4195)
const EXTERNAL_URL = argv.url ? String(argv.url).replace(/\/$/, '') : null
const BASE = EXTERNAL_URL ?? `http://127.0.0.1:${PORT}`
const OUT = path.resolve(ROOT, String(argv.out ?? 'screenshots/cy-optimize'))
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

async function reloadToTitle(page) {
  await page.evaluate(() => {
    try {
      window.__game?.getState()?.setSpeed?.(0)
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
  globalThis.__cyPage = page
  page.on('pageerror', (e) => report.pageErrors.push(String(e.message).slice(0, 300)))
  page.on('console', (m) => {
    if (m.type() === 'error' && !/favicon/i.test(m.text())) report.errors.push(m.text().slice(0, 300))
  })

  await page.goto(`${BASE}/?nolock`, { waitUntil: 'domcontentloaded', timeout: 180_000 })
  await page.waitForFunction(() => !!window.__game, null, { timeout: 180_000 })
  await page.locator('[data-testid="start-panel"]').waitFor({ state: 'visible', timeout: 150_000 })
  await page.evaluate(() => localStorage.clear())
  await reloadToTitle(page)

  // ── Y1：离线 2h 灾变时间锚点平移 + 恢复后不提前引爆 + 到点正常触发 ──
  await page.evaluate((k1) => {
    const st = window.__game.getState()
    const env = {
      schemaVersion: 3,
      version: 3,
      slot: 1,
      mode: 'campaign',
      savedAt: Date.now() - 2 * 3600 * 1000, // 离线 2 小时（触发满额 405 游戏天推进）
      payload: {
        ...st,
        facilities: st.facilities.map((f) => ({ ...f, damaged: false })),
        day: 20,
        chapter: 4,
        speed: 1,
        mode: 'campaign',
        eventsEnabled: true,
        eventWarnings: [{ id: 'solar', atDay: 22 }], // 离线前还剩 2 游戏天预警期
        activeEvents: [{ id: 'solar_storm', startDay: 17, endDay: 25 }], // 已存续 3 天、剩余 5 天
        nextEventDay: 34, // 距下一新事件抽取还有 14 游戏天安全期
        milestones: { ...st.milestones, stoppedRotation: false, badEnding: false },
        offlineReport: null,
      },
    }
    localStorage.setItem(k1, JSON.stringify(env))
  }, SLOT_KEY(1))
  await reloadToTitle(page)
  await page.locator('[data-testid="save-slots"] [data-slot="1"]').click()
  await sleep(250)
  await page.locator('button', { hasText: '继续存档' }).first().click({ timeout: 120_000 })
  await page.waitForFunction(() => window.__game.getState().started === true, null, { timeout: 90_000 })
  await sleep(600)

  const y1a = await page.evaluate(() => {
    const s = window.__game.getState()
    const ev = s.activeEvents.find((e) => e.id === 'solar_storm')
    const w = s.eventWarnings.find((x) => x.id === 'solar')
    return {
      day: s.day,
      chapter: s.chapter,
      speed: s.speed,
      hasReport: !!s.offlineReport,
      warnRemain: w ? w.atDay - s.day : null,
      actRemain: ev ? ev.endDay - s.day : null,
      actElapsed: ev ? s.day - ev.startDay : null,
      nextGap: s.nextEventDay - s.day,
      atDay: w?.atDay ?? null,
    }
  })
  check('Y1a 离线 2h 正常推进天数（day>300）并弹出离线报告、speed=0 锁暂停', y1a.day > 300 && y1a.hasReport && y1a.speed === 0, { day: y1a.day, hasReport: y1a.hasReport, speed: y1a.speed })
  check('Y1b 灾变时间锚点平移：预警剩余 2d、活动事件已存续 3d/剩余 5d、下一事件安全间隔 14d 全部精确保留',
    y1a.warnRemain !== null && Math.abs(y1a.warnRemain - 2) < 0.05 &&
    y1a.actRemain !== null && Math.abs(y1a.actRemain - 5) < 0.05 &&
    y1a.actElapsed !== null && Math.abs(y1a.actElapsed - 3) < 0.05 &&
    Math.abs(y1a.nextGap - 14) < 0.05,
    { warnRemain: y1a.warnRemain, actRemain: y1a.actRemain, actElapsed: y1a.actElapsed, nextGap: y1a.nextGap })
  await shot(page, 'cy-01-offline-report-anchor-preserved.png')

  await page.locator('button', { hasText: '确认接收' }).click({ timeout: 60_000 })
  await page.waitForFunction(() => !window.__game.getState().offlineReport && window.__game.getState().speed === 1, null, { timeout: 30_000 })
  const dBeforeLive = await page.evaluate(() => window.__game.getState().day)
  await page.waitForFunction((d0) => window.__game.getState().day > d0 + 0.25, dBeforeLive, { timeout: 30_000 })
  const y1c = await page.evaluate(() => {
    const s = window.__game.getState()
    return {
      day: s.day,
      solarWarnStillPending: s.eventWarnings.some((x) => x.id === 'solar'),
      solarStormStillActive: s.activeEvents.some((e) => e.id === 'solar_storm'),
      speed: s.speed,
    }
  })
  check('Y1c 关闭离线报告真实运行后：预警未瞬间原地引爆、活动事件未提前平息', y1c.solarWarnStillPending && y1c.solarStormStillActive && y1c.day > dBeforeLive, { ...y1c, deltaDay: y1c.day - dBeforeLive })
  await shot(page, 'cy-02-after-dismiss-no-premature-detonation.png')

  await page.evaluate(() => {
    const s = window.__game.getState()
    const w = s.eventWarnings.find((x) => x.id === 'solar')
    if (w) {
      window.__game.setState({ day: w.atDay - 0.05, speed: 1, eventsEnabled: true })
      s.setSpeed?.(1)
    }
  })
  const y1dTriggered = await page.waitForFunction(
    () => !window.__game.getState().eventWarnings.some((x) => x.id === 'solar'),
    null,
    { timeout: 45_000 },
  ).then(() => true).catch(() => false)
  check('Y1d 平移后的预警在倒计时真正到期后正常触发（保留预警而非永久吞掉）', y1dTriggered === true, { triggered: y1dTriggered })

  // ── Y2：retryPreStop 失败不毁原主档 + 真实自救按钮恢复 + 二次继续不暗推 ──
  await reloadToTitle(page)
  await page.evaluate(([k2, pk2]) => {
    const st = window.__game.getState()
    const mkPayload = (day, chapter, facilities) => ({
      ...st,
      facilities,
      day,
      chapter,
      speed: 1,
      mode: 'campaign',
      activeEvents: [],
      eventWarnings: [],
      offlineReport: null,
      milestones: { ...st.milestones, stoppedRotation: false, badEnding: false },
    })
    // 健康原主档 day=50（含真实合法设施）
    const mainEnv = {
      schemaVersion: 3, version: 3, slot: 2, mode: 'campaign', savedAt: Date.now() - 5000,
      payload: mkPayload(50, 5, st.facilities),
    }
    // prestop 能过 decodeSave（facilities 为数组）但只有野 defId，restoreGameState 过滤后为空 → 恢复必失败
    const ghostFac = [{ uid: 'ghost-e2e-1', defId: 'ghost_cy_e2e_nonexistent', planet: 'luna', gx: 0, gy: 0, level: 1, phase: 1, active: true }]
    const penEnv = { ...mainEnv, savedAt: Date.now() - 600_000, payload: mkPayload(44, 5, ghostFac) }
    localStorage.setItem(k2, JSON.stringify(mainEnv))
    localStorage.setItem(pk2, JSON.stringify(penEnv))
  }, [SLOT_KEY(2), PRESTOP_KEY(2)])

  const y2a = await page.evaluate(async (k2) => {
    const ok = await window.__game.getState().retryPreStop(2)
    const raw = localStorage.getItem(k2)
    const parsed = raw ? JSON.parse(raw) : null
    return { ok, started: window.__game.getState().started, diskDay: parsed?.payload?.day ?? null, rawLen: raw?.length ?? 0 }
  }, SLOT_KEY(2))
  check('Y2a prestop 有效设施为空恢复失败时 retryPreStop 返回 false，磁盘原 day=50 主档字节零覆写',
    y2a.ok === false && y2a.diskDay === 50 && y2a.started === false, y2a)

  await page.evaluate(([k2, pk2]) => {
    const mainEnv = JSON.parse(localStorage.getItem(k2))
    // 健康 prestop：day=41、2 小时前锚定
    const pen = {
      ...mainEnv,
      savedAt: Date.now() - 2 * 3600 * 1000,
      payload: {
        ...mainEnv.payload,
        day: 41,
        chapter: 5,
        milestones: { ...mainEnv.payload.milestones, stoppedRotation: false, badEnding: false },
      },
    }
    localStorage.setItem(pk2, JSON.stringify(pen))
    // 主档：2 小时前离线保存的坏结局 day=59
    mainEnv.savedAt = Date.now() - 2 * 3600 * 1000
    mainEnv.payload.day = 59
    mainEnv.payload.chapter = 6
    mainEnv.payload.milestones = { ...mainEnv.payload.milestones, stoppedRotation: true, badEnding: true }
    localStorage.setItem(k2, JSON.stringify(mainEnv))
  }, [SLOT_KEY(2), PRESTOP_KEY(2)])
  await reloadToTitle(page)
  await page.locator('[data-testid="save-slots"] [data-slot="2"]').click()
  await page.locator('[data-testid="title-retry-prestop"]').waitFor({ state: 'visible', timeout: 30_000 })
  await waitTitleReady(page)
  await shot(page, 'cy-03-title-bad-ending-rescue-bar.png')

  await page.locator('[data-testid="title-retry-prestop"]').click({ timeout: 60_000 })
  await page.waitForFunction(() => window.__game.getState().started === true, null, { timeout: 60_000 })
  const y2b = await page.evaluate(() => {
    const s = window.__game.getState()
    return { started: s.started, day: s.day, chapter: s.chapter, activeSlot: s.activeSlot, badEnding: !!s.milestones?.badEnding }
  })
  check('Y2b 标题屏真实点击「回到停转前」按钮精确恢复 day=41 CH.5 非坏结局',
    y2b.started && y2b.day >= 41 && y2b.day < 42.5 && y2b.chapter === 5 && y2b.activeSlot === 2 && !y2b.badEnding, y2b)

  const y2c = await page.evaluate(async () => {
    // 不手动 save、不等自动存档，立即回标题再点继续
    window.__game.getState().backToTitle()
    const ok = await window.__game.getState().continueGame(2)
    const s = window.__game.getState()
    return { ok, started: s.started, day: s.day, offlineReport: s.offlineReport ?? null }
  })
  check('Y2c retryPreStop 后未等自动存档立即回标题再「继续存档」，day 仍在 41±2（无旧 savedAt 二次离线暗推）',
    y2c.ok === true && y2c.started === true && y2c.day > 40 && y2c.day < 43 && y2c.offlineReport === null, y2c)

  // ── Y3：损坏 prestop 在 CH.5 正常 save 自动覆盖自愈，且新检查点真实可恢复 ──
  await reloadToTitle(page)
  const y3 = await page.evaluate(async (pk3) => {
    const s = window.__game.getState()
    window.__game.setState({
      started: true,
      activeSlot: 3,
      chapter: 5,
      day: 50,
      mode: 'campaign',
      speed: 1,
      offlineReport: null,
      milestones: { ...s.milestones, stoppedRotation: false, badEnding: false },
    })
    localStorage.setItem(pk3, '{"truncated-corrupt-prestop-cy')
    const beforeBroken = localStorage.getItem(pk3)
    const saveOk = await window.__game.getState().save(3)
    const afterRaw = localStorage.getItem(pk3)
    let afterDay = null
    try { afterDay = JSON.parse(afterRaw)?.payload?.day ?? null } catch { afterDay = null }
    // 推进内存后从自愈出的 prestop 恢复
    window.__game.setState({ day: 58 })
    const retryOk = await window.__game.getState().retryPreStop(3)
    const restoredDay = window.__game.getState().day
    return { beforeBroken, saveOk, overwritten: afterRaw !== beforeBroken, afterDay, retryOk, restoredDay }
  }, PRESTOP_KEY(3))
  check('Y3a 损坏 prestop 不再冒充「已锚定」，CH.5 save 自动覆盖自愈写入健康检查点',
    y3.overwritten && y3.saveOk === true && y3.afterDay !== null && Math.abs(y3.afterDay - 50) < 1, { saveOk: y3.saveOk, afterDay: y3.afterDay, overwritten: y3.overwritten })
  check('Y3b 自愈生成的检查点真实可用：retryPreStop(3) 恢复到 day≈50 而非失败',
    y3.retryOk === true && y3.restoredDay >= 50 && y3.restoredDay < 53, { retryOk: y3.retryOk, restoredDay: y3.restoredDay })

  // ── Y4：覆盖开新局 .prev 备份原档 + 标题屏一键撤销找回原档 ──
  await reloadToTitle(page)
  await page.evaluate(async (k1) => {
    localStorage.removeItem(k1 + '.prev')
    const s = window.__game.getState()
    window.__game.setState({
      started: true, activeSlot: 1, chapter: 5, day: 80, speed: 1, mode: 'campaign', offlineReport: null,
      milestones: { ...s.milestones, stoppedRotation: false, badEnding: false },
    })
    await window.__game.getState().save(1)
    window.__game.getState().backToTitle()
  }, SLOT_KEY(1))
  await reloadToTitle(page)
  await page.locator('[data-testid="save-slots"] [data-slot="1"]').click()
  await waitTitleReady(page)
  await page.locator('button:not([disabled])', { hasText: '开始远征' }).first().click({ timeout: 60_000 })
  await page.locator('[data-testid="start-overwrite-confirm"]').waitFor({ state: 'visible', timeout: 30_000 })
  await page.locator('[data-testid="start-overwrite-ok"]').click({ timeout: 60_000 })
  await page.waitForFunction(() => window.__game.getState().started === true, null, { timeout: 90_000 })
  await sleep(1200)

  const y4a = await page.evaluate((pk) => {
    const s = window.__game.getState()
    const prevRaw = localStorage.getItem(pk)
    let prevDay = null
    try { prevDay = JSON.parse(prevRaw)?.payload?.day ?? null } catch { prevDay = null }
    return { day: s.day, chapter: s.chapter, activeSlot: s.activeSlot, prevExists: !!prevRaw, prevDay }
  }, PREV_KEY(1))
  check('Y4a 覆盖确认开新局后进入 CH.1 且 .prev 精确备份原档 day≈80（非新局 day=1）',
    y4a.chapter === 1 && y4a.activeSlot === 1 && y4a.day < 5 && y4a.prevExists && y4a.prevDay !== null && Math.abs(y4a.prevDay - 80) < 0.5, y4a)

  await reloadToTitle(page)
  await page.locator('[data-testid="save-slots"] [data-slot="1"]').click()
  await page.locator('[data-testid="title-prev-backup-bar"]').waitFor({ state: 'visible', timeout: 30_000 })
  await waitTitleReady(page)
  await shot(page, 'cy-04-title-prev-backup-restorable.png')
  await page.locator('[data-testid="title-restore-prev"]').click({ timeout: 60_000 })
  await page.waitForFunction(() => window.__game.getState().started === true, null, { timeout: 60_000 })
  const y4b = await page.evaluate(() => {
    const s = window.__game.getState()
    return { started: s.started, day: s.day, chapter: s.chapter, offlineReport: s.offlineReport ?? null }
  })
  // 注：loadSlot 载入成功后恢复 speed=1 在线推进（1 游戏天 = 2 现实秒），CDP 等待期间允许数秒真实流逝（+数天），
  // 因此窗口取 [79, 90)：既允许在线自然推进，又严格排除回退新局（day≈1/chapter=1）与旧 savedAt 离线暗推（day≈485）。
  check('Y4b 标题屏点「恢复覆盖前备份」一键撤销写回并载入原档 day≈80 区间（未离线暗推）',
    y4b.started === true && y4b.chapter === 5 && y4b.day >= 79 && y4b.day < 90 && y4b.offlineReport === null, y4b)

  // ── Y5：信封 savedAt=1e999 / payload.day=1e999 元数据收敛，标题屏无 Infinity/假「刚刚」 ──
  await page.evaluate((k2) => {
    const s = window.__game.getState()
    s.setSpeed?.(0)
    s.backToTitle()
    const rawGood = localStorage.getItem('earthgame-save-v2-slot1')
    const env = JSON.parse(rawGood)
    env.slot = 2
    env.payload = { ...env.payload, day: '__DAY_INF__' }
    // 让 savedAt 字面量为 1e999（JSON.parse 得 Infinity），day 也为 1e999
    let raw = JSON.stringify(env).replace('"__DAY_INF__"', '1e999')
    raw = raw.replace(/"savedAt":\d+/, '"savedAt":1e999')
    localStorage.setItem(k2, raw)
  }, SLOT_KEY(2))
  await reloadToTitle(page)
  await page.locator('[data-testid="save-slots"] [data-slot="2"]').click()
  await sleep(400)
  const y5a = await page.evaluate(() => {
    const btn = document.querySelector('[data-testid="save-slots"] [data-slot="2"]')
    const metaEl = document.querySelector('[data-testid="save-slot-meta"]')
    return {
      title: btn?.getAttribute('title') || '',
      btnText: btn?.textContent || '',
      metaText: metaEl?.textContent || '',
    }
  })
  check('Y5a 槽位 tooltip 无 Infinity / NaN / 假「刚刚」，day 收敛显示 T+1d',
    !/Infinity|NaN|刚刚/.test(y5a.title) && y5a.title.includes('T+1d'), y5a)
  check('Y5b 槽位卡片与元信息文本干净无 Infinity / NaN',
    !/Infinity|NaN/.test(y5a.btnText) && !/Infinity|NaN/.test(y5a.metaText), y5a)
  await waitTitleReady(page)
  await shot(page, 'cy-05-title-meta-no-infinity.png')

  await waitTitleReady(page)
  await page.locator('button', { hasText: '继续存档' }).first().click({ timeout: 60_000 })
  await page.waitForFunction(() => window.__game.getState().started === true, null, { timeout: 90_000 })
  const y5c = await page.evaluate(() => {
    const s = window.__game.getState()
    return { started: s.started, day: s.day, chapter: s.chapter, speed: s.speed }
  })
  check('Y5c 脏时间戳档继续存档正常开局：day 为有限值且在 1 附近（未变成 Infinity 或触发异常离线）',
    y5c.started === true && Number.isFinite(y5c.day) && y5c.day >= 1 && y5c.day < 10, y5c)

  // ── Y6：零报错 ──
  check('Y6a 全流程页面异常（pageerror）为 0', report.pageErrors.length === 0, report.pageErrors)
  check('Y6b 全流程控制台 error 为 0（favicon 除外）', report.errors.length === 0, report.errors)
} catch (err) {
  report.fatal = String(err?.stack || err).slice(0, 1500)
  console.error('FATAL', report.fatal)
  if (globalThis.__cyPage) {
    try {
      await globalThis.__cyPage.screenshot({ path: path.join(OUT, 'cy-fatal.png'), timeout: 15_000 }).catch(() => {})
      const snap = await globalThis.__cyPage.evaluate(() => {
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
  writeFileSync(path.join(OUT, 'cy-report.json'), JSON.stringify(report, null, 2), 'utf8')
  const passed = report.checks.filter((c) => c.ok).length
  console.log(`\nCY 门禁汇总：${passed}/${report.checks.length} 通过，总结果 ok=${report.ok}`)
}
process.exitCode = report.ok ? 0 : 1
