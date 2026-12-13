# 第三方模型授权与署名（CREDITS）

本项目使用了以下**外部下载的 3D 模型资产**。所有资产均为参数化自研 GLB 之外的第三方作品，
按其原始许可使用，**不冒充原创**（红线合规）。自研模型清单见 `PROGRESS.md` 与 `电影还原工坊/`。

## 1. Factory Conveyor Network（发动机底座机械层，13 件）

| 项 | 内容 |
|---|---|
| 来源 | 3DAssets.dev — https://3dassets.dev/packs/factory-conveyor-network |
| 作者 | Factory Conveyor Network pack（3DAssets.dev 发布） |
| 许可 | **CC0 1.0 Universal**（公有领域：可商用、可改造、免署名；此处仍登记来源以便溯源） |
| 许可全文 | https://creativecommons.org/publicdomain/zero/1.0/ |
| 取得日期 | 2026-10-29 |
| 原始文件 | `外部资产/cc0-factory-conveyor-network/`（13 个 GLB，原样留存） |
| 项目内副本 | `public/models/cc0-factory/` |
| 用途 | `src/three/models/EngineBaseKitbash.tsx` — 环绕行星发动机底座布置（熔炉/冶炼塔/锅炉/储罐/泵/阀/管件等），替换 v6 程序化机械环带 |
| 改动 | 仅运行时等高缩放与摆放，未修改模型文件本身 |

### 涉及模型清单
FoundryFurnace / OreSmeltingTower / SteamBoiler / MixingVessel / PressureAccumulator /
TransferPump / AirCompressor / ElectricMotor / HydraulicPress / ShutoffValve /
FlangedPipe / SteamPipe / PipeRiser（共 13 个 GLB）

## 不使用的资产类型（声明）

- **《流浪地球》电影设定的同人仿制模型**（Sketchfab/CGTrader/模之屋等处的 Wandering Earth engine
  类作品）：多为影片美术设定的未授权衍生品，商用有侵权风险，**本项目不引入**。
- 标注 NC（非商用）/ ND（禁止演绎）/ Standard License（保留所有权利）且未获授权的模型：不引入。

## 2. Sketchfab 高模工业件（2026-10-29，经用户提供的 API Token 下载）

所有模型均经 API 核验许可后下载（仅 CC0/CC-BY/CC-BY-SA，NC/ND/Standard 一律排除）。

| 模型 | 作者 | 许可 | Sketchfab 页面 | 用途 |
|---|---|---|---|---|
| STRUCTURE FOR AN INDUSTRIAL REACTOR | engipros | CC-BY | https://sketchfab.com/3d-models/ccba3cb722654d589738993b2563cd4a | 发动机底座外圈主机 x3（`EngineBaseKitbash`，已接入） |
| Sci-Fi Power Reactor | Gatturnart | CC-BY | https://sketchfab.com/3d-models/442645aaebe74e648ec1460f429ee1ba | 底座中圈反应堆 x5（已接入） |
| Prism Core Valley Procedural Sci-Fi Environment | tojek_vfx | CC-BY | https://sketchfab.com/3d-models/2eefbe7ab75b480ab2321b669c7ed1e1 | 备用（整山谷场景，暂未接入） |
| Rusted Tank storage | ixMkc1 | CC-BY | https://sketchfab.com/3d-models/57be2eaf4d6b4d2980bcee4ccb35f780 | 中圈储罐群 x1（`EngineBaseKitbash`，已接入 2026-10-29） |
| old oil tank .1 / .2 | Kwon_Hyuk | CC-BY | https://sketchfab.com/3d-models/2771d6fa8d2d4582b3d8d551fd83dbcc / 74a794f8ef52482e80f78c2f375edb6a | 中圈炼化储罐组 x2（`EngineBaseKitbash`，已接入 2026-10-29） |
| Isolation Reactor | glewin7 | CC-BY | https://sketchfab.com/3d-models/3f617290aeba462d848b21ad249490b9 | 中圈精细反应堆 x1（`EngineBaseKitbash`，已接入 2026-10-29） |
| Thermal power plant, Cooling tower | Metazeon | CC-BY | https://sketchfab.com/3d-models/ff3cdef5f8e24605b56648918e1f9a8a | 外缘电厂 x1 + 外圈冷却塔群 x1（`EngineBaseKitbash`，已接入 2026-10-29） |
| POSEIDON COLONY: CHEMICAL REFINERY | Binkley-Piratepants | CC-BY | https://sketchfab.com/3d-models/4b4713b49ee7484b9599ecf080157174 | 外缘炼化巨构 x1（`EngineBaseKitbash`，已接入 2026-10-29） |
| Industrial Smoke Stack Pack | PolyDavid | CC-BY | https://sketchfab.com/3d-models/80e8c4e08223401ea829423778241df3 | 高烟囱组 x1（`EngineBaseKitbash`，已接入 2026-10-29） |

