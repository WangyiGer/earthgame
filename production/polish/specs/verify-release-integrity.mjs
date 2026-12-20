#!/usr/bin/env node
/**
 * PH6-IMPL-04 · 发布包完整性「只读」验收脚本（GLB 口径 + 全文件口径 + 内容口径）
 * ------------------------------------------------------------------------------
 * 【只读】不写、不改、不删任何文件。本轮即可随时运行取基线。
 *
 * 同时校验三类口径（不能只数 GLB）：
 *   (1) GLB 口径：src / dst 的 *.glb 文件集合；
 *   (2) 全文件口径：src / dst 的「所有」文件集合（含 .gltf/.bin/.jpg/.md/.png 等）；
 *   (3) 内容口径：两边同名文件的 size + sha256 一致性
 *       —— 补齐 PH6-ART-01 审计「文件名级」口径未覆盖的内容级漂移。
 * 输出：缺失（src 有 / dst 无）、多余（dst 有 / src 无）、内容漂移 三类清单。
 * 对「多余」只报告、不删除（删除需用户单独审批）。
 *
 * 用法（在仓库根目录 <old-workspace> 下执行）：
 *   node production/polish/specs/verify-release-integrity.mjs          # 完整校验（含哈希）
 *   node production/polish/specs/verify-release-integrity.mjs --no-hash # 仅文件集，秒级
 *   node production/polish/specs/verify-release-integrity.mjs --strict  # 内容漂移也判失败
 *   node production/polish/specs/verify-release-integrity.mjs --json    # 机器可读
 *   node production/polish/specs/verify-release-integrity.mjs --src <dir> --dst <dir>
 *
 * 退出码：0=文件集一致（内容漂移仅告警）；1=存在缺失/多余；2=--strict 下存在内容漂移；
 *         3=源或目标目录不存在。
 */
import { createHash } from 'node:crypto'
import { createReadStream, existsSync, statSync, readdirSync } from 'node:fs'
import { join, relative, sep, resolve } from 'node:path'

const argv = new Set(process.argv.slice(2))
function arg(name, def) {
  const i = process.argv.indexOf(name)
  return i >= 0 && i + 1 < process.argv.length ? process.argv[i + 1] : def
}
const STRICT = argv.has('--strict')
const NO_HASH = argv.has('--no-hash')
const JSON_OUT = argv.has('--json')
const SRC = resolve(arg('--src', 'public/models'))
const DST = resolve(arg('--dst', '发布/移山计划·地月方舟/models'))

if (!existsSync(SRC) || !existsSync(DST)) {
  console.error(`[FATAL] 源或目标目录不存在\n  SRC=${SRC}\n  DST=${DST}`)
  process.exit(3)
}

function norm(p) { return p.split(sep).join('/') }
function walk(dir, base = dir) {
  const out = []
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name)
    if (e.isDirectory()) out.push(...walk(p, base))
    else if (e.isFile()) out.push(norm(relative(base, p)))
  }
  return out.sort()
}
async function sha256(file) {
  const h = createHash('sha256')
  await new Promise((res, rej) => {
    const s = createReadStream(file)
    s.on('data', d => h.update(d))
    s.on('end', res)
    s.on('error', rej)
  })
  return h.digest('hex')
}

const srcAll = walk(SRC)
const dstAll = walk(DST)
const srcSet = new Set(srcAll)
const dstSet = new Set(dstAll)

const missing = srcAll.filter(f => !dstSet.has(f))        // 发布包缺失（须同步）
const extra = dstAll.filter(f => !srcSet.has(f))          // 发布包多余（只报告，不自动删）
const common = srcAll.filter(f => dstSet.has(f))

const srcGlb = srcAll.filter(f => f.endsWith('.glb'))
const dstGlb = dstAll.filter(f => f.endsWith('.glb'))
const missingGlb = srcGlb.filter(f => !dstSet.has(f))
const extraGlb = dstGlb.filter(f => !srcSet.has(f))

const phSrc = srcAll.filter(f => f.startsWith('ph-industrial/'))
const phDst = dstAll.filter(f => f.startsWith('ph-industrial/'))
const phMissing = phSrc.filter(f => !dstSet.has(f))

