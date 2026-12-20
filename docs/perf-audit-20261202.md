# 性能静态审计报告 · 2026-12-02

> 只读审计：未修改任何源码、未跑 build / dev / git，未开浏览器。运行时性能实测由独立 agent 在 headless 环境完成，本报告所有收益数字均为静态推断粗估，必须以实测数字验收。
> 机器可读清单：`.tmp/dev-1202/audit/candidates.json`（字段与本报告一一对应）。

## 1. 审计边界与基线

- **范围**：`<old-workspace>\src`；重点为常驻玩法场景 `LunaScene` / `EarthScene` 子树；飞行 / 事件 / 过场 FX 单独标注。
- **视为现状、不重复推翻**：进局 chunk 预热与分帧挂载（`boot/{flags,bootTrace,Deferred}.tsx`、`BootOverlay.tsx`、`App.tsx`）、设施反馈标签层（`facility/{facilityRegistry,LabelsProjector,CompleteFlash}`、`FacilityLabelLayer.tsx`，rAF 直改 style、零每帧 setState）、月夜扬尘与基地点光（`luna/DustTrail`、`lunaPhaseLight`、`LunaBaseExternal` 4 盏 PointLight）。
- **既有预算红线（不动）**：compact 层 ≤200k tris、高模 ≤1.2M tris（§233/§234）；数值口径（资源、昼夜周期）不改。
- **口径锁定，不触碰**：`NavigatorStationV6` 几何、`stationLayout.ts`、`ApproachTarget` 的 168.29。
- **不下结论项**：「昼间 draw call 1230→1672」由独立复测中，本报告不引用、不解释。
- **约束**：不新增依赖；每条建议必须可被实测指标验收，禁止以「感觉更流畅」作为保留依据。

## 2. 现状扫描结论（按审计七项）

### 2.1 每帧分配 / GC 抖动

- 常驻 `useFrame` 内存在逐帧 `new THREE.Vector3 / Quaternion / Euler / Color` 与数组/对象字面量分配，集中在相机 rig、天气/城市灯光、标签投影几条热路径（证据见候选 P01 / P02）。
- 分配量级：地球/月面常驻路径合计约 10–15 个小对象/帧；WALK 控制器额外有一段**未被 DEV 门控**的探针分配（`FirstPersonController.tsx:636`，生产构建每帧执行 `toArray().map()` + 多次 `toFixed`）。
- 未发现每帧字符串拼接 / `Object.assign` 热路径。

### 2.2 useFrame 内 setState / 订阅风暴

- `useFrame` 回调内**未发现**直接写 zustand store / `setState` 的路径。
- `setPlayerPrompt`（`useStore.ts:790`）内部已有同值短路，WALK 每帧调用不会触发订阅树重渲染。
- zustand selector 扫描：未见返回内联对象/数组字面量的写法；切片均为原始值或 store 内稳定引用。**订阅风暴风险低，本轮不立项。**
- 游戏时钟 `advance` 为 250ms 一次（`App.tsx:150-152`），非每帧写入。

### 2.3 几何与合批

- 已合批现状：`RegolithDebris` 320 粒静态 InstancedMesh；`EarthPortStreets` 路灯 3 组 InstancedMesh；`PortProps` 集装箱 InstancedMesh；`PortVegetation` 草叶/树列走 `Instances`；`Greebles` 舷窗/杆体走 merged geometry。
- 可合批缺口：
  - `BlinkDot` 全库 80 处（静态计数 `<BlinkDot`），活跃子集约 30–40 个独立透明 mesh，各自带一个 useFrame（证据 P03 / P07）。
  - 地球轨道 12 颗卫星各自 clone GLB + 独立 useFrame（`EarthSatellites.tsx:51-82`）。
  - 计数口径：mesh 数按源码 `.map()` / 数组元素个数静态清点；实际同屏 draw call 以 `__r3info().calls` 实测为准。

### 2.4 材质与 shader 编译

- 全库 919 处内联 `meshStandardMaterial` JSX（非同屏同时挂载）；同特征组合共享编译 program，但每实例独立材质对象。材质实例合并属 M/L 改动，待 draw call 实测占比确认后再立项（观察项 O2）。
- `flatShading` 仅 10 处；`envMap` 实际赋值仅 `LunaRocket.tsx:376` 一处，其余 `envMapIntensity` 只是 uniform，不改变 program 变体。
- 着色器预热：`LaunchPrewarm` 已在挂载后 3.5s / 9s 与登舰时刻三次 `compileAsync` 预热；`useGLTF.preload` 覆盖发射链路 GLB。可预热位置已基本覆盖，剩余集中在进局第二批 GLB 的错峰问题（P05）。

