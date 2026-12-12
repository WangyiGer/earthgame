归档：2026-11-07，用户 D1 批准落盘

# PH6-ART-01 · 发布前资产审计与可访问性矩阵（只读草案）

> **状态**：本轮为**只读审计草案**，未 Write/Edit、未创建目录、未 git add/commit、未改动任何资产或源码。
> **Output Path**：`production/polish/PH6-ART-01-asset-audit-a11y.md` —— **待你确认后写入，本轮不创建**。
> **执行人**：art-director · 林绘澄 ｜ **工作目录**：`E:\earthgame` ｜ **口径**：硬重工业 / 锈蚀 / 警示条纹 / UE5 写实
> **取数方式**：Bash `find`/`diff`/`git status --short`（只读）、Read、Grep、Glob。**面数未实测**，所有面数/帧率数字均为文档引用并标注出处，不冒充本轮实测。

---

## 0. 结论摘要（给主理人）

1. **发布包 GLB 209/209 与 `public/models/` 一致（实测 diff 0 行）**，但 `CREDITS.md §6.4` 的「209/209 缺失 0」只是 **GLB 口径**；**全文件口径实测差异 96 行** —— `public/models/ph-industrial/` 的 96 个文件（13 `.gltf` + 13 `.bin` + 69 `.jpg` + 1 `CREDITS.md`）**完全未同步到发布包**。这是本轮最实质的发布缺口（P0）。
2. **生产包存在 61 个旧基线 GLB 被白白打进 `dist/`**：`public/models-baseline-1028/` 61 GLB 实测 1:1 出现在 `dist/models-baseline-1028/`（61）。因位于 `public/` 下，vite 会静态拷贝。发布前须排除或清理。
3. **`.tmp/` 堆积 57 个历史 dist 快照 / 7404 个 GLB**（实测），是全仓 8890 个 GLB 的主要来源；全仓 8890 ≠ 资产总数，其中 7404 是 `.tmp` 快照、325 是 `src-tauri/target/` 构建产物。
4. **授权台账总体完备**，但有三处硬伤：`my-scifi/CREDITS.md` 含 `__pptest.glb` **幽灵条目**（台账 8 条 / 实际 7 个 GLB）；两件 CC-BY 3.0 的 `command-pod` / `command-pod-b` **作者字段为 `unknown`**（CC-BY 署名硬伤）；根 `CREDITS.md` **无** `models-baseline-1028/` 与 `ph-industrial/` 条目。
5. **曝光坐标系自洽**：全局 1.18 / 展示间 0.78 / 站内 0.85 是三个**互斥视图各自独立**的 `toneMappingExposure`（`PROGRESS.md §84` 原文即以此三值定义「校准坐标系」），排序语义合理；但**代码里是三处独立赋值、无单一真相源、无切换归位守卫**，存在视图往返残留风险（建议转 quality-lead 补 e2e）。
6. **可访问性推荐档位：Standard**。已具备 reduced-motion + 二值静音 + 零散 aria，但色觉冗余编码、文字缩放、键位重映射、音量分级四类全缺，够不上 Comprehensive；Basic 又低于现状。
7. **押后项遵守**：T6-07 / T6-08 依 `PLAYER_VIEW_SPEC.md §9.5`（L294–301）明确押后，本草案**不提议、不排期、不提前**。

**关键视觉决策（建议，待用户拍板）**：① 56 件候选与 13 套 ph-industrial 是「入库发布」还是「仅留参考」；② 可访问性档位确认 Standard；③ D 层三项电影级专用高模是否允许程序化（与 10-31「停止自制、一律外部下载」方针冲突）。

---

## 1. 资产审计

### 1.1 GLB 数量按库归类（本轮实测，非引述）

| 库 | GLB 数 | 说明 / 状态 |
|---|---:|---|
| `发布/移山计划·地月方舟/models/` | **209** | 发布包镜像；与 `public/models/` GLB 逐文件 diff **0 行** |
| `电影还原工坊/` | **101** | 自研 Blender 产出 + 多套备份目录（`产出/backup-pre-we2-31f`、`backup-public-pre-we2-31f`、`产出-baseline-1028`、`candidate-models` 等）；预览图实测 **667 张**（png/jpg/webp 全库），其中 `产出/previews/` 133 张 —— 与上下文「530 张」口径不同，以本轮实测 667 为准，差异源于统计范围（全库 vs 单一目录） |
| `外部资产/` | **33** | 原始下载留存（cc0-factory 13 / sketchfab 等），多数已在 `public/models/` 有副本 |
| `public/models/my-scifi/` | **7** | 外部高模投喂目录；台账见 `my-scifi/CREDITS.md` |
| `public/models/`（合计） | **209** | = 主资产 137 + `opt/` 36 + `opt-lod/` 36（与《缺口与候选清单》§8.0 一致） |
| `public/models-baseline-1028/` | **61** | ⚠️ **旧基线副本，位于 `public/` 下，会被 vite 拷进 `dist/`**（`dist/` 实测同为 61） |
| `public/`（合计） | **270** | 209 + 61 |
| `dist/`（合计） | **270** | 构建产物，含 61 旧基线 + 96 个 ph-industrial 文件 |
| `reference-models/` | **249** | 含 `candidates-2026-11-07/` **56 件**；**被 `.gitignore:42` 忽略，不进 git** |
| `reference-models/candidates-2026-11-07/` | **56** | 45 件 CC0 + 11 件 CC-BY 3.0，**暂存未接入、未同步发布包**（清单 §9.4 自述） |
| `public/models/ph-industrial/` | **0 GLB** | ⚠️ 是 **13 套 `.gltf` 多文件**（13 `.gltf` + 13 `.bin` + 69 `.jpg` + 1 `.md` = **96 文件**），不在 GLB 口径内 |
| `src-tauri/target/x86_64-pc-windows-gnu/release/` | **325** | Tauri 构建产物内嵌资源副本，非源码资产；与 public 209 不一致，疑为 stale，需 engineering-lead 确认 |
| `.tmp/` | **7404** | 57 个历史 dist 快照目录（`slim-dist-models/models-*` 209、`dist-verify-*` 202/127、`dist-before-*` 208/209 等）；被 `.gitignore:25` 忽略。**体积未测得**（遍历两次超时），建议用户自行 `du -sh .tmp` 确认 |
| `earthgame-旧版备份-20261024/` | **20** | 旧版整仓备份 |
| 概念模型目录 | 8 | 太空电梯 1 / 行星发动机 1 / 转向发动机 1 / 领航员空间站 5 |
| **全仓合计**（排除 `node_modules/`、`.git/`） | **8890** | ⚠️ 含 7404 `.tmp` 快照 + 325 Tauri target + 270 dist + 61 baseline 等**非资产副本**，不可当作资产总数 |

