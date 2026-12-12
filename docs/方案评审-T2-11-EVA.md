# 方案评审 · T2-11 EVA 舱外行走

> **角色**：engineering-lead / 程基岩（技术方向 · 架构 · ADR · 方案评审）
> **任务**：T2-11（★★★★★）＋ 关联 T1-06 裁决（另见 `docs/方案评审-T1-06-存档迁移.md`）
> **日期**：2026-11-10
> **本轮性质**：**阶段一 · 方案评审（只交方案，等裁决）**。按《总览》§5.5「5 星先交方案与回滚预案再动手」、§10「5 星最后且单独排期、不与 3 星编码并行」。
> **版本**：v1.1（2026-11-10 增量勘误）—— 纳入主理人中转的 art-director 实测：主 GLB 节点契约不可破坏、`EvaView` 零可见几何、`nasa-assets.ts` 台账漂移。新增 §1.6 / §2.6 / ADR-09 / ADR-10 / §4.6 / D11–D13 / R12–R14 / M10–M11 / C12–C15。**v1.0 结论全部保留，本版只做增量，不重写既有判断。**
> **口径来源**：`流浪地球开发任务总览.md` §1.2 / §1.4 / §5.5 / §5.5.4 / §6.3 / §7 / §10；`PROGRESS.md` §48 / §70 / §72 / §75 / §97 / §100 / §101；`AGENTS.md`；`docs/外包-难任务包-v1.md` §4（包 A）/ §8（任务包 E）；`PLAYER_VIEW_SPEC.md`；**`docs/资产规格-T2-10-三件套高模.md`**（art-director 实测，经主理人中转）；现状代码实测。
> **写入边界**：本文件为唯一准许写入之一；**未写 `src/**`、`public/**`、`PROGRESS.md`、《总览》；未执行任何 `git add` / `commit`**。
> **基线实测**：`npx tsc -b` → `TSC_EXIT=0`（本轮复跑）；HEAD `7f3d988`；工作树 62 条未提交改动，并行会话已停。

---

## §0 结论摘要（先给裁决者看）

1. **基础部分无需重复产出**。《总览》§5.5.4 已给出全量规格（F 出/入舱、运动学、半径 6 软约束、指针锁、共存规则、回滚开关、人工验收、风险），`docs/外包-难任务包-v1.md` §4（包 A）又补了逐条验收标准与已知坑。**本文件不重造轮子**，只做：增量勘误 + 现状核对 + ADR 固化 + 状态机回滚链路 + 验收/回归矩阵 + 裁决清单。
2. **⚠️ 最重要的勘误：代码部分已经落地，不是「🔲 待编码」**。派活单与《总览》§5.5 总表 T2-11 行（`:555`）写「代码部分 🔲 待编码」；实测 `src/three/EvaView.tsx`（`??` 未跟踪，mtime `2026-11-09 18:28:54`）、`CockpitView` F 出舱、`LunarRocket` 挂载、`useStore` 的 `EVA_WALK` / `InputOwner='eva'`、`PlayerController` 让出指针锁、`scripts/e2e-eva.mjs` 与 `regression.mjs` 登记**全部存在**。**该状态已过期，应改为「🔧 代码已落地 · 待验真」。**
3. **特别裁决 ② 明确回答**：
   - `App.tsx` —— **不需要改，也没有改**（mtime `2026-11-06 16:24`，早于 EVA 落地；全文件无 EVA 引用）。
   - `SceneCanvas.tsx` —— **不需要改，也没有改**（mtime `2026-11-07 18:03`；挂载链是 `LunaScene.tsx:312 → LunarRocket.tsx:274 → EvaView`）。
   - `useStore.ts` **存档结构** —— **不需要改，也零字段改动**：EVA 全部状态是运行时数据，**不进 `save()` 的 30 键字段集**（见 §2.4），不触发任何存档迁移。
   - 但 `useStore.ts` 的**非存档部分**（`GameFlowState` 新增 `EVA_WALK`、`InputOwner` 新增 `'eva'`、`deriveInputOwner` 派生、`inSeat` 判定）**已改**，因此 **命中 §1.4 升星条件 2**（任务已是 5 星，不再升）。逐条判定见 §1.5。
4. **三个规格差距未兑现，且 5 星「不做降级」**：防穿模 `blockedAt` / Y 轴 ±8、出舱方向相机插值（无瞬移）、EVA 期间隐藏经营 HUD。若直接结项等于**默默降级**，违反 §5.5 铁律，必须显式裁决「补齐」或「改规格并重新评审」。详见 §1.4、§8 C2。
5. **e2e 从未验真**：`e2e-eva.mjs`（22 断言）与 `e2e-saveslots.mjs` 由 §101.1 才补登进矩阵，全项目**无实跑全绿记录**；30 用例全量从未在冻结 commit 上跑（§101.4 / `docs/验收-桌面版-检查单.md:30`）。
6. **本轮未写实现代码**。下文明列的实现清单与回归矩阵**只列不做**。
7. **【v1.1 新增 · 资产层最高约束】**：`src/three/LunarRocket.tsx:23` 硬编码 `lunar_rocket.glb`，其 `RocketBody()` 靠 GLB 内部 `rl1_*` / `rl2_*` 前缀分组、10 个锚点空节点、`RKT_*` 材质名驱动 T2-05 分离 / **T2-11 EVA 中心点** / T2-12 变轨。**任何外部 GLB 都不带这些节点，主箭体绝不可「换 URL 替换」**；EVA 的身体/出舱表现只能走「叠加独立 viewmodel / 外层外观」的补件路线。同时 `EvaView.tsx:255` 是 `return null`（**零可见几何**），出舱后玩家看不到自己——这是补件的起点，不是 bug。详见 §1.6 / ADR-09 / ADR-10。

> **v1.1 增量勘误摘要（对 team-lead 中转三点的逐条答复）**
> - **① 节点契约**：已核实 `LunarRocket.tsx:23,47-54,139,319-350`、`rocket/cockpit.ts`。**写成硬约束 + ADR-09**，并定位到比「EVA 中心点」更精确的耦合链：`EvaView.readCenter()`（`EvaView.tsx:78-82`）取的是 `stage2Ref.getWorldPosition()`，而 `stage2` group 正是由 `rl2*` mesh 与 `CockpitMount` / `RocketCameraMount` / `RocketCameraLook` 等锚点 `attach()` 而成（`LunarRocket.tsx:343-350`）。换 GLB 后 **`stage2Ref.current` 仍非 null（只是内容为空/错位），`COCKPIT_SEAT` 兜底不会被触发，失败是静默的**——半径 6 软约束、EVA 起点、相机接管会一起错。
> - **② 零几何 + 双保险开关**：`EvaView.tsx:255 return null` 已核实。原 ADR-07 的 `ENABLE_EVA` 是「功能级」开关；v1.1 补 **ADR-10 的 `ENABLE_EVA_VIEWMODEL`「外观级」开关**，两级独立、可分别回滚（参考 `ENABLE_TRANSFER` / T2-10 `ENABLE_T2_10` 先例），见 §4.6。
> - **③ 资产台账**：`nasa-assets.ts:118` `robonaut` 213,244 / `:54` `iss-full` 174,440 已超 150k；`:216` `spacesuit-z2` 台账 30,904 与 T2-10 实测 22,678 漂移。**该表是展示间资产表（`NasaShowroom` 一次只渲 1 件），不属于 T2-11 范围**，由 T2-10 Story S4 处理；本方案只登记为相邻风险 R14，不越界。
> - **「§5.5.4 是否把 EVA 当成替换资产」核对结论**：**否**。《总览》§5.5.4 全文 Grep「替换 / 资产 / GLB / 模型 / 外观 / 占位」**零命中**，它只讲状态机、相机、运动学、碰撞、回滚，**规格本身无误、无需推翻**。但存在两处需勘误：ⓐ §5.5.4「新建 `EvaView.tsx`」未规定必须有可见几何 → `return null` 合规但表现层是**规格空白**；ⓑ 真正的「替换」假设来自 **`docs/外包-难任务包-v1.md` §8 任务包 E（`:243`）**「用 CC0 高模**替换火箭 / EVA 占位 / 资产三件套**」——与源码实测冲突，须订正为「保留功能骨架 + 外层外观增强层 / EVA 可见身体补件」，见 §1.6.4、C14。

---

## §1 现状与差距（真实路径 + 行号）

### 1.1 代码现状清单（实测）

| 文件:行 | 落地内容 | 状态 |
|---|---|---|
| `src/store/useStore.ts:84-85` | `GameFlowState` 新增 `'EVA_WALK'`（注释「相机由 EvaView 接管，输入所有权 'eva'」） | ✅ |
| `src/store/useStore.ts:103` | `InputOwner` 新增 `'eva'` | ✅ |
| `src/store/useStore.ts:132-133` | `deriveInputOwner`：`EVA_WALK → 'eva'`，**优先级高于 cameraMode**（出舱 TRANSITION 也不接管） | ✅ |
| `src/store/useStore.ts:988-996` | `inSeat` 判定含 `EVA_WALK` → 保持 `enterSeat()`，防止 `exitSeat` 把 `cameraMode` 复位 ORBIT 抢相机 | ✅ |
| `src/store/useStore.ts:983-999` | 唯一输入所有权维护点（订阅内重算） | ✅ 既有架构，复用 |
| `src/three/EvaView.tsx:24` | `ENABLE_EVA = true` 一键回滚开关 | ✅ |
| `src/three/EvaView.tsx:27-34` | `EVA_TUNING`：`softRadius 6 / spring 2.4 / damping 0.12 / thrust 7 / maxSpeed 9 / lookSens 0.0022` | ✅ |
| `src/three/EvaView.tsx:36-48,58` | `EvaTelemetry` + DEV 钩子 `window.__eva` / `__evaDebug` | ✅ |
| `src/three/EvaView.tsx:78-82` | `readCenter()`：取 `stage2Ref.getWorldPosition()`，兜底 `COCKPIT_SEAT` | ✅ 对应外包 A.6 坑 3 |
| `src/three/EvaView.tsx:101-129` | `enter()`：起点 `center+(0,0.4,1.2)`、`scene.attach(camera)`、FOV 70、关 OrbitControls、**延迟一帧**请求指针锁 | ✅ |
| `src/three/EvaView.tsx:131-143` | `exit()`：恢复 `orbitControlsEnabled` / FOV、清键态 | ✅ |
| `src/three/EvaView.tsx:146-194` | 键鼠：F 回舱、WASD/Space/Shift 推进、mousemove 需 `inputOwner==='eva'` + 指针锁、click 重请求锁 | ✅ |
| `src/three/EvaView.tsx:213-253` | `useFrame`：状态门控 enter/exit、运动学积分、半径软约束、相机写入 | ✅ |
| `src/three/EvaView.tsx:234-241` | 半径 6 弹簧 `a = -k·(d-6)`，**不硬卡位置** | ✅ |
| `src/three/EvaView.tsx:243-247` | `v += a·dt` → `v *= max(0, 1-damping·dt)` → 限速 → `p += v·dt` | ✅ 无物理引擎 |
| `src/three/CockpitView.tsx:21,171-190` | F 出舱（`:175` 门控 `ROCKET_COCKPIT/APPROACH` + `ENABLE_EVA`，`:179` `setGameState('EVA_WALK')`） | ✅ |
| `src/three/CockpitView.tsx:77-115` | `enter()` 用 `seat.attach(camera)` 保持世界变换；`exit()` 用 `scene.attach(camera)` 交还 | ✅ 既有 T2-05 基建 |
| `src/three/CockpitView.tsx:227-228` | `useFrame` 用 `cockpitOwnsState(gs)` 门控 enter/exit | ✅ |
| `src/three/CockpitView.tsx:233-234` | `COCKPIT_BLEND` + `smoothstep` 回舱相机插值 | ✅ 仅回舱方向 |
| `src/three/rocket/cockpit.ts:55-57` | `cockpitOwnsState` **不含** `EVA_WALK`（相机归 EvaView） | ✅ 符合外包 A.4.1 |
| `src/three/LunarRocket.tsx:12,273-274` | `<EvaView stage2Ref={stage2} />` 常驻挂载 | ✅ |
| `src/three/LunaScene.tsx:312` | `<LunarRocket />`（→ SceneCanvas 间接挂载，**未改 SceneCanvas**） | ✅ |
| `src/three/PlayerController.tsx:697-702` | `PointerLockControls.enabled` 排除 `'eva'`（单一 `inputOwner` 判据） | ✅ |
| `scripts/e2e-eva.mjs:59-133` | 22 断言（V0/V0b/V1–V9/E1），DEV 探针注入位置验证软约束 | ⚠️ 已写、**无实跑记录** |
| `scripts/regression.mjs:56` | `eva` 登记（420s，desc「T2-11 EVA 舱外行走/惯性/半径软约束」） | ✅ §101.1 |

### 1.2 《总览》§5.5.4 基础部分的过期条目（增量勘误）

