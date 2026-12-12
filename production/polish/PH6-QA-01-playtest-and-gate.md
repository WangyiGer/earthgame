> 归档：2026-11-07，用户 D1 批准落盘

# PH6-QA-01 · 发布前回归门控 + Playtest 计划 + 质量门判定（草案正文）

> **状态**：草案 · 待主理人审批落盘。`production/` 目录当前不存在，写入 `production/polish/PH6-QA-01-playtest-and-gate.md` 需新建两级目录；**本轮按 Handoff 要求未创建任何目录、未写入任何文件、未改任何源码/脚本、未 git add/commit**。
> **只读诊断声明**：本轮仅 Read / Grep / Glob / 只读 Bash（ls、cat、grep、git status、git log）。**未运行任何测试套件**，故下文所有测试结果均为仓库既有留档的引用，不臆造任何本轮新结果；所有命令序列均为「发布执行人」待跑步骤，非本轮已执行。
> **坐标**：《移山计划·地月方舟》Phase 6 打磨中段 · 89 任务包 / 24 待派（总览 §1 line 94）· PROGRESS.md §94 · dev 端口 5190。
> **口径**：质量门为**建议性门控（advisory）**，最终放行由用户签字。

---

## §0 证据基线与本轮新发现

### 0.1 引用证据（含路径）

| 编号 | 证据 | 路径 | 要点 |
|---|---|---|---|
| E1 | AGENTS.md 完成定义 | `AGENTS.md:29-36` | build 0 错 / dev console 0 error / Playwright 留档 / 核心路径自测 |
| E2 | PLAYER_VIEW_SPEC 契约 | `PLAYER_VIEW_SPEC.md:112,185-193,240` | TRANSITION ≤600ms；`CAMERA_TRANSITION_MS=600`；§7 十条断言 |
| E3 | 当前基线问题 | `PROGRESS.md:4685-4690`、`流浪地球开发任务总览.md:113`、`.workbuddy/memory/2026-11-07.md:61` | m1 M2 连续失败 1620–2257ms；stash 纯 HEAD 仍 1748ms；判据未放宽 |
| E4 | 历史绿基线 | `.tmp/e2e-m1-run-2145.log`、`-rerun-2146.log`、`e2e-m1-m2-regression.log` | finishDt 649 / 679 / 647ms，M1 OK 16/16 |
| E5 | 历史临界值 | `.tmp/e2e-m1-de.log`(905ms) / `-m3-regression.log`(913ms) / `-t4-10.log`(906ms) | **巨物化前最差已逼近 1000ms 判据，余量仅 ~9%** |
| E6 | 隔离实验另一份绿跑 | `.tmp/iso-e2e-m1.log`（11-07 10:31） | 649ms / M1 OK 全绿 —— 与 E3 并存，说明条件敏感 |
| E7 | 回归矩阵器 | `scripts/regression.mjs` | 18 用例（12 e2e + 6 smoke），非文档所称 17/20/21 |
| E8 | 现存回归报告 | `.tmp/regression/report.json` | `at=2026-11-07T02:48:39Z`，**仅 2 用例**（economy/f1），ok:2 fail:0 |
| E9 | 11-06 逐用例日志 | `.tmp/regression/*.log` | m1/save/construction/4paths/overlap/placement/ui6 有 FAIL/Timeout，多伴随 Vite 500 / 动态 import 失败 |
| E10 | 桌面人工验收包 | `docs/验收-桌面版-检查单.md:36-103` | T6-06 ❌（B1 1004.5 / B2 2621.1 / B3 2193.7 / B4 +0.7%✓）；T8-04 C1–C11 ⬜ |
| E11 | 预检报告 | `screenshots/manual-acceptance/precheck-2026-11-07T03-11-54-896Z.json` | static 全 present=true，**`"web": []` → `--web` 从未真跑** |
| E12 | Playwright 配置 | `playwright.config.ts` | testDir `./e2e`、channel chrome、workers 1、retries 0、webServer 复用 5190 |
| E13 | 工作树 | `git status --short`（只读） | 18 项已跟踪修改 + 12 项未跟踪新增；`23d71fb` 月面巨物化已入库 |
| E14 | 任务状态 | `流浪地球开发任务总览.md:460,513,573,829-832`、`PROGRESS.md:4068,4133` | T9-07 状态自相矛盾 |
| E15 | e2e 全景 | `scripts/e2e-*.mjs` × **21** | 任务书写 20，实际多出 `e2e-n04.mjs`（11-07 16:15 新增） |

### 0.2 本轮只读诊断新发现（不改任何文件，仅登记）

| ID | 级别 | 发现 |
|---|---|---|
| F-01 | **Blocker（门控有效性）** | `regression.mjs:29-46` 用例表键为 `timeout:`，而 `:109` 执行读 `c.timeoutMs` → **全部用例超时为 `undefined`**，注释承诺的「单用例超时」失效；任一用例挂起可无限阻塞全矩阵。 |
| F-02 | **Blocker（假绿信号）** | `report.json` 会被筛选运行覆盖：现存报告是 `node scripts/regression.mjs <filter>` 的 2 用例结果。任何以「report.json 全绿」作门控依据都是假信号。 |
| F-03 | **Major（覆盖缺口）** | `regression.mjs` 18 用例只含 12 套 e2e + 6 smoke；仓库共 21 套 e2e。**9 套不在矩阵内**：`campaign / m3 / n01 / n04 / n15 / t2-12 / t4-10 / t5-04 / t6-09`。号称「全量回归」并不全量。 |
| F-04 | **Major（无当前树全绿证据）** | E9 的 11-06 全量日志有多处 FAIL/Timeout，且伴随 500 / 动态 import 失败 → 属当次 dev server 不稳定，**不能据此判产品缺陷，也不能据此判通过**；结论：当前树无一份可信全绿全量报告。 |
| F-05 | **Blocker（单一事实源）** | T9-07 在总览 §4:460 ✅、§9:831 ✅、§5.2:513 ⬜、§1:573 人工验收项；PROGRESS §4068 记 25 断言 SAVE OK、§85.3 记 30 断言；脚本现有 30 个 `check()`。任务书按 ⬜ 口径。发布签字前必须收敛。 |
| F-06 | Minor（文档漂移） | 总览 T9-06「17 用例 / 271 断言」、`precheck-desktop-acceptance.mjs:30`「17 用例」实为 18；`e2e-t4-10` 历史 8/8→15/15→17/17；`e2e-save` 25 vs 30。门控只认脚本结论行，不认文档数字。 |
| F-07 | **Blocker（版本不可复现）** | E13：18 修改 + 12 未跟踪，含 `src/game/{constants,engine,events,objectives,offline,workforce,buildQueue}.ts`、`src/ui/hudHelpers.ts`、6 张 `lunar_*` 贴图、`public/models/ph-industrial/`、`scripts/e2e-offline.mjs` 已被改、`scripts/e2e-n04.mjs` 新增。门控必须跑在**冻结 commit** 上，否则「测的是哪个版本」不成立；文件锁 §7.1 仍生效。 |
| F-08 | Major（证据强度） | 1748ms 隔离实验**仅有文字记录、无原始日志留档**；且 E6 的 649ms 绿跑与之并存 —— 两次实验 stash 文件集/资产状态不同。需补受控 A/B 原始日志。 |
| F-09 | **Major（预检名不副实）** | 检查单 §A 与总览称「自动预检全绿」，但 E11 的 `web: []` 说明 `--web` 从未真跑；三项预检（e2e-loop / verify-elevator-ride / regression）当前树无执行证据。 |