**体积（本轮实测）**：`发布/` 962.8 MB ｜ `电影还原工坊/` 1287.4 MB ｜ `外部资产/` 387.8 MB ｜ `reference-models/` 791.2 MB ｜ `public/models/` 872.8 MB。

### 1.2 授权台账完整性核查

**台账文件（3 份，均有并行会话未提交改动）**：根 `CREDITS.md`（M，20814 B，§1–§8）、`public/models/my-scifi/CREDITS.md`（M）、`public/models/ph-industrial/CREDITS.md`（?? 新增）。`git status --short` 另见月壤双层 PBR 6 张贴图、工业地面 4 张贴图、《建模素材搜集-缺口与候选清单.md》等 26 项未提交改动。

| 台账节 | 覆盖资产 | 许可 | 完整性 |
|---|---|---|---|
| §1 | Factory Conveyor 13 件 | CC0 1.0 | ✅ 来源/作者/全文/日期/原始路径/项目副本/用途齐 |
| §2 / §3 | Sketchfab 10 + 9 件 | CC-BY | ✅ 作者/页面/用途/接入状态齐，署名要求已写明 |
| §4 | NASA 7 件 | 公共领域 | ✅ 文件/许可/日期/贴图/顶点数齐 |
| §5 / §5.1 | MIT 代码参考 + 3 处实质移植 | MIT | ✅ 版权声明与许可全文归档齐 |
| §6.1 | `props/` 15 件 | CC0 | ✅ 逐件来源齐 |
| §6.2 | `my-scifi/` 7 件 | CC-BY 3.0 ×2 + CC0 ×5 | ⚠️ 见下方「硬伤 1/2」 |
| §6.3 | 自研 37 件 SM_* | 自研 | ✅ |
| §6.4 | 发布包同步 | — | ⚠️ **仅 GLB 口径**，见下方「硬伤 3」 |
| §7 | Kenney 音频 10 `.ogg` | CC0 | ✅ |
| §8 | Poly Pizza 11 件 | CC-BY 3.0 | ✅ 作者/页面/对应缺口齐（与 `manifest.json` 一致） |
| 子台账 | `ph-industrial/` 13 套 | CC0 1.0 | ✅ 逐项目录/类别/用途/格式/获取方式齐 |

**缺条目 / 许可类型不明的清单（逐条）**：

| # | 问题 | 证据 | 级别 |
|---|---|---|---|
| A1 | `my-scifi/CREDITS.md` 有 **`__pptest.glb` 幽灵条目**（L53–58），实际目录无该文件 | 实测 `my-scifi/` 仅 7 个 GLB：command-pod / command-pod-b / pipes-a/b/c / rover / rover-hi；台账 8 条 | P0（清理台账） |
| A2 | `command-pod.glb` / `command-pod-b.glb` 标注 **CC-BY 3.0 但「作者/标题: unknown」** | 子台账 L10–22；根 `CREDITS.md §6.2` L179–180 亦写「正式对外发布时须在『关于』页补鸣谢；当前仅内部使用」 | **P0（合规硬伤）**：CC-BY 3.0 要求署名作者，对外发布前必须从 Poly Pizza 页面补齐作者并加「关于」页鸣谢 |
| A3 | 根 `CREDITS.md` **无** `public/models-baseline-1028/`（61 件）条目 | Grep 根台账无 `models-baseline-1028` 命中 | P1：旧基线副本授权跟随原件，但台账未登记，建议补「派生/备份副本」说明 |
| A4 | 根 `CREDITS.md` **无** `ph-industrial/` 交叉引用 | Grep 无命中；仅有独立子台账 | P1：建议在 §6 增一行指向 `ph-industrial/CREDITS.md` |
| A5 | `reference-models/candidates-2026-11-07/` 56 件被 `.gitignore:42` 忽略 | 清单 §9.4 第 3 条、§9.2 | P1：**不进 git、未同步发布包**；45 件 CC0 免署名、11 件 CC-BY 已在 §8 署名，授权本身无缺口，缺的是入库/发布决策 |
| A6 | `docs/资产清单-MODELS.md` §三记 `nasa-hires/` 有 **2 件「已下载未注册」**（`dish-post` / `dish-turntable`） | 文档 L26 | P2：公共领域，非授权问题，属资产清单与注册状态不一致 |
| A7 | `my-scifi/` 其余 5 件 CC0 台账「作者/标题: unknown」 | 子台账 L3–43 | P2：CC0 免署名，仅溯源瑕疵，不阻塞发布 |

