#!/usr/bin/env node
/**
 * 阶段 CJ 验收：5 条玩法主链路端到端脚本（玩家视角；真机口径 1706×1067 @ dsf 1.5，ANGLE D3D11，headless Edge）
 * ============================================================================
 * 覆盖（30 条断言）：
 *   P0 战役开局（事件开启 / ORBIT / FPS_ACTIVE）
 *   A  随机事件：预警 → 首次引导浮层 → 生效 → 平息（A1-A8）
 *   B  两难选择：CH.5 停转窗口 stop 过场 → ChoicePanel → 选择 → 永久后果 → 电台牺牲反应（B1-B5）
 *   C  坏结局：CH.4→5 跨越自动锚定停转前检查点 → 无方舟停转 → BadEndScene 终局锁定 → 回到停转前恢复且不再立刻停转（C0-C7）
 *   D  新家园结局：CH.10 → arrival 过场 → EndingPanel → 继续经营（D1-D3）
 *   E  太空电梯乘梯：地球轨道按钮 → 乘梯 HUD → 跳过 → 抵达空间站（E1-E3）
 *
 * 用法：
 *   node scripts/visual/check-gameplay-chains.mjs [--base=http://127.0.0.1:5190] [--tag=cj1]
 *   dev server 未启动时会自动拉起（与 scripts/visual/check-station-prewarm.mjs 同款）；退出码 0=全过。
 * 输出：
 *   screenshots/cj-verify-1/<tag>-*.png   关键帧截图
 *   screenshots/cj-verify-1/<tag>-report.json  全部断言 / 时间线 / 原始采样
 */
import { chromium } from 'playwright'
import { mkdirSync, writeFileSync } from 'node:fs'
import { spawn } from 'node:child_process'
import path from 'node:path'

const ROOT = path.resolve(import.meta.dirname, '../..')
const argv = Object.fromEntries(
  process.argv.slice(2).map((a) => {
    const m = a.match(/^--([^=]+)=(.*)$/)
    return m ? [m[1], m[2]] : [a.replace(/^--/, ''), true]
  }),
)
const BASE = argv.base ?? 'http://127.0.0.1:5190'
const TAG = argv.tag ?? 'cj1'
const OUT = path.join(ROOT, 'screenshots', 'cj-verify-1')
mkdirSync(OUT, { recursive: true })
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

const report = { tag: TAG, base: BASE, at: new Date().toISOString(), checks: [], shots: [], errors: [], timelines: {}, raw: {} }
let failed = 0
function check(id, ok, detail) {
  if (!ok) failed++
  report.checks.push({ id, ok: !!ok, detail: detail ?? null })
  console.log(`${ok ? 'PASS' : 'FAIL'} │ ${id} │ ${JSON.stringify(detail ?? null)}`)
}
function note(...a) {
  console.log(`···· │`, ...a)
}

// ── dev server：未启动则自动拉起 ──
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
  console.log('[gameplay] dev server 未启动，自动拉起')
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
  throw new Error('dev server 启动超时')
}
function stopServer() {
  if (!serverChild) return
  const pid = serverChild.pid
  serverChild = null
  if (process.platform === 'win32') spawn('taskkill', ['/pid', String(pid), '/T', '/F'], { stdio: 'ignore' })
  else {
    try { process.kill(-pid) } catch { /* ignore */ }
  }
}
await ensureServer()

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

async function waitFor(fn, arg, timeout = 15000, label = '') {
  const t0 = Date.now()
  for (;;) {
    const v = await page.evaluate(fn, arg)
    if (v) return { ms: Date.now() - t0, v }
    if (Date.now() - t0 > timeout) throw new Error(`waitFor timeout: ${label} (${timeout}ms)`)
    await sleep(100)
  }
}

const setSpeed = (n) => page.evaluate((v) => window.__game.getState().setSpeed(v), n)

const st = () =>
  page.evaluate(() => {
    const s = window.__game.getState()
    return {
      gs: s.gameState, view: s.view, planet: s.planet, cam: s.cameraMode, playerMode: s.playerMode, owner: s.inputOwner,
      speed: s.speed, day: +s.day.toFixed(2), chapter: s.chapter, mode: s.mode, eventsEnabled: s.eventsEnabled,
      nextEventDay: s.nextEventDay, stopped: !!s.milestones.stoppedRotation, choice: s.milestones.choice ?? null,
      badEnding: !!s.milestones.badEnding, arrived: !!s.milestones.arrived, departed: !!s.milestones.departed,
      cinematic: s.cinematic ? { kind: s.cinematic.kind, chapter: s.cinematic.chapter ?? null } : null,
      queue: s.cinematicQueue.map((c) => c.kind), ride: s.elevatorRide,
      warnings: s.eventWarnings.map((w) => ({ id: w.id, atDay: +(w.atDay ?? 0).toFixed(2) })),
      active: s.activeEvents.map((e) => ({ id: e.id, endDay: +(e.endDay ?? 0).toFixed(2) })),
      missionsDone: s.missions.done.length, facilities: s.facilities.length, thrust: +(+s.thrust).toFixed(2),
      radio: s.radio ? { speaker: s.radio.speaker, text: (s.radio.text || '').slice(0, 30) } : null,
      log0: s.log[0]?.text ?? null, log1: s.log[1]?.text ?? null,
      bodyWalk: document.body.classList.contains('walk-mode'),
      canvas: !!document.querySelector('canvas'),
    }
  })

