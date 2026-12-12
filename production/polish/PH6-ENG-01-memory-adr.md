> 归档：2026-11-07，用户 D1 批准落盘

# PH6-ENG-01 · 桌面版内存瓶颈剖析、三方案架构评审与 ADR 草案

> **状态**：草案（只读诊断轮产出，**未写入任何文件**）
> **目标路径**：`production/polish/PH6-ENG-01-memory-adr.md`（待用户审批后写入）
> **作者**：engineering-lead · 程基岩 | **轮次**：Phase 6 / PH6-ENG-01（P0）
> **本轮约束**：仅 Read / Grep / Glob / 只读 Bash；**零 Write、零 Edit、零目录创建、零 git 操作、零源码改动**。未与其他成员直连通信。
> **证据截止**：PROGRESS.md §91 / §92 / §93 / §94（2026-11-07）；所有数值均标注来源，未实测项显式标注。

---

## 0. 执行摘要（先给结论）

1. **T6-09 已经把「泄漏」这件事做完了**。§93.1 稳态 4 轮 `luna 122 tex / 289–290 geo` 恒定 Δ=0，B4 漂移 +0.7%，e2e-t6-09 D1/D2/D2b/D3/E1 全绿。**B2/B3 不达标不是泄漏，是单场景驻留总量过高**。继续在 dispose 上投入不会改变 B2/B3。
2. **最可能的内存大头是贴图，且分两端常驻**：GPU 端解码后 RGBA8（§63.5 记载 163 张 1024² ≈ 650MB 显存）+ renderer 进程侧 GLB 解析缓存/解码副本（§91.2 renderer 1168.9MB）。§63.3 的 WebP q94 **只减下载体积，不减 GPU 上传**，这正是 §93.4 遗留的根因。
3. **三方案无一可在 Phase 6 直接编码**。按总览 §1 星级定义，A / B / C 全属 ★★★★ 及以上「架构级改动，需先出方案再动手」；且 §93.4 已明写「另立任务并先出方案」。**B（KTX2）是技术最优的根因解，但必须先做 spike**；**A 被普遍高估**——它修的是多场景累计驻留，对 B2「月面稳定态」峰值帮助有限；**C 性价比最高但被 SPEC §9.5 冻结，须用户裁决解禁，本轮不建议无视或绕过**。
4. **B2<800 / B3<900 的数字本轮不建议调整**，但判据口径必须改：现有「进程树私有工作集绝对值」把 WebView2 宿主基线（B1 主菜单已 1004.5MB）、系统内存压力（当时空闲 4MB）和场景资产混在一起，且单次实测无置信区间。擅自放宽阈值等于把失败改成通过，禁止。
5. **阻塞一切的其实是第 0 步**：现有 `__r3info()` 只给 `textures / geometries` **计数**，不给字节；Win32 私有工作集也不能分层归因。任何方案的效果目前都**无法验收**。建议先做「基线重测 + 补 GPU/堆字节探针」，成本最低、信息增益最高。

---

## 1. 内存瓶颈剖析：分层定位与可复现量化诊断

### 1.1 已核实证据（只读采集）

| 维度 | 数据 | 来源 |
|---|---|---|
| B1 主菜单驻留 | 1004.5 MB（阈值 200–400）✗ | PROGRESS §91.2 / 检查单 §B |
| B2 月面稳定 | 2621.1 MB（<800）✗ | 同上 |
| B3 地球稳定 | 2193.7 MB（<900）✗ | 同上 |
| B4 切换×5 漂移 | 2561.6 → 2578.9 MB（**+0.7%**）✓ | 同上 |
| B2 进程分解 | renderer **1168.9** + gpu-process **709.1** + app 28.5 + 其余 <7 MB | 检查单 §B:64 |
| 稳态 GPU 计数 | luna 122 tex / 289–290 geo，4 轮 Δ=0；切 EARTH 每轮回落 46 张 | PROGRESS §93.1/§93.3 |
| console.error | 0 | §91.2 / §93.3 |
| 量测环境 | 机器总内存 15.3GB，**当时空闲仅 4MB**（高压力，数字偏保守/偏大均可能） | §91.2 |
| 磁盘资产（本轮 `du` 实测） | `public/models` **874 MB**（§93 记 804MB，此后有增量）；`发布/` **964 MB / 209 个 GLB**；`public/textures` **22 MB** | 本轮 Bash 只读 |
| 新增月壤贴图 | `public/textures/ground/` 内 `lunar_macro_*` / `lunar_micro_*` 共 6 张 2048² JPEG ≈ 3.15 MB 磁盘 | 本轮 `ls -l` + `gen-lunar-regolith.mjs` |
| 现有贴图编码 | 合并版 GLB 内嵌 **WebP q94**，尺寸保持 1024² 不降采样 | §63.2–63.3 / `build-base-lod.mjs:378-388` |
| 显存既有估算 | 163 张 1024² 解码成 RGBA 后「仍约 **650MB** 显存」 | §63.5 |

### 1.2 一条必须纠正的前提

主理人上下文提到「`lunar_macro_*` / `lunar_micro_*` 双层 PBR 贴图（并行会话刚加，未提交），可能是内存上涨来源之一」。**按当前代码证据，这 6 张图不是 §91 实测超标的来源**：

- 全仓库 Grep `lunar_macro|lunar_micro` **只命中 `scripts/gen-lunar-regolith.mjs`**（生成器），`src/` 下**零引用**；
- 生成脚本注释写明「两层在 shader 里合成（LunaTerrain 的 `onBeforeCompile`）」，即**运行时接线尚未落地**；
- 因此 2026-11-07 的 B1–B4 实测值不可能包含它们。

但它们是**即将到来的确定性增量**：6 张 2048² 解码为 RGBA8 ≈ **96 MiB / 100.7 MB（十进制）**，含 mipmap 约 **134 MB**（×4/3）——**纯理论推算，未实测**。叠加 §92 巨物化的阴影 `mapSize 2048→3072`、`far 180→420`、正交盒 `±60→±130`（§92.3），单张 3072² 深度/颜色附件约 28–38 MB（**推算**），以及 22 件资产全量常驻，都应在下一轮基线重测中单独归因。