**结论**：**已接入的 GLB 中不存在许可类型不明的件**（CC0 / CC-BY / 公共领域 / 自研四类全覆盖）；唯一「不明」是 A2 两件 CC-BY 的**作者字段**，这是对外发布的硬性阻塞项。全部 NC / ND / Standard / 电影同人仿制件均按「不使用的资产类型」声明排除 ✅。

### 1.3 发布前必须清理的冗余与 `.bak` 残留清单

> 本轮**只读**，以下为清单，未执行任何删除。

| # | 路径 | 数量 / 体积 | 风险 | 建议 |
|---|---|---|---|---|
| C1 | `.tmp/slim-dist-models/*`、`dist-verify-*`、`dist-before-*` 等 | **57 个快照目录 / 7404 GLB** | 磁盘占用最大项；被 gitignore 忽略，**不进发布包** | 用户确认后整目录清理；保留最近 1–2 个用于回滚 |
| C2 | `public/models-baseline-1028/` | **61 GLB** | ⚠️ **在 `public/` 下，vite build 会拷进 `dist/`（实测 dist 61/61）**，白增生产包体积 | **P0**：发布构建前移出 `public/` 或加 vite 排除规则 |
| C3 | `dist/` | 270 GLB + 96 ph-industrial 文件 | 构建产物，含 C2 冗余 | 发布前**从干净状态重新 build**，勿直接发布当前 dist |
| C4 | `发布/移山计划·地月方舟/移山计划·地月方舟.exe.broken-1105` | **1 个 / 22.7 MB** | 损坏 exe 备份残留在**发布目录内**，会随发布包分发 | **P0**：删除 |
| C5 | `电影还原工坊/blender/*.blend1` | **36 个** | Blender 自动备份；不进发布包但占工坊体积 | 清理（工坊 1287 MB） |
| C6 | `电影还原工坊/blender/build_engine_v2.py.bak` | 1 个 | 脚本备份 | 清理 |
| C7 | `.tmp/ElevatorPort.tsx.bak`、`.tmp/earth-day-cyan-4096.jpg.bak`、`.tmp/sound.ts.bak` | 3 个 | 临时源码/贴图备份 | 随 C1 一并清理 |
| C8 | `reference-models/incoming/shipping_containers/pack/Shipping Containers Pack/Models/Shipping_Container.blend1` | 1 个 | 原始包内 Blender 备份 | 清理 |
| C9 | `.sketchfab-profile/**/LOG.old` / `*.tmp` | **26 个** | 浏览器 profile 缓存，**非项目资产** | 可清理；注意与 C1 区分归类 |
| C10 | `earthgame-旧版备份-20261024/` | 20 GLB + 整仓 | 旧版整仓备份 | 用户确认后归档或删除 |
| C11 | `电影还原工坊/产出/backup-pre-we2-31f`、`backup-public-pre-we2-31f`、`产出-baseline-1028`、各 `previews-cal-*` / `previews-ab` / `hash-test` | 多目录（含于 101 GLB / 667 图） | 多轮做旧/校准的历史产物 | 保留 `产出/` 主成品，其余按需归档 |
| C12 | `my-scifi/CREDITS.md` 的 `__pptest.glb` 条目 | 1 条 | 台账与实物不符 | 删除该段 |
| C13 | `src-tauri/target/.../release/` | 325 GLB | 构建产物内嵌资源；与 public 209 不一致，疑 stale | **不自行处理**，转 engineering-lead 确认 Tauri 打包是否重新拷贝 |

**残留总数**：项目内（排除浏览器 profile）`.blend1` 37 + `.bak` 4 + `.blend1`(reference-models) 1 = **42 个**；含 `.sketchfab-profile` 26 个共 **67 个**（实测）。

---

## 2. 三角面预算复核

> **重要**：本轮**未运行任何面数工具**，以下「基线」数字全部引自既有文档并标注出处，**不是本轮实测**；T2-10 的 <150k 门槛亦为文档明载，非本轮测得。

### 2.1 发布前预算基线（建议值，供用户拍板）

| 层级 | 基线 | 来源 / 性质 |
|---|---|---|
| **单件新增外部模型** | **< 150k tris**，且帧率不降 | 《流浪地球开发任务总览.md》L371 `T2-10 三件套高模替换` 验收栏（硬门槛，⬜ 未开工） |
| **场景满载（全量）** | ≈ **3.22M tris / 379 mesh / JS 堆 1.02 GB**（优化后） | `PROGRESS.md` L2881（3,224,624 三角形 / 1.18 GB）、L2944（→1.02 GB） |
| **场景满载（月球满配口径）** | **446 calls @ 524k tris** | `PROGRESS.md` L1290（月球满配 + 做旧 + 无标签 + 后期全开） |
| **显存** | 现状 650 MB → 目标 ~350 MB | 《总览》L425 `T6-07`（**押后，禁止提前**） |
| **Draw call / 请求数** | 72 → 37 | 《总览》L426 `T6-08`（**押后，禁止提前**） |

⚠️ **口径冲突提示**：`3.22M tris`（全量）与 `524k tris`（月球满配）是**两个不同场景口径**，不可直接比较。建议由主理人转 quality-lead 定一个「发布门统一测量场景」再对齐，否则预算基线无法判定 PASS/FAIL。

**单件参考区间（文档已载，非本轮实测）**：
- 工坊四大巨构：12,268 – 20,976 tris（`PROGRESS.md` L834/858/894/936/986/993）
- 武器包七件：1,904 – 5,618 tris（L1018–1020、L1172–1174）
- Poly Pizza low-poly：220 – 8,032 tris；`rover-hi.glb` 7,346 tris（L3796–3798、L3983–3988；`my-scifi/CREDITS.md` L48）
- CC0 工厂件：约 100–500 tris/件（L1713）