---

## §1 Deliverable 1 · 发布前回归门控清单

### 1.1 分层原则

- **P0（发布阻断门）**＝核心可玩闭环 + 状态机/输入所有权 + 行走碰撞贴地 + 存档/离线数据完整性 + 主线不卡死。**任一 P0 非 PASS → GATE FAIL**。
- **P1（观察门）**＝演出/视觉/LOD/科技树交互/地形算法/重构等价性/性能观测/诊断脚本。失败须开 Bug 单但不阻断发布；**升级规则**：若 P1 失败伴随 `console.error/pageerror ≠ 0`、白屏、崩溃、数据丢失 → 自动升级 Blocker，等同 P0 FAIL。
- 表中「静态 check() 数」仅为脚本内 `check(` 出现次数，**不代表断言总数**（`campaign` 用循环 helper、`g3` 含 240 点比对），仅作规模参考。

### 1.2 21 套 e2e 分类（P0 / P1）

| # | 脚本 | 覆盖（脚本头） | 静态 check() | 门控 | 判据理由 |
|---|---|---|---|---|---|
| 1 | `e2e-loop.mjs` | 核心闭环 S1–S22：出生态/装货/登舰/点火/座舱/交会/复飞/对接/卸货/任务/陨石/结算 | 59 | **P0** | 唯一贯通全流程的骨架，任一断点即不可玩 |
| 2 | `e2e-m1.mjs` | M1 相机状态机 16 断言（含 M2 600ms 计时） | 16 | **P0** | PLAYER_VIEW_SPEC §7 契约；**当前确证失败（见 §3）** |
| 3 | `e2e-m2.mjs` | WALK 进入 / WASD 位移 / 贴地 / 火箭碰撞 / SEAT 钩子 | 21 | **P0** | 行走可玩性与穿模红线 |
| 4 | `e2e-m3.mjs` | 过渡插值 easeInOutQuad / WALK HUD 降级 / pose 复位 | 18 | **P0** | ORBIT↔WALK 无跳变，站内外切换连续性 |
| 5 | `e2e-t4-10.mjs` | WALK 准星 / 提示条 / 射线交互 / 站内跨场景 | 17 | **P0** | 第一人称可读性与交互入口 |
| 6 | `e2e-n15.mjs` | 外部 GLB 自动碰撞 + 射线识别（宇航员/工人/电梯轿厢/运输车） | 10 | **P0** | Playtest 路线 S5/S7 的可交互性依赖 |
| 7 | `e2e-t2-12.mjs` | 交会 transfer 段 / 兜底不卡死 / 正确推进提前 / 复飞 | 8 | **P0（条件）** | 若发布构建保留 `ENABLE_TRANSFER=true` 则 P0；按总览红线回滚为 `false` 时降 P1。C5 为两轨迹耗时对比，对环境抖动敏感 → **必须连跑 2 次一致** |
| 8 | `e2e-campaign.mjs` | CH.1→CH.7 双路径主线 + CH.7 阻塞校验 + 启航/继续沙盒 | 循环 | **P0** | 结局卡死曾发生（`c023fd5` 修复），不可回归 |
| 9 | `e2e-save.mjs` | v1→v2 零丢字段 / 损坏档兜底 / v2 round-trip / console | 30 | **P0** | 存档数据不可逆；T9-07 验收载体 |
| 10 | `e2e-offline.mjs` | 存档时间戳 → 离线收益 → 0 流速保护 → 恢复 1× | 13 | **P0** | 时间结算正确性，与存档耦合 |
| 11 | `e2e-g1.mjs` | 地月双向航线 / 返航成本 / 卸货结算 / 科技解锁 / 比邻星延续 | 15 | **P0** | 资源与科技点结算进入存档，错算不可逆 |
| 12 | `e2e-audio.mjs` | T5-03 采样音 / 兜底 / 静音 / 日志链路 | 8 | P1 | 音频链路回归探针；失败若含 console 错误则升级 |
| 13 | `e2e-f1.mjs` | 音效桥 / 演出相机接管 | 19 | P1 | 演出层，不阻断可玩性 |
| 14 | `e2e-f2.mjs` | 地球设施灯火化 LOD | 6 | P1 | 视觉 LOD；对应 C8，人工验收兜底 |
| 15 | `e2e-f3.mjs` | 终局演出 / UI Juice / 断电涟漪 / 启航拖尾 | 11 | P1 | 演出层 |
| 16 | `e2e-g2.mjs` | 科技树 Pan/Zoom / 返航视觉差异化 / T4 长线数值 | 23 | P1 | UI 交互与数值调优，失败不阻断 |
| 17 | `e2e-g3.mjs` | 地形侵蚀/平滑 240 点比对 / 散布 InstancedMesh | 16 | P1 | 算法级验收；贴地行为已由 m2/m3 覆盖 |
| 18 | `e2e-n01.mjs` | BuildQueuePanel selector 订阅（重渲染收益） | 7 | P1 | 性能重构等价性 |
| 19 | `e2e-n04.mjs` | **新增第 21 套**：workforce 完成口径唯一权威层等价性 | 9 | P1 | 重构等价；其影响的章节推进已由 campaign P0 覆盖 |
| 20 | `e2e-t5-04.mjs` | 3D 空间音频 PannerNode / 距离衰减 / 声部回收 | 18 | P1 | 本阶段新增功能（17/17 已留档）；作为任务签收，不作发布阻断 |
| 21 | `e2e-t6-09.mjs` | 卸载 dispose / GPU 资源计数稳态 Δ=0 | 5 | P1 | 性能观测；**注意 §93.4：B2/B3 硬指标仍未达标，与 dispose 无关** |

