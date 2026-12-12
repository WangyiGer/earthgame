# PH6-IMPL-03 · 回归矩阵 harness 修缮规格（v2 · 前提核对后重写）

> **任务**：PH6-IMPL-03（P0，用户裁决 D3「先修缮量具，再跑门控」首要项）· 执行者 impl-spec-3 · 2026-11-07
> **v2 修订说明**：主理人 2026-11-07 实地核对后纠正前提——派活时给出的「超时键名失效」「漏 9 套 e2e」**已被并行会话修复并体现在当前工作树**，不再是缺陷。本版据此重写：§0 先做「前提核对」如实区分「已修 / 仍缺」，**交付重心收敛到两处真缺口（F-02 报告防覆盖、F-09 `--web` 执行缺口）**，其余 Deliverable 改为「验证」与「核实」，用例数按 27。
> **性质**：**只出 Spec + 可执行脚本草案，不实际跑全量回归**。本轮未修改 `scripts/` 下任何文件、未跑任何 e2e、未启动 dev server、未 git add/commit。
> **产出**：本文件（`production/polish/specs/PH6-IMPL-03-regression-harness.md`）。唯一需要落地的代码改动（§3 F-02）以精确 diff 给出，由**发布执行人在冻结 commit 上套用并实测**；F-09 是执行缺口，无需改代码。
> **判定口径**：沿用 `production/polish/PH6-QA-01-playtest-and-gate.md` §1.2 / §1.3 / §1.4，不擅自放宽；门控只认脚本结论行，不认文档数字。

---

## §0 前提核对（2026-11-07 实测）

> 本节按主理人要求置于开头，**如实写明哪些缺陷已被并行会话修复、哪些仍存在**，避免本资产以后被误读成「量具还烂着」。全部结论来自本轮只读复核（`Read` / `git status` / `git rev-parse` / 只读 `node -e`），**未运行任何测试套件**。

### 0.1 已被并行会话修复、体现在当前工作树的项（**勿再当缺陷**）

| 派活时前提 | 当前实测（2026-11-07） | 状态 |
|---|---|---|
| F-01「`CASES` 键 `timeout:` ↔ `:109` 读 `c.timeoutMs` → 超时全失效」 | 键名**已统一为 `timeoutMs`**：`regression.mjs:27-32` 注释明写「QA 线 release-blocker 修复：键名统一为 timeoutMs」；`CASES`（`:33-63`）27 条**全部带有效 `timeoutMs`**（300000 / 420000 / 480000 / 180000）；执行处 `regression.mjs:144` 为 `timeout: c.timeoutMs`（行号较派活时的 :109 因新增自检而下移） | ✅ **已修** |
| F-03「18 用例漏 9 套 e2e」 | `CASES` 已 **21 套 e2e + 6 套 smoke = 27 条**，含 `campaign / m3 / n01 / n04 / n15 / t2-12 / t4-10 / t5-04 / t6-09` 全部原漏项 | ✅ **已修** |
| （新增）覆盖率自检 | `regression.mjs:65-77`：扫 `scripts/e2e-*.mjs`，未登记即 `console.error + process.exit(4)`；并校验每条 `timeoutMs` 为有效正数，失准同样 `exit 4` | ✅ **已加** |
| （新增）报告覆盖字段 | `regression.mjs:180-186` `report.coverage = { e2eOnDisk, e2eListed, smokeListed, casesTotal, uncovered }` | ✅ **已加** |
| （附带）结论行正则 / TIMEOUT 判定 | `:111-123` 新 `VERDICT_RE` 认 6 种结论行 + `logFailed`；`:151` 把 `ETIMEDOUT` 纳入 `TIMEOUT` | ✅ **已加** |
| `precheck` 命名 / 描述 | `precheck-desktop-acceptance.mjs:28-30` 三项 `timeoutMs`（regression 项 1800000），描述已改「27 用例（21 e2e + 6 smoke）」；`:88` 执行处读 `pc.timeoutMs` | ✅ **已统一** |

### 0.2 **仍成立的两处真缺口（本 Spec 交付重点）**