**⚠️ 最该抽测的超标风险点**：`CREDITS.md §3` L81 结构校验记 `ext-machinery/` 三件无贴图高模为 **Chernobyl 34 万 / Draft 37.6 万 / BULK 107 万「顶点」**。注意这是**顶点数不是三角面**，且这些是**已接入** `EngineBaseKitbash` / `LunaBaseExternal` 的件。顶点数高于 T2-10 的 150k tris 门槛一个量级，必须用工具实测换算成 tris 后再判断是否触及预算红线。

### 2.2 抽检查方法（需要什么工具 / 命令）

**现成工具（仓库内已有，无需安装）**：
- `scripts/inspect-glb.py` —— 纯 Python 标准库，直读 GLB 的 JSON chunk，输出 `total_tris` / `total_verts` / `meshes` / `nodes` / `materials` / `images` / `embedded_images` / `textures` / 包围盒 size/center / 非均匀缩放提示（本轮已 Read 源码 L40–110 确认）。支持**单文件或整目录**。
- `scripts/glb-tex.mjs` —— 只抽内嵌贴图与 manifest，**不含面数**，不可用于 tris 统计。
- `.tmp/glb-bounds.mjs` —— `PROGRESS.md §92` L4498 用过，直读 GLB accessor + 节点 TRS（不加载 three）；但位于易被清理的 `.tmp/`，建议先固化到 `scripts/` 再用。
- `npx @gltf-transform/cli inspect <file>` —— 备选，可同时看 `.gltf` 多文件；**本项目未确认已安装**，若用需先 `npm i -D @gltf-transform/cli`（本轮不装）。

**建议命令（只读，不修改任何资产）**：
```bash
# ① 批量抽全库主资产（注意 opt/ 与 opt-lod/ 是派生件，须分开统计避免重复计数）
python scripts/inspect-glb.py public/models/nasa-hires > /tmp/tris-nasa-hires.txt
python scripts/inspect-glb.py public/models/ext-machinery > /tmp/tris-ext.txt
python scripts/inspect-glb.py public/models/my-scifi    > /tmp/tris-my-scifi.txt
# ② 单点复核
python scripts/inspect-glb.py public/models/my-scifi/rover-hi.glb
# ③ 汇总后按 tris 降序取 Top 20，与 150k 阈值比对（示例，不写回仓库）
grep -h '"total_tris"' /tmp/tris-*.txt | sort -t: -k2 -nr | head -20
```

**抽样范围建议**：
- **P0 必抽**：`ext-machinery/`(17，含上述三件超高顶点) + `nasa-hires/`(21) + `my-scifi/`(7) + 四大巨构(4) + `props/`(15)。
- **P1 抽**：`cc0-factory/`(13) + `ext-environment/`(3) + `nasa/`(21) + `rocket/`(1)。
- **⚠️ 工具盲区**：`ph-industrial/` 是 **13 套 `.gltf` 多文件**，`inspect-glb.py` 只吃 `.glb`，需改用 `@gltf-transform/cli` 或先转 GLB 才能取面数；发布前若决定同步这 96 个文件，此项必补。

**发布门建议规则（新增，待拍板）**：任何新增外部模型入库前，先跑 `inspect-glb.py` 并把 `total_tris` 登记进 `CREDITS.md` 或 `docs/资产清单-MODELS.md`；超过 150k tris 的件必须单列豁免说明 + 帧率实测，否则不进发布包。

**遵守押后禁令**：T6-07（贴图分层降采样）/ T6-08（36 远景代理打包单 GLB）依 `PLAYER_VIEW_SPEC.md §9.5` L294–301「均不执行，待本规格 v1 验收通过后再评估」，本草案不提议、不排期。§62/§63 已交付的 LOD 合批 / WebP 压缩 / 地形 128 分段保持原样，不回滚、不追加改动。

---

## 3. 美术一致性检查清单

### 3.1 做旧口径（已锁定，检查基线）

| 轮次 | 出处 | 口径要点 | 验收 |
|---|---|---|---|
| §30 Grime Pass v2 | `PROGRESS.md` L1229–1251 | **5 层 alpha 叠加不动基色结构**：①温和去饱和+压暗 ≤12% ②锈斑两级（重锈 150α / 浮锈 80α 软斑）③垂直污垢流痕（渐隐）④细划痕（亮/暗双向）⑤油渍低频软斑。逐模型强度表：crawler 1.2 / sev 1.0 / base-station 1.15+去饱和 0.5 / vab+gantry+mobile-launcher 1.3 / **rassor 0.7+保饱和 0.92（保黄黑涂装）** | 8/11 严格 PASS，3 CHECK |
| §31 Grime v3 | L1426–1448 | 基础五层 + **dewhite / chip / scorch / frost / redwhite** 五个模式层；dewhite = `lum>186` 低饱和白区 → 脏灰米黄积灰 | **15/16 PASS，白区占比全部归零**（原 crawler/base-station/gantry/shuttle 96.7% 白 → 0%）；dish70m CHECK |
| §32 全视图后期 | L1473–1480 | 游戏视图 Bloom 1.35 / GodRays / 冷调压饱和 / 扫描线 / 噪点 / ACES，**FPS<45 自动降级**；展示间 N8AO + Bloom 0.55 + 轻色差 + 暗角 | 数值质检通过 |
| §32.1 提亮校准 | L1482–1486 | 全局 `toneMappingExposure` **1.0→1.18**；展示间灯光 +25%；Bloom 1.35→1.5；展示间 Vignette 0.44→0.24 / N8AO 2.4→1.6 / Bloom 0.55→0.7 | 5 机位重拍，高保真中间调 6%→73% |
| §39.1 金属贴图根治 | L1494–1499 | 三处金属贴图曾**纯黑**（S.lum=0），`gen_metal_tex.py` 重生成 1024² 暗钢贴图（目标 S.lum 70–90，实测 78.7 / 锈 3.2%），并修 `_weatherize` 二重压暗 | — |

