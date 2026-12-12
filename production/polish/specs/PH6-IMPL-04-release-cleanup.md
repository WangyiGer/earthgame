# PH6-IMPL-04 发布包 P0 清理清单与幂等规格

| 项 | 内容 |
|---|---|
| 任务 ID | PH6-IMPL-04（P0 · 发布包合规与完整性） |
| 执行者 | impl-spec-4 |
| 日期 | 2026-11-07 |
| 状态 | **Spec 已产出，未执行**。本轮只出规格与脚本，不改动任何资产/台账。 |
| 适用基线 | PH6-ART-01 只读审计结论（HEAD `7f06adc` 时段） |
| 输出路径 | `production/polish/specs/PH6-IMPL-04-release-cleanup.md` |
| 配套脚本 | `production/polish/specs/ph-industrial-sync.mjs`（幂等同步，dry-run 默认）<br>`production/polish/specs/verify-release-integrity.mjs`（只读双口径验收） |

---

## 0. 文档定位与硬约束（必读）

### 0.1 本轮不做什么

- **本轮只出 Spec**：不实际复制、移动、删除、编辑任何资产或台账；不跑 `robocopy` 的实际执行；
  两个配套脚本均已产出但**未 `--apply`**，验收脚本为纯只读。
- **不 git add / commit**；不启动 dev server；不跑 e2e / regression。
- **不碰其他 Spec 范围**：`src/game/*`、`src/three/*`、`scripts/regression.mjs`、
  `scripts/e2e-m1.mjs` 一律不动。
- **不把「已接入」写成事实**：`ph-industrial` 当前 `src/` 零引用（`grep -rn "ph-industrial" src` = 0 命中），
  「尚未接入」是审计结论。
- **不重新推翻 PH6-ART-01 审计结论**：§0.3 的增量发现均为审计基线之后的**时序变化与口径补充**，
  不改变审计关于「96 文件未同步 / broken exe 残留 / `unknown` 作者 / 幽灵条目」的结论；
  本 Spec 仍以该结论为书写基线。

### 0.2 文件锁 —— 「待并行会话提交后再执行」

下列对象均为并行会话未提交改动（本轮 `git status --short` 实测），**禁止覆盖**：

| 对象 | git 状态 | 约束 |
|---|---|---|
| `CREDITS.md`（根台账，20,814 B） | ` M` | 待并行会话提交后再执行 §5 的 diff 建议 |
| `public/models/my-scifi/CREDITS.md`（1,594 B） | ` M` | 待并行会话提交后再动 §3 / §4 涉及该文件的条目 |
| `public/models/ph-industrial/`（96 文件） | `??` 未跟踪 | 待并行会话提交后再执行任何同步/移出动作 |

> 全部 P0 动作统一前置条件：**D3 门控 —— 全项目冻结代码状态 + 上述并行会话已提交并释放文件锁**。
> 在此之前，只允许运行只读验收脚本与 dry-run。

### 0.3 本轮只读复核相对审计基线的增量发现（时序变化 / 口径补充）

> 以下为 2026-11-07 17:54~17:55 的只读观测，用于给主理人提示「执行时必须重新取基线」，
> **不构成对审计结论的推翻**。

1. **审计基线（PH6-ART-01）**：发布包 `models/` 与 `public/models/` 的 GLB 口径 209/209、
   逐文件 diff 0 行；但**全文件口径差 96 行**，全部为 `public/models/ph-industrial/` 的
   13 `.gltf` + 13 `.bin` + 69 `.jpg` + 1 `CREDITS.md`（96 文件 / 约 70 MB / **0 个 GLB**）。
2. **本轮观测 A**：17:54 时发布包 `models/ph-industrial/` 已出现 96 个文件（时间戳 17:54），
   文件名级 `comm` 差由 96 行降为 **0 行**；`diff -rq` 对 ph-industrial 全部一致。
   ⇒ **某并行会话已完成该 96 文件同步**。执行时若已达成，P0-1 路径 A 只需以脚本复核（跳过写盘）。
3. **本轮观测 B**：`发布/移山计划·地月方舟/移山计划·地月方舟.exe.broken-1105` 首次测量为
   **22,745,133 B（22.7 MB）**，17:55 复核时已不在发布目录（全盘 `find` 无命中）。
   ⇒ **某并行会话已移除该损坏 exe**。P0-2 的 CL-01 执行时若已不存在则跳过。
4. **本轮观测 C**：`HEAD` 已由 `7f06adc` 变为 `00e6741`，`git status --short` 共 37 项。
   ⇒ 工作树持续变动，进一步印证「冻结后再执行」的必要性。
5. **本轮观测 D（新口径）**：`diff -rq "public/models" "发布/…/models"` 得到 **32 行内容级差异**
   （0 行 `Only in`，即文件名集合完全一致），分布：26 项在 `opt/` 派生优化件、
   4 项根级 `SM_*`（`SM_NavigatorStation` / `SM_SpaceElevator` / `SM_SteeringEngine` / `SM_UndercityGate`）、
   1 项 `nasa/spacesuit-z2.glb`、1 项 `my-scifi/CREDITS.md`。
   样本：`SM_NavigatorStation.glb` public=4,224,620 B(11-05 20:31) vs 发布包=4,242,708 B(10-28 14:05)。
   ⇒ **审计的「逐文件 diff 0 行」是文件名级口径；内容级存在 32 项漂移**。
   本 Spec 的验收脚本（§6）补齐 `size + sha256` 内容校验；漂移是否预期须人工判定（§7）。