| §5.5.4 原文（行 589–603） | 判定 | 勘误 |
|---|---|---|
| 「**代码部分（待编码 🔲）**：`EvaView.tsx` + `cockpit.ts` 出舱逻辑 + 运动学积分 + 半径软约束 + 与座舱/指针锁接线 + e2e」 | ❌ **完全过期** | 上述全部已落地（11-09 18:28–18:31）；`e2e-eva.mjs` 已登记矩阵 |
| §5.5 总表 T2-11「代码部分 🔲 待编码」（`:555`） | ❌ **过期** | 应为「🔧 代码已落地 · 待验真」 |
| 「出舱期间 `InputOwner`=`walk`/`ship`」 | ❌ **与实现不符** | 实现是 **`'eva'`**（`useStore.ts:103,133`），比 `walk`/`ship` 更精确，且 `PlayerController` 明确排除 `'eva'`。**建议回写规格为 `'eva'`** |
| 「出舱时 `gameState`→`EVA_WALK`（新增状态，或复用 `WALK`），`cameraMode` 接管」 | ⚠️ **半过期** | `EVA_WALK` 已新增 ✅；但 **`cameraMode` 未被 EVA 改动**，相机所有权靠 `inputOwner='eva'` + `cockpitOwnsState=false` + `inSeat` 三处协同，不是 `cameraMode` 接管。见 ADR-02 |
| 「防穿模：与 station/rocket 网格做简易 AABB/球碰撞，`blockedAt` 复用 `N-15` `collisionRegistry`」 | ❌ **未实现** | `EvaView.tsx` 全文无 `blockedAt` / `collisionRegistry`；只有半径软约束。见 §1.4 D1 |
| 「与 M1 `WALK` 状态机共享过渡插值（`N-14` 已落地）；抖动教训 §48（相机插值必须连续，禁止瞬移）」 | ❌ **未实现（出舱方向）** | `enter()` 直接把 `pos` 设到 `center+(0,0.4,1.2)` 并写 `camera.position`，**帧间跳变**；回舱方向才有 `CockpitView` 的 `COCKPIT_BLEND`。见 §1.4 D2 |
| 「`ENABLE_EVA` 一行开关」「隔离在 `CockpitView` 之外」「延迟一帧再请求指针锁」 | ✅ **准确** | `EvaView.tsx:24` / `LunarRocket.tsx:274` / `:121-127` |
| 「人工验收项：类 `e2e-m2` 行走断言 + 出/入舱状态机往返；FPS 帧连续；半径约束不穿模」 | ⚠️ **部分未覆盖** | `e2e-eva.mjs` 无「帧间相机位移 <0.5」、无「不穿模」、无 FPS、无 `ENABLE_EVA=false` 断言。见 §6.2 |
| 「回滚预案：新增 `gameState=EVA_WALK` 与 `EvaView.tsx`，隔离在 `CockpitView` 之外」 | ✅ 方向正确但不够 | 本文件 §4 补齐**状态机退回现有相机模式的逐帧链路** |
| 「新建 `EvaView.tsx` / `cockpit.ts`」（§4 T2-11 行 `:373`） | ⚠️ **命名过期** | 实际在 `src/three/EvaView.tsx`，**未新建/未改 `src/three/rocket/cockpit.ts`**（复用其 `COCKPIT_SEAT` / `cockpitOwnsState`） |

### 1.3 `docs/外包-难任务包-v1.md` §4（包 A）逐条对照