| 缺口 | 当前实测证据 | 性质 |
|---|---|---|
| **F-02 报告防覆盖未修** | `.tmp/regression/report.json` 仍是 `at=2026-11-07T02:48:39.512Z`、`ok:2`、`fail:0`、`results` **仅 economy/f1 两用例**（`node scripts/regression.mjs <filter>` 筛选运行覆盖的结果）；`regression.mjs:174-188` 的 `report` 对象**没有 `full` / `runId` / `commit`**，`:189` 仍**无条件**写 `report.json`，**无 `report-filtered.json` 隔离** | 真·**代码缺口**，需精确 diff（§3） |
| **F-09 `--web` 预检从未真跑** | `precheck-desktop-acceptance.mjs:80` `runWeb = process.argv.includes('--web')`、`:88` 用 `pc.timeoutMs`、`:91/:94` 会 `result.web.push({pass:true/false})` —— **代码功能完整、无 bug**；但最新 `screenshots/manual-acceptance/precheck-2026-11-07T09-53-29-164Z.json` 仍是 `"web": []`（`static` 四项全 present），证明**从未带 `--web` 执行**；而 `docs/验收-桌面版-检查单.md:24-30` §A 与总览却称「自动化预检已完成 / 全绿 / 真人无需重做」 | **执行缺口 + 门控前置条件**，非代码缺陷（§4） |

### 0.3 本轮只读核实（命令 + 实测数字，不臆断）

主理人要求「核对 `e2eFiles.length` 与 `e2eListed` 是否相等，用命令验证」。复刻 `:65-68` 自检逻辑的只读命令（无正则转义、可复现）：

```bash
cd /e/earthgame && node -e 'const fs=require("fs");const s=fs.readFileSync("scripts/regression.mjs","utf8");const q=String.fromCharCode(39);const key="file: "+q;const files=[];let i=0;while((i=s.indexOf(key,i))!==-1){const a=i+key.length;const b=s.indexOf(q,a);files.push(s.slice(a,b));i=b+1;}const e2e=files.filter(f=>f.startsWith("e2e-"));const smoke=files.filter(f=>f.startsWith("smoke-"));const D=fs.readdirSync("scripts").filter(f=>f.startsWith("e2e-")&&f.endsWith(".mjs")).sort();const U=D.filter(f=>!e2e.includes(f));const T=s.split("timeoutMs:").length-1;console.log("e2eOnDisk="+D.length,"e2eListed="+e2e.length,"equal="+(D.length===e2e.length),"uncovered="+JSON.stringify(U));console.log("smokeListed="+smoke.length,"casesTotal="+(e2e.length+smoke.length),"timeoutMsCount="+T);'
```

**实测输出**：
```
e2eOnDisk=21  e2eListed=21  equal=true  uncovered=[]
smokeListed=6  casesTotal=27  timeoutMsCount=27
```
→ 覆盖完整（`equal=true`、`uncovered=[]`）、27 条用例全部带 `timeoutMs` 字段。

其它只读核实：
```
git rev-parse HEAD                                   → 00e67416001bc5dff6b9bb983e065a6985af2486
grep -n "timeout: c.timeoutMs" scripts/regression.mjs → 144:        timeout: c.timeoutMs,
cat .tmp/regression/report.json                     → at=02:48:39Z / ok:2 / fail:0 / results=2 / 无 full,runId,commit
最新 precheck-*.json                                → precheck-2026-11-07T09-53-29-164Z.json, web=[]
```

### 0.4 文件锁与硬约束状态

- 主理人核对：`regression.mjs` / `precheck-desktop-acceptance.mjs` **干净、无占用**。本轮收尾复核 `git status -s -- <两文件>` 显示为 ` M`（并行会话对量具的既成修复、未提交，**非本轮写入**）——两者指向同一批已修复改动，不影响「已修」结论。按硬约束，**本轮不实际 Edit、不覆盖**这两个文件；§3 的 diff 仅写进本 Spec 供冻结后套用。
- HEAD 仍在变动（派活证据记 `7f06adc`，实测 `00e6741`），**工作树未冻结**，印证 D3「须在全项目冻结代码状态下跑门控」尚未成立。本 Spec 所有「冻结 commit」为占位符 `<FROZEN_COMMIT>`，现场取值。
- 未触碰 `src/game/*`、`src/three/SceneCanvas.tsx`（Spec-2）、`scripts/e2e-m1.mjs`（Spec-1）；`e2e-m1.mjs` 的 600/1000ms 判据不动。

---

## §1 Deliverable 1 · 验证超时确实生效（原「1 行修复」改为「验证」）