- 原始下载：`外部资产/sketchfab/`（GLB 直链，免 Blender 转换）；zip 来源件转 GLB 见 `外部资产/sketchfab/glb/`；项目副本：`public/models/ext-machinery/`（§2 的 10 件已接入，本批 6 件见 §3）
- 下载方式：`scripts/sketchfab-redownload2.mjs`（断点续传 + 验包重试，GLB 直链），`scripts/sketchfab-download.mjs` / `scripts/sketchfab-dl-parallel.mjs`（zip 方案）
- 改动：运行时等高缩放、材质 emissive 压低（×0.38），模型文件本身未修改
- **CC-BY 署名要求**：上述作者与模型名即为署名，随项目发布时须保留本文件

## 3. Sketchfab 第二批：工业高模 + 环境背景（2026-10-30，经用户提供的 API Token 下载）

承接 §2 后，为补足发动机底座**电影级高模**与**环境/远景背景**新增一批。所有模型均经 API 核验许可后下载（仅 CC0/CC-BY/CC-BY-SA，NC/ND/Standard 一律排除）。
**接入状态（2026-11-05 复核，已更正此前"尚未接入"的滞后记录）**：本批 9 件现已全部接入场景 ——
工业 6 件进入 `src/three/models/EngineBaseKitbash.tsx`（发动机底座环带）与
`src/three/LunaBaseExternal.tsx`（月面基地外部模型表）；环境 3 件进入 `LunaBaseExternal.tsx` 作远景背景。
下表"用途"列沿用初版描述，实际接入位置以本段为准。

### 工业高模（→ `public/models/ext-machinery/`，本批 6 件）

| 模型 | 作者 | 许可 | Sketchfab 页面 | 用途 |
|---|---|---|---|---|
| Chernobyl Nuclear Power Plant Simplified | ml64 | CC-BY | https://sketchfab.com/3d-models/dc8d54211f3b464ead6f03d6ea3b1c13 | 底座工业高模（已接入 2026-11-05） |
| Draft Sci-fi Nuclear Reactor | 19vitali99 | CC-BY | https://sketchfab.com/3d-models/f5de4be4ca7948e998e01d9d40d6d28e | 2026-11-05 起替换自制 SM_EarthFusionPlant 成为 `earth_reactor` 聚变发电机组主建筑（取 `opt/` 合并优化版，原 SM 模型留存回退）；亦用于月面天际线与发动机底座装饰 |
| Abandoned building and cement storage tank | Metazeon | CC-BY | https://sketchfab.com/3d-models/22b1aa5f1a3d4e5d820dd3faffa89ac3 | 底座工业高模（已接入 2026-11-05） |
| BULK MATERIAL HANDLING CONVEYORS FRAME | lmsteel | CC-BY | https://sketchfab.com/3d-models/7281c5a8f0294ade97403f9d4b4a50f7 | 底座工业高模（已接入 2026-11-05） |
| Ruin of a power plant on the coast of Svalbard | bcdh | CC-BY | https://sketchfab.com/3d-models/e163023539ef42dd95b595e7adde9288 | 底座工业高模（已接入 2026-11-05） |
| Gas / Oil Tank / Refinery / Storage | burnedhrum | CC-BY | https://sketchfab.com/3d-models/f386d1acb6eb4e8dbdd6fa19d2ce801e | 底座工业高模（已接入 2026-11-05） |

