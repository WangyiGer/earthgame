# 优化方案 · OPTIMIZATION PLAN（待审阅，未实施）

> 本文件由 AI 代理在通读 `PROGRESS.md` + `AGENTS.md` + `src/game/{engine,types,constants}.ts` + `src/store/useStore.ts` 后整理。
> **状态：草案，未动任何源码。** 用户确认后按优先级实施，每步 `npm run build` 0 报错 + 更新 `PROGRESS.md`。
> 最后更新：2026-10-10

---

## 一、Bug 修复（阻塞阶段③，最高优先级）

### Bug 1 · 地球永远白天（昼夜模型失效）

- **位置**：`src/game/engine.ts` `settlePlanet()` 第 111 行
  ```ts
  const phase = (state.day / cyc) % 1   // ← 地球 cyc=1，day 整数步进 → phase 恒 0
  const daytime = isDaytime(p, phase)   // 地球恒为 true
  ```
- **根因**：`GameState`（`types.ts`）只存了一个 `phase`（当前星球的）。双星球各自昼夜独立，却共用一个相位 + 用 `day/cyc` 反推，地球周期=1天、day 是整数 → 余数永远 0。
- **影响**：阶段③ 地球场景一上线，太阳能毯在地球永远发电、无夜面、夜灯不亮。月球 cyc=28 碰巧算对，掩盖了问题。
- **修复方案**：
  1. `types.ts`：`GameState` 把 `phase: number` 改为 `phases: Record<PlanetId, number>`（或加 `phaseLuna`/`phaseEarth` 两字段，向后兼容）。
  2. `engine.ts` `tick()`：分别推进两星球 `phases.luna += dtDays/28`、`phases.earth += dtDays/1`，各自 `%1`。
  3. `settlePlanet()`：直接读 `state.phases[p]`，删掉 `day/cyc` 反推。
  4. `useStore.ts` `freshInitial/loadInitial`：补 `phases: { luna: 0.12, earth: 0.3 }`；存档 `save()` 补 `phases`。
  5. `App.tsx`/UI 读 `phase` 的地方改为读当前星球的 `phases[planet]`。
- **回归**：月球月昼/月夜五态截图不变；地球获得正确昼夜。

### Bug 2 · uidSeq 不随存档持久化

- **位置**：`src/game/engine.ts` 第 15 行 `let uidSeq = 1`（模块级变量）；`src/store/useStore.ts` `save()` 第 121 行未存 uidSeq。
- **影响**：读档后 `uidSeq` 重置为 1，新建设施 uid 从 `f1` 开始，与已存档的 `f1/f2...` 撞车 → 设施数组 uid 重复，`select(uid)`/`upgrade(uid)` 可能命中错误设施。
- **修复方案**：
  1. `types.ts`：`GameState` 加 `uidSeq: number`。
  2. `engine.ts`：`nextUid` 改为接收 state，返回 `{ uid, nextSeq }`；`placeFacility` 把 `uidSeq+1` 写回 state。
  3. `useStore.ts`：`freshInitial` 给 `uidSeq: 100`（避开种子设施的 1~6）；`save/load` 存取 `uidSeq`。
- **回归**：存档→读档→新建建筑，uid 单调递增不重复。

### Bug 3 · settlePlanet 直接 mutate facility（破坏不可变性）

- **位置**：`src/game/engine.ts` `settlePlanet()` 第 170 行 `f.active = false`。
  - `tick()` 第 54 行 `facilities: prev.facilities` 是浅引用（同一数组）。
  - `settlePlanet` 里 `fs = state.facilities.filter(...)` 返回新数组但**元素是同一对象**，`f.active=false` 改了原 facility 对象。
- **影响**：zustand `set((s)=>({...state}))` 后 `state.facilities === prev.facilities`（引用未变）→ 订阅 `s.facilities` 的组件（如 `FacilityMarkers`）浅比较不触发重渲染，`active` 态（运行/停摆视觉）可能不更新。`tickConstruction` 用 `map` 返回新对象是对的，`settlePlanet` 没跟上。
- **修复方案**：
  - `tick()` 结尾统一重建 `facilities`：收集 `settlePlanet`/`tickConstruction` 期间每个 facility 的 `{...f, active}` 变更，用 `map` 返回全新数组（像 `tickConstruction` 那样）。
  - 或：`settlePlanet` 不直接改 `f`，而是返回一个 `active` 变更 map（`uid→active`），由 `tick` 汇总后 `facilities.map(f =>({...f, active: activeMap[f.uid] ?? f.active}))`。
