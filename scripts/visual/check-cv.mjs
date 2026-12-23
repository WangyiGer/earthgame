#!/usr/bin/env node
/**
 * 阶段 CV · 跨会话状态一致性与检查点重试闭环专项无头门禁（check-cv.mjs）
 * ---------------------------------------------------------------------------
 * 在生产构建产物（vite preview → dist）上用系统 Edge 无头浏览器验证阶段 CV：
 *   V1 注入飞行/电梯/相机过渡中返回标题的残留现场 → 真实点击「返回标题」：
 *      SessionState 瞬态全部归位干净基线；再真实点击标题屏「继续存档」：
 *      转移遮罩 travel-overlay 不复活、inputOwner 归还玩家（非 none/cinematic/ship）、无建造幽灵；
 *   V2 真实键盘 ESC 打开暂停菜单，设置 PAUSED 零推进的独特 day → 真实点击「返回标题」：
 *      点击前未落盘的最新进度已自动兜底写入磁盘正式槽（PAUSED 下时间冻结，可精确核对 day）；
 *   V3 非 0 槽（槽 2）进入 CH.5 锚定本槽 prestop → 触发坏结局终局屏驻留（跨 5s 自动存档入盘）→
 *      真实点击「↺ 回到停转前」恢复 CH.5 检查点 → 跨 2 个完整 5s 自动存档周期验证时间线稳定推进、
 *      无坏结局回冲、activeSlot 保持 2、槽 0 原档完全未被串扰；
 *   V4 真实 store 并发连发 loadSlot(0) 后立刻 loadSlot(2)，最终内存与画面停在最后选择的槽 2；
 *   V5 全流程 console error / pageerror 为 0。
 *
 * 用法：node scripts/visual/check-cv.mjs [--port=4188] [--url=http://127.0.0.1:4188]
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
const PORT = Number(argv.port ?? 4188)
const EXTERNAL_URL = argv.url ? String(argv.url).replace(/\/$/, '') : null
const BASE = EXTERNAL_URL ?? `http://127.0.0.1:${PORT}`
const OUT = path.resolve(ROOT, String(argv.out ?? 'screenshots/cv-optimize'))
mkdirSync(OUT, { recursive: true })

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const report = { at: new Date().toISOString(), base: BASE, checks: [], errors: [], pageErrors: [], ok: false }
function check(name, ok, detail) {
  report.checks.push({ name, ok: !!ok, detail })
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail !== undefined ? ' ' + JSON.stringify(detail).slice(0, 300) : ''}`)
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
const PRESTOP_KEY = (slot) => (slot === 0 ? 'earthgame-save-v2-prestop' : `earthgame-save-v2-prestop-${slot}`)

async function readDiskSlot(page, slot) {
  return page.evaluate((k) => {
    const raw = localStorage.getItem(k)
    if (!raw) return null
    try {
      const env = JSON.parse(raw)
      return {
        day: env?.payload?.day ?? null,
        chapter: env?.payload?.chapter ?? null,
        badEnding: !!env?.payload?.milestones?.badEnding,
        savedAt: env?.savedAt ?? null,
      }
    } catch {
      return null
    }
  }, SLOT_KEY(slot))
}

function readTransientState() {
  const s = window.__game.getState()
  return {
    started: s.started,
    activeSlot: s.activeSlot,
    day: s.day,
    chapter: s.chapter,
    speed: s.speed,
    gameState: s.gameState,
    inputOwner: s.inputOwner,
    cameraMode: s.cameraMode,
    cameraTransitionTo: s.cameraTransitionTo,
    orbitControlsEnabled: s.orbitControlsEnabled,
    travel: s.travel,
    elevatorRide: s.elevatorRide,
    moonFlight: s.moonFlight,
    holoPanelOpen: s.holoPanelOpen,
    doorsCount: Object.keys(s.doors || {}).length,
    buildGhostIsNull: s.buildGhost === null,
    cinematicCamera: s.cinematicCamera,
    cinematicPhase: s.cinematicPhase,
    playerPrompt: s.playerPrompt,
    badEnding: !!s.milestones?.badEnding,
    stoppedRotation: !!s.milestones?.stoppedRotation,
  }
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
  globalThis.__cvPage = page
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
  await sleep(2500)

  // ── V1：过渡/飞行途中返回标题 → 继续存档，不残留键鼠锁与转移遮罩 ──
  await page.evaluate(() => {
    window.__game.setState({ gameState: 'PAUSED' })
    window.__game.setState({
      cameraMode: 'TRANSITION',
      cameraTransitionTo: 'WALK',
      orbitControlsEnabled: false,
      preSeatMode: 'WALK',
      preWalkPose: { position: [5, 2, 5], quaternion: [0, 0, 0, 1] },
      travel: 'luna-station',
      elevatorRide: true,
      moonFlight: true,
      holoPanelOpen: true,
      doors: { airlock_main: true },
      buildGhost: { defId: 'luna_reactor', gx: 3, gy: 3 },
      playerPrompt: '模拟上一局交互残留',
      cinematicCamera: true,
      cinematicPhase: 2,
      cinematicReturn: 'MACRO',
    })
  })
  await page.locator('[data-testid="pause-overlay"]').waitFor({ state: 'visible', timeout: 20_000 })
  await page.locator('[data-testid="travel-overlay"]').waitFor({ state: 'visible', timeout: 20_000 })
  const dirtyBefore = await page.evaluate(readTransientState)
  check('V1a 前置现场注入成功（过渡/飞行/电梯/转移/全息台残留均在内存中）', dirtyBefore.travel === 'luna-station' && dirtyBefore.cameraMode === 'TRANSITION' && dirtyBefore.elevatorRide === true, { cameraMode: dirtyBefore.cameraMode, travel: dirtyBefore.travel, elevatorRide: dirtyBefore.elevatorRide })

  await page.locator('[data-testid="pause-back-title"]').click({ timeout: 60_000 })
  await page.waitForFunction(() => window.__game.getState().started === false, null, { timeout: 60_000 })
  await sleep(800)
  const afterTitle = await page.evaluate(readTransientState)
  check(
    'V1b backToTitle 清空全部跨会话瞬态（travel/elevatorRide/moonFlight/cameraMode/transitionTo/doors/holoPanel 等）',
    afterTitle.started === false &&
      afterTitle.travel === null &&
      afterTitle.elevatorRide === false &&
      afterTitle.moonFlight === false &&
      afterTitle.cameraMode === 'ORBIT' &&
      afterTitle.cameraTransitionTo === null &&
      afterTitle.orbitControlsEnabled === true &&
      afterTitle.holoPanelOpen === false &&
      afterTitle.doorsCount === 0 &&
      afterTitle.buildGhostIsNull &&
      afterTitle.cinematicCamera === false &&
      afterTitle.playerPrompt === null,
    afterTitle,
  )
  await shot(page, 'cv-01-returned-to-title-clean.png')

  const continueBtn = page.locator('button:not([disabled])', { hasText: '继续存档' }).first()
  await continueBtn.waitFor({ state: 'visible', timeout: 30_000 })
  await continueBtn.click({ timeout: 60_000 })
  await page.waitForFunction(() => window.__game.getState().started === true, null, { timeout: 60_000 })
  await sleep(2200)
  const afterContinue = await page.evaluate(() => {
    const s = window.__game.getState()
    return {
      started: s.started,
      gameState: s.gameState,
      inputOwner: s.inputOwner,
      cameraMode: s.cameraMode,
      cameraTransitionTo: s.cameraTransitionTo,
      travel: s.travel,
      elevatorRide: s.elevatorRide,
      travelOverlayInDom: !!document.querySelector('[data-testid="travel-overlay"]'),
      bootOverlayInDom: !!document.querySelector('[data-testid="boot-overlay"]'),
      buildGhostIsNull: s.buildGhost === null,
    }
  })
  check(
    'V1c 继续存档后键鼠所有权归还玩家（player/walk 而非 none/cinematic），转移遮罩与建造幽灵不复活',
    afterContinue.started === true &&
      afterContinue.travel === null &&
      afterContinue.elevatorRide === false &&
      afterContinue.cameraMode !== 'TRANSITION' &&
      (afterContinue.inputOwner === 'player' || afterContinue.inputOwner === 'walk') &&
      afterContinue.travelOverlayInDom === false &&
      afterContinue.buildGhostIsNull,
    afterContinue,
  )
  check('V1c-ui 继续存档后启动遮罩 BootOverlay 已彻底卸载（无首帧探针 ref 残留导致的 13% 永久卡死）', afterContinue.bootOverlayInDom === false, { bootOverlayInDom: afterContinue.bootOverlayInDom })
  await shot(page, 'cv-02-continued-clean-no-travel-overlay.png')

  // ── V2：真实 ESC 暂停 → 设置未落盘独特 day → 点「返回标题」自动兜底保存 ──
  await page.evaluate(() => {
    window.__game.setState({ gameState: 'FPS_ACTIVE' })
    window.__game.getState().setSpeed(1)
  })
  await page.keyboard.press('Escape')
  await page.waitForFunction(() => window.__game.getState().gameState === 'PAUSED' && !!document.querySelector('[data-testid="pause-overlay"]'), null, { timeout: 15_000 })
  const targetSlotV2 = await page.evaluate(() => window.__game.getState().activeSlot)
  const uniqueDay = 58.375
  await page.evaluate((d) => window.__game.setState({ day: d }), uniqueDay)
  const diskBeforeLeave = await readDiskSlot(page, targetSlotV2)
  check('V2a 暂停设置未落盘进度后、点击返回标题前，磁盘仍为旧进度（确保不是提前写入的假阳性）', diskBeforeLeave !== null && Math.abs(diskBeforeLeave.day - uniqueDay) > 5, { diskBeforeLeave, uniqueDay })

  await page.locator('[data-testid="pause-back-title"]').click({ timeout: 60_000 })
  await page.waitForFunction(() => window.__game.getState().started === false, null, { timeout: 60_000 })
  const diskAfterLeave = await readDiskSlot(page, targetSlotV2)
  check('V2b 点击「返回标题」自动兜底保存：点击前未落盘进度已精确写入正式槽（PAUSED 下 day 零漂移）', diskAfterLeave !== null && Math.abs(diskAfterLeave.day - uniqueDay) < 1e-6, { diskAfterLeave, uniqueDay })

  // ── V3：非 0 槽（槽 2）CH.5 检查点 → 坏结局 → 真实点击「回到停转前」→ 跨两个自动存档周期稳定 ──
  await page.evaluate(() => {
    window.__game.getState().startNewGame('campaign', 2)
  })
  await sleep(500) // 等 startNewGame 内部 clearPrestop(2) 落盘完成，避免清掉新检查点
  // 阶段 CV 实拍致命竞态回归：同步 startNewGame 进局（非异步 continueGame）也必须正常打首帧并卸载 BootOverlay
  const bootGoneAfterSyncStart = await page
    .waitForFunction(() => !document.querySelector('[data-testid="boot-overlay"]'), null, { timeout: 30_000 })
    .then(() => true, () => false)
  check('V3-boot 同步 startNewGame 进局后 BootOverlay 在 30s 内完成首帧并彻底卸载（不卡 13% 遮罩）', bootGoneAfterSyncStart === true, { bootGoneAfterSyncStart })
  await page.evaluate(() => {
    const s = window.__game.getState()
    window.__game.setState({
      chapter: 5,
      day: 41,
      speed: 1,
      mode: 'campaign',
      gameState: 'FPS_ACTIVE',
      milestones: { ...s.milestones, stoppedRotation: false, badEnding: false },
    })
  })
  const savedCh5 = await page.evaluate(() => window.__game.getState().save(2))
  await page.waitForFunction((k) => !!localStorage.getItem(k), PRESTOP_KEY(2), { timeout: 10_000 })
  check('V3a 槽 2 CH.5 检查点锚定成功（写槽 2 专属 prestop 键，activeSlot=2）', savedCh5 === true, { savedCh5, hasPrestop2: await page.evaluate((k) => !!localStorage.getItem(k), PRESTOP_KEY(2)) })

  // 触发坏结局并清空 cinematic 走终局驻留分支（speed 由 BadEndScene 自动锁 0）
  await page.evaluate(() => {
    const s = window.__game.getState()
    window.__game.setState({
      chapter: 6,
      day: 59,
      cinematic: null,
      milestones: { ...s.milestones, stoppedRotation: true, badEnding: true },
    })
  })
  await page.locator('[data-testid="bad-ending"]').waitFor({ state: 'visible', timeout: 30_000 })
  await sleep(1200)
  await shot(page, 'cv-03-bad-ending-checkpoint-entry.png')

  // 等 >5s 让自动存档把坏结局写入槽 2 主档（证明测试覆盖了「主档已变坏结局档」的最坏情况）
  await sleep(5800)
  const slot2DiskBad = await readDiskSlot(page, 2)
  check('V3b 坏结局驻留期间 5s 自动存档照常把坏结局快照写入槽 2 主档（真实最坏场景）', slot2DiskBad !== null && slot2DiskBad.badEnding === true && slot2DiskBad.chapter === 6, slot2DiskBad)

  await page.locator('[data-testid="bad-ending"] button', { hasText: '回到停转前' }).click({ timeout: 60_000 })
  await page.waitForFunction(
    () => {
      const s = window.__game.getState()
      return !document.querySelector('[data-testid="bad-ending"]') && s.started === true && s.chapter === 5 && !s.milestones.badEnding
    },
    null,
    { timeout: 60_000 },
  )
  await sleep(1200)
  const restoredNow = await page.evaluate(readTransientState)
  check(
    'V3c 点击「回到停转前」恢复槽 2 CH.5 检查点：badEnding/stoppedRotation 清零、speed=1、activeSlot 保持 2',
    restoredNow.chapter === 5 &&
      restoredNow.badEnding === false &&
      restoredNow.stoppedRotation === false &&
      restoredNow.speed === 1 &&
      restoredNow.activeSlot === 2 &&
      restoredNow.day >= 40.5 &&
      restoredNow.day < 44 &&
      (restoredNow.inputOwner === 'player' || restoredNow.inputOwner === 'walk'),
    restoredNow,
  )

  // 跨两个完整 5 秒自动存档周期，检验时间线稳定推进且恢复后的存档正常落盘、不回冲
  await sleep(11_000)
  const stableAfter = await page.evaluate(() => {
    const s = window.__game.getState()
    const raw2 = localStorage.getItem('earthgame-save-v2-slot2')
    const env2 = raw2 ? JSON.parse(raw2) : null
    return {
      memDay: s.day,
      memChapter: s.chapter,
      memBad: !!s.milestones.badEnding,
      memStopped: !!s.milestones.stoppedRotation,
      activeSlot: s.activeSlot,
      inputOwner: s.inputOwner,
      diskDay: env2?.payload?.day ?? null,
      diskChapter: env2?.payload?.chapter ?? null,
      diskBad: !!env2?.payload?.milestones?.badEnding,
      travelOverlayInDom: !!document.querySelector('[data-testid="travel-overlay"]'),
      badEndingInDom: !!document.querySelector('[data-testid="bad-ending"]'),
      bootOverlayInDom: !!document.querySelector('[data-testid="boot-overlay"]'),
      cameraMode: s.cameraMode,
    }
  })
  check(
    'V3d 恢复后跨 11 秒（2 个完整自动存档周期）时间线持续前进、坏结局不复发、磁盘槽 2 同步正常落盘',
    // 无头软件渲染下长帧受 stepSimClock 单帧 8 步（1.0 游戏天）防雪崩截断影响，
    // 11s 墙钟可能恰好推进 1.0 游戏天；断言 +0.5（4 量子）即可严格抓停摆/回冲且不被长帧截断误伤。
    stableAfter.memDay > restoredNow.day + 0.5 &&
      stableAfter.memChapter === 5 &&
      stableAfter.memBad === false &&
      stableAfter.memStopped === false &&
      stableAfter.activeSlot === 2 &&
      stableAfter.diskBad === false &&
      stableAfter.diskChapter === 5 &&
      typeof stableAfter.diskDay === 'number' &&
      stableAfter.diskDay > 40.5 &&
      stableAfter.badEndingInDom === false &&
      stableAfter.travelOverlayInDom === false &&
      stableAfter.bootOverlayInDom === false,
    { restoredDay: restoredNow.day, ...stableAfter },
  )

  // 视觉层防重叠硬断言（修复 cv-04 首轮实拍暴露的「非 WALK 模式重复告警 + top-[132px] 压住停转窗口文字」）
  const hudOverlapProbe = await page.evaluate(() => {
    const compactList = Array.from(document.querySelectorAll('[data-testid="facility-alerts-compact"]'))
    const warn = document.querySelector('[data-testid="stop-window-warning"]')
    let warnCleanByPoint = null
    if (warn) {
      const r = warn.getBoundingClientRect()
      const pts = [
        [r.left + Math.min(80, r.width * 0.25), r.top + r.height / 2],
        [r.left + r.width * 0.5, r.top + r.height / 2],
        [r.left + r.width * 0.8, r.top + r.height * 0.4],
      ]
      warnCleanByPoint = pts.every(([x, y]) => {
        const top = document.elementsFromPoint(x, y)[0]
        return !!top && !!top.closest('[data-testid="stop-window-warning"]')
      })
    }
    return {
      cameraMode: window.__game.getState().cameraMode,
      bodyWalkHidden: document.body.classList.contains('walk-mode') || document.body.classList.contains('body-walk-mode'),
      compactCount: compactList.length,
      warnPresent: !!warn,
      warnCleanByPoint,
    }
  })
  check(
    'V3d-ui 非 WALK 模式下无 compact 告警重复挂载，停转窗口预警文本命中测试干净无压字，启动遮罩已消失',
    hudOverlapProbe.cameraMode !== 'WALK' &&
      hudOverlapProbe.bodyWalkHidden === false &&
      hudOverlapProbe.compactCount === 0 &&
      hudOverlapProbe.warnPresent === true &&
      hudOverlapProbe.warnCleanByPoint === true &&
      stableAfter.bootOverlayInDom === false,
    hudOverlapProbe,
  )
  await shot(page, 'cv-04-prestop-restored-stable-play.png')

  const slot0AfterSlot2Retry = await readDiskSlot(page, 0)
  check('V3e 槽 2 坏结局与检查点重试全程未污染槽 0 主档（槽 0 仍为 V2 保存的第 58.375 天）', slot0AfterSlot2Retry !== null && Math.abs(slot0AfterSlot2Retry.day - uniqueDay) < 1e-6 && slot0AfterSlot2Retry.badEnding === false, { slot0AfterSlot2Retry, uniqueDay })

  // ── V4：真实 store 并发连发 loadSlot(0) 再 loadSlot(2)，最终停在最后发起的槽 2 ──
  const concurrentResult = await page.evaluate(async () => {
    const r1 = window.__game.getState().loadSlot(0)
    const r2 = window.__game.getState().loadSlot(2)
    const [ok0, ok2] = await Promise.all([r1, r2])
    const s = window.__game.getState()
    return { ok0, ok2, activeSlot: s.activeSlot, day: s.day, chapter: s.chapter, inputOwner: s.inputOwner }
  })
  check(
    'V4 并发连点载入槽 0 再槽 2：后发者槽 2 胜出（不被槽 0 慢返回覆盖），activeSlot=2 且输入归属正常',
    concurrentResult.ok2 === true &&
      concurrentResult.ok0 === false &&
      concurrentResult.activeSlot === 2 &&
      concurrentResult.chapter === 5 &&
      Math.abs(concurrentResult.day - uniqueDay) > 5 &&
      (concurrentResult.inputOwner === 'player' || concurrentResult.inputOwner === 'walk'),
    concurrentResult,
  )

  // 字幕叠字防回归：连续 5 次 70ms 快切台词，全程 MutationObserver 观测 DOM 内同位置字幕节点并发数恒 ≤ 1
  const radioProbe = await page.evaluate(async () => {
    const sel = '[data-radio-line="1"]'
    let maxConcurrent = document.querySelectorAll(sel).length
    const obs = new MutationObserver(() => {
      maxConcurrent = Math.max(maxConcurrent, document.querySelectorAll(sel).length)
    })
    obs.observe(document.body, { childList: true, subtree: true })
    for (let i = 0; i < 5; i += 1) {
      window.__game.setState({ radio: { speaker: 'CHEN', text: `CV叠字回归台词_${i}`, at: Date.now() + i } })
      await new Promise((r) => setTimeout(r, 70))
      maxConcurrent = Math.max(maxConcurrent, document.querySelectorAll(sel).length)
    }
    await new Promise((r) => setTimeout(r, 2400))
    obs.disconnect()
    return { maxConcurrent, finalCount: document.querySelectorAll(sel).length }
  })
  check('V5c 电台字幕连续快切全程 DOM 并发字幕节点恒 ≤ 1（AnimatePresence mode="wait" 无同坐标叠字重影）', radioProbe.maxConcurrent <= 1 && radioProbe.finalCount <= 1, radioProbe)

  check('V5a 全流程页面异常（pageerror）为 0', report.pageErrors.length === 0, report.pageErrors)
  check('V5b 全流程控制台 error 为 0（favicon 除外）', report.errors.length === 0, report.errors)
} catch (err) {
  report.fatal = String(err?.stack || err).slice(0, 1500)
  console.error('FATAL', report.fatal)
  if (globalThis.__cvPage) {
    try {
      await globalThis.__cvPage.screenshot({ path: path.join(OUT, 'cv-fatal.png'), timeout: 15_000 }).catch(() => {})
      const snap = await globalThis.__cvPage.evaluate(() => {
        const s = window.__game?.getState()
        return {
          view: s?.view, gameState: s?.gameState, started: s?.started, cameraMode: s?.cameraMode,
          travel: s?.travel, elevatorRide: s?.elevatorRide, activeSlot: s?.activeSlot,
          day: s?.day, chapter: s?.chapter, badEnding: s?.milestones?.badEnding,
          inputOwner: s?.inputOwner,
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
  writeFileSync(path.join(OUT, 'cv-report.json'), JSON.stringify(report, null, 2), 'utf8')
  const passed = report.checks.filter((c) => c.ok).length
  console.log(`\nCV 门禁汇总：${passed}/${report.checks.length} 通过，总结果 ok=${report.ok}`)
}
process.exitCode = report.ok ? 0 : 1