> **诚实标注**：§92 与 §91 均记为 2026-11-07，本轮无法从文档确定二者的严格时序；上述判断基于「当前工作树中贴图未被引用」这一代码事实，需与并行会话确认其未提交改动的实际状态。

### 1.3 四层归因（按可能性排序，均为待实测假设）

| 层 | 最可能来源 | 证据 / 机理 | 量级判断 |
|---|---|---|---|
| **① GPU 私有字节（首要）** | 163 张 1024² 贴图解码后 RGBA8 常驻 + mipmap；阴影 3072²；`PostFX`（Bloom/GodRays）多 pass render target；`dpr={[1,2]}` + `antialias:true` 的 MSAA；`?capture` 下 `preserveDrawingBuffer` 每帧多一次拷贝 | §63.5 明确「WebP 只减小下载体积，不减小 GPU 上传」；§62.3 踩坑 5「代理版带贴图会让显存翻倍 → `GL_OUT_OF_MEMORY`」；§92.3 阴影扩容 | gpu-process 709.1MB 是下限；§63.5 的 650MB 与 `163×1024²×4 ≈ 684MB` 接近，反推该估算按**无 mipmap** 口径，实际含 mipmap 会更高（**推算，需独立复算**） |
| **② 贴图 · CPU 侧副本（次要但大）** | `useGLTF` 基于全局缓存持有解析后 GLTF 对象树（含 Texture / image / ImageBitmap / ArrayBuffer），**不随 `<SceneCanvas>` 卸载释放**；`GLTFLoader` 解码 WebP 后的像素在 renderer 进程中保留 | §93.1 直接点名「`useGLTF` CPU 侧解析缓存（GLB ArrayBuffer / 贴图 image data）」；`src/lib/tauriModelRoute.ts:8-10` 证实 preload 写入缓存；`App.tsx:36-43` 用 `React.lazy` 推迟 preload 开火 | renderer 1168.9MB 的主体嫌疑 |
| **③ JS 堆** | React 树 / zustand / GLB ArrayBuffer / 解析中间对象 | §63.4 记稳定后 1.02GB（**dev 口径**）；§93 稳态 Δ=0、B4 +0.7% → 堆基本稳态，无泄漏 | 稳态但绝对量大；生产构建会摇树移除 DEV 探针（§63.5），不可直接套用 |
| **④ 几何 GPU buffer（最次）** | 合并版 2,769,351 tri / 远景代理 674,581 tri（§62.2）；meshopt 只压缩磁盘/传输，GPU 端仍是解压后 vertex/index buffer | §93 稳态 `geometries 289–290` 恒定 Δ=-1，说明几何**不是增长源**；磁盘 `geometryBytes = bytes - textureBytes`（`glb-audit.mjs:100`）远小于贴图 | 相对贴图量级小，优先级最低 |

**排序结论（假设，待实测证实）**：`贴图 GPU 常驻 RGBA + CPU 解码副本 ≫ JS 堆/ArrayBuffer > 阴影/后期 render target ≈ 几何 GPU buffer`。**真实排序必须用字节探针定论，不得靠推算。**

### 1.4 现有探针的能力边界（关键缺口）

`src/three/SceneCanvas.tsx:177-190` 的 `__r3info()` 只暴露 `gl.info.memory.geometries / textures` **计数**与 `render.calls / triangles`。`gl.info.autoReset=false`。它**不提供任何字节数**，因而：

- `e2e-t6-09.mjs` 能证明「无泄漏」（计数不增长、切场景有回落），**不能证明显存下降**；
- 无法回答「KTX2 到底省了多少 MB」「B2 的 2.6GB 里 GPU/CPU/堆各占多少」；
- WebGL 无标准 API 直接查询显存占用，需借助 CDP `Performance.getMetrics` / `Memory.getDOMCounters` / `performance.memory.usedJSHeapSize`（`--enable-precise-memory-info`）与进程级计数器三角验证。

### 1.5 可复现量化诊断步骤（**全部不改代码即可执行**）

| # | 命令 / 探针 | 读法 | 能区分什么 |
|---|---|---|---|
| D-1 | `du -sh public/models public/textures 发布`；`find 发布 -name '*.glb' \| wc -l` | 磁盘总量、GLB 数 | 资产规模基线（本轮已跑：874M / 22M / 964M / 209） |
| D-2 | `node scripts/glb-audit.mjs .tmp/glb-audit.json`，再用 `jq '[.files[]|{file,textureBytes,geometryBytes,texCount,maxTexSize}] | sort_by(-.textureBytes) | .[:15]' .tmp/glb-audit.json` | 按 `textureBytes` 排序找 Top-N 大头；`maxTexSize` 找 2048²/1024² 分布 | 贴图 vs 几何占比、哪些 GLB 是显存大户。**注意 `.tmp/glb-audit.json` 当前不存在，需首次生成** |
| D-3 | `node scripts/glb-tex.mjs stats <glb>` | 单 GLB 的贴图/材质/属性摘要 | 单文件定点下钻（如 `shuttle.glb`） |
| D-4 | `node scripts/e2e-t6-09.mjs 6` | `SERIES` 里每轮 `textures / geometries`；看 D2/D2b/D3 | 稳态、回落、是否单调递增 → **泄漏判据** |
| D-5 | 浏览器 dev（`npm run dev`，端口 5190）打开 `http://127.0.0.1:5190/?nolock&capture`，控制台 `window.__r3info()` | 计数 | 与 D-4 交叉验证；注意 `?capture` 会开 `preserveDrawingBuffer`，**量内存时应去掉 `capture` 参数** |
| D-6 | CDP（`--remote-debugging-port`）下 `Performance.getMetrics` 取 `JSHeapUsedSize`；`performance.memory.usedJSHeapSize`；`Memory.getDOMCounters`；强制 GC 前后各取一次 | GC 后不回落 = 泄漏 | JS 堆真实占用与 GC 可回收性 |
| D-7 | `node scripts/accept-desktop-memory.mjs --fast`（快测）/ 全量（120s 稳定窗口） | 读 `checkpoints.B1/B2/B3/B4.procs[].wsPrivateMB` 做进程分解；`verdict` | 进程级总量与逐进程归因。**必须重复 ≥3 次取中位数** |
| D-8 | `node scripts/diag-desktop-memprofile.mjs` | renderer / gpu-process / app 拆分 | 复核检查单 §B:64 的分解 |
| D-9 | 差值实验：B2−B1 = 月面场景增量；B3−B1 = 地球场景增量；B2−B3 = 场景规模差 | 去掉宿主基线 | 「合理规模增长」的量化口径 |
| D-10 | 对照实验：dev(5190) vs 生产 exe(`tauri.localhost`)；`?capture` 开/关；对比 §92 前后的资产台账 | 排除 DEV 探针、摇树、preserveDrawingBuffer 干扰 | 生产门与开发环境的可比性 |

