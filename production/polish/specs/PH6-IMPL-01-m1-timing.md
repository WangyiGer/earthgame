# PH6-IMPL-01 · M1 相机过渡计时根因规格与受控 A/B 方案

> **状态**：规格交付（Spec-only）。本轮**不实施任何代码改动、不跑 e2e、不启动 dev server、不 git add / commit**。
> **裁决依据**：用户 D2-1「绝不放宽判据，走修根因路线」；QA 草案 `PH6-QA-01-playtest-and-gate.md:253-272` 明确拒绝改判据、主推修根因；用户 D3「工作树冻结后跑门控」。
> **派活 / 作者 / 日期**：team-lead → impl-spec-1 ｜ 2026-11-07
> **工作树快照**：`master` @ `7f06adc`（N-04 阶段一），工作树含大量并行会话在途改动，见 §1.4。

---

## §0 结论摘要（TL;DR）

1. **判据一字不改**：`CAMERA_TRANSITION_MS=600`、`finishDt<=1000`、`transitionMs===600` 全部保持（`scripts/e2e-m1.mjs:124-131`、`src/store/useStore.ts:113`、`PLAYER_VIEW_SPEC.md:112/185/240`）。
2. **已确证的根因方向**：`transitionMs===600` 恒成立而 `finishedAt-t0` 达 1.6–2.3s ⇒ 控制流与常量正确，问题在**主线程事件循环饥饿**——`setTimeout(600)` 回调（`src/three/CameraModeController.tsx:105-112`）被 shader 编译 / 贴图解码上传的长任务推迟；`finishedAt` 记录的是回调**真实执行时刻**的 `performance.now()`（`:108`），所以墙钟差值如实反映阻塞时长。
3. **★ 必须在实施前认清的一条边界（§2.2）**：**(b)「墙钟 + rAF 驱动」单独无法让 `finishDt<=1000` 通过**。判据度量的是**墙钟差值**，主线程被阻塞多久墙钟就走多久；把 `setTimeout` 换成 `useFrame` 不改变这一点。**唯一能让判据真正回绿的，是 (a)：把过渡窗口内的主线程长任务（shader 编译 / 贴图上传）移出去**。(b) 的价值是机制正确性 + 体感，(c) 只作体感缓解，二者均**不得替代 (a)**。
4. **本轮交付**：① 4 组 × 3 次的受控 A/B 方案 + 可一键执行的脚本（本轮**不实际跑**）；② 精确到文件/函数/行号的修法规格（含完整 diff，本轮不落地）；③ 验收契约；④ 改计时的回归风险面与回滚点。
5. **文件锁遵守**：不编辑 `src/store/useStore.ts`（M，并行会话占用）、不碰 `src/game/*`（M）、不碰 `src/three/SceneCanvas.tsx`（Spec-2 范围）、不碰 `scripts/regression.mjs`（Spec-3 范围）、不碰 `src/three/LunaScene.tsx` / `LunaBaseExternal.tsx` / `LunaTerrain.tsx` / `lunaBaseLayout.ts` / `Models.tsx` 等并行会话 M 文件。修法落点限定 `src/three/CameraModeController.tsx`（可碰）+ 新建脚本；任何需要动 `SceneCanvas.tsx` 的部分列为**跨 Spec 协调点**，交主理人裁决（§4.4）。
6. **无「可安全立即实施的 1 行修复」**：根因是资产 / shader 负载，不是某一行逻辑笔误；不存在无冲突的单行解法。故本轮不标注「可安全立即实施」，也不直接改任何源码。

---

## §1 已核实证据与事实基线（不重新推翻）

### 1.1 判据与契约

| 项 | 位置 | 内容 | 是否可改 |
|---|---|---|---|
| M2 判据 | `scripts/e2e-m1.mjs:124-131` | `finishDt !== null && >=0 && <=1000 && pWalk.transitionMs === 600` | **禁止** |
| 计时常量 | `src/store/useStore.ts:113` | `export const CAMERA_TRANSITION_MS = 600` | **禁止** |
| 探针值 | `src/three/CameraModeController.tsx:199` | `transitionMs: CAMERA_TRANSITION_MS`（直接写常量，恒 600） | **禁止** |
| 契约 | `PLAYER_VIEW_SPEC.md:112` | `TRANSITION \| 过渡动画结束(≤600ms) \| WALK` | **禁止** |
| 契约 | `PLAYER_VIEW_SPEC.md:185` | 验收断言 2「按 V 后 → TRANSITION → 600ms 内 → WALK」 | **禁止** |
| 契约 | `PLAYER_VIEW_SPEC.md:240` | `CAMERA_TRANSITION_MS=600` 归档 | **禁止** |

### 1.2 计时链路逐行还原（这是理解根因的关键）

```
scripts/e2e-m1.mjs:110  const t0 = performance.now()               // 按 V 前取墙钟
scripts/e2e-m1.mjs:112  dispatchEvent(KeyboardEvent 'KeyV')         // → enterWalk()
src/store/useStore.ts:715-729  enterWalk() → cameraMode='TRANSITION', cameraTransitionTo='WALK'
src/three/CameraModeController.tsx:105-112  useEffect → window.setTimeout(cb, 600)
scripts/e2e-m1.mjs:118  await waitMode('WALK', 6000)                // 轮询直到 mode==='WALK'
scripts/e2e-m1.mjs:119-122  finishDt = window.__cameraMode.finishedAt - t0
src/three/CameraModeController.tsx:108   cb 内 timing.current.finishedAt = performance.now()   // ★ 真实执行时刻
src/three/CameraModeController.tsx:109   cb 内 useGame.getState().finishCameraTransition()      // 状态门
src/store/useStore.ts:751-759  finishCameraTransition() → cameraMode='WALK'
src/three/CameraModeController.tsx:200   探针 finishedAt: timing.current.finishedAt
```

⇒ `finishDt` = 「setTimeout 回调真正得到主线程执行权的时刻」−「按 V 时刻」。`transitionMs` 由 `:199` 直接写常量，与计时无关，故恒为 600。**这解释了「常量对、控制流对、但耗时爆表」**。

### 1.3 现有实现里已经存在的、可复用的基础设施

| 设施 | 位置 | 说明 |
|---|---|---|
| 墙钟插值进度 | `CameraModeController.tsx:167` | `MathUtils.clamp((performance.now() - ip.startedAt) / CAMERA_TRANSITION_MS, 0, 1)` |
| `easeInOutQuad` | `src/three/camera/walkTransition.ts:53-56` | 两端导数 0 的缓动；(b) 直接复用 |
| `getWalkEntry` / `registerWalkEntry` | `walkTransition.ts:34-50` | WALK 入口位姿提供者，插值 `to` 的来源 |
| `useFrame` 插值写入 | `CameraModeController.tsx:164-183` | 逐帧 lerp/slerp 写 `camera.position` / `quaternion`，`raw>=1` 置 `active=false` |
| 收尾对齐 | `CameraModeController.tsx:150-159` | cleanup 时若 `ip.t<1` 精确对齐到 `to`，避免交接跳变 |
| pose 快照 / 复位 | `CameraModeController.tsx:217-233` | M8 断言依赖 |
| DEV 探针 | `CameraModeController.tsx:188-213` | `__cameraMode`，含 `finishedAt` / `interp` |
| 性能探针 | `src/three/SceneCanvas.tsx:243-251` | `__r3scene` / `__r3camera` / `__r3info()`（calls / textures） |
| 预热 | `scripts/e2e-m1.mjs:95-102` | ORBIT→WALK→ORBIT + `sleep(900)`，注释称曾实测 4.4s 首轮卡顿 |