**门控补充项（不在 21 套内，但必须纳入）**

| 项 | 门控 | 说明 |
|---|---|---|
| `npm run build`（`tsc -b && vite build`） | **P0 前置** | AGENTS.md 完成定义；TS 0 错，不通过即停 |
| `dev console.error / pageerror = 0` | **P0 全局红线** | 每个用例尾部 `ERRORS []` 即此判据；任一非空即 FAIL |
| `scripts/verify-elevator-ride.mjs` | **P0-S** | 电梯全程 mesh/torus/points 校验，历史 VERDICT PASS |
| `e2e/elevator-earth-station.spec.ts`（6 expects） | **P0-S** | 地球基地→电梯→空间站完整过渡链路 |
| `e2e/station-interior.spec.ts`（7 expects） | **P0-S** | 气闸门碰撞/开门/站内探索，C6 的自动化底 |
| 6 个 `smoke-*.mjs` | P1 | economy / construction / 4paths / ui6 / overlap / placement；由 `regression.mjs` 承载 |
| 3 个 `e2e/debug-*.spec.ts` | P1（诊断） | `expects: 0`，仅出图/探针，**不得计入门控通过数** |
| `scripts/precheck-desktop-acceptance.mjs --web` | **P0-S 前置** | 必须真跑并落 `precheck-<ts>.json` 且 `web[].pass` 全 true（当前 `web: []`，F-09） |
| `scripts/accept-desktop-memory.mjs` | **P0-S（人工）** | T6-06 B1–B4 实测，当前 ❌ |

### 1.3 可执行命令序列（由发布执行人运行；本轮未执行）

```bash
# ── [0] 冻结与就绪 ──────────────────────────────────────────────
cd /e/earthgame
git rev-parse HEAD                 # 记录被测 commit，写入门控报告
git status --short                 # 期望空；非空则记录快照并说明（F-07）
# 另开终端启动 dev（5190 strictPort，全局仅 1 个实例）：
npm run dev
curl -sf http://127.0.0.1:5190/ >/dev/null && echo DEV_OK
# 确认 Edge 就位（capture.mjs 硬编码路径）：
test -f "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe" && echo EDGE_OK
# 清残留 headless Edge（capture.mjs killStaleEdge，避免 ERR_INSUFFICIENT_RESOURCES）

# ── [1] 构建门（不通过即停） ────────────────────────────────────
npm run build                     # 期望 exit 0 / TS 0 错 / vite build ✓

# ── [2] P0 门控集：逐脚本、落日志、收退出码 ─────────────────────
mkdir -p .tmp/gate
P0="e2e-loop e2e-m1 e2e-m2 e2e-m3 e2e-t4-10 e2e-n15 e2e-t2-12 e2e-campaign e2e-save e2e-offline e2e-g1"
for s in $P0; do
  node scripts/$s.mjs > .tmp/gate/$s.log 2>&1
  code=$?
  verdict=$(grep -E "OK$|ALL PASS|VERDICT PASS|FAILED|EXCEPTION" .tmp/gate/$s.log | tail -1)
  printf "%-20s exit=%s  FAIL=%-3s  %s\n" "$s" "$code" "$(grep -c '^FAIL' .tmp/gate/$s.log)" "$verdict"
done
# 判据：所有 exit=0、FAIL=0、结论行为 OK/ALL PASS/VERDICT PASS
grep -c '^FAIL' .tmp/gate/*.log                       # 期望全 0
grep -lE 'EXCEPTION|TimeoutError|PAGE CRASH|500 \(Internal Server Error\)|Failed to fetch dynamically imported module' .tmp/gate/*.log   # 期望空；命中即 INVALID

# ── [3] 全量回归矩阵（T9-06）────────────────────────────────────
node scripts/regression.mjs --list                    # 期望 18 行
node scripts/regression.mjs                           # 无参数=全量；期望 REGRESSION OK / exit 0
node -e "const r=require('./.tmp/regression/report.json');console.log('cases='+r.results.length,'fail='+r.fail,'at='+r.at)"
# 期望 cases=18 且 fail=0 且 at 晚于冻结 commit 时间；筛选运行的结果不得作数
# ⚠ F-01 未修前，用外部超时包裹：timeout 900 node scripts/regression.mjs

# ── [4] 路线补充 P0-S ───────────────────────────────────────────
node scripts/verify-elevator-ride.mjs
npx playwright test e2e/elevator-earth-station.spec.ts e2e/station-interior.spec.ts --reporter=line

# ── [5] P1 观察集（记录数值，不阻断；失败开 Bug 单）───────────────
for s in e2e-audio e2e-f1 e2e-f2 e2e-f3 e2e-g2 e2e-g3 e2e-n01 e2e-n04 e2e-t5-04 e2e-t6-09; do
  node scripts/$s.mjs > .tmp/gate/$s.log 2>&1
  printf "%-20s exit=%s  %s\n" "$s" "$?" "$(grep -E 'OK$|ALL PASS|FAILED|EXCEPTION' .tmp/gate/$s.log | tail -1)"
done

# ── [6] 桌面人工前置（真人接手，见 §4）───────────────────────────
node scripts/precheck-desktop-acceptance.mjs --web   # 期望 web[].pass 全 true
node scripts/accept-desktop-memory.mjs                # T6-06 B1–B4 实测
```

### 1.4 判定口径（必须逐条满足，不允许「大概全绿」）