const drift = []
if (!NO_HASH) {
  for (const rel of common) {
    const s = join(SRC, rel)
    const d = join(DST, rel)
    const ss = statSync(s).size
    const ds = statSync(d).size
    if (ss !== ds) { drift.push({ rel, reason: 'size', srcSize: ss, dstSize: ds }); continue }
    const [sh, dh] = await Promise.all([sha256(s), sha256(d)])
    if (sh !== dh) drift.push({ rel, reason: 'sha256', srcSha: sh.slice(0, 12), dstSha: dh.slice(0, 12) })
  }
}

const report = {
  src: SRC,
  dst: DST,
  hashChecked: !NO_HASH,
  glb: { src: srcGlb.length, dst: dstGlb.length, missing: missingGlb, extra: extraGlb },
  full: { src: srcAll.length, dst: dstAll.length, missing, extra },
  phIndustrial: { src: phSrc.length, dst: phDst.length, missing: phMissing },
  drift: { count: drift.length, skipped: NO_HASH, items: drift },
}

if (JSON_OUT) {
  console.log(JSON.stringify(report, null, 2))
} else {
  console.log('='.repeat(72))
  console.log('PH6-IMPL-04 发布包完整性验收（只读 · GLB / 全文件 / 内容 三口径）')
  console.log(`SRC = ${SRC}`)
  console.log(`DST = ${DST}`)
  console.log('-'.repeat(72))
  console.log(`[GLB 口径]      public/models = ${srcGlb.length}  |  发布包 = ${dstGlb.length}`)
  console.log(`                缺失 ${missingGlb.length} / 多余 ${extraGlb.length}      => 验收目标 209 / 209`)
  console.log(`[全文件口径]    public/models = ${srcAll.length}  |  发布包 = ${dstAll.length}`)
  console.log(`                缺失 ${missing.length} / 多余 ${extra.length}`)
  console.log(`[ph-industrial] public = ${phSrc.length} / 发布包 = ${phDst.length}      => 验收目标 96 / 96`)
  console.log(`[内容漂移]      ${NO_HASH ? '(已跳过，--no-hash)' : `同名但 size/sha256 不一致 = ${drift.length}`}`)
  console.log('-'.repeat(72))
  const dump = (title, list, mark) => {
    if (!list.length) { console.log(`${title}: (无)`); return }
    console.log(`${title}: ${list.length}`)
    for (const x of list) {
      console.log(`  ${mark} ${typeof x === 'string' ? x : x.rel + (x.reason ? `  [${x.reason}]` : '')}`)
    }
  }
  dump('缺失文件（src→dst 需同步）', missing, 'MISSING')
  dump('多余文件（只报告，删除需用户单独审批）', extra, 'EXTRA')
  dump('GLB 缺失', missingGlb, 'MISSING-GLB')
  dump('GLB 多余', extraGlb, 'EXTRA-GLB')
  dump('ph-industrial 缺失', phMissing, 'MISSING-PH')
  dump('内容漂移清单（须人工判定是否预期，不自动处置）', drift, 'DRIFT')
  console.log('-'.repeat(72))
  const setClean = missing.length === 0 && extra.length === 0 &&
    missingGlb.length === 0 && extraGlb.length === 0
  console.log(`文件集完整性: ${setClean ? 'PASS' : 'FAIL'}（缺失/多余均为 0）`)
  console.log(`内容一致性:   ${NO_HASH ? '未校验' : drift.length === 0 ? 'PASS' : `${drift.length} 项漂移（--strict 判失败）`}`)
  console.log('\n-- 验收命令（同步后期望值）--')
  console.log('  全文件 diff 0 行 : diff -rq "public/models" "发布/移山计划·地月方舟/models" | wc -l   => 0')
  console.log('  GLB 209/209      : find "public/models" -name "*.glb" -type f | wc -l ; find "发布/移山计划·地月方舟/models" -name "*.glb" -type f | wc -l')
  console.log('  ph 96/96         : find "public/models/ph-industrial" -type f | wc -l ; find "发布/移山计划·地月方舟/models/ph-industrial" -type f | wc -l')
  console.log('  脚本严格模式      : node production/polish/specs/verify-release-integrity.mjs --strict')
  console.log('='.repeat(72))
}

if (missing.length || extra.length || missingGlb.length || extraGlb.length) process.exit(1)
if (STRICT && drift.length) process.exit(2)
process.exit(0)