### 2.5 阴影与贴图

- 阴影：`SceneCanvas` 用 `shadows="percentage"`；月面方向光 4096²、地球 2048²。`castShadow` 集中在 `PortUegBase` 63、`PortLaunchSite` 27、`EarthPortIsland` 29 处；月面基地点光 4 盏。阴影贴图尺寸 / 投射物裁剪待阴影渲染耗时实测后再定（观察项 O4）。
- 贴图：`EarthBody` 7 张（昼/夜/云 4K、云 alpha 2K、法线/粗糙 2048、bump 4096）；`EarthSky` 已对昼/夜/云 downscale 到 2048。`anisotropy` 取 `maxAniso`，港区贴图固定 4。
- `frustumCulled={false}` 全部出现在 Points / 粒子 / 大气壳等包围盒会塌缩的对象上，用法正确。
- 透明层：全库 424 处 `transparent`；大气、云、全息光柱、落成闪光、尘迹均 additive + `depthWrite=false`，overdraw 待 GPU 像素耗时实测（P09）。

### 2.6 LOD 与视锥

- `EarthFacilities` LOD 阈值 21/22 世界单位，带 1 单位迟滞带宽，判定周期 0.12s，阈值附近不会来回抖（`EarthFacilities.tsx:52-53,144-147`）。
- `LunaBaseExternal` LOD 管理器只在状态变化时应用层级，无逐帧抖动。
- 远景代理：地球设施远距切换为灯点群（Points + 光晕）；卫星 / 轨道方舟为常驻远景件。未发现远景代理在近距被误用的情况。
- 分批挂载节奏：第二批内重 GLB 仍在同一帧窗口集中 settle，存在进局 1–2s 内编译/上传扎堆的剩余风险（P05）。

### 2.7 转场 / 相机

- `PlayerTravel` 两段穿梭（站→地 `PlayerTravel.tsx:104-105`、站→月 `371-373`）每帧新建 3–4 个 Vector3；`EarthElevatorDescent` 已用工作池复用。
- `SceneTransitionOverlay` 为 100ms 间隔 DOM setState，仅过场期间存在，不占 3D 帧成本；白幕就绪门控已对齐目标场景首帧。
- 未发现多段 easing 串行在同一帧内堆叠重建缓动对象的问题；相机聚焦 `FocusCameraRig` 仅在动画期间分配一个增量 Vector3（`SceneCanvas.tsx:273`）。

## 3. 候选清单（按 est_gain / cost 降序）

| 排名 | ID | 标题 | 成本 | 风险 | 开关 |
|---|---|---|---|---|---|
| 1 | P01 | WALK 控制器：探针分配移出生产路径 + 临时对象复用 | S | 低 | `?walkTmp=0/1` |
| 2 | P02 | useFrame 临时 Vector3/Color/Euler/数组分配集中清理 | S | 低 | `?frameTmp=0/1` |
| 3 | P03 | BlinkDot 一阶段：注册表单 useFrame 驱动 | S | 低 | `?blinkBatch=0/1` |
| 4 | P04 | EarthFacilities 暖色填充 traverse 一次性化 | S | 低 | `?warmFillOnce=0/1` |
| 5 | P05 | Deferred 第二批重 GLB 再拆 1 帧错峰 | S | 低 | `?deferSplit=0/1` |
| 6 | P06 | CPU 粒子模拟降频 / 远距跳过 | M | 中 | `?particleTick=0/1` |
| 7 | P07 | BlinkDot 二阶段：InstancedMesh 合批 | M | 中 | `?blinkInst=0/1` |
| 8 | P08 | 12 颗轨道卫星 useFrame 合并为单循环 | M | 低 | `?satBatch=0/1` |
| 9 | P09 | 透明层 overdraw 梳理（观察项，本轮不主动改） | M | 中 | `?overdrawAudit=0/1` |

### 3.1 前五条（一轮内可完成、可独立回滚）

