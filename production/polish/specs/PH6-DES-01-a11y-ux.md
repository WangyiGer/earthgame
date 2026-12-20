# PH6-DES-01 · 可访问性 Standard 档 UX 规格 与 三视图曝光往返归位 e2e 用例设计

> **阶段**：Phase 6 · D4 设计线（与 PH6-ART-01 同轮） ｜ **执行人**：design-strategist · 文策渊
> **工作目录**：`<old-workspace>` ｜ **Output Path**：`production/polish/specs/PH6-DES-01-a11y-ux.md`
> **任务来源**：team-lead 下发 PH6-DES-01（P1），承接 art-director 在 PH6-ART-01 §3.3 / §4.3 提出、A 方案遗漏的两项；`PH6-PHASE6-gate-review.md` L92 已登记本文件为设计线交付物。
> **本轮性质**：**只读 + 出规格**。除本文件与 `specs/` 目录外零写入；未改任何源码 / 脚本 / 组件 / e2e；未碰 `src/game/*`、`src/three/*`、`src/store/*`、`App.tsx`、`SceneCanvas.tsx`；未 git add/commit；未启动 dev server；未跑 e2e；未与其他 worker 直连。
> **证据口径**：`实测代码` = 本轮 Read/Grep 直接读到的文件行；`文档引用` = 引自既有文档并注明出处；`建议值` = 本规格提出、**未经实测、需用户/主理人拍板**。三者全篇显式区分，不臆造实测数据、不臆造用户偏好。

---

## 0. 结论摘要（给主理人）

1. **Standard 档判定与特性矩阵照单全收，不另写一套分级**。本规格 §1 逐节引用 `PH6-ART-01-asset-audit-a11y.md` §4.1（分级定义）、§4.2（特性矩阵）、§4.3（推荐 Standard + P0 六项 + 契约要求），§2 只做「交互入口 / 持久化 / 默认值 / HUD 层级 / 自动断言 vs 人工验收」的展开。既不改档位判定，也不改矩阵结论。
2. **§4.3 的 P0 六项已逐项展开为可交付 UX 规格**（§2.2–§2.7），并给出关键状态色（青 / 橙黑 / 红 / 绿）的形状与文字冗余具体映射（§2.8）、汇总矩阵（§2.9）。每项都标了「可自动断言」与「必须人工验收」的边界。
3. **三视图曝光往返归位用例已写成可交付 QA 的规格**（§3），本轮**不实现 e2e 脚本**。含用例 ID、前置状态、10 步 + 复轮操作序列、最小 DEV 探针规格与挂载点、断言清单（含容差与「往返无残留」）、与 `e2e-m3` P12/P13 的边界表。
4. **发现一处必须上报的跨文档数值漂移（P0 待裁决）**：art-director §3.3 表与 `PROGRESS.md §84` L4084–4085 记站内目标 **0.85**，但 `src/three/StationInterior.tsx:158` 代码实测为 **1.05**，代码注释 L156–157 明写「0.85 又把重工业深色金属压成纯黑……取 1.05」。**这不是推翻 §3.3 的语义结论**，而是它「无单一真相源」风险的实证后果。因此 §3/§4 的断言与常量表**一律用符号引用，不硬编码站内字面值**，并把权威值裁决列为阻塞项（§7 R1）。
5. **架构建议只出规格**（§4）：`src/three/exposurePresets.ts` 常量表 + 视图切换统一写入守卫，含「为什么不改灯组」「为什么不引入第四套曝光值」，并标明属 **engineering-lead 实施范围**。
6. **UX 契约引用点已定位到 `PLAYER_VIEW_SPEC.md` 的具体节/行**（§5），特别处理了 §9.2「不再新建第三份规格文档」的红线——明确本文是**横切可访问性规格**，与玩家视角规格是引用关系而非并列权威。
7. **验证驱动**（§6）：每项规格都配「先测后写」判据，即用例先存在并跑出 RED，再实现转 GREEN；人工验收项先定义检查表再执行。全篇建议值清单见 §6.3。

**待用户/主理人拍板（详见 §7）**：R1 站内曝光权威值；R5 持久化方案 A/B；R6 设置面板挂载点；R7 用例是否纳入发布门 P0/P1。用户始终掌舵，本规格不擅自定稿。

---

## 1. 契约与证据基线

### 1.1 引用 art-director §4（唯一分级来源，不另写一套）

> 本规格遵守 `PH6-ART-01` §4.3 L249 的**契约要求**：「UX 规格（`PLAYER_VIEW_SPEC.md` / 后续 UX 文档）须显式引用本分级『Standard』及其特性矩阵，避免 UX 与可访问性各写一套。」

**§4.1 分级定义（L219–223，逐字引用）**

- **Basic**：不引入可访问性专属 UI，仅保证不依赖单一感官通道、关键交互键盘可达、系统 reduced-motion 生效。
- **Standard（推荐）**：在 Basic 上，提供**用户可调**的文本缩放、色觉冗余编码、静音/音量分级、键位重映射、字幕可读性；满足 WCAG 2.2 AA 主要项。
- **Comprehensive**：逐项动效强度、逐通道音量、说话人/音效字幕、单手与替代输入、手柄全映射、完整读屏与焦点管理、光敏性癫痫安全（无 >3Hz 闪烁）。

**§4.2 特性矩阵（L227–235，转录。`项目现状` 列为 art-director 本轮实证，本规格不改）**

| 维度 | Basic | Standard | Comprehensive | 项目现状（art-director §4.2） |
|---|---|---|---|---|
| 色觉 | 无颜色单通道依赖 | 关键状态加图标/文字/形状冗余 | 可选色觉滤镜 + 全量冗余 + 对比度校验 | ❌ 缺失。青 `#7fd8ef` / 橙黑警示 / 红危险 / 绿资源，无图标或文字冗余；无色盲模式、无 `prefers-contrast` |
| 文字可读性 | 固定字号 ≥12px | 用户可调缩放 100/125/150% + 高对比背景 | 全局字号/行距/字重可调 + 面板不裁切 + 读屏全标注 | ⚠️ 部分。`PauseOverlay.tsx` L45–49 `text-[10px]`/`text-[11px]`；`index.css` L598–605 响应式缩放**非用户可调** |
| 动效敏感度 | 尊重系统 reduced-motion | 项目内开关 + 覆盖相机晃动/白闪/扫描线/呼吸动画 | 逐项强度滑杆 + 无 >3Hz 闪烁 | ✅ 基本具备（Standard 级）。`index.css` L238 / L571 两处 `@media (prefers-reduced-motion: reduce)`；`AnimatedNumber.tsx` L52、`tween.ts` L29 `matchMedia`。缺项目内独立开关；白闪 / 3D 相机晃动 / 警示灯闪烁未纳入 |
| 音量 / 静音 | 全局静音 | 主音量分级 + 分通道（UI/环境/预警/语音） | 逐 SoundId 音量 + 响度归一化 + 音频描述 | ⚠️ 部分（Basic+）。`PauseOverlay.tsx` L51–59 二值静音；无音量滑块、无分通道、无持久化 |
| 键位可改 | 至少方向键替代 | 全动作重映射 + 持久化 + 冲突检测 + 恢复默认 | 多套预设 + 单手/替代输入 + 手柄全映射 | ❌ 缺失。`FirstPersonController.tsx` L321–424 硬编码 `e.code`；WASD 有方向键替代（部分达 Basic），C/E/F/Space 无替代 |
| 字幕 / 文本替代 | 关键语音有字幕 | 全部叙事文本可调字号/背景不透明度/位置 | 说话人标识 + 音效字幕 + 多语言 | ⚠️ 部分。四处「阶段字幕」是叙事字幕；无字号/背景/位置设置。✅ 亮点 `InteractPrompt.tsx` L26 `aria-live="polite"` |
| 语义化 / 焦点 / 读屏 | 关键交互键盘可达 | role/aria 全量 + 焦点可见 + Tab 顺序 | 完整 WCAG 2.2 AA | ⚠️ 部分。有零散 role/aria；**Canvas 内 3D 交互无 DOM 对应物**；未见统一焦点可见样式 |

**§4.3 推荐档位 Standard 与 P0 六项（L237–249，逐字引用编号与标题）**

> 理由（摘要）：已自发具备 reduced-motion、二值静音、零散 aria 与 `aria-live`，**选 Basic 是能力倒退**；色觉、文字缩放、键位重映射、音量分级四类系统性缺失且 Canvas 3D 交互无 DOM 替代，**够不上 Comprehensive**。Standard 是「发布前最低可接受且补得起」的档位。分两阶段：发布前落实 P0 六项，Comprehensive 列入后续版本。

| P0 | art-director §4.3 原文要点 |
|---|---|
| **P0-1 色觉** | 给资源告警 / 危险 / 建造状态三类状态色补形状或文字冗余（如 ▲ /「警告」字样），不再单靠颜色 |
| **P0-2 文字** | HUD 10–11px 抬到 ≥12px，或提供文本缩放 100/125/150%（zustand 持久化） |
| **P0-3 键位** | 把 `e.code` 抽成可配置 `keyBindings` 表 + 持久化 + 冲突检测，至少覆盖 `W/A/S/D/Space/C/E/F` |
| **P0-4 音量** | `PauseOverlay` 加主音量分级（0/25/50/75/100）与分通道（UI / 环境 / 预警） |
| **P0-5 动效** | 把 reduced-motion 覆盖扩到白闪、相机晃动、警示灯闪烁，并加项目内独立开关 |
| **P0-6 字幕** | 加不透明背景与字号选项；3D 交互提示（现走 `aria-live`）保留并补焦点管理 |

**本规格的展开原则**：档位、维度、特性矩阵、P0 编号与推荐档位**全部原样引用**；新增内容仅限「怎么交互、存哪里、默认什么、盖在哪层、怎么验」。Comprehensive 各项（逐项动效强度 / 逐 SoundId 音量 / 说话人与音效字幕 / 单手与替代输入 / 手柄全映射 / 完整读屏 / >3Hz 光敏性安全）**一律押后**，与 `PLAYER_VIEW_SPEC.md` §9.5 的押后口径一致，不提前、不排期。

### 1.2 本轮复核的实现侧事实（`实测代码`）