> **重要**：现有注释 `CameraModeController.tsx:103-104` 明确写着「用 setTimeout 而非 rAF 累加 —— 重场景首帧 shader 编译会让 rAF 停摆数秒，把 600ms 拖成 5s；定时器与渲染帧率解耦，过渡语义才成立」。这说明**原设计者已经知道 rAF 会被阻塞**。(b) 不能简单「删 setTimeout 改纯 rAF」，否则会引入「rAF 停摆 → 状态门永不关闭 → 卡在 TRANSITION」的新失败模式。见 §4.2 的混合式设计。

### 1.4 工作树与提交历史（A/B 构造的事实依据）

```
7f06adc  HEAD         N-04 阶段一（当前）
9337b22  T5-04        3D 空间音频(WALK)        ← 已提交，不在工作树里"可 stash"
23d71fb  巨物化        月面基地巨物化改造(§92)  ← 已提交
5f8ab1a  T5-03
13d0f9f  T6-09
256c1ac  23d71fb^     巨物化之前的基线
```

- 巨物化 `23d71fb` 触及 **16 个文件**（`src/game/constants.ts`、`physics.ts`、`LunaBaseExternal.tsx`、`LunaScene.tsx`、`Models.tsx`、`lunaBaseLayout.ts`、`ModelWrapper.tsx`、`collisionRegistry.ts` 等）。
- `PROGRESS.md §92:4517`：**最终 22 件资产、0 告警**；`§92:4539`：阴影相机 `mapSize 2048→3072`、`far 180→420`、正交盒 `±60→±130`；`§92:4523-4526`：18 项设施 `size` 放大 1.5~2×、`MODEL_VISUAL_SCALE` 2.0~3.6×。
- T5-04 `9337b22` 触及 5 源码 + 1 e2e + 2 文档：`src/audio/sound.ts`、`src/audio/SoundBridge.tsx`、`src/lib/audioSpatialBus.ts`(新)、`src/three/FirstPersonController.tsx`、`src/three/WalkInteractProbe.tsx`、`scripts/e2e-t5-04.mjs`(新)。
  - ⚠️ **口径修正**：QA/总览称「T5-04 **四**源码」（`总览:413` 列 `sound.ts` / `audioSpatialBus.ts` / `FirstPersonController.tsx` / `WalkInteractProbe.tsx`），但 `PROGRESS.md §94.2:4660-4667` 实为 **5 源码**（多 `SoundBridge.tsx`）。`git diff --name-status 9337b22^ 9337b22` 已核实。A/B 组② 必须回退**全部 5 个**，否则 `SoundBridge.tsx` 仍引用 `sound.ts` 回退后消失的 `playAt/spatial` 探针 → 模块 500 → 复现 `.tmp/e2e-e2e-m1.log` 那种「动态导入失败」噪声，组② 作废。
- 当前 `git status --short`：**已跟踪 M**（`src/store/useStore.ts`、`src/game/{buildQueue,constants,engine,events,offline}.ts`、`src/three/{LunaBaseExternal,LunaScene,LunaTerrain,SceneCanvas}.tsx`、`src/three/lunaBaseLayout.ts`、`public/textures/ground/industrial_*.jpg`×4、`scripts/e2e-offline.mjs`、`gen-industrial-ground.mjs`、`tauri.conf.json`、文档若干）；**未跟踪 ??**（`public/models/ph-industrial/` 整目录、`public/textures/ground/lunar_{macro,micro}_{albedo,normal,rough}.jpg`×6、若干 `scripts/*.mjs`、`production/`、一份中文清单 md）。
- `src/three/rocket/rocketTextures.ts:27-47` 用模块级 `THREE.TextureLoader` + `Map` 缓存异步加载；`:124-125` 引用 `industrial_albedo.jpg` / `industrial_normal.jpg`（当前 M，443KB / 834KB）。`lunar_*` 与 `ph-industrial` 在 `src/` 中**未检索到直接字符串引用**（疑似并行会话在途、尚未接入代码）——见 §7 假设 H4。

### 1.5 历史数据（QA 草案 / PROGRESS 记录，非本轮实测）

| 来源 | finishDt | 说明 |
|---|---|---|
| `.tmp/e2e-m1-run-2145.log` 等历史绿基线 | 647 / 679 / 649 ms | 巨物化前 |
| `PROGRESS.md §94.4:4687-4690` / QA `:246` | 1620–2257 ms（连续失败） | 当前；`const=600` 仍成立，其余 15 断言 PASS |
| QA `:249` E5 | 905–913 ms | 巨物化前最差，余量仅 ~9% |
| `.tmp/iso-e2e-m1.log:4` | **649 ms PASS** | 与 1748ms 失败并存 ⇒ 对资产 / shader 缓存状态高度敏感 |
| `PROGRESS.md §94.4:4688-4689` | 1748 ms | stash 掉 T5-04 四源码后「纯 HEAD」跑，仍失败 ⇒ 与 T5-04 无关 |

> 649ms 绿跑与 1748ms 失败并存，**是必须做受控 A/B 而非改判据的核心理由**（QA `:249`）。`1748ms` 目前**只有文字记录、无原始日志**（QA `:259`），A/B 必须补齐原始留档。

---

## §2 根因判定与关键澄清

### 2.1 已确证（代码事实 + 已有实测）

- **C1**：`transitionMs===600` 恒成立（`:199` 直写常量），`finishCameraTransition()` 控制流正确（`useStore.ts:751-759`），`waitMode('WALK')` 最终能等到 ⇒ 状态机没坏，坏的是**回调到点却拿不到主线程**。
- **C2**：`finishedAt` 取 `performance.now()` 于回调体内（`:108`），`t0` 亦为 `performance.now()`（`e2e-m1.mjs:111`），同页面同一单调时基 ⇒ `finishDt` 是**真实墙钟耗时**，不是计时器精度或时区问题。
- **C3**：`e2e-m1.mjs:95-102` 已有一轮 ORBIT→WALK→ORBIT 预热 + `sleep(900)`，仍失败 ⇒ 预热没有覆盖到真正触发长任务的资产（具体原因 H2，见 §7）。
- **C4**：巨物化 `23d71fb` 把 22 件资产 / 阴影 3072² / 模型放大 2~3.6× 带进渲染；此前最差 905–913ms 已贴 1000ms 阈值 ⇒ **余量被吃光**（强相关推断 H1，因果待 A/B）。

### 2.2 ★ 关键澄清：(b) 墙钟 + rAF 驱动**单独不能让判据通过**

这是本 Spec 最需要主理人知晓的一条，属**基于代码的确定性推导**（非假设）：

```
finishDt = finishedAt(墙钟) - t0(墙钟)
```

- `setTimeout(600)` 被长任务饿死 1.6s → 回调在 `t0+1.6s` 执行 → `finishedAt=t0+1.6s` → `finishDt≈1600ms`。
- 改成 `useFrame` + `performance.now()` 墙钟判定 `elapsed>=600`：长任务期间 **rAF 同样停摆、没有帧**；恢复后的第一帧 `performance.now()` 仍是 `t0+1.6s` → 该帧 `finishedAt=t0+1.6s` → `finishDt≈1600ms`。
- ⇒ **只要主线程在过渡窗口内被阻塞 ≥400ms，`finishDt` 必然 >1000ms**，与用 `setTimeout` 还是 `useFrame` 无关。