#### P01 · WALK 控制器探针分配移出生产路径 + 临时对象复用
- **证据**：`FirstPersonController.tsx:567`（每帧 new Quaternion + Euler）、`:576/:579/:585/:593/:606/:609`（分支内 new Vector3/Quaternion）、`:636`（生产路径未入 DEV 门控的探针 `toArray().map().toFixed` 链）、对照 `:650` 已门控的 DEV 分支。
- **机制**：临时对象提升到模块级 / useRef 复用；636 整段移入 `import.meta.env.DEV` 分支，生产路径零探针分配。
- **预期收益**：WALK 稳态每帧少 1 次数组+map+字符串装箱链，并复用 2–4 个临时数学对象；粗估主线程每帧省 0.05–0.15ms，p95 帧时间预期 0–5% 区间（待实测）。
- **验收指标**：headless WALK 匀速 30s，对比 r3f 帧回调主线程耗时、p95/median 帧时间、major GC 次数。
- **回退判据**：p95 帧时间下降 <5% 且 major GC 次数未降 ≥20%，回退（`walkTmp=0`）。
- **风险**：低；不改交互判定与相机位姿口径。

#### P02 · useFrame 临时数学对象分配集中清理
- **证据**：`EarthScene.tsx:405,568,571,573`；`EarthSky.tsx:104,109,123,124,126`；`PlayerTravel.tsx:104,105,371,373`；`PlayerBody.tsx:247,248,261`；`WeatherFX.tsx:78`；`EnvironmentCityLights.tsx:205`（28 hubs/帧 new Color）；`LunaBaseExternal.tsx:522`（9 灯柱/帧 brightColor 内 new Color）；`DustTrail.tsx:156,181`；`LabelsProjector.tsx:82,105`。
- **机制**：即用即弃的 Vector3/Color/Euler/数组改为复用实例；常量 Color 预建模块级。
- **预期收益**：稳态每帧少 10–15 个小对象；稳态帧时间直接收益 0–3%，主要价值是压低 GC 频率、消除 >25ms 长帧尖峰。
- **验收指标**：月面 ORBIT / 地球轨道 / WALK 三态各 30s，统计长帧（>25ms）次数、GC 次数、p95 帧时间。
- **回退判据**：长帧次数未降且 p95 改善 <5%，回退（`frameTmp=0`）。
- **风险**：低；复用前确认临时对象未被场景图 / 闭包持久持有。

#### P03 · BlinkDot 一阶段：注册表单 useFrame 驱动
- **证据**：`Greebles.tsx:867-869,871`；静态计数全库 80 处 `<BlinkDot>`（活跃子集：ElevatorComplex 22、ElevatorPort 13、PortUegBase 24、Models 31 等，分属互斥视图）。
- **机制**：注册表收集 `{mat, speed, phase}`，单个全局 useFrame 遍历更新 opacity；mesh / 几何 / 材质 / additive 绘制全部不变。
- **预期收益**：订阅数 N→1，消除每帧 N 个闭包回调的链表遍历；直接帧时间收益 <2%，为二阶段合批铺路。
- **验收指标**：对比 useFrame 订阅数、`__r3info().calls`、p95 帧时间。
- **回退判据**：透明度节奏可见差异或 p95 劣化 >3%，回退（`blinkBatch=0`）。
- **风险**：低；卸载时从注册表摘除，避免悬空引用。

#### P04 · EarthFacilities 暖色填充 traverse 一次性化
- **证据**：`EarthFacilities.tsx:125,134,139`；每 0.12s 整组 traverse 逐材质 `applyWarmFill`（幂等但不跳过遍历）。
- **机制**：首次 traverse 后打 done 标志，后续周期跳过 traverse，仅保留 LOD 距离判定。
- **预期收益**：消除 N 设施 × 每 120ms 一次子树遍历；设施少时 <2%，后期多设施视角收益线性增长。
- **验收指标**：建造 5+ 设施后 30s，对比 traverse 次数与帧时间。
- **回退判据**：暗部材质未被补暖（视觉回退）即回退（`warmFillOnce=0`）。
- **风险**：低；后续若有材质热替换，需在替换路径重置 done 标志。