| # | 位置 | 事实 |
|---|---|---|
| F1 | `src/store/useStore.ts:45,46` | `SAVE_KEY='earthgame-save-v2'`；`LEGACY_SAVE_KEYS=['earthgame-save-v1']`。**手写 localStorage 存档，非 zustand `persist` 中间件** |
| F2 | `src/store/useStore.ts:233–258` | `loadInitial()` 读档合并；`Cinematic` 注释 L55 明写「UI 状态，不进存档」 |
| F3 | `src/store/useStore.ts:525–547` | `save()` 用**字段白名单**序列化（设施/资源/科技/章节等），**不含任何 UI 或设置字段** |
| F4 | `src/store/useStore.ts:550–556` | `reset()` 会 `removeItem(SAVE_KEY)` 与旧档 key |
| F5 | `src/store/useStore.ts:62` | `View = 'game' \| 'showroom' \| 'nasa' \| 'station'`；`setView` 定义 L312 / 实现 L573 |
| F6 | `src/App.tsx:111–145` | `view` 是**三元条件渲染**，每个分支有**独立的 `<SceneCanvas>`**（`game`×luna/earth、`showroom`、`nasa`、`station`；地球分支带 `key="earth"`） |
| F7 | `src/App.tsx:170–179` | 跨场景常驻组件区（`TravelOverlay` / `ElevatorRideHUD` / `SceneTransitionOverlay` / `PauseOverlay` / `OfflineReportOverlay` / `DangerVignette` / `ModeFadeOverlay`） |
| F8 | `src/three/SceneCanvas.tsx:237` | `onCreated` 内 `gl.toneMappingExposure = 1.18`（**每次 Canvas 创建时**写入） |
| F9 | `src/three/SceneCanvas.tsx:242–257` | `if (import.meta.env.DEV)` 块持有 `gl`，已挂 `__r3scene` / `__r3camera` / `__r3info` / `__project`；注释 L241 说明生产包内整块被摇掉 |
| F10 | `src/three/SceneCanvas.tsx:246–251` | `__r3info()` 返回 `{ calls, triangles, geometries, textures }`，**不含 `toneMappingExposure`** |
| F11 | `src/three/studio/StudioEnvironment.tsx:26–31` | `save prev → 0.78 → cleanup restore prev`；**注释 L13 写「压到 0.86」** |
| F12 | `src/three/studio/StudioLights.tsx:8` | 注释「曝光由 StudioEnvironment 压到 **0.86**」 |
| F13 | `src/three/StationInterior.tsx:152–159` | `StationExposure` 用 `useLayoutEffect`：`save prev → **1.05** → cleanup restore prev`；注释 L156–157 明写「0.85 又把重工业深色金属压成纯黑……取 1.05」 |
| F14 | `src/three/ModelShowroom.tsx:15,146` | **只有 `ModelShowroom` 引用 `StudioEnvironment`**；`NasaShowroom` 不引用 → `view='nasa'` 不套 0.78 |
| F15 | `src/ui/PauseOverlay.tsx:16` | 仅 `started && gameState==='PAUSED' && view∈{game,station}` 时渲染 → **showroom/nasa 下无暂停层** |
| F16 | `src/ui/PauseOverlay.tsx:34–41` | 根节点 `role="button" tabIndex={0} onClick={resume}`；`onKeyDown` 的 Enter/Space 也会 `resume()` |
| F17 | `src/ui/PauseOverlay.tsx:51–59` | 二值静音按钮用 `e.stopPropagation()` 规避 F16 的冒泡 |
| F18 | `src/ui/InteractPrompt.tsx:26,36–41,48` | `aria-live="polite"`；`E`/`!` 字符 + 绿 `#7cffb2` / 橙 `#ffd9a0` 背景；`text-[10px]`/`[11px]`/`[12px]` |
| F19 | `src/audio/sound.ts:224,357,399–408,594` | `MASTER_LEVEL=0.6`（线性增益）；`runtime.master`；`setAudioMuted` 用 `setTargetAtTime(muted?0:MASTER_LEVEL, …, 0.05)`；**已有 `runtime.buses?.[spec.bus]` 分通道概念**；`audioSnapshot()` 已导出（L698） |
| F20 | `src/three/FirstPersonController.tsx:321–424` | `e.code` 硬编码：`KeyW/A/S/D`、`ArrowUp/Down/Left/Right`、`Space`、`KeyC`、`KeyE`、`KeyF`、`ShiftLeft/Right`、`ControlLeft/Right`；`keys.current` 为 `Set<string>`；`preventDefault` 白名单 L324 |
| F21 | `scripts/e2e-m3.mjs:284–356` | P12 站内 WALK body 类；P13/P13b 全息台 `data-walk-hide` 隐藏与恢复；P14 按 E 退回 ORBIT。均**不读 renderer 曝光** |
| F22 | `scripts/e2e-m3.mjs:31,148,374–377` | `probe()` 读 `window.__cameraMode`；等待 `__r3info().calls>0`；`s.close()` 有 8s 超时兜底 |
| F23 | `scripts/lib/capture.mjs:31,81–86,308–312` | `BASE_URL='http://127.0.0.1:5190/?nolock&capture'`；`openGame()` 返回 `page/errors/dir/sleep/snapshot/waitFor/shot/close`；系统 Edge headless |
| F24 | `src/ui/*` z-index | `StartScreen z-[100]` > `CameraModeLayer` 右下 `z-[95]` > `WalkReticle z-[92]` > `CameraModeLayer` 徽标 `z-[90]` > `PauseOverlay z-[80]` > `SceneTransitionOverlay`/`OfflineReportOverlay z-[70]` > `ElevatorRideHUD z-[60]` > `ResourceFloaters z-[30]` |
| F25 | `src/ui/StartScreen.tsx` | Grep「设置/选项/可访问/音量/键位/字幕/Settings」**无命中** → 标题屏无设置入口 |
| F26 | `PLAYER_VIEW_SPEC.md:170–173` | M3 的「纯 CSS 显隐、组件树不卸载」指 **WALK 下经营 HUD 降级**（`body.walk-mode` + `[data-walk-hide]`），非 `view` 视图切换 |
| F27 | `PH6-QA-01` L62–82 / L117 / L140 | 现有 **21 套** e2e；P0 组 11 套、P1 观察组 10 套（`regression.mjs`）；`e2e-m3` 为 P0 |

### 1.3 不推翻的结论 与 新增证据（跨文档一致性评审）

**不推翻**（team-lead 已核实，本规格全盘接受）：

- 曝光三值是**同一校准坐标系下三个互斥视图各自的目标值**，不是叠加值；`0.78 < 0.85 < 1.18` 单调且各有成因（`PROGRESS.md §84` L4085、art-director §3.3 L204–206）。本规格不改变这一语义，也不改排序。
- art-director §3.3 的核心工程结论：**三处独立赋值、无统一常量 / preset 表、无「视图切换时强制写入目标 exposure」的守卫**，存在视图往返残留风险（L208–209）。本规格 §4 正是为消除它而设计。
- art-director §4 的 **Standard 档判定与特性矩阵**。本规格只引用与展开。

**新增证据 A · 数值漂移（P0 待裁决，具体位置与修复建议）**

| 位置 | 记载值 | 性质 |
|---|---|---|
| `PROGRESS.md §84` L4084–4085 | 站内 `1.5 → **0.85**`；「校准坐标系：全局 1.18 / 展示间 0.78 / 站内 0.85」 | 文档引用 |
| `PH6-ART-01` §3.3 表 L201 | 站内 **0.85** | 文档引用 |
| `src/three/StationInterior.tsx:158` | **`gl.toneMappingExposure = 1.05`** | **实测代码** |
| `src/three/StationInterior.tsx:156–157` 注释 | 「0.85 又把重工业深色金属压成纯黑……取 **1.05**」 | 实测代码（说明发生过后续回调且未回写文档） |

**修复建议**：由主理人转 engineering-lead + 用户裁决权威值（候选 `0.85` / `1.05`），裁决后**一次性回写** `PROGRESS.md §84`、`PH6-ART-01` §3.3 表、代码注释，并把值落入 §4.1 的 `exposurePresets.ts` 单一真相源。在裁决前，**e2e 断言不得硬编码任一字面值**（见 §3.6）。本规格不擅自选定，也不修改上述任何文件。

**新增证据 B · 注释漂移（P2，顺带修）**：`StudioEnvironment.tsx:13` 与 `StudioLights.tsx:8` 写「0.86」，代码 `:27` 为 `0.78`。三处口径统一到 `exposurePresets.ts` 后自然消解。

**新增证据 C · 机制描述更正（影响 e2e 时序，不影响结论）**：art-director §3.3 L209 引 `PLAYER_VIEW_SPEC.md L172` 的「纯 CSS 显隐保留组件树」描述 `App.tsx` 的视图切换。实测 `App.tsx` L111–145 是**三元条件渲染 + 每视图独立 SceneCanvas**（F6）；L172 描述的是 WALK 下 HUD 降级（F26）。因此残留的具体成因应精确表述为：

> `onCreated` 每次 Canvas 创建写入 `1.18`（F8），与 `StudioEnvironment` / `StationExposure` 的 `save prev → 写入 → cleanup restore prev`（F11/F13）**竞争**；视图切换时 React 对同位置 `SceneCanvas` 可能复用（此时 `onCreated` 不重跑）也可能重建（此时写入 1.18），叠加多个子视图 effect 的挂载/卸载顺序不确定 → 残留。

**结论不变**（仍是无单一真相源 + 无守卫），但 §3.5 的操作序列必须按「固定观察窗口后读瞬时值」设计，§4.2 的守卫必须用订阅 `view` 的 effect 而非依赖 `onCreated`。

**新增证据 D · 局部例外（补充，不推翻 §4.2「无冗余」判定）**：`InteractPrompt.tsx:36–41` 已用 `E` / `!` 字符 + 绿/橙背景做局部冗余，且 `aria-live="polite"`（F18）。建议把它作为 P0-1 的**复用模板**，而非从零设计。§4.2「HUD 大量以颜色区分状态、无图标或文字冗余」的系统性判定依然成立。

---

## 2. 可访问性 Standard 档 UX 规格

### 2.0 全局契约

1. **档位 = Standard**，唯一分级来源 `PH6-ART-01` §4.1 / §4.2 / §4.3。本规格**不定义、不改写、不新增**任何档位或维度名称。
2. **不另写一套特性矩阵**：所有 UX 文档引用 §4.2 矩阵，不在别处复制一份可独立演化的副本。引用点见 §5。
3. **发布前范围 = P0 六项 + 契约引用**；Comprehensive 全部押后；Basic 不作为目标（能力倒退，§4.3）。
4. **本文与 `PLAYER_VIEW_SPEC.md` 的关系**：本文是**横切可访问性 UX 规格**，不是第三份「玩家视角」规格（§9.2 L260 明令「不再新建第三份规格文档」）。玩家视角的输入所有权、状态机、10 条断言仍以该文为唯一权威；本文只约束其 HUD / 输入 / 字幕的**可访问性横切行为**。
5. **红线**：所有 UI 用 Tailwind class（`AGENTS.md` 红线 3），不新建 CSS Module / styled-components；状态唯一事实源 `src/store/useStore.ts`（红线 2）；`src/game/` 保持纯函数；不碰相机 / 场景所有权（`PLAYER_VIEW_SPEC.md` §9.4 文件锁）。

### 2.1 统一口径：状态持久化 与 HUD 层级（六项共用，先定后展开）

#### 2.1.1 持久化口径（取舍说明）

**现状**（F1–F4）：`useStore.ts` 手写 localStorage 存档 `earthgame-save-v2`，`save()` 用字段白名单，`reset()` 会删档；无 `persist` 中间件；UI 状态明确不进存档。

**建议（建议值，非实测）**：新增**独立** localStorage key `earthgame-a11y-v1`，存一个扁平设置对象：

```
A11ySettings {
  colorRedundancy: boolean            // P0-1
  textScale: 100 | 125 | 150          // P0-2，单位 %
  keyBindings: Record<Action, string[]> // P0-3，值为 KeyboardEvent.code[]
  volume: { master: 0|25|50|75|100, ui: …, ambient: …, alert: … }  // P0-4，单位 %
  muted: boolean                      // P0-4
  reducedMotion: 'system' | 'on' | 'off' // P0-5
  subtitles: { size: 'sm'|'md'|'lg', bgOpacity: 0|50|80|100, position: 'top'|'bottom' } // P0-6，bgOpacity 单位 %
  focusVisible: boolean               // P0-6
}
```

**取舍（为什么不并入 `earthgame-save-v2`）**：

| 维度 | 独立 key（推荐） | 并入存档 |
|---|---|---|
| 用户偏好跨存档继承 | ✅ 换存档 / 新游戏仍生效 | ❌ 每个存档一份，换档即丢 |
| `reset()` 行为 | ✅ 不误删偏好 | ❌ F4 会 `removeItem` 一并清除 |
| v1→v2 迁移（F2） | ✅ 不参与合并，无迁移风险 | ❌ 需扩白名单 + 迁移逻辑 |
| 存档 slot 分裂 | ✅ 全局单一 | ❌ `slotKey(slot)` 各存一份 |
| e2e 可复现性 | ✅ 清一个 key 即得干净态 | ❌ 会连带清空进度 |
| 与 `AGENTS.md`「唯一事实源」红线 | ⚠️ 需方案 A 化解 | ✅ 天然符合 |

**两个落地方案（给用户/主理人拍板，见 §7 R5）**：