> **D-0（前置，最高优先级）**：在低内存压力环境（关闭其他程序、空闲内存充足）重跑 D-7 三次。§91.2 自述「空闲仅 4MB，数字偏保守」，现有 B1–B4 是否为可复现基线尚未知；基线不稳则后续所有方案都无法验收。

**未解释项，必须由 D-7/D-8 复核**：检查单 §B:64 的进程分解之和 ≈ 1913MB，与 B2 2621.1MB 存在 **约 700MB 差额**，文档未说明归属（疑为其余 msedgewebview2 子进程或量测时点差）。本轮不下结论。

---

## 2. 三方案架构评审

> 评级依据《流浪地球开发任务总览》§1：`★★★★` = 架构级改动（渲染/资产/相机/性能），**需先出方案再动手**、多套回归、强模型；`★★★★★` = 跨系统重构，必须先评审。§93.4 与总览 T6-09 行均已写明「原 B2/B3 硬指标属资产常驻问题，待裁决改口径或另立 4 星任务」。

### 方案 A · GLB 缓存按场景清理（`useGLTF.clear` + 引用计数）— ★★★★

| 项 | 评估 |
|---|---|
| **影响面** | `src/three/` 下 **20+ 处 `useGLTF` 调用点**（`ModelWrapper` / `NasaModel` / `HiresModel` / `LunaBaseExternal` / `StationInterior` / `ElevatorGround` / `ElevatorTerrain` / `PortProps` / `models/*Ark` 等，Grep 已全列）；`src/App.tsx:137-144` 的 `SceneCanvas` 卸载边界；新增 `src/three/glbLifecycle.ts` 引用计数注册表。不动 GDD、不动资产、不动玩法。 |
| **机制要点** | `useGLTF` 是全局 URL→GLTF 缓存，组件/Canvas 卸载**不释放**。`useGLTF.clear(url)` 只删缓存引用，**不调用 `dispose()`** —— 必须显式遍历 `gltf.scene` 释放 geometry / material / texture，否则 GPU 资源仍在。引用计数须覆盖：同一 GLB 多组件复用（如 `astronaut.glb` 在 `LunaBaseExternal.tsx:510,520` 出现两次）、`useGLTF.preload()` 提前入缓存、Suspense 重挂载、`SceneCanvas key="earth"` 重建。 |
| **AGENTS.md 红线** | 合规：注册表是纯 TS 模块，不引入命令式 three 场景代码（红线 1）；显式 `dispose()` 属资源释放而非场景构建，与 §93 已交付的 `useDisposeOnUnmount.ts` 同类有先例。 |
| **重大风险（历史踩坑，必须写进方案）** | `src/lib/tauriModelRoute.ts:8-10` 记载：模块求值阶段 `useGLTF.preload()` 若拿到 HTML 会**污染 `useGLTF` 缓存 → 整棵 React 树黑屏**（2026-10-30 根因），修复靠 `main.tsx:4-6` 同步安装路由补丁 + `App.tsx:36-43` 用 `React.lazy` 推迟 preload。**`clear` 与 `preload` 操作同一缓存**：若清理时机落在 preload 与首次挂载之间，或 clear 后残留错误响应，会复现黑屏。桌面 Tauri 路径必须单独回归。 |
| **回滚难度** | **中低**。新增单模块 + 一处卸载接线，可加 `ENABLE_GLB_LIFECYCLE` 布尔开关一键关闭（项目已有 `ENABLE_TRANSFER` 同类开关先例，总览 §80）。但 clear 后回切场景要重新 fetch+解析，冷启动 30s（§63.4）会局部重放。 |
| **验证成本** | **高**。全量 e2e（§92.5 列 12+ 套：m1/m2/m3/g1/g2/g3/f1/f2/f3/n15/campaign/loop/audio/t2-12）、`e2e-t6-09`、`e2e-m2`/`n15`（碰撞与贴地）、Tauri 黑屏回归、`ux-base-shots.mjs` 9 机位视觉、`accept-desktop-memory` B1–B4 重测、切换耗时对比。 |
| **收益上限（关键纠偏）** | B4 已 +0.7%、§93 稳态 Δ=0 → **无跨切换泄漏**；而 **B2 是「月面稳定态」，此刻月面自己的 GLB 全部在用，没有「上一场景」资源可清**。因此 A 削减的是「B3 地球时月面 GLB 仍留在 CPU 缓存」这类**多场景累计驻留**，**对 B2 单场景峰值大概率不足**。把它当作 B2 达标的银弹是误判。 |
| **定位** | 值得做，但定位为「缓存治理 + 架构卫生 + 防未来回归」，宜作为**第二阶段 / 并行架构项**，不是发布门单点解。 |

### 方案 B · 贴图 KTX2/Basis 压缩 — ★★★★（视 loader 注入范围可升 ★★★★★）