### 1.1 现状确认（不再需要修复）

- `regression.mjs:144` 实测为 `timeout: c.timeoutMs`，与 `CASES:33-63` 的 `timeoutMs` 键一致 → F-01 已消除。
- `:151` `status = e.killed || e.signal || e.code === 'ETIMEDOUT' ? 'TIMEOUT' : 'FAIL'`，超时会被正确归类。
- 静态确认命令：`grep -n "timeout: c.timeoutMs" scripts/regression.mjs`（期望命中 `:144`）、`grep -c "timeoutMs:" scripts/regression.mjs`（期望 ≥27）。

### 1.2 验证超时「真的生效」——造必挂起假用例，不污染真实用例表

**原则**：不往 `CASES` 塞假用例、不改任何真实 e2e/smoke。用**独立临时探针**复刻 `regression.mjs:142-151` 的 `execFileSync` 调用形态。

**验证脚本草案**（发布执行人落 `.tmp/timeout-verify.mjs` 运行，验完即删）：

```js
// .tmp/timeout-verify.mjs
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
const probe = '.tmp/timeout-probe.mjs'
fs.writeFileSync(probe, 'setTimeout(() => {}, 600000)\n')   // 必定挂起 10 分钟
const LIMIT = 3000
const t0 = Date.now()
let killed = false, signal = null, status = 'NO_THROW'
try {
  execFileSync(process.execPath, [probe], { timeout: LIMIT, encoding: 'utf8' })
} catch (e) {
  killed = e.killed === true
  signal = e.signal ?? null
  status = e.killed || e.signal || e.code === 'ETIMEDOUT' ? 'TIMEOUT' : 'FAIL' // 复刻 :151
}
const ms = Date.now() - t0
fs.rmSync(probe, { force: true })
console.log({ killed, signal, status, ms })
const pass = killed && signal && status === 'TIMEOUT' && ms < LIMIT + 3000
console.log(pass ? 'TIMEOUT-PROBE OK' : 'TIMEOUT-PROBE FAILED')
process.exitCode = pass ? 0 : 1
```

**判据（三条全中）**：① `killed===true` 且 `signal` 非空（确被 kill，非自行退出）；② `status==='TIMEOUT'`；③ `ms≈3000ms`（远小于探针 600000ms，证明确被外层超时截断）。
**对照**：临时把 `timeout: LIMIT` 改 `timeout: undefined`、探针改 `setTimeout(...,8000)` 再跑，应见 `killed=false`、`ms≈8000`（复现旧「无超时」行为），验证完改回 `LIMIT`。

---

## §2 Deliverable 2 · 核实覆盖完整性（原「补齐 9 套」改为「核实」）

### 2.1 自检机制已存在，无需再补用例

`regression.mjs:65-77` 已实现「量具自检」：
```js
const e2eFiles = fs.readdirSync(path.join(ROOT,'scripts')).filter(f=>/^e2e-.*\.mjs$/.test(f)).sort()
const listed = new Set(CASES.map(c=>c.file))
const uncovered = e2eFiles.filter(f=>!listed.has(f))
if (uncovered.length) { console.error('⛔ 量具失准：…未纳入矩阵'); process.exit(4) }
const badTimeout = CASES.filter(c=>!Number.isFinite(c.timeoutMs)||c.timeoutMs<=0)
if (badTimeout.length) { console.error('⛔ 量具失准：…缺少有效 timeoutMs'); process.exit(4) }
```

**回归价值（今后新增 e2e 未登记即拒跑）**：这是把「漏跑假绿」从「靠人记得登记」升级为「结构性不可能」——任何人新增 `scripts/e2e-*.mjs` 却忘了加进 `CASES`，矩阵**启动即 `exit 4` 拒绝跑**，而不是悄悄跑一份不全的「全量」。配合 `report.coverage.uncovered`（§3 判据），覆盖完整性在「启动前拦截」+「报告可核验」两端都有保障。这比派活时设想的「补一张静态表」更强，故本 Spec **不再给出补用例 diff**。

### 2.2 命令核对相等（已完成，见 §0.3）

`e2eOnDisk=21`、`e2eListed=21`、`equal=true`、`uncovered=[]`、`smokeListed=6`、`casesTotal=27`、`timeoutMsCount=27`。**当前无漏项**，门控期望用例数按 **27**（21 e2e + 6 smoke）。

