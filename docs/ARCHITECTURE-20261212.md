# 《移山计划 · 地月方舟》架构说明

> 版本：2026-12-12 ｜ 面向：接手开发者 / 外部阅读者
> 一句话：**一个用 React 19 + React Three Fiber 写的「月球基地建造 + 地月物流 + 行星发动机」单机 3D 游戏，逻辑层是纯函数，表现层是声明式 R3F，桌面壳是 Tauri 2。**

---

## 一、分层总览

```
┌──────────────────────────────────────────────────────────────┐
│  src/ui/          React DOM 覆盖层（HUD、面板、模态、引导）     │  59 文件
│  Tailwind v4 · framer-motion · 无任何 three 依赖              │
├──────────────────────────────────────────────────────────────┤
│  src/three/       R3F 声明式场景（Canvas / 摄像机 / 模型 / 特效）│  184 文件
│  只读 store，写回只走 store action；不碰游戏规则               │
├──────────────────────────────────────────────────────────────┤
│  src/store/       zustand 单 store（唯一事实源）               │  1 文件 / 1124 行
│  state + actions；把纯函数引擎的返回值 merge 回状态            │
├──────────────────────────────────────────────────────────────┤
│  src/game/        纯逻辑层（24 模块（含 types）+ 17 套单测）              │  42 文件
│  纯函数、零 DOM / 零 React / 零 three，可跑 Node              │
├──────────────────────────────────────────────────────────────┤
│  src/lib/ · src/audio/   全局副作用与空间音频总线             │  7 + 3 文件
└──────────────────────────────────────────────────────────────┘
```

**为什么这么切**：`src/game/` 不 import DOM/React/three 是硬约束（见 AGENTS.md），所以规则可以单测、可以离线结算、未来也能搬到 Rust/Tauri 侧复用。`src/three/` 只负责「把状态画出来」，任何玩法数值改这里就是错的。

---

## 二、一次游戏循环的完整数据流

```
玩家输入（键鼠 / 指针锁）
   │
   ▼
R3F 的 useFrame（90+ 处）  ──►  摄像机 / 角色位移 / 动画（每帧，表现层）
   │
   ▼  游戏时间：1 游戏天 = 2 现实秒，速度档 暂停 / 1× / 2× / 4×
store.advance(dtDays)                       ← zustand action
   │
   ▼
engine.tick(prevState, dtDays) : TickResult ← 纯函数，不 mutate 入参
   │  资源产出 / 建造队列 / 物流 / 事件 / 士气 / 章节推进 / 结局判定
   ▼
patch merge 回 store ──► React 重渲染 HUD ──► R3F 按新状态增删设施
```

关键点：**tick 是纯函数**，签名 `tick(prev: GameState, dtDays: number, opts?: {offline?: boolean}): TickResult`。传入整个状态、返回新状态 + 事件 + 过场，`store` 只做合并。这样离线收益（`offline.ts`）可以直接复用同一套 tick，不用另写一套公式。

---

## 三、技术栈逐项实现

| 层 | 选型 | 在本项目里怎么用 |
|---|---|---|
| 构建 | **Vite 8** + `@vitejs/plugin-react` 6 | dev 端口锁定 5190（strictPort）；`tsc -b && vite build`；GLB/贴图走静态目录，`three` 单独 chunk |
| 语言 | **TypeScript 6**（strict） | `noUnusedLocals` / `noUnusedParameters` 全开，任何未用变量都编译失败 |
| UI 框架 | **React 19.2** | 覆盖层全部是普通 DOM 组件；`Suspense` + `lazy` 拆分大场景 |
| 3D | **three 0.186** | 只当数学/几何库用（Vector3、Box3、材质），**禁止**命令式搭场景 |
| 3D 绑定 | **@react-three/fiber 9** | 所有场景是 JSX：`<mesh>` / `<InstancedMesh>` / `<Points>`；`useFrame` 做逐帧 |
| 3D 工具 | **@react-three/drei 10** | `useGLTF` 加载与缓存、`OrbitControls`/`MapControls`、`Stars`、`Grid`、`useProgress` |
| 状态 | **zustand 5** | 单 store，1124 行，state + action 同文件；组件用 selector 订阅，避免全量重渲染 |
| 样式 | **Tailwind v4** + `@tailwindcss/vite` | 无 `tailwind.config.js`，配置写在 `src/index.css` 的 `@theme`；全息风复用 `.holo-panel` / `.holo-btn` / `.scanlines` |
| 动效 | **framer-motion 14** | 面板进出、过场遮罩、按钮反馈；3D 内动画一律 `useFrame`，不用 framer |
| 后期 | **@react-three/postprocessing 3** + **postprocessing 6** | `EffectComposer`：Bloom → GodRays → HueSaturation → Vignette/Scanline/Noise → ACES；带 FPS 滑窗自动降级 |
| 音频 | WebAudio（自建总线） | `src/audio/` + `lib/audioSpatialBus.ts`，按摄像机距离做空间化 |
| 测试 | **Vitest 5** + **Playwright** | 18 套纯逻辑单测（engine/grid/logistics/pressure/…) + 无头浏览器截图验收 |
| 桌面 | **Tauri 2**（Rust + WebView2） | 见第八节 |

