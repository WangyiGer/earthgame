// 阶段 CG：全链路端到端测试（玩家视角；真机口径 1706×1067 @ dsf 1.5，ANGLE D3D11）
// 覆盖：标题屏 → 极地前哨 → 开始远征 → 时间倍速/资源结算 → 第一人称按 B 建造放置 → 工人建造 tick
//      → 地月切换 → 走到火箭按 E 开门/登舰 → 全过场（登舰/升空/座舱/交会/对接/换景）→ 到站结算
//      → 站内第一人称行走 → 站内月球舱门按 E 返航 → 全过场 → 月球卸货结算 → 退出行走
//      → 顶栏次视图（模型/NASA/建模/港区）→ 返回 → ESC 暂停 → 保存进度 → 刷新 → 继续存档
//
// 阶段 CM 起入库为 scripts/visual/check-fullchain.mjs（与 scripts/visual/check-gameplay-chains.mjs 同款约定）；
// 前置：dev server 已启动（npm run dev → http://127.0.0.1:5190）。退出码 0 = 47 条断言全过。
// 用法：node scripts/visual/check-fullchain.mjs [--base=http://127.0.0.1:5190] [--tag=dev]
import { chromium } from 'playwright'
import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'

const ROOT = path.resolve(import.meta.dirname, '..', '..')
const argv = Object.fromEntries(
  process.argv.slice(2).map((a) => {
    const m = a.match(/^--([^=]+)=(.*)$/)
    return m ? [m[1], m[2]] : [a.replace(/^--/, ''), true]
  }),
)
const BASE = argv.base ?? 'http://127.0.0.1:5190'
const TAG = argv.tag ?? 'dev'
const OUT = path.join(ROOT, 'screenshots', 'cg-fullchain')
mkdirSync(OUT, { recursive: true })
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

const report = { tag: TAG, base: BASE, at: new Date().toISOString(), checks: [], shots: [], errors: [], phases: {}, raw: {} }
let failed = 0
function check(id, ok, detail) {
  if (!ok) failed++
  report.checks.push({ id, ok: !!ok, detail: detail ?? null })
  console.log(`${ok ? 'PASS' : 'FAIL'} │ ${id} │ ${JSON.stringify(detail ?? null)}`)
}
function note(...a) {
  console.log(`···· │`, ...a)
}

const browser = await chromium.launch({
  channel: 'msedge',
  headless: true,
  args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=d3d11', '--enable-unsafe-swiftshader'],
})
const ctx = await browser.newContext({ viewport: { width: 1706, height: 1067 }, deviceScaleFactor: 1.5 })
const page = await ctx.newPage()
const errors = []
page.on('pageerror', (e) => errors.push('PAGEERROR ' + String(e).slice(0, 300)))
page.on('console', (m) => {
  if (m.type() !== 'error') return
  const t = m.text()
  if (/favicon/i.test(t) || /PointerLockControls: Unable to use Pointer Lock API/.test(t)) return
  errors.push('console:' + t.slice(0, 300))
})

async function shot(name) {
  const file = `${TAG}-${name}.png`
  await page.screenshot({ path: path.join(OUT, file), timeout: 120_000 })
  report.shots.push(file)
  console.log(`SHOT │ ${file}`)
}

async function waitFor(fn, arg, timeout = 30000, label = '') {
  const t0 = Date.now()
  for (;;) {
    const v = await page.evaluate(fn, arg)
    if (v) return { ms: Date.now() - t0, v }
    if (Date.now() - t0 > timeout) throw new Error(`waitFor timeout: ${label} (${timeout}ms)`)
    await sleep(100)
  }
}

const snap = () =>
  page.evaluate(() => {
    const s = window.__game.getState()
    const w = window.__walk
    const b = [...document.querySelectorAll('button')].find((x) => x.textContent?.trim() === '港区')
    const r = (k) => +(s.resources[k] ?? 0).toFixed(2)
    const last = s.facilities[s.facilities.length - 1]
    return {
      gs: s.gameState, view: s.view, planet: s.planet, cam: s.cameraMode, playerMode: s.playerMode, owner: s.inputOwner,
      speed: s.speed, day: +s.day.toFixed(2), chapter: s.chapter,
      facilities: s.facilities.length,
      lastFacility: last ? `${last.defId}:L${last.level}:p${typeof last.phase === 'number' ? +last.phase.toFixed(2) : last.phase}` : null,
      buildQueue: s.buildQueue.length, buildDefId: s.buildDefId ?? null, buildGhost: s.buildGhost ?? null,
      prompt: s.playerPrompt ?? null, nearest: window.__playerNearest ?? null,
      res: { power: r('power'), he3: r('he3'), water: r('water'), alloy: r('alloy'), components: r('components'), crew: r('crew'), credits: r('credits') },
      techPoints: s.techTree.points, travelCount: s.stats.travelCount ?? 0,
      rocketCargo: s.rocketCargo ?? null, rocketRoute: s.rocketRoute ?? null,
      arrivalSettled: s.arrivalSettled, arrivalPending: s.arrivalPending,
      doorLuna: !!s.doors['luna-shuttle'], doorStation: !!s.doors['station-luna'],
      log0: s.log[0]?.text ?? null, log1: s.log[1]?.text ?? null,
      walk: w ? { area: w.area, mode: w.mode, owner: w.owner, local: w.local, blocked: w.blocked } : null,
      topbar: b ? !!(b.offsetWidth || b.offsetHeight) : false,
    }
  })