> 跨文档一致性提醒：`PH6-QA-01-playtest-and-gate.md` §1.3 [3] / §5.3 仍写 `cases=18`，与当前 27 用例矩阵不一致。按主理人本轮裁定「用例数按 27」，建议由主理人回写 QA 草案为 `cases=27`（属收紧、非放宽），impl-spec-3 不擅自改他人文档。

### 2.3 超时值档位（登记，不调整）

`CASES` 现值：`loop=480000`、`campaign / t2-12 / t5-04 / t6-09 = 420000`、其余 e2e `300000`、smoke `180000/240000`。`g3`（240 点 Raycaster 比对）与 `campaign`（双路径 CH.1→CH.7 循环 helper）为耗时高危；`precheck` 的 regression 项已给 `1800000`（30 min）外层超时，足以容纳 27 用例串跑。**本 Spec 不放宽、不预设新值**；若冻结后实测 `ELAPSED` 逼近某用例超时，由发布执行人依当次日志上调并留档（列入 §6 待实测）。

---

## §3 Deliverable 3 · F-02 报告防覆盖（真缺口 #1 · 本 Spec 唯一需落地的代码改动）

### 3.1 根因

`regression.mjs:189` 无条件写同一文件：
```js
fs.writeFileSync(path.join(LOG_DIR, 'report.json'), JSON.stringify(report, null, 2), 'utf8')
```
无论 `picked = CASES`（全量 27）还是 `picked = CASES.filter(...)`（筛选）都覆盖 `report.json`；且 `report`（`:174-188`）只有 `at/totalMs/ok/fail/edge/coverage/results`，**无 `full` / `runId` / `commit`**，无法区分「筛选」与「全量」、无法锚定被测版本。现存 `report.json`（2 用例 `fail:0`）即由此产生 → 任何「report.json 全绿」作门控依据都是**假绿信号**。

### 3.2 精确 diff（基于当前行号，供冻结后套用；本轮不实际 Edit）

```diff
--- a/scripts/regression.mjs
+++ b/scripts/regression.mjs
@@ -83,6 +83,13 @@ const args = process.argv.slice(2)
 const filters = args.filter((a) => !a.startsWith('--'))
+const full = filters.length === 0                  // 无位置参数=全量(true)；带 filter=筛选(false)
 const picked = filters.length ? CASES.filter((c) => filters.some((f) => c.name.includes(f) || c.file.includes(f))) : CASES
+const commit = (() => {
+  try { return execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim() }
+  catch { return 'unknown' }
+})()
+const runId = `${new Date().toISOString().replace(/[:.]/g, '-')}-${process.pid}`
 if (!picked.length) {
@@ -172,6 +179,9 @@ const totalMs = Date.now() - t0
 const report = {
+  runId,
+  full,
+  commit,
   at: new Date().toISOString(),
   totalMs,
   ok: okCount,
@@ -186,4 +196,7 @@ const report = {
   results: results.map(({ name, file, status, pass, fail, verdict, ms }) => ({ name, file, status, pass, fail, verdict, ms })),
 }
-fs.writeFileSync(path.join(LOG_DIR, 'report.json'), JSON.stringify(report, null, 2), 'utf8')
+// 筛选运行不得覆盖全量报告：写独立文件；门控只读 full===true 的 report.json
+const reportName = full ? 'report.json' : 'report-filtered.json'
+fs.writeFileSync(path.join(LOG_DIR, reportName), JSON.stringify(report, null, 2), 'utf8')
```

| 字段 | 取值 | 用途 |
|---|---|---|
| `full` | `filters.length === 0` | 门控只读 `full===true` 那份；`--list`（`:80-83`）在构造 report 前 `exit 0`，不受影响 |
| `runId` | `at` 时间戳去 `:` `.` + `-pid`（或 `crypto.randomUUID()`） | 唯一标识本次运行，关联日志 |
| `commit` | `git rev-parse HEAD`，失败回退 `'unknown'` | 锚定被测版本（F-07 版本可复现） |

**防覆盖双保险**：① 筛选运行物理写 `report-filtered.json`（带 `full:false`），全量写 `report.json`（带 `full:true`）；② 即便有人误拷，门控强制 `full===true` 才认。

### 3.3 门控判据（主理人指定，逐条满足）