- **回归**：设施运行/停摆态实时反映；倍速下无视觉延迟。

---

## 二、阶段③ 地球 3D 场景 + 地月切换（既定主线，PROGRESS §5.5 已列清单）

> **前置：先修 Bug 1**（地球昼夜），否则光照对不上。

1. 新建 `src/three/EarthScene.tsx`：太空俯瞰地球（参考视频 f-026 万机点火帧）。地球材质从 `EarthSky.tsx` 抽公共组件（昼面+夜灯 emissive 金 #ffd9a0 1.1 + 云壳 + Atmosphere），地球场景里它是主体、光照走主太阳（不需 layer 补光）。
2. `FacilityMarkers.tsx`：放开 `planet!=='luna' return null` 限制，按 planet 渲染地球设施；地球 9 个建筑假数据在 `useStore.seedFacilities` 补齐。
3. 4 根以上赤道转向发动机光柱：`cylinder` Additive 光束 + 地面基座，CH.3 解锁建造（升级 `EarthPlaceholder` 的 CSS 光柱为 3D）。
4. `App.tsx`：`planet==='earth'` 分支挂 `SceneCanvas`（新机位/控制器参数），**删除 `EarthPlaceholder.tsx`**；切换星球时相机飞行动画（solar 项目 SceneCanvas 有 tween 范式可抄）。
5. `scripts/shot-stage3.mjs`：地球全景/发动机光柱/地月切换/地球设施选中，沿用 Edge + domcontentloaded + `window.__game`。
6. 验收：`npm run build` 0 报错、console 0 报错、逐张截图，更新 `PROGRESS.md` 第 4 节阶段③。

---

## 三、架构 / 性能优化

| 项 | 现状 | 优化 | 时机 |
|---|---|---|---|
| tick 主线程 | `App.tsx` setInterval 250ms 跑 `engineTick`，纯函数在主线程 | 迁 Web Worker（`new Worker(new URL('./game/worker.ts'))`），主线程每帧收快照 | 阶段⑤（倍速4×+数百设施卡时提前） |
| FacilityMarkers | `map` 逐设施渲染组件 | 同类建筑 `InstancedMesh` 批量 | 阶段④（建筑>100 时） |
| overlap 检测 | `engine.ts:299` 只判新建筑 size | 双向 AABB（考虑双方 size） | 阶段④网格系统 |
| 双星球 phase | 共用一个 phase | `phases: Record<PlanetId,number>` | Bug 1 一起修 |

---

## 四、观赏性优化（你重视"霸气、帅"）

1. **建筑精细 3D 模型库** `src/three/buildings/`（阶段④）：逐建筑程序化建模（发动机/电梯/穹顶/质量加速器），参考视频抽帧 `f-026/f-030/f-034`。现在是分级通用 marker。
2. **巨构建造动画 + 点火光柱**（阶段⑥⑦）：行星发动机 4 阶段脚手架生长 + 蓝白等离子光柱（自发光圆柱 + Additive 光束 + 粒子上升）+ 地面强蓝光；光柱随总推力增长。
3. **后处理 Bloom**：PROGRESS 说阶段⑩才装，但若要电影感可**谨慎提前**——只给光柱/发光节点，强度克制保 UI 文字清晰；`@react-three/postprocessing` 的 `Bloom` + `mipmapBlur`。

---

## 五、建议执行顺序

1. **Bug 1+2+3**（小改、阻塞阶段③、半小时内）→ build 验证 → 更新 PROGRESS §6 技术债
2. **阶段③ 地球 3D**（既定主线）
3. 架构优化（Worker/Instanced）按需
4. 观赏性（建筑模型/光柱）随阶段④⑥⑦推进

---

## 六、不动的东西（PROGRESS 已锁定 / AGENTS 红线）

- `game/` 纯逻辑层禁止 import DOM/React/three（`engine.ts`/`constants.ts`/`types.ts` 保持纯净）
- 美术 = 全息青蓝 #35e0ff + 金 #ffd9a0 + 重工业合金
- postprocessing 阶段⑩前不装（除非用户明确要提前加 Bloom）
- 观赏性优先于经营深度
- GDD 锁定的三项决策（双星球可建/轻度事件可关/网页先行 Tauri 最后）不反复确认