**单个用例 PASS 的充要条件（5 条全中）**：
1. 进程 `exit code = 0`；
2. 结论行匹配 `XXX OK` / `ALL PASS` / `VERDICT PASS`；
3. 日志 `^FAIL` 计数 = 0；
4. `ERRORS []`（console.error / pageerror 为空）；
5. 无 `EXCEPTION` / `TimeoutError` / `PAGE CRASH` / `500 (Internal Server Error)` / `Failed to fetch dynamically imported module`。

**INVALID（无效运行）而非 FAIL**：命中第 5 条中的环境性错误 → 判该用例 INVALID，修复 dev server / 清残留 Edge 后**重跑该用例**；既不计 PASS 也不计产品缺陷。**同一用例连续 2 次 INVALID → GATE FAIL**（环境不稳定，发布条件不成立）。E9 的 11-06 日志即属此类，须以新跑结果为准。

**门控总判**：
- `GATE PASS` ＝ 构建门 ✅ + P0 11 套全 PASS + P0-S 全 PASS + 全量矩阵 18/0 + P1 无 Blocker 升级 + 人工验收 T8-04/T6-06 已签收 + 用户签字；
- `GATE CONCERNS` ＝ P0 全 PASS 但仍有已知问题/人工未完成/文档冲突，需用户书面接受；
- `GATE FAIL` ＝ 任一 P0 非 PASS、INVALID 超限、构建失败、或存在 Blocker 级人工验收 ✗。

**反假绿约束**：① 禁用筛选运行结果作门控证据；② `report.json` 必须 `results.length===18 && fail===0` 且时间戳有效；③ `debug-*.spec.ts` 的 0 断言绿跑不计入；④ 任何 `finishDt`/阈值类断言的**判据常量不得在门控运行中修改**。

---

## §2 Deliverable 2 · Playtest 计划（4 轮，≥3 轮）

### 2.1 路线骨架与一条待验证假设

按 `docs/验收-桌面版-检查单.md §C` 与 `e2e/elevator-earth-station.spec.ts` 拆为 9 个节点：

| 节点 | 内容 | 对应证据 |
|---|---|---|
| S0 | 标题屏 / 冷启动 / 开始远征 | 检查单 §B 步骤 1 |
| S1 | 月面基地（ORBIT 宏观） | loop S1 |
| S2 | 建造放置（ghost 合法/非法、右键取消） | loop S2、smoke-ui6 / overlap / placement |
| S3 | 月面 WALK（V / 按钮、贴地、准星、交互提示） | m1/m2/m3/t4-10 |
| S4 | 登舰装货 → E 点火 → 座舱移交 → 交会对接 → 复飞 | loop S2–S9、t2-12 |
| S5 | 空间站内 WALK（门 / 全息台 / 人员识别） | station-interior.spec.ts、n15、t4-10 R7 |
| S6 | 返航 → 地球场景（暴风雪 / 灯火化 LOD） | g1/g2、f2 |
| S7 | 电梯乘坐（地球基地 → 太空电梯 → 空间站 / 到站结算） | verify-elevator-ride、elevator-earth-station.spec.ts |
| S8 | 存档 / 退出 / 重载 / 离线收益 | e2e-save、e2e-offline |

> **待验证假设（Playtest 要校验的第一件事）**：任务书简写为「…站内 WALK → 电梯 → 地球」，而仓库证据显示电梯链路是「地球基地 → 太空电梯 → 空间站」，故本计划把 S7 放在地球段（S6 之后）。**R1 轮须由真人记录真实可达顺序**；若实际版本相反，回写本表并同步修订 T8-04 §C 流程描述。不得把顺序当既定事实。

### 2.2 四轮设计

| 轮次 | 目标 | 玩家样本 | 场景路线 | 时长 | 观察维度侧重 |
|---|---|---|---|---|---|
| **R1 冷启动新玩家** | 首因体验、可读性、心流入口、**路线顺序校验** | ≥2 名未玩过、无口头引导（除必要操作说明） | S0 → S1 → S2 → S3 → S4（止于首次登舰） | 20–30 min | 可读性（HUD 层级/按键提示/目标感）、TTFU 首个「我懂了」时刻、挫败点（卡点 ≥30s、误操作、ESC 误触暂停） |
| **R2 中盘系统与难度曲线** | 资源循环、建造队列、科技树、事件/章节推进、等待感 | 2 名（含 1 名 R1 续玩） | S1↔S2 循环多轮 → S4→S5→S6 完整往返 → S8 存档/读档/倍速 | 40–60 min | 心流（连续操作节奏）、难度曲线（是否出现连续纯等待）、数值可读、资源瓶颈、暂停/倍速手感 |
| **R3 全流程桌面沉浸验收（T8-04 载体）** | 真人操作 exe 走完整链路，填 C1–C11 | ≥1 名熟练玩家 + 1 名观察员记录 | **S0 → S1 → S2 → S3 → S4 → S5 → S6 → S7 → S8 全链** | 15–25 min | 沉浸感、画面跳变、穿模、帧率体感、红字/白屏/卡死；与 C1–C11 逐项对齐 |
| **R4 修复后回归复测（条件触发）** | 验证 R1–R3 高优先级问题修复有效、无新回归 | 同 R3 玩家（可比性） | 固定路线全链重跑 + 复现脚本化卡点 | 15–25 min | 修复有效性、心流/可读性评分不低于上一轮、无新高优先级问题 |

> R4 在 R1–R3 开出 Critical/Major 修复后必跑；无高优先级问题则可并入门控复跑，但**至少 3 轮（R1/R2/R3）为强制**。

### 2.3 统一记录表字段（每节点一行）

`轮次 | 玩家编号/画像 | 日期时间 | 被测构建(commit / exe 版本与大小) | 设备-分辨率-内存 | 存档起点(新档 / 档ID / 章节 / 资源快照) | 路线节点(S0–S8) | 进入时间戳 | 离开时间戳 | 停留时长 | 是否需要提示(是/否 + 提示原文) | 心流评分 1–5 | 可读性评分 1–5 | 挫败点描述 | 卡点时长 | 误操作次数 | 帧率体感(顺 / 偶卡 / 明显卡) | console 红字 / 白屏 / 穿模 / 卡死 | 截图或录屏文件名+时间码 | 对应检查点(C# / 节点) | 严重度 | Bug ID | 观察员 | 复核人 | 备注`

