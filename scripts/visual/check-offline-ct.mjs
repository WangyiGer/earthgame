#!/usr/bin/env node
/**
 * 阶段 CT · 完全离线硬核门禁（check-offline-ct.mjs）
 * ---------------------------------------------------------------------------
 * 验证《移山计划·地月方舟》生产包（vite preview 静态服务 dist）：
 *   1. 全程拦截并中止一切非 127.0.0.1/localhost 的 http(s) 请求，记录 externalRequests（必须为 0）；
 *   2. 标题屏「开始远征」可见并可开局进入月面场景，控制台 / 页面异常为 0；
 *   3. 本地 `/draco/` 解码器三件套 200 可下载；在浏览器里实际加载 `/draco/draco_decoder.js`、
 *      实例化 WASM 解码器，对项目真实 Draco 资产（默认 `/models/nasa/mir.glb`）解码
 *      `KHR_draco_mesh_compression` 原始字节并返回 ok（证明离线 Draco 解码真实可用，而非只看静态文件）；
 *   4. 截图留档到 `screenshots/ct-offline/`。
 *
 * 用法：
 *   node scripts/visual/check-offline-ct.mjs                       # 自起 vite preview（端口 4185）并测试
 *   node scripts/visual/check-offline-ct.mjs --url=http://127.0.0.1:4185
 */
import { chromium } from 'playwright'
import { existsSync, mkdirSync, statSync, writeFileSync } from 'node:fs'
import { spawn, spawnSync } from 'node:child_process'
import path from 'node:path'
import { findSmallestDracoGlb } from './dracoScan.mjs'

const ROOT = path.resolve(import.meta.dirname, '../..')
const argv = Object.fromEntries(
  process.argv.slice(2).map((arg) => {
    const m = arg.match(/^--([^=]+)=(.*)$/)
    return m ? [m[1], m[2]] : [arg.replace(/^--/, ''), true]
  }),
)
const PORT = Number(argv.port ?? 4185)
const EXTERNAL_URL = argv.url ? String(argv.url).replace(/\/$/, '') : null
const BASE = EXTERNAL_URL ?? `http://127.0.0.1:${PORT}`
const OUT = path.resolve(ROOT, String(argv.out ?? 'screenshots/ct-offline'))
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
mkdirSync(OUT, { recursive: true })

const dracoSample = findSmallestDracoGlb(path.join(ROOT, 'public/models'))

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
  const port = String(PORT)
  serverChild = spawn(
    'cmd.exe',
    ['/c', 'npx', 'vite', 'preview', '--host', '127.0.0.1', '--port', port, '--strictPort'],
    { cwd: ROOT, stdio: 'ignore' },
  )
  for (let i = 0; i < 60; i++) {
    await sleep(1000)
    if (await isUp()) return
  }
  throw new Error(`vite preview startup timeout: ${BASE}`)
}
function stopServer() {
  if (process.platform === 'win32') {
    const port = Number(new URL(BASE).port || String(PORT))
    const ps = `Get-NetTCPConnection -LocalPort ${port} -State Listen -ErrorAction SilentlyContinue | Select-Object -ExpandProperty OwningProcess -Unique | ForEach-Object { taskkill /PID $_ /T /F 2>$null }`
    spawnSync('powershell.exe', ['-NoProfile', '-Command', ps], { stdio: 'ignore' })
    if (serverChild?.pid)
      spawnSync('taskkill', ['/pid', String(serverChild.pid), '/T', '/F'], { stdio: 'ignore' })
  } else if (serverChild?.pid) {
    try {
      process.kill(-serverChild.pid)
    } catch {
      /* ignore */
    }
  }
  serverChild = null
}

const report = {
  at: new Date().toISOString(),
  base: BASE,
  dracoSample,
  externalRequests: [],
  localRequestsCount: 0,
  consoleErrors: [],
  pageErrors: [],
  steps: {},
  assertions: {},
  ok: false,
}

