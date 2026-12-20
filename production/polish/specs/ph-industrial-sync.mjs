#!/usr/bin/env node
/**
 * PH6-IMPL-04 · P0-1 路径 A：ph-industrial 幂等增量同步脚本
 * ------------------------------------------------------------------------------
 * 【本轮状态】本脚本是 Spec 交付物，尚未执行。默认 dry-run，不会写任何文件。
 *
 * 【前置条件（D3 门控）】
 *   1) 全项目冻结代码状态；
 *   2) 并行会话已提交并释放文件锁 —— 当前 git status 中
 *      `CREDITS.md`(M) / `public/models/my-scifi/CREDITS.md`(M) /
 *      `public/models/ph-industrial/`(?? 未跟踪) 均为未提交改动。
 *      ==> 「待并行会话提交后再执行」。
 *
 * 【安全设计】
 *   - 只增不删：绝不删除 / 清空目标目录中的任何文件；
 *   - 不覆盖冲突：目标已存在且 sha256 一致 -> SKIP；
 *     目标已存在但内容不同 -> CONFLICT（拒绝覆盖，交人工裁决，防覆盖并行会话成果）；
 *   - 逐文件校验：size + sha256 双重比对；APPLY 后再逐文件复核；
 *   - dry-run 默认：必须显式 --apply 才写盘；且 --apply 必须同时给 --tree-frozen
 *     以确认「冻结 + 锁已释放」，否则直接拒绝执行。
 *
 * 用法（在仓库根目录 <old-workspace> 下执行）：
 *   node production/polish/specs/ph-industrial-sync.mjs                      # dry-run（默认）
 *   node production/polish/specs/ph-industrial-sync.mjs --verbose            # dry-run 打印全量清单
 *   node production/polish/specs/ph-industrial-sync.mjs --apply --tree-frozen # 实际写盘
 *   node production/polish/specs/ph-industrial-sync.mjs --src <dir> --dst <dir> [flags]
 *
 * 退出码：0=正常（dry-run 或写盘成功）；2=存在 CONFLICT / 复核失败；3=参数或前置条件不满足。
 */
import { createHash } from 'node:crypto'
import {
  createReadStream, existsSync, mkdirSync, copyFileSync, statSync, readdirSync,
} from 'node:fs'
import { join, relative, sep, dirname, resolve } from 'node:path'

const argv = new Set(process.argv.slice(2))
function arg(name, def) {
  const i = process.argv.indexOf(name)
  return i >= 0 && i + 1 < process.argv.length ? process.argv[i + 1] : def
}
const APPLY = argv.has('--apply')
const TREE_FROZEN = argv.has('--tree-frozen')
const VERBOSE = argv.has('--verbose')
const SRC = resolve(arg('--src', 'public/models/ph-industrial'))
const DST = resolve(arg('--dst', '发布/移山计划·地月方舟/models/ph-industrial'))

if (!existsSync(SRC)) {
  console.error(`[FATAL] 源目录不存在: ${SRC}`)
  process.exit(3)
}
if (APPLY && !TREE_FROZEN) {
  console.error('[FATAL] --apply 需要同时显式传入 --tree-frozen，以确认「全项目冻结代码 + 并行会话已提交释放文件锁」。')
  console.error('        本轮工作树未冻结（HEAD/工作树均在变动），禁止实际写盘。请先只跑 dry-run。')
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

const srcFiles = walk(SRC)
const plan = { copy: [], skip: [], conflict: [] }

for (const rel of srcFiles) {
  const s = join(SRC, rel)
  const d = join(DST, rel)
  const srcSize = statSync(s).size
  if (!existsSync(d)) {
    plan.copy.push({ rel, srcSize })
    continue
  }
  const dstSize = statSync(d).size
  const [sh, dh] = await Promise.all([sha256(s), sha256(d)])
  if (sh === dh && srcSize === dstSize) plan.skip.push({ rel, srcSize })
  else plan.conflict.push({ rel, srcSize, dstSize, srcSha: sh.slice(0, 12), dstSha: dh.slice(0, 12) })
}

console.log('='.repeat(72))
console.log(`PH6-IMPL-04 P0-1 幂等同步 · ${APPLY ? 'APPLY（写盘）' : 'DRY-RUN（不写盘）'}`)
console.log(`SRC = ${SRC}`)
console.log(`DST = ${DST}`)
console.log(`源目录文件数 = ${srcFiles.length}（验收目标 96 = 13 .gltf + 13 .bin + 69 .jpg + 1 CREDITS.md）`)
console.log('-'.repeat(72))
console.log(`[COPY     只增]            ${plan.copy.length}`)
console.log(`[SKIP     已存在且一致]     ${plan.skip.length}`)
console.log(`[CONFLICT 内容不同/拒覆盖] ${plan.conflict.length}`)

const lim = VERBOSE ? plan.copy.length : 20
if (plan.copy.length) {
  console.log(`\n-- 待新增文件清单（显示 ${Math.min(lim, plan.copy.length)} / ${plan.copy.length}）--`)
  for (const x of plan.copy.slice(0, lim)) console.log(`   + ${x.rel}  (${x.srcSize} B)`)
  if (plan.copy.length > lim) console.log(`   ... 其余 ${plan.copy.length - lim} 个（加 --verbose 打印全量）`)
}
if (plan.conflict.length) {
  console.log('\n-- 冲突清单（不覆盖，须人工裁决；可能是并行会话已写入的新版本）--')
  for (const x of plan.conflict) {
    console.log(`   ! ${x.rel}  src=${x.srcSize}B/${x.srcSha}  dst=${x.dstSize}B/${x.dstSha}`)
  }
}

if (!APPLY) {
  console.log('\n[DRY-RUN] 未写盘。确认前置条件后执行：')
  console.log('  node production/polish/specs/ph-industrial-sync.mjs --apply --tree-frozen')
} else {
  let n = 0
  for (const x of plan.copy) {
    const d = join(DST, x.rel)
    mkdirSync(dirname(d), { recursive: true })
    copyFileSync(join(SRC, x.rel), d)
    n++
  }
  console.log(`\n[APPLY] 已新增 ${n} 个文件（0 删除 / 0 覆盖）。逐文件复核（size + sha256）：`)
  let bad = 0
  for (const x of plan.copy) {
    const s = join(SRC, x.rel)
    const d = join(DST, x.rel)
    const [sh, dh] = await Promise.all([sha256(s), sha256(d)])
    if (sh !== dh || statSync(d).size !== x.srcSize) {
      bad++
      console.error(`   [FAIL] ${x.rel}`)
    }
  }
  console.log(`[APPLY] 复核结果：${plan.copy.length - bad}/${plan.copy.length} 一致`)
  if (bad) process.exit(2)
}

console.log('\n-- 验收命令（在仓库根目录 <old-workspace> 下）--')
console.log('  1) 全文件口径 diff 应为 0 行：')
console.log('     diff -rq "public/models" "发布/移山计划·地月方舟/models" | wc -l')
console.log('  2) GLB 口径 209/209：')
console.log('     find "public/models" -name "*.glb" -type f | wc -l')
console.log('     find "发布/移山计划·地月方舟/models" -name "*.glb" -type f | wc -l')
console.log('  3) ph-industrial 96/96：')
console.log('     find "public/models/ph-industrial" -type f | wc -l')
console.log('     find "发布/移山计划·地月方舟/models/ph-industrial" -type f | wc -l')
console.log('  4) 双口径只读脚本：')
console.log('     node production/polish/specs/verify-release-integrity.mjs --strict')
console.log('='.repeat(72))

if (plan.conflict.length) process.exit(2)
process.exit(0)
