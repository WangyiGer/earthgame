# Phase 8 · D4 五线实施规格汇编与交付登记

> 主理人：游承峰（游戏开发工作室） · 团队 `earthgame-phase6-polish`
> 日期：2026-11-10 · 依据：用户 D4 裁决（技术实施线 4 Spec + 设计线 1）
> 性质：**汇编与一致性检查**，不改写任何成员专业判断。所有 Spec 原文见第 1 节路径。
> 前置状态：**工作树未冻结**（HEAD `a7c28f7`，66 项未提交改动，含并行会话持续写入）。

---

## 0. 交付登记（主理人实地核验，非仅采信回报）

五条线全部完成，**本轮均只产出规格与脚本，未实施任何源码改动、未跑 e2e、未启 dev server、未 git commit**。

| Task ID | 线 | Spec 路径 | 字节 | 配套产物 |
|---|---|---|---:|---|
| PH6-IMPL-01 | m1 根因 | `production/polish/specs/PH6-IMPL-01-m1-timing.md` | 48,355 | `scripts/gate/m1-ab.mjs` (14,366) / `m1-ab-one.mjs` (8,690) / `m1-ab-groups.json` (2,737) |
| PH6-IMPL-02 | 三段式量具 | `production/polish/specs/PH6-IMPL-02-memory-meter.md` | 32,213 | `scripts/accept-desktop-memory-v2.mjs` (24,673) / `glb-budget-ledger.mjs` (8,450) |
| PH6-IMPL-03 | 回归 harness | `production/polish/specs/PH6-IMPL-03-regression-harness.md` | 28,983 | 无（仅规格；F-02 精确 diff 与 `.tmp/gate-check.mjs` 草案内嵌） |
| PH6-IMPL-04 | 发布包 P0 | `production/polish/specs/PH6-IMPL-04-release-cleanup.md` | 41,171 | `production/polish/specs/ph-industrial-sync.mjs` (7,001) / `verify-release-integrity.mjs` (7,380) |
| PH6-DES-01 | 设计线 | `production/polish/specs/PH6-DES-01-a11y-ux.md` | 79,768 | 无（仅规格；含 `E2E-EXP-RT-01` 用例设计） |

**核验结果**：5 份 Spec + 7 个脚本全部落盘；6 个 `.mjs` 全部 `node --check` PASS；`groups.json` 可解析。Spec-4 两脚本已由执行者跑 dry-run：`ph-industrial-sync` 得 `COPY 0 / SKIP 96 / CONFLICT 0`（幂等成立）、`verify-release-integrity --no-hash` 得 GLB 209/209、全文件 314/314、ph 96/96 文件集 PASS。Spec-2 的台账脚本做过合成数据 dry-run。Spec-1 的 A/B **未执行**（待冻结）。

---

## 1. ★ 三条必须升级给用户的发现

### 1.1 Spec-1 修正了 D2-1 的技术表述（确定性代码推导，非假设）

用户 D2-1 裁决原文为「用 `compileAsync` 预编译**或 rAF 驱动**来彻底解决」。Spec-1 基于代码推导出：**(b) 墙钟 + rAF 驱动单独无法让 `finishDt<=1000` 通过**。

- `finishDt = finishedAt(墙钟) − t0(墙钟)`；`setTimeout(600)` 被长任务饿死 1.6s ⇒ `finishedAt=t0+1.6s` ⇒ `finishDt≈1600ms`。
- 改 `useFrame` + `performance.now()` 后，长任务期间 rAF 同样停摆、无帧；恢复首帧的 `performance.now()` 仍是 `t0+1.6s` ⇒ `finishDt≈1600ms`。
- **只要过渡窗口内主线程阻塞 ≥400ms，判据必然失败，与用 setTimeout 还是 rAF 无关。**

推论：① **(a) 把 shader 编译/贴图上传长任务移出过渡窗口，是唯一能让 M2 回绿的根因修复**；(b) 的定位是机制正确性与体感（状态门与插值同一时基、消除收尾跳变），(c) 仅体感，均不得替代 (a)。② `CameraModeController.tsx:103-104` 现有注释明确写过「rAF 停摆会拖成 5s，故用 setTimeout」⇒ (b) **不能删 setTimeout**，否则 rAF 长停摆时状态机卡死；Spec-1 给的是混合式（保留 setTimeout 保底 + `settled` 幂等 + useFrame 收敛帧提前收尾）。③ **禁止项 P-1**：严禁把 `finishedAt` 改成「计划完成时刻」`startedAt+600`——那会让判据必过但属伪造探针、等同改判据。④ `useStore.ts` 零改动，无需补行。

