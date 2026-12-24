#!/usr/bin/env node
/**
 * 阶段 DA · 耗料发电原子结算、受损一致性与维修/拆除资金链路加固专项无头门禁（check-da.mjs）
 * ---------------------------------------------------------------------------
 * 在生产构建产物（vite preview → dist）上用系统 Edge 无头浏览器做真实链路验证：
 *   A 耗料聚变电站原子结算：库存仅够 1 座冷却时 2 座聚变不超发（只发 1 座、只扣 1 座水）；
 *     零工位满发足额扣水；辐射期库存落在「满额与折扣之间」时不发电也绝不倒扣水（面板「停摆」实拍）；
 *   B 断供损毁 COW 与订阅完整性：击穿受损不污染 prev 快照对象、替换新 facilities 数组引用触发
 *     zustand useShallow 订阅实时重绘「设备损坏 · DAMAGED」面板，未翻转对象保持原引用（memo 友好）；
 *   C 受损质量加速器不再计入弹射 drivers（1 好 1 坏 ≡ 仅 1 好出货，单受损零出货）；
 *   D 受损货运中继不扩物流半径也不拉近物流距离（面板「88% · 距电源 12 格」），经真实 store repair
 *     紧急维修后恢复「100% · 距电源 2 格」；
 *   E 受损近电源/受损变电站/未完工变电站均不撑输电距离与半径（面板「88% · 距电源 10 格」），
 *     真实修复近电源后恢复满效、衰减徽标消失；
 *   F 已修好设施上的残留 repair 任务与视图层「已暂停」三端对齐：不占唯一工位、不偷跑、不弹假完工日志，
 *     真实建造任务拿到工位推进；玩家真实点击队列「取消 → 确认取消」精准退 50% 预付款；
 *   G 紧急维修自动退订同设施残留计划维修并精确返还 50% 预付款（不动 upgrade/他设施 repair），
 *     无待退订任务时紧急维修扣费与日志文案逐字保持历史契约；
 *   H 拆除设施退还全部并存任务 50% 预付款：真实点击「拆除 → 确认拆除」精确到账（未完工无 scrap），
 *     且「一键拆除」与「先逐条 UI 取消再拆除」三条资源路径 100% 恒等；
 *   Z 全流程 console error 与 pageerror 均为 0，report.ok 拒绝 FATAL/少断言假绿。
 *
 * 用法：node scripts/visual/check-da.mjs [--port=4197] [--url=http://127.0.0.1:4197]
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
const OUT = path.resolve(ROOT, String(argv.out ?? 'screenshots/da-optimize'))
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

/** 截取设施面板（右下角全息卡片根容器）精确对称特写，外扩 12px 边距不裁断边缘 */
async function shotFacilityPanel(page, name) {
  const p = path.join(OUT, name)
  const box = await page.evaluate(() => {
    const anchor = [...document.querySelectorAll('div')].find((d) => d.textContent?.trim() === 'UEG 设施档案')
    let el = anchor?.parentElement ?? null
    while (el && !(el.classList.contains('absolute') && el.classList.contains('right-4'))) el = el.parentElement
    if (!el) return null
    const r = el.getBoundingClientRect()
    return { x: r.x, y: r.y, width: r.width, height: r.height }
  })
  if (box) {
    const x = Math.max(0, box.x - 12)
    const y = Math.max(0, box.y - 12)
    await page.screenshot({
      path: p,
      clip: {
        x, y,
        width: Math.min(1600 - x, box.width + 24),
        height: Math.min(900 - y, box.height + 24),
      },
      timeout: 120_000,
    })
    return p
  }
  await shot(page, name)
  return p
}

