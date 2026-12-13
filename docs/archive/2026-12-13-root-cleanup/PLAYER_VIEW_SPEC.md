# 玩家第一人称行走 · 规格 v0.2

> **本文件是「玩家视角」需求的唯一规格来源（2026-11-05 用户裁决）。**
> `玩家视角沉浸模式-开发计划.md`（v1.0）已归档为历史文档，其状态标注、参数表与分期表一律作废；
> 任何实现者只以本文件 + 实际代码为准，不得再从两份来源各取一半。
>
> 初稿由主理人给出；§0 为 2026-11-05 架构核对后的**假设裁决**，带【修订】标记的段落以裁决为准。
> v0.2 只做「规格收敛」：确立唯一权威、消解数值冲突、锁定方向；
> **§2 状态机、§3 输入所有权、§7 的 10 条 E2E 断言、§0 架构裁决全部原样保留**，
> 正在进行的 M1 实现不受本次修订影响。
>
> 当前进度：M1（相机模式状态机与互斥）**代码已落地且 E2E 验收全绿（2026-11-05 21:46）** ——
> `useStore.ts`（`cameraMode` / `enterWalk` / `exitWalk` / `deriveInputOwner`）、
> `CameraModeController.tsx`、`CameraModeLayer.tsx`、`scripts/e2e-m1.mjs`；
> 两次复跑均为 16/16 项检查 PASS（完整覆盖 §7 十条断言）、console.error = 0；
> F3（全球断电→涟漪复亮）与 G2（返航货船 / 科技树 / T4）回归全绿，详见 `PROGRESS.md` §66。
> M2 第一阶段**已落地并验收全绿（2026-11-05 22:07）**：进入行走按钮（与 V 键同一 Action）、
> 月面/站内复用 `FirstPersonController`、贴地契约落 `src/three/camera/groundHeight.ts`、
> `e2e-m2.mjs` 两次全绿（**2026-11-13 更正：脚本实际为 21 个 `check()`，历史「22/22」为计数偏差，见 `PROGRESS.md` §121.3**）、M1/F3/G2 回归与 `npm run build` 全绿（详见 `PROGRESS.md` §67 / §121）。
> **M3（镜头过渡插值 + HUD 降级）已落地并验收全绿（2026-11-06 08:45）**：
> `src/three/camera/walkTransition.ts` 新增插值契约，`CameraModeController.tsx` 在
> TRANSITION 期间按 `easeInOutQuad` lerp/slerp 接管相机；`CameraModeLayer.tsx` + 全局 CSS
> 用 `body.walk-mode` 隐藏经营 HUD，**未碰 `App.tsx`**；`e2e-m3.mjs` 两次 15/15 PASS，
> M1 16/16 / M2 21/21 / F3 / G2 回归与 `npm run build` 全绿（详见 `PROGRESS.md` §70）。
> **T4-10（WALK 准星 + 提示条）已落地并验收全绿（2026-11-06 09:15）**：
> `src/ui/WalkReticle.tsx` 只读 store（`cameraMode` / `playerPrompt` / `pointerLockDegraded`），
> 由已挂载的 `CameraModeLayer` 引入，`PlayerHUD` 旧准星在 WALK 下让位（无双准星）；
> `App.tsx` / `src/three/` 零改动；`e2e-t4-10.mjs` 8/8 PASS（详见 `PROGRESS.md` §72）。
> 收尾待办：M2 四项已于 2026-11-13 全部闭环（`PROGRESS.md` §121）；文件锁口径见 §9.4。

## 0. 架构核对与假设裁决（2026-11-05）

### 0.1 假设一：SEAT 沿用 §48 `seat.attach`，不并入状态机 —— 部分确认，动作需降级

- **确认**：`seat.attach(camera)` 已在 `src/three/CockpitView.tsx` 落地，M1 不碰它；`SEAT` 不并入 `CameraMode` 联合类型。
- **【修订】**：座舱进出**不是**新 action 能凭空触发的。它由 `gameState`（`ROCKET_COCKPIT` / `ROCKET_APPROACH`）驱动，且 `CockpitView.tsx` 自己请求/释放指针锁。
  因此 `enterSeat() / exitSeat()` 降级为**被动记录钩子**：由 store 订阅 `gameState` 变化捕获 `preSeatMode`，
  禁止改写 `gameState`、禁止重复请求指针锁。优先级 `SEAT > TRANSITION > WALK > ORBIT` 通过
  `deriveInputOwner` 的判定顺序实现（座舱判定排在最前）。

### 0.2 假设二：`getGroundHeight` 采样「LunaTerrain 现有高度函数」—— 契约确认，落点修正

- **确认**：签名 `getGroundHeight(x: number, z: number): number` 与项目现状一致。
- **【修订】**：真实高度函数是 **`src/three/terrainMath.ts:237` 的 `heightAt(x, z): number`**，
  `LunaTerrain.tsx` / `BuildGhost.tsx` / `FirstPersonController.tsx` 都只是它的消费方。
  `getGroundHeight` 实现为 `heightAt` 的薄别名即可。
- **【修订·架构红线】**：该接口**必须落在 `src/three/` 层**（建议 `src/three/camera/groundHeight.ts`），
  不得放 `src/game/`——`AGENTS.md` 规定 `src/game/` 必须纯函数且不 import three，
  而 `terrainMath` 属 three 层。地球在 M3 前返回 `0`（`FirstPersonController.tsx:372` 已如此处理）。

### 0.3 额外发现（初稿未写，但决定 M1 走向）：项目已有完整第一人称行走

| 已有件 | 位置 | 说明 |
|---|---|---|
| `playerMode` | `useStore.ts:363/394/633` | 默认 `false`；`view='game'` 时置 `true` |
| `gameState: FPS_ACTIVE / FPS_BUILD / MACRO / PAUSED` | `useStore.ts` | 既有的第一人称/建造/宏观/暂停态 |
| `PointerLockControls` | `PlayerController.tsx:581` | 常驻实例，`enabled` 由 `inputOwner` 单一判据控制 |
| `FirstPersonController.tsx` | `src/three/` | 已实现 WASD + `heightAt` 贴地 + 指针锁 |
| `OrbitControls` | `SceneCanvas.tsx:240` | **仅在 `!playerMode` 时渲染** |

- **【修订】**：`cameraMode` 是**叠加在既有视角体系之上的一层「模式标签 + 互斥门」**，
  **不替换** `playerMode` / `gameState`。M2 的移动应**复用 `FirstPersonController`**，不另写一套。
- **【修订】**：断言 3「`OrbitControls.enabled === false`」在 WALK 下是结构性成立（组件本就不渲染），
  因此改为由 store 派生字段 `orbitControlsEnabled` 同时驱动 `SceneCanvas` 的 `enabled` prop 与
  DEV 探针 `window.__cameraMode.orbitEnabled`，断言读探针——同源可验证，无需 DOM hack。
- **【修订】**：`ESC` 现已被 `PlayerController.tsx:318` 占用（暂停 / 退建造）与 `App.tsx:75` 占用（取消建造）。
  M1 的 ESC 退出 WALK 必须用 **capture 阶段监听 + `stopImmediatePropagation()`** 抢在二者之前，
  且仅在 `cameraMode === 'WALK'` 时生效，ORBIT 下不干预，保证既有断言不回归。
- **【修订】**：`V` 键当前未被占用（全项目无 `KeyV` 监听），可安全注册。

### 0.4 给实现者的接口速查（避免 M1 卡住）

**InputOwner** — `src/store/useStore.ts`
```ts
export type InputOwner = 'none' | 'player' | 'cockpit' | 'eva' | 'cinematic' | 'ship'   // :96
export function deriveInputOwner(s: {                                                   // :99
  gameState: GameFlowState; moonFlight: boolean; elevatorRide: boolean
  travel: TravelRoute | null; systemOpen: boolean
}): InputOwner
// 唯一维护点：useGame.subscribe((s) => { const next = deriveInputOwner(s); ... })  // :838
```
新增 `'walk'` 必须同时改：类型、`deriveInputOwner` 入参（加 `cameraMode`）、订阅重算。
判定顺序：`systemOpen → 座舱 → 过场(cinematic) → cameraMode==='TRANSITION' → cameraMode==='WALK' → ... → 'player'`。
默认 `cameraMode==='ORBIT'` 时必须仍返回 `'player'`（既有 S1 断言依赖）。

**OrbitControls** — `src/three/SceneCanvas.tsx:240-249`
```tsx
<OrbitControls enabled={!cinematicCamera} target={target} enablePan={false}
  enableDamping dampingFactor={0.08} minDistance={minDistance}
  maxDistance={maxDistance} maxPolarAngle={1.46} />
```
仅在 `macro === false && playerMode === false` 分支渲染；`macro === true` 时改用 `MapControls`。
`cinematicCamera`（`useStore.ts:357`）是既有的演出接管开关，M1 与它取「与」关系，不覆盖。

---

## 1. 范围
- 目标：玩家可化身第一人称在地面行走、近距离观察巨构、与注册交互物互动。
- 非目标（本 SPEC 不做）：WALK 下建造、多人、载具驾驶、VR。

## 2. 相机状态机
```ts
type CameraMode = 'ORBIT' | 'WALK' | 'TRANSITION'
```
（SEAT 沿用 §48 既有 seat.attach，不并入本状态机，只定义优先级 —— 见 §0.1 裁决）

转移规则：

| From | Trigger | To | 副作用 |
|---|---|---|---|
| ORBIT | 按 V / 点"进入行走" | TRANSITION | `OrbitControls.enabled=false`；建造模式若激活则先退出 |
| TRANSITION | 过渡动画结束(≤600ms) | WALK | 请求 pointer lock |
| WALK | ESC | TRANSITION | 释放 pointer lock |
| TRANSITION | 过渡结束 | ORBIT | `OrbitControls.enabled=true`，相机复位到进入前 pose |
| 任意 | 进入 SEAT | SEAT | 保存当前 mode 以便退出恢复（被动钩子，见 §0.1） |
| SEAT | 退出座舱 | 进入前的 mode | — |

优先级（高→低）：SEAT > TRANSITION > WALK > ORBIT
禁止：WALK 与建造模式并存；TRANSITION 期间不接受任何移动输入。

## 3. 输入所有权
- WALK 进入时向 InputOwner 申请 `owner='walk'`，退出释放（回到 `'player'`）。
- 冲突时按 InputOwner 现有规则让位（与 §49 一致）。
- 键位映射：W/S 前后、A/D 左右、Shift 疾走、鼠标 yaw/pitch、ESC 退出、V 切回 ORBIT
  （M1 只注册所有权与 V/ESC，不实现移动 —— M2 复用 `FirstPersonController`）。
- pointer lock 失败（用户拒绝/浏览器不支持）→ 降级为"按住鼠标拖拽转视角"，并在 HUD 提示，
  不阻塞进入 WALK（M1 只置 `pointerLockDegraded=true` + 徽标提示）。

## 4. 移动参数（v0.2 裁决：以代码为唯一基准）

> **【裁决】本节初稿的 `walkSpeed=4.0 / runSpeed=7.0 / eyeHeight=1.7 / pitchClamp=±85°`
> 属纸面设计估值，一律作废。** 实测共有**四处**数值并存，这正是「实现者不知道按哪个写」的根源：
>
> | 来源 | 走 / 跑 | 眼高 | 归属 |
> |---|---|---|---|
> | 本文 v0.1 §4 | 4.0 / 7.0 | 1.7 | 纸面估值，**已作废** |
> | 开发计划 v1.0 §4.1 | 4.5 / 7.5 | 1.7 | 纸面估值，**已作废** |
> | `PlayerController.tsx:13` `MOVE_SPEED=5.0` | 5.0 | — | **既有 FPS 建造态链路**，不是 M2 目标 |
> | `FirstPersonController.tsx:310` | 月面 base `4.2`；冲刺 `×1.8`、Ctrl 慢走 `×0.52`、蹲 `×0.48` | `EYE.luna=1.65`（地球 0.22 / 站内 0.26） | **M2 指定复用的实现** |
>
> **唯一基准 = `src/three/FirstPersonController.tsx` 的实际实现**（§0.3 已裁决
> 「M2 的移动复用 `FirstPersonController`，不另写一套」）。配套实际值：
> `pitchClamp = ±1.35 rad ≈ ±77°`（:208 / :227）、
> 重力 `luna 7.5 / station 16 / earth 8.5`（:343）、
> 月面贴地 `heightAt(x, z)`（:372，与 `terrainMath.ts` 同源）。
>
> **防漂移规则**
> 1. M2 落地时把移动参数抽到 `src/three/` 层的**单一常量模块**，本节只做镜像记录
>    （**已落地：`src/three/camera/groundHeight.ts`**，眼高 / 步速 / 重力 / pitch 上限集中于此）；
> 2. 调手感只改那一处代码并同步回本节，禁止在文档里另立数值；
> 3. `PlayerController.tsx` 的 `MOVE_SPEED=5.0` 服务既有 `FPS_ACTIVE / FPS_BUILD` 建造态，
>    **不并入 M2、也不为「统一」而改它** —— 两条链路不同，改动会回归既有玩法。
>
> 不变红线：贴地直接采样场景高度函数，**不引入物理引擎**（对应 §5 契约）。

## 5. 地面贴合契约
场景需提供一个统一接口，WALK 与未来地球共用：
```ts
getGroundHeight(x: number, z: number): number
```
- 月球：`heightAt(x, z)` 的薄别名（`src/three/terrainMath.ts:237`，**非 LunaTerrain**）——见 §0.2
- 地球：M3 之后提供，此前返回 0
- WALK 下每帧将相机 y 设为 `max(getGroundHeight, 上次y - 台阶容差) + eyeHeight`，避免抖动与穿地
- 接口落点：`src/three/camera/groundHeight.ts`（three 层，守 AGENTS.md 纯函数红线）

## 6. HUD 行为
- WALK 下隐藏：经营 HUD（顶栏资源 / 建造菜单 / 左右信息面板 / 建造队列 /
  设施面板 / 底栏 / 任务与事件面板 / 电梯按钮）
  - **状态（2026-11-06）：M3 已实现 ✅**，采用用户裁决的 **body class 绕过方案**：
    `CameraModeLayer.tsx` 在 WALK 时给 `document.body` 挂 `walk-mode` /
    `body-walk-mode`，`src/index.css` 一条规则隐藏 `[data-walk-hide]`。
    纯 CSS 显隐，React 组件树不卸载 → 不触发场景懒加载重挂载 / 不重新申请 GLB 显存。
    **`App.tsx` 一行未改**（见 `PROGRESS.md` §70.1）。
- 保留：模式徽标、右下角「进入行走 / 行走中」按钮、ESC 提示。
- **准星与提示条（2026-11-06）：T4-10 已实现 ✅**（`PROGRESS.md` §72）：
  `src/ui/WalkReticle.tsx` 只在 `cameraMode==='WALK'` 渲染 —— 屏幕正中十字准星；
  无交互物时提示键位（WASD / Shift / 空格 / C / V·ESC），靠近交互物时读 store 的
  `playerPrompt`（`[E] …`）切换为绿色高亮准星 + `E` 交互提示条。
  数据只来自 store，**不 import 场景内部变量**；`PlayerHUD` 的建造态准星/提示条
  在 WALK 下由同一条 `data-walk-hide` CSS 隐藏，避免双准星。`e2e-t4-10.mjs` 8/8 PASS。
- 顶部显示当前模式徽标，`data-testid="camera-mode"`，便于 E2E 断言

## 7. 验收断言（M1 阶段）
1. 初始 `mode === 'ORBIT'`
2. 按 V 后 → TRANSITION → 600ms 内 → `'WALK'`
3. WALK 下 `OrbitControls.enabled === false`（读 `window.__cameraMode.orbitEnabled`，见 §0.3）
4. ESC → TRANSITION → 600ms 内 → `'ORBIT'`，且 `orbitEnabled === true`
5. 相机 position 全程无 NaN/Infinity
6. 建造模式激活时按 V：建造先退出，再进入 TRANSITION
7. TRANSITION 过渡期间按 W：相机位移为 0
8. 退出 WALK 后相机 pose 与进入前误差 < 0.01
9. `InputOwner.owner` 在 WALK 期间为 `'walk'`，退出后不残留（`'player'`）
10. pointer lock 被拒绝时不崩溃，mode 仍为 `'WALK'` 且降级标志位为 `true`

> **M3 口径演进（2026-11-06）**：第 7 条的**语义**（TRANSITION 期间零移动输入）不变，
> 但判据由「相机位移为 0」改为「**玩家 local 位移为 0 + `owner === 'none'`**」——
> M3 起过渡期相机按插值曲线移动，原判据基于「相机静止」已失效。
> `e2e-m1.mjs` M7 / `e2e-m2.mjs` D2 同步升级，两次回归仍全绿（16/16、21/21；`m2` 历史「22」为计数偏差，见 `PROGRESS.md` §121.3）。
> 相机连续性由 `e2e-m3.mjs` P3/P4/P5 单独断言，不在此十条之内。

## 8. 推进节奏
1. §0 假设裁决已确认 → 本文件落盘 ✅
2. M1（状态机与互斥）→ 代码已落地，**验收全绿 ✅**（2026-11-05 21:46，见 `PROGRESS.md` §66）；
   两次 `e2e-m1.mjs` 复跑 16/16 PASS，F3 / G2 回归无回退
3. M2 第一阶段已落地 ✅（2026-11-05 22:07，`PROGRESS.md` §67）：
   右下角「进入行走」按钮与 V 键共用 `toggleCameraMode()`；月面/站内接入 `FirstPersonController`；
   贴地契约与行走数值落 `src/three/camera/groundHeight.ts`；`e2e-m2.mjs` 全绿（**2026-11-13 更正：实际为 21 个 `check()`**，历史「22/22」为计数偏差，见 §121.3），
   M1 / F3 / G2 回归与 `npm run build` 全绿。数值口径见 §4。
4. M2 收尾待办 —— **2026-11-13 全部闭环 ✅**（`PROGRESS.md` §121）：
   ① §6 WALK 下隐藏经营 HUD —— **M3 已用 body class 方案绕过红线解决 ✅**，未改 `App.tsx`；
   ② 外部 GLB 装饰模型碰撞 —— **N-15 已结项 ✅**（`collisionRegistry` + `ModelWrapper collision` + 自动足迹，`e2e-n15` 10/10；原「用户裁决本版接受」已由 §75 升级为真实碰撞）；
   ③ 600ms TRANSITION 插值 —— **M3 已完成 ✅**（`easeInOutQuad` lerp/slerp，双向过渡）；
   ④ `enterSeat / exitSeat` 已在 `e2e-m2.mjs` S1–S4 补齐断言，§7 十断言保持原样。
   结项复跑：`e2e-m2` 21/21、`e2e-m1` 16/16、`e2e-m3` 18/18、`e2e-t4-10` 32/32、`e2e-n15` 10/10。
5. M3 已落地 ✅（2026-11-06 08:45，`PROGRESS.md` §70）：
   `walkTransition.ts` 契约 + `CameraModeController` 插值 + `data-walk-hide` CSS 降级；
   `e2e-m3.mjs` 两次 15/15 PASS（过渡 43/79 帧机位连续、总位移 13.69m、
   交接误差 0、退出过渡同样插值），M1/M2/F3/G2 回归与 `npm run build` 全绿。
   **关键口径**：只有 `gameState='MACRO'`（真实经营俯视）才有 from→to 的机位差；
   `FPS_ACTIVE` 下相机本就在第一人称，起止点重合是合法退化（P11 已断言）。
6. T4-10 已落地 ✅（2026-11-06 09:15，`PROGRESS.md` §72）：WALK 准星 + 提示条，
   `e2e-t4-10.mjs` 8/8 PASS（准星居中 ±6px、登舰点命中 `[E] 打开登月火箭舱门`、
   离开恢复键位提示、退出/站内跨场景显隐正确）；M1/M2/M3/loop/F3/G2/N-01 回归
   与 `tsc -b` / `npm run build` 全绿。**《总览》T4-09 / T4-10 / N-14 状态同步回写 ✅**。
7. 后续（单列排期，本版不做）：`StationExposure` 过曝（🟢 低）、
   性能分层贴图①与 36 代理打包②（§9.5 继续押后）。
   > 2026-11-13 更新：外部 GLB 通用碰撞库已由 N-15（§75）结项；`HoloPanel` 已补 `data-walk-hide`（`src/ui/HoloPanel.tsx:37`）。

---

## 9. 规格唯一性与版本裁决（2026-11-05，用户拍板）

### 9.1 四选一裁决：维持 A

「玩家视角」在项目里曾有 A 相机操作 / B 玩家化身 / C 玩家旅程 / D 视角审查 四种互斥含义。
用户裁决 **维持 A（第一人称 + 相机模式状态机）**。

依据（均为 2026-11-05 核实结果，非推测）：
- 项目已有完整第一人称行走：`PlayerController.tsx`（`PointerLockControls` + `heightAt` 贴地）
  与 `FirstPersonController.tsx`；§0.3 已明确 M2 应复用后者而非另写。