| 项 | 评估 |
|---|---|
| **影响面** | 离线管线 `scripts/build-base-lod.mjs:378-388`（`textureCompress` 由 webp 换 KTX2）、`public/models/opt/` **全量重建**（209 GLB / 发布 964MB）、运行时需为 `GLTFLoader` 注册 `KTX2Loader` 并 `detectSupport(renderer)`、Tauri `asset://` 下 transcoder WASM 路径、统一注入到 20+ `useGLTF` 调用点。不改 GDD、不动玩法。 |
| **机理 / 唯一根因解** | KTX2/Basis Universal 是 **GPU 压缩纹理**（ETC1S / UASTC），GPU 端**保持压缩态、不解码成 RGBA8** → 是三方案中**唯一直接命中 §63.5「650MB 显存」根因**的方案，且有机会同时削减 renderer 进程的 CPU 解码副本（压缩纹理直接上传，通常不保留 RGBA 副本）。磁盘体积亦会再降。**具体削减比例必须实测，不得臆造。** |
| **与既有决策的张力（重要）** | §63.3 明确写「three 的 GLTFLoader **原生支持 `EXT_texture_webp`（无 CDN 依赖）**，Draco 才依赖 CDN，所以这条路线安全」。**KTX2 不在该保护伞内**：transcoder（`basis_transcoder.js/.wasm`）必须本地打包，不能依赖 CDN；且需按 GPU 能力转码到 ETC2 / ASTC / BC7 / S3TC，WebView2(Chromium) 下的实际支持矩阵与回退路径未知。 |
| **依赖现状** | 已有 `@gltf-transform/{cli,core,functions,extensions}@^4.5.1`、`sharp`、`meshoptimizer`、`draco3d`（`glb-audit.mjs:5` 已用 `KHRDracoMeshCompression` / `EXTTextureWebP`）。**知识缺口（不臆造）**：gltf-transform 4.5.1 的 KTX2 编码路径（`KHRTextureBasisu` + `toktx`/`basisu` CLI 或 `textureCompress` 扩展）、KTX-Software 工具链是否在本机具备、drei 10.7.9 `useGLTF` 注入自定义 loader 的扩展点签名 —— **三者均需在 spike 中查证并跑通最小样例**，本轮不下结论。 |
| **视觉风险** | ETC1S 有损，法线/粗糙度图对压缩伪影敏感（§63.2 已记「法线图二次编码误差 avg 3.3/255、max 77」的教训）；§92 巨物化后玩家 1.65m 眼高贴近 80m 土星五号、34m 厂房，近景贴图更敏感。UASTC 质量高但体积大，需做质量/体积权衡实验。 |
| **回滚难度** | **高**（产物是二进制资产而非代码）。缓解：保留 `opt/`(WebP) 与 `opt-ktx2/` 双目录 + 运行时开关，回滚只切路径；发布目录 964MB 需留全量备份。 |
| **验证成本** | **最高**。全量重建耗时、209 GLB 回归、桌面 + 浏览器双端、9 机位视觉 + 近距第一人称、冷启动耗时、显存实测、全量 B1–B4 重测。 |
| **定位** | **技术最优主线**，但**必须先出方案 + spike，再编码**。若 loader 注入需要统一改造全部场景加载路径，按总览 §1 应升 ★★★★★「必须先评审」。 |

### 方案 C · 解禁 T6-07 分层贴图降采样 — ★★★★（且**另需用户裁决**）

**SPEC §9.5 押后约束如何处置（重点，不得无视）**

- `PLAYER_VIEW_SPEC.md:294-301` 原文：「以下两项**均不执行**，待本规格 **v1 验收通过后再评估**：1. 贴图分层降采样（远景 512² / 地标保 1024²）2. 36 个远景代理打包成单个 GLB」，理由为「ROI 排序：玩家视角规格化 ≫ 性能优化」，并明确「§62/§63 已交付的 LOD 合批、WebP 压缩、地形 128 分段**保持原样，不回滚、不追加改动**」。
- 《总览》§5.6（:649）复述「T6-07/T6-08：**SPEC §9.5 明确押后**，等玩家视角 v1 验收后再评估」；§4 T6-07(:423) / T6-08(:424) 标 `⏸️ 押后`；PROGRESS §94(:4641)、§3583、§3154、§3227 多次重申「继续押后」。
- **结论：内存不达标不构成解禁条件**。解禁的唯一既定门槛是「PLAYER_VIEW_SPEC v1 验收通过」。本轮**不建议无视、不建议绕过、不建议擅自解禁、不建议提前编码**。
- **正确处置（提交用户裁决，二选一）**：
  1. **路径一（守约）**：先完成 PLAYER_VIEW_SPEC v1 验收 → §9.5 自然进入「再评估」→ 由 team-lead 重新做 ROI 排序并出方案；或
  2. **路径二（修规格）**：用户**显式批准修订 §9.5**，把「发布门内存不达标」增列为新的解禁前置，同步更新总览 §4/§5.6、PROGRESS 记一笔，并落一条 ADR 记录 ROI 重排理由；**裁决落文档之后**方可派活。
- 即便解禁，也只能**追加**分层降采样，不得回滚 §62/§63 成果（§9.5 明文）。同时 T6-08「36 远景代理打包单 GLB」仍单独押后，本轮**不建议连带解禁**（它与显存削减无直接关系，只减请求数 72→37）。

| 项 | 评估 |
|---|---|
| **影响面** | 仅 `scripts/build-base-lod.mjs` 生成档位 + `public/models/opt/` 重建 + 视觉回归；**运行时零改动**（GLB 尺寸变小，加载逻辑不变）→ 三方案中运行时风险最低。 |
| **收益** | §63.5 推算 1024²→512² 显存 650→163MB；总览 T6-07 目标写 650→~350MB（分层，远景/地标分档）。**均为推算值，未实测**；且分层比例需按 `glb-audit.mjs` 的实际分辨率分布重算。 |
| **代价** | 近景字标略糊（§63.5）；需按 §92.5 的 `01-luna-base-overview` / `02-first-person-saturnv` 口径重做 9 机位 + 第一人称近距视觉验收。 |
| **回滚难度 / 验证成本** | 中（留 WebP 1024² 资产备份即可）/ 中（资产重建 + 视觉回归 + 显存实测，**无需全量 e2e**）。 |
| **定位** | **投入产出比最高、最省事的兜底**，但冻结在用户裁决之后。若发布时间紧且用户接受近景清晰度代价，它是最快见效的一条。 |

### 2.4 推荐排序与理由

| 序 | 动作 | 星级 | 理由 |
|---|---|---|---|
| **0** | **基线重测（低压力 ×3）+ 补 GPU/JS 堆字节探针** | 诊断项（非 4 星） | 阻塞一切：现有数据单次、高压力环境、探针只给计数不给字节、存在 ~700MB 未解释差额。**不做这步，A/B/C 的效果均无法验收**。 |
| **1** | **方案 B（KTX2/Basis）** —— 先出方案 + spike，再编码 | **★★★★（可升 ★★★★★）** | 唯一命中 GPU 常驻显存根因；但 CDN/transcoder 与 §63.3 既有决策有张力，工具链存在知识缺口。**「先出方案再编码」的典型 4–5 星**。 |
| **2** | **方案 A（GLB 生命周期）** —— 并行出方案，第二阶段实施 | **★★★★** | 修缓存治理与多场景累计驻留，防未来回归，且与 Tauri preload 黑屏风险强相关；**但对 B2 峰值帮助有限，需实测证伪/证实，不宜作为发布门单点解**。 |
| **3** | **方案 C（T6-07）** —— 冻结，先走用户裁决 | **★★★★ + 解禁裁决** | 性价比最高、运行时零改动；但受 §9.5 硬押后，流程未通之前不得动。**建议与第 0/1 步并行提交裁决请求**，不占用技术关键路径。 |