**检查项（发布前逐条打勾）**：
- [ ] **新增 56 件候选**（`reference-models/candidates-2026-11-07/`）与 **13 套 ph-industrial** 均为**未做旧**原件 —— 清单 §9.4 第 4 条 / §6 步骤 2 自述。入库/接入前必须 `enhanceModelMaterials()` + 统一做旧贴图（灰白装甲 / 锈蚀 / 污垢 / 橙黑警示条），否则与库内 UE5 写实高模**风格打架**。
- [ ] 低模纯色件不得直接贴写实 4K 图（清单 §8.6 注：「会造成塑料感 / 风格打架」），优先 `WeatheredTextures.ts` / `SurfaceTextures.ts` 程序化贴图。
- [ ] 警示条纹口径：纯涂装（`emissive_strength=0`，L1181）、黄黑/橙黑 -45° 斜纹（L793）、台缘 `getHazardBandTexture` Canvas 程序化 + 磨损斑（L1186）—— 新增件须沿用，禁止做成发光装饰。
- [ ] `rassor` 黄黑保涂装 / `saturnv` frost / `canadarm` redwhite 等**例外口径**不得被批量做旧覆盖。
- [ ] §92 巨物化改造（L4485+，并行会话未提交）改了 18 个设施 `size` 1.5–2 倍且新增 `ModelWrapper.fit: 'max'|'height'` —— 放大后**做旧贴图密度/锈蚀尺度**需回归目检，避免贴图被拉伸成「大块糊斑」。
- [ ] 月壤双层 PBR 贴图（`lunar_macro_*` / `lunar_micro_*` 6 张，未提交）与工业地面 4 张贴图（M）须与 §30/§31 去饱和压暗口径对齐后入库。

### 3.2 白区残留（区分四种成因，勿混为一谈）

| 成因 | 判据 | 处置 | 现状 |
|---|---|---|---|
| ① **贴图白区** | `lum>186` 且低饱和 | grime v3 `dewhite` | §31 记 16 件已归零；**但需回归复验**，因后续 §39.1 重生成过金属贴图、§92 与月壤新贴图均是新变更 |
| ② **照明 / 曝光白区** | `toneMappingExposure`、点光源强度、 emissive 白 | 曝光校准 | §84 站内「白茫茫太刺眼」即此类；**§84 只改 exposure，站内灯组未动**（ambient 0.4 + hemi 0.2 + 5×pointLight 4.0–5.0），中庭 emissive 白属预期 → 潜在白区源仍在 |
| ③ **后期 Bloom 白溢** | Bloom 阈值 1.06 / 强度 1.5 | 阈值与高光钳制 | §32/§32.1 已调；ShaderMaterial 有 `min(col, vec3(0.85))` 手动限幅（L2651/2710） |
| ④ **无贴图高模的 `baseColorFactor` 纯色白** | 材质 JSON 里 baseColorFactor 接近 [1,1,1] | `GlbArkConfig.bareMetal`（金属度钳 0.4，防纯黑/纯白） | `CREDITS.md §3` L81 记 Chernobyl / Draft / BULK **无贴图，为作者原始纯色 PBR 设计** —— 这三件最易在强光下泛白，须单独目检 |

**回归证据**：`screenshots/c5-exposure/` 已有 before-1.5 / after-1.0 / after-0.85 三张（§84）。建议补「新增资产接入后 + 三视图往返切换」的截图组，与 `screenshots/grime/` 做旧前后基线并列归档。

### 3.3 曝光坐标系自洽性（结论：**自洽，但有工程风险**）

**三个数值及其来源（实测文档）**：

| 视图 | 值 | 代码位置 | 来源 |
|---|---|---|---|
| 全局场景 | **1.18** | renderer `toneMappingExposure` | §32.1 提亮校准（L1484） |
| 展示间 | **0.78** | `StudioEnvironment.tsx` | L1558「手动恢复」0.95→0.78 |
| 站内 | **0.85** | `StationInterior.tsx` `StationExposure` | §84（L4084–4085）1.5→0.85 |

**自洽性判定**：
- ✅ `PROGRESS.md §84` L4085 原文即写「**校准坐标系：全局场景 1.18（§32.1）/ 展示间 0.78 / 站内 0.85（本次）**」—— 三者是**同一套校准坐标系下、三个互斥视图各自的目标值**，不是叠加值，不存在「0.85 与 1.18 冲突」的问题。
- ✅ 排序语义合理：`0.78`（展示间，影棚强光 +25% 后需最暗）< `0.85`（站内，5 个 4.0–5.0 点光源 + emissive 白）< `1.18`（全局，影棚外需提亮以救回中间调）。单调且各有成因，符合「用户反馈过于暗 → 提亮」与「用户反馈站内白茫茫 → 压暗」两次相反反馈的分别收敛。
- ✅ §84 验收有截图对比（before-1.5 糊白丢细节 → after-0.85 金属门框暗部层次可辨）、`tsc -b` 0 错、`e2e-m3` M3 OK。