async function recStart() {
  await page.evaluate(() => {
    window.__cjStop = true
    window.__cjTl = []
    let last = ''
    const tick = () => {
      const s = window.__game.getState()
      const sig = JSON.stringify([
        s.chapter, !!s.milestones.stoppedRotation, !!s.milestones.badEnding, !!s.milestones.arrived,
        s.milestones.choice ?? null, s.cinematic?.kind ?? null, s.cinematicQueue.map((c) => c.kind),
        s.eventWarnings.map((w) => w.id + '@' + Math.round(w.atDay * 10) / 10),
        s.activeEvents.map((e) => e.id + '@' + Math.round((e.endDay ?? 0) * 10) / 10),
      ])
      if (sig !== last) {
        last = sig
        window.__cjTl.push({
          t: Date.now(), day: +s.day.toFixed(2), chapter: s.chapter, stopped: !!s.milestones.stoppedRotation,
          bad: !!s.milestones.badEnding, arrived: !!s.milestones.arrived, choice: s.milestones.choice ?? null,
          cine: s.cinematic?.kind ?? null, queue: s.cinematicQueue.map((c) => c.kind),
          warn: s.eventWarnings.map((w) => w.id), active: s.activeEvents.map((e) => e.id),
          gs: s.gameState, speed: s.speed, log0: s.log[0]?.text ?? null,
        })
      }
      if (!window.__cjStop) requestAnimationFrame(tick)
    }
    window.__cjStop = false
    requestAnimationFrame(tick)
  })
}
async function recStop(name) {
  await page.evaluate(() => { window.__cjStop = true })
  const tl = await page.evaluate(() => window.__cjTl || [])
  report.timelines[name] = tl
  return tl
}

/** 页面内：找到预警/生效条，返回候选可见性 */
const stripInfo = () =>
  page.evaluate(() => {
    const out = []
    for (const d of document.querySelectorAll('div')) {
      const txt = d.textContent || ''
      if (!/预警 ·|高危预警|灾变生效/.test(txt)) continue
      if (d.querySelectorAll('div').length > 14) continue
      const r = d.getBoundingClientRect()
      if (r.width < 200) continue
      out.push({ head: txt.slice(0, 46), w: Math.round(r.width), h: Math.round(r.height), top: Math.round(r.top), vis: d.getClientRects().length > 0 && r.width > 50 && r.height > 8 })
    }
    return out.slice(0, 4)
  })

const btnByText = (text) => page.locator('button', { hasText: text }).first()