**推论（必须写进实施约束）**：
1. `(a)`（消除 / 移出过渡窗口内的长任务）是**唯一能让 M2 判据回绿的根因修复**；(b)(c) 不能替代。
2. **严禁**把 `finishedAt` 改成「计划完成时刻」`startedAt + 600`（或 `t0+600`）——那样 `finishDt` 恒为 600、判据必过，但这是**伪造探针值、把主线程卡顿从度量里抹掉**，等同于改判据语义，正是 D2-1 / QA `:253-255` 明令禁止的「把 2 秒卡顿合法化」。Spec 明确列为**禁止项 P-1**。
3. `(b)` 的正确定位：**机制正确性 + 体感**（状态门与插值同一时基、rAF 恢复后首帧即收敛、不再额外等一个排在长任务之后的独立定时器），而不是「让判据变绿」。

### 2.3 仍是假设、必须由 A/B 证实（详见 §7）

- H1：巨物化新增的 22 件资产 / 3072² 阴影是长任务的主要来源（因果未实测）。
- H2：`e2e-m1.mjs` 预热失效的原因是「懒加载资产在预热之后才进入渲染 / 才首次编译」（推断，未实测）。
- H3：长任务中「shader 编译/链接」与「贴图解码上传」各占多少（**A/B 的核心待答问题**，未实测）。
- H4：`lunar_*` / `ph-industrial` 未跟踪资产是否真的被运行时加载（未检索到 `src/` 引用，可能尚未接入；若未接入，组③ 应「无效果」，这本身也是一条有效判读）。
- H5：`renderer.compileAsync` + `gl.initTexture` 在 headless Edge / ANGLE d3d11（`scripts/lib/capture.mjs:36-44`）下能否真正把编译/上传移出主线程关键路径（设计预期，需 A/B 验证）。
- H6：A/B 4 组的隔离结果（**完全未跑**，全是预期，不得写成实测）。

### 2.4 明确禁止项

| 编号 | 禁止行为 | 理由 |
|---|---|---|
| P-1 | 改 `finishedAt` 语义为「计划完成时刻」或任何让 `finishDt` 变小的探针造假 | 等同改判据，D2-1 / QA `:253-255` 禁止 |
| P-2 | 放宽 `<=1000`、放宽 `CAMERA_TRANSITION_MS`、删计时断言 | 同上 |
| P-3 | 用「过渡中」视觉反馈替代 (a)(b) | QA `:264` 明确「只改善体感，不解除判据失败」 |
| P-4 | 只在 `e2e-m1.mjs` 里补预热就算「修好」 | 测试预热不改产品代码，玩家侧仍卡顿；产品侧预编译才是主修复 |
| P-5 | 本轮直接改任何现有源码 / 跑 e2e / 起 dev server / git add commit | 硬约束：工作树未冻结（D3） |

---

## §3 受控 A/B 方案（可一键执行，本轮不实际跑）

### 3.1 目的与前提

**目的**：在**冻结工作树**上，把「哪一类改动把 600ms 拖成 1.6–2.3s」定位到具体变量，并区分长任务里 **shader 编译/链接** vs **贴图解码上传** 的占比，为 (a) 的预热清单提供实测依据。

**运行前提（硬条件，脚本启动前自检）**：
1. 工作树已冻结（用户 D3），**无并行会话正在写文件**；`git status --short` 留档到记录表。
2. dev server 单实例在 `127.0.0.1:5190`（`vite.config.ts:8-12` `strictPort:true`），且**每组切换时重启**以清 Vite 模块 / HMR 缓存。
3. 系统 Edge 可用（`scripts/lib/capture.mjs:24` 硬编码路径）；每组前 `killStaleEdge()`（`capture.mjs:60-75`）清残留 headless 实例。
4. **缓存态受控**：`openGame()` 用 `chromium.launch()`（非 persistent，`capture.mjs:85`）⇒ 每次 launch 天然新临时 profile；但**系统级 Edge GPU/ShaderCache 可能跨进程复用**（H6 的干扰源）。脚本提供 `--cold` 档：每组首轮前删除 Edge `GPUCache` / `ShaderCache`（命令见 §3.4），其余两轮为热档。记录表必须标注每轮 `cache=cold|hot`。

### 3.2 4 组变量定义与构造命令

> **构造原则**：组①②③ 用「临时移出 / 临时替换文件 + try/finally 还原」实现，**不依赖 `git stash`**（避免污染并行会话、避免 stash 冲突）；所有被改动文件先备份到 `.tmp/gate/m1-ab-<ts>/backup/<组>/`（`.tmp` 被 gitignore，G4 的 `stash -u` 不会带走备份），每组跑完立刻逆序还原。仅组④ 使用 stash。
> **口径修正**：team-lead 原文用「stash」，但 T5-04(`9337b22`) 与巨物化(`23d71fb`) **均已提交进 HEAD**，工作树里没有可 stash 的 T5-04 改动；故组② 用「`git show 9337b22^:<file>` 回退到 T5-04 之前版本」实现（语义等价：剥离 T5-04 影响；`9337b22^`=`13d0f9f` 在巨物化之后，**不会连带剥离巨物化**）。组④ 用 `git stash push -u` 还原到纯 HEAD，是本方案唯一使用 stash 的地方。
> **G4 安全提示**：`git stash push -u` 会临时移走所有未跟踪文件，含 `production/`（本 Spec）与 `scripts/gate/`（脚本自身）。驱动脚本在启动时已把 `m1-ab-groups.json` 与 `runOne()` 载入内存，磁盘文件被移走**不影响运行**；`scripts/lib/capture.mjs` 是已跟踪文件，stash 后 HEAD 版本仍在。脚本在 `finally` 里 `git stash pop` 自动还原，若 pop 失败会打印**人工恢复指引**（`git stash list` / `git stash pop`），绝不静默吞掉。执行者仍应在 G4 前后各跑一次 `git status --short` 复核。

| 组 | 名称 | 变量（相对组① 剥离了什么） | 构造操作 |
|---|---|---|---|
| **G1** | 当前树（全量） | —（基准） | 无操作；`git status` 原样 |
| **G2** | 仅剥离 T5-04 五源码 | 去掉 3D 空间音频链路（QA 已证伪相关，A/B 复证） | ① `git show 9337b22^:<f> > <f>`，f ∈ {`src/audio/sound.ts`, `src/audio/SoundBridge.tsx`, `src/three/FirstPersonController.tsx`, `src/three/WalkInteractProbe.tsx`}；② 删除 `src/lib/audioSpatialBus.ts`（T5-04 新增）。**必须含 `SoundBridge.tsx`**，否则模块 500（§1.4） |
| **G3** | 仅剥离并行会话未跟踪贴图/模型 | 去掉新资产，保留全部已跟踪 M 源码 | 把 `public/models/ph-industrial/`（整目录）与 6 张 `public/textures/ground/lunar_{macro,micro}_{albedo,normal,rough}.jpg` 临时 mv 到备份目录；其余不动 |
| **G4** | 纯 HEAD + 空资产 | 去掉全部工作树在途改动（M + ??），回到 `7f06adc` 干净树且资产目录为空 | `git stash push -u -m "PH6-IMPL-01-AB-G4-<ts>"`（含 `production/` 等未跟踪目录）→ 净树；再把 `public/` 下新增/放大资产临时移空。**跑完必 `git stash pop`** |

