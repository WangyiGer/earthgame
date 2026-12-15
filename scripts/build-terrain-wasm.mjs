#!/usr/bin/env node
/**
 * 编译地形内核 WASM：crates/terrain-core → public/wasm/terrain_core.wasm
 *
 * 背景：`src/three/digSite.ts` 用 `WebAssembly.instantiate(fetch('./wasm/terrain_core.wasm'))`
 * 直接裸加载，不走 wasm-bindgen，所以这里只需要 `cargo build --target wasm32-unknown-unknown`
 * 再把产物拷到 public/wasm/ 即可。
 *
 * 用法：
 *   npm run build:terrain          # 编译并覆盖 public/wasm/terrain_core.wasm
 *   npm run build:terrain -- --check   # 只比对，不写盘（CI / 本地校验用）
 *
 * 退出码：0 = 成功；非 0 = 编译或校验失败（脚本会把 cargo 的 stderr 原样透出）。
 */
import { execFileSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createHash } from 'node:crypto'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const manifest = join(root, 'crates', 'terrain-core', 'Cargo.toml')
const artifact = join(
  root,
  'crates',
  'terrain-core',
  'target',
  'wasm32-unknown-unknown',
  'release',
  'terrain_core.wasm',
)
const outDir = join(root, 'public', 'wasm')
const outFile = join(outDir, 'terrain_core.wasm')

const checkOnly = process.argv.includes('--check')

function sha256(file) {
  return createHash('sha256').update(readFileSync(file)).digest('hex')
}

function fmt(bytes) {
  return `${(bytes / 1024).toFixed(1)} KB`
}

console.log(`[terrain] cargo build --release --target wasm32-unknown-unknown`)
execFileSync(
  'cargo',
  ['build', '--release', '--target', 'wasm32-unknown-unknown', '--manifest-path', manifest],
  { cwd: root, stdio: 'inherit' },
)

if (!existsSync(artifact)) {
  console.error(`[terrain] 构建产物不存在：${artifact}`)
  process.exit(1)
}

const bytes = readFileSync(artifact)
// WASM 魔数 \0asm（0x00 0x61 0x73 0x6D）：防止把 rlib / 空文件当产物拷贝出去
if (bytes.length < 8 || bytes[0] !== 0x00 || bytes[1] !== 0x61 || bytes[2] !== 0x73 || bytes[3] !== 0x6d) {
  console.error('[terrain] 产物不是合法 WASM（魔数校验失败），拒绝写入 public/wasm')
  process.exit(1)
}

const srcHash = sha256(artifact)
const srcSize = statSync(artifact).size

if (existsSync(outFile)) {
  const curHash = sha256(outFile)
  const curSize = statSync(outFile).size
  if (curHash === srcHash) {
    console.log(`[terrain] 已是最新：public/wasm/terrain_core.wasm ${fmt(curSize)} sha256=${curHash.slice(0, 12)}`)
    process.exit(0)
  }
  console.log(
    `[terrain] 需要更新：public ${fmt(curSize)} ${curHash.slice(0, 12)} → 构建产物 ${fmt(srcSize)} ${srcHash.slice(0, 12)}`,
  )
} else {
  console.log(`[terrain] public/wasm 缺失，将新建：${fmt(srcSize)} sha256=${srcHash.slice(0, 12)}`)
}

if (checkOnly) {
  console.error('[terrain] --check 模式：产物与 public/wasm 不一致')
  process.exit(1)
}

mkdirSync(outDir, { recursive: true })
copyFileSync(artifact, outFile)
console.log(`[terrain] 已写入 public/wasm/terrain_core.wasm（${fmt(srcSize)}）`)