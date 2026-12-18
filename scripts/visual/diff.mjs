#!/usr/bin/env node
/**
 * 视觉基线回归（阶段 7）：对 screenshots/visual/*.jpg 计算 64-bit dHash（9×8 灰度差分），
 * 与入库的 scripts/visual/baseline-hashes.json 比对，输出汉明距离；超过阈值即失败。
 *
 * 用法：
 *   npm run visual:diff                 # 与基线比对（默认阈值 8/64）
 *   npm run visual:diff -- --threshold=12
 *   npm run visual:baseline             # 重新生成基线哈希（人为验收截图后执行）
 *
 * 说明：只读本地 jpg + 无头 Edge 的 2D canvas（不弹窗、不抢屏）；不产出任何截图。
 */
import { readFileSync, writeFileSync, existsSync, readdirSync, mkdirSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const args = process.argv.slice(2)
const opt = (key, fallback) => {
  const hit = args.find((a) => a.startsWith(`--${key}=`))
  return hit ? hit.slice(key.length + 3) : fallback
}
const DIR = path.resolve(ROOT, opt('dir', 'screenshots/visual'))
const MANIFEST = path.resolve(ROOT, opt('manifest', 'scripts/visual/baseline-hashes.json'))
const THRESHOLD = Number(opt('threshold', '8'))
const UPDATE = args.includes('--update')
const EDGE = process.env.EDGE_PATH || 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'

function hexToBits(hex) {
  const out = []
  for (const ch of hex) {
    const n = parseInt(ch, 16)
    for (let b = 3; b >= 0; b--) out.push((n >> b) & 1)
  }
  return out
}

async function computeHashes(browser, names) {
  const page = await browser.newPage()
  await page.setContent('<!doctype html><canvas id="c" width="9" height="8"></canvas>')
  const out = {}
  for (const name of names) {
    const file = path.join(DIR, name)
    const b64 = readFileSync(file).toString('base64')
    const info = await page.evaluate(async (dataUrl) => {
      const img = new Image()
      await new Promise((resolve, reject) => {
        img.onload = resolve
        img.onerror = reject
        img.src = dataUrl
      })
      const canvas = document.getElementById('c')
      const ctx = canvas.getContext('2d', { willReadFrequently: true })
      ctx.clearRect(0, 0, 9, 8)
      ctx.drawImage(img, 0, 0, 9, 8)
      const px = ctx.getImageData(0, 0, 9, 8).data
      const gray = new Float32Array(9 * 8)
      let rs = 0, gs = 0, bs = 0
      for (let i = 0; i < 9 * 8; i++) {
        const r = px[i * 4], g = px[i * 4 + 1], b = px[i * 4 + 2]
        gray[i] = 0.299 * r + 0.587 * g + 0.114 * b
        rs += r; gs += g; bs += b
      }
      let hex = ''
      for (let y = 0; y < 8; y++) {
        let nib = 0
        for (let x = 0; x < 8; x++) {
          nib = (nib << 1) | (gray[y * 9 + x] < gray[y * 9 + x + 1] ? 1 : 0)
        }
        hex += nib.toString(16).padStart(2, '0')
      }
      return { dhash: hex, w: img.naturalWidth, h: img.naturalHeight, avg: [Math.round(rs / 72), Math.round(gs / 72), Math.round(bs / 72)] }
    }, `data:image/jpeg;base64,${b64}`)
    out[name] = info
  }
  await page.close()
  return out
}

async function main() {
  if (!existsSync(DIR)) {
    console.error(`[visual-diff] 截图画目录不存在：${DIR}（先运行 npm run capture）`)
    process.exit(2)
  }
  const names = readdirSync(DIR).filter((f) => f.toLowerCase().endsWith('.jpg')).sort()
  if (!names.length) {
    console.error('[visual-diff] 目录下没有 jpg 截图')
    process.exit(2)
  }
  const browser = await chromium.launch({
    executablePath: existsSync(EDGE) ? EDGE : undefined,
    headless: true,
    args: ['--disable-gpu', '--no-first-run'],
  })
  let current
  try {
    current = await computeHashes(browser, names)
  } finally {
    await browser.close()
  }

  if (UPDATE) {
    const manifest = { version: 1, algorithm: 'dhash64', presets: {} }
    for (const name of names) {
      manifest.presets[name.replace(/\.jpg$/i, '')] = { dhash: current[name].dhash, width: current[name].w, height: current[name].h }
    }
    mkdirSync(path.dirname(MANIFEST), { recursive: true })
    writeFileSync(MANIFEST, JSON.stringify(manifest, null, 2) + '\n', 'utf8')
    console.log(`[visual-diff] 已写入基线 ${path.relative(ROOT, MANIFEST)}（${names.length} 张）`)
    return
  }

  if (!existsSync(MANIFEST)) {
    console.error(`[visual-diff] 缺少基线文件 ${path.relative(ROOT, MANIFEST)}，先运行 npm run visual:baseline`)
    process.exit(2)
  }
  const baseline = JSON.parse(readFileSync(MANIFEST, 'utf8'))
  const base = baseline.presets || {}
  const missing = Object.keys(base).filter((k) => !((k + '.jpg') in current))
  const rows = []
  let failed = 0
  for (const key of Object.keys(base).sort()) {
    const file = key + '.jpg'
    if (!(file in current)) {
      rows.push({ preset: key, status: 'MISSING', dist: '-', threshold: THRESHOLD })
      failed++
      continue
    }
    const a = hexToBits(base[key].dhash)
    const b = hexToBits(current[file].dhash)
    let dist = 0
    for (let i = 0; i < 64; i++) if (a[i] !== b[i]) dist++
    const ok = dist <= THRESHOLD
    if (!ok) failed++
    rows.push({ preset: key, status: ok ? 'OK' : 'CHANGED', dist, threshold: THRESHOLD, size: `${current[file].w}x${current[file].h}` })
  }
  const extra = names.map((n) => n.replace(/\.jpg$/i, '')).filter((k) => !(k in base))
  console.log('[visual-diff] preset        status   dHash dist  (<= threshold 通过)')
  for (const r of rows) {
    console.log(`  ${String(r.preset).padEnd(14)} ${String(r.status).padEnd(8)} ${String(r.dist).padStart(4)}       ${r.threshold}${r.size ? `  ${r.size}` : ''}`)
  }
  if (extra.length) console.log(`  [info] 未纳入基线的截图：${extra.join(', ')}（验收后运行 npm run visual:baseline 更新）`)
  if (missing.length) console.log(`  [info] 基线中缺失截图：${missing.join(', ')}`)
  console.log(`[visual-diff] ${rows.length - failed}/${rows.length} 通过，失败 ${failed}（阈值 ${THRESHOLD}/64）`)
  if (failed > 0) process.exit(1)
}

main().catch((err) => {
  console.error('[visual-diff] 失败：', err)
  process.exit(2)
})