**可选第 5 组 G5（强烈建议追加，因果闭环）**：巨物化前基线 `23d71fb^`（=`256c1ac`）干净树 + 空资产。它能复现 647ms 历史绿基线，用来回答「巨物化本身是否就是根因」。因需切换 git 基线、与 5190 端口/dev server 生命周期耦合，脚本以 `--groups=G1,G2,G3,G4` 为默认，G5 作为**手动组**给出命令（`§3.4` 末），不计入 4 组默认交付。

**判读逻辑（预期，未实测）**：
- G1 慢、G2 慢、G3 快、G4 快 ⇒ 主因是**未跟踪新资产**（贴图上传 / 模型 GLB 解码）；(a) 预热清单以 G3 移走的资产为主。
- G1 慢、G2 慢、G3 慢、G4 快 ⇒ 主因是**已跟踪 M 源码**（巨物化后 `industrial_*.jpg` 放大 / 阴影 3072² / 布局）而非未跟踪资产。
- G1 慢、G2 快 ⇒ T5-04 相关（与 QA `:246` 证伪冲突，需复核组② 是否构造正确）。
- G4 仍慢 ⇒ 根因在 HEAD 已提交内容（巨物化 `23d71fb`），需 G5 复证。
- 四组都慢 ⇒ 环境 / 缓存态问题（H6），先排查 Edge GPUCache 与 dev server 单实例。

### 3.3 采集指标与探针（区分 shader 编译 vs 贴图上传）

`scripts/gate/m1-ab-one.mjs` 在 `openGame()` 返回后、`page.goto` **之前**用 `page.addInitScript` 注入探针（导航前生效，才能捕获首帧编译）：

| 指标 | 采集方式 | 用途 |
|---|---|---|
| `finishDt` / `wallDt` / `const` / `PASS\|FAIL` | 复刻 `e2e-m1.mjs:110-131`，读 `__cameraMode.finishedAt` | 主判据，与官方 e2e 同口径 |
| 长任务数 / 总时长 | `PerformanceObserver` `entryTypes:['longtask']`，过滤 `startTime ∈ [t0, finishedAt]` 且 `duration>50` | 量化主线程饥饿 |
| `compileShader` / `linkProgram` 次数 | hook `WebGL2RenderingContext.prototype`（去重回退 WebGL1） | **shader 编译**计数 |
| `texImage2D` / `texSubImage2D` / `texStorage2D` / `compressedTexImage2D` 次数 | 同上 hook | **贴图上传**计数 |
| 窗口增量 | 在按 V 前打 `mark0`、WALK 到达后打 `mark1`，取差值 | 只统计**过渡窗口内**新增，排除预热噪声 |
| `__r3info()` 的 `calls` / `triangles` / `textures` | `SceneCanvas.tsx:246-251` 现有探针 | 交叉校验场景规模 |

判据：
- 若「长任务总时长 ≈ finishDt−600」且 `compileShader/linkProgram` 增量显著 ⇒ **shader 编译主导** ⇒ (a) 主用 `gl.compileAsync`（§4.1 a2-①）。
- 若 `texImage2D/texSubImage2D` 增量显著、shader 计数平稳 ⇒ **贴图解码上传主导** ⇒ (a) 主用 `gl.initTexture` 预上传 + 资产侧 KTX2/Basis（归 PH6-ENG-01 / 资产会话，QA `:263` 不越界）。
- 两者都高 ⇒ 两条都要做。

### 3.4 一键执行命令

```bash
cd /e/earthgame

# 0) 冻结留档（由主理人完成；脚本会再自检一次）
git rev-parse HEAD
git status --short > .tmp/gate/m1-ab-<ts>/status-frozen.txt

# 1) 单实例 dev server（另开终端，保持运行）
npm run dev          # vite @ 127.0.0.1:5190, strictPort

# 2) 默认 4 组 × 3 次，热缓存档（记录表自动写 .tmp/gate/m1-ab-<ts>.md）
node scripts/gate/m1-ab.mjs

# 2') 冷缓存档（每组首轮前清 Edge GPU/ShaderCache；需 PowerShell 权限）
node scripts/gate/m1-ab.mjs --cold

# 2'') 只跑指定组 / 改轮次
node scripts/gate/m1-ab.mjs --groups=G1,G3 --runs=5

# 2''') 单组单次采集（诊断用，直接打印一行 JSON）
node scripts/gate/m1-ab-one.mjs

# 3) 可选 G5（巨物化前基线，手动）
#    git worktree add .tmp/gate/ab-g5 23d71fb^
#    ln -s "$(pwd)/node_modules" .tmp/gate/ab-g5/node_modules   # Git Bash: 或 mklink /J（Windows）
#    cd .tmp/gate/ab-g5 && npx vite --port 5190 --strictPort     # 先停主 server
#    node scripts/gate/m1-ab.mjs --groups=G1 --runs=3            # 在该干净树口径下复跑
#    收尾：停 server、git worktree remove .tmp/gate/ab-g5
```

冷缓存清理命令（`--cold` 档，脚本调用）：
```powershell
Get-Process msedge -ErrorAction SilentlyContinue | Where-Object { $_.Path -like '*Edge*' } | Stop-Process -Force
Remove-Item -Recurse -Force "$env:LOCALAPPDATA\Microsoft\Edge\User Data\Default\GPUCache" -ErrorAction SilentlyContinue
Remove-Item -Recurse -Force "$env:LOCALAPPDATA\Microsoft\Edge\User Data\ShaderCache" -ErrorAction SilentlyContinue
```

> **组配置可改**：4 组的剥离清单集中在 `scripts/gate/m1-ab-groups.json`（G2 五文件、G3 七项资产、G4 stash）。冻结后若工作树资产清单变化，**只改 JSON、不动脚本**；`m1-ab.mjs` 按 `ops` 声明式执行并 try/finally 还原。
> **脚本不自动管理 dev server**：启动前自检 5190 可达性，不可达即退出并提示 `npm run dev`；组间**不自动重启** server（避免复杂进程管理），记录表会显式标注这一潜在干扰，执行者应尽量手动重启以清 Vite/HMR 缓存。
> **本轮不执行以上任何命令**（P-5）。脚本仅落盘，待冻结后由主理人 / QA 执行。

### 3.5 记录表产物 `.tmp/gate/m1-ab-<ts>.md`

脚本自动生成，结构固定：

```markdown
# M1 受控 A/B 原始记录 — <ts>
- HEAD: <hash>  | git status: <附 status-frozen.txt>
- dev server: 127.0.0.1:5190 单实例  | Edge: 系统 Edge headless
- 每组 3 次取中位数；原始日志: .tmp/gate/m1-ab-<ts>/G<n>-r<m>.log

## 汇总表（4 组 × 3 次）
| 组 | 变量 | 轮次 | cache | finishDt | wallDt | const | 结果 | longtask 数 | longtask 总ms | compileShader | linkProgram | texImage2D | texSubImage2D | texStorage2D | 中位数 finishDt |
|----|------|------|-------|----------|--------|-------|------|-------------|---------------|---------------|-------------|------------|---------------|---------------|-----------------|
| G1 | 当前树 | 1 | hot |  |  | 600 |  |  |  |  |  |  |  |  |  |
| G1 | 当前树 | 2 | hot |  |  | 600 |  |  |  |  |  |  |  |  |  |
| G1 | 当前树 | 3 | hot |  |  | 600 |  |  |  |  |  |  |  |  |  |
| G2 | 剥离 T5-04 | 1..3 |  |  |  | 600 |  |  |  |  |  |  |  |  |  |
| G3 | 剥离未跟踪资产 | 1..3 |  |  |  | 600 |  |  |  |  |  |  |  |  |  |
| G4 | 纯 HEAD+空资产 | 1..3 |  |  |  | 600 |  |  |  |  |  |  |  |  |  |

## 判读（按 §3.2 判读逻辑填写，标注「实测」或「推断」）
## 预热清单候选（按 mark0→mark1 窗口内新增的材质/贴图，来自探针）
## 异常 / 噪声（模块 500、GLTF 404、Edge OOM 等单列，不计入中位数）
```