- **方案 A（推荐）**：设置仍放 `useStore.ts` 的 `useGame` 里新增 `a11y` slice，保持「状态唯一事实源」红线；但 `save()` 白名单**不纳入** `a11y`，另写 `loadA11y()` / `persistA11y()` 读写独立 key。改动集中、守红线。
- **方案 B**：独立 `useA11yStore`（zustand `persist` 中间件 + `partialize`）。语义清晰、代码少，但打破「唯一事实源」红线，且 `persist` 的 rehydration 时序需与 `startNewGame` 协调。

> **本轮不实施**：`src/store/*` 属并行会话占用区，规格仅交付数据结构与取舍，实施由主理人另派。

#### 2.1.2 HUD 层级与交互入口（六项共用一个入口）

**现状约束**（F15/F16/F17/F24/F25）：`PauseOverlay` 只在 `PAUSED` 且 `view∈{game,station}` 出现，根节点是 `role="button"` 且点击/Enter/Space 都会 `resume()`；标题屏无设置入口；WALK 下 `[data-walk-hide]` 会隐藏经营 HUD。

**建议（建议值）**：新增常驻组件 `AccessibilityPanel` + 一个常驻「无障碍」入口按钮，挂在 `App.tsx` 的**跨场景常驻区**（F7，L170–179 那一批），属性：

| 项 | 建议值 | 理由 |
|---|---|---|
| z-index | `z-[96]`（`建议值`） | `> WalkReticle z-[92]`、`> CameraModeLayer 右下 z-[95]`、`< StartScreen z-[100]`（F24）；保证 WALK 与暂停层之上可达 |
| `data-walk-hide` | **不带** | WALK 下文字缩放 / reduced-motion / 字幕设置仍须可达（§6 HUD 降级不覆盖设置入口） |
| 全视图 | game / showroom / nasa / station 均可达 | F15：`PauseOverlay` 在 showroom/nasa 不显示，若挂其内则两视图失去「用户可调」，不符合 Standard |
| 事件 | 根节点与内部控件一律 `stopPropagation()` | 规避 `PauseOverlay` 的 `resume()` 冒泡（F16/F17 已示范） |
| 语义 | `role="dialog"` + `aria-modal` + 焦点陷阱 + Esc 关闭 | 避免 `role="button"` 内嵌表单的非法语义（F16） |
| 标题屏 | 入口在 `StartScreen` 之下，需另给标题屏一个入口或让 `StartScreen` 不遮挡 | `StartScreen z-[100]` 最高（F24），**待拍板**（§7 R6） |

**备选（不推荐）**：把面板挂进 `PauseOverlay`（`z-[81]` 子面板）。优点是零 `App.tsx` 改动；缺点是 ① showroom/nasa 不可达；② 必须先把 F16 的根节点从 `role="button"` 改为 `role="dialog"` 并把「点击恢复」拆成独立按钮，否则表单交互与 `resume()` 冲突。**给选项让用户拍板，本规格不替用户定。**

> **红线提示**：`App.tsx` 属相机 / 场景所有权红线区，本规格**只给 props 契约与层级，不接线**；挂载由主理人派给 UI 线并与 engineering-lead 按 `PLAYER_VIEW_SPEC.md` §9.4 文件锁协调。

#### 2.1.3 与现有 HUD 的层级关系（汇总）

| 层 | 现有 z | 与可访问性层的关系 |
|---|---|---|
| `StartScreen` | 100 | 高于设置面板 → 标题屏入口待裁决（R6） |
| **设置面板（新）** | **96（建议）** | 常驻、不带 `data-walk-hide`、`stopPropagation` |
| `CameraModeLayer` 右下按钮 | 95 | 不被遮挡（面板 96 仅打开时覆盖） |
| `WalkReticle` | 92 | 面板打开时准星可被临时遮住，关闭即恢复 |
| `CameraModeLayer` 徽标 | 90 | 保持可见，便于 WALK 状态识别 |
| `PauseOverlay` | 80 | 静音快捷按钮保留，与面板 `volume.muted` 双向同步（单一事实源） |
| 字幕层（`ElevatorRideHUD` 等） | 60–70 | 只改字幕自身样式（字号/背景/位置），**不改 z-index** |
| 经营 HUD（`data-walk-hide`） | 10–30 | WALK 下被 CSS 隐藏；**设置面板与 `aria-live` 提示不属于此组** |

---

### 2.2 P0-1 · 色觉冗余编码

**契约**：§4.2「关键状态加图标/文字/形状冗余」；§4.3「资源告警 / 危险 / 建造状态三类状态色补形状或文字冗余，不再单靠颜色」。

**现状差距**：§4.2 判定「❌ 缺失」——HUD 大量以颜色区分状态，无色盲模式、无 `prefers-contrast`。局部例外 F18（`InteractPrompt` 的 `E`/`!` 字符），可作模板。

**交互规格**

| 项 | 规格 |
|---|---|
| 用户可见入口 | `AccessibilityPanel` →「色觉冗余」开关 + 「状态图例」只读说明（列出四种形状与对应含义） |
| 默认值 | **ON**（`建议值`）。Standard 要求「不依赖单一感官通道」，默认 OFF 则档位不成立 |
| 持久化 | `A11ySettings.colorRedundancy` → `earthgame-a11y-v1` |
| 实现落点（建议） | 给每个状态节点加 `data-a11y-state` + `data-a11y-shape` + `aria-label`；形状用内联小 SVG（Tailwind `w-3 h-3`），**不用 Unicode 几何字符**（字体依赖 + 读屏朗读异常）。复用 `InteractPrompt` 的「字符 + 背景」模板（F18） |
| 涉及组件（建议，非实测完整清单） | `TopBar` / `CornerPanels`（资源）、`ResourceFloaters`（增量飘字，现为纯青色）、`DangerVignette`（红色呼吸）、`EventLog`（事件预警）、`InteractPrompt`（绿/橙）、`BuildMenu`（建造状态） |
| 与 HUD 层级 | 冗余标记跟随原节点，不新增浮层、不改 z-index；形状标记须在 100/125/150% 三档缩放下不裁切 |
| 押后 | 色觉滤镜、`prefers-contrast` 高对比模式、全量对比度校验（§4.2 Comprehensive 列） |

**具体方案见 §2.8。**

**验收判据**

| 可自动断言 | 必须人工验收 |
|---|---|
| 每个 `[data-a11y-state]` 节点同时具备非空 `aria-label`（含状态文字）与 `data-a11y-shape`；`getComputedStyle` 下关闭颜色后（灰度模拟）仍能读出状态；开关 OFF→ON→reload 持久化；`e2e` 断言不出现「仅靠 color 区分」的节点 | 真实色觉模拟（Deuteranopia / Protanopia / Tritanopia）下四类状态可辨；警示斜纹在锈蚀/做旧底纹上的辨识度（`PH6-ART-01` §3.1 警示条纹口径：纯涂装 `emissive_strength=0`、黄黑/橙黑 -45° 斜纹）；形状在不同 DPI 下的清晰度 |

**先测后写**：`A11Y-CHK-01`（自动，见 §6.1）先存在并跑出 RED（当前节点无 `data-a11y-shape` / `aria-label`），再实现。

---

### 2.3 P0-2 · 文字缩放

**契约**：§4.2「用户可调缩放 100/125/150% + 高对比背景」「固定字号 ≥12px」（Basic 基线）；§4.3「HUD 10–11px 抬到 ≥12px，或提供文本缩放 100/125/150%（zustand 持久化）」。

**现状差距**：§4.2 判定「⚠️ 部分」；实测 `PauseOverlay.tsx` L45/47/48/56 为 `text-[10px]`/`[11px]`，`InteractPrompt.tsx` L36/48/41 为 `text-[11px]`/`[10px]`/`[12px]`（F18）；`index.css` L598–605 的 `@media (max-width:1440px/1100px)` 是**响应式**字号微调（含 `.holo-title { font-size: 9px }`），**非用户可调**。

**交互规格**

| 项 | 规格 |
|---|---|
| 用户可见入口 | `AccessibilityPanel` →「文字大小」三选一 **100 / 125 / 150 %**（直接采用 §4.3 的三档，不另立档位） |
| 默认值 | **100 %**（`建议值`） |
| **先抬基线** | **100% 档本身必须满足 ≥12px**（§4.2 Basic 基线）。建议先把所有 `<12px` 的硬编码字号抬到 12px，再叠加缩放；否则「100%」名不副实，且 `index.css` L604 的 `9px` 仍违规 |
| 实现方案（建议，需 engineering-lead 验证 Tailwind v4 兼容性） | **A（推荐）**：`index.css` 加根变量 `--a11y-text-scale: 1 / 1.25 / 1.5`（由 `html[data-a11y-scale="125"]` 等设置），固定 px 字号改写为引用该变量的 Tailwind arbitrary value（形如 `text-[calc(12px*var(--a11y-text-scale))]`）。⚠️ `*` 与空格在 Tailwind v4 arbitrary value 中需转义，**未实测，须先做最小验证**。<br>**B**：先把 px 改 `em`，再用一条属性选择器规则缩放容器 `font-size`。改动面大但无 arbitrary value 风险。<br>**C（不推荐）**：整体 `transform: scale()` —— 会裁切面板、错位命中区域（§4.2 Comprehensive 才要求「面板不裁切」，但点击命中失效是功能性回归）。 |
| 优先级 | **用户缩放 > 响应式微调**：`index.css` L598–605 的两条 `max-width` 规则不得把 150% 压回去；窄屏下取两者较小值或由用户缩放覆盖，需明确定义（`建议值`：用户缩放优先） |
| 持久化 | `A11ySettings.textScale` → `earthgame-a11y-v1`（方案 A 下在 `useGame` 的 `a11y` slice） |
| 与 HUD 层级 | 设置面板自身字号同步缩放但不低于 12px；`WalkReticle` / `InteractPrompt` / 字幕层同受约束；面板**不带** `data-walk-hide` |
| 押后 | 全局字号/行距/字重独立可调、面板不裁切保证、读屏全标注（§4.2 Comprehensive 列） |

**验收判据**

| 可自动断言 | 必须人工验收 |
|---|---|
| 代表性选择器组在 100/125/150% 下 `getComputedStyle(el).fontSize >= 12 × scale`（单位 px）；三档切换与 reload 持久化；`scrollWidth <= clientWidth` 作为「不裁切」的**部分**自动判据；`e2e` 断言三档下 `text-[10px]`/`[11px]`/`9px` 不再出现 | 1600×900 / 1366×768 / 1100 窄屏三档视口下 150% 的面板不重叠、不裁切、不遮挡交互物；`WalkReticle` 与提示条在缩放后仍居中且不压住 `[E]` 提示（`e2e-t4-10` 8/8 → 17/17 既有几何断言需回归） |

**先测后写**：`A11Y-CHK-02`（自动）先跑 RED（当前 100% 下存在 10px 节点），再实现。

---

### 2.4 P0-3 · 键位重映射

**契约**：§4.2「全动作重映射 + 持久化 + 冲突检测 + 恢复默认」；§4.3「把 `e.code` 抽成可配置 `keyBindings` 表 + 持久化 + 冲突检测，至少覆盖 `W/A/S/D/Space/C/E/F`」。

**现状差距**：§4.2 判定「❌ 缺失」。实测 `FirstPersonController.tsx` L321–424 硬编码 `e.code`（F20）：`keys.current.add(e.code)`（L323）、`preventDefault` 白名单（L324）、`Space` 跳跃（L327）、`KeyC` 蹲（L331）、`KeyE`/`KeyF` 交互（L332）、`onKeyUp`（L370–372）、`useFrame` 内方向判定（L423–428）。WASD 有方向键替代，部分达 Basic。

**交互规格**