#### P05 · Deferred 第二批重 GLB 再拆 1 帧错峰
- **证据**：`LunaScene.tsx:368,387`；`EarthScene.tsx:647,656,685`。
- **机制**：批内最重的基地 GLB / 电梯建筑群单独再挂一个 `frames=1` 的 Deferred，错峰一帧；不改 Suspense 边界与 chunk 预热。
- **预期收益**：不改善稳态帧时间；目标是压低进局后 1–2s 窗口内 >25ms 长帧次数与编译尖峰。
- **验收指标**：冷启动进局，读 bootTrace 后 2s 内长帧次数与最大单帧耗时；首帧可见时间不得延后 >100ms。
- **回退判据**：长帧次数未降或首屏延后 >100ms，回退（`deferSplit=0`）。
- **风险**：低；需确认错峰后透明件 / 标签无短暂闪烁。

### 3.2 后排候选（M，建议前五条验收后再排期）

- **P06 · CPU 粒子降频 / 远距跳过**：WeatherFX 900、AtmosphereMotes 240×2、EventFX 260/96/320、DustTrail 64×N、乘梯粒子 280/240。更新按 2–3 帧一轮或远距跳过，attribute 随轮次提交。回退判据：CPU 帧时间下降 <5% 或粒子出现可见抖动/拖影即回退。风险中（步长感需 headless 截图对比）。
- **P07 · BlinkDot 二阶段 InstancedMesh 合批**：依赖 P03 完成；instanceColor 承载脉冲亮度，削减 30–40 个透明 additive draw call。回退判据：calls 下降 <10% 或出现渲染顺序错误即回退。
- **P08 · 卫星群订阅合并**：12 个 useFrame 收敛到父级单循环；轨迹公式不动。回退判据：卫星朝向/轨道偏差即回退。
- **P09 · 透明 overdraw 观察项**：本轮只梳理 renderOrder / 深度写入 / 可见距离清单；必须先有 GPU 像素耗时实测，确认某层 overdraw 显著才立项改造。

## 4. 明确不建议做的项

| ID | 不建议项 | 原因 |
|---|---|---|
| N1 | 新增 / 调整 postprocessing pass（DOF/AO/Bloom/GodRays 等） | 后期属阶段十口径；现有管线已带 fps 滑窗降级，本轮不新增 pass、不改既有参数。 |
| N2 | 改 `NavigatorStationV6` 几何、`stationLayout.ts`、`ApproachTarget` 168.29 | 口径明确锁定，任何合批/重构不得触碰。 |
| N3 | 调整数值口径或放宽 tris / 并发预算红线 | §233/§234 红线既有；不得用削减玩法数值换帧时间。 |
| N4 | DOM 设施标签层换成 drei Html | 现状已 rAF 直改 style、零每帧 setState；Html 引入额外 DOM 同步与遮挡成本，属负优化。 |
| N5 | 站体 / 基地主几何大批量合批重构 | 视觉回归风险高；同类小件先走 InstancedMesh/Points（P03/P07）。 |
| N6 | 重复改造上一轮已完成的分批挂载 / chunk 预热 / Deferred 节奏 | 视为现状；剩余问题仅 P05 批内错峰。 |
| N7 | 对「昼间 draw call 1230→1672」下结论 | 独立复测中，静态审计不引用该数字。 |
| N8 | 直接下调 EarthBody 7 张贴图分辨率 | 需先有显存 / GPU 实测依据，不在无数据时主动降质。 |

## 5. 观察项（未立项，留待运行时核对）

- **O1**：`EarthSky.tsx:25-35` downscale 原地改写 drei `useTexture` 全局缓存贴图；同会话先月面后地球时，EarthBody 可能拿到已压到 2048 的共享副本，需运行时核对缓存隔离。
- **O2**：919 处内联标准材质 JSX（非同屏挂载）；材质实例合并待 draw call 实测占比确认后再立项。
- **O3**：selector 与 store 写入扫描未见订阅风暴风险；`advance` 250ms 一次，useFrame 内无直写 store。
- **O4**：阴影 4096² / 2048² 与投射物规模待阴影渲染耗时实测；是否缩图 / 裁剪投射物再定。

## 6. 通用验收口径

- 所有对比须在同一 headless 环境、同一场景路线、相同时长窗口下进行；采样至少 30s，排除进局前 2s 编译窗口。
- 主指标：p95 / median 帧时间（ms）、>25ms 长帧次数、major/minor GC 次数、`__r3info().calls`；进局体验另看 bootTrace 后 2s 长帧分布。
- 单项保留门槛：主指标达到对应候选的回退判据阈值才保留；未达标即按开关回退，不堆叠未验证改动。
