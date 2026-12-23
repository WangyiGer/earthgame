#!/usr/bin/env node
/**
 * 阶段 CS 玩家体验与资源完整性无头验收（系统 Edge + Playwright）：
 *   npm run test:settings            # 默认在 4173 自起 vite preview（已存在服务则复用且退出不杀）
 *   npm run test:settings -- --base=http://127.0.0.1:4173
 *
 * 断言范围：
 * 1) 右上角「设置 · 产量」入口有文字图标、可命中、不与 TopBar 重叠（回归 CR 右上角神秘空框）
 * 2) 小地图文字标签两两零重叠；电台字幕与左下小地图、右下行走按钮零重叠（回归 CR 左下遮挡）
 * 3) ESC 优先级：蓝图 ESC 只取消蓝图 → ESC 进 PAUSED → 暂停菜单「系统设置」置顶可交互、
 *    不穿透暂停层、不串开科技树 → 设置改值落盘 → ESC 回暂停菜单（保持 PAUSED）→ ESC 稳定不回弹
 * 4) 点击遮罩恢复锁定、「回暂停菜单」按钮、「继续游戏」按钮（统一 requestPointerResume）
 * 5) 音量 / 画质 / 标签持久化 localStorage、新开档保留画质、刷新后保留
 * 6) 科技树（systemOpen）与系统设置（settingsOpen）解耦，空间站视图也可打开系统设置
 * 7) CS-A 死资产隔离后 7 大视图 GLB/贴图加载零 HTTP >=400、零控制台报错、ModelResourceGuard 不触发
 */
import { chromium } from 'playwright'
import { mkdirSync, writeFileSync } from 'node:fs'
import { spawn, spawnSync } from 'node:child_process'
import path from 'node:path'

const ROOT = path.resolve(import.meta.dirname, '../..')
const argv = Object.fromEntries(
  process.argv.slice(2).map((arg) => {
    const m = arg.match(/^--([^=]+)=(.*)$/)
    return m ? [m[1], m[2]] : [arg.replace(/^--/, ''), true]
  }),
)
const PORT = Number(argv.port ?? 4173)
const BASE = String(argv.base ?? `http://127.0.0.1:${PORT}`).replace(/\/$/, '')
const OUT = path.resolve(ROOT, String(argv.out ?? 'screenshots/cs-optimize'))
mkdirSync(OUT, { recursive: true })
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

let startedByUs = false
let serverChild = null
async function isUp() {
  try {
    return (await fetch(BASE, { signal: AbortSignal.timeout(1500) })).ok
  } catch {
    return false
  }
}
async function ensureServer() {
  if (await isUp()) return
  const port = new URL(BASE).port || String(PORT)
  if (process.platform === 'win32') {
    const logFile = path.join(ROOT, '.tmp', `preview-test-settings-${port}.log`).replace(/\\/g, '/')
    mkdirSync(path.dirname(logFile), { recursive: true })
    const ps = `Start-Process -FilePath 'cmd.exe' -ArgumentList '/c npx vite preview --host 127.0.0.1 --port ${port} --strictPort > "${logFile}" 2>&1' -WindowStyle Hidden`
    spawnSync('powershell.exe', ['-NoProfile', '-Command', ps], { cwd: ROOT, stdio: 'ignore' })
  } else {
    serverChild = spawn(
      'npm',
      ['run', 'preview', '--', '--host', '127.0.0.1', '--port', port, '--strictPort'],
      { cwd: ROOT, stdio: 'ignore', detached: true },
    )
  }
  for (let i = 0; i < 60; i++) {
    await sleep(500)
    if (await isUp()) {
      startedByUs = true
      return
    }
  }
  throw new Error('preview server startup timeout: ' + BASE)
}
function stopServer() {
  if (!startedByUs) return
  startedByUs = false
  if (process.platform === 'win32') {
    const port = new URL(BASE).port
    const ps = `$c = Get-NetTCPConnection -LocalPort ${port} -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1; if ($c) { taskkill /PID $c.OwningProcess /T /F 2>$null | Out-Null }`
    spawnSync('powershell.exe', ['-NoProfile', '-Command', ps], { cwd: ROOT, stdio: 'ignore' })
  } else if (serverChild?.pid) {
    try {
      process.kill(-serverChild.pid)
    } catch {
      /* ignore */
    }
  }
}