> **明确回答「哪项是先出方案再编码的 4–5 星」**：**三项全部是**。B 最典型（4–5 星，含未知工具链 spike）；A 为 4 星（架构级运行时改动）；C 为 4 星且额外需用户解禁裁决。§93.4「属资产管线 4 星范畴，建议另立任务并先出方案」与总览 §1 完全一致 —— **Phase 6 打磨轮不应直接编码任何一项**。

---

## 3. 发布门内存验收判据建议

### 3.1 现有判据的四个结构性问题

1. **口径与架构不匹配**：量的是「应用进程树合计私有工作集」（`accept-desktop-memory.mjs:37-86`，BFS 4 层父子链），把 WebView2 宿主、renderer、gpu-process、JS 堆混成一个数。**B1 主菜单 1004.5MB 已超阈值**，而 `App.tsx:36-43` 明确「主菜单不再提前加载任何 3D 场景 chunk」——说明约 1GB 是宿主/首屏基线，不是场景资产。用同一个绝对阈值卡 B1 和 B2 不合理。
2. **阈值来源不可追溯，且未随规模重校准**：检查单 §B:47 只写「总览 T6-06 口径」，B2<800 / B3<900 未见推导过程；而 §92 巨物化（22 件资产、四区铺开、阴影 2048→3072、玩家范围 ±72→±104）与新增 6 张 2048² 贴图都在阈值设定之后/同期。
3. **单次实测、环境失真**：机器 15.3GB、空闲仅 4MB，§91.2 自述「数字偏保守/偏大均可能」；无重复测量、无中位数、无 GPU/系统规格记录。
4. **无法区分「泄漏」与「规模」**：单一绝对值 + B4 漂移，缺少按资产台账推算的「应然预算」，导致任何规模增长都被判成失败、也无法证明优化有效。

### 3.2 建议（**全部为建议，不擅自改判据**）

**(a) 判据拆为三段，替代单一绝对值**

| 段 | 定义 | 建议阈值 | 用途 |
|---|---|---|---|
| **S1 宿主基线** | B1 主菜单私有工作集 | **记录项，不设硬 FAIL**；或按目标机型设宽松上限并附机器规格 | 剔除 WebView2 运行时成本 |
| **S2 场景增量** | `B2−B1`、`B3−B1` | **待重测后定，本轮不填数字**（不得臆造） | 才是资产/场景的真实成本 |
| **S3 漂移（泄漏）** | 现有 B4 ±10% + `e2e-t6-09` D2/D2b/D3 | **保持不变**（已 PASS） | 真正的泄漏门 |

**(b) 「真实泄漏」vs「场景规模合理增长」的判定规则**

- **真实泄漏（任一命中即 FAIL，与绝对数值无关）**：
  1. 反复切换后同场景稳态 `textures / geometries` **计数单调增长**（e2e-t6-09 D2/D2b，Δ≤2）；
  2. 切到另一场景时私有资源**不回落**（D3，现每轮回落 46 张）；
  3. B4 漂移 > ±10%；
  4. 强制 GC 后 `JSHeapUsedSize` 不回落；
  5. 无资产变更的前提下 S2 场景增量逐版本上台阶。
- **场景规模合理增长（走「预算上调 + 变更记录」，不是 FAIL）**：
  1. 增量与「该场景资产台账静态推算字节」成正比，且可追溯到具体提交/ADR（如 §92 巨物化、6 张 2048² 月壤贴图）；
  2. 切回同一场景后稳态可复现（±容差），无单调漂移；
  3. S3 全绿、console.error = 0。
- **配套建议**：建立「**资产预算台账**」——按场景登记 `贴图数 × 分辨率 × 格式 / 三角数 / GLB 字节`，用 `scripts/glb-audit.mjs` 自动生成（`textureBytes` / `geometryBytes` / `maxTexSize` / `texCount` 字段已具备，见 `:93-108`），验收比「实测 vs 台账偏离度」而非固定数字。这也让 D-2 成为常驻门项。

**(c) B2/B3 阈值是否调整 → 建议「暂不调整数字，先补证据再裁决」**

- 本轮**不建议**把 800/900 上调。擅自放宽阈值等于把失败改成通过，属发布门舞弊。
- 先完成：① 低压力环境重测 ≥3 次取中位数（D-0/D-7）；② 补 GPU 字节探针（D-6）；③ 出资产预算台账（D-2）。
- 若重测后确认「合理规模增长」已使 800/900 物理不可达，再由**用户裁决**二选一：落 ADR 记录「目标机型/显存档 + 预算上调」，或先执行方案 B/C 把实测压回原阈值内。**裁决权在用户，不在工程侧。**

**(d) 补充门项**：Tauri 生产 exe 与浏览器 dev **分别测**（§63.5 已记「生产构建会摇树移除 DEV 探针，现有脚本测不了生产 preview」，故桌面 CDP 路径不可替代）；每次报告记录 GPU 型号 / WebView2 版本 / 系统空闲内存 / 窗口尺寸；量内存时**去掉 `?capture`**（`SceneCanvas.tsx:165-174` 会开 `preserveDrawingBuffer`，每帧多一次拷贝）。

---

## 4. ADR 草案

> 格式：Context / Decision / Consequences / Alternatives。均为**草案，未生效**，待用户审批。

### ADR-PH6-001 · GLB 资源生命周期采用「场景作用域引用计数 + 显式 dispose」

**Status**：Proposed（待裁决） | **相关**：§93 / T6-09 / `useDisposeOnUnmount.ts` / `tauriModelRoute.ts`