### 环境/远景背景（→ `public/models/ext-environment/`，本批新建 3 件）

| 模型 | 作者 | 许可 | Sketchfab 页面 | 用途 |
|---|---|---|---|---|
| Valley | Aadil.Fell | CC-BY | https://sketchfab.com/3d-models/263921a54e0c41d3b0b859899a3b5506 | 山谷地形背景（已接入 2026-11-05） |
| Death Valley - Terrain | artfromheath | CC-BY | https://sketchfab.com/3d-models/9f57bca156e14cff9e4e316a9ccc3e0d | 荒漠地形背景（已接入 2026-11-05） |
| Mountain Range 01 | solararchitect | CC-BY | https://sketchfab.com/3d-models/6dff907d427f4c9f8d301075f8019c82 | 山体背景（已接入 2026-11-05） |

- 原始下载：`外部资产/sketchfab/`（GLB 直链，免 Blender 转换）；项目副本：工业 `public/models/ext-machinery/`（当前 16 件 = 10 原有 + 6 本批）、环境 `public/models/ext-environment/`（本批新建，3 件）
- 下载方式：`scripts/sketchfab-dl-uid.mjs`（GLB 直链 + 断点续传 `curl -C -` + 完整 JSON chunk 长度校验 + 许可复核 + 重试≤4）
- 结构校验：全部 `glTF v2`，mesh/material/顶点 > 0；Chernobyl / Draft / BULK 无贴图，为作者原始 `baseColorFactor` 纯色 PBR 设计（非损坏，面数 34 万 / 37.6 万 / 107 万顶点）
- 改动：无（原样入库，运行时归一化）
- **CC-BY 署名要求**：上述作者与模型名即为署名，随项目发布时须保留本文件

## 4. NASA 官方 3D 资产（公共领域，2026-10-29 缺口补全）

来源：GitHub **nasa/NASA-3D-Resources**（NASA-3D-Resources，`3D Models/`）。
NASA 官方 README 声明 "These assets are free and without copyright"，属**公共领域（Public Domain）**：
可商用/改造、无需授权、无需署名（署名为礼貌）。本批为 `public/models/nasa/` 的缺口补全。

| 资产 | 文件 | 许可 | 取得日期 | 贴图 | 备注 |
|---|---|---|---|---|---|
| Mir 空间站 | `mir.glb` | 公共领域 | 2026-10-29 | 无（纯色） | 简化模型（0.02MB，3112 顶点） |
| Skylab 天空实验室 | `skylab.glb` | 公共领域 | 2026-10-29 | 无（纯色，16 材质） | 0.10MB |
| Apollo Soyuz（阿波罗-联盟） | `apollo-soyuz.glb` | 公共领域 | 2026-10-29 | 有（5 贴图） | 0.95MB |
| Lunar Reconnaissance Orbiter | `lunar-reconnaissance-orbiter.glb` | 公共领域 | 2026-10-29 | 无（纯色，34 材质） | 0.65MB，22.9 万顶点 |
| Mark III Spacesuit | `spacesuit-mark3.glb` | 公共领域 | 2026-10-29 | 有（1 贴图） | 0.89MB，10.2 万顶点 |
| Z2 Spacesuit | `spacesuit-z2.glb` | 公共领域 | 2026-10-29 | 有（3 贴图） | 16.9MB |
| Gemini Spacesuit | `spacesuit-gemini.glb` | 公共领域 | 2026-10-29 | 无（纯色，18 材质） | 2.88MB |
| EMU 舱外宇航服（玩家身体） | `astronaut.glb` | 公共领域 | 2026-10-29 | 有（4 贴图） | 0.87MB、静态无骨骼；`src/three/PlayerBody.tsx` 第一人称身体，2026-11-13 补登记 |