6. **本轮观测 E（台账分叉，与 P0-3 强相关）**：发布包副本
   `发布/移山计划·地月方舟/models/my-scifi/CREDITS.md` 已被写成 **2,254 B** 新版，其中
   断言 `command-pod` / `command-pod-b` 作者为 `Poly by Google`（含作品名 `Mk12 command pod` /
   `Command pod`，自述「2026-11-07 核实自模型页」），且**已删除 `__pptest` 幽灵条目**；
   而源台账 `public/models/my-scifi/CREDITS.md` 仍为 1,594 B、作者仍 `unknown`、`__pptest` 仍在 L53-58。
   ⇒ **源/发布包副本出现分叉**，须在锁释放后**双份同步**，且作者断言须按 §4 独立复核后生效。

---

## 1. P0-1 `ph-industrial` 同步决策规格

### 1.1 只读复核事实

| 项 | 实测 |
|---|---|
| 目录 | `public/models/ph-industrial/` |
| 文件构成 | 13 `.gltf` + 13 `.bin` + 69 `textures/*.jpg` + 1 `CREDITS.md` = **96 文件** |
| 体积 | 约 **70 MB**；**0 个 `.glb`**（故 GLB 口径 209/209 完全掩盖了它） |
| 台账 | `public/models/ph-industrial/CREDITS.md`（13 件清单、CC0 1.0、格式说明、接线写法） |
| `src/` 引用 | **0 命中**（`grep -rn "ph-industrial" src`）→ 尚未接入，是审计结论 |
| 预置接线写法 | `CREDITS.md:31` 已写 `useGLTF('/models/ph-industrial/{name}/{name}_1k.gltf')` |
| `.gltf` 内部相对 URI | 实测 `moon_rock_01_1k.gltf:130/135/140` → `textures/moon_rock_01_{nor_gl,diff,arm}_1k.jpg`；`:388` → `moon_rock_01.bin`。即 `.gltf` → `.bin` → `textures/*.jpg` 三级相对路径 |
| 发布包状态 | 审计基线：96 文件全缺；本轮 17:54 复核：96/96 已在（见 §0.3-2） |
| `dist/` 状态 | `dist/models/ph-industrial/` 实测已有 96 文件（vite 由 `public/` 原样拷贝） |

### 1.2 两条路径的利弊与推荐

| 维度 | 路径 A：96 文件整目录同步进发布包 | 路径 B：确认未接入，移出 `public/models/` 生产目录 |
|---|---|---|
| 做法 | 幂等增量把 96 文件同步到 `发布/移山计划·地月方舟/models/ph-industrial/` | 把整目录挪到 `reference-models/` 或 `.tmp/`（均被 `.gitignore` 忽略），仅保留台账说明 |
| 优点 | 保留预置素材；将来 `useGLTF(...)` 接线时发布包已就绪；与 §6.4「整目录增量同步」既有口径一致 | 生产包 / `dist/` 不背 70 MB 无用资产；不引入尚未验证的 `.gltf` 相对路径运行时风险；发布包更干净 |
| 缺点 | 发布包 +70 MB；`.gltf` 多文件相对路径在 Tauri 下未验证（§1.5）；可能诱导误以为「已接入」 | 若后续接线，须再搬回并重新验证；与 `CREDITS.md:31` 预写写法产生文档不一致（须同步改台账） |
| 风险 | 同步不代表可加载 —— 加载还依赖运行时解析根与 `custom-protocol`（§1.5） | 移出属「移动/删除类」动作，**须用户单独审批**（§3） |
| 合规 | CC0，免署名，无许可障碍 | 同左 |

**推荐：先 B 后 A 的分阶段策略（本轮只出规格，不执行）**

- **当前（未接入）推荐 B 为主**：审计已确认 `src/` 零引用，这 96 个文件对当前发布包是**纯冗余**，
  且 `.gltf` 多文件相对路径尚未经 Tauri 工程验证。保持它们在生产目录里只会白增体积并留下
  「看起来已可用」的错觉。
- **但 B 涉及移动文件（须用户单独审批）且会与 `CREDITS.md:31` 预置写法冲突**，若主理人倾向
  保留素材以备后续接入，则选 A，用 §1.3 的幂等脚本同步，并把 §1.5 列为接线前的硬门。
- **折中（建议写入决议）**：A 与 B **不互斥**——先按 A 做「幂等 + 可复核」的同步（只增不删，
  可逆、无需审批），把发布包补齐到全文件 0 差异；待 D3 冻结、工程验证通过、用户审批后，
  再决定是否按 B 移出。这样任何时点发布包都是完整的，且不会因等待审批而卡住合规门。
- **禁止**：以「已接入」为前提描述任何路径；不得把同步完成等同于运行时可用。

### 1.3 路径 A 幂等同步脚本

- 独立文件：**`production/polish/specs/ph-industrial-sync.mjs`**
- 设计要点（满足交付要求）：
  - **逐文件校验**：`size + sha256` 双重比对；`--apply` 后对每个新增文件再复核一次；
  - **只增不删**：脚本内无任何删除 / 清空目标目录的操作；
  - **不覆盖冲突**：目标已存在且哈希一致 → `SKIP`；已存在但内容不同 → `CONFLICT`，拒绝覆盖并交人工裁决
    （防止覆盖并行会话刚写入的版本）；
  - **dry-run 默认**：不带参数即 dry-run 不写盘；必须显式 `--apply` 才写；
  - **冻结门**：`--apply` 必须同时给 `--tree-frozen`，否则直接拒绝（落实 D3 与文件锁前置）；
  - 输出 `COPY / SKIP / CONFLICT` 三类清单与计数。