**Context**
- §93.1 已证实：`<SceneCanvas>` 切换时整个 `WebGLRenderer` 卸载重建，`gl.info` 计数天然归零；稳态 4 轮 Δ=0、B4 +0.7% → **无跨切换 GPU 泄漏**。
- 但 `useGLTF` 的全局 URL→GLTF 缓存持有解析后的对象树（geometry / material / Texture / image / ArrayBuffer），**不随组件或 Canvas 卸载释放**；§93.1 与检查单 §B:64 的 renderer 1168.9MB 指向 CPU 侧常驻。
- `src/lib/tauriModelRoute.ts:8-10` 记录过一次真实事故：模块求值阶段 `useGLTF.preload()` 拿到 HTML 污染缓存 → 整棵 React 树黑屏（2026-10-30）；修复依赖 `main.tsx:4-6` 同步补丁 + `App.tsx:36-43` 的 `React.lazy` 延迟求值。任何触碰该缓存的改动都必须回归桌面版。
- 同一 GLB 存在多组件复用（`LunaBaseExternal.tsx:510,520` 的 `astronaut.glb`）、`preload` 提前入缓存、Suspense 重挂载、`key="earth"` 重建等多种持有路径，无法用「组件卸载即 clear」的朴素做法。

**Decision**
1. 引入 `src/three/glbLifecycle.ts`：以 URL 为键的引用计数注册表，登记 `acquire(url)` / `release(url)`；计数归零且该 URL 不属于当前场景时，先显式遍历 `gltf.scene` 释放 geometry / material / texture，再调用 `useGLTF.clear(url)`。
2. 生命周期边界挂在**场景作用域**（`LunaScene` / `EarthScene` / `StationInterior` 的挂载-卸载），**不挂**在单个模型组件上，避免复用件被提前释放。
3. 保留 `useDisposeOnUnmount.ts` 的既有红线：**模块级共享缓存禁传**（`rocketTextures.ts` 的 `cache`、`earth/glowTexture.ts` 单例、`ElevatorComplex` 的 `hazardTex`），注册表不得接管这些单例。
4. 加 `ENABLE_GLB_LIFECYCLE` 开关，默认关闭，灰度验证通过后再启用；遵循 AGENTS.md 红线 1（不引入命令式 three 场景代码，注册表为纯 TS 模块）与红线 4（不动 InstancedMesh/Points 口径）。
5. **必须先出方案再编码**（★★★★）；桌面 Tauri 黑屏回归为强制门项。
6. **明确不承诺 B2 达标**：本 ADR 的目标是缓存治理与多场景累计驻留，B2 单场景峰值削减另由 ADR-PH6-002 承担。

**Consequences**
- ✅ 正：切到地球后月面 GLB 的 CPU 侧副本可释放；缓存规模有界；为后续按需加载 / LRU 留出结构；与 §93 的 dispose 体系一致。
- ⚠️ 负：每次跨场景回切需重新 fetch + 解析，冷启动 30s（§63.4）会局部重放，**切换耗时必须量化并设上限**；引用计数本身有实现复杂度与竞态（Suspense 并发、StrictMode 双挂载）。
- ⚠️ 风险：若 clear 落在 `preload` 与首次挂载之间，或残留错误响应，可能复现 2026-10-30 黑屏；Tauri `asset://` 路由必须同步验证。
- 🔁 回滚：关开关即回到现状，代码级回滚成本中低。

**Alternatives**
| 备选 | 否决/保留理由 |
|---|---|
| 保持现状（全局常驻缓存） | 否决：缓存无界、无生命周期语义；但作为回滚目标保留。 |
| 每次切换无条件 `useGLTF.clear()` 全清 | 否决：与 `preload` 冲突、复用件被误清、黑屏风险最高，且每次切换全量重解析。 |
| 用 `useGLTF` 的 LRU / 容量上限淘汰 | 保留为后续演进：本轮缺少字节探针，无法定容；且 R3F 声明式写法下淘汰时机难与渲染帧对齐。 |
| 取消所有 `preload`，纯按需加载 | 保留：可缓解 B1 主菜单 1004.5MB，但会拉长首帧；需独立 A/B，且同样触碰 tauriModelRoute 补丁。 |

---

### ADR-PH6-002 · GPU 贴图采用 KTX2/Basis Universal 压缩，WebP 保留为回退与回滚产物

**Status**：Proposed（待方案评审 + spike） | **相关**：§63.2/63.3/63.5 / §93.4 / `build-base-lod.mjs`

**Context**
- §63.3 把合并版贴图统一为 **WebP q94**（尺寸不变 1024²），理由是「GLTFLoader 原生支持 `EXT_texture_webp`、无 CDN 依赖、Draco 才依赖 CDN，所以这条路线安全」，实测 `shuttle.glb` 39.26→4.88MB（-87.6%）、堆 1.18→1.02GB。
- §63.5 诚实记录了 limit：**WebP 只减小下载体积，不减小 GPU 上传**；163 张 1024² 解码成 RGBA 后仍约 650MB 显存。这正是 §91.2 gpu-process 709.1MB 与 §93.4「B2/B3 仍未达标」的根因。
- §62.3 踩坑 5 已证明「代理版带贴图会让显存翻倍 → `GL_OUT_OF_MEMORY` → WebGL 上下文丢失」，项目对显存敏感有实测前科。
- 磁盘现状（本轮实测）：`public/models` 874MB、`发布/` 964MB / 209 GLB；`public/textures` 仅 22MB → 说明**内嵌贴图才主战场**，压缩 `public/textures/` 收益极小。
- 依赖现状：`@gltf-transform/*@^4.5.1` / `sharp` / `meshoptimizer` / `draco3d` 已就位，但 **KTX2 编码路径、KTX-Software(toktx/basisu) 工具链、KTX2Loader 在 drei `useGLTF` 中的注入方式均未验证** —— 属知识缺口。