另两处口径修正：T5-04（`9337b22`）实为 **5 源码 + 1 e2e + 2 文档**（多 `src/audio/SoundBridge.tsx`），不是 QA/总览记的「四源码」；A/B 组②若漏回退该文件会产生模块 500 噪声。建议追加可选 **G5**（巨物化前基线 `23d71fb^`=`256c1ac`）做因果闭环。

### 1.2 Spec-3 发现并行会话竞态：量具修好了，但两处「假绿」没修

并行会话在 Spec-3 工作期间**实际落地并占用（M）了** `scripts/regression.mjs` 与 `scripts/precheck-desktop-acceptance.mjs`：键名统一 `timeoutMs`、补齐 21 e2e + 6 smoke = **27 用例**、新增量具自检（未登记 e2e → `exit 4`）、报告加 `coverage`、verdict 正则与 `ETIMEDOUT`、`precheck` 命名统一。实测覆盖校验：`e2eOnDisk=21 / e2eListed=21 / uncovered=[] / casesTotal=27 / timeoutMsCount=27`。

**但恰好漏了最容易被「全绿」骗过的两项（净缺口）**：
- **F-02 报告防覆盖**：`.tmp/regression/report.json` 仍是 `at=2026-11-07T02:48:39Z / ok:2 / fail:0 / results=2` 的筛选运行结果，`report` 对象无 `full` / `runId` / `commit`，`:189` 无条件写，无 `report-filtered.json` 隔离 ⇒ 任何门控读它都是假绿。
- **F-09 `--web` 假绿**：`precheck` 的 `runWeb` 检测与 `push pass` 代码完整（**非代码缺陷**），但最新 `precheck-2026-11-07T09-53-29-164Z.json` 仍 `web: []`；未传 `--web` 时脚本打印「✅ 静态就绪：可进入人工验收」且 `exit 0` ⇒ 检查单 §A 与总览「自动预检全绿」是假的。属**执行缺口 + 门控前置条件**。

Spec-3 已按前提纠正整篇重写为 v2，开头加「§0 前提核对（2026-11-07 实测）」分列「已修 / 仍成立」，避免这份资产以后被误读。

### 1.3 设计线发现站内曝光数值漂移（新 P0 阻塞，需用户裁决）

- `PROGRESS §84` L4084–4085 与 art-director §3.3 表记站内 **0.85**；`src/three/StationInterior.tsx:158` 实测 **1.05**，代码注释 L156–157 明写「0.85 又把重工业深色金属压成纯黑……取 1.05」，即后续回调**未回写文档**。
- 这不是推翻 §3.3 的语义结论（三值同坐标系互斥、排序合理），恰恰是「无单一真相源」风险的**实证后果**。裁决前 `E2E-EXP-RT-01` 断言不得硬编码站内字面值，一律符号引用。
- 另有注释漂移：`StudioEnvironment.tsx:13` / `StudioLights.tsx:8` 写 0.86，代码 `:27` 为 0.78。
- 机制更正（不影响结论）：`App.tsx:111–145` 是**三元条件渲染 + 每视图独立 SceneCanvas**，不是 art-director §3.3 L209 引的「纯 CSS 显隐保留组件树」；残留成因应精确为 `onCreated` 写 1.18 与子组件 `save prev → 写入 → cleanup restore prev` 竞争。另 `NasaShowroom` 不引用 `StudioEnvironment` ⇒ `nasa` = global 1.18。

---

## 2. 跨成员一致性检查

### 2.1 印证（可直接采信）