| 包 A 要求 | 现状 | 判定 |
|---|---|---|
| A.4.1 `gameState='EVA_WALK'`；`cockpitOwnsState()` 不含 EVA | `useStore.ts:85` / `cockpit.ts:55-57` | ✅ |
| A.4.2 `v+=a·dt`、`p+=v·dt`、阻尼极小、推进 2.0–3.0 m/s²、**禁止瞬移 / 帧间连续** | `EvaView.tsx:243-247` 积分 ✅；但 `thrust=7`（建议 2–3）、`damping=0.12`（建议 0.02）；**出舱瞬移未解决** | ⚠️ 部分 |
| A.4.3 半径 6 弹簧 `k≈1.5–2.5`、不硬卡 | `spring=2.4`、`softRadius=6` | ✅ |
| A.4.4 **防穿模 `blockedAt` XZ 推回 + Y 轴 ±8** | 无 | ❌ |
| A.4.5 F 切换、出舱解除座舱、入舱恢复、指针锁延迟一帧 | `CockpitView:175-179` / `EvaView:150-153,121-127` | ✅ |
| A.4.6 `ENABLE_EVA` false 时 F 无响应、完全回到现状 | 开关存在且 4 处门控；**但无实测记录** | ⚠️ 待验 |
| A.4.7 **EVA 期间隐藏建造/经营 HUD**（复用 `data-walk-hide`） | `CameraModeLayer.tsx:41` 的判据是 `mode === 'WALK'`；EVA **不改 `cameraMode`** → body class 不挂 → HUD 不隐藏 | ❌ |
| A.5 功能 1「按 F 出舱，无黑屏/**无瞬移**」 | 出舱瞬移 | ❌ |
| A.5 功能 3「不穿出舱体、不硬卡」 | 软约束有、防穿模无 | ⚠️ |
| A.5 功能 4「朝舱体/站体飞行会被 `blockedAt` 阻挡」 | 无 | ❌ |
| A.5 功能 5「再按 F 回座舱，视角连续、指针锁恢复」 | 回舱有 `COCKPIT_BLEND`；指针锁恢复未单测 | ⚠️ |
| A.5 功能 6「`ENABLE_EVA=false` 行为与改动前完全一致」 | 未实测 | ⚠️ |
| A.5 技术 4「1440×900 稳态 ≥55 FPS（±10%）」 | 无记录 | ❌ 人工 |
| A.5 e2e 第 7 条「全程帧间相机位移最大值 <0.5」 | `e2e-eva.mjs` 无此断言 | ❌ |
| A.6 坑 1 指针锁延迟一帧 | `:121-127` | ✅ |
| A.6 坑 2 `cameraMode`/`inputOwner` 双向成对 | 走单一 `inputOwner` + `inSeat`，更稳 | ✅ |
| A.6 坑 3 锚点取实际火箭世界坐标 | `readCenter()` 用 `stage2Ref.getWorldPosition()` | ✅ |

### 1.4 差距清单（真正需要裁决的「剩余工作」）

| # | 差距 | 依据 | 严重度 |
|---|---|---|---|
| **D1** | **防穿模未实现**：`blockedAt` / `collisionRegistry` / Y 轴 ±8 全无；只靠半径 6 软约束，玩家可穿进舱体/站体 | §5.5.4 / 包 A A.4.4、A.5 功能 4 | **高**（5 星验收项） |
| **D2** | **出舱方向相机瞬移**：`enter()` 把 `pos` 直接设到舷窗外并写 `camera.position`，无 600ms 插值；违反 §48 / 包 A A.4.2「禁止瞬移」 | `EvaView.tsx:106,249` vs `CockpitView.tsx:233-234` | **高**（§48 历史教训） |
| **D3** | **EVA 期间经营 HUD 未隐藏**：`data-walk-hide` 只在 `cameraMode==='WALK'` 时生效（`CameraModeLayer.tsx:41-43` + `index.css:615-616`），EVA 不改 `cameraMode` | 包 A A.4.7 | 中 |
| **D4** | **FOV 第 5 个写手**：§97.3 曾把 4 处 FOV 写手收归一处修掉 `e2e-m2` B5 偶发；EVA 新增 `camera.fov=70`（`:114`）与恢复（`:137`）两个写手，可能与 `PlayerController` 70 / `configurePlayer` 65 / `restoreOrbit` 50 抢所有权 | `PROGRESS §97.3` / `EvaView.tsx:113-116,136-139` | **高**（回归风险） |
| **D5** | **调参与建议值偏差**：`thrust 7` vs 建议 2.0–3.0 m/s²、`damping 0.12` vs 建议 0.02/s；`spring 2.4` / `softRadius 6` 合规 | 包 A A.4.2-3 / `EvaView.tsx:27-34` | 中（手感，需真人） |
| **D6** | **红线归属冲突**：`EVA_TUNING` 数值定义在 `src/three/EvaView.tsx`，而 `AGENTS.md` 口径「数值只改 `constants.ts`」；`scene.attach(camera)` / `camera.position.copy()` / `camera.quaternion.copy()` 属命令式 three 场景图操作，与红线 1「只用 R3F 声明式、three 仅用于数学对象」字面冲突（但 `CockpitView` / `PlayerController` 既有代码普遍如此） | `AGENTS.md:15,26` | 中（**需裁决豁免**） |
| **D7** | **绕过 action 直写 store**：`useGame.setState({ orbitControlsEnabled: false })`（`:119,134`），而非收敛到 action | `useStore.ts` 状态唯一事实源口径 | 低 |
| **D8** | **e2e 覆盖缺口**：无「帧间位移 <0.5」「不穿模」「HUD 隐藏」「`ENABLE_EVA=false`」「FPS」「真实登舰链路」断言；`e2e-eva` 用快路径 `setState({gameState:'ROCKET_COCKPIT'})`（`:55`）跳过装货→登舰→点火→移交 | `e2e-eva.mjs:16-17,55` | **高** |
| **D9** | **从未验真**：`e2e-eva.mjs` 无实跑全绿记录；30 用例全量未在冻结 commit 上跑（§101.4） | `PROGRESS §101.1/§101.4`、验收检查单:30 | **高** |
| **D10** | **无人工验收记录**（真人 exe：出/入舱连续、惯性手感、≥55 FPS、桌面指针锁） | §8.7「5 星必须有人工验收记录」 | **高** |
| **D11** | **【v1.1】`EvaView.tsx:255` `return null`＝零可见几何**：出舱后看不到自己的身体/宇航服/手套。这是「表现层补件」的起点，不是功能缺陷——状态机/相机/运动学全部已落地且合规。但 §5.5.4 与包 A **均未把它列为验收项**，属规格空白 | `EvaView.tsx:255`；T2-10 规格 §1.1/§2.2 B 组裁定 | 中（**新增需求，需裁决是否纳入本期**） |
| **D12** | **【v1.1】主 GLB 节点契约未写成硬约束**：现有规格（§5.5.4 / 包 A）完全没提 `rl1_*`/`rl2_*`/锚点/`RKT_*`，一旦有人按「换 URL 换主箭体」施工，T2-05 / T2-11 / T2-12 三条 5 星链路连锁失效且**静默**（`stage2Ref` 非 null 使兜底不触发） | `LunarRocket.tsx:23,47-54,319-350`；T2-10 规格 §1.2 / D6 / R1 | **最高**（架构级） |
| **D13** | **【v1.1】外包任务包 E 措辞与源码实测冲突**：`docs/外包-难任务包-v1.md:243`「用 CC0 高模**替换火箭 / EVA 占位 / 资产三件套**」；其中「替换火箭」不可行，「EVA 占位」的「替换」易被误读为替换主 GLB | 外包文档 §8 `:243`；T2-10 规格 §1.2 / §7.2 路线 A/B/C | 中（**须订正措辞**） |

### 1.5 特别裁决项 ②：文件影响面与 §1.4 升星逐条判定

| 文件 | 是否需要改 | 实测证据 |
|---|---|---|
| `App.tsx` | **❌ 不需要、未改** | mtime `2026-11-06 16:24:56`（早于 EVA 落地 3 天）；全文件 Grep `EVA_WALK / EvaView / ENABLE_EVA / 'eva'` **零命中**；EVA 不挂 HUD 层、不改渲染条件 |
| `SceneCanvas.tsx` | **❌ 不需要、未改** | mtime `2026-11-07 18:03:40`；EVA 走 `LunaScene.tsx:312 → LunarRocket.tsx:274 → EvaView`，是**组件树内部挂载**，不触碰两线共用文件 |
| `useStore.ts` **存档结构** | **❌ 不需要、零改动** | `save()` 字段集（`useStore.ts:549-567`）不含 `gameState` / `inputOwner` / `cameraMode` / `orbitControlsEnabled` / `activeSlot`；EVA 状态全为运行时，**无新键、无新字段、无迁移链**。T1-06 的兼容矩阵完全不受影响 |
| `useStore.ts` **非存档部分** | **✅ 已改** | `:85` `EVA_WALK`、`:103` `'eva'`、`:132-133` `deriveInputOwner`、`:991` `inSeat` |

**§1.4 升星规则逐条**（命中任意一条 +1，最高 5 星）：

| # | 规则 | 判定 | 说明 |
|---|---|---|---|
| 1 | 需要改 `App.tsx` / `SceneCanvas.tsx` | ❌ 不命中 | 见上表 |
| 2 | 需要改 `useStore.ts` **且**涉及 `inputOwner` / `cameraMode` / 存档结构 | ✅ **命中** | 改了 `inputOwner` 派生与 `GameFlowState`；`cameraMode` 未改、存档结构未改，但规则为「且涉及」其中之一即成立 |
| 3 | 会改变既有存档格式或 localStorage 数据 | ❌ **不命中** | EVA 不落盘；这是与 T1-06 解耦的关键结论 |
| 4 | 需要新增物理/数学算法 | ✅ **命中** | 运动学积分 + 弹簧软约束（`EvaView.tsx:234-247`） |
| 5 | 验收要跑 ≥3 套 e2e 或需人工真机 | ✅ **命中** | `eva` + `m2` + `m3` + `t4-10` + `t2-12` + 全量 30 用例 + 真人 exe |
| 6 | 依赖外部资产 / 第三方服务 / **用户裁决未定** | ⚠️ 部分命中 | 无外部资产/服务；但 §8 的 C2/C3/C4/C5 裁决未定 |

> **结论**：T2-11 已是 5 星（§1.2「跨系统重构 / EVA 物理」标尺），**不降级、不升星**（上限 5 星）。四条命中项证明它确属 5 星；与 T1-06 的唯一耦合点是 `useStore.ts`（**不是存档结构**），见 §7。

### 1.6 【v1.1 新增】主 GLB 节点契约 —— T2-11 的最高硬约束

> 来源：主理人中转 art-director 的 `docs/资产规格-T2-10-三件套高模.md` §1.1 / §1.2 / §4.1 D6 / §4.2 / §6.3 / §7.1 R1，并由本轮**复核源码**确认。以下为可直接执行的控制清单。

#### 1.6.1 事实基线（只读实测，非推测）

| 项 | 实测 | 位置 |
|---|---|---|
| 主箭体 URL | `const GLB = '/models/rocket/lunar_rocket.glb'`（**硬编码**） | `src/three/LunarRocket.tsx:23` |
| 几何来源 | 自研 Blender 件（`电影还原工坊/blender/build_lunar_rocket.py`），实测 **25,984 tris** / 15 meshes / 6 materials / 0 贴图 | `LunarRocket.tsx:46-54`；T2-10 规格 §1.1 |
| 分组方式 | `RocketBody()` 在 `useMemo` 里**按名称**取对象并 `attach()` 成 `s1` / `s2` 两个可独立运动组 | `LunarRocket.tsx:319-350` |
| 材质映射 | `mesh.material = mats[key] ?? mats.RKT_Sooth`（按 `material.name` 查表） | `LunarRocket.tsx:335` |
| 一级分组 / 锚点 | `rl1*` 前缀 mesh；`hatch_l` / `hatch_r` / `ramp` / `rl1_marker` / `interstage` → `s1` | `:343-346` |
| 二级分组 / 锚点 | `rl2*` 前缀 mesh；`rl2_marker` / `stage2_nozzle` / **`CockpitMount`** / `RocketCameraMount` / `RocketCameraLook` → `s2` | `:343-350` |
| 座舱 / EVA 挂载 | `<CockpitView stage2Ref={stage2} />`、`<EvaView stage2Ref={stage2} />`、`RocketSequence vessel={rig}` | `LunarRocket.tsx:270-276` |
| EVA 零几何 | `return null` | `EvaView.tsx:255` |

#### 1.6.2 T2-11 的精确耦合链（比「EVA 中心点」更细，也是静默失败的根因）

```
lunar_rocket.glb 内的 rl2* mesh + CockpitMount/RocketCameraMount/RocketCameraLook 锚点
   ↓ LunarRocket.tsx:343-350  attach() 组装成 s2（stage2Ref）
   ↓ LunarRocket.tsx:274      传入 <EvaView stage2Ref={stage2} />
   ↓ EvaView.tsx:78-82        readCenter() → stage2Ref.current.getWorldPosition(center)
   ↓ EvaView.tsx:106          起点 = center + (0, 0.4, 1.2)
   ↓ EvaView.tsx:234-241      半径 6 软约束以 center 为锚
   ↓ EvaView.tsx:249-251      相机写 pos / quat
```

**关键风险（本轮新发现）**：`readCenter()` 的兜底 `COCKPIT_SEAT = [0, 6.3, 0]`（`rocket/cockpit.ts:30`，纯代码常量）**只在 `stage2Ref.current` 为 `null` 时生效**。若换成一个不带 `rl2*` / 锚点的 GLB，`s2` group **仍会存在（非 null）**，只是内容为空或世界变换错位 ⇒ 兜底不触发、无异常、无 console.error，而 EVA 中心点、起点、软约束、相机位置**一起静默错位**。这正是 5 星「写错不会当场报错」的典型，必须靠 ADR + 回归断言防住，不能靠肉眼。

#### 1.6.3 硬约束清单（控制清单 · 可立即执行）

| # | 规则 | 违反后果 |
|---|---|---|
| **H1** | **不得改 `LunarRocket.tsx:23` 的 `const GLB`**，不得删除 / 重命名 / 覆盖 `public/models/rocket/lunar_rocket.glb` | T2-05 分离 / T2-11 EVA / T2-12 变轨三条 5 星链路连锁失效 |
| **H2** | 不得改 `RocketBody()` 的 `rl1*`/`rl2*` 分派、10 个锚点名、`RKT_*` 材质名、`rocketMaterials.ts` 查表 | 分离动画 / 座舱 0 抖动（§48）/ EVA 锚点 / 涂装全部退化 |
| **H3** | 任何外部 / CC0 外观件只能挂在 **`rig` 外层 group**（T2-10 规格 D6、S2），**不得进入 `RocketBody()`**；EVA 可见代理只能挂 `camera` 子节点（viewmodel），**不得替换 `s2` 内任何节点** | 同上；且会污染 `stage2Ref` 的世界变换 |
| **H4** | `EvaView` 的状态机 / `useFrame` / `readCenter()` / `__eva` 遥测 / `ENABLE_EVA` **全部保留**，补件只增不删；新增几何必须走 **R3F 声明式 JSX**（`AGENTS.md:15`），不得用 `scene.add(new THREE.Mesh(...))` 命令式建场景 | 违反架构红线 1；且会让现有 22 断言 e2e 失去可比性 |
| **H5** | 补件必须有**独立开关**且默认可一键回到 `return null`（§4.6 双保险）；`e2e-eva.mjs` 的 V0–V9 断言在开关关闭时须**逐条保持全绿** | 无回滚粒度，5 星回滚预案失效 |
| **H6** | 人群 / 多实例同类对象必须 `<instancedMesh>` / `<points>`（`AGENTS.md:18`、T2-10 规格 R7：实例上限 `astronaut_q ×2` + `human_q ×3`） | draw call 与三角面按实例倍增，击穿 150k 预算与 ≥55 FPS |
| **H7** | 新增外观件须计入 **T2-10 双闸门预算**：同帧静态 `<150k`（推荐组合 70,480 tris / 余量 53%）+ 全场景 `triangles Δ≤+5%` / `FPS≥0.95×`（T2-10 规格 §3.1 / §7.2-3） | 帧率不降（包 A A.5 技术 4 / 本方案 M5）无法达标 |
| **H8** | 不碰 `App.tsx` / `SceneCanvas.tsx` / `useStore.ts` / `PlayerController.tsx` / `FirstPersonController.tsx`（§1.5 判定 + T2-10 规格 §7.3） | 命中 §1.4 升星条件 1、抢文件锁、放大 5 星回归面 |
| **H9** | 授权前置：CC0 零署名路线首选；若走 CC-BY 须先补 `CREDITS.md` 接入态登记；`reference-models/` **严禁作运行时 URL**（`.gitignore` 忽略，桌面版会缺模型），须拷贝 + 重命名进 `public/models/**` 并同步发布包 | 发布包缺模型 / 授权违规（T2-10 规格 D2/D3/D8 / R4） |

#### 1.6.4 「替换资产」假设核对结论与增量勘误

| 文档 | 是否把 EVA 当「替换资产」 | 结论 |
|---|---|---|
| 《总览》**§5.5.4**（T2-11 基础部分） | **否**。全文 Grep「替换 / 资产 / GLB / 模型 / 外观 / 占位」零命中；只讲状态机、相机、运动学、碰撞、回滚、验收 | **规格本身无误，无需推翻**；本文件 v1.0 的 §1.2 勘误继续有效（过期的是「代码部分 🔲 待编码」「InputOwner=walk/ship」等） |
| `docs/外包-难任务包-v1.md` **§4 包 A**（T2-11） | **否**。A.3 范围明确「**不做第三人称 EVA**」、A.2 只列可复用代码基建，无资产替换 | 但 **A.3「不做第三人称 EVA」与 T2-10 S3「第一人称可见代理」需写清边界**：viewmodel（挂 camera 的局部手套/前臂/宇航服）≠ 第三人称全身；若实现越界到第三人称，属于**扩范围**，须重新评审（§5.5 铁律） |
| `docs/外包-难任务包-v1.md` **§8 任务包 E（T2-10）`:243`** | **是**——「用 CC0 高模**替换火箭 / EVA 占位 / 资产三件套**」 | **这才是「替换」假设的真正出处，且与源码实测冲突**。增量勘误：订正为「**保留 `lunar_rocket.glb` 功能骨架 + 外层 CC0 外观增强层**（T2-10 路线 A）；**EVA 可见身体为叠加补件**（`return null` → 可选 viewmodel）；资产表为新增低面条目 + 台账校准」。路线 B（重建主箭体 + 节点适配器）在 T2-10 §7.2 已列为**不推荐**、路线 C 已否决。**该订正由主理人汇编，本轮不写外包文档**（C14） |
| T2-10 规格（art-director，本轮输入） | 已自行订正 | §1.1「三件套语义已按源码实测界定，**不是三个待换的 GLB**」；§2.2「`EvaView` 目前 `return null`，玩家出舱后看不到自己——这正是『EVA 占位』的实质」；§7.1 R1 为 🔴 最高风险。**与本方案 v1.1 完全一致，无冲突** |

#### 1.6.5 与 T2-10 Story 的边界（防越界、防并行踩踏）

- T2-10 §6.3 的 **S3「EVA 可见身体」** 独占 `src/three/EvaView.tsx`、新增 `ENABLE_EVA_VIEWMODEL`，回滚 `ENABLE_EVA_VIEWMODEL=false` 或 `ENABLE_EVA=false`；**S2「火箭外观层」** 独占 `src/three/LunarRocket.tsx`，禁止改 `const GLB` / `RocketBody()`。
- T2-10 §6.3 明确「**禁止把 S2 与 S3 并行派给两个模型**」：二者虽不同文件，但共用 `LunarRocket` 的 `rig` / `stage2Ref` 引用链，且 §7.4 双会话 e2e 互杀。
- **本方案边界**：T2-11 是**状态机 / 相机 / 运动学 / 回滚**的方案评审；可见身体属 T2-10 S3 的**表现层新增需求**。本文件只把它写成 **ADR-09 / ADR-10 + 硬约束 + 双保险开关 + 裁决项**，**不产出第三个文档、不改 T2-10 规格、不写任何实现代码**。
- `nasa-assets.ts` 峰值（`robonaut` 213,244 / `iss-full` 174,440）与 `spacesuit-z2` 台账漂移（30,904 vs 实测 22,678）属 T2-10 **S4「资产表条目」**，展示间一次只渲 1 件（`NasaShowroom.tsx:50-51`），**不在 T2-11 实现清单内**；仅登记为相邻风险 R14，避免越界。

---

## §2 数据 schema（玩家状态 / 相机 / 碰撞所需状态）

### 2.1 持久化状态：**零新增字段**

`save()` 的 30 键字段集见 T1-06 文档 §2.2。**EVA 不新增、不修改、不删除任何存档字段**，不改 `SAVE_KEY` / `slotKey` / `LEGACY_SAVE_KEYS`，不触发 `migrate`。`gameState='EVA_WALK'` 等全部属于 `useStore.ts:459-490` 的运行时初始 state，**读档后一律回到 `FPS_ACTIVE`（`:478`）**。

> **这是重要的安全属性**：页面在 EVA 中途刷新 / 崩溃 / 卸载，reload 后不会卡在 `EVA_WALK`，也不会有孤儿相机状态残留。

### 2.2 玩家状态机（`src/store/useStore.ts`）

| 状态 | 值 | 位置 | 说明 |
|---|---|---|---|
| `gameState` | `'ROCKET_COCKPIT' \| 'ROCKET_APPROACH'` → `'EVA_WALK'` → `'ROCKET_COCKPIT'` | `:85`、`:738` `setGameState` | F 键双向切换；**不经 `cameraMode`** |
| `inputOwner` | `'none' \| 'player' \| 'walk' \| 'cockpit' \| 'eva' \| 'cinematic' \| 'ship'` | `:103` | `'eva'` 为新增值 |
| `deriveInputOwner` | `EVA_WALK → 'eva'`，**优先级最高**（在 cameraMode 判定之前） | `:132-133` | 出舱 TRANSITION 也不接管 |
| `inSeat` | `COCKPIT \| APPROACH \| EVA_WALK` | `:991` | EVA 期间视为仍在「舱位序列」→ 保持 `enterSeat()`，防止 `exitSeat()` 复位 `cameraMode` 并重新启用 OrbitControls |
| `orbitControlsEnabled` | EVA 期间 `false`，退出恢复 `prevOrbit` | `:455,490`；`EvaView.tsx:117-119,134` | 与 `cinematicCamera` 取「与」后驱动 `SceneCanvas` 的 `OrbitControls.enabled` |
| `cameraMode` / `cameraTransitionTo` / `preSeatMode` / `preWalkPose` | **EVA 全程不改** | `:444-451` | 相机所有权不走 M1 状态机，见 ADR-02 |
| `pointerLockDegraded` | EVA 未使用 | `:452` | WALK 专属降级标志；EVA 用 `requestPointerLock().catch(()=>{})` + click 重请求 |
| `activeSlot` / 存档 | **完全不碰** | `:441,483` | T1-06 解耦 |

### 2.3 EVA 运行时状态（全 `useRef`，不进 store、不进存档）

| 组 | 字段 | 位置 | 用途 |
|---|---|---|---|
| 运动学 | `pos` / `vel` / `center` / `acc` / `dir` / `forward` / `right`（`THREE.Vector3`）、`dt = min(delta, 0.05)` | `:63-75,219` | 热路径**零分配**（全 ref 复用），符合 core 零热路径分配 |
| 视线 | `yaw` / `pitch`（clamp ±1.4）/ `euler`（YXZ）/ `quat` | `:66-67,71,76,221` | 第一人称朝向 |
| 输入 | `keys: Record<string, boolean>`（W/A/S/D/Space/Shift） | `:68,155-158` | 只在 `EVA_WALK` 消费 |
| 恢复快照 | `prevOrbit: boolean\|null` / `prevFov: number\|null` | `:69-70,113,117,136-140` | **回滚所需的最小状态** |
| 锚点 | `stage2Ref: RefObject<THREE.Group\|null>` → `getWorldPosition()`；兜底 `COCKPIT_SEAT=[0,6.3,0]`（`cockpit.ts:30`）、`COCKPIT_ALT=58`（`:20`） | `:78-82` | 必须取实际火箭世界坐标（包 A A.6 坑 3） |
| 调参 | `EVA_TUNING`（6 常量，见 §1.1） | `:27-34` | 手感调参入口（D5/D6） |
| 开关 | `ENABLE_EVA = true` | `:24` | 回滚点（§4.3） |
| DEV 遥测 | `EvaTelemetry`（`:36-48`）、`__evaDebug.setPos/setVel/center/enter/exit` | `:84-99,196-209` | `import.meta.env.DEV` 守卫，**生产零开销** |

### 2.4 相机所需状态

| 项 | 进入 EVA | 退出 EVA |
|---|---|---|
| `camera.parent` | `scene.attach(camera)`（`:111`；`CockpitView.exit()` 已先做一次，此处兜底） | 由 `CockpitView.enter()` 重新 `seat.attach(camera)`（`CockpitView.tsx:86`，保持世界变换不跳变） |
| `camera.position` / `quaternion` | 每帧由 `pos` / `quat` 写入（`:249-251`） | `CockpitView` 的 `COCKPIT_BLEND` 平滑插值接管（`:233-234`） |
| `camera.fov` | `70`（`:114`），`prevFov` 留底 | 恢复 `prevFov`（`:136-139`） |
| 指针锁 | 延迟一帧 `requestPointerLock()`（`:121-127`）；click 可重请求（`:177-181`） | F 回舱后由 `CockpitView` 的 click 监听接管（`:160-167`） |
| OrbitControls | `useGame.setState({ orbitControlsEnabled: false })`（`:119`） | 恢复 `prevOrbit`（`:134`） |

### 2.5 碰撞所需状态（**规格要求，现状缺失 → D1**）

| 需要 | 现状 | 若补齐需要的最小状态 |
|---|---|---|
| `collisionRegistry.blockedAt(x, z)` XZ 推回（`PROGRESS §75` / 包 A `:93,276`） | ❌ 未调用 | 每帧读 `pos.x/z` → 查询 → 推回向量；需把 `blockedAt` 以纯函数/注册表形式从 `src/three/` 引入（**不进 `src/game/`**，避免污染纯函数层） |
| Y 轴限制在舱体上下 ±8（包 A A.4.4） | ❌ 无 | `center.y ± 8` 软钳制或弹簧，与半径 6 软约束叠加（注意不要硬卡，见 ADR-05） |
| 舱体/站体网格碰撞体 | `N-15` 已有 `collisionRegistry` + `ModelWrapper` 圆足迹（`PROGRESS §75`） | 复用既有注册表，**不新增资产、不改 `src/game/constants.ts`** |

### 2.6 【v1.1 新增】外观 / 资产层所需状态（补件路线，不改变 §2.1 的「零存档新增」结论）

> `EvaView.tsx:255` 当前 `return null`，EVA **没有任何可见几何状态**。下表是「若裁决启用可见身体」所需的**最小状态集**，全部为运行时 / 组件局部，**不进 `GameState`、不进 `save()`、不进 `useStore.ts` 存档结构**（ADR-06 继续成立）。

| 状态 | 归属 | 说明 / 约束 |
|---|---|---|
| `ENABLE_EVA_VIEWMODEL` | 模块级常量（`EvaView.tsx` 或独立配置文件） | 外观级开关，与 `ENABLE_EVA` 独立；默认建议 `false` 起步（先占位后切默认值，T2-10 规格 D1） |
| 可见性门控 | **响应式真值源**（`useState` 派生或 `useGame(s => s.gameState === 'EVA_WALK')` selector） | ⚠️ **架构要点**：现有 `active = useRef(false)`（`EvaView.tsx:62`）只被 `useFrame` / 事件读取，**ref 变化不触发 React 重渲染**。把 `return null` 改成条件渲染 JSX 时，绝不能用 `active.current` 直接驱动 JSX，否则几何不出现或不同步。本轮只标出约束，**不指定具体 API**（见 §9 知识缺口） |
| 几何来源 | `useGLTF` / `ModelWrapper`，URL 指向 `public/models/**` 的**拷贝重命名件** | 严禁引用 `reference-models/`（H9 / T2-10 D3）；首选 CC0 `astronaut_pp` 8,606 tris（B1），或库内 NASA `astronaut.glb` 6,381 tris 作零下载回退 |
| 挂载点 | `camera` 子节点（**第一人称 viewmodel**） | 只挂局部代理（手套/前臂/宇航服局部），**禁止第三人称全身模型**（包 A A.3「不做第三人称 EVA」，见 §1.6.4）；不得替换 `s2` 内任何节点（H3） |
| 局部变换 | 相对 camera 的 `position` / `rotation` / `scale` | 必须随 `pos` / `quat`（`EvaView.tsx:249-251`）一起运动，保证惯性漂浮时 viewmodel 不脱节 |
| 材质 / 做旧 | `enhanceModelMaterials()` 去饱和 + 统一做旧 | T2-10 规格 D4/D7；单件 ≤3 材质优先，避免 draw call 膨胀 |
| 碰撞 | **不参与** `blockedAt` | 自身代理不参与 XZ 推回（D1 的碰撞是「舱体/站体网格」，不是玩家自身） |
| 人群 / 多实例 | `<instancedMesh>`，实例上限 `astronaut_q ×2` + `human_q ×3` | H6 / T2-10 规格 R7；三角面按实例倍增，须计入预算 |
| 预算 / 授权 | 同帧静态 `<150k`（推荐组合 70,480 tris）、`FPS≥0.95×`；CC0 或先补 `CREDITS.md` | H7 / H9 / T2-10 规格 §3.1、§5、§7.2 |
| 遥测兼容 | `__eva` / `__evaDebug` 探针**不得回归** | T2-10 规格 S3 验收：`e2e-eva` 10/10、`__eva` 探针不回归 |

> **与 §2.2–§2.5 的关系**：以上全部是**组件局部 / 渲染层**状态；`gameState` / `inputOwner` / `inSeat` / `orbitControlsEnabled` / 运动学 `pos/vel/center` 一律不动。补件是**纯叠加**，不引入新的跨层状态、不改任何既有 schema 字段。

---

## §3 架构决策记录（ADR）

> 格式：上下文 / 备选方案 / 决定 / 后果 / 状态。

### ADR-T2-11-01 · 状态机：新增 `EVA_WALK` vs 复用 `WALK`

- **上下文**：§5.5.4 原文「`gameState`→`EVA_WALK`（新增状态，**或复用 `WALK`**）」；M1 `WALK` 已有 `cameraMode` / `inputOwner='walk'` / 指针锁 / HUD 降级全套。
- **备选**：A（**采用**）新增独立 `EVA_WALK` + `'eva'`；B 复用 `WALK`；C 只加布尔 `isEVA` 标志。
- **决定**：**A**。否决 B：WALK 是月面贴地行走（有重力、`groundHeight`、碰撞），EVA 是近真空 6DOF-ish 漂浮，语义/参数/相机所有权完全不同，复用会让 `PlayerController` 的贴地逻辑与 EVA 抢 `camera`。否决 C：布尔标志会散落多处判断，违反「输入所有权单一派生」。
- **后果**：✅ `deriveInputOwner` 一处派生即可关掉 `PointerLockControls`（`PlayerController.tsx:702`）；`cockpitOwnsState` 天然不含 EVA；❌ 新增一个 `GameFlowState` 值，所有 `switch(gameState)` 需确认有兜底（实测 `DockingCamera` / `RocketSequence` 等未受影响，`tsc -b` 0 错）。**状态：已落地·追认。**

### ADR-T2-11-02 · 相机所有权：EvaView 直接接管 vs 走 `cameraMode` 状态机

- **上下文**：§5.5.4 写「`cameraMode` 接管」「与 M1 `WALK` 状态机共享过渡插值（N-14）」；实现却是 `cameraMode` **完全不变**，靠 `inputOwner='eva'` + `cockpitOwnsState=false` + `inSeat` 三处协同，`EvaView` 直接 `scene.attach(camera)` 并逐帧写 `camera.position/quaternion`。
- **备选**：
  - A（**采用，已落地**）EVA 隔离在 `cameraMode` 之外；`CockpitView.exit()` 把相机交还 scene，`EvaView` 接管；回舱时 `CockpitView.enter()` 用 `seat.attach` + `COCKPIT_BLEND` 恢复。
  - B 给 `CameraMode` 加 `'EVA'` 枚举值，走 N-14 的 600ms 过渡插值。
  - C 让 `EvaView` 复用 `FirstPersonController`（`PROGRESS §2167` 记载该文件曾是死代码，后由 M2 复用）。
- **决定**：**追认 A 为当前基线**（改动面最小、未碰 App/SceneCanvas/CameraMode*，符合 §7.1 归属与 §1.4 判定）；**但 A 的代价是 D2「出舱瞬移」**，不能默默接受。**把 B 登记为「若裁决要求无瞬移，优先补 600ms 插值或显式过渡态」的实现方向**（不一定要改 `CameraMode` 枚举，可在 `EvaView.enter()` 内做位置补间）。
- **后果**：✅ 相机所有权单一（`inputOwner` 一处）、回舱有 `COCKPIT_BLEND` 平滑、二次往返不串味；❌ 出舱方向无插值（D2）、`orbitControlsEnabled` 被直接 `setState`（D7）、FOV 新增写手（D4）。**状态：已落地·追认 + D2/D4 待裁决。**

### ADR-T2-11-03 · 输入所有权：单一 `deriveInputOwner` 派生 vs 各组件各自判断

- **上下文**：§7.3 / 路线图 §5.1 要求「输入所有权唯一维护点」；`PROGRESS §97.3` 刚修过 FOV 写手抢所有权的偶发。
- **备选**：A（**采用**）`deriveInputOwner` 订阅内重算 `inputOwner`，`EVA_WALK → 'eva'` 优先级最高；`PlayerController` / `CockpitView.onMove` / `EvaView.onMove` 都只认 `inputOwner`；B 每个组件判断 `gameState`；C 全局 `window.__evaActive` 标志。
- **决定**：**A**。否决 B/C：B 会产生多处真值源（正是 §65/§97 踩踏模式），C 绕过 store。
- **后果**：✅ `PointerLockControls.enabled` 一行排除 `'eva'` 即让出鼠标（`PlayerController.tsx:702`）；`CockpitView.onMove` 也用 `inputOwner !== 'cockpit'` 早退（`:148`），EVA 不会与座舱抢 `camera.quaternion`；❌ `inSeat` 需把 `EVA_WALK` 算进「舱位序列」（`:991`），否则 `exitSeat` 会复位 `cameraMode` 并重新启用 OrbitControls 抢相机。**这一对「cockpitOwnsState 不含 EVA / inSeat 含 EVA」是有意的双判定，不是矛盾，勿「顺手统一」。状态：已落地·追认。**

### ADR-T2-11-04 · 运动学手写 vs 引入物理引擎

- **上下文**：§5.5.4 / 包 A 红线 5「**禁止引入物理引擎**（Rapier/Cannon/Ammo）」。
- **备选**：A（**采用**）手写 `v += a·dt` / `p += v·dt` + 极小阻尼；B Rapier/Cannon；C 用 `useFrame` 直接改位置不做积分。
- **决定**：**A**。否决 B：违反红线、增加包体与 WASM 初始化、与「无 git 兜底」的 5 星回滚难度叠加。否决 C：无惯性，违背「近真空漂浮」核心手感。
- **后果**：✅ 零依赖、热路径零分配（全 `useRef`）、`dt` 封顶 0.05 防切标签页后大跳；❌ 无刚体碰撞 → 防穿模必须另做（`blockedAt`，当前 D1 缺失）。**状态：已落地·追认。**

### ADR-T2-11-05 · 半径 6 软约束：弹簧回中 vs 硬 clamp

- **上下文**：§5.5.4「半径 6 软约束…软边界不硬卡」；包 A A.4.3「允许短暂越界后回弹」。
- **备选**：A（**采用**）`dist>6` 时 `a += -k·(d-6)·dir`，`k=2.4`，不钳制位置；B `pos.setLength(6)` 硬 clamp；C 边界外直接禁用推进输入。
- **决定**：**A**。否决 B/C：硬卡会在边界产生速度突变与视角顿挫，违背 §48 连续性教训；C 会让玩家「撞墙」感突兀。
- **后果**：✅ `e2e-eva` V7a/V7b/V7c 三段验证（越界激活 / 仍在界外未被瞬移 / 向中心回落）；❌ 弹簧参数需真人手感调参（D5）；❌ **软约束不等于防穿模**，D1 仍需补。**状态：已落地·追认。**

### ADR-T2-11-06 · EVA 状态不进存档

- **上下文**：§1.4 条件 3「会改变既有存档格式」；T1-06 刚完成存档 v2 迁移（§97 修绿）。
- **备选**：A（**采用**）EVA 全部状态运行时、不落盘，读档回 `FPS_ACTIVE`；B 持久化 `evaPos/evaVel/yaw/pitch` 以便「续玩仍在舱外」；C 只存 `gameState`。
- **决定**：**A**。否决 B：存档结构变更会**命中 §1.4 条件 3**、牵动 T1-06 兼容矩阵与 `e2e-save` 30 断言，且出舱是短时演出态，续玩回座舱更符合叙事；否决 C：存半截状态会导致「读档后 `gameState=EVA_WALK` 但没有 `pos`」的孤儿态。
- **后果**：✅ T2-11 与 T1-06 在**存档层完全解耦**（特别裁决 ② 的核心结论）；中途刷新自动回 `FPS_ACTIVE`，无残留；❌ 玩家无法「保存舱外视角」（可接受，非需求）。**状态：已落地·追认。**

### ADR-T2-11-07 · 回滚机制：`ENABLE_EVA` 一行开关

- **上下文**：§5.5.4 要求「`ENABLE_EVA` 一行开关」；T2-12 已有同款 `ENABLE_TRANSFER`（§5.5.5 / `PROGRESS §80`）。
- **备选**：A（**采用**）`ENABLE_EVA` 常量 + 4 处门控；B 只靠 git revert；C 条件挂载 `<EvaView />`（改 `LunarRocket.tsx` 渲染条件）。
- **决定**：**A**。否决 B：无 git 兜底时 revert 成本高（§1.1 回滚难度 2 分）；否决 C：条件挂载会让组件卸载时 `exit()` 清理逻辑更复杂。与 T2-12 保持同一模式，架构一致性好。
- **后果**：✅ `EvaView.tsx:24 / :147 / :198 / :215` + `CockpitView.tsx:175` 共 5 处门控，false 时 F 无响应、`useFrame` 不 enter、组件 `return null`，相机完全由 `CockpitView` 管；❌ **「false 时行为与改动前完全一致」从未实测**（包 A A.5 功能 6 / D8），必须补人工/自动验证。**状态：已落地·追认 + 回滚实测待补。**

### ADR-T2-11-08 · 调参常量与命令式 three 的红线归属（**待裁决**）

- **上下文**：`EVA_TUNING` 6 个数值定义在 `src/three/EvaView.tsx:27-34`，而 `AGENTS.md:26` 要求「数值只改 `src/game/constants.ts`」；`EvaView` 使用 `scene.attach(camera)` / `camera.position.copy()` / `camera.quaternion.copy()`，与 `AGENTS.md:15`「只用 R3F 声明式、three 仅用于数学对象」字面冲突。
- **备选**：
  - A（**现状**）数值留在 three 层、相机用命令式操作（与 `CockpitView` / `PlayerController` 既有写法一致）。
  - B 把 `EVA_TUNING` 迁到 `src/game/constants.ts`（three 层 import 纯常量）。
  - C 相机改用 R3F 声明式（`<PerspectiveCamera makeDefault />` + `useFrame` 只更新 ref），全面重构。
- **决定**：**本轮不擅自改，交主理人裁决**。倾向 **B**（数值收编，成本极低、不改行为、符合红线口径）+ **对 A 的相机操作给予「相机所有权操作」的显式豁免**（因为 `CockpitView.tsx:86/106` 既有代码已是同款写法，全面 C 重构会命中 §1.4 条件 1 并放大 5 星风险）。
- **后果**：若维持 A，需在《总览》/ AGENTS 补一条「相机 attach / fov / position 写入属既有约定，不视为命令式建场景」的口径说明；若选 C，等于新增一次架构级改造，须重新评审。**状态：待裁决（§8 C3/C4）。**

### ADR-T2-11-09 · 【v1.1】主 GLB 节点契约：保留功能骨架 + 外层补件 vs 替换资产

- **上下文**：`LunarRocket.tsx:23` 硬编码 `lunar_rocket.glb`；`RocketBody()` 按 `rl1*`/`rl2*` 前缀、10 个锚点空节点、`RKT_*` 材质名组装 `s1`/`s2`（`:319-350`）。**`EvaView.readCenter()` 的锚点直接来自 `s2`（`stage2Ref`）**，见 §1.6.2 因果链。T2-10 规格 R1 将其列为 🔴 最高风险；外包任务包 E（`:243`）字面却写「替换火箭 / EVA 占位」（D13）。
- **备选方案**：
  - **A（采用 · 硬约束）保留 `lunar_rocket.glb` 功能骨架 + 外层 CC0 外观增强层 / EVA 可见代理补件**。外部件只挂 `rig` 外层（T2-10 S2）或 `camera` 子节点（S3），`const GLB` / `RocketBody()` / `rocketMaterials.ts` 零改动。
  - **B 换 URL 直接替换主 GLB**（否决）：外部件无 `rl1/rl2`、锚点、`RKT_*` → 分离动画、座舱 0 抖动、EVA 中心点、T2-12 交会目标连锁失效；且因 `stage2Ref.current` 非 null，`COCKPIT_SEAT` 兜底不触发，**失败静默、无 console.error**。
  - **C 重建主箭体 + 运行时「节点适配器」补建全部节点与材质名**（否决/不推荐）：等于新增一套外部模型绑定层，属**架构级改动**、命中 §1.4 条件 1/4，须重跑 T2-05 / T2-11 / T2-12 全部回归；T2-10 §7.2-1 已列为**路线 B（不推荐）**，且预算余量仅 13%。
  - **D Blender 重导出保名替换**（已否决）：违反 10-31「停止自制建模」口径（T2-10 §7.2-1 路线 C）。
- **决定**：**A**。把 §1.6.3 的 H1–H9 定为**控制清单级硬约束**（违反即退回，不进入验收，沿用外包文档 §2.2 强制红线口径）。**EVA 的身体/出舱表现只能走「叠加独立 viewmodel 或外层外观」路线，绝不设计成「替换主 GLB」**。
- **后果**：✅ 三条 5 星链路（T2-05 / T2-11 / T2-12）代码零改动、现有 22 断言 e2e 保持可比、无需全量重跑座舱/分离回归、不碰 `App.tsx` / `SceneCanvas.tsx` / `useStore.ts`（§1.5 判定继续成立）；❌ 外观提升受限于「外层叠加」而非「整体换模」，须另立 T2-10 S2/S3 Story 且**严格串行**（§1.6.5）；viewmodel 挂 camera 子节点的 R3F 声明式具体 API 待引擎参考确认（§9）；新增几何占用 150k 预算并需重测 M5 帧率。**状态：新增硬约束 · 待主理人确认（§8 C12）。**

### ADR-T2-11-10 · 【v1.1】EVA 可见身体：双保险开关 + 零几何起点

- **上下文**：`EvaView.tsx:255 return null`（零可见几何，D11）；现有 `ENABLE_EVA`（`:24`）是**功能级**开关（ADR-07，5 处门控），但把可见几何与功能绑在同一个开关上，就无法「只关外观、保留 EVA 玩法」。T2-10 规格 §4.2 / §6.3 S3 建议新增 `ENABLE_EVA_VIEWMODEL`，并以 `ENABLE_EVA` 作**第二重保险**；先例是 T2-12 的 `ENABLE_TRANSFER`（§5.5.5 / PROGRESS §80）与 T2-10 的 `ENABLE_T2_10`。
- **备选方案**：
  - **A（采用）双保险两级独立开关**：`ENABLE_EVA_VIEWMODEL`（外观级，默认 `false` 起步）+ 既有 `ENABLE_EVA`（功能级）。以 `return null` 为**基线起点**，补件只增不删。
  - **B 只沿用 `ENABLE_EVA`**（否决）：外观与功能绑死，出现几何/性能问题时只能整个关掉 EVA，回滚粒度过粗，5 星回滚预案不合格。
  - **C 无开关直接把 `return null` 改成可见 JSX**（否决）：无一行回滚点，违反 §5.5.4「`ENABLE_EVA` 一行开关」与 §8.7「一份回滚说明」。
  - **D 把可见性 / 资产选择写进存档或配置文件**（否决）：会命中 §1.4 条件 3（改变存档格式）、牵动 T1-06 兼容矩阵，且与「EVA 状态不进存档」（ADR-06）冲突。
- **决定**：**A**。两级开关的 4 种组合与回退路径见 §4.6；`ENABLE_EVA_VIEWMODEL=false` 时 `EvaView` 必须**逐字保持 `return null`**，`e2e-eva` 的 22 断言与 `__eva` 探针全部不回归。
- **后果**：✅ 可独立验证「外观层零回归」与「EVA 功能零回归」，任一 Story 失败可一行退回；符合 T2-10 §4.2「每步都有回滚点」与 5 星要求；❌ 需新增一个常量与一个响应式可见性真值源（§2.6：`active` 是 `useRef`，不能直接驱动 JSX）；多一处门控点需在 `e2e-eva` 补断言（D8）。**状态：待裁决（§8 C13）。**

---

## §4 迁移与回滚预案（重点：EVA 状态机怎么退回现有相机模式）

### 4.1 状态机往返图

```
        F (CockpitView:175-179)                 F (EvaView:150-153)
ROCKET_COCKPIT ───────────────► EVA_WALK ───────────────► ROCKET_COCKPIT
 / ROCKET_APPROACH              setGameState()              setGameState()
        │                            │                            │
        │ cockpitOwnsState=true      │ cockpitOwnsState=false     │ cockpitOwnsState=true
        │ inputOwner='cockpit'       │ inputOwner='eva'           │ inputOwner='cockpit'
        │ inSeat=true                │ inSeat=true（保持 enterSeat）│ inSeat=true
        │ camera.parent=seat         │ camera.parent=scene        │ camera.parent=seat
        │ FOV=prevFov                │ FOV=70                    │ FOV=prevFov
        │ OrbitControls=原值         │ OrbitControls=false        │ OrbitControls=原值
```
`deriveInputOwner`（`useStore.ts:132-133`）在每次 `set` 后由订阅（`:983-999`）重算，`inSeat` 恒为 true ⇒ **不会触发 `exitSeat()`**，因此 `cameraMode` 全程保持进入座舱时的值，M1 状态机不被扰动。

### 4.2 退回现有相机模式的逐帧链路（可核对）

**出舱方向（当前实现）**
1. `CockpitView` 键盘监听捕获 `KeyF` → `setGameState('EVA_WALK')`（`:179`）。
2. 下一帧 `CockpitView.useFrame`（`:227-228`）见 `cockpitOwnsState('EVA_WALK') === false` → `exit()`：
   - `scene.attach(camera)`（`:106`，**先交还世界变换再摘节点**，否则相机会跟座椅一起被移出场景）；
   - `seat.removeFromParent()`（`:107`）；恢复 `prevFov`（`:108-111`）。
3. 同一帧 `EvaView.useFrame`（`:215`）见 `EVA_WALK && !active` → `enter()`：
   - `if (camera.parent !== scene) scene.attach(camera)`（`:111`，兜底）；
   - 记录 `prevFov` / `prevOrbit`，设 FOV 70、关 OrbitControls（`:112-119`）；
   - `pos = center + (0,0.4,1.2)`、`vel=0`（`:106-107`）→ **⚠️ 此处即 D2 瞬移点**；
   - 延迟一帧请求指针锁（`:121-127`）。
4. `PlayerController` 因 `inputOwner='eva'` 关闭 `PointerLockControls`（`:702`）；`CockpitView.onMove` 因 `inputOwner!=='cockpit'` 早退（`:148`）。

**回舱方向（`ENABLE_EVA` 关 / F / 状态外切 / 卸载都走这条）**
1. `EvaView.exit()`（`:131-143`）：恢复 `orbitControlsEnabled = prevOrbit`、`camera.fov = prevFov`、清 `keys`，`active=false`。
2. `CockpitView.useFrame`（`:227`）见 `cockpitOwnsState(gs)===true && !active` → `enter()`：`cockpitFrame` 重算座椅、`stage2.add(seat)`、`seat.attach(camera)`（`:86`，保持世界变换不跳变），`blend=0` 起 `COCKPIT_BLEND` 平滑插值（`:233-234`）。
3. `deriveInputOwner` 重算回 `'cockpit'`；`CockpitView.onMove` 恢复消费鼠标；其 click 监听（`:160-167`）在用户手势后重请求指针锁。
4. `EvaView` 卸载时 `useEffect(() => () => exit(), [])`（`:211`）保证 `orbitControlsEnabled` / FOV 不留残留。

### 4.3 一键回滚：`ENABLE_EVA = false`

| 门控点 | 行为 |
|---|---|
| `EvaView.tsx:24` | 常量置 false |
| `CockpitView.tsx:175` | F 出舱条件不成立 → **F 无响应** |
| `EvaView.tsx:147` | 键鼠 effect 直接 return（不监听 F/WASD/鼠标） |
| `EvaView.tsx:198` | DEV 钩子不挂载 |
| `EvaView.tsx:215-216` | `useFrame` 不 `enter()`；若此前 active 则立即 `exit()` 恢复原状 |

→ 相机完全由 `CockpitView` 按 T2-05 既有逻辑管理，`useStore.ts` 里新增的 `EVA_WALK` / `'eva'` 成为**不可达枚举值**（无副作用）。与 T2-12 `ENABLE_TRANSFER` 同款（§5.5.5）。**未实测，见 §8 C7。**

### 4.4 半途失败与孤儿态怎么退

| 场景 | 退路 |
|---|---|
| **出舱瞬间刷新 / 崩溃 / 卸载** | `gameState` 不进存档 → reload 回 `FPS_ACTIVE`（`useStore.ts:478`）；不会卡在 EVA_WALK。**这是 ADR-06 的核心收益** |
| **指针锁被浏览器拒绝 / 不支持** | `requestPointerLock()?.catch(()=>{})` 静默（`:126,180`）；`onClick` 由用户手势重请求（`:177-181`）；EVA 期间键鼠仍可用（只鼠标视线失效） |
| **`stage2Ref.current` 为空（冷启动/快路径）** | `readCenter()` 兜底 `COCKPIT_SEAT`（`:81`）；`CockpitView` F 门控按 `gameState` 而非座椅挂载状态（`:174` 注释） |
| **`EVA_WALK` 被外部 action 改走**（如 `backToTitle` / `setView`） | `inSeat` 变 false → 订阅触发 `exitSeat()`（`useStore.ts:995`）→ `cameraMode` 复位 ORBIT、`orbitControlsEnabled=true`（`:768-784`）；同时 `EvaView.useFrame`（`:216`）执行 `exit()` 恢复 FOV/OrbitControls。**双路径都指向「现有相机模式」，不会悬空** |
| **FOV / OrbitControls 抢写** | `prevFov` / `prevOrbit` 快照恢复；但 §97.3 的 `e2e-m2` B5 教训表明多写手仍可能偶发 → **D4 必须回归 `e2e-m2`** |
| **`orbitControlsEnabled` 残留 false** | `exit()` + 卸载 cleanup（`:211`）双保险；若二者都未跑（极端），`backToTitle`/`exitSeat` 会重新置 true |
| **代码级回滚** | HEAD `7f3d988`；`src/three/EvaView.tsx` 与 `scripts/e2e-eva.mjs` 是 `??` 未跟踪文件（删除即回到无 EVA）；但 `CockpitView.tsx` / `LunarRocket.tsx` / `useStore.ts` 为 `M`，需逐处 revert。**本轮禁止任何 git 写操作** |

### 4.5 数据保全

- 不改任何 localStorage 键、不删用户存档（§6.3 红线 / T1-06 ADR-04）；
- `ENABLE_EVA=false` 不是靠删数据回滚，而是靠**状态不可达**；
- 出/入舱不写 `save()`，5s 自动存档在 EVA 期间照常运行但内容无 EVA 字段（无污染）。

### 4.6 【v1.1 新增】外观层双保险开关与回滚矩阵（ADR-10 落地）

> 基线起点 = `EvaView.tsx:255 return null`。**两级开关独立、可分别一行回退**，与 T2-10 规格 §4.2 S4「`ENABLE_EVA_VIEWMODEL=false`；叠加既有 `ENABLE_EVA=false`（双保险）」、§6.3 S3 回滚列一致；先例为 T2-12 `ENABLE_TRANSFER` / T2-10 `ENABLE_T2_10`。

| `ENABLE_EVA` | `ENABLE_EVA_VIEWMODEL` | 行为 | 一行回退到 |
|---|---|---|---|
| `true` | `true` | 完整 EVA 玩法 + 第一人称可见身体 | 关外观 → 下一行 |
| `true` | **`false`（推荐起步 / 当前基线）** | EVA 状态机 / 相机 / 运动学 / 软约束 / 22 断言**全部不变**，`EvaView` 仍 `return null` | 关功能 → 末行 |
| `false` | 任意 | F 无响应、`EVA_WALK` 成为不可达枚举值，相机完全由 `CockpitView` 按 T2-05 管理（§4.3） | §4.1 之前的现有相机模式 |

**逐步回滚点（对应 T2-10 §6.3 S3，串行执行，禁止 S2/S3 并行）**

| 步 | 动作 | 一行回滚 | 影响面 |
|---|---|---|---|
| 0 | 基线 `return null` + `ENABLE_EVA` | 无需回滚 | 无 |
| 1 | 常量 `ENABLE_EVA_VIEWMODEL=false` + 占位组件（`visible=false`） | 删常量 / 保持 false | `EvaView.tsx` 独占 |
| 2 | 挂 `camera` 子节点的 viewmodel JSX（R3F 声明式） | `ENABLE_EVA_VIEWMODEL=false` → 逐字回到 `return null` | `EvaView.tsx` 独占；`s2` / `const GLB` / `RocketBody()` 零改动 |
| 3 | 材质做旧 / 人群 instancedMesh / 预算校准 | 参数回退；模型文件本身不改 | 材质与预算层 |
| 4 | `e2e-eva` 探针不回归 + `m2`/`n15`/`t2-12`/`loop` 回归 + M5 帧率复测 | 逐级回退 3→1 | 只读 + 报告 |

**新增的半途失败退路（v1.1）**

| 场景 | 退路 |
|---|---|
| 可见几何 GLB 404 / 损坏 / `useGLTF` 抛错 | **必须捕获后回落 `return null`**，保证 EVA 玩法仍可用；禁止让整个 EVA 白屏或阻断 `useFrame`（`EvaView.tsx:213-253`） |
| viewmodel 与相机不同步 / 遮挡准星 | `ENABLE_EVA_VIEWMODEL=false` 一行关外观，其余不动 |
| 新增几何击穿 150k 预算 / FPS 掉出 ±10% | 同上，并回到 T2-10 §7.2-3 双闸门复测 |
| **节点契约被误改（换 `const GLB` / 删锚点）** | **开关救不了**：须恢复 `LunarRocket.tsx` 到 HEAD `7f3d988` + 删除新增 GLB 副本（T2-10 §4.2 S1/S2），并**强制重跑 `e2e-t2-12` / `e2e-loop` / `e2e-m2` 验证 `s2` 锚点链**（因此类失败静默，见 §1.6.2） |
| 授权 / 发布包缺模型 | 按 H9：拷贝重命名件 + 发布包增量同步；否则 `ENABLE_EVA_VIEWMODEL=false` 关外观 |

> **契约不变式**：`ENABLE_EVA_VIEWMODEL=false` 时，§4.1–§4.5 的状态机往返图、相机交接链路、指针锁/FOV/OrbitControls 恢复、数据保全**全部逐字成立**，不做任何修改。

---

## §5 风险预案 + 人工验收项

### 5.1 风险台账

| # | 风险 | 触发 | 影响 | 缓解 / 证据 |
|---|---|---|---|---|
| R1 | **出舱瞬移 / 视角跳变**（D2） | 按 F 出舱 | 违反 §48「相机插值必须连续」；玩家眩晕、可能被误判为 bug | 补 600ms 位置补间或显式过渡态；`e2e-eva` 补「帧间位移 <0.5」断言 |
| R2 | **FOV 写手抢所有权**（D4） | 进/出 EVA 与 WALK 交错 | `e2e-m2` B5 偶发复发（§97.3 曾修 4 处写手） | 全量回归必须含 `m2` / `m1` / `m3`；考虑把 EVA 的 FOV 写入收敛到单一处 |
| R3 | **穿模**（D1） | 朝舱体/站体推进 | 看到舱体内部/破面 | 补 `blockedAt` + Y ±8；`e2e-eva` 补穿模断言 |
| R4 | **HUD 未隐藏**（D3） | EVA 期间 | 经营 HUD 叠在舱外视角上，沉浸感破坏 | 补 `data-walk-hide` 触发（或新增 `body-eva-mode`），需 UI 线协同（§7.1） |
| R5 | **指针锁丢失 / 被拒** | 出舱瞬间、切标签、桌面 exe | 鼠标视线失效 | 延迟一帧 + click 重请求已实现；真人桌面验收 |
| R6 | **惯性手感偏差**（D5） | `thrust 7` / `damping 0.12` | 推进过猛、阻尼偏大，与「近真空」不符 | 真人试玩调参，常量集中在 `EVA_TUNING`（勿散落字面量） |
| R7 | **e2e 快路径掩盖真实链路**（D8） | `setState` 直达 `ROCKET_COCKPIT` | 装货→登舰→点火→移交→F 的真实时序未验 | 人工跑完整链路；或补一条长链路 e2e（会显著增加时长） |
| R8 | **从未验真 / 30 用例全量未跑**（D9） | 直接标 ✅ | 5 星验收硬要求未满足 | §101.4 冻结 commit 后跑 30 用例，`full:true` 报告 |
| R9 | **红线冲突未裁决**（D6） | 直接合并 | 违反 `AGENTS.md`，后续评审被退回 | §8 C3/C4 显式裁决并补口径说明 |
| R10 | **规格默默降级** | 不补 D1/D2/D3 就结项 | 违反 §5.5「5 星不做降级」铁律 | §8 C2 必须显式裁决「补齐」或「改规格重新评审」 |
| R11 | 双会话同时跑 e2e | 并行 | 互杀浏览器进程、localStorage 互相覆盖（§7.4 / §53） | 串行；确认 5190 只有一个 LISTENING |
| **R12** | **【v1.1】主 GLB 节点契约被破坏且静默失败** | 有人按「换 URL 换主箭体」施工 | `s2` 内容空/错位但 `stage2Ref.current` 非 null → `COCKPIT_SEAT` 兜底不触发 → EVA 中心点/起点/软约束/相机一起错，**无异常无 console.error**；T2-05 / T2-12 连锁失效 | **ADR-09 + H1–H3 硬约束**；禁止改 `const GLB` / `RocketBody()`；补「`__eva.center` 与 `stage2` 世界坐标一致」断言；强制重跑 `e2e-t2-12` / `e2e-loop` |
| **R13** | **【v1.1】可见几何引入后的性能 / 渲染回归** | 启用 `ENABLE_EVA_VIEWMODEL` | 三角面按 instancedMesh 实例倍增、draw call 膨胀、viewmodel 遮挡准星或与相机不同步 → M5「≥55 FPS」失守 | H6/H7 双闸门（同帧 `<150k` 推荐 70,480、`FPS≥0.95×`）；实例上限 2+3；`ENABLE_EVA_VIEWMODEL=false` 一行回退；`§2.6` 响应式可见性真值源 |
| **R14** | **【v1.1】相邻资产台账漂移（非 T2-11 范围）** | `nasa-assets.ts` 峰值条目 | `robonaut` 213,244 / `iss-full` 174,440 单件 >150k；`spacesuit-z2` 台账 30,904 vs 实测 22,678 | **不在 T2-11 实现清单内**：展示间一次只渲 1 件，由 T2-10 Story S4 处理（新增低面条目 + 校准字段，不删旧条目）。本方案仅登记，避免越界 |
| **R15** | **【v1.1】表现层扩范围到第三人称** | 实现 S3 时把 viewmodel 做成全身 | 违反包 A A.3「不做第三人称 EVA」，属扩范围，5 星须重新评审 | H3 + §1.6.4 边界：只允许挂 `camera` 的第一人称局部代理；若用户要全身，显式改规格重新评审（C13） |

### 5.2 人工验收项（**必须真人跑 exe / 真浏览器**，e2e 不能替代）

| # | 项目 | 期望 | 依据 |
|---|---|---|---|
| M1 | **真实登舰全链路 → F 出舱** | 装货 → 登舰 → 点火 → 级间分离 → 座舱移交 → F 出舱，全程无黑屏、**无瞬移**、无抖动 | §5.5.4 / 包 A A.5 功能 1；`e2e-eva` 快路径跳过此链路 |
| M2 | **出/入舱往返 + 二次往返** | 视角连续、指针锁恢复、OrbitControls/FOV 复原、无残留（人工复核 `e2e-eva` V8/V9 的体感） | 包 A A.5 功能 5 |
| M3 | **WASD + 鼠标惯性手感** | 松手后持续漂移可感知；`thrust` / `damping` 调参到「近真空」体感 | 包 A A.4.2 / D5 |
| M4 | **半径 6 软约束 + 不穿模** | 越界被柔和拉回、不硬卡；朝舱体/站体飞不穿模 | 包 A A.5 功能 3/4 / D1 |
| M5 | **稳态帧率** | 1440×900 下 EVA ≥55 FPS，与出舱前 ±10% 内 | 包 A A.5 技术 4（无自动记录，必须真人） |
| M6 | **`ENABLE_EVA=false` 回滚实测** | F 无响应、相机/输入/FOV 与改动前完全一致 | 包 A A.5 功能 6 / ADR-07（**从未实测**） |
| M7 | **EVA 期间 HUD** | 裁决「隐藏经营 HUD」后，真人确认无 HUD 叠加、准星/提示条行为正确 | D3 / 包 A A.4.7 |
| M8 | **桌面版（Tauri）指针锁** | exe 下出舱指针锁可获取/恢复、ESC 行为正常 | `docs/验收-桌面版-检查单.md` |
| M9 | **30 用例全量回归** | 冻结 commit 上 `node scripts/regression.mjs` → 30/30、`full:true`、带 `runId`/`commit` | §101.4 / 验收检查单:30 |
| **M10** | **【v1.1】可见身体只在 EVA_WALK 显示** | 若启用 viewmodel：座舱内 / 标题屏 / 回舱后**均不可见**；出舱瞬间出现且随惯性漂浮同步；不得出现第三人称全身、不得遮挡准星/提示条；`ENABLE_EVA_VIEWMODEL=false` 时逐字回到 `return null`、`__eva` 探针不回归 | T2-10 §6.3 S3 验收 / ADR-10 / §2.6 |
| **M11** | **【v1.1】主 GLB 节点契约回归（真人 + 自动）** | 真机走一次完整「级间分离 → 座舱移交 → F 出舱 → 回舱 → T2-12 交会」，确认分离姿态、座舱 0 抖动、EVA 锚点位置、交会目标均未错位；配合 `e2e-t2-12` / `e2e-loop` / `e2e-m2` 与同机位截图（`shot-separation` / `shot-cockpit`） | ADR-09 / H1–H3 / T2-10 §6.3 S2 验收 |

> 5 星强制：§8.7「至少 3 套 e2e 回归 + 一份回滚说明；5 星必须有人工验收记录」。回滚说明 = 本文件 §4（含 v1.1 §4.6）；人工验收记录 **当前缺失**（D10），M1–**M11** 均待执行。

---

## §6 实现清单与 e2e 回归矩阵（**只列，不写实现**）

> **本轮未写实现代码**：以下全部是「清单」，供裁决通过后另行排期；本轮连 `src/**` 都未打开写入。

### 6.1 实现清单

| 状态 | 项 | 文件 | 备注 |
|---|---|---|---|
| ✅ 已落地 | `EVA_WALK` / `'eva'` / `deriveInputOwner` / `inSeat` | `src/store/useStore.ts` | 见 §2.2；**存档结构零改动** |
| ✅ 已落地 | `EvaView`（运动学 / 软约束 / 指针锁 / 遥测 / `ENABLE_EVA`） | `src/three/EvaView.tsx` | `??` 未跟踪 |
| ✅ 已落地 | F 出舱门控；`enter/exit` 相机交接 | `src/three/CockpitView.tsx` | 复用 T2-05 基建 |
| ✅ 已落地 | 常驻挂载 `<EvaView>` | `src/three/LunarRocket.tsx:274` | 未碰 App/SceneCanvas |
| ✅ 已落地 | `PointerLockControls` 让出 | `src/three/PlayerController.tsx:702` | 单一 `inputOwner` 判据 |
| ✅ 已落地 | 22 断言 e2e + 矩阵登记 | `scripts/e2e-eva.mjs`、`regression.mjs:56` | 未验真 |
| ⬜ 待补（若裁决进代码部分） | **D1** `blockedAt` XZ 推回 + Y ±8 | `EvaView.tsx`（复用 `collisionRegistry`） | 包 A A.4.4 |
| ⬜ 待补 | **D2** 出舱方向 600ms 位置补间 / 过渡态 | `EvaView.enter()` | §48 / 包 A A.4.2 |
| ⬜ 待补 | **D3** EVA 期间隐藏经营 HUD | `src/ui/CameraModeLayer.tsx` + `index.css`（**UI 线**） | §7.1 归属 |
| ⬜ 待补 | **D4** FOV 写入收敛 + `m2` B5 回归 | `EvaView.tsx:113-116,136-139` | §97.3 教训 |
| ⬜ 待补 | **D8** e2e 补 5 类断言（无瞬移 / 不穿模 / HUD / `ENABLE_EVA=false` / FPS 探针） | `scripts/e2e-eva.mjs` | 包 A A.5 |
| ⬜ 待补 | **D8** 真实登舰长链路 e2e 或人工记录 | 新脚本 / M1 | 快路径掩盖 |
| ⬜ 待裁决 | **D5** `EVA_TUNING` 调参（`thrust` / `damping`） | `EvaView.tsx:27-34` | 真人试玩后定 |
| ⬜ 待裁决 | **D6** 数值迁 `constants.ts` / 命令式 three 豁免口径 | `EvaView.tsx` + `AGENTS.md` 口径说明 | ADR-08 |
| ⬜ 待裁决 | **D7** `setState({orbitControlsEnabled})` 收敛到 action | `EvaView.tsx:119,134` | 低优先 |
| ⬜ 待验真 | 单跑 `eva` / `saveslots`，再跑 30 用例全量 | `regression.mjs` 产物 | R8 / M9 |
| ⬜ 待回写（主理人） | 《总览》§5.5 总表 / §5.5.4 / §4 T2-11 行的过期状态与「`walk`/`ship`」口径 | 文档 | 本轮禁写 |
| ✅ **【v1.1】已核实（现状，勿动）** | 主 GLB 节点契约 + `EvaView.tsx:255 return null` 零几何基线 | `LunarRocket.tsx:23,319-350` / `EvaView.tsx:255` | §1.6 / ADR-09 / ADR-10 起点；**不是待修缺陷** |
| ⛔ **【v1.1】禁止项（硬约束 H1–H9）** | 不改 `const GLB` / `RocketBody()` / `rl1*`/`rl2*` / 10 锚点 / `RKT_*`；不碰 `App.tsx` / `SceneCanvas.tsx` / `useStore.ts` / `PlayerController.tsx` / `FirstPersonController.tsx`；不用命令式 three 建场景 | `src/three/LunarRocket.tsx`、`rocketMaterials.ts` 等 | 违反即退回（§1.6.3） |
| ⬜ **【v1.1】待裁决** | 是否本期启用 **EVA 可见身体** + 新增 `ENABLE_EVA_VIEWMODEL` 双保险开关（T2-10 §6.3 S3） | `EvaView.tsx` 独占 | ADR-10 / C13；默认 `false` 起步，先占位后切默认值（T2-10 D1） |
| ⬜ **【v1.1】待补（若启用外观）** | 响应式可见性真值源（`active` 是 `useRef`，不能直接驱动 JSX）；R3F 声明式 viewmodel 挂 `camera` 子节点；几何加载失败回落 `return null` | `EvaView.tsx` | §2.6 / H4；具体 R3F API 待引擎参考确认（§9） |
| ⬜ **【v1.1】待补（若启用外观）** | 材质做旧 / 人群 `<instancedMesh>` 上限 2+3 / 150k 双闸门预算 / CC0 授权与发布包同步 | 新组件 + `public/models/**` + 发布包 | H6/H7/H9 / T2-10 §3.2 / §5 |
| ⬜ **【v1.1】待补 e2e** | 3 类新断言：`__eva.center` 与 `stage2` 世界坐标一致（防 R12 静默错位）、`ENABLE_EVA_VIEWMODEL=false` 时 22 断言零回归、几何加载失败回落 `return null` | `scripts/e2e-eva.mjs` | R12 / ADR-10 / §4.6 |
| ⬜ **【v1.1】待回写（主理人）** | 订正 `docs/外包-难任务包-v1.md:243` 任务包 E「替换火箭 / EVA 占位」措辞 → 「保留功能骨架 + 外层外观层 / 可见身体补件」 | 外包文档 | D13 / C14；**本轮不写该文档** |
| ⬜ **【v1.1】待排期（主理人）** | T2-10 S2 / S3 与 T2-11 代码部分**严格串行**，且不得与 3 星并行 | 派活表 | §1.6.5 / §7.4 / C10 |

### 6.2 e2e 回归矩阵（只列，不执行）

| 套件 | 断言 | 与本任务关系 | 验真状态 |
|---|---|---|---|
| `eva` · `scripts/e2e-eva.mjs` | 22（V0/V0b/V1–V9/E1） | **主验收**：状态机 / inputOwner / 相机接管 / FOV70 / 推进惯性 / 半径软约束 / 二次往返 | ⚠️ **无实跑记录**（§101.1 仅登记） |
| `m2` · `e2e-m2.mjs` | 21 | **高风险回归**：B5 FOV 写手（§97.3）；WALK 相机所有权 | §100.3 绿（EVA 落地前口径）→ **必须重跑** |
| `m1` · `e2e-m1.mjs` | 16 | 相机过渡计时（§98.2 已改语义判据） | §100.3 绿 → 建议重跑 |
| `m3` · `e2e-m3.mjs` | 18 | WALK 插值 + HUD 降级（`data-walk-hide`） | §100.3 绿 → 建议重跑（D3 相关） |
| `t4-10` · `e2e-t4-10.mjs` | 32 | 准星 / 提示条 / 中心射线（EVA 期间行为待核实） | §100.3 绿 → 建议重跑 |
| `t2-12` · `e2e-t2-12.mjs` | 6 | **座舱状态机**：`ROCKET_APPROACH` / `ENABLE_TRANSFER` 与 F 出舱共存 | §80.5 绿 → **必须重跑** |
| `loop` 59P / `campaign` 33P / `n15` 10P / `g3` 16P | — | 全量回归（碰撞注册表 / 场景挂载 / 火箭序列） | §100.3 绿（28 用例口径） |
| `save` 30P / `offline` 13P / `saveslots` 19P | — | **验证「EVA 零存档改动」契约** | save/offline 绿；saveslots 未验真 |
| **【v1.1】节点契约回归**：`t2-12` 6P + `loop` 59P + `m2` 21P + `n15` 10P + `shot-separation` / `shot-cockpit` 同机位截图 | — | **验证 `s2` / `stage2Ref` 锚点链未被外观层污染**（R12 静默失败的唯一防线） | 现状各自有绿记录，但**从未在「EVA 外观补件」语境下联跑**；启用外观后必须重跑（ADR-09 / H1–H3 / M11） |
| **全量** · `scripts/regression.mjs` | **30 用例（24 e2e + 6 smoke）** | 5 星硬要求 ≥3 套 + 全量 | ❌ **从未在冻结 commit 上跑过**（§101.4） |

> 运行纪律：串行、确认 5190 只有一个 LISTENING、跑前清场（§7.4 / §53）；`regression.mjs` 已有 30min 陈旧锁兜底（§101.2）。
> 验收命令（**本轮未执行**）：`npx tsc -b` → `node scripts/e2e-eva.mjs` → `node scripts/e2e-m2.mjs` / `m1` / `m3` / `t4-10` / `t2-12` → `node scripts/e2e-save.mjs` / `e2e-offline.mjs` / `e2e-saveslots.mjs` → `node scripts/regression.mjs` → `npm run build` → 人工 **M1–M11**。
> **【v1.1】外观层额外门控**：若启用 `ENABLE_EVA_VIEWMODEL`，须先单跑 `e2e-eva`（22 断言 + 3 条新断言）确认 `__eva` 探针零回归，再跑上表「节点契约回归」组，最后重测 M5 帧率与 M10 可见性；`ENABLE_EVA_VIEWMODEL=false` 时这一整组可跳过（因为 `return null` 逐字不变）。

---

## §7 文件锁与独占要求

### 7.1 归属（§7.1）

- EVA 改动集中在 **主线**：`src/store/useStore.ts`（状态层）、`src/three/EvaView.tsx`（新）、`CockpitView.tsx`、`LunarRocket.tsx`、`PlayerController.tsx`、`scripts/e2e-eva.mjs`。**未改 `src/ui/`**（`StartScreen.tsx` 的改动属 T1-06）、**未改 `App.tsx` / `SceneCanvas.tsx`**（§1.5 判定）。
- 若裁决补 **D3（HUD 隐藏）**，则需改 `src/ui/CameraModeLayer.tsx` + `src/index.css` → **落入 UI 线**，必须由 UI 线交付组件/类名契约，**主线统一接线**，不得两线同时改（§7.2 #1）。
- 若裁决补 **D6 数值迁 `constants.ts`**，会碰 `src/game/constants.ts`（主线纯逻辑层，且是 T1-06 / §99 的共用文件）→ **必须与 T1-06 串行**。

### 7.2 硬约束（§7.2 / §7.3）

1. **难度 ≥4 星禁止与其他任务并行**：T2-11 与 **T1-06 都碰 `src/store/useStore.ts`**（前者 `gameState`/`inputOwner`，后者存档/槽位）→ **两任务绝不可并行**；也不得与当前 3 星编码并行（§10「5 星最后且单独排期」）。
2. 改 `CameraMode*` / `PlayerController` / `FirstPersonController` 前必须确认玩家视角会话已收尾（§7.2 #4）——EVA 已改 `PlayerController.tsx:702`，需确认 M1/M2/M3 会话收尾。
3. **动手前必查 `LastWriteTime`**（§7.2 #3）；5 星**分两阶段、方案未经确认不得动手**（§7.3 #2）→ 本文件为阶段一。
4. 任何改 `useStore.ts` 都要附「旧数据怎么办」→ **本任务答案为：不改存档、无需迁移（ADR-06）**，已写入 §2.1。

### 7.3 实测 mtime 与工作树（2026-11-10 采集）

| 文件 | mtime | git 状态 | 说明 |
|---|---|---|---|
| `src/three/EvaView.tsx` | 2026-11-09 **18:28:54** | `??` 未跟踪 | EVA 主体 |
| `src/three/CockpitView.tsx` | 2026-11-09 **18:30:34** | `M` | F 出舱 |
| `src/three/LunarRocket.tsx` | 2026-11-09 18:29:32 | `M` | 挂载 |
| `src/three/FirstPersonController.tsx` | 2026-11-09 18:28:43 | `M` | 玩家视角会话活跃过 |
| `src/store/useStore.ts` | 2026-11-09 **18:27:54** | `M` | **T1-06 与 T2-11 共用，冲突点** |
| `scripts/e2e-eva.mjs` | 2026-11-09 18:31:42 | `??` 未跟踪 | 未验真 |
| `scripts/e2e-saveslots.mjs` | 2026-11-09 18:25:32 | `??` 未跟踪 | T1-06 |
| `src/App.tsx` | 2026-11-06 16:24:56 | 未改 | **特别裁决 ② 证据** |
| `src/three/SceneCanvas.tsx` | 2026-11-07 18:03:40 | `M`（C5 自由相机，非 EVA） | **特别裁决 ② 证据** |
| `scripts/regression.mjs` | 2026-11-10 10:37:44 | `M` | §101 补登 30 用例 |
| `PROGRESS.md` / 《总览》 | 2026-11-10 10:41 / 10:36 | `M` | 主理人汇编区（本轮禁写） |

> **独占窗口建议**：文件锁区末次写入 11-09 18:27–18:31，此后仅 11-10 上午纯文档/scripts 接力（§101），并行会话已停；但工作树仍有 **62 条未提交改动**（HEAD `7f3d988`）。若裁决进入代码部分：① 单一会话独占 `useStore.ts` + `src/three/Eva*` + `CockpitView` + `LunarRocket`；② **与 T1-06 严格串行**、不与 3 星并行；③ 补 D3 时按 §7.1 走 UI 线契约；④ 先冻结 commit 再跑 30 用例全量；⑤ **禁止 git commit**（本轮用户口径）。

### 7.4 【v1.1 新增】与 T2-10 Story 的文件锁协同（跨任务独占）

| 文件 | T2-11 代码部分 | T2-10 Story | 冲突判定 |
|---|---|---|---|
| `src/three/EvaView.tsx` | D1/D2/D4/D8 补件、`ENABLE_EVA_VIEWMODEL`（若采纳） | **S3「EVA 可见身体」独占**（`return null` → 可见代理） | 🔴 **同一文件，严格串行** |
| `src/three/LunarRocket.tsx` | 挂载点 `:274`（一般不动） | **S2「火箭外观层」独占**（`rig` 外层挂 CC0 件） | 🟠 共用 `rig` / `stage2Ref` 引用链，T2-10 §6.3 明确**禁止 S2/S3 并行** |
| `src/three/nasa-assets.ts` | ❌ 不碰 | S4 独占（峰值条目 / 台账校准） | 🟢 无交叉（R14 仅登记） |
| `public/models/**`、发布包 `models/`、`CREDITS.md` | ❌ 不碰 | S1 独占（拷贝 + 重命名 + 同步） | 🟢 无交叉 |
| `src/store/useStore.ts` | **T1-06 独占**（存档 / 槽位）；T2-11 只读 `gameState`/`inputOwner` | T2-10 规格 §7.3 明确不碰 | 🔴 T1-06 与 T2-11 串行（C10） |

- **建议串行顺序（全链单一会话，任何两步都不得并行）**：
  `T1-06 代码/验真` → **`T2-11 代码部分（状态机 / 相机 / 回滚 / D1–D4 / e2e）`** → `T2-10 S1（资产入库，S2/S3 硬前置）` → `S2（火箭外观层）` → `S3（EVA 可见身体，以 T2-11 定稿的 `return null` 起点为准）` → `S4 / S5（资产表 / 性能与全量验收）`。
- 依据：T2-10 §6.3「S1 是 S2/S3/S4 的硬前置」「**禁止把 S2 与 S3 并行派给两个模型**（共用 `rig`/`stage2Ref` 引用链 + §7.4 双会话 e2e 互杀）」；《总览》§7.2 #5「≥4 星禁止与其他任务并行」、§10「5 星最后且单独排期」。
- **动手前必查 `LastWriteTime`**：`docs/资产规格-T2-10-三件套高模.md` 为 11-10 新写入（art-director 本轮交付），`src/three/EvaView.tsx` / `LunarRocket.tsx` 末次 11-09 18:28–18:29；派活前须重新 `stat` 确认无并行会话再动。
- 本轮 v1.1 **只写本文件**，未触碰上表任何源码文件。

---

## §8 待用户 / 主理人裁决清单

| # | 裁决项 | 建议 |
|---|---|---|
| **C1** | **状态回写**：T2-11 从「⬜ / 代码部分 🔲 待编码」改为「🔧 代码已落地 · 待验真」 | **必须**（现状与文档严重不符）；同时把 §5.5.4「`InputOwner`=`walk`/`ship`」订正为 `'eva'`，「`cockpit.ts` 出舱逻辑」订正为 `CockpitView.tsx` |
| **C2** | **D1/D2/D3 三个规格差距：补齐还是改规格？** | **倾向「补齐」**。§5.5 铁律「**5 星不做降级**」：不补齐而直接标 ✅ = 默默降级，不可接受。若确要裁剪范围，须**显式改规格并重新评审**，不能只改状态 |
| **C3** | **红线豁免（ADR-08）**：`scene.attach(camera)` / `camera.position.copy()` 是否视作「既有相机所有权约定」而不算违反 `AGENTS.md:15` | 建议**给予豁免并补一条口径说明**（`CockpitView.tsx:86/106` 已是同款写法）；不建议为此全面重构 R3F 声明式（会命中 §1.4 条件 1、放大 5 星风险） |
| **C4** | **调参常量归属**：`EVA_TUNING` 是否迁到 `src/game/constants.ts` | 建议**迁**（成本极低、不改行为、符合 `AGENTS.md:26`）；但会碰 T1-06 / §99 共用文件 → **必须与 T1-06 串行** |
| **C5** | **D4 FOV 写手**：是否把 EVA 的 FOV 写入收敛到单一处 | 建议**收敛**，并在回归矩阵里把 `e2e-m2` 列为强制项（§97.3 偶发教训） |
| **C6** | **D5 手感调参**：`thrust 7` / `damping 0.12` 是否按包 A 建议值（2–3 / 0.02）调整 | 建议**先真人试玩 M3 再定**，不要凭数字拍板；常量必须集中在 `EVA_TUNING` |
| **C7** | **`ENABLE_EVA=false` 回滚实测**（M6 / ADR-07） | 建议**必须补**：这是 5 星回滚预案的唯一实证，当前零记录 |
| **C8** | **D3 HUD 隐藏**是否本期做 | 建议与 C2 一并裁决；若做，按 §7.1 由 UI 线交付契约 |
| **C9** | **验真顺序**：单跑 `eva`/`saveslots` → 冻结 commit → 30 用例全量（920s+） | 建议**必须**，§101.4 门控前置 + §8.7 硬要求 |
| **C10** | **T1-06 与 T2-11 的先后** | 建议 **T1-06 先、T2-11 后，严格串行**（共用 `useStore.ts`；存档是全局底座）；两者都不得与 3 星编码并行（§10） |
| **C11** | 人工验收记录 **M1–M11** 由谁执行、何时归档 | 建议主理人/QA（quality-lead）排期；本轮不含执行。v1.1 新增 M10（可见身体只在 EVA_WALK 显示）/ M11（节点契约回归） |
| **C12** | **【v1.1】主 GLB 节点契约路线裁决（ADR-09）**：确认采用路线 A「保留功能骨架 + 外层补件」，H1–H9 升格为控制清单 | **建议批准 A**。路线 B「换 URL 替换主 GLB」会静默打断 T2-05/T2-11/T2-12 三条 5 星链路；路线 C「重建主箭体 + 节点适配器」已被 T2-10 §7.2 列为不推荐且余量仅 13%；路线 D 已否决（停止自制建模口径）。**此条不裁决，任何外观层 Story 都不得开工** |
| **C13** | **【v1.1】是否本期启用「EVA 可见身体」+ `ENABLE_EVA_VIEWMODEL` 双保险（ADR-10 / T2-10 S3）** | 建议：**采纳双保险开关设计，但启用与否单独拍板**；默认 `false` 起步、先占位截图后切默认值（T2-10 D1）。同时明确范围边界：**只允许挂 `camera` 的第一人称 viewmodel，禁止第三人称全身**（包 A A.3）；若用户要全身，属扩范围，须显式改规格重新评审（R15） |
| **C14** | **【v1.1】订正 `docs/外包-难任务包-v1.md:243` 任务包 E 措辞**（D13） | 建议由主理人把「用 CC0 高模**替换火箭 / EVA 占位 / 资产三件套**」改为「**保留 `lunar_rocket.glb` 功能骨架 + 外层 CC0 外观增强层；EVA 可见身体为叠加补件；资产表新增低面条目 + 台账校准**」。**本轮不写该文档**（超出 Output Path） |
| **C15** | **【v1.1】表现层前置未定项**：R3F 声明式 viewmodel 挂 `camera` 子节点的确切机制、150k 双闸门口径（T2-10 §7.2-3）、CC0/CC-BY 授权路线（§7.2-2） | 建议：在实现 Story 派活前，由主理人补一份 `docs/engine-reference/r3f/VERSION.md`（或等价引擎说明）并确认portal 机制；**本轮只标知识缺口，不臆造 API**（§9）。预算/授权直接沿用 T2-10 规格已裁定的推荐值，不另立口径 |

---

## §9 知识缺口与诚实声明

- 项目**不存在** `docs/architecture/`、`docs/engine-reference/<engine>/VERSION.md`、`design/gdd/`、`CLAUDE.md`、既有 `ADR-*.md`（本轮 Glob 实测）。本文件 §3 与 T1-06 文档 §3 为**首份 ADR 载体**，采用 `ADR-T2-11-0N` 局部编号，无既有编号体系可沿用。
- 无引擎版本参考文档：R3F / `@react-three/drei` / three 的具体版本未在 `AGENTS.md` 钉定（只锁了技术栈与 React 19 / TS strict / Tailwind v4）。**本文件不引用任何未经核实的引擎 API**；`requestPointerLock()` 返回 Promise 的兼容性处理（`EvaView.tsx:125-126`）已按浏览器差异做了 `?.catch` 兜底，桌面版 WebView 行为需 M8 真人确认。
- `PLAYER_VIEW_SPEC.md` 为玩家视角唯一规格源（§9 分工表），本轮**未改**；EVA 走 `inputOwner` 而非 `cameraMode` 是否需要在 SPEC 里补一节，交主理人裁决（§1.2 半过期条目）。
- 未核实项：EVA 期间 `WalkReticle` / `InteractPrompt`（T4-10）与 `WalkInteractProbe` 的实际行为（D3 相关，列为待核实而非断言）；Tauri 桌面指针锁行为（M8）。
- `e2e-eva.mjs` **实跑结果全项目无记录**；本文所有「已落地」判断基于源码与 `regression.mjs` 登记，**不等于已验收**。

**【v1.1 新增的知识缺口 / 引用边界】**

- **R3F 声明式 viewmodel 挂 `camera` 子节点的确切机制未核实**：项目无 `docs/engine-reference/`，`AGENTS.md` 只锁技术栈不锁 R3F 版本。**本文件只写「必须 R3F 声明式 JSX、不得命令式 `scene.add`」（H4）与「`active` 是 `useRef`，不能直接驱动 JSX，需响应式真值源」（§2.6），不指定 `createPortal` / `camera.add` 等具体 API**，避免臆造。实现前须补引擎参考（C15）。
- **GLB 二进制未自行复核**：`lunar_rocket.glb` 25,984 tris、候选 `astronaut_pp` 8,606 tris、同帧 70,480/150,000 预算、以及 `spacesuit-z2` 实测 22,678，均**引自 `docs/资产规格-T2-10-三件套高模.md` 的实测/估算标注**，本轮未解析 GLB JSON chunk 复算。本轮仅复核了源码侧：`LunarRocket.tsx:23,47-54,319-350`、`EvaView.tsx:255`、`nasa-assets.ts:54/118/216`（`174440` / `213244` / `30904` 三个台账字段值）。
- `NasaShowroom.tsx:50-51`「一次只渲 1 件」引自 T2-10 规格 §2.3，本轮**未读该组件源码**；仅用于判定 R14 不属 T2-11 范围，不作为 T2-11 验收依据。
- **「EVA 可见身体」是 T2-10 S3 新增的表现层需求，不是 T2-11 既有验收项**：§5.5.4 / 包 A 从未规定 `EvaView` 必须有可见几何；本文件把它写成 ADR + 硬约束 + 裁决项，**不代表 T2-11 现状不合规**（`return null` 满足既有规格）。
- T2-10 规格与本方案 v1.1 **无冲突**：其 §1.1 / §2.2 / §7.1 R1 已自行订正「三件套不是三个待换的 GLB」，与 ADR-09 结论一致；冲突只存在于**外包文档任务包 E `:243` 的旧措辞**（D13 / C14）。

---

## §10 声明

- **本轮未写实现代码**：未创建/修改任何 `src/**`、`public/**` 文件；未改 `PROGRESS.md`、《总览》；未执行 `git add` / `git commit` / `checkout` / `stash` / `clean`。
- 本轮只写入两份文档：`docs/方案评审-T2-11-EVA.md`（本文件）与 `docs/方案评审-T1-06-存档迁移.md`。
- 本轮执行的命令均为只读或验证性质：`Read` / `Grep` / `Glob` / `stat` / `git log` / `git status --short` / `npx tsc -b`（0 错）。**未启动 dev server、未跑任何 e2e、未跑全量回归。**
- §6 的实现清单与回归矩阵**只列不做**，等主理人裁决后方可进入代码部分；§4 的回滚链路为**对既有实现的架构追认与补全**，不是新增实现。
- **【v1.1】本版为增量勘误**：仅修改本文件（`docs/方案评审-T2-11-EVA.md`），新增 §1.6 / §2.6 / ADR-09 / ADR-10 / §4.6 / §7.4 与 D11–D13、R12–R15、M10–M11、C12–C15；**v1.0 的全部结论、ADR-01–08、状态机回滚链路均保留未推翻**。
- **【v1.1】仍未写实现代码**：为核实的 `Read` 全部落在 `src/**` 只读、`docs/**` 只读；未写 `src/**`、`public/**`、`PROGRESS.md`、《总览》、外包文档、`docs/资产规格-T2-10-三件套高模.md`；未执行 `git add` / `commit` / `checkout` / `stash` / `clean`；未起 dev server、未跑 e2e、未跑全量回归。本轮 v1.1 的命令均为只读（`Read` / `Grep` / `Bash wc+grep 章节定位`）。