| 项 | 规格 |
|---|---|
| 用户可见入口 | `AccessibilityPanel` →「键位」列表：前进 / 后退 / 左移 / 右移 / 跳跃 / 蹲下 / 交互 / 备用交互（对应 W/A/S/D/Space/C/E/F）；每行「按下新键」捕获 + 「恢复默认」按钮 |
| 默认值 | 与现状逐字一致（`实测代码` F20）：`KeyW,KeyA,KeyS,KeyD,Space,KeyC,KeyE,KeyF`；方向键 `ArrowUp/Down/Left/Right` 作为 W/A/S/D 的**第二默认绑定**保留（不回退 Basic 能力） |
| 数据结构（建议） | `keyBindings: Record<Action, string[]>`，值为 `KeyboardEvent.code[]`；`FirstPersonController` 把全部 `e.code` 字面量替换为查表（`建议值`） |
| 冲突检测 | 同一 `e.code` 不得绑定两个动作；冲突时**拒绝写入**并高亮提示，不允许静默覆盖；「恢复默认」一键回到上表 |
| **范围边界（重要）** | **首版只覆盖 `FirstPersonController` 的 8 个动作**。`V` / `ESC` 由 `CameraModeLayer` / `PlayerController` 占用且属 `PLAYER_VIEW_SPEC.md` §3 输入所有权与 M1 状态机契约，**不纳入重映射**，以免牵动 `e2e-m1` 16/16、`e2e-m3` 15/15 的既有断言。Shift 疾走 / Ctrl 慢走是否纳入待拍板（§7 R8） |
| 同步改动点（建议，不实施） | L323 `add`、L324 `preventDefault` 白名单、L327/331/332 具体判定、L370–372 `onKeyUp`、L423–428 `useFrame` 方向判定，须**全部**改查表，避免「一半可改一半硬编码」 |
| 持久化 | `A11ySettings.keyBindings` → `earthgame-a11y-v1`；`reset()` 不清除（独立 key，F4） |
| 与 HUD 层级 | 键位捕获态须 `stopPropagation()` 并临时屏蔽游戏输入，避免「按 W 改键时玩家同时前进」；面板 z-[96] 不参与 `data-walk-hide` |
| 押后 | 多套预设、单手 / 替代输入、手柄全映射（§4.2 Comprehensive 列）；非 QWERTY 布局适配 |

**验收判据**

| 可自动断言 | 必须人工验收 |
|---|---|
| 改绑后派发 `KeyboardEvent({code:'KeyZ', bubbles:true})` 能触发对应动作（读 `window.__walk` 位移探针，`e2e-m3` L219 已示范）；改绑后原键失效；冲突检测拒绝重复绑定并给出可见提示；「恢复默认」回到 F20 表；reload 后持久化；`e2e-m1/m2/m3/t4-10` 既有键位断言全绿 | 真实键盘手感；改键捕获态不误触发游戏动作；pointer lock 与非锁两种状态下改键一致 |

**先测后写**：`A11Y-CHK-03`（自动）先跑 RED（当前 `keyBindings` 不存在、改绑无效果），再实现。

---

### 2.5 P0-4 · 音量分级

**契约**：§4.2「主音量分级 + 分通道（UI/环境/预警/语音）」；§4.3「`PauseOverlay` 加主音量分级（0/25/50/75/100）与分通道（UI / 环境 / 预警）」。

**现状差距**：§4.2 判定「⚠️ 部分（Basic+）」。实测 `PauseOverlay.tsx` L51–59 二值静音（F17）；`sound.ts` 已有 `MASTER_LEVEL=0.6`（线性增益，非 dB）、`runtime.master`、`setAudioMuted()` 用 `setTargetAtTime(muted?0:MASTER_LEVEL, …, 0.05)`（F19），且 **已有 `runtime.buses?.[spec.bus] ?? runtime.master` 分通道概念**（L594）、`audioSnapshot()` 已导出（L698）——**分通道可基于现有 bus 扩，不必从零建**。

**交互规格**

| 项 | 规格 |
|---|---|
| 用户可见入口 | `AccessibilityPanel` →「音量」：主音量五档 **0 / 25 / 50 / 75 / 100 %**（直接采用 §4.3 五档）+ 三通道 UI / 环境 / 预警（§4.3 三通道，`语音` 通道属 §4.2 列举但本项目无语音资产，**首版不建**，待拍板） |
| 默认值（`建议值`） | 主音量 **100 %**（映射现状 `MASTER_LEVEL=0.6`，**不改变当前听感**）；三通道各 100%；`muted=false` |
| 二值静音 | **保留** `PauseOverlay` 的静音按钮作为快捷镜像，与 `A11ySettings.muted` 双向同步（单一事实源），**不删除**（避免能力倒退，§4.3） |
| 映射（建议） | 线性增益 = `MASTER_LEVEL × (master/100)`；通道增益 = `runtime.buses[bus].gain` 再乘 `channel/100`（`建议值`，需与 audio-director 协调，见下） |
| 静音语义 | 静音只覆盖主增益；取消静音后回到**用户设定的档位**，而非硬编码 `MASTER_LEVEL`（修 F19 现状的隐含行为） |
| 持久化 | `A11ySettings.volume` + `muted` → `earthgame-a11y-v1` |
| 与 HUD 层级 | 设置面板为主入口；`PauseOverlay` 按钮为快捷镜像；两者状态由同一 store 派生 |
| **跨线协调** | `PH6-AUD-01`（audio-director）指出「master 后无限幅器」；分级若提高增益须与其 limiter 规格协同，避免重复造轮子或增益冲突。**本规格不直连 audio-director，由主理人中转**（§7 R9） |
| 押后 | 逐 `SoundId` 音量、响度归一化、音频描述（§4.2 Comprehensive 列） |

**验收判据**

| 可自动断言 | 必须人工验收 |
|---|---|
| 五档切换后 `audioSnapshot()`（F19 已导出）读值与设置一致；`muted=true` 时主增益为 0；取消静音回到用户档位；三通道独立生效；reload 持久化；`e2e-audio` 既有 8 断言（QA L73，P1）不回归；`console.error = 0` | 各通道实际听感平衡；预警音在 25% 主音量下仍可闻；静音/取消无爆音（`setTargetAtTime` 0.05s 斜坡是否足够） |

**先测后写**：`A11Y-CHK-04`（自动）先跑 RED（当前无分级、取消静音回到硬编码 `MASTER_LEVEL`），再实现。

---

### 2.6 P0-5 · reduced-motion 扩展 + 项目内独立开关

**契约**：§4.2 判定此项「✅ **基本具备（Standard 级）**」，缺口是「项目内独立开关」及「`MoonFlightOverlay` 落月白闪、3D 相机晃动、§32 警示灯慢闪/快闪未纳入」；§4.3 第 5 项要求把覆盖扩到白闪 / 相机晃动 / 警示灯闪烁并加项目内独立开关。**本项是扩展补齐，不是从零建，不推翻 §4.2 判定。**

**现状差距（实测补充）**：`index.css` L238–240（`.holo-caption`）、L571–583（`.holo-pulse` / `.holo-btn` / `.holo-panel` / 飘字 / 危险灯 / 模式幕）两处 `@media (prefers-reduced-motion: reduce)`；`tween.ts:28–29` 与 `AnimatedNumber.tsx:51–52` 用 `matchMedia` 直接跳变；`DangerVignette` / `ModeFadeOverlay` 纯 opacity + `aria-hidden`（§4.2）。

**交互规格**

| 项 | 规格 |
|---|---|
| 用户可见入口 | `AccessibilityPanel` →「减弱动效」**三态**：`跟随系统` / `始终开启` / `始终关闭` |
| **为什么三态而非布尔** | 布尔覆盖会**能力倒退**：系统未开启时用户仍可能怕白闪，布尔「关闭」会盖掉系统偏好。三态保留「跟随系统」为默认 = 现状行为，另给两个显式覆盖 |
| 默认值 | **`跟随系统`**（`建议值`，等价当前行为，零回归） |
| 有效判据（建议，纯函数） | `effectiveReducedMotion = setting === 'system' ? matchMedia('(prefers-reduced-motion: reduce)').matches : setting === 'on'`。把 `tween.ts:29` / `AnimatedNumber.tsx:52` 的 `matchMedia` 调用改为读此函数；放 `src/ui/fx/`（纯前端）或 `src/game/` 纯函数（守 `AGENTS.md` 红线 2） |
| CSS 同源（建议） | `index.css` 两处 `@media` 块**保留**（系统级兜底）；「始终开启」用 `html[data-a11y-reduce-motion="on"]` 复用**同一组规则**（属性选择器与 `@media` 并列），**不写第二套动画规则**，避免 UX 与可访问性各写一套 |
| 覆盖清单（§4.3 第 5 项 + §4.2 既有） | 新增：① `MoonFlightOverlay` 落月白闪 ② 3D 相机晃动 ③ §32 警示灯慢闪/快闪。既有：`.holo-caption` / `.holo-pulse` / `.holo-btn` / `.holo-panel` / `.float-text` / `.num-pop` / `.danger-vignette-core` / `.mode-fade*` / `AnimatedNumber` / `tween` |
| 持久化 | `A11ySettings.reducedMotion` → `earthgame-a11y-v1` |
| 与 HUD 层级 | 不改变任何 z-index；白闪/晃动属场景与演出层，按 `effectiveReducedMotion` 在组件内短路 |
| 押后 | 逐项强度滑杆、无 >3Hz 闪烁的光敏性癫痫安全（§4.2 Comprehensive 列）。**Standard 不要求**频率自动校验，仅需人工目检 |

**验收判据**

| 可自动断言 | 必须人工验收 |
|---|---|
| 三态切换后代表性元素的 `getComputedStyle(el).animationName === 'none'` / 非 none 与判据一致；`window.matchMedia` 模拟下 `system` 态联动；`tween.ts` / `AnimatedNumber` 在 effective=on 时直接跳变；reload 持久化；`e2e-m3` 的 P3/P4 逐帧插值断言在 `始终关闭` 下不回归（过渡本身不是 reduced-motion 覆盖对象，需明确边界） | 白闪实际观感；相机晃动主观强度；警示灯慢闪/快闪是否真的停；`始终关闭` 下演出观感与帧率 |

**先测后写**：`A11Y-CHK-05`（自动）先跑 RED（当前白闪/晃动/警示灯在 `matchMedia` 命中时仍播放），再实现。

---

### 2.7 P0-6 · 字幕可读性 + 3D 交互 DOM 替代物

**契约**：§4.2「全部叙事文本可调字号/背景不透明度/位置」「Canvas 内 3D 交互无 DOM 对应物，读屏不可达」；§4.3 第 6 项「加不透明背景与字号选项；3D 交互提示（现走 `aria-live`）保留并补焦点管理」。

**现状差距**：§4.2 判定「⚠️ 部分」——`CinematicOverlay` / `ElevatorRideHUD` / `SceneTransitionOverlay` / `MoonFlightOverlay` 的阶段字幕是**叙事字幕**非无障碍字幕；无字号/背景/位置设置、无音效字幕。亮点 `InteractPrompt.tsx:26` `aria-live="polite"`，背景为 `bg-[#04121a]/80`（半透明，F18）。

**交互规格**