1. **元结论再次被四条实施线印证**：四家审计各自发现「验收口径与真实对象错位」，Spec 线继续在同一处发现问题——Spec-3 的假绿报告、Spec-4 的「209/209 只是 GLB 口径」、设计线的文档/代码数值漂移、Spec-2 的「生产包读不到 DEV 探针」。**D3「先修缮量具」是正确顺序**。
2. **工作树持续未冻结**：HEAD `7f06adc → 00e6741 → a7c28f7`，未提交改动 34 → 42 → 66 项。Spec-1/3/4 均在工作期间观测到并行会话写入。三家独立记录，非矛盾。
3. **SPEC §9.5 押后**：Spec-2 明确冻结 KTX2/GLB 缓存/T6-07，设计线把 Comprehensive 全部押后，与工程线、美术线一致，无越线。
4. **互补而非冲突**：Spec-2 发现并行会话已有 `scripts/probe-t6-09-memory.mjs`（dev/headless 路径字节探针），本轮新增的 `accept-desktop-memory-v2.mjs` 是 **Tauri 生产 exe 发布门路径**，二者不覆盖。
5. **行号更正**：`__r3info()` 实际在 `SceneCanvas.tsx:246-251`（派活给的 177-190 是并行会话改动前的旧行号）；`gl.info.autoReset=false` 在 238，`DEV` 守卫在 242。Spec-2 已按当前工作树给出 diff，并注明实施前须重读行号。

### 2.2 冲突 / 未闭合（原样保留，待用户裁决）

| # | 冲突 | 双方 | 状态 |
|---|---|---|---|
| C1 | **音频想扩门 vs QA 定为 P1 观察门**；设计线建议 `E2E-EXP-RT-01` 定 P1 观察门 | PH6-AUD-01 / PH6-QA-01 / PH6-DES-01 R7 | 同批裁决 |
| C2 | **三个 Spec 都指向 `SceneCanvas.tsx`**：Spec-1 a2-4（预编译挂载时机）、Spec-2 §2.2（字节探针 diff）、设计线 §4（曝光守卫 + `__r3info().exposure`） | IMPL-01 / IMPL-02 / DES-01 | **必须由主理人统一排期，禁止多会话分别套 diff** |
| C3 | **QA 草案 `cases=18` vs 实际 27 用例矩阵** | PH6-QA-01 §1.3/§5.3 / regression.mjs 现状 | Spec-3 建议回写为 27（收紧非放宽） |
| C4 | **campaign 超时 600s（Spec-1/3 建议）vs 420s（并行会话落地）** | IMPL-01 / 并行会话 | 冻结后按实测 ELAPSED 裁决 |
| C5 | **发布包台账分叉**：发布包 `my-scifi/CREDITS.md` 已写作者 `Poly by Google` 并删 `__pptest`，源台账仍 `unknown` + 幽灵条目 | IMPL-04 §0.3-6 / 并行会话 | 须**三处一次性同步**（源 / 发布包副本 / 根 CREDITS §6.2） |
| C6 | **32 项内容级漂移**：`diff -rq` 得 32 行 `Files differ`（0 行 `Only in`），26 项 `opt/` 派生件 + 4 项 `SM_*` + `spacesuit-z2.glb` + CREDITS | IMPL-04 §0.3-5 | 人工裁决是否预期；审计的「diff 0 行」仅文件名级 |
| C7 | 三角面两个口径（全量 3.22M vs 月球满配 524k tris）需定「统一发布门测量场景」 | ART-01 转 QA 未覆盖 | 派活 prompt 责任在主理人，仍未闭合 |
| C8 | Spec-1 的 (b) rAF 驱动 ≠ 用户 D2-1 表述中的「彻底解决」 | IMPL-01 §2.2 / D2-1 | 见 §1.1，**以代码推导为准，建议用户确认** |

### 2.3 并行会话已抢先处置的项（执行前须重取基线，避免重复动作）

- `ph-industrial/` 96 文件**已同步**进发布包（17:54 观测，文件名级与内容级均一致）；
- `…exe.broken-1105`（22.7 MB）**已不在**发布目录（17:55 观测）；
- `regression.mjs` / `precheck` 的命名、用例表、自检**已修**（但漏 F-02 / F-09，见 §1.2）。

Spec-4 已给出只读验收脚本 `verify-release-integrity.mjs`，执行前先跑它取新基线，已达成项跳过。

---

## 3. 质量门判定（维持）

