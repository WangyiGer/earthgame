#!/usr/bin/env node
/**
 * 阶段 BE 验收：坐火箭「月面 → 空间站」到站白幕的着色器编译停顿测量
 * ============================================================================
 * 用法：
 *   node scripts/visual/check-station-prewarm.mjs                 # 默认 GPU 无头
 *   node scripts/visual/check-station-prewarm.mjs --out=screenshots/be-rocket-2
 *   node scripts/visual/check-station-prewarm.mjs --headful       # 真窗（对照基线用）
 *
 * 判据（BE-1 基线 = 到站单帧停顿 19.1 s、39 个 program 现编）：
 *   · maxStall  到站段（SCENE_TRANSITION）最长帧间隔 < 1.0 s
 *   · newProgs  到站瞬间新增 program 数 ≤ 4
 *   · 同时记录预热探针 __stationPrewarm（轮次 / 网格 / 灯表 / 用时）与灯表对账。
 */
import { spawn } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const args = process.argv.slice(2)
const opt = (key, fallback) => {
  const hit = args.find((a) => a.startsWith(`--${key}=`))
  return hit ? hit.slice(key.length + 3) : fallback
}
const BASE = opt('base', 'http://127.0.0.1:5190').replace(/\/$/, '')
const OUT = path.resolve(ROOT, opt('out', 'screenshots/be-rocket-check'))
const HEADFUL = args.includes('--headful')
/** --noshot：不截图，只取 trace（截图本身会阻塞主线程若干秒，会污染帧间隔测量） */
const NO_SHOT = args.includes('--noshot')
const MAX_MS = Number(opt('timeout', '240000'))
const LOCK_NOISE = /PointerLockControls: Unable to use Pointer Lock API/

mkdirSync(OUT, { recursive: true })
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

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
  console.log('[prewarm] dev server 未启动，自动拉起')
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

const report = { at: new Date().toISOString(), base: BASE, headful: HEADFUL, shots: [], trace: [], errors: [], warnings: [], prewarm: null, env: null, verdict: null }
let browser = null
let exitCode = 0