```
results.length === 27
  && fail === 0
  && full === true
  && coverage.uncovered.length === 0
  && at 晚于冻结 commit
```

**校验脚本草案** `.tmp/gate-check.mjs`（冻结后运行）：

```js
// 用法: node .tmp/gate-check.mjs <FROZEN_COMMIT>
import fs from 'node:fs'
import { execFileSync } from 'node:child_process'
const FROZEN = process.argv[2]
const r = JSON.parse(fs.readFileSync('.tmp/regression/report.json', 'utf8'))
const commitTime = execFileSync('git', ['show', '-s', '--format=%cI', FROZEN], { encoding: 'utf8' }).trim()
const checks = {
  full_true:               r.full === true,
  cases_27:                r.results.length === 27,
  cases_match_coverage:    r.results.length === (r.coverage?.casesTotal ?? 27),
  fail_zero:               r.fail === 0,
  all_status_ok:           r.results.every((x) => x.status === 'OK'),
  uncovered_zero:          Array.isArray(r.coverage?.uncovered) && r.coverage.uncovered.length === 0,
  commit_anchor:           !!r.commit && r.commit !== 'unknown' && r.commit === FROZEN,
  at_after_commit:         Date.parse(r.at) > Date.parse(commitTime),
}
console.log(checks)
const pass = Object.values(checks).every(Boolean)
console.log(pass ? 'GATE-REPORT OK' : 'GATE-REPORT FAILED')
process.exitCode = pass ? 0 : 1
```

> `at 晚于冻结 commit` 用 `git show -s --format=%cI <FROZEN>` 取带时区提交时间，`Date.parse` 比较，防止拿 11-07 02:48 的旧筛选报告充当新全量证据。补充人工核对 `runId` 与当次 `.tmp/regression/*.log` 时间戳一致。

---

## §4 Deliverable 4 · F-09 `--web` 预检执行缺口（真缺口 #2 · **非代码缺陷**）

> 按主理人裁定：**代码是好的，缺的是执行**。本节按「执行缺口 + 门控前置条件」写，不把它当脚本 bug、不给脚本改动 diff。

### 4.1 代码已就绪（实测确认）

`scripts/precheck-desktop-acceptance.mjs`：
- `:80` `const runWeb = process.argv.includes('--web')` —— 开关检测存在；
- `:81-97` `if (runWeb)` 串行跑三项 `e2e-loop` / `verify-elevator-ride` / `regression`（`:27-31`），`:88` `execFileSync('node', [p], { timeout: pc.timeoutMs })`；
- `:91` 成功 `result.web.push({ name, pass: true, sec })`、`:94` 失败 `result.web.push({ name, pass: false, err })` 并 `ok=false`。

→ **只要带 `--web` 真跑，`web[].pass` 就会落盘**，功能完整。

### 4.2 缺口性质：执行 + 证据/文档不符

- 最新 `screenshots/manual-acceptance/precheck-2026-11-07T09-53-29-164Z.json` 仍为 `"web": []`（`static` 四项 `present:true`），说明该次运行**未带 `--web`**，走了 `:98-102` else 分支，三项自动化**零执行**。
- `docs/验收-桌面版-检查单.md:24-30` §A 与总览却写「自动化预检结果（已完成，真人无需重做）」并列出 LOOP OK / VERDICT PASS / 「17 套回归 详见 `.tmp/regression/report.json`」—— 而那份 report.json 实为 **2 用例筛选运行**（§3.1）。
- 结论：这是「**报告/文档声称全绿，但缺一次带 `--web` 的真实执行**」的证据缺口，不是脚本功能缺陷。此前「自动预检全绿」为假，根源是**把静态就绪（脚本存在 + exe 存在）误当作自动化预检已跑且通过**，且从未补跑 `--web`。

### 4.3 门控前置条件 + 真跑命令（发布执行人待跑）

**前置**（三项脚本均依赖 `scripts/lib/capture.mjs:31` `BASE_URL=http://127.0.0.1:5190/?nolock&capture`）：
1. dev server `npm run dev`（5190 strictPort，全局仅 1 实例），`curl -sf http://127.0.0.1:5190/ >/dev/null && echo DEV_OK`；
2. 系统 Edge 就位（`capture.mjs:24` 硬编码路径）；
3. 清残留 headless Edge（避免 `ERR_INSUFFICIENT_RESOURCES` / Vite 500 → INVALID）；
4. `regression.mjs` 文件锁（`:25/.tmp/regression.lock`）：三项**串行**跑，跑前确认无其它 regression 实例在跑。