---

## 四、场景与摄像机架构

**单 Canvas，多视图。** `SceneCanvas.tsx` 是全项目唯一的 `<Canvas>`，内部按 `store.view` 切换：

```
view = 'game'   →  LunaScene（planet=luna） / EarthScene（planet=earth）
     'station'  →  StationInterior
     'polar'    →  PolarOutpost
     'showroom' →  ModelShowroom（模型检视）
     'nasa'     →  NasaShowroom
```

摄像机是**多套控制器共存、按状态互斥**：

- `PlayerController`：第一人称主控制器，月面/地球共用；指针锁 + 分轴碰撞 + E 键交互。
- `FirstPersonController`：站内/特殊区独立行走（不抢主控制器所有权）。
- `OrbitControls` / `MapControls`：指挥视角与地图态。
- `CockpitView` / `EvaView`：座舱与舱外服视角，自带指针锁，禁用主控制器。
- `CameraModeController` + `walkTransition.ts`：Orbit ↔ FPS 的过渡（缓动 + 所有权移交），避免两个控制器同时写相机。

地月切换不是换场景文件，而是 `planet` 状态 + `TravelRoute` 状态机：`LunaToEarth / EarthToLuna / StationToLuna / EarthElevatorDescent …`，配合 `TravelOverlay`、`SceneTransitionOverlay`、`ElevatorRideVisuals` 三段分镜。

**独立视图（不进主线状态机）**：`showroom`（模型档案）、`nasa`（NASA 真实资产）、`polar`（极地前哨）、`port`（地球港区）四个值直接分支 `App.tsx` 的渲染树，`SceneCanvas` 只提供相机与 OrbitControls，业务由各自的 `*UI.tsx` + 场景组件负责。`port` 是 2026-12-12 补的：`EarthPortIsland`（10 类 1:1 港区 GLB + 海面/海堤/剪影 + 发射场）此前没有任何 importer，等于死代码；现由 `PortScene.tsx`（三点光 + 雾）承载，`PortViewUI.tsx` 提供「播放/中止 20 s 发射时序」与港区施工面板，入口为顶栏「⚓ 港区」或 `?view=port`。港区第一人称行走已于 §291 接入（`FirstPersonController` 增加 `area='port'`，WASD + E）；§296 再补北侧三座巨构基座：走近按 E 安装能源 / 冷却 / 控制模块，三件齐活后中央主梁点亮。

---

## 五、玩法逻辑层（src/game）

24 个模块，按职责分四组：

**规则与数值**
`constants.ts`（499 行，所有建筑/成本/速度唯一来源）、`engine.ts`（1110 行，主 tick）、`buildQueue.ts`、`grid.ts`（电网传输效率）、`logistics.ts`（地月货运）、`defense.ts`、`pressure.ts`（士气/压力分支）、`repair.ts`、`tech.ts`、`synergy.ts`（相邻加成）、`workforce.ts`、`zones.ts`。

**进程与叙事**
`events.ts`（随机事件 + 太阳风暴）、`objectives.ts`（章节任务）、`narrative.ts`、`choices.ts`（分支倍率）、`cinematics.ts`、`radio.ts`。

**空间与物理（仍是纯函数）**
`physics.ts`（OBB/SAT）、`walkNav.ts`、`stationLayout.ts`（站内可行走域）、`solarSystem.ts`、`offline.ts`。

**类型**
`types.ts`：`GameState` / `ResourceKey`（power / he3 / water / alloy / components / crew / credits）/ `BuildingDef`（三级：L0 设施 → L1 巨构 → L2 奇观，L1+ 有 `phases` 多阶段建造）。