> 每轮原始 stdout 全量落 `.tmp/gate/m1-ab-<ts>/G<n>-r<m>.log`；异常轮（如 `.tmp/e2e-e2e-m1.log` 那种 `Failed to fetch dynamically imported module`）单列并从**中位数计算中剔除但保留在表内**，避免用噪声掩盖结论。

### 3.6 为什么必须受控（不复述 QA，只补方法论点）

- 649ms 绿跑与 1748ms 失败并存（§1.5）⇒ 结果对**资产载入顺序 / shader 缓存**敏感；不做缓存态标注的 3 次取中位数没有意义。
- 组② 若漏回退 `SoundBridge.tsx` 会产生模块 500，看起来像「T5-04 导致」，实为构造错误 ⇒ 组② 必须 5 文件全回退。
- 组③ 若 `lunar_*` / `ph-industrial` 根本未被 `src/` 引用（H4），「移走后仍慢」是**有效结论**（说明不是这些资产），不是构造失败 ⇒ 记录表要保留 `H4` 判读栏。
- `1748ms` 无原始日志（QA `:259`）⇒ 本 A/B 强制落原始 log，杜绝「只有文字记录」。

---

## §4 修法规格（精确到文件 / 函数 / 行号）

> 优先级：**(a) ≫ (b) > (c)**。**(a) 是唯一能让 M2 判据回绿的修复**（§2.2）；(b) 修机制与体感；(c) 仅体感。
> 以下 diff **本轮不落地**，供主理人冻结后派实施。

### 4.1 (a) 预编译 / 预上传，把长任务移出过渡窗口 ★主修复

#### a1 · 先采集「WALK 首帧懒加载资产清单」（诊断，A/B 阶段完成）

- 用 §3.3 探针在 `mark0`（按 V 前，对应 `e2e-m1.mjs:110`）与 `mark1`（WALK 到达，`:118` 之后）之间统计**新增**的 `compileShader` / `linkProgram` / `texImage2D` 调用；配合 `window.__r3scene`（`SceneCanvas.tsx:243`）遍历 `scene.traverse()` 收集 `Mesh.material[].map/normalMap/roughnessMap/...` 的 `uuid` 与 `image.src`。
- 产出「清单」写进 `.tmp/gate/m1-ab-<ts>.md` 的「预热清单候选」栏。**没有这份清单就不要写 a2 的硬编码预热**（否则重蹈 `e2e-m1.mjs:95-102` 预热失效的覆辙）。
- 同时验证 H2：对比「预热后、按 V 前」与「WALK 后」的材质集合，确认是否有材质**只在 WALK 生效后才首次进入渲染**。

#### a2 · 产品侧实现（落 `src/three/CameraModeController.tsx`，可碰文件）

在 `CameraModeController` 内新增一个「WALK 材质预热」`useEffect`，**在 ORBIT 阶段、进入 TRANSITION 之前**完成：

```
落点建议：CameraModeController.tsx:85 组件体内，紧跟现有 useThree 取值（:86-89）之后，
         新增一个独立 useEffect（放在计时 useEffect :105 之前）。
依赖：useThree((s) => s.scene) —— 当前 :86-87 只取了 camera / gl，需补一行取 scene。
```

要点（逐条对应 H3 的两种分支）：

1. **shader 编译移出窗口**：`await gl.compileAsync(scene, camera)`（three r0.186 `WebGLRenderer.compileAsync`，返回 Promise）。触发时机选在 `cameraMode === 'ORBIT'` 且「资产加载完成」之后：优先监听 drei `useProgress().active === false`（`SceneCanvas.tsx:84-90` 已用该 hook，可复用同一信号），或退化为「首帧渲染完成 + `requestIdleCallback` 空闲时段」。**不要**放在 TRANSITION 内（那正是要避开的窗口）。
2. **贴图上传移出窗口**：对 a1 清单里的 `THREE.Texture` 逐个调 `gl.initTexture(tex)`（或首次 `gl.render` 前确保 `tex.image` 已解码）；对 `src/three/rocket/rocketTextures.ts:27-47` 的 `TextureLoader` 缓存贴图尤其要覆盖（`industrial_*.jpg` 当前 M，单张 normal 834KB）。
3. **避免预热本身变成新长任务**：`compileAsync` 用 `await` 分批 + `requestIdleCallback` 切片；**禁止**同步 `gl.compile(scene, camera)` 全量编译。
4. **确保资产在 ORBIT 阶段已挂载**：若 a1 发现某些材质是「WALK 条件渲染 / `React.lazy` 之后才挂载」，需让它们在 ORBIT 阶段即挂载（`visible=false` 或 layers 控制），否则 `compileAsync` 遍历不到 —— 这条**可能触及 `src/three/SceneCanvas.tsx` 的 `<Canvas>` children 或 `src/three/LunaScene.tsx`**（均为被占用 / Spec-2 文件），见 §4.4 协调点。
5. **`finishedAt` 语义保持**：预编译只改变「长任务发生在哪个时间窗口」，绝不改 `finishedAt` 的写入方式（P-1）。

#### a3 · e2e 预热补强（辅助，**不得作为主修复**，需主理人批准）

- `scripts/e2e-m1.mjs:95-102` 的预热目前只跑状态机，未遍历 `__r3scene` 材质。可补一段「预热后遍历 scene 触发一次 `gl.compileAsync` / `initTexture`」，但：
  - 这属于**改测试脚本**（不改判据，但仍需批准）；
  - **P-4：不能靠改测试脚本让判据通过**——玩家侧没有 e2e 预热，产品侧 a2 才是真修复。测试预热只用于让 A/B 与门控更稳定。
- 本轮不动 `e2e-m1.mjs`。

#### a4 · 资产侧收敛（归 PH6-ENG-01 / 资产会话，QA `:263` 不越界）

- KTX2 / Basis 压缩、按需加载、`useGLTF.clear` + 引用计数（`PROGRESS.md §93.4`）；阴影 3072² 是否回退到 2048²（`§92:4539`）需与 art-director / engineering-lead 协调。本 Spec 只登记依赖，不写实现。

### 4.2 (b) 墙钟 + rAF 驱动的过渡收尾（混合式，保留 setTimeout 保底）★机制修复

**设计立场**：不删除 `setTimeout`（否则 rAF 停摆会卡死状态机，违背 `:103-104` 原注释的合理顾虑），而是**让状态门与插值共用同一墙钟时基**，由 `useFrame` 在收敛帧提前收尾，`setTimeout` 退化为保底。

改动集中在 `src/three/CameraModeController.tsx`：