**Decision**
1. 目标格式定为 **KTX2 / `KHRTextureBasisu`**，让 GPU 端保持压缩态，从根上移除 RGBA8 解码常驻；具体子格式（ETC1S 体积优先 / UASTC 质量优先）由 spike 用 9 机位视觉对比决定，**不在本 ADR 拍板**。
2. **先出方案 + 最小 spike 再编码**（★★★★，若 loader 注入需统一改造全部场景加载路径则升 ★★★★★「必须先评审」）。spike 必须回答四件事：① gltf-transform 4.5.1 的 KTX2 写出路径与本机 toktx/basisu 可用性；② `basis_transcoder.wasm/js` 在 Vite + Tauri `asset://` 下的本地打包与加载；③ `KTX2Loader.detectSupport(renderer)` 在目标 WebView2/GPU 上的格式矩阵与回退；④ 单个 GLB 的显存削减实测值。
3. **保留 WebP 产物**：`public/models/opt/`(WebP) 与 `opt-ktx2/` 双目录并存，运行时开关切路径；`发布/` 964MB 全量备份留档。任何情况下不删除 §62/§63 已交付成果（§9.5 明文）。
4. 法线 / 粗糙度 / ORM 类数据图单独评估压缩质量（§63.2 记法线图二次编码误差 max 77 的教训），必要时对数据图保留 WebP 或走 UASTC。
5. 验收门：`accept-desktop-memory` B1–B4 全量重测（低压力 ×3）、显存字节实测、9 机位 + §92.5 第一人称近距视觉回归、冷启动耗时、全量 e2e、桌面 + 浏览器双端、Tauri `asset://` 路径。

**Consequences**
- ✅ 正：唯一直接削减 GPU 常驻显存的方案；有机会同时削减 renderer 进程 CPU 解码副本；磁盘/冷启动同步受益；为后续更高分辨率贴图留出预算。
- ⚠️ 负：**回滚难度高**（二进制资产重建、209 GLB、发布 964MB）；transcoder WASM 引入新运行时依赖，与 §63.3「无 CDN 依赖」的安全前提相悖，需额外验证；编译/构建耗时上升；ETC1S 有损，近景与法线图风险。
- ⚠️ 未知：对 renderer 进程（CPU 侧）的实际削减幅度、目标 GPU 的格式支持矩阵、视觉回归结果 —— **全部需实测，不得臆造数值**。
- 🔁 回滚：双目录 + 开关，切回 `opt/`(WebP) 即可，无需改代码逻辑；但需保留完整备份。

**Alternatives**
| 备选 | 否决/保留理由 |
|---|---|
| 维持 WebP q94 现状 | 否决为主方案：§63.5 已证明它不减 GPU 上传；但**作为回滚目标与安全网保留**。 |
| T6-07 分层贴图降采样（方案 C） | 保留为兜底：运行时零改动、见效快，但受 SPEC §9.5 押后，且牺牲近景清晰度；见 ADR-PH6-003。 |
| 运行时按需加载 / 分帧上传 | 保留为补充：削峰不削常驻，需配合 ADR-001，收益不同维度。 |
| 降 `dpr` / 关 MSAA / 缩阴影 map / 简化 PostFX | 保留为低成本快速项：只动 render target 层，不动资产；但会牺牲画质，且与 §92 视觉目标冲突，宜作为独立实验而非主线。 |

---

### ADR-PH6-003 · 发布门内存判据改为「宿主基线 + 场景增量 + 漂移」三段式；阈值变更须用户裁决

**Status**：Proposed（待裁决） | **相关**：T6-06 / §91 / 检查单 §B / `accept-desktop-memory.mjs`

**Context**
- 现有判据为「进程树合计私有工作集」绝对值：B1 200–400MB / B2 <800MB / B3 <900MB / B4 ±10%，来源仅写「总览 T6-06 口径」，无推导、无机器规格、单次实测。
- B1 主菜单 1004.5MB 已超阈值，而 `App.tsx:36-43` 保证主菜单不加载任何 3D 场景 chunk → 阈值与宿主基线耦合错误。
- 量测环境机器空闲仅 4MB（§91.2 自述数字偏保守/偏大均可能）；`__r3info()` 只给资源计数不给字节；进程分解之和与 B2 有约 700MB 未解释差额。
- §92 巨物化 + 新增 6 张 2048² 月壤贴图（尚未接线）都是阈值设定后的规模增量。
- §93 已把「泄漏」与「单场景驻留」区分清楚：B4 +0.7%、e2e-t6-09 D2/D2b/D3 全绿，但 B2/B3 仍 ✗。

**Decision**
1. 判据拆三段：**S1 宿主基线**（B1，记录项/宽松上限，附机器规格）、**S2 场景增量**（B2−B1 / B3−B1，阈值待重测后定，本轮不填数字）、**S3 漂移**（B4 ±10% + e2e-t6-09 D2/D2b/D3，保持不变）。
2. 「真实泄漏」按 §3.2(b) 的 5 条单调性/回落规则判定，与绝对数值脱钩；「场景规模合理增长」按资产台账可追溯性判定，走「预算上调 + 变更记录」而非 FAIL。
3. 建立资产预算台账，由 `scripts/glb-audit.mjs` 按场景自动生成，纳入发布门常驻项。
4. **本轮不调整 800/900 数字**。若重测后确认不可达，由**用户**裁决「上调预算（落 ADR）」或「先执行 ADR-002/方案 C 压回原值」，工程侧不得自行放宽。
5. 每次报告附 GPU 型号 / WebView2 版本 / 系统空闲内存 / 窗口尺寸；Tauri 生产与浏览器 dev 分别测；量内存时去掉 `?capture`；同一条件重复 ≥3 次取中位数。

**Consequences**
- ✅ 正：判据与架构对齐、可复现、可归因；泄漏与规模不再混淆；优化效果可验收；为后续资产增长提供可审计的预算机制。
- ⚠️ 负：需新增/改造验收脚本与台账生成（属工程工作量）；S2 阈值需一轮实测才能填，短期判据处于「待定」状态；三段式比单一数字更复杂，需写清检查单说明。
- 🔁 回滚：仅文档与脚本口径，回滚成本低。

**Alternatives**
| 备选 | 否决/保留理由 |
|---|---|
| 直接把 B2/B3 阈值上调到实测值附近 | **否决**：等于把失败改成通过，发布门失去意义，且无用户授权。 |
| 只看 B4 漂移、取消绝对值门 | 否决：会放过「单场景驻留过高」这一真实发布风险（低显存机型 OOM，§62.3 有前科）。 |
| 保持单一绝对值门不变 | 否决：不可复现、不可归因、与宿主基线耦合，且无法验收 ADR-001/002 的效果。 |

---