| 项 | 规格 |
|---|---|
| 用户可见入口 | `AccessibilityPanel` →「字幕」：字号 `小/中/大`、背景不透明度 `0 / 50 / 80 / 100 %`、位置 `上/下`；另「焦点可见」开关 |
| 默认值（`建议值`） | 字号 **中**；背景 **80 %**（对齐 `InteractPrompt.tsx:25` 现状 `bg-[#04121a]/80`，零视觉回归）；位置 **下**；`focusVisible = true` |
| 字号与 P0-2 的关系 | **建议独立档位**（字幕可单独放大，不强制跟随全局文字缩放）；若实现成本考虑可复用 `textScale`，需在 UX 文档中写明「字幕字号 = 全局缩放 × 字幕倍率」，避免两套倍率各写一套 |
| 背景不透明度 | 100% 档即 §4.3 要求的「不透明背景」；映射为 Tailwind `bg-[#04121a]/[0\|50\|80\|100]` 或等价 CSS 变量（`建议值`，守 `AGENTS.md` Tailwind class 红线） |
| **3D 交互 DOM 替代物（P0 范围）** | ① **保留** `InteractPrompt` 的 `aria-live="polite"`（F18，不得删）；② 补一个 `role="status"` 的 DOM 替代清单，列出当前视野内可交互物名称与 `[E]` 动作文本（可 `sr-only` 或可见），供读屏读取；③ 补统一焦点可见样式 + Tab 顺序（`focusVisible` 开关）。**不做**完整读屏与全量焦点管理（§4.2 Comprehensive 列，押后） |
| 范围边界说明 | §4.2 把「Canvas 3D 交互无 DOM 对应物」列为**够不上 Comprehensive** 的理由之一；但 §4.3 P0-6 只要求「`aria-live` 保留 + 补焦点管理」。本规格据此把 P0 限定为上述 ①②③，不擅自扩到 Comprehensive |
| 持久化 | `A11ySettings.subtitles` + `focusVisible` → `earthgame-a11y-v1` |
| 与 HUD 层级 | 只改字幕自身样式，**不改 z-index**（字幕层现 z 60–70，F24）；DOM 替代清单用 `aria-live` / `sr-only`，不占视觉 HUD 区、不带 `data-walk-hide` |
| 押后 | 说话人标识、音效字幕、多语言（§4.2 Comprehensive 列） |

**验收判据**

| 可自动断言 | 必须人工验收 |
|---|---|
| 四处字幕节点具备可配置属性且 `getComputedStyle` 反映字号 / `background-color` alpha / 位置；`aria-live="polite"` 仍在；`role="status"` 替代清单节点存在且内容随交互物变化；`document.activeElement` 的 Tab 顺序正确、焦点 `outline` 非 none；三态设置 reload 持久化；`e2e-m3` P13/P14 的 `[E]` 交互与 HoloPanel 显隐不回归 | NVDA / Windows 讲述人实际朗读；字幕在 3D 亮场（月面正午）与暗场（站内）上的对比度目检；100% 背景是否遮挡关键 HUD |

**先测后写**：`A11Y-CHK-06`（自动）先跑 RED（当前无字号/背景/位置属性、无 `role="status"` 清单、无统一焦点样式），再实现。

---

### 2.8 关键状态色 → 形状 / 文字冗余映射表（P0-1 具体方案）

> 颜色取自 §4.2 现状列；橙黑警示条纹沿用 `PH6-ART-01` §3.1 L177 口径（**纯涂装 `emissive_strength=0`、黄黑/橙黑 -45° 斜纹，禁止做成发光装饰**）。形状 / 文字 / data 属性均为**建议值**，需用户拍板。

| 状态 | 现有色（§4.2） | 形状冗余（建议） | 文字冗余（建议） | DOM 契约（建议） | 典型落点 |
|---|---|---|---|---|---|
| **常态 / 信息** | 青 `#7fd8ef` | ● 实心圆 | 「信息」/ `INFO` | `data-a11y-state="info"` `data-a11y-shape="circle"` `aria-label="信息：…"` | 顶栏标签、`SIMULATION PAUSED`（`PauseOverlay` L45）、模式徽标 |
| **警告 / 资源告警 / 建造状态** | 橙黑警示（45° 斜纹，纯涂装） | ▲ 实心三角（与警示条纹同形语义） | 「警告」+ 具体项（如「合金不足」） | `data-a11y-state="warn"` `data-a11y-shape="triangle"` `aria-label="警告：…"` | `EventLog` 预警、`BuildMenu` 建造不可用时、`InteractPrompt` 的 `!`（F18） |
| **危险 / 赤字** | 红危险（`#ffb3b3`、`DangerVignette` 呼吸） | ◆ 菱形 或 ✕ | 「危险」+ 具体项（如「电力赤字」） | `data-a11y-state="danger"` `data-a11y-shape="diamond"` `aria-label="危险：…"` | `DangerVignette`（`index.css` L580 在 reduced-motion 下已 `animation:none; opacity:0.8`，**静态化后更需文字冗余**）、陨石 / 赤字事件 |
| **资源增益 / 充足** | 绿 `#7cffb2` | ＋ / ↑ 箭头 | 「+N」（`ResourceFloaters` 已有数值文本，补前缀即可） | `data-a11y-state="gain"` `data-a11y-shape="plus"` `aria-label="资源增加：…"` | `ResourceFloaters` 飘字（现纯青色 + 数字）、`InteractPrompt` 交互高亮（F18 已有 `E` 字符，直接复用） |

**设计约束**：

1. **形状不依赖颜色**：形状用内联 SVG 的 `fill="currentColor"`，在灰度 / 高对比下轮廓仍可辨；`data-a11y-shape` 供 e2e 断言，不依赖像素比对。
2. **文字冗余进 `aria-label`**：读屏读文字，不读「绿色」；形状节点本身 `aria-hidden="true"`，避免重复朗读。
3. **复用 `InteractPrompt` 模板**（F18）：它是项目里唯一已有的「字符 + 颜色」冗余，先把它规范化为 `data-a11y-state="gain"` 契约，再推广到其他状态，避免两套写法。
4. **警示条纹不是发光装饰**：§3.1 L177 明确禁止把警示条做成发光；冗余形状与条纹并存，不新增 emissive。
5. **不引入色觉滤镜 / `prefers-contrast` 高对比模式**（§4.2 Comprehensive，押后）。

---

### 2.9 P0 六项汇总矩阵

| P0 | 用户入口 | 默认值（建议值） | 持久化 | HUD 层级 | 自动断言 ID | 人工验收 |
|---|---|---|---|---|---|---|
| 1 色觉冗余 | 面板「色觉冗余」开关 + 状态图例 | ON | `colorRedundancy` | 跟随原节点，不改 z | `A11Y-CHK-01` | 三类色觉模拟可辨性、条纹辨识度 |
| 2 文字缩放 | 面板「文字大小」100/125/150% | 100%（且 100% 即 ≥12px） | `textScale` | 面板不带 `data-walk-hide`；用户缩放 > 响应式 | `A11Y-CHK-02` | 3 视口 ×150% 不裁切 / 不重叠 |
| 3 键位重映射 | 面板「键位」8 动作 + 恢复默认 | F20 现状表 | `keyBindings` | 捕获态 `stopPropagation` + 屏蔽游戏输入 | `A11Y-CHK-03` | 真实键盘手感、改键不误触发 |
| 4 音量分级 | 面板「音量」五档 + 三通道 | 主 100 / 各 100 / 静音 false | `volume` + `muted` | `PauseOverlay` 按钮为快捷镜像，同源 | `A11Y-CHK-04` | 听感平衡、25% 预警可闻、无爆音 |
| 5 reduced-motion | 面板三态「跟随系统/始终开启/始终关闭」 | 跟随系统 | `reducedMotion` | 不改 z；组件内短路 | `A11Y-CHK-05` | 白闪 / 晃动 / 警示灯主观目检 |
| 6 字幕 + 3D 替代 | 面板「字幕」字号/背景/位置 + 焦点可见 | 中 / 80% / 下 / focus ON | `subtitles` + `focusVisible` | 只改自身样式，不改 z | `A11Y-CHK-06` | NVDA 朗读、亮/暗场对比度 |

**统一持久化**：全部 → `earthgame-a11y-v1`（方案 A 下寄于 `useGame.a11y` slice，`save()` 白名单不纳入）。
**统一入口**：`AccessibilityPanel`（z-[96] 建议，常驻全视图，不带 `data-walk-hide`，全控件 `stopPropagation`）。
**统一押后**：Comprehensive 全部维度。

---

## 3. 三视图曝光往返归位 e2e 用例规格（交付 QA，本轮不实现）

### 3.1 用例定位与 ID

| 项 | 内容 |
|---|---|
| 用例 ID | **`E2E-EXP-RT-01`**（建议名，最终由 quality-lead 定） |
| 建议脚本 | `scripts/e2e-a11y-exposure.mjs`（第 22 套；QA §2 现有 21 套，L62–82） |
| 依赖 | `scripts/lib/capture.mjs` 的 `openGame` / `SHOTS` / `s.errors` / `s.close()`（F23）；系统 Edge headless；dev 端口 5190；`?nolock&capture` |
| 目的 | 验证「全局 ↔ 展示间 ↔ 站内」三视图往返切换后 `gl.toneMappingExposure` 每次都归位到该视图目标值，且无残留 / 无累积漂移。对应 art-director §3.3 L213 的建议与 §3.3 L209 的风险点 |
| **本轮边界** | **只写规格，不创建 / 不修改任何 e2e 脚本**；实施由 quality-lead 或主理人另派 |
| 定级 | **待裁决**（§7 R7）：建议 P1 观察门，与 `PH6-PHASE6-gate-review.md` L64「音频想扩门 vs QA 定为不阻断」同类争议，须用户拍板是否纳入发布门 |

### 3.2 曝光目标值表（符号引用，不硬编码）

> **单位**：`toneMappingExposure` 为**无量纲标量**。

| 视图（`View`，F5） | 目标符号 | 值 | 来源 | 状态 |
|---|---|---|---|---|
| `game`（luna / earth） | `EXPOSURE.global` | **1.18** | `SceneCanvas.tsx:237`（实测）/ `PROGRESS §32.1` L1484 | 实测代码 |
| `showroom` | `EXPOSURE.showroom` | **0.78** | `StudioEnvironment.tsx:27`（实测）/ art-director §3.3 L200 | 实测代码（注释 L13 写 0.86，见 §1.3 B） |
| `station` | `EXPOSURE.station` | **待裁决：0.85 或 1.05** | `0.85` = `PROGRESS §84` L4084–4085 + art-director §3.3 L201；`1.05` = `StationInterior.tsx:158` 实测 | **漂移，见 §1.3 A** |
| `nasa` | `EXPOSURE.global` | **1.18** | F14：`NasaShowroom` 不引用 `StudioEnvironment`；F8 `onCreated` 写 1.18 | 实测代码推论 |

**断言写法约束**：所有断言**引用 `EXPOSURE.*` 符号 / 常量表**，不得把 `0.85` 或 `1.05` 写死进脚本。建议在 `exposurePresets.ts` 落地后，DEV 探针附带暴露目标值（§3.3），用例读「探针实测值」与「探针目标值」比对；若常量尚未落地，则用「切换前后读同一视图的基线值」做相对断言，但**不得**把文档值硬编码为期望值。

### 3.3 探针规格（现状不暴露，给最小 DEV 规格）

**现状（实测 F10）**：`__r3info()`（`SceneCanvas.tsx:246–251`）只返回 `{ calls, triangles, geometries, textures }`，**不含 `toneMappingExposure`**；`__r3scene` / `__r3camera` 也不直接暴露 `gl`。因此**当前无法从页面读到 exposure**，用例必须先有探针。

**方案 A（推荐）· 扩展既有 `__r3info()`**

- **挂载点**：`src/three/SceneCanvas.tsx` `onCreated` 的 `if (import.meta.env.DEV)` 块（**L242–257**）—— 该块已持有 `gl`（F9），且 `e2e-m3` L148 已在调用 `__r3info()`，零新增全局对象。
- **最小改动（`建议值`，非实测）**：返回类型增加 `exposure: number`，返回对象增加一行 `exposure: gl.toneMappingExposure`；可再加 `exposureTarget: number`（读 `exposureFor(view)`，见 §4.1）供用例直接比对。
- **生产包**：`import.meta.env.DEV` 块被摇树删除（`SceneCanvas.tsx:241` 注释已说明），不影响发布包。
- **读法**：`const e = await page.evaluate(() => window.__r3info?.().exposure ?? null)`。

**方案 B · 新增独立探针**：`window.__r3exposure = () => gl.toneMappingExposure`（同一 DEV 块）。更独立，但新增全局对象。

**推荐 A**（同源、最小、复用既有 DEV 探针契约）。

> **量具有效性要求**：探针未实现时，用例必须 **FAIL**（`e === null`），**不得 skip / 不得视为通过**。这与 `PH6-QA-01` 反复强调的「假绿」同源：量具先于实现存在，才能证明实现有效。

