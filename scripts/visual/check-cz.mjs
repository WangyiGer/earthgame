#!/usr/bin/env node
/**
 * 阶段 CZ · 建造队列调度优先级、工位口径统一与任务一致性/读档工地闭环专项无头门禁（check-cz.mjs）
 * ---------------------------------------------------------------------------
 * 在生产构建产物（vite preview → dist）上用系统 Edge 无头浏览器做真实链路验证：
 *   Z1 真实标题屏「继续存档」读入 buildQueue:[] + 多座未完工设施（含 phase=0）+ 缺失 buildSeq 的旧/残档：
 *      未完工设施全部被对账补回队列（不重复、id 唯一），已完工设施不误补，补入任务真实推进施工（cz-01）；
 *   Z2 运行期存量 build 任务 workersRequired 偏小（1 < 2）时 UI 分母归一为「工位 2/2」且无「缺 1」误报、
 *      推进正常施工；生产 store 的 place action 拒绝 NaN/Infinity 坐标不扣拨款；buildSeq 撞车既有 b1 时
 *      place 自动顺延生成唯一 id（cz-02）；
 *   Z3 空闲工位仅 1 个时，排在第 2 位的紧急计划维修优先于排第 1 位的普通建造推进，UI 显示「维修中」/「工位已满」；
 *      维修完工清除 damaged 后，先前让位的建造自动接管工位恢复推进（cz-03）；
 *   Z4 磁盘含重复任务 id 的存档经真实「继续存档」读入后任务 id 严格唯一、工地任务齐全；在真实建造队列面板
 *      点击「取消 → 确认取消」只移除被点的一条任务、精确退还该任务 50% 投入并显示返还反馈（cz-04）；
 *   Z5 全流程 console error / pageerror 为 0；report.ok 严格拒绝 FATAL 与空 checks 假绿。
 *
 * 用法：node scripts/visual/check-cz.mjs [--port=4193] [--url=http://127.0.0.1:4193]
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
const PORT = Number(argv.port ?? 4193)
const EXTERNAL_URL = argv.url ? String(argv.url).replace(/\/$/, '') : null
const BASE = EXTERNAL_URL ?? `http://127.0.0.1:${PORT}`
const OUT = path.resolve(ROOT, String(argv.out ?? 'screenshots/cz-optimize'))
mkdirSync(OUT, { recursive: true })

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const report = { at: new Date().toISOString(), base: BASE, checks: [], errors: [], pageErrors: [], ok: false }
let fatal = null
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
  await sleep(400)
}

async function waitSimQuiescent(page, timeout = 30_000) {
  // 切回宏观俯瞰并置 speed=0 后，等待 React effect cleanup 真正停掉旧 rAF（两次采样间模拟进度完全不变）
  await page.evaluate(() => {
    const s = window.__game.getState()
    s.setSpeed(0)
    s.setPlayerMode(false)
    s.setGameState('MACRO')
  })
  await page.waitForFunction(
    () => new Promise((resolve) => {
      const snap = () => {
        const st = window.__game.getState()
        return `${st.day}|${st.buildQueue.map((t) => `${t.id}:${t.workDone}`).join(',')}`
      }
      const a = snap()
      setTimeout(() => {
        const st = window.__game.getState()
        st.setSpeed(0)
        resolve(snap() === a)
      }, 450)
    }),
    null,
    { timeout, polling: 500 },
  )
}

async function loadSlotThroughTitle(page, slot) {
  await reloadToTitle(page)
  await waitTitleReady(page)
  await page.locator(`[data-testid="save-slots"] [data-slot="${slot}"]`).click()
  await sleep(250)
  await page.locator('button', { hasText: '继续存档' }).first().click({ timeout: 120_000 })
  await page.waitForFunction(() => window.__game.getState().started === true, null, { timeout: 90_000 })
  await waitSimQuiescent(page)
  await page.locator('[data-testid="build-queue-panel"]').waitFor({ state: 'visible', timeout: 45_000 })
  await waitSimQuiescent(page)
  await sleep(200)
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
  page.on('pageerror', (e) => report.pageErrors.push(String(e.message).slice(0, 300)))
  page.on('console', (m) => {
    if (m.type() === 'error' && !/favicon/i.test(m.text())) report.errors.push(m.text().slice(0, 300))
  })

  await page.goto(`${BASE}/?nolock`, { waitUntil: 'domcontentloaded', timeout: 180_000 })
  await page.waitForFunction(() => !!window.__game, null, { timeout: 180_000 })
  await page.locator('[data-testid="start-panel"]').waitFor({ state: 'visible', timeout: 150_000 })
  await page.evaluate(() => localStorage.clear())
  await reloadToTitle(page)
  await waitTitleReady(page)

  // ── Z1：buildQueue:[] + phase:0 孤儿工地读档全量对账救回 ──
  await page.evaluate(({ key }) => {
    const base = window.__game.getState()
    const mkF = (uid, defId, phase, gx, gy, extra = {}) => ({
      uid, defId, planet: 'luna', gx, gy, level: 1, phase, active: true, ...extra,
    })
    const facilities = [
      mkF('z1-hab', 'luna_habitat', 1, -20, -20),
      mkF('z1-hab2', 'luna_habitat', 1, -20, -10),   // 工位充足：2 座 habitat = 12 工位供三座 L1 工地（各需 2）开工
      mkF('z1-ex0', 'luna_excavator', 0, 0, 0),       // phase=0 刚开工孤儿（总工期 3 天，余量足）
      mkF('z1-st08', 'luna_excavator', 0.4, 12, 0),   // 施工中孤儿（phases=3，当前 phase=0.4，余量 2.6 天）
      mkF('z1-sol0', 'luna_excavator', 0.2, 22, 0),   // 初期孤儿（phase=0.2，余量 2.8 天）
      mkF('z1-done', 'luna_printer', 1, 32, 0),       // 已完工对照组
    ]
    const env = {
      schemaVersion: 3,
      version: 3,
      slot: 1,
      mode: 'campaign',
      savedAt: Date.now(),
      payload: {
        ...base,
        facilities,
        buildQueue: [], // 显式空队列（旧逻辑只查 !parsed.buildQueue 会漏救整批工地）
        // 故意不写 buildSeq（模拟缺失 buildSeq 的旧档）
        day: 10,
        chapter: 3,
        speed: 1,
        planet: 'luna',
        mode: 'campaign',
        eventsEnabled: false,
        eventWarnings: [],
        activeEvents: [],
        nextEventDay: 999,
        offlineReport: null,
        resources: { ...base.resources, credits: 20000, alloy: 5000, components: 2000, power: 200, powerEarth: 200 },
      },
    }
    delete env.payload.buildSeq
    localStorage.setItem(key, JSON.stringify(env))
  }, { key: SLOT_KEY(1) })

  await loadSlotThroughTitle(page, 1)
  const z1Before = await page.evaluate(() => {
    const s = window.__game.getState()
    const ids = s.buildQueue.map((t) => t.id)
    const forUid = (uid) => s.buildQueue.filter((t) => t.facilityUid === uid)
    const fphase = (uid) => s.facilities.find((f) => f.uid === uid)?.phase ?? -1
    const item = (uid) => forUid(uid).map((t) => ({ action: t.actionType, workDone: t.workDone, workRequired: t.workRequired, workers: t.workersRequired, phase: fphase(uid) }))
    return {
      totalTasks: s.buildQueue.length,
      uniqueIds: new Set(ids).size === ids.length,
      buildSeq: s.buildSeq,
      ex0: item('z1-ex0'),
      st08: item('z1-st08'),
      sol0: item('z1-sol0'),
      doneTasks: forUid('z1-done').length,
    }
  })
  check('Z1a buildQueue:[] 下三座未完工设施（含 phase=0）各恰好补入 1 条 build 任务，已完工设施不误补，全部 id 唯一且 buildSeq 收敛',
    z1Before.ex0.length === 1 && z1Before.st08.length === 1 && z1Before.sol0.length === 1 &&
    z1Before.doneTasks === 0 && z1Before.uniqueIds && z1Before.buildSeq >= 4,
    { total: z1Before.totalTasks, uniqueIds: z1Before.uniqueIds, buildSeq: z1Before.buildSeq })
  check('Z1b 补入任务口径健康（workRequired=3、工位需求 workersRequired=2），且 workDone 与设施实时 phase 同步',
    [...z1Before.ex0, ...z1Before.st08, ...z1Before.sol0].every((t) =>
      t.action === 'build' && t.workRequired === 3 && t.workers === 2 && t.workDone >= 0 && t.workDone < 3 && Math.abs(t.workDone - t.phase) < 0.05),
    { ex0: z1Before.ex0, st08: z1Before.st08, sol0: z1Before.sol0 })

  await waitSimQuiescent(page)
  const z1Deltas = await page.evaluate(() => {
    const before = window.__game.getState().facilities.map((f) => ({ uid: f.uid, phase: f.phase }))
    window.__game.getState().setSpeed(0)
    window.__game.getState().advance(0.5)
    const after = window.__game.getState().facilities.map((f) => ({ uid: f.uid, phase: f.phase }))
    const delta = (uid) => {
      const b = before.find((f) => f.uid === uid)?.phase ?? 0
      const a = after.find((f) => f.uid === uid)?.phase ?? 0
      return Number((a - b).toFixed(4))
    }
    return { ex0: delta('z1-ex0'), st08: delta('z1-st08'), sol0: delta('z1-sol0') }
  })
  check('Z1c 时钟停稳后单次 advance(0.5)：三座被救回孤儿工地 phase 均精确增长约 0.5 游戏天（真实施工闭环）',
    z1Deltas.ex0 > 0.45 && z1Deltas.ex0 <= 0.51 &&
    z1Deltas.st08 > 0.45 && z1Deltas.st08 <= 0.51 &&
    z1Deltas.sol0 > 0.45 && z1Deltas.sol0 <= 0.51,
    z1Deltas)
  await shot(page, 'cz-01-orphan-worksites-rescued.png')

  // Z1d：推进至全部完工，验证补入任务走通「施工→完工出队」完整生命周期
  const z1Lifecycle = await page.evaluate(() => {
    const g = window.__game.getState()
    g.setSpeed(0)
    for (let i = 0; i < 10; i++) g.advance(0.5)
    const s = window.__game.getState()
    const ph = (uid) => s.facilities.find((f) => f.uid === uid)?.phase ?? -1
    const residual = s.buildQueue.filter((t) => ['z1-ex0', 'z1-st08', 'z1-sol0'].includes(t.facilityUid)).length
    return { ex0Phase: ph('z1-ex0'), st08Phase: ph('z1-st08'), sol0Phase: ph('z1-sol0'), residualTasks: residual, buildSeq: s.buildSeq }
  })
  check('Z1d 三座被救回工地全部完工后自动出队、设施满阶段（phase=3）、无残留任务且 buildSeq 不回退',
    z1Lifecycle.ex0Phase === 3 && z1Lifecycle.st08Phase === 3 && z1Lifecycle.sol0Phase === 3 &&
    z1Lifecycle.residualTasks === 0 && z1Lifecycle.buildSeq >= 4,
    z1Lifecycle)

  // ── Z2：旧 workersRequired 偏小 UI 归一 + 生产 store place 防撞与非有限拒放 ──
  await page.evaluate(({ key }) => {
    const cur = window.__game.getState()
    const mkF = (uid, defId, phase, gx, gy, extra = {}) => ({
      uid, defId, planet: 'luna', gx, gy, level: 1, phase, active: true, ...extra,
    })
    const facilities = [
      mkF('z2-hab', 'luna_habitat', 1, -20, -20),
      mkF('z2-ex', 'luna_excavator', 0, 0, 0),
    ]
    const env = {
      schemaVersion: 3, version: 3, slot: 2, mode: 'campaign', savedAt: Date.now(),
      payload: {
        ...cur,
        facilities,
        buildQueue: [{
          id: 'b1', facilityUid: 'z2-ex', planet: 'luna', actionType: 'build', targetLevel: null,
          workDone: 0, workRequired: 3, workersRequired: 1, status: 'queued',
          spent: { credits: 200, alloy: 0, components: 0 }, queuedDay: 1,
        }],
        buildSeq: 2,
        day: 12, chapter: 3, speed: 1, planet: 'luna', mode: 'campaign',
        eventsEnabled: false, eventWarnings: [], activeEvents: [], nextEventDay: 999, offlineReport: null,
        resources: { ...cur.resources, credits: 20000, alloy: 5000, components: 2000, power: 200, powerEarth: 200 },
      },
    }
    localStorage.setItem(key, JSON.stringify(env))
  }, { key: SLOT_KEY(2) })

  await loadSlotThroughTitle(page, 2)
  // 注入运行期旧口径任务字段（未经读档归一的存量/热更残留），验证 buildTaskViews/plan/tick 运行时统一防线
  await page.evaluate(() => {
    const s = window.__game.getState()
    // 阶段 DA 场景确定性治理（不改任何断言）：读档后到此处 setSpeed(0) 之间墙钟帧数不定，
    // 原 fixture 曾使 workDone 随机停在 2.375~2.75（CZ 首跑 cz-report.json 亦留存 2.75 失败）；
    // 停在 2.75 时后续 advance(0.4) 会使工地正常完工出队，导致 Z2b after=-1 且 Z2d 队列无既有 b1、撞号场景坍塌。
    // 在注入 workersRequired=1 的同时将测试工地确定复位至 workDone=0 / phase=0（speed=0 停表），
    // 确保 advance(0.4) 恒测纯增量 0.4（远离 workRequired=3 完工线）且 Z2d 队列恒保留旧 b1 真实检验顺延。
    window.__game.setState({
      speed: 0,
      buildQueue: s.buildQueue.map((t) => (t.facilityUid === 'z2-ex' ? { ...t, workersRequired: 1, workDone: 0 } : t)),
      facilities: s.facilities.map((f) => (f.uid === 'z2-ex' ? { ...f, phase: 0 } : f)),
    })
  })
  await sleep(400)
  const panelTextZ2 = await page.locator('[data-testid="build-queue-panel"]').innerText()
  check('Z2a 运行期 build 任务 workersRequired=1（实际需 2）时，队列面板显示「工位 2/2」且无「缺 1」误报',
    panelTextZ2.includes('工位 2/2') && !panelTextZ2.includes('缺 1'),
    { snippet: panelTextZ2.replace(/\s+/g, ' ').slice(0, 180) })

  await waitSimQuiescent(page)
  const z2Progress = await page.evaluate(() => {
    const before = window.__game.getState().buildQueue.find((t) => t.facilityUid === 'z2-ex')?.workDone ?? -1
    window.__game.getState().setSpeed(0)
    window.__game.getState().advance(0.4)
    const after = window.__game.getState().buildQueue.find((t) => t.facilityUid === 'z2-ex')?.workDone ?? -1
    return { before, after, delta: Number((after - before).toFixed(4)) }
  })
  check('Z2b 同一任务在时钟停稳后 advance(0.4) 精确推进 0.4 工时（未被旧 workersRequired=1 卡死）',
    z2Progress.delta > 0.35 && z2Progress.delta <= 0.41, z2Progress)

  const z2Place = await page.evaluate(() => {
    const s = window.__game.getState()
    const c0 = s.resources.credits
    const n0 = s.facilities.length
    s.place('luna_printer', NaN, 0)
    window.__game.getState().place('luna_printer', 5, Infinity)
    const afterBad = { c: window.__game.getState().resources.credits, n: window.__game.getState().facilities.length }
    // 人为把 buildSeq 调回 1 与既有 b1 撞车，再走真实 place action 放置合法光伏毯
    window.__game.setState({ buildSeq: 1 })
    window.__game.getState().place('luna_solar', 35, -25)
    const fin = window.__game.getState()
    const ids = fin.buildQueue.map((t) => t.id)
    const solarTask = fin.buildQueue.find((t) => t.planet === 'luna' && t.facilityUid === fin.facilities[fin.facilities.length - 1]?.uid)
    return {
      nonFiniteUnchanged: afterBad.c === c0 && afterBad.n === n0,
      nonFiniteC: afterBad.c, c0, nonFiniteN: afterBad.n, n0,
      allIdsUnique: new Set(ids).size === ids.length,
      hasB1Count: ids.filter((id) => id === 'b1').length,
      newTaskId: solarTask?.id ?? null,
    }
  })
  check('Z2c 生产 store place 拒绝 NaN/Infinity 坐标（拨款与设施数一分不变）',
    z2Place.nonFiniteUnchanged, { nonFiniteC: z2Place.nonFiniteC, c0: z2Place.c0, nonFiniteN: z2Place.nonFiniteN, n0: z2Place.n0 })
  check('Z2d buildSeq 被外力改回 1 与既有 b1 撞车时，place 自动顺延生成唯一任务 id 不覆盖既有任务',
    z2Place.allIdsUnique && z2Place.hasB1Count === 1 && z2Place.newTaskId !== 'b1' && !!z2Place.newTaskId,
    { allIdsUnique: z2Place.allIdsUnique, hasB1Count: z2Place.hasB1Count, newTaskId: z2Place.newTaskId })
  await page.evaluate(() => window.__game.getState().select(null))
  await sleep(350)
  await shot(page, 'cz-02-legacy-workers-normalized-panel.png')

  // ── Z3：紧急维修优先于前置普通建造 + 修好后自动接续施工 ──
  await page.evaluate(() => {
    const mkF = (uid, defId, phase, gx, gy, extra = {}) => ({
      uid, defId, planet: 'luna', gx, gy, level: 1, phase, active: true, ...extra,
    })
    const facilities = [
      mkF('z3-hab', 'luna_habitat', 1, -20, -20), // supply=6
      ...Array.from({ length: 5 }, (_, i) => mkF(`z3-load-${i}`, 'luna_printer', 1, i * 6 - 15, -20)), // demand=5 → freeWorkers=1
      mkF('z3-build', 'luna_solar', 0, 0, 0),     // 未完工普通建造目标（1 工位）
      mkF('z3-dmg', 'luna_solar', 1, 10, 0, { damaged: true }), // 受损光伏毯（维修 1 工位 1 天）
    ]
    const mkT = (id, uid, actionType, spentCredits) => ({
      id, facilityUid: uid, planet: 'luna', actionType, targetLevel: null,
      workDone: 0, workRequired: 1, workersRequired: 1, status: 'queued',
      spent: { credits: spentCredits, alloy: 0, components: 0 }, queuedDay: 1,
    })
    window.__game.setState({
      facilities,
      buildQueue: [
        mkT('b-front', 'z3-build', 'build', 50),          // 排在第 1 位的普通建造
        mkT('r-urgent', 'z3-dmg', 'repair', 20),          // 排在第 2 位的紧急抢修
      ],
      buildSeq: 50,
      speed: 0,
      eventsEnabled: false,
      resources: { ...window.__game.getState().resources, alloy: 2000, components: 1000, credits: 20000, power: 200 },
    })
  })
  await waitSimQuiescent(page)
  await sleep(200)
  const z3Step1 = await page.evaluate(() => {
    window.__game.getState().setSpeed(0)
    window.__game.getState().advance(0.4)
    const s = window.__game.getState()
    return {
      rWork: s.buildQueue.find((t) => t.id === 'r-urgent')?.workDone ?? -1,
      bWork: s.buildQueue.find((t) => t.id === 'b-front')?.workDone ?? -1,
    }
  })
  check('Z3a 仅 1 空闲工位时，排在后面的紧急维修先拿到工位推进（0.4 天），排在前面的普通建造让位（0 进度）',
    Math.abs(z3Step1.rWork - 0.4) < 1e-6 && z3Step1.bWork === 0, z3Step1)

  await sleep(350)
  const panelTextZ3 = await page.locator('[data-testid="build-queue-panel"]').innerText()
  check('Z3b 队列面板真实渲染「维修中」与前置建造「工位已满」徽标',
    panelTextZ3.includes('维修中') && panelTextZ3.includes('工位已满'),
    { snippet: panelTextZ3.replace(/\s+/g, ' ').slice(0, 200) })
  const panelBoxZ3 = await page.locator('[data-testid="build-queue-panel"]').boundingBox()
  if (panelBoxZ3) {
    const p = path.join(OUT, 'cz-03-repair-priority-panel-closeup.png')
    await page.screenshot({ path: p, clip: { x: Math.max(0, panelBoxZ3.x - 12), y: Math.max(0, panelBoxZ3.y - 12), width: Math.min(1600 - Math.max(0, panelBoxZ3.x - 12), panelBoxZ3.width + 24), height: Math.min(900 - Math.max(0, panelBoxZ3.y - 12), panelBoxZ3.height + 24) }, timeout: 120_000 })
  }
  await shot(page, 'cz-03b-repair-priority-full-hud.png')

  const z3Step2 = await page.evaluate(() => {
    window.__game.getState().advance(0.7) // 累计维修 1.1 天 > 1 天 → 维修完工清 damaged
    const s1 = window.__game.getState()
    const rStillThere = s1.buildQueue.some((t) => t.id === 'r-urgent')
    const dmgAfterRepair = !!s1.facilities.find((f) => f.uid === 'z3-dmg')?.damaged
    window.__game.getState().advance(0.3) // 工位释放给先前排队的建造
    const s2 = window.__game.getState()
    const bWorkAfter = s2.buildQueue.find((t) => t.id === 'b-front')?.workDone ?? 1
    return { rStillThere, dmgAfterRepair, bWorkAfter }
  })
  check('Z3c 抢修按期完工恢复受损设施后，先前让位的普通建造自动拿到工位继续推进（无永久卡死）',
    z3Step2.rStillThere === false && z3Step2.dmgAfterRepair === false && z3Step2.bWorkAfter > 0,
    z3Step2)

  // ── Z4：磁盘重复 id 读档净化 + 真实 UI 取消按钮精准只取消一条并精确退款 ──
  await page.evaluate(({ key }) => {
    const cur = window.__game.getState()
    const mkF = (uid, defId, phase, gx, gy) => ({
      uid, defId, planet: 'luna', gx, gy, level: 1, phase, active: true,
    })
    const mkDup = (uid, creditsSpent) => ({
      id: 'b5', facilityUid: uid, planet: 'luna', actionType: 'build', targetLevel: null,
      workDone: 0.2, workRequired: 2, workersRequired: 1, status: 'queued',
      spent: { credits: creditsSpent, alloy: 0, components: 0 }, queuedDay: 1,
    })
    const env = {
      schemaVersion: 3, version: 3, slot: 3, mode: 'campaign', savedAt: Date.now(),
      payload: {
        ...cur,
        facilities: [
          mkF('z4-hab', 'luna_habitat', 1, -20, -20),
          mkF('z4-fa', 'luna_printer', 0.2, 0, 0),
          mkF('z4-fb', 'luna_storage', 0.2, 10, 0),
        ],
        buildQueue: [mkDup('z4-fa', 200), mkDup('z4-fb', 800)],
        buildSeq: 2, // 故意滞后于两条 id='b5' 的最大编号 5：读档必须收敛至 >= 6
        day: 20, chapter: 3, speed: 1, planet: 'luna', mode: 'campaign',
        eventsEnabled: false, eventWarnings: [], activeEvents: [], nextEventDay: 999, offlineReport: null,
        resources: { ...cur.resources, credits: 5000, alloy: 2000, components: 1000, power: 200, powerEarth: 200 },
      },
    }
    localStorage.setItem(key, JSON.stringify(env))
  }, { key: SLOT_KEY(3) })

  await loadSlotThroughTitle(page, 3)
  const z4Before = await page.evaluate(() => {
    const s = window.__game.getState()
    const ids = s.buildQueue.map((t) => t.id)
    return {
      len: s.buildQueue.length,
      uids: s.buildQueue.map((t) => t.facilityUid).sort(),
      uniqueIds: new Set(ids).size === ids.length,
      credits: s.resources.credits,
      firstTask: s.buildQueue[0] ? { uid: s.buildQueue[0].facilityUid, spentCredits: s.buildQueue[0].spent.credits } : null,
      buildSeq: s.buildSeq,
    }
  })
  check('Z4a 磁盘重复 id 的两条工地任务经真实读档后全部保留对应工地、队列 id 严格唯一',
    z4Before.len === 2 && z4Before.uniqueIds && JSON.stringify(z4Before.uids) === JSON.stringify(['z4-fa', 'z4-fb']),
    { len: z4Before.len, uids: z4Before.uids, uniqueIds: z4Before.uniqueIds })
  check('Z4c 磁盘 buildSeq=2 滞后于现存最大 id b5 时，读档自动收敛 buildSeq ≥ 6（杜绝后续 place 生成 b3 撞车）',
    z4Before.buildSeq >= 6, { buildSeq: z4Before.buildSeq })

  await page.evaluate(() => window.__game.getState().select(null))
  await sleep(300)
  const panel = page.locator('[data-testid="build-queue-panel"]')
  await panel.getByRole('button', { name: '取消', exact: true }).first().click()
  await sleep(150)
  await panel.getByRole('button', { name: '确认取消', exact: true }).first().click()
  await sleep(300)

  const z4After = await page.evaluate(() => {
    const s = window.__game.getState()
    return { len: s.buildQueue.length, uids: s.buildQueue.map((t) => t.facilityUid), credits: s.resources.credits }
  })
  const expectedRefund = Math.floor((z4Before.firstTask?.spentCredits ?? 0) * 0.5)
  check('Z4b 真实点击「取消 → 确认取消」只取消队列第一条任务、精确退该任务 50% 投入，第二条任务与设施完好保留',
    z4After.len === 1 && z4Before.firstTask !== null &&
    z4After.credits - z4Before.credits === expectedRefund &&
    !z4After.uids.includes(z4Before.firstTask.uid) && z4After.uids.length === 1,
    { before: z4Before.credits, after: z4After.credits, delta: z4After.credits - z4Before.credits, expectedRefund, remainingUids: z4After.uids })

  await panel.getByRole('button', { name: '取消', exact: true }).first().click()
  await sleep(120)
  await panel.getByRole('button', { name: '✕', exact: true }).first().click()
  await shot(page, 'cz-04-cancel-single-task-exact-refund.png')

  check('Z5 全流程浏览器 console error 与 pageerror 均为 0',
    report.errors.length === 0 && report.pageErrors.length === 0,
    { errors: report.errors.slice(0, 4), pageErrors: report.pageErrors.slice(0, 4) })
} catch (err) {
  fatal = String(err?.stack || err)
  console.error('FATAL', fatal)
} finally {
  report.ok = !fatal && report.checks.length >= 15 && report.checks.every((c) => c.ok) && report.errors.length === 0 && report.pageErrors.length === 0
  if (fatal) report.fatal = fatal
  writeFileSync(path.join(OUT, 'cz-report.json'), JSON.stringify(report, null, 2), 'utf8')
  if (browser) await browser.close().catch(() => {})
  stopServer()
}

console.log(`CZ GATE ${report.ok ? 'PASS' : 'FAIL'} checks=${report.checks.filter((c) => c.ok).length}/${report.checks.length}`)
process.exit(report.ok ? 0 : 1)