## 5. 必须实测才能定论的结论（不得臆造数值）

| # | 待定结论 | 需要的证据 | 现状 |
|---|---|---|---|
| 1 | B1–B4 绝对值是否可复现 | 低内存压力环境重复 ≥3 次 D-7，取中位数 | 仅 1 次，且空闲 4MB |
| 2 | 进程分解 ~1913MB 与 B2 2621.1MB 的 **~700MB 差额**归属 | D-7/D-8 逐进程明细 | 文档未解释 |
| 3 | B3（地球）时 `useGLTF` 缓存是否仍持有月面 GLB、占多少字节 | 需临时 DEV 探针读缓存条目与字节（**属改代码，另立任务**） | 无数据 |
| 4 | GPU 私有字节 / JS 堆 / CPU 解码副本 各自占比 | D-6 字节探针 + CDP metrics | `__r3info()` 只给计数 |
| 5 | KTX2 在 WebView2/WebGL2 的格式支持矩阵、transcoder 本地打包可行性、gltf-transform 4.5.1 编码路径与 toktx 依赖 | spike 最小样例 | **知识缺口，未查证，不臆造 API** |
| 6 | KTX2 对 gpu-process **与** renderer 进程各自的实际削减 MB / 比例 | spike + D-6 + D-7 | 无任何实测 |
| 7 | `drei@10.7.9` 的 `useGLTF.clear` 签名、对 suspend-react 缓存与 `preload` 的实际行为 | spike 运行时验证 | 未验证，仅按 API 常识描述 |
| 8 | 方案 A 对 **B2 单场景峰值** 的实际收益（本草案判断「有限」） | A/B 对照实测 | 假设，需证伪/证实 |
| 9 | clear 后跨场景回切的耗时回退幅度（对照冷启动 30s） | 切换耗时打点 | 无数据 |
| 10 | 6 张 2048² 月壤贴图接线后的实际显存增量 | 接线后 D-6/D-7 | 仅理论推算 ~100.7MB / 含 mipmap ~134MB |
| 11 | §92 阴影 3072²、22 件资产、四区铺开对显存的增量 | 对照实验（§92 前后资产台账 + 显存实测） | 无隔离数据 |
| 12 | T6-07 分层降采样「650→~350MB」的实际值与视觉代价 | 资产重建 + 9 机位 + 第一人称近距验收 | 总览目标值，非实测 |
| 13 | §63.5「650MB」估算的 mipmap 口径 | `glb-audit.mjs` 分辨率分布 + 独立复算 | 与 `163×1024²×4≈684MB` 接近，疑为无 mipmap 口径 |
| 14 | 三方案对 9 机位视觉回归 / 全量 e2e 的影响 | 各方案的回归套件 | 均未执行 |
| 15 | §92 与 §91 的严格时序、并行会话未提交改动的实际状态 | 与 team-lead / 并行会话确认 | 本轮只能确认「当前工作树贴图未被 src 引用」 |

---

## 6. 待用户审批项 & 下一步建议

**待审批（工程侧无权自行决定）**
1. 是否批准本草案落盘到 `production/polish/PH6-ENG-01-memory-adr.md`（**本轮未创建任何文件/目录**）。
2. 是否批准另立 **★★★★ 任务**「GLB 生命周期 + 贴图压缩方案设计（先出方案 + spike，不编码）」，以及是否把 B 判为 ★★★★★（取决于 loader 注入范围）。
3. **SPEC §9.5 押后条款的裁决**：走「先完成 PLAYER_VIEW_SPEC v1 验收」还是「用户显式修订 §9.5 增列发布门解禁条件」。**在裁决落文档前，T6-07 不得派活、不得编码**；T6-08 维持押后。
4. 发布门判据是否按 ADR-PH6-003 改三段式；**800/900 数字是否调整**（本轮建议暂不调整）。
5. 是否允许下一轮补一个**临时 DEV 字节探针**（会改 `SceneCanvas.tsx`，属源码改动，本轮禁止）——没有它，第 5 节多数结论无法定论。

**下一步建议（按依赖顺序）**
- **P0**：低压力环境重测基线 ×3（D-0/D-7），同时复核 ~700MB 差额（D-8）。
- **P0**：并行提交 SPEC §9.5 裁决请求给主理人/用户，不占技术关键路径。
- **P1**：KTX2 spike（4 个必答问题）+ A 方案设计文档；两者可并行，均「先出方案再编码」。
- **P1**：把 `scripts/glb-audit.mjs` 的产出纳入发布门台账（D-2），零源码改动即可做。
- **P2**：方案实施与全量回归（需另立任务与用户派活）。

**引擎/架构风险与知识缺口汇总**：① KTX2 transcoder 与 §63.3「无 CDN」既有决策相悖；② `useGLTF.clear` 与 `preload`/Tauri 路由补丁共用缓存，有 2026-10-30 黑屏复现风险；③ drei 10.7.9 / gltf-transform 4.5.1 / three 0.186.1 的 KTX2 相关 API 未验证，**未臆造任何 API**；④ 生产构建摇树移除 DEV 探针，桌面 CDP 路径不可替代；⑤ 本轮严格遵守 AGENTS.md 红线（只用 R3F 声明式、InstancedMesh/Points、后期特效阶段十），三方案设计均未越线。

**本轮交付**：完整草案正文如上（未写盘）。证据索引：`PROGRESS.md` §62/§63/§91/§92/§93/§94、`PLAYER_VIEW_SPEC.md` §9.5、`流浪地球开发任务总览.md` §1/§4/§5.6、`docs/验收-桌面版-检查单.md` §B/§D、`AGENTS.md`、`src/App.tsx`、`src/main.tsx`、`src/lib/tauriModelRoute.ts`、`src/three/SceneCanvas.tsx`、`src/three/useDisposeOnUnmount.ts`、`src/three/rocket/rocketTextures.ts`、`src/three/models/SurfaceTextures.ts`、`src/three/LunaBaseExternal.tsx`、`scripts/accept-desktop-memory.mjs`、`scripts/e2e-t6-09.mjs`、`scripts/glb-audit.mjs`、`scripts/glb-tex.mjs`、`scripts/build-base-lod.mjs`、`scripts/gen-lunar-regolith.mjs`、`scripts/lib/capture.mjs`、`package.json`。