### 3.4 前置状态

| 步 | 操作 | 依据 |
|---|---|---|
| PRE-1 | `const s = await openGame({ dir: \`${SHOTS}/phase6-a11y-exposure\` })` | F23；`openGame` 自带 `killStaleEdge`、GPU_ARGS、`dir` 创建 |
| PRE-2 | `page.goto(BASE_URL, { waitUntil:'domcontentloaded' })`，等 `window.__game?.getState`（60s） | `e2e-m3` L117–118 |
| PRE-3 | `window.__game.getState().startNewGame('sandbox')` | `e2e-m3` L120 |
| PRE-4 | 等 `window.__r3info?.().calls > 0`（30s） | `e2e-m3` L148；确保 Canvas 已创建并渲染过 |
| PRE-5 | 等 `window.__r3info?.().exposure !== undefined`（探针就绪）；**若超时即 FAIL，不 skip** | §3.3 |
| PRE-6 | `sleep(900)` 消化首轮 shader 编译 / 懒加载 | `e2e-m3` L149 |
| PRE-7 | 清 `earthgame-a11y-v1`（若该 key 已落地）以排除设置干扰；**不清 `earthgame-save-v2`** | §2.1.1 |
| PRE-8 | 读基线 `E0 = exposure`，断言 `E0 ≈ EXPOSURE.global`（容差见 §3.6） | 起始视图 = `game` |
| PRE-9 | 全程保持 `cameraMode === 'ORBIT'`，**不调用 `enterWalk()` / `exitWalk()` / `setHoloPanelOpen()`** | 与 `e2e-m3` 边界，§3.7 |

### 3.5 操作序列

**切换原语（建议）**：

```
setViewSync(v):
  await page.evaluate(v => window.__game.getState().setView(v), v)   // F5, setView L573
  await waitStable()   // 固定观察窗口：等待 __r3info().calls 增长 ≥ N 帧（建议 N=6，参照 e2e-m3 L130–141 的 6 帧稳定判据）或 sleep(400ms)
  return await page.evaluate(() => window.__r3info().exposure)       // 读「瞬时值」
```

> ⚠️ **判据有效性红线**：**禁止**用 `waitForFunction(exp === target)` 作为归位判据 —— 那会把「切换瞬间残留、随后碰巧归位」一并掩盖成 PASS（与 `PH6-QA-01` F-06「假绿」同源）。必须在**固定观察窗口后读一次瞬时值**再断言。

| 步 | 操作 | 期望目标 | 覆盖的风险 |
|---|---|---|---|
| S1 | `setViewSync('game')` | `EXPOSURE.global` | 基线 |
| S2 | `setViewSync('showroom')` | `EXPOSURE.showroom` | 全局 → 展示间 |
| S3 | `setViewSync('station')` | `EXPOSURE.station` | 展示间 → 站内 |
| S4 | `setViewSync('showroom')` | `EXPOSURE.showroom` | **站内 → 展示间不得残留站内值**（art-director §3.3 L209「站内进展示间变暗」原文风险） |
| S5 | `setViewSync('game')` | `EXPOSURE.global` | **展示间 → 全局不得残留 0.78** |
| S6 | `setViewSync('station')` | `EXPOSURE.station` | 全局 → 站内 |
| S7 | `setViewSync('game')` | `EXPOSURE.global` | **往返无残留**（收尾回起点） |
| S8 | `setViewSync('nasa')` | `EXPOSURE.global` | 边界：F14，`nasa` 不套展示间曝光 |
| S9 | `setViewSync('showroom')` | `EXPOSURE.showroom` | 从 `nasa` 进展示间 |
| S10 | `setViewSync('nasa')` | `EXPOSURE.global` | **防止 `nasa` 残留 0.78** |
| S11 | `setViewSync('game')` | `EXPOSURE.global` | 归位收尾 |
| **R2** | **重复 S1–S7 一轮** | 同上 | 检测卸载/挂载顺序依赖与累积漂移（F6/F8/F11/F13 竞争） |

**要求**：全局 ↔ 展示间 ↔ 站内**至少各往返一次**（S2–S7 已满足）；R2 复轮用于捕捉「首次切换正常、第二次才残留」的顺序依赖。`nasa` 为 F14 推出的边界补强，不属 art-director 三值口径本身。

### 3.6 断言清单

> `actual` = 探针瞬时读值；`target` = `EXPOSURE.*`（§3.2）；`ε = 1e-6`（**无量纲，建议值**）。取 ε 而非严格 `===` 是为吸收浮点表示误差；因是直接赋值无插值，理论上应精确相等。

| ID | 断言 | 判据 |
|---|---|---|
| A-01…A-11 | S1–S11 每次切换后归位 | `Number.isFinite(actual) && Math.abs(actual - target) <= ε` |
| A-12 | R2 复轮 S1–S7 全部归位 | 同上，逐条 |
| A-13 | **往返无残留** | S11 的 `actual` 与 PRE-8 的 `E0` 差 `<= ε`；且 S7、S11 均等于 `EXPOSURE.global` |
| A-14 | **无累积漂移** | R2 中每个视图读数与 R1 同视图读数差 `<= ε` |
| A-15 | **nasa 边界** | S8 / S10 等于 `EXPOSURE.global`，且不等于 `EXPOSURE.showroom` |
| A-16 | 全程有限 | 所有读数 `Number.isFinite`，无 `NaN` / `Infinity` |
| A-17 | **相机模式未受扰** | 全程 `window.__game.getState().cameraMode === 'ORBIT'`；未进入 WALK |
| A-18 | **不触碰 P13 对象** | 全程 `holoPanelOpen === false`；不读 / 不改 `HoloPanel` 的 `display` |
| A-19 | 无控制台错误 | `s.errors.length === 0`（`capture.mjs` 的 `IGNORE=['GLTFLoader']` 已过滤开发期噪声） |
| A-20 | 探针有效 | PRE-5 若超时 / 返回 null → **FAIL**（非 skip） |

**收尾**：复用 `e2e-m3` L374–377 的 `Promise.race([s.close(), 8s 兜底])`，避免 WebGL context 僵死拖住回归流水线；输出 `EXP-RT OK` / `EXP-RT FAILED (n)` 结论行（QA 门控只认脚本结论行，不认文档数字，`PH6-QA-01` B-07）。

### 3.7 与 `e2e-m3` 既有 P12/P13 的边界（不重复造轮子）

| 维度 | `e2e-m3` P12 / P13 / P13b / P14（F21） | `E2E-EXP-RT-01`（本用例） |
|---|---|---|
| 被测对象 | `body.walk-mode` / `body-walk-mode` 类、`[data-walk-hide]` 的 `display`、`HoloPanel` 显隐 | `gl.toneMappingExposure`（**renderer 标量**） |
| 触发方式 | `enterWalk()` / `exitWalk()` / `setHoloPanelOpen()` / `KeyE` | `setView()`（F5） |
| 相机模式 | WALK ↔ ORBIT 反复 | **全程 ORBIT，不进入 WALK** |
| 覆盖视图 | 仅 `station` | `game` / `showroom` / `station` / `nasa` |
| 探针 | `window.__cameraMode`、DOM `getComputedStyle` | `__r3info().exposure`（§3.3 新增字段） |
| 明确**不重测** | — | body 类、`data-walk-hide` 计数、`HoloPanel` display、贴地契约、FOV、输入所有权、easeInOutQuad 逐帧曲线、pose 复位（分别由 `e2e-m3` P3–P10 与 `e2e-m2` 覆盖） |
| 复用 | `openGame` / `s.errors` / `s.close()` 8s 兜底 / 6 帧稳定判据 / `console.error=0` 收尾 | 同左（**不复制脚本，只复用同一公共库**） |

**建议**：本用例作为独立脚本加入 `scripts/regression.mjs` 用例清单（QA L117 P0 组 / L140 P1 组的哪一组，待 R7 裁决），不并入 `e2e-m3.mjs`——避免把 18/15 条断言的既有脚本撑成两个不相干职责。

### 3.8 与白区回归的关系（art-director P1-7，仅标注不扩范围）

`PH6-ART-01` §3.2 L191 / P1-7 L279 建议补「新增资产接入后 + 三视图往返切换」的**截图组**（与 `screenshots/grime/`、`screenshots/c5-exposure/` 并列）。本用例只做**数值断言**，不做截图比对；若 quality-lead 要顺带留档，可在 S1/S3/S6 调 `s.shot('a11y-exp-*.jpg')`，但**不把像素比对纳入本用例断言**（曝光数值正确 ≠ 白区已根除，art-director §3.3 L210：§84 只改 exposure、站内灯组未动，白区成因 ② 只是被压住）。

---

## 4. 架构建议（`src/three/exposurePresets.ts` + 统一写入守卫）

> **归属声明**：本节**只出规格**，属 **engineering-lead 实施范围**；与 impl-spec-1（`SceneCanvas` / 相机计时）可能文件重叠，须经主理人按 `PLAYER_VIEW_SPEC.md` §9.4 文件锁协调。本轮未创建 `src/` 下任何文件、未改 `SceneCanvas.tsx` / `StudioEnvironment.tsx` / `StationInterior.tsx`。

### 4.1 `src/three/exposurePresets.ts` 常量表（建议）

```ts
// src/three/exposurePresets.ts  —— 建议稿，非实测实现
import type { View } from '../store/useStore'

/** 校准坐标系（PROGRESS §84 L4085）：同一坐标系下三个互斥视图各自的目标值，不是叠加值。
 *  单位：无量纲。 */
export const EXPOSURE = {
  global:   1.18,   // SceneCanvas.tsx:237 / §32.1
  showroom: 0.78,   // StudioEnvironment.tsx:27
  station:  /* 待裁决：0.85 (§84) | 1.05 (StationInterior.tsx:158 现状) —— 见 §1.3 A / §7 R1 */,
} as const

export type ExposureKey = keyof typeof EXPOSURE

/** View(4 值) → 3 个互斥目标；nasa 复用 global（实测：NasaShowroom 不引用 StudioEnvironment）。 */
export function exposureFor(view: View): number {
  if (view === 'showroom') return EXPOSURE.showroom
  if (view === 'station')  return EXPOSURE.station
  return EXPOSURE.global            // 'game' | 'nasa'
}
```

**约束**：

- 常量表是**唯一真相源**；`PROGRESS §84`、`PH6-ART-01` §3.3 表、代码注释均改为**引用**它，不再各写数字（消除 §1.3 A/B 的漂移）。
- `exposureFor()` 是纯函数，不 import DOM / React / three 对象（`AGENTS.md` 红线 2；放 `src/three/` 层，与 art-director §3.3 L213 建议路径一致）。
- `station` 值在 R1 裁决前**留待填入**，不得由本规格擅自选定。

### 4.2 视图切换统一写入守卫（建议）

**目标**：任何时刻有且仅有**一个写入点**把 `gl.toneMappingExposure` 设为 `exposureFor(view)`。