const probe = (n = 90) =>
  page.evaluate(async (n) => {
    const gaps = []
    let last = performance.now()
    await new Promise((res) => {
      const tick = (t) => {
        gaps.push(t - last)
        last = t
        if (gaps.length < n) requestAnimationFrame(tick)
        else res()
      }
      requestAnimationFrame(tick)
    })
    gaps.shift()
    const sorted = [...gaps].sort((a, b) => a - b)
    const avg = gaps.reduce((s, v) => s + v, 0) / gaps.length
    const gl = window.__r3gl
    const c = gl?.domElement
    const gs = window.__game.getState()
    return {
      view: gs.view, planet: gs.planet, gameState: gs.gameState, cam: gs.cameraMode,
      cssW: c?.clientWidth ?? null, cssH: c?.clientHeight ?? null, bufW: c?.width ?? null, bufH: c?.height ?? null,
      calls: gl?.info.render.calls ?? null, tris: gl?.info.render.triangles ?? null, programs: gl?.info.programs?.length ?? null,
      fps: +(1000 / avg).toFixed(1), p50: +sorted[Math.floor(sorted.length * 0.5)].toFixed(2), p95: +sorted[Math.floor(sorted.length * 0.95)].toFixed(2),
    }
  }, n)

async function clickBtn(substr, timeout = 8000) {
  const loc = page.locator('button:visible', { hasText: substr }).first()
  await loc.waitFor({ state: 'visible', timeout })
  for (let i = 0; i < 40; i++) {
    if (await loc.isEnabled()) break
    await sleep(250)
  }
  await loc.click()
}

async function startSampler() {
  await page.evaluate(() => {
    if (window.__cg) {
      clearInterval(window.__cg.timer)
      cancelAnimationFrame(window.__cg.raf)
    }
    window.__cg = { transitions: [], frames: [], t0: performance.now() }
    let prev = window.__game.getState().gameState
    window.__cg.timer = setInterval(() => {
      const s = window.__game.getState()
      if (s.gameState !== prev) {
        prev = s.gameState
        window.__cg.transitions.push({ gs: prev, t: +(performance.now() - window.__cg.t0).toFixed(1), view: s.view, planet: s.planet })
      }
    }, 40)
    let last = performance.now()
    const tick = (t) => {
      window.__cg.frames.push([+(t - window.__cg.t0).toFixed(1), +(t - last).toFixed(2)])
      last = t
      window.__cg.raf = requestAnimationFrame(tick)
    }
    window.__cg.raf = requestAnimationFrame(tick)
  })
}
async function stopSampler() {
  return page.evaluate(() => {
    const cg = window.__cg
    clearInterval(cg.timer)
    cancelAnimationFrame(cg.raf)
    return { transitions: cg.transitions, frames: cg.frames }
  })
}
function summarizeTimeline(cg) {
  const tr = cg.transitions
  const frames = cg.frames
  const lastT = frames.length ? frames[frames.length - 1][0] : 0
  const out = []
  for (let i = 0; i < tr.length; i++) {
    const start = tr[i].t
    const end = i + 1 < tr.length ? tr[i + 1].t : lastT
    const gaps = frames.filter(([t]) => t >= start + 20 && t < end - 20).map(([, g]) => g)
    let fps = null
    let p95 = null
    let maxGap = null
    if (gaps.length > 4) {
      const avg = gaps.reduce((s, v) => s + v, 0) / gaps.length
      const sorted = [...gaps].sort((a, b) => a - b)
      fps = +(1000 / avg).toFixed(1)
      p95 = +sorted[Math.floor(sorted.length * 0.95)].toFixed(1)
      maxGap = +sorted[sorted.length - 1].toFixed(1)
    }
    out.push({ gs: tr[i].gs, view: tr[i].view, planet: tr[i].planet, t: tr[i].t, durMs: +(end - start).toFixed(0), frames: gaps.length, fps, p95, maxGap })
  }
  return out
}

async function awaitTrip(label, arrivalFn) {
  const out = { approach: [] }
  out.flightMs = (await waitFor(() => window.__game.getState().gameState === 'ROCKET_FLIGHT', null, 15000, `${label} FLIGHT`)).ms
  await sleep(3200)
  const midGs = await page.evaluate(() => window.__game.getState().gameState)
  if (midGs === 'ROCKET_FLIGHT') await shot(`${label}-flight`)
  out.cockpitMs = (await waitFor(() => window.__game.getState().gameState === 'ROCKET_COCKPIT', null, 30000, `${label} COCKPIT`)).ms
  await waitFor(() => !!window.__cockpit && window.__cockpit.blend >= 0.999, null, 8000, `${label} cockpit-blend`)
  await sleep(300)
  out.cockpit = await page.evaluate(() => ({
    ck: window.__cockpit,
    gs: window.__game.getState().gameState,
    owner: window.__game.getState().inputOwner,
    topbar: (() => {
      const b = [...document.querySelectorAll('button')].find((x) => x.textContent?.trim() === '港区')
      return b ? !!(b.offsetWidth || b.offsetHeight) : false
    })(),
    promptDom: document.querySelector('[data-testid="interact-prompt"]')?.textContent ?? null,
    bodyClass: document.body.className,
  }))
  await shot(`${label}-cockpit`)
  await page.keyboard.press('KeyE') // 座舱段按 E 跳过等待 → 交会
  await waitFor(() => window.__game.getState().gameState === 'ROCKET_APPROACH', null, 4000, `${label} APPROACH`)
  let shotApproach = false
  let dockSeen = false
  const tApp = Date.now()
  for (;;) {
    const s = await page.evaluate(() => {
      const st = window.__game.getState()
      const c = window.__cockpit ?? null
      return { gs: st.gameState, range: c?.range ?? null, amode: c?.amode ?? null, windowLeft: c?.windowLeft ?? null, eta: c?.eta ?? null, canDock: c?.canDock ?? null }
    })
    out.approach.push(s)
    if (s.gs === 'ROCKET_DOCKING') {
      dockSeen = true
      break
    }
    if (s.gs !== 'ROCKET_APPROACH') break
    if (!shotApproach && s.amode === 'closing' && s.range !== null && s.range <= 1500) {
      shotApproach = true
      await shot(`${label}-approach`)
    }
    if (Date.now() - tApp > 70000) throw new Error(`${label}: APPROACH → DOCKING timeout`)
    await sleep(280)
  }
  out.dockSeen = dockSeen
  if (dockSeen) {
    await sleep(2300)
    await shot(`${label}-docking`)
  }
  await waitFor(arrivalFn, null, 75000, `${label} arrival`)
  return out
}