let browser
try {
  await ensureServer()
  const edgePath = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
  browser = await chromium.launch(
    existsSync(edgePath)
      ? {
          executablePath: edgePath,
          headless: true,
          args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=d3d11', '--enable-unsafe-swiftshader'],
        }
      : {
          channel: 'msedge',
          headless: true,
          args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=d3d11', '--enable-unsafe-swiftshader'],
        },
  )
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 })

  // 网络级硬拦截：任何非本机 http(s) 请求一律计数并 abort
  await page.route('**/*', async (route) => {
    const urlStr = route.request().url()
    try {
      const u = new URL(urlStr)
      if (u.protocol === 'http:' || u.protocol === 'https:') {
        if (u.hostname !== '127.0.0.1' && u.hostname !== 'localhost') {
          report.externalRequests.push(urlStr.slice(0, 300))
          await route.abort('failed')
          return
        }
        report.localRequestsCount++
      }
    } catch {
      /* 非标准 URL（data: / blob: 等）直接放行 */
    }
    await route.continue()
  })

  page.on('pageerror', (err) => {
    if (report.pageErrors.length < 20) report.pageErrors.push(String(err.message).slice(0, 300))
  })
  page.on('console', (msg) => {
    if (msg.type() === 'error' && !/favicon/i.test(msg.text())) {
      if (report.consoleErrors.length < 20) report.consoleErrors.push(msg.text().slice(0, 300))
    }
  })

  await page.goto(`${BASE}/?nolock`, { waitUntil: 'domcontentloaded', timeout: 180_000 })
  await page.waitForFunction(() => !!window.__game, null, { timeout: 180_000 })
  await page
    .locator('button:not([disabled])', { hasText: '开始远征' })
    .first()
    .waitFor({ state: 'visible', timeout: 150_000 })
  await sleep(1500)
  report.steps.titleVisible = true

  await page.locator('button:not([disabled])', { hasText: '开始远征' }).first().click({ timeout: 150_000 })
  await page.waitForFunction(() => window.__game.getState().started === true, null, { timeout: 90_000 })
  await page.locator('canvas').first().waitFor({ state: 'visible', timeout: 90_000 })
  await sleep(6000)

  report.steps.game = await page.evaluate(() => {
    const s = window.__game.getState()
    return { started: s.started, view: s.view, planet: s.planet, gameState: s.gameState, day: s.day }
  })
  report.steps.renderInfo = await page.evaluate(() => {
    try {
      return typeof window.__r3info === 'function' ? window.__r3info() : null
    } catch {
      return null
    }
  })
  const shot1 = path.join(OUT, 'ct-01-offline-luna.png')
  await page.screenshot({ path: shot1, timeout: 120_000 })

  // 本地 /draco/ 三件套字节级校验（HTTP 下载大小 == 磁盘文件大小）
  report.steps.dracoFiles = await page.evaluate(async () => {
    const out = {}
    for (const name of ['draco_decoder.js', 'draco_decoder.wasm', 'draco_wasm_wrapper.js']) {
      const r = await fetch(`/draco/${name}`)
      const buf = await r.arrayBuffer()
      out[name] = { status: r.status, bytes: buf.byteLength }
    }
    return out
  })
  for (const [name, info] of Object.entries(report.steps.dracoFiles)) {
    const diskSize = statSync(path.join(ROOT, 'public/draco', name)).size
    info.matchesDisk = info.status === 200 && info.bytes === diskSize
  }

  // 在浏览器中用本地 /draco/ WASM 解码器真实解码一个 Draco GLB 的几何压缩块
  if (dracoSample) {
    await page.addScriptTag({ url: '/draco/draco_decoder.js' })
    report.steps.dracoDecode = await page.evaluate(async (sampleUrl) => {
      const factory = window.DracoDecoderModule
      if (!factory) return { ok: false, error: 'DracoDecoderModule global missing' }
      const m = factory({ locateFile: (f) => `/draco/${f}` })
      const mod = m && m.ready ? await m.ready : await m
      const glbBuf = await (await fetch(sampleUrl)).arrayBuffer()
      const dv = new DataView(glbBuf)
      const jsonChunkLen = dv.getUint32(12, true)
      const jsonText = new TextDecoder().decode(new Uint8Array(glbBuf, 20, jsonChunkLen)).replace(/\0+$/g, '').trim()
      const json = JSON.parse(jsonText)
      const binHeaderOffset = 12 + 8 + jsonChunkLen
      const binStart = binHeaderOffset + 8
      const decoder = new mod.Decoder()
      const version = decoder.GetVersion ? String(decoder.GetVersion()) : String(mod.getDecoderVersion ? mod.getDecoderVersion() : 'unknown')
      let decodedMeshes = 0
      let totalFaces = 0
      let firstError = null
      try {
        for (const mesh of json.meshes ?? []) {
          for (const prim of mesh.primitives ?? []) {
            const ext = prim.extensions?.KHR_draco_mesh_compression
            if (!ext) continue
            const bv = json.bufferViews[ext.bufferView]
            const byteOffset = binStart + (bv.byteOffset ?? 0) + (ext.bufferView !== undefined ? 0 : 0)
            const byteLength = bv.byteLength
            const compressed = new Uint8Array(glbBuf, byteOffset, byteLength)
            const geomType = decoder.GetEncodedGeometryType(compressed)
            const target = geomType === mod.TRIANGULAR_MESH ? new mod.Mesh() : new mod.PointCloud()
            const status =
              geomType === mod.TRIANGULAR_MESH
                ? decoder.DecodeArrayToMesh(compressed, compressed.byteLength, target)
                : decoder.DecodeArrayToPointCloud(compressed, compressed.byteLength, target)
            const ok = !!(status && (typeof status.ok === 'function' ? status.ok() : status.code === 0))
            if (ok) {
              decodedMeshes++
              if (geomType === mod.TRIANGULAR_MESH && typeof target.num_faces === 'function') {
                totalFaces += target.num_faces()
              }
            } else if (!firstError) {
              firstError = `decode status not ok (${status ? String(status.error_msg?.() ?? '') : 'null'})`
            }
          }
        }
      } finally {
        try {
          decoderModuleDestroy(mod, decoder)
        } catch {
          /* ignore */
        }
      }
      return { ok: decodedMeshes > 0 && !firstError, version, decodedMeshes, totalFaces, error: firstError }
      function decoderModuleDestroy(moduleObj, d) {
        if (typeof moduleObj.destroy === 'function') moduleObj.destroy(d)
      }
    }, dracoSample.relUrl)
  }

  report.assertions = {
    zeroExternalRequests: report.externalRequests.length === 0,
    startedInOfflineMode: !!report.steps.game?.started,
    renderedScene: (report.steps.renderInfo?.triangles ?? 0) > 0 || (report.steps.renderInfo?.calls ?? 0) > 0,
    zeroPageErrors: report.pageErrors.length === 0,
    zeroConsoleErrors: report.consoleErrors.length === 0,
    dracoLocalFilesOk: Object.values(report.steps.dracoFiles).every((x) => x.matchesDisk),
    dracoRealDecodeOk: dracoSample ? report.steps.dracoDecode?.ok === true : true,
  }
  report.ok = Object.values(report.assertions).every(Boolean)
} catch (err) {
  report.error = String(err?.stack || err).slice(0, 1000)
  report.ok = false
} finally {
  if (browser) await browser.close().catch(() => {})
  stopServer()
  writeFileSync(path.join(OUT, 'ct-offline-report.json'), JSON.stringify(report, null, 2), 'utf8')
}

console.log(JSON.stringify({
  ok: report.ok,
  assertions: report.assertions,
  externalRequests: report.externalRequests,
  consoleErrors: report.consoleErrors,
  pageErrors: report.pageErrors,
  dracoSample: report.dracoSample ? { relUrl: report.dracoSample.relUrl, sizeBytes: report.dracoSample.sizeBytes } : null,
  dracoDecode: report.steps.dracoDecode,
  error: report.error ?? null,
}, null, 2))
process.exitCode = report.ok ? 0 : 1