**⚠️ 风险点（非数值问题，是工程单一真相源问题）**：
1. 三个值是**代码里三处独立赋值**，没有统一常量 / preset 表，也没有「视图切换时强制写入目标 exposure」的守卫。若组件卸载/挂载顺序异常（尤其 `App.tsx` 用纯 CSS 显隐保留组件树，`PLAYER_VIEW_SPEC.md` L172），可能残留上一次视图的 exposure，导致「站内进展示间变暗」或反之。
2. §84 **只改 exposure、未动站内灯组**，所以「白区」成因 ② 未被根除，只是被曝光压住。
3. §92 巨物化与月壤新贴图是**并行会话未提交改动**（`git status` 实证），会改变月面反射率与明暗分布，三视图曝光值需在新贴图合入后**重新目检一次**。

**建议（本轮不实施）**：把三值抽成 `src/three/exposurePresets.ts` 常量，在视图切换处统一写入；并请主理人转 quality-lead 在 e2e 补一条「全局↔展示间↔站内 三视图往返后 `gl.toneMappingExposure` 归位」断言。

---

## 4. 可访问性分级与特性矩阵

### 4.1 分级定义

- **Basic**：不引入可访问性专属 UI，仅保证不依赖单一感官通道、关键交互键盘可达、系统 reduced-motion 生效。
- **Standard**（**推荐**）：在 Basic 上，提供**用户可调**的文本缩放、色觉冗余编码、静音/音量分级、键位重映射、字幕可读性；满足 WCAG 2.2 AA 主要项。
- **Comprehensive**：逐项动效强度、逐通道音量、说话人/音效字幕、单手与替代输入、手柄全映射、完整读屏与焦点管理、光敏性癫痫安全（无 >3Hz 闪烁）。

### 4.2 特性矩阵（含本项目现状，均为本轮 Grep/Read 实证）

| 维度 | Basic | Standard | Comprehensive | **项目现状** |
|---|---|---|---|---|
| **色觉**（色盲模式 / 色彩冗余） | 无颜色单通道依赖 | 关键状态加图标/文字/形状冗余 | 可选色觉滤镜 + 全量冗余 + 对比度校验 | ❌ **缺失**。HUD 大量以颜色区分状态（青 `#7fd8ef` / 橙黑警示 / 红危险 / 绿资源），无图标或文字冗余；无色盲模式、无 `prefers-contrast`、无高对比模式 |
| **文字可读性** | 固定字号 ≥12px | 用户可调缩放 100/125/150% + 高对比背景 | 全局字号/行距/字重可调 + 面板不裁切 + 读屏全标注 | ⚠️ **部分**。`PauseOverlay.tsx` 大量 `text-[10px]` / `text-[11px]`（L45–49），低于 12px 基线；`index.css` L598–605 有 **响应式**窄屏缩放与字号微调，但**非用户可调**；无文本缩放设置、无高对比模式 |
| **动效敏感度** | 尊重系统 reduced-motion | 项目内开关 + 覆盖相机晃动/白闪/扫描线/呼吸动画 | 逐项强度滑杆 + 无 >3Hz 闪烁 | ✅ **基本具备（Standard 级）**。`index.css` L238、L571 两处 `@media (prefers-reduced-motion: reduce)`；`ui/fx/AnimatedNumber.tsx` L52、`ui/fx/tween.ts` L29 用 `matchMedia`；`DangerVignette` / `ModeFadeOverlay` 纯 opacity + `aria-hidden`。⚠️ 缺：项目内独立开关；`MoonFlightOverlay`「落月白闪」、3D 相机晃动、§32 警示灯慢闪/快闪**未纳入** reduced-motion |
| **音量 / 静音** | 全局静音 | 主音量分级 + 分通道（UI/环境/预警/语音） | 逐 SoundId 音量 + 响度归一化 + 音频描述 | ⚠️ **部分（Basic+）**。`PauseOverlay.tsx` L51–59 仅**二值**静音开关（`isAudioMuted` / `toggleAudioMuted`）；`audio/sound.ts` 有 `gainMul` 0.7–0.85 统一压增益（`PROGRESS.md` L4442）、2D 满音量 UI 音（L235）；无音量滑块、无分通道、无持久化 |
| **键位可改** | 至少方向键替代 | 全动作重映射 + 持久化 + 冲突检测 + 恢复默认 | 多套预设 + 单手/替代输入 + 手柄全映射 | ❌ **缺失**。`FirstPersonController.tsx` L321–424 硬编码 `e.code`：`KeyW/A/S/D`、`ArrowUp/Down/Left/Right`、`Space`、`KeyC`、`KeyE`、`KeyF`；WASD 有方向键替代（**部分达 Basic**），C/E/F/Space 无替代；无重映射 UI、无持久化、无冲突检测 |
| **字幕 / 文本替代** | 关键语音有字幕 | 全部叙事文本可调字号/背景不透明度/位置 | 说话人标识 + 音效字幕 + 多语言 | ⚠️ **部分**。`CinematicOverlay` / `ElevatorRideHUD` / `SceneTransitionOverlay` / `MoonFlightOverlay` 的「阶段字幕」是**叙事字幕**，非无障碍字幕；无字号/背景/位置设置、无音效字幕。✅ 亮点：`InteractPrompt.tsx` L26 `aria-live="polite"` |
| **语义化 / 焦点 / 读屏** | 关键交互键盘可达 | role/aria 全量 + 焦点可见 + Tab 顺序 | 完整 WCAG 2.2 AA | ⚠️ **部分**。有 `role="dialog"/"button"/"alert"`、`aria-label` / `aria-expanded` / `aria-hidden` / `aria-live`（`CinematicOverlay` L480–481、`ObjectivePanel` L167、`ModelResourceGuard` L41 等），`PauseOverlay` 有 `tabIndex` + Enter/Space；但 **Canvas 内 3D 交互无 DOM 对应物，读屏不可达**；未见统一焦点可见样式 |