| 项 | 规格 |
|---|---|
| 写入点 | `SceneCanvas.tsx` 内新增 `useEffect(() => { gl.toneMappingExposure = exposureFor(view) }, [gl, view])`，订阅 store 的 `view`（`建议值`） |
| 移除 | `StudioEnvironment.tsx:26–31` 与 `StationInterior.tsx:154–160` 的 `save prev → 写入 → cleanup restore prev` 中的**写入与恢复部分**（改为不写 exposure；`StudioEnvironment` 仍保留 PMREM / `scene.environment` 的生命周期管理，L21–25 / L29–34 不动） |
| `onCreated` | `SceneCanvas.tsx:237` 的 `gl.toneMappingExposure = 1.18` 改为 `exposureFor(view)`，或**删除**（由守卫统一写）。二选一，不得两处并存 |
| **时序关键** | F6：`App.tsx` 每视图独立 `SceneCanvas`，React 可能复用同位置实例（此时 `onCreated` **不重跑**）也可能重建。因此守卫**必须用订阅 `view` 的 effect**，不能依赖 `onCreated`。若保留子组件的 `useLayoutEffect`，它会在守卫 effect 之前/之后竞争 → 所以必须**移除子组件写入**，只留单一写入点 |
| 为什么不再需要 `prev` 恢复 | 有了「按 view 强制写入」，离开视图时由新视图的 effect 直接写目标值，无需「恢复上一次的值」——后者正是残留的来源（旧视图 cleanup 把 `prev` 写回，覆盖新视图刚写入的目标值） |
| DEV 探针 | 同一 `onCreated` DEV 块扩展 `__r3info().exposure`（§3.3 方案 A），可再加 `exposureTarget: exposureFor(view)` 供 e2e 直接比对 |
| 生产包 | 守卫是运行时逻辑（不删）；DEV 探针在 `import.meta.env.DEV` 块内（发布包摇掉） |

**验收（交 engineering-lead）**：`E2E-EXP-RT-01` 全绿（§3.6 A-01…A-20）；`e2e-m3` 15/15 与 `e2e-m1` 16/16、`e2e-t4-10` 17/17 不回归；`tsc -b` 0 错、`npm run build` 通过；`screenshots/c5-exposure/` 基线目检无明显变化。

### 4.3 为什么不改灯组

- `PROGRESS §84` L4086 与 art-director §3.2 L187 / §3.3 L210 明确：**§84 只改 exposure，站内灯组未动**（`ambient 0.4 + hemi 0.2 + 5×pointLight 4.0–5.0`，中庭 emissive 白属预期）；白区成因 ② **只是被曝光压住，未被根除**。
- 改灯组会牵动 `PH6-ART-01` §3.1 的做旧口径（§30/§31 去饱和压暗、dewhite）、§32/§32.1 的后期校准（Bloom / Vignette / N8AO）、以及 `screenshots/c5-exposure/` 已验收的 before/after 基线 —— 属**视觉重校准**，远超「发布前 P0 最小改动」范围，并会让既有验收证据失效。
- 本轮目标是**消除工程残留风险**，不是重做视觉。白区成因 ② 的根治应作为独立视觉任务排期，与本守卫解耦。

### 4.4 为什么不引入第四套曝光值

1. **语义**：`PROGRESS §84` L4085 原文以三值定义「校准坐标系」，三者是**同一坐标系下三个互斥视图各自的目标值，不是叠加值**（art-director §3.3 L204）。新增第四值会把「互斥目标」误读成「可叠加层级」，破坏 `0.78 < 0.85 < 1.18` 的单调排序语义（L205）。
2. **`nasa` 不需要新值**：F14 实测 `NasaShowroom` 不引用 `StudioEnvironment`，其曝光就是 `onCreated` 的 1.18；`exposureFor('nasa') → global` 即可，加值属冗余。
3. **单一真相源**：本次整改的全部动机就是消除「多处各写一个数字」（§1.3 A/B 漂移）。引入第四值等于在整改的同时再造一个可漂移点，且会让 `E2E-EXP-RT-01` 的断言失去唯一期望来源。
4. **§92 待重检**：art-director §3.3 L211 指出巨物化与月壤新贴图（并行会话未提交）会改变反射率，三值需在新贴图合入后重新目检 —— 那是**同一组三值的重新标定**，不是新增值。

### 4.5 归属与红线

| 项 | 归属 |
|---|---|
| `exposurePresets.ts` / 守卫 / DEV 探针 / 子组件去写入 | **engineering-lead**（本规格不实施） |
| `E2E-EXP-RT-01` 脚本实现与回归矩阵登记 | **quality-lead**（本规格不实施） |
| 站内目标值裁决与文档回写 | **用户 / 主理人 → engineering-lead** |
| 文件锁协调（与 impl-spec-1 的 `SceneCanvas` 重叠） | **主理人**（`PLAYER_VIEW_SPEC.md` §9.4） |
| 遵守 | `AGENTS.md` 红线 1/2/3、`PLAYER_VIEW_SPEC.md` §9.4 文件锁、不碰相机所有权 |

---

## 5. UX 契约引用点（防规格漂移）

> 目的：落实 art-director §4.3 L249 的契约要求，明确「可访问性档位 = Standard」应插入哪些位置。**本轮不修改 `PLAYER_VIEW_SPEC.md`**，只给插入点与建议文案，由主理人派活。

| # | 文档 / 位置 | 建议插入内容 | 理由 |
|---|---|---|---|
| C1 | `PLAYER_VIEW_SPEC.md` 头部 v0.2 声明块后（**L29 之后**） | 「**可访问性档位 = Standard**，唯一分级来源 `production/polish/PH6-ART-01-asset-audit-a11y.md` §4.1/§4.2/§4.3，交互规格见 `production/polish/specs/PH6-DES-01-a11y-ux.md`。本文所有 HUD / 输入 / 字幕行为受其特性矩阵约束；**不在本文另写一套分级**。」 | 让每个读者第一屏即见档位，避免 UX 与可访问性各写一套 |
| C2 | §1 范围（**L97–99**） | 增一行「非目标：Comprehensive 档（逐项动效强度 / 逐通道音量 / 说话人与音效字幕 / 单手与替代输入 / 手柄全映射 / 完整读屏 / >3Hz 光敏性安全）按 `PH6-ART-01` §4.3 与本文 §9.5 **押后**，不提前、不排期」 | 与 §9.5 押后口径一致，防止 Comprehensive 借 UX 名义提前 |
| C3 | §3 输入所有权「键位映射」（**L124**） | 改注「默认键位以 `keyBindings` 表为准（Standard P0-3，`PH6-DES-01` §2.4）；**V / ESC 状态机键位不在重映射范围**（避免牵动 §7 十条断言与 `e2e-m1/m3`）」 | 防硬编码 `e.code` 回潮，保护 M1 契约 |
| C4 | §6 HUD 行为（**L166–181**，尤其 L170–173 的 `data-walk-hide` 段与 L175–180 的 `WalkReticle` 段） | 增「WALK 下 `data-walk-hide` **不得隐藏**可访问性设置入口与 `aria-live` 交互提示（`PH6-DES-01` §2.1.2）；所有 HUD 含 `WalkReticle` / `InteractPrompt` 字号须满足 ≥12px × 用户缩放（Standard P0-2）」 | 防 WALK 下设置失联、防 10px 节点借 HUD 降级蒙混 |
| C5 | §7 验收断言（**L193 之后**，M3 口径演进说明之前） | 增一条「A11y-R1：可访问性 P0 六项的自动断言矩阵见 `PH6-DES-01` §2.9 / §6.1；**本文十条断言不另立可访问性数值**」 | 避免两套判据；也不动原有十条（v0.2 明令原样保留） |
| C6 | §9.2 文档权威表（**L255–259**） | 增两行：`PH6-ART-01 §4` = **可访问性分级唯一来源**；`PH6-DES-01` = **可访问性 UX 横切规格（引用关系，非第三份玩家视角规格）** | **关键**：§9.2 L260 明令「不再新建第三份规格文档」，必须澄清本文地位，否则会被误判为违规新建权威 |
| C7 | §9.5 性能优化押后（**L294–301**） | 增「Comprehensive 档与 T6-07 / T6-08 同属押后，待玩家视角 v1 验收后再评估」 | 防止把 Comprehensive 混进本版排期 |
| C8 | 后续所有 UX 文档（front-matter） | `a11y-tier: Standard` + 两文件路径引用；**禁止复制特性矩阵正文** | 单一真相源，矩阵只在 `PH6-ART-01` §4.2 演化 |
| C9 | `PH6-ART-01` §4.3 契约要求（**L249**） | 回填「已由 `PH6-DES-01` §5 落实（C1–C8）」 | 闭环 art-director 的转交请求 |
| C10 | `PH6-PHASE6-gate-review.md` L92 设计线行 | 状态回填「已交付」，并附 `E2E-EXP-RT-01` 用例 ID | 主理人登记表闭环 |

**漂移防护规则**：任何新增 / 修改「玩家视角」需求仍只改 `PLAYER_VIEW_SPEC.md`（§9.2）；可访问性**档位与矩阵**只改 `PH6-ART-01` §4；**交互规格**只改本文件。三处各司其职，交叉处用引用不用复制。

---

## 6. 验证驱动（先测后写）

### 6.1 判据矩阵

> 原则：**用例 / 人工检查表先于实现存在，并先跑出 RED**，再实现转 GREEN。这是 `PH6-PHASE6-gate-review.md` D3「先修缮量具，再跑门控」与 `PH6-QA-01` 反复强调「假绿」的同一要求。
> **当前状态**：下列自动用例 ID 均为**规格占位，脚本尚未存在**（本轮禁止写 e2e）；人工检查表亦尚未执行。

| 规格项 | 先于实现的判据 | 形态 | RED 条件（当前应满足，证明量具有效） | 转 GREEN 条件 |
|---|---|---|---|---|
| P0-1 色觉 | `A11Y-CHK-01` | 自动 | 状态节点缺 `data-a11y-shape` / `aria-label` | 四类状态均有冗余且灰度下可辨 |
| P0-2 文字 | `A11Y-CHK-02` | 自动 | 100% 档存在 `<12px` 节点；三档切换无效果 | 三档 `>= 12 × scale`、持久化、无裁切 |
| P0-3 键位 | `A11Y-CHK-03` | 自动 | `keyBindings` 不存在；改绑后动作不变化 | 改绑生效 / 冲突拒绝 / 恢复默认 / 持久化 |
| P0-4 音量 | `A11Y-CHK-04` | 自动 | 仅二值静音；取消静音回硬编码 `MASTER_LEVEL` | 五档 + 三通道生效、取消静音回用户档位 |
| P0-5 动效 | `A11Y-CHK-05` | 自动 | 白闪 / 相机晃动 / 警示灯在 `matchMedia` 命中时仍播放 | 三态判据一致、覆盖清单齐全 |
| P0-6 字幕 | `A11Y-CHK-06` | 自动 | 无字号/背景/位置属性；无 `role="status"` 清单；无统一焦点样式 | 三态生效、`aria-live` 保留、焦点可见 |
| 曝光归位 | `E2E-EXP-RT-01` | 自动 | 探针未暴露（读数为 `null`）→ **FAIL 非 skip**；或往返残留被捕获 | §3.6 A-01…A-20 全绿 |
| 架构守卫 | `E2E-EXP-RT-01` + `e2e-m3` 15/15、`e2e-m1` 16/16、`e2e-t4-10` 17/17 回归 | 自动 | 回归脚本须先处于「可运行且当前绿」状态，才能证明守卫没打破它们 | 全绿 + `tsc -b` 0 错 + `npm run build` |
| 色觉可辨性 | `A11Y-MAN-01` 检查表：3 类色觉模拟 × 4 状态 × 2 视口 | 人工 | 检查表须**先定义**（含设备 / 判据 / 留档路径），再执行 | 真人签字留档 |
| 缩放不裁切 | `A11Y-MAN-02`：1600×900 / 1366×768 / 1100 窄屏 × 150% | 人工 | 同上 | 真人签字 + 截图归档 `screenshots/` |
| 字幕与读屏 | `A11Y-MAN-03`：NVDA / 讲述人 + 亮 / 暗 3D 场对比度 | 人工 | 同上 | 真人签字留档 |
| reduced-motion 观感 | `A11Y-MAN-04`：白闪 / 晃动 / 警示灯主观目检 | 人工 | 同上 | 真人签字留档 |
| 音量听感 | `A11Y-MAN-05`：三通道平衡 / 25% 预警可闻 / 无爆音 | 人工 | 同上 | 真人签字留档 |
| 曝光白区 | `A11Y-MAN-06`：§92 巨物化 + 月壤新贴图合入后三视图重新目检（art-director §3.3 L211 / P1-7） | 人工 | **依赖 R1 裁决与并行会话合入**，本轮不排期 | 目检 + `screenshots/c5-exposure/` 并列留档 |