/**
 * 站内返航（阶段 CK 起与去程对称）：BOARDING → FLIGHT → COCKPIT → APPROACH → DOCKING → SCENE_TRANSITION → 到站。
 * 座舱/交会探针读 __cockpit（blend/hold）与 __returnCockpit（mode/range/progress）。
 * 不按 E 跳过（走玩家默认节奏），全程 ~50s，等待上限放大到 60s 级。
 */
async function awaitShuttleTrip(label, arrivalFn) {
  const out = { approach: [] }
  out.flightMs = (await waitFor(() => window.__game.getState().gameState === 'ROCKET_FLIGHT', null, 15000, `${label} FLIGHT`)).ms
  await sleep(3200)
  const gsNow = () => page.evaluate(() => window.__game.getState().gameState)
  if ((await gsNow()) === 'ROCKET_FLIGHT') await shot(`${label}-flight`)
  out.cockpitMs = (await waitFor(() => window.__game.getState().gameState === 'ROCKET_COCKPIT', null, 30000, `${label} COCKPIT`)).ms
  await waitFor(() => !!window.__cockpit && window.__cockpit.blend >= 0.999, null, 8000, `${label} cockpit-blend`)
  await sleep(300)
  await shot(`${label}-cockpit`)
  let shotApproach = false
  let dockSeen = false
  const tApp = Date.now()
  for (;;) {
    const s = await page.evaluate(() => {
      const st = window.__game.getState()
      const c = window.__returnCockpit ?? null
      return { gs: st.gameState, range: c?.range ?? null, amode: c?.mode ?? null, progress: c?.progress ?? null }
    })
    out.approach.push(s)
    if (s.gs === 'ROCKET_DOCKING') {
      dockSeen = true
      break
    }
    if (s.gs !== 'ROCKET_APPROACH') break
    if (!shotApproach && s.range !== null && s.range <= 2500) {
      shotApproach = true
      await shot(`${label}-approach`)
    }
    if (Date.now() - tApp > 70000) throw new Error(`${label}: APPROACH → DOCKING timeout`)
    await sleep(280)
  }
  out.dockSeen = dockSeen
  if (dockSeen) {
    await sleep(2300)
    await shot(`${label}-docking`)
  }
  await waitFor(arrivalFn, null, 75000, `${label} arrival`)
  return out
}

const arrivedStation = () => {
  const s = window.__game.getState()
  return s.view === 'station' && s.gameState === 'FPS_ACTIVE' && s.arrivalPending === false
}
const arrivedLuna = () => {
  const s = window.__game.getState()
  return s.view === 'game' && s.planet === 'luna' && s.gameState === 'FPS_ACTIVE' && s.arrivalPending === false
}