另附**轮次级汇总表**：`轮次 | 完成节点数/总节点 | TTFU | 心流均分 | 可读性均分 | 卡点清单 | Blocker/Critical/Major/Minor 计数 | 与前轮对比 | 退出判据逐条 PASS/FAIL | 签收人`。

### 2.4 观察维度操作化定义

- **心流**：每节点 1–5 分（1=完全不知道做什么/频繁看表，5=目标清晰且操作连贯）；另记 TTFU（从 S0 到首次自主完成 S2 建造的时间）与「连续 ≥3 min 无有效操作」的等待段。
- **挫败点**：任一 ① 卡住 ≥30s ② 需要外部提示 ③ 误操作导致状态倒退 ④ 找不到下一步入口；逐条记时间戳、屏幕状态、玩家原话。
- **可读性**：HUD 数值是否可辨、按键提示是否出现且正确、ghost 合法/非法色是否可区分、准星与 `[E]` 提示是否明显、目标/章节指引是否可见。R1 均分 <3/5 视为不通过。

### 2.5 退出判据（逐轮 + 总签收）

| 轮次 | 退出判据（全部满足才通过） |
|---|---|
| R1 | 完成 S4 首次登舰；TTFU ≤ 5 min 且无需外部提示 ≥2 次；无 Blocker/Critical；可读性均分 ≥3/5；**真实路线顺序已记录并回写** |
| R2 | 完成 ≥1 次完整往返 + 读档 round-trip 零丢字段；无资源死锁 / 负资源 / 进度卡死；无「连续 2 段 ≥3 min 纯等待」；无 Blocker |
| R3 | C1–C11 逐项有勾选与留证；全程无红字/白屏/卡死；C10 帧率体感为「顺」或「偶卡但可接受」；T6-06 B1–B4 实测值已填（允许不达标但必须记录）；无 Blocker/Critical |
| R4 | R1–R3 的 Critical/Major 全部有修复验证记录；固定路线重跑无新高优先级问题；心流/可读性评分不低于上一轮；P0 门控全绿 |
| **Playtest 总签收** | 3 轮强制跑完 + R4 条件触发；≥3 名玩家样本（R1 ≥2 名新手）；所有 Critical 及以上清零并附 Bug ID；产出结构化报告（**新玩家体验 / 中盘系统 / 难度曲线** 三段）+ 截图录证索引 + Bug 清单；T8-04 §D 结论回填；观察员与复核人双签 |

> **边界**：Playtest 不替代 e2e，e2e 不替代 Playtest。T8-04 的体感帧率/操作延迟**必须在桌面 exe 上真人跑**（检查单 line 20/32、§D），dev server 预检不代测；`precheck --web` 只证明网页版就绪。

---

## §3 Deliverable 3 · e2e-m1 基线回归 Bug 分级与处置

### 3.1 Bug 报告

| 字段 | 内容 |
|---|---|
| ID | **PH6-QA-BUG-01** |
| 标题 | V 键进入 WALK 过渡墙钟耗时 1.6–2.3s，超出 600ms 设计契约与 1000ms 判据 |
| **严重度** | **Critical**（非 Blocker） |
| 优先级 | P0（发布门阻断） |
| 判 Critical 的理由 | 主交互输入响应退化 **2.5–3.5×**（历史 647–679ms，最差 913ms → 现 1620–2257ms）；玩家可感知的「按 V 没反应」直接影响 T8-04 C1「无卡顿」与 C10「帧率体感」；且落在 P0 门控套件内，按 §1.4 任一 P0 非 PASS 即 GATE FAIL |
| 不判 Blocker 的理由 | 状态机仍正确完成 ORBIT→TRANSITION→WALK，其余 15 断言 PASS；无崩溃、无白屏、无数据丢失、功能最终可用；`ENABLE_TRANSFER` 式回滚路径可类比，风险可控 |
| 关联 | `PROGRESS.md §94.4`、`总览:113`、`.workbuddy/memory/2026-11-07.md:61`、T8-04 C1/C10、PH6-ENG-01（内存性能剖析） |

**复现步骤**
- *环境*：Windows；dev server `http://127.0.0.1:5190` 单实例（strictPort）；系统 Edge headless（`scripts/lib/capture.mjs` 硬编码路径 + `?nolock&capture`）；当前工作树含 `23d71fb` 巨物化 + 未跟踪 `lunar_*` 贴图 / `ph-industrial` 资产。
- *前置*：`git rev-parse HEAD` 留档；清残留 headless Edge；确认 5190 无第二个实例。
- *步骤*：`node scripts/e2e-m1.mjs`。脚本内已含 6 帧相机稳定等待、一轮 ORBIT→WALK→ORBIT **预热**（专为消化首轮 shader 编译，注释称实测曾 4.4s）、`sleep(900)`；随后按合成 `KeyV`，读 `M2 600ms 内 → WALK` 行的 `finishDt / wallDt / const`。
- *预期*：`PASS M2 600ms 内 → WALK`，`finishDt ≤ 1000ms` 且 `transitionMs === 600`；`M1 OK`，exit 0。
- *实际*：`FAIL M2 … finishDt=1620–2257ms`，`const=600` 仍成立；其余 15 断言 PASS；连续失败（非偶发）。stash 掉本轮 T5-04 四个源码文件、纯 HEAD 基线跑仍 `1748ms` → 与本轮功能无关。
- *判据出处*：`e2e-m1.mjs:124-131`（`finishDt<=1000 && transitionMs===600`）、`PLAYER_VIEW_SPEC.md:112,185`（≤600ms 契约）、`:240`（`CAMERA_TRANSITION_MS=600`）。

**根因判定（证据支持，不臆测到具体行）**：`transitionMs === 600` 恒成立、`finishedAt - t0` 却达 1.6–2.3s → 控制流与常量正确，问题在**主线程事件循环饥饿**：`setTimeout(600)` 回调被 shader 编译 / 贴图解码上传的长任务推迟。E5 显示巨物化前最差已到 905–913ms（余量仅 ~9%），说明系统本就贴阈值；巨物化把余量吃光。E6 的 649ms 绿跑与 E3 的 1748ms 并存，说明耗时对「哪些资产已加载 / shader 缓存状态」高度敏感 —— **这正是必须做受控 A/B 而非改判据的理由**。