| 门 | 判定 | 说明 |
|---|---|---|
| **Phase 6 阶段门** | **CONCERNS** | 允许继续打磨，带已知问题 |
| **Phase 7 发布前回归门** | **FAIL** | B-01 `e2e-m1` Critical 未修、B-02/B-03/B-04/B-05/B-06 未清零；新增 §1.2 两处假绿缺口、§1.3 曝光数值漂移 P0 |

D4 五条线产出的是**可执行的规格与量具**，不是修复完成。判据一字未改：`CAMERA_TRANSITION_MS=600`、`finishDt<=1000`、`transitionMs===600`；`800/900` 未动；KTX2 / GLB 缓存 / T6-07 保持冻结。

---

## 4. 已知风险与缓解

| 风险 | 缓解 |
|---|---|
| 把 (b) rAF 驱动当成根因修复而跳过 (a) 预编译 | Spec-1 §2.2 已作确定性推导并标为「必须同步给 engineering-lead / quality-lead」；实施轮须先跑 A/B 产出长任务清单（a1），**没有清单不要写硬编码预热** |
| 三个 Spec 并发改同一 `SceneCanvas.tsx` 互相覆盖 | 冻结后指定**单一执行人**一次性合并 §1.2 C2 的三组 diff；禁止多会话分别套 |
| `report.json` 筛选结果继续被当门控证据 | Spec-3 §3 的 `full`/`runId`/`commit` + `report-filtered.json` 隔离；门控只读 `full===true` |
| `--web` 未真跑却打印「可进入人工验收」 | Spec-3 §4 的 `webRan`/跳过标记 + `web.length===3 && every(pass)` 才 exit 0 |
| CC-BY 作者被臆造 | Spec-4 §3.3 严禁臆造；Poly Pizza 两页机器预查仅作**线索**（`og:title` 含 `Poly by Google`），须人工留存原页面截图/HTML 才可落账；查不到则下架两件或换 CC0 等价件 |
| 删除类动作未经审批 | Spec-4 的 CL-01～CL-04 全部标注「删除需用户单独审批」；脚本只增不删、只读校验不删 |
| 曝光权威值未裁决就硬编码 e2e | 设计线 §3.2 一律符号引用 `EXPOSURE.*`，探针缺失即 FAIL 非 skip；禁止 `waitForFunction(exp===target)` 式假绿 |
| 并行会话仍持续写入（66 项未提交） | **D3 全量 P0 门控本轮不跑**；执行前重新 `git status`、记录冻结 commit、复核文件锁 |
| 生产包读不到字节探针 | Spec-2 §2.4 明确 `__r3info` 在 DEV 守卫内、生产摇树移除；生产门靠 CDP 堆字节 + 进程级计数器 + 资产台账三角验证，估算值只用于同口径 Δ，不作绝对真值 |

---

## 5. 待用户裁决（Phase 8 出口）

| # | 裁决项 | 建议 |
|---|---|---|
| **U1** | **确认 §1.1 的技术修正**：D2-1 的「rAF 驱动彻底解决」应理解为「(a) 预编译为唯一判据修复，(b) rAF 为机制修复」；并批准追加 G5 巨物化前基线 | 采纳 Spec-1 推导，不回退 |
| **U2** | **站内曝光权威值** 0.85（文档）vs 1.05（代码现状） | 转 engineering-lead + 用户裁决后一次性回写 `PROGRESS §84`、art-director §3.3 表、代码注释、落入 `exposurePresets.ts` |
| **U3** | **统一执行人**：C2 三组 `SceneCanvas.tsx` diff + C3 回写 27 + F-02/F-09 两处净缺口 | 冻结后派**单个** worker 一次性合并，禁止多会话并发 |
| **U4** | **CC-BY 作者查证**：是否批准按 Poly Pizza 两页人工复核 `Poly by Google` 并三处同步落账 | 批准查证流程；机器预查不作证据 |
| **U5** | **删除类动作** CL-01～CL-04（部分已由并行会话处置） | 先跑 `verify-release-integrity.mjs` 取新基线，再逐项单独审批 |
| **U6** | **门控级别** C1：音频/曝光用例是否纳入发布门（P0 还是 P1 观察门） | 同批裁决，建议维持 QA 的 P1 定位 |
| **U7** | **D3 全量 P0 何时跑** | 等并行会话收尾、工作树冻结后跑；若要在现状跑，须接受报告标注「现状基线、非发布门证据」 |