### 4.3 推荐档位：**Standard**

**理由**：项目已自发具备 reduced-motion（含 JS 层 matchMedia）、二值静音、零散 aria 语义与 `aria-live`，**选 Basic 是能力倒退**；而色觉、文字缩放、键位重映射、音量分级四类系统性缺失，且 Canvas 3D 交互无 DOM 替代，**当前够不上 Comprehensive**。Standard 是「发布前最低可接受且补得起」的档位。建议分两阶段：发布前落实 Standard 的 P0 六项，Comprehensive 列入后续版本。

**发布前 P0 补齐项（最小成本，本轮不实施、不写代码）**：
1. **色觉**：给资源告警 / 危险 / 建造状态三类状态色补形状或文字冗余（如 ▲ / 「警告」字样），不再单靠颜色。
2. **文字**：HUD 10–11px 抬到 ≥12px，或提供文本缩放 100/125/150%（zustand 持久化）。
3. **键位**：把 `e.code` 抽成可配置 `keyBindings` 表 + 持久化 + 冲突检测，至少覆盖 `W/A/S/D/Space/C/E/F`。
4. **音量**：`PauseOverlay` 加主音量分级（0/25/50/75/100）与分通道（UI / 环境 / 预警）。
5. **动效**：把 reduced-motion 覆盖扩到白闪、相机晃动、警示灯闪烁，并加项目内独立开关。
6. **字幕**：加不透明背景与字号选项；3D 交互提示（现走 `aria-live`）保留并补焦点管理。

> **契约要求**：UX 规格（`PLAYER_VIEW_SPEC.md` / 后续 UX 文档）须显式引用本分级「Standard」及其特性矩阵，避免 UX 与可访问性各写一套。此项请主理人转文策渊 / quality-lead 落实。

---

## 5. 发布前资产缺口清单（P0 / P1 排序）

> 【外部下载】= 依赖外部资源获取；【不依赖】= 仓库内文件/台账/代码即可闭环。

### P0（发布阻塞）

| # | 缺口 | 依赖 | 说明 |
|---|---|---|---|
| P0-1 | **`ph-industrial/` 96 文件未同步发布包** | 【不依赖】 | 实测 `发布/.../models/ph-industrial/` = **0 文件**，`public/models/ph-industrial/` = 96；全文件 diff 96 行。`grep -rl "ph-industrial" src/` **无命中**（当前未接入），但子台账 L31 已给出 `useGLTF('/models/ph-industrial/{name}/{name}_1k.gltf')` 写法 → 一旦接入桌面版必然 404。**须用户拍板**：(A) 整目录同步发布包，或 (B) 确认未接入、移出 `public/models/` 生产目录（本轮不执行） |
| P0-2 | **`my-scifi` 两件 CC-BY 3.0 作者 unknown** | 【不依赖】 | `command-pod.glb` / `command-pod-b.glb` 补作者 + 「关于」页鸣谢；§6.2 明写「当前仅内部使用」，对外发布前必须闭环 |
| P0-3 | **清理生产包冗余 C2/C3/C4** | 【不依赖】 | `public/models-baseline-1028/` 61 GLB（会进 dist）、从干净状态重建 `dist/`、删 `发布/…/移山计划·地月方舟.exe.broken-1105`（22.7 MB） |
| P0-4 | **台账清理与交叉引用** | 【不依赖】 | 删 `my-scifi/CREDITS.md` 的 `__pptest` 幽灵条目；根 `CREDITS.md` 补 `models-baseline-1028/` 与 `ph-industrial/` 交叉引用 |
| P0-5 | **三角面实测与 T2-10 门槛核验** | 【不依赖】 | 用现成 `scripts/inspect-glb.py` 抽测 `ext-machinery/`(17) 等，重点换算 Chernobyl/Draft/BULK 的超高顶点数为 tris，判定是否触及 <150k 门槛；**本轮未实测** |
| P0-6 | **可访问性 Standard 档 P0 六项** | 【不依赖】 | 见 §4.3；并让 UX 规格引用本分级 |
| P0-7 | **并行会话未提交改动合入确认** | 【不依赖】 | `git status` 实证 26 项 M/??：§92 巨物化、月壤双层 PBR 6 图、工业地面 4 图、`ph-industrial/`、根/子 CREDITS、10 个 `src/game`/`store` 文件等。发布前须先合并/确认，避免半成品入库 |

### P1（发布前应完成，非硬阻塞）

