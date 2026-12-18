#!/usr/bin/env node
/**
 * 视觉基线回归（阶段 7 + 阶段 J 增强）：对 screenshots/visual/*.jpg 计算 64-bit dHash（9×8 灰度差分）
 * 与轻量辅助统计（平均亮度 / 对比度 / 平均饱和度，160×90 采样），与入库的
 * scripts/visual/baseline-hashes.json 比对：dHash 汉明距离超过阈值（默认 8/64）或
 * 亮度变化 > ±8% / 对比度变化 > ±10% / 饱和度变化 > ±10% 即失败。
 *
 * 用法：
 *   npm run visual:diff                 # 与基线比对（默认阈值 8/64）
 *   npm run visual:diff -- --threshold=12 --luma-tol=8 --contrast-tol=10 --sat-tol=10
 *   npm run visual:baseline             # 重新生成基线哈希 + 统计（人为验收截图后执行）
 *
 * 兼容：旧版基线无 stats 字段时只比 dHash，并在输出里提示可重跑 visual:baseline。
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
const LUMA_TOL = Number(opt('luma-tol', '8'))
const CONTRAST_TOL = Number(opt('contrast-tol', '10'))
const SAT_TOL = Number(opt('sat-tol', '10'))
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
  await page.setContent('<!doctype html><canvas id="c" width="9" height="8"></canvas><canvas id="s" width="160" height="90"></canvas>')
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
      // 辅助统计（阶段 J）：160×90 采样 → 平均亮度(0–255) / 对比度(亮度标准差) / 平均饱和度(HSV S, 0–100)
      const sc = document.getElementById('s')
      const sctx = sc.getContext('2d', { willReadFrequently: true })
      sctx.clearRect(0, 0, 160, 90)
      sctx.drawImage(img, 0, 0, 160, 90)
      const sp = sctx.getImageData(0, 0, 160, 90).data
      const n = 160 * 90
      let sum = 0
      let sum2 = 0
      let ssum = 0
      for (let i = 0; i < n; i++) {
        const r = sp[i * 4]
        const g = sp[i * 4 + 1]
        const b = sp[i * 4 + 2]
        const y = 0.2126 * r + 0.7152 * g + 0.0722 * b
        sum += y
        sum2 += y * y
        const mx = Math.max(r, g, b)
        const mn = Math.min(r, g, b)
        if (mx > 0) ssum += (mx - mn) / mx
      }
      const luma = sum / n
      const contrast = Math.sqrt(Math.max(0, sum2 / n - luma * luma))
      const sat = (ssum / n) * 100
      return {
        dhash: hex,
        w: img.naturalWidth,
        h: img.naturalHeight,
        avg: [Math.round(rs / 72), Math.round(gs / 72), Math.round(bs / 72)],
        stats: { luma: +luma.toFixed(2), contrast: +contrast.toFixed(2), saturation: +sat.toFixed(2) },
      }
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
    const manifest = { version: 2, algorithm: 'dhash64+lumaStats', presets: {} }
    for (const name of names) {
      manifest.presets[name.replace(/\.jpg$/i, '')] = {
        dhash: current[name].dhash,
        width: current[name].w,
        height: current[name].h,
        stats: current[name].stats,
      }
    }
    mkdirSync(path.dirname(MANIFEST), { recursive: true })
    writeFileSync(MANIFEST, JSON.stringify(manifest, null, 2) + '\n', 'utf8')
    console.log(`[visual-diff] 已写入基线 ${path.relative(ROOT, MANIFEST)}（${names.length} 张，dHash + 亮度/对比/饱和统计）`)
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
  let statsChecked = 0
  let statsSkipped = 0
  const fmtPct = (v) => `${v >= 0 ? '+' : ''}${v.toFixed(1)}%`
  for (const key of Object.keys(base).sort()) {
    const file = key + '.jpg'
    if (!(file in current)) {
      rows.push({ preset: key, status: 'MISSING', dist: '-', threshold: THRESHOLD, stats: '-' })
      failed++
      continue
    }
    const a = hexToBits(base[key].dhash)
    const b = hexToBits(current[file].dhash)
    let dist = 0
    for (let i = 0; i < 64; i++) if (a[i] !== b[i]) dist++
    const dhashOk = dist <= THRESHOLD
    let statsOk = true
    let statsText = '-'
    const bs = base[key].stats
    const cs = current[file].stats
    if (bs && cs) {
      const dl = ((cs.luma - bs.luma) / Math.max(bs.luma, 1)) * 100
      const dc = ((cs.contrast - bs.contrast) / Math.max(bs.contrast, 1)) * 100
      const dsat = ((cs.saturation - bs.saturation) / Math.max(bs.saturation, 1)) * 100
      statsOk = Math.abs(dl) <= LUMA_TOL && Math.abs(dc) <= CONTRAST_TOL && Math.abs(dsat) <= SAT_TOL
      statsText = `L${fmtPct(dl)} C${fmtPct(dc)} S${fmtPct(dsat)}`
      statsChecked++
    } else {
      statsSkipped++
    }
    const ok = dhashOk && statsOk
    if (!ok) failed++
    rows.push({ preset: key, status: ok ? 'OK' : 'CHANGED', dist, threshold: THRESHOLD, stats: statsText, size: `${current[file].w}x${current[file].h}` })
  }
  const extra = names.map((n) => n.replace(/\.jpg$/i, '')).filter((k) => !(k in base))
  console.log('[visual-diff] preset        status   dHash  luma/contrast/sat Δ                (<= threshold 通过)')
  for (const r of rows) {
    console.log(`  ${String(r.preset).padEnd(14)} ${String(r.status).padEnd(8)} ${String(r.dist).padStart(4)}   ${String(r.stats).padEnd(34)} ${r.threshold}${r.size ? `  ${r.size}` : ''}`)
  }
  if (extra.length) console.log(`  [info] 未纳入基线的截图：${extra.join(', ')}（验收后运行 npm run visual:baseline 更新）`)
  if (missing.length) console.log(`  [info] 基线中缺失截图：${missing.join(', ')}`)
  if (statsSkipped) console.log(`  [info] ${statsSkipped} 张基线无统计字段（旧版基线），可重跑 npm run visual:baseline 升级为 v2`)
  console.log(
    `[visual-diff] ${rows.length - failed}/${rows.length} 通过，失败 ${failed}（阈值 dHash ${THRESHOLD}/64；亮度 ±${LUMA_TOL}% / 对比 ±${CONTRAST_TOL}% / 饱和 ±${SAT_TOL}%，统计已检 ${statsChecked} 张）`,
  )
  if (failed > 0) process.exit(1)
}

main().catch((err) => {
  console.error('[visual-diff] 失败：', err)
  process.exit(2)
})