- 用法：
  ```bash
  # 仓库根目录 E:\earthgame 下
  node production/polish/specs/ph-industrial-sync.mjs                       # dry-run（默认）
  node production/polish/specs/ph-industrial-sync.mjs --verbose             # 打印全量清单
  node production/polish/specs/ph-industrial-sync.mjs --apply --tree-frozen # 冻结+锁释放后才可写盘
  ```
- 本轮实测 dry-run 输出（17:55 基线，96 文件已由并行会话同步且逐字节一致）：
  `COPY 0 / SKIP 96 / CONFLICT 0` ⇒ 幂等性成立，重复执行不产生任何写盘。

<details>
<summary>脚本源码（与独立文件一致）</summary>

```js
#!/usr/bin/env node
/**
 * PH6-IMPL-04 · P0-1 路径 A：ph-industrial 幂等增量同步脚本
 * 默认 dry-run；--apply 必须同时给 --tree-frozen（全项目冻结 + 并行会话已提交释放文件锁）。
 * 只增不删 / 不覆盖冲突 / size + sha256 逐文件校验 / apply 后复核。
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

if (!existsSync(SRC)) { console.error(`[FATAL] 源目录不存在: ${SRC}`); process.exit(3) }
if (APPLY && !TREE_FROZEN) {
  console.error('[FATAL] --apply 需要同时显式传入 --tree-frozen（冻结 + 锁已释放）。')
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
  if (!existsSync(d)) { plan.copy.push({ rel, srcSize }); continue }
  const dstSize = statSync(d).size
  const [sh, dh] = await Promise.all([sha256(s), sha256(d)])
  if (sh === dh && srcSize === dstSize) plan.skip.push({ rel, srcSize })
  else plan.conflict.push({ rel, srcSize, dstSize, srcSha: sh.slice(0, 12), dstSha: dh.slice(0, 12) })
}

console.log('='.repeat(72))
console.log(`PH6-IMPL-04 P0-1 幂等同步 · ${APPLY ? 'APPLY（写盘）' : 'DRY-RUN（不写盘）'}`)
console.log(`SRC = ${SRC}\nDST = ${DST}`)
console.log(`源目录文件数 = ${srcFiles.length}（验收目标 96 = 13 .gltf + 13 .bin + 69 .jpg + 1 CREDITS.md）`)
console.log(`[COPY 只增] ${plan.copy.length} / [SKIP 已一致] ${plan.skip.length} / [CONFLICT 拒覆盖] ${plan.conflict.length}`)
const lim = VERBOSE ? plan.copy.length : 20
for (const x of plan.copy.slice(0, lim)) console.log(`   + ${x.rel}  (${x.srcSize} B)`)
for (const x of plan.conflict) console.log(`   ! ${x.rel}  src=${x.srcSize}B/${x.srcSha}  dst=${x.dstSize}B/${x.dstSha}`)

if (!APPLY) {
  console.log('[DRY-RUN] 未写盘。确认前置条件后：node production/polish/specs/ph-industrial-sync.mjs --apply --tree-frozen')
} else {
  let n = 0
  for (const x of plan.copy) {
    const d = join(DST, x.rel)
    mkdirSync(dirname(d), { recursive: true })
    copyFileSync(join(SRC, x.rel), d)
    n++
  }
  let bad = 0
  for (const x of plan.copy) {
    const [sh, dh] = await Promise.all([sha256(join(SRC, x.rel)), sha256(join(DST, x.rel))])
    if (sh !== dh || statSync(join(DST, x.rel)).size !== x.srcSize) { bad++; console.error(`   [FAIL] ${x.rel}`) }
  }
  console.log(`[APPLY] 已新增 ${n}（0 删除 / 0 覆盖）；逐文件复核 ${plan.copy.length - bad}/${plan.copy.length} 一致`)
  if (bad) process.exit(2)
}
console.log('验收命令见 PH6-IMPL-04 §1.4 / §6.5')
if (plan.conflict.length) process.exit(2)
process.exit(0)
```

</details>

### 1.4 验收命令（同步后应为 0 差异）

```bash
# 在仓库根目录 E:\earthgame 下
# 1) 全文件口径 diff 应为 0 行（不能只数 GLB）
diff -rq "public/models" "发布/移山计划·地月方舟/models" | wc -l          # 期望 0

# 2) GLB 口径 209 / 209
find "public/models" -name "*.glb" -type f | wc -l                        # 期望 209
find "发布/移山计划·地月方舟/models" -name "*.glb" -type f | wc -l      # 期望 209

# 3) ph-industrial 96 / 96
find "public/models/ph-industrial" -type f | wc -l                        # 期望 96
find "发布/移山计划·地月方舟/models/ph-industrial" -type f | wc -l      # 期望 96

# 4) 只读双口径脚本（同时给 GLB / 全文件 / 内容三口径结论）
node production/polish/specs/verify-release-integrity.mjs --strict
```

> **注意**：`diff -rq | wc -l` 期望 0 的前提是**内容级漂移（§0.3-5 的 32 项）也已裁决并完成同步**；
> 若 32 项被判定为「预期不覆盖」，则该命令会输出 32 行，应改用
> `verify-release-integrity.mjs`（不带 `--strict`）以「文件集 PASS + 漂移告警」作为验收口径。

### 1.5 待工程验证项（Tauri `custom-protocol` 相对路径）—— P0 硬门，不得当作已解决

`CREDITS.md:31` 的 `useGLTF('/models/ph-industrial/{name}/{name}_1k.gltf')` 与 `.gltf` 内部
`textures/*.jpg` / `{name}.bin` 相对 URI，在桌面版存在以下**未验证**风险，列为接线前必过门：