单测覆盖这些模块（`src/game/__tests__/` 18 套），跑 `npm test` 即可，不需要浏览器。
内存紧张时（曾出现 worker `Committing semi space failed`）加 `--maxWorkers=1` 并把
`NODE_OPTIONS` 设为 `--max-old-space-size=4096`；先确认没有残留的 `vite preview` 进程。

---

## 六、渲染与性能策略

这是这个项目真正花时间的地方，按重要性排：

1. **能合批的绝不单独建 mesh**
   - 静态几何用 `StaticMerge`（`port/StaticMerge.tsx`）：`box/cyl/cone/sphere/torus` 五个 helper 把变换烘进几何，再按材质 `mergeGeometries`，上百个零件 → 几件 mesh。
   - 同类大量对象用 `<InstancedMesh>`（10 处）与 `<Points>`（25 处）：卫星、碎石、月尘、星点、舱壁 greeble。
2. **远近分级**
   - `luna/FarCull`：相机距离超过阈值整组切低模代理（`ModuleProxy` / `ArchiveProxy`），带 5% 迟滞防抖。
   - `luna/IdleDeferred`：开局不挂重资产，`requestIdleCallback`（1.4s 兜底）后再挂，避免首帧 decode 几十个 GLB。
3. **后效可降级**
   - `PostFX` 内 FPS 滑窗（90 帧采样）：持续 <45 时 Bloom 强度减半，>55 恢复；`FxQuality` 分档。
4. **着色器与首帧**
   - 生产构建关闭 `gl.debug.checkShaderErrors`（three 默认会同步等驱动链 shader，单帧能占 500ms+）。
   - `boot/bootTrace.ts` 记录「首帧 / 首个 mesh / 首个纹理」，`ScaleProbe` 校验世界尺度，`?fixedStep` 固定 1/60 步长供 e2e 复现。
5. **模型体积**
   - 全部 GLB 走 Draco 压缩；贴图 1024 上限；远景用 `_lod` 变体。

---

## 七、资产管线（GLB 与材质）

- 模型在 `public/models/`（350 个文件 / 0.97 GB，少一个未引用的 `iss-station.glb.bak` 备份），**这是唯一真源**：`vite dev` 直接服务、`vite build` 自动全量复制进 `dist/models`（dist 里的副本不要手工改）。命名有语义前缀：`SM_`（Structure Model）、`ENG_`（发动机部件）、`UCG_`（地下城）等。
- 2026-12-12 夜已把原先只存在于 `dist/models` 的资产整体迁回 `public/models`，同时解决了 dev 模式 `/models/*.glb` 404 和“重建 dist 丢材质”两个问题；构建不再需要手工搬 `.models-store`。
- 材质按用途命名（`ENG_ArmorCeramic` / `ENG_RustySteel` / `UCG_WarningHazard`），**这是批量改材质的前提**：工具按名字正则匹配，不靠人工点选。
- 2026-12 这轮做的「更像原片」管线（脚本都在 `scripts/`）：
  1. `glb-texdump.mjs`：手工解析 GLB 的 JSON/BIN chunk，导出内嵌贴图与材质表；
  2. `film-materials.mjs`：按材质名改 `baseColorFactor / metallic / roughness / emissive`，必要时摘掉错贴图（原本雪原用的是格子布）；
  3. `make-grime.mjs` + `glb-rebake.mjs`：生成可平铺工业脏污图，**乘法合成进已有 baseColor 图集**后重编码写回，保留原 UV 分区与 greeble 细节；金属类图集额外把饱和度压到 0.18，把橙锈洗成灰钢；
  4. `dist/viewer.html` + `shot-model.mjs`：离屏模型查看器（importmap 直连 `vendor/three`），无头 Edge 截图对比前后。
- 原始 GLB 备份在 `dist/models_backup/`，随时可回滚。

---

## 八、桌面版（Tauri 2）

```
src-tauri/
├── Cargo.toml          # tauri 2.13、无 [lib]、release: lto=false, codegen-units=16, opt-level=2
├── build.rs            # tauri_build::build()
├── tauri.conf.json     # frontendDist: "../dist"，windows: []（窗口在 main.rs 里建）
├── src/main.rs         # WebviewWindowBuilder 1600×900 深色窗口
│                       # additional_browser_args 关后台节流、开 GPU 光栅
├── capabilities/default.json
└── icons/
```