### 3.2 三条路径的评估与建议

**① 修判据 —— 明确拒绝（不采纳）**
- 理由：判据来自 PLAYER_VIEW_SPEC §7 与 GDD 契约，`transitionMs===600` 是设计常量；把 `<=1000` 放宽到 2500 或删掉计时断言，等于把 2 秒卡顿合法化，掩盖真实 UX 退化。更危险的是开先例：此后任何性能退化都可「改测试」消音，P0 门控彻底失去信号价值，与「验证驱动」和「判据未被放宽」的既有处置相悖。
- 风险：发布后玩家在 V/ESC 切换时感知 2s 无响应，T8-04 C1/C10 必然记 ✗；届时在已打包版本上返工，成本更高且需要重新走人工验收。

**② 修代码 / 资产根因，判据保持 1000ms 不变 —— ✅ 主推（采纳）**
分三层，按序执行：
- **(a) 先补证据（阻塞前置，1 轮内完成）**：在冻结 commit 上做受控 A/B，每组跑 3 次取中位数，**保存原始日志**（当前 1748ms 仅文字记录、无日志，E6 又与之冲突）：① 当前树 ② 仅 stash 本轮 T5-04 四文件 ③ 仅 stash 并行会话全部未跟踪贴图/模型 ④ 纯 HEAD + 空资产。同时采集主线程长任务（>50ms）数量与 shader 编译/贴图上传计数，区分「shader 编译」还是「贴图解码上传」。产出 `.tmp/gate/m1-ab-<ts>.md` + 原始 log。
- **(b) 修法优先级**：
  1. **预热 / 预编译**：标题屏或首帧用 `renderer.compileAsync` 预编译 WALK 相关材质，把编译移出过渡窗口（脚本预热已存在但仍失效，说明懒加载资产在预热之后才进入，需按实际资产清单补预热）；
  2. **过渡计时改为墙钟 + rAF 驱动**：以 `performance.now()` 计算 elapsed，过渡进度由 `useFrame` 插值、elapsed≥600 即结束，避免依赖被饿死的 `setTimeout` 回调 —— M3 已有 `easeInOutQuad` 逐帧插值基础设施可复用；
  3. **资产侧**：按 `PROGRESS.md §93.4` 收敛 GLB/贴图常驻（KTX2/Basis 压缩、按需加载、`useGLTF.clear` + 引用计数），归 PH6-ENG-01 / 资产会话，QA 不越界写码；
  4. 若 2/3 短期不可行，最小缓解是在 TRANSITION 起点给「过渡中」视觉反馈 —— **这只改善体感，不解除判据失败，不得替代 (1)(2)**。
- **(c) 验收口径**：修后 `node scripts/e2e-m1.mjs` **连续 3 次** M2 PASS，`finishDt ≤ 1000ms` 且中位数 ≤ 900ms（回到历史余量区间）；`m2 / m3 / t4-10 / n15 / loop` 全绿（计时机制会牵动插值与 HUD）；`npx tsc -b` / `npm run build` 0 错；T8-04 C1/C10 真人复核无「按 V 没反应」。
- **风险**：改计时机制会牵动 m3 的 P4/P5/P9 逐帧曲线断言、M7 零位移、M8 pose 复位，须全量回归；预编译可能拉长冷启动（与 T6-06 B1 相关，需一并量测）；资产压缩依赖另一会话，存在文件锁（§7.1）与排期依赖。

**③ 标记已知问题延后 —— 仅作「临时隔离」，须用户书面批准（有条件采纳，不推荐）**
- 若 (a) 确认根因在并行会话未提交资产且发布日无法完成优化，可由**用户明确签字**后：把 M2 计时拆为独立用例 `m1-timing` 从 P0 统计中隔离，但**仍每次门控运行并上报数值，禁止跳过/删除/静默**；发布说明记 Known Issue；设硬性清零截止（Phase 7 前）与责任人；门控结论仍写 **CONCERNS 或 FAIL，不得写「全绿」**。
- 风险：把 Critical 带进发布，T8-04 真人验收大概率 ✗；隔离用例易永久滞留无人看管；与「没有测试的需求不算完成」冲突。**本草案不推荐此路径。**

**最终建议**：主推 ②；① 明确拒绝；③ 仅在用户书面接受风险时作为限时隔离。在 M2 恢复前，**P0 门控判定为 FAIL**（不是 CONCERNS），因为已有确证的 P0 用例失败。

---

## §4 Deliverable 4 · T8-04 人工验收执行清单细化

**对象**：`发布\移山计划·地月方舟\移山计划·地月方舟.exe`（11-07 重打的 41.4MB 可用版本；坏件 `移山计划·地月方舟.exe.broken-1105` 禁用，检查单 line 68-70）。
**前置（真人开机前）**：① 冻结 commit 留档；② `node scripts/precheck-desktop-acceptance.mjs --web` 真跑并落 `precheck-<ts>.json`，确认 `web[].pass` 全 true（当前 `web: []`，F-09）；③ dev server 5190 单实例仅用于预检，正式验收在 exe 上；④ 冷启动、未运行过该 exe；⑤ 准备截图目录 `screenshots/manual-acceptance/`、录屏工具、秒表、任务管理器。