async function shotQueuePanel(page, name) {
  const p = path.join(OUT, name)
  const box = await page.locator('[data-testid="build-queue-panel"]').boundingBox()
  if (box) {
    const x = Math.max(0, box.x - 14)
    const y = Math.max(0, box.y - 14)
    await page.screenshot({
      path: p,
      clip: { x, y, width: Math.min(1600 - x, box.width + 28), height: Math.min(900 - y, box.height + 28) },
      timeout: 120_000,
    })
    return p
  }
  await shot(page, name)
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
  await page.evaluate(() => {
    window.__game.setState({
      speed: 0, gameState: 'MACRO', playerMode: false, view: 'game',
      cinematic: null, cinematicQueue: [], elevatorRide: null, travel: null, moonFlight: null,
    })
  })
  await page.waitForFunction(
    () => new Promise((resolve) => {
      const snap = () => {
        const st = window.__game.getState()
        return `${st.day}|${st.view}|${st.gameState}|${st.playerMode}|${st.buildQueue.map((t) => `${t.id}:${t.workDone}`).join(',')}`
      }
      const a = snap()
      setTimeout(() => {
        window.__game.setState({ speed: 0, gameState: 'MACRO', playerMode: false, view: 'game' })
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
  await sleep(200)
}

/** 向运行中的 store 注入精确场景并停稳时钟、清除过场遮挡 */
async function applyScene(page, scene) {
  await page.evaluate((sc) => {
    const cur = window.__game.getState()
    const mkF = (f) => ({
      level: 1, active: true, planet: 'luna', ...f,
    })
    const facilities = (sc.facilities ?? []).map(mkF)
    const next = {
      mode: 'sandbox',
      chapter: 1,
      view: 'game',
      gameState: 'MACRO',
      playerMode: false,
      elevatorRide: null,
      travel: null,
      moonFlight: null,
      speed: 0,
      planet: 'luna',
      eventsEnabled: false,
      eventWarnings: [],
      activeEvents: [],
      nextEventDay: 99999,
      cinematic: null,
      cinematicQueue: [],
      offlineReport: null,
      selectedUid: null,
      shipments: [],
      shipBuffer: 0,
      buildQueue: [],
      buildSeq: 100,
      log: [],
      ...sc,
      facilities,
      resources: { ...cur.resources, ...(sc.resources ?? {}) },
      capacities: { ...cur.capacities, ...(sc.capacities ?? {}) },
      stats: { ...cur.stats, ...(sc.stats ?? {}) },
      phases: { ...cur.phases, ...(sc.phases ?? {}) },
      stress: { ...cur.stress, ...(sc.stress ?? {}) },
    }
    window.__game.setState(next)
  }, scene)
  await waitSimQuiescent(page)
  await page.evaluate(() => window.__game.setState({ speed: 0, gameState: 'MACRO', playerMode: false, view: 'game', cinematic: null, cinematicQueue: [] }))
  await sleep(150)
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

  // 基础合法存档经真实「继续存档」进入宏观 HUD
  await page.evaluate(({ key }) => {
    const base = window.__game.getState()
    const env = {
      schemaVersion: 3, version: 3, slot: 1, mode: 'campaign', savedAt: Date.now(),
      payload: {
        ...base,
        facilities: [
          { uid: 'boot-hab', defId: 'luna_habitat', planet: 'luna', gx: -20, gy: -20, level: 1, phase: 1, active: true },
          { uid: 'boot-solar', defId: 'luna_solar', planet: 'luna', gx: -10, gy: -20, level: 1, phase: 0.2, active: false },
        ],
        buildQueue: [{
          id: 'b1', facilityUid: 'boot-solar', planet: 'luna', actionType: 'build', targetLevel: null,
          workDone: 0.2, workRequired: 1, workersRequired: 1, status: 'queued',
          spent: { credits: 50, alloy: 0, components: 0 }, queuedDay: 1,
        }],
        buildSeq: 2, day: 5, chapter: 3, speed: 1, planet: 'luna', mode: 'campaign',
        eventsEnabled: false, eventWarnings: [], activeEvents: [], nextEventDay: 9999, offlineReport: null,
        resources: { ...base.resources, credits: 20000, alloy: 5000, components: 2000, power: 200, water: 200 },
      },
    }
    localStorage.setItem(key, JSON.stringify(env))
  }, { key: SLOT_KEY(1) })
  await loadSlotThroughTitle(page, 1)

  // ── A：耗料聚变发电与冷却水原子结算 ──
  await applyScene(page, {
    day: 10,
    facilities: [
      { uid: 'da-a-f1', defId: 'luna_fusion', gx: 0, gy: 0, phase: 3 },
      { uid: 'da-a-f2', defId: 'luna_fusion', gx: 5, gy: 0, phase: 3 },
      { uid: 'da-a-hab', defId: 'luna_habitat', gx: -8, gy: 0, phase: 1 },
      { uid: 'da-a-b1', defId: 'luna_battery', gx: 10, gy: 0, phase: 1 },
      { uid: 'da-a-b2', defId: 'luna_battery', gx: 13, gy: 0, phase: 1 },
      { uid: 'da-a-b3', defId: 'luna_battery', gx: 16, gy: 0, phase: 1 },
    ],
    resources: { water: 0.2, power: 0, he3: 0 },
    capacities: { power: 500 },
  })
  const a1 = await page.evaluate(() => {
    const s = window.__game.getState()
    s.setSpeed(0)
    s.advance(0.25)
    const n = window.__game.getState()
    return {
      water: n.resources.water,
      power: n.resources.power,
      fusionActive: n.facilities.filter((f) => f.defId === 'luna_fusion' && f.active).length,
    }
  })
  check('DA-A1 库存水仅够 1 座聚变冷却（0.2 < 2×0.15）时，2 座聚变只发 1 座电（净充 34.5）、只扣 1 座水（余 0.05）、active 台数=1',
    Math.abs(a1.water - 0.05) < 1e-6 && Math.abs(a1.power - 34.5) < 1e-5 && a1.fusionActive === 1, a1)

  await applyScene(page, {
    day: 10,
    facilities: [
      { uid: 'da-a-fz', defId: 'luna_fusion', gx: 0, gy: 0, phase: 3 },
      { uid: 'da-a-zb1', defId: 'luna_battery', gx: 10, gy: 0, phase: 1 },
      { uid: 'da-a-zb2', defId: 'luna_battery', gx: 13, gy: 0, phase: 1 },
    ],
    resources: { water: 10, power: 0, he3: 0 },
    capacities: { power: 500 },
  })
  const a2 = await page.evaluate(() => {
    const s = window.__game.getState()
    s.setSpeed(0)
    s.advance(0.5)
    const n = window.__game.getState()
    return { water: n.resources.water, power: n.resources.power, active: n.facilities.find((f) => f.uid === 'da-a-fz')?.active }
  })
  check('DA-A2 零工位（无 habitat）下聚变按契约满发 70 度电且冷却水足额扣 0.3（不打折成 0 白嫖发电）',
    Math.abs(a2.water - 9.7) < 1e-6 && Math.abs(a2.power - 70) < 1e-5 && a2.active === true, a2)

  await applyScene(page, {
    day: 18,
    facilities: [
      { uid: 'da-a-fp', defId: 'luna_fusion', gx: 0, gy: 0, phase: 3 },
      { uid: 'da-a-phab', defId: 'luna_habitat', gx: -8, gy: 0, phase: 1 },
      { uid: 'da-a-pb1', defId: 'luna_battery', gx: 10, gy: 0, phase: 1 },
      { uid: 'da-a-pb2', defId: 'luna_battery', gx: 13, gy: 0, phase: 1 },
    ],
    resources: { water: 0.14, power: 50, he3: 0 },
    capacities: { power: 500 },
    selectedUid: 'da-a-fp',
  })
  await page.evaluate(() => window.__game.getState().select('da-a-fp'))
  const a3BeforeLog = await page.evaluate(() => {
    const s = window.__game.getState()
    s.setSpeed(0)
    s.advance(0.25)
    const n = window.__game.getState()
    return { water: n.resources.water, active: n.facilities.find((f) => f.uid === 'da-a-fp')?.active }
  })
  await sleep(450)
  const a3PanelText = await page.locator('text=UEG 设施档案').first().locator('xpath=ancestor::div[contains(@class,"panel") or contains(@class,"holo")][1]').innerText().catch(() => '')
  const bodyTextA3 = await page.locator('body').innerText()
  check('DA-A3 辐射期库存 0.14t 够 0.85 折用量但不够满额 0.15t：聚变停机（active=false、面板「停摆」）且绝不倒扣水（仍为 0.14）',
    Math.abs(a3BeforeLog.water - 0.14) < 1e-9 && a3BeforeLog.active === false && (bodyTextA3.includes('停摆') || a3PanelText.includes('停摆')),
    { ...a3BeforeLog, hasStandbyText: bodyTextA3.includes('停摆') })
  await shot(page, 'da-01a-fusion-water-starved-panel-full-hud.png')
  await shotFacilityPanel(page, 'da-01b-fusion-standby-water-intact-closeup.png')

  // ── B：断供损毁 COW 与 zustand useShallow 实时订阅刷新 ──
  const bSetup = await page.evaluate(() => {
    const cur = window.__game.getState()
    window.__game.setState({
      mode: 'campaign', chapter: 3, day: 40, speed: 0, eventsEnabled: false, view: 'game', gameState: 'MACRO', playerMode: false,
      eventWarnings: [], activeEvents: [], nextEventDay: 99999,
      phases: { luna: 0.6, earth: 0.3 }, // 月夜无光伏
      stress: { luna: 5.95, earth: 0 },  // advance(0.1) → 6.05 越过 6 天断供击穿阈值
      resources: { ...cur.resources, power: 0, water: 50 },
      capacities: { ...cur.capacities, power: 100 },
      buildQueue: [],
      facilities: [
        { uid: 'da-b-hab', defId: 'luna_habitat', planet: 'luna', gx: -8, gy: 0, level: 1, phase: 1, active: true },
        { uid: 'da-b-prn', defId: 'luna_printer', planet: 'luna', gx: 0, gy: 0, level: 1, phase: 1, active: false },
        { uid: 'da-b-bat', defId: 'luna_battery', planet: 'luna', gx: 6, gy: 0, level: 1, phase: 1, active: false },
      ],
      selectedUid: null,
      log: [],
      cinematic: null, cinematicQueue: [],
    })
    return true
  })
  void bSetup
  await waitSimQuiescent(page)
  const bRes = await page.evaluate(() => {
    const prevState = window.__game.getState()
    const prevArr = prevState.facilities
    const prevPrinter = prevArr.find((f) => f.uid === 'da-b-prn')
    const prevBattery = prevArr.find((f) => f.uid === 'da-b-bat')
    prevState.setSpeed(0)
    prevState.advance(0.1)
    const next = window.__game.getState()
    const nextPrinter = next.facilities.find((f) => f.uid === 'da-b-prn')
    next.select('da-b-prn')
    return {
      nextDamaged: nextPrinter?.damaged === true,
      prevUntouched: !prevPrinter.damaged && prevArr.every((f) => !f.damaged),
      arrayReplaced: next.facilities !== prevArr,
      untouchedBatterySameRef: next.facilities.find((f) => f.uid === 'da-b-bat') === prevBattery,
      storeFacilitiesIsResultRef: next.facilities === nextPrinter ? false : true,
    }
  })
  await sleep(500)
  const bPanelBox = await page.locator('text=UEG 设施档案').first().boundingBox()
  const bPanelScope = bPanelBox
    ? page.locator('div').filter({ hasText: 'UEG 设施档案' }).last()
    : page.locator('body')
  const bodyTextB = await page.locator('body').innerText()
  check('DA-B1 断供击穿后受损设施 damaged=true 且不污染 prev 快照（prev 所有设施仍无 damaged 字段）',
    bRes.nextDamaged && bRes.prevUntouched, bRes)
  check('DA-B2 断供损毁返回全新 facilities 数组引用（保证 useShallow 订阅必触发）且未翻转的 battery 保持原对象引用（memo 友好）',
    bRes.arrayReplaced && bRes.untouchedBatterySameRef, bRes)
  check('DA-B3 真实 React 订阅收到新引用后，选中的断供打印站面板即时渲染「设备损坏 · DAMAGED」与「停摆」',
    bodyTextB.includes('设备损坏 · DAMAGED') && bodyTextB.includes('停摆'), { scopeFound: !!bPanelScope })
  await shot(page, 'da-02a-blackout-damage-live-panel-full-hud.png')
  await shotFacilityPanel(page, 'da-02b-blackout-damage-damaged-banner-closeup.png')

  // ── C：受损质量加速器不再出货 ──
  const runShipCase = async (drivers) => {
    await applyScene(page, {
      day: 10,
      facilities: [
        { uid: 'da-c-sol', defId: 'luna_solar', gx: 0, gy: 0, phase: 1 },
        ...drivers,
      ],
      resources: { he3: 500, power: 300, water: 100 },
      stats: { he3Shipped: 0 },
      shipBuffer: 0,
    })
    return page.evaluate(() => {
      const s = window.__game.getState()
      s.setSpeed(0)
      const before = s.stats.he3Shipped
      s.advance(1)
      return Number((window.__game.getState().stats.he3Shipped - before).toFixed(6))
    })
  }
  const d1 = await runShipCase([{ uid: 'da-c-d1', defId: 'luna_massdriver', gx: 4, gy: 0, phase: 4 }])
  const d2 = await runShipCase([
    { uid: 'da-c-d1', defId: 'luna_massdriver', gx: 4, gy: 0, phase: 4 },
    { uid: 'da-c-dbad', defId: 'luna_massdriver', gx: 40, gy: 0, phase: 4, damaged: true },
  ])
  const d3 = await runShipCase([{ uid: 'da-c-donly', defId: 'luna_massdriver', gx: 4, gy: 0, phase: 4, damaged: true }])
  check('DA-C1 一坏一好两台加速器合计出货严格等于仅一台健康加速器出货（受损加速器不贡献弹射 drivers）',
    d1 > 0 && Math.abs(d2 - d1) < 1e-6, { onlyHealthy: d1, oneHealthyOneDamaged: d2 })
  check('DA-C2 场上唯一一台加速器处于受损状态时出货严格为 0（停摆设备不再白嫖弹射卖钱）',
    d3 === 0, { onlyDamaged: d3 })

  // ── D：物流面板受损中继忽略 vs 真实修复恢复（FacilityPanel 读数 + 真实 repair action） ──
  await applyScene(page, {
    day: 12,
    facilities: [
      { uid: 'da-d-drv', defId: 'luna_massdriver', gx: 0, gy: 0, phase: 4 },
      { uid: 'da-d-sol', defId: 'luna_solar', gx: 12, gy: 0, phase: 1 },
      { uid: 'da-d-relay', defId: 'luna_relay', gx: 2, gy: 0, phase: 1, damaged: true },
    ],
    resources: { credits: 5000, alloy: 1000, water: 100 },
    selectedUid: 'da-d-drv',
  })
  await page.evaluate(() => window.__game.getState().select('da-d-drv'))
  await sleep(450)
  const logEffDmg = (await page.locator('[data-testid="facility-logistics-eff"]').innerText()).replace(/\s+/g, ' ')
  check('DA-D1 近处受损货运中继不拉近物流距离也不扩展物流半径：加速器面板显示「88% · 距电源 12 格」',
    logEffDmg.includes('88%') && logEffDmg.includes('距电源 12 格'), { text: logEffDmg })
  await shotFacilityPanel(page, 'da-03a-damaged-relay-ignored-88pct-panel.png')

  const dRepair = await page.evaluate(() => {
    window.__game.getState().repair('da-d-relay')
    const n = window.__game.getState()
    return { relayDamaged: n.facilities.find((f) => f.uid === 'da-d-relay')?.damaged }
  })
  await sleep(450)
  const logEffOk = (await page.locator('[data-testid="facility-logistics-eff"]').innerText()).replace(/\s+/g, ' ')
  check('DA-D2 经真实 store.repair 紧急维修恢复中继后，面板即时刷新为「100% · 距电源 2 格」（健康中继扩半径生效）',
    dRepair.relayDamaged === false && logEffOk.includes('100%') && logEffOk.includes('距电源 2 格'),
    { repair: dRepair, text: logEffOk })
  await shotFacilityPanel(page, 'da-03b-healthy-relay-restored-100pct-panel.png')

  // ── E：输电面板受损电源/受损变电站/未完工变电站忽略 vs 真实修复近电源恢复满效 ──
  await applyScene(page, {
    day: 12,
    facilities: [
      { uid: 'da-e-exc', defId: 'luna_excavator', gx: 0, gy: 0, phase: 3 },
      { uid: 'da-e-snear', defId: 'luna_solar', gx: 2, gy: 0, phase: 1, damaged: true },
      { uid: 'da-e-sfar', defId: 'luna_solar', gx: 10, gy: 0, phase: 1 },
      { uid: 'da-e-subd', defId: 'luna_substation', gx: -4, gy: 0, phase: 1, damaged: true },
      { uid: 'da-e-subw', defId: 'luna_substation', gx: 0, gy: -5, phase: 0 },
    ],
    resources: { credits: 5000, alloy: 1000, water: 100 },
    selectedUid: 'da-e-exc',
  })
  await page.evaluate(() => window.__game.getState().select('da-e-exc'))
  await sleep(450)
  const gridEffDmg = (await page.locator('[data-testid="facility-grid-eff"]').innerText()).replace(/\s+/g, ' ')
  check('DA-E1 受损近电源（2格）、受损变电站（4格）与未完工变电站均不计入输电节点/半径：采矿场面板显示「88% · 距电源 10 格」',
    gridEffDmg.includes('88%') && gridEffDmg.includes('距电源 10 格'), { text: gridEffDmg })
  await shotFacilityPanel(page, 'da-04a-damaged-source-substation-grid-eff-88pct.png')

  await page.evaluate(() => window.__game.getState().repair('da-e-snear'))
  await sleep(450)
  const gridEffCountAfter = await page.locator('[data-testid="facility-grid-eff"]').count()
  const bodyAfterGrid = await page.locator('body').innerText()
  check('DA-E2 真实修复近电源后满效半径覆盖恢复：输电效率回到 100%，面板「输电效率」衰减警示行自动消失',
    gridEffCountAfter === 0 && !bodyAfterGrid.includes('距电源 10 格'), { gridEffCountAfter })
  await shotFacilityPanel(page, 'da-04b-near-source-repaired-full-grid-eff.png')

  // ── F：幽灵 repair 三端一致（paused 不占工位不推进）+ 真实 UI 取消精准退款 ──
  await applyScene(page, {
    day: 10,
    facilities: [
      { uid: 'da-f-hab', defId: 'luna_habitat', gx: -30, gy: 0, phase: 1 },     // 供 6 工
      { uid: 'da-f-occ1', defId: 'luna_excavator', gx: 10, gy: 0, phase: 3 },    // 占 2 工
      { uid: 'da-f-occ2', defId: 'luna_massdriver', gx: 24, gy: 0, phase: 4 },   // 占 2 工
      { uid: 'da-f-occ3', defId: 'luna_drill', gx: 36, gy: 20, phase: 1 },       // 占 1 工 → 仅剩 1 空闲工
      { uid: 'da-f-fixed', defId: 'luna_battery', gx: -10, gy: -10, phase: 1, active: false }, // 已修好未受损，crewUse=0
      { uid: 'da-f-solar', defId: 'luna_solar', gx: -10, gy: 10, phase: 0 },     // 真实建造目标（L0 施工需 1 工）
    ],
    buildQueue: [
      { id: 'r-ghost', facilityUid: 'da-f-fixed', planet: 'luna', actionType: 'repair', targetLevel: null, workDone: 0, workRequired: 0.4, workersRequired: 1, status: 'queued', spent: { credits: 61, alloy: 13, components: 0 }, queuedDay: 1 },
      { id: 'b-real', facilityUid: 'da-f-solar', planet: 'luna', actionType: 'build', targetLevel: null, workDone: 0, workRequired: 3, workersRequired: 1, status: 'queued', spent: { credits: 50, alloy: 0, components: 0 }, queuedDay: 1 },
    ],
    resources: { credits: 5000, alloy: 2000, components: 1000, water: 200, power: 200 },
  })
  const fStep = await page.evaluate(() => {
    const s = window.__game.getState()
    s.setSpeed(0)
    const logLen = s.log.length
    s.advance(0.4)
    const n = window.__game.getState()
    const g = n.buildQueue.find((t) => t.id === 'r-ghost')
    const b = n.buildQueue.find((t) => t.id === 'b-real')
    return {
      ghostWork: g?.workDone,
      ghostExists: !!g,
      realWork: b?.workDone,
      solarPhase: n.facilities.find((f) => f.uid === 'da-f-solar')?.phase,
      fakeRepairDoneLogs: n.log.slice(0, Math.max(0, n.log.length - logLen)).filter((l) => l.text.includes('维修完成')).map((l) => l.text),
      creditsBeforeCancel: n.resources.credits,
      alloyBeforeCancel: n.resources.alloy,
    }
  })
  await sleep(350)
  const queuePanelTextF = (await page.locator('[data-testid="build-queue-panel"]').innerText()).replace(/\s+/g, ' ')
  check('DA-F1 排在队首的幽灵 repair（目标已修好）不占唯一工位也不偷跑推进（workDone=0、零假完工日志），排第 2 的真实建造拿到工位推进约 0.4 天',
    fStep.ghostExists && fStep.ghostWork === 0 && Math.abs((fStep.realWork ?? 0) - 0.4) < 1e-5 &&
    (fStep.solarPhase ?? 0) > 0.35 && fStep.fakeRepairDoneLogs.length === 0, fStep)
  check('DA-F2 建造队列面板同时真实渲染该幽灵维修为「已暂停」与真实建造为「施工中」',
    queuePanelTextF.includes('已暂停') && queuePanelTextF.includes('施工中'), { snippet: queuePanelTextF.slice(0, 220) })
  await shotQueuePanel(page, 'da-05a-ghost-repair-paused-real-build-running-panel.png')

  const fPanel = page.locator('[data-testid="build-queue-panel"]')
  await fPanel.getByRole('button', { name: '取消', exact: true }).first().click()
  await sleep(150)
  await fPanel.getByRole('button', { name: '确认取消', exact: true }).first().click()
  await sleep(300)
  const fAfterCancel = await page.evaluate(() => {
    const s = window.__game.getState()
    return {
      ids: s.buildQueue.map((t) => t.id),
      credits: s.resources.credits,
      alloy: s.resources.alloy,
    }
  })
  check('DA-F3 玩家真实点击队列「取消 → 确认取消」精准移除幽灵 repair 并退还 50% 预付款（+30₵ / +6 合金），真实建造任务完好保留',
    JSON.stringify(fAfterCancel.ids) === JSON.stringify(['b-real']) &&
    fAfterCancel.credits - fStep.creditsBeforeCancel === 30 &&
    fAfterCancel.alloy - fStep.alloyBeforeCancel === 6,
    { ...fAfterCancel, deltaC: fAfterCancel.credits - fStep.creditsBeforeCancel, deltaA: fAfterCancel.alloy - fStep.alloyBeforeCancel })

  // ── G：紧急维修自动退订残留计划维修并返还 50%（无残留时保持历史原文案） ──
  await applyScene(page, {
    day: 10,
    facilities: [
      { uid: 'da-g-ma', defId: 'luna_massdriver', gx: 0, gy: 0, phase: 4, damaged: true },
      { uid: 'da-g-pb', defId: 'luna_printer', gx: 20, gy: 0, phase: 1, damaged: true },
      { uid: 'da-g-pc', defId: 'luna_printer', gx: 30, gy: 0, phase: 1, damaged: true },
      { uid: 'da-g-ma2', defId: 'luna_massdriver', gx: 50, gy: 0, phase: 4, damaged: true },
    ],
    buildQueue: [
      { id: 'b-a', facilityUid: 'da-g-ma', planet: 'luna', actionType: 'upgrade', targetLevel: 2, workDone: 0, workRequired: 4, workersRequired: 2, status: 'queued', spent: { credits: 300, alloy: 40, components: 10 }, queuedDay: 1 },
      { id: 'r-b', facilityUid: 'da-g-pb', planet: 'luna', actionType: 'repair', targetLevel: null, workDone: 0, workRequired: 1, workersRequired: 1, status: 'queued', spent: { credits: 50, alloy: 10, components: 0 }, queuedDay: 1 },
    ],
    resources: { credits: 5000, alloy: 2000, components: 1000 },
  })
  const gRes = await page.evaluate(() => {
    const s = window.__game.getState()
    s.scheduleRepair('da-g-ma') // 真实入队计划维修（预付计划维修费）
    const afterSchedule = window.__game.getState()
    const repTask = afterSchedule.buildQueue.find((t) => t.facilityUid === 'da-g-ma' && t.actionType === 'repair')
    const queuedIds = afterSchedule.buildQueue.map((t) => t.id)
    window.__game.getState().repair('da-g-ma') // 紧急维修修好并退订残留计划维修
    const afterEmergency = window.__game.getState()
    const logText = afterEmergency.log[0]?.text ?? ''

    // 同型号无残留 repair 的对照机 ma2：实测紧急维修本体独立扣款
    const beforeMa2 = { c: afterEmergency.resources.credits, a: afterEmergency.resources.alloy }
    window.__game.getState().repair('da-g-ma2')
    const afterMa2 = window.__game.getState()
    const emOnlyC = beforeMa2.c - afterMa2.resources.credits
    const emOnlyA = beforeMa2.a - afterMa2.resources.alloy

    // 基线 R4：pc 设施无残留 repair 任务，紧急维修原文案
    const beforePc = { c: afterMa2.resources.credits, a: afterMa2.resources.alloy }
    window.__game.getState().repair('da-g-pc')
    const afterPc = window.__game.getState()

    return {
      plannedSpentC: repTask?.spent.credits ?? -1,
      plannedSpentA: repTask?.spent.alloy ?? -1,
      queuedIds,
      finalIds: afterEmergency.buildQueue.map((t) => t.id),
      maDamaged: afterEmergency.facilities.find((f) => f.uid === 'da-g-ma')?.damaged,
      logText,
      emNetDeltaC: afterEmergency.resources.credits - afterSchedule.resources.credits,
      emNetDeltaA: afterEmergency.resources.alloy - afterSchedule.resources.alloy,
      emOnlyC, emOnlyA,
      pcLogText: afterPc.log[0]?.text ?? '',
      pcDeltaC: afterPc.resources.credits - beforePc.c,
      pcDeltaA: afterPc.resources.alloy - beforePc.a,
    }
  })
  const rebateMatch = gRes.logText.match(/退订计划维修返还 (\d+) 合金 \/ (\d+)₵/)
  const rebateA = rebateMatch ? Number(rebateMatch[1]) : -999
  const rebateC = rebateMatch ? Number(rebateMatch[2]) : -999
  check('DA-G1 紧急维修后自动移除该设施残留的计划维修任务，但完整保留同设施 upgrade（b-a）与另一设施 repair（r-b），设施恢复未受损',
    gRes.maDamaged === false && JSON.stringify(gRes.finalIds) === JSON.stringify(['b-a', 'r-b']), { queuedIds: gRes.queuedIds, finalIds: gRes.finalIds })
  check('DA-G2 紧急维修退订返还精确等于计划维修预付 50%（floor 取整），且相对计划扣款后净资金变化严格等于「−紧急本体费 + 50%退订」（分文不吞、不重扣）',
    gRes.logText.includes('紧急维修完成') && !!rebateMatch &&
    rebateC === Math.floor(gRes.plannedSpentC * 0.5) && rebateA === Math.floor(gRes.plannedSpentA * 0.5) &&
    gRes.emNetDeltaC === -gRes.emOnlyC + rebateC &&
    gRes.emNetDeltaA === -gRes.emOnlyA + rebateA,
    { logText: gRes.logText, plannedC: gRes.plannedSpentC, plannedA: gRes.plannedSpentA, rebateC, rebateA, emOnlyC: gRes.emOnlyC, emOnlyA: gRes.emOnlyA, emNetDeltaC: gRes.emNetDeltaC, emNetDeltaA: gRes.emNetDeltaA })
  const pcMatch = gRes.pcLogText.match(/^紧急维修完成：月壤打印站（−(\d+) 合金 \/ −(\d+)₵）$/)
  check('DA-G3 无待退订 repair 任务时紧急维修保持历史原文案（无「退订」后缀），且扣款严格等于文案标注金额',
    !!pcMatch && -gRes.pcDeltaA === Number(pcMatch?.[1]) && -gRes.pcDeltaC === Number(pcMatch?.[2]),
    { pcLogText: gRes.pcLogText, deltaA: gRes.pcDeltaA, deltaC: gRes.pcDeltaC })

  // ── H：拆除设施退还全部并存任务 50% 预付款（真实二次确认按钮 + 双路径恒等） ──
  await applyScene(page, {
    day: 10,
    facilities: [
      { uid: 'da-h-one', defId: 'luna_printer', gx: 0, gy: 0, phase: 0.4, damaged: true },
    ],
    buildQueue: [
      { id: 't-b', facilityUid: 'da-h-one', planet: 'luna', actionType: 'build', targetLevel: null, workDone: 0.4, workRequired: 3, workersRequired: 1, status: 'queued', spent: { credits: 141, alloy: 33.7, components: 2.5 }, queuedDay: 1 },
      { id: 't-r', facilityUid: 'da-h-one', planet: 'luna', actionType: 'repair', targetLevel: null, workDone: 0, workRequired: 1, workersRequired: 1, status: 'queued', spent: { credits: 61, alloy: 13, components: 0 }, queuedDay: 1 },
    ],
    resources: { credits: 500, alloy: 100, components: 50, water: 200 },
    selectedUid: 'da-h-one',
  })
  await page.evaluate(() => window.__game.getState().select('da-h-one'))
  await sleep(450)
  await page.locator('[data-testid="facility-demolish"]').click()
  await sleep(250)
  const confirmVisible = await page.locator('[data-testid="facility-demolish-confirm"]').isVisible()
  await shotFacilityPanel(page, 'da-06a-demolish-two-step-confirm-coexisting-tasks.png')
  await page.locator('[data-testid="facility-demolish-confirm"]').click()
  await sleep(350)
  const hOne = await page.evaluate(() => {
    const s = window.__game.getState()
    return {
      facilityLeft: s.facilities.some((f) => f.uid === 'da-h-one'),
      queueLeft: s.buildQueue.length,
      selectedUid: s.selectedUid,
      credits: s.resources.credits,
      alloy: s.resources.alloy,
      components: s.resources.components,
      logText: s.log[0]?.text ?? '',
    }
  })
  check('DA-H1 未完工受损设施挂 build+repair 并存任务时，真实点击「拆除 → 确认拆除」拆除设施、清空全部任务并清空选中态',
    confirmVisible && !hOne.facilityLeft && hOne.queueLeft === 0 && hOne.selectedUid === null, { confirmVisible, ...hOne })
  check('DA-H2 拆除并存任务退款分文不吞：精确退还 +100₵（70+30）/ +22 合金（16+6，未完工 scrap=0）/ +1 组件（1+0），日志同步一致',
    hOne.credits === 500 + 100 && hOne.alloy === 100 + 22 && hOne.components === 50 + 1 &&
    hOne.logText.includes('回收 22 合金 / 100₵ / 1 组件'),
    { credits: hOne.credits, alloy: hOne.alloy, components: hOne.components, logText: hOne.logText })

  // H3：同构两座完工受损聚变电站（upgrade+repair 并存）——「一键直接拆」 vs 「先逐条 UI 取消再确认拆」三资源恒等
  const mkDem2Scene = (uidSuffix, uids) => ({
    day: 10,
    facilities: [
      { uid: uids.fac, defId: 'luna_fusion', gx: 0, gy: 0, phase: 3, damaged: true },
      { uid: `da-h-keep-${uidSuffix}`, defId: 'luna_habitat', gx: -30, gy: -30, phase: 1 },
    ],
    buildQueue: [
      { id: `t-u-${uidSuffix}`, facilityUid: uids.fac, planet: 'luna', actionType: 'upgrade', targetLevel: 2, workDone: 0, workRequired: 4, workersRequired: 1, status: 'queued', spent: { credits: 701, alloy: 37.9, components: 11.3 }, queuedDay: 1 },
      { id: `t-r2-${uidSuffix}`, facilityUid: uids.fac, planet: 'luna', actionType: 'repair', targetLevel: null, workDone: 0, workRequired: 2, workersRequired: 1, status: 'queued', spent: { credits: 89, alloy: 13.9, components: 0 }, queuedDay: 1 },
    ],
    resources: { credits: 3000, alloy: 800, components: 200, water: 200 },
  })
  await applyScene(page, mkDem2Scene('p1', { fac: 'da-h-p1' }))
  const pathDirect = await page.evaluate(() => {
    window.__game.getState().demolish('da-h-p1')
    const r = window.__game.getState().resources
    return { credits: r.credits, alloy: r.alloy, components: r.components }
  })

  await applyScene(page, mkDem2Scene('p2', { fac: 'da-h-p2' }))
  await page.evaluate(() => window.__game.getState().select(null))
  await sleep(250)
  // 真实 UI 连点两次取消（每次取消后剩余一条，仍点第一条取消）
  await fPanel.getByRole('button', { name: '取消', exact: true }).first().click()
  await sleep(120)
  await fPanel.getByRole('button', { name: '确认取消', exact: true }).first().click()
  await sleep(250)
  await fPanel.getByRole('button', { name: '取消', exact: true }).first().click()
  await sleep(120)
  await fPanel.getByRole('button', { name: '确认取消', exact: true }).first().click()
  await sleep(250)
  const queueAfterTwoCancels = await page.evaluate(() => window.__game.getState().buildQueue.length)
  await page.evaluate(() => window.__game.getState().select('da-h-p2'))
  await sleep(400)
  await page.locator('[data-testid="facility-demolish"]').click()
  await sleep(200)
  await page.locator('[data-testid="facility-demolish-confirm"]').click()
  await sleep(300)
  const pathStepwise = await page.evaluate(() => {
    const s = window.__game.getState()
    return {
      credits: s.resources.credits,
      alloy: s.resources.alloy,
      components: s.resources.components,
      queueLeft: s.buildQueue.length,
      facilityLeft: s.facilities.some((f) => f.uid === 'da-h-p2'),
    }
  })
  check('DA-H3 资金恒等式：同构「upgrade+repair」并存设施，「直接 UI 拆除」与「先逐条 UI 取消退 50% 再确认拆除」三种资源结算 100% 相等',
    queueAfterTwoCancels === 0 && !pathStepwise.facilityLeft && pathStepwise.queueLeft === 0 &&
    pathDirect.credits === pathStepwise.credits &&
    pathDirect.alloy === pathStepwise.alloy &&
    pathDirect.components === pathStepwise.components,
    { pathDirect, pathStepwise, queueAfterTwoCancels })
  await shot(page, 'da-06b-demolish-two-step-parity-clean-hud.png')

  check('DA-Z 全流程浏览器 console error 与 pageerror 均为 0',
    report.errors.length === 0 && report.pageErrors.length === 0,
    { errors: report.errors.slice(0, 4), pageErrors: report.pageErrors.slice(0, 4) })
} catch (err) {
  fatal = String(err?.stack || err)
  console.error('FATAL', fatal)
} finally {
  report.ok = !fatal && report.checks.length >= 20 && report.checks.every((c) => c.ok) && report.errors.length === 0 && report.pageErrors.length === 0
  if (fatal) report.fatal = fatal
  writeFileSync(path.join(OUT, 'da-report.json'), JSON.stringify(report, null, 2), 'utf8')
  if (browser) await browser.close().catch(() => {})
  stopServer()
}

console.log(`DA GATE ${report.ok ? 'PASS' : 'FAIL'} checks=${report.checks.filter((c) => c.ok).length}/${report.checks.length}`)
process.exit(report.ok ? 0 : 1)