1. **运行时解析根未确认**：发布包同时存在「exe 内嵌 `dist/`」与「外部 `models/` 目录」两份模型来源；
   `dist/models/ph-industrial/` 实测已有 96 文件，而外部 `models/` 是否曾缺 96 文件（审计基线）
   会直接决定 `/models/...` 由谁解析。**须工程确认**桌面版最终从哪一棵树取 `/models/`。
2. **多文件 `.gltf` 相对路径**：GLTFLoader 以 `.gltf` 所在 URL 为 base 解析 `uri`；在
   `tauri://localhost` / `custom-protocol` 下，中文目录名、`textures/` 子目录、`..` 归一化、
   URL 编码（`%20` 等）是否保真，**须实测**（最小验证：加载 1 件 `moon_rock_01` 并在
   devtools Network 面板确认 `.bin` 与 3 张 `.jpg` 均 200、无 404）。
3. **`useGLTF` / drei 的缓存与绝对根**：`/models/...` 以根绝对路径拼接，在 `base: './'`
   （`vite.config.ts:7`）与 `custom-protocol` 下是否仍解析到期望目录，**须实测**。
4. **结论写回**：验证通过前，台账不得写「已接入 / 可用」；验证通过后须在
   `public/models/ph-industrial/CREDITS.md` 与根 `CREDITS.md` 同步更新状态（§5）。

---

## 2. P0-2 清理清单（**只列不删；删除需用户单独审批**）

> **本节所有「删除 / 移动 / 移出」动作均未执行，且必须经用户单独审批后方可执行。**
> 执行前置：D3 全项目冻结 + 并行会话已提交释放文件锁（§0.2）。
> 脚本/命令仅作规格示例，**本轮不运行**。

| 编号 | 精确路径 | 体积 / 数量 | 风险 | 建议动作 | 顺序 |
|---|---|---|---|---|---|
| **CL-01** | `发布/移山计划·地月方舟/移山计划·地月方舟.exe.broken-1105` | **22,745,133 B ≈ 22.7 MB**（首次测量）；损坏 exe 备份 | 随发布包分发，用户可能误运行损坏程序；占用体积；误导版本识别 | **删除**（或移出发布目录归档）。⚠️ 本轮 17:55 复核已不在发布目录（§0.3-3，疑被并行会话移除）⇒ 执行时若已不存在则跳过，并反向确认是被有意清理而非误删 | 1 |
| **CL-02** | `public/models-baseline-1028/` | **约 294 MB**；68 文件 / 其中 **61 个旧基线 GLB** | 位于 `public/` 下（但在 `public/models/` 之外），被 vite **原样拷进 `dist/models-baseline-1028/`（实测 61/61）**，白增生产包体积；`dist/` 当前约 1.2 GB | 二选一：**(a)** 移出 `public/` 生产目录（如归档至 `reference-models/`，已被 `.gitignore:42` 忽略）；**(b)** 加 vite 构建排除规则。`vite.config.ts` 目前 `publicDir` 为默认值、无 per-subdir 排除，故 (b) 需自定义插件（如 `generateBundle`/`closeBundle` 移除 `dist/models-baseline-1028/`）或改 `publicDir` 指向精简目录。**推荐 (a)**，最简且不涉及构建配置改动 | 2 |
| **CL-03** | `dist/`（需从干净状态重建） | 当前约 **1.2 GB**，含 `models-baseline-1028/` 61 GLB、`glb-test.html`/`glb-test3.html` 等历史残留 | 直接分发陈旧/混杂产物；CL-02 变更后若不重建，旧基线 GLB 仍在包内 | 在 CL-02 生效并确认 `public/` 干净后，`npm run build`（`tsc -b && vite build`）从干净状态重建；重建后复查 `dist/models-baseline-1028/` 应不存在。**不启动 dev server** | 3 |
| **CL-04** | `public/models/my-scifi/CREDITS.md:53-58` 的 `## __pptest` 幽灵条目 | 台账 8 条 / `my-scifi/` 实存 7 个 GLB（`__pptest.glb` 不存在） | 台账与实物不符；发布包副本已删该条目而源台账仍在（分叉，§0.3-6），会导致溯源混乱 | **删除该 5 行条目**（属台账编辑，锁释放后执行）；与 §4 的作者补齐**一次性双份同步**（源台账 + 发布包副本），避免二次分叉 | 4 |

**P1（本轮不要求处理，仅登记，来自审计）**：`.tmp/` 11,299 文件 / 7,404 GLB（57 个历史 dist 快照）、
37 个 `.blend1`、4 个 `.bak`、根级 `earthgame-旧版备份-20261024/` 20 GLB（已被 `.gitignore:35` 忽略）、
发布目录顶层未见旧版备份（本轮实测）。均为 P1，不在本轮 P0 范围。

**执行顺序（须审批后串行）**：

```
[前置] D3 冻结 + 并行会话提交释放锁 + 用户单独审批删除/移动项
   ↓
1. CL-01 broken-1105：确认存在则删除；已不存在则记录「已由并行会话清理」
2. CL-04 __pptest：与 §4 作者补齐合并为一次台账编辑（源 + 发布包副本双份同步）
3. CL-02 baseline：移出 public/ 或加 vite 排除（二选一，推荐移出）
4. CL-03 干净重建 dist/（npm run build），复查 dist/models-baseline-1028 不存在
5. 跑 §6 只读验收脚本取最终基线（209/209 + 96/96 + 全文件 0 差异 / 漂移清单已裁决）
```