let abortReason = null
try {
  // ═══════════════ P0：标题屏 → 开始远征（战役，事件开启）═══════════════
  console.log('\n=== P0 标题屏 → 开始远征 ===')
  await page.goto(`${BASE}/?nolock=1&tools=1`, { waitUntil: 'load', timeout: 180_000 })
  await page.waitForFunction(() => !!window.__game, null, { timeout: 180_000 })
  await page.waitForSelector('canvas', { timeout: 180_000 })
  const startBtn = btnByText('开始远征')
  await startBtn.waitFor({ state: 'visible', timeout: 60_000 })
  for (let i = 0; i < 90; i++) {
    if (await startBtn.isEnabled()) break
    await sleep(1000)
  }
  await startBtn.click()
  await waitFor(() => window.__game.getState().started === true, null, 20000, 'started')
  await sleep(6000)
  const s0 = await st()
  report.raw.s0 = s0
  note('s0', JSON.stringify({ gs: s0.gs, cam: s0.cam, playerMode: s0.playerMode, bodyWalk: s0.bodyWalk, eventsEnabled: s0.eventsEnabled, nextEventDay: s0.nextEventDay, day: s0.day }))
  check('P0 campaign-start', s0.started !== false && s0.mode === 'campaign' && s0.eventsEnabled === true && s0.nextEventDay >= 8 && s0.gs === 'FPS_ACTIVE', { mode: s0.mode, eventsEnabled: s0.eventsEnabled, nextEventDay: s0.nextEventDay, cam: s0.cam, playerMode: s0.playerMode, bodyWalk: s0.bodyWalk })

  // ═══════════════ A 随机事件：预警 → 引导浮层 → 生效 → 平息 ═══════════════
  console.log('\n=== A 随机事件 ===')
  const tutBox = page.locator('[data-testid="event-tutorial"]')
  await recStart()
  let aHit = null
  try {
    await setSpeed(4)
    aHit = await waitFor(() => {
      const s = window.__game.getState()
      return s.eventWarnings.length > 0 || s.activeEvents.length > 0
        ? { day: +s.day.toFixed(2), warn: s.eventWarnings.map((w) => w.id), active: s.activeEvents.map((e) => e.id), nextEventDay: s.nextEventDay }
        : null
    }, null, 30000, 'event appears')
  } catch { aHit = null }
  await setSpeed(0) // 冻结世界，逐项取证 UI
  await sleep(700)
  const a1 = await st()
  report.raw.a1 = a1
  note('a1', JSON.stringify({ day: a1.day, warn: a1.warnings, active: a1.active, log0: a1.log0, log1: a1.log1, bodyWalk: a1.bodyWalk }))
  check('A1 event-appears', !!aHit && (a1.warnings.length + a1.active.length) > 0, aHit?.v ?? { day: a1.day, warn: a1.warnings, active: a1.active })
  check('A2 event-log', /⚠/.test(`${a1.log0 ?? ''}${a1.log1 ?? ''}`), { log0: a1.log0, log1: a1.log1 })

  // 预警条 / 生效条 可见性（CenterHud 带 data-walk-hide，WALK 下会被 CSS 隐藏）
  const stripA = await stripInfo()
  await sleep(500)
  const tutVisible = await tutBox.isVisible().catch(() => false)
  const tutShotBox = tutVisible ? await tutBox.boundingBox().catch(() => null) : null
  report.raw.aStrip = stripA
  report.raw.aTut = { tutVisible, tutShotBox }
  if (tutVisible) await shot('A-tutorial')
  check('A3 strip-visible', stripA.some((x) => x.vis), stripA)
  check('A4 tutorial-shown', tutVisible, { tutVisible, box: tutShotBox, bodyWalk: a1.bodyWalk })

  // 关闭引导浮层
  if (tutVisible) {
    await tutBox.click({ timeout: 5000 }).catch(async () => { await page.evaluate(() => document.querySelector('[data-testid="event-tutorial"]')?.click()) })
    await sleep(900)
  }
  const afterTut = await page.evaluate(() => ({ count: document.querySelectorAll('[data-testid="event-tutorial"]').length, flag: localStorage.getItem('eg-event-tutorial-v1') }))
  report.raw.aAfterTut = afterTut
  check('A5 tutorial-dismiss', tutVisible ? (afterTut.count === 0 && afterTut.flag === '1') : false, afterTut)

  // 恢复时间，等事件走完：预警→生效→平息
  const firstDay = a1.day
  await setSpeed(4)
  let aDone = null
  try {
    aDone = await waitFor((fd) => {
      const s = window.__game.getState()
      const tl = window.__cjTl || []
      const acted = tl.some((x) => x.active.length > 0) || tl.some((x) => x.warn.length > 0)
      const quietNow = s.eventWarnings.length === 0 && s.activeEvents.length === 0 && s.day > fd + 1.5
      return acted && quietNow ? { day: +s.day.toFixed(2), warn: s.eventWarnings.length, active: s.activeEvents.length } : null
    }, firstDay, 40000, 'event resolves')
  } catch { aDone = null }
  await setSpeed(0)
  await sleep(400)
  const tlA = await recStop('A')
  const sigA = tlA.map((x) => `${x.day}d warn=[${x.warn}] active=[${x.active}] log=${(x.log0 || '').slice(0, 30)}`)
  note('timeline A:\n  ' + sigA.join('\n  '))
  const sawWarn = tlA.some((x) => x.warn.length > 0)
  const sawActive = tlA.some((x) => x.active.length > 0)
  const sawCleared = tlA.some((x) => x.active.length === 0 && x.warn.length === 0)
  // 若首个采样就是「生效中」，同样算链路可走（瞬时事件无预警）
  const aActiveStrip = await page.evaluate(() => {
    const d = [...document.querySelectorAll('div')].find((x) => /灾变生效|预警 ·|高危预警/.test(x.textContent || '') && x.getBoundingClientRect().width > 200)
    return d ? { head: (d.textContent || '').slice(0, 60), vis: d.getClientRects().length > 0 } : null
  })
  report.raw.aTl = { sawWarn, sawActive, sawCleared, aDone: aDone?.v ?? null }
  check('A6 event-warning-phase', sawWarn, { sawWarn, sawActive, sawCleared })
  check('A7 event-active-phase', sawActive, { sawWarn, sawActive, sawCleared, aDone: aDone?.v ?? null })
  check('A8 event-cleared', sawCleared, { sawWarn, sawActive, sawCleared })

  // ═══════════════ B 两难选择（CH.5 停转窗口，有方舟龙骨）═══════════════
  console.log('\n=== B 两难选择（停转窗口）===')
  await page.evaluate(() => {
    const s = window.__game.getState()
    const ark = { uid: 'cj-ark', defId: 'earth_ark', planet: 'earth', gx: 6, gy: 2, level: 1, phase: 1, active: false }
    window.__game.setState({
      speed: 0, planet: 'earth', view: 'game', playerMode: false, cameraMode: 'ORBIT', gameState: 'FPS_ACTIVE',
      chapter: 5, thrust: 0.5,
      facilities: [...s.facilities.filter((f) => f.defId !== 'earth_ark'), ark],
      missions: { done: ['c5-steering', 'c5-thrust'], emergencyGranted: [] },
      milestones: { ...s.milestones, stoppedRotation: false, badEnding: false, choice: undefined, departed: false, arrived: false, globalIgnition: false, firstIgnition: false },
      activeEvents: [], eventWarnings: [], eventsEnabled: false,
      cinematic: null, cinematicQueue: [], cinematicPhase: 0,
      radio: null,
    })
  })
  await sleep(6000)
  await recStart()
  await setSpeed(4)
  let bStop = null
  try {
    bStop = await waitFor(() => {
      const s = window.__game.getState()
      return s.cinematic?.kind === 'stop'
        ? { day: +s.day.toFixed(2), chapter: s.chapter, stopped: !!s.milestones.stoppedRotation, queue: s.cinematicQueue.map((c) => c.kind), bad: !!s.milestones.badEnding, gs: s.gameState }
        : null
    }, null, 12000, 'stop cinematic')
  } catch { bStop = null }
  await setSpeed(0)
  await sleep(1500)
  await shot('B-stop')
  check('B1 stop-cinematic', !!bStop && bStop.v.chapter === 6 && bStop.v.stopped && bStop.v.queue.length === 0 && !bStop.v.bad, bStop?.v ?? null)

  // 跳过 stop 过场（ESC）
  await page.keyboard.press('Escape')
  await sleep(500)
  let bAfterSkip = await st()
  if (bAfterSkip.cinematic) {
    // ESC 没命中（可能被别的监听拦截）：点击遮罩空白处
    await page.mouse.click(853, 120)
    await sleep(600)
    bAfterSkip = await st()
  }
  note('after stop skip', JSON.stringify({ cine: bAfterSkip.cinematic, gs: bAfterSkip.gs, chapter: bAfterSkip.chapter, stopped: bAfterSkip.stopped, choice: bAfterSkip.choice }))
  check('B2 stop-cinematic-ends', bAfterSkip.cinematic === null && bAfterSkip.gs === 'FPS_ACTIVE', { cine: bAfterSkip.cinematic, gs: bAfterSkip.gs, owner: bAfterSkip.owner })

  const choicePanel = page.locator('[data-testid="choice-panel"]')
  let bPanelVis = false
  try { await choicePanel.waitFor({ state: 'visible', timeout: 5000 }); bPanelVis = true } catch { bPanelVis = false }
  const bPanelText = bPanelVis ? await choicePanel.innerText().catch(() => '') : ''
  await sleep(500)
  if (bPanelVis) await shot('B-choice')
  report.raw.bPanel = { vis: bPanelVis, text: bPanelText.replace(/\s+/g, ' ').slice(0, 160) }
  check('B3 choice-panel-visible', bPanelVis && /停转窗口/.test(bPanelText) && /保地下城/.test(bPanelText) && /保发动机/.test(bPanelText), { vis: bPanelVis, head: bPanelText.replace(/\s+/g, ' ').slice(0, 90) })

  // 选「保地下城」
  let bChoiceClick = 'none'
  if (bPanelVis) {
    try { await page.locator('[data-testid="choice-save-city"]').click({ timeout: 5000 }); bChoiceClick = 'pw' } catch { await page.evaluate(() => document.querySelector('[data-testid="choice-save-city"]')?.click()); bChoiceClick = 'eval' }
  }
  await sleep(1100)
  const bAfterChoice = await st()
  report.raw.bAfterChoice = bAfterChoice
  const panelGone = await page.evaluate(() => document.querySelectorAll('[data-testid="choice-panel"]').length === 0)
  const radioDom = await page.evaluate(() => /保地下城。阵列冷却降载/.test(document.body.innerText))
  note('after choice', JSON.stringify({ click: bChoiceClick, choice: bAfterChoice.choice, radio: bAfterChoice.radio, panelGone, radioDom }))
  if (bPanelVis) await shot('B-after-choice')
  check('B4 choice-applied', bAfterChoice.choice === 'save-city' && panelGone && !!bAfterChoice.radio && /保地下城/.test(bAfterChoice.radio.text), { click: bChoiceClick, choice: bAfterChoice.choice, radio: bAfterChoice.radio, panelGone, radioDom })
  // 永久性：再点另一个选项 / 再调一次 action 不应改变
  const bImmutable = await page.evaluate(() => {
    window.__game.getState().makeChoice('save-engines')
    return window.__game.getState().milestones.choice
  })
  check('B5 choice-permanent', bImmutable === 'save-city', { afterSecondCall: bImmutable })

  // ═══════════════ D 新家园结局（CH.10 → arrival → EndingPanel）═══════════════
  console.log('\n=== D 新家园结局 ===')
  await page.evaluate(() => {
    const s = window.__game.getState()
    window.__game.setState({
      speed: 0, planet: 'earth', starSystem: 'proxima', chapter: 10,
      missions: { done: ['c10-crew', 'c10-credits'], emergencyGranted: [] },
      milestones: { ...s.milestones, arrived: false, departed: true, stoppedRotation: true, globalIgnition: true, firstIgnition: true, badEnding: false, choice: 'save-city' },
      resources: { ...s.resources, crew: 88, credits: 9000 },
      eventsEnabled: false, activeEvents: [], eventWarnings: [],
      cinematic: null, cinematicQueue: [],
    })
  })
  await sleep(1200)
  await recStart()
  await setSpeed(4)
  let dArr = null
  try {
    dArr = await waitFor(() => {
      const s = window.__game.getState()
      return s.milestones.arrived || s.cinematic?.kind === 'arrival'
        ? { day: +s.day.toFixed(2), chapter: s.chapter, arrived: !!s.milestones.arrived, cine: s.cinematic?.kind ?? null, queue: s.cinematicQueue.map((c) => c.kind), gs: s.gameState }
        : null
    }, null, 10000, 'arrival')
  } catch { dArr = null }
  await setSpeed(0)
  await sleep(1300)
  await shot('D-arrival')
  check('D1 arrival-cinematic', !!dArr && dArr.v.arrived && dArr.v.cine === 'arrival', dArr?.v ?? null)

  // 跳过 arrival 过场（ESC / 点击遮罩）
  await page.keyboard.press('Escape')
  await sleep(500)
  let dAfterSkip = await st()
  if (dAfterSkip.cinematic) {
    await page.mouse.click(853, 120)
    await sleep(600)
    dAfterSkip = await st()
  }
  const endingPanel = page.locator('[data-testid="ending-panel"]')
  let endingVis = false
  try { await endingPanel.waitFor({ state: 'visible', timeout: 5000 }); endingVis = true } catch { endingVis = false }
  const endingText = endingVis ? await endingPanel.innerText().catch(() => '') : ''
  await sleep(600)
  if (endingVis) await shot('D-ending')
  report.raw.dEnding = { vis: endingVis, text: endingText.replace(/\s+/g, ' ').slice(0, 260), afterSkip: { cine: dAfterSkip.cinematic, gs: dAfterSkip.gs, arrived: dAfterSkip.arrived } }
  check('D2 ending-panel-visible', endingVis && /新家园纪元/.test(endingText) && /继续经营/.test(endingText) && /远征天数/.test(endingText), { vis: endingVis, head: endingText.replace(/\s+/g, ' ').slice(0, 100), afterSkip: report.raw.dEnding.afterSkip })

  // 继续经营：面板收起、arrived 保留、时间可继续推进
  let dContinue = null
  if (endingVis) {
    try { await endingPanel.locator('button', { hasText: '继续经营' }).click({ timeout: 4000 }); dContinue = 'pw' } catch { await page.evaluate(() => [...document.querySelectorAll('[data-testid="ending-panel"] button')].find((b) => b.textContent.includes('继续经营'))?.click()); dContinue = 'eval' }
    await sleep(900)
  }
  const dAfterCont = await st()
  const endingGone = await page.evaluate(() => document.querySelectorAll('[data-testid="ending-panel"]').length === 0)
  await setSpeed(4)
  await sleep(1600)
  const dDay2 = (await st()).day
  await setSpeed(0)
  const tlD = await recStop('D')
  note('timeline D:\n  ' + tlD.map((x) => `${x.day}d cine=${x.cine} queue=[${x.queue}] arrived=${x.arrived} ch=${x.chapter}`).join('\n  '))
  check('D3 ending-continue', !!dContinue && endingGone && dAfterCont.arrived === true && dDay2 > dAfterCont.day + 0.5, { click: dContinue, endingGone, arrived: dAfterCont.arrived, day: [dAfterCont.day, dDay2] })

  // ═══════════════ C 坏结局 + 回到停转前（全新战役，无方舟）═══════════════
  console.log('\n=== C 坏结局 + 回到停转前 ===')
  await page.evaluate(() => { window.__game.getState().startNewGame('campaign', 0) })
  await sleep(5500)
  const c0 = await st()
  note('c0', JSON.stringify({ gs: c0.gs, view: c0.view, planet: c0.planet, chapter: c0.chapter, facilities: c0.facilities, day: c0.day, cam: c0.cam, playerMode: c0.playerMode }))
  check('C0 fresh-campaign', c0.chapter === 1 && c0.planet === 'luna' && c0.gs === 'FPS_ACTIVE' && c0.eventsEnabled === true, { chapter: c0.chapter, planet: c0.planet, gs: c0.gs, eventsEnabled: c0.eventsEnabled })

  const readPrestop = () =>
    page.evaluate(() => {
      const raw = localStorage.getItem('earthgame-save-v2-prestop')
      const slot = localStorage.getItem('earthgame-save-v2-prestop-slot')
      if (!raw) return { exists: false, slot }
      const env = JSON.parse(raw)
      const p = env.payload
      return {
        exists: true, slot, savedAt: env.savedAt, day: +p.day.toFixed(2), chapter: p.chapter, thrust: +(+p.thrust).toFixed(2), speed: p.speed,
        done: p.missions?.done ?? [], stopped: !!p.milestones?.stoppedRotation, bad: !!p.milestones?.badEnding,
        steer: p.facilities.filter((f) => f.defId === 'earth_steering').length, ark: p.facilities.some((f) => f.defId === 'earth_ark'),
      }
    })

  // 造一个「CH.4 已完成、还差一步进 CH.5」的战役状态：1 座转向机 / 推力 0.8 / 无方舟 / day 41
  await page.evaluate(() => {
    const s = window.__game.getState()
    const def = window.__BUILDING_MAP['earth_steering']
    const steering = { uid: 'cj-steer-1', defId: 'earth_steering', planet: 'earth', gx: 2, gy: 0, level: 1, phase: def.phases, active: true }
    window.__game.setState({
      speed: 0, chapter: 4, thrust: 0.8, day: 41.0,
      facilities: [...s.facilities.filter((f) => f.defId !== 'earth_steering' && f.defId !== 'earth_ark'), steering],
      missions: { done: ['c4-dome', 'c4-elevator'], emergencyGranted: [] },
      milestones: { ...s.milestones, stoppedRotation: false, badEnding: false, choice: undefined },
      eventsEnabled: false, activeEvents: [], eventWarnings: [],
      cinematic: null, cinematicQueue: [],
    })
  })
  const preBefore = await readPrestop()
  note('prestop before crossing', JSON.stringify(preBefore))
  check('C0b no-prestop-before-ch5', preBefore.exists === false, preBefore)

  // 真实跨章：CH.4 → CH.5 的 tick 里由 advance 自动落检查点
  await recStart()
  await setSpeed(4)
  let cCross = null
  try {
    cCross = await waitFor(() => {
      const s = window.__game.getState()
      return s.chapter === 5 ? { day: +s.day.toFixed(2), chapter: s.chapter, cine: s.cinematic?.kind ?? null, done: s.missions.done } : null
    }, null, 8000, 'chapter 4->5 crossing')
  } catch { cCross = null }
  await setSpeed(0)
  await sleep(400)
  const preAnchor = await readPrestop()
  report.raw.cCross = { cross: cCross?.v ?? null, preAnchor }
  note('crossing', JSON.stringify(cCross?.v ?? null), '\nprestop anchor', JSON.stringify(preAnchor))
  check('C1 prestop-anchored-at-ch5-entry', !!cCross && preAnchor.exists === true && preAnchor.chapter === 5 && preAnchor.stopped === false && !preAnchor.done.includes('c5-steering') && !preAnchor.done.includes('c5-thrust') && preAnchor.steer === 1 && preAnchor.ark === false, { cross: cCross?.v ?? null, preAnchor })

  // 跳过 CH.5 章节横幅过场（chapter 过场 5.6s；ESC 跳过）
  let cAfterBanner = await st()
  if (cAfterBanner.cinematic) {
    await page.keyboard.press('Escape')
    await sleep(600)
    cAfterBanner = await st()
    if (cAfterBanner.cinematic) { await page.mouse.click(853, 120); await sleep(600); cAfterBanner = await st() }
  }
  note('after chapter banner skip', JSON.stringify({ cine: cAfterBanner.cinematic, gs: cAfterBanner.gs, chapter: cAfterBanner.chapter }))

  // 玩家一路补完 CH.5（无方舟）→ 下一 tick 停转 → 坏结局
  await page.evaluate(() => window.__game.setState({ missions: { done: ['c4-dome', 'c4-elevator', 'c5-steering', 'c5-thrust'], emergencyGranted: [] } }))
  await recStart()
  await setSpeed(4)
  let cStop = null
  try {
    cStop = await waitFor(() => {
      const s = window.__game.getState()
      return s.milestones.badEnding
        ? { day: +s.day.toFixed(2), chapter: s.chapter, stopped: !!s.milestones.stoppedRotation, cine: s.cinematic?.kind ?? null, queue: s.cinematicQueue.map((c) => c.kind), gs: s.gameState, speed: s.speed }
        : null
    }, null, 12000, 'badEnding flag')
    // 关键回归：停转后自动存档不得再覆盖检查点
    await sleep(5500)
  } catch { cStop = null }
  const preAfterBad = await readPrestop()
  report.raw.cStop = { stop: cStop?.v ?? null, preAfterBad }
  note('badEnding triggered', JSON.stringify(cStop?.v ?? null), '\nprestop after badEnd', JSON.stringify(preAfterBad))
  check('C2 badEnding-triggered', !!cStop && cStop.v.stopped && (cStop.v.cine === 'stop' || cStop.v.cine === 'badEnd') && cStop.v.queue.includes('badEnd'), cStop?.v ?? null)
  check('C2b checkpoint-not-overwritten', preAfterBad.exists === true && preAfterBad.savedAt === preAnchor.savedAt && preAfterBad.day === preAnchor.day && preAfterBad.done.includes('c5-thrust') === false, { anchorSavedAt: preAnchor.savedAt, nowSavedAt: preAfterBad.savedAt, nowDay: preAfterBad.day, nowDone: preAfterBad.done })

  // 等 stop 过场出现 → 跳过 → 进入 badEnd 终局屏
  const badScene = page.locator('[data-testid="bad-ending"]')
  let badVis = false
  try { await badScene.waitFor({ state: 'visible', timeout: 6000 }) } catch { /* 可能仍在 stop 过场 */ }
  if (await badScene.count() === 0) {
    await page.keyboard.press('Escape')
    await sleep(700)
    try { await badScene.waitFor({ state: 'visible', timeout: 6000 }) } catch { /* ignore */ }
  }
  badVis = await badScene.isVisible().catch(() => false)
  await sleep(1600)
  const cBad = await st()
  const cBadText = badVis ? await badScene.innerText().catch(() => '') : ''
  if (badVis) await shot('C-badend')
  report.raw.cBad = { ...cBad, text: cBadText.replace(/\s+/g, ' ').slice(0, 220) }
  note('bad scene', JSON.stringify({ badVis, cine: cBad.cinematic, gs: cBad.gs, speed: cBad.speed, chapter: cBad.chapter }))
  check('C3 bad-ending-screen', badVis && cBad.cinematic?.kind === 'badEnd' && /方舟未能开工/.test(cBadText) && /回到停转前/.test(cBadText) && /返回标题/.test(cBadText), { badVis, cine: cBad.cinematic, speed: cBad.speed, head: cBadText.replace(/\s+/g, ' ').slice(0, 80) })
  check('C4 bad-ending-freezes-time', cBad.speed === 0 && cBad.gs === 'CINEMATIC', { speed: cBad.speed, gs: cBad.gs })

  // 终局锁定：ESC / 点击背景不应关闭
  await page.keyboard.press('Escape')
  await page.mouse.click(853, 90)
  await sleep(900)
  const cStill = { vis: await badScene.isVisible().catch(() => false), cine: (await st()).cinematic?.kind ?? null }
  check('C5 bad-ending-terminal-locked', cStill.vis && cStill.cine === 'badEnd', cStill)

  // 点击「↺ 回到停转前」→ 检查点恢复（CH.5 起点，不再立刻再次停转）
  let cRetryClick = 'none'
  try { await badScene.locator('button', { hasText: '回到停转前' }).click({ timeout: 5000 }); cRetryClick = 'pw' } catch { await page.evaluate(() => [...document.querySelectorAll('[data-testid="bad-ending"] button')].find((b) => b.textContent.includes('回到停转前'))?.click()); cRetryClick = 'eval' }
  await sleep(1500)
  const cRest = await st()
  const badGone = await page.evaluate(() => document.querySelectorAll('[data-testid="bad-ending"]').length === 0)
  const cRestFac = await page.evaluate(() => {
    const s = window.__game.getState()
    return { steer: s.facilities.filter((f) => f.defId === 'earth_steering').map((f) => f.uid), ark: s.facilities.some((f) => f.defId === 'earth_ark'), done: s.missions.done, c5Done: s.missions.done.filter((x) => x.startsWith('c5-')) }
  })
  report.raw.cRetry = { ...cRest, badGone, fac: cRestFac, click: cRetryClick }
  await shot('C-restored')
  note('restored', JSON.stringify({ click: cRetryClick, day: cRest.day, chapter: cRest.chapter, stopped: cRest.stopped, bad: cRest.badEnding, speed: cRest.speed, gs: cRest.gs, view: cRest.view, badGone, fac: cRestFac, log0: cRest.log0 }))
  check('C6 retry-prestop-restores', cRetryClick !== 'none' && cRest.started !== false && cRest.chapter === 5 && cRest.stopped === false && cRest.badEnding === false && cRest.speed === 1 && cRest.gs === 'FPS_ACTIVE' && cRest.view === 'game' && badGone && cRestFac.steer.includes('cj-steer-1') && cRestFac.ark === false && cRestFac.c5Done.length === 0, { click: cRetryClick, day: cRest.day, chapter: cRest.chapter, stopped: cRest.stopped, bad: cRest.badEnding, speed: cRest.speed, gs: cRest.gs, view: cRest.view, badGone, fac: cRestFac })

  // 恢复后继续跑 2.5s：不应立刻再次停转/坏结局
  await sleep(2500)
  const cRest2 = await st()
  const tlC = await recStop('C')
  note('timeline C:\n  ' + tlC.map((x) => `${x.day}d ch=${x.chapter} stopped=${x.stopped} bad=${x.bad} cine=${x.cine} queue=[${x.queue}]`).join('\n  '))
  check('C7 restored-timeline-stable', cRest2.stopped === false && cRest2.badEnding === false && cRest2.cinematic === null && cRest2.chapter === 5 && cRest2.day > cRest.day + 0.5, { day: [cRest.day, cRest2.day], chapter: cRest2.chapter, stopped: cRest2.stopped, bad: cRest2.badEnding, cine: cRest2.cinematic })

  // ═══════════════ E 太空电梯乘梯（地球轨道 → 乘梯 → 跳过 → 抵达空间站）═══════════════
  console.log('\n=== E 太空电梯乘梯 ===')
  await page.evaluate(() => {
    const s = window.__game.getState()
    const def = window.__BUILDING_MAP['earth_elevator']
    const elev = { uid: 'cj-elev', defId: 'earth_elevator', planet: 'earth', gx: 0, gy: 0, level: 1, phase: def.phases, active: true }
    window.__game.setState({
      speed: 0, planet: 'earth', view: 'game', playerMode: false, cameraMode: 'ORBIT', gameState: 'FPS_ACTIVE', chapter: 7,
      facilities: [...s.facilities.filter((f) => f.defId !== 'earth_elevator'), elev],
      eventsEnabled: false, activeEvents: [], eventWarnings: [], cinematic: null, cinematicQueue: [], elevatorRide: false,
    })
  })
  await sleep(6500)
  const eBtn = await page.evaluate(() => {
    const b = [...document.querySelectorAll('button')].find((x) => (x.textContent || '').includes('乘坐太空电梯'))
    if (!b) return null
    const r = b.getBoundingClientRect()
    return { text: (b.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 48), w: Math.round(r.width), h: Math.round(r.height), vis: b.getClientRects().length > 0 && r.width > 20 && r.height > 10, bodyWalk: document.body.classList.contains('walk-mode') }
  })
  report.raw.eBtn = eBtn
  await shot('E-earth-orbit')
  note('elevator btn', JSON.stringify(eBtn))
  check('E1 elevator-button', !!eBtn && eBtn.vis, eBtn)

  let eStart = null
  if (eBtn) {
    try { await btnByText('乘坐太空电梯').click({ timeout: 6000 }) } catch { await page.evaluate(() => [...document.querySelectorAll('button')].find((x) => (x.textContent || '').includes('乘坐太空电梯'))?.click()) }
    try { eStart = await waitFor(() => window.__game.getState().elevatorRide === true, null, 3000, 'ride start') } catch { eStart = null }
    await sleep(4500)
    const eMid = await page.evaluate(() => {
      const s = window.__game.getState()
      const t = document.body.innerText
      return { ride: s.elevatorRide, hasHud: /ORBITAL ELEVATOR|CLIMBER TELEMETRY/.test(t), hasSkip: [...document.querySelectorAll('button')].some((b) => b.textContent?.trim() === '跳过'), alt: (t.match(/([\d,]+)\s*km/) || [])[1] ?? null, gs: s.gameState, owner: s.inputOwner }
    })
    report.raw.eMid = eMid
    await shot('E-ride-mid')
    note('ride mid', JSON.stringify(eMid))
    check('E2 ride-hud', !!eStart && eMid.ride === true && eMid.hasHud && eMid.hasSkip, { start: !!eStart, ...eMid })
    // 跳过 → 收尾切空间站（精确匹配，避免 hasText 子串命中隐藏的其它按钮）
    let skipVia = 'none'
    try { await page.locator('button', { hasText: /^跳过$/ }).first().click({ timeout: 5000 }); skipVia = 'pw' } catch { await page.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.textContent?.trim() === '跳过')?.click()); skipVia = 'eval' }
    try { await waitFor(() => { const s = window.__game.getState(); return s.view === 'station' && s.elevatorRide === false && s.gameState === 'FPS_ACTIVE' }, null, 8000, 'station after ride') } catch { /* checked below */ }
    await sleep(2500)
    const eEnd = await st()
    report.raw.eEnd = eEnd
    await shot('E-after-ride')
    note('after ride', JSON.stringify({ skipVia, view: eEnd.view, ride: eEnd.ride, gs: eEnd.gs, playerMode: eEnd.playerMode, cam: eEnd.cam, owner: eEnd.owner, canvas: eEnd.canvas }))
    check('E3 ride-finishes-into-station', skipVia !== 'none' && eEnd.ride === false && eEnd.view === 'station' && eEnd.gs === 'FPS_ACTIVE' && eEnd.playerMode === true, { skipVia, view: eEnd.view, ride: eEnd.ride, gs: eEnd.gs, playerMode: eEnd.playerMode, cam: eEnd.cam })
  }
} catch (e) {
  abortReason = String(e?.stack || e).slice(0, 600)
  console.log('ABORT │', abortReason)
}

report.errors = errors.slice(0, 30)
report.failed = failed
report.aborted = abortReason
report.total = report.checks.length
writeFileSync(path.join(OUT, `${TAG}-report.json`), JSON.stringify(report, null, 1))
console.log(`\nSUMMARY tag=${TAG} total=${report.total} failed=${failed} errors=${errors.length} aborted=${!!abortReason}`)
if (errors.length) console.log('ERRORS:\n  ' + errors.slice(0, 10).join('\n  '))
await browser.close()
stopServer()
process.exitCode = failed > 0 || errors.length > 0 || abortReason ? 1 : 0