**真跑命令**：
```bash
cd /e/earthgame
node scripts/precheck-desktop-acceptance.mjs --web
```

**验收判据**：最新 `precheck-<ts>.json` 须满足 `web.length === 3 && web.every(x => x.pass === true)`，且 `generatedAt` 晚于冻结 commit。校验：
```bash
node -e '
const fs=require("fs"),p="screenshots/manual-acceptance";
const f=fs.readdirSync(p).filter(x=>/^precheck-.*\.json$/.test(x)).sort().pop();
const r=JSON.parse(fs.readFileSync(p+"/"+f,"utf8"));
const ok=r.web.length===3 && r.web.every(x=>x.pass===true);
console.log(f,"web="+r.web.length,"allPass="+ok,r.web.map(x=>x.name+":"+x.pass).join(" "));
process.exit(ok?0:1);'
```
> `web: []`（未带 `--web` 的历史报告）一律判「**未跑**」，不得当作通过。检查单 §A 与总览「自动预检全绿」须以此 `web 3/3 pass` 报告为唯一依据后再回写（含把「17 套回归」的漂移表述改为 27）。

> **（可选、非必修、非代码缺陷）门控读取侧防呆**：读取 precheck 报告时建议显式要求 `web.length===3` 且每项 `pass===true`；空数组一律判未跑。此为门控**读取**加固，不改变「脚本无 bug」的裁定，也不要求改 `precheck` 源码。

---

## §5 Deliverable 5 · P0 门控顺序清单（按 27 用例）

### 5.1 顺序原则

**先确认量具（§1/§2 验证 + §3 F-02 落地）→ 冻结 commit → 构建门 → 先跑 P0 11 套逐脚本 → 再跑全量矩阵（27）→ P0-S → 最后 P1 观察 → `precheck --web` 真跑**。P0 逐脚本最先以最细粒度确认，避免被长串跑的环境抖动淹没。全序列只在冻结 commit 上跑一次，**本轮不执行**。

### 5.2 可执行命令序列（发布执行人待跑）