let abortReason = null
try {
  // ═══════════════ Phase 1：标题屏 + 极地前哨出口 ═══════════════
  console.log('\n=== P1 标题屏 ===')
  const tBoot = Date.now()
  await page.goto(`${BASE}/?nolock=1&tools=1`, { waitUntil: 'load', timeout: 180_000 })
  await page.waitForFunction(() => !!window.__game, null, { timeout: 180_000 })
  await page.waitForSelector('canvas', { timeout: 180_000 })
  const startBtn = page.locator('button', { hasText: '开始远征' }).first()
  await startBtn.waitFor({ state: 'visible', timeout: 60_000 })
  for (let i = 0; i < 90; i++) {
    if (await startBtn.isEnabled()) break
    await sleep(1000)
  }
  const bootMs = Date.now() - tBoot
  const titleInfo = await page.evaluate(() => ({
    started: window.__game.getState().started, view: window.__game.getState().view,
    slots: !!document.querySelector('[data-testid="save-slots"]'),
    secondary: ['工业档案', '极地前哨', '建模展示'].map((t) => [...document.querySelectorAll('button')].some((b) => b.textContent?.includes(t))),
    startEnabled: (() => { const b = [...document.querySelectorAll('button')].find((x) => x.textContent?.includes('开始远征')); return b ? !b.disabled : false })(),
  }))
  check('T1 title-ready', titleInfo.started === false && titleInfo.slots && titleInfo.secondary.every(Boolean) && titleInfo.startEnabled, { bootMs, ...titleInfo })
  await shot('01-title')

  await clickBtn('极地前哨')
  await waitFor(() => window.__game.getState().view === 'polar', null, 10000, 'view polar')
  await sleep(6500)
  const pPolar = await probe(75)
  check('T2 polar-view', pPolar.view === 'polar' && pPolar.calls > 0 && pPolar.bufW === 3198 && pPolar.bufH === 2000 && pPolar.fps >= 30, pPolar)
  await shot('02-polar')
  await clickBtn('返回标题')
  await waitFor(() => window.__game.getState().started === false && window.__game.getState().view === 'game', null, 10000, 'back-to-title')
  await startBtn.waitFor({ state: 'visible', timeout: 15000 })
  check('T3 polar-back-title', true, { view: 'game', started: false })
  report.phases.P1 = { ok: true, bootMs }

  // ═══════════════ Phase 2：开始远征（第一人称月面）═══════════════
  console.log('\n=== P2 开始远征 ===')
  for (let i = 0; i < 90; i++) {
    if (await startBtn.isEnabled()) break
    await sleep(1000)
  }
  await startBtn.click()
  await waitFor(() => window.__game.getState().started === true, null, 20000, 'started')
  await sleep(600)
  await page.addStyleTag({ content: '[data-testid="event-tutorial"]{display:none!important}' })
  await sleep(8500)
  // 关闭随机事件注入，保证全链路可重复（事件系统本身不在本轮验证范围）
  await page.evaluate(() => window.__game.setState({ eventsEnabled: false, activeEvents: [], eventWarnings: [] }))
  const s0 = await snap()
  check('S1 luna-start-state', s0.gs === 'FPS_ACTIVE' && s0.view === 'game' && s0.planet === 'luna' && s0.chapter === 1 && s0.playerMode === true && s0.facilities === 4 && s0.speed === 1, {
    gs: s0.gs, view: s0.view, planet: s0.planet, cam: s0.cam, playerMode: s0.playerMode, day: s0.day, facilities: s0.facilities, speed: s0.speed, res: s0.res,
  })
  const p0 = await probe(90)
  check('S2 luna-render', p0.bufW === 3198 && p0.bufH === 2000 && p0.calls > 300 && p0.fps >= 30, p0)
  await shot('03-luna-start')

  // ═══════════════ Phase 3：时间倍速 + 资源结算 ═══════════════
  console.log('\n=== P3 时间倍速 / 资源结算 ===')
  const tA = await snap()
  await page.evaluate(() => window.__game.getState().setSpeed(4))
  await sleep(2500)
  const tB = await snap()
  await page.evaluate(() => window.__game.getState().setSpeed(0))
  await sleep(350)
  const tC0 = await snap()
  await sleep(1300)
  const tC1 = await snap()
  await page.evaluate(() => window.__game.getState().setSpeed(1))
  await sleep(1600)
  const tD = await snap()
  check('C1 speed4-day', tB.day - tA.day >= 2.5, { before: tA.day, after: tB.day, delta: +(tB.day - tA.day).toFixed(2), speed: tB.speed })
  check('C2 speed4-he3-production', tB.res.he3 > tA.res.he3 + 0.5, { he3: [tA.res.he3, tB.res.he3], power: [tA.res.power, tB.res.power] })
  check('C3 speed0-pause', Math.abs(tC1.day - tC0.day) < 0.02, { day0: tC0.day, day1: tC1.day, speed: tC1.speed })
  check('C4 speed1-resume', tD.day - tC1.day >= 0.3 && tD.day - tC1.day <= 2.2, { before: tC1.day, after: tD.day })
  await page.evaluate(() => window.__game.getState().setSpeed(0))
  await sleep(300)
  report.phases.P2 = { ok: true, start: s0, probe: p0 }
  report.phases.P3 = { ok: true }

  // ═══════════════ Phase 4：第一人称按 B 建造并放置 ═══════════════
  console.log('\n=== P4 建造放置（FPS_BUILD）===')
  await page.keyboard.press('KeyB')
  await waitFor(() => window.__game.getState().gameState === 'FPS_BUILD', null, 3000, 'FPS_BUILD')
  const defId = await page.evaluate(() => window.__game.getState().buildDefId)
  const rot = (mx, my) => page.evaluate(([mx, my]) => document.dispatchEvent(new MouseEvent('mousemove', { movementX: mx, movementY: my, bubbles: true })), [mx, my])
  const ghost = () => page.evaluate(() => window.__game.getState().buildGhost)
  let g = null
  let scanSteps = 0
  for (let row = 0; row < 4 && !g; row++) {
    await rot(0, 70)
    await sleep(260)
    let gg = await ghost()
    if (gg?.valid) {
      g = gg
      break
    }
    for (let i = 0; i < 24 && !g; i++) {
      await rot(120, 0)
      await sleep(110)
      scanSteps++
      gg = await ghost()
      if (gg?.valid) g = gg
    }
  }
  check('B1 build-ghost-valid', !!g && defId === 'luna_solar', { defId, g, scanSteps })
  if (g) {
    const before = await snap()
    await page.mouse.click(853, 533) // 左键放置（锁定态下命中画布）
    await sleep(800)
    const after = await snap()
    const cost = +(before.res.credits - after.res.credits).toFixed(2)
    check('B2 build-placed', after.facilities === before.facilities + 1 && after.buildQueue === 1 && after.buildDefId === null, {
      facilities: [before.facilities, after.facilities], queue: [before.buildQueue, after.buildQueue], credits: [before.res.credits, after.res.credits], cost, placedAt: g, lastFacility: after.lastFacility, log0: after.log0,
    })
    check('B3 build-log', (after.log0 ?? '').includes('开工'), { log0: after.log0 })
    await shot('04-build-placed')
    await page.keyboard.press('KeyB')
    await waitFor(() => window.__game.getState().gameState === 'FPS_ACTIVE', null, 3000, 'exit FPS_BUILD')
    // 工人建造 tick（4× 跑 3s）
    const q0 = await page.evaluate(() => {
      const s = window.__game.getState()
      return { queue: s.buildQueue.map((t) => ({ id: t.id, status: t.status, workDone: +t.workDone.toFixed(3), workRequired: t.workRequired })), phase: +(s.facilities[s.facilities.length - 1].phase ?? 0) }
    })
    await page.evaluate(() => window.__game.getState().setSpeed(4))
    await sleep(3000)
    const q1 = await page.evaluate(() => {
      const s = window.__game.getState()
      return { queue: s.buildQueue.map((t) => ({ id: t.id, status: t.status, workDone: +t.workDone.toFixed(3), workRequired: t.workRequired })), phase: +(s.facilities[s.facilities.length - 1].phase ?? 0), alloy: +s.resources.alloy.toFixed(1) }
    })
    await page.evaluate(() => window.__game.getState().setSpeed(0))
    const progressed = q1.queue.length === 0 || q1.phase > q0.phase || (q1.queue[0] && q1.queue[0].workDone > (q0.queue[0]?.workDone ?? 0))
    check('B4 worker-build-tick', progressed, { before: q0, after: q1 })
  } else {
    check('B2 build-placed', false, { note: '未找到合法格，跳过放置' })
    check('B3 build-log', false, { skipped: true })
    check('B4 worker-build-tick', false, { skipped: true })
    await page.keyboard.press('KeyB')
    await sleep(400)
  }
  report.phases.P4 = { ok: true }

  // ═══════════════ Phase 5：地月切换 ═══════════════
  console.log('\n=== P5 地月切换 ===')
  const stBeforeEarth = await snap()
  await page.locator('button[aria-pressed]', { hasText: '地球' }).first().click()
  await waitFor(() => {
    const s = window.__game.getState()
    return s.planet === 'earth' && s.view === 'game'
  }, null, 6000, 'earth')
  await sleep(7000)
  const pEarth = await probe(90)
  const sEarth = await snap()
  check('P5-1 earth-view', pEarth.planet === 'earth' && pEarth.bufW === 3198 && pEarth.bufH === 2000 && pEarth.calls > 200 && pEarth.fps >= 30, { ...pEarth, gs: sEarth.gs })
  await shot('05-earth-orbit')
  await page.locator('button[aria-pressed]', { hasText: '月球' }).first().click()
  await waitFor(() => window.__game.getState().planet === 'luna', null, 6000, 'luna')
  await sleep(6500)
  const pLuna2 = await probe(75)
  const sLuna2 = await snap()
  check('P5-2 luna-back', pLuna2.planet === 'luna' && pLuna2.calls > 250 && pLuna2.fps >= 25 && sLuna2.view === 'game' && sLuna2.gs === 'FPS_ACTIVE', { ...pLuna2, playerMode: sLuna2.playerMode, cam: sLuna2.cam })
  report.phases.P5 = { ok: true, before: stBeforeEarth, earthProbe: pEarth, lunaProbe: pLuna2 }

  // ═══════════════ Phase 6：走到火箭 → E 开门 → E 登舰 → 全过场 ═══════════════
  console.log('\n=== P6 火箭去程（玩家 E 登舰）===')
  await page.keyboard.press('v')
  await waitFor(() => window.__game.getState().cameraMode === 'WALK' && window.__walk?.active === true, null, 8000, 'WALK')
  await sleep(1200)
  const w0 = await snap()
  check('R1 walk-mode', w0.cam === 'WALK' && w0.owner === 'walk' && w0.walk?.area === 'luna', { cam: w0.cam, owner: w0.owner, walk: w0.walk })
  await page.evaluate(() => {
    window.__playerTeleport(8, 13.2)
    window.__playerSetView(0, 0)
  })
  await sleep(900)
  const near = await snap()
  check('R2 board-prompt', near.nearest === 'luna-shuttle' && near.prompt === '[E] 打开登月火箭舱门', { nearest: near.nearest, prompt: near.prompt, walk: near.walk })
  await shot('06-board-prompt')
  await page.keyboard.press('KeyE')
  await sleep(500)
  const doorOpen = await snap()
  check('R3 door-open', doorOpen.doorLuna === true && /登舰/.test(doorOpen.prompt ?? ''), { doorLuna: doorOpen.doorLuna, prompt: doorOpen.prompt })
  const preLaunch = await snap()
  await startSampler()
  await page.keyboard.press('KeyE')
  await waitFor(() => window.__game.getState().gameState === 'ROCKET_BOARDING', null, 3000, 'ROCKET_BOARDING')
  const launch = await snap()
  const cargoHe3Exp = Math.min(10, Math.floor(preLaunch.res.he3))
  const outCostC = +(preLaunch.res.components - launch.res.components).toFixed(2)
  const outCostA = +(preLaunch.res.alloy - launch.res.alloy).toFixed(2)
  const outHe3Drop = +(preLaunch.res.he3 - launch.res.he3).toFixed(2)
  check('R4 launch-accepted', launch.gs === 'ROCKET_BOARDING' && launch.rocketRoute === 'luna-station' && launch.rocketCargo?.he3 === cargoHe3Exp, { gs: launch.gs, route: launch.rocketRoute, rocketCargo: launch.rocketCargo })
  check('R5 launch-cost-cargo', outCostC === 20 && outCostA === 40 && launch.rocketCargo?.he3 === cargoHe3Exp && Math.abs(outHe3Drop - cargoHe3Exp) < 0.02 && (launch.log0 ?? '').includes('发射成本'), {
    costComponents: outCostC, costAlloy: outCostA, cargoHe3: cargoHe3Exp, he3Drop: outHe3Drop, log0: launch.log0,
  })
  const tripOut = await awaitTrip('07-out', arrivedStation)
  const cgOut = await stopSampler()
  const timelineOut = summarizeTimeline(cgOut)
  report.raw.timelineOut = timelineOut
  report.raw.tripOut = tripOut
  report.raw.cgOutTransitions = cgOut.transitions
  await sleep(2200)
  const arrive = await snap()
  await shot('10-station-arrival')
  const ckOut = tripOut.cockpit
  // locked = pointerLockElement === canvas：?nolock=1 模拟环境下恒为 false，不作断言
  check('R6 cockpit-instruments', ckOut.ck && ckOut.ck.blend >= 0.999 && Math.abs(ckOut.ck.worldDelta) < 0.01 && ckOut.gs === 'ROCKET_COCKPIT' && ckOut.owner === 'cockpit' && ckOut.topbar === false && ckOut.promptDom === null && ckOut.ck.altitude > 0, {
    blend: ckOut.ck?.blend, locked: ckOut.ck?.locked, worldDelta: ckOut.ck?.worldDelta, altitude: ckOut.ck?.altitude, speed: ckOut.ck?.speed, owner: ckOut.owner, gs: ckOut.gs, topbar: ckOut.topbar, promptDom: ckOut.promptDom, hold: ckOut.ck?.hold,
  })
  const ranges = tripOut.approach.map((s) => s.range).filter((v) => v !== null)
  const amodes = [...new Set(tripOut.approach.map((s) => s.amode))]
  // ENABLE_TRANSFER=false（approach.ts 一行回滚开关）→ 交会直接进 closing，不经过 transfer
  check('R7 approach-auto-dock', tripOut.dockSeen === true && ranges.length > 0 && Math.max(...ranges) <= 12000 && Math.min(...ranges) <= 150 && amodes.includes('closing') && !amodes.includes('abort'), {
    dockSeen: tripOut.dockSeen, firstRange: ranges[0], lastRange: ranges[ranges.length - 1], minRange: Math.min(...ranges), amodes, samples: tripOut.approach.length, flightMs: tripOut.flightMs, cockpitMs: tripOut.cockpitMs,
  })
  const order = cgOut.transitions.map((t) => t.gs)
  const expectedOut = ['ROCKET_BOARDING', 'ROCKET_FLIGHT', 'ROCKET_COCKPIT', 'ROCKET_APPROACH', 'ROCKET_DOCKING', 'SCENE_TRANSITION', 'FPS_ACTIVE']
  check('R8 out-sequence-order', JSON.stringify(order) === JSON.stringify(expectedOut), { order })
  const settleCredits = +(arrive.res.credits - (preLaunch.res.credits + cargoHe3Exp * 15)).toFixed(2)
  const settleTech = arrive.techPoints - (preLaunch.techPoints + Math.floor(cargoHe3Exp / 5))
  check('A1 station-arrived', arrive.view === 'station' && arrive.gs === 'FPS_ACTIVE' && arrive.playerMode === true && arrive.arrivalSettled === true && arrive.travelCount === 1 && arrive.rocketCargo === null && arrive.rocketRoute === null, {
    gs: arrive.gs, view: arrive.view, cam: arrive.cam, owner: arrive.owner, arrivalSettled: arrive.arrivalSettled, arrivalPending: arrive.arrivalPending, travelCount: arrive.travelCount, walk: arrive.walk,
  })
  check('A2 outbound-settlement', Math.abs(settleCredits) < 0.01 && settleTech === 0 && (arrive.log0 ?? '').includes('空间站卸货'), { creditsDeltaVsExpected: settleCredits, techDeltaVsExpected: settleTech, log0: arrive.log0, credits: arrive.res.credits })
  const pStation = await probe(90)
  check('A3 station-arrival-render', pStation.view === 'station' && pStation.bufW === 2559 && pStation.bufH === 1600 && pStation.calls > 150 && pStation.fps >= 25, pStation)
  report.phases.P6 = { ok: true, preLaunch, launch, arrive, timeline: timelineOut, cockpit: tripOut.cockpit, approachAmode: amodes }

  // ═══════════════ Phase 7：站内第一人称行走 → 月球舱门 ═══════════════
  console.log('\n=== P7 站内行走 + 返航门交互 ===')
  const stWalk = await snap()
  const stationWalkActive = stWalk.cam === 'WALK' && stWalk.owner === 'walk' && stWalk.walk?.area === 'station'
  check('W1 station-walk-active', stationWalkActive, { cam: stWalk.cam, owner: stWalk.owner, walk: stWalk.walk })
  if (!stationWalkActive) {
    // 兜底：若到站不是 WALK，按 V 进入
    await page.keyboard.press('v')
    await waitFor(() => window.__game.getState().cameraMode === 'WALK' && window.__walk?.area === 'station', null, 8000, 'station WALK')
    await sleep(1200)
  }
  await shot('11-station-walk')
  const posA = await page.evaluate(() => (window.__walk ? window.__walk.local : null))
  await page.keyboard.down('KeyW')
  await sleep(900)
  await page.keyboard.up('KeyW')
  await sleep(250)
  const posB = await page.evaluate(() => (window.__walk ? { local: window.__walk.local, blocked: window.__walk.blocked } : null))
  const moved = posA && posB ? Math.hypot(posB.local[0] - posA[0], posB.local[1] - posA[1]) : 0
  check('W2 station-move', moved > 0.4, { from: posA, to: posB?.local, moved: +moved.toFixed(2) })
  const pWalk = await probe(60)
  check('W3 station-walk-render', pWalk.calls > 100 && pWalk.fps >= 20, pWalk)
  // 传送到月球舱门（station-luna door = [-14.72, 0, 0]）前
  let nearDoor = null
  for (const [px, yaw] of [[-13.9, Math.PI / 2], [-13.7, Math.PI / 2], [-14.05, Math.PI / 2]]) {
    await page.evaluate(([x, y]) => {
      window.__walkTeleport?.(x, 0)
      window.__playerSetView(y, 0)
    }, [px, yaw])
    await sleep(750)
    const s = await snap()
    nearDoor = { x: px, nearest: s.nearest, prompt: s.prompt, walk: s.walk }
    if (s.nearest === 'station-luna') break
  }
  check('W4 station-door-prompt', nearDoor?.nearest === 'station-luna' && /开启月球飞船舱门/.test(nearDoor?.prompt ?? ''), nearDoor)
  await shot('12-station-door')
  if (nearDoor?.nearest === 'station-luna') {
    await page.keyboard.press('KeyE')
    await sleep(500)
    const d1 = await snap()
    check('W5 station-door-open', d1.doorStation === true && /登船/.test(d1.prompt ?? ''), { doorStation: d1.doorStation, prompt: d1.prompt })
    const preReturn = await snap()
    await startSampler()
    await page.keyboard.press('KeyE')
    await waitFor(() => window.__game.getState().gameState === 'ROCKET_BOARDING', null, 3000, 'return BOARDING')
    const retLaunch = await snap()
    const rc = retLaunch.rocketCargo ?? { alloy: 0, components: 0, he3: 0 }
    const expAlloy = Math.min(120, Math.max(0, Math.floor(preReturn.res.alloy - 56)))
    const expComp = Math.min(120, Math.max(0, Math.floor(preReturn.res.components - 28)))
    const dropAlloy = +(preReturn.res.alloy - retLaunch.res.alloy).toFixed(2)
    const dropComp = +(preReturn.res.components - retLaunch.res.components).toFixed(2)
    check('W6 return-launch-cost-cargo', retLaunch.gs === 'ROCKET_BOARDING' && retLaunch.rocketRoute === 'station-luna' && rc.alloy === expAlloy && rc.components === expComp && Math.abs(dropAlloy - (56 + expAlloy)) < 0.02 && Math.abs(dropComp - (28 + expComp)) < 0.02, {
      route: retLaunch.rocketRoute, rocketCargo: rc, expectCargo: { alloy: expAlloy, components: expComp }, dropAlloy, dropComp, log0: retLaunch.log0,
    })
    const tripBack = await awaitShuttleTrip('13-back', arrivedLuna)
    const cgBack = await stopSampler()
    const timelineBack = summarizeTimeline(cgBack)
    report.raw.timelineBack = timelineBack
    report.raw.tripBack = tripBack
    report.raw.cgBackTransitions = cgBack.transitions
    await sleep(2000)
    const back = await snap()
    await shot('14-back-luna')
    const orderBack = cgBack.transitions.map((t) => t.gs)
    // 阶段 CK 起站内返航与去程对称：BOARDING → FLIGHT → COCKPIT → APPROACH → DOCKING → SCENE_TRANSITION → FPS_ACTIVE
    const expectedBack = ['ROCKET_BOARDING', 'ROCKET_FLIGHT', 'ROCKET_COCKPIT', 'ROCKET_APPROACH', 'ROCKET_DOCKING', 'SCENE_TRANSITION', 'FPS_ACTIVE']
    check('W7 back-sequence-order', JSON.stringify(orderBack) === JSON.stringify(expectedBack), { order: orderBack, expected: expectedBack })
    const expCreditGain = expAlloy * 8 + expComp * 12
    const expTechGain = Math.floor((expAlloy + expComp) / 60)
    const creditDelta = +(back.res.credits - (preReturn.res.credits + expCreditGain)).toFixed(2)
    const techDelta = back.techPoints - (preReturn.techPoints + expTechGain)
    check('W8 luna-arrived-settled', back.view === 'game' && back.planet === 'luna' && back.gs === 'FPS_ACTIVE' && back.arrivalSettled === true && back.travelCount === 2 && back.rocketCargo === null && Math.abs(creditDelta) < 0.01 && techDelta === 0 && (back.log0 ?? '').includes('月球卸货'), {
      gs: back.gs, view: back.view, planet: back.planet, cam: back.cam, travelCount: back.travelCount, credits: back.res.credits, creditDeltaVsExpected: creditDelta, techDeltaVsExpected: techDelta, log0: back.log0,
    })
    const pBack = await probe(75)
    check('W9 luna-back-render', pBack.bufW === 3198 && pBack.bufH === 2000 && pBack.calls > 200 && pBack.fps >= 25, pBack)
    report.phases.P7 = { ok: true, preReturn, retLaunch, back, timeline: timelineBack, trip: tripBack }
  } else {
    check('W5 station-door-open', false, { skipped: '未到月球舱门交互范围内' })
    check('W6 return-launch-cost-cargo', false, { skipped: true })
    check('W7 back-sequence-order', false, { skipped: true })
    check('W8 luna-arrived-settled', false, { skipped: true })
    check('W9 luna-back-render', false, { skipped: true })
    report.phases.P7 = { ok: false }
  }

  // ═══════════════ Phase 8：退出行走 → 顶栏次视图 ═══════════════
  console.log('\n=== P8 顶栏次视图 ===')
  const sAfter = await snap()
  if (sAfter.cam === 'WALK') {
    await page.keyboard.press('v')
    await waitFor(() => window.__game.getState().cameraMode === 'ORBIT', null, 5000, 'exit WALK → ORBIT')
  }
  await sleep(1200)
  const s8 = await snap()
  check('V0 topbar-visible', s8.topbar === true && s8.cam === 'ORBIT', { topbar: s8.topbar, cam: s8.cam, gs: s8.gs })

  // 模型展示间
  await clickBtn('模型')
  await waitFor(() => window.__game.getState().view === 'showroom', null, 5000, 'showroom')
  await sleep(3500)
  const sShow = await snap()
  const pShow = await probe(40).catch(() => null)
  check('V1 showroom', sShow.view === 'showroom', { view: sShow.view, probe: pShow })
  await shot('15-showroom')
  await clickBtn('返回游戏')
  await waitFor(() => window.__game.getState().view === 'game', null, 5000, 'game')
  await sleep(1800)

  // NASA 展示
  await clickBtn('NASA')
  await waitFor(() => window.__game.getState().view === 'nasa', null, 5000, 'nasa')
  await sleep(3500)
  const sNasa = await snap()
  check('V2 nasa', sNasa.view === 'nasa', { view: sNasa.view })
  await shot('16-nasa')
  await clickBtn('返回游戏')
  await waitFor(() => window.__game.getState().view === 'game', null, 5000, 'game')
  await sleep(1800)

  // 建模展示馆
  await clickBtn('建模')
  await waitFor(() => window.__game.getState().view === 'gallery', null, 5000, 'gallery')
  await sleep(4500)
  const sGal = await snap()
  const pGal = await probe(45).catch(() => null)
  check('V3 gallery', sGal.view === 'gallery', { view: sGal.view, probe: pGal })
  await shot('17-gallery')
  await clickBtn('返回游戏')
  await waitFor(() => window.__game.getState().view === 'game', null, 5000, 'game')
  await sleep(1800)

  // 港区（自动进入玩家视角）
  await clickBtn('港区')
  await waitFor(() => {
    const s = window.__game.getState()
    return s.view === 'port'
  }, null, 8000, 'port view')
  await waitFor(() => !!window.__walk && window.__walk.area === 'port', null, 45000, 'port walk')
  await sleep(2500)
  const sPort = await snap()
  await shot('18-port')
  const pPort = await probe(60)
  check('V4 port', sPort.view === 'port' && sPort.planet === 'earth' && sPort.cam === 'WALK' && sPort.walk?.area === 'port' && pPort.calls > 50 && pPort.fps >= 15, { view: sPort.view, planet: sPort.planet, cam: sPort.cam, walk: sPort.walk?.area, probe: pPort })
  await clickBtn('返回地球轨道')
  await waitFor(() => {
    const s = window.__game.getState()
    return s.view === 'game' && s.planet === 'earth' && s.cameraMode === 'ORBIT' && s.gameState === 'FPS_ACTIVE'
  }, null, 8000, 'leave port → earth orbit')
  await sleep(3500)
  const sEarth2 = await snap()
  check('V5 port-exit-earth-orbit', sEarth2.view === 'game' && sEarth2.planet === 'earth', { view: sEarth2.view, planet: sEarth2.planet, cam: sEarth2.cam, gs: sEarth2.gs })
  await page.locator('button[aria-pressed]', { hasText: '月球' }).first().click()
  await waitFor(() => window.__game.getState().planet === 'luna', null, 6000, 'luna')
  await sleep(4500)
  const s8end = await snap()
  check('V6 back-luna-game', s8end.view === 'game' && s8end.planet === 'luna' && s8end.gs === 'FPS_ACTIVE', { view: s8end.view, planet: s8end.planet, gs: s8end.gs, cam: s8end.cam })
  report.phases.P8 = { ok: true, probeShow: pShow, probeGal: pGal, probePort: pPort }

  // ═══════════════ Phase 9：ESC 暂停 → 保存 → 刷新 → 继续存档 ═══════════════
  console.log('\n=== P9 暂停 / 保存 / 继续 ===')
  await page.keyboard.press('Escape')
  await waitFor(() => window.__game.getState().gameState === 'PAUSED' && !!document.querySelector('[data-testid="pause-overlay"]'), null, 4000, 'pause overlay')
  await sleep(500)
  const sPause = await snap()
  await shot('19-pause')
  check('K1 pause-overlay', sPause.gs === 'PAUSED', { gs: sPause.gs })
  const savedSnap = await snap()
  await page.locator('[data-testid="pause-save"]').click()
  await sleep(600)
  const saveInfo = await page.evaluate(() => {
    const btn = document.querySelector('[data-testid="pause-save"]')
    const raw = localStorage.getItem('earthgame-save-v2')
    return { btnText: btn?.textContent ?? null, hasSave: !!raw, saveBytes: raw ? raw.length : 0 }
  })
  check('K2 manual-save', /已保存/.test(saveInfo.btnText ?? '') && saveInfo.hasSave, saveInfo)

  await page.goto(`${BASE}/?nolock=1&tools=1`, { waitUntil: 'load', timeout: 180_000 })
  await page.waitForFunction(() => !!window.__game, null, { timeout: 180_000 })
  await page.waitForSelector('canvas', { timeout: 180_000 })
  const contBtn = page.locator('button', { hasText: '继续存档' }).first()
  await contBtn.waitFor({ state: 'visible', timeout: 60_000 })
  for (let i = 0; i < 90; i++) {
    if (await contBtn.isEnabled()) break
    await sleep(1000)
  }
  const tInfo = await page.evaluate(() => ({
    canContinue: (() => { const b = [...document.querySelectorAll('button')].find((x) => x.textContent?.includes('继续存档')); return b ? !b.disabled : false })(),
    hasSave: !!localStorage.getItem('earthgame-save-v2'),
  }))
  await shot('20-title-continue')
  check('K3 title-has-save', tInfo.canContinue && tInfo.hasSave, tInfo)
  await contBtn.click()
  await waitFor(() => window.__game.getState().started === true, null, 20000, 'continue started')
  await sleep(2200)
  const off = await page.evaluate(() => ({ offline: !!window.__game.getState().offlineReport, systemOpen: window.__game.getState().systemOpen }))
  if (off.offline || off.systemOpen) {
    const okBtn = page.locator('button', { hasText: '确认接收' }).first()
    if (await okBtn.count()) {
      await okBtn.click()
      await sleep(700)
    }
  }
  const sCont = await snap()
  await sleep(1500)
  await shot('21-continued')
  check('K4 continue-restores', sCont.arrivalSettled === true && sCont.facilities === savedSnap.facilities && sCont.travelCount === savedSnap.travelCount && sCont.techPoints === savedSnap.techPoints && sCont.day >= savedSnap.day - 0.05 && sCont.view === 'game' && sCont.planet === 'luna', {
    saved: { day: savedSnap.day, facilities: savedSnap.facilities, travelCount: savedSnap.travelCount, techPoints: savedSnap.techPoints, credits: savedSnap.res.credits },
    loaded: { day: sCont.day, facilities: sCont.facilities, travelCount: sCont.travelCount, techPoints: sCont.techPoints, credits: sCont.res.credits, view: sCont.view, planet: sCont.planet, gs: sCont.gs, playerMode: sCont.playerMode },
    offline: off,
  })
  report.phases.P9 = { ok: true, saved: savedSnap, loaded: sCont, saveInfo, offline: off }
} catch (e) {
  abortReason = e?.stack ?? String(e)
  console.log('ABORT │', abortReason)
}

// ═══════════════ 收尾 ═══════════════
check('E0 console-errors', errors.length === 0, { count: errors.length, sample: errors.slice(0, 5) })
report.errors = errors
report.aborted = abortReason
report.failed = failed
report.total = report.checks.length
report.durationMs = Date.now() - new Date(report.at).getTime()
writeFileSync(path.join(OUT, `${TAG}-report.json`), JSON.stringify(report, null, 2))
console.log(`\nSUMMARY tag=${TAG} total=${report.total} failed=${failed} errors=${errors.length} aborted=${!!abortReason} duration=${(report.durationMs / 1000).toFixed(1)}s`)
await browser.close()
process.exit(abortReason ? 2 : failed > 0 ? 1 : 0)