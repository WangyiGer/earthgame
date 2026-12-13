# 阶段 D / E 极速开发路线图 · 从垂直切片到可通关 MVP

> 技术总监视角，2026-11-03。前置阅读：`AGENTS.md`（铁律）、`PROGRESS.md` §47/§48（分离 + 座舱接管）、`docs/02-游戏策划GDD-移山计划地月方舟.md`。
> 本文件替代"继续堆美术"的默认路径：**未来两阶段只做循环、不做质感**。

---

## 0. 先纠正一个前提：骨架已经完成 70%，缺的是一条缝

用户给的前提是"目前有 FPS、月面、发射台、UI、火箭模型"。实际情况比这更乐观——这些不是散件，**多数已经接线并且能跑**：

| 模块 | 现有文件 | 已经做到 | 缺什么 |
|---|---|---|---|
| 第一人称步行 | `three/FirstPersonController.tsx` + `PlayerController.tsx` | luna / earth / station **三个区域**的行走、交互门、射线拾取、地形高度贴地 | 无（够用） |
| 建造与网格 | `three/FpsBuildGhost.tsx` + `game/constants.ts` | 放置、合法性校验、三级建筑、L1+ 多阶段 | 无（够用） |
| 资源与经济 | `game/engine.ts` + `ui/TopBar` / `BottomBar` | 7 资源、Worker tick、容量、消耗 | 发射**不消耗资源**（见 D1） |
| 章节任务 | `game/objectives.ts` | 7 章 19 步、奖励、进度、演出钩子 | 发射与交会**不在任务链里** |
| 火箭发射 | `three/LunarRocket` + `RocketSequence` + `rocket/cockpit.ts` | 登舰→点火→分离→**座舱接管（0 抖动）** | 终点是白场硬切，玩家不知道刚才干了什么 |
| 地月穿梭 | `three/MoonFlight.tsx` | 地球→空间站→月球 4 段第一视角 | 与火箭线**两条平行线**，未合流 |
| 空间站 | `three/StationInterior.tsx` | 环形中庭、气闸、全息台、电梯到站厅 | 到站没有收益结算 |
| 太空电梯 | `three/ElevatorRide.tsx` + `ElevatorComplex` | 缆绳升空过场、到站 | 无 |
| 存档 | `store/useStore.ts` (`SAVE_KEY`) | localStorage 单档、结构合并兼容 | 无云端、无账号 |

**结论：不缺资产，缺的是"闭环结算点"。** 现在 `startRocket()` 不扣一颗螺丝，`commitArrival()` 不发一分资源，`ROCKET_COCKPIT` 撑 12 秒后直接白场切场景——这是整个游戏唯一一处"玩家做了决定，但世界没有反应"的地方。

所以阶段 D 的全部工作 = **在这条缝上装四个结算点**，让循环转起来。

---

## 1. 核心循环（Game Loop）

```
月面采集/建造  ──①装货扣资源──▶  发射（座舱）  ──②入轨/交会──▶
       ▲                                                        │
       │                                                        ▼
  ③返航结算 ◀── 穿梭机返月 ◀── ④对接收益（科技/补给）◀── 空间站
```

一句话：**"从月面挖出氦-3，把它装进火箭，亲手飞上去换回造更大东西的科技，再回来造。"**

### 四个结算点（这就是 D 阶段的全部）

| # | 结算点 | 触发时机 | 世界要给玩家的反馈 | 落地位置 |
|---|---|---|---|---|
| ① | 装货扣费 | `startRocket()` | 扣 `components`（箭体） + `alloy`（燃料/结构）；不足则**拒绝登舰**并在 HUD 给出缺口 | `useStore.startRocket` |
| ② | 入轨 | `cockpitReady()` 命中 | 高度/速度/推力转成"轨道数据"，余量不足则弹出"变轨失败，滑行返回"分支 | `rocket/cockpit.ts` + `CockpitView` |
| ③ | 对接收益 | 交会窗口内按 E | 卸货：`he3` 计入 `stats.he3Shipped`；发 1 点科技（解锁下一章建筑/P2 建筑） | 新增 `game/tech.ts` |
| ④ | 返航结算 | `commitArrival('luna-station')` 反向 | 月面积压的 `he3` 变成 `credits` + 推力进度推进 | `useStore.commitArrival` |

### 为什么能"快速"闭环

- 不放新场景、不建模：**全部落在已有的 9 个文件里改**（见 §3 每项的"动手文件"）；
- 循环一圈 **3–5 分钟**（点火 12s + 座舱 12s + 对接 3s + 返航 8s），可反复刷，符合 1 天 = 2 秒的时间口径；
- 唯一新增的**视觉**是 §D2 的对接演出，用现有粒子/贴图资产拼，不引新模型。

### 反设计（明确不做）

- ❌ 不做真实轨道力学（N 体 / 开普勒迭代 / 摄动）
- ❌ 不做 EVA 宇航员有骨骼动画的物理体
- ❌ 不做战斗、不做多人
- ❌ 阶段 D 期间 **冻结一切美术打磨**（远景月面噪声、发光条、金属度、Bloom 微调全部推迟）

---

## 2. 现成资源与开源库清单

原则：**能在现有代码上改 50 行的，不引库；必须引的，只用能在 R3F 里声明式挂载的**（`AGENTS.md` 红线 1）。

### 2.1 第一人称步行

| 方案 | 说明 | 结论 |
|---|---|---|
| **现有 `FirstPersonController` + drei `PointerLockControls`** | 已实现三区域行走、贴地、交互门、射线拾取 | ✅ **首选，不引库** |
| `three-mesh-bvh` | 给复杂网格做 BVH 加速射线，用于"贴地"与"挡住穿墙" | 只在 EVA/舱内需要时再引 |
| `@react-three/rapier`（pmndrs） | WASM 物理，声明式 `<RigidBody>`，与 R3F 亲和 | ⚠️ 备选；**别用它替换现有贴地逻辑**，双源高度必打架（见 §5.2） |
| `ecctrl`（pmndrs 角色控制器，基于 rapier） | 开箱即用的第三人称/第一人称角色 | ⚠️ 只在需要"跳跃/爬梯/被推动"时引；当前不需要 |
| `@react-three/cannon` | 老牌，性能不如 rapier | ❌ 不引 |

### 2.2 飞行与轨道控制

**结论：不引任何轨道库，自己写 ~120 行"伪轨道"。** 真实轨道库（`satellite.js` 的 SGP4）需要 TLE，与"可玩性优先"完全冲突。

推荐模型（够爽、够真、可控）：

```
状态：pos (Vector3), vel (Vector3), 姿态四元数
每帧：
  att  = 玩家输入（俯仰/偏航速率，带阻尼）
  dir  = 箭体 -Z（推进方向）
  vel += dir * thrust * dt / mass          // 推力
  vel *= (1 - drag * dt)                   // 伪阻力，防止无限加速
  pos += vel * dt
  // 月球引力（可选，让"掉回月面"成为失败分支）
  vel += (-MU_MOON * pos.normalize()) / len² * dt
```

接入点：`three/MoonFlight.tsx`（已有 4 段曲线可复用）、`rocket/cockpit.ts`（把 `liftTime` 的纯高度曲线换成 pos/vel 双状态）。

参考实现思路（不引依赖）：Kerbal 式 patched-conic 的极简版只需"目标天体的 SOI 半径 + 引力常数"两个数。

### 2.3 火箭与天体模型

| 来源 | 内容 | 许可 | 用法 |
|---|---|---|---|
| **NASA 3D Resources** `nasa3d.arc.nasa.gov` | 土星五号、航天飞机、登月舱、宇航服（多为 GLB/OBJ） | 公共领域（美国政府作品） | 项目已有 `NasaModel.tsx` + `nasa-assets.ts` **下载通道**，直接扩表 |
| **NASA SVS / LRO** | 真实月面影像、WAC 全球拼接 | 公共领域 | 远景月面盘贴图（替代现在的纯色灰盘） |
| **USGS Astrogeology（LOLA DEM）** | 真实月球高程 | 公共领域 | 远景盘置换贴图，解决"580 m 高硬边灰幕" |
| **Sketchfab（CC-BY / CC0 过滤）** | 高精度火箭、着陆器、舱内 | 必须署名 | 项目已有 `sketchfab-download.mjs` 批量通道 |
| **Kenney.nl** `Space Kit` / `Space Station Kit` | 低多边形太空套件 | CC0 | 占位件、道具、管线的"乐高积木" |
| **Poly Pizza / Quaternius** | CC0 低模 | CC0 | 同上，做远景填充 |
| **Solar System Scope** | 2k/8k 行星贴图 | CC BY 4.0 | 地球/月球贴图（`index.css` 已有 `moon.jpg` 之类） |

**落地顺序**：先 Kenney 占位 → 循环跑通 → 再逐件替换为 NASA/Sketchfab 高模。**不要在阶段 D 下载任何超过 20 MB 的模型。**

### 2.4 动态环境

| 需求 | 方案 | 说明 |
|---|---|---|
| 星空 | drei `<Stars />`（项目已用，见 `StationInterior.tsx`） | 够用；想要真实星座再换 HYG 星表（`astronexus/HYG-Database`，CC BY-SA）做 `Points` |
| 月面纹理 | NASA LRO WAC + 自算法线 | 替换现有纯色/低分辨率贴图 |
| 粒子 | drei `<Points>` + `PointsMaterial`，或自写 shader | 项目已有多套（`SeparationFX` / `EventFX` / `LaunchPlume`），**复用现有贴图库** |
| 体积/星云 | `three-nebula`（可选） | 只在"远景装饰"需要时引，别进主线 |
| 天空盒 | `three-stdlib` 的 `Sky` + 自定义 shader | 地球侧大气散射用（`Atmosphere.tsx` 已有） |

### 2.5 UI 框架

**结论：不引任何 UI 框架。** 现有 Tailwind v4 + `.holo-panel/.holo-btn/.scanlines` 工具类 + framer-motion + zustand 已经够撑到 MVP。

新增只做两件事：
1. **面板开合统一走 zustand**（`systemOpen` 已有），避免每个面板自己管 `useState`；
2. **占位符规范**：未实现的功能一律用 `.holo-panel` + "OFFLINE // 待接入" 灰条，禁止空白按钮。

### 2.6 音效（阶段 E 才做）

| 来源 | 内容 | 许可 |
|---|---|---|
| **Freesound**（筛 CC0） | 推进器、金属撞击、舱内嗡鸣、气闸 | CC0 |
| **NASA Audio Collection** | 真实火箭点火、任务通话 | 公共领域 |
| **Sonniss GDC Bundle** | 大量工业/科幻音效包 | 免版税（商用需读包内协议） |

接入点：新增 `src/audio/`，用 `howler` 或裸 `AudioContext`；**必须做"首次点击后才允许播放"**（浏览器自动播放限制）。

---

## 3. 阶段 D：核心玩法跑通（8 轮，每轮半天）

> 验收口径统一：`npx tsc -b` 0 错 + `vite build` 通过 + 一条 Playwright 脚本走完该轮路径 + console 0 error。

### D1 · 发射成本与装货（30 分钟）

- **动手**：`store/useStore.ts` 的 `startRocket`。
- **做法**：进舱前校验 `components >= 20 && alloy >= 40`，扣费并写 `log`；不足则 `setGameState('FPS_ACTIVE')` + `playerPrompt: '装货不足：缺 X 部件 / Y 合金'`，**不进入登舰**。
- **验收**：资源清零后按 E 登舰 → 提示弹出且相机不进过场；资源充足 → 扣费并登舰，TopBar 数值立刻下降。
- **为什么第一**：这是让"回基地造东西"有意义的唯一开关，且只改一个函数。

### D2 · 交会与对接演出（半天，本轮唯一的"视觉"活）

- **动手**：`three/RocketSequence.tsx`（`phase 4` 出口）、新增 `three/rocket/DockingFX.tsx`、`ui/CockpitHud.tsx`。
- **做法**：把 `COCKPIT_HOLD` 到点后的白场硬切，换成 3 段：
  1. 舷窗外出现空间站（复用 `StationInterior` 的外壳或一个简化环体，用现有 GLB）；
  2. 距离读数从 120 m 倒数到 0（`cockpitTelemetry` 加 `range` 字段，纯数字，不动物理）；
  3. 对齐窗口 ±X° 内按 E 才成功，否则"复飞"（回到座舱，`hold` 重置）。
- **验收**：截图 3 帧（接近 / 对齐 / 对接完成）；故意偏移后按 E → 走失败分支不穿场景。
- **注意**：别做真实六自由度对接，**读数 + 阈值判定**就够玩家"有操作感"。

### D3 · 到站收益（半天）

- **动手**：新增 `game/tech.ts`（纯函数，红线 2）、`useStore.commitArrival`、`ui/StationUI.tsx`。
- **做法**：进站即结算 `he3Shipped += 本次载货`，发 `tech += 1`；站内全息台开一个"科技树"面板（3 个节点：更快的建造 / 更大的载货 / 更省燃料），**节点效果只改 `constants.ts` 里的常数**。
- **验收**：进站前后 `stats.he3Shipped` 与 `tech` 有变化；买节点后建造速度/载货上限数值变化可见。

### D4 · 返航链路合流（半天）

- **动手**：`three/MoonFlight.tsx`（已支持 station→luna）、`FirstPersonController` 的交互门。
- **做法**：把"火箭上天"和"穿梭机返月"识别为**同一条 TravelRoute 网络的两个方向**，站内只留一个"返回月面"入口，复用 MoonFlight 的 4 段演出反向播放（`dir = -1`）。
- **验收**：空间站→月面一次完整过场，落地后 `gameState === 'FPS_ACTIVE'` 且人在 `LUNA_PLAYER_SPAWN`。

### D5 · 舱外 EVA（半天，挂点已预留）

- **动手**：`three/CockpitView.tsx`（复用 `seat.attach` 全套）、新增 `three/EvaView.tsx`、`rocket/cockpit.ts` 加 `EVA_MOUNT`。
- **做法（照用户的建议，绝不引物理）**：
  - 在 `stage2` 上新增 `EvaMount`（舱外 1.2 单位处），相机 `attach` 到它，`blend` 1 s；
  - WASD 只改一个"相对座椅的偏移向量"，**阻尼收敛**（`v *= 1 - 3dt`），限制在半径 6 单位的球壳内；
  - 喷气粒子：`Points` + 现有水滴贴图，按键时 `emitting = true`；
  - 宇航员本体不建模：见不到自己就是最好的"不用建模"。
- **验收**：按 F 出舱 → 相机在舱外 → WASD 漂浮有惯性 → 越界被拉回 → 回舱后 `worldDelta` 仍为 0（复用 §48 的探针）。

### D6 · 伪轨道变轨（半天）

- **动手**：`rocket/cockpit.ts`（`liftTime` → `pos/vel` 双状态）、`LunarRocket.tsx`（位移读取处）。
- **做法**：见 §2.2。座舱里加两个键（A/D 微调倾角，W/S 微调推力），把"高度够了就交会"变成"玩家得把速度矢量对准空间站"。
- **验收**：不操作 → 滑行回落后走失败分支；正确操作 → 交会窗口提前出现。

### D7 · 任务链缝合（30 分钟）

- **动手**：`game/objectives.ts`（纯数据）。
- **做法**：给 CH.2/CH.3 各插一步 `stat: 'he3Shipped'` 的发射任务，奖励接 D3 的 tech 点。
- **验收**：任务面板出现"首次把 X 氦-3 送上轨道"，完成后打勾并发奖励。

### D8 · e2e 全通（半天，**这是阶段 D 的唯一 Go/No-Go 指标**）

- **动手**：`scripts/e2e-loop.mjs`（复用 `scripts/lib/capture.mjs` 的取帧工具与 `flow-campaign.mjs` 的状态探针）。
- **判定条件（全绿才算 D 完成）**：
  1. 出生点走到火箭 → 按 E → `ROCKET_BOARDING`
  2. 点火 → `ROCKET_FLIGHT` → `ROCKET_COCKPIT`
  3. 交会窗口内按 E → `ROCKET_DOCKING` → `SCENE_TRANSITION` → `view === 'station'`
  4. 站内结算：`stats.he3Shipped > 0` 且 `tech >= 1`
  5. 返回月面 → `view === 'game'`、`planet === 'luna'`、`FPS_ACTIVE`
  6. 全程 `console.error` 数量 = 0
- **验收**：一次跑通 < 90 s，输出 `LOOP OK` 与 6 张关键帧截图。

---

## 4. 阶段 E：内容填充与基础打磨（6 轮）

> 前提：D8 全绿。**D8 没绿之前不要动 E 的任何一项。**

| # | 任务 | 资产接入方式 | 验收 |
|---|---|---|---|
| E1 | 三件套替换（火箭/宇航服/着陆器） | NASA 3D Resources 下 GLB → 走现有 `glb-audit.mjs` 体检 → 替换 `LunarRocket` / EVA 占位 | 三角面 < 150k，帧率不降 |
| E2 | 音效层 | Freesound CC0 + NASA Audio，放 `public/audio/` | 点火/气闸/行走/点击 4 类音，静音可切 |
| E3 | 星空与远景真实化 | HYG 星表做 `Points` + LRO DEM 做远景盘置换 | 580 m 高空俯视无硬边灰幕（**§48.11 遗留 2 关闭**） |
| E4 | 账号 + 云存档 | 见 §6 | 换设备登录进度一致 |
| E5 | 性能 | 建筑群 `InstancedMesh`、远景 LOD、贴图 KTX2、`frustumCulled` 复查 | 1080p 中端 GPU ≥ 45 fps，首屏 < 4 s |
| E6 | 手感 | 镜头微抖（分离/点火）、脚步、FOV 呼吸、HUD 动效 | 主观：连续玩 10 分钟不晕 |

---

## 5. 技术架构与排障预判（防御性编程）

### 5.1 输入控制抢占（**最高风险**，现在已经 4 套 PointerLock 使用者）

现状：`PlayerController`、`FirstPersonController`、`CockpitView`、`MoonFlight` 各自监听 `mousemove` / `requestPointerLock`。现在靠 `enabled={gameState !== 'ROCKET_COCKPIT'}` 这种**逐处打补丁**的方式维持，D5 加 EVA 后会变成 5 套。

**防御方案（D5 前必须先做，30 分钟）**：
```ts
// store 里加单一 owner
inputOwner: 'none' | 'player' | 'cockpit' | 'eva' | 'cinematic'
// 所有 mousemove 监听首行自检
if (useGame.getState().inputOwner !== 'eva') return
```
外加：`requestPointerLock` 收敛到一个 `acquirePointer()` 工具函数，**同一时刻只允许一个 owner**，切换时先 `exitPointerLock()`。

### 5.2 物理引擎引入

- **红线**：不要为了"碰撞"引 rapier。现有 `heightAt()` 贴地 + 圆柱包围足够。
- 一旦引物理，会出现**高度双源**（物理地面 vs `heightAt`），建造网格与贴地会错位，且 L1 巨构是 100+ 单位，物理体成本不可控。
- 真需要物理时（碎片、坠落的一级），**只给该物体单独开一个物理世界**，不与玩家共享。

### 5.3 EVA 碰撞体

- 舱体是**薄壳圆柱**（`BackSide`），相机穿过去就是"看到自己内脏"。EVA 期间**不做碰撞**，只做**半径软约束**：`offset.length() > 6 → 拉回`。这在真空里反而更合理（不受重力、不贴地）。

### 5.4 状态机爆炸

`GameFlowState` 已有 9 态，D 阶段还要加 `ROCKET_DOCKING`、`EVA`。再加下去每个组件都要 `includes(...)`。

**防御**：把"玩家在哪、在干什么、能不能操作"拆成三个正交字段：
```ts
view:   'game' | 'station' | 'earth' | 'showroom'   // 已有
flow:   GameFlowState                                // 演出/过渡
inputOwner: ...                                      // 谁能操作（见 5.1）
```
组件只读 `inputOwner` 决定是否响应输入，只读 `view` 决定渲染哪个场景，**不再用 `gameState` 做双重判断**。

### 5.5 后期与取帧（已知坑）

- 4 fps 取帧时 `delta` 巨大，所有 `damp/lerp` 的 `dt` 必须夹到 `0.25`（§47 踩过）；
- Playwright 实例崩溃后 GPU 上下文残留 → 后续实例整屏纯白（`VALIDATE_STATUS false`），**清场重跑即可，不是代码问题**；
- 截图脚本一律走 `scripts/lib/capture.mjs`，不要各写各的。

### 5.6 存档结构变更

`SAVE_KEY` 的 JSON 结构在 D 阶段会连续变 5 次（加 `tech`、`cargo`、`evaCount`）。老档会缺字段 → 现在 `loadSave` 用 `{...base, ...parsed}` 合并，**只对新字段安全**；如果改嵌套结构（如 `stats`）就会读到 `undefined`。

**防御**：立刻给存档加 `v: 2` 字段 + `migrate(raw)` 函数，按 `v` 逐级升级，永不直接吞老结构。

---

## 6. 账号 + 云存档（回答"全栈项目 + 用户认证"）

### 结论先说：不要自建 Node + Postgres

本项目是纯前端 Vite + R3F，自建后端意味着要额外承担：服务器部署、CORS、JWT 刷新、密码哈希、限流、备份、迁移。**这些没有一行能让游戏更好玩。**

正确做法是**托管云服务**（对标 Supabase 的形态）：数据库 + 行级权限 + 邮箱/短信/微信登录 + 文件存储 + 免密钥 LLM 调用，前端直接 SDK 调，**1 轮就能看到登录 + 云存档跑通**。

### 数据模型（3 张表就够）

```sql
-- 1. 档案（跟随账号，非存进存档）
profiles (
  id uuid pk,              -- = auth.users.id
  display_name text,
  created_at timestamptz
)

-- 2. 云存档（一个账号多槽位，未来做"多周目/回溯"）
cloud_saves (
  id uuid pk,
  user_id uuid references profiles(id),
  slot int default 0,      -- 0 = 自动存档
  payload jsonb,           -- 就是现在 localStorage 的那份 JSON
  day int, chapter int,    -- 冗余出来做排行/展示
  updated_at timestamptz,
  unique(user_id, slot)
)

-- 3. 排行榜（氦-3 累计出货，驱动玩家重复刷循环）
leaderboard (
  user_id uuid pk references profiles(id),
  he3_shipped bigint,
  best_day int
)
```

**权限关键点**：三张表全部开 RLS，策略统一为 `user_id = auth.uid()`；`leaderboard` 只读公开、写入走 `security definer` 函数，防止前端伪造战绩。

### 迁移路径（不要一次性 cutover）

1. **双写**：`useStore.save()` 里 localStorage 写完后再 `upsert` 云端（失败静默，不阻塞游戏）；
2. **云优先读**：登录态下 `loadSave()` 先拉云，拉不到再退 localStorage；
3. **兜底**：离线/未登录时行为与现在完全一致——**不能让没网的人玩不了**。

### 验收（E4 的指标）

- 换浏览器登录同一账号 → 建造进度、章节、资源完全一致；
- 未登录 → 与现在无差别（localStorage 单档）；
- 断网写入 → console 无红色错误，联网后自动补写。

---

## 7. 排期建议（按"轮次"，不按日期）

| 阶段 | 轮次 | 内容 | 累计 |
|---|---|---|---|
| D | 1 | **D1 装货扣费** + **D8 骨架先搭好**（先有 e2e 框架，后面每轮往里加断言） | 0.5 天 |
| D | 2 | D2 交会/对接演出（唯一视觉活） | 1 天 |
| D | 3 | D3 到站收益 + `tech.ts` | 1.5 天 |
| D | 4 | D4 返航合流 + §5.1 输入 owner 重构 | 2 天 |
| D | 5 | D5 EVA | 2.5 天 |
| D | 6 | D6 伪轨道变轨 | 3 天 |
| D | 7 | D7 任务链缝合 + D8 全通验收 | 3.5 天 |
| E | 8–13 | E1–E6 | +4 天 |

**关键排序理由**：D1 与 D8 先做，是因为"能自动验完整条路"比"多做两个功能"重要得多——后面每加一项，e2e 立刻告诉你有没有踩坏前面的。

---

## 8. 可直接派活的执行提示词（复制即用）

1. **D1**：在 `useStore.startRocket` 里加装货校验与扣费（`components ≥ 20`、`alloy ≥ 40`），不足时拒绝登舰并给出缺口提示；不改任何 UI 组件，只改 store 与提示文案。
2. **D8 骨架**：新建 `scripts/e2e-loop.mjs`，复用 `scripts/lib/capture.mjs`，先只断言"出生 → 登舰 → 点火 → 进座舱"四步，输出 `LOOP OK` 与关键帧截图。
3. **D2**：把 `ROCKET_COCKPIT` 的 `COCKPIT_HOLD` 到点白场切场，替换为"空间站出现 → 距离倒数 → E 键对接 ±阈值判定"三段，失败回座舱。
4. **D3**：新增 `src/game/tech.ts`（纯函数，禁止 import React/three），实现 3 个科技节点与效果常数，接入 `commitArrival` 结算。
5. **§5.1**：给 store 加 `inputOwner` 字段，把四处 `mousemove` 监听改为 owner 自检，收敛 `requestPointerLock` 到统一工具函数。
6. **D5 EVA**：新增 `EvaView.tsx`，复用 `CockpitView` 的 `attach + blend + smoothstep`，WASD 只改半径 6 内的阻尼偏移，按钮触发喷气粒子，回舱仍要求 `worldDelta === 0`。
7. **D6**：把 `rocket/cockpit.ts` 的 `liftTime` 纯高度曲线改为 `pos/vel` 双状态伪轨道（推力 + 阻尼 + 月球引力），座舱里加 A/D 倾角、W/S 推力。
8. **E4**：接入托管云服务，建 `profiles / cloud_saves / leaderboard` 三表并开 RLS，`save()` 双写、`loadSave()` 云优先、未登录退回 localStorage。

---

## 9. 一页速查：接下来 7 轮做什么

```
R1  装货扣费 + e2e 框架        → 循环有了"代价"
R2  交会/对接演出              → 循环有了"高潮"
R3  到站收益 + 科技树          → 循环有了"回报"
R4  返航合流 + 输入 owner      → 循环**闭合** ★
R5  EVA                        → 循环有了"自由"
R6  伪轨道变轨                 → 循环有了"技巧"
R7  任务缝合 + 全通验收        → 循环有了"目标"
```

**R4 结束那天，这个游戏第一次"能完整玩一遍"。**