- M1 状态机已落地：`useStore.ts`（`cameraMode` / `CAMERA_TRANSITION_MS=600` /
  `enterWalk` / `exitWalk` / `deriveInputOwner` 含 `'walk'`）、`CameraModeController.tsx`、
  `CameraModeLayer.tsx`、`scripts/e2e-m1.mjs` / `diag-m1.mjs`。
- 开发计划 v1.0 §2 原本就锁定「A 为主，按键切换 C，第三人称仅作可选」，
  第三人称 + 角色模型排在 P2；本案维持该决策，**可选项不等于当前排期**。
- 「工人模型待下载」不成立：`reference-models/incoming/worker/worker.glb`
  （Quaternius CC0，1.3MB）已于 2026-11-02 下载并登记（`PROGRESS.md:1855`）。
  第一人称本就不需要化身模型，「没模型 → 没动画 → 没控制器」的等待链不存在。

**因此不采用**第三人称胶囊占位模板（臂长 4m / 滚轮 2–8m / capsule cast / 5m/s）。
按该模板另起一套会造出第三套实现，与正在进行的 M1 直接冲突 —— 恰是「方向打架」的来源。
「输入 → 行为 → 验收」的模板骨架本身有效，本文件 §3 / §4 / §7 已是该形态，保留。

### 9.2 文档权威

| 文件 | 地位 |
|---|---|
| **`PLAYER_VIEW_SPEC.md`（本文）** | **唯一规格来源**，v0.2 起 |
| `玩家视角沉浸模式-开发计划.md` v1.0 | 历史归档，仅作设计溯源，**不据此编码** |

今后新增/修改「玩家视角」需求只改本文，**不再新建第三份规格文档**。
本文 §2 状态机、§3 输入所有权、§7 的 10 条断言、§0 架构裁决在 v0.2 中原样保留，
M1 实现不受影响。

### 9.3 数值权威

见 §4：以 `FirstPersonController.tsx` 实际实现为唯一基准，
两份文档的四处纸面估值全部作废；调手感只改代码单一常量模块并同步回 §4。

### 9.4 文件锁（与并行会话的约定）

并行会话正在开发 M1，2026-11-05 21:23–21:25 连续改动
`App.tsx`(21:23:01) / `PlayerController.tsx`(21:24:17) / `EarthScene.tsx`(21:25:02)。
**本次规格收敛只改 `.md`，未触碰任何 `.tsx`。**

后续 M2 若需修改 `App.tsx` / `SceneCanvas.tsx` / `PlayerController.tsx` /
`FirstPersonController.tsx` / `CameraMode*`，须先等并行会话 M1 收尾或明确文件归属，
避免「改到一半被覆盖」被误判为 AI 能力问题。

**文件归属划分（用户 2026-11-05 建议，防并行踩踏）**

| 线 | 负责 | 禁止 |
|---|---|---|
| 主线（架构） | 底层算法（地形 / 碰撞）、模型管线（Blender / `scripts/build-base-lod.mjs`）、内存架构（懒加载 / `vite.config.ts` 拆包 / `App.tsx` 场景挂载） | `src/ui/` 下的组件 |
| UI 线 | `src/ui/`（动效 / HUD / `src/ui/fx/`）、Shader 特效、纯前端交互逻辑 | `App.tsx` / `SceneCanvas.tsx` / 任何场景组件 |

两条线**都不得同时改** `App.tsx` / `SceneCanvas.tsx`；需要接线时由主线统一改，
UI 线只交付组件并说明 props 契约。UI 组件也不得从场景文件 import 内部变量
（`src/ui/fx/` 现只依赖 `store` / `game/` 纯函数，已符合）。

**本项目当前不是 git 仓库**（`git rev-parse` 返回 `fatal: not a git repository`），
没有分支合并兜底；因此「先约定文件归属 → 各自改完 → 手动核对合并」是唯一可行的
防踩踏手段，不能指望 git 自动解冲突。

### 9.5 性能优化押后

以下两项**均不执行**，待本规格 v1 验收通过后再评估：
1. 贴图分层降采样（远景 512² / 地标保 1024²）
2. 36 个远景代理打包成单个 GLB

理由：当前 ROI 排序「玩家视角规格化 ≫ 性能优化」；
§62 / §63 已交付的 LOD 合批、WebP 压缩、地形 128 分段**保持原样，不回滚、不追加改动**。