> **删除需用户单独审批**：CL-01（删除 exe）、CL-02（移出/删除 61 GLB）、
> CL-03（清空重建 `dist/`）、CL-04（删除台账条目）**均属此列**。
> 本 Spec 及配套脚本**不含任何删除逻辑**（`ph-industrial-sync.mjs` 明确「只增不删」，
> `verify-release-integrity.mjs` 对「多余文件」只报告不删除）。

---

## 3. P0-3 CC-BY 作者补齐规格

### 3.1 为何是对外发布的许可硬伤

- `public/models/my-scifi/CREDITS.md:10-22` 中 `command-pod.glb` / `command-pod-b.glb` 标注
  **CC-BY 3.0**，但 `作者/标题` 字段均为 **`unknown`**；根 `CREDITS.md §6.2:179-180` 自述
  「正式对外发布时须在『关于』页补鸣谢；**当前仅内部使用**」。
- CC-BY 3.0 的核心义务（§4c / §4b）：分发（convey）作品或其改编件时，必须**以合理方式提供署名**
  —— 作者/权利人姓名、作品名、来源 URI、许可标识，并**说明是否作出改动**。
  `unknown` 不构成署名；**错误署名（misattribution）同样违反许可**，且比缺失更具误导性。
- 「内部使用」不成立为豁免：发布包 `发布/移山计划·地月方舟/` 是**对外分发的成品**，
  一旦分发即触发义务。因此这是**发布门 P0 硬伤**，不是文档美化项。
- 根 `CREDITS.md §8`（Poly Pizza 候选表）已建立**作者查证的方法先例**：
  「由页面 `Licence` / `og:title` 的 `Free Model By <作者>` 解析并二次复核」。本 Spec 沿用该口径。

### 3.2 操作流程（执行方按此走，须留存证据）

1. **原页面查证（两件分别做，不得合并推断）**
   - `command-pod.glb` ← `https://poly.pizza/m/5m29ktvPyZy`
   - `command-pod-b.glb` ← `https://poly.pizza/m/8oI7oWBA1V8`
   - 逐页记录：`og:title` 全文（`Free 3D Model By <作者>`）、作者主页链接（形如 `/u/<作者>`）、
     页面 `Licence` 字段、作品标题、抓取日期；**留存网页截图或原始 HTML 片段**作为审计证据。
2. **交叉复核**：与根 `CREDITS.md §8` 表（如 `8oI7oWBA1V8` → `Command pod`）、
   与 `manifest.json` 类台账比对；**一致才可落账，冲突以原页面为准**。
3. **双份同步落账**：把查证结果同时写入
   `public/models/my-scifi/CREDITS.md` **和** `发布/移山计划·地月方舟/models/my-scifi/CREDITS.md`，
   并同步根 `CREDITS.md §6.2`。**禁止只改一份**（§0.3-6 已出现分叉）。
   同时删除 `## __pptest` 幽灵条目（CL-04）。
4. **关于页鸣谢**：按 §3.5 模板在应用「关于」页落地（不是只放在 CREDITS.md 里）。
5. **验收**：按 §3.4 判据逐条核对后，方可标记为发布合规。

### 3.3 严禁臆造作者姓名

- 不得从模型名、文件名、其他台账条目、同站点其他模型、AI 推测中**反推/挪用**作者。
- 不得把「机器预查结果」（§3.6）或「发布包副本已有断言」**直接当作已查证事实**落进模板；
  它们只是**线索**，仍须执行方按 §3.2 独立查证并留存原页面证据。
- 模板中的 `[作者]` / `[作品名]` / `[来源 URL]` **保持占位符，不填任何值**（§3.5）。

### 3.4 验收判据（全部满足才算合规）

- [ ] 两件各有**原页面证据**（截图 / og:title / 作者主页 URL / Licence 字段 / 抓取日期）归档；
- [ ] 作者字段不再是 `unknown`，且与证据一致；无冲突台账残留；
- [ ] 源台账、发布包副本、根 `CREDITS.md §6.2` **三处一致**（`diff` 无分叉）；
- [ ] `## __pptest` 幽灵条目已从源台账删除，台账条数 = 实存 GLB 数（7）；
- [ ] 「关于」页含作者 / 作品名 / 来源 URL / **CC BY 3.0 许可标识 + 许可链接** / **改动说明**；
- [ ] 发布包内随附 `CREDITS.md`（`my-scifi/CREDITS.md`）可被最终用户读到；
- [ ] 所有台账编辑发生在**并行会话提交释放文件锁之后**（§0.2）。

### 3.5 「关于页鸣谢」文本模板（占位符，不填假值）

```
第三方模型署名 / Third-party model credits
------------------------------------------------
本作品使用了以下依 Creative Commons Attribution 3.0（CC BY 3.0）授权的 3D 模型，
依许可要求在此署名：

  《[作品名]》
  作者：[作者]
  来源：[来源 URL]
  许可：CC BY 3.0 — https://creativecommons.org/licenses/by/3.0/
  改动：[如有改动，须在此说明；无改动则写「未改动」]

  《[作品名]》
  作者：[作者]
  来源：[来源 URL]
  许可：CC BY 3.0 — https://creativecommons.org/licenses/by/3.0/
  改动：[如有改动，须在此说明；无改动则写「未改动」]

其余资产为 CC0 / 公共领域或本项目自研，逐件来源见随附 CREDITS.md。
```

> 说明：模板仅使用 `[作者]` / `[作品名]` / `[来源 URL]` 三个占位符；许可行与改动说明为
> CC-BY 3.0 义务项，须保留。**本 Spec 不填入任何具体作者/作品名**。