- 下载：`scripts/download-nasa.py`（GitHub API 探测 + 经 jsdelivr CDN 下载，因环境代理拦截 raw.githubusercontent.com）
- 结构校验：全部 `glTF v2`，mesh/material > 0；无贴图件为 NASA 官方纯色 PBR 设计，非损坏
- 改动：无（原样入库 `public/models/nasa/`，运行时经 `NasaModel` 归一化）

## 5. 建模 / 渲染参考代码（MIT，只读，2026-11-05）

> 本节登记的是**代码类**第三方来源，与上述模型资产的 CC0/CC-BY/公共领域口径分开管理。
> 全部为 **MIT 许可**，仅作算法与实现思路的只读参考，**不参与构建、不复制进 `src/`**，
> 详见 `外部参考/建模参考/README.md`（对比筛选结论 + 逐文件借鉴点）。
>
> **2026-11-05 同日完成对比筛选**：初始下载 5 仓库 / 79 文件 / 622 KB，与 `src/three/` 现有实现
> 逐项比对后仅保留 **2 仓库 / 22 源文件 / 约 230 KB**。淘汰的 57 个文件已从项目中移除，
> 不再需要署名；理由见 `外部参考/建模参考/README.md` §二、§四。

| 保留项目 | 作者 / 来源 | 许可 | 保留用途 |
|---|---|---|---|
| THREE.Terrain | IceCreamYou — https://github.com/IceCreamYou/THREE.Terrain | MIT | 程序化地形算法内核：14 种高程生成器、8 种高度图滤镜、最小距离+坡度过滤散布、三档几何 LOD |
| threejs-sims-house-builder | ch-bas — https://github.com/ch-bas/threejs-sims-house-builder | MIT | OBB/SAT 碰撞与自动布局算法、参数化几何装配范式（仅 4 个通用文件） |

**已评估并淘汰（代码已移除，仅记录来源）**：

| 项目 | 淘汰理由 |
|---|---|
| three.js 官方范例（`mrdoob/three.js`） | `Sky.js`/`Water.js`/`SimplexNoise.js`/`ImprovedNoise.js` 与项目自带 `three@0.186.1` 逐字节相同；且 Sky/Water 物理上不适用于月球场景。需要时直接 `import 'three/addons/...'` 即可 |
| CubeCity（`hexianWeb/CubeCity`） | 实为 Vue/Pinia 模拟城市状态逻辑，几何来自外部模型资源，非建模代码；架构与「成品 GLB + R3F」路线不兼容 |
| Solar-System-3D（`N3rson/Solar-System-3D`） | 废弃 `WebGL1Renderer` 的单文件 demo；项目 `PostFX` / `EarthSky` 已更成熟 |

- 下载：`scripts/download-modeling-refs.py`（默认只补齐精选集；`--full` 恢复初始全量归档用于复查）
- 报告：初始全量 `_report-初始全量.json`（79 文件 / 0 失败）；最近一次运行 `_report.json`
- 许可复核：**保留的 2 份 LICENSE 原件首行均为 `MIT License`**；初始 5 份亦均为 MIT
- 另仍排除（从未下载）：`threex.planets` / `webgl-earth` / `PlanetTechJS`（无许可证）、
  `3d.city`（NOASSERTION）、AGPL 的 `BlocksBeyondTheStars`
- **MIT 署名要求**：MIT 许可要求保留版权与许可声明。只读归档部分 LICENSE 原件已随附；
  **2026-11-06 G3 阶段已发生实质移植**，按本条约定单列 §5.1 署名。
- 红线：按 `AGENTS.md`，本项目只用 R3F 声明式 JSX 与纯函数逻辑；上述原生 three.js 命令式代码
  **只借鉴算法**，不得整段粘贴。

### 5.1 已实质移植进 `src/` 的算法（2026-11-06，G3 / P0-1 + P0-2）

| 项目内文件 | 借鉴来源 | 作者 / 许可 | 许可全文 |
|---|---|---|---|
| `src/three/terrainScatter.ts` | `THREE.Terrain/src/scatter.js`：三角形面采样、面法线坡度过滤、多物件共享最小距离占位池 | Copyright (C) 2010-2014 Isaac Sukin（IceCreamYou），MIT | 本地 `外部参考/建模参考/THREE.Terrain/LICENSE.txt`；上游 https://github.com/IceCreamYou/THREE.Terrain/blob/gh-pages/LICENSE.txt |
| `src/three/terrainMath.ts` | `THREE.Terrain/src/filters.js`：Smooth / SmoothConservative 高度图滤波 | 同上 | 同上 |
| `src/three/LunaScatter.tsx` | 同上（R3F 渲染层 `<instancedMesh>` 组装，无原源码复制） | 同上 | 同上 |

> 三处均为**按算法思路以 TypeScript / R3F 声明式重写**，未整段复制原源码
> （且相对原实现有三点改进：面积加权采样、空间哈希 O(n) 最小距离、复用高度图）。
> 各文件头部已注明借鉴来源并保留版权声明：
> `The MIT License / Copyright (C) 2010-2014 Isaac Sukin`；
> 许可全文已随参考库归档，满足 MIT 第 1 条「保留版权与许可声明」的要求。

---

## 6. 港口道具 / Poly Pizza 高模 / 自研件汇总（2026-11-06 补全）

此前 §1–§4 只覆盖工厂件、Sketchfab 与 NASA；本节把后续入库的其余资产补齐，
避免发布时遗漏署名。逐件来源台账与原始 zip / License 均保留在仓库内。

### 6.1 `public/models/props/`（15 件 · CC0）

| 资产 | 来源 | 许可 |
|---|---|---|
| `train_locomotive.glb` / `train_carriage.glb` / `Textures/colormap.png` | Kenney Train Kit（OGA 镜像） | CC0 |
| `worker.glb` | Quaternius Worker（Poly Pizza） | CC0 |
| `ship.glb` | Quaternius Ship（Poly Pizza） | CC0 |
| `crane.glb` | cg_world Crane（Poly Pizza） | CC0 |
| `container_blue/red/green/orange.glb` | shipping_containers 20ft 集装箱低模（4 色） | CC0 |
| `truck.glb` / `overhead_crane.glb` / `barrel_03.glb` / `concrete_road_barrier_02.glb` / `old_military_crate.glb` / `power_box_01.glb` | `reference-models/incoming/` 归档 | CC0 |

- 逐件体积与用途见 `reference-models/incoming/INVENTORY.md`；接入位置 `src/three/PortProps.tsx`（太空电梯港口地面集群）。
- CC0 可商用、可改造、免署名；此处仍登记来源以便溯源。
- 2026-11-06 补齐列车 GLB 外链的 `Textures/colormap.png`，修复运行时贴图 404。

### 6.2 `public/models/my-scifi/`（7 件 · Poly Pizza）

逐件 URL / 作者 / 许可 / 抓取日期的完整台账：**`public/models/my-scifi/CREDITS.md`**
（该台账随发布包 `models/` 一同分发）。

- **CC-BY 3.0（需署名）**：`command-pod.glb`、`command-pod-b.glb`（Poly Pizza 对应页面见台账）。
  正式对外发布时须在「关于」页补鸣谢；当前仅内部使用。
- **CC0 / Public Domain**：`rover.glb`、`rover-hi.glb`（作者 dook）、`pipes-a/b/c.glb`。
- 用途：太空电梯轿厢、月面运输车换装、发动机管道组件（见 `PROGRESS.md` §78 / §81）。

### 6.3 自研件（非第三方，无需署名）

| 目录 | 件数 | 生成方式 |
|---|---:|---|
| 根目录 `SM_*.glb` | 37 | Blender 参数化生成（电影还原工坊），清单见 `PROGRESS.md` |
| `rocket/lunar_rocket.glb` | 1 | 自研 `build_lunar_rocket.py` |
| `SM_StationInterior.glb` | 含于 37 件 | H1 站内场景本体：8 mesh / 8 个 `STA_*` PBR 材质（DarkMetal / WarningHazard / WindowBands / WhiteArmor / HoloGlow / WarmGlow / Beacon / FloorPlate） |
| 程序化贴图（零外部文件） | — | `LunaLandingPad.tsx` 运行时用 Canvas 生成 1024² albedo / normal / roughness / alpha 四图（压实混凝土、轮胎压痕、菱形防滑网格、黄黑警示环带）；`StationInteriorFX.tsx` 的全息地球与玻璃反光、黄黑警示条同样为 CanvasTexture。均为本项目代码生成，非第三方素材，无需署名 |