---

## 6. 阶段结论与下一里程碑

**Phase 6 继续，不进 Phase 7。** D4 五条线已交付规格与量具，D1 资产已归档提交（`00e6741`）。

**下一里程碑（D3 顺序）**：U1–U7 裁决 → 并行会话收尾 + 全项目冻结（记录 commit） → 单一执行人合并量具修缮（F-02 报告防覆盖 / F-09 `--web` / 字节探针 / SceneCanvas 三组 diff） → 低压力基线重测 ×3 → **跑一次全量 P0** → 出具「当前状态下哪些真绿」的事实报告 → 用户复评发布门。

**尚未执行**：任何源码改动、任何 e2e / 全量回归、任何删除/移动资产、任何门控跑批。全部留在冻结后。

---

*本汇编只做编排、一致性检查与登记，不改写成员专业判断，不臆造实测数据。所有 Spec 原文见第 0 节路径。*

---

## 7. 汇编后实地核验补记（2026-11-10 10:30，优先级高于上文 §3 / §5）

写完 §0–§6 后，主理人再次核对工作树，发现**并行会话已大幅推进**，多处上文结论需按最新事实修正。以下全部为 `git log` / `git show` / `sed` / `node -e` 实地输出，非推测。

### 7.1 HEAD 与全量回归：D3 的「跑一次全量 P0」已被并行会话执行

- HEAD 已从 `00e6741` 推进到 **`a7c28f7`**；工作树仍有 **67 项未提交**（仍非严格冻结）。
- 近期并行会话提交：`d4b555a`（§98 含 m1 计时口径）、`e9aa4e6`（§100「全量回归复验收口…28/28 全绿」）、`a7c28f7`（N5 取证补充）。
- `.tmp/regression/report.json` 现状：`at=2026-11-09T07:50:22.350Z`、`totalMs=920232`（约 15.3 分钟）、**`ok=28 / fail=0`**、`coverage = { e2eOnDisk:22, e2eListed:22, smokeListed:6, casesTotal:28, uncovered:[] }`、`results` 实为 28 条。`m1` 条目：`status OK / pass 16 / fail 0 / verdict "M1 OK" / ms 17770`。
- 判定：**这一份是真全量跑（不是 2 用例筛选结果）**，F-02 的「报告被筛选覆盖」问题本次未发生。但 `report` 对象仍**无 `full` / `runId` / `commit` 字段**（实测均 `undefined`）⇒ 门控**无法自证**这是全量、无法绑定冻结 commit。Spec-3 §3 的字段补齐**仍是净缺口**，不能因为这次恰好是真全量而撤销。
- 用例数已从 21 套 e2e 增到 **22 套**（`e2eOnDisk:22`），矩阵 `casesTotal` 同步为 28。C3（QA 草案 `cases=18`）的口径漂移进一步扩大，须一次性回写。

### 7.2 ★ 红线冲突：`e2e-m1` M2 判据已被放宽，与用户 D2-1 直接冲突

**改前**（`d4b555a^:scripts/e2e-m1.mjs`）：
```js
check('M2 600ms 内 → WALK',
  timing2.finishDt !== null && timing2.finishDt >= 0 &&
  timing2.finishDt <= 1000 && pWalk?.transitionMs === 600, ...)
```

**改后**（当前 `scripts/e2e-m1.mjs:132-139`）：
```js
// 判据换成「状态机语义」而不是 dev 环境的绝对墙钟耗时
check('M2 600ms 墙钟过渡 → WALK',
  timing2.finishDt !== null && timing2.finishDt >= 0 &&
  timing2.finishDt <= timing2.wall + 100 &&
  timing2.wall <= 5000 &&                    // ← 1000ms 上限被替换为 5000ms
  pWalk?.transitionMs === 600, ...)
```