**架构选择：外壳内嵌 + 前端资源全内置。** `dist`（约 1.04GB，含全部 GLB/贴图）被嵌进 exe，所以安装包 734.6MB、exe 738.1MB；好处是完全离线、不依赖本地目录。（`dist/models_backup` 178MB 已删，故比首版 866MB 小。）

`src/lib/tauriModelRoute.ts` 在 `main.tsx` 里**先于 App 导入**，同步替换 `window.fetch`，把 `/models/...` 走 `convertFileSrc` 的资源协议——必须同步装，否则模块求值阶段的 `useGLTF.preload()` 会先拿到 HTML 污染缓存（这是曾经黑屏的根因）。

构建要点（缺一不可）：MSVC 工具链 `stable-x86_64-pc-windows-msvc`、`CARGO_TARGET_DIR` 放 E 盘、`CARGO_BUILD_JOBS=1`（≥2 会 LLVM OOM）、直调 `node node_modules/@tauri-apps/cli/tauri.js build --bundles nsis`（不要用 `npx.cmd`，PowerShell 会把它的 stderr 判成终止错误）。详见 `README-desktop.md`。

---

## 九、质量体系与调试开关

- `npm run ci` = `tsc -b && eslint src && vitest run --coverage`。
- 无头验收：Playwright + 系统 Edge（`channel:'msedge'`, headless, SwiftShader），截图落 `screenshots/`，**不接管用户屏幕**。
- URL 调试参数：`?nolock`（替换 Pointer Lock，截图不锁鼠标）、`?fixedStep`（固定步长）、`?nofar` / `?nostagger`（关远景剔除/错峰）、`?capture`（标题屏直出）、`?infinite`（无限资源）。
- 性能审计：`lib/devTools.ts` + `perf-baseline.json` / `perf-after-visual.json`，Draw Call 由 `InfoAccumulator` 每帧清零一次以统计多 pass 总和。

---

## 十、当前状态（必须知道）

1. **源码已完整可构建**：`src/` 343 个 ts/tsx，丢失模块已全部补齐；`tsc -b` 0 报错，`vitest run` 19 个文件 / 154 条用例全过。
2. **dist 与桌面包**：`dist/` 已清理（重建约 1.01 GB / 459 个文件，production 构建约 7 秒）；安装包不保留，已安装成品为 `%LOCALAPPDATA%\EarthGame\earthgame.exe`（774,003,200 B），桌面入口 `移山计划·地月方舟.lnk`。
3. **港区是独立视图**：`?view=port`（或顶栏「⚓ 港区」）进入。支持 1:1 第一人称行走、发射工位 10 m 内按 E 播放 20 秒发射时序；北侧三座巨构基座按 E 安装，三件齐活后主梁点亮。
4. **资产单一真源**：模型只在 `public/models`（350 文件 / 0.96 GB），已随 GitHub `main` 入库；`dist/models` 是构建产物。dev 与 build 都从 `public/models` 读，不要再手工搬 `.models-store`。
5. **当前边界**：桌面成品已安装；单材质图集模型（`SM_NavigatorStationHigh`、`SM_IndustrialBaseHigh`）未被源码引用，按 dead asset 处理，不重绘（§314 复核不变）；港区步速 / 眼高 / 起跳已按 1:1 米制统一成 `camera/groundHeight.ts` 单一真源并实测（§314：4.2 m/s、1.65 m、2.8 m/s → 解析顶点 0.46 m）；空间站内部 13 个结构已纳入准星信息（§314）。NSIS 安装包在 §314 重打于构建缓存目录 `D:\earthgame-cargo-target\release\bundle\nsis\`（未入库）。

---

## 十一、新人上手五步

1. 读 `AGENTS.md`（技术栈锁定与四条架构红线）。
2. 读 `src/game/types.ts` 和 `constants.ts`——所有名词与数值都在这里。
3. 读 `engine.tick` 的前 80 行，理解「输入状态 → 输出 patch」的纯函数契约。
4. 读 `src/three/SceneCanvas.tsx` 的 view 分发和摄像机互斥，再看 `LunaScene.tsx` 的组件装配顺序。
5. 改 UI 只碰 `src/ui` + Tailwind class；改玩法只碰 `src/game` + `constants`；改画面只碰 `src/three`。三条边界不要越。