const report = { checks: [], errors: [], httpErrors: [], shots: [], ok: false }
const check = (name, pass, detail) => {
  report.checks.push({ name, pass: !!pass, detail })
  console.log(
    `${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? '  ' + JSON.stringify(detail).slice(0, 260) : ''}`,
  )
}
const shot = async (page, name) => {
  const p = path.join(OUT, name)
  await page.screenshot({ path: p, timeout: 120_000 })
  report.shots.push(path.relative(ROOT, p).replace(/\\/g, '/'))
}
const attachCollectors = (page, label) => {
  page.on('pageerror', (e) => report.errors.push(`${label} PAGEERROR ${String(e.message).slice(0, 240)}`))
  page.on('console', (m) => {
    if (m.type() === 'error' && !/favicon/i.test(m.text()))
      report.errors.push(`${label} CONSOLE ${m.text().slice(0, 240)}`)
  })
  page.on('response', (res) => {
    const s = res.status()
    const u = res.url()
    if (s >= 400 && !/favicon/i.test(u)) report.httpErrors.push(`${label} HTTP ${s} ${u.slice(0, 180)}`)
  })
}

let browser
try {
  await ensureServer()
  browser = await chromium.launch({
    channel: 'msedge',
    headless: true,
    args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=d3d11', '--enable-unsafe-swiftshader'],
  })

  // ============ A 段：月面主链路 + CS-B 全部交互断言 ============
  const context = await browser.newContext({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 })
  const page = await context.newPage()
  attachCollectors(page, 'main')

  await page.goto(`${BASE}/?nolock`, { waitUntil: 'domcontentloaded', timeout: 180_000 })
  await page.waitForFunction(() => !!window.__game, null, { timeout: 120_000 })
  await page
    .locator('button:not([disabled])', { hasText: '开始远征' })
    .first()
    .waitFor({ state: 'visible', timeout: 150_000 })
  await page.locator('button:not([disabled])', { hasText: '开始远征' }).first().click({ timeout: 150_000 })
  await page.waitForFunction(() => window.__game?.getState().started === true, null, { timeout: 90_000 })
  await sleep(6000)

  const toggleInfo = await page.evaluate(() => {
    const btn = document.querySelector('[data-testid="system-panel-toggle"]')
    if (!btn) return null
    const r = btn.getBoundingClientRect()
    const topEl = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)
    const style = getComputedStyle(btn)
    return {
      text: btn.textContent?.trim(),
      rect: { x: r.x, y: r.y, w: r.width, h: r.height, right: r.right, bottom: r.bottom },
      visible: r.width > 40 && r.height > 20 && style.visibility !== 'hidden',
      hitInside: !!topEl && (btn === topEl || btn.contains(topEl)),
      topBarOverlap: (() => {
        const bars = Array.from(
          document.querySelectorAll('header, [data-testid*="topbar"], [class*="TopBar"]'),
        )
        for (const b of bars) {
          if (b.contains(btn)) continue
          const br = b.getBoundingClientRect()
          if (
            br.width > 400 &&
            Math.min(r.right, br.right) - Math.max(r.left, br.left) > 2 &&
            Math.min(r.bottom, br.bottom) - Math.max(r.top, br.top) > 2
          )
            return true
        }
        return false
      })(),
    }
  })
  check(
    '右上角设置入口有文字且可点击、不与 TopBar 重叠',
    toggleInfo &&
      toggleInfo.visible &&
      toggleInfo.text.includes('设置') &&
      toggleInfo.hitInside &&
      !toggleInfo.topBarOverlap,
    toggleInfo,
  )
  await shot(page, 'cs-01-luna-hud-settings-btn.png')

  const minimapOverlap = await page.evaluate(() => {
    const root = document.querySelector('[data-testid="luna-minimap"]')
    if (!root) return { found: false }
    const mapBox = root.querySelector('.relative.h-\\[260px\\]') || root.querySelector('.relative')
    const leaves = Array.from(mapBox.querySelectorAll('*')).filter((el) => {
      const txt = (el.textContent || '').trim()
      if (!txt) return false
      const hasDirectText = Array.from(el.childNodes).some(
        (n) => n.nodeType === 3 && n.textContent.trim().length > 0,
      )
      return hasDirectText && el.tagName !== 'BUTTON'
    })
    const boxes = leaves
      .map((el) => {
        const r = el.getBoundingClientRect()
        return { text: el.textContent.trim(), left: r.left, top: r.top, right: r.right, bottom: r.bottom }
      })
      .filter((b) => b.right - b.left > 4 && b.bottom - b.top > 4)
    const collisions = []
    for (let i = 0; i < boxes.length; i++) {
      for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i]
        const b = boxes[j]
        const w = Math.min(a.right, b.right) - Math.max(a.left, b.left)
        const h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)
        if (w > 1 && h > 1) collisions.push([a.text, b.text, Math.round(w * h)])
      }
    }
    const icons = Array.from(mapBox.querySelectorAll('[data-mm-icon]')).map((el) => {
      const r = el.getBoundingClientRect()
      return {
        id: el.getAttribute('data-mm-icon'),
        left: r.left,
        top: r.top,
        right: r.right,
        bottom: r.bottom,
      }
    })
    const iconCollisions = []
    for (const a of boxes) {
      for (const b of icons) {
        const w = Math.min(a.right, b.right) - Math.max(a.left, b.left)
        const h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)
        if (w > 0.5 && h > 0.5) iconCollisions.push([a.text, b.id, Math.round(w * h)])
      }
    }
    return {
      found: true,
      count: boxes.length,
      labels: boxes.map((b) => b.text),
      collisions,
      iconCount: icons.length,
      iconCollisions,
    }
  })
  check(
    '小地图可见文字标签两两零重叠',
    minimapOverlap.found && minimapOverlap.collisions.length === 0,
    minimapOverlap,
  )
  check(
    '小地图 6 个图标全部保留且文字不压任何图标',
    minimapOverlap.iconCount === 6 && minimapOverlap.iconCollisions.length === 0,
    { iconCount: minimapOverlap.iconCount, iconCollisions: minimapOverlap.iconCollisions },
  )

  await page.evaluate(() => {
    window.__game.setState({
      radio: {
        speaker: '地面联合指挥',
        role: '月面调度',
        text: '移山计划第二批物资已抵达环月轨道，所有基地工程组按计划推进第一阶段发动机并网。',
      },
    })
  })
  await sleep(1200)
  const radioRect = await page.evaluate(() => {
    const els = Array.from(document.querySelectorAll('div')).filter(
      (d) => d.textContent?.includes('· 电台') && d.className.includes('fixed'),
    )
    const box = els[0]?.getBoundingClientRect()
    const mm = document.querySelector('[data-testid="luna-minimap"]')?.getBoundingClientRect()
    if (!box) return null
    const overlap = (a, b) =>
      !!b &&
      Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 &&
      Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1
    const mmR = mm ? { left: mm.left, right: mm.right, top: mm.top, bottom: mm.bottom } : null
    const walkBtn = Array.from(document.querySelectorAll('button')).find(
      (b) =>
        /进入行走|俯瞰/.test(b.textContent || '') &&
        b.getBoundingClientRect().left > window.innerWidth - 400 &&
        b.getBoundingClientRect().top > window.innerHeight - 200,
    )
    const wb = walkBtn?.getBoundingClientRect()
    return {
      radio: { left: box.left, right: box.right, top: box.top, bottom: box.bottom },
      overlapsMinimap: overlap(box, mmR),
      overlapsWalkBtn: overlap(
        box,
        wb ? { left: wb.left, right: wb.right, top: wb.top, bottom: wb.bottom } : null,
      ),
      walkBtnFound: !!wb,
    }
  })
  check(
    '电台字幕与左下小地图、右下行走按钮均零重叠',
    radioRect && !radioRect.overlapsMinimap && !radioRect.overlapsWalkBtn,
    radioRect,
  )
  await shot(page, 'cs-02-radio-vs-minimap.png')
  await page.evaluate(() => window.__game.setState({ radio: null }))

  await page.evaluate(() =>
    window.__game.setState({
      cameraMode: 'ORBIT',
      gameState: 'FPS_ACTIVE',
      selectedUid: null,
      buildDefId: null,
      offlineReport: null,
    }),
  )
  await sleep(300)
  await page.evaluate(() => window.__game.setState({ buildDefId: 'probe-blueprint', gameState: 'FPS_BUILD' }))
  await sleep(200)
  await page.keyboard.press('Escape')
  await sleep(300)
  const s1 = await page.evaluate(() => ({
    gs: window.__game.getState().gameState,
    build: window.__game.getState().buildDefId,
    pauseEl: !!document.querySelector('[data-testid="pause-overlay"]'),
  }))
  check(
    '蓝图选择中按 ESC：只取消蓝图、不弹出暂停菜单',
    s1.build === null && s1.gs === 'FPS_ACTIVE' && !s1.pauseEl,
    s1,
  )

  await page.keyboard.press('Escape')
  await sleep(500)
  const s2 = await page.evaluate(() => ({
    gs: window.__game.getState().gameState,
    pauseEl: !!document.querySelector('[data-testid="pause-overlay"]'),
  }))
  check('无蓝图选中时按 ESC：正常进入 PAUSED 并显示暂停菜单', s2.gs === 'PAUSED' && s2.pauseEl, s2)
  await shot(page, 'cs-03-pause-menu.png')

  await page.locator('[data-testid="pause-settings"]').click({ timeout: 15_000 })
  await sleep(600)
  const s3 = await page.evaluate(() => {
    const st = window.__game.getState()
    const panel = document.querySelector('[data-testid="system-panel"]')
    const closeBtn =
      document.querySelector('[data-testid="system-panel-close"]') || panel?.querySelector('button')
    const r = closeBtn?.getBoundingClientRect()
    const topEl = r ? document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) : null
    return {
      settingsOpen: st.settingsOpen,
      systemOpen: st.systemOpen,
      gs: st.gameState,
      pauseHidden: !document.querySelector('[data-testid="pause-overlay"]'),
      panelPresent: !!panel,
      closeHitInside: !!(panel && topEl && panel.contains(topEl)),
    }
  })
  check(
    '暂停菜单点「系统设置」：面板置顶可交互、暂停层让位、不误开科技树、不恢复游戏',
    s3.settingsOpen &&
      !s3.systemOpen &&
      s3.gs === 'PAUSED' &&
      s3.pauseHidden &&
      s3.panelPresent &&
      s3.closeHitInside,
    s3,
  )
  await shot(page, 'cs-04-settings-from-pause.png')

  await page.locator('[data-testid="volume-slider"]').evaluate((el) => {
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
    setter.call(el, '0.3')
    el.dispatchEvent(new Event('input', { bubbles: true }))
    el.dispatchEvent(new Event('change', { bubbles: true }))
  })
  await sleep(300)
  await page.locator('[data-testid="fx-quality-low"]').click()
  await sleep(300)
  await page.locator('[data-testid="labels-toggle"]').click()
  await sleep(300)
  const prefsNow = await page.evaluate(() => ({
    volLS: localStorage.getItem('earthgame-audio-volume'),
    fxLS: localStorage.getItem('earthgame-fx-quality'),
    labLS: localStorage.getItem('earthgame-labels-enabled'),
    fxState: window.__game.getState().fxQuality,
    labState: window.__game.getState().labelsEnabled,
  }))
  check(
    '设置实时落盘 localStorage（音量/画质/标签）',
    Number(prefsNow.volLS) === 0.3 &&
      prefsNow.fxLS === 'low' &&
      prefsNow.labLS === '0' &&
      prefsNow.fxState === 'low' &&
      prefsNow.labState === false,
    prefsNow,
  )
  await shot(page, 'cs-05-settings-prefs-changed.png')

  await page.keyboard.press('Escape')
  await sleep(500)
  const s4 = await page.evaluate(() => ({
    settingsOpen: window.__game.getState().settingsOpen,
    gs: window.__game.getState().gameState,
    pauseBack: !!document.querySelector('[data-testid="pause-overlay"]'),
  }))
  check(
    '设置面板按 ESC：只关设置并回到暂停菜单（保持 PAUSED）',
    s4.settingsOpen === false && s4.gs === 'PAUSED' && s4.pauseBack,
    s4,
  )

  await page.keyboard.press('Escape')
  await sleep(900)
  const s5 = await page.evaluate(() => ({
    settingsOpen: window.__game.getState().settingsOpen,
    gs: window.__game.getState().gameState,
    pauseBack: !!document.querySelector('[data-testid="pause-overlay"]'),
  }))
  check(
    '暂停态按 ESC 保持 PAUSED 不回弹抖动（恢复走点击手势）',
    s5.settingsOpen === false && s5.gs === 'PAUSED' && s5.pauseBack,
    s5,
  )

  await page.locator('[data-testid="pause-overlay"]').click({ position: { x: 30, y: 30 }, timeout: 10_000 })
  await page.waitForFunction(() => window.__game.getState().gameState === 'FPS_ACTIVE', null, {
    timeout: 8000,
  })
  await sleep(500)
  const resumeClick = await page.evaluate(() => ({
    gs: window.__game.getState().gameState,
    pause: !!document.querySelector('[data-testid="pause-overlay"]'),
    locked: !!document.pointerLockElement,
  }))
  check(
    '点击暂停菜单画面可正常重新锁定鼠标并恢复 FPS_ACTIVE',
    resumeClick.gs === 'FPS_ACTIVE' && !resumeClick.pause && resumeClick.locked,
    resumeClick,
  )

  await page.keyboard.press('Escape')
  await sleep(500)
  // 暂停层 backdrop-blur 叠在软渲染 WebGL 画布上时 rAF 帧间隔大，force:true 跳过脆弱的两帧亚像素稳定轮询（仍发真实鼠标事件）
  await page.locator('[data-testid="pause-settings"]').click({ timeout: 20_000, force: true })
  await sleep(400)
  await page.locator('[data-testid="settings-back-pause"]').click({ timeout: 20_000, force: true })
  await sleep(500)
  const backBtn = await page.evaluate(() => ({
    open: window.__game.getState().settingsOpen,
    gs: window.__game.getState().gameState,
    pause: !!document.querySelector('[data-testid="pause-overlay"]'),
  }))
  check(
    '设置面板点「回暂停菜单」：关闭设置并保留暂停菜单',
    !backBtn.open && backBtn.gs === 'PAUSED' && backBtn.pause,
    backBtn,
  )

  await page.locator('[data-testid="pause-settings"]').click({ timeout: 20_000, force: true })
  await sleep(400)
  await page.locator('[data-testid="settings-resume"]').click({ timeout: 20_000, force: true })
  await page.waitForFunction(() => window.__game.getState().gameState === 'FPS_ACTIVE', null, {
    timeout: 8000,
  })
  await sleep(500)
  const setResume = await page.evaluate(() => ({
    open: window.__game.getState().settingsOpen,
    gs: window.__game.getState().gameState,
    pause: !!document.querySelector('[data-testid="pause-overlay"]'),
    locked: !!document.pointerLockElement,
  }))
  check(
    '设置面板点「继续游戏」：关闭设置并重新锁定恢复 FPS_ACTIVE（不回弹）',
    !setResume.open && setResume.gs === 'FPS_ACTIVE' && !setResume.pause && setResume.locked,
    setResume,
  )

  const keepFx = await page.evaluate(() => {
    window.__game.getState().startNewGame('campaign', 1)
    return window.__game.getState().fxQuality
  })
  check('新开一局保留玩家选择的画质档（不再硬编码重置 high）', keepFx === 'low', { keepFx })

  await page.reload({ waitUntil: 'domcontentloaded' })
  await page.waitForFunction(() => !!window.__game, null, { timeout: 90_000 })
  await sleep(1500)
  const afterReload = await page.evaluate(() => ({
    fx: window.__game.getState().fxQuality,
    lab: window.__game.getState().labelsEnabled,
    volLS: localStorage.getItem('earthgame-audio-volume'),
  }))
  check(
    '刷新浏览器后画质/标签/主音量偏好全部保留',
    afterReload.fx === 'low' && afterReload.lab === false && Number(afterReload.volLS) === 0.3,
    afterReload,
  )
  await page.evaluate(() => {
    window.__game.getState().setFxQuality('high')
    if (!window.__game.getState().labelsEnabled) window.__game.getState().toggleLabels()
    localStorage.setItem('earthgame-audio-volume', '0.6')
  })
  await context.close()

  // ============ B 段：科技树与系统设置解耦（station 视图） ============
  const ctx2 = await browser.newContext({ viewport: { width: 1600, height: 900 } })
  const p2 = await ctx2.newPage()
  attachCollectors(p2, 'station-decouple')
  await p2.goto(`${BASE}/?nolock`, { waitUntil: 'domcontentloaded', timeout: 120_000 })
  await p2.waitForFunction(() => !!window.__game, null, { timeout: 90_000 })
  await p2.evaluate(() => {
    window.__game.setState({
      started: true,
      view: 'station',
      planet: 'luna',
      gameState: 'FPS_ACTIVE',
      cameraMode: 'ORBIT',
      systemOpen: false,
      settingsOpen: false,
    })
  })
  await sleep(2500)
  await p2.evaluate(() => window.__game.getState().setSystemOpen(true))
  await sleep(700)
  const tt = await p2.evaluate(() => ({
    systemOpen: window.__game.getState().systemOpen,
    settingsOpen: window.__game.getState().settingsOpen,
    sysPanelCount: document.querySelectorAll('[data-testid="system-panel"]').length,
  }))
  check(
    '科技树打开：只触发 systemOpen，settingsOpen 与 SystemPanel 均不弹出',
    tt.systemOpen && !tt.settingsOpen && tt.sysPanelCount === 0,
    tt,
  )
  const ttClean = await p2.evaluate(() => ({
    hintCount: document.querySelectorAll('[data-testid="station-resume-hint"]').length,
    researchBtnCount: Array.from(document.querySelectorAll('button')).filter((b) =>
      (b.textContent || '').includes('全息科技树 · 研发'),
    ).length,
    returnLunaCount: Array.from(document.querySelectorAll('button')).filter((b) =>
      (b.textContent || '').includes('返回月球基地'),
    ).length,
    titleHeights: Array.from(
      document.querySelectorAll(
        '[role="dialog"][aria-label="全息科技树"] button.whitespace-nowrap, [role="dialog"][aria-label="全息科技树"] span.whitespace-nowrap',
      ),
    ).map((el) => Math.round(el.getBoundingClientRect().height)),
  }))
  check(
    '科技树打开时背景到站提示/研发入口/返月按钮全部隐藏',
    ttClean.hintCount === 0 && ttClean.researchBtnCount === 0 && ttClean.returnLunaCount === 0,
    ttClean,
  )
  check(
    '科技树节点中文标题全部单行（无孤字换行）',
    ttClean.titleHeights.length >= 7 && ttClean.titleHeights.every((h) => h > 0 && h <= 20),
    ttClean.titleHeights,
  )
  await shot(p2, 'cs-06-station-techtree.png')
  await p2.keyboard.press('Escape')
  await sleep(500)
  const ttEsc = await p2.evaluate(() => ({
    systemOpen: window.__game.getState().systemOpen,
    gs: window.__game.getState().gameState,
  }))
  check(
    '科技树按 ESC：只关闭科技树，不进入暂停',
    ttEsc.systemOpen === false && ttEsc.gs === 'FPS_ACTIVE',
    ttEsc,
  )
  await p2.evaluate(() => window.__game.getState().setSettingsOpen(true))
  await sleep(600)
  const stSet = await p2.evaluate(() => ({
    panelVisible: !!document.querySelector('[data-testid="system-panel"]'),
    settingsOpen: window.__game.getState().settingsOpen,
    systemOpen: window.__game.getState().systemOpen,
  }))
  check(
    '空间站视图（view=station）下系统设置面板可正常挂载显示且与科技树互斥',
    stSet.panelVisible && stSet.settingsOpen && !stSet.systemOpen,
    stSet,
  )
  const stSetChrome = await p2.evaluate(() => ({
    hintCount: document.querySelectorAll('[data-testid="station-resume-hint"]').length,
    researchBtnCount: Array.from(document.querySelectorAll('button')).filter((b) =>
      (b.textContent || '').includes('全息科技树 · 研发'),
    ).length,
    returnLunaCount: Array.from(document.querySelectorAll('button')).filter((b) =>
      (b.textContent || '').includes('返回月球基地'),
    ).length,
  }))
  check(
    '设置打开时背景到站提示/研发入口/返月按钮同样全部隐藏',
    stSetChrome.hintCount === 0 && stSetChrome.researchBtnCount === 0 && stSetChrome.returnLunaCount === 0,
    stSetChrome,
  )
  await shot(p2, 'cs-07-station-system-settings.png')
  await p2.keyboard.press('Escape')
  await sleep(400)
  await ctx2.close()

  // ============ C 段：CS-A 死资产移除后 7 大视图资源加载与视觉验证 ============
  const clickStart = async (p) => {
    await p
      .locator('button:not([disabled])', { hasText: '开始远征' })
      .first()
      .waitFor({ state: 'visible', timeout: 150_000 })
    await p.locator('button:not([disabled])', { hasText: '开始远征' }).first().click({ timeout: 150_000 })
    await p.waitForFunction(() => window.__game?.getState().started === true, null, { timeout: 90_000 })
  }
  const views = [
    {
      name: 'game-fps',
      url: '/?nolock',
      setup: async (p) => {
        await clickStart(p)
        await p.evaluate(() => window.__game.setState({ gameState: 'FPS_ACTIVE', cameraMode: 'ORBIT' }))
      },
      shot: 'cs-08-view-game-fps.png',
    },
    {
      name: 'game-macro',
      url: '/?nolock',
      setup: async (p) => {
        await clickStart(p)
        await p.evaluate(() => window.__game.setState({ gameState: 'MACRO', cameraMode: 'ORBIT' }))
      },
      shot: 'cs-09-view-game-macro.png',
    },
    {
      name: 'station',
      url: '/?view=station&nolock',
      setup: async (p) => {
        await p.evaluate(() =>
          window.__game.setState({
            started: true,
            view: 'station',
            gameState: 'FPS_ACTIVE',
            cameraMode: 'ORBIT',
          }),
        )
      },
      shot: 'cs-10-view-station.png',
    },
    { name: 'gallery', url: '/?view=gallery&nolock', setup: async () => {}, shot: 'cs-11-view-gallery.png' },
    {
      name: 'showroom',
      url: '/?view=showroom&nolock',
      setup: async () => {},
      shot: 'cs-12-view-showroom.png',
    },
    {
      name: 'port',
      url: '/?view=port&nolock',
      setup: async (p) => {
        await p.evaluate(() =>
          window.__game.setState({
            started: true,
            view: 'port',
            planet: 'earth',
            gameState: 'FPS_ACTIVE',
            cameraMode: 'WALK',
          }),
        )
      },
      shot: 'cs-13-view-port.png',
    },
    {
      name: 'polar',
      url: '/?view=polar&nolock',
      setup: async (p) => {
        await p.evaluate(() =>
          window.__game.setState({
            started: true,
            view: 'polar',
            planet: 'earth',
            gameState: 'MACRO',
            cameraMode: 'ORBIT',
          }),
        )
      },
      shot: 'cs-14-view-polar.png',
    },
  ]

  const viewResults = []
  for (const v of views) {
    const c = await browser.newContext({ viewport: { width: 1600, height: 900 } })
    const p = await c.newPage()
    const localErrBefore = report.errors.length
    const localHttpBefore = report.httpErrors.length
    attachCollectors(p, `view:${v.name}`)
    try {
      await p.goto(`${BASE}${v.url}`, { waitUntil: 'domcontentloaded', timeout: 120_000 })
      await p.waitForFunction(() => !!window.__game, null, { timeout: 90_000 })
      await v.setup(p)
      await sleep(6500)
      const guard = await p.evaluate(() => ({
        guard: !!document.querySelector('.model-guard'),
        started: window.__game.getState().started,
        view: window.__game.getState().view,
        gs: window.__game.getState().gameState,
        canvasCount: document.querySelectorAll('canvas').length,
      }))
      const errCount = report.errors.length - localErrBefore
      const httpCount = report.httpErrors.length - localHttpBefore
      viewResults.push({
        view: v.name,
        guard,
        errCount,
        httpCount,
        pass: !guard.guard && errCount === 0 && httpCount === 0 && guard.canvasCount > 0,
      })
      if (v.name === 'game-macro') {
        const macroCheck = await p.evaluate(() => {
          const mb = document.querySelector('[data-testid="macro-banner"]')?.getBoundingClientRect()
          const ob = document.querySelector('[data-testid="objective-toggle"]')?.getBoundingClientRect()
          if (!mb) return { found: false }
          const hit =
            !!ob &&
            Math.min(mb.right, ob.right) - Math.max(mb.left, ob.left) > 0 &&
            Math.min(mb.bottom, ob.bottom) - Math.max(mb.top, ob.top) > 0
          return {
            found: true,
            hit,
            macroY: Math.round(mb.top),
            objBottom: ob ? Math.round(ob.bottom) : null,
          }
        })
        check(
          '宏观横幅不压顶部章节任务卡/告警区',
          macroCheck.found && !macroCheck.hit && macroCheck.macroY > 700,
          macroCheck,
        )
      }
      await shot(p, v.shot)
    } catch (e) {
      viewResults.push({ view: v.name, pass: false, error: String(e.message).slice(0, 200) })
    }
    await c.close()
  }
  for (const vr of viewResults) {
    check(`视图资源与运行无异常 · ${vr.view}`, vr.pass, vr)
  }

  report.ok =
    report.checks.every((c) => c.pass) && report.errors.length === 0 && report.httpErrors.length === 0
} catch (e) {
  report.fatal = String(e && e.stack ? e.stack : e).slice(0, 800)
  console.error('FATAL:', report.fatal)
} finally {
  await browser?.close()
  stopServer()
  writeFileSync(path.join(OUT, 'cs-report.json'), JSON.stringify(report, null, 2))
  console.log(
    `\nSUMMARY: ok=${report.ok} checksPassed=${report.checks.filter((c) => c.pass).length}/${report.checks.length} consoleErrors=${report.errors.length} httpErrors=${report.httpErrors.length}`,
  )
  if (report.errors.length) console.log('CONSOLE/PAGE ERRORS:', report.errors.slice(0, 15))
  if (report.httpErrors.length) console.log('HTTP >=400:', report.httpErrors.slice(0, 20))
}
process.exit(report.ok ? 0 : 1)