### 6.2 判据有效性约束

1. **e2e 断言不认文档数字**：门控只认脚本结论行（`PH6-QA-01` B-07），`E2E-EXP-RT-01` 输出 `EXP-RT OK` / `EXP-RT FAILED (n)`。
2. **禁止「等到等于目标」式断言**（§3.5 红线），防止把「最终碰巧归位」当 PASS。
3. **探针缺失即 FAIL**（§3.3），防止量具缺席造成假绿。
4. **自动断言覆盖「结构性」、人工验收覆盖「感知性」**：DOM 属性、计算字号、数值、持久化可自动；色彩可辨、不裁切观感、读屏朗读、听感、白区观感必须人工 —— 这个划分本身是 Standard 档「WCAG 2.2 AA 主要项」的落地边界。
5. **回归先行**：任何守卫 / 组件改动前，先确认 `e2e-m1/m3/t4-10` 当前绿，否则无法区分「新引入的回归」与「既有破损」（`PH6-QA-01` B-01 的 `e2e-m1` 当前 Critical 失败须先由 impl-spec-1 修复）。

### 6.3 建议值（非实测）清单 —— 全篇汇总

以下均由本规格提出，**未经实测、需用户 / 主理人 / engineering-lead 确认**：

| 类别 | 建议值 |
|---|---|
| 持久化 | key `earthgame-a11y-v1`；方案 A（寄于 `useGame.a11y` slice，`save()` 白名单不纳入）；`A11ySettings` 字段结构 |
| HUD 层级 | 设置面板 `z-[96]`；常驻跨场景区（F7）；不带 `data-walk-hide`；全控件 `stopPropagation`；`role="dialog"` + 焦点陷阱 |
| 默认值 | 色觉 ON；文字 100%（且 100% 即 ≥12px）；键位 F20 现状表；主音量 100% / 各通道 100% / 静音 false；reduced-motion 跟随系统；字幕 中 / 80% / 下 / focus ON |
| 实现方案 | 文字缩放方案 A（CSS 变量 `--a11y-text-scale`，Tailwind arbitrary value **兼容性未验证**）；形状用内联 SVG 非 Unicode；`keyBindings: Record<Action,string[]>`；三态 `effectiveReducedMotion` 纯函数；音量线性增益 `MASTER_LEVEL × level` |
| 色觉映射 | §2.8 的四组形状 / 文字 / `data-a11y-*` 契约 |
| 字幕 | 三档字号、四档背景不透明度、上/下位置 |
| 架构 | `exposurePresets.ts` 结构、`exposureFor()` 映射、守卫用订阅 `view` 的 `useEffect`、移除子组件写入 |
| 探针 | 扩展 `__r3info()` 加 `exposure` / `exposureTarget` 字段；挂载点 L242–257 DEV 块 |
| e2e | 用例 ID `E2E-EXP-RT-01`、脚本名 `e2e-a11y-exposure.mjs`、`ε = 1e-6`、稳定窗口 6 帧 / 400ms、S1–S11 + R2 复轮、P1 观察门建议、第 22 套 |
| 人工检查表 | `A11Y-MAN-01…06` 的视口 / 设备 / 判据组合 |

**`实测代码` / `文档引用` 的证据**见 §1.2 / §1.3 与 §3.2，不在本清单内。

---

## 7. 风险、待用户审批项、下一步建议

### 7.1 待裁决（用户始终掌舵，本规格不擅自定稿）

| # | 事项 | 级别 | 建议路径 |
|---|---|---|---|
| **R1** | **站内曝光权威值：`0.85`（§84 / art-director §3.3）vs `1.05`（`StationInterior.tsx:158` 实测）** | **P0 阻塞** | 主理人转 engineering-lead + 用户裁决；裁决后一次性回写 `PROGRESS §84`、`PH6-ART-01` §3.3 表、代码注释，落入 `exposurePresets.ts`。**裁决前 `E2E-EXP-RT-01` 不得硬编码站内字面值**（用符号 / 相对基线断言） |
| R2 | `StudioEnvironment.tsx:13` / `StudioLights.tsx:8` 注释「0.86」vs 代码 0.78 | P2 | 随 R1 统一到常量表，顺带修 |
| R3 | `App.tsx` 视图切换机制描述（§1.3 C）：条件渲染 + 每视图独立 SceneCanvas，非纯 CSS 显隐 | P1（影响用例时序） | 建议 art-director §3.3 L209 措辞由主理人酌情补注；**结论不变**，本规格 §3.5 / §4.2 已按实际机制设计 |
| R4 | `nasa` 视图曝光归属（F14 推出 = global 1.18） | P2 | 由 engineering-lead 确认 `NasaShowroom` 确无独立 exposure 需求；`E2E-EXP-RT-01` S8/S10 作为边界断言 |
| **R5** | **持久化方案 A（守唯一事实源红线）vs B（独立 `useA11yStore`）** | P1 | 用户 / 主理人拍板；本规格推荐 A |
| **R6** | **设置面板挂载点**：独立常驻（`App.tsx` 常驻区，全视图可达）vs 挂进 `PauseOverlay`（零 `App.tsx` 改动但 showroom/nasa 不可达 + 需改 F16 根节点语义） | P1 | 用户拍板；涉及 `App.tsx` 红线，须主理人按 §9.4 文件锁派活 |
| **R7** | `E2E-EXP-RT-01` 是否纳入发布门、定 P0 还是 P1 观察门 | P1 | 与 `PH6-PHASE6-gate-review.md` L64「音频想扩门 vs QA 定为不阻断」同批裁决；本规格建议 P1 观察门，不擅自扩门 |
| R8 | Shift 疾走 / Ctrl 慢走是否纳入键位重映射首版 | P2 | 建议首版只覆盖 8 动作（§2.4），Shift/Ctrl 列入后续 |
| R9 | 音量分级与 audio-director `PH6-AUD-01`「master 后无限幅器」的协同 | P1 | **由主理人中转**，本规格不直连 audio-director |
| R10 | `语音` 通道（§4.2 列出）是否建 | P2 | 本项目无语音资产，建议首版不建 |
| R11 | 站内白区成因 ② 的根治（改灯组） | 押后 | §4.3 已说明本轮不解耦范围，独立视觉任务 |

### 7.2 已知风险与取舍

1. **R1 未裁决前，任何硬编码站内期望值的 e2e 都会假绿或假红** —— 这是本规格把断言改为符号引用的直接原因。
2. **§92 巨物化 / 月壤新贴图为并行会话未提交改动**（art-director §3.3 L211、`PH6-QA-01` F-07）：会改变反射率，三值需重新目检；`E2E-EXP-RT-01` 须在该改动合入后重跑，否则测的是旧版本。
3. **文件锁冲突**：§4 的守卫改 `SceneCanvas.tsx`，与 impl-spec-1（M1 计时根因，`PH6-PHASE6-gate-review.md` L88）可能同文件；§2 的设置面板需 `App.tsx` 接线，属相机 / 场景所有权红线。均须主理人统一排期，避免「改到一半被覆盖」（§9.4）。
4. **`e2e-m1` 当前 Critical 失败**（B-01，1.6–2.3s > 1000ms）：本规格的「回归先行」判据（§6.2 第 5 条）依赖 impl-spec-1 先修好，否则无法区分新回归与既有破损。
5. **Tailwind v4 arbitrary value 兼容性未验证**（§2.3 方案 A）：`calc(12px*var(--a11y-text-scale))` 的转义规则须 engineering-lead 先做最小验证；若不可行退回方案 B。
6. **Standard 不等于 WCAG 2.2 AA 全合规**：§4.2 已注明 Canvas 3D 交互读屏不可达、色觉滤镜与高对比模式缺失，属 Comprehensive。本规格只承诺 §4.3 P0 六项 + 契约引用，**不对外宣称完整 AA 合规**。
7. **音量分级与静音镜像的单一事实源**：若 `PauseOverlay` 的二值按钮与面板设置不同步，会出现「面板显示 100% 但实际静音」的状态矛盾 —— 实现时须从同一 store 派生，不各存一份。
8. **reduced-motion 与 M3 插值的边界**（§2.6）：相机过渡插值是**功能契约**（`PLAYER_VIEW_SPEC.md` §7 第 7 条 / M3 P3–P5），不是装饰动效；`始终关闭` 态**不应**短路插值，否则会打破 15/15 断言。需在 UX 文档写明这一边界。

### 7.3 下一步建议（按依赖顺序）

1. **先裁决 R1**（站内曝光权威值）+ 回写文档与注释；这是 `exposurePresets.ts` 与 `E2E-EXP-RT-01` 的共同前置。
2. **裁决 R5 / R6 / R7**（持久化方案、设置面板挂载点、用例定级），主理人据此派活并协调文件锁。
3. **先写量具**：`A11Y-CHK-01…06` 与 `E2E-EXP-RT-01` 用例先落地并跑出 RED（含 §3.3 的 DEV 探针规格由 engineering-lead 实现），同时确认 `e2e-m1/m3/t4-10` 当前绿。
4. **再实现**：engineering-lead 落 `exposurePresets.ts` + 守卫 + 探针；UI 线落 `AccessibilityPanel` 与 P0 六项（按 §2 逐项规格）。
5. **回归**：`E2E-EXP-RT-01` 转 GREEN + `e2e-m1/m2/m3/t4-10/n15/loop` 全绿 + `tsc -b` / `npm run build` 0 错。
6. **人工验收**：`A11Y-MAN-01…06` 执行并签字留档；`A11Y-MAN-06` 须等 §92 与月壤贴图合入后重跑。
7. **契约回填**：落 §5 的 C1–C10 插入点，闭环 art-director §4.3 L249 与 gate-review L92。

---

## 8. 本轮合规声明

- **只读范围**：Read / Grep / Glob（读取 `PH6-ART-01`、`PLAYER_VIEW_SPEC.md`、`AGENTS.md`、`App.tsx`、`SceneCanvas.tsx`、`StudioEnvironment.tsx`、`StudioLights.tsx`、`StationInterior.tsx`、`ModelShowroom.tsx`、`FirstPersonController.tsx`、`PauseOverlay.tsx`、`InteractPrompt.tsx`、`useStore.ts`、`sound.ts`、`index.css`、`capture.mjs`、`e2e-m3.mjs`、`PH6-PHASE6-gate-review.md`、`PH6-QA-01`、`PROGRESS.md` 及 Grep 命中文件）。
- **写入范围**：**仅** `production/polish/specs/` 目录 + 本文件 `PH6-DES-01-a11y-ux.md`。
- **零改动**：未 Write/Edit 任何源码、脚本、组件、e2e；未创建 `src/` 下文件；未改 `App.tsx` / `SceneCanvas.tsx`；未碰 `src/game/*` / `src/three/*` / `src/store/*`；未 git add / commit；未启动 dev server；未跑 e2e；未与其他 worker 直连通信。
- **不推翻**：art-director 的 Standard 档判定、§4.2 特性矩阵、§4.3 P0 六项、§3.3 曝光三值语义结论，均原样引用；§1.3 的新增证据为**补充与漂移标注**，附具体位置与修复建议，不擅自改写他人结论。
- **不臆造**：所有数值标注 `实测代码` / `文档引用` / `建议值`（§6.3）；未实测的面数 / 帧率 / 听感 / 色觉可辨性一律不冒充实测；未臆造用户偏好。
- **押后遵守**：T6-07 / T6-08 与 Comprehensive 全部维度按 `PLAYER_VIEW_SPEC.md` §9.5 与 `PH6-ART-01` §4.3 押后，不提议、不排期、不提前。
- **红线遵守**：`AGENTS.md`（Tailwind class / `src/game/` 纯函数 / 状态唯一事实源 / R3F 声明式）、`PLAYER_VIEW_SPEC.md` §9.2（不新建第三份玩家视角规格）与 §9.4（文件锁 / 相机场景所有权）。