### 6.4 发布包同步（2026-11-06）

- `发布/移山计划·地月方舟/models/` 与 `public/models/` 逐文件比对：**209 / 209，缺失 0**。
- 便携包 exe 已用 `npm run tauri build --no-bundle --features custom-protocol` 重新内嵌最新前端。
- 若后续再新增 GLB，须整目录增量同步发布包 `models/`，否则桌面版会缺模型。

---

## 7. 音频素材：Kenney CC0 双包（2026-11-06，T5-03）

**落地位置**：`public/audio/`（10 个 `.ogg`，合计约 550 KB）+ `public/audio/LICENSE-CC0.txt`

| 用途（SoundId） | 源文件 | 来源包 |
|---|---|---|
| `click` | `click_002.ogg` | Kenney *Interface Sounds* |
| `error` | `error_004.ogg` | 同上 |
| `build_complete` | `confirmation_001.ogg` | 同上 |
| `earth_stop` | `bong_001.ogg` | 同上 |
| `intercept` | `laserSmall_002.ogg` | Kenney *Sci-Fi Sounds* |
| `impact` | `explosionCrunch_003.ogg` | 同上 |
| `launch` | `thrusterFire_003.ogg` | 同上 |
| `dock` | `impactMetal_001.ogg` | 同上 |
| `ignition` | `spaceEngineLarge_000.ogg` | 同上 |
| `warp` | `spaceEngineLow_002.ogg` | 同上 |

- **许可**：CC0 1.0 Universal（公共领域，可商用、可修改、**免署名**）。本表为自愿登记，非许可要求。
- **获取渠道**：OpenGameArt 的 Kenney 官方镜像页（kenney.nl 本站下载按钮为 JS 驱动、无直链）
  - https://opengameart.org/content/interface-sounds （CC0，Uploader: Kenney）
  - https://opengameart.org/content/sci-fi-sounds （CC0，Uploader: Kenney）
- **未替换项**：`meteor_warning` 保留程序合成三连警报——合成版本对"预警"语义更贴切，且包内无等价样本。
- **原始包备份**：`.tmp/audio-src/`（zip + 解包，随 `.tmp/` 忽略，不入库）。

---

## 8. Poly Pizza CC-BY 3.0 高相关候选（2026-11-07，D4 补齐）

**落地位置**：`reference-models/candidates-2026-11-07/`（11 件，暂存、未接入组件）
**许可**：**CC-BY 3.0**（可商用、可改造，**必须署名**）。逐件许可字段与作者由页面 `"Licence"` / `og:title` 的 `Free Model By <作者>` 解析并二次复核，明细见同目录 `manifest.json` 的 `license` / `author` / `modelTitle` / `pageUrl`。
**引入原因**：《建模素材搜集-缺口与候选清单》§8.5 曾为避免署名负担刻意排除，本轮用户追问「是否搜集齐全」后按既定口径补入——这批是免费渠道里最贴合《流浪地球》军规载具 / 科幻发动机 / 写实舱段的件。

| 模型名 | 作者 | 许可 | 页面 | 对应缺口 |
|---|---|---|---|---|
| M939 Truck | J-Toastie | CC-BY 3.0 | https://poly.pizza/m/y8lBpvMlim | G2 重型军卡（图 5/6/26） |
| Raptor Heavy Planetary Crawler | Aaron Clifford | CC-BY 3.0 | https://poly.pizza/m/7LaNwmDsbUC | G2 科幻重型履带矿车 |
| Dump truck | jeremy | CC-BY 3.0 | https://poly.pizza/m/1BpGYg14QGD | G2 矿用自卸车 |
| Space engine | Poly by Google | CC-BY 3.0 | https://poly.pizza/m/4w-3qcynW5d | G7 写实空间发动机 / 喷口 |
| Hover Fighter: Beetle | Aaron Clifford | CC-BY 3.0 | https://poly.pizza/m/9teac58P9uv | G3 悬浮战机（接入时须抽象化，不照抄歼-20C 造型） |
| Concrete Barrier (A) | J-Toastie | CC-BY 3.0 | https://poly.pizza/m/5Cg2oW7EFn | G5 / G15 混凝土屏障（图 1 海堤） |
| Concrete Barrier (B) | J-Toastie | CC-BY 3.0 | https://poly.pizza/m/he10X5eGD0 | G5 / G15 混凝土屏障变体 |
| Robot Arm | Yali Izzo | CC-BY 3.0 | https://poly.pizza/m/1JbGi41I1l1 | G9 工业维修机器人（图 18 机库内） |
| Mech Assault Walker | Alimayo Arango | CC-BY 3.0 | https://poly.pizza/m/6s3_n8xzzvo | G9 机库内机甲 / 多足底盘参考 |
| Space Station Habitat | Crispy_Prawn | CC-BY 3.0 | https://poly.pizza/m/ic8HNVDTQZ | G1 写实舱段（UEG 02 代理升级） |
| Command pod | Poly by Google | CC-BY 3.0 | https://poly.pizza/m/8oI7oWBA1V8 | G1 写实指挥舱段 |

- **CC-BY 署名要求**：上表作者与模型名即为署名，随项目发布时须保留本文件（口径同 §2 / §3）。
- **未引入**：NC / ND / Standard / 付费件，以及《流浪地球》同人仿制模型（沿用「不使用的资产类型」声明）。
- **发布前必做**：`reference-models/` 被 `.gitignore:42` 忽略，这批件若要随桌面版发布，须整目录增量同步发布包 `models/`（同 §6.4 口径），否则会缺模型。

---

## 9. G9/G10 接入登记（2026-11-07，美术规格 §5.3 A2 / 本文件 §9）

三件 Poly Pizza 候选（§8 已登记为候选态）本轮升级为**已接入态**，参与正式发布。
参数唯一来源：`docs/美术资产规格-G9G10-机器人与救援飞行器-*.md` 系列中**当前有效版本**（版本链 v1→v2→v3，旧版仅文件头标「作废」，以文件头「取代」字段为准；引用不带版本号以避免随版本升级失效）。
本节为**接入态交付溯源登记**（部署路径 / assetId / 接线组件 / 落点 / 抽象化声明 / 发布包同步记录），
**不是新增作者署名条目**（B1）：作者 / 许可 / 页面逐字沿用 §8（唯一真相源），本表不重复登记署名。

| 模型名（§8 索引） | assetId | 部署路径 | 落点 | 接线组件 |
|---|---|---|---|---|
| Mech Assault Walker | `g9-mech-walker` | `public/models/my-scifi/g9-mech-walker.glb` | `[14, 32]` | `src/three/LunaBaseExternal.tsx <G9G10Assets />` |
| Robot Arm | `g9-robot-arm` | `public/models/my-scifi/g9-robot-arm.glb` | `[19, 36]` | 同上 |
| Hover Fighter: Beetle | `g10-hover-fighter` | `public/models/my-scifi/g10-hover-fighter.glb` | `[23, 24]` | 同上 |

- **CC-BY 3.0 署名**：作者 / 许可 / 页面见 §8；许可全文 https://creativecommons.org/licenses/by/3.0/。随项目发布时须保留本文件（口径同 §2 / §3），并保留随 `models/` 分发的 `public/models/my-scifi/CREDITS.md` 台账（A1，含完整署名六列）。
- **原文件 → 部署副本映射**（`reference-models/candidates-2026-11-07/` → `public/models/my-scifi/`）：
  `mech_walker_pp.glb` → `g9-mech-walker.glb`、`robot_arm_pp.glb` → `g9-robot-arm.glb`、`hover_fighter_pp.glb` → `g10-hover-fighter.glb`；
  抓取日期均为 **2026-11-07**；**仅重命名 + 拷贝**，未修改模型文件本身（不烘焙顶点色 / 不换贴图 / 不做离线 grime pass），运行时由模块级 `applyFilmDesaturation(g, 0.72)` 统一去饱和。