### 3.6 兜底路径（查不到作者时）

若任一页面无法访问、无作者字段、或作者与台账冲突且无法裁定：

1. **优先**：在 `poly.pizza` 用模型 ID / 标题检索作者主页或缓存页，再复核一次；
2. **仍查不到 → 二选一（均需用户单独审批）**：
   - **下架该两件**：从 `public/models/my-scifi/`、`发布/…/models/my-scifi/` 移除
     `command-pod.glb` / `command-pod-b.glb`，并从台账与「关于」页移除对应条目；
     重新核对引用该两件的场景（若有）是否回退到自研等价件；
   - **换 CC0 等价件**：用已登记为 CC0 / 公共领域的等价指挥舱段替换
     （如 `public/models/props/` 或 §8 中 CC0 候选，但 §8 为 CC-BY 3.0 不适用，须另择 CC0 件），
     更新文件名/引用/台账，并跑 §6 验收脚本确认 209/209 不变或按新数复核。
3. **禁止**：以「unknown」「Poly Pizza」「网络收集」等占位字样直接对外分发。

### 3.7 本轮机器预查（**仅线索，非模板内容，须执行方按 §3.2 人工复核并留存证据**）

| 模型 | 来源 URL | 页面 `og:title` 预查 | 作者主页 | 许可字段 |
|---|---|---|---|---|
| `command-pod.glb` | `https://poly.pizza/m/5m29ktvPyZy` | `Mk12 command pod - Free 3D Model By Poly by Google` | `https://poly.pizza/u/Poly%20by%20Google` | Creative Commons Attribution |
| `command-pod-b.glb` | `https://poly.pizza/m/8oI7oWBA1V8` | `Command pod - Free 3D Model By Poly by Google` | `https://poly.pizza/u/Poly%20by%20Google` | Creative Commons Attribution |

- 该预查说明「作者可查得」，主路径大概率不必走 §3.6 兜底；但**机器抓取摘要不是可归档证据**，
  仍须执行方留存原页面截图 / HTML 并二次复核。
- 与根 `CREDITS.md §8:245`（`Command pod | Poly by Google | CC-BY 3.0 | 8oI7oWBA1V8`）一致，
  互为佐证；`5m29ktvPyZy` 在 §8 无对应条目，须单独以原页面为准。
- **分叉现状（§0.3-6）**：发布包副本已写入上述作者断言并删去 `__pptest`，源台账仍为 `unknown`。
  ⇒ 落账时须**双份同步**，且不得直接采信副本内容。

---

## 4. P0-4 台账交叉引用：根 `CREDITS.md` 精确 diff 建议

> **待并行会话提交后再执行**（`CREDITS.md` 当前 ` M`，§0.2）。
> 以下为**建议 diff（示意）**，行号以执行时实际文件为准，须人工套用；本轮不改动文件。
> 目标：补 `models-baseline-1028/`（派生/备份副本说明）与 `ph-industrial/CREDITS.md` 交叉引用，
> 并把 §6.4 的「209/209」明确为 GLB 口径，避免再次用 GLB 数掩盖全文件差异。