| # | 真人操作项（具体动作） | 预期值（可判定） | 记录方式 | 关联自动化 | 严重度 |
|---|---|---|---|---|---|
| C0 | 双击 exe 冷启动，停主菜单 60s；记录 exe 版本/大小 | 进入标题屏，无 `asset not found: index.html`、无白屏；主菜单驻留内存见 §B B1 | 截图 `T8-04-C0-01.png` + 任务管理器数值 | precheck static | Blocker |
| C1 | 点「开始远征」→ 按 V（或点「进入行走模式」）→ WASD 走 10s → 撞火箭/设施 → 在建造态按 ESC | 相机贴地 y≈heightAt+1.65（m2 B3 误差 0.0001）、不穿模、无卡顿；准星居中；**ESC 退建造不误触暂停**（gs 仍 `FPS_ACTIVE`）；V→画面切换体感无明显延迟（对照 m1 `finishDt`） | 录屏 + `C1-*.png` ≥2 张；记 V 键到画面切换的体感毫秒/描述 | m1/m2/m3、smoke-ui6 U2b | Critical |
| C2 | 建造菜单选 1 座建筑 → 移动鼠标看 ghost 合法/非法 → 左键放置 → 右键取消 | ghost 合法绿 / 非法红可区分；右键后 `buildGhost` 清空且资源未预扣；AABB 重叠与区域外被拒 | 截图（合法态 + 非法态 + 取消后）+ HUD 资源前后数值 | smoke-overlap / placement / ui6 | Major |
| C3 | 先在装货不足时按 E 登舰；补足后再按 E 登舰并点火 | 不足时**有缺口提示且资源不被扣**（loop S2）；充足时扣正好 20 components / 40 alloy（loop S3）；进入 `ROCKET_FLIGHT`；点火尾焰/烟雾可见 | 截图 + 资源数值前后对照表 | loop S2–S4 | Blocker |
| C4 | 观察座舱移交全过程 | 无黑屏 / 画面跳变；HUD 遥测（altitude / speed / range）读数合理且随演出连续变化；无瞬移 | 录屏 + 关键帧 `C4-*.png` ×3 | loop S5、m3 P5 | Critical |
| C5 | 交会段：看距离倒数 → 窗口外尝试 E → 不按 E 冲过泊位触发复飞 → 窗口内按 E 对接 | 距离自 ~1.6km 单调减小；窗口外不可对接；复飞后距离重新拉大并自动重新接近、**可重复**；最终 `ROCKET_DOCKING` → 切空间站 | 记尝试次数 / 是否卡死 / 录屏 | loop S6–S9、t2-12 C3/C6 | Blocker |
| C6 | 空间站内 WALK：贴地走 → 对气闸门按 E → 穿门 → 对准工作人员/全息台 | 门未开为碰撞墙、按 E 开后可穿行；`[E]` 提示出现且准星变绿；人员标签「UEG 工作人员 / UEG 宇航员」；全息台可交互 | 截图 ×3 + 交互日志 | station-interior.spec.ts、n15 T1/T2、t4-10 R4/R7 | Critical |
| C7 | 触发返航，观察尾焰与货箱 | 尾焰由淡蓝转橙暖色（`__plumeWarm` 0→1）；4 个货箱挂载可见 | 截图 ×2 | g2 V1/V2 | Minor |
| C8 | 顶栏切 EARTH → 等 2 分钟 → 拉近/拉远反复切 LOD | 暴风雪与灯火化 LOD 切换**无闪断 / 无黑帧 / 无实体突现**；宏观灯群由 Points 渲染 | 录屏（含切换瞬间）+ 截图 ×2 | f2 L1–L5 | Major |
| C9 | 地球基地走到电梯门 → 看 `playerPrompt` → 按 E 开气闸 → 乘坐 → 到站 | 提示含「电梯」；气闸开启；全程无穿模 / 无报错；到站结算正常 | 录屏 + 到站结算截图 | verify-elevator-ride、elevator-earth-station.spec.ts | Blocker |
| C10 | 全程主观帧率体感，每节点打一档 | 三档：**顺 / 偶卡可接受 / 明显掉帧**；「顺」或「偶卡可接受」才 ✅；记录每次卡顿时间戳与当时场景 | 轮次级汇总表 + 卡顿时刻清单；建议同步 `accept-desktop-memory.mjs` 量测 | 无（人工专属） | Critical |
| C11 | 全程留意红字报错 / 白屏 / 卡死 | 任一出现即记 ✗ + 截图 + 判 Blocker；F12 Console 截图留证 | 截图 + Console 文本 | 全部 e2e 的 E1 断言 | Blocker |

**记录与回填规范**
- 统一命名 `T8-04-C##-<序号>.png`，每检查点 **≥1 张**（Win+Shift+S 或 F12），存 `screenshots/manual-acceptance/`；录屏以时间码索引到具体检查点。
- 表单字段：`检查点 | 开始/结束时间 | 实测值或现象 | PASS/FAIL | 截图文件名 | 录屏时间码 | 帧率体感档 | 严重度 | Bug ID | 操作人 | 复核人 | 备注`。
- 结论回填 `docs/验收-桌面版-检查单.md §D`，并更新《总览》§4 T8-04 状态 + PROGRESS.md 记一笔。
- **依赖提醒**：T8-04 依赖 T6-06 结论（总览 line 447）。当前 T6-06 ❌，真人跑 R3 时**必须同时把 B1–B4 实测值填入 §B**（`accept-desktop-memory.mjs` 或任务管理器「应用进程树合计私有工作集」，量测口径见检查单 line 56-65），否则 A/B 表无法闭合。
- **判定**：C1–C11 全 ✅ 且无 Blocker/Critical → T8-04 ✅；任一 ✗ → 不开 T8-05（NSIS/MSI 依赖 T8-04 通过，总览 line 448/511）。

---

## §5 Deliverable 5 · 质量门判定

### 5.1 判定：**FAIL**（发布前回归门 / Phase 7 准入）

> **与既有判定不冲突**：任务书所述「Phase 6 打磨中段质量门 CONCERNS」是**阶段门**（允许带已知问题继续打磨）；本草案 §1 定义的是**发布前回归门**（Phase 7 准入）。同一组事实在两个门上的投影不同：阶段门维持 **CONCERNS**，发布门为 **FAIL**。在 B-01 清零前不得写「全绿」或升级为 PASS。

### 5.2 阻塞项清单与清零条件