1. `:17` import 增加 `useCallback`。
2. `:93-97` `timing` ref 扩充 `startedAt` / `settled`，新增幂等 `settle()`（见下方完整 diff）。
3. `:105-112` 计时 `useEffect`：进入 TRANSITION 时写 `startedAt` / 清 `finishedAt` / 清 `settled`；`setTimeout` 回调改为调 `settle()`，注释改为「保底」。
4. `:148` 插值 `interp.current.startedAt` 改用 `timing.current.startedAt`（同一时基）。
5. `:164-214` `useFrame` **最末尾**（DEV 探针写入之后）追加墙钟收敛判定，保证收敛帧仍以 `TRANSITION` 被 `e2e-m3.mjs` 逐帧采样（P4 风险，见 §6 R3）。

#### 完整 diff（供实施，本轮不落地）

```diff
--- a/src/three/CameraModeController.tsx
+++ b/src/three/CameraModeController.tsx
@@ -17,7 +17,7 @@
-import { useEffect, useRef } from 'react'
+import { useCallback, useEffect, useRef } from 'react'
@@ -91,10 +91,25 @@
-  /** 过渡完成时刻 / 最近一次复位姿态：与渲染帧解耦，避免 rAF 停摆干扰断言 */
-  const timing = useRef<{ finishedAt: number | null; restoredPose: CameraPose | null }>({
-    finishedAt: null,
-    restoredPose: null,
-  })
+  /**
+   * 过渡计时：startedAt 为 TRANSITION 起点墙钟；finishedAt 为状态门**真实关闭时刻**；
+   * settled 防止 rAF 收敛帧与 setTimeout 保底重复收尾。
+   * 注意：finishedAt 必须是真实 performance.now()，不得写成 startedAt+600 —— 判据
+   * 度量的是主线程真实可用度，伪造探针等于掩盖卡顿（PH6-IMPL-01 §2.2 禁止项 P-1）。
+   */
+  const timing = useRef<{
+    startedAt: number
+    finishedAt: number | null
+    restoredPose: CameraPose | null
+    settled: boolean
+  }>({ startedAt: 0, finishedAt: null, restoredPose: null, settled: false })
+
+  /** 幂等关闭状态门：rAF 收敛帧与 setTimeout 保底共用 */
+  const settle = useCallback(() => {
+    if (timing.current.settled) return
+    if (useGame.getState().cameraMode !== 'TRANSITION') return
+    timing.current.settled = true
+    timing.current.finishedAt = performance.now()
+    useGame.getState().finishCameraTransition()
+  }, [])
@@ -103,15 +118,20 @@
-  // 600ms 过渡计时：用 setTimeout 而非 rAF 累加 —— 重场景首帧 shader 编译会让
-  // rAF 停摆数秒，把 600ms 拖成 5s；定时器与渲染帧率解耦，过渡语义才成立。
+  // 600ms 过渡计时（混合式）：
+  // · 主路径：下方 useFrame 按 performance.now() 墙钟 elapsed>=600，在收敛帧关闭状态门，
+  //   使「状态门」与「插值」共用同一时基，消除 :150-159 承认的收尾跳变；
+  // · 保底：rAF 长时间停摆（后台标签 / GPU 挂起）时仍能脱离 TRANSITION，
+  //   避免状态机卡死（原设计顾虑仍成立，故不删 setTimeout）。
+  // 两者都只记录「实际关闭时刻」墙钟，不伪造 finishedAt（禁止项 P-1）。
   useEffect(() => {
     if (cameraMode !== 'TRANSITION') return
+    timing.current.startedAt = performance.now()
+    timing.current.finishedAt = null
+    timing.current.settled = false
     const id = window.setTimeout(() => {
-      timing.current.finishedAt = performance.now()
-      useGame.getState().finishCameraTransition()
+      settle()
     }, CAMERA_TRANSITION_MS)
     return () => window.clearTimeout(id)
-  }, [cameraMode, transitionTo])
+  }, [cameraMode, transitionTo, settle])
@@ -145,7 +165,7 @@
-    interp.current = {
-      active: true, startedAt: performance.now(), from, to, source, t: 0, eased: 0,
-    }
+    interp.current = {
+      active: true, startedAt: timing.current.startedAt || performance.now(),
+      from, to, source, t: 0, eased: 0,
+    }
@@ -211,6 +231,16 @@
         interp: ip
           ? { /* …原样… */ }
           : IDLE_INTERP,
       }
     }
+
+    // 墙钟收敛：rAF 恢复后的第一帧即关闭状态门，不再等可能被长任务饿死的独立
+    // setTimeout。elapsed 用 performance.now() 而非帧累加，停摆期间墙钟照走，
+    // 恢复首帧 raw 直接到 1、插值已在同帧对齐到 to。
+    // 放在探针写入**之后**：保证本帧仍以 TRANSITION 被 e2e-m3 逐帧采样（P4/P5）。
+    if (
+      s.cameraMode === 'TRANSITION' &&
+      !timing.current.settled &&
+      performance.now() - timing.current.startedAt >= CAMERA_TRANSITION_MS
+    ) {
+      settle()
+    }
   })
```

> **`useStore.ts` 零改动**：`CAMERA_TRANSITION_MS=600`（`:113`）、`finishCameraTransition()`（`:751-759`）、`enterWalk/exitWalk`（`:715-734`）全部保持不变 ⇒ **不触碰文件锁**，team-lead 硬约束里「待并行会话提交后由主理人补一行」的场景**不存在**，无需补任何行。
> **再次强调（§2.2）**：以上 (b) 改完后，若主线程仍被阻塞 1.6s，`finishDt` 仍 ≈1600ms。**(b) 不解决判据，(a) 才解决。**

### 4.3 (c)「过渡中」视觉反馈（仅体感，不得替代 (a)(b)）

- 建议落点：`src/ui/CameraModeLayer.tsx`（模式徽标，`e2e-m1.mjs:105` 读 `[data-testid="camera-mode"]`）在 `cameraMode==='TRANSITION'` 时给徽标加过渡态文案 / 进度条，让玩家在长任务冻结期间有反馈。
- 该文件**不在本 Spec 可碰范围**（team-lead 限定 `CameraModeController.tsx` + 新建脚本），落点由主理人指定；本轮不动。
- **硬约束（QA `:264`）**：只改善体感，**不解除判据失败**，不得作为 (a)(b) 的替代方案。

### 4.4 文件锁与跨 Spec 协调点

| 文件 | 状态 | 本 Spec 处理 |
|---|---|---|
| `src/store/useStore.ts` | **M，并行会话占用** | **完全不碰**；(b) 不需要改其中任何一行/常量 |
| `src/game/*` | M，并行会话占用 | 不碰 |
| `src/three/SceneCanvas.tsx` | M，**Spec-2 范围** | 不碰。若 a2-4 需要改 `<Canvas>` children 挂载时机 / `onCreated`（`:236-258`）加 `compileAsync`，属**跨 Spec 协调点**，交主理人裁决后由 Spec-2 落地 |
| `src/three/LunaScene.tsx` / `LunaBaseExternal.tsx` / `LunaTerrain.tsx` / `lunaBaseLayout.ts` / `Models.tsx` | M，并行会话占用 | 不碰；a4 资产侧收敛归 PH6-ENG-01 / 资产会话 |
| `scripts/regression.mjs` | **Spec-3 范围** | 不碰 |
| `scripts/e2e-m1.mjs` | 现有脚本 | 判据 `:124-131` 一字不改；a3 预热补强需主理人批准，本轮不动 |
| `src/three/camera/walkTransition.ts` | 干净 | 只读复用 `easeInOutQuad`（`:53-56`），**不改** |
| `src/three/CameraModeController.tsx` | 干净、可碰 | (a2) 预编译 + (b) 计时的唯一源码落点（本轮不实施） |
| `scripts/gate/*` | **新建** | A/B 脚本（本轮新建，见 §8） |