```diff
--- a/CREDITS.md
+++ b/CREDITS.md
@@ -193,8 +193,30 @@
 ### 6.4 发布包同步（2026-11-06）

-- `发布/移山计划·地月方舟/models/` 与 `public/models/` 逐文件比对：**209 / 209，缺失 0**。
+- `发布/移山计划·地月方舟/models/` 与 `public/models/` 的 **GLB 口径**逐文件比对：
+  **209 / 209，缺失 0**。（注：209/209 仅统计 `*.glb`；**全文件口径**另见 §6.5，
+  须包含 `.gltf/.bin/.jpg/.md/.png` 等，**不能只数 GLB**。
+  验收脚本：`production/polish/specs/verify-release-integrity.mjs`。）
 - 便携包 exe 已用 `npm run tauri build --no-bundle --features custom-protocol` 重新内嵌最新前端。
-- 若后续再新增 GLB，须整目录增量同步发布包 `models/`，否则桌面版会缺模型。
+- 若后续再新增**任何模型文件（不限 GLB）**，须整目录增量同步发布包 `models/`，
+  否则桌面版会缺模型。
+
+### 6.5 `public/models/ph-industrial/` 交叉引用（2026-11-07 补登）
+
+| 项 | 内容 |
+|---|---|
+| 来源 / 许可 | Poly Haven（polyhaven.com）· **CC0 1.0 Universal**（可商用 / 可修改 / 免署名，本登记为自愿溯源）|
+| 逐件台账 | **`public/models/ph-industrial/CREDITS.md`**（13 件清单、文件格式说明、接线写法、获取方式）|
+| 文件构成 | 13 `.gltf` + 13 `.bin` + 69 `textures/*.jpg` + 1 `CREDITS.md` = **96 文件**（约 70 MB，**0 个 GLB**）|
+| 接入状态 | **当前 `src/` 零引用（未接入）**，仅为预置素材；`CREDITS.md:31` 预写 `useGLTF('/models/ph-industrial/{name}/{name}_1k.gltf')` 接线写法，接入前须完成同步与 Tauri 相对路径工程验证（见 PH6-IMPL-04 §1.5）|
+| 发布包同步 | 须整目录增量同步至 `发布/移山计划·地月方舟/models/ph-industrial/`（**96/96**）；幂等脚本 `production/polish/specs/ph-industrial-sync.mjs` |
+
+> 注意：`.gltf` 为多文件格式，内部以相对 URI 引用同名 `.bin` 与 `textures/*.jpg`；
+> 桌面版 Tauri `custom-protocol` 下该相对路径能否正确解析**尚待工程验证**，不得据此写「已接入 / 可用」。
+
+### 6.6 `public/models-baseline-1028/`（派生 / 备份副本说明，2026-11-07 补登）
+
+- 性质：**2026-10-28 基线备份 / 派生副本**，非运行时资产，不与 `public/models/` 现行资产等同；
+  仅用于回滚对照，逐件来源与许可沿用其对应现行资产的 §1–§6 条目。
+- 现状：68 文件 / 其中 61 个旧基线 GLB（约 294 MB）。因位于 `public/` 下
+  （但在 `public/models/` **之外**），被 vite 原样拷入 `dist/models-baseline-1028/`（实测 61/61），
+  白增生产包体积。
+- 处置（P0-2 / **删除需用户单独审批**）：移出 `public/` 生产目录（如归档至
+  `reference-models/`，已被 `.gitignore:42` 忽略）或加 vite 构建排除规则；随后从干净状态重建 `dist/`。
+- 本目录**不在 `public/models/` 之内**，故不随发布包 `models/` 分发，也不计入
+  §6.4 / §6.5 发布包完整性验收的 src 口径。

 ---
```

**同时建议（不在本 diff 内，因文件被锁、且属 §3 / CL-04）**：

- `public/models/my-scifi/CREDITS.md`：删除 L53-58 `## __pptest` 幽灵条目；
  把 `command-pod` / `command-pod-b` 的 `作者/标题: unknown` 按 §3.2 查证结果补齐；
  **与发布包副本一次性双份同步**。
- 根 `CREDITS.md §6.2:179-180`：把「当前仅内部使用」改为「对外分发前已完成关于页鸣谢（见 §3）」，
  并与补齐后的作者字段保持一致。

---

## 5. 发布包完整性「只读」验收脚本

- 独立文件：**`production/polish/specs/verify-release-integrity.mjs`**
- **纯只读**：不写、不改、不删任何文件；本轮即可随时运行取基线（已实测可运行）。
- **三口径同时校验，不能只数 GLB**：
  1. **GLB 口径**：`*.glb` 文件集合（src/dst），输出缺失 / 多余；
  2. **全文件口径**：所有文件集合（含 `.gltf/.bin/.jpg/.md/.png`），输出缺失 / 多余；
  3. **内容口径**：同名文件 `size + sha256` 一致性（补齐审计「文件名级」未覆盖的内容级漂移，§0.3-5）。
- 对「多余文件」**只报告、不删除**（删除需用户单独审批）。
- 参数：`--no-hash`（仅文件集，秒级）、`--strict`（内容漂移也判失败）、`--json`、
  `--src <dir>` / `--dst <dir>`。
- 退出码：`0`=文件集一致（漂移仅告警）；`1`=存在缺失/多余；`2`=`--strict` 下存在内容漂移；
  `3`=目录不存在。

**用法与验收命令（同步后期望「209/209 + 96/96」）**

```bash
# 仓库根目录 E:\earthgame 下
node production/polish/specs/verify-release-integrity.mjs            # 完整（含 sha256）
node production/polish/specs/verify-release-integrity.mjs --no-hash   # 仅文件集，秒级
node production/polish/specs/verify-release-integrity.mjs --strict    # 发布门严格模式
node production/polish/specs/verify-release-integrity.mjs --json      # 机器可读

# 配套「209/209 + 96/96」验收命令
diff -rq "public/models" "发布/移山计划·地月方舟/models" | wc -l                 # 期望 0
find "public/models" -name "*.glb" -type f | wc -l                               # 期望 209
find "发布/移山计划·地月方舟/models" -name "*.glb" -type f | wc -l             # 期望 209
find "public/models/ph-industrial" -type f | wc -l                               # 期望 96
find "发布/移山计划·地月方舟/models/ph-industrial" -type f | wc -l             # 期望 96
```

**本轮实测输出（17:55 基线，只读）**：

- `--no-hash`：GLB `209/209`（缺失 0 / 多余 0）；全文件 `314/314`（缺失 0 / 多余 0）；
  `ph-industrial 96/96`；**文件集完整性 PASS**。
- 完整校验：文件集 PASS；**内容漂移 32 项**（26 项 `opt/` 派生件 + 4 项 `SM_*` +
  `nasa/spacesuit-z2.glb` + `my-scifi/CREDITS.md`），非 `--strict` 仅告警。

<details>
<summary>脚本源码（与独立文件一致）</summary>

```js
#!/usr/bin/env node
/**
 * PH6-IMPL-04 · 发布包完整性「只读」验收脚本（GLB / 全文件 / 内容 三口径）
 * 不写、不改、不删任何文件。输出缺失 / 多余 / 内容漂移三类清单。
 * 用法：node production/polish/specs/verify-release-integrity.mjs [--no-hash] [--strict] [--json]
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
if (!existsSync(SRC) || !existsSync(DST)) { console.error('[FATAL] 目录不存在'); process.exit(3) }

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

const srcAll = walk(SRC), dstAll = walk(DST)
const srcSet = new Set(srcAll), dstSet = new Set(dstAll)
const missing = srcAll.filter(f => !dstSet.has(f))
const extra = dstAll.filter(f => !srcSet.has(f))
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
    const s = join(SRC, rel), d = join(DST, rel)
    const ss = statSync(s).size, ds = statSync(d).size
    if (ss !== ds) { drift.push({ rel, reason: 'size', srcSize: ss, dstSize: ds }); continue }
    const [sh, dh] = await Promise.all([sha256(s), sha256(d)])
    if (sh !== dh) drift.push({ rel, reason: 'sha256', srcSha: sh.slice(0, 12), dstSha: dh.slice(0, 12) })
  }
}
const report = {
  src: SRC, dst: DST, hashChecked: !NO_HASH,
  glb: { src: srcGlb.length, dst: dstGlb.length, missing: missingGlb, extra: extraGlb },
  full: { src: srcAll.length, dst: dstAll.length, missing, extra },
  phIndustrial: { src: phSrc.length, dst: phDst.length, missing: phMissing },
  drift: { count: drift.length, skipped: NO_HASH, items: drift },
}
if (JSON_OUT) console.log(JSON.stringify(report, null, 2))
else {
  const dump = (t, l, m) => {
    if (!l.length) { console.log(`${t}: (无)`); return }
    console.log(`${t}: ${l.length}`)
    for (const x of l) console.log(`  ${m} ${typeof x === 'string' ? x : x.rel + (x.reason ? `  [${x.reason}]` : '')}`)
  }
  console.log('='.repeat(72))
  console.log('PH6-IMPL-04 发布包完整性验收（只读 · 三口径）')
  console.log(`[GLB 口径]      public/models = ${srcGlb.length} | 发布包 = ${dstGlb.length}  => 209 / 209`)
  console.log(`[全文件口径]    public/models = ${srcAll.length} | 发布包 = ${dstAll.length}`)
  console.log(`[ph-industrial] public = ${phSrc.length} / 发布包 = ${phDst.length}      => 96 / 96`)
  console.log(`[内容漂移]      ${NO_HASH ? '(跳过)' : drift.length}`)
  console.log('-'.repeat(72))
  dump('缺失文件（src→dst 需同步）', missing, 'MISSING')
  dump('多余文件（只报告，删除需用户单独审批）', extra, 'EXTRA')
  dump('GLB 缺失', missingGlb, 'MISSING-GLB')
  dump('GLB 多余', extraGlb, 'EXTRA-GLB')
  dump('ph-industrial 缺失', phMissing, 'MISSING-PH')
  dump('内容漂移清单（人工判定是否预期）', drift, 'DRIFT')
  const setClean = !missing.length && !extra.length && !missingGlb.length && !extraGlb.length
  console.log(`文件集完整性: ${setClean ? 'PASS' : 'FAIL'}`)
  console.log(`内容一致性:   ${NO_HASH ? '未校验' : drift.length === 0 ? 'PASS' : `${drift.length} 项漂移`}`)
  console.log('='.repeat(72))
}
if (missing.length || extra.length || missingGlb.length || extraGlb.length) process.exit(1)
if (STRICT && drift.length) process.exit(2)
process.exit(0)
```

</details>

---

## 6. 待查证 / 未完成项汇总（Handoff）

| # | 事项 | 状态 | 责任/前置 |
|---|---|---|---|
| 1 | `command-pod` / `command-pod-b` 作者按原页面**人工复核并留存截图/HTML 证据** | **待查证**（§3.7 仅机器预查线索） | 执行方；锁释放后 |
| 2 | 源台账 / 发布包副本 / 根 `CREDITS.md §6.2` 三处作者与 `__pptest` 双份同步 | **待执行**（现分叉，§0.3-6） | 锁释放后 |
| 3 | Tauri `custom-protocol` 下 `.gltf → .bin → textures/` 相对路径解析 | **待工程验证**（§1.5） | engineering-lead / 接线前硬门 |
| 4 | 32 项内容级漂移是否「预期」（`opt/` 派生件重生成 / 4 个 `SM_*` 新版 / `spacesuit-z2` / CREDITS 分叉） | **待人工裁决**（§0.3-5） | 主理人 + 资产负责人 |
| 5 | 路径 A / B 最终选型（推荐「先 A 补齐、后 B 审批移出」） | **待主理人裁决**（§1.2） | team-lead |
| 6 | CL-01~CL-04 的删除 / 移动 / 重建 | **删除需用户单独审批**；本轮未执行 | 用户 |
| 7 | 并行会话文件锁释放时机 + D3 全项目冻结 | **未达成** | 主理人统一门控 |
| 8 | `HEAD` 已由 `7f06adc` → `00e6741`，工作树 37 项变动 | 执行前须重跑 §5 脚本取新基线 | 主理人 |

## 7. 交付物清单

| 类型 | 路径 | 说明 |
|---|---|---|
| Spec 正文 | `production/polish/specs/PH6-IMPL-04-release-cleanup.md` | 本文件 |
| 幂等同步脚本 | `production/polish/specs/ph-industrial-sync.mjs` | P0-1 路径 A；dry-run 默认，`--apply` 需 `--tree-frozen`；只增不删 / 不覆盖冲突 / 逐文件 sha256 |
| 只读验收脚本 | `production/polish/specs/verify-release-integrity.mjs` | GLB + 全文件 + 内容三口径；输出缺失/多余/漂移清单；只报告不删除 |

**删除项清单（供用户单独审批，本轮未执行）**：CL-01 `…exe.broken-1105`（22.7 MB）、
CL-02 `public/models-baseline-1028/` 61 GLB（约 294 MB，移出/排除）、CL-03 清空重建 `dist/`、
CL-04 `public/models/my-scifi/CREDITS.md:53-58` `__pptest` 条目。

> 三个文件均为本轮**新建**于 `production/polish/specs/`，未改动任何既有资产、台账、
> `src/`、构建配置或脚本；未执行任何复制/移动/删除；未 git add / commit；未启动 dev server / e2e。