| ID | 级别 | 阻塞项 | 证据 | 清零条件 |
|---|---|---|---|---|
| **B-01** | **Critical / 门控阻断** | `e2e-m1` M2 确证失败（1620–2257ms > 1000ms） | E3、E5、E6 | 按 §3 ② 修根因；受控 A/B 原始日志留档；连续 3 次 M2 PASS 且中位数 ≤900ms；m2/m3/t4-10/n15/loop 全绿；T8-04 C1/C10 真人复核通过。**判据不得放宽** |
| **B-02** | **Blocker** | T8-04 沉浸式人工验收 ⬜（C1–C11 未跑） | E10 总览:447/501 | R3 轮在 exe 上完成 11 项勾选 + 每点 ≥1 截图 + §D 结论回填 + 双签 |
| **B-03** | **Blocker** | T6-06 桌面内存 ❌：B1 1004.5 / B2 2621.1 / B3 2193.7（阈值 200–400 / <800 / <900），B4 +0.7% ✓ | E10 line 49-66、总览:498 | B1/B2/B3 达标；或**用户书面裁决**改验收口径 / 另立 4 星资产管线任务并接受风险（§93.4 已证主因是 `useGLTF` 缓存 + `public/models` 804MB 贴图常驻，与 dispose 无关） |
| **B-04** | **Blocker** | T9-07 存档兼容性状态冲突（§4 ✅ / §5.2 ⬜ / §9 ✅；25 vs 30 断言），且当前树无全绿证据 | E14、E9 save.log（S1m FAIL + click timeout） | 收敛单一事实源；在冻结 commit 上 `node scripts/e2e-save.mjs` 30/30 全绿并留档；PROGRESS 与总览回写一致 |
| **B-05** | **Blocker（门控有效性）** | 无当前树可信全量回归报告：`report.json` 为 2 用例筛选运行；`regression.mjs` 超时键名失效（F-01）且漏 9 套 e2e（F-03）；11-06 全量日志含 500/Timeout（F-04） | E7/E8/E9 | 修 harness（1 行 `timeoutMs`→`timeout`、报告加 `runId`/`full` 标记、补齐 9 套入矩阵或显式列 P0 逐脚本）；无参数全量跑出 `cases=18 && fail=0`；P0 11 套逐脚本 PASS；`precheck --web` 真跑（F-09） |
| **B-06** | **Major** | 工作树未冻结：18 修改 + 12 未跟踪，含 `src/game/*` 8 文件、`lunar_*` 6 贴图、`ph-industrial`、`e2e-offline.mjs` 被改、`e2e-n04.mjs` 新增 | E13 | 门控跑在冻结 commit 上；`git status --short` 为空或记录完整快照哈希；并行会话文件锁 §7.1 释放后再跑 |
| **B-07** | Minor | 文档/口径漂移：T9-06「17 用例/271 断言」实为 18、precheck 描述 17、`e2e-save` 25 vs 30、`检查单 §A` 称「17 套回归」而 report 是 2 用例 | F-06、E10 | 以脚本实际输出为唯一判据；回写文档，门控报告不引用文档数字 |
| **B-08** | Minor | 1748ms 隔离实验无原始日志，且与 649ms 绿跑并存 | E3/E6/F-08 | 补 §3 ②(a) 受控 A/B 矩阵与原始日志 |

### 5.3 升到 PASS 的完整条件（缺一不可）

1. 冻结 commit + `npm run build` 0 错 + dev console 0 error；
2. **P0 11 套**逐脚本全 PASS（exit 0 / 结论 OK / `^FAIL`=0 / `ERRORS []` / 无 INVALID），含 m1 M2 恢复；
3. `regression.mjs` 无参数全量 **18 用例 / fail=0**（harness 已修，report 带全量标记）；
4. P0-S：`verify-elevator-ride` + `elevator-earth-station.spec.ts` + `station-interior.spec.ts` 全绿；`precheck --web` 三项真跑全 pass；
5. Playtest **≥3 轮完成并签收**（≥3 玩家样本、Critical 清零、三段式报告 + 截图索引）；T8-04 C1–C11 ✅；
6. T6-06 B1/B2/B3 达标，或用户书面裁决接受风险；
7. T9-07 状态收敛 + 当前树 `e2e-save` 30/30 全绿留档；
8. 所有 P1 FAIL 已开 Bug 单且无 Blocker 升级；
9. **用户签字**（发布签字属高影响动作，必须人工审批；质量门仅作建议性判定）。

### 5.4 待用户/主理人审批项

1. **B-01 路径裁决**：是否批准 §3 ②（修代码/资产根因、判据不变）为主路径？是否**明确否决**①放宽判据？③临时隔离仅在书面接受风险时启用 —— 请确认。
2. **B-03 口径裁决**：T6-06 是坚持 B2<800 / B3<900，还是改验收口径 / 另立资产管线任务？（§93.4 已证与 dispose 无关）
3. **B-04 单一事实源**：T9-07 最终以哪张表为准？请指定，以便回写。
4. **B-05 harness 修复归属**：`regression.mjs` 的 1 行超时修复 + 报告标记 + 补齐 9 套 e2e，派给哪位成员？（本轮 QA 只读，未改）
5. **落盘许可**：确认后由谁创建 `production/polish/` 两级目录并写入 `PH6-QA-01-playtest-and-gate.md`（本轮未创建）。
6. **发布签字**：B-01～B-08 全清零后，由用户最终放行。

### 5.5 下一步建议（按序）

① 先做 §3 ②(a) 受控 A/B（1 轮内可完成，产出可复现证据）→ ② 并行修 F-01/F-02 的 harness 缺陷并冻结 commit（与 PH6-ENG-01 协调文件锁）→ ③ 按 §1.3 跑一次**全量 P0 基线**，把「当前树到底哪些绿」变成事实（本轮不臆断）→ ④ 按 §2 排 R1/R2/R3 真人档期（T8-04 与 T6-06 合并在 R3 一次跑完，节省真人成本）→ ⑤ 收敛 T9-07 状态 → ⑥ 复跑门控、出具 PASS/CONCERNS/FAIL 正式报告 → ⑦ 用户签字。

---

## §6 落盘说明与协作边界

- **本轮未创建** `production/` 或 `production/polish/` 目录（当前均不存在），**未写入**目标文件，未改任何源码/脚本，未执行任何测试，未 git add/commit。所有 Bash 均为只读（`ls`/`cat`/`grep`/`git status`/`git log`）。
- **未与其他成员直连通信**，全部产出仅回传 team-lead。
- 本草案中的「命令序列」为发布执行人待跑步骤；「实测值」全部引用既有留档并标注路径；**未验证的结果一律标注为「待跑 / 无当前树证据」**，未作推断性通过结论。
- 遵守 `AGENTS.md` 红线：未引入原生 three 命令式代码、未碰 `src/game/` 纯函数与 store、未改 UI 样式、未安装依赖。