---

## §5 验收契约

**前置**：工作树冻结、dev server 5190 单实例、按 §3 A/B 定位到根因并落地 (a)（+ (b)）、`useStore.ts` 等被占用文件已由并行会话提交/协调完毕。

| # | 契约 | 命令 / 判据 |  blocking |
|---|---|---|---|
| V1 | **M2 连续 3 次 PASS 且中位数 ≤900ms** | `node scripts/e2e-m1.mjs` × 3；每次 `finishDt<=1000` 且 `transitionMs===600`；3 次 `finishDt` 中位数 ≤900ms（回到历史余量区间 QA `:265`） | **P0** |
| V2 | 计时牵动的回归全绿 | `node scripts/e2e-m2.mjs` / `e2e-m3.mjs` / `e2e-t4-10.mjs` / `e2e-n15.mjs` / `e2e-loop.mjs` 全 PASS | **P0** |
| V3 | `e2e-m3` 逐帧曲线专项 | P4（`:196-198` 单调 + `easeInOutQuad` + `easedMin<0.35 && easedMax>0.65`）、P5（`:202` WALK 首帧==插值终点）、P9（`:239` 退出过渡插值）、P11（`:276-278`）不得回退 | **P0**（见 §6 R3） |
| V4 | M1 其余断言 | M7 零位移（`:190-194`）、M8 pose 复位（`:158-162`）、M4/M9/M10/E1 全 PASS | **P0** |
| V5 | 类型检查 | `npx tsc -b` 0 错 | **P0** |
| V6 | 构建 | `npm run build` 通过（`package.json:8` = `tsc -b && vite build`） | **P0** |
| V7 | 冷启动不劣化 | (a) 预编译可能拉长冷启动（QA `:266` / T6-06 B1），需量测首帧时间并与基线对比，不得显著回退 | P1 |
| V8 | 真人复核 | T8-04 C1/C10 无「按 V 没反应」（QA `:265`、`:284`） | P1 |

> V1 的「中位数 ≤900ms」比判据 `<=1000` 更严，是 QA 要求的「回到历史余量区间」，不是放宽。

---

## §6 改计时机制的回归风险面与回滚点

### 6.1 风险面（逐条对应到断言 / 文件）

| ID | 风险 | 触发条件 | 受影响的断言 / 文件 | 缓解 |
|---|---|---|---|---|
| **R1** | **纯 rAF 驱动会让状态门依赖渲染帧**：rAF 长停摆（后台标签 / GPU 挂起）时 `elapsed` 无帧推进 ⇒ 卡死在 TRANSITION | 删掉 `setTimeout` | M2 / M4 / M6 / M7 / M10 全部（等不到 WALK/ORBIT） | §4.2 **混合式**：保留 `setTimeout(CAMERA_TRANSITION_MS)` 保底，`settled` 幂等去重 |
| **R2** | **收敛帧 `mode` 提前变 WALK** ⇒ `e2e-m3.mjs` 逐帧采样把最后一帧排除，`easedMax` 可能 <0.65 | `settle()` 放在 `useFrame` 探针写入之前 | `e2e-m3.mjs:196-198` P4 | §4.2 把收敛判定放在 `useFrame` **最末尾**、`__cameraMode` 写入之后；收敛帧仍以 TRANSITION 被采样 |
| **R3** | **状态门与插值时基统一后，收尾 cleanup 行为变化**：`CameraModeController.tsx:150-159` 的 `if (ip && ip.t<1)` 对齐可能提前/延后一帧 | 改 `:148` `startedAt` 来源 | `e2e-m3.mjs:202` P5（WALK 首帧 == 插值终点）、`:239` P9、`e2e-m1.mjs:158-162` M8 | 收敛帧 `raw=clamp(elapsed/600)=1` 已把相机写到 `to`；cleanup 仅在 `t<1` 时补对齐；跑 V3 全量回归 |
| **R4** | **M7「TRANSITION 期间按 W 位移为 0」采样窗口漂移**：`e2e-m1.mjs:172-186` 在单次 `evaluate` 内用 `await requestAnimationFrame` 推进一帧；rAF 停摆时该 await 变慢 | 主线程阻塞 | `e2e-m1.mjs:190-194` M7 | M7 读 `owner==='none'` 与 `local` 位移，不依赖具体帧数；阻塞期 `owner` 仍 `none`（`useStore.ts:140`），语义成立。仍须 V4 实测 |
| **R5** | **`finishedAt` 被误改成「计划完成时刻」** ⇒ 判据假绿、掩盖真实卡顿 | 实施者自作聪明 | 判据语义、D2-1 | 禁止项 P-1；diff 明确注释；code review 检查 `:108` / `settle()` 内必须为 `performance.now()` |
| **R6** | **(a) 预编译拉长冷启动 / 本身成为新长任务** | 同步 `gl.compile` 全量、或预热放在 TRANSITION 内 | T6-06 B1、V7、M2 反被拖慢 | 用 `compileAsync` + `requestIdleCallback` 切片；预热只在 ORBIT 阶段；量测 V7 |
| **R7** | **预热清单不全**（懒加载资产在预热后才挂载）⇒ (a) 无效、`finishDt` 仍爆表 | 未做 a1 采集就硬编码预热 | V1 | a1 必须先跑 A/B 探针产出清单（§4.1）；复现 `e2e-m1.mjs:95-102` 预热失效的教训 |
| **R8** | **`lunar_*` / `ph-industrial` 尚未被 `src/` 引用**（H4）⇒ 组③ 移走资产无效果，误判「资产无关」 | 并行会话在途 | A/B 判读 | §3.2 / §3.6 判读栏保留 H4；结合 `texImage2D` 计数与 `__r3info().textures` 交叉校验 |
| **R9** | **组② 漏回退 `SoundBridge.tsx`** ⇒ 模块 500、`Failed to fetch dynamically imported module`（见 `.tmp/e2e-e2e-m1.log`）⇒ 组② 数据作废 | A/B 构造 | A/B 有效性 | §1.4 / §3.2：组② 必须 5 文件全回退；记录表把 500 轮单列剔除 |
| **R10** | **`useStore.ts` 并行会话提交后与 (b) 冲突** | 并行会话改了 `finishCameraTransition` / 常量 | 编译 / 状态机 | (b) 不改 `useStore.ts` 任何一行；只需保证 `finishCameraTransition()` 幂等语义不变（当前 `:753` 已有 `if (cameraMode!=='TRANSITION') return`） |

### 6.2 回滚点

| 层级 | 回滚对象 | 回滚方式 | 粒度 |
|---|---|---|---|
| **B0（最细）** | (b) 计时机制 | 仅 revert `src/three/CameraModeController.tsx` 的 §4.2 diff，恢复 `:103-112` 原 `setTimeout` + `:148` 原 `startedAt: performance.now()` + 移除 `useFrame` 收敛块 | 单文件，不影响 (a) |
| **B1** | (a) 预编译 | 移除 `CameraModeController.tsx` 新增的预热 `useEffect` 与 `useThree((s)=>s.scene)` 行 | 单文件 |
| **B2** | (c) 视觉反馈 | revert `CameraModeLayer.tsx` 的过渡态样式 | 单文件 |
| **B3** | A/B 脚本 | 删除 `scripts/gate/*`（纯新建，无引用）；`.tmp/gate/` 为日志留档，可保留 | 目录级 |
| **B4（整体）** | 冻结 commit | 若 (a)+(b) 联合回归 V1–V6 任一不过，`git revert` 冻结后的实施 commit（**不 `reset --hard`**，保留并行会话工作） | commit 级 |
| **B5（判据）** | **禁止** | 任何情况下不得回滚 / 修改判据（`e2e-m1.mjs:124-131`、`useStore.ts:113`、`PLAYER_VIEW_SPEC.md:112/185/240`） | — |