```bash
# ══ [0] 冻结与量具自检 ═══════════════════════════════════════════════
cd /e/earthgame
git rev-parse HEAD | tee .tmp/gate/FROZEN_COMMIT
git status --short                                   # 期望空；非空记录快照并说明（F-07/B-06）
grep -n "timeout: c.timeoutMs" scripts/regression.mjs   # 期望命中 :144
node -e '/* §0.3 覆盖相等命令 */'                      # 期望 equal=true / uncovered=[] / casesTotal=27
grep -n "const reportName" scripts/regression.mjs      # 期望命中（F-02 已落地）
# dev server 另开终端 5190 单实例；Edge 就位；清残留 headless Edge
npm run dev
curl -sf http://127.0.0.1:5190/ >/dev/null && echo DEV_OK
mkdir -p .tmp/gate

# ══ [1] 构建门（不通过即停）════════════════════════════════════════════
npm run build                      # exit 0 / TS 0 错 / vite build ✓

# ══ [2] 先跑 P0 11 套「逐脚本」（QA §1.3 [2]）═══════════════════════════
P0="e2e-loop e2e-m1 e2e-m2 e2e-m3 e2e-t4-10 e2e-n15 e2e-t2-12 e2e-campaign e2e-save e2e-offline e2e-g1"
for s in $P0; do
  node scripts/$s.mjs > .tmp/gate/$s.log 2>&1
  code=$?
  verdict=$(grep -E "OK$|ALL PASS|VERDICT PASS|FAILED|EXCEPTION" .tmp/gate/$s.log | tail -1)
  printf "%-20s exit=%s  FAIL=%-3s  %s\n" "$s" "$code" "$(grep -c '^FAIL' .tmp/gate/$s.log)" "$verdict"
done
grep -c '^FAIL' .tmp/gate/*.log                    # 期望全 0
grep -n 'ERRORS \[\]' .tmp/gate/*.log              # 每个 P0 log 命中 1 次
grep -lE 'EXCEPTION|TimeoutError|PAGE CRASH|500 \(Internal Server Error\)|Failed to fetch dynamically imported module|\[vite\] Failed to reload' .tmp/gate/*.log   # 期望空；命中即 INVALID
# t2-12 条件(ENABLE_TRANSFER) + 连跑 2 次结论一致（见 §5.4）
grep -rn 'ENABLE_TRANSFER' src/ | head
node scripts/e2e-t2-12.mjs > .tmp/gate/e2e-t2-12-run2.log 2>&1

# ══ [3] 再跑全量矩阵（无参数 = 27 用例 = full:true）══════════════════════
node scripts/regression.mjs --list                  # 期望 27 行
node scripts/regression.mjs                         # 期望 REGRESSION OK / exit 0
node .tmp/gate-check.mjs "$(cat .tmp/gate/FROZEN_COMMIT)"   # §3.3 判据：GATE-REPORT OK
cp .tmp/regression/report.json .tmp/gate/report-full-$(date +%s).json   # 再保险备份

# ══ [4] P0-S 补充（QA §1.2 门控补充项）═════════════════════════════════
node scripts/verify-elevator-ride.mjs
npx playwright test e2e/elevator-earth-station.spec.ts e2e/station-interior.spec.ts --reporter=line

# ══ [5] 最后 P1 观察（记录数值，不阻断；失败开 Bug 单）═══════════════════
for s in e2e-audio e2e-f1 e2e-f2 e2e-f3 e2e-g2 e2e-g3 e2e-n01 e2e-n04 e2e-t5-04 e2e-t6-09; do
  node scripts/$s.mjs > .tmp/gate/$s.log 2>&1
  printf "%-20s exit=%s  %s\n" "$s" "$?" "$(grep -E 'OK$|ALL PASS|FAILED|EXCEPTION' .tmp/gate/$s.log | tail -1)"
done

# ══ [6] 桌面人工前置（§4.3，真人接手前）══════════════════════════════════
node scripts/precheck-desktop-acceptance.mjs --web   # 期望 web 3/3 pass
node scripts/accept-desktop-memory.mjs                # T6-06 B1–B4（本轮不涉及）
```

### 5.3 判定口径（沿用 QA §1.4，逐条满足，不允许「大概全绿」）

**单个用例 PASS 充要条件（5 条全中）**：① `exit code = 0`；② 结论行 `XXX OK` / `ALL PASS` / `VERDICT PASS`；③ `^FAIL` 计数 `=0`；④ `ERRORS []`（`capture.mjs:309` 打印的 console.error/pageerror 为空）；⑤ 无 `EXCEPTION` / `TimeoutError` / `PAGE CRASH` / `500 (Internal Server Error)` / `Failed to fetch dynamically imported module` / `[vite] Failed to reload`。

**INVALID（无效运行）而非 FAIL**：命中第 ⑤ 条环境性错误 → 判该用例 INVALID，修 dev server / 清残留 Edge 后**重跑该用例**；既不计 PASS 也不计产品缺陷。**同一用例连续 2 次 INVALID → GATE FAIL**。11-06 的 `.tmp/regression/*.log`（`4paths/construction/m1/overlap/placement/save/ui6` 命中 500/Timeout）即属此类，须以新跑结果为准。

**门控总判**：
- `GATE PASS` ＝ 构建门 ✅ + P0 11 套全 PASS + P0-S 全 PASS + 全量矩阵 **27/0 且 `full===true`、`coverage.uncovered=[]`** + P1 无 Blocker 升级 + 人工验收签收 + 用户签字；
- `GATE CONCERNS` ＝ P0 全 PASS 但仍有已知问题/人工未完成/文档冲突，需用户书面接受；
- `GATE FAIL` ＝ 任一 P0 非 PASS、INVALID 超限、构建失败、或存在 Blocker 级人工验收 ✗。

**反假绿约束**：① 禁用筛选运行结果作门控证据，只读 `full===true` 的 `report.json`（§3）；② 全量判据按 §3.3 逐条；③ `debug-*.spec.ts` 的 0 断言绿跑**不计入**通过数；④ 任何 `finishDt`/阈值类判据常量不得在门控运行中修改（`e2e-m1.mjs` 600/1000ms 保持）；⑤ 「自动预检全绿」只认 `precheck --web` 的 `web 3/3 pass` 报告（§4.3）。

### 5.4 t2-12 条件说明