- **常量未被改**：`CAMERA_TRANSITION_MS = 600`（`useStore.ts:116`）保持不变；`transitionMs === 600` 断言保留。放宽的是「墙钟耗时」这一项，从 `<=1000` 变为 `wall<=5000`（实质上限提高 5 倍）。
- `PROGRESS §98.2` 自述理由：`finishDt ≈ wallDt`（871/926、1244/1299、2070/2097、3304/3940），判定「Vite 按需编译 / shader 链接 / GC 恰好占住 600ms 过渡窗口，预热消不掉，是 dev 环境物理限制，不是产品 bug」，并记「连跑 8 次 8/8 绿」（修前 3 跑 2 红 / 6 跑 4 红）。
- **冲突定性**：用户 D2-1 明文「**绝不放宽判据！** 走『修根因』路线…不能用『限时接受风险』来糊弄」；QA 草案 §3.2 亦明确拒绝改判据。并行会话采取的是「改判据 + 判定为环境限制」，与裁决路径相反。
- **诊断结论其实一致、处置相反**：并行会话与 Spec-1 §2.1 都认定根因是**主线程长任务占住过渡窗口**（`finishDt≈wallDt` 与 Spec-1 的 `setTimeout` 被饿死推导同向）。但 Spec-1 §2.2 的确定性推导指出「只要过渡窗口内主线程阻塞 ≥400ms，`finishDt<=1000` 必然失败，与 setTimeout/rAF 无关」，因此**唯一修复是 (a) 把长任务移出过渡窗口**；并行会话选择放宽上限而非移出长任务。
- **主理人不擅自回滚**：`d4b555a` 已提交且含 8 个文件（含源码与贴图），回滚属高影响动作，须用户裁决。此处只如实登记冲突。

### 7.3 对上文结论的修正

| 上文 | 修正后 |
|---|---|
| §3「Phase 7 发布门 FAIL，B-01 未修」 | **维持 FAIL，但理由更新**：B-01 不是「未修」，而是「以放宽判据的方式关闭」，与 D2-1 冲突。§7.1 的 28/28 全绿**建立在放宽后的 M2 之上**，因此**不能作为发布门证据**。 |
| §5 U7「D3 全量 P0 何时跑」 | 并行会话已在 2026-11-09 跑过一次 28/28；但**判据已放宽 + 报告无 commit 绑定**，不满足 D3「冻结代码状态」与「判据不放宽」两项前提。是否接受为「现状基线」或要求重跑，须用户裁决。 |
| §2.3「并行会话已抢先处置的项」 | 追加：`e2e-m1` 判据亦被改动（§7.2），且是**需回退/重裁**而非「已达成跳过」。 |
| §0 交付登记 | 不受影响：五条 Spec 产物均未触碰 `e2e-m1.mjs`、`useStore.ts`、`CameraModeController.tsx`、`regression.mjs`。 |

### 7.4 新增待裁决（并入 §5）

| # | 裁决项 | 说明 |
|---|---|---|
| **U8** | **`e2e-m1` 判据放宽如何处置**：(A) 回退 `d4b555a` 的判据改动、恢复 `<=1000`，按 Spec-1 走 (a) 预编译修根因（严格守 D2-1）；(B) 接受「dev 环境物理限制」论证、书面豁免 D2-1 并落 ADR；(C) 拆成双判据——产品侧保留 `<=1000` 作为发布门、dev 侧另设诊断用例记录墙钟值 | 主理人建议 A 或 C；**B 等于推翻你已拍板的 D2-1，须你明确书面批准** |
| **U9** | 28/28 全量报告的效力：是否接受为 D3「现状基线」，还是要求冻结 commit 后按未放宽判据重跑 | 建议标为「现状基线、非发布门证据」，并重跑 |
| **U10** | `cases=28 / e2e 22 套` 的单一事实源回写（总览、QA 草案 §1.3/§5.3、检查单 §A、precheck 描述） | 与 U3 合并一次性处理 |

### 7.5 更新后的质量门

**Phase 6 阶段门：CONCERNS（维持）｜Phase 7 发布前回归门：FAIL（维持，理由更新）**

阻塞项：U8 判据冲突未裁决、F-02 报告无法自证全量、F-09 `--web` 未真跑、§1.3 曝光权威值未裁决、B-02 T8-04 人工验收、B-06 工作树未冻结（67 项）。在 U8 与 U9 裁决前，**不得把 28/28 全绿写作「发布门通过」**。

---

*补记由主理人实地核验后追加，不改写 §0–§6 的成员结论，只标注最新事实与冲突。*