- **落点真相源**：`src/three/lunaBaseLayout.ts` 的 `LUNA_LANDMARKS.g9MechWalker / g9RobotArm / g10RescueCraft`，并在 `validateLandmarks` 补 2.5 / 2 / 5 三个 half。
- **发布包同步（§6.4 口径，A3）**：三件 GLB **连同 `my-scifi/CREDITS.md` 署名台账**已增量同步到 `发布/移山计划·地月方舟/models/my-scifi/`（GLB 与台账同批到达）；台账采用追加式同步以保留并行会话已补的 command-pod 署名。`reference-models/` 被 `.gitignore:42` 忽略，不依赖其随桌面版分发、且严禁作为运行时 url 引用。
- **抽象化声明**：`mech_walker` 定位「工程维修机甲」而非 assault 武装机甲；`hover_fighter` 定位「救援 / 垂直起降飞行器」，沿用 §8「须抽象化，不照抄歼-20C 造型」——与「不使用电影同人仿制模型」红线一致。
- **本轮未改 §8 现有表格行**、未改 §1–§7（B2 / B3），本 §9 为新增章节、承载接入态。

### 未接线 / 待制作人另行处理
- **「关于」页 / 发布鸣谢（A4）**：三位作者署名尚未接入游戏内「关于」页，非合规刚需（A1 台账已随 `models/` 提供）；正式对外发布前须补（本轮不改 UI）。
- **§8 状态升级**：§8 表格「对应缺口」列仍表述为候选态，按 B2 本轮不改行，改由本 §9 承载接入态。
- **发布包台账既有段**：`发布/移山计划·地月方舟/models/my-scifi/CREDITS.md` 中并行会话补入的 command-pod / command-pod-b（Poly by Google）署名原样保留，本轮未改写；G9/G10 三行台账已追加式补齐（A3）。

---

## 10. Solar System Scope 地月高精度贴图（2026-11-18，建模升级）

**落地位置**：`public/textures/`（运行时 4K 版，8K 源仅存于 `.tmp/textures-hi/`，不入库）
**许可**：**CC BY 4.0**（可商用、可改造，必须署名）。许可全文：https://creativecommons.org/licenses/by/4.0/
**来源页**：https://www.solarsystemscope.com/textures/ （作者：Solar System Scope）

| 运行时文件 | 源文件（8K） | 用途 |
|---|---|---|
| `earth-day-4k-hi.jpg` | `8k_earth_daymap.jpg` | 地球真实昼面（大陆/海洋/极地） |
| `earth-night-4k-hi.jpg` | `8k_earth_nightmap.jpg` | 地球夜侧城市灯光 emissive |
| `earth-clouds-4k-hi.jpg` | `8k_earth_clouds.jpg` | 云层颜色 |
| `earth-clouds-alpha-2k.png` | 同上（亮度烘焙） | 云层透明度遮罩，去黑底 |
| `moon-4k-hi.jpg` | `8k_moon.jpg` | 月球真实反照率（月海/环形山） |
| `moon-normal-2k.jpg` | 同上（Sobel 程序化） | 月球法线起伏 |
| `moon-bump-2k.jpg` | 同上（亮度程序化） | 月球凹凸/粗糙层次 |

- **处理声明**：8K 源经 Lanczos 降采样到 4K（月球法线/凹凸 2K），仅为运行时显存与加载时间治理；未改写真实大陆/月海位置，未做风格化重绘。月球法线/凹凸由反照率梯度生成，属于对同一真实源的程序化派生。
- **署名要求**：随项目发布保留本文件；对外展示/发布页建议注明 “Earth & Moon textures provided by Solar System Scope (CC BY 4.0)”。
- **与既有素材关系**：不替换/不删除既有的 `earth-day-eco-4096.jpg`、`earth-day-cyan-4096.jpg`、`moon.jpg` 等历史资产；本轮仅新增运行时引用，旧图保留可回退。