| # | 缺口 | 依赖 | 说明 |
|---|---|---|---|
| P1-1 | `reference-models/candidates-2026-11-07/` 56 件（45 CC0 + 11 CC-BY）被 `.gitignore:42` 忽略、未接入、未同步发布包 | 【不依赖】 | 清单 §9.4 第 3 条自述。用户拍板：解除忽略 / 整目录同步发布包（`CREDITS.md §6.4` 口径）/ 仅留作参考 |
| P1-2 | **T2-10 三件套高模替换 ⬜** | **【外部下载】** | 《总览》L371 / L534 / L653 明记「依赖外部 CC0 下载」；硬门槛 tris <150k、帧率不降。受 10-31「停止自制、新模型一律外部下载」方针约束 |
| P1-3 | **D 层三项电影级专用高模**（UEG 02 轿厢 / 室内大跨顶棚机库 / 成组喷口阵） | **【外部下载 + 用户裁决】** | 清单 §9.1 D 层「❌ 仍缺」、§9.4 第 1 条：免费渠道无对应物，需用户裁决是否允许程序化（与 10-31 方针冲突）；**Sketchfab 通道 🚫 无 API token 阻塞（依赖用户提供 token）** |
| P1-4 | **E 层贴图 / HDRI**（Poly Haven / ambientCG CC0 PBR 四图） | **【外部下载】** | 清单 §8.6 仅登记链接、未下载大文件；§9.1 E 层「⚠️ 仅登记来源」 |
| P1-5 | `ph-industrial/` 13 套 `.gltf` 的面数统计与运行时路径验证 | 【不依赖】 | `inspect-glb.py` 不吃 `.gltf`，需 `@gltf-transform/cli` 或先转 GLB；.gltf 多文件在 Tauri `custom-protocol` 下的相对路径解析需 engineering-lead 验证 |
| P1-6 | 工坊 / `.tmp` / 旧版备份清理（C1、C5–C11） | 【不依赖】 | 57 快照 7404 GLB、36+ `.blend1`、4 `.bak`、26 浏览器缓存、20 GLB 旧版备份 |
| P1-7 | 白区 / 曝光三视图回归截图 | 【不依赖】 | 补「新增资产接入后 + 全局↔展示间↔站内往返」截图组，与 `screenshots/grime/`、`screenshots/c5-exposure/` 并列归档 |
| P1-8 | `docs/资产清单-MODELS.md` 与注册状态对齐 | 【不依赖】 | `nasa-hires/` 2 件「已下载未注册」（dish-post / dish-turntable）；另 §8.0 已有 209 主资产口径，建议补 `ph-industrial` 13 套与 56 件候选的登记 |

### 明令押后（禁止提前，不排期）

- **T6-07** 分层贴图降采样（显存 650→~350MB）、**T6-08** 36 远景代理打包单 GLB（请求数 72→37）：`PLAYER_VIEW_SPEC.md §9.5` L294–301 与《总览》L425–426 / L651 明确押后，等玩家视角 v1 验收后再评估。§62/§63 已交付的 LOD 成果不回滚、不追加改动。

---

## 6. 风险、待用户审批项、下一步建议

**与引擎 / 渲染管线相关的风险（请主理人转 engineering-lead，本轮不直连）**：
1. `public/models-baseline-1028/` 位于 `public/` 下 → **vite 静态拷贝进 `dist/` 已实测 61/61**，属构建管线配置问题，需在 build 前排除。
2. `ph-industrial/` 用 `.gltf` 多文件（69 张 1k jpg），与项目主流 GLB 单文件不同；Tauri `custom-protocol` 内嵌时相对路径解析（`.gltf` → `.bin` → `textures/`）需实测，否则桌面版贴图 404（同类问题 `CREDITS.md §6.1` 曾修过列车 GLB 外链 `Textures/colormap.png` 404）。
3. `src-tauri/target/.../release/` 325 GLB 与 `public/models/` 209 不一致，疑为 stale 内嵌资源，需确认 Tauri 打包是否重新拷贝。
4. §92 巨物化把 18 个设施 `size` 放大 1.5–2 倍并引入 `ModelWrapper.fit` —— 三角面/显存/draw call 基线会变，P0-5 的实测须在改动合入后重跑。

**与质量门重叠（请主理人转 quality-lead，本轮不直连）**：
- 三角面两个口径（`3.22M tris` 全量 vs `524k tris` 月球满配）需定统一发布门测量场景。
- 三视图曝光往返归位 e2e 断言。
- 白区 / 做旧回归截图组。

**待用户审批项（4 项，用户始终掌舵）**：
- **A｜候选件去向**：56 件候选 + 13 套 ph-industrial 是「同步发布包 / 仅留参考 / 移出生产目录」？（给三个选项让用户拍板）
- **B｜可访问性档位**：确认 **Standard** 及其 P0 六项是否纳入发布门？
- **C｜D 层高模**：是否允许程序化补件（与 10-31 方针冲突），或提供 Sketchfab API token / 指定授权渠道？
- **D｜E 层贴图**：是否下载 Poly Haven / ambientCG CC0 锈蚀金属、混凝土、工业漆面 PBR 四图与 HDRI（体积较大）？

**下一步建议（按依赖顺序）**：
1. 先合并/确认并行会话 26 项未提交改动（P0-7），再跑 P0-3 清理与 P0-1 拍板。
2. 用户拍板 A/B 后，同步发布包并补台账（P0-1/P0-2/P0-4）。
3. 用 `inspect-glb.py` 跑 P0-5 面数实测，结果回填本草案 §2.1 后再定发布门 PASS/FAIL。
4. 实施 Standard 档 P0 六项，并让 UX 规格引用分级。
5. 最后跑 C2/C3/C4 清理 + 干净 build + 三视图回归截图，出发布候选。

**资产清单状态**：`design/assets/entity-inventory.md`、`design/assets/asset-manifest.md`、`design/art/art-bible.md`、`design/accessibility-requirements.md` 在本项目目录下**均不存在**（项目用根 `CREDITS.md`、`docs/资产清单-MODELS.md`、`资产映射对照表-2026-11-06.md` 替代）。本草案**不新建**这些文件；若主理人要求按标准体系落盘，需另行授权并在确认 Output Path 后执行。

---

**本轮合规声明**：全程只读（Read / Grep / Glob / Bash `find`·`diff`·`git status --short`），**零 Write、零 Edit、零目录创建、零 git add/commit、零资产与源码改动**；未与其他成员直连通信；未臆造任何未测数据（面数、帧率、显存、.tmp 体积均明确标注为「文档引用」或「未测得」）；未提议提前执行 T6-07 / T6-08；遵守 AGENTS.md 红线（大量同类对象用 InstancedMesh/Points、后期特效阶段十才装，本草案不涉及实现）。