`e2e-t2-12` 为 **P0（条件）**：QA §1.2 #7 —— 发布构建保留 `ENABLE_TRANSFER=true` 则 P0，按总览红线回滚为 `false` 时降 P1；C5 为两轨迹耗时对比、对环境抖动敏感 → **必须连跑 2 次结论一致**。本 Spec 不改动该判据、不改 `ENABLE_TRANSFER` 取值，现场 `grep -rn 'ENABLE_TRANSFER' src/` 确认后按其归类计入。

---

## §6 待实测结论 + 硬约束遵守 + Handoff

### 6.1 本轮「只出 Spec」——下列结论全部**待发布执行人在冻结 commit 上实测**，本轮不臆断

| # | 待实测项 | 归属 | 验证方式 |
|---|---|---|---|
| T1 | 挂起探针是否真被 kill（`killed/signal/status/ms`） | §1.2 | `.tmp/timeout-verify.mjs` |
| T2 | F-02 diff 落地后 `report.json` 是否带 `full/runId/commit`、筛选是否写 `report-filtered.json` | §3.2/§3.3 | `.tmp/gate-check.mjs <FROZEN>` |
| T3 | 冻结后全量矩阵是否 27/0、`full===true`、`at` 晚于 commit | §5.2 [3] | `node scripts/regression.mjs`（**本轮未跑**） |
| T4 | `precheck --web` 三项是否真跑且 `web 3/3 pass` | §4.3 | `node scripts/precheck-desktop-acceptance.mjs --web`（**本轮未跑**） |
| T5 | 11-06 的 7 个 INVALID 用例重跑后是否 PASS（或连续 2 次 INVALID → GATE FAIL） | §5.3 | 冻结后 dev server 稳定时重跑 |
| T6 | 冻结 commit 最终取值 | §0.4/§5.2 [0] | 现场 `git rev-parse HEAD`（实测 `00e6741`，仍在变动） |
| T7 | `campaign` 420s / `g3` 300s 等超时是否足够 | §2.3 | 冻结后看各 `.log` 的 `ELAPSED`，逼近则依留档上调 |
| T8 | 27 用例串跑总耗时与 dev server 稳定性（E9 曾 500/动态 import 失败） | §5.2 [3] | 全量矩阵实测 + INVALID 扫描 |

### 6.2 硬约束遵守声明

- ✅ **只出 Spec + 草案，未实际跑全量回归**；未跑任何 e2e、未启动 dev server、未 git add/commit。
- ✅ **文件锁**：主理人核对两目标文件干净无占用；本轮复核为 ` M`（并行会话既成修复、未提交，**非本轮写入**）。按「若被占用，只出精确 diff、不覆盖」——**本轮未 Edit、未覆盖这两个文件任何一行**；§3 的 diff 仅写进 Spec。
- ✅ 未碰 `src/game/*`、`src/three/SceneCanvas.tsx`（Spec-2）、`scripts/e2e-m1.mjs`（Spec-1）；未改 `e2e-m1.mjs` 的 600/1000ms 判据。
- ✅ 未擅自放宽任何判据：用例数按主理人裁定 **27**（较 QA 草案的 18 为收紧）；`debug-*.spec.ts` 0 断言不计数；INVALID 依 QA §1.4；文档漂移（17/18、25/30 断言）仅登记，门控只认脚本结论行。
- ✅ 未创建除本 Spec 与其父目录 `production/polish/specs/` 之外的任何文件。

### 6.3 Handoff

- **产出**：本文件 `production/polish/specs/PH6-IMPL-03-regression-harness.md`（v2）
- **是否触及被占用文件**：**本轮未写入、未覆盖**；两目标文件为并行会话既成改动，已按「只出 diff、不覆盖」处理，并在 §0.1「已修」清单登记。
- **回传**：仅回传 team-lead（SendMessage），不与其他 worker 直连。
- **待主理人裁决/派活**：① 指定单一执行人在冻结 commit 上套用 §3 的 F-02 diff（唯一代码改动）；② 安排 §4.3 `precheck --web` 真跑并留 `web 3/3 pass` 报告；③ 回写 QA 草案 §1.3 的 `cases=18`→`27`、`docs/验收-桌面版-检查单.md §A` 与总览「自动预检全绿」表述（在 T4 实测通过之后）；④ T7 超时值是否需依实测上调。