try {
  await ensureServer()
  browser = await chromium.launch({
    channel: 'msedge',
    headless: !HEADFUL,
    args: [
      '--use-angle=d3d11',
      '--ignore-gpu-blocklist',
      '--enable-gpu-rasterization',
      '--disable-frame-rate-limit',
    ],
  })
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 })
  page.on('pageerror', (e) => report.errors.push('PAGEERROR ' + String(e).slice(0, 300)))
  page.on('console', (m) => {
    if (m.type() !== 'error') return
    const text = m.text()
    if (/favicon/i.test(text)) return
    if (LOCK_NOISE.test(text)) { report.warnings.push(text.slice(0, 120)); return }
    report.errors.push('console:' + text.slice(0, 300))
  })

  await page.goto(`${BASE}/?infinite=1&nolock=1`, { waitUntil: 'load', timeout: 240_000 })
  await page.waitForFunction(() => !!window.__game && !!window.__r3gl, null, { timeout: 240_000 })
  await page.waitForSelector('canvas', { timeout: 240_000 })
  await sleep(3000)

  // 直接从月面登舰：沙盒新档（资源充足）→ 冻结时间流 → 发射「月面 → 站」
  await page.evaluate(() => {
    const g = window.__game
    g.getState().startNewGame('sandbox', 0)
    g.setState({ planet: 'luna', speed: 0, eventsEnabled: false })
  })
  // 先在月面站一会儿（真实玩家动线）：让基地近景模型 / LOD 两套材质都编完，
  // 否则验收测到的是「测试脚本跳过了月面」造成的假卡顿（LOD 换到近景模型时现编）。
  await sleep(Number(opt('settle', '12000')))
  await page.evaluate(() => {
    window.__game.getState().startRocket('luna-station')
  })

  const t0 = Date.now()
  let done = false
  let lastShot = ''
  let stallFrames = 0
  report.keySnaps = []

  while (Date.now() - t0 < MAX_MS) {
    const snap = await page.evaluate(() => {
      const g = window.__game.getState()
      const gl = window.__r3gl
      const cam = window.__r3camera
      const sc = window.__stationPrewarmScene
      let pMeshes = 0
      let pPt = 0
      sc?.traverseVisible((o) => {
        if (o.isMesh) pMeshes++
        else if (o.isPointLight) pPt++
      })
      return {
        t: +(performance.now() / 1000).toFixed(3),
        gs: g.gameState,
        view: g.view,
        route: g.rocketRoute,
        pending: g.arrivalPending,
        progs: gl?.info?.programs?.length ?? -1,
        calls: gl?.info?.render?.calls ?? -1,
        cam: cam ? [+cam.position.x.toFixed(2), +cam.position.y.toFixed(2), +cam.position.z.toFixed(2)] : null,
        pMesh: pMeshes,
        pPt,
        ready: window.__stationSceneReady ?? null,
      }
    })
    const prev = report.trace[report.trace.length - 1]
    report.trace.push(snap)
    const tag = `${snap.gs}${snap.view === 'station' ? '-STATION' : ''}`
    if (tag !== lastShot) {
      if (report.keySnaps.length < 12) {
        const keys = await page.evaluate(() => (window.__r3gl?.info?.programs ?? []).map((p) => String(p.cacheKey)))
        report.keySnaps.push({ t: snap.t, tag, keys })
      }
      if (tag === 'SCENE_TRANSITION' || tag === 'FPS_ACTIVE-STATION') {
        const mats = await page.evaluate(() => {
          const out = {}
          window.__r3scene?.traverse((o) => {
            const m = o.material
            if (!m) return
            const list = Array.isArray(m) ? m : [m]
            for (const mm of list) {
              if (!mm || !mm.uuid) continue
              out[mm.uuid] = `${o.name || o.type}|${mm.type}|${mm.name || ''}`
            }
          })
          return out
        })
        report.mats = report.mats ?? {}
        report.mats[tag] = mats
      }
      if (tag === 'FPS_ACTIVE-STATION' || tag === 'SCENE_TRANSITION') {
        // 站内首帧：material → currentProgram.cacheKey，反查每个 program 的宿主物体（定位白幕卡顿元凶）
        const owners = await page.evaluate(() => {
          const gl = window.__r3gl
          const owners = {}
          const push = (key, desc) => {
            if (!key) return
            const arr = owners[key] ?? (owners[key] = [])
            if (arr.length < 4 && !arr.includes(desc)) arr.push(desc)
          }
          window.__r3scene?.traverse((o) => {
            const m = o.material
            if (!m) return
            const list = Array.isArray(m) ? m : [m]
            for (const mm of list) {
              const props = gl.properties.get(mm)
              push(props?.currentProgram?.cacheKey, `${o.name || o.type}|${mm.type}|${mm.name || ''}`)
            }
          })
          return owners
        })
        report.owners = report.owners ?? {}
        for (const [k, v] of Object.entries(owners)) {
          const arr = report.owners[k] ?? (report.owners[k] = [])
          for (const d of v) if (arr.length < 6 && !arr.includes(d)) arr.push(d)
        }
      }
      const file = path.join(OUT, `${String(report.shots.length).padStart(3, '0')}-${tag}.jpg`)
      if (!NO_SHOT) {
        await page.screenshot({ path: file, type: 'jpeg', quality: 80, timeout: 120_000 }).catch(() => {})
        report.shots.push(path.relative(ROOT, file).replace(/\\/g, '/'))
      }
      lastShot = tag
    }
    if (snap.gs === 'FPS_ACTIVE' && snap.view === 'station' && snap.ready) {
      if (++stallFrames > 6) { done = true; break }
    }
    await sleep(60)
  }

  const probes = await page.evaluate(() => {
    const gl = window.__r3gl
    const host = window.__r3scene
    const counts = { meshes: 0, dir: 0, pt: 0, hemi: 0, amb: 0, spot: 0 }
    host?.traverseVisible((o) => {
      if (o.isMesh) counts.meshes++
      else if (o.isDirectionalLight) counts.dir++
      else if (o.isPointLight) counts.pt++
      else if (o.isHemisphereLight) counts.hemi++
      else if (o.isAmbientLight) counts.amb++
      else if (o.isSpotLight) counts.spot++
    })
    const sc = window.__stationPrewarmScene
    const pc = { meshes: 0, dir: 0, pt: 0, hemi: 0, amb: 0, spot: 0 }
    sc?.traverseVisible((o) => {
      if (o.isMesh) pc.meshes++
      else if (o.isDirectionalLight) pc.dir++
      else if (o.isPointLight) pc.pt++
      else if (o.isHemisphereLight) pc.hemi++
      else if (o.isAmbientLight) pc.amb++
      else if (o.isSpotLight) pc.spot++
    })
    const keys = (gl?.info?.programs ?? []).map((p) => String(p.cacheKey))
    return {
      prewarm: window.__stationPrewarm ?? null,
      portalMounted: !!window.__stationPrewarmScene,
      renders: window.__stationPrewarmRenders ?? null,
      histLen: (window.__stationPrewarmHist ?? []).length,
      envMs: window.__stationEnvMs ?? null,
      host: counts,
      portal: pc,
      progs: keys.length,
      keys,
      hist: (window.__stationPrewarmHist ?? []).slice(-40),
    }
  })
  report.prewarm = probes.prewarm
  report.portalMounted = probes.portalMounted
  report.renders = probes.renders
  report.histLen = probes.histLen
  report.env = { bakeMs: probes.envMs, hostLights: probes.host, portalLights: probes.portal }
  report.progs = { total: probes.progs, keys: probes.keys }
  report.hist = probes.hist
  report.done = done

  // 判据：到站段最长帧间隔 & 到站瞬间新增 program 数
  const tr = report.trace
  let maxStall = 0
  let stallAt = null
  for (let i = 1; i < tr.length; i++) {
    if (tr[i].gs !== 'SCENE_TRANSITION') continue
    const dt = tr[i].t - tr[i - 1].t
    if (dt > maxStall) { maxStall = dt; stallAt = { from: tr[i - 1].t, to: tr[i].t, progs: [tr[i - 1].progs, tr[i].progs] } }
  }
  const transitionStart = tr.findIndex((e) => e.gs === 'SCENE_TRANSITION')
  const transitionEnd = tr.findIndex((e, i) => i > transitionStart && e.gs === 'FPS_ACTIVE')
  let newProgs = -1
  if (transitionStart >= 0 && transitionEnd > transitionStart) {
    newProgs = tr[transitionEnd].progs - tr[transitionStart].progs
  }
  report.verdict = {
    maxStall: +maxStall.toFixed(2),
    stallAt,
    newProgs,
    ok: maxStall < 1.0 && newProgs <= 4,
    reachedStation: tr.some((e) => e.gs === 'FPS_ACTIVE' && e.view === 'station'),
    frames: tr.length,
  }
  // 到站瞬间新增的 program（白幕卡顿的元凶）：对比「预热后停稳」与「站内首帧」两份 cacheKey
  const dock = report.keySnaps.filter((k) => k.tag === 'ROCKET_DOCKING').pop()
  const trans = report.keySnaps.filter((k) => k.tag === 'SCENE_TRANSITION').pop()
  if (dock && trans) {
    const setD = new Set(dock.keys)
    const added = trans.keys.filter((k) => !setD.has(k))
    report.verdict.addedKeys = added.map((k) => ({
      key: k,
      owners: report.owners?.[k] ?? null,
    }))
    report.verdict.addedCount = added.length
  }
  console.log(JSON.stringify({ verdict: report.verdict, prewarm: report.prewarm, env: report.env, portal: probes.portal, host: probes.host, errors: report.errors.length }, null, 2))
  if (!report.verdict.ok || report.errors.length) exitCode = 1
} catch (e) {
  console.error('[prewarm] fatal:', e)
  report.fatal = String(e)
  exitCode = 1
} finally {
  if (browser) await browser.close().catch(() => {})
  stopServer()
  writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2))
  console.log(`[prewarm] report -> ${path.relative(ROOT, path.join(OUT, 'report.json')).replace(/\\/g, '/')} (exit ${exitCode})`)
}
process.exit(exitCode)