**回滚触发条件**：V1 连续 3 次未达中位数 ≤900ms，或 V2/V3/V4 任一断言回退，或 V5/V6 报错 ⇒ 先 B0/B1 分步回退定位，再决定 B4；**不允许**以「放宽判据」收场（B5 禁止）。

---

## §7 假设清单（严禁写成实测）

| ID | 假设 / 推断 | 依据 | 状态 | 由谁 / 何时证实 |
|---|---|---|---|---|
| H1 | 巨物化 22 件资产 / 3072² 阴影是长任务主要来源 | §92 + 历史 905–913ms→1620–2257ms 相关 | **强相关推断，非因果实测** | A/B G4 / 可选 G5 |
| H2 | 预热失效因「懒加载资产在预热之后才进入」 | `e2e-m1.mjs:95-102` 预热存在但无效（事实）；原因推断 | **推断** | A/B a1 探针（mark0/mark1 材质集合对比） |
| H3 | 长任务中 shader 编译 vs 贴图上传的占比 | 二者皆可能（TextureLoader `:27-47`、工业贴图放大、模型放大） | **完全未测** | A/B `compileShader/linkProgram` vs `tex*` 计数 |
| H4 | `lunar_*` / `ph-industrial` 已被运行时加载 | `src/` 未检索到直接字符串引用（Grep 结果）；可能通过拼接路径或未接入 | **未证实** | A/B G3 + `texImage2D` 计数 + `__r3info().textures` |
| H5 | `compileAsync` / `initTexture` 在 headless ANGLE d3d11 下能移出关键路径 | three r0.186 API 语义 | **设计预期** | 实施后 V1 + V7 实测 |
| H6 | 系统级 Edge GPU/ShaderCache 跨 launch 复用是 649ms/1748ms 分歧来源之一 | QA `:249`「缓存状态高度敏感」 | **推断** | A/B `--cold` 档对比 |
| H7 | (b) 单独无法让判据通过 | `finishDt` 为墙钟差值（代码事实） | **确定性逻辑推导（非假设）** | 无需实测；若实测反驳，先复核探针语义 |
| H8 | A/B 4 组的隔离结果 | — | **完全未跑** | 冻结后由主理人 / QA 执行 §3.4 |

> 给主理人的报告里，凡引用 H1–H6/H8 一律带「假设 / 推断 / 未实测」字样；H7 可标「代码推导」。

---

## §8 产物清单与交接

| 产物 | 路径 | 类型 | 说明 |
|---|---|---|---|
| 主 Spec（本文） | `production/polish/specs/PH6-IMPL-01-m1-timing.md` | 新建 | 规格 + A/B 方案 + diff + 验收 + 风险 |
| A/B 驱动脚本 | `scripts/gate/m1-ab.mjs` | **新建** | 4 组 × 3 次、临时移出/还原、中位数、写记录表 |
| A/B 单次采集 | `scripts/gate/m1-ab-one.mjs` | **新建** | 复用 `openGame`、注入 longtask/shader/texture 探针、复刻 M2 计时 |
| A/B 组配置 | `scripts/gate/m1-ab-groups.json` | **新建** | 4 组声明式 ops（含 G2 五文件、G3 资产清单、G4 stash） |
| A/B 记录表 | `.tmp/gate/m1-ab-<ts>.md` | 运行时生成 | **本轮未生成**（不跑 A/B） |
| 原始日志 | `.tmp/gate/m1-ab-<ts>/G<n>-r<m>.log` | 运行时生成 | **本轮未生成** |

**本轮实际改动范围**：仅新建上述 4 个文件 + 3 个空目录（`production/polish/specs/`、`scripts/gate/`、`.tmp/gate/`）。**未编辑任何现有源码 / 现有脚本 / 判据 / 文档；未 git add / commit；未跑 e2e；未启动 dev server。**

**是否触及被占用文件**：**否**。`useStore.ts` / `src/game/*` / `SceneCanvas.tsx` / `regression.mjs` / `LunaScene.tsx` 等全部只读；`CameraModeController.tsx` 只读（diff 仅写在 Spec 里，未落盘）；`e2e-m1.mjs` 只读。

**待主理人决策点**：
1. 是否批准 a2-4 需要动 `SceneCanvas.tsx`（Spec-2 范围）的跨 Spec 协调（§4.4）。
2. 是否批准 a3 改 `e2e-m1.mjs:95-102` 预热（辅助，非主修复）。
3. 是否追加可选 G5（巨物化前基线）做因果闭环（§3.2）。
4. (a)/(b) 实施顺序与派活对象（建议先 A/B → a1 清单 → a2 → b → V1–V6）。
5. §2.2 的关键澄清需同步给 engineering-lead / quality-lead，避免有人把 (b) 当成「判据修复」而跳过 (a)。

---

## 附：证据索引（便于复核）

- 判据：`scripts/e2e-m1.mjs:124-131`；预热：`:95-102`；t0/finishDt：`:110-122`；M7：`:169-196`；M8：`:154-162`
- 计时：`src/three/CameraModeController.tsx:103-112`（setTimeout）、`:108`（finishedAt）、`:164-183`（useFrame 插值）、`:167`（墙钟 raw）、`:199-201`（探针）、`:150-159`（收尾）、`:217-233`（pose）
- 状态机：`src/store/useStore.ts:113`（常量）、`:715-734`（enterWalk/exitWalk）、`:751-759`（finishCameraTransition）、`:140`（TRANSITION→owner=none）
- 插值工具：`src/three/camera/walkTransition.ts:34-39`（register）、`:42-50`（getWalkEntry）、`:53-56`（easeInOutQuad）
- 渲染/探针：`src/three/SceneCanvas.tsx:84-90`（useProgress）、`:236-258`（onCreated）、`:243-251`（__r3scene/__r3info）、`:264`（Controller 挂载）
- 贴图：`src/three/rocket/rocketTextures.ts:27-47`（TextureLoader + cache）、`:124-125`（industrial 引用）
- 采集库：`scripts/lib/capture.mjs:24`（EDGE）、`:31`（BASE_URL）、`:36-44`（GPU_ARGS）、`:60-75`（killStaleEdge）、`:81-86`（openGame / chromium.launch）
- 配置：`vite.config.ts:8-12`（5190 strictPort）、`package.json:8`（build）
- 规格/历史：`PLAYER_VIEW_SPEC.md:112/185/240`；`PROGRESS.md §92:4485-4540`、`§94:4638-4691`；`PH6-QA-01-playtest-and-gate.md:235-272`；`总览:413`
- 提交：`23d71fb`（巨物化）、`9337b22`（T5-04）、`7f06adc`（HEAD）
- 日志：`.tmp/iso-e2e-m1.log:4`（649ms PASS）、`.tmp/e2e-m1-run-2145.log`（历史绿）、`.tmp/e2e-e2e-m1.log`（模块 500 噪声样例）
