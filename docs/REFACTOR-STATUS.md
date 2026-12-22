# 重构状态（REFACTOR-STATUS）

对应规划：`docs/重构规划-2026-12-17.md`。基线 tag `baseline-v0.8`（`acd1a68`）。

## 已完成

- **阶段 0 · 冻结基线**：打 tag `baseline-v0.8`；门禁口径固定为 `tsc -b` / `eslint src` / `vitest run` / `vite build`。
- **阶段 1 · 状态与持久化地基**
  - `src/game/viewTypes.ts` + `src/game/viewMachine.ts`：视图/过场纯函数状态机（44 条单测）。
  - `src/persistence/`：schema v3 信封、v1/v2→v3 迁移、损坏存档 `.bak` 隔离、prestop 备份、槽位导入导出、离线结算（28 条单测）。
  - `src/store/` 拆为 facade + `worldSlice` / `sessionSlice` / `saveSlice` / `initial`，外部只依赖 `useStore` 导出面。
- **阶段 2 · 设计系统**
  - `src/index.css` 顶部 `@theme` 语义 token（背景/面板/描边/文字/强调色/金/警示/成功/紫），组件层统一走 token。
  - `src/ui/icons.tsx`：25 个内联 SVG 图标，取代 emoji/字符图标。
  - `src/ui/primitives/`：`Panel` / `Button` / `SectionLabel` / `ProgressBar` / `Tag` / `Stat`。
  - 全量令牌化：`text-[8..11px]` 443 处 → `text-xs`；hex 工具类 937 处 → 216 处剩余（多为个别强调色）。
- **阶段 3 · 逐屏重做**
  - `TopBar.tsx`：整文件重写，细粒度 selector（`useShallow`）+ 原语 + 图标。
  - `StartScreen.tsx`：控制台按钮/入口/装载条改用 `Icon` + `ProgressBar`，去除 `▶ ● ○ ▸ ↗` 字符图标，保留 e2e 契约文本与 `data-testid`。
  - `BootOverlay.tsx`：重做为纯 CSS 星空 poster + 三段真实探针步骤条 + 进度线，不写假进度。
  - `BottomBar.tsx`：重写，`useShallow` 细选 + 分段流速按钮（暂停改 SVG 图标）+ `clock/warning/info` 图标，保留 `event-log-toggle` / `data-walk-hide` 契约。
  - `BuildMenu.tsx`：重写，`Panel/Button/SectionLabel/Tag` + `build/moon/earth/target/sparkle` 图标，去掉 `#ffb545` 等 hex 与 `⬡ ◈` 字符，保留全部 `data-testid`。
  - `EventLog.tsx` / `EventStrip.tsx`：重写，`useShallow` 细选，严重度色走 CSS 变量 token，`● ⚠ ◆ 🔥` 改图标/圆点，日志降级为 `Tag` 徽标。
  - `ObjectivePanel.tsx`：重写，`useShallow` + `ProgressBar`（章节进度/步骤进度）+ `check/chevron/warning/cube` 图标，保留 `objective-toggle` / `stop-window-warning`。
  - `FacilityPanel.tsx`：重写，`useShallow` + `Panel/Button/ProgressBar` + 图标，保留全部设施操作 `data-testid`。
  - `CornerPanels.tsx` / `CinematicOverlay.tsx`：整 store 订阅改为 `useShallow` 细选。
  - 全仓 `useGame()` 整 store 订阅已清零（仅剩一条注释）。
  - 余下屏幕收尾：`FacilityAlerts.tsx` / `PauseOverlay.tsx` 重做（Icon 原语 + token），`ChoicePanel` / `WalkTutorial` / `EventTutorial` / `FacilityInfoCard` / `AssetUplink` 令牌化，其余 20+ 个 UI 文件批量清掉 hex 字面色与字符图标。（2026-12-18 复核并清零：`src/ui` 裸 hex 92 → 14，仅剩非 CSS 例外——`InteractionDoor.tsx` 10 处 three.js 材质色、`CinematicOverlay.tsx` 4 处行星插画径向渐变；其余全部改为 `@theme` 令牌、`color-mix` 或 SVG 透明度属性，详见文末。）

## 流浪地球风格地球（2026-12-18）

- 新增 `src/three/earth/EnginePlumeField.tsx`：从 4K 昼面贴图采样陆地像素生成 2000 个真实落在大陆上的行星发动机点位，单次 draw call 的 `THREE.Points` 自定义着色器同时绘制喷口亮核、蓝色光池与沿屏幕径向拉伸的锥形等离子光柱；带逐点闪烁与点火进度（基线 50% 点亮 → 首座点火加密 → 万机点火全亮）。
- `EarthScene.tsx`：地球昼面压冷（`#b9d5ec`）、夜灯改冷白（`#d6ecff`），接入 `EnginePlumeField`。
- `EarthAtmosphere.tsx`：昼侧/夜侧大气调蓝、rim 加宽加亮，外晕壳放大。
- 标题屏：新增 `public/textures/start-earth-wandering.jpg`（《流浪地球》风格万机喷流地平线海报），`StartScreen.tsx` 用带顶部渐隐遮罩的 64vh 地平线图层 + 弧光外晕 + 冷蓝地平线辉光替换旧 CSS 地球临边。
- 喷流场二次调优：接入 `SHARED_SUN_DIR` 做昼夜面分层（夜侧 ×1.14 / 昼侧 ×0.72），每点喷射方向加入确定性抖动避免激光般笔直，新增球心平面蓝色外晕 Sprite（被地球遮挡只露轮廓光环）；大气夜侧 rim 亮度 0.35→0.52。

## 阶段 4 · 3D 大文件拆分（2026-12-18）

- `src/three/models/Models.tsx`（3,254 行 / 133KB）按题材拆为 5 个模块，行为与对外导入面保持不变（`Models.tsx` 统一再导出全部模型组件）：
  - `models/modelKit.tsx`：`ModelProps` / `ModelComponent` 类型、`phaseInfo` 阶段进度、`bodyMat` / `metalMat` / `armorMat` / `warnMat` / `steelMat` 材质工厂、`WarnBar`。
  - `models/orbitModels.tsx`：`SpaceStation` / `PlanetaryEngine` / `SpaceElevator` / `SteeringArray` / `OrbitalRing`。
  - `models/earthIndustryModels.tsx`：`UndercityGate` / `AlloyWorks` / `ComponentPlant` / `CoolingTowers` / `DomeCity` / `MassDriver` / `SuperconductorLoop` / `MagnetShieldArray` / `DampenerBase` / `StorageDepot`。
  - `models/lunarModels.tsx`：`LunaEngine` / `He3Excavator` / `FusionTokamak` / `SolarBlanket` / `BatteryBank` / `HabitatModule` / `IceDrill` / `RegolithPrinter` / `LunarShipyard`。
  - `models/Models.tsx`（约 230 行 / 10.7KB）：`FallbackModel`、`MODEL_MAP`、`modelFor` 缩放缓存、`MODEL_LABEL_Y` / `MODEL_VISUAL_SCALE` / `visualScaleFor` 与全量再导出。
- 拆分由脚本按「顶层声明依赖图」自动分组生成，只移动代码不改逻辑；`type` 导入按 `verbatimModuleSyntax` 写成 `import type`。
- `src/three/models/Greebles.tsx`（2,005 行 / 64.5KB）按题材拆为 5 个模块 + 21 行 barrel 入口（41 个导出逐一核对一致，外部 `from './Greebles'` 零改动）：
  - `models/greebleCore.tsx`（223 行）：`BoxSpec` + `mergedBoxes/Rods/Beams/BeveledBoxes` + 材质/配色 + `SeamBand/WindowBand/WindowRow`。
  - `models/greebleStructure.tsx`（635 行）：`TrussBeam` / `LatticeTower` / `RadiatorBank` / `Catwalk` / `MaintenanceRing` / `ServiceLadder` / `CableTray` / `RadialXTruss` / `SegmentedRingArmor` / `PipeRun`。
  - `models/greebleEnergy.tsx`（558 行）：`BlinkDot` / `GlowRing` / `PlumeColumn` / `PlasmaJet` / `SteamPlume` / `RisingSparks` / `CityLights`。
  - `models/greebleArmor.tsx`（311 行）：`AntennaMast` / `CoilGate` / `TokamakCage` / `ArmorSkin` / `RivetBand`。
  - `models/greebleHolo.tsx`（320 行）：`HoloScanRing` / `EnergyRing` / `EnergyBars` / `EnergyFlow` / `HoloPanel` / `HoloDataRing`。
- `src/three/StationInterior.tsx`（1,621 行 / 78KB）拆为 4 个模块 + 394 行主入口（保留默认导出 `StationInterior`、`StationModel`、`StationReadyProbe`，统一再导出拆出声明）：
  - `stationInteriorCore.tsx`（160 行）：`RAYCAST_OFF` / 标识贴图生成器 / `useStationAssets` / GLB 常量 / `StationEnvMap`。
  - `stationInteriorAirlock.tsx`（329 行）：`AirlockGate` / `DoorLockScreen` / `SteamVent` / `RouteDoorSign` / `StationWindowBand`。
  - `stationInteriorDressing.tsx`（674 行）：`StationCrew` / `StationEmuAlcove` / `StationJunctionIdentities` / `StationWindowISS` / `StationDressing` / `HallDressing` / `AtriumRailing` / `AtriumCoreDressing`。
  - `stationInteriorArrival.tsx`（117 行）：`StationExposure` / `StationArrivalGate` / `StationArrivalBlend` / `ArrivalCamera`。
- `src/three/PortUegBase.tsx`（1,404 行 / 52KB）拆为 3 个模块 + 95 行主入口（保留默认导出 `PortUegBase`、`useUegCollisions` / `useUegProbe` / `find`，统一再导出拆出声明）：
  - `portUegKit.tsx`（398 行）：`MAT` 材质表 / 警示带与标识贴图 / 泛光灯 / 窗带 / 天线 / 卫星锅 / 探照光束 / `RADIAL_LINES`。
  - `portUegBuildings.tsx`（490 行）：`UegGround` / `Checkpoint` / `CommandCenter` / `Barracks` / `FieldHospital` / `OperationsAnnex` / `Armory` / `GuardTower` / `WaterTower` / `CommsMast` / `UegPlaza`。
  - `portUegLogistics.tsx`（449 行）：`HangarBlock` / `FuelTank` / `FuelFarm` / `RadarSweep` / `ControlTower` / `Warehouse` / `Vtol` / `Windsock` / `Airfield` / `ContainerYard` / `GantryCrane` / `Quay` / `FenceLine`。
- `src/three/LunaBaseExternal.tsx`（1,253 行 / 50KB）拆为 3 个模块 + 216 行主入口（保留默认导出 `LunaBaseExternal`，统一再导出拆出声明）：
  - `lunaBaseLod.tsx`（277 行）：`LodSpec` / `LOD_TIERS` / `LodEntry` / `LunaLodManager` / `LodController` / `ExtGlbPlaceholder` / `BaseModel`。
  - `lunaBaseMaterials.tsx`（235 行）：`applyFilmDesaturation` / `applyHabitatInteriorGlow` / `HabitatWarmSpill` / `convergeEmissive` / `SMELTER_PALETTE` / `applyIndustrialSmelterDetail` / `onG9G10Ready`。
  - `lunaBaseProps.tsx`（572 行）：`SHOW_STATIC_CREW` / `DishFoundation` / `Corridor` / `LightPole` / `LunaModulesCluster` / `HexapodCargoVehicle` / `CrewFigures` / `MyScifiAssets` / `G9G10Assets` / `BASE_MODELS` 与资源 URL 常量。
- `src/three/FirstPersonController.tsx`（980 行 / 46KB）抽出配置与碰撞层 → `firstPersonConfig.ts`（170 行：`PlayerArea` / `InteractionSpec` / `initialPlayerState` / `INTERACTIONS` 交互点表 / 门位常量 / `blockedAt` 月面与港区碰撞），主文件降到 822 行（仅保留 `FirstPersonController` 组件与全部再导出，外部导入零改动）。
- `src/three/PortLaunchSite.tsx`（826 行 / 29KB）拆为 3 个模块 + 35 行主入口（保留默认导出 `PortLaunchSite`，统一再导出拆出声明）：
  - `portLaunchKit.tsx`（169 行）：`V3` / `Mats` / 色调表 / `useMats` / `Glow` / 光柱 shader 与 `LightShaft` / 烟雾贴图与粒子数量常量。
  - `portLaunchRocket.tsx`（437 行）：`LaunchMount` / `LaunchVehicle` / `TOWER_LEVELS` / `ServiceTower` / `LaunchPadEffects`。
  - `portLaunchSiteProps.tsx`（217 行）：`FLOODLIGHTS` / `Floodlights` / `LightningMasts` / `FuelFarm` / `WaterTower` / `ControlBunker` / `CrawlerTransporter` / `CONTAINERS` / `Containers` / `Apron`。
- `src/three/FirstPersonController.tsx`（822 行）再抽交互分发层 → `firstPersonInteract.ts`（126 行，`runInteraction(spec, notice)`，原内联在 `onKeyDown` 里的 E/F 交互动作分发：港区建造/发射/升降梯、全息台、气闸门开关、登月火箭、太空电梯与到站转移）；主文件 722 行（配置/碰撞层此前已拆到 `firstPersonConfig.ts`）。
- `src/audio/sound.ts`（892 行 / 33KB，6 个调用方）拆为 2 个纯模块 + 634 行运行时入口（`export *` 统一再导出，外部 `from './audio/sound'` 导入不变）：
  - `audio/soundSpecs.ts`（218 行）：`SoundId` / `SoundBus` / `FilterSpec` / `ToneLayer` / `NoiseLayer` / `SoundLayer` / `SoundSpec` 类型与声明式音效表 `SOUND_SPECS`（纯数据，无 DOM）。
  - `audio/soundSpatial.ts`（60 行）：`SPATIAL` 参数 + `spatialGainAt` / `spatialDistanceAt` / `spatialPanAt` 三个纯数学函数（与 AudioContext 无关）。
  - 运行时（AudioContext 惰性建图、master/bus、风噪与章节音乐单例、采样缓存、空间声部、`playSound` / `playSoundAt` / snapshot）留在 `sound.ts`。
- `src/three/models/orbitModels.tsx`（1,091 行）拆为 5 个按模型划分的模块 + 15 行 barrel：`orbitSpaceStation.tsx`（255，`SpaceStation`）/ `orbitPlanetaryEngine.tsx`（330，`PlanetaryEngine`）/ `orbitSpaceElevator.tsx`（238，`ClimberPod` + `SpaceElevator`）/ `orbitSteeringArray.tsx`（189，`SteeringArray`）/ `orbitOrbitalRing.tsx`（132，`RingPod` + `OrbitalRing`）。
- `src/three/models/earthIndustryModels.tsx`（1,049 行）拆为 4 个模块 + 14 行 barrel：`earthIndustryCivic.tsx`（261，`UndercityGate` / `DomeCity` / `StorageDepot`）/ `earthIndustryPlant.tsx`（297，`AlloyWorks` / `ComponentPlant` / `CoolingTowers`）/ `earthIndustryLogistics.tsx`（277，`CargoCar` / `ScanLight` / `MassDriver` / `LoopPod` / `SuperconductorLoop`）/ `earthIndustryDefense.tsx`（253，`MagnetShieldArray` / `DampenerBase`）。
- `src/three/models/lunarModels.tsx`（886 行）拆为 3 个模块 + 13 行 barrel：`lunarPowerModels.tsx`（387，`LunaEngine` / `FusionTokamak` / `SolarPanel` / `SolarBlanket` / `BatteryBank`）/ `lunarBaseModels.tsx`（395，`He3Excavator` / `HabitatModule` / `IceDrill` / `RegolithPrinter`）/ `lunarShipyardModels.tsx`（128，`LunarShipyard`）。
- 拆分器 `.tmp/split_tsx.py` 再修两处：`parse_imports` 跳过文件头注释块（原来遇到首行 `/* eslint-disable … */` 会解析出空 import 表）；`.tsx` 拆出模块自动加 `eslint-disable react-refresh/only-export-components` 头（本轮 12 个纯组件模型模块该指令其实是 unused，已移除，eslint 保持 0 error / 80 warning）。
- `src/three/EarthPortIsland.tsx`（1,042 行 / 39KB）拆为 3 个模块 + 159 行主入口（保留默认导出 `EarthPortIsland`，统一再导出拆出声明）：
  - `portIslandKit.tsx`（251 行）：配色常量 / `SHOW_PORT_STATIC_BUILDINGS` / `PORT_FUNCTIONAL_BUILDINGS` / `useAlloy` / `GlowStrip` / 停机坪与警示带贴图 / `HazardBand`。
  - `portIslandGround.tsx`（442 行）：`LandingZone` / `FloodlightTower` / `BeaconLighthouse` / `CargoStack` / `CableTrayRun` / `WindTurbine` / `ServiceVehicle` / `AntennaPost` / `PortGroundLayer`。
  - `portIslandBuildings.tsx`（216 行）：`Tower` / `Dome` / `Hangar` / `Tank` / `Shed` / `Pad` / `Airlock` / `BuildingPrimitive` / `BuildingNode`。
- `src/three/polar/PolarOutpost.tsx`（1,024 行 / 42KB）拆为 2 个模块 + 96 行主入口（保留默认导出 `PolarOutpost`，统一再导出拆出声明）：
  - `polar/polarKit.tsx`（293 行）：布局常量 `ARRAY_CENTER` / `PROTOTYPE_LAYOUT` / `PYLON_POSITIONS` / 配色、`smoothstep`、`polarTerrainHeight`、`lowAsset` / `highAsset` / `HighUnit`、`PolarEnvironment` / `PolarSky` / `PolarCelestial` / `SnowGround`。
  - `polar/polarStructures.tsx`（657 行）：`RailCorridor` / `Tunnel` / `EnergyPylon` / `Cable` / `PrototypeUnit` / `PrototypeArray` / `LatticeTower` / `CommTower` / `CentralSpire` / `Wreck` / `DriftingSnow` / `PolarLights`。
- `src/game/engine.ts`（1,177 行 / 49KB，18 个调用方）拆为 4 个子模块 + 132 行主入口（仅保留 `tick` 调度与全部再导出，外部 `from './engine'` 导入零改动）：
  - `game/engineKit.ts`（209 行）：`SHIP_BATCH` / `isDaytime` / `cycleDays` / `TickResult` / `RES_LABEL` / `sameRecord` / `grant` / `computeCapacities` / `rewardText` / `countComplete` / `consumablesOk` / `updateThrust` / `tickShipping`。
  - `game/engineEvents.ts`（370 行）：`settlePlanet` / `tickEvents`（与 `tick` 互相调用，依赖 ESM 函数声明提升，dev 运行时与单测均已验证）。
  - `game/engineProgress.ts`（156 行）：`tickMilestones` / `tickMissions` / `tickEmergency`。
  - `game/engineBuild.ts`（309 行）：`nextUid` / `canBuild` / `placementOk` / `placeFacility` / `upgradeFacility` / `demolishFacility` / `repairFacility` / `scheduleRepair`（无 tick 依赖的纯操作）。
- 拆分工具有两套：`.tmp/split_greebles.py`（零件库按题材整拆 + barrel）与通用 `.tmp/split_tsx.py`（任意 TSX 按声明清单搬组：保留主文件未搬声明、按使用自动裁剪 import、处理 `as` 别名 / `import type`、被跨组引用的私有声明自动提升导出）；`Greebles.tsx` / `Models.tsx` / `StationInterior.tsx` / `PortUegBase.tsx` / `LunaBaseExternal.tsx` 入口 barrel 均加 `eslint-disable react-refresh/only-export-components`。
- 入口 barrel 文件加 `eslint-disable react-refresh/only-export-components`，避免拆分后再导出引入新的 fast-refresh 告警。

## 未完成

- 阶段 3 收尾：`src/ui` 组件裸 hex 已清零（92 → 14，剩余均为非 CSS 例外：`InteractionDoor.tsx` 10 处 three.js 材质色 + `CinematicOverlay.tsx` 4 处行星插画径向渐变），`CockpitHud` / `LunaMinimap` / `PolarOutpostUI` / 其余 18 个 UI 文件统一改用 `@theme` 令牌 + `color-mix`；信息层级未逐屏重排，未在步行/指挥两种模式下全量截图对比。
- 阶段 5：Tauri 存档落盘（`tauri-plugin-fs`，用户已明确不打安装包）与 e2e 入 CI。**2026-12-18 复核结论：暂不把 e2e 接入 CI**——
  - `e2e/station-interior.spec.ts` 与 `e2e/elevator-earth-station.spec.ts` 的坐标/链路已过期：前者仍用气闸门旧址 x≈-9.3（现 `STATION_AIRLOCK.x = 0.62`，到站厅改为蜂腰形、全息台移入 120° 控制舱）；后者依赖的地球地表 FPS / `__elevatorDoorPos` 已随「地球地表空间删除」下线（`startTravel('station-earth')` 直接 return，`FirstPersonController` 现只挂 luna / station / port 三处），现在的乘梯入口是地球轨道视图的「乘坐太空电梯」按钮。
  - 本机只能用 SwiftShader 无头软渲染：空间站场景实测 rAF ≈ **1 帧 / 20s**，`useFrame` 的 `dt` 被钳到 0.05 → 按 W 2.6s 只走 0.1 单位，靠按键长按位移/门动画（1.4s 全程、80% 才放行）的断言在无 GPU 环境不可能通过，入 CI 会稳定红灯。待有 GPU runner 或提供低配渲染开关后再重写并接入。
- 阶段 4 其余大文件（2026-12-18 复核）：**活跃源码已无超过 800 行的文件**（`FirstPersonController.tsx` 722 行，其次 `StationInteriorFX.tsx` 708 行）。`Models.tsx` 题材模块现已细化到单模型文件（orbit/earthIndustry/lunar 各 barrel 13–15 行），`sound.ts` 634 行。另有 4 个 `src` 内零引用的遗留大文件 `ElevatorComplex.tsx`（60KB / 1,452 行）、`materials/stationTextures.ts`（46KB / 1,220 行）、`ElevatorPort.tsx`（41KB / 1,026 行）、`ElevatorRideVisuals.tsx`（38KB / 981 行），暂不拆分，待确认是否清理。
- 阶段 5 的 Tauri 存档落盘：`tauri-plugin-fs`（或等价落盘方案；用户已明确不打安装包）。
- ~~`docs/PRODUCT.md` / `docs/DESIGN.md`~~ 已补齐（产品说明 + 设计系统与视觉规范）。

## 门禁现状

- `npx tsc -b`：0 错
- `npx eslint src`：0 error / 80 warning
- `npx vitest run`：21 文件 230 passed
- `npx vite build`：通过（约 15s）
- 无头 Chromium 启动屏：0 console error，`data-testid` 三项均存在，截图 `screenshots/refactor-start.jpg`
- 模型拆分后无头回归（`shot-hud.mjs`）：启动屏正常，进入月面场景模型（空间电梯/基地设施/地球天空）正常渲染，console error = 0，截图 `screenshots/refactor-hud.jpg`（Models.tsx 拆分与 Greebles.tsx 拆分后各跑一次，画面一致）
- 空间站内部拆分后无头回归（`shot-station.mjs` → `setView('station')`）：`__stationSceneReady` 已置位，气闸舱门/中庭/贴图标识/GPU 粒子均正常渲染，console error = 0，截图 `screenshots/refactor-station.jpg`
- 港区 UEG 基地拆分后无头回归（`shot-port-check.mjs` → `?view=port`）：`ueg-ground` 等 40 个命名节点在场、预制建筑/穹顶/水塔正常渲染，console error = 0，截图 `screenshots/refactor-port.jpg`
- 月面基地外部拆分后无头回归（`shot-hud.mjs`，进入月面场景）：LOD 基地模型/车船/陈设正常渲染，画面与拆分前一致，console error = 0，截图 `screenshots/refactor-hud.jpg`
- 引擎拆分后门禁：`vitest run` 21 文件 229 passed（含 active/engine-branches 等 tick 单测），`vite build` 通过，`shot-hud.mjs` 进入月面后时间推进到 T+11.5d、资源与任务面板正常，console error = 0
- 极地前哨拆分后无头回归（`shot-polar-check.mjs` → `?view=polar`）：极光天穹/雪原/轨道/等离子塔/高模阵列全部正常渲染，console error = 0，截图 `screenshots/refactor-polar.jpg`
- `FirstPersonController` 配置层拆出后无头回归（`shot-station.mjs` → `setView('station')`）：FPS 控制器正常激活（`gameState=FPS_ACTIVE`、`__stationSceneReady` 置位），站内渲染正常，console error = 0，截图 `screenshots/refactor-station.jpg`
- `EarthPortIsland` 拆分后无头回归（`shot-port-check.mjs` → `?view=port`）：`ueg-ground` 等 40 个命名节点在场、岛面建筑与陈设渲染一致，console error = 0，截图 `screenshots/refactor-port.jpg`
- `PortLaunchSite` 拆分后无头回归（`shot-port-check.mjs` → `?view=port`）：40 个命名节点（含 `port-launch-site`）在场，画面一致，console error = 0，截图 `screenshots/refactor-port.jpg`
- `FirstPersonController` 交互分发拆出后：`tsc` 0 错、`eslint` 0 error / 80 warning、`vitest` 21 文件 230 passed、`vite build` 通过；无头 `probe-holo.mjs` 走真实按键路径（站内控制舱 `[E] 访问全息台` → 按 E → `holoPanelOpen = true`），console error = 0
- `sound.ts` 与 3 个模型题材模块（orbitModels / earthIndustryModels / lunarModels）拆分后门禁：`tsc` 0 错、`eslint` 0 error / 80 warning、`vitest` 21 文件 230 passed、`vite build` 通过；无头回归 `shot-hud.mjs`（月面场景/任务面板/小地图正常，console error = 0，`screenshots/refactor-hud.jpg`）与 `shot-port-check.mjs`（`?view=port` 40 个命名节点在场，console error = 0，`screenshots/refactor-port.jpg`）
- 拆分器 `.tmp/split_tsx.py` 修正两处跨组引用识别：按 strip 注释后的全文（含函数签名行与类型注解，如 `Mats` / `V3`）扫描未声明在本组内的顶层声明，避免签名里的类型引用漏 import 或漏提升导出
- **H2 全息台交互点修复**：`INTERACTIONS.station` 里 `station-holotable` 仍是控制舱搬到 120° 舱室之前的旧坐标 `[-16.3, 0.26, 0]`（落在可行走域外，玩家永远触发不了）。现在 `stationLayout.ts` 新增单一来源 `STATION_HOLO_TABLE_U = 8.15` 与 `STATION_HOLO_TABLE_WORLD = cabinToWorld(CONTROL_CABIN, 8.15, 0)`，`StationCabins.tsx` 渲染、`STATION_CABIN_PROPS` 碰撞、`firstPersonConfig.ts` 交互三处共用；新增 vitest 回归（全息台交互点在控制舱内、桌旁 u−1.1 处 `stationAllows=true`、旧坐标在域外）。无头实测：站到控制舱 u=7.05 处 `playerPrompt = "[E] 访问全息台"`，按 E 后 `holoPanelOpen = true`，console error = 0
- **`CockpitHud` / `LunaMinimap` / `PolarOutpostUI` 令牌化**：全部裸 hex 改为 `@theme` 令牌（`--color-ok/amber/accent/accent-2/ink/gold/bg`、`--tx-secondary`），`${color}99` 之类的 hex 透明度拼接改为 `color-mix(in srgb, var(--…) N%, transparent)`；三文件 hex 计数 29+3+8 → 0。无头回归：`?view=polar` 极地前哨面板（状态灯/遥测行颜色）与月面 HUD 小地图（四区色块/透明度）渲染正常，console error = 0（`screenshots/refactor-polar.jpg`、`screenshots/refactor-hud.jpg`）
- 拆分出的 3D 零件/工具模块统一加 `eslint-disable react-refresh/only-export-components`（组件与常量函数同文件，非 HMR 边界），eslint 告警从 100 回落到 79（基线 77）
- 冰封地球：新增 `public/textures/earth-day-frozen-4k.jpg`（由 4K 昼面贴图经大陆/冰盖掩码 + 亮度 LUT 重调色：冰封海洋淡蓝、大陆积雪冷灰蓝），`EarthBody` 换用该贴图并把材质底色调到 `#cfe2f2`；月面 `EarthSky` 同步换冰封贴图并下调自发光强度 1.2→0.86，保证两处地球外观一致。
- 地球抵达运镜：`SceneCanvas.tsx` 新增 `EarthArrivalRig`，每次切到地球宏观视图从深空远景 `(0,46,128) / fov 34` 以 easeInOutCubic 推近到默认机位 `(0,15,46) / fov 50`（3.2s），期间借 `cinematicCamera` 旗标让 OrbitControls 停手、播完归还；StrictMode 双挂载可重播。
- 万机地面辉光壳：新增 `public/textures/earth-landmask-2k.png`（与 JS 采样同口径的陆地掩码），`EnginePlumeField` 内加一层半径 `R*1.0035` 的加法混合球壳（自定义 shader 采样掩码）：夜侧大陆叠冷蓝斑驳辉光 + 缓慢呼吸闪烁，随 `uLit` 点火进度与比邻星暖色调同步，单 draw call。
- 冰封地球贴图同步到 `rocket/ApproachEarth.tsx`（升空接近）与 `StationInteriorFX.tsx` 舷窗地球，保持全场景同一颗冰封地球；抵达运镜起点改为斜向 `(18,44,124)` 增加侧向弧线感。
- 深空背景幕布：新增 `src/three/earth/DeepSpaceBackdrop.tsx`（半径 400 BackSide 球壳 + 程序化星云 shader：深蓝底 / 水平银河带 / 低频星云团 / 暗颗粒抖动；线性空间暗值以适配 PostFX 输出编码；depthWrite/Test 关闭、renderOrder -100、不拾取），挂载在 `EarthScene` 的 `<Stars>` 之前。
- 极光冷蓝化：`Aurora.tsx` 太阳系极光由翠绿 `#66e8a8` 改为冷青蓝 `#5fd8ff`，两层帷幕不透明度 0.5/0.3→0.34/0.2（比邻星橙红保留），与冰封地球/蓝白喷流统一色调。
- 远景发动机基座去黑块：`DistantModels.tsx` 中 `DistantEngine` 喷口基座与 `DistantSteering` 圆盘改为冷灰蓝金属 `#7b93a6` + 冷色自发光 `#2c6f9e`（0.5），并略微缩小；`DistantEngine` 未点火时点火辉光圈保留 20% 待命亮度，俯瞰视角不再出现一坨坨黑色金属块。
- 地球宏观视角 HUD 去噪：`PlayerHUD.tsx` 在 `view==='game' && planet==='earth'` 时不再渲染第一人称准星与 WASD 提示；`App.tsx` 的 `FacilityAlerts compact` 与 `LunaMinimap`（原显示“EARTH PORT MAP”）限定为 `planet==='luna'`，地球俯瞰画面不再出现港区地图与 FPS 文案。
- **`src/ui` 其余 18 个文件批量令牌化（阶段 3 收尾）**：`TechTreePanel`（15→0，状态卡片/SVG 连线/确认弹窗改用 `gold-2` / `line-strong` / `surface` / `violet` / `bg` 与 `var(--color-*)`）、`CornerPanels`（8→0；注意 `Row color` 接收的是 Tailwind class 而非 inline 色值，改为 `text-gold` / `text-ink-faint`）、`HoloPanel` / `ShowroomUI` / `PressurePanel` / `Crosshair` / `PlayerHUD` / `InteractPrompt` / `BootOverlay` / `SceneTransitionOverlay` / `StartScreen` / `PortBearingHUD` / `ShipBearingHUD` / `PortViewUI` / `CinematicOverlay` / `LaunchHaze` / `ProgressBar` / `ElevatorRideHUD` / `BuildMenu` 注释全部处理；`${accent}22` / `${accent}33` 透明度拼接改为 `color-mix(in srgb, … N%, transparent)`；SVG 的 `#rrggbbaa` 后缀拆为 `strokeOpacity` / `fillOpacity`；`index.css` 新增 `--color-accent-deep: #0d7fa8`（进度条渐变起点）。
  - 门禁：`tsc` 0 错、`eslint` 0 error / 80 warning、`vitest` 21 文件 230 passed、`vite build` 通过（12.9s）。
  - 无头回归：`shot-hud.mjs`（启动屏 `StartScreen` + 月面 HUD/资源面板，`hudDom` 三项正常，`errors=0`，`screenshots/refactor-start2.jpg`、`screenshots/refactor-hud.jpg`）；`shot-polar-check.mjs`（极地前哨，`errors=0`，`screenshots/refactor-polar.jpg`）；`shot-port-check.mjs`（港区 40 个命名节点在场，`errors=0`，`screenshots/refactor-port.jpg`）。

## 电影画面还原 · 阶段 1：地球轨道主画面（2026-12-18）

目标：对齐《流浪地球》/《流浪地球 2》的冰封地球轨道镜头（地球占屏 ≥50%、斜上方电影光、薄大气边、大陆万机喷流、克制 HUD）。

- **取景**：`App.tsx` 地球机位 `(0,15,46) → (0,9.6,34)`、`target (0,1.25,0)`、`minDistance 18`，fov 50 下地球占屏约 52%，球体整体下移避开顶部 HUD；`SceneCanvas.tsx` `EarthArrivalRig` 同步改为 `(12,30,88) → (0,9.6,34)`、lookAt `(0,1.25,0)`。
- **昼夜光照**：`earthDayNight.ts` 正午方向从 `SUN_POSITION`（位于默认机位背后，昼相位也看到夜面）解耦为前上偏左 `NOON_RIG (-0.55,0.42,0.72)`；高度角改为 0→35°→0（原 sin 直接落顶导致正午无晨昏线），夜半周期 -30°；`SHARED_SUN_DIR` 初值同步。主光 2.35→2.75、环境光 0.3→0.24。
- **地球材质**：`EarthBody` 去掉 roughnessMap（消除海面大片镜面白斑）改哑光 `roughness 0.96`；`onBeforeCompile` 注入按饱和度压暗蓝海（`0.52/0.64/0.80`）保留白雪大陆反差；底图色 `#f3f8ff → #ffffff`，夜灯改暖色 `#ffd2a0` × 0.85；低/高云透明度 0.38/0.08 → 0.36/0.10、云色调灰蓝去纯白过曝；chunk 缓存键升 `earth-night-mask-v2`。
- **大气层**：`EarthAtmosphere` 重写双壳：内层 `power 3.6 / intensity 0.76`、外层 `power 2.1 / intensity 0.15`，夜侧 alpha 压到 0.05（原夜侧仍有 52% 亮度形成整圈霓虹环）；`EarthScene` scale 1.06 → 1.034。
- **万机喷流**：`EnginePlumeField` 重写：改用 `earth-landmask-2k.png` 灰度陆地掩码采样（不再用昼面贴图颜色猜测陆地），12000 点 / 900 工业带聚簇（高斯 σ 0.45–2.0°）+ 8% 主力大发动机；喷流光柱从 1.35 世界单位缩到 0.5（轨道尺度 10–16px 细芒），片元改归一化 quad 坐标避免点精灵裁剪、白热核 + 青蓝光池 + 渐变等离子柱；点火进度 0.34 → 首点火 0.58+ → 万机 1.0；移除旧版条纹地面辉光壳（南极掩码变成青色硬边帽）与外晕 4.8R→3.9R；DEV 暴露 `window.__plumeStats`。
- **极光 / 城灯 / 轨道环**：移除 `EarthScene` 的 `Aurora` 圆柱帷幕（两极露出青色条纹桶状帽，与电影不符）；`EnvironmentCityLights` 城核心 sprite 尺寸 1.6–2.7 → 0.55–0.95、透明度 0.3→0.13、点径上限 11px→6px；`OrbitalRingDeco` 管径 0.06→0.035、opacity 0.85→0.22 去霓虹化。

### 验证（2026-12-18）
- `npx tsc -b` 0 错；`npx eslint src` 0 error / 80 warning；`npx vitest run` 21 文件 230 passed；`npx vite build` 通过。
- 无头 Edge 1600×900（`.tmp/shot-film-earth.mjs`，SwiftShader）：进入地球后相机 `(0.00,9.60,34.00) fov 50.0`、`__plumeStats {count:12000, clusters:900, extent:1.15}`、r3 `calls 506 / triangles 560692`、`errors=0`；截图 `screenshots/film-earth-hud.jpg`（HUD 不遮球顶）、`film-earth-day.jpg`（正午 35° 斜光 3/4 受光面 + 晨昏线）、`film-earth-night.jpg`（夜面城灯细小、引擎蓝白喷流）。SwiftShader 帧率低，相位截图会滞后一帧，以相位日志为准。

## 电影画面还原 · 阶段 3：冰封海岸 UEG 港区（2026-12-18）

- **天空**：`PortEnvironment.tsx` 由暖橙黄昏调为极地冷晨昏：天顶墨蓝 `(0.004,0.010,0.030)`、中层钢青、地平线冰灰蓝 `(0.255,0.370,0.470)`，朝日暖橙权重压到 0.70 且仅剩窄带；日面略收小、更冷白；星点阈值提前（0.26–0.68）；云层改冷灰蓝 + 少量暖边。
- **海面 → 冰封海原**：`SEA_FRAG` 重写：fbm 冰层深浅 + 积雪斑块 + ridged fbm 冰裂线 + sastrugi 风纹；掠射角天空反射压到 0.34、雪斑低角度暖色碎光；远处融进冷雾；雾色/远景天际线 `#0f2032`、塔吊 `#122335`、海堤 `#8fa3b2` 同步冷化。
- **地表植被 → 极地雪原**：`PortVegetation.tsx` 重写：原绿树列 → 18 个半椭球雪丘（`InstancedMesh`）+ 中央通道 4 条贴地雪壳（厚 0.16）+ 36 个起伏雪包；原绿篱 → 24 段压低雪堤（高 0.68）；原绿色草叶 → 稀疏矮霜草（约 1060 簇、高 0.14–0.32、冰蓝/霜白四色、风动 shader 顶点染白）；原花粉粒子 → 950 颗落雪 `Points`（顶点着色器下落 + 风漂 + 近地淡出）。删除绿树/花头/绿色材质。
- **港区布光**：`PortScene.tsx` 背景 `#070f1c`、雾 `#708ba0 (130–540)`、半球光 `#9db8d6/#263241 0.74`、环境光 `0.24 #8aa6c4`、主光 `1.85 #ffdcc0`（冷晨昏低角度暖主光），去除暖橙「海滨黄昏」感；步行/交互/碰撞与 40 个命名节点保持不变。

### 验证（2026-12-18）
- `npx tsc -b` 0 错；`npx eslint src` 0 error / 80 warning；`npx vitest run` 21 文件 230 passed；`npx vite build` 通过。
- 无头 Edge 1280×720 `shot-port-check.mjs`（`?view=port`，SwiftShader）：`view=port`、40 个命名节点（`ueg-* / port-ark-* / port-launch*`）在场、`errors=0`；截图 `screenshots/refactor-port.jpg`（冷蓝天空/雪床雪堤/霜草/落雪，绿草与暖橙黄昏消失）。

## 电影画面还原 · 阶段 6：UI 可访问性与交互修复（2026-12-18）

- **遮罩/对话框语义化**：`HoloPanel.tsx` 遮罩 `div onClick` → 原生 `<button aria-label="关闭轨道管理台">`，面板加 `role="dialog" aria-modal aria-labelledby tabIndex=-1`，打开时聚焦面板并支持 Esc 关闭；`Station/TechTreePanel.tsx` 整屏遮罩改为原生按钮 + 面板 `role="dialog" aria-label="全息科技树"`；`PauseOverlay.tsx` 去掉外层 `role="button" tabIndex` 与真实按钮嵌套，改为铺满背景的原生 `<button aria-label="点击继续游戏">`（点击冒泡到外层 resume 一次），保留全部 `data-testid` 契约。
- **触控与焦点**：`primitives/Button.tsx` 尺寸 `sm 28→32px / md 36→40px / lg 44→48px`；`StartScreen.tsx` 存档槽与「工业档案 / 极地前哨」按钮补 `focus-visible` 1px 焦点环，两个次级入口高度 `h-9 → h-11`（44px）。
- **减少动态效果**：`App.tsx` 根部包 `<MotionConfig reducedMotion="user">`，系统开启 `prefers-reduced-motion` 时全站 framer-motion 位移动画自动禁用。

### 验证（2026-12-18）
- `npx tsc -b` 0 错；`npx eslint src` 0 error / 80 warning；`npx vitest run` 21 文件 230 passed；`npx vite build` 通过。
- 无头 Edge：`shot-start.mjs` 启动屏 DOM 正常、`errors=0`、`screenshots/refactor-start.jpg`；`shot-hud.mjs` 进入月面 HUD 正常、`errors=0`、`screenshots/refactor-hud.jpg`，按钮尺寸调整后布局未破。

## 电影画面还原 · 阶段 5（部分）：运载车母版 + 极地极光降噪（2026-12-18）

- **运载车母版重做**（`src/three/TransportVehicle.tsx`）：由「货箱 + 驾驶舱 + 6 轮」方块升级为 UEG 重型运载车：4 轴 8 轮（轮胎/金属轮毂/橙色轮心 3 组 `InstancedMesh`，随行驶弧长滚动）、大梁/裙边/前后保险杠、货柜加强筋与尾门门闩、车顶行李架与设备箱、前倾挡风玻璃与侧窗、格栅/头灯/尾灯/红色航灯、双排气管、轮眉、侧置油罐；橙色工程警示条、车顶与设备箱残雪；静态件全部 `mergedBoxes` 按材质各合并为 1 个 mesh（dark/steel/warn/snow/glass/head/tail 共 7 个 + 轮组 3 个实例化 draw call）。
- **月面车队**（`src/three/LunaScene.tsx`）：在原有 2 辆半径 14 对向巡航基础上增加 2 辆半径 17、速度 0.13 的错相位车队，形成 4 车编队尺度锚点。
- **极地极光降噪**（`src/three/polar/polarKit.tsx`）：极光帘幕透明度 0.34±0.08 → 0.15±0.035、第二层 0.20±0.06 → 0.09±0.025，颜色由荧光绿 `#9dffdd` 改为冷青灰 `#8fb8c8`，主帘加 `#9fbfd0` 冷色压饱和；保留月亮/极光识别锚点但去掉荧光绿过曝。

### 验证（2026-12-18）
- `npx tsc -b` 0 错；`npx eslint src` 0 error / 80 warning；`npx vitest run` 21 文件 230 passed；`npx vite build` 通过。
- 无头 Edge：`shot-hud.mjs` 月面 HUD 正常、`errors=0`、`screenshots/refactor-hud.jpg`（新运载车在近景可见黑色车体 + 橙色警示条）；`shot-polar-check.mjs` 极地前哨正常、`errors=0`、`screenshots/refactor-polar.jpg`（极光明显收敛为暗冷青，月亮仍清晰）。

## 电影画面还原 · 阶段 1 续：地球轨道观感精修（2026-12-18）

- **万机喷流昼侧去白噪**（`src/three/earth/EnginePlumeField.tsx`）：昼面喷流亮度 `0.86 → 0.58`、白热核权重 `0.95 → 0.58` 且白度 `×0.34`、柱体加宽变柔（`w 0.034+0.07t → 0.042+0.115t`，淡出指数 1.35→1.15），夜侧略提亮到 1.18；解决白天地球喷流像「白色划痕」的问题，夜晚保留蓝白细芒。
- **远景发动机去掉「圆形图标」感**（`src/three/DistantModels.tsx`）：`DistantEngine` 地面辉光环 0.14–0.34 / opacity 0.55 → 极细环 0.2–0.25 / opacity 0.16；喷口基座缩小并压暗自发光（0.5→0.22）；光柱由粗白钉改为 0.016–0.055 细芯 + 0.055–0.13 柔晕，透明度 0.62/0.26；`DistantSteering` 环与切向喷流同步收细；`DistantElevator` 锚点环压到 0.35。
- **轨道环按需显示**（`src/three/EarthScene.tsx`）：`OrbitalRingDeco` 仅在玩家已建成 `earth_orbitalring`（达到总阶段）时渲染，未建时不再常显一圈「带 12 颗白方块」的科幻装饰环。

### 验证（2026-12-18）
- `npx tsc -b` 0 错；`npx eslint src` 0 error / 80 warning；`npx vitest run` 21 文件 230 passed；`npx vite build` 通过。
- 无头 Edge 1600×900（`.tmp/shot-film-earth.mjs`）：`settled pos=(0.00,9.60,34.00) fov=50.0`、`__plumeStats {count:12000,clusters:900}`、r3 `calls 492 / triangles 557476`、`errors=0`；`screenshots/film-earth-hud.jpg` 中轨道环消失、喷流昼侧变冷蓝柔和、远景发动机不再读成圆形图标。

## 电影画面还原 · 阶段 4（部分）：港区远景冰封城市地标群（2026-12-18）

- **地标剪影群**（`src/three/PortEnvironment.tsx` 新增 `FrozenCity`，组名 `port-frozen-city`，31 个 mesh，全 `raycast={() => null}` 不参与碰撞）：
  - 上海中心式扭转收分塔：18×8×15 阶梯基座 + 积雪檐 + 3 段错位扭转塔身（11→9→7）+ 塔冠 + 雪帽，总高约 84；
  - 东方明珠式双球塔：15×6 基座 + 下球 r7.2 + 立柱 + 上球 r4.8 + 太空舱 r2.3 + 天线，总高约 85；
  - 央视门楼式环塔：26×8 基座 + 两座 ±0.12 rad 倾斜塔腿（高 40）+ 顶部悬臂 + 雪帽；
  - 三座半埋倾斜残楼（不同高度 38/46/52、倾角 -0.34…0.26）+ 4 处冰原雪丘/冰封裙楼（压扁半椭球，亮冷灰 `#aebfcd` 雪材质）；
  - 全部布置在朝向冷橙晨光的地平线方位（a≈-2.34 rad，r 350–386），吃场景雾自然退成蓝灰剪影，与原有工业天际线/塔吊分层。
- 远景雪材质独立 `snowMat` 并随 FarSkyline 卸载 dispose。

### 验证（2026-12-18）
- `npx tsc -b` 0 错；`npx eslint src` 0 error / 80 warning；`npx vitest run` 21 文件 230 passed；`npx vite build` 通过。
- 无头 Edge 1280×720（`.tmp/shot-frozen-city.mjs`，`?view=port` + `__playerTeleport(-48,-50)` + `__playerSetView(0.77,-0.02)`）：`frozenCity=true / meshes=31 / errors=0`；截图 `screenshots/frozen-city-view.jpg` 可见远处高塔、双球塔、倾斜残楼与雪丘在浅色地平线前形成冰封城市剪影。

## 电影画面还原 · 阶段 7（部分）：可访问性语义回归测试 + E2E 浏览器统一（2026-12-18）

- **新增 SSR 语义测试** `src/ui/__tests__/a11y-semantics.test.tsx`（4 条，零新增依赖）：用 `react-dom/server` + 轻量 mock store 验证：
  - `HoloPanel` 具备 `data-testid="holo-panel"`、`role="dialog"`、`aria-modal`、`aria-labelledby` 与标题 id 关联、原生遮罩按钮 `aria-label="关闭轨道管理台"`，关闭态返回空串；
  - `PauseOverlay` 不再渲染 `role="button"`，背景继续按钮带 `aria-label="点击继续游戏"`，并保留 `pause-save / pause-settings / pause-back-title` 三个 e2e 契约；
  - `Button` 原语默认 `type="button"`，`sm/md/lg` 分别含 `h-8 / h-10 / h-12`。
- **Playwright 配置**：`playwright.config.ts` `channel: 'chrome' → 'msedge'`，与 AGENTS.md 要求的系统 Edge 无头验证链路统一，避免无 Chrome 机器上 e2e 直接失败。

### 验证（2026-12-18）
- `npx tsc -b` 0 错；`npx eslint src` 0 error / 80 warning；`npx vitest run` 22 文件 **234 passed**（新增 4 条）；`npx vite build` 通过。

## 电影画面还原 · 阶段 1 续 2：地球云层可读性（2026-12-18）

- `src/three/EarthScene.tsx`：低云层 `color #dbe9f8 → #f0f7ff`、`opacity 0.36 → 0.62`；高云卷云层 `color #e4eef9 → #f4f9ff`、`opacity 0.10 → 0.20`。解决 4K 冰冻地球云带几乎看不见的问题，昼侧可见北美/太平洋上空白云涡旋，且保留双云层视差与随地表停转的既有逻辑。
- 门禁：`tsc -b` 0 错、`eslint src` 0 error / 80 warning、`vitest run` 22 文件 234 passed、`vite build` 通过；无头 `shot-film-earth.mjs` `errors=0`、`calls 492 / triangles 557476`，截图 `screenshots/film-earth-hud.jpg`、`film-earth-day.jpg` 已更新（本次截图还随机遇到太阳风暴事件弹窗，不影响地球本体渲染）。

## 电影画面还原 · 阶段 5（部分 2）：空间站气闸蒸汽软粒子（2026-12-18）

- `src/three/stationInteriorAirlock.tsx` `SteamVent`：原 `PointsMaterial` 无贴图导致 60 个白色默认方形点精灵飘在到站厅里，像「纸片雨」；改为程序化 64×64 柔边径向渐变 `CanvasTexture`（`map` + 加色混合），粒径 `0.09 → 0.20`、颜色 `#d6ebfa`、透明度 0.17，组件卸载 dispose。门区蒸汽变成柔和半透明气团。
- 门禁：`tsc -b` 0 错、`eslint src` 0 error / 80 warning、`vitest run` 22 文件 234 passed、`vite build` 通过；无头 `shot-station.mjs` `errors=0`，截图 `screenshots/refactor-station.jpg` 已更新。

## 电影画面还原 · 阶段 5（部分 3）：月面车队路线修正 + 大气尘埃柔边粒子（2026-12-18）

- **运载车不再挡住出生点视野**（`src/three/LunaScene.tsx`、`src/three/TransportVehicle.tsx`）：4 辆车原沿半径 14/17 巡航，而玩家出生点在 `(4.5, 17.8)`（r≈18.4），外侧车队几乎贴着镜头掠过，第一人称画面下方出现巨大黑色车体+橙色警示块；改为半径 34 / 38、速度 0.10 / 0.085 的基地外环车队，并新增 `heightAt(x,z)` 贴地高度采样，随月面起伏贴地。
- **大气尘埃去方形化**（`src/three/AtmosphereMotes.tsx`）：月面 240 个与地球共用的 `PointsMaterial` 默认方形点精灵在远处读成「白色纸屑/方块雨」；新增 64×64 程序化径向柔边 `CanvasTexture` 作为 `map`，粒径 ×1.35、卸载 dispose，月面与地球低空尘埃改为柔和圆点。
- 门禁：`tsc -b` 0 错、`eslint src` 0 error / 80 warning、`vitest run` 22 文件 234 passed、`vite build` 通过；无头 `shot-hud.mjs` `errors=0`，`screenshots/refactor-hud.jpg` 中出生点前景已无遮挡、悬浮白色方块消失。

## 电影画面还原 · 阶段 5（部分 4）：极地吹雪与近地暴风雪软粒子（2026-12-18）

- `src/three/polar/polarStructures.tsx` `DriftingSnow`：900 粒吹雪原为默认方形点精灵；新增 64×64 径向柔边 `CanvasTexture`（`map`），粒径 `0.085 → 0.12`、透明度 0.44、卸载 dispose，吹雪变为柔边雪点。
- `src/three/WeatherFX.tsx`：地球近地暴风雪（900 粒）同步加柔边雪片贴图，粒径 `0.09 → 0.12`、透明度 `0.75 * blend` 逻辑不变，保留近景/宏观雾衰减。
- 门禁：`tsc -b` 0 错、`eslint src` 0 error / 80 warning、`vitest run` 22 文件 234 passed、`vite build` 通过；无头 `shot-polar-check.mjs` `errors=0`，`screenshots/refactor-polar.jpg` 已更新。

## 电影画面还原 · 阶段 1 续 3：修正地球夜半周期太阳方位（2026-12-18）

- **问题**：`earthSunDir(phase)` 夜半周期只把高度角压到 -30°，水平方位仍在正午同侧（z>0），默认轨道机位 (0, 9.6, 34) 在 `phase=0.78` 午夜仍看到被照亮的昼面，夜灯几乎不生效。
- **修正**（`src/three/earth/earthDayNight.ts`）：太阳方位改为连续绕行一周——白昼半周期从晨侧 `-1.4 rad` 扫到昏侧 `+0.8 rad`（正午 `-0.3 rad`，3/4 左上来光保留原正午观感），黑夜半周期继续绕过地球背面补完 `2π`（午夜落在 z<0 背侧、高度约 -30°）。`earthSunDir` 连续无跳变，`SHARED_SUN_DIR` 同步驱动主光、大气、夜灯掩码、城灯点阵与万机喷流着色器。
- **效果**（无头 `shot-film-earth.mjs`，`errors=0`）：`phase=0.78` 夜面首次呈现深蓝暗半球 + 暖色城市灯团 + 蓝白万机喷流 + 细亮大气边缘；`phase=0.25` 昼面保持 3/4 受光。
- 门禁：`tsc -b` 0 错、`eslint src` 0 error / 80 warning、`vitest run` 22 文件 234 passed、`vite build` 通过；`screenshots/film-earth-day.jpg`、`film-earth-night.jpg`、`film-earth-hud.jpg` 已更新。

## 电影画面还原 · 阶段 1 续 4：夜面「去图标化」（2026-12-18）

- **城市灯光细化**（`EnvironmentCityLights.tsx`）：每城灯点 ×2（约 1200 颗）、单点尺寸 0.92–1.52→0.55–0.93、最大像素 6→4.5、核心柔光 0.13→0.10，灯团从「橙色爆米花块」变为细碎暖色灯网。
- **行星发动机缩小**（`DistantModels.tsx`）：俯瞰专用 `DistantEngine` 基座半径 0.2/0.3→0.09/0.13、光柱长度 1.9→1.7 且外晕/亮芯半径各减半，夜面不再出现蓝色圆币 + 粗白钉。
- **转向发动机去「棒棒糖」**：`DistantSteering` 4 座赤道机基座 0.26/0.32→0.11/0.15、喷流长 1.1→0.62 且更细更短；此前夜面 4 个蓝色圆盘 + 白杆的图标观感消失。
- **玩家设施灯火收敛**（`FacilityLights.tsx`）：中心航灯 sprite padR×1.25→×0.55、不透明度 0.32→0.24，引擎光柱 4.2→3.0 且更细，顶端光斑 0.75→0.32。
- **效果**：`phase=0.78` 夜面呈现干净的电影式构图——深蓝暗半球、细粒城市灯网、蓝白万机喷流、几道极细切向短芒与细亮大气边缘；`errors=0`。
- 门禁：`tsc -b` 0 错、`eslint src` 0 error / 80 warning、`vitest run` 234 passed、`vite build` 通过；`screenshots/film-earth-night.jpg` 已更新。

## 电影画面还原 · 阶段 5 续：空间站站内微尘柔边（2026-12-18）

- `StationInteriorFX.tsx` 的 `station-dust-motes`（260 颗环廊/到站厅上空微尘）此前使用无贴图 `PointsMaterial`，在深色背景上渲染为白色小方块（`refactor-station.jpg` 残留方块点来源）。
- 新增 32×32 径向渐变 `makeMoteTexture()` 柔边圆点贴图（卸载 dispose），size 0.022→0.026、opacity 0.46→0.42、alphaTest 0.01；站内只剩柔边蒸汽团与光斑，无方块噪点。
- 无头 `shot-station.mjs`：`shot=ok`、`errors=0`；`screenshots/refactor-station.jpg` 更新。门禁：`tsc` 0 错、`eslint` 0 error、`vitest` 234 passed、`vite build` 通过。

## 电影画面还原 · 阶段 1 续 5：白昼正午光向改为更侧向的 3/4 光（2026-12-18）

- `earthDayNight.ts`：`DAY_PHI0` -1.4→-1.85 rad（`DAY_SWEEP` 保持 2.2），正午方位 -0.3→-0.75 rad，太阳从左侧更低角度斜扫地球，告别「正面平光蓝球」。
- 效果（`shot-film-earth.mjs`，`errors=0`）：`phase=0.25` 昼面左侧明亮受光、右侧形成清晰晨昏线与云层/地表阴影过渡，球体立体感明显增强；`phase=0.78` 夜面不受影响，右下大气辉光边缘更完整。
- 门禁：`tsc` 0 错、`eslint` 0 error / 80 warning、`vitest` 234 passed、`vite build` 通过；`screenshots/film-earth-day.jpg`、`film-earth-night.jpg` 更新。

## 电影画面还原 · 阶段 2：首座行星发动机点火 · 低机位仰拍电影镜头（2026-12-18）

- **3D 镜头接管**（`src/game/cinematics.ts`）：新增 `ignition` 演出脚本（7.6s，四幕：等离子注入 / 磁约束稳定 / 重聚变点火 / 全球直播接入）。机位由首座发动机球面点 `IGNITION_ENGINE_SPOT (lon=0.26π, lat=0.34)` 的当地法线 n / 东向 e / 北向 u 构造：贴地推近 → 抬头 → 光柱冲出画面上缘；机位高度 ≥0.78 保证站在地球外层大气壳（R≈8.56）之外，不在壳内被散射蓝雾糊满。
- **CinematicCamera**（`src/three/CinematicCamera.tsx`）：`ignition` 从轨道**硬切**到低机位（不再跨 28 单位慢飞 4 秒），近地表用径向 `normalize(camPos)` 作为「上」方向（世界 +Y 会让塔身/喷流横躺）；结束后仍按 0.85s 归位并归还控制权。
- **点火精模**（`EarthScene.IgnitionHeroEngine`）：仅在 `cinematic.kind==='ignition'` 时在 spots[0] 挂载完工态 `EngineArk`（7.6 高塔 + 等离子射流，×0.11 ≈ 2.5 单位巨构）；`EngineArk` 新增 `cinematic` 开关、`PlasmaJet` 新增 `calm` 克制态（四层等离子/神迹片/点光源 ×0.32、射流半径 0.52→0.22、高度 15→14），避免近景 Bloom 把整屏洗白。
- **演出覆盖层**（`CinematicOverlay.tsx`）：地球轨道视图下 `ignition` 改为沉浸式——去掉 86% 暗底与白闪遮罩，点火序列日志面板收到左上角，把画面留给巨塔与光柱（月球/港区等其他视图仍走原暗底 UI）。
- **无头验收**（`shot-ignition.mjs`，`errors=0`）：`__cine.kind=ignition`、`taken=true`、`cam=[4.78,2.73,6.97] fov=48.3`；`screenshots/ignition-closeup-a.jpg` 为塔基剪影 + 蓝白等离子光柱贯穿画面上缘，左上为点火序列面板；`ignition-closeup-b.jpg` 为抬头幕。
- 门禁：`tsc -b` 0 错、`eslint src` 0 error / 80 warning、`vitest run` 22 文件 234 passed、`vite build` 通过。

## 电影画面还原 · 阶段 2 续：点火近景「巨塔可读」精修（2026-12-18）

- **火星去方块**（`greebleEnergy.tsx`）：`RisingSparks` 与 `CityLights` 的 `PointsMaterial` 此前无贴图，近景下渲染为白色方块（点火光柱两侧的「马赛克块」）；改用 `getSoftCircleTex()` 径向柔边贴图 + `alphaTest=0.01`，变为柔边光点散景（全局所有发动机火星受益）。
- **机位后撤、塔基入画**（`cinematics.ts`）：`ignition` 机位由 ~1.55 退到 ~1.9，注视点从塔身中部压回塔基上方 0.7（fov 44→50），画面下 1/3 完整收进七腿收腰塔体与红色/橙色航灯，上 2/3 是冲出画框的蓝白等离子光柱。
- **塔身泛光**（`EarthScene.IgnitionHeroEngine`）：新增 3 盏仅点火期间存在的点光源——暖橙检修泛光 ×2（intensity 8 / 6）+ 冷蓝等离子反光（5），塔体结构、肋条与底座层次从纯剪影中显出（首版 22/16/14 过曝成白柱，回调至 8/6/5）。
- **无头验收**（`shot-ignition.mjs`，`errors=0`）：`screenshots/ignition-closeup-a.jpg` 显示米白重工业巨塔 + 蓝白通天光柱 + 柔边火星；`ignition-closeup-b.jpg` 为抬头幕；镜头结束后 `restoring` 归位正常。
- 门禁：`tsc -b` 0 错、`eslint src` 0 error / 80 warning、`vitest` 234 passed、`vite build` 通过。

## 电影画面还原 · 阶段 5 续 + 阶段 2 续：极地极光降调 + 沉浸式过场 2.35:1 遮幅（2026-12-18）

- **极地极光降亮降饱和**（`src/three/polar/polarKit.tsx`）：`PolarCelestial` 两层极光不透明度 `0.15±0.035 / 0.09±0.025` → `0.10±0.022 / 0.06±0.016`，色 `#9fbfd0 / #8fb8c8` → `#7fa4b4 / #7898a8`（JSX 初始值与 `useFrame` 同步），极光退为冷灰青光幕，不再抢月面/雪原主体；`shot-polar-check.mjs` `errors=0`，`screenshots/refactor-polar.jpg` 更新（顶部两条青色竖光带为等离子塔光柱，非极光）。
- **过场电影遮幅**（`src/ui/CinematicOverlay.tsx`）：所有沉浸式过场（停止/全球/启航/heroEarth/地球点火）新增 2.35:1 上下黑边——两枚 `motion.div` 从 `height 0` 展开到 `5.5vh`（0.45s easeOut，`z-10 pointer-events-none`），标题/日志/台词/跳过提示在 `z-20` 保持可读；非沉浸式与终局/结束画面不遮幅。
- **无头验收**（`shot-ignition.mjs`，`errors=0`）：`screenshots/ignition-closeup-a.jpg` 上下黑边成框、左上点火面板与左下台词清晰，`ignition-closeup-b.jpg` 结束归位后恢复常规 HUD 无黑边。
- 门禁：`tsc -b` 0 错、`eslint src` 0 error / 80 warning、`vitest run` 22 文件 234 passed、`vite build` 通过。

## 电影画面还原 · 阶段 3 续：港区雪丘圆滑化 + 霜草去“蓝刺”（2026-12-18）

- `PortVegetation.tsx`：雪丘半球网格 12×8 / 10×6 → 20×12 / 18×10，雪包高度 0.24–0.48 → 0.20–0.40，轮廓由多边形扁盘变圆润；雪床霜草密度减半（170/130→84/64，外缘 90→34），叶片加宽（基 0.045→0.085、尖 0.009→0.02）并由深蓝尖刺改为带微弱自发光（`#a9c2d6` × 0.22）的霜白冰茎，颜色提亮。
- 无头验收 `shot-port-check.mjs`：`errors=0`、`screenshots/refactor-port.jpg` 更新——前景雪包边缘顺滑，霜草由蓝刺变霜白短茎。
- 门禁：`tsc -b` 0 错、`eslint src` 0 error / 80 warning、`vitest` 234 passed、`vite build` 通过。

## 电影画面还原 · 阶段 7 收口：清理过期 E2E 用例 + 新增可运行冒烟用例（2026-12-18）

- 删除 5 条已过期 E2E（`debug-darkness` / `debug-grid` / `debug-probes` / `station-interior` / `elevator-earth-station`：依赖已下线的地球地表 FPS、旧气闸坐标 x≈-9.3 与旧 `__elevatorDoorPos` 钩子）及运行残留 `e2e/screenshots/`。
- 新增 `e2e/smoke.spec.ts`：无头 Edge（SwiftShader）打开启动页 → `start-panel` 可见 → 点击「开始远征」→ `started=true` → `canvas` 可见 → 控制台 0 error；`npx playwright test` 1 passed（43.2s）。
- 门禁：`tsc -b` 0 错、`vitest` 234 passed、`vite build` 通过。

## 电影画面还原 · 阶段 6：UEG HUD 工业终端化（2026-12-18）

- `src/index.css`：`.holo-panel` 由「蓝色玻璃圆角卡片」改为煤钢底工业仪表——面板底色 `rgba(12,34,52,.72)→(5,11,22,.78)` 加深为 `rgba(17,28,38,.82)→(6,10,16,.88)`，叠加 3px 细水平扫描纹 + 顶部冷光棱线（`inset 0 1px 0 rgba(190,230,255,.09)`），边框收硬 `border-radius 8px→2px`、blur 10→8；hover 改为细边提亮 + 14px 克制泛光（去掉原来的 22px 厚内发光）；`.holo-corner` 角标 10px→12px、opacity .7→.85。
- `PolarOutpostUI.tsx`：右上「返回标题」按钮补 `whitespace-nowrap`，修复新窄面板下折成两行。
- 无头验收：`shot-film-earth.mjs`（`errors=0`，`film-earth-hud.jpg` / `film-earth-day.jpg` / `film-earth-night.jpg` 更新）、`shot-polar-check.mjs`（`errors=0`，`refactor-polar.jpg` 更新）——HUD 面板变硬朗切角军用终端，文字对比度与可读性保持。
- 门禁：`tsc -b` 0 错、`eslint src` 0 error / 80 warning、`vitest` 234 passed、`vite build` 通过。

## 电影画面还原 · 阶段 4：太空电梯乘梯镜头接入 + 视觉重构（2026-12-18）

- **修复乘梯链路断线**（`EarthScene.tsx`）：`ElevatorRide` / `ElevatorRideWorld` / `ElevatorRideCabin` 此前在源码中存在但未挂载——地球轨道点「乘坐太空电梯」只会置 `elevatorRide=true`，相机不动、HUD 消失并卡住。现将 `ElevatorRide` 逻辑常驻地球场景，乘梯期间在自转根组下条件挂载缆绳世界（`ElevatorRideWorld`）、场景根层挂载舱内舷窗框（`ElevatorRideCabin`）；到站/跳过统一走 `finishOnce` 归位相机并切空间站。无头脚本直接调用 `startElevatorRide()` 验收：`cam` 沿锚点径向从地表逐帧上升，结束后 `ride=false, view=station, playerMode=true`，`errors=0`。
- **机位退出缆索内部**（`ElevatorRide.tsx`）：侧向偏移 `0.18 + sin·0.08` → `1.75 + sin·0.22`，舱内移动 x 限位 ±0.55→±0.28、z ±0.7→±0.45；旧机位贴在半径 0.125 能量鞘和 1.36 门架环内部，近景能量鞘被切成半屏青色三角、辐条成黑色尖刺，现在门架环从左侧掠过、地球弧面与天枢环构图完整。
- **缆索与粒子降噪**（`ElevatorRideVisuals.tsx`）：能量鞘半径 0.125→0.09、颜色 `#45e6ff`→`#8fe2f5`、脉冲 opacity `0.28±0.1`→`0.11±0.04`（消除实心青色塑料管）；主缆 0.075/0.105→0.06/0.085，高度箍环半径 0.52→0.46 / opacity 0.62→0.45；`RisingParticles` 增加 32×32 径向柔边贴图（去白色方块）并调 size 0.06→0.085 / opacity 0.85→0.62；舱框梁宽 0.115→0.072、竖梃 0.036→0.022、内缘灯带 0.022→0.014/0.015，远景不再被窗框切碎。
- **乘梯 HUD 去开发痕**（`ElevatorRideHUD.tsx` / `App.tsx`）：右侧「VISUAL ASSETS」资产清单改为动态 `SYSTEM STATUS`（磁悬浮夹持 LOCKED / 缆索张力 98.4% / 舱压 101.3 kPa / 距天枢站实时 km / 阶段提示）；七幕字幕去掉与显示高度矛盾的公里区间（对流层/平流层改为 穿越云层/苍穹之上/近地轨道/轨道抬升/同步轨道接近）；乘梯期间隐藏 `RadioPanel` 字幕条，避免与左下遥测重叠。
- 无头验收：`.tmp/shot-elevator.mjs` `errors=0`，`screenshots/elevator-ride-a.jpg`（ ascent 中段：地球弧面+上升流光+右侧缆索门架）、`elevator-ride-b.jpg`（同步轨道接近：天枢环+地球夜面城灯）；`elevator-ride-c` 确认到站切空间站。
- 门禁：`tsc -b` 0 错、`eslint src` 0 error / 80 warning、`vitest` 234 passed、`vite build` 通过。

## 电影画面还原 · 阶段 5 续：空间站蒸汽/微尘收小 + 港区桥架让位雪包（2026-12-18）

- **空间站气闸蒸汽**（`stationInteriorAirlock.tsx` `SteamVent`）：60 颗 × size 0.2 在 2m 近距下每颗约 100px，叠加成一片“镜头水渍”；改为 38 颗 × size 0.075、opacity 0.12、贴图中心 alpha 0.9→0.55/0.38→0.22。
- **环廊微尘**（`StationInteriorFX.tsx` `StationDustMotes`）：size 0.026→0.02、opacity 0.42→0.3，近景柔斑不再抢气闸门主体。`shot-station.mjs` `errors=0`，`screenshots/refactor-station.jpg` 更新——门区干净通透，柔边白团消失。
- **港区电缆桥架让位雪包**（`portIslandGround.tsx`）：东侧 `CableTrayRun` x=6.8→5.55→4.3（主路肩）。雪包中心在 x≈7.6 且半径可达 1.7m（左缘到 ≈4.85），旧桥架压块（0.9×0.36×0.7 深色钢块）从雪面钻出成一排“黑色方条”；移后画面雪面前景干净。`shot-port-check.mjs` `errors=0`，`screenshots/refactor-port.jpg` 更新。
- 门禁：`tsc -b` 0 错、`eslint src` 0 error / 80 warning、`vitest` 234 passed、`vite build` 通过。

## 电影画面还原 · 阶段 5 续：月面太阳风暴天幕改「赤红地平线渐层」（2026-12-18）

- 问题：`EventFX.tsx` `SolarStormFX` 用一层不透明度 0.14 的 `#ff3a10` 均匀红色球壳罩住整个天空，太阳风暴预警期（开局 FPS 即预警）月面整片天空成暗红色，读感像火星而不是月球；违背电影里黑星空 + 低空赤红辉光的口径。
- 改法：天幕 `MeshBasicMaterial` → 自定义 `ShaderMaterial`，按 `normalize(position).y` 从地平线（暖红 `vec3(1.0,0.34,0.14)`）向天顶（smoothstep -0.02..0.52 衰减到 0）渐隐，`uOpacity = 0.28*k`；地平线热霾 opacity 0.2→0.16、风暴方向光 1.5→1.1；高能粒子流（260 条线状流光）不变。
- 无头验收：`shot-hud.mjs` `errors=0`，`screenshots/refactor-hud.jpg` 更新——月面天顶恢复漆黑星空，只在地平线右缘保留一窄条赤红风暴辉光，HUD 预警事件条仍清晰可读。
- 门禁：`tsc -b` 0 错、`eslint src` 0 error / 80 warning、`vitest` 234 passed、`vite build` 通过。

## 电影画面还原 · 阶段 5 续：极地未并网等离子塔熄束（2026-12-18）

- 问题：`polarStructures.tsx` `EnergyPylon` 未激活（0/4 beam、T1–T4 OFF）时仍把 80m 高光柱 / 78m 外锥维持在 opacity 0.075/0.18，近景下像两根从塔顶垂下的青色宽板；未亮塔与已亮塔读不出区别。
- 改法：未激活时光柱 0.075→0.015、外锥 0.18→0.025、电弧 0.03→0.012、塔顶灯 intensity 3→0.8、顶端球 `#557586`→`#2f4250`，JSX 初始 opacity 同步 0.04→0.012 / 0.1→0.02；激活态数值（beam 0.2+0.18·pulse / halo 0.7+0.22·pulse / lamp 28+16·pulse）不变。现在熄塔是沉默的深色塔身，并网重启后才点燃冲天蓝束。
- 无头验收：`shot-polar-check.mjs` `errors=0`，`screenshots/refactor-polar.jpg` 更新——前中景两座停用塔不再拖出宽青带，月面/雪原/基地模型成为主体。
- 门禁：`tsc -b` 0 错、`eslint src` 0 error / 80 warning、`vitest` 234 passed、`vite build` 通过。

## 电影画面还原 · 阶段 1 续：陆地万机喷流场收细（2026-12-18）

- 问题：`EnginePlumeField.tsx` 每个喷口 quad 直径 1.15 世界单位（≈地球直径 14%），12000 个 quad 叠加后大陆上糊成大片白蓝「刷痕」，把海洋与大陆轮廓盖住；昼面尤其严重。
- 改法：`PLUME_LEN 0.5→0.34`、`BASE_EXTENT 0.34→0.22`（`QUAD_EXTENT 1.15→0.77`，面积约降 55%）；片元 `nightBoost mix(1.18,0.58,vDay) → mix(1.0,0.42,vDay)`、alpha 系数 `0.78→0.72`。陆地掩码采样 / 12000 点 / 900 簇 / 点火进度逻辑不变。
- 无头验收：`shot-film-earth.mjs` `errors=0`，`film-earth-day.jpg` / `film-earth-night.jpg` / `film-earth-hud.jpg` 更新——昼面北美/南美轮廓与云层清晰，蓝白喷流退成贴着大陆的细绒；夜面城灯与喷流层次分明。
- 门禁：`tsc -b` 0 错、`eslint src` 0 error / 80 warning、`vitest` 234 passed、`vite build` 通过。

## 电影画面还原 · 阶段 3 续：港区低空云层改水平层状采样（2026-12-18）

- `PortEnvironment.tsx` `SKY_FRAG`：薄云从透视投影采样 `dir.xz/(h+0.22)` 改为「方位角 × 仰角」`vec2(az*1.35, h*8.5)` 的 fbm 层状卷云（band 0.012–0.44，opacity 0.72→0.78）；旧采样在地平线附近被强透视拉伸成斜向浅色长条，容易被误读为镜头反光。天空底色、日晕、星点与海面反射共用函数未动。
- 无头验收：`shot-port-check.mjs` `errors=0`，`screenshots/refactor-port.jpg` 更新——天空过渡更平顺，云层退为低空柔和层云，建筑/火箭/落位坪主体不变。
- 门禁：`tsc -b` 0 错、`eslint src` 0 error / 80 warning、`vitest` 234 passed、`vite build` 通过。

## 电影画面还原 · 阶段 1 续：地球轨道 Hero 取景推近（2026-12-18）

- `App.tsx` 地球 `cameraPosition [0,9.6,34]` → `[0,8.8,30.5]`（target 保持 `[0,1.25,0]`、fov 50、minDistance 18），`SceneCanvas.tsx` `EARTH_ARRIVE_TO` 同步改为 `(0,8.8,30.5)` 并更新注释；保持约 0.25 俯角比例不变，相机到目标距离 35.0→31.5。
- 无头验收：`shot-film-earth.mjs` `errors=0`，`film-earth-day.jpg` / `film-earth-night.jpg` / `film-earth-hud.jpg` 更新——地球屏幕直径从约 51% 视口高提到约 58%，符合规划「≥55% 视口高」；HUD 仍可读，中央事件弹窗为首次教学提示。
- 门禁：`tsc -b` 0 错、`eslint src` 0 error / 80 warning、`vitest` 234 passed、`vite build` 通过。

## 电影画面还原 · 阶段 0：统一视觉截图管线 `scripts/visual/capture.mjs`（2026-12-18）

- 问题：验收脚本散落在 `.tmp/shot-*.mjs`（未入库、各写各的视口/等待/截图路径/错误统计），换机器或清理 `.tmp` 后无法复现截图基线。
- 新增 `scripts/visual/capture.mjs`：Playwright 无头系统 Edge + SwiftShader，9 个预设 `title / luna / earth / ignition / elevator / port / frozen-city / station / polar`，每个预设独立 page 隔离状态；5190 未启动时自动拉起 `npm run dev -- --host 127.0.0.1 --port 5190 --strictPort` 并在结束时关闭；支持 `--out=`、`--base=`、`--quality=` 与按名挑预设；输出 `screenshots/visual/<name>.jpg` 与 `summary.json`；把无头 Pointer Lock 不可用归为 warning，其余 console/pageerror 计入 `errors`，任一 error 退出码 1。
- `package.json` 新增 `"capture": "node scripts/visual/capture.mjs"`。
- 无头验收：实跑 `title port polar`、`earth ignition` 两批共 8 张图 `errors=0 warnings=0`；`title.jpg`（1600×900 标题/存档/加载条完整）、`earth-day/night.jpg`（地球直径约 58% 视口高，昼面大陆云层清晰、夜面城灯与喷流分层）、`ignition-a.jpg`（2.35:1 遮幅 + 左上点火序列面板 + 引擎塔近景）均人工 Read 复核。
- 门禁：`tsc -b` 0 错、`eslint src` 0 error / 80 warning、`vitest` 234 passed、`vite build` 通过。

## 电影画面还原 · 阶段 5 续：港区建筑雪檐 / 冰挂 / 穹顶积雪（2026-12-18）

- 问题：`?view=port` 出生点正对太空电梯气闸楼（`port-ark-airlock`）与储罩穹顶（`port-ark-dome-b`），GLB 白墙与灰穹顶在冰原上完全无雪、无冰凌，像新建样板房；与《流浪地球》−54℃ 冰封港区质感脱节。
- 新增 `src/three/portUegSnow.tsx`：共享雪材质（`#f2f8fc`、emissive `#a8c8dc` 0.2）与冰挂材质（半透明 `#cfe8f5`），提供 `SnowEave`（四边雪檐 + 正面雪堆球 Instances + 檐口锥形冰挂 Instances，`side` 支持 GLB 前脸朝向 ±Z）与 `SnowDome`（贴合穹壳的白色雪帽球冠 + 12 个檐边雪堆 Instances）；全部 `raycast={() => null}` 不带碰撞。
- 接入点：`PortArk.tsx` 按 GLB 建筑类型挂接——`airlock`（w12.8 d10.2 y9.3，26 根冰挂）、`hangar`（y9.62，`side=-1`，实测檐口 z=-10m）、`shed`（y7.35）、`dome-a/b`（雪帽 cap 0.24/0.26，球心 y4.05，按 footprint 半径）；`portUegBuildings.tsx` 的 CommandCenter / Barracks / FieldHospital / OperationsAnnex / Armory 与 `portUegLogistics.tsx` 的 Warehouse 同步加雪檐，覆盖 UEG 基地核心区箱体建筑。
- 无头验收：`node scripts/visual/capture.mjs port` `errors=0 warnings=0`；`screenshots/visual/port.jpg` 中气闸楼顶出现连续积雪层与下垂冰挂，右侧穹顶顶部出现雪帽与檐边雪堆，地面雪包—建筑屋顶—远景冰原形成连续冬季层次；冰挂不遮挡门洞与交互路径（仅 y>9m 檐口装饰）。
- 门禁：`tsc -b` 0 错、`eslint src` 0 error / 80 warning、`vitest` 234 passed、`vite build` 通过。

## 电影画面还原 · 阶段 5 续：极地雪原冷雾（2026-12-18）

- 问题：`?view=polar` 开局正对轨道与原型阵列，前景大面积平雪原只有均匀纹理，缺少 −54℃ 冰原的大气层次与纵深。
- 改法：`polarStructures.tsx` 新增 `GroundMist`——5 张 `getMistTexture()` 柔边 sprite（`#b9d9ec`、opacity 0.06–0.085、scale 30–58×5–8），贴近地面（y1.3–2.0）铺在轨道两侧与阵列前方（z −14…−58）；整组按 `sin(t*0.055)*2.4` 缓慢横移；`raycast={() => null}` 不挡塔基点击。挂载到 `PolarOutpost` `<DriftingSnow />` 之后并统一再导出。
- 无头验收：`node scripts/visual/capture.mjs polar` `errors=0 warnings=0`；`screenshots/visual/polar.jpg` 中雪原近景/中景出现低对比冷雾带，塔架与阵列轮廓仍清晰，UI 可读性未受影响。
- 门禁：`tsc -b` 0 错、`eslint src` 0 error / 80 warning、`vitest` 234 passed、`vite build` 通过。

## 电影画面还原 · 阶段 7：视觉还原基线与无头 `?nolock` 加固（2026-12-18）

- 新增 `docs/视觉还原基线.md`：登记 9 个预设的入口/产物/必看要点、当前快照判读、已知差距与维护约定（含阶段 4 外部仰拍、阶段 6 统一调色/冷凝霜边等待办）。
- `scripts/visual/capture.mjs`：`openPage` 统一给 URL 追加 `?nolock=1`（复用 `src/lib/pointerLockNoLock.ts` 内存态 Pointer Lock），避免无头窗口锁宿主机光标及 Pointer Lock 被拒触发「模拟已暂停」遮罩；重跑 `luna` 预设 `errors=0 warnings=0`，`luna.jpg` 不再被暂停层遮挡。
- 全量预设验证：`title / port / polar / earth / ignition / luna / frozen-city / station / elevator` 共 9 个预设全部跑通、`errors=0`（`station` 116.5s，`elevator` 84.1s 并成功到站切空间站），`screenshots/visual/` 产出 12 张基线图 + `summary.json`。
- 门禁：`tsc -b` 0 错、`eslint src` 0 error / 80 warning、`vitest` 234 passed、`vite build` 通过。

## 电影画面还原 · 阶段 4 续：港区太空电梯天梯缆索（2026-12-18）

- 问题：港区冰封海岸已有气闸楼（`port-ark-airlock`）、雪檐和冰原，但气闸楼顶空无一物——电影里「一根天梯直插天空」的太空电梯母题在地面场景缺席，港区看起来只像普通机场。
- 新增 `src/three/port/ElevatorTether.tsx`：从气闸楼顶梁中央 `(0, 9.35, -11.5)` 升起 380m 细亮缆索（半径 0.022→0.055，屏幕约 1–3px），外套低透明度加法能量鞘（0.09→0.2，opacity 0.10）、锚具箍 + 发光环，以及一颗沿缆索缓慢攀升的柔边轿厢光点（`useFrame` 单程约 26s，正弦渐隐、`glowTex` 卸载释放）；全部 `raycast={() => null}`，不带碰撞、不影响乘梯/交互探针。
- 挂载：`PortScene.tsx` 在 `<EarthPortIsland full />` 之后条件常驻 `<ElevatorTether />`；仅港区独立视图生效，地球宏观/空间站零开销。
- 无头验收：`node scripts/visual/capture.mjs port` `errors=0 warnings=0`；`screenshots/visual/port.jpg` 中气闸楼顶雪檐上方出现一根冷白细缆直穿夜空至画面上缘，带淡青能量晕，与左侧点火塔/雪地形成电影《流浪地球》式「地面基站 + 天梯」轮廓。
- 门禁：`tsc -b` 0 错、`eslint src` 0 error / 80 warning、`vitest` 234 passed、`vite build` 通过。

## 电影画面还原 · 阶段 1/3 收口：地球远景去黑斑与冰封城市取景（2026-12-18）

- 问题（截图判读）：`earth-day.jpg` 里 12 座远景发动机 + 4 座转向发动机是深色金属小圆柱，正射白昼地球上读成一串「黑色圆斑」，切向喷流则像几根白色斜杠；`frozen-city.jpg` 取景点 `(-48,-50)` 落在 UEG 指挥中心/机库夹缝里，右半屏被黑色巨墙挡住、前景是单调棕灰地坪，天际线被压成一条窄带。
- 地球远景 `src/three/DistantModels.tsx`：`DistantEngine` 基座缩到半径 0.055/0.085 并改冷白自发光钢（`#c9e2f0` + emissive `#8fd0f0` 0.85），叠冰蓝径向 Sprite 待命辉光（opacity 0.24 起、随点火增益升到 0.5）与细光圈；`DistantElevator` 新增 `useFrame` 朝向淡出（按 `|viewDir·radial|` 平滑压掉正对视角下的 5.5 长缆索，边缘保留完整径向细线），锚点改亮色自发光钢；`DistantSteering` 新增 `active` 属性与待命灯芯，切向喷流在未点亮时 opacity=0，由 `SteeringChain` 读取 `stoppedRotation / globalIgnition / departed` 驱动。
- 冰封城市 `src/three/PortEnvironment.tsx`：海堤顶加压雪环（torus 半径 88、y1.45、`#dbe8f2`），东方明珠上下球各加雪帽；新增 `PortFrostPatches`（`InstancedMesh` + 程序化径向灰度 `alphaMap`，6 片 8–11m 软边霜斑，opacity 0.30，y=0.152 避开 UEG 地坪 y≈0.14 的遮挡）；`capture.mjs` 的 `frozen-city` 改传送 `(-60,-56)`、`yaw=0.75`，正面越过压雪海堤看完整天际线。
- 无头验收：`node scripts/visual/capture.mjs earth frozen-city port` 全部 `errors=0 warnings=0`；`earth-day.jpg` 黑斑变为细小冰蓝灯芯、白斜杠消失，`earth-night.jpg` 灯点与喷流层次保持；`frozen-city.jpg` 上海中心/东方明珠（雪帽）/央视大楼/残楼完整入画、前景为软边薄霜；`port.jpg` 无回退。
- 门禁：`tsc -b` 0 错、`eslint src` 0 error / 80 warning、`vitest` 22 文件 234 passed、`vite build` 通过。

## 电影画面还原 · 阶段 4/5/6 续：幕墙贴图、基站逆光参考机位、舷窗霜边（2026-12-18）

- 冰封城市立面 `src/three/PortEnvironment.tsx`：新增 `FacadeKind`（`glass/steel/pearl/block`）、`FACADE_PRESETS` 与 `facadeRnd(seed)`，`makeFacadeMaterial(kind, seed)` 用 128×256 Canvas 生成暗蓝窗格、层间梁横带、竖窗框、随机应急冷光/暖光窗、9 条斜向冰霜流痕与底部结霜渐变，返回 sRGB `MeshBasicMaterial`（anisotropy 4、ClampToEdge）；`FrozenCity` 改为接收 `snowMat`，内部 `useMemo` 创建四套材质并在卸载时 dispose，按建筑分配（上海中心 5 段=glass；东方明珠基座/立柱/天线=steel、三球=pearl；央视基座/悬臂=block、两腿=steel；三座残楼=block），雪帽仍用 `snowMat`。`frozen-city.jpg` 复核：摩天楼出现窗格/层间梁/少量亮窗/霜痕，不再像纯色积木。
- 基站逆光参考机位 `scripts/visual/capture.mjs`：新增第 10 个预设 `elevator-base`（`/?view=port` + 传送 `(14,10)` + `yaw=0.9, pitch=0.26`），在气闸楼东南以玩家视角仰拍；`elevator-base.jpg` 复核：气闸楼雪檐/冰挂、白墙暖面、太阳光晕居中、天梯缆索从屋顶直插画面顶端，对应电影「基站+朝阳+天梯」同构图（非独立过场运镜）。
- 泊位舱舷窗 `src/three/station/StationCabins.tsx`：`makeBerthWindowTexture` 在轨道景上叠加四角/上下缘冷凝霜渐变、150 颗边缘霜晶、8 条自上缘垂落的细水痕与 4 处低对比油膜晕/5 段擦痕弧线；中心与标签区保持通透。
- 无头验收：`node scripts/visual/capture.mjs elevator-base` 与 `station` 均 `errors=0 warnings=0`（19.4s / 111.2s）；`frozen-city`（上轮已跑）`errors=0`。
- 门禁：`tsc -b` 0 错、`eslint src` 0 error / 80 warning、`vitest` 22 文件 234 passed、`vite build` 通过。

## 电影画面还原 · 阶段 7 续：dHash64 视觉回归脚本（2026-12-18）

- 问题：视觉验收只靠人工 Read 截图，改动后结构/构图跑偏无法自动报警，属于阶段 7 已知差距。
- 新增 `scripts/visual/diff.mjs`：无头系统 Edge（`--disable-gpu`）内用 2D canvas 把 `screenshots/visual/*.jpg` 缩成 9×8 灰度并生成 64-bit dHash（9×8 相邻差分，16 位十六进制），与入库 `scripts/visual/baseline-hashes.json` 比对汉明距离；默认阈值 8/64，超阈值、基线图片缺失或退出码非 0；`--update` 重写基线，`--threshold=` 可临时放宽，`--dir=`/`--manifest=` 可换路径；不产截图、不弹窗、不占屏。
- `package.json` 新增 `"visual:diff": "node scripts/visual/diff.mjs"`、`"visual:baseline": "node scripts/visual/diff.mjs --update"`。
- 基线：`scripts/visual/baseline-hashes.json` 收录 14 张当前验收截图（title / luna / earth-day·hud·night / ignition-a·b / elevator-a·b·base / port / frozen-city / station / polar）；重拍 `port` 后复跑 `npm run visual:diff` 全部 `OK`、距离 0，14/14 通过。
- 文档：`docs/视觉还原基线.md` 新增「感知哈希回归」章节，更新已知差距 4 与提交前流程（截图验收后需 `npm run visual:baseline` + `npm run visual:diff`）。
- 门禁：`tsc -b` 0 错、`eslint src` 0 error / 80 warning、`vitest` 22 文件 234 passed、`vite build` 通过。

## 电影画面还原 · 阶段 6 续：统一电影调色 FilmGradeEffect（2026-12-18）

- 问题：月面 / 港区 / 空间站 / 极地 / 地球轨道各自用零散的 `HueSaturation` + `BrightnessContrast` 数值，没有统一的色彩口径（阶段 6 已知差距）。
- 新增 `src/three/effects/FilmGradeEffect.ts`：`postprocessing` 自定义 `Effect`，片元着色器 `mainImage` 在线性 HDR 缓冲上按 `luma/(1+luma)` 分区乘色——暗部向 `(0.93, 0.995, 1.045)` 冷青偏移，高光向 `(1.045, 1.0, 0.94)` 暖白偏移，强度 `intensity=0.55`；不夹取高光，不压 Bloom/等离子/太阳亮度；`FILM_GRADE` 常量作为全片共享调色口径。
- `src/three/PostFX.tsx`：`useMemo` 创建单一 `FilmGradeEffect` 实例并在卸载时 dispose，以 `<primitive object={filmGrade} />` 挂进 station / polar / 月面 / 地球港区四条 `EffectComposer`（位于 `ToneMapping` 之前）；展示间与 NASA 视图不改。
- 无头验收：`node scripts/visual/capture.mjs port` 与 `polar` 均 `errors=0 warnings=0`（16.1s / 18.9s），人工 Read 复核画面无过曝/偏色，`port.jpg` / `frozen-city.jpg` dHash 距离 0。
- 门禁：`tsc -b` 0 错、`eslint src` 0 error / 80 warning、`vitest` 22 文件 234 passed、`vite build` 通过。

## 电影画面还原 · 阶段 5 续：UEG 基地墙面风化乘色贴图（2026-12-18）

- 问题：UEG 基地箱体建筑（指挥楼/营房/医疗站/后勤/军械库等）全是纯色 `MeshStandardMaterial`，白墙与灰墙没有雨雪流痕、锈斑和近地结霜，在 −54℃ 冰原上像干净样板房。
- 改法：`src/three/portUegKit.tsx` 新增 `makeWallWeatherTexture()`（256×256 Canvas：白底、檐口 34px 压暗渐变、34 条随机长度/粗细灰褐雨雪流痕、20 处径向锈斑/掉漆团、底部 90px 冷白结霜渐变 + 120 颗霜晶，sRGB、ClampToEdge、anisotropy 4），模块加载时懒创建一次并作为 `map` 乘色挂到 `MAT.concreteLight / white / red / steel / olive`。
- 无头验收：`node scripts/visual/capture.mjs port frozen-city` 均 `errors=0 warnings=0`（16.0s / 18.6s）；`port.jpg` 无回退；`frozen-city.jpg` dHash 距离 1/64；另用 `.tmp/ueg-shot.mjs` 近景探针（UEG 指挥楼东墙）`errors=0`，可见檐口压暗与细流痕、底部结霜。
- 基线：重跑 `npm run visual:baseline` 同步 14 张当前截图哈希，`npm run visual:diff` 14/14 通过。
- 门禁：`tsc -b` 0 错、`eslint src` 0 error / 80 warning、`vitest` 22 文件 234 passed、`vite build` 通过。

## 电影画面还原 · 阶段 5 续：GLB 港区建筑墙面风化（气闸楼/机库/棚屋/穹顶）（2026-12-18）

- 问题：气闸楼、机库、棚屋、穹顶等 1:1 GLB 建筑用纯色 PRT 材质（`PRT_WhiteArmor / PRT_ConcreteArmor / PRT_DarkMetal / PRT_WarningHazard`，无贴图），与已风化的 UEG 箱体建筑并排时仍像新刷的白模；`port` / `elevator-base` 前景白墙完全干净。
- 改法：`src/three/portUegKit.tsx` 新增 `getGlbWeatherTexture()`（256² 可平铺 Canvas 乘色图：18 处灰褐水渍云斑、46 条上下渐隐纵向雨痕、90 颗锈点/冷白冰盐粒、16 条细擦痕，左右环绕消除接缝，`RepeatWrapping`、`repeat 0.34`、anisotropy 4）；`src/three/PortArk.tsx` 在克隆 GLB 后按材质名（`WEATHERED_PRT` 四类）克隆材质并挂 `map`，同一 GLB 内共享克隆结果，窗带/信标/全息/发光保持干净。
- 调试要点：GLB 的 `TEXCOORD_0` 是米制局部投影（如白墙 U -0.46..0.46、V 0.33..1.42），不能直接复用 UEG 的 0..1 檐口/地面渐变贴图，因此单独做可平铺版本。
- 无头验收：`node scripts/visual/capture.mjs port elevator-base` 均 `errors=0 warnings=0`（16.1s / 19.4s）；人工 Read 确认气闸楼白墙、穹顶、机库出现灰褐雨痕与斑驳水渍，警示橙件带轻微磨损，不盖住窗带/门缝光；`port / elevator-base / frozen-city` dHash 距离 0。
- 基线：重跑 `npm run visual:baseline` 同步 14 张当前截图哈希，`npm run visual:diff` 14/14 通过。
- 门禁：`tsc -b` 0 错、`eslint src` 0 error / 80 warning、`vitest` 22 文件 234 passed、`vite build` 通过。

## 电影画面还原 · 阶段 5 续：月面基地月壤堆脚 RegolithDrifts（2026-12-18）

- 问题：月面 22 件外部基地模型直接落在月壤上，舱体/储罐/塔架底脚没有月尘堆积，近看像摆在地面的贴片模型。
- 改法：`src/three/LunaBaseExternal.tsx` 新增 `RegolithDrifts`（`useMemo` 生成 + 单个 `InstancedMesh` / `sphereGeometry [1,12,8]`）：遍历 `BASE_MODELS` 的占位矩形 `rect`，跳过起降区面积 >260m² 的超大型发射件，其余按面积撒 2–4 个压扁小丘（rx 1.3–3.4、ry 0.14–0.40、rz 0.8–2.0），位置贴 `heightAt(x,z)`，颜色取 `colorAt(x,z,h)` 并乘 1.04–1.08 与地形无缝；`frustumCulled=false` + `computeBoundingSphere()`，`raycast={() => null}` 不挡点击、无碰撞。
- 无头验收：`node scripts/visual/capture.mjs luna` `errors=0 warnings=0`（60.7s）；`luna.jpg` 无回退、dHash 距离 0；`RegolithDrifts` 单 draw call 接入，不改变 `BASE_MODELS` 与基地布局。
- 基线：重跑 `npm run visual:baseline` 同步 14 张当前截图哈希，`npm run visual:diff` 14/14 通过。
- 门禁：`tsc -b` 0 错、`eslint src` 0 error / 80 warning、`vitest` 22 文件 234 passed、`vite build` 通过。

## 电影画面还原 · 阶段 4/5 续：冰封城市天际线立体收口（2026-12-18）

- 问题：`frozen-city.jpg` 里楼群虽已有幕墙贴图，但轮廓仍是「光板盒子 + 雪帽」——上海中心平顶、央视门洞是空的、残楼断顶太齐整，天际线缺少结构层次和标志性工程剪影。
- 改法（`src/three/PortEnvironment.tsx` `FrozenCity`，全部 `raycast={() => null}` 无碰撞）：
  - 上海中心：塔冠加 9m 收分桅杆 + 冻雪圆帽；三段扭转体量交界加 3 道钢环梁（11.6/9.6/7.4m，随扭转中心偏移）。
  - 央视大楼：门洞内加 2 根 `±0.42 rad` 交叉钢撑（42m）+ 上下两道 15m 环梁，屋顶加 11m 天线桅杆与斜撑。
  - 三座倾斜残楼：断顶加 3 根参差外露钢柱（5.5–11m）+ 一根本倾的横梁，形成「冰封废墟」的破碎剪影。
  - 新增冰封塔吊（a=-2.46, r=368）：4m 基座、42m 标准节竖桅（5 道横撑）、27m 吊臂 + 8.5m 平衡臂、司机室、两根斜拉索、15m 垂吊钢索与吊钩、桅顶雪帽。
- 无头验收：`node scripts/visual/capture.mjs frozen-city` `errors=0 warnings=0`（18.8s）；人工 Read 复核：天际线出现上海中心桅杆/环梁、门楼交叉撑、残楼断顶钢架与塔吊剪影，原幕墙/雪帽/薄霜海堤保持，无穿帮。
- 门禁：`tsc -b` 0 错、`eslint src` 0 error / 80 warning、`vitest` 22 文件 234 passed、`vite build` 通过。

## 电影画面还原 · 阶段 6 续：火箭座舱舷窗冷凝霜边（2026-12-18）

- 问题：泊位舱舷窗已有霜边，火箭座舱 `CockpitCabin.tsx` 扇形舷窗仍是干净直边；早先手动 `setGameState('ROCKET_COCKPIT')` 截图偏黑导致误判不可见而回滚。
- 事实核验：写临时探针走真实流程（标题页点「开始远征」→ 等 8s → `startRocket('luna-station')`），约 27–39s 抵达 `ROCKET_COCKPIT` 且 `__cockpit.blend=1`，`errors=0`；真实画面中央是对接中的空间站环，左右为舱壁/窗柱，霜边在此视角清晰可见。
- 改法：`src/three/rocket/CockpitCabin.tsx` 新增 `makeCockpitFrostTexture()`（256²：四边霜层渐变、42 簇蕨状分叉霜晶、70 颗冷凝水珠、5 道低对比油膜擦痕弧，并用 `destination-out` 对四周 16px 羽化消除矩形贴片硬边）；左右窗柱内侧 `x=±0.386, y=0.15, z=-0.604` 挂 `0.10×0.56` 贴片（绕 y 转 `±0.52`），窗楣下沿 `y=0.286, z=-0.585` 挂 `0.72×0.12` 贴片（绕 x 转 `-0.14`）；`MeshBasicMaterial` `opacity 0.72 / depthWrite false / DoubleSide / toneMapped false / raycast null`，组件卸载时 dispose 贴图与材质。
- 无头验收：真实流程截图 `.tmp/cockpit-real.jpg` 复核——左右窗柱与窗楣两上角出现柔和蕨状霜晶/水珠，中心空间站与 HUD 未被遮挡；`errors=0`。未改 14 张既有基线截图，`elevator` 等预设不受影响。
- 门禁：`tsc -b` 0 错、`eslint src` 0 error / 80 warning、`vitest` 22 文件 234 passed、`vite build` 通过、`npm run visual:diff` 14/14 通过。

## 电影画面还原 · 阶段 5 续：月面基地舱体月尘挂附（2026-12-18）

- 问题：月面基地 22 件外部 GLB 与连片聚落虽已去饱和，但舱壁/储罐/塔架表面干净发亮，缺少月尘沉积；上一轮已补月壤堆脚，舱体本身仍像塑料模型。
- 改法：`src/three/lunaBaseMaterials.tsx` 新增 `applyLunarRegolithDust(root, groundY, dustTop)`：
  - 先按模型 clone 材质（`Map` 复用，避免共享 GLB 材质的多个实例互相覆盖落点），跳过 `WindowBands / WarmGlow / Beacon / Holo / Glow / Light / Lamp / Glass / Window` 与透明材质；
  - 注入 varying `vLunaDustWorld`，uniform `uLunaGround / uLunaDustTop` 传递落地点与尘高（不写死 shader 常量，同 program 可复用）；
  - `color_fragment` 后叠加：贴地渐变 `pow(1-hn,1.55)` + 低频 xz value-noise 尘斑 + 纵向拉伸「风向尘舌」+ 每 0.75m 随高度衰减的水平积尘棱 + 世界空间 hash 尘粒白点，向 `vec3(0.27..0.44)` 月尘灰混色（上限 0.92×0.8）。
  - 接线：`lunaBaseLod.tsx` 的 `BaseModel` `onFull / onLod` 在 `applyFilmDesaturation` 之前调用（`dustTop=clamp(targetSize*0.18, 2.5, 9)`，并补依赖 `groundY / targetSize`）；`lunaBaseProps.tsx` 的 `LunaModulesCluster` 在 `useMemo` 克隆后调用（`dustTop 2.8`）；`LunaBaseExternal.tsx` 统一再导出。
- 无头验收：`node scripts/visual/capture.mjs luna` `errors=0 warnings=0`（77.5s），shader 编译无报错；临时探针（`.tmp/luna-dust.mjs`，已删）进入第一人称传送到 `hab-gateway` 旁复核，舱体下半部可见贴地积尘与斑驳暗化，上半部保持干净，窗带/暖光未染色。`npm run visual:baseline` 更新 14 张哈希，`npm run visual:diff` 14/14 通过。
- 门禁：`tsc -b` 0 错、`eslint src` 0 error / 80 warning、`vitest` 22 文件 234 passed、`vite build` 通过。

## 电影画面还原 · 阶段 5 续：UEG 墙面结构板缝与成簇掉漆（2026-12-18）

- 问题：UEG 箱体建筑墙面 `makeWallWeatherTexture` 只有整面雨痕 + 稀疏散锈斑，缺结构板缝、缝边渗锈与局部掉漆。
- 首版返工：最初做了 16 边形大块深色剥落斑 + 强对比竖缝，近看变成「巨型黑斑/粗竖条」。用临时探针（`.tmp/ueg-wall.mjs`，已删）传送到 UEG 指挥楼东墙（`__playerTeleport(-22,-40); __playerSetView(1.57,0.05)`）复核后推倒重来。
- 最终改法（`src/three/portUegKit.tsx` `makeWallWeatherTexture`，仍 256² 单张乘色贴图）：
  - 结构缝：3 道竖向压型缝（x=62/128/194，0.15 暗线 + 0.1 高光压条）+ 2 道腰梁（y=96/164）+ 每 14px 一颗 0.12 alpha 铆点，低对比不抢立面；
  - 缝边渗锈：每道竖缝 4 条窄锈水（宽 0.8–2.6px、长 16–62px、上浓下淡 alpha 0.3→0）、腰梁下沿每道 6 条短锈痕（alpha 0.2）；
  - 局部掉漆：6 簇成簇细碎漆片（每簇 5–9 片，每片 5–7 边不规则多边形 r 1.2–3.6px，浅色底漆唇边 1.22× + 深褐露底 alpha 0.24–0.40 + 淡底漆晕），簇底 1–2 条细锈水；
  - 22 颗极淡漆皮起泡点；保留原有檐口压暗 / 34 条流痕 / 20 处锈斑 / 底部霜层与霜晶。
- 无头验收：探针复核 UEG 指挥楼东墙——浅色墙面可见低对比板缝、细竖锈流与成簇褐斑，不再出现大块黑斑/粗暴条纹；`errors=0`。`node scripts/visual/capture.mjs port elevator-base` 均 `errors=0 warnings=0`（15.9s / 19.5s）；`npm run visual:baseline` 更新 14 张哈希，`npm run visual:diff` 14/14 通过。
- 门禁：`tsc -b` 0 错、`eslint src` 0 error / 80 warning、`vitest` 22 文件 234 passed、`vite build` 通过。

## 电影画面还原 · 阶段 5 续：GLB 港区建筑成簇掉漆与更密风化采样（2026-12-18）

- 问题：GLB 气闸楼/机库/穹顶/棚屋的 `getGlbWeatherTexture` 只有雨痕/水渍云斑/锈点，缺局部掉漆与锈水流挂；且 `repeat 0.34` 使单面墙只采样约 11% 贴图，细节命中率低（`elevator-base.jpg` 白墙仍显干净）。
- 改法（`src/three/portUegKit.tsx` `getGlbWeatherTexture`）：在既有平铺贴图上追加 6 簇环绕平铺（`wrapX` 左右接缝不截断）的细碎掉漆——每簇 5–9 片 5–7 边不规则漆片（浅色底漆唇边 1.24× + 深褐露底 alpha 0.26–0.44）+ 淡底漆晕 + 簇底 1–2 条细锈水；另加 14 条细长锈水流痕（宽 0.7–2.3px、长 28–108px、上浓下淡）；平铺重复率由 `0.34` 提到 `0.68`（每面墙可见更多文字级风化细节）。
- 无头验收：`node scripts/visual/capture.mjs port elevator-base` 均 `errors=0 warnings=0`（15.9s / 19.3s）；人工 Read 复核——气闸楼白墙下沿、穹顶基座与机库深色墙出现低对比掉漆斑簇与细锈流，不糊不脏、窗带/发光干净。`npm run visual:baseline` 更新 14 张哈希，`npm run visual:diff` 14/14 通过。
- 门禁：`tsc -b` 0 错、`eslint src` 0 error / 80 warning、`vitest` 22 文件 234 passed、`vite build` 通过。

## 电影画面还原 · 阶段 5 续：冰封城市 3D 窗框肋 / 腰线 / 垂冰（2026-12-18）

- 问题：冰封城市地标仍像「贴了幕墙贴图的盒子」，轮廓有桅杆/钢架但立面没有真实凹凸结构层。
- 试错（已回退，未提交）：先在 r≈168m 冰原上做了中景冰封高架桥+冻车队列，又在 r≈188m 左侧做了搁浅货轮；`frozen-city` 机位在海堤后 1.6m 视角、左侧被 HUD 面板遮住，高架变成横贯全屏的黑色横带并遮掉主天际线，货轮只露黑箱且被截断，两者均 `git checkout` 回退。
- 最终改法（`src/three/PortEnvironment.tsx`）：新增模块级 `CITY_RIBS`（用 `models/Greebles` 的 `mergedBoxes` 合并成 5 个几何，仅 5 draw call），配合 `mats.rib`（`#2c4152` 粗糙度 0.62/金属度 0.42）与 `snowMat`：
  - 上海中心：四段扭转体量每段加 4 角竖向钢肋（0.36×h×0.36）+ 四面各 2 条竖框（0.28 宽）+ 每 5.2m 一圈 4 面腰线（外挑 0.06–0.14），腰线/段顶檐口下挂 1–3 根垂冰（0.16–0.17 宽、长 1.2–3.0m），随扭转角旋转；
  - 央视门楼：两条斜塔腿各 7 道层间腰线（y=9..42，随 ±0.12 倾角偏移）+ 前后各 3 条竖框肋（随倾角旋转）；
  - 三座倾斜残楼：4 角外露钢柱（0.55×h×0.55，随 lean 倾斜）+ 2 道倾斜楼层腰线；
  - 东方明珠：上下球各加一道赤道加劲环（`torusGeometry` 半径 7.36 / 4.96，管径 0.28 / 0.24）。
- 无头验收：`node scripts/visual/capture.mjs frozen-city` `errors=0 warnings=0`（18.6s）；人工 Read 复核：上海中心出现成组竖向钢肋与层间横带、央视双塔腿有腰线框架、残楼四角钢柱与腰线随倾角外露、东方明珠球体有赤道环，主天际线与 HUD 无遮挡。`npm run visual:baseline` 更新 14 张哈希，`npm run visual:diff` 14/14 通过。
- 门禁：`tsc -b` 0 错、`eslint src` 0 error / 80 warning、`vitest` 22 文件 234 passed、`vite build` 通过。

## 电影画面还原 · 阶段 A：港区墙面升级为 512² PBR 风化贴图组（2026-12-18）

- 改法（`src/three/portUegKit.tsx`）：`makeWallWeatherMaps` / `getGlbWeatherMaps` 统一生成 512² 乘色图（沿用 256 逻辑坐标 `ctx.scale(2,2)`，保留全部既有流痕/板缝/腰梁/铆点/渗锈/成簇掉漆/起泡/结霜绘制），新增 `deriveReliefCanvases` 从乘色图逐像素派生配对灰度图：`bumpMap`（干净漆面高位 0.62，污渍/锈/掉漆按亮度差下沉到最低 0.05）与 `roughnessMap`（干净面 1.0，暗色湿痕/锈斑最低约 0.76）；`makeWeatherMaps` 输出 `{map, bumpMap, roughnessMap}` 三张共享 CanvasTexture（乘色 sRGB，bump/roughness 为 NoColorSpace，同 wrap/anisotropy/repeat）。
- UEG 材质：`MAT.concreteLight/white/red/steel/olive` 改挂 `wallWeatherMaps` 三张图，按材质设 `bumpScale` 0.045/0.038/0.04/0.032/0.042，并把基础 roughness 微调为 0.9/0.78/0.78/0.7/0.88 以保留粗糙度图变化空间；保留 `getWallWeatherTexture()` 兼容导出。
- GLB 建筑（`src/three/PortArk.tsx`）：改用 `getGlbWeatherMaps()`，克隆 PRT 材质时同步挂 `map/bumpMap/roughnessMap`（`bumpScale 0.036`），三张图同 `repeat 0.68`、共享缓存不按建筑复制；窗带/发光/透明材质跳过规则不变。
- 验收：`npx tsc -b` 0 错；`node scripts/visual/capture.mjs port elevator-base` 均 `errors=0 warnings=0`（16.0s / 19.1s）；人工 Read 两张截图：UEG 浅色墙面与 GLB 机库/气闸楼在斜光下能读出原有板缝/掉漆/雨痕，无塑料高光或噪声异常，HUD 无遮挡。
- 门禁：`eslint src` 0 error / 80 warning、`vitest` 22 文件 234 passed、`vite build` 通过、`npm run visual:baseline` 更新 14 张、`npm run visual:diff` 14/14 通过。

## 电影画面还原 · 阶段 B：冰封城市近景街区 FrozenDistrict + frozen-street 预设（2026-12-18）

- 新增文件 `src/three/FrozenDistrict.tsx`：在港区东南侧翼（极角 0.78 rad、半径 66m 的切向街道，中心约 `(46.92, 46.42)`，组旋转 `-0.78`）搭出可步行冰封街区；全部在岛内半径 ~81m 内，不遮 `frozen-city` 西南机位天际线，也不改既有建筑/交互点/出生点。
- 街道构成：两侧 8 栋 2–5 层残楼（3 套 512² 程序化冰封立面贴图：4×5 窗格、破损/结霜窗、暖/冷应急亮窗、窗台积雪、板缝、近地霜层；3D 腰线+腰线残雪、檐口/雨棚垂冰、店面卷帘门/招牌/落水管、屋顶压雪/设备箱/残破广告牌或外露钢筋）；冰封车行道贴图（车辙湿沟、结冰亮边、冰面反光斑、裂缝、掉漆中央虚线、路缘雪泥）；5 辆街边冻车（3 轿车+1 厢车+红色公交，带雪顶/车窗/轮组）+ 高架桥面 2 辆；6 盏街灯（暖光面片+2 盏点光源+1 盏街心冷色补光）、零星冷暖亮窗面片、过街线缆、防撞桩/护栏；远端正跨冰封高架（桥面板/4 桥墩/护栏/雪带/2 辆冻车）；InstancedMesh 雪堆 40+ 处。
- 性能：静态物件按材质用 `mergedBoxes` 合并为 15 个几何（facadeA/B/C、concrete、steel、dark、snow、ice、white、red、olive、glass、glowWarm、glowCyan、glowRed），加路面与 InstancedMesh 雪堆共 17 个 mesh；楼体与 5 辆街边车注册 13 个 OBB 碰撞（`frozen-district:*`，世界坐标随 origin 平移，卸载注销）。
- 挂载：`EarthPortIsland.tsx` 仅在 `full`（`?view=port`）时渲染 `<FrozenDistrict origin={origin} />`；地球宏观场景不挂载。`scripts/visual/capture.mjs` 新增 `frozen-street` 预设（`?view=port` → 等待 12s → 传送街口 `(61.83, 31.91)`、`__playerSetView(2.3616, 0.015)` → 5s 后截图），加入 `ALL`（11 预设）。
- 验收：`node scripts/visual/capture.mjs port elevator-base frozen-street frozen-city` 均 `errors=0 warnings=0`（15.5s / 19.2s / 18.8s / 18.2s）；`frozen-street` probe `{district:true, meshes:17, colliders:13}`；人工 Read 预览确认街景有纵深、两侧残楼亮窗与暖光街灯、车辙/冰面纹理、雪堆、远端红色公交与高架，HUD 未遮主体；`frozen-city` 在改动前后对比旧 14 张基线 dHash 距离 0，确认未破坏原构图。
- 试错：初版 `glowRed` 桶为空导致 `mergedBoxes([])` 在 `mergeGeometries` 读取 `index` 报错（改用非空判断守卫并补广告牌顶红色障碍灯）；初版立面反光/环境过暗（提亮墙底色、给立面加 `emissiveMap` 自发光 0.42、提高街灯点光源到 58 并加冷补光、缩小街心雪堆并新增冰封车行道贴图后层次可读）。
- 门禁：`tsc -b` 0 错、`eslint src` 0 error / 80 warning、`vitest` 22 文件 234 passed、`vite build` 通过、`npm run visual:baseline` 写入 15 张哈希、`npm run visual:diff` 15/15 通过；`docs/视觉还原基线.md` 已同步预设表/已知差距 5。

## 电影画面还原 · 阶段 C：街区局地冷雾与吹雪（2026-12-18）

- 评估结论：不修改全局 `PostFX.tsx` / `FilmGradeEffect.ts`，不启用 GodRays（WebView2 黑帧），也不换全屏调色/高光滚降——四条 EffectComposer 已含 ACES + FilmGrade + Noise/Vignette/CA，全局改色需重拍 15 张基线且容易整体发灰，收益/风险比不足；改为在 `FrozenDistrict.tsx` 内加街道级局地大气层（零新增 pass、只影响挂载该组件的 `?view=port` 街区）。
- 实现：`FrozenMist` 子组件——4 片柔边径向雾片（`#b6cfdf`，随微风横向摆动/缓慢旋转/呼吸透明度，`opacity 0.12→0.25` 由近及远递增，远端最浓形成纵深冷雾带）+ 260 粒贴地吹雪（`Points` + 柔边雪粒贴图，`size 0.085`、`opacity 0.68`，沿街朝街口方向斜向飘落并回绕，`useFrame` 更新 position buffer）；两张柔边渐变 Canvas 贴图随机组卸载释放；只在街区组内，不影响其他场景与 14 张既有基线。
- 验收：`node scripts/visual/capture.mjs frozen-street`：18.8s、`errors=0 warnings=0`、probe `{district:true, meshes:17, colliders:13}`；Pillow 量化对比加雾前后：全图平均亮度 63.6→64.1（+0.5）、中段亮度 58.1→59.5（+1.4）、平均饱和 85.2→83.3（-1.9）、RGB 标准差 54.0→53.8（对比保持），确认是轻薄冷雾而非整屏发灰；`npm run visual:baseline` 写入 15 张，`npm run visual:diff` 15/15 通过（其余 14 张距离 0，`frozen-street` 重拍后 0）。
- 门禁：`tsc -b` 0 错、`eslint src` 0 error / 80 warning、`vitest` 22 文件 234 passed、`vite build` 通过。
- 剩余差距保留：港区/街区仍无真实体积雾（Three 无体积散射 pass）、无 LUT 文件、GodRays 仍禁用、远景立面/冻车仍是程序化几何，缺少高模扫描资产。

## 电影画面还原 · 阶段 D：月面基地舱体结构缝 / 渗锈 / 掉漆着色器（2026-12-18）

- 实现：`src/three/lunaBaseMaterials.tsx` 的 `applyLunarRegolithDust` 在原月尘层之后追加世界空间风化层（不新增几何/draw call，保持按模型 clone 材质、uniform 传落点与尘高，窗带/暖光/信标/透明材质跳过）：
  - 结构板缝：2.4m 横缝（`fract(lh/2.4 + 0.5)`）+ 3.1m 竖缝（沿 `ls = x*0.82 + z*0.57`），低频噪声 `smoothstep(0.26,0.62)` 局部打断，缝线压暗 34%；
  - 沿缝渗锈流痕：每条横缝下方按 0.69m 宽列随机（`step(0.58, hash)` 约 42% 列）生成 0.2–1.1m 竖向流痕，高频率 cross 噪声塑形 + `exp(-lb*1.15)` 指数衰减，暖褐乘色 `vec3(0.5,0.36,0.27)` × 0.62（之后仍经 C5 去饱和 0.72，呈电影灰褐污渍）；
  - 成簇掉漆：两级 value-noise（1.9 / 7.5 频率，权重 0.68/0.32）组合成团块，核心 `smoothstep(0.665,0.705)` 露深色底漆 `vec3(0.26,0.23,0.20)`，边缘 `smoothstep(0.635,0.665)` 保留浅色旧漆唇边；
  - 粗糙度调制：`roughnessmap_fragment` 后 `roughnessFactor + 缝×0.12 - 锈×0.16 + 掉漆×0.10`（clamp 0.06–1.0）；`customProgramCacheKey` 追加 `:luna-dust-weather-v2`，保留原 C5 去饱和 cache key 前缀。
- 验证（用 HEAD 控制组排除旧基线截图陈旧干扰）：先把改动暂存回退 HEAD 捕获 luna 作 control（62.1s），再恢复新着色器捕获（57.4s），均 `errors=0 warnings=0`、probe `{view:'game', planet:'luna', objective:true}`；control vs new 全图平均差 RGB 2.87/2.13/2.21、>4 亮度像素 10.08%、>25 仅 0.93%；分区平均亮度 顶 25.8→25.5、中 67.5→66.5、底 70.8→70.2，RGB 标准差 51.7→51.6（中段）/ 36.7→36.3（底段），对比度保持、无发灰或过曝。期间发现旧基线 `luna.jpg` 本身比 HEAD 旧（仅重拍 HEAD 后底段标准差 28.6→36.7、diff mean 5.19），已一并刷新。
- 门禁：`tsc -b` 0 错、`eslint src` 0 error / 80 warning、`vitest` 22 文件 234 passed、`vite build` 通过、`npm run visual:baseline` 写入 15 张、`npm run visual:diff` 15/15 通过；`docs/视觉还原基线.md` 月面base 判读要点与已知差距 2 已同步。
- 剩余差距：月面舱体仍非真实贴图/法线贴图级做旧，缺按真实结构位置定制的掉漆与宏观污渍分区。

## 电影画面还原 · 阶段 E：贴图级 PBR 资产细节（独立法线 + 粗糙度 + 雪/车漆细节）（2026-12-18）

- 新增 `src/three/pbrTextures.ts`：`hash2` / `tileValueNoise`（无缝可平铺 value-noise）、`heightCanvasToNormal`（灰度高度画布 → 3×3 Sobel 切线空间法线贴图，OpenGL +Y、自动回绕取样、高度边缘平铺连续）、`heightToNormalTexture`、`grayToTexture`（统一 NoColorSpace/wrap/anisotropy）。不新增 npm 依赖、不新增 draw call。
- 港区（`portUegKit.tsx` / `PortArk.tsx`）：`WeatherMaps` 增加 `normalMap`，`deriveReliefCanvases` 在派生 bump/rough 之后用 `heightCanvasToNormal(bump, 1.25)` 生成 512² 独立法线贴图；UEG 墙面共享材质 `concreteLight / white / steel / red / olive` 从 `bumpMap + bumpScale` 改为 `normalMap + normalScale`（0.9 / 0.8 / 0.7 / 0.85 / 0.9）；GLB 港区建筑克隆材质（`PRT_WhiteArmor / PRT_ConcreteArmor / PRT_DarkMetal / PRT_WarningHazard`）改挂共享 `normalMap`（`normalScale 0.75`）与 `roughnessMap`，保持 `repeat 0.68`。
- 冰封街区（`FrozenDistrict.tsx`）：
  - 3 套残楼立面升级为 512² PBR 贴图组 `makeRuinFacadePbr`：保留原乘色绘制，逐像素派生高度（雪台/亮窗台高、暗玻璃下陷、墙面中位 + 细颗粒）→ 独立法线 `normalScale 0.9`，粗糙度图（积雪 0.9 / 暗玻璃 0.32 / 墙面 0.74±0.07），材质 `roughness 1.0` 由贴图驱动、保留 `emissiveMap` 自发光 0.42；
  - 冰封车行道升级为 256×1024 PBR 贴图组 `makeStreetIcePbr`：法线 0.85（路缘雪/雪泥凸起、湿黑车辙与裂缝下陷）+ 粗糙度（路缘积雪 0.88 / 冰面与车辙亮边 0.3 / 湿沟 0.46 / 沥青 0.64±0.08）；
  - 新增 `makeSurfaceDetailMaps` 可平铺细节贴图：雪堆/檐口雪/腰线雪共用 256² 压雪霜壳法线（repeat 3，`normalScale 0.65`，多频团块 + 20 周期风向压棱）+ 粗糙度（0.72–0.99）；冻车白/红/橄榄车漆共用 256² 霜污法线（repeat 2，`normalScale 0.5`，低频斑 + 纵向流痕 + 高频颗粒）+ 粗糙度（0.5–0.94）；
  - 清理逻辑同步释放 `normalMap / roughnessMap / bumpMap` 与细节贴图。
- 验收：`node scripts/visual/capture.mjs port elevator-base frozen-city frozen-street` 全部 `errors=0 warnings=0`（15.5s / 19.4s / 18.4s / 18.7s），`frozen-street` probe `{district:true, meshes:17, colliders:13}`；加贴图前后像素对比（Pillow）：port diff mean RGB 0.67/0.62/0.60、>4 亮度像素 3.08%、亮度 88.85→88.75、R 标准差 68.1→67.9；elevator-base diff 0.87/0.83/0.86、>4 3.88%、亮度 107.65→107.62；frozen-city diff 0.05、>4 0.02%（远景未受影响）；frozen-street diff 6.03/5.32/4.62、>4 30.77%、>12 10.99%、亮度 64.12→64.50、R 标准差 53.8→55.6（局部对比提升、无发灰过曝）。
- 门禁：`tsc -b` 0 错、`eslint src` 0 error / 80 warning、`vitest` 22 文件 234 passed、`vite build` 通过、`npm run visual:baseline` 写入 15 张、`npm run visual:diff` 15/15 通过（port/elevator-base/frozen-street 重拍后均 0）；`docs/视觉还原基线.md` 港区/港区取景/已知差距 2、5 已同步。
- 剩余差距：法线贴图由程序化高度场派生而非实测/烘焙，缺高模扫描 GLB、基于真实 UV 结构位置的大面积掉漆与宏观污渍分区。

## 电影画面还原 · 阶段 F：港区地坪与通用混凝土 / 深钢材质平铺 PBR 细节（2026-12-18）

- 港区地坪（`portIslandKit.tsx` 新增 `getApronPbrMaps()` + `EarthPortIsland.tsx` 的 `groundMat`）：复用 `getApronTex()` 512² 铺装画布逐像素派生高度/粗糙度——板缝与暗污渍下沉（`l < 0.18` 额外 −0.12）、锚栓/浅擦痕略抬、48 周期高频浆面起伏；独立法线 `normalScale 0.9`；粗糙度常态混凝土 0.86±0.06，低频 4×4 value-noise 薄霜/结冰斑块（`smoothstep(0.56,0.76)`）降到 0.46，暗油渍/水渍压到 0.50；`normalMap / roughnessMap` 的 `repeat` 与 `map` 同步为 176/24≈7.33（24m 板块口径），材质 `roughness 1.0` 由贴图驱动。
- 通用共享材质（`portUegKit.tsx` 新增 `makeTiledDetailMaps`）：256² 可平铺 PBR 细节贴图（`repeat 2`），不新增 draw call：
  - 混凝土（`MAT.concrete` / `MAT.concreteDark` 共用）：多频浆面起伏（5/14/40 周期）+ 稀疏气孔（hash>0.94 凹陷）/ 骨料凸点（hash<0.05 抬高），法线强度 1.1（`normalScale 0.75 / 0.8`），粗糙度 0.74–0.98；
  - 深钢（`MAT.steelDark`）：横向拉丝纹（u 低频 3 / v 高频 36）+ 细颗粒，法线强度 0.8（`normalScale 0.55`），粗糙度 0.5–0.9；
  - 材质 `roughness` 统一改为 1.0 交由粗糙度图驱动；模块级缓存以 `typeof document !== 'undefined'` 守卫，测试环境不触碰 canvas。
- 验收：`node scripts/visual/capture.mjs port elevator-base frozen-city frozen-street` 全部 `errors=0 warnings=0`（15.7s / 19.2s / 18.4s / 19.0s）；前后像素对比（Pillow）：port diff mean RGB 0.65/0.57/0.55、>4 2.59%、亮度 88.75→88.68、R 标准差 67.9→67.9；elevator-base diff 1.24/1.14/1.11、>4 4.78%、亮度 107.62→107.97、std 72.1→72.8；frozen-city diff 3.60/3.00/2.60、>4 22.11%（地面薄霜块反光变化）、亮度 104.12→106.35、std 56.1→56.2；frozen-street diff 0.72/0.66/0.63、>4 3.69%、亮度 64.50→64.63、std 55.6→55.6；均无发灰/过曝。
- 门禁：`tsc -b` 0 错、`eslint src` 0 error / 80 warning、`vitest` 22 文件 234 passed、`vite build` 通过、`npm run visual:baseline` 写入 15 张、`npm run visual:diff` 15/15 通过（全部距离 0）；`docs/视觉还原基线.md` 港区材质说明与已知差距 2 已同步。
- 剩余差距：法线贴图仍由程序化高度场派生而非实测/烘焙，月面舱体仍是世界空间着色器做旧，缺高模扫描 GLB 与真实 UV 结构位置的掉漆/污渍分区。

## 电影画面还原 · 阶段 G：月面基地舱体贴图级 PBR 细节（2026-12-18）

- 月面舱体（`lunaBaseMaterials.tsx` 新增 `makeLunarDetailMaps()` + 模块级缓存 `lunarDetailMaps`，`typeof document !== 'undefined'` 守卫）：在阶段 D 世界空间风化 shader 之外补 256² 可平铺**微观 PBR 贴图组**（复用 `pbrTextures.ts` 的 `tileValueNoise / hash2 / heightToNormalTexture / grayToTexture`）：
  - 高度：多频月尘壳起伏（5 / 14 / 42 周期）+ 稀疏微陨尘坑（`hash>0.93` 凹陷 −0.16）/ 亮斑凸粒（`hash<0.06` 抬高 +0.07）；
  - 独立切线空间法线 `normalMap`（Sobel，强度 0.95、`repeat 2`），克隆材质 `normalScale 0.5`；
  - 粗糙度 `roughnessMap`（均值约 0.94、范围 0.84–1.0，尘膜略低、坑点 +0.06 更糙、`repeat 2`）；`roughness / 0.94` 做均值补偿以保持原反光基调（上限 1.0）。
- 接入策略：在 `applyLunarRegolithDust` 克隆材质时**只补空位**（`!c.normalMap` / `!c.roughnessMap`，不覆盖 GLB 自带贴图），共享同一组纹理不新增 draw call，随后 `c.needsUpdate = true`；`customProgramCacheKey` 追加 `:luna-dust-weather-v3`。窗带/暖光/信标/全息/透明材质跳过规则不变，22 件 `BaseModel`（full/lod）与 `LunaModulesCluster` 全部覆盖。
- 验收：`node scripts/visual/capture.mjs luna` 59.4s、`errors=0 warnings=0`；前后像素对比（Pillow）：全图 diff mean RGB 0.89/0.75/0.80、>4 亮度像素 3.43%、>12 1.11%；平均亮度 53.88→54.08、R 标准差 48.8→48.7；分区亮度 顶 25.55→25.75 / 中 66.53→66.86 / 底 70.19→70.19，R 标准差 顶 42.4→42.5 / 中 51.6→51.3 / 底 36.3→36.3——微观颗粒与反光差可见、无发灰或过曝。
- 门禁：`tsc -b` 0 错、`eslint src` 0 error / 80 warning、`vitest` 22 文件 234 passed、`vite build` 通过、`npm run visual:baseline` 写入 15 张、`npm run visual:diff` 15/15 通过（全部距离 0）；`docs/视觉还原基线.md` 月面base 段与已知差距 2 已同步。
- 剩余差距：程序化贴图仍非高模烘焙/实拍扫描；未改月壤地形材质（保持既有地形着色器不变），舱体掉漆/污渍仍按世界空间噪声分布而非真实结构 UV 位置。

## 电影画面还原 · 阶段 H：冰封街区建模细化（残楼/冻车/公交站/信号灯/路侧道具）（2026-12-18）

- `src/three/FrozenDistrict.tsx`：全部新增细节并入既有 15 个合并桶（无新材质、无新 draw call、无新 `useFrame`），新增 `hash01(a,b,c)` 确定性哈希生成新增细节，不消耗既有 `rnd()` 序列，保持原楼体/亮窗/雪堆布局不变。
- 残楼立面与屋顶（`addBlockDetails`，8 栋）：
  - 阳台（L2/R2/R4/L3 共 5 个楼层段 × 2 开间）：混凝土楼板（挑出 0.62m）+ 楼板积雪 + 钢栏杆上下横杆/3 根立柱/两侧侧栏 + 扶手雪，全部在 y≥3.7 高空，不侵占街心净宽；
  - 空调外机 2–3 台/栋：白箱 + 朝街暗色出风面板 + 两根暗支架 + 顶雪，放在立面 z 两侧边缘（0.335–0.405d），避开阳台 ±0.235d 区间；
  - 落水管加 3 道钢卡箍；店面橱窗下沿加混凝土窗台板 + 积雪；
  - 门洞（L3 / R1）：深色门框（上梁+两竖框）+ 略内凹暗色门扇 + 两级混凝土台阶（0.28/0.14m 高）+ 台阶积雪；台阶最大挑出 0.6m（在 ±3.3 以外人行道，不挡主通道）；
  - 屋顶：4 栋偶数栋（L1/L3/R1/R3，避开带广告牌的 L2/R2）置钢水箱（4 暗支腿+钢箱+暗腰箍+顶雪，y≈roof+0.76）；每栋 2 根钢通风管 + 暗帽 + 雪帽；L1/L4/R3 加班天线（暗底座 + 2.4m 钢杆 + 2 道横担 + 顶部 `glowRed` 障碍灯）；
  - 残破女儿墙：街面两侧各一段略倾斜混凝土墙帽 + 积雪，中央缺口塌落碎块（带 rx/ry/rz 倾斜）+ 碎块雪 + 2 根外露钢钢筋。
- 车辆细化（`addVehicle`，5 辆街边车 + 2 辆高架车，原碰撞不变）：三类车均加前后暗色保险杠、格栅、`glowWarm` 前灯、`glowRed` 尾灯、`white` 前后牌照、车漆壳+暗镜面后视镜、轮拱顶唇与两侧暗饰条、车漆色车窗立柱；厢车加侧门缝与车顶钢通风箱+顶雪；公交另加前额 `glowWarm` 线路发光条 + 右侧 `glowCyan` 侧牌、4 组侧窗立柱、3 组侧门缝、车顶通风箱+顶雪。
- 街道道具（`addStreetProps`，全部落在 |x|≥3.0 人行道，不占主通道）：
  - 公交站（+x 侧 z≈18.8）：4 根钢立柱 + 玻璃背板 + 上下钢横档 + 破冰片 + 钢框雪顶棚（略斜）+ 檐下 `glowCyan` 细灯条 + 钢长凳（暗支腿+座面积雪）+ 站牌（钢杆+白牌+红条+雪帽）；
  - 2 根交通信号灯杆（±3.45, z=21.4）：混凝土基座 + 钢杆 + 悬臂 + 三色灯箱（`glowRed`/`glowWarm`/`glowCyan` 灯面朝 -z）+ 灯箱顶雪 + 低位行人灯；
  - 路名牌 2 根（白牌红条+雪帽）、配电箱（混凝土基座+钢箱+暗门缝+顶雪）、消防栓（红栓体+侧口+雪帽）、垃圾桶 2 只、雪压货箱 2 组（橄榄色叠箱+雪）；
  - 新增 3 个 OBB 碰撞：`bus-stop`（`lx 3.48, lz 18.8, hw 0.4, hd 1.8`）、`signal-a` / `signal-b`（`±3.45, 21.4, hw 0.22, hd 0.22`），均在 |x|≥3.08，主通道 |x|<3.0 无新增阻挡；总碰撞 13→16。
- 验收：`node scripts/visual/capture.mjs frozen-street` 18.9s、`errors=0 warnings=0`、probe `{district:true, meshes:17, colliders:16}`（mesh 数保持 17，未增 draw call）；前后像素对比（Pillow）：diff mean RGB 3.72/3.59/3.67、>4 6.33%、>12 4.68%、>25 4.00%；平均亮度 64.63→64.15（-0.74%）、R 标准差 55.6→56.1；分区亮度 顶 66.7→66.31 / 中 59.66→59.54 / 底 69.11→68.02，R 标准差 顶 56.2→55.2 / 中 52.1→53.9 / 底 58.7→59.3——局部对比略升、无发灰/过曝（阈值内）。
- 门禁：`tsc -b` 0 错、`eslint src` 0 error / 80 warning、`vitest` 22 文件 234 passed、`vite build` 通过、`npm run visual:baseline` 写入 15 张、`npm run visual:diff` 15/15 通过（全部距离 0）；`docs/视觉还原基线.md` frozen-street 行与已知差距 5 已同步。
- 剩余差距：仍为程序化方块叠盒造型（无高模扫描 GLB、无真实曲面车身与曲面残破墙面）；新增细节未逐项人工看图复核（本会话图片 Read 后端异常，以 Pillow 像素统计 + probe 为准）。

## 电影画面还原 · 阶段 I：动态氛围（街灯呼吸、屋顶/街边排汽、远景城市信标）（2026-12-18）

- 街区灯光（`FrozenDistrict.tsx` 新增 `StreetLights`）：3 盏局地补光（两盏 `#ffd9a0` 58/18m、一盏 `#9cc0dd` 34/26m）改为 `useFrame` 确定性驱动——`sin(t*sp+ph)*0.05 + sin(t*sp*2.3+ph*1.7)*0.014` 慢呼吸（约 ±6%）+ `pow(max(0,sin(t*0.21+ph*0.7)), 28)*0.09` 偶发短促压暗；不累积随机、不改变位置/距离/颜色。
- 排汽白雾（`FrozenSteam`，3 处 × 8 = 24 个柔边 sprite，单粒子 `SpriteMaterial` 独立 opacity/rotation）：R3 屋顶通风管 `(6.6,10.56,8.38)` 升 3.4m、L2 屋顶通风管 `(-8.55,14.86,-6.13)` 升 4.0m、街边排水篦子 `(2.98,0.16,-2.2)` 升 2.3m（Phase H 已在篦子位置补钢框+暗格栅贴地薄片，无碰撞）；生命周期 8.7–5.1s 循环，上升同时被风吹斜（-z 0.25–0.5m）、摆动、尺寸 0.5→1.5 渐大，前 16% 淡入 / 42% 后淡出；全部预计算 24 粒子参数，`useFrame` 内不分配新对象；`depthWrite=false`、`raycast={() => null}`、`renderOrder 2`，卸载时 dispose 材质/贴图。
- 远景城市信标（`PortEnvironment.tsx` 新增 `FrozenCityBeacons` + `makeBeaconTexture`）：6 个 sprite 挂在 `port-frozen-city` 组内，坐标按地标组 `polarXZ(a,r)+rotation[0,-a,0]` 对齐——上海中心桅杆顶 `(4.9,98.8,1.9)`、东方明珠天线顶 `(0,86.4,0)`、央视桅杆顶 `(7.5,65.4,0)`（暖红 `#ff4a2c/#ff5a34`），三座倾斜残楼放在**倾斜盒体最高角**（暖红 / 冷白 `#cfe4f4` / 暖红；此前误放在 `0.85h` 雪帽位置被斜角楼体遮挡，已修正）；光晕 6.4 / 6.0 / 5.6 / 5.6 / 5.4 / 5.6m（360m 外约 18–22px），64² 径向柔边贴图、`fog:false`、`depthWrite:false`、`renderOrder 1`；`useFrame` 做慢呼吸（0.42–0.6 rad/s）+ `pow(max(0,sin(...)),14)` 偶发短闪，同步微调 scale，无新对象分配；卸载 dispose。
- 验收：`node scripts/visual/capture.mjs frozen-street frozen-city port`：19.3s / 18.4s / 15.6s，全部 `errors=0 warnings=0`；探针无新增 mesh（`frozen-street` 仍 17 mesh/16 collider）。前后像素对比（Pillow）：
  - `frozen-street`：diff mean RGB 0.70/0.65/0.74、>4 1.21%、>12 0.19%、>25 0.06%；亮度 64.15→64.26、R 标准差 56.1→56.1；分区亮度 顶 66.31→66.39 / 中 59.54→59.64 / 底 68.02→68.18（轻微提亮、无发灰/过曝）；
  - `frozen-city`：diff mean RGB 0.08/0.05/0.07、>4 0.108%、>12 0.044%、>25 0.014%；亮度 106.35→106.35、R 标准差 56.2→56.2；差分峰值在 6 个信标屏幕位置 `(494,96)/(968,158)/(1212,202)/(270,298)/(808,288)/(1482,238)` 均检出 >25 局部差（峰 26–49），全图亮度/对比零漂移；
  - `port`：diff mean RGB 0.24/0.23/0.24、>4 0.67%、>12 0.32%、>25 0.21%；亮度 88.68→88.69、R 标准差 67.9→67.9（含阶段 H 街区入镜差异）。
- 门禁：`tsc -b` 0 错、`eslint src` 0 error / 80 warning、`vitest` 22 文件 234 passed、`vite build` 通过、`npm run visual:baseline` 写入 15 张、`npm run visual:diff` 15/15 通过（全部距离 0）；`docs/视觉还原基线.md` frozen-city / frozen-street 行与已知差距 5 已同步。
- 剩余差距：排汽/信标为 sprite 粒子（非体积雾/体积光），街灯呼吸只作用于 3 盏局地点光，未接全屏体积雾、GodRays 仍禁用；本会话图片 Read 后端异常，动态效果以像素统计与 probe 验收，未逐帧人工看画面。

## 电影画面还原 · 阶段 J：回归指标增强与完整优化收尾（2026-12-18）

- `scripts/visual/diff.mjs` 增强（保持既有 CLI 参数 `--threshold` / `--update` / `--dir` / `--manifest` 与 15/15 通过语义兼容）：
  - 每张截图在原有 9×8 dHash 之外，用同一无头 Edge 页面的第二个 160×90 canvas 采样计算轻量辅助统计：平均亮度（Rec.709 加权 0–255）、对比度（亮度标准差）、平均饱和度（HSV S × 100）；
  - 基线升级为 `version: 2, algorithm: 'dhash64+lumaStats'`，每项保留 `dhash / width / height` 并追加 `stats: {luma, contrast, saturation}`；
  - 比对新增阈值 `--luma-tol=8` / `--contrast-tol=10` / `--sat-tol=10`（百分比）：dHash 距离超限或任一统计变化超限即记 `CHANGED` 并以退出码 1 失败；输出每张 `L±% C±% S±%` 与统计已检数量；旧版仅 dHash 基线无 stats 时自动跳过统计并提示可重跑 `npm run visual:baseline`。
- 验收：
  - v1 旧基线兼容：`npm run visual:diff` 15/15 通过、统计已检 0 张并打印升级提示；
  - `npm run visual:baseline` 写入 15 张 v2 基线后 `npm run visual:diff` 15/15 通过，全部 `L+0.0% C+0.0% S+0.0%`、统计已检 15 张；
  - 负向验证：临时把 `port` 基线亮度 ×1.2 → 输出 `port CHANGED 0 L-16.7% C+0.0% S+0.0%`、14/15、退出码 1（阈值生效），临时文件已删除。
- 最终门禁：`tsc -b` 0 错、`eslint src` 0 error / 80 warning、`vitest` 22 文件 234 passed、`vite build` 通过、`npm run visual:diff` 15/15 通过（dHash 全部 0，亮度/对比/饱和全部 0.0%）；`git status` 干净。
- 本轮完整优化（阶段 G–J）落地汇总：G 月面舱体 256² 可平铺微观法线/粗糙度 PBR（`a8cf7d1`）→ H 冰封街区残楼/冻车/公交站/信号灯/路侧道具细化 + 3 个新碰撞（`c1f460d`）→ I 街灯呼吸、24 个排汽 sprite、6 个远景信标（`5352c61`）→ J 视觉回归统计增强（本提交）。连同此前 C–F 本地提交（`ef55a9e`、`d5cb67c`、`35a49d0`、`902720b`），远端 `a3dbaf9` 之后共 8 个提交待推送，GitHub SSH 仍不可达（每次仅轻试 1 次并如实记录）。
- 剩余差距（未做项）：真实扫描/高模 GLB 资产、真实体积雾、图片/3D LUT 替换解析式调色、GodRays（WebView2 黑帧风险）、真实可进入室内与动态车流、逐张人工 Read 复核（本会话图片 Read 后端异常，全部以 Pillow 像素统计 + dHash/统计回归 + capture probe 验收）。

## 远端同步 · 阶段 K：GitHub API 同步通道（2026-12-18）

- 问题定位：本机 git 安装缺 `git-remote-https` 助手，HTTPS 推送直接报 `git: 'remote-https' is not a git command`；SSH 22 与 `ssh.github.com:443` 均长连超时/被重置。远端 `main` 自 `a3dbaf9` 起落后本地 8 个提交（阶段 C–J）。
- 解决路径：改用 GitHub Git Data API（`gh` CLI 已登录账号 `WangyiGer`，`https://github.com` 实测可达）按 blob → tree → commit → `PATCH /git/refs/heads/main` 推进远端；文件内容取自 `git cat-file blob HEAD:<path>` 的原始字节，逐个校验 `blob.sha === git rev-parse HEAD:<path>`，不一致直接失败。
- 同步结果：远端 `main` `a3dbaf9` → `1d86b73`（12 个文件，+1541 / −109，内容等价于本地 HEAD `dfcf370`）→ `140570b`（把 `PortEnvironment.tsx` 从 CRLF 归一为 LF，与仓库既有行尾一致）。复核：12 个文件远端 blob 与本地 HEAD blob **全部 MATCH，0 处差异**。
- 注意事项：API 生成的提交与本地 8 个提交**内容等价但 SHA 链不同**，因此本地 `github/main` 跟踪引用仍显示 `a3dbaf9`（本机无 remote-https，无法 fetch），属预期现象；后续以 git config `earthgame.synced-remote-ref` 为准。
- 可复用脚本：`scripts/sync/push-github-api.ps1`。默认基线取自 `git config earthgame.synced-local-ref`，同步“上次同步点 → HEAD”的差异，支持 `-BaseRef` / `-Message` / `-DryRun`，成功后自动回写 `earthgame.synced-local-ref` 与 `earthgame.synced-remote-ref`；删除文件以 tree entry `sha: null` 表达。
- 日常流程：先按常规 `git push github main` 轻试一次，失败即执行
  `pwsh -File scripts/sync/push-github-api.ps1 -Message "feat: ..."`，随后用 `gh api repos/WangyiGer/earthgame/contents/<path> --jq .sha` 与 `git rev-parse HEAD:<path>` 复核。

## 电影画面还原 · 阶段 L：贴地接触阴影与冰面轮胎痕（2026-12-18）

- 问题：此前车辆、公交站、信号灯杆、垃圾桶等道具都是“直接立在冰面上”，缺少接触阴影与车底暗部，近景有悬浮感。
- `src/three/FrozenDistrict.tsx`：
  - 新增 `GROUND_BLOBS`（本地街道坐标）+ `addGroundBlob()`，随 `addBlocks()` 重置清空；共 24 片：7 辆车按车型给足迹（轿车 2.12×4.62、厢车 2.42×5.78、公交 2.95×9.3，跟随 yaw；高架 2 辆落在桥面 `DECK_TOP + 0.03`）、公交站棚、站牌、2 根信号灯杆、2 个路名牌、配电箱、消防栓、2 只垃圾桶、2 组货箱、5 盏街灯。
  - 新增 `makeContactShadowTexture()`：128² 径向渐变（0.94 → 0）叠 64 个固定种子 `destination-out` 破边圆斑，让阴影边缘落在雪面上不规整；`makeTireTrackTexture()`：128×512，两条纵向胎痕（软边 + 每 7px 横向花纹段 + 64 条纵向拉丝），末端用 `destination-in` 上下淡出。
  - 新增 `GroundContact`：一个 `InstancedMesh` 承载 24 片阴影（`MeshBasicMaterial`、`#0f171d`、`opacity 0.6`、`depthWrite=false`、`polygonOffset -4`、`renderOrder 1`、`raycast=null`），另加 2 条 2.4×45.6m 胎痕薄片（`x = ±1.95`、`y = 0.029`、`opacity 0.62`）；贴图与材质在卸载时 dispose。合计 +3 draw call，无新依赖。
  - 车辆补“底盘暗箱”（轿车 1.5×0.3×3.6 @y0.33、厢车 1.8×0.34×4.6 @y0.36、公交 2.15×0.4×7.6 @y0.4），堵住车身与冰面之间的透光缝。
- 验收：
  - `frozen-street` 捕获 18.9s、`errors=0 warnings=0`；
  - Pillow 对比（before → after）：diff mean RGB 0.92/0.84/0.77、>4 3.42%、>12 1.65%、>25 0.92%；整图亮度 63.96 → 63.33（−0.98%）、亮度标准差 54.33 → 54.26（−0.13%）；分带亮度 450–600 −0.48%、600–750 −1.74%、750–900 −3.54%，呈“越靠地面越暗”，符合接触阴影预期，全图未被压暗（在 ±8% / ±5% 阈值内）。
  - 基线 v2 重写 15 张后 `npm run visual:diff` 15/15 通过（dHash 0、L/C/S 0.0%）。
- 门禁：`tsc -b` 0 错、`eslint src` 0 error / 80 warning（与阶段 J 一致，无新增）、`vitest` 22 文件 234 passed、`vite build` 通过。
- 剩余差距：阴影是 AO 近似（`MeshBasicMaterial` 不受光照/街灯影响，不随时间变化）、胎痕为静态贴片（无动态车辙），仍未引入真实 SSAO / 接触阴影后处理。

## 电影画面还原 · 阶段 M：多场景 3D 建模精细化升级（2026-12-18）

- **共享雕塑雪体与雪面 PBR**（新增 `src/three/snowGeometry.ts`）：
  - `makeSculptedSnowDriftGeo`：极坐标半球网格叠加迎风不对称风脊与边缘贴地裙摆（无尖锐折痕），取代港区、街区、极地隧道与远景城市中的「光滑椭圆球枕头」；
  - `makeSnowDomeCapGeo`：沿方位角起伏的波浪裙边雪帽，下缘收薄贴合穹顶曲率，取代 `SnowDome`（`src/three/portUegSnow.tsx`）此前水平伸出穹壁的 12 个球状「飞碟饼」；
  - `getSnowDetailMaps`：256² 无缝风蚀雪壳（sastrugi）法线 + 粗糙度贴图，挂载至 `portUegSnow.tsx`、`PortVegetation.tsx` 与 `polarStructures.tsx` 雪体材质。
- **港区地面、海堤与极地植被重构**（`src/three/EarthPortIsland.tsx`、`src/three/PortEnvironment.tsx`、`src/three/PortVegetation.tsx`）：
  - `build-ground-port` 由 `176×176` 方块改为半径 `PORT_RADIUS`（88 m）圆形铺装，与软墙半径及 `PortEnvironment` 整圈 360° 海堤（顶高 `1.04 m`，低于 `1.65 m` 眼高，消除方角探海与 `frozen-city` 天际线半腰遮挡）对齐；
  - `BERMS` 改为沿 `r = PORT_RADIUS - 1.6` 连续微叠的 36 段梯形断面雪堤（消除旧方框 1.72 m 拐角缺口）；`makeGrassGeometry` 升级为 5 叶弧形外倾耐寒枯芦簇（暗灰蓝根部渐变至霜尖）。
- **GLB 港区墙面风化去圆斑**（`src/three/portUegKit.tsx`）：`getGlbWeatherMaps` 移除正圆径向污斑与大圆点，改为低对比水平/竖向结构板缝、纵向拉伸水渍云斑与 0.6–1.6 px 细碎风蚀粒，消除 `elevator-base` 中机库/气闸白墙的圆坑观感。
- **冰封街区车辆与雪堆高模化**（`src/three/FrozenDistrict.tsx`）：在保持既有 15 个材质合并桶（不新增 draw call）与 16 个 OBB 碰撞的前提下，新增 `mergeBucket` 与 `makeProfileGeo`，把轿车/厢车/公交升级为楔形机盖 + 斜坡挡风玻璃与快背座舱 + 4 只真实圆柱轮胎与钢圈轮毂 + 双排气管/车顶双空调机组；`DRIFTS` 改用 `makeSculptedSnowDriftGeo` 贴地雪丘。
- **极地隧道与月面发射场工程建模修复**（`src/three/polar/polarStructures.tsx`、`src/three/rocket/LunaCargoDepot.tsx`、`src/three/LunarRocket.tsx`）：
  - 极地 `Tunnel` 补 3 道外拱肋与顶灯，隧道雪坡改为雕塑雪丘；
  - 修复 `LunaCargoDepot` 氦-3 低温罐体与顶盖/环箍 `0.40 m` 错位悬空缺陷，补三脚支腿、后部低温汇流总管、顶部泄压阀、液位框、钢托盘与捆扎钢带，并将刺眼 `emissiveIntensity` 从 `1.8` 收敛至 `0.85`；
  - `LunarRocket` 新增 `ServiceTowerMast`（`mergedBoxes` 单 draw call）：用 4 弦杆 + 8 层交叉斜撑格构桁架、3 层悬挑检修平台护栏及顶置避雷针取代原单根实心方柱。
- **验收**：`npx tsc -b` 0 错、`npx eslint src` 0 error / 80 warning、`npx vitest run --maxWorkers=1` 22 文件 234 passed、`npx vite build` 通过；无头捕获 `port / elevator-base / frozen-city / frozen-street / luna / polar` 均 `errors=0 warnings=0` 并人工 Read 复核；`npm run visual:baseline` 更新 15 张基线后 `npm run visual:diff` 15/15 通过（dHash 全部 0，L/C/S 0.0%）。

## 电影画面还原 · 阶段 N：电影级色彩分级 + 港区后期补齐 + Fresnel 伪体积光柱 + 近远双层风雪（2026-12-19）

> 对应 `docs/Gemini-下一轮优化计划-M-P.md` 的「阶段 M：电影级色彩分级与伪体积雾/光束」——因项目内「阶段 M」已被多场景建模精细化占用，顺延命名为阶段 N（后续该文档的 N/O/P 依次对应项目阶段 O/P/Q）。

- **最大发现：港区此前没有任何后期**。`PostFX.tsx` 的分支顺序为 showroom/nasa → station → polar → `if (view !== 'game') return null` → luna → earth；`view === 'port'`（`port / frozen-city / frozen-street / elevator-base` 四个预设）一直在 `return null` 处直接退出，没有 Bloom、没有调色、没有暗角、没有 ACES 合成。阶段 N 在 `return null` 之前新增 port 分支。
- **`src/three/PostFX.tsx`**：
  - 新增 `view === 'port'` 分支：`<EffectComposer multisampling={4}>` + `Bloom(luminanceThreshold 0.9 / luminanceSmoothing 0.2 / intensity 0.6 / mipmapBlur / radius 0.75)` + `HueSaturation(saturation -0.04)` + `BrightnessContrast(contrast 0.04 / brightness 0)` + `Vignette(offset 0.2 / darkness 0.24)` + `ChromaticAberration(offset 0.00042×0.00055 / radialModulation / modulationOffset 0.42，lowPerfEff 时让位)` + 共享 `FilmGradeEffect` + `ToneMapping(ACES_FILMIC)`。
  - `useFrame` 里新增 `portView` 档位：高 0.7 / 中 0.55 / 低 0.42（阻尼沿用到 `bloom.intensity`，高画质实际值 0.7）。
  - 调参记录（Pillow 对比 `.tmp/visual-before`）：首版 Bloom 阈值 0.82 / 基准 1.0 / `brightness -0.012` 时 `port` 亮度 −9.55%、`frozen-street` +11.10%（街灯大光晕+暖雾泛白）；`brightness +0.012` 在 postprocessing 线性空间是大幅抬暗部（`frozen-street` +20.48%）；最终把 `brightness` 归零、Bloom 提到 0.9 阈值/0.7 基准、并下调街灯光锥后收敛。
- **`src/three/effects/FilmGradeEffect.ts` v2**（仍单个 Effect，无新 pass / 无新依赖）：
  - 新增 uniform `contrast`（`FILM_GRADE.contrast = 0.16`）：按感知亮度 `ls = l/(1+l)` 做胶片 S 曲线，`curveGain = mix(1.0, mix(ls, smoothstep(ls), contrast)/max(ls,1e-4), smoothstep(0.0, 0.04, ls))`，结果夹在 `[0.5, 1.6]`，暗部略收、HDR 高光不压死；
  - 新增 uniform `grain`（`FILM_GRADE.grain = 0.03`）：屏幕空间固定哈希（`floor(uv * 1920×1080)`，不随帧抖动）静态胶片颗粒，暗部略强、亮部几乎不可见，兼作天空渐变的防色带。
- **`src/three/effects/volumetricBeam.ts`（新建）**：Fresnel 伪体积光束 ShaderMaterial 工厂 `createBeamMaterial(color, opacity, invert=false)` 与共享 `beamClock`：AdditiveBlending、`depthWrite false`、`DoubleSide`，顶点着色器兼容 `USE_INSTANCING`；片元 `core = smoothstep(0.0, 0.62, ndv)`（视线穿过光束中心最亮、轮廓软边消失）、`along = pow(mix(1-uv.y, uv.y, uInvert), 1.55)`（源端最亮沿程衰减）、两层沿光束向下滚动的 value-noise `flow = 0.78 + 0.16n1 + 0.06n2`、`alpha = uOpacity × 3.2 × core × along × flow`，`< 0.002` 丢弃。
- **`src/three/portUegKit.tsx`（SearchBeam）**：气闸泛光灯（2 处）、岗塔、通信塔、物流区的 5 道探照灯柱由 `MeshBasicMaterial` 平面圆柱换为 `createBeamMaterial(color, opacity)`（分段 16→20、`frustumCulled={false}`），调用点参数不变。
- **`src/three/FrozenDistrict.tsx`**：
  - 新增 `StreetLampBeams`：5 盏街灯灯头 `(x±2.3, 5.02, z)` 向下光锥（顶半径 0.05 收进灯头、底半径 2.0、高 4.9，`createBeamMaterial('#ffd9a0', 0.03, true)`，`uv.y=1` 为源端），单个 `InstancedMesh`（+1 draw call）。
  - `FrozenMist` 吹雪改近远两层：近层 `BLOW_NEAR_COUNT 170`、size 0.1 / opacity 0.72 / `#e6f1fa`、renderOrder 3（x ±4.0、y 0.12–5.3、z ±23.5）；远层 `BLOW_FAR_COUNT 330`、size 0.055 / opacity 0.42 / `#dbe8f4`、renderOrder 2（x ±9.2、y 0.3–8.5、z ±31，横向缓慢摆动回绕）；两层各自步进与回绕，共 500 粒（原 260 粒单层）。
- **验收**：
  - 门禁：`npx tsc -b` 0 错、`npx eslint src` 0 error / 80 warning（与阶段 M 一致）、`npx vitest run --maxWorkers=1` 22 文件 234 passed、`npx vite build` 通过。
  - 全量无头捕获 11 预设全部 `errors=0 warnings=0`（title 12.7s / luna 83.2s / earth 101.4s / ignition 80.6s / elevator 80.3s / elevator-base 21.0s / port 16.9s / frozen-city 19.6s / frozen-street 20.0s / station 106.3s / polar 22.4s）。
  - Pillow 对比（阶段 N 前备份 → 现图）：`port` 亮度 87.71 → 82.62（−5.80%）、对比 +2.49%；`elevator-base` 109.24 → 105.97（−2.99%）、对比 +2.90%；`frozen-city` 110.56 → 110.86（+0.26%）、对比 +6.41%；`frozen-street` 66.88 → 69.02（+3.20%）、对比 −1.12%；四张港区预设全部落在 ±8% / ±10% 阈值内并被人工 Read 复核（port：雪面/穹顶/光束层次更立体、暗角收敛；frozen-street：街灯暖光锥可见但不过曝、冷青夜色保留；frozen-city：太阳光晕与地标剪影对比更清晰；elevator-base：气闸白墙与天梯缆索逆光更通透）。
  - 其余 7 张受 `FilmGradeEffect` v2（S 曲线 + 颗粒）影响有 3–8% 的亮度/对比小幅变化（`station` 亮度 −8.1%、`earth-day` −6.3%、`ignition` −7.5% 等），已逐张 Read 复核无发灰/死黑；`visual:diff` 对旧基线报 `elevator-a`（dHash 33）与 `elevator-b`（dHash 13）为捕获时序抖动（电梯过场按相机半径 ≥12 / ≥24 触发，SwiftShader 帧率波动导致抓到的过场阶段不同，HUD 与地球远景随之变化，非阶段 N 代码引起）。
  - `npm run visual:baseline` 重写 15 张基线（dHash64 + 亮度/对比/饱和统计）后 `npm run visual:diff` 15/15 通过（dHash 0、L/C/S 0.0%）。
- **剩余差距**：光束仍为解析 Fresnel 近似（无真实体积散射/阴影遮挡，光束不被建筑截断）；胶片颗粒为静态屏幕哈希（不随帧换种子，仅防色带/轻微质感）；港区 Bloom 为单阈值 mipmapBlur（无 HDR 阈值分层/无镜头污渍）；港区仍未挂 N8AO 接触阴影（port 分支有意保持轻量，等真机帧率实测后再评估）；`StreetLampBeams` 仅 5 盏近街街灯，远端街区灯未接入光锥。

## 空间站精修 · 阶段 O：站内视觉/光照/陈设/HUD 一轮精修（2026-12-19）

> 触发：试玩后用户点名「重新对空间站精心一个优化」。流程：多机位无头巡检（`?nolock=1` → 开始远征 → `setView('station')` → `KeyV` 进 WALK，无头 Edge D3D11 硬件渲染）→ 问题清单 → 精修 → 四道门禁 → 无头复测 → 视觉基线 → 文档。

- **模型克隆修复（`src/three/ModelWrapper.tsx`）**：`gltf.scene.clone(true)` → `SkeletonUtils.clone`。带蒙皮的 GLB 人物（工人）克隆后 SkinnedMesh 绑定丢失，会按原始世界坐标/比例渲染成约 1.6 m 的「巨人」；修复后气闸走廊/连接走道里的工人约 0.27 m，比例正常（`r03` 机厅/工人实拍确认）。
- **到站/行走 HUD 收敛**：
  - `src/ui/StationUI.tsx`：到站横幅 `top-6` → `top-[52px]` 避开顶部「行走 WALK」徽标，入场动画 duration 7 s 后淡出；底部提示改为 `DRAG TO LOOK · SCROLL TO ZOOM · 按 V 进入行走`，且只在 `cameraMode !== 'WALK'` 时渲染。
  - `src/ui/PlayerHUD.tsx`：`view === 'station' && cameraMode !== 'WALK'` 时整体返回 `null`（俯瞰到站不再叠出 `FPS_ACTIVE · FIRST PERSON / B 建造 · F 挖掘`）；station 键位提示改为 `WASD 移动 · 鼠标观察 · E 交互 · V / ESC 返回俯瞰`。
  - `src/ui/HoloPanel.tsx`：资源数值 `Math.round(n*10)/10`（氦-3 显示 10.7 而非 11.154999…）；设施概览改为「地球基地设施：N 座 ｜ 月球基地设施：M 座」。
  - `src/game/stationLayout.ts` 新增 `STATION_NAV`（全息台 / 月球穿梭机·舱门 的导航坐标与标签）。
  - 新建 `src/ui/StationBearingHUD.tsx`（`data-testid="station-bearing-hud"`，读取 `walkPoseBus`，仅 `cameraMode==='WALK' && view==='station'` 显示）：两行方位——轨道管理台·全息台 / 月球穿梭机·舱门，含距离与八向方位；`WalkReticle.tsx` 挂载；`ShipBearingHUD` 的条件由 `planet==='luna'` 改为 `planet==='luna' && view!=='station'`（站内不再叠飞船方位）。
  - `src/ui/WalkTutorial.tsx`：按视图（luna/earth/station/port）分表重写键位行（station：`E 交互 · 开门 · 全息台`；port 补 `Shift 疾行`）；宽度 `min(360px,…)` → `min(520px, calc(100vw-32px))`，改 `flex flex-wrap gap-x-5 gap-y-2` 并去掉 `truncate`/`min-w-0 flex-1`，提示文字不再被截断。
- **红色「熔岩星球」真相与修复（`src/three/StationInterior.tsx`）**：逐材质隐藏定位到 `SM_StationInterior_WarningHazard` 网格（几何包围球半径 40.9）带有一圈**外筒外包皮**（橙红带黑点曲面，r>7.16），未参与舷窗裁切，从 45° 舷窗望出去占满画面。着色器补丁新增 `hazardCut = mat.name === 'STA_WarningHazard'`，片元 `if (winR > 7.16) discard;`（站内警示条 r<7.1 保留）。复测 `r11-ring-45-outward` 已是干净星空；`r23-285` 窗外蓝色冰冻地球 + 云保持正常。
- **医疗·货舱重写（`src/three/station/MedicalCargoBay.tsx`）**：旧版 54 行占位坐标漏加 `STATION_RING.cx`，整组漂浮在 r≈7.98 的「MED+BAY 医疗·货舱·105」牌。新版：`MEDCARGO_ANGLE` 105 → **102.3**（97.6°…106.8° 楔形中线，避让 EMU 龛与控制舱外壳）；`BAY_R=5.5`；背板 `RBox [0.92,1.8,0.04]` + 顶部橙饰条 + 踢脚 + 青绿灯条 ×2；**诊断舱**（0.46×0.82×0.42 磨砂暖白 + 基座 + 观察窗 glowGlass + 青绿十字树脂灯标 + 顶部橙饰条）；**器械柜**（0.3×1.12×0.32 + 三层抽屉面 + 拉手 + 顶部 teal 状态条）；**货箱 ×3**（橙箱 + 叠放暖白箱/橙盖 + softGrey 小箱）；**服务臂**挂背板左上；3 块 teal 地面导视；挂墙铭牌「医疗·货舱 · 105」；两盏 pointLight（teal `#a9e4ee` 0.42/d2.4；暖白 `#ffe2b8` 0.95/d2.6，位于展品前方 local z=+0.2 填平上方白箱投影，修复橙箱正面读成半截黑块）；货箱材质由 `frosted` 默认 metal 0.35/env 0.5 改为 `paint()`（metalness 0.06 / roughness 0.55 / envMapIntensity 1.25，N8AO 接触 AO 近地不再把箱体压黑）；碰撞注册 OBB `station-medcargo`（r 6.45，hw 0.5 / hd 0.55，`rot=faceCenterYaw(102.3)`）。
- **餐饮区 / 休眠舱区（`src/three/station/StationQuarters.tsx`）**：`DINING_R` 5.5 → **5.92**（外移贴壁，留出 r 4.05–4.55 内侧通行带）、`DINING_HW=0.92`、`DINING_HD=0.94`、`SLEEP_R=6.55`；DiningNook 注册 OBB `station-dining-nook`（r 0.85 兜底）、SleepBay 注册圆 `station-sleep-bay` r 0.42；吊灯吊线由 0.5 m 短线改 0.96 m 接到天花（中心 y 1.81）；GALLEY / SLEEP-01 铭牌由漂浮板改为贴背板（带 `RBox` 底托）；条凳座面橙 → `warmWhite`（rough 0.6）+ 前沿橙饰条 [1.5,0.016,0.02] y 0.425。碰撞探针：diningCenter ✓ blocked / diningInnerLane ✓ free / diningOuterLane blocked / sleepCenter blocked / sleepInnerLane free / medCenter blocked / medInnerLane free / ring45Free blocked / colliders 20。
- **机柜/装具去青蓝像素（`src/three/StationOutfitting.tsx`）**：`makeRackFrontTexture` 全面改冷钢灰（渐变 `#c3cad1→#aab3bb`、框 `#7f8992`、抽屉 `#cfd5db/#8e98a1`、拉手 `#79838c`、格栅 `#6f7982`、标签底 `#b9c1c8` + 低饱和橙 `#b8632f`、状态灯 `#d9a84a`、小屏底 `#101c26` + 暖白读数 `#d8b676`，去掉青蓝像素）；`RackWalls` 侧材 `#d6d1c7` → `#9aa4ad`（metal .42/rough .52）；`BAG_PALETTE` 改中性 7 灰 + 1 橙（`#c7cbd0 #b4bbc2 #d4d7da #9ca5ad #8e99a2 #c7cbd0 #b4bbc2 #b8632f`）、`StowageBags` 密度 0.46 → 0.3、尺寸收敛。
- **MOSS 机房（`src/three/station/MossCoreBay.tsx`）**：背景墙 `ASTRO.navy` → `#16283b`；点阵墙 emissive 3.3 → 1.9（呼吸 1.8±0.25）；柱阵 `#1a2530` → `#2b3b49`；红树脂光带/光管 3.2 → 1.7；格栅地板 `#24394e` + `makeGrilleTexture`（底 `#1c2e40` / 缝 `#0b1420` / 棱 `#2e4459`）；红警示轨 emissive 0.7 → 0.42、门槛警示条 0.45 → 0.3；新增低位冷蓝 pointLight `#6f9ac0` 0.36/d1.9；整体由「近黑 + 刺眼红光」变为可读的蓝灰机房底色 + 柔和红警示。
- **月球穿梭机舱门（环廊西端 180°）**：
  - 诊断：GLB 在 180° 本身就是一处大敞开（隔离 `STA_WhiteArmor` 实拍：|z|≲1.8 全高无壁），旧 `InteractionDoor` 只是悬在星空前的灰板；且复测机位 `cx-5` 落在 180° 立柱内部（柱 r 4.8…6.3），此前 r50「黑柱 + 两团红斑」是机位位于柱内的伪影。
  - `src/three/InteractionDoor.tsx`：新增可选 `leafMetalness / leafRoughness / lightColor`（默认值不变，港区不受影响；站内门传 0.35 / 0.45 / 暖白灯色，门叶不再压成黑板、灯条仍保持橙色）；门叶 `envMapIntensity 0.9`。
  - `src/three/StationInterior.tsx`：新增全高「月港闸墙」bulkhead —— 暖白主墙板 `RBox [0.12, 2.26, 4.7]` @(-14.87, 1.23, 0) + 灰钢踢脚 [0.16,0.24,4.7] + 深钢顶收边 [0.16,0.1,4.74] + 两侧加强肋 [0.17,1.94,0.1] @z±1.12（肋面嵌青色树脂灯条 [0.02,0.9,0.09]）+ 检修盖板 [0.035,0.34,0.56] @z±1.72；保留门套灰钢立柱/门楣（门楣改 [0.1,0.12,1.44] @y1.0）、短距暖白灯 (-13.85,1.12,0) 0.75/d2.8、门牌 `RouteDoorSign`（y 1.32, rotY π/2）。
  - 地球电梯门（`station-earth`）：同步换新门叶参数；新增两侧青色呼梯灯条 [0.022,0.46,0.03] @ (3.49, 0.55, ±0.74) + 门前暖白点光 (3.0, 1.05, 0) 0.5/d2.4。
- **相伴修正（`src/three/stationInteriorDressing.tsx`）**：`StationWindowISS` 姊妹站 scale 0.11 → 0.072、轨道 110 → 150、y 9 → 10.5、转速 0.008 → 0.006、`ArkUpgrade` scale 1.1 → 0.72（注：它不是红球元凶，红球真凶见上 `hazardCut`）；`HallDressing` 条凳座面 honey → `warmWhite`（rough 0.62）、靠背 teal → `#6f7a84`、储物柜门 `#fbf7ef` → `#d3d8dd`、地面导视 opacity 0.5 → 0.32。
- **无头复测（`.tmp/st-recheck.mjs`，无头 Edge `--use-angle=d3d11` 硬件 GPU，RTX 5060 D3D11）**：
  - 25 张机位截图（r00 到站俯瞰 → r01…r24 各区 → r33 全息面板 → r40 泊位舱 → r50 月门 → r60 中庭仰视）；`errors=[]`；`fps≈63`；`calls 911 / triangles 292873 / geometries 857 / textures 213`。
  - HUD 文本探针：到站 ORBIT 正文无 `FPS_ACTIVE`；WALK 正文含 `STATION BEARING / NAVIGATOR / DOCKING BAY / 轨道管理台 · 全息台 15.4 m 左前方 / 月球穿梭机 · 舱门 17.1 m 正前方`；全息面板 `氦-3 10.2`、`地球基地设施：0 座 | 月球基地设施：4 座`；气闸提示 `E开启气闸门 (按 E 交互)`；月门提示（外道 r=6.6 机位）`E开启月球飞船舱门 (按 E 交互)`。
- **验收**：`npx tsc -b` 0 错；`npx eslint src` 0 error / 80 warning（与阶段 M/N 一致）；`npx vitest run --maxWorkers=1` 22 文件 234 passed；`npx vite build` 通过（14.15 s）；`node scripts/visual/capture.mjs station` 1 张 `errors=0 warnings=0`（124.4 s，SwiftShader）；`npm run visual:baseline` 重写 15 张基线后 `npm run visual:diff` 15/15 通过（dHash 全 0，L/C/S 0.0%）。
- **剩余差距**：月港闸墙为纯 RBox 拼装（无着色器分格缝/面板细化）；全息台按 E 仍按 M3 P13b 设计退回 ORBIT；医疗舱服务臂造型较简单；MOSS 点阵墙为平面假象无真正粒子流动；站内未见针对新 HUD 的单测（`src/game/__tests__` 无 station UI 用例）。上轮试玩遗留的港区问题（发射时序不自动结束、控制台按 E 看不到火箭升空、月面开局红色警报、HUD 重影、港区白墙过曝黑方块）不在本轮范围，未改动。

## 空间站精修 · 阶段 P：站外对接链 + 站内遗留项清零（2026-12-19）

> 触发：用户「站内站外都进行一个优化」——把阶段 O 遗留的站内小项清零，同时首次走真实发射流程（`startRocket('luna-station')` → 座舱 → 按 E 自动交会 → 102 m 对接 → 过场）逐机位检查站外表现。

- **站外白屏根因（几何占屏 + Torus 朝向错误）**：
  - 旧 v4 模型把对接锥/颈筒/法兰盘伸到 `z≈1.27`，而 `ApproachTarget` 的 `V3_MODEL_SCALE≈168.4` 令其等效直径达 ~1000 游戏单位，相对 105 m 长飞船是一堵占满画面的白墙。**重做 `src/three/models/NavigatorStationModel.tsx` 对接段为细长对接尖塔**（+Z 最大 `DOCK_Z=1.285`）：中央舱端盖（z0.655）上叠同心环肋 tori（r0.3 深色 / r0.52 钢 / r0.7 橙）+ 8 条辐向肋 `hubFaceRibs`（instanced box）@r0.42 + 12 颗端面灯 `hubFaceLights`（instanced basic，r0.6）；尖塔为基锥 `[0.07,0.18,0.14]@z0.73` → 中锥 `[0.03,0.07,0.22]@z0.91` → 颈筒 `[0.014,0.03,0.18]@z1.11`，其间套 r0.2/r0.078/r0.034/r0.02 四道大小环（深钢/橙交替）+ 4 根斜撑；端口为颈箍 + 法兰 + 舱门盘 r0.0076 + 目标灯环 torus（emissive `#7fe9ff` 1.4，`toneMapped=false`）@`DOCK_Z+0.0004`；`petals` 缩至 `[0.005,0.0016,0.0012]@r0.0062`、`dockLights` 缩至 `[0.0016,0.0016,0.0009]@r0.0084`（1 模型单位≈168 游戏单位，对接口径 ≈22 m）。
  - **关键 bug**：模型里 11 个 `torusGeometry` 被加了 `rotation={[Math.PI/2,0,0]}`；three 的 torus 原生就在 XY 平面（轴 Z），被翻成躺在 XZ 平面 → 从正面看是横贯中央舱的「橙色直杆」、对接机位里是「橙色巨墙」。已全部去掉该旋转（`ApproachTarget.tsx` 新建锁紧环 torus 同样不旋转）。
- **`src/three/rocket/ApproachTarget.tsx` 对接港重做为飞船尺度**：`dock-port-structure` 由 r14 大环 + 8 块 6×5 大方块 + `pointLight 5000` 改为 torus r1.4/tube 0.075 @z0.16 + 8 块锁紧座 `[0.36,0.3,0.52]@r1.46` + 8 根辐向梁 `[0.5,0.07,0.1]@r1.2` + 4 根液压筒 r0.055 h0.42@r1.72 + `pointLight intensity 14 distance 30 decay 1.8` @`[0,0,1.8]` `#d8e6ff` + 4 颗橙色 `BlinkDot` @r1.46 z0.42；`dock-port-lights` 组 z 改 `DOCK_FACE_Z+0.06`；站体组内 key/rim 光 0.78/0.26 → 0.62/0.22。过曝彻底消除。
- **`src/three/LunarRocket.tsx`**：`roll` 阻尼条件扩为 `ROCKET_APPROACH || ROCKET_DOCKING || SCENE_TRANSITION` 并调整 `rotation.z/x` 赋值顺序。曾试「交会对姿」给 rig 加 `Quaternion.setFromUnitVectors(Ŷ, COCKPIT_LOOK)`，实测探针证明无效（空间站是 rig 子节点，相对姿态不变，仅画面滚转 105°），已完整回退。**遗留说明**：火箭竖直（+Y 鼻锥）与站体轴向约 105° 错位是座舱侧窗设计的固有结果，未改。
- **站内第二轮（阶段 O 遗留项清零）**：
  - `src/three/PostFX.tsx`：站内 N8AO `aoRadius 2.05→1.3`、`intensity 2.45→1.8`——医疗橙箱底部被接触 AO 压出的噪点黑带基本消失（r21b 近景干净，r21 远景仅剩底边细锯齿）。
  - `src/three/station/MossCoreBay.tsx`：新增 26 颗上浮红色微尘 `Points`（`#ff7a62` size0.02 additive `toneMapped=false`，`moteGeo` 走 `useDisposeOnUnmount`）+ 上下扫描光条 `moss-scan`（plane `[1.5,0.024]@[0,1.2,-1.312]`，y 0.82↔2.07 周期≈7 s）；`useFrame((state, delta)` 驱动 emissive 呼吸、扫描条 opacity 0.26–0.46、微尘 +y 循环。
  - `src/three/station/MedicalCargoBay.tsx`：`ServiceArm` 重做——壁挂座+2 螺栓帽、肩球关节 r0.036、斜置上臂、肘球+橙 torus 箍、前臂、腕环 torus、青绿树脂工具头+镜头、navy 线缆。
  - `src/three/StationInterior.tsx`：月港闸墙 `luna-bulkhead` 补分格缝（2 条横向 RBox `[0.012,0.018,4.5]` @x−14.804 y=0.82/1.74、每侧 1 条竖向缝 @z±1.3）+ 5 条通风格栅 `[0.014,0.022,0.3]@z±2.12`，避让加强肋 z±1.12 与检修盖板 z1.44–2.0。
  - 纯函数抽离与测试：新建 `src/game/stationNav.ts`（`stationBearing / bearingSector / formatBearingDistance`），`src/ui/StationBearingHUD.tsx` 改为引用；新建 `src/game/__tests__/stationNav.test.ts`（8 tests：正前/右/左/后、朝向旋转、扇区边界 0.34/0.36/1.19/1.21/2.19/2.21、距离格式化 3.456→`3.5` / 999.4→`>999`、`STATION_NAV` 三锚点字段与距离有限性）。
- **无头复测（真实发射流程 `.tmp/st-outside-real.mjs`，无头 Edge `--use-angle=d3d11` 硬件 GPU）**：`errors=[]`；`r00-cockpit-12km` 正向巨轮（轮环 24 段白甲模块 + 深色外轨 + 橙条 + 辐条 + 中央舱同心环 + 舷窗灯），`r01`(8.7 km) 巨轮压在地球上，`r03`(2.74 km)/`r04`(1.38 km) 中央舱盘同心环 + 辐向肋 + 尖塔，`r06`(362 m) 环格栅 + 橙环 + 发光靶心，`r07`(180 m) 锁紧环 + 8 锁紧座 + 瓣 + 导引灯，`r08`(102 m) 同心对接靶，`r12/r13/r14` 对接机位火箭 + 对接塔 + 地球清晰，`r15` 白色 SCENE TRANSFER 过场。站内 `.tmp/st-recheck.mjs` 25 张复测：`errors=[]`，r10 环廊内望、r21/r21b 医疗舱、r24 MOSS、r50 月门（0.7 m 贴近，闸墙分格缝未入画、按几何复核）正常。
- **验收**：`npx tsc -b` 0 错；`npx eslint src` 0 error / 80 warning；`npx vitest run --maxWorkers=1` **23 文件 242 passed**；`npx vite build` 通过；`node scripts/visual/capture.mjs station` 1 张 `errors=0 warnings=0`（118.9 s，SwiftShader）；`npm run visual:baseline` 重写 15 张基线后 `npm run visual:diff` 15/15 通过（dHash 全 0，L/C/S 0.0%）。
- **剩余差距**：对接镜头中火箭与站体约 105° 姿态错位为座舱侧窗设计固有（rig 旋转方案已验证无效）；月港闸墙分格缝无独立远景截图；`LunaRocket.tsx` 为并存旧件（无引用）未清理；上轮试玩遗留的港区问题（发射时序不自动结束、控制台按 E 看不到火箭升空、月面开局红色警报、HUD 重影、港区白墙过曝黑方块）仍不在本轮范围。

## 建模展示馆 · 阶段 Q：Blender 无头管线 + 第三个展示空间（2026-12-19）

> 触发：用户「别人做的建模都那么好 为什么你做的那么差」→「看看别人用的什么工具或skill 你也进行效仿」→「可以再额外做出来一个建模展示的空间」。前半程调研并装上 Blender 5.3 + EL4CTEO/blender-skills（28 skills / 45 headless tools，CLI 工具见 `.claude/skills/blender-*`）；本轮把「亲手建模」的 5 件硬表面展品与独立的建模展示馆（`view='gallery'`）接进游戏。

- **Blender 资产管线（脚本入库：`scripts/blender/gallery_model.py` + `build_gallery_assets.py`）**：
  - `gallery_model.py -- <assetId> <out.blend>`：Blender 5.3 内用 bpy/bmesh 建原始几何（`add_cyl/add_torus/add_box/add_sphere/uv_smart/make_spun_bell/add_emissive`，结尾统一平滑着色并打印 `@@JSON@@`）。展品：`docking-collar` 对接环（64 段主环 + 布尔内孔 r0.55 + 8 锁耳 + 16 螺栓）、`engine-nozzle` 主引擎喷口（bmesh `spin` 72 段钟形喷管 壁厚 0.035 + 喉环 + 3 道加强箍 torus + 12 喉部螺栓 + 双向耳轴）、`he3-cryo-tank` 氦-3 低温储罐（罐体 + 上下球冠 + 3 道箍带 + 3 支腿 + 基座 + 颈筒/阀体/手轮/双侧法兰管路）、`habitat-module` 月面居住舱（横卧圆柱 + 2 半球端盖 + 4 道结构肋 + 顶部出入舱口带手轮 + 3 扇镀膜舷窗 + 滑橇 + 4 组支撑桁架 + 桅杆）、`nav-beacon` 导航信标塔（八边基座 + 3 支腿 + 平台 + 桅杆 + 3 环 + 3 撑杆 + 上下囚笼环 + 自发光灯芯 `G_BeaconLamp` strength 7 + 4 顶针 + 铜质塔冠）。
  - `build_gallery_assets.py [assetId…]`：host Python 驱动 runner（`run_in_blender.py`）逐组 `apply_stack`（midpoly 倒角 + 加权法线；不同组可配不同 `width/segments/cutters`）→ 逐组 `build_pbr_material`（titanium / copper / iron / aluminum / paint / chrome 预设 + `--color` 覆盖；`extras` 保留自发光灯芯）→ `qa_check --profile game` → `export_asset --preset web` 输出到 `public/models/gallery/<id>.glb`。中间 `.blend` 与 `gallery-assets-report.json` 在 `.tmp/blender-gallery/work/`。
  - **踩坑记录**：tori（管径 0.026–0.03）与小半径螺栓不能进 0.012–0.018 宽的倒角堆栈，Bevel 的 clamp-overlap 会压成退化面 / zero-area UV（首轮 4/5 件 QA 报错）；改为 tori/球冠不进堆栈（仅平滑着色），螺栓/管件单独 0.003–0.006 细倒角组；bmesh 自建 `NozzleBell` 必须 `uv_smart` 否则无 UV；QA 的 floating/detached 检查要求每个网格岛与它岛接触（±tol）——调整耳轴/手轮/舱口手轮 z 位置、支腿加长穿透基座后全部消除。
  - **最终全量结果（5/5 QA 通过、export 成功，合计 45,732 tris）**：

    | 展品 id | GLB | tris | verts | 材质 | 体积 |
    | --- | --- | ---: | ---: | ---: | ---: |
    | `docking-collar` | `docking-collar.glb` | 4,912 | 2,504 | 2 | 116.3 KB |
    | `engine-nozzle` | `engine-nozzle.glb` | 11,348 | 5,704 | 3 | 178.7 KB |
    | `he3-cryo-tank` | `he3-cryo-tank.glb` | 10,408 | 5,236 | 3 | 167.0 KB |
    | `habitat-module` | `habitat-module.glb` | 12,688 | 6,380 | 4 | 191.5 KB |
    | `nav-beacon` | `nav-beacon.glb` | 6,376 | 3,222 | 3 | 118.0 KB |

- **展示馆 3D 场景（`src/three/ModelGallery.tsx` + `src/three/gallery-assets.ts`）**：环形展台阵列（半径 5.5 / 5 座圆台 / 中腰饰环 / 台面发光环 / 台脚光晕环）——`assetId` 变化时展台环阻尼旋转（最短角路径，避免 4→0 倒转 288°）把选中件送到正前方 +Z；选中展品自转 + `LightCone`（主色）+ 近距暖白点光，其余 4 件压暗待机；每件 GLB 走 `SkeletonUtils.clone` + 运行时 Box3 归一化（最长边 targetSize 3.1–3.7，底部落台面，`onMeasure` 回传高度定标签），保留 Blender PBR 预设（金属度默认 1.0、`M_HabPaint` clearcoat 1、`G_BeaconLamp` emissive strength 7）只抬 `envMapIntensity 1.25`（**不套** `enhanceModelMaterials`，它会把金属度 >0.55 压到 0.4）；`StudioEnvironment intensity 0.62` IBL + 暖白主光 2.3（castShadow 2048/±9）/青轮廓光 1.15/顶青蓝 30/暖补 8/深蓝 9 + `Stars`；大厅 r15.5 深色圆盘 + r12.9 暗金包边 + 三道同心全息环 + 逆时针扫描弧 + `mergedBoxes` 合并 48 根地标刻度与 10 段放射肋 + 中央枢纽（矮台/金环/双徽环）；名称标签为 Canvas 纹理 sprite（选中 3.1×0.775 renderOrder 20 不透明 / 未选中 2.45×0.6125 renderOrder 10 半透明，`depthTest=false`）。chunk 加载时 `useGLTF.preload` 预取 5 件（合计 < 0.8 MB）。
- **UI 与入口（`src/ui/GalleryUI.tsx` 等）**：顶栏「BLENDER ATELIER · 建模展示馆 / 手工硬表面建模 · Blender 5.3 无头管线」+ 互跳按钮（建筑展示间 / NASA 资产 / 返回游戏）；右侧展品目录（编号 / 中英文名 / 主色圆点 / 三角面数，底部注明管线链路）；底部说明条（名称 / desc / 用途 / 工艺 / `tris · verts · 材质数 · GLB KB · QA 通过`）+ 上/下一个 + 键盘 ← → 切换。入口：`TopBar` HUD 工具区新增「建模」、`StartScreen` 新增「建模展示 5」、`ShowroomUI` 新增「◈ 建模展示馆」、`NasaShowroomUI` 新增「✦ 建模展示馆」；深链 `?view=gallery&asset=<id>`（`App.tsx` 懒加载 `ModelGallery` + `galleryAssetId` state）。
- **路由/状态机接线**：`src/game/viewTypes.ts` 的 `View` 加 `'gallery'`；`viewMachine.ts` 的 `canEnterWalk`（`view==='gallery'` 恒 false）与 `allowsCameraToggle`（排除 gallery）拒绝行走切换，`PLAYER_MODE_VIEWS` / `FPS_ON_ENTER_VIEWS` 不变（观察视图：`playerMode=false`、不重置 `gameState`）；`src/ui/CameraModeLayer.tsx` V 键监听与渲染（`view==='polar'||'gallery'` 返回 null）双排除；`src/three/PostFX.tsx` 新增 gallery 分支（N8AO 1.8/2.0 + Bloom 0.86/1.0 + BrightnessContrast(-0.012,0.15) + CA（lowPerf 让位）+ Vignette 0.22/0.34 + ACES，不挂 5.65m 景深）；`src/game/__tests__/viewMachine.test.ts` 增加 gallery 观察视图 / 拒绝 enterWalk / allowsCameraToggle=false 断言。
- **无头验证**：
  - 功能链（`.tmp/gallery-nav.mjs`，无头 Edge `--use-angle=d3d11` 硬件 GPU）：深链 `?view=gallery&asset=nav-beacon` → active 05、`view=gallery / playerMode=false`；`ArrowLeft` → 04 月面居住舱；「NASA 资产」→ `view=nasa`（含建模展示馆按钮）→ 点回 `view=gallery`（保持 04）→「返回游戏」→ `view=game`；`showroom` 也有建模展示馆按钮并可进入；gallery 下按 `V`：`cameraMode` 保持 ORBIT 且无 `camera-walk-toggle` 按钮；`errors=[]`。
  - 截图（`.tmp/gallery-shot.mjs`）：5 件展品逐一点击切换后各截图（`.tmp/gallery-shots/01-collar.png` … `05-beacon.png`），目录 active 文本正确，`errors=[]`；`window.__r3info()` = `calls 340 / triangles 112655 / geometries 155 / textures 43`。
  - 视觉回归：`scripts/visual/capture.mjs` 新增 `gallery` 预设（`/?view=gallery&capture=1`，等 24 s）→ `node scripts/visual/capture.mjs gallery` `ok shots=1 errors=0 warnings=0 (27.4s)`；`npm run visual:baseline` 重写 16 张基线后 `npm run visual:diff` **16/16 通过**（dHash 全 0，L/C/S 0.0%）。
- **验收**：`npx tsc -b` 0 错；`npx eslint src` 0 error / 80 warning；`npx vitest run --maxWorkers=1` **23 文件 244 passed**（+2：gallery 观察视图参数化 + 拒绝 enterWalk/gallery 单测）；`npx vite build` 通过（7.17 s）。新增/改动脚本：`scripts/blender/gallery_model.py`、`scripts/blender/build_gallery_assets.py`、`public/models/gallery/*.glb`（5 件）、`src/three/gallery-assets.ts`、`src/three/ModelGallery.tsx`、`src/ui/GalleryUI.tsx`、`scripts/visual/capture.mjs`、`scripts/visual/baseline-hashes.json`。
- **剩余差距**：展品为 5 件中小型硬表面资产（单件 4.9k–12.7k tris，未走高模烘焙法线 / 贴图级磨损，金属材质靠 IBL + 三灯布光）；尚未接入游戏内实际建筑/舱段替换（仍只作展示馆展品）；展示馆没有独立单测（仅 viewMachine 覆盖状态机侧）；`ModelGallery` 的 5 件 GLB 一次性全部挂载（合计 45,732 tris / < 0.8 MB，未做按选中懒加载 LOD）；`?view=gallery` 首次进入依赖 dev server 已扫描 `public/models/gallery/`（Vite 启动后新增的 public 文件需重启 dev server 才能被 `checkPublicFile` 识别）。

## 建模展示馆 · 阶段 R：展台点击选中 + 自动巡展 + 数字键直达 + 展品微表面细节（2026-12-19）

> 触发：阶段 Q 交付后用户「继续」。针对阶段 Q「剩余差距」先做低风险高感知的三项：交互（点击选中 / 自动巡展 / 1–5 直达）与材质微细节，不改动展品 GLB 与游戏内既有资产。

- **展品微表面细节（`src/three/ModelGallery.tsx` + `gallery-assets.ts`）**：`GalleryModel` 材质遍历新增 `normalScale?: number`（`GalleryAsset` 可选字段，默认 0.10）：`collar 0.12 / nozzle 0.16 / tank 0.12 / habitat 0.06 / beacon 0.10`；对非自发光、无 `normalMap`、带 UV 的 `MeshStandardMaterial` 挂共享 `getDetailNormalTexture()`（256² 周期噪声无缝法线）并设 `normalScale`——保留 Blender PBR 预设（金属度默认 1.0 / `M_HabPaint` clearcoat 1 / `M_HabGlass` rough 0.08 / 铜钛铝预设），自发光 `G_BeaconLamp`（`emissive.r+g+b > 0.01`）跳过。仍不套 `enhanceModelMaterials`。
- **展台点击选中（`ModelGallery.tsx`）**：`ModelGallery({ assetId, onChange? })`，`App.tsx` 传 `onChange={setGalleryAssetId}`；`Exhibit` 整组挂 R3F `onClick`（`e.stopPropagation()` + `isSceneClickAllowed()` 拖拽守卫——OrbitControls 拖拽超过 6px 不误选）、`onPointerOver/Out`（hover 状态：`document.body.style.cursor='pointer'` + 中腰 torus 改展品主色 `emissiveIntensity 0.6` + 台面发光环 opacity 0.42 + 台脚光晕 0.28；卸载时复位指针）；group 命名 `gallery-exhibit-<id>` 供验收脚本定位投影。
- **UI 增强（`src/ui/GalleryUI.tsx`）**：顶栏新增「▶ 自动巡展 / ⏸ 停止巡展」按钮（`auto` 状态，开启后 `setTimeout 4500` 轮换到下一件，随 `idx` 变化自动续下一轮；手动点击目录/展台/方向键/数字键即时接管）；键盘 1–5 直达对应展品（与 ← → 并存）；顶栏副标题提示改为 `CLICK EXHIBIT / KEYS 1–5 · DRAG TO ORBIT · SCROLL TO ZOOM`；目录条目 `title` 标注「按 N 直达 · 点击展台也可选中」。
- **无头交互验证（`.tmp/gallery-interact.mjs`，无头 Edge `--use-angle=d3d11` 硬件 GPU）**：初始 active=01 对接环组件；鼠标移到未选中展台（`__r3scene.getObjectByName('gallery-exhibit-engine-nozzle')` 世界坐标投影 → 1158,586）`document.body.style.cursor=pointer`；点击 → active=02 主引擎喷口；按 `3` → active=03 氦-3 低温储罐；在居住舱展台上按住拖动 140px → active 仍为 03（不误选）；拖后按新投影 (1018,490) 点击 → active=04 月面居住舱；点「▶ 自动巡展」按钮文案变「⏸ 停止巡展」，等 5.5 s → active 变 05 导航信标塔；点停止恢复「▶ 自动巡展」；全程 `errors=[]`。截图 `.tmp/gallery-shots/R1-click-nozzle.png`、`R2-detail-beacon.png` 复核无异常。
- **验收**：`npx tsc -b` 0 错；`npx eslint src`（改动文件 0 error；全量 0 error / 80 warning 不变）；`npx vitest run --maxWorkers=1` 23 文件 244 passed；`npx vite build` 通过；`node scripts/visual/capture.mjs gallery` `ok shots=1 errors=0 warnings=0 (29.3s)`；`npm run visual:baseline` 重写 16 张基线后 `npm run visual:diff` **16/16 通过**。
- **剩余差距**：展品仍为无贴图 PBR 预设 + 共享微细节法线（未走高模烘焙法线/粗糙度/磨损贴图）；尚未接入游戏内实际建筑/舱段替换；自动巡展间隔固定 4.5 s；展示馆无独立单测（交互链由 `.tmp/gallery-interact.mjs` 无头验证）。

## 建模展示馆 · 阶段 S：作品集棚拍渲染（单件展示卡 + 五件同框展板）（2026-12-19）

> 触发：阶段 R 交付后用户「做出个个建模的展示」。把展示馆的 5 件展品做成可直接分享/留档的作品集：Blender 5.3 无头 Cycles（OptiX GPU，128 采样）直读 `public/models/gallery/*.glb` 棚拍渲染，Pillow 叠加中文版式与实测参数。

- **渲染脚本 `scripts/blender/render_gallery_showcase.py`**：GLB 导入 → 按包围盒归一化（最长边 2.9 / 同框 2.05）落在圆形展台（深色金属台体 + 主色发光环 emission 9 + 台脚地面光晕环 3.2）→ 深空蓝黑 World + 高光反射地面（metallic 0.9 / roughness 0.22 / coat 0.5）→ 影棚五灯（暖白主光 1150W、冷补光 240W、顶光 320W、青轮廓光 1250W、展品主色补光 300W + BackWide 140W）→ 按包围盒 8 角点精确取景（`pad_h 1.16 / pad_v 1.42 / shift_z -0.11`，下方约 1/4 留给标题区）。**修复**：取景留边公式曾把 `pad` 写反（`h/(tan*pad)` 实为放大而非留边，导致信标塔顶被裁、文字压到展台），改为 `h*pad/tan`。同框展板 1920×1080：5 座展台 x = −5.44…+5.44（间距 2.72）、两侧轮廓光 + 中补光，并用 `world_to_camera_view` 导出 `lineup_layout.json` 供铭牌对位。单件产物 1600×1200 PNG 在 `.tmp/showcase/raw/`。
- **排版脚本 `scripts/blender/compose_showcase.py`**（纯 Pillow，无 numpy）：高光 Bloom（阈值 196/210 → 高斯模糊 10/30 → Screen）→ 顶/底渐变压暗（底部 `H-580 → H-200` 到 alpha 242，压住地面灯光倒影）→ 四角取景框、`BLENDER ATELIER · 建模展示馆 0N / 05`、`QA PASS · BLENDER 5.3 · GLB xx KB` 徽标、右下巨型淡序号、底部信息块（说明自动换行 2 行 / 英文代号加字距 / 主色分隔线 / 中文名 / `TRIS · VERTS · MATERIALS · GLB KB`）；元数据用正则直接读 `src/three/gallery-assets.ts`（单一事实源）。同框展板：金色「移山计划 · 地月方舟 / EARTHGAME」+ 76px「建模展示馆」+ `BLENDER ATELIER` + 副标「5 件手工硬表面展品 · 45,732 三角面 · 5/5 QA 通过」+ 五枚主色铭牌（编号 / 中文名 / tris）。
- **产物 `docs/showcase/`**：`lineup.jpg`（1920×1080，418 KB）+ 5 张单件卡 `docking-collar.jpg / engine-nozzle.jpg / he3-cryo-tank.jpg / habitat-module.jpg / nav-beacon.jpg`（1600×1200，196–245 KB）+ `README.md`（清单与重生成命令）。逐张人工复核：信标塔顶四根顶针完整入画、5 张卡文字均落在暗部渐变区、五件主色（青/橙/冰蓝/珊瑚红/琥珀）与游戏内展示馆一致。
- **复核**：Cycles 全量 6 张渲染约 25 s（RTX 5060 Laptop，OptiX）；`python scripts/blender/compose_showcase.py` 6 张合成 < 3 s；本次仅新增脚本与 `docs/showcase/` 静态作品集，不改动游戏运行时代码，无头门禁与 16/16 视觉基线不受影响。
- **剩余差距**：作品集为静态图（未做视频转台 / 交互式离线页）；展品仍为无贴图 PBR 预设 + 共享微细节法线（阶段 Q/R 遗留）。

## 建模展示馆 · 阶段 T：场景展示（5 张场景化渲染 + 总览展板）（2026-12-19）

> 触发：阶段 S 交付后用户「场景展示」。把 5 件展品放回各自的规划用途场景（轨道港对接 / 月面试车台点火 / 月面采掘基地 / 月面常驻基地 / 起降场夜航引导），用 Blender 5.3 无头 Cycles（OptiX GPU，160 采样）渲染 1600×900 电影感场景图，Pillow 叠加中文版式。

- **场景渲染脚本 `scripts/blender/render_gallery_scenes.py`**（约 950 行）：通用 helpers（reset/setup_render/setup_world/add_camera/view_point/add_sun/add_area/add_point/add_spot/add_box/圆柱球环锥/place_glb）+ 环境（`make_terrain` 极坐标月壤地形 + `flat` 中心压平、`add_rocks`、`make_earth` 地球 + 灰度云图 Mix + 大气壳）+ 5 个 `build_*` 场景 + `BUILDERS` + CLI（`--out / --samples / --only`）。展品经 `place_glb` 导入 `public/models/gallery/*.glb`，与游戏内展示馆同一份资产。
  - 01 轨道港对接：空间站舱段沿 +X（5 道环箍 / 对接端口铜环 + 青色发光环 / 3 扇暖窗 / 双片电池翼 / 散热板 / 天线碟 / 航标灯），对接环展品置于端口前（`target_max 1.95`），左下地球弧线（r22）。
  - 02 月面试车台点火：喷口展品实测高 1.33 → `stage_bottom=3.23`，支撑臂/立柱按此抬高不遮喷口；箭体高 5.4 红色腰带、桁架塔 8.2 带泛光灯；双层尾焰锥（外 r1 1.5 强度 12 / 内 r1 0.82 强度 30）+ 地面点光。
  - 03 月面采掘基地：主罐 + 0.62 副罐 + 处理厂（PaintBase/PlantTower/PlantCap/PlantStack/PlantTank）+ 管道 + 3×3 太阳能阵 + 泛光灯 + 右侧地球。
  - 04 月面常驻基地：红色居住舱居中，银灰穹顶舱（`mat_basic` 亮银灰 metallic 0.55 / rough 0.36）+ 环箍 + 舱口 + 5 扇暖窗，连廊斜接两舱，货箱 / 侧罐 / 通讯塔碟形天线 / 太阳能阵 / 地球 / 泛光灯移出画框。
  - 05 起降场夜航引导：三足信标塔（`lamp_z≈3.2`）+ 琥珀灯芯发光球 + 1600W 点光 + 2200W 下照聚光 + Generated Z 渐隐光柱（r0.3→1.5，Emission 2.6）+ 起降坪 24 颗青/琥珀边灯 + 着陆器（4 腿 / 3 暖窗 / 天线 / 顶灯）+ 9 颗进近灯 + 远罐剪影 + 地球。
  - **修复**：灰度云图 `earth-clouds-alpha-2k.png`（mode L 无 alpha）改接 Color 输出作 Mix 因子；`flat=(9,24)` 解决信标场景近山挡镜头；穹顶材质由发黑贴图改 `mat_basic` 亮银灰；`lamp_z` 由误算 5.23 修正为 3.2。全量 5 张 160 SPP 渲染约 30 s，单张 32 SPP 调试约 15–25 s。
- **排版脚本 `scripts/blender/compose_scenes.py`**（纯 Pillow）：双层 Bloom（阈值 204/216）→ 顶部 208α / 底部 240α 渐变压暗 + 左下局部加深 → 展品主色角落取景框、顶部 `BLENDER ATELIER · 场景展示 SCENE 0N / 05`（带暗底胶囊）+ 右上展品徽标（名称 · tris）、底部英文场景代号（加字距主色）/ 主色分隔线 / 66px 中文场景标题 / 场景说明 2 行 / 管线参数行、右下巨型淡序号；总览展板 2400×1136：金色「移山计划 · 地月方舟 / EARTHGAME」+ 68px「场景展示」+ `SCENE SHOWCASE` + 副标 + 3×2 网格（5 场景缩略图带编号/标题/展品徽标 + 第 6 格「场景即用途」对照与管线说明）。元数据正则读 `src/three/gallery-assets.ts`。
- **产物**：`docs/showcase/scenes/{docking-collar,engine-nozzle,he3-cryo-tank,habitat-module,nav-beacon}.jpg`（1600×900，192–226 KB）+ `docs/showcase/scenes-board.jpg`（2400×1136，581 KB）+ `docs/showcase/README.md` 追加「场景展示」小节与重生成命令。逐张人工复核：5 张卡文字均落在暗部、展品为画面主体、地球/地形/灯光/光柱完整入画。
- **复核**：本次为 Blender/Pillow 静态管线与 `docs/` 作品集，不改动游戏运行时代码；已清理 `scripts/blender/__pycache__` 后提交推送（本地 → 远端同步走 `scripts/sync/push-github-api.ps1`）。
- **剩余差距**：场景图为静态图（未做镜头动画 / 转台视频）；尾焰与信标光柱仍为锥体几何 + 渐隐材质（偏插画感，未做真体积）；地球/月壤为贴图 + 程序化地形，非高模烘焙；展品 GLB 仍未进入游戏内实际建筑替换（阶段 Q/R 遗留）。

## 建模展示馆 · 阶段 U：真体积尾焰/光柱 + 场景动效短片（2026-12-19）

> 触发：阶段 T 交付后用户「继续」。针对阶段 T「剩余差距」前两项：① 尾焰 / 信标光柱由锥体表面 + 渐隐材质升级为 Cycles 真体积发光；② 为 02 / 05 场景增加镜头动画与光效动画，输出 4 秒 H.264 短片。

- **真体积发光 `mat_volume_glow`（`scripts/blender/render_gallery_scenes.py`）**：闭合锥体（cap=True）内挂 Emission 到 Volume 输出；Generated 坐标 → X/Y 减 0.5 合成求模 ×2 得径向 0–1 → ColorRamp(1→0, edge 0.80–0.86) ^radial_power；Z 轴 ColorRamp(0→1) ^z_power 映射到 s_tip→s_base；径向 × 轴向强度乘 `FlickerMul`（inputs[1]=1.0，动画关键帧）驱动 Emission Strength；颜色沿 Z 由 c_tip → c_base。`setup_render` 增设 `volume_bounces 0 / volume_step_rate 0.5 / volume_max_steps 512`。
  - 02 引擎尾焰：外焰（r 1.22→0.72，h 2.35，强度 3.5→9.5，蓝）+ 内芯（r 0.68→0.46，h 2.05，强度 9→30，白蓝）+ 喷口亮盘 `PlumeThroat`（emission 34）；`PlumeLight` 4200→3400、`PlumeGround` 450→280 防止发射台过曝。渲染后尾焰呈半透明软边体积光，地面光斑与台面反光自然过渡，硬边消失。
  - 05 信标光柱：`M_BeamVol`（r 0.24→1.18，h 7.6，灯芯端 2.4 → 顶端 0.22，琥珀），灯芯亮、向上渐隐、径向羽化。
- **动效模式 `--anim`**：`MOTION` 全局 + `finish(scene, out_path)`（静帧 PNG / 动效 MP4）；`anim_camera`（关键帧 loc + look_at_rot）、`anim_flicker_mat`（双频正弦抖动）、`anim_pulse_mat`（余弦脉动）、`anim_light`（点光能量同步）；CLI 新增 `--anim <ids> --out <dir> --frames --fps`。**Blender 5.x 坑**：直接设 `file_format='FFMPEG'` 报 enum 错，须先 `image_settings.media_type='VIDEO'`；`ffmpeg.format='MPEG4' / codec='H264' / constant_rate_factor='HIGH'`，H.264 High / yuv420p / 24 fps / 1600×900。
  - `engine-nozzle`：相机 (−11.5,−14.5,2.0)→(−9.6,−15.35,2.45)，目标 (0,0.4,3.7)→(−0.1,0.3,3.18) 缓推近；外焰 3 次脉动、内芯高频抖动、点光同步。
  - `nav-beacon`：相机 (−6.4,−10.4,1.8)→(−4.95,−11.05,2.16) 横移推近；光柱 / `M_Amber` 灯芯 / 信标点光 1.75 次呼吸脉动。
- **产物**：`docs/showcase/motion/engine-nozzle.mp4`（1.78 MB）、`docs/showcase/motion/nav-beacon.mp4`（1.47 MB），均 4.0 s / 24 fps / 1600×900 / 40 SPP（96 帧，渲染约 4.5 s/帧，两条合计约 13 分钟，RTX 5060 Laptop OptiX）；`docs/showcase/scenes/engine-nozzle.jpg` 与 `nav-beacon.jpg` + `scenes-board.jpg` 已随体积升级以 160 SPP 重渲并重新合成（其余 3 张不变）；`docs/showcase/README.md` 追加「真体积光效与动效短片」小节。
- **复核**：用 `imageio_ffmpeg` 内置 ffmpeg 抽帧核对两条短片首 / 中 / 末帧（相机推进成立、画面无穿帮、帧率时长正确）；两条 mp4 3.56 / 2.95 Mbps。本次仍为 Blender/Pillow 静态管线与作品集，不改动游戏运行时代码。
- **剩余差距**：动效仅 02 / 05 两条 4 s 镜头（其余 3 个场景未做 motion rig）；镜头运动为线性贝塞尔缓动（无景深跟焦 / 手持抖动）；体积为均匀介质 + 渐变强度（无湍流噪声扰动，尾焰形态偏雕塑感）；展品 GLB 仍为无贴图 PBR 预设、未替换进游戏内实际建筑（阶段 Q/R 遗留）。

## 建模展示馆 · 阶段 V：五场景全覆盖动效短片 + 体积湍流（2026-12-19）

> 触发：阶段 U 交付后用户「继续」。补齐阶段 U「剩余差距」前两项：① 其余 3 个场景补 motion rig，5 个场景各出一条 4 s 动效短片；② 体积尾焰 / 光柱加入 4D Noise 湍流扰动（静态纹理更细密，动效中随 W 演化）。

- **体积湍流（`mat_volume_glow` 新参数 `turb_scale / turb_amount / turb_speed`）**：Generated 坐标 → 4D Noise（Detail 3.0 / Roughness 0.55 / Distortion 0.35）→ `MULTIPLY_ADD`（× 1.2·amount + 1 − 0.6·amount）→ 与 `FlickerMul` 相乘后驱动 Emission Strength；动效模式下对 Noise `W` 在 frame 1 → frame N+1 打关键帧（0 → speed × 时长）实现流动感。参数：尾焰外焰 1.7 / 0.58 / 1.15、内芯 2.3 / 0.4 / 1.45（强度同步抬至 4.0→10.8、10.5→34.0 补偿均值），信标光柱 1.15 / 0.32 / 0.7（2.8→0.25）。静帧模式 W=0 只取空间湍流。
- **新增 `anim_emit(mat_name, base, lo, hi, cycles, phase, blink)`**：遍历材质节点找 Emission，对其 Strength 打余弦脉动关键帧（`blink=True` 用 c³ 做尖峰快闪），用于普通自发光材质。
- **3 个新 motion rig（`render_gallery_scenes.py`）**：
  - 01 `docking-collar`：相机 (−5.2,−13.2,3.5)→(−3.95,−13.05,3.95) 横移绕飞、目标 (0.9,0,2.55)→(0.92,0,2.62)；`M_CyanEmit` 9.0 呼吸 2 次、`M_RedEmit` 22 快闪 4 次、`M_GreenEmit` 16 快闪 3 次（相差 0.5）、`M_WarmEmit` 7.0 1.5 次微亮。
  - 03 `he3-cryo-tank`：相机 (−6.6,−10.8,2.0)→(−5.56,−10.16,2.16) 推近、目标 (−0.5,0.7,1.95)→(−0.5,0.68,2.0)；`M_CyanEmit` 9.0 呼吸 1.8 次、`M_WarmLamp` 26 微闪 2 次、`LampSpot` 2400 同步 ±6%。
  - 04 `habitat-module`：相机 (−7.0,−11.4,2.25)→(−6.15,−10.35,2.37) 推近、目标 (0,0.9,1.75)→(−0.1,0.9,1.8)；`M_WarmWindow` 14 呼吸 1.5 次、`M_CyanEmit` 8.0 脉动 2 次、`M_RedBeacon` 26 快闪 4 次。
  - `main()` 移除「仅 02/05 可动效」的跳过逻辑，5 个场景全部可按 `--anim` 出片。
- **产物**：`docs/showcase/motion/{docking-collar,engine-nozzle,he3-cryo-tank,habitat-module,nav-beacon}.mp4` 共 5 条（1.32–1.78 MB，均 4.00 s / 24 fps / 1600×900 / H.264 High / yuv420p，2.64–3.56 Mbps，40 SPP × 96 帧）；全量 5 条一次后台渲染约 28 分钟（引擎 6.7 s/帧、信标 3.3 s/帧、其余 2–3 s/帧，RTX 5060 Laptop OptiX）；02/05 静帧随湍流升级以 160 SPP 重渲并重新合成，`scenes-board.jpg` 同步更新；`docs/showcase/README.md` 动效小节改为 5 条清单与新命令。
- **复核**：`imageio_ffmpeg` 内置 ffmpeg 逐条抽帧（01 首/末帧、02 首/末帧、03 首帧、04 末帧）核对镜头运动、灯光脉动与湍流尾焰形态；逐条校验 ffmpeg 输出时长 / 分辨率 / 帧率 / 码率；日志 5 条 `rendered motion` + `DONE`、无 Traceback。仍只改 Blender 渲染脚本与 docs 作品集，未改游戏运行时代码。
- **剩余差距**：动效均为 4 s 缓动单镜头（无景深跟焦 / 多镜头剪辑 / 转场与字幕）；地球自转与云层未随时间推进；展品 GLB 仍为无贴图 PBR 预设（未烘焙法线 / 粗糙度 / 磨损贴图），也未替换进游戏内实际建筑（阶段 Q/R 遗留）。

## 建模展示馆 · 阶段 W：展品贴图级 PBR 重建与展示复渲（2026-12-19）

> 触发：阶段 V 交付后用户「继续」。补齐阶段 V「剩余差距」第一项：5 件展品由「2 节点裸 Principled 常量预设」升级为**贴图级 PBR**——每材质内嵌 512² BaseColor + ORM + 切线空间 Normal，并保留 clearcoat / 自发光等非贴图输入。

- **贴图生成 `scripts/blender/patch_gallery_textures.py`**（Blender 内运行，numpy 无外部依赖）：可平铺 value-noise / fBM（支持各向异性 cell 数）→ 程序化高度场与粗糙度场 → 中心差分求梯度 → 切线空间法线（1–2° 微表面量级）；albedo = Principled 基色线性→sRGB × 变化量（拉丝/斑驳/磨损/掉漆）。输出 `.tmp/blender-gallery/textures/<材质名>/{albedo,orm,normal}.png`（512²；ORM `R=1 / G=Roughness / B=Metallic`）。节点重接为 glTF 导出器规范：`TexCoord(UV)→Mapping(Scale)→Image`，`albedo→Base Color`，`ORM→SeparateColor`（`Green→Roughness, Blue→Metallic`），`Normal→NormalMap→Normal`；`Mapping` 缩放被导出为 `KHR_texture_transform`。按材质名匹配 6 种风格（`titanium/aluminum` 拉丝+划痕+淡氧化斑、`copper` 细锤纹+铜绿斑、`iron` 铸铁砂眼、`paint` 清漆橙皮+擦拭流痕+细掉漆、`glass` 极弱污渍）；`BeaconLamp` 等无 Principled 材质自动跳过。另存 `<id>_tex.blend` 并打印 `OBJECTS::` / `TEXMETA::`。
  - **调参教训**：初版法线过强（`nstr 2.2 / hamp 0.55`，铁 3.6 / 1.0）在镜面金属上把 HDRI 反射撕成「锤纹锡纸 / 石雕」；三次下调（合并高频高度项、法线 R 通道极值从 60–195 收到 ±0.02–0.06）后，镜面梯度恢复、近看仍有拉丝 / 斑驳。粗杂纹理也让 WebP 急剧膨胀（engine 568 → 224.7 KB）。
- **重建脚本 `scripts/blender/texture_gallery_assets.py`**（宿主）：复用 `build_gallery_assets.run()`；自动备份原 GLB 到 `.tmp/blender-gallery/backup/`（只备一次）；按 `ASSETS` 清单导出对象（**排除未入清单的切刀 `CollarBore`**——曾因导出全文件 MESH 导致对接环多 188 tris，已按 spec 清单过滤修正回 4,912 tris）；汇总写 `.tmp/blender-gallery/work/gallery-texture-report.json`。
- **GLB 结果**（`export_asset --preset web`：WEBP q85 内嵌 + meshopt；extensions 均含 `EXT_texture_webp + KHR_texture_transform + EXT_meshopt_compression`，habitat 另含 `KHR_materials_clearcoat`、beacon 另含 `KHR_materials_emissive_strength`；tris/verts/materials 与原版逐项一致）：
  | 展品 | 原 KB | 新 KB | 幅度 | 材质 / 贴图 |
  | --- | ---: | ---: | ---: | --- |
  | docking-collar | 116.3 | 132.7 | +14.1% | 2 / 6 |
  | engine-nozzle | 178.7 | 224.7 | +25.7% | 3 / 9 |
  | he3-cryo-tank | 167.0 | 191.9 | +14.9% | 3 / 9 |
  | habitat-module | 191.5 | 222.2 | +16.0% | 4 / 12 |
  | nav-beacon | 118.0 | 141.3 | +19.7% | 3 / 9 |
  | 合计 | 771.5 | 912.8 | +18.3% | 15 / 45 |
- **元数据与 UI**：`src/three/gallery-assets.ts` 各展品 `kb` 更新为实测值，新增 `maps`（内嵌贴图张数）并更新 `craft` 描述；`GalleryUI` 底部铭牌改为「X 材质 · N 贴图 · GLB Y KB · QA 通过」、目录脚注加入 `贴图 texture_gallery_assets.py`。`ModelGallery` 既有逻辑（有 `normalMap` 即跳过共享微表面细节法线）无需改动。
- **作品集复渲**：棚拍 6 张（`render_gallery_showcase.py` 128 SPP + `compose_showcase.py`，卡片徽标自动读到新 KB）、场景静帧 5 张（`render_gallery_scenes.py` 160 SPP 约 45 s + `compose_scenes.py`）+ `scenes-board.jpg`、5 条动效短片（`--anim ... --frames 96 --fps 24 --samples 40` 后台约 28 分钟，均 4.00 s / 24 fps / 1600×900 / H.264 High / 2.69–3.56 Mbps / 1.34–1.78 MB，见 `docs/showcase/motion/`）；逐张复核：对接环拉丝纹理、喷口铸铁斑驳、储罐铝罐体轧制纹、居住舱清漆橙皮/细掉漆、信标灯芯发光均正常；用 ffmpeg 抽帧复核 01/02/04/05 中段帧形态无穿帮。
- **门禁与复核**：`npm run build` 0 错；`npm run lint` 0 error（80 warning 为既有）；`npm run test` 23 文件 244 通过；无头 `node scripts/visual/capture.mjs gallery` errors=0（GLTFLoader 正常解析 WebP + meshopt + KHR_texture_transform，展示馆铭牌显示「6 贴图 · GLB 132.7 KB」），`npm run visual:baseline` 重写 16 张基线、`npm run visual:diff` 16/16 通过。清理 `scripts/blender/__pycache__` 后提交推送。
- **剩余差距**：展品 GLB 尚未替换进游戏内实际建筑（仍在展示馆 / 棚拍 / 场景渲染中使用，阶段 Q/R 遗留）；动效仍为 4 s 单镜头缓动（无景深跟焦 / 多镜头剪辑 / 字幕）；地球自转与云层未随时间推进；贴图为程序化 512² 单层细节，非高模烘焙 AO / 曲率 / 磨损遮罩，特写仍有提升空间。

## 建模展示馆 · 阶段 X：动效电影化（地球自转 / 云层漂移 / 景深）+ 合辑短片与字幕（2026-12-19）

> 触发：阶段 W 交付后用户「继续继续」。补齐阶段 W「剩余差距」第二项：① 地球自转与云层随时间推进；② 动效加景深跟焦；③ 多镜头剪辑、转场与字幕——新增一条 23 s 合辑短片。

- **地球自转 + 云层独立漂移（`render_gallery_scenes.py`）**：`make_earth` 的白天 / 云层贴图不再直连 TexCoord，分别经 `EarthDayMap` / `EarthCloudMap` 两个 Mapping 节点（登记进模块级 `EARTH_ANIM`，`reset_scene()` 清空）；新增 `anim_earth(spin=0.07, drift=0.125, lat=0.010)` 对两个 Mapping 的 `Location` 打关键帧（frame 1 → frames+1）：4 s 内白天经度平移 +0.07（约 25° 地球自转）、云层经度 +0.125 且纬向 +0.010（云层相对地表更快独立漂移）。静帧模式不调用，静帧画面零变化（场景静帧与视觉基线无需重跑）。
- **景深跟焦 `enable_dof(cam, fstop=4.0)`**：`add_camera` 把注视点写入 `cam['focus_target']`；`finish()` 在动效模式于该点放 `FocusTarget` 空物体、设为 `cam.data.dof.focus_object`（相机运动自动跟焦）、`aperture_fstop=4.0`、7 叶片。CLI 新增 `--fstop`（0 关闭景深）、`--earth-spin`、`--cloud-drift`；`MOTION` 默认值同步扩充。24 帧 × 6 帧冒烟测试确认地球自转、云层变化与背景虚化（主体 / 近景清晰，远景山脊与地球轻微虚化）正常，无报错。
- **5 条动效短片复渲**（`--anim ... --frames 96 --fps 24 --samples 40`，后台约 30 分钟；DOF 使引擎场景约 6.5–7 s/帧、其余 2.5–4 s/帧）：`docs/showcase/motion/{docking-collar,engine-nozzle,he3-cryo-tank,habitat-module,nav-beacon}.mp4` 均 4.00 s / 24 fps / 1600×900 / H.264 High，2.74–3.56 Mbps，1.37–1.78 MB（分别 1.59 / 1.78 / 1.37 / 1.59 / 1.48 MB）。抽帧核对 04 首 / 末帧：地球大陆明显位移、云层形态变化，背景山脊虚化、居住舱保持锐利。
- **新增 `scripts/blender/compose_showreel.py`（Pillow + imageio_ffmpeg 内置 FFmpeg 9.0.2）→ `docs/showcase/motion/showreel.mp4`**：1600×900 / 24 fps / **23.00 s** / H.264 High / 2.29 Mbps / 6.57 MB。
  - 结构：片头卡 3 s（深空渐变 + 蓝金径向光晕 + 180 颗星点 + 暗角，金色取景框、「建模展示馆」104px 主标题、`BLENDER ATELIER · SCENE SHOWREEL`、副标「5 件手工硬表面展品 · 5 个规划场景 · 45,732 三角面」、4 枚特性胶囊）→ 5 场景各 4 s → 片尾卡 3 s（数据条 5 / 5 / 45,732 TRIS / 45 MAPS + 3 行说明 + 制作署名）；共 6 处 `xfade=transition=fade:duration=0.5`（offset 2.5 / 6.0 / 9.5 / 13.0 / 16.5 / 20.0），首尾 0.5 s 黑场淡入淡出。
  - 字幕叠加层：每场景在进入 `xfade` 前先叠一张 Pillow 生成的 1600×900 RGBA 层——顶 / 底分区渐变压暗 + 左下侧向压暗 + 角落取景框（展品主色）+ 顶部左「BLENDER ATELIER · 场景展示 SCENE 0N / 05」胶囊 + 顶部右「展品 0N · 名称 · TRIS TRIS」徽标 + 底部左英文场景代号（主色加字距）/ 主色分隔线 / 58px 中文标题 / 说明 2 行 + 右下淡序号；片头 / 片尾卡与 5 张字幕层中间产物在 `.tmp/showcase/showreel/`。元数据（名称 / 主色 / tris / maps / kb）由 `compose_scenes.load_assets()` + 正则读取 `src/three/gallery-assets.ts`。
  - FFmpeg 滤镜图 23 个节点：`overlay`（5 路字幕，`shortest=1`）+ `xfade` 链，统一 `fps=24,format=yuv420p,settb=AVTB,setpts=PTS-STARTPTS`；编码 `libx264 -preset medium -crf 17 -pix_fmt yuv420p -movflags +faststart`。抽帧核对 1.2 s 片头卡、4.0 s SCENE 01 字幕、14.6 s SCENE 04 字幕、22.5 s 片尾卡，版式与字幕均无溢出 / 遮挡。
- **复核**：ffmpeg 逐条校验 6 条视频的时长 / 分辨率 / 帧率 / 码率；日志 5 条 `rendered motion` + `DONE`、无 Traceback；未改游戏运行时代码（`src/` 零改动），`docs/showcase/README.md` 追加地球自转 / 云层 / 景深参数说明与「合辑短片 showreel.mp4」小节并更新动效表。清理 `__pycache__` 后提交推送。
- **剩余差距**：合辑短片为无声（无配乐 / 音效）；每个场景仍是单一机位缓动（未做同场景多机位切换）；展品 GLB 尚未替换进游戏内实际建筑（阶段 Q/R 遗留）；贴图为程序化 512² 单层细节，非高模烘焙 AO / 曲率 / 磨损遮罩。

## 建模展示馆 · 阶段 Y：合辑短片声音设计——纯 NumPy 程序化配乐 + 音效（2026-12-19）

> 触发：阶段 X 交付后用户「继续」。补齐阶段 X「剩余差距」第一项：为 23 s 合辑短片加入原创配乐与场景同步音效（不引入任何外部采样 / 版权素材）。

- **新增 `scripts/blender/compose_showreel_audio.py`（纯 NumPy 2.3 + 标准库 wave，Blender 5.3 自带 Python 运行，约 7 s 产出 4.21 MB WAV）**：48 kHz 立体声 16-bit，23.00 s，时间轴与 `compose_showreel.py` 的 xfade 剪辑严格对齐（xfade offset 2.5 / 6.0 / 9.5 / 13.0 / 16.5 / 20.0）。
  - **配乐**：D 小调太空感和弦进行 Dm(add9) → B♭maj7(add9) → F(add9) → C(add9) → Dm → Dsus2，每段窗口重叠 1.4 s、升余弦 attack/release 交叉淡化；每个和弦音 2 个 ±0.22% 微失谐声部 + 慢速颤音 + 8 次以内泛音（1/h^1.9）并立体声展宽；D 踏板 sub（36.7 / 73.4 / 110 / 146.8 Hz）慢呼吸；2.6–9.5 kHz 带限噪声薄层左右去相关做空气感。
  - **场景同步音效**：片头铃声琶音（D5→F5→A5→D6→A5）+ 反向噪声上扫；6 处转场 whoosh（低 / 高频噪声段错峰 + 52–107 Hz sub 下扫，2.5 / 6.0 / 9.5 / 13.0 / 16.5 / 20.0 s 中点）；01 轨道港遥测 blip（988 / 1318 Hz）+ 对接气流；**6.55 s 点火轰鸣**（88→31 Hz 指数下扫 sub + 46–190 Hz 噪声轰鸣 + 1.4–6.5 kHz 爆裂声 + 3.1 Hz 颤动）与 8.15 s 二次脉动；03 采掘工业律动（58 / 52 Hz 交替 0.6 s 一拍 + 气阀噪声，左右交替）；04 常驻基地温暖钟琴（非谐泛音铃音 D5–A4–F5–C5–D5）；05 声呐信标 ping × 3（D6 = 1174.7 Hz，各带 +0.30 s / +0.60 s 回波）+ 噪声 / 220→440 Hz 音高 riser 张力上扫；片尾 20.28 s 收束 boom + Dsus2 解决和弦 + 铃音琶音。
  - **空间与母带**：合成 2.6 s 指数衰减噪声脉冲响应（140–6200 Hz，左右去相关）做 FFT 卷积混响（Pad 55% / 旋律 115% / SFX 75%，湿声 30%）；高通 24 Hz + 主总线倾斜 EQ（<72 Hz 搁架 -4.5 dB、~1.1 kHz 钟形 +2 dB、>4.2 kHz 搁架 +3.5 dB，修正初版低频占比过高的问题：20–60 Hz 能量占比 -3.2 dB → -6.9 dB，3–8 kHz 占比 -29.5 → -24.4 dB）+ tanh 软饱和 + 归一化 -1 dBFS（峰值 0.891）+ 0.45 s 淡入 / 0.85 s 淡出。
  - **分段 RMS 校验**（脚本内置输出）：片头 -14.8 / 01 -17.9 / 02 -15.7（峰值 0.89）/ 03 -20.1 / 04 -17.7 / 05 -17.1 / 片尾 -15.9 dBFS；整体 RMS -16.9 dBFS，L/R 相关 0.806。
- **`compose_showreel.py` 接线**：新增 `find_numpy_python()`（环境变量 SHOWREEL_NUMPY_PY → 当前解释器 → Blender 自带 Python）与 `build_score()`（调音频脚本写 `.tmp/showcase/showreel/score.wav`，失败则警告并回退无声版）；ffmpeg 输入 12 为 WAV，`-map 12:a -c:a aac -b:a 192k -ar 48000 -ac 2` 混流。片头卡第 4 枚胶囊改为「景深跟焦 · 配乐音效」，片尾署名行加「SCORE: NumPy 程序化合成」。
- **成品 `docs/showcase/motion/showreel.mp4`**：23.00 s / 1600×900 / 24 fps，Video H.264 High 2,278 kbps + Audio AAC LC 48 kHz stereo 193 kbps，总 7,125,058 B（7.13 MB）；ffmpeg 解码复核音频 23.00 s、峰值 0.894 无削波、RMS -16.9 dBFS，点火起音段 RMS -11.0 dBFS、尾段 -24.9 dBFS（淡出正常）；抽帧核对新版片头卡 4 胶囊、片尾卡署名行版式无溢出。
- **范围**：本轮仅动 `scripts/blender/` 与展示馆文档 / `showreel.mp4`，未改 `src/` 运行时代码，前端门禁（build / lint / test / visual）不涉及。清理 `__pycache__` 后提交推送。
- **剩余差距**：单场景短片（5 条 4 s）本身无音轨（声音只在合辑中）；每个场景仍是单一机位缓动（未做同场景多机位切换 / 特写中景景别变化）；展品 GLB 尚未替换进游戏内实际建筑（阶段 Q/R 遗留）；贴图为程序化 512² 单层细节，非高模烘焙 AO / 曲率 / 磨损遮罩。

## 建模展示馆 · 阶段 Z：单场景短片专属音轨（5 条 4 s 短片各自带声）（2026-12-19）

> 触发：阶段 Y 交付后用户「继续」。补齐阶段 Y「剩余差距」第一项：让 5 条单场景 4 s 动效短片各自拥有独立音轨（此前只有 23 s 合辑有声音）。

- **共享合成器抽离（`compose_showreel_audio.py`）**：把 `reverb_ir / fft_convolve / reverb / tilt_curve / master_eq` 从 `build()` 内部提升为模块级函数，合辑与单场景短片音轨共用同一套混响与主总线倾斜 EQ（合辑输出复验一致：仍 7,125,058 B / 23.00 s / 双流）。
- **新增 `scripts/blender/compose_motion_audio.py`（纯 NumPy 合成 + FFmpeg `-c:v copy` 混流，Blender 自带 Python 运行）**：模块加载时把共享模块的 `SR` 对齐 48 kHz、有效长度设为 4.00 s（192,000 采样）；`finish()` 统一走「干声 + 卷积混响（湿 0.26）→ 倾斜 EQ → tanh 软饱和 → 0.28 s 升余弦淡入 / 0.75 s 淡出 → 归一化 → 统一响度 -16.0 dBFS RMS（峰值超 -1 dBFS 用 tanh 软限幅）」，并加 2.8–9.5 kHz 带限噪声空气层（左右去相关，0.014）避免弦垫 + 铃音偏闷。
  - **01 docking-collar**：B♭maj7(add9) 弦垫（B♭2/F3/B♭3/D4/A4/C5）+ B♭1 踏板 sub；遥测提示音 0.35 / 1.35 / 1.62 / 2.25 s（988 / 1318.5 / 1174.7 Hz）+ 对接伺服气动 0.25–2.85 s（300–1400 Hz 噪声 × 4.2 Hz 颤动）+ 2.55 s A4 铃音。
  - **02 engine-nozzle**：F(add9) 弦垫轻铺底；0.22 s 点火主轰鸣（boom 92→30 Hz，amp 0.62）+ 1.85 s 二次脉动（amp 0.28）+ 持续咆哮（55–650 Hz 噪声，11 Hz 颤动，0.12 s 起 3.6 s 窗）+ 0.9 / 1.55 / 2.4 / 3.0 s 四次稀疏爆裂（1.5–6.5 kHz）。
  - **03 he3-cryo-tank**：C(add9) 弦垫 + C2 踏板；工业律动脉冲 0.12 s 起每 0.60 s 一拍至 3.72 s（58 / 52 Hz 交替，左右 ±0.14 交替）+ 2.0–3.3 s 鼓起式低温排放嘶声（1.8–7.2 kHz）+ 0.95 s G5 / 2.35 s D5 轻钟琴。
  - **04 habitat-module**：Dm 弦垫 + D1 踏板；温暖钟琴 D5–A4–F5–C5–D5（0.38 / 1.05 / 1.60 / 2.25 / 2.80 s，非谐泛音、decay 1.9）+ 587.3 Hz 舷窗呼吸音（0.55 Hz 颤）。
  - **05 nav-beacon**：Dm 弦垫 + D1 踏板；声呐 ping × 3（0.20 / 1.20 / 2.20 s，D6 1174.7 Hz + 双回波）+ 1.0–4.0 s 噪声（0.7–5.2 kHz）+ 220→440 Hz riser + 3.05 s D6 铃音。
- **混流**：`mux()` 用 `ffmpeg -i src.mp4 -i score.wav -map 0:v:0 -map 1:a:0 -c:v copy -c:a aac -b:a 192k -ar 48000 -ac 2 -shortest -movflags +faststart`，先写 `.tmp/showcase/motion-audio/<id>_mux.mp4` 再 `os.replace`；由于 Blender Python 无 `imageio_ffmpeg`，`ffmpeg_exe()` 增加三级回退（import → sandbox_runtime / 常见 Python 安装路径下 glob `imageio_ffmpeg/binaries/ffmpeg*.exe` → PATH）。
- **实测（ffmpeg 解码复核）**：5 条均 4.000 s；视频流与混流前一致（`-c:v copy`，码率 3184 / 3561 / 2733 / 3174 / 2951 kbps，1600×900 · 24 fps）；音频 AAC LC 48 kHz 立体声 190 kbps；WAV 峰值 0.665–0.734、RMS -16.0 dBFS（引擎 tanh 软限幅后 -16.6 dBFS）；频谱能量分布（20–150 / 150–1k / 1–4k / 4–16k Hz）：01 -4.1/-2.5/-13.2/-24.8、02 -1.0/-7.0/-30.2/-28.6、03 -2.7/-3.6/-16.2/-20.0、04 -6.6/-1.3/-14.5/-29.2、05 -4.7/-8.2/-2.9/-25.5 dB。混流后体积 1.69 / 1.88 / 1.47 / 1.69 / 1.58 MB（原 1.59 / 1.78 / 1.37 / 1.59 / 1.48 MB）。
- **合辑兼容性**：`compose_showreel.py` 只用各短片 `[i:v]` 视频流并追加独立 23 s 配乐；用带音轨短片重跑 `compose_showreel.py` 验证通过（7,125,058 B、23.00 s、视频 2278 kbps + 音频 AAC 193 kbps 不变）。
- **范围**：本轮只改 `scripts/blender/`（音频脚本）、`docs/showcase/motion/` 5 条短片与展示馆文档，未改 `src/` 运行时代码。清理 `__pycache__` 后提交推送。
- **剩余差距**：每个场景仍是单一机位缓动（未做同场景多机位切换 / 特写中景景别变化）；展品 GLB 尚未替换进游戏内实际建筑（阶段 Q/R 遗留）；贴图为程序化 512² 单层细节，非高模烘焙 AO / 曲率 / 磨损遮罩；展示馆 UI 尚无内嵌视频播放器（短片目前只在 docs/ 与交付卡片中播放）。

## 建模展示馆 · 阶段 AA：展示馆内嵌「场景短片放映厅」（合辑 + 5 条带声短片，2026-12-19）

> 触发：阶段 Z 交付后用户「继续」。补齐阶段 Z「剩余差距」里唯一的前端项：在 `?view=gallery` 页面内直接放映 6 部短片，不再需要翻 docs 目录。

- **运行时媒体镜像（`public/showcase/`）**：`public/showcase/motion/` 放 6 条 mp4（`docs/showcase/motion/` 同源副本：showreel 7,125,058 B + 5 条单场景 1,465,994–1,879,651 B，合计约 16.6 MB）；`public/showcase/posters/` 放 6 张 1280×720 抽帧海报（showreel t=1.4 s、engine-nozzle t=1.5 s、其余 t=2.0 s，43–63 KB，合计约 0.32 MB）。
- **新增 `src/ui/galleryFilms.ts`**：`GALLERY_FILMS`（6 部片目：`showreel` 23 s + 5 个场景各 4 s，字段 id / assetId / no / title / enTitle / desc / src / poster / duration / durationSec / accent / meta），场景片目顺序与 `GALLERY_ASSETS` 一一对应、主色取展品色；`isGalleryFilmId`、`findGalleryFilm`（未知 id 回退合辑）。
- **新增 `src/ui/GalleryFilmPlayer.tsx`**：影院式弹层（`fixed inset-0 z-40` 遮罩 + `holo-panel holo-corner scanlines` 容器 + framer-motion 淡入 / 缩放进出场，`w-[min(1240px,96vw)]`）；左列 `<video controls autoPlay playsInline preload="metadata" poster>`（`key=film.id` 切换重挂载）+ 看点和规格行；右列 304px 片目轨（6 个 `aria-pressed` 按钮：编号徽标 / 片名 / 时长 / 对应展品名 / 当前展品角标）；底部 6 段进度条 + 管线署名；`dialog` / `aria-modal` / `aria-label="场景短片放映厅"`，`ESC`（捕获阶段）或点遮罩 / 关闭按钮退出；合辑自带左上章节胶囊，因此只给单场景短片叠加 `SCENE 0N · 4.0 s` 角标避免遮挡。
- **`src/ui/GalleryUI.tsx`**：顶栏最左新增金色按钮「▶ 场景短片」（`data-testid="gallery-open-player"`）；状态 `playerOpen` / `filmId` 支持深链 `?view=gallery&film=showreel` 或 `&film=<展品id>` 直接打开；弹层打开时 `← →` / `1–9` 快捷键与自动巡展定时器暂停，关闭后归还；`<GalleryFilmPlayer>` 挂在 GalleryUI 末尾。
- **无头验收（新增 `scripts/visual/check-gallery-player.mjs`，`npm run check:gallery-player`）**：无头系统 Edge + SwiftShader、自动拉起 / 关闭 dev server，输出 `screenshots/gallery-player/{01-closed,02-showreel,03-engine,04-habitat}.jpg` 与 `report.json`。9/9 项 PASS：入口存在；dialog 语义；showreel `duration=23` / 1600×900 / `currentTime` 推进 / 未暂停；engine-nozzle `duration=4`；habitat-module `duration=4` + 当前展品角标 1 个；ESC 关闭后 `← →` 切展品生效（01 对接环组件 → 02 主引擎喷口）；6 mp4 + 6 海报全 200（6958 / 1652 / 1836 / 1432 / 1647 / 1538 KB）；深链 `?film=nav-beacon` 直达；控制台 0 error。首跑时深链步骤因两页并行 + `waitForFunction` 默认 rAF 轮询在后台页被节流超时，改为 `polling: 250` 且先关第一页后稳定通过。
- **门禁**：`npm run build` 0 错；`npm run lint` 0 error（80 warning 既有）；`npm run test` 25 文件 250 通过（新增 `galleryFilms.test.ts` 3 + `galleryFilmPlayer.test.tsx` 3；前者用 `/// <reference types="node" />` 访问 node:fs 校验 public 镜像存在）；`node scripts/visual/capture.mjs gallery` errors=0 / warnings=0；`npm run visual:baseline` 重写 16 张基线（gallery 顶栏多出新按钮），`npm run visual:diff` 16/16 通过。`package.json` 新增 `check:gallery-player` 脚本。
- **范围**：改动 `src/ui/GalleryUI.tsx` + 新增 `src/ui/galleryFilms.ts` / `src/ui/GalleryFilmPlayer.tsx` / 2 个单测 / `scripts/visual/check-gallery-player.mjs` / `public/showcase/` 镜像 / `scripts/visual/baseline-hashes.json` / 文档；未添加任何 npm 依赖，未改 3D 场景与游戏逻辑。清理 `scripts/blender/__pycache__` 后提交推送。
- **剩余差距**：每个场景仍是单一机位缓动（未做同场景多机位切换 / 特写中景景别变化）；展品 GLB 尚未替换进游戏内实际建筑（阶段 Q/R 遗留）；贴图为程序化 512² 单层细节，非高模烘焙 AO / 曲率 / 磨损遮罩；放映厅内尚无片目预览缩略图 / 章节跳转（当前只有海报 + 6 部片目切换）；桌面 exe 未重打（仍为 §307 版本，如需请另行 `tauri build`）。

## 建模展示馆 · 阶段 AB：放映厅章节跳转 + 片目缩略图 + 上/下一部导航（2026-12-19）

> 触发：阶段 AA 交付后用户「继续」。补齐阶段 AA「剩余差距」中放映厅内的交互项：合辑章节定位、片目视觉索引与顺序切换。

- **合辑章节数据（`src/ui/galleryFilms.ts`）**：新增 `ShowreelChapter` 接口、`GALLERY_SHOWREEL_CHAPTERS`（7 章：片头 0 / 01 轨道港对接 3.0 / 02 试车台点火 6.5 / 03 采掘基地 10.0 / 04 常驻基地 13.5 / 05 夜航引导 17.0 / 片尾 20.5 s，与 `compose_showreel.py` 的 xfade offset 2.5/6.0/9.5/13.0/16.5/20.0 + 0.5 s 完全显示点严格对齐；各章含 `id / t / label / hint`）与 `showreelChapterAt(timeSec)`（遍历取最后一个 `t ≤ timeSec + 0.05` 的章节下标，带 0.05 s 容差）。
- **播放器增强（`src/ui/GalleryFilmPlayer.tsx`）**：`videoRef` + `seekTo(sec)`（设 `currentTime` 后继续播放，元数据未就绪时静默忽略）；`chapterIdx` state 随 `onTimeUpdate` 用 `showreelChapterAt` 更新、`useEffect` 在 `film.id` 变化时归零；仅合辑渲染 `data-testid="showreel-chapters"` 章节条（7 个 `aria-label="章节跳转：<label>"` / `aria-pressed` / `title=hint` 的 `holo-btn`，当前章金色描边 + 发光）；右轨 6 个片目按钮左侧编号方块换成 64×36 海报缩略图（`<img src={f.poster} loading="lazy">` + 左上编号 / `▶` 角标 + 展品主色描边）；底栏左侧新增「‹ 上一部」「下一部 ›」（`aria-label="上一部短片" / "下一部短片"`，`go(±1)` 按 `GALLERY_FILMS` 循环调用 `onFilm`）。
- **无头验收（`scripts/visual/check-gallery-player.mjs`，9 → 12 项全 PASS）**：新增 ① 片目轨 6 张缩略图全部 `complete && naturalWidth > 0`（1280 宽）；② 章节条 7 按钮、点「02 试车台点火」700 ms 后 `currentTime ≥ 6.5 s`（实测 6.85 s）且该按钮 `aria-pressed="true"`，新增截图 `05-showreel-chapter.jpg`；③ 底部「下一部」→ `nav-beacon.mp4`（4.00 s）且 `showreel-chapters` 数量 0。调试发现无头 SwiftShader 播放中截图会截到不同时刻的合成层（DOM 高亮停在旧章节、视频帧跑到后续场景），改为截图前 `pause()` → 精确 `currentTime = 7.0` → 等 `seeked` + `requestVideoFrameCallback` → 派发 `timeupdate` → 等 1.2 s，定格图三者一致（画面 SCENE 02 月面试车台点火 / 00:07 / 章节 02 金色高亮）。
- **单测**：`galleryFilms.test.ts` +2（章节时间点序列与 id 顺序、`showreelChapterAt` 12 个边界点）；`galleryFilmPlayer.test.tsx` +2（合辑 SSR：章节条 / 7 章节按钮 / 6 `<img>` / 13 个 `aria-pressed` / 上下一部按钮；单场景 SSR：无章节条、6 缩略图、6 个 `aria-pressed`）。全仓 25 文件 254 通过。
- **门禁**：`npm run build` 0 错；`npm run lint` 0 error（80 warning 既有）；`npm run visual:diff` 16/16 通过（弹层不在 16 张基线预设截图内，未重捕基线）。
- **范围**：改动 `src/ui/GalleryFilmPlayer.tsx`、`src/ui/galleryFilms.ts`、2 个单测、`scripts/visual/check-gallery-player.mjs`、`docs/showcase/README.md`、`docs/REFACTOR-STATUS.md`；未改 3D 场景、媒体文件与依赖。
- **剩余差距**（截至阶段 AG）：顶点级烘焙遮罩为逐顶点（COLOR_0，无独立 2K 图集 UV 烘焙 AO / 曲率贴图，极限特写仍有空间）；短片已有 EVA 宇航员角色动画（阶段 AD，2026-12-19），但角色为程序化刚体分段（无蒙皮骨骼 / 布料解算）；展品 GLB 已接入月面基地实景（阶段 AE，2026-12-19：5 处混凝土基座 + 圆形碰撞 + 走近交互标签 + 月壤尘化 / 脉动信标 / 发光舷窗）；展示馆已有「特写巡检」3/4 近景相机（阶段 AG，2026-12-19），但仅支持桌面鼠标拖拽 / 滚轮（无触屏双指手势、无灯光 / 反光板切换）；桌面 exe 未重打（仍为 §307 版本）。

## 建模展示馆 · 阶段 AC：单场景多机位剪辑（5 场景 × 3 镜头硬切 + 分镜板，2026-12-19）

> 触发：阶段 AB 交付后用户「继续继续」。补齐阶段 AB「剩余差距」里唯一的影视项：5 条 4 s 单场景短片由「单一机位缓动」升级为「同场景 3 机位硬切」（远景建立 → 中景主体 → 特写细节），同步重建合辑、海报与分镜板。

- **多机位机制（`scripts/blender/render_gallery_scenes.py`）**：`MOTION` 增 `'preview': False` 与 CLI `--shots-preview`；新增 `anim_shots(scene, shots)`（`shots=[(name, lens, f0, [(frame, loc, target), ...]), ...]`：第 1 镜复用场景主相机并改名 `Cam_<name>`，其余经 `add_camera` 新建命名相机；写 `cam['focus_target'] = 首帧注视点`、`cam['shot_name']`、`cam['shot_range']=[f0, f_last]` 并 `anim_camera(cam, keys)`；在 `f0`（37 / 73）建时间线标记 `scene.timeline_markers.new(name, frame=f0).camera = cam` → Blender 渲染视频按标记切机位，硬切落在 1.50 s / 3.00 s）。`finish()` 动效分支改为遍历所有带 `focus_target` 的 CAMERA 逐个 `enable_dof(cam, fstop)`（每相机一个 FocusTarget 空物体）；`--shots-preview` 在 `finish()` 设 FFMPEG 之前分支：`media_type='IMAGE'` / PNG / `resolution_percentage=50` / 16 SPP，按 `shot_range` 排序在每镜中点渲 `%s_shot%d_%s.png` 后返回。5 个 builder 的 `if MOTION['anim']:` 块全部由 `anim_camera(scene.camera, ...)` 改为 `anim_shots(scene, [...])`，其余光效 / 体积动画仍覆盖 1..96 帧。
- **镜头规划**（每镜 3 关键帧首 / 中 / 尾缓慢推拉微动；40–65 mm 焦距；经 15 张预览多轮修正——engine 中景被支撑柱挡改正面低机位、特写避立柱并降曝光；he3 中景切顶 / 灯杆挡改左前、特写过近拉远；habitat 特写正面偏平改 3/4；nav 中景切边、特写过近均拉远）：

| 场景 | A 远景建立 0–1.50 s | B 中景主体 1.50–3.00 s | C 特写细节 3.00–4.00 s |
| --- | --- | --- | --- |
| 01 docking-collar | 42 mm `(-5.2,-13.2,3.5)→(0.9,0,2.55)` | 50 mm `(-5.0,-8.6,2.5)→(0.5,0,1.55)` | 65 mm `(-2.2,-4.6,1.75)→(-0.55,0,1.3)` |
| 02 engine-nozzle | 40 mm `(-11.5,-14.5,2.0)→(0,0.4,3.7)` | 48 mm `(0.3,-9.4,1.3)→(0,0,2.85)` | 58 mm `(1.5,-4.4,1.85)→(0,0,2.42)` |
| 03 he3-cryo-tank | 42 mm `(-6.6,-10.8,2.0)→(-0.5,0.7,1.95)` | 44 mm `(-1.2,-9.4,1.75)→(0.2,0.4,2.05)` | 58 mm `(-1.9,-4.9,3.05)→(0,0,2.5)` |
| 04 habitat-module | 42 mm `(-7.0,-11.4,2.25)→(0,0.9,1.75)` | 46 mm `(-3.2,-7.4,1.85)→(-0.6,1.0,1.65)` | 58 mm `(3.6,-4.2,2.15)→(0.35,0.1,1.4)` |
| 05 nav-beacon | 40 mm `(-6.4,-10.4,1.8)→(0.3,0.5,2.25)` | 40 mm `(-0.8,-8.4,1.3)→(0.7,1.0,2.8)` | 55 mm `(-4.3,-5.3,2.45)→(-1.35,-1.0,3.18)` |

- **全量重渲（约 38 分钟）**：`--anim <5 ids> --out .tmp/showcase/motion --frames 96 --fps 24 --samples 40`（无音轨；docking ~3:50、engine ~11–12 min、he3 ~4:40、habitat ~4:50、nav ~6:40）。抽帧验证：video 帧 35（t=1.458 s）仍 wide、帧 36（t=1.50 s）已 medium，帧 71 medium、帧 72（t=3.00 s）已 close；硬切帧与时间线标记严格对齐（Blender 帧 1 = 视频帧 0）。
- **后处理链**：5 条无音轨原片覆盖 `docs/showcase/motion/<id>.mp4` → Blender Python `compose_motion_audio.py --mux` 混回阶段 Z 专属音轨（`-c:v copy`，4.00 s，RMS -16.0 dBFS、engine -16.6 dBFS，峰值 0.665–0.734）→ 复制 `public/showcase/motion/` → 系统 python `compose_showreel.py` 重建 23.00 s 合辑（score 23.00 s 峰值 0.891 / RMS -16.9 dBFS；`showreel.mp4` 8,037,074 B，旧 7,125,058 B）→ ffmpeg 重抽 6 张海报到 `public/showcase/posters/`：showreel t=1.4 s（57 KB），5 条单场景统一 t=2.2 s 取 B 中景（54 / 52 / 50 / 46 / 33 KB），`scale=1280:720:flags=lanczos -q:v 4`。
- **最终探针**：5 条单场景均 4.00 s / H.264 1600×900 24 fps / AAC 48 kHz 立体声；体积 1,692,570 / 1,611,521 / 1,457,183 / 1,744,004 / 1,335,509 B（1.69 / 1.61 / 1.46 / 1.74 / 1.34 MB）；合辑 23.00 s / 8,037,074 B（8.04 MB）；`docs/showcase/motion/` 与 `public/showcase/motion/` 6 条 sha256 完全一致；镜像合计约 15.9 MB，海报合计约 0.29 MB。
- **分镜板（新增 `scripts/blender/compose_shots_board.py` → `docs/showcase/scenes/shots-board.jpg`，2400×2152 / 约 1.0 MB，副本 `screenshots/motion-shots/shots-board.jpg`）**：Pillow + `imageio_ffmpeg`，从 5 条 `docs/showcase/motion/<id>.mp4` 抽 t=0.75 / 2.25 / 3.50 s 三帧（A / B / C 各一帧，1328×747 抽取后 Lanczos 缩入格）；左侧行头含序号 / 场景标题 / 英文 / 展品名 / tris / 时长 / 硬切时间 + 1.5 : 1.5 : 1.0 s 比例条；3 列分镜格带 A/B/C 景别胶囊、镜号 `0N-A/B/C`、时间区间、抽帧时刻；页眉含 5 场景 × 3 镜与 Blender 5.3 / Cycles 40 SPP / 1600×900 / 24 fps 规格及图例，页脚管线署名。两轮版面修正：行头列加宽至 334 px、英文副标题只取「·」前段、右上图例 / 右下署名按 `textlength` 右对齐、时间角标上移 16 px 防贴底裁切。
- **播放器文案（`src/ui/galleryFilms.ts`）**：5 条单场景 `desc` 改为「三机位硬切：远景建立 → 中景主体 → 特写 …」并保留原光效 / 音效描述；合辑 `desc` 补「场景内 3 机位硬切（1.5 s / 3.0 s）」。
- **验收脚本调整（`scripts/visual/check-gallery-player.mjs`）**：媒体体积阈值 40 KB → 20 KB（暗场 nav-beacon 海报 32 KB，仍足以排除空文件 / 404 占位）；12 项全 PASS，`screenshots/gallery-player/*.jpg` 与 `report.json` 已用多机位版重生成（05 定格 t=7.0 s 为 showreel 场景 02 的 wide 镜头 + 章节 02 金色高亮一致）。
- **门禁**：`npm run build` 0 错；`npm run lint` 0 error（80 warning 既有）；`npm run test` 25 文件 254 通过；`node scripts/visual/check-gallery-player.mjs` 12/12 PASS；`npm run visual:diff` 16/16 通过。
- **范围**：改动 `scripts/blender/render_gallery_scenes.py`、`scripts/visual/check-gallery-player.mjs`、`src/ui/galleryFilms.ts`、`docs/showcase/motion/*.mp4`（6）、`public/showcase/motion/*.mp4`（6）、`public/showcase/posters/*.jpg`（6）、`docs/showcase/README.md`、`docs/REFACTOR-STATUS.md`；新增 `scripts/blender/compose_shots_board.py`、`docs/showcase/scenes/shots-board.jpg`。未改 3D 场景、游戏逻辑与依赖，未改阶段 AB 的组件结构。

## 建模展示馆 · 阶段 AD：EVA 宇航员角色动画（5 场景 10 名宇航员 · 6 种姿态，2026-12-19）

> 触发：阶段 AC 交付后用户「继续」。补齐阶段 AC「剩余差距」里唯一影视项：为 5 条 4 s 多机位短片加入 EVA 宇航员（建模 + 姿态 / 行走 / 引导 / 作业 / 零重力漂浮动画），重渲短片、混音、重建合辑 / 海报 / 分镜板；静态场景图 `docs/showcase/scenes/*.jpg` 保持阶段 AC 版本不动。

- **角色建模（`scripts/blender/render_gallery_scenes.py` 新增 `astro_materials()` / `build_astronaut()` / `anim_astronaut()` / `add_tether()` / `yaw_to()`）**：程序化 EVA 宇航员（脚底 z=0、面向 +Y、高约 1.95 m），空物体枢轴层级 `root → torso(z 0.98) → head(1.585) / shoulder(±0.37,1.47) → elbow(±0.37,1.13)`、`root → hip(±0.17,0.92) → knee(±0.17,0.50)`，父级用 `matrix_parent_inverse = T(-parent_loc)` 保留世界变换；白舱外服 / 阴影灰关节 / 深色手套靴 / 银环 / 金色面罩 / 胸前 DCM + 青琥珀状态灯 / 头盔灯 / 生命背包 PLSS（双 O2 瓶 + 天线 + 顶灯）/ red·blue 识别带；12 个共享 `M_Ast*` 材质；发光指挥棒 `M_AstBaton` emission 25.0 + 每根 30 W 琥珀点光；场景 01 加 28 点二次贝塞尔安全系绳。
- **姿态动画（每 4 帧打关键帧）**：`walk`（路径位移 + 地面 z 取 `th(x,y)` + 髋 / 膝 / 肩 / 肘摆动 + 躯干前倾与反向扭转 + 双频起伏）、`stand`（重心微晃 + 头部扫视）、`point`（单臂前伸指向）、`work`（前倾 0.36 + 双臂交替作业）、`guide`（双手举棒反相挥动 + 躯干扭转）、`float`（零重力缓漂 + 四肢舒展）。
- **角色与站位（10 名，15 张 `--shots-preview` 预览两轮修正）**：01 `Ast01EVA` float @ `(1.6,-1.35,0.52)` + 系绳（wide 右下 / medium 主体 / close 框外）；02 观测组 3 人（Lead point `(-5.55,0.55)` red、Tech stand `(-6.35,1.35)` blue、Wing stand `(4.3,-2.8)` blue，均只在 wide）；03 Walker walk `(-4.6,-2.15)→(-3.9,-1.45)` red + Insp work `(-2.6,0.65)` blue（wide 前景走 + medium 左侧作业全身）；04 Walker walk `(-4.8,-2.3)→(-3.8,-1.6)` red + Cargo work `(-1.9,-1.5)` blue（wide 前景走 + medium 蓝带近景；舱后方案 `(2.2,1.2)` 被红舱遮挡已否决）；05 Marshal guide `(-4.0,-0.7)` red 双棒 + Rim stand `(5.2,-1.4)` blue（wide 左前引导 + 右后观察；原 `(-3.05,-1.35)` 在 medium 左缘露棒，网格搜索左移并出 medium 框；指挥棒 emission 46 → 25 防泛白）。
- **重渲与后处理**：全量渲染约 35 分钟（`.tmp/showcase/motion-ad/render.log`，--samples 40 --frames 96 --fps 24）→ 复制覆盖 `docs/showcase/motion/<id>.mp4` → Blender Python `compose_motion_audio.py --mux`（峰值 0.665–0.734，RMS -16.0 / engine -16.6 dBFS）→ 镜像 `public/showcase/motion/` → `compose_showreel.py` 重建 23.00 s 合辑（8,548,596 B）→ ffmpeg 重抽 6 张海报到 `public/showcase/posters/`（57 / 58 / 52 / 51 / 55 / 34 KB）→ `compose_shots_board.py` 重建分镜板（2400×2152 / 1,055,762 B，底栏文案 STAGE AD + EVA 宇航员角色动画，副本 `screenshots/motion-shots/shots-board.jpg`）。
- **最终探针**：5 条单场景均 4.00 s / H.264 1600×900 24 fps / AAC 48 kHz 立体声；体积 1,805,777 / 1,706,830 / 1,670,185 / 1,913,690 / 1,478,511 B；合辑 23.00 s / 8,548,596 B；docs 与 public 6 条 sha256 全一致。抽帧核对：docking t=0.9 / 2.1 s（漂浮姿态变化 + 金面罩 + 系绳）、engine t=0.7 s（3 人齐在 wide）、he3 t=0.8 / 2.2 s（行走迈步 + 管道旁作业）、habitat t=2.2 s（蓝带作业员左前近景）、nav t=0.55 / 1.35 s（指挥棒挥动 + 右后观察员）。
- **播放器文案（`src/ui/galleryFilms.ts`）**：5 条 `desc` 补角色看点、合辑补「含 EVA 宇航员角色动画」。
- **门禁**：`npm run build` 0 错；`npm run lint` 0 error（80 warning 既有）；`npm run test` 25 文件 254 通过；`node scripts/visual/check-gallery-player.mjs` 12/12 PASS；`npm run visual:diff` 16/16 通过。
- **范围**：改动 `scripts/blender/render_gallery_scenes.py`、`scripts/blender/compose_shots_board.py`（底栏文案）、`src/ui/galleryFilms.ts`、`docs/showcase/motion/*.mp4`（6）、`public/showcase/motion/*.mp4`（6）、`public/showcase/posters/*.jpg`（6）、`docs/showcase/scenes/shots-board.jpg`、`docs/showcase/README.md`、`docs/REFACTOR-STATUS.md`。未改 3D 游戏场景、静态场景图、组件结构、游戏逻辑与依赖。

## 建模展示馆 · 阶段 AE：展品 GLB 接入月面基地实景（5 件前沿装备入世，2026-12-19）

> 触发：阶段 AD 交付后用户「继续」。补齐「剩余差距」长期列第一的项：展示馆 5 件离线 Blender PBR 展品从「展台展品」变为**月面基地实景中的前沿装备**（可走到近前、有碰撞、有交互标签、吃月面光照与环境反射），并在展示馆面板反向标注实景落位。不改 `lunaBaseLayout.ts` 四区排布 / `validateLayout` 规则与 `BASE_MODELS` 22 件外部模型。

- **新增 `src/three/LunaGalleryExhibits.tsx`（288 行）**：`GALLERY_EXHIBITS: GalleryExhibitSpec[]`（id / 展品名 / `/models/gallery/<file>.glb` / 落位 `[x,z]` / `targetSize` / `rotY` / `accent` / `padRadius` / `interactLabel` / 可选 `pulse` 或 `glow`）→ `<GalleryExhibit>` = `<ExhibitPad>` + 可选 `<pointLight>` + `<ModelWrapper>`；`LunaBaseExternal.tsx` 在 `<G9G10Assets />` 之后挂 `<LunaGalleryExhibits />`。
- **落位表（避开四区既有模型、地标与运输车环线 r34/38；`check-spots` 实测基座范围地形起伏均 ≤0.48 m）**：

| 展品 GLB | 坐标 `(x,z)` | 区域 | targetSize | 圆台 r | 主题色 | 特有表现 |
| --- | --- | --- | --- | --- | --- | --- |
| nav-beacon | `(13.5, 22.5)` | 起降区东南缘（出生点右后方约 8 m；距 g9 步行机 9.5 m / g10 救援艇 9.6 m） | 6.2 m | 2.3 m | `#ffb04a` | `G_BeaconLamp` emissiveIntensity 4→14 + 高 5.2 m 点光 2.2↔11.5 / 26 m，2.6 rad/s 正弦脉冲 |
| docking-collar | `(27, 42)` | 发射场东侧（gantry 西南 8 m / g9 机械臂 7.2 m） | 5.2 m | 3.3 m | `#7fe9ff` | 平置对接环试验件 |
| engine-nozzle | `(50, -10)` | 工业区西缘（enginePipes 东南 10.8 m / 灯柱 14 m） | 6.2 m | 3.7 m | `#ffb36b` | 钟形喷口试车件 |
| he3-cryo-tank | `(44, -27)` | 工业区储罐带西侧（ind-tanks-a 西 4.6 m / 主管 z=-42 北 15 m） | 5.4 m | 3.1 m | `#8fe3ff` | 立式低温储罐 |
| habitat-module | `(-13, -51)` | 生活区南缘（走廊 3 西 14.8 m / 主管南 8 m） | 11 m | 6.6 m | `#ff8a70` | `M_HabGlass` 自发光 `#ffcf9a` ×0.85，roughness≤0.18 |

- **贴地圆台 `measurePad` / `<ExhibitPad>`**：圆心 + 16 点基座环 `walkGroundLuna` 采样，台面 = 最高点 + `EXHIBIT_PAD_LIFT` 0.18 m，裙边 = 最低点 − 0.9 m；40 段圆台底半径 ×1.06；台面外圈展品色环（宽封顶 0.52 m、Additive / opacity 0.42 / toneMapped false / 64 段）+ 内圈检修缝（0.34r–0.37r）；全部关闭 raycast。
- **材质融合（`onReady`）**：先 `applyLunarRegolithDust(root, walkGroundLuna(x,z), min(6, max(1.8, targetSize×0.22)))`（信标灯芯 `G_BeaconLamp` 与 `M_HabGlass` 命中 skip 正则不克隆，保留自发光）→ 遍历置 `castShadow=receiveShadow=true`、`envMapIntensity=2.2`、`metalness=min(·,0.8)`（GLB 未写 metallicFactor 默认 1.0 → 月夜/背光面纯金属读不出轮廓）；不套 `applyFilmDesaturation`，保留展示馆彩涂。DEV 写 `window.__lunaExhibits = { ready, meshes, materials }`。
- **ModelWrapper 参数**：`position=[x,z]` + `yOverride=pad.top`、`fit='max'`、`anchor='ground'`、`collision='circle'`、`assetId='exhibit-*'`、`interactLabel`，未改 `ModelWrapper` / `lunaBaseLayout` 本身。
- **展示馆 ↔ 实景互链**：`src/three/gallery-assets.ts` `GalleryAsset` 增可选 `site?: string`（5 件各写实景落位）；`src/ui/GalleryUI.tsx` 底部说明面板在「工艺」后新增「实景 · …」行（有 `site` 才渲染，`gallery` 预设截图已含该行）。
- **无头验收 `scripts/visual/check-luna-exhibits.mjs`（新增 278 行，5/5 PASS）**：系统 Edge headless + SwiftShader（不抢屏；自动起停 5190 dev server）：① 5 件全部 `onReady`（网格数 20 / 25 / 19 / 18 / 24）；② 15 个材质名全部命中；③ `enterWalk()` 进 WALK 后三钩子 `__walkTeleport / __playerSetView / __blockedProbe` 可用；④ 碰撞 5/5（中心 true、`(x+12,z+12)` 空地 false）；⑤ 控制台 0 error。截图 6 张在 `screenshots/luna-exhibits/`（不入 git）：`00-spawn.jpg`（HUD 出生点 221,837 B）、`01-nav-beacon.jpg`（79,718 B）、`02-docking-collar.jpg`（100,032 B）、`03-engine-nozzle.jpg`（85,972 B）、`04-he3-cryo-tank.jpg`（80,773 B）、`05-habitat-module.jpg`（89,179 B）。
- **两轮目检修正**：初版金属件背光面过黑（`envMapIntensity 1.15`）→ 加尘化 + 2.2 + metalness 0.8；对接环 / 喷口机位改到向阳侧；居住舱机位由 9.2 m 拉到 13.7 m 全身入框；圆台环 0.09r 宽在 6.6 m 台上成大橙环 → 封顶 0.52 m、opacity 0.5→0.42。
- **视觉基线**：重捕 `luna`（ok / errors=0 / warnings=0 / 74.7 s）与 `gallery`（ok / errors=0 / warnings=0 / 33.6 s）→ `npm run visual:baseline` 重写 16 张哈希 → `npm run visual:diff` 16/16 通过。
- **门禁**：`npm run build` 0 错（7.33 s）；`npm run lint` 0 error（80 warning 既有）；`npm run test` 25 文件 254 通过；`npm run check:gallery-player` 12/12 PASS；`node scripts/visual/check-luna-exhibits.mjs` 5/5 PASS；`npm run visual:diff` 16/16 通过。
- **范围**：新增 `src/three/LunaGalleryExhibits.tsx`、`scripts/visual/check-luna-exhibits.mjs`；改动 `src/three/LunaBaseExternal.tsx`、`src/three/gallery-assets.ts`、`src/ui/GalleryUI.tsx`、`scripts/visual/baseline-hashes.json`、`docs/showcase/README.md`、`docs/REFACTOR-STATUS.md`。未改四区布局规则、既有 22 件基地模型、游戏逻辑、媒体与依赖。

## 建模展示馆 · 阶段 AF：展品 1024² 贴图 + 顶点烘焙 AO / 曲率磨损遮罩（2026-12-19）

> 触发：阶段 AE 交付后用户「继续」。补齐「剩余差距」第一条「贴图为程序化 512² 单层细节，非高模烘焙 AO / 曲率 / 磨损遮罩」：5 件展品 GLB 全量重建为 **1024² 平铺 PBR + 逐顶点几何烘焙遮罩（glTF COLOR_0）**；无 Cycles、无新依赖、无 src 运行时逻辑改动（仅元数据）。静态场景图 / 短片未重渲（下次重渲自动使用新贴图与顶点色）。

- **`scripts/blender/patch_gallery_textures.py`**：
  - `SIZE 512 → 1024`（albedo sRGB / ORM Non-Color / Normal Non-Color；ORM 仍 `R=1 / G=Roughness / B=Metallic`，节点接线不变，`Mapping` 仍导出 `KHR_texture_transform`）。
  - `STYLES` 增加 `wear` / `dirt` 两列：`titanium .10/.50`、`aluminum .09/.44`、`copper .09/.50`、`iron .10/.90`、`paint .13/.80`、`glass 0/0`；常量 `FLAT=0.92`、`ALBEDO_BOOST=1/FLAT`、`AO_MIN=0.66`、`AO_RAYS=20`。albedo 乘 `boost`（玻璃 / `Emission Strength>1` 的自发光灯芯 `neutral=True`：`boost=1` 且顶点色 `(1,1,1)`）。
  - 新增 `smoothstep()` / `bake_vertex_masks(patched)`（mathutils `BVHTree` + numpy）：仅带材质网格参与（`CollarBore` 切刀无材质 → 不烘焙、不做遮挡体）→ 合并世界空间三角面建 BVH → 逐顶点：
    - **AO**：余弦加权半球 20 射线（Malley `sqrt((i+.5)/K)` + golden-angle + 每顶点相位旋转），射线长 `diag×0.065`（夹 0.05–0.22 m），命中权重 `1−0.45·dist/ao_dist`；`ao_m = 0.66 + 0.34·ao^0.9`。
    - **曲率**：邻接边 `ridge = mean(dot(n_v, (p_v−p_nb)/|…|))`（正=凸棱 / 负=凹缝）；磨损取 `p82–p97` 顶段（`p97<0.11` 的圆顶 / 球冠不磨；簇间差 `<0.03` 时二值选取）并乘 `exposure = clip((ao−0.30)/0.55)^0.8` 与 `0.35+0.65·n1` 世界坐标噪声；积垢 = `clip(凹缝×0.7 + (1−smoothstep(0.38,0.74,ao))×0.55, 0, 1) × (0.40+0.60·n2)`。
    - **合成**：`mul = FLAT·ao_m + wear·wear_gain`，乘 `1 − cavity·dirt_amt·(1−dirt_col)`（`dirt_col=[0.74,0.67,0.58]`）；写入 `color_attributes.new('Col', 'FLOAT_COLOR', 'POINT')` 并设 `active_color` / `render_color_index`。
  - `TEXMETA::` 追加 `bake` 统计；`main()` 在材质 patch 后调用 bake 并打印 `[bake]` 每对象行与 summary。
- **`scripts/blender/texture_gallery_assets.py`**：`export_asset` 追加 `--set export_vertex_color=ACTIVE`（`export_asset.py` 支持 `--set key=value` → `export_vertex_color='ACTIVE'`，否则默认 `MATERIAL` 不会写出 COLOR_0）；`gallery-texture-report.json` 追加 `bake` 字段；docstring 更新阶段 AF。
- **参数标定两轮**：首轮 AO 距离 `0.18×diag`（0.54 m）把围笼内的 `BeaconMast` 压到 mean AO 0.08、磨损阈值 0.055 让 58–90% 顶点带磨损；终版 AO 改局部接触尺度 0.065×diag（实测 0.125–0.191 m）+ 曲率取顶段 + 曝光调制。终版统计（`tex-*.log`）：docking-collar nv 2504 meanAO 0.786 wear 20.6% cav 13.0%；engine-nozzle 5704 / 0.708 / 11.3% / 24.6%；he3-cryo-tank 5236 / 0.714 / 13.5% / 22.2%；habitat-module 6380 / 0.682 / 10.7% / 23.2%；nav-beacon 3222 / 0.714 / 13.7% / 23.7%。
- **GLB 实测（`.tmp/glb-color-check.py`）**：106/106 图元带 `COLOR_0`（normalized USHORT VEC4，值域 0.50–1.0 / 均值 0.69–0.93）且 `baseColorTexture` 全在。体积：docking 132.7→199.7 KB（204,448 B）、engine 224.7→356.2 KB（364,796 B）、he3 191.9→291.6 KB（298,620 B）、habitat 222.2→342.3 KB（350,536 B）、nav 141.3→220.3 KB（225,604 B）；合计 912.8→1,410.2 KB（1,444,004 B，+54.5%）；images 6/9/9/11/9；扩展集不变（meshopt / webp / KHR_texture_transform / habitat clearcoat / nav emissive_strength）。
- **运行时**：GLTFLoader 见 `COLOR_0` 自动 `vertexColors=true`（乘 baseColor，金属 F0 一并受作用）；`ModelGallery` 材质遍历 / `LunaGalleryExhibits.onReady` / `applyLunarRegolithDust` 克隆材质均保留该标志，无代码改动。`src/three/gallery-assets.ts` 更新 `kb`、`maps`（habitat 12→11）与 `craft` 文案（「1024² 贴图组 + 顶点烘焙 AO/凸棱磨损」等）及文件头口径（阶段 AF）。
- **无头验收**：`check-luna-exhibits.mjs` **5/5 PASS**（重生成 6 张 `screenshots/luna-exhibits/*.jpg`）；`check:gallery-player` **12/12 PASS**；无头 Edge 另抓 4 张展示馆近景 `screenshots/af-closeup/{engine-nozzle,habitat-module,nav-beacon,docking-collar}.jpg`（0 error）目检——红漆清漆 / 铝罐 / 钛铜拉丝与倒角在 1024² + 顶点 AO 下层次自然，无压黑或过曝；`capture.mjs luna gallery`（luna 57.3 s / gallery 28.5 s，errors=0 / warnings=0）→ `visual:baseline` 重写 16 张 → `visual:diff` 16/16。
- **门禁**：`npm run build` 0 错；`npm run lint` 0 error（80 warning 既有）；`npm run test` 25 文件 254 通过。
- **范围**：改动 `scripts/blender/patch_gallery_textures.py`、`scripts/blender/texture_gallery_assets.py`、`public/models/gallery/*.glb`（5）、`src/three/gallery-assets.ts`、`scripts/visual/baseline-hashes.json`、`docs/showcase/README.md`、`docs/REFACTOR-STATUS.md`；未改 3D 场景 / 布局 / 媒体 / 依赖。
- **复现**：`python scripts/blender/texture_gallery_assets.py`（全量 41.5 s）→ `python .tmp/glb-color-check.py public/models/gallery/*.glb` → `node scripts/visual/check-luna-exhibits.mjs` → `node scripts/visual/capture.mjs luna gallery; npm run visual:baseline; npm run visual:diff`。
- **剩余差距**（截至阶段 AF，同 README）：顶点级烘焙遮罩为逐顶点（COLOR_0，无独立 2K 图集 UV 烘焙 AO / 曲率贴图，极限特写仍有空间）；短片宇航员为刚体分段（无蒙皮骨骼 / 布料解算）；桌面 exe 未重打（仍为 §307 版本）。

## 建模展示馆 · 阶段 AG：特写巡检模式（3/4 近景相机 + 拖拽轨道 / 滚轮缩放）（2026-12-19）

> 触发：阶段 AF 交付后用户「继续」。补齐「让 1024² 贴图与顶点烘焙 AO / 磨损真正看得见」的前端交互：展示馆新增 **◎ 特写巡检**（顶栏按钮 / `F`；`ESC` 退出；深链 `?view=gallery&closeup=1`）——相机从全景机位平滑飞近当前选中展品（3/4 前侧近景），可拖拽绕展品轨道旋转、滚轮拉近 / 拉远；特写态收起右侧目录与底部大说明卡（历史上遮挡正前方展品下部），改用底部一条窄铭牌 + 四角取景框。不改 GLB / 贴图 / 月面实景 / 游戏逻辑 / 依赖。

| 展品 | 实测模型高 h / 中心 y | 特写距离 | 投影中心（1600×900） | 取景主导方向 |
| --- | --- | --- | --- | --- |
| docking-collar | 0.92 m / 1.08 | 2.34 m | (800, 450) | 水平（扁平宽环，宽 3.1 m；夹取下限 2.25 m） |
| engine-nozzle | 0.78 m / 1.01 | 2.26 m | (793, 449) | 水平（宽钟形喷口，宽 3.3 m） |
| he3-cryo-tank | 3.50 m / 2.37 | 5.53 m | (798, 450) | 竖直（立式储罐） |
| habitat-module | 2.25 m / 1.74 | 3.55 m | (795, 449) | 竖直（横卧居住舱） |
| nav-beacon | 3.60 m / 2.42 | 5.69 m | (797, 450) | 竖直（立式信标塔） |

取景公式：`d = max( h / (2·FILL·tan(vFov/2)), w / (2·FILL·tan(hFov/2)) )`，`FILL = 0.68`、`vFov = 50°`、`hFov = 2·atan(tan(vFov/2)·aspect)`，距离夹取 `[2.25, 7.0]`；`h` 与中心 y 取自 `gallery-model-<id>` 组的 `Box3`（不含展台 / 标签），`w = max(size.x, size.z)`。

- **`src/three/ModelGallery.tsx`**：
  - 新增 `GalleryFocusRig`（`active=closeup`、`assetId`）：四阶段 `wide → enter → inspect → exit`。常量 `INSPECT_AZ=0.48`（右偏 27.5°）`INSPECT_EL=0.24`（俯 13.8°）`INSPECT_FILL=0.68`、`INSPECT_MIN/MAX_DIST=1.75/8`、进入 1.05 s / 切换 0.8 s / 退出 0.9 s（真实时间 + easeInOutCubic）。
  - `inspect` 阶段由球坐标阻尼（`lambda 10 / 10 / 8`）驱动相机；**目标点 = 展台组 `getWorldPosition` 实时世界坐标**——环形展台把新选中展品转到正前方时镜头跟着展品走；拖拽 `tAz -= dx·0.0055`、`tEl = clamp(tEl + dy·0.0042, −0.08, 1.12)`，滚轮 `tDist *= exp(dy·0.0016)`。
  - 进入 / 切换的量测延迟到下一帧 `useFrame`（等 `GalleryModel` 归一化的 layout effect 跑完再量 `Box3`）；特写中切换展品（1–5 / ← →）会重新量测并飞入；退出回到 `GALLERY_CAM_HOME=[0,4.9,15.2]` / `GALLERY_LOOK_HOME=[0,2.1,0]`，清 OrbitControls 残留阻尼后交还 `enabled`。
  - 特写期间**不修改 OrbitControls 的 `target`**（始终是全景点 [0,2.1,0]，避免与 React 下发 props 冲突），近景轨道完全由 rig 驱动相机；进入 / 过渡期间 `controls.enabled=false`（`SceneCanvas` 的 `orbitEnabled={!closeup}` + 命令式双重保险）。
  - `Exhibit`：模型包裹组命名 `gallery-model-<id>`；新增 `hideTag`——特写时隐藏选中展品的悬浮 NameTag sprite（近景下 sprite 放大顶出画面；其余展品标签保留作空间参照）。`ModelGallery` 新增 `closeup?: boolean` prop 并挂载 `<GalleryFocusRig active={closeup} assetId={assetId} />`。
- **`src/three/SceneCanvas.tsx`**：`SceneCanvasProps` 新增 `orbitEnabled?: boolean`（默认 true）与 `orbitDefault?: boolean`（默认 false）；非 mapStyle 的 `OrbitControls` 传 `makeDefault={orbitDefault}`、`enabled={orbitEnabled && !cinematicCamera && orbitControlsEnabled}`（仅展示馆传 `orbitDefault`）。
- **`src/three/gallery-assets.ts`**：导出 `GALLERY_CAM_HOME` / `GALLERY_LOOK_HOME`，`App.tsx` 与 `GalleryFocusRig` 共用单一来源。
- **`src/App.tsx`**：新增 `galleryCloseup` 状态；深链 `?closeup=1`；离开 gallery 视图时复位（`prevViewRef` 守卫，避免首帧 view 默认值冲掉深链）；gallery 分支 `SceneCanvas` 传 `cameraPosition={GALLERY_CAM_HOME} target={GALLERY_LOOK_HOME} orbitEnabled={!galleryCloseup} orbitDefault`，`ModelGallery` 传 `closeup`，`GalleryUI` 传 `closeup/onCloseup`。
- **`src/ui/GalleryUI.tsx`**：顶栏新增「◎ 特写巡检」`data-testid="gallery-closeup-toggle"`，特写态改为「✕ 退出特写 · ESC」`gallery-closeup-exit`；快捷键 `F` 切换 / `ESC` 退出 / 1–5 与 ← → 切换展品仍有效；特写态隐藏右侧目录与底部大信息卡，改为底部窄铭牌 `gallery-closeup-pill`（展品名 / EN / tris / verts / 材质 / 贴图 / GLB KB / 1024² PBR + 顶点烘焙 AO / 磨损 / 操作提示 / 上一个 / 下一个）+ 四角取景框与顶部 `INSPECTION VIEW · 3/4 CLOSE-UP` 徽标 `gallery-closeup-frame`；进入特写自动停掉自动巡展；只读探针 `window.__galleryCloseup`。
- **无头验收（`.tmp/gallery-closeup-ag.mjs`，12/12 PASS，0 error；`screenshots/ag-closeup/report.json`）**：全景按钮存在 → 点击飞入 docking-collar（2.34 m / 投影 800,450）→ 按 2–5 依次重对准 engine-nozzle（2.26 m / 793,449）、he3-cryo-tank（5.53 m / 798,450）、habitat-module（3.55 m / 795,449）、nav-beacon（5.69 m / 797,450）→ 拖拽 `Δ=3.48 m`（[1.12,1.55,7.44] → [−2.09,0.84,6.29]）仍居中 → 滚轮 2.25 → 1.76 m → ESC 退出回 `[0,4.9,15.2]`、目录 / 顶栏恢复 → 全景 OrbitControls 拖拽 `Δ=13.38` → 深链 `?view=gallery&asset=he3-cryo-tank&closeup=1` 直接落位特写（5.52 m / 800,450）。注：无头 SwiftShader 帧率极低，展台环缓动按帧（delta 上限 0.05 s）推进，脚本轮询「展品组转到正前方 ±0.14 m」再截图，而非固定秒数等待（真机 60 fps 约 1 s 内到位）。
- **截图（`screenshots/ag-closeup/`，1600×900 JPEG q86，`report.json` 同目录）**：`00-wide-with-button.jpg`（178.5 KB）、`01-docking-collar.jpg`（156.3 KB）、`02-engine-nozzle.jpg`（166.4 KB）、`03-he3-cryo-tank.jpg`（154.1 KB）、`04-habitat-module.jpg`（153.9 KB）、`05-nav-beacon.jpg`（157.5 KB）、`06-engine-drag-orbit.jpg`（135.7 KB）、`07-engine-zoom-in.jpg`（151.9 KB）、`08-back-wide.jpg`（174.8 KB）。
- **视觉基线**：`node scripts/visual/capture.mjs gallery`（ok / errors=0 / warnings=0 / 27.3 s；顶栏多出「◎ 特写巡检」按钮）→ `npm run visual:baseline` 重写 16 张 → `npm run visual:diff` **16/16 通过**（dHash 全 0，L/C/S 0.0%）。
- **回归**：`npm run check:gallery-player` **12/12 PASS**；`node scripts/visual/check-luna-exhibits.mjs` **5/5 PASS**（GLB / 月面实景未改动）。
- **门禁**：`npm run build` 0 错；`npm run lint` 0 error（80 warning 既有）；`npm run test` 25 文件 254 通过。
- **范围**：改动 `src/three/ModelGallery.tsx`、`src/three/SceneCanvas.tsx`、`src/three/gallery-assets.ts`、`src/App.tsx`、`src/ui/GalleryUI.tsx`、`scripts/visual/baseline-hashes.json`、`docs/showcase/README.md`、`docs/REFACTOR-STATUS.md`；未改 GLB / 贴图 / 月面实景 / 游戏逻辑 / 依赖。
- **复现**：`node .tmp/gallery-closeup-ag.mjs`（12 项 + 9 张截图，约 4–5 分钟）→ `node scripts/visual/capture.mjs gallery; npm run visual:baseline; npm run visual:diff` → `npm run check:gallery-player; node scripts/visual/check-luna-exhibits.mjs`。
- **剩余差距**（截至阶段 AG，同 README）：顶点级烘焙遮罩为逐顶点（COLOR_0，无独立 2K 图集 UV 烘焙 AO / 曲率贴图，极限特写仍有空间）；短片宇航员为刚体分段（无蒙皮骨骼 / 布料解算）；展示馆特写巡检仅支持桌面鼠标拖拽 / 滚轮（无触屏双指手势、无灯光 / 反光板切换）；桌面 exe 未重打（仍为 §307 版本）。

## 建模展示馆 · 阶段 AH：灯光预设（影棚 / 暖金 / 冷峻 / 月面）+ 特写巡检增强（触屏双指 / 双击复位 / 自动环绕）（2026-12-19）

> 触发：阶段 AG 交付后用户「继续」。补齐 AG「剩余差距」里展示馆交互两项（无触屏双指手势、无灯光切换），并让 1024² PBR / 顶点烘焙 AO 能在不同色温下对比；不改 GLB / 贴图 / 月面实景 / 游戏逻辑 / 依赖。

| 预设 | 主光 intensity / color | 轮廓光 | 环境底光 | IBL | 观感 |
| --- | --- | --- | --- | --- | --- |
| 影棚 studio（默认） | 2.30 / #fff2dd | 1.15 #35e0ff | 0.28 #9fc6e8 | 0.62 | 阶段 AG 之前的原三点布光（数值为回归锚点） |
| 暖金 golden | 3.20 / #ffcf8a | 1.90 #ff8a3c | 0.20 #d9a066 | 0.46 | 落日工业摄影，地面 / 展台泛琥珀，钛铜高光更立体 |
| 冷峻 noir | 1.60 / #cfe8ff | 2.60 #35e0ff | 0.12 #6d8fb5 | 0.30 | 压暗环境与暖补光，青蓝轮廓与高反差（质检暗房） |
| 月面 lunar | 3.80 / #fffdf5 | 0.40 #88a6cc | 0.20 #c3ccd6 | 0.22 | 硬顶白日光 + 冷灰月壤反光，接近 LunaGalleryExhibits 实景 |

灯位（主光 `[7.5,13,9]` 带阴影、轮廓 `[-8,4.5,-6]`、顶光 `[0,8.5,0]`、暖补光 `[-6,3.2,7]`、右后 `[7,3,-6]`）固定不变，只改强度 / 颜色 / `scene.environmentIntensity`；`GalleryLightRig` 在 `useFrame` 里按真实帧间隔 `k = 1 − exp(−6·min(delta, 0.6))` 阻尼（60 fps 约 0.5 s，低帧率 1–2 帧落位；首帧直接取精确值，`?light=` 深链不闪）。

- **`src/three/gallery-lights.ts`（新增，纯数据 + 纯函数）**：`GalleryLightId`、`GalleryLightPreset`、`GALLERY_LIGHTS`、`GALLERY_LIGHT_ORDER = ['studio','golden','noir','lunar']`、`GALLERY_LIGHT_DEFAULT = 'studio'`、`isGalleryLightId()`、`nextGalleryLight()`。
- **`src/three/ModelGallery.tsx`**：新增 `GalleryLightRig({ preset })`（6 盏灯加 `name="gal-ambient/gal-key/gal-rim/gal-top/gal-warm/gal-back"` 与 ref，`StudioEnvironment` 移入 rig 内，旧灯位 / 阴影参数原样保留）；`ModelGallery` 新增 `lightPreset?` / `autoOrbit?` props；`GalleryFocusRig` 指针改为多指针 `Map`：单指 / 鼠标左键拖拽旋转、双指 `pairMetrics()` 捏合缩放（`tDist *= prevDist / curDist`）+ 双指连线转角旋转（`tAz −= dAng`）、`touchAction='none'`、`dblclick` 复位（`INSPECT_AZ/EL` + `baseDist`）、`autoOrbit` 时 `tAz += dtCam · 0.34 rad/s`；`inspect` 阻尼帧间隔放宽到 `dtCam = min(delta, 0.25)`。
- **`src/App.tsx`**：新增 `galleryLight`（`?light=` 深链，未知值回退默认）与 `galleryAutoOrbit` 状态；离开 gallery 视图 / 退出特写（`closeup=false`）时复位 `galleryAutoOrbit`；传入 `ModelGallery` / `GalleryUI`。
- **`src/ui/GalleryUI.tsx`**：左侧「灯光 · LIGHT」面板 `data-testid="gallery-light-panel"`，4 枚芯片 `gallery-light-<id>`（`data-active` / `aria-pressed`；选中态用 `holo-btn-gold` 而非 `active` class，不干扰 `.holo-btn.active` 目录识别）；宽景 `top-[104px]` / 特写 `top-[148px]`；`L` 键循环；特写底部铭牌「⟳ 自动环绕」按钮 `gallery-auto-orbit`（开启后「⏸ 停止环绕」）；探针 `__galleryLight` / `__galleryAutoOrbit`；提示文案补双指 / 双击复位 / L 灯光。
- **单测**：新增 `src/ui/__tests__/galleryLights.test.ts`（6 条）—— 默认 studio / 顺序与字典一致、强度为正且颜色为 6 位 hex、studio 数值 = 阶段 AG 硬编码（回归锚点）、四套互不相同、`isGalleryLightId`、`nextGalleryLight` 循环。
- **无头验收（`.tmp/gallery-light-ah.mjs`，16/16 PASS，0 error；`screenshots/ah-lights/report.json`）**：全景面板 4 芯片 + 默认 studio（6 灯 0.28 / 2.3 #fff2dd / 1.15 / 30 / 8 / 9，IBL 0.62）→ 点「暖金」→ 主光 3.199 #ffcf8a / 轮廓 1.899 / IBL 0.460 → `L` 依次 noir 1.601 #cfe8ff → lunar 3.8 #fffdf5 → studio 2.301 #fff2dd → 特写 docking-collar（2.36 m / 投影 800,450 / 面板 top 148）→ 自动环绕 2.6 s 方位角 0.480 → 0.727 rad、距离 2.36 不变 → 关闭后 1.5 s 方位角变化 0 → 合成触屏 PointerEvent：双指 240 → 320 px 使距离 2.36 → 1.859 m、扭转 −0.202 rad、仍居中 → 双击复位 dist 2.361 → 2.351 / az 0.480 → 0.485 / el 0.24 → 0.24 → ESC 退出回 `[0,4.9,15.2]`、面板回 top 104、`.holo-btn.active` 唯一且为目录项 → 4 个 `?asset=habitat-module&closeup=1&light=<id>` 深链（3.546 m / 800,450）主光 / 轮廓 / IBL 全匹配。首轮 15/16（`transition-[top] duration-300` 在无头低帧率下测到过渡起始值 148），去掉过渡类后 16/16。
- **截图（`screenshots/ah-lights/`，1600×900 JPEG q86）**：`00-wide-light-panel.jpg`、`10-auto-orbit-golden.jpg`、`11-touch-pinch-twist.jpg`、`20-light-studio.jpg`、`21-light-golden.jpg`、`22-light-noir.jpg`、`23-light-lunar.jpg`。
- **回归 / 门禁**：`check:gallery-player` 12/12 PASS；`check-luna-exhibits.mjs` 5/5 PASS；`capture.mjs gallery` ok / errors=0 / warnings=0（26.8 s）→ `visual:baseline` 重写 16 张 → `visual:diff` 16/16；`build` 0 错；`lint` 0 error（80 warning 既有）；`test` 26 文件 260 通过。
- **范围**：新增 `src/three/gallery-lights.ts`、`src/ui/__tests__/galleryLights.test.ts`；改动 `src/three/ModelGallery.tsx`、`src/App.tsx`、`src/ui/GalleryUI.tsx`、`scripts/visual/baseline-hashes.json`、`docs/showcase/README.md`、`docs/REFACTOR-STATUS.md`；未改 GLB / 贴图 / 月面实景 / 游戏逻辑 / 依赖。
- **复现**：`node .tmp/gallery-light-ah.mjs`（16 项 + 7 张截图，约 3–4 分钟）→ `node scripts/visual/capture.mjs gallery; npm run visual:baseline; npm run visual:diff` → `npm run check:gallery-player; node scripts/visual/check-luna-exhibits.mjs`。
- **剩余差距**（截至阶段 AH，同 README）：顶点级烘焙遮罩为逐顶点（COLOR_0，无独立 2K 图集 UV 烘焙 AO / 曲率贴图，极限特写仍有空间）；短片宇航员为刚体分段（无蒙皮骨骼 / 布料解算）；灯光预设只改亮度 / 颜色 / IBL（无反光板 / 聚光位置移动、无展品级独立布光）；桌面 exe 未重打（仍为 §307 版本）。

## 建模展示馆 · 阶段 AI：布光方位环（灯组绕 Y 轴旋转 ±15°/步）+ 自动旋光（2026-12-19）

> 触发：阶段 AH 交付后用户「继续」。补齐 AH「剩余差距」里的「灯光预设只改亮度 / 颜色 / IBL，无反光板 / 聚光位置移动」：新增 **布光方位环**——`key / rim / warm / back` 4 盏灯整体绕场地 Y 轴旋转（`−` / 值复位 / `＋` 每步 15°，`[` `]` 快捷键，深链 `?lightAz=120`），并支持 **「↻ 自动旋光」**（0.35 rad/s 持续旋转，金属高光扫过展品）；`top`（在轴上）与 `ambient` 不随方位环转动，`key` 的 2048² 阴影随灯组旋转。不改 GLB / 贴图 / 月面实景 / 游戏逻辑 / 依赖。

| 方位环 | 作用灯 | 不改的灯 | 约定 |
| --- | --- | --- | --- |
| `<group ref={rigRef}>` 绕 Y `rotation.y` | `gal-key`（含阴影）`gal-rim` `gal-warm` `gal-back` | `gal-ambient`、`gal-top`（`[0,8.5,0]` 在轴上）、IBL | `0°` = 阶段 AH 原灯位；归一到 `(-180, 180]`；步长 15° |

- **`src/three/gallery-lights.ts`**：新增 `GALLERY_LIGHT_AZ_STEP = 15`、`normalizeLightAz()`、`stepLightAz(cur, ±1)`、`formatLightAz()`。
- **`src/three/ModelGallery.tsx`**：`GalleryLightRig` 新增 `azimuth / sweep` props 与 `rigRef` group（4 灯移入）；`useFrame` 内 `dtAz = min(delta, 0.6)` 阻尼 `azCur → azTarget`（lambda 8）；`sweep` 时 `azTarget += min(delta, 0.35) · 0.35 rad/s`，关闭后回落到 `degToRad(azimuth)`；`ModelGallery` 新增 `lightAz? / lightSweep?`。
- **`src/App.tsx`**：新增 `galleryLightAz`（`?lightAz=` 深链）/ `galleryLightSweep`；离开 gallery 视图复位 `galleryLightSweep`；传入 `ModelGallery / GalleryUI`。
- **`src/ui/GalleryUI.tsx`**：灯光面板改两行（预设芯片行 + 「◐ 布光方位」`gallery-light-az-dec / -value（复位 0°）/ -inc / -sweep`，选中态仍用 `holo-btn-gold` 不用 `active` class）；`[` `]` ±15°；探针 `__galleryLightAz / __galleryLightSweep`；提示文案补方位键。
- **单测**：`src/ui/__tests__/galleryLights.test.ts` 追加 3 条（共 9 条）：`normalizeLightAz` 回绕 / `stepLightAz` 步进与跨 ±180° / `formatLightAz` 符号。
- **无头验收（`.tmp/gallery-light-ai.mjs`，13/13 PASS，0 error；`screenshots/ai-lightdir/report.json`）**：两行面板（高 64px）+ 默认 0° 原灯位 → 45°：key `[11.667,13,1.061]` 与解析值一致 → 复位 0° → `]` / `[` ±15° → 自动旋光 2.6 s：key +0.486 rad / rim +0.489 rad → 关闭回 0°（−0.002 rad）→ 深链 3 组（engine-nozzle/golden/120 → key `[4.044,13,−10.995]`，2.25 m/800,450；he3-cryo-tank/noir/−60 → key `[−4.044,13,10.995]`，5.519 m；habitat-module/lunar/180 → key `[−7.5,13,−9]`，3.546 m）→ 特写中自动旋光 2.2 s 再转 +0.366 rad → ESC 后方位保持、灯组不变。首轮 12/13（复位后 1.5 s 残差 0.169 m，无头低帧率只推进 1 帧）→ 阻尼帧间隔上限 0.25→0.6 s 后复跑 13/13。
- **截图（`screenshots/ai-lightdir/`，1600×900 JPEG q86）**：`00-wide-light-azimuth.jpg`、`10-closeup-golden-az120.jpg`、`11-closeup-noir-az-60.jpg`、`12-closeup-lunar-az180.jpg`、`13-closeup-sweep.jpg`。
- **回归 / 门禁**：`check:gallery-player` 12/12 PASS；`check-luna-exhibits.mjs` 5/5 PASS；`capture.mjs gallery` ok / errors=0 / warnings=0（27.3 s）→ `visual:baseline` 重写 16 张 → `visual:diff` 16/16；阶段 AH 无头脚本复跑 16/16 PASS；`build` 0 错；`lint` 0 error（80 warning 既有）；`test` 26 文件 263 通过。
- **范围**：改动 `src/three/gallery-lights.ts`、`src/three/ModelGallery.tsx`、`src/App.tsx`、`src/ui/GalleryUI.tsx`、`src/ui/__tests__/galleryLights.test.ts`、`scripts/visual/baseline-hashes.json`、`docs/showcase/README.md`、`docs/REFACTOR-STATUS.md`；未改 GLB / 贴图 / 月面实景 / 游戏逻辑 / 依赖。
- **复现**：`node .tmp/gallery-light-ai.mjs`（13 项 + 5 张截图）→ `node .tmp/gallery-light-ah.mjs`（AH 回归 16 项）→ `node scripts/visual/capture.mjs gallery; npm run visual:baseline; npm run visual:diff` → `npm run check:gallery-player; node scripts/visual/check-luna-exhibits.mjs`。
- **剩余差距**（截至阶段 AI，同 README）：顶点级烘焙遮罩为逐顶点（COLOR_0，无独立 2K 图集 UV 烘焙 AO / 曲率贴图，极限特写仍有空间）；短片宇航员为刚体分段（无蒙皮骨骼 / 布料解算）；布光方位环仍是整组转动（无单灯独立位置 / 高度 / 反光板俯仰、无展品级独立布光）；桌面 exe 未重打（仍为 §307 版本）。

## 建模展示馆 · 阶段 AJ：拍照模式（2.35:1 遮幅 + 水印 + 无界面 PNG 导出）（2026-12-19）

> 触发：阶段 AI 交付后用户「继续」。补齐展示馆「只能在线看 / 截屏必带 HUD」的缺口：新增 **拍照模式**——一键隐藏全部 HUD 与展品悬浮名称标签，只留 2.35:1 变形宽银幕上下黑边 + 右下角水印（`MOVE MOUNTAIN · BLENDER ATELIER` + 展品英文名 / 灯光预设 / 布光方位角），点「⬇ 导出 PNG · 2.35:1」把展示馆 WebGL 画布当前帧按 2.35:1 居中裁剪（离屏 canvas）→ `toBlob('image/png')` → 下载**不含任何界面元素**的 PNG（1600×900 画布 → 1600×681）。不改 GLB / 贴图 / 月面实景 / 游戏逻辑 / 依赖。

| 能力 | 入口 | 行为 |
| --- | --- | --- |
| 拍照模式 | 顶栏「◎ 拍照模式」（宽景 / 特写）、`P` 键、深链 `?photo=1`（可与 `asset / closeup / light / lightAz` 叠加） | 隐藏顶栏 / 灯光面板 / 目录 / 铭牌 / 取景框 / 3D `NameTag`；显示遮幅 + 水印 + 导出条；拖拽 / 滚轮 / 双指缩放仍可构图；进入时停巡展 / 关放映厅 |
| 退出 | `ESC` / `P` / 底部「✕ 退出拍照 · ESC」 | 拍照态 `ESC` 只退出拍照（不退出特写）；恢复进入前状态；离开 gallery 视图自动复位 |
| 导出 PNG | 「⬇ 导出 PNG · 2.35:1」 | `photoCropRect(...)` 居中裁剪 → 离屏 canvas → `toBlob('image/png')` → 下载 `earthgame-gallery-<展品id>-<灯光预设>-az<角度>.png`（正角 `p` / 负角 `m`）；探针 `__galleryPhotoLast = { name, w, h, bytes }` |

- **`src/ui/galleryPhoto.ts`**（新增，纯函数）：`GALLERY_PHOTO_ASPECT = 2.35`、`photoCropRect(width, height, aspect)`（更宽画布高度占满左右裁，更窄画布宽度占满上下裁，像素取整且 ≥1×1）、`photoFileName(assetId, lightId, lightAz)`。
- **`src/three/SceneCanvas.tsx`**：`preserveDrawingBuffer = captureMode || view === 'gallery'`（仅展示馆视图恒开画布缓冲保留；其余场景仍只在 `?capture` 出图会话开启），保证 `canvas.toBlob()` 随时可读当前帧。
- **`src/three/ModelGallery.tsx`**：新增 `photo?: boolean` prop，拍照模式下所有展品 `NameTag`（CanvasTexture sprite，会进 WebGL 帧）一并隐藏，导出图为纯场景。
- **`src/App.tsx`**：新增 `galleryPhoto` 状态（`?photo=1` 深链）；离开 gallery 视图复位；`photo` 透传 `ModelGallery` / `GalleryUI`。
- **`src/ui/GalleryUI.tsx`**：顶栏新增「◎ 拍照模式」（`gallery-photo-toggle`）；拍照态渲染遮幅（`gallery-photo-bar-top/bottom`，`calc((100vh - 100vw / 2.35) / 2)`，1600×900 实测 109.56 px）+ 水印（`gallery-photo-watermark`）+ 底部导出条（`gallery-photo-export` / `gallery-photo-exit`）；`exportPhoto()` 读 `document.querySelector('canvas')` → 离屏裁剪 → `toBlob` → `a[download]`；键盘 `P` 进入、拍照态只响应 `ESC / P` 退出；探针 `__galleryPhoto` / `__galleryPhotoLast`；提示文案补 `P PHOTO` / `P 拍照`。
- **单测**：`src/ui/__tests__/galleryPhoto.test.ts` 7 条——比例常量；1600×900 → `{x:0,y:110,w:1600,h:681}` 且比例误差 < 0.005；900×1600 → `{x:0,y:609,w:900,h:383}`；3200×800 → `{x:660,y:0,w:1880,h:800}`；2350×1000 不裁剪；1×1 / 0×−4 / aspect 0 兜底；文件名正 / 负 / 0 / 四舍五入。
- **无头验收（`.tmp/gallery-photo-aj.mjs`，11/11 PASS，0 error；`screenshots/aj-photo/report.json`）**：宽景按钮 / 默认 `__galleryPhoto=false` → 点击：HUD 全隐藏、遮幅高 109.56 px（top=0 / bottom=900）、水印 `MOVE MOUNTAIN · BLENDER ATELIER` + `DOCKING COLLAR · D-A · STUDIO · AZ 0°` → `ESC` 恢复 HUD、`P` 进入 / 再按 `P` 退出 → `F` 进特写（2.357 m / 投影 800,450）后点拍照：`photo=true` 且 `closeup=true`、铭牌 / 取景框 / 顶栏全隐藏、仍居中 → `ESC` 只退拍照（`closeup=true`、铭牌恢复）→ 深链 `engine-nozzle / golden / lightAz=120 / closeup / photo`（2.25 m / 800,450，水印 `MAIN ENGINE NOZZLE · MK-III · GOLDEN · AZ +120°`）→ 拍照态拖拽 3.164 m 仍居中 → 点「⬇ 导出 PNG · 2.35:1」真实下载 `earthgame-gallery-engine-nozzle-golden-azp120.png`：PNG 魔数正确、IHDR **1600×681**、**910,765 B**（> 80 KB），与 `__galleryPhotoLast` 一致。注：首轮导出图（加隐藏 3D 名称标签前）左上残留「月面居住舱」悬浮标签 → `ModelGallery` 加 `photo` prop 隐藏 `NameTag` 后复跑 11/11。
- **截图（`screenshots/aj-photo/`，1600×900 JPEG q86；导出 PNG 同目录）**：`00-photo-wide-studio.jpg`、`01-photo-closeup-collar.jpg`、`02-photo-closeup-golden-az120.jpg`、`03-photo-closeup-dragged.jpg`、`export-engine-nozzle-golden.png`（1600×681 导出成片）。
- **回归 / 门禁**：`check:gallery-player` 12/12 PASS；`check-luna-exhibits.mjs` 5/5 PASS；`capture.mjs gallery` ok / errors=0 / warnings=0（27.0 s）→ `visual:baseline` 重写 16 张 → `visual:diff` 16/16；阶段 AI 无头脚本 `.tmp/gallery-light-ai.mjs` 复跑 13/13 PASS；`build` 0 错；`lint` 0 error（80 warning 既有）；`test` 27 文件 270 通过。
- **范围**：新增 `src/ui/galleryPhoto.ts`、`src/ui/__tests__/galleryPhoto.test.ts`；改动 `src/three/SceneCanvas.tsx`、`src/three/ModelGallery.tsx`、`src/App.tsx`、`src/ui/GalleryUI.tsx`、`scripts/visual/baseline-hashes.json`、`docs/showcase/README.md`、`docs/REFACTOR-STATUS.md`；未改 GLB / 贴图 / 月面实景 / 游戏逻辑 / 依赖。
- **复现**：`node .tmp/gallery-photo-aj.mjs`（11 项 + 4 张截图 + 导出 PNG）→ `node .tmp/gallery-light-ai.mjs`（AI 回归 13 项）→ `node scripts/visual/capture.mjs gallery; npm run visual:baseline; npm run visual:diff` → `npm run check:gallery-player; node scripts/visual/check-luna-exhibits.mjs`。
- **剩余差距**（截至阶段 AJ，同 README）：顶点级烘焙遮罩为逐顶点（COLOR_0，无独立 2K 图集 UV 烘焙 AO / 曲率贴图，极限特写仍有空间）；短片宇航员为刚体分段（无蒙皮骨骼 / 布料解算）；布光方位环仍是整组转动（无单灯独立位置 / 高度 / 反光板俯仰、无展品级独立布光）；拍照导出为画布分辨率单张 PNG（无 4K 超采样 / 无水印开关 / 无三分构图辅助线 / 无多张连拍）；桌面 exe 未重打（仍为 §307 版本）。

## 建模展示馆 · 阶段 AK：拍照模式 2.0（多画幅 2.35:1 / 16:9 / 1:1 + 三分构图线 + 水印开关 / 烧录）（2026-12-19）

> 触发：阶段 AJ 交付后用户「继续」。补齐 AJ「剩余差距」里的拍照三项（无水印开关 / 无三分构图辅助线 / 仅 2.35:1 单画幅）：3 种画幅（芯片或键盘 `1/2/3`，深链 `?photoAspect=square`），预览遮幅四边按画幅实时计算且与导出裁剪同一裁剪矩形（`photoBars` ↔ `photoCropRect`）；三分构图线（`G` 开关，仅预览不入图）；水印开关（`W` 开关，开启时预览显示并烧录进导出图右下角，关闭导出纯画面）；导出文件名按画幅加后缀（`16:9 → -wide`、`1:1 → -square`，2.35:1 保持原名）。不改 GLB / 贴图 / 月面实景 / 游戏逻辑 / 依赖。

| 画幅 | 比例 | 1600×900 视口遮幅（CSS px） | 导出尺寸 | 文件名后缀 | 快捷键 |
| --- | --- | --- | --- | --- | --- |
| cinema（默认） | 2.35:1 | 上 110 / 下 109 / 左右 0 | 1600×681 | 无 | `1` |
| wide | 16:9 | 四边全 0（全幅） | 1600×900 | `-wide` | `2` |
| square | 1:1 | 左右各 350 / 上下 0 | 900×900 | `-square` | `3` |

- **`src/ui/galleryPhoto.ts`**：新增 `GalleryPhotoAspect`、`GALLERY_PHOTO_ASPECTS`、`GALLERY_PHOTO_ASPECT_ORDER / LABELS / DEFAULT`、`isGalleryPhotoAspect()`、`photoAspectRatio()`、`photoBars(w, h, aspect)`、`photoWatermarkLayout(w, h)`（1600 宽 → 主行 14 px / 副行 10 px / padX 45）；`photoFileName(..., aspect = 'cinema')` 增 `-wide` / `-square` 后缀。
- **`src/App.tsx`**：新增 `galleryPhotoAspect`（`?photoAspect=wide|square` 深链校验）；离开 gallery 视图复位 `cinema`；传入 `GalleryUI`。
- **`src/ui/GalleryUI.tsx`**：四边遮幅（`gallery-photo-bar-top/bottom/left/right`，resize 监听 + `photoBars`）+ 三分构图线（`gallery-photo-grid` + `v1/v2/h1/h2`，默认 true）+ 水印（`photoWatermark` 默认 true，`right: bars.right + 28 / bottom: max(bars.bottom + 14, 70)`——16:9 / 1:1 下黑边为 0 时抬高到控制条上方）；控制条新增画幅芯片（`gallery-photo-aspect-cinema|wide|square`，选中态 `holo-btn-gold`）、`gallery-photo-grid-toggle`、`gallery-photo-watermark-toggle`（◈ 水印 开/关）、导出文案随画幅变化、快捷键提示；拍照态键盘 `ESC/P` 退出、`G` 三分线、`W` 水印、`1/2/3` 画幅；`exportPhoto()` 按画幅裁剪，水印开时用 `photoWatermarkLayout` 排版并 2D canvas 烧录水印（带阴影），`__galleryPhotoLast` 增 `aspect / watermark`；探针 `__galleryPhotoAspect / __galleryPhotoGrid / __galleryPhotoWatermark`。
- **单测**：`src/ui/__tests__/galleryPhoto.test.ts` 追加 9 条（共 16 条）——画幅表；`isGalleryPhotoAspect`；`photoAspectRatio`；`photoBars` cinema / wide / square / 竖屏；文件名后缀；`photoWatermarkLayout` 三组尺寸精确值；极小尺寸兜底。
- **无头验收（`.tmp/gallery-photo-ak.mjs`，11/11 PASS，0 error；`screenshots/ak-photo2/report.json`）**：默认 cinema + 三分线 + 水印 + 3 芯片 → 遮幅 110/109/0/0、三分线 `{0,110,1600,681}` 4 线 → `G` 开关三分线 → `W` 开关水印（按钮 开/关）→ 点 1:1：左右 350 / 上下 0、三分线 `{350,0,900,900}`、水印 right=1222 → 键盘 `2` → 16:9 四边 0、三分线 `{0,0,1600,900}`、水印 right=1572 → 键盘 `1` 回 cinema；`ESC` 后 `P` 再入画幅 / 开关保持 → 深链 `engine-nozzle / golden / lightAz=120 / closeup / photo / photoAspect=square`（左右 350 / 2.25 m / 投影 800,450）→ 水印版导出 `earthgame-gallery-engine-nozzle-golden-azp120-square.png`：IHDR 900×900、837,696 B、`aspect=square / watermark=true` → 关水印再导出：同名 900×900、**823,764 B**（−13,932 B，烧录生效）、`watermark=false`。Pillow 校验水印区（400..900, 790..900）像素差 > 24 共 3,214 个、水印文字条带（580..890, 820..880）最大通道差 195。首轮预览发现 16:9 / 1:1 下水印被控制条遮挡 → 预览水印底距改 `max(bars.bottom + 14, 70)` 后复跑 11/11。
- **截图（`screenshots/ak-photo2/`，1600×900 JPEG q86；导出 PNG 同目录）**：`00-photo-cinema-grid.jpg`、`01-photo-square-grid.jpg`、`02-photo-wide-aspect.jpg`、`03-photo-closeup-square-golden.jpg`、`export-square-watermark.png`（900×900）、`export-square-clean.png`（900×900）。
- **回归 / 门禁**：`check:gallery-player` 12/12 PASS；`check-luna-exhibits.mjs` 5/5 PASS；`capture.mjs gallery` ok / errors=0 / warnings=0（26.7 s）→ `visual:baseline` 重写 16 张 → `visual:diff` 16/16；阶段 AJ 脚本复跑 11/11 PASS；阶段 AI 脚本复跑 13/13 PASS；`build` 0 错；`lint` 0 error（80 warning 既有）；`test` 27 文件 279 通过。
- **范围**：改动 `src/ui/galleryPhoto.ts`、`src/ui/__tests__/galleryPhoto.test.ts`、`src/App.tsx`、`src/ui/GalleryUI.tsx`、`scripts/visual/baseline-hashes.json`、`docs/showcase/README.md`、`docs/REFACTOR-STATUS.md`；未改 GLB / 贴图 / 月面实景 / 游戏逻辑 / 依赖。
- **复现**：`node .tmp/gallery-photo-ak.mjs`（11 项 + 4 张截图 + 2 份导出 PNG）→ `node .tmp/gallery-photo-aj.mjs`（AJ 回归 11 项）→ `node .tmp/gallery-light-ai.mjs`（AI 回归 13 项）→ `node scripts/visual/capture.mjs gallery; npm run visual:baseline; npm run visual:diff` → `npm run check:gallery-player; node scripts/visual/check-luna-exhibits.mjs`。
- **剩余差距**（截至阶段 AK，同 README）：顶点级烘焙遮罩为逐顶点（COLOR_0，无独立 2K 图集 UV 烘焙 AO / 曲率贴图，极限特写仍有空间）；短片宇航员为刚体分段（无蒙皮骨骼 / 布料解算）；布光方位环仍是整组转动（无单灯独立位置 / 高度 / 反光板俯仰、无展品级独立布光）；拍照导出仍为画布分辨率单张 PNG（无 4K 超采样 / 无连拍 / 无焦距 / 景深 / 曝光等相机参数控制）；桌面 exe 未重打（仍为 §307 版本）。

## 建模展示馆 · 阶段 AL：主光仰角（单灯独立高度控制 15°–80°）（2026-12-19）

> 触发：阶段 AK 交付后用户「继续」。开始补齐「布光只能整组转动」的差距——第一项单灯独立控制：**主光仰角**。只移动主光 `gal-key`：沿基准水平方向 (7.5, 9)、以 17.5 m 半径的球面抬升 / 压低（15°–80°，步长 5°，默认 48° ≈ 阶段 AH / AI 原灯位 [7.5, 13, 9]，误差 0.0075 m），与方位环正交叠加（世界坐标 = R_y(azimuth) · `keyLightLocalPosition(elev)`）；灯光面板第三行「☀ 主光仰角 −/值/＋」（点数值复位 48°），键盘 `,` / `.`，深链 `?keyElev=70`；拍照水印第二行追加 `ELEV xx°`（预览与烧录同源）。不改 GLB / 贴图 / 月面实景 / 游戏逻辑 / 依赖。

| 仰角 | gal-key 本地坐标（方位 0°） | 光照效果 | 备注 |
| --- | --- | --- | --- |
| 15°（下限） | [10.821, 4.529, 12.986] | 低侧掠射、长影 | 钳制下限 |
| 48°（默认） | [7.496, 13.005, 8.996] | 阶段 AH / AI 原灯位 | 与原 [7.5, 13, 9] 误差 0.0075 m |
| 68° | [4.197, 16.226, 5.036] | 抬高、阴影变短 | 示例 |
| 80°（上限） | [1.945, 17.234, 2.335] | 近顶光、俯视硬阴影 | 钳制上限 |

- **`src/three/gallery-lights.ts`**：新增 `GALLERY_KEY_ELEV_DEFAULT / MIN / MAX / STEP`、`KEY_LIGHT_RADIUS = 17.5`、`normalizeKeyElev()`（钳制 + 1 位小数，非有限数回退 48）、`stepKeyElev()`、`formatKeyElev()`、`keyLightLocalPosition(elev)`（球面解析灯位）。
- **`src/three/ModelGallery.tsx`**：`GalleryLightRig` 新增 `keyElev` prop；`keyElevCur` 用 `THREE.MathUtils.damp(…, 8, min(delta, 0.6))` 阻尼并写 `key.current.position`，首帧 snap 直接落位（含 `?keyElev=` 深链），与 `rigRef.rotation.y` 方位环正交。`ModelGallery` props 新增 `keyElev`。
- **`src/App.tsx`**：新增 `galleryKeyElev` 状态（`?keyElev=` 深链，`Number.isFinite` 校验 + `normalizeKeyElev` 钳制）；透传 `ModelGallery` / `GalleryUI`。
- **`src/ui/GalleryUI.tsx`**：灯光面板第三行 `gallery-key-elev-dec / value / inc` + 「15°–80° · 单灯」；键盘 `,` / `.`（拍照态停用）；探针 `__galleryKeyElev`；水印预览与导出烧录追加 `· ELEV xx°`；顶栏 / 铭牌 / 宽景提示补 `, . ELEV`（宽景英文提示精简保持单行）。
- **单测**：`src/ui/__tests__/galleryLights.test.ts` 追加 6 条（共 15 条）——常量；`normalizeKeyElev`；`stepKeyElev`；`formatKeyElev`；48 / 15 / 80 解析灯位；17.5 m 半径不变量 + 方向共线 + 仰角单调。全套 `npm run test` **27 文件 285 通过**。
- **无头验收（`.tmp/gallery-key-elev-al.mjs`，10/10 PASS，0 error；`screenshots/al-key-elev/report.json`）**：默认 48° / 第三行控件齐全 / 世界 [7.496, 13.005, 8.996]（距原灯位 0.0075 m）→ ＋×4 → 68° / [4.197, 16.226, 5.036]（解析误差 0.0004）→ `.` → 73°、`,` ×6 → 43° / [8.194, 11.935, 9.832]（误差 0.0005）→ 复位 48° → 钳制 80° / [1.945, 17.234, 2.335]、15° / [10.821, 4.529, 12.986] → 深链 `engine-nozzle / closeup / golden / lightAz=90 / keyElev=70`：`gal-key` = R_y(90°)·keyPos(70) = [4.598, 16.445, -3.832]（误差 0.0005）、特写 2.25 m / 投影 800,450，拍照水印含 `AZ +90° · ELEV 70°`，`ESC` 只退拍照且仰角保持 → `?keyElev=5` 钳 15°、`?keyElev=abc` 回退 48°。
- **截图（`screenshots/al-key-elev/`）**：`00-wide-elev48.jpg`、`01-wide-elev68.jpg`、`02-wide-elev80.jpg`、`03-wide-elev15.jpg`、`04-closeup-golden-az90-elev70.jpg`、`05-photo-watermark-elev70.jpg`。
- **回归 / 门禁**：`build` 0 错；`lint` 0 error（80 warning 既有）；`test` 27 文件 285 通过；`check:gallery-player` 12/12；`check-luna-exhibits.mjs` 5/5；`capture.mjs gallery` ok / errors=0 / warnings=0（28.2 s）→ `visual:baseline` 重写 16 张 → `visual:diff` 16/16；阶段 AH 16/16 PASS、AI 13/13 PASS、AJ 11/11 PASS、AK 11/11 PASS。
- **范围**：改动 `src/three/gallery-lights.ts`、`src/three/ModelGallery.tsx`、`src/App.tsx`、`src/ui/GalleryUI.tsx`、`src/ui/__tests__/galleryLights.test.ts`、`scripts/visual/baseline-hashes.json`、`docs/showcase/README.md`、`docs/REFACTOR-STATUS.md`；未改 GLB / 贴图 / 月面实景 / 游戏逻辑 / 依赖。
- **复现**：`node .tmp/gallery-key-elev-al.mjs`（10 项 + 6 张截图）→ `node .tmp/gallery-light-ah.mjs`（AH 16 项）→ `node .tmp/gallery-light-ai.mjs`（AI 13 项）→ `node .tmp/gallery-photo-aj.mjs; node .tmp/gallery-photo-ak.mjs`（AJ / AK 各 11 项）→ `node scripts/visual/capture.mjs gallery; npm run visual:baseline; npm run visual:diff` → `npm run check:gallery-player; node scripts/visual/check-luna-exhibits.mjs`。
- **剩余差距**（截至阶段 AL，同 README）：顶点级烘焙遮罩为逐顶点（COLOR_0，无独立 2K 图集 UV 烘焙 AO / 曲率贴图，极限特写仍有空间）；短片宇航员为刚体分段（无蒙皮骨骼 / 布料解算）；展示馆灯光已支持 4 套预设 + 方位环 + 主光仰角（单灯独立高度，阶段 AL），但其余 3 盏造型灯（轮廓 / 暖补 / 后轮廓）仍随方位环整组固定（无单灯独立方位 / 反光板俯仰、无展品级独立布光）；拍照导出仍为画布分辨率单张 PNG（无 4K 超采样 / 无连拍 / 无焦距 / 景深 / 曝光等相机参数控制）；桌面 exe 未重打（仍为 §307 版本）。

## 建模展示馆 · 阶段 AM：曝光补偿（EV −2…+2 实时调渲染器曝光）（2026-12-19）

> 触发：阶段 AL 交付后用户「继续」。补齐「画面 / 拍照只能靠灯光强弱，不能直接调曝光」的缺口：**曝光补偿（EV）**——`gl.toneMappingExposure = 0.78 × 2^EV`（0.78 与 StudioEnvironment 展示间基准曝光对齐），范围 −2…+2 EV、步长 0.5 EV、默认 0.0 EV（阶段 AH–AL 默认画面不变）；灯光面板第四行「◉ 曝光补偿 −/值/＋」（点数值复位 0.0 EV），键盘 `-` / `=`（宽景 / 特写 / 拍照态均可实时调），深链 `?ev=1`；拍照水印第二行追加 `EV +1.0`（预览与导出烧录同源）。不改 GLB / 贴图 / 月面实景 / 游戏逻辑 / 依赖。

| EV | 亮度倍率 2^EV | toneMappingExposure | 观感 | 快捷键 |
| --- | --- | --- | --- | --- |
| −2.0（下限） | ×0.25 | 0.195 | 极暗氛围 | `-` ×4 |
| −1.0 | ×0.5 | 0.39 | 低调压暗 | |
| 0.0（默认） | ×1 | 0.78 | 阶段 AH–AL 原画面 | 点数值复位 |
| +1.0 | ×2 | 1.56 | 高调提亮 | |
| +1.5 | ×2.83 | 2.206 | 亮拍 | |
| +2.0（上限） | ×4 | 3.12 | 极亮高调 | `=` ×4 |

- **`src/three/gallery-lights.ts`**：新增 `GALLERY_EXPOSURE_DEFAULT / MIN / MAX / STEP`、`GALLERY_BASE_EXPOSURE = 0.78`、`normalizeExposure()`（钳制 + 2 位小数，非有限数回退 0）、`stepExposure()`、`formatExposure()`（`0.0` / `+0.5` / `-1.0`）、`exposureFactor()`、`galleryToneMappingExposure()`。
- **`src/three/ModelGallery.tsx`**：`GalleryLightRig` 新增 `exposure` prop，`useThree((s) => s.gl)` 取渲染器；`evCur` 以 `damp(…, 8, min(delta, 0.6))` 阻尼，逐帧写 `gl.toneMappingExposure = galleryToneMappingExposure(evCur.current)`，首帧 snap 落位（含 `?ev=` 深链）；离开 gallery 由 StudioEnvironment 卸载清理恢复原曝光。`ModelGallery` props 新增 `exposure`。
- **`src/App.tsx`**：新增 `galleryExposure` 状态（`?ev=` 深链，`Number.isFinite` + `normalizeExposure`）；透传 `ModelGallery` / `GalleryUI`。
- **`src/ui/GalleryUI.tsx`**：面板第四行 `gallery-exposure-dec / value / inc` + 「−2…+2 EV」；键盘 `-` / `=`（拍照态分支同样响应）；探针 `__galleryExposure`；水印预览与烧录追加 `· EV xx`；特写顶栏 / 铭牌 / 拍照控制条提示补 `- = EV` / `- = 曝光`（宽景英文顶栏保持单行不变）。
- **单测**：`src/ui/__tests__/galleryLights.test.ts` 追加 6 条（共 21 条）——曝光常量；`normalizeExposure`；`stepExposure`；`formatExposure`；`exposureFactor`；`galleryToneMappingExposure`。全套 `npm run test` **27 文件 291 通过**。
- **无头验收（`.tmp/gallery-exposure-am.mjs`，11/11 PASS，0 error；`screenshots/am-exposure/report.json`）**：默认 0.0 EV / gl 0.78 → ＋×3 → +1.5 EV / gl **2.2062** → `-` ×5 → -1.0 EV / gl **0.39** → 复位 0.0 EV / gl 0.78 → 钳制 +2.0 EV / 3.12、−2.0 EV / 0.195 → 深链 `engine-nozzle / closeup / golden / lightAz=90 / keyElev=70 / ev=1`：探针 1 / `+1.0 EV` / gl 1.56，`gal-key` 仍为 [4.598, 16.445, -3.832]（与 AL 叠加成立）、特写 2.25 m / 投影 800,450 → 拍照水印 `… AZ +90° · ELEV 70° · EV +1.0`，导出 `earthgame-gallery-engine-nozzle-golden-azp90.png` 1600×681、974,525 B（Pillow 平均亮度 99.18）、`__galleryPhotoLast` 一致 → 拍照态 `-` → +0.5 EV / gl 1.1031 / 水印 `EV +0.5`，`=` → 回 +1.0 EV / 1.56 → `ESC` 只退拍照（closeup / ev / keyElev 保持）→ `?ev=99` 钳 +2.0 EV、`?ev=abc` 回退 0.0 EV。Pillow 平均亮度：默认 23.78 / +1.5 EV 42.10 / −1.0 EV 16.55 / −2.0 EV 11.90（单调变化）。
- **截图（`screenshots/am-exposure/`）**：`00-wide-ev0.jpg`、`01-wide-ev-p1.5.jpg`、`02-wide-ev-m1.jpg`、`03-wide-ev-m2.jpg`、`04-closeup-golden-az90-elev70-ev1.jpg`、`05-photo-closeup-ev1.jpg`、`export-closeup-ev1.png`（1600×681）。
- **回归 / 门禁**：`build` 0 错；`lint` 0 error（80 warning 既有）；`test` 27 文件 291 通过；`check:gallery-player` 12/12；`check-luna-exhibits.mjs` 5/5；`capture.mjs gallery` ok / errors=0 / warnings=0（27.0 s）→ `visual:baseline` 重写 16 张 → `visual:diff` 16/16；阶段 AH 16/16、AI 13/13、AJ 11/11、AK 11/11、AL 10/10 全部 PASS。
- **范围**：改动 `src/three/gallery-lights.ts`、`src/three/ModelGallery.tsx`、`src/App.tsx`、`src/ui/GalleryUI.tsx`、`src/ui/__tests__/galleryLights.test.ts`、`scripts/visual/baseline-hashes.json`、`docs/showcase/README.md`、`docs/REFACTOR-STATUS.md`；未改 GLB / 贴图 / 月面实景 / 游戏逻辑 / 依赖。
- **复现**：`node .tmp/gallery-exposure-am.mjs`（11 项 + 6 张截图 + 导出 PNG）→ `node .tmp/gallery-key-elev-al.mjs`（AL 10 项）→ `node .tmp/gallery-light-ah.mjs; node .tmp/gallery-light-ai.mjs`（AH 16 / AI 13 项）→ `node .tmp/gallery-photo-aj.mjs; node .tmp/gallery-photo-ak.mjs`（AJ / AK 各 11 项）→ `node scripts/visual/capture.mjs gallery; npm run visual:baseline; npm run visual:diff` → `npm run check:gallery-player; node scripts/visual/check-luna-exhibits.mjs`。
- **剩余差距**（截至阶段 AM，同 README）：顶点级烘焙遮罩为逐顶点（COLOR_0，无独立 2K 图集 UV 烘焙 AO / 曲率贴图，极限特写仍有空间）；短片宇航员为刚体分段（无蒙皮骨骼 / 布料解算）；展示馆灯光已支持 4 套预设 + 方位环 + 主光仰角（单灯独立高度，阶段 AL），但其余 3 盏造型灯（轮廓 / 暖补 / 后轮廓）仍随方位环整组固定（无单灯独立方位 / 反光板俯仰、无展品级独立布光）；拍照已支持多画幅 + 三分线 + 水印 + 曝光补偿（阶段 AJ–AM），但导出仍为画布分辨率单张 PNG（无 4K 超采样 / 无连拍 / 无焦距 / 景深 / 白平衡等其余相机参数）；桌面 exe 未重打（仍为 §307 版本）。

## 建模展示馆 · 阶段 AN：主光方位（单灯独立方位偏移 ±180°）（2026-12-19）

> 触发：阶段 AM 交付后用户「继续」。延续 AL「只动主光单灯」的思路：**主光独立方位（Key Azimuth）**——在整组布光方位环（4 盏灯绕 Y 轴旋转）之外，再给主光 `gal-key` 叠加相对方位环的独立偏移 `keyAz`（±180°、步长 15°、默认 0°）：世界坐标 = R_y(azimuth + keyAz) · keyPos(elev)，其余 3 盏造型灯（轮廓 / 暖补 / 后轮廓）仍随方位环整组转动、不受 `keyAz` 影响。灯光面板在「主光仰角」与「曝光补偿」之间新增第五行「☀ 主光方位 −/值/＋」（点数值复位 0°），键盘 `;` / `'`（±15°），深链 `?keyAz=120`；拍照水印第二行末尾追加 `· KAZ +120°`（预览与导出烧录同源）。不改 GLB / 贴图 / 月面实景 / 游戏逻辑 / 依赖。

| keyAz（默认仰角 48°） | 显示 | 主光局部坐标 | 说明 |
| --- | --- | --- | --- |
| 0°（默认） | `0°` | [7.496, 13.005, 8.996] | 与阶段 AL 灯位一致（半径 17.5 m） |
| +15° | `+15°` | [9.569, 13.005, 6.749] | `'` 键一步 |
| +45° | `+45°` | [11.662, 13.005, 1.060] | ＋ 键 ×3 |
| +90° | `+90°` | [8.996, 13.005, -7.496] | 主光转到侧后 |
| +180° | `+180°` | [-7.496, 13.005, -8.996] | 主光正对背面 |
| −90° | `-90°` | [-8.996, 13.005, 7.496] | |
| +195° → 归一 −165° | `-165°` | [-9.569, 13.005, -6.749] | 回绕后与 +195° 等价 |
| 叠加示例：az 30° + keyAz 120° + elev 60° | `+120°` | R_y(150°)·keyPos(60) = [-1.490, 15.155, -8.622] | 世界坐标 = R_y(az+keyAz)·keyPos(elev)；轮廓灯 = R_y(30°)·[-8,4.5,-6] = [-9.928, 4.5, -1.196]（只动主光） |
| 叠加边界：`?keyAz=200` | `-160°` | [-10.121, 13.005, -5.889] | 深链先 `Number.isFinite` 再 `normalizeLightAz` |

- **`src/three/gallery-lights.ts`**：新增 `GALLERY_KEY_AZ_DEFAULT = 0`、`GALLERY_KEY_AZ_STEP = 15`、`stepKeyAz()`（复用 `normalizeLightAz` 归一到 (−180, 180]）、`keyLightAzPosition(elevDeg, azOffsetDeg)`（把 `keyLightLocalPosition(elev)` 绕 Y 旋转 `keyAz`，沿用阶段 AI 灯组旋转约定 `x' = x cosθ + z sinθ, z' = −x sinθ + z cosθ`）。
- **`src/three/ModelGallery.tsx`**：`GalleryLightRig` 新增 `keyAz` prop（默认 0）；`keyAzCur` 以 `damp(…, 8, min(delta, 0.6))` 阻尼、首帧 snap 落位（含 `?keyAz=` 深链）；逐帧写 `key.current.position.set(...keyLightAzPosition(keyElevCur.current, keyAzCur.current))`；仅移动 `gal-key`，其余 3 盏仍在 rig group 内随方位环旋转。`ModelGallery` props 新增 `keyAz`。
- **`src/App.tsx`**：新增 `galleryKeyAz` 状态（`?keyAz=` 深链，`Number.isFinite` 校验后 `normalizeLightAz` 归一）；离开 gallery 不复位（与 lightAz / keyElev / exposure 同口径）；透传 `ModelGallery` / `GalleryUI`。
- **`src/ui/GalleryUI.tsx`**：灯光面板在「☀ 主光仰角」行之后、「◉ 曝光补偿」行之前插入「☀ 主光方位」行（`gallery-key-az-dec / value / inc`，数值按钮点击复位 0°，右侧「±180° · 独立」）；键盘 `;` / `'` ±15°（宽景 / 特写生效，拍照态保持既有 `-`/`=` 等构图快捷键不变）；探针 `window.__galleryKeyAz`；水印预览与 `exportPhoto` 烧录在 EV 之后追加 ` · KAZ ${formatLightAz(keyAz)}`（既有 `展品 · 灯光 · AZ · ELEV · EV` 顺序不变，兼容 AH–AM 回归）；特写顶栏英文提示补 `· ; ' KAZ`，窄铭牌补 `; ' 主光方位`，宽景顶栏保持单行不变。
- **单测**：`src/ui/__tests__/galleryLights.test.ts` 追加 5 条（共 26 条）——`GALLERY_KEY_AZ_DEFAULT / STEP` 与 `stepKeyAz` 步进回绕；`keyAz = 0` 与 `keyLightLocalPosition` 完全一致；±90 / 180 / 45 / 15 / elev 60 + 150 解析值；旋转半径恒为 17.5 m、y 不变；越界归一（195 → −165、360 → 0、NaN → 0）。全套 `npm run test` **27 文件 296 通过**。
- **无头验收（`.tmp/gallery-key-az-an.mjs`，10/10 PASS，0 error；`screenshots/an-key-az/report.json`）**：宽景默认第五行控件齐全、`__galleryKeyAz=0`、显示 `0°`、`gal-key ≈ [7.496, 13.005, 8.996]`、`gal-rim = [-8, 4.5, -6]` → 点「＋」×3 → `+45°`、`gal-key = [11.662, 13.005, 1.060]`（误差 0.0003）、`gal-rim` 不变 → 键盘 `'` ×2 → `+75°`、`;` ×4 → `+15°`、`gal-key = [9.569, 13.005, 6.749]` → 点数值复位 → `0°`、`gal-key` 回 [7.496, 13.005, 8.996] → 回绕：＋×13 → 195° 归一 `-165°`（`gal-key = [-9.569, 13.005, -6.749]`），再 −×2 → −195° 归一 `+165°` → 深链 `?asset=he3-cryo-tank&closeup=1&light=noir&lightAz=30&keyAz=120&keyElev=60&ev=-0.5`：显示 `+120°` / `60°` / `-0.5 EV`，`gal-key = R_y(150°)·keyPos(60) = [-1.490, 15.155, -8.622]`，`gal-rim = R_y(30°)·[-8,4.5,-6] = [-9.928, 4.5, -1.196]`，特写距离 5.519 m、展品投影 [800, 450] 居中 → `P` 拍照：水印含 `HE-3 CRYO STORAGE TANK · NOIR · AZ +30° · ELEV 60° · EV -0.5 · KAZ +120°`，导出 `earthgame-gallery-he3-cryo-tank-noir-azp30.png` 1600×681、696,079 B（Pillow 平均亮度 24.56），`__galleryPhotoLast` 与文件一致 → 拍照态 `ESC` 只退拍照（closeup=true / photo=false，keyAz=120 / keyElev=60 / ev=-0.5 保持）→ 深链归一 / 容错：`?keyAz=200` → `-160°`（`gal-key = [-10.121, 13.005, -5.889]`），`?keyAz=abc` → 回退 `0°`。
- **截图（`screenshots/an-key-az/`）**：`00-wide-kaz0.jpg`（默认 0°，平均亮度 23.87）、`01-wide-kaz45.jpg`（+45°，24.45）、`02-closeup-noir-az30-kaz120-elev60-ev-m0.5.jpg`（23.70）、`03-photo-kaz120.jpg`（19.47）、`export-he3-cryo-tank-kaz120.png`（1600×681，24.56）。
- **回归 / 门禁**：`build` 0 错；`lint` 0 error（80 warning 既有）；`test` 27 文件 296 通过；`check:gallery-player` 12/12；`check-luna-exhibits.mjs` 5/5；`capture.mjs gallery` ok / errors=0 / warnings=0（27.5 s）→ `visual:baseline` 重写 16 张 → `visual:diff` 16/16；阶段 AH 16/16、AI 13/13、AJ 11/11、AK 11/11、AL 10/10、AM 11/11 全部 PASS。
- **范围**：改动 `src/three/gallery-lights.ts`、`src/three/ModelGallery.tsx`、`src/App.tsx`、`src/ui/GalleryUI.tsx`、`src/ui/__tests__/galleryLights.test.ts`、`scripts/visual/baseline-hashes.json`、`docs/showcase/README.md`、`docs/REFACTOR-STATUS.md`；未改 GLB / 贴图 / 月面实景 / 游戏逻辑 / 依赖。
- **复现**：`node .tmp/gallery-key-az-an.mjs`（10 项 + 4 张截图 + 导出 PNG）→ `node .tmp/gallery-exposure-am.mjs`（AM 11 项）→ `node .tmp/gallery-key-elev-al.mjs`（AL 10 项）→ `node .tmp/gallery-light-ah.mjs; node .tmp/gallery-light-ai.mjs`（AH 16 / AI 13 项）→ `node .tmp/gallery-photo-aj.mjs; node .tmp/gallery-photo-ak.mjs`（AJ / AK 各 11 项）→ `node scripts/visual/capture.mjs gallery; npm run visual:baseline; npm run visual:diff` → `npm run check:gallery-player; node scripts/visual/check-luna-exhibits.mjs`。
- **剩余差距**（截至阶段 AN，同 README）：顶点级烘焙遮罩为逐顶点（COLOR_0，无独立 2K 图集 UV 烘焙 AO / 曲率贴图，极限特写仍有空间）；短片宇航员为刚体分段（无蒙皮骨骼 / 布料解算）；展示馆灯光已支持 4 套预设 + 方位环 + 主光仰角 + 主光独立方位（单灯独立偏移 ±180°，阶段 AN），但其余 3 盏造型灯（轮廓 / 暖补 / 后轮廓）仍随方位环整组固定（无单灯独立方位 / 反光板俯仰 / 强度与色温独立调节、无展品级独立布光）；拍照已支持多画幅 + 三分线 + 水印 + 曝光补偿（阶段 AJ–AM），但导出仍为画布分辨率单张 PNG（无 4K 超采样 / 无连拍 / 无焦距 / 景深 / 白平衡等其余相机参数）；桌面 exe 未重打（仍为 §307 版本）。

## 建模展示馆 · 阶段 AO：镜头视场角 FOV（相机参数第二项：24°–72° + 全画幅等效焦距）（2026-12-19）

> 触发：阶段 AN 交付后用户「继续」。延续 AM「相机参数」序列（第一项曝光补偿 → 第二项镜头视场）：**镜头视场角（垂直 FOV）**——直接调透视相机 `camera.fov`（默认 50° 与 SceneCanvas 的 `camera={{ fov: 50 }}` 对齐），范围 24°–72°、步长 2°：数值越大越广角（画面更宽、透视夸张），越小越长焦（视角收窄、空间压缩感）；面板辅助文案实时显示**全画幅 35 mm 等效焦距** `f = 12 / tan(FOV / 2)`（24 mm 片门高，50° ≈ 26 mm、24° ≈ 56 mm、72° ≈ 17 mm）。灯光面板第六行「◎ 镜头视场 −/值/＋ + 焦距辅助」（点数值复位 50°），键盘 `Z` 长焦 −2° / `X` 广角 +2°（宽景 / 特写 / 拍照态均生效），深链 `?fov=30`；拍照水印第二行末尾追加 `· FOV 30°`（预览与导出烧录同源）。特写巡检取景距离改为按**目标 FOV** 反推（深链 `closeup=1&fov=30` 首帧不失准），并把特写最远距离上限 8 → 14 m（长焦 24° 下 68% 占画面需后退 ≈12.1 m）；离开展示馆时把相机 FOV 还原 50°。不改 GLB / 贴图 / 月面实景 / 游戏逻辑 / 依赖。

| FOV（默认 50°） | 全画幅等效焦距 | 观感 | 快捷键 |
| --- | --- | --- | --- |
| 24°（下限） | ≈56 mm | 长焦：视角收窄、空间压缩感 | `Z` ×13（从 50° 起） |
| 30° | ≈45 mm | 中长焦特写 | `?fov=30` 深链 |
| 36° | ≈37 mm | 偏窄人像焦段 | `Z` ×7 |
| 40° | ≈33 mm | 标准偏窄 | |
| 48° | ≈27 mm | 略收 | `Z` ×1 |
| 50°（默认） | ≈26 mm | SceneCanvas 默认相机；阶段 AH–AN 原画面 | 点数值复位 |
| 52° | ≈25 mm | 略放 | `X` ×1 |
| 60° | ≈21 mm | 广角 | |
| 72°（上限） | ≈17 mm | 超广角：透视夸张、展品阵列全景 | `X` ×11（从 50° 起） |

- **`src/three/gallery-lights.ts`**：新增 `GALLERY_FOV_DEFAULT = 50` / `MIN = 24` / `MAX = 72` / `STEP = 2`、`normalizeFov()`（钳制 + 1 位小数，非有限数回退 50）、`stepFov()`（±2° 步进，在 24° / 72° 处钳制）、`formatFov()`（`50°` / `50.4°`）、`fovToFocal35()`（`12 / tan(FOV / 2)`，保留 1 位小数）、`formatFocal35()`（`≈26mm`，由未取整焦距四舍五入到整数毫米，避免 56.46→56.5→57 的二次进位；该细节在单测首跑时发现并修正）。
- **`src/three/ModelGallery.tsx`**：`GalleryLightRig` 新增 `fov` prop；`useThree((s) => s.camera)` 取透视相机，`fovCur` 用 `damp(…, 8, min(delta, 0.6))` 阻尼、首帧 snap 直接落位（含 `?fov=` 深链），逐帧在 `|camera.fov − fovCur| > 1e-3` 时写 `camera.fov` + `updateProjectionMatrix()`；组件卸载 cleanup 把 `camera.fov` 还原 50°（避免 NASA 展示间等不自设 FOV 的视图继承展示馆镜头）。`GalleryFocusRig` 新增 `fov` prop，`fitDistance()` 改用目标 `fov`（而非相机当前 `camera.fov`）——深链 `closeup=1&fov=30` 首帧量取即按 30° 反推；`INSPECT_MAX_DIST` 8 → 14 m。`ModelGallery` props 新增 `fov` 并透传两处。
- **`src/App.tsx`**：新增 `galleryFov` 状态（`?fov=` 深链，`Number.isFinite` 校验后 `normalizeFov` 钳制到 24–72）；离馆不复位（与 lightAz / keyElev / exposure / keyAz 同口径）；透传 `ModelGallery` / `GalleryUI`。
- **`src/ui/GalleryUI.tsx`**：灯光面板在「◉ 曝光补偿」之后新增第六行「◎ 镜头视场」`gallery-fov-dec / value / inc`（数值按钮点击复位 50°）+ 焦距辅助 `gallery-fov-focal`（`≈26mm`，悬停提示换算公式）；键盘 `Z` 长焦 −2° / `X` 广角 +2°（宽景 / 特写分支与**拍照态分支**均响应，拍照态在 `-`/`=` 曝光之后处理）；探针 `window.__galleryFov`；水印预览与 `exportPhoto` 烧录在 KAZ 之后追加 ` · FOV ${formatFov(fov)}`（既有 `展品 · 灯光 · AZ · ELEV · EV · KAZ` 顺序不变，兼容 AN 回归）；特写顶栏英文提示补 `· Z X FOV`，窄铭牌补 `Z X 视场`，拍照控制条提示补 `Z X 视场`；宽景顶栏保持单行不变。
- **单测**：`src/ui/__tests__/galleryLights.test.ts` 追加 6 条（共 32 条）——FOV 常量与默认值在范围内且落在步进网格；`normalizeFov` 钳制 / 1 位小数 / 非有限回退；`stepFov` 步进、边界钳制、13 步 Z 到 24° 与 11 步 X 到 72°、NaN 起点；`formatFov`；`fovToFocal35` 解析值（50→25.7、24→56.5、30→44.8、26→52.0、60→20.8、48→27.0、72→16.5）与单调递减、越界先钳制；`formatFocal35`（≈26 / 56 / 45 / 21 / 17 mm，NaN → ≈26mm）。全套 `npm run test` 27 文件 **302 通过**。
- **无头验收（`.tmp/gallery-fov-ao.mjs`，11/11 PASS，0 error；`screenshots/ao-fov/report.json`）**：宽景默认第六行控件齐全（1600×900 面板 top 104 / 高 160 / 宽 327，较 AN 的 136 高 +24）、`__galleryFov=50`、显示 `50°`、焦距 `≈26mm`、`__r3camera.fov = 50`、相机位 [0, 4.9, 15.2] → 点「−」×5 → `40°` / `≈33mm`，相机 fov 阻尼到 **40.000**，相机位置仍 [0, 4.9, 15.2]（只改投影不改机位）→ 键盘 `Z` ×2 → `36°` / `≈37mm`，`X` ×8 → `52°` / `≈25mm`，相机 fov **52.000** → 点数值复位 → `50°` / `≈26mm` / fov 50.000 → 钳制：`Z` ×20 → `24°` / `≈56mm` / fov **24.000**，`X` ×30 → `72°` / `≈17mm` / fov **72.000** → 深链 `?asset=he3-cryo-tank&closeup=1&light=noir&lightAz=30&keyAz=120&keyElev=60&ev=-0.5&fov=30`：探针 30 / 显示 `30°` / `≈45mm` / 相机 fov **30.000**，特写取景距离 **9.605 m**（= 5.519 × tan 25° / tan 15°，与按目标 FOV 反推完全一致；若仍按 50° 会是 5.519），展品投影 **[800, 450]** 居中 → `P` 拍照：水印含 `HE-3 CRYO STORAGE TANK · NOIR · AZ +30° · ELEV 60° · EV -0.5 · KAZ +120° · FOV 30°`，导出 `earthgame-gallery-he3-cryo-tank-noir-azp30.png` 1600×681、**698,080 B**（Pillow 平均亮度 22.52），`__galleryPhotoLast` 与文件一致 → 拍照态 `Z` → `28°`（水印 `FOV 28°`、相机 fov 28.000），`X` → 回 `30°`（水印 `FOV 30°`），`ESC` 只退拍照（closeup=true / photo=false / fov=30 保持）→ 深链归一 / 容错：`?fov=100` → 钳 `72°`（`≈17mm`，fov 72.000），`?fov=abc` → 回退 `50°`（`≈26mm`，fov 50.000）→ 离馆清理：`?view=gallery&fov=24`（fov 24.000）点「✦ NASA 资产」切走（view=nasa）后 `__r3camera.fov = 50.000`、`__galleryFov` 探针 `undefined`。
- **截图（`screenshots/ao-fov/`，1600×900 JPEG q86；导出 PNG 同目录，平均亮度 Pillow）**：`00-wide-fov50.jpg`（默认 50° / ≈26mm，24.13）、`01-wide-fov24-tele.jpg`（长焦 24° / ≈56mm，37.33）、`02-wide-fov72-wide.jpg`（广角 72° / ≈17mm，23.32）、`03-closeup-noir-fov30.jpg`（特写 · 冷峻 · 方位环 +30° · 主光 +120° · 仰角 60° · EV −0.5 · FOV 30°，22.88）、`04-photo-fov30.jpg`（拍照 2.35:1 · 水印带 `FOV 30°`，19.07）、`export-he3-cryo-tank-fov30.png`（1600×681 导出成片，22.52）。
- **回归 / 门禁**：`npm run build` 0 错；`npm run lint` 0 error（80 warning 既有）；`npm run test` **27 文件 302 通过**；`npm run check:gallery-player` **12/12 PASS**；`check-luna-exhibits.mjs` **5/5 PASS**；`capture.mjs gallery` ok / errors=0 / warnings=0 → `visual:baseline` 重写 16 张 → `visual:diff` **16/16 通过**；阶段 AH 16/16、AI 13/13、AJ 11/11、AK 11/11、AL 10/10、AM 11/11、AN 10/10 全部 PASS。
- **范围**：改动 `src/three/gallery-lights.ts`、`src/three/ModelGallery.tsx`、`src/App.tsx`、`src/ui/GalleryUI.tsx`、`src/ui/__tests__/galleryLights.test.ts`、`scripts/visual/baseline-hashes.json`、`docs/showcase/README.md`、`docs/REFACTOR-STATUS.md`；未改 GLB / 贴图 / 月面实景 / 游戏逻辑 / 依赖。
- **复现**：`node .tmp/gallery-fov-ao.mjs`（11 项 + 5 张截图 + 导出 PNG）→ `node .tmp/gallery-key-az-an.mjs`（AN 10 项）→ `node .tmp/gallery-exposure-am.mjs`（AM 11 项）→ `node .tmp/gallery-key-elev-al.mjs`（AL 10 项）→ `node .tmp/gallery-light-ah.mjs; node .tmp/gallery-light-ai.mjs`（AH 16 / AI 13 项）→ `node .tmp/gallery-photo-aj.mjs; node .tmp/gallery-photo-ak.mjs`（AJ / AK 各 11 项）→ `node scripts/visual/capture.mjs gallery; npm run visual:baseline; npm run visual:diff` → `npm run check:gallery-player; node scripts/visual/check-luna-exhibits.mjs`。
- **剩余差距**（截至阶段 AO，同 README）：顶点级烘焙遮罩为逐顶点（COLOR_0，无独立 2K 图集 UV 烘焙 AO / 曲率贴图，极限特写仍有空间）；短片宇航员为刚体分段（无蒙皮骨骼 / 布料解算）；展示馆灯光已支持 4 套预设 + 方位环 + 主光仰角 + 主光独立方位（单灯独立偏移 ±180°，阶段 AN），但其余 3 盏造型灯（轮廓 / 暖补 / 后轮廓）仍随方位环整组固定（无单灯独立方位 / 反光板俯仰 / 强度与色温独立调节、无展品级独立布光）；拍照已支持多画幅 + 三分线 + 水印 + 曝光补偿 + 镜头视场 FOV（阶段 AJ–AO），但导出仍为画布分辨率单张 PNG（无 4K 超采样 / 无连拍 / 无景深 / 白平衡等其余相机参数）；桌面 exe 未重打（仍为 §307 版本）。

## 建模展示馆 · 阶段 AP：景深虚化 DoF（相机参数第三项：0–1 强度 + 焦平面自动对焦选中展品）（2026-12-19）

> 触发：阶段 AO 交付后用户「继续」。延续 AM「相机参数」序列（第一项曝光补偿 → 第二项镜头视场 → 第三项景深）：**景深虚化（Depth of Field）**——在展示馆后期合成器 `PostFX.tsx` 里接入 `@react-three/postprocessing` 的 `DepthOfFieldEffect`（半分辨率 CoC + 散景模糊），强度 0–1、步长 0.1、默认 0（关闭时不挂载 DoF，渲染管线与阶段 AO 完全一致）。**焦平面自动对焦当前选中展品中心**：`GalleryFocusRig` 把选中展品包围盒中心高度 `cy` 写入 `centerRef`（并随切换展品更新），`GalleryDofDriver` 每帧把相机到 `[0, cy, 5.5]` 的世界距离写入运行时桥 `gallery-dof.ts` → `DepthOfFieldEffect.cocMaterial.focusDistance`。灯光面板新增第七行「◐ 景深虚化 −/值/＋ + 档位标签」（点数值复位 0.0），键盘 `C` 更浅 −0.1 / `V` 更强 +0.1（宽景 / 特写 / 拍照态均生效），深链 `?dof=0.6`；拍照水印第二行末尾在 FOV 之后追加 ` · DOF 0.6`（预览与导出烧录同源）。特写 + 长焦（FOV 24°–36°）时背景光斑最明显。不改 GLB / 贴图 / 月面实景 / 游戏逻辑 / 依赖。

| 强度（默认 0.0） | 档位标签 | bokehScale（散景放大） | focusRange（完全虚化距离） | 观感 | 快捷键 |
| --- | --- | --- | --- | --- | --- |
| 0.0（默认） | 关 | 0（不挂载 DoF） | — | 与阶段 AO 画面逐像素一致 | 点数值复位 |
| 0.1 | 弱 | 1.04 | 9.35 m | 仅最远一排展品轻微化开 | `V` ×1 |
| 0.3 | 弱 | 1.92 | 8.05 m | 远景柔化，主体与侧前展品锐利 | |
| 0.5 | 中 | 2.8 | 6.75 m | 背景明显虚化 | `V` ×5 |
| 0.6 | 中 | 3.24 | 6.1 m | 全景宽景推荐：主体锐利、其余 4 件化开 | `?dof=0.6` 深链 |
| 0.7 | 中 | 3.68 | 5.45 m | | |
| 0.8 | 强 | 4.12 | 4.8 m | 侧前展品也明显化开 | `V` ×8 |
| 0.9 | 强 | 4.56 | 4.15 m | 特写推荐 | |
| 1.0（上限） | 强 | 5.0 | 3.5 m | 焦外全部化开，仍保留 3.5 m 清晰区保证主体锐利 | `V` ×10 |

- **`src/three/gallery-lights.ts`**：新增 `GALLERY_DOF_DEFAULT = 0` / `MIN = 0` / `MAX = 1` / `STEP = 0.1`、`normalizeDof()`（钳 [0, 1] + 1 位小数，非有限数回退 0）、`stepDof()`（±0.1 步进）、`formatDof()`（`0.0` … `1.0`）、`dofLabel()`（关 / 弱 0.1–0.3 / 中 0.4–0.7 / 强 0.8–1.0）、`dofBokehScale()`（0 关闭；`0.6 + 4.4 × 强度`，保留 2 位小数：0.1 → 1.04，0.5 → 2.8，1.0 → 5.0）、`dofFocusRange()`（`10 − 6.5 × 强度`：0.1 → 9.35 m，0.5 → 6.75 m，1.0 → 3.5 m）。调参记录：首版取 `0.6 + 5.4 × 强度` / `10 − 8.5 × 强度`（1.0 → 6.0 / 1.5 m），无头实测 dof=1.0 时焦平面主体（对接环及其底座，纵深约 ±1 m）也被糊掉（主体 Laplacian 能量仅保留 0.346）；改为上表映射后主体保留提升到 0.622，远景 / 侧前仍压到 0.10–0.12。
- **`src/three/gallery-dof.ts`**（新文件，运行时桥）：`galleryDofBridge = { dof: 0, focusDistance: 10 }`（每帧可变目标）+ 模块级 enabled 状态与订阅（`getGalleryDofEnabled` / `setGalleryDofEnabled` / `subscribeGalleryDof`，仅状态变化时通知）——把 React state（App → ModelGallery）与后期合成器的挂载与否解耦。
- **`src/three/PostFX.tsx`**：新增 `GalleryDepthOfField()`（`ref` 持 `DepthOfFieldEffect`，`useFrame` 以 λ=6 阻尼把 `bokehScale` / `cocMaterial.focusRange` 收敛到 `dofBokehScale(bridge.dof)` / `dofFocusRange(bridge.dof)`，`cocMaterial.focusDistance` 直接写 `bridge.focusDistance`；首帧 snap 落位；DEV 下写探针 `window.__galleryDofFx = { bokehScale, focusDistance, focusRange }`，卸载清除）→ `<DepthOfField focusDistance={10} focusRange={3} bokehScale={0} resolutionScale={0.5} />`。PostFX 顶层用 `useSyncExternalStore` 订阅 enabled；gallery 分支 composer 在 `<N8AO>` 之后、`<Bloom>` 之前按 `{dofOn && <GalleryDepthOfField />}` 条件挂载。
- **`src/three/ModelGallery.tsx`**：`GalleryFocusRig` 新增 `centerRef` prop（全景 `wide` 态随选中展品切换把焦点中心刷新为 `[0, measure(id).cy, RING_RADIUS]`，特写态沿用展品中心）；新增 `GalleryDofDriver({ dof, centerRef })`：`useEffect` 同步 `setGalleryDofEnabled(dof > 0)`、卸载复位 false，`useFrame` 写 `galleryDofBridge.dof` 与 `focusDistance = camera.position.distanceTo(centerRef.current)`；`ModelGallery` 新增 `dof` prop（默认 `GALLERY_DOF_DEFAULT`）。
- **`src/App.tsx`**：新增 `galleryDof` 状态（`?dof=` 深链，`Number.isFinite` 后 `normalizeDof` 钳制）；离馆不复位（与 lightAz / keyElev / exposure / keyAz / fov 同口径）；透传 `ModelGallery` / `GalleryUI`。
- **`src/ui/GalleryUI.tsx`**：灯光面板在「◎ 镜头视场」之后新增第七行「◐ 景深虚化」`gallery-dof-dec / value（w-[58px]）/ inc`（数值按钮点击复位 0.0）+ `gallery-dof-label`（关 / 弱 / 中 / 强）；键盘 `C` −0.1 / `V` +0.1（宽景 / 特写分支与**拍照态分支**均响应）；探针 `window.__galleryDof`；水印预览与 `exportPhoto` 烧录在 `· FOV` 之后追加 ` · DOF ${formatDof(dof)}`（既有 `展品 · 灯光 · AZ · ELEV · EV · KAZ · FOV` 顺序不变，兼容 AH–AO 回归正则的子串匹配）；特写顶栏英文提示补 `· C V DOF`，窄铭牌补 `C V 景深`，拍照控制条提示补 `C V 景深`；宽景顶栏保持单行不变。
- **单测**：`src/ui/__tests__/galleryLights.test.ts` 追加 8 条（共 40 条）——DoF 常量 / `normalizeDof` 钳制 + 1 位小数 + 非有限回退 / `stepDof` 步进与边界 + NaN 起点 / `formatDof` + `dofLabel` 四档 / `dofBokehScale`（0.1 → 1.04，0.5 → 2.8，1.0 → 5）严格递增 / `dofFocusRange`（0.1 → 9.35，0.5 → 6.75，1.0 → 3.5）严格递减；运行时桥 2 条（默认关闭 + 订阅仅在状态变化时触发、`setGalleryDofEnabled(true/false)` 往返）。全套 `npm run test` 27 文件 **310 通过**。
- **无头验收（`.tmp/gallery-dof-ap.mjs`，14/14 PASS，0 error；`screenshots/ap-dof/report.json`）**：宽景默认第七行控件齐全（1600×900 面板 top 104 / 高 184 / 宽 327，较 AO 的 160 高 +24）、`__galleryDof=0`、显示 `0.0` / 关、`__galleryDofFx` 未挂载 → 点「＋」×6 → `0.6` / 中，`__galleryDofFx = { bokehScale 3.217, focusDistance 10.425, focusRange 6.134 }`，`focusDistance` 与相机到对接环世界中心距离 10.425 m 完全一致 → 键盘 `V` ×2 → `0.8` / 强（4.076 / 4.865），`C` ×4 → `0.4` / 中（2.379 / 7.372）→ 点数值复位 → `0.0` / 关、`__galleryDofFx` 卸载 → `V` ×15 → 钳 `1.0` / 强（`bokehScale 4.998, focusRange 3.503`）→ **虚化量化**（画布像素 Laplacian 能量，dof 0 → 1.0）：远景氦-3 罐 19.849 → 2.314（0.117）、居住舱 29.485 → 2.55（0.086）均值 **0.102**；侧前信标塔 12.789 → 1.85（0.145）、主引擎喷口 14.604 → 1.421（0.097）均值 **0.121**；焦平面主体对接环 25.779 → 16.03，保留 **0.622** → 键盘 `C` ×12 → `0.0` / 关（卸载）→ 深链 `?view=gallery&asset=he3-cryo-tank&closeup=1&light=noir&lightAz=30&keyAz=120&keyElev=60&ev=-0.5&fov=30&dof=0.6`：探针 0.6 / 显示 `0.6` / 中，`__galleryDofFx = { 3.24, 9.605, 6.1 }`（与特写取景距离 9.605 m 一致，展品投影 [800, 450] 居中），`V` ×3 → `0.9` / 强（4.545 / 4.172）→ `P` 拍照：水印含 `HE-3 CRYO STORAGE TANK · NOIR · AZ +30° · ELEV 60° · EV -0.5 · KAZ +120° · FOV 30° · DOF 0.9`；拍照态 `C` ×4 → `0.5`（水印 `· DOF 0.5`，`__galleryDofFx = { 2.808, 9.605, 6.738 }`）；导出 `earthgame-gallery-he3-cryo-tank-noir-azp30.png` 1600×681、**767,384 B**（Pillow 平均亮度 25.35），`__galleryPhotoLast` 与文件一致；`ESC` 只退拍照（closeup=true / photo=false / dof=0.5 / fov=30 保持）→ 深链归一 / 容错：`?dof=5` → 钳 `1.0` / 强（5.0 / 3.5），`?dof=abc` → 回退 `0.0` / 关（未挂载）→ 离馆清理：`?view=gallery&dof=0.6`（bokeh 3.24）点「✦ NASA 资产」切走（view=nasa）后 `__galleryDof` / `__galleryDofFx` 探针均为 `undefined`、`__r3camera.fov = 50`。
- **截图（`screenshots/ap-dof/`，1600×900 JPEG q86；导出 PNG 同目录，平均亮度 Pillow）**：`00-wide-dof0.jpg`（全景默认 · 关，24.72）、`01-wide-dof06.jpg`（全景 · 中 0.6，27.43）、`02-wide-dof10.jpg`（全景 · 强 1.0：主体锐利、其余 4 件化开，28.69）、`03-closeup-noir-fov30-dof06.jpg`（特写 · 冷峻 · FOV 30° · DoF 0.6，25.44）、`04-closeup-noir-fov30-dof09.jpg`（特写 · DoF 0.9，26.62）、`05-photo-dof05.jpg`（拍照 2.35:1 · 水印带 `FOV 30° · DOF 0.5`，21.10）、`export-he3-cryo-tank-dof05.png`（1600×681 导出成片，25.35）。
- **回归 / 门禁**：`npm run build` 0 错；`npm run lint` 0 error（80 warning 既有）；`npm run test` **27 文件 310 通过**；`npm run check:gallery-player` **12/12 PASS**；`check-luna-exhibits.mjs` **5/5 PASS**；`capture.mjs gallery` ok / errors=0 / warnings=0 → `visual:baseline` 重写 16 张 → `visual:diff` **16/16 通过**；阶段 AH 16/16、AI 13/13、AJ 11/11、AK 11/11、AL 10/10、AM 11/11、AN 10/10、AO 11/11 全部 PASS（AH / AI / AN 与 luna-exhibits 在本轮首跑时出现慢帧计时抖动：点击 30 s 超时 / 自动环绕 2.6 s 只转 0.078 rad / 阻尼未收敛，单独复跑全部通过；AH 脚本的「自动环绕」「双击复位」两处固定延时改为最长 9 s 的收敛轮询，非 AP 逻辑回归）。
- **范围**：改动 `src/three/gallery-lights.ts`、`src/three/gallery-dof.ts`（新）、`src/three/PostFX.tsx`、`src/three/ModelGallery.tsx`、`src/App.tsx`、`src/ui/GalleryUI.tsx`、`src/ui/__tests__/galleryLights.test.ts`、`scripts/visual/baseline-hashes.json`、`docs/showcase/README.md`、`docs/REFACTOR-STATUS.md`；未改 GLB / 贴图 / 月面实景 / 游戏逻辑 / 依赖。
- **复现**：`node .tmp/gallery-dof-ap.mjs`（14 项 + 6 张截图 + 导出 PNG）→ `node .tmp/gallery-fov-ao.mjs`（AO 11 项）→ `node .tmp/gallery-key-az-an.mjs`（AN 10 项）→ `node .tmp/gallery-exposure-am.mjs`（AM 11 项）→ `node .tmp/gallery-key-elev-al.mjs`（AL 10 项）→ `node .tmp/gallery-light-ah.mjs; node .tmp/gallery-light-ai.mjs`（AH 16 / AI 13 项）→ `node .tmp/gallery-photo-aj.mjs; node .tmp/gallery-photo-ak.mjs`（AJ / AK 各 11 项）→ `node scripts/visual/capture.mjs gallery; npm run visual:baseline; npm run visual:diff` → `npm run check:gallery-player; node scripts/visual/check-luna-exhibits.mjs`。
- **剩余差距**（截至阶段 AY，同 README）：顶点级烘焙遮罩为逐顶点（COLOR_0，无独立 2K 图集 UV 烘焙 AO / 曲率贴图，极限特写仍有空间）；短片宇航员为刚体分段（无蒙皮骨骼 / 布料解算）；展示馆灯光已支持 4 套预设 + 方位环 + 主光仰角（阶段 AL）+ 主光独立方位（±180°，阶段 AN）+ 其余 3 盏造型灯（轮廓 / 暖补 / 后轮廓）单灯独立方位（±180°）/ 强度倍率（0–200%）/ 色温（预设或 2500–10000K 步长 500K）（阶段 AQ）+ 单灯仰角偏移（相对原灯位仰角 −15°…+50° 步长 5°、等半径球面、实际仰角钳 5°–80°，阶段 AR）+ 单灯灯位距离倍率（50%–150% 步长 10%，100% = 原灯位半径，沿当前方向收近 / 推远，与仰角 / 方位正交合成，阶段 AS，2026-12-20）+ 全局白平衡（6 盏灯整体色温偏移 2500–10000K 步长 500K，6500K 中性不改色，作用全部 6 盏灯，深链 `?wb=`，阶段 AT，2026-12-20；阶段 AU 起同时染色第 7 盏灯 gal-accent）+ 展品聚光（选中展品专属顶光光锥 + 近距暖白点光 gal-accent，强度倍率 0–200% 步长 10%，默认 100%，键盘 H/J，深链 `?accent=`，阶段 AU，2026-12-20）+ 聚光独立色温（0 = 预设暖白 #fff3da 或 2500–10000K 步长 500K，首跳 3000K / 6500K，点光取色 kelvinToHex 后再叠全局白平衡，光锥保持展品主题色，键盘 ⇧R / ⇧B，深链 `?accentTemp=`，阶段 AV，2026-12-20）+ 聚光独立方位（近距点光 gal-accent 绕展品本地 Y 轴 ±180° 步长 15° 回绕，轨道半径恒 0.8 m、高恒 6.4 m，0° = 阶段 AU 灯位 [0, 6.4, 0.8]，光锥在轴心不随方位动，键盘 ⇧H / ⇧J，深链 `?accentAz=`，阶段 AV，2026-12-20）+ 主光阴影柔化（0–800% 步长 25%，PCF `shadow.radius = soft / 100` → 0.00–8.00，默认 100% = 1.00 = three 默认 = 阶段 AV 逐位一致，键盘 a / o，深链 `?shadowSoft=`，阶段 AW，2026-12-20）+ 顶光接触硬化（0–100% 步长 10%，contact > 0 时顶部点光 gal-top 开启 Cube 1024² 接触阴影、`shadow.intensity = pct / 100`，默认 0% = 关 = 阶段 AV 逐位一致，键盘 ⇧A / ⇧O，深链 `?shadowContact=`，阶段 AW，2026-12-20），阴影已具备柔化 + 接触硬化（近似 PCSS，仍无连拍）；拍照已支持多画幅 + 三分线 + 水印 + 曝光补偿 + 镜头视场 FOV + 景深虚化 DoF（阶段 AJ–AP），拍照导出已支持超采样（1× / 2× 像素倍率，2× 时导出瞬间临时把渲染器像素比 ×2、整条后期管线以 2 倍分辨率重算一帧后抓帧裁剪，成片宽高各 ×2 如 3200×1362 / 3200×1800，导出后恢复像素比，默认 1× = 原画布分辨率，键盘 4，深链 `?photoScale=`，阶段 AX，2026-12-20），并支持导出文件格式三选一（PNG 无损 / JPG 92% / WebP 92%，`toBlob` MIME + 质量 0.92，扩展名 .jpg / .webp，水印末尾 ` · JPG` / ` · WebP`，键盘 5，深链 `?photoFormat=`，阶段 AY，2026-12-20），仍为单张导出（无连拍 / 更高倍率 / 其余相机参数控制）；桌面 exe 未重打（仍为 §307 版本）；阶段 AF 新贴图/顶点色未用于重渲静态场景图与短片；GLB 未做 LOD。

## 建模展示馆 · 阶段 AQ：其余 3 盏造型灯单灯独立控制（方位 ±180° / 强度倍率 0–200% / 色温 预设或 2500–10000K）（2026-12-19）

> 触发：阶段 AP 交付后用户「继续」。补齐阶段 AP「剩余差距」中的布光项：除主光（阶段 AL 仰角 / AN 独立方位）外，其余 3 盏造型灯——**轮廓 rim**（`gal-rim`）、**暖补 warm**（`gal-warm`）、**后轮廓 back**（`gal-back`）——不再随方位环整组固定，每盏可独立调节**方位**（±180°，步长 15°）、**强度倍率**（0–200%，步长 10%）、**色温**（预设原色 或 2500–10000K，步长 500K）。面板顶部 3 个造型灯 chip 选择当前灯（默认 rim），下方 3 行控件与键盘 `K` / `N M` / `U I` / `T Y` 都作用于当前选中灯。单灯方位在方位环 group 本地坐标内再绕 Y 偏移（`R_y(azimuth) · R_y(az) · base`，0° 与阶段 AH 原灯位逐位一致，阶段 AI 方位环回归不变）；强度倍率乘在预设强度上（0% 熄灭该灯、200% 翻倍）；色温 0 = 预设原色，> 0 用 Tanner Helland 近似把开尔文换算为 hex 覆盖该灯颜色（不影响其它灯）。深链 `?shaper=warm&shaperAz=-45&shaperPower=120&shaperTemp=6500`；拍照水印第二行在 DOF 之后追加 ` · WARM -45° 120% 6500K`（预设色温时写预设小写 hex）。不改 GLB / 贴图 / 月面实景 / 游戏逻辑 / 依赖。

| 造型灯（chip） | 阶段 AH 原灯位（方位环本地坐标） | 类型 | 默认 az / power / temp | 默认色（studio / golden / noir / lunar） | 世界灯位公式 |
| --- | --- | --- | --- | --- | --- |
| 轮廓 `rim`（`gallery-shaper-rim`） | `[-8, 4.5, -6]` | directionalLight | 0° / 100% / 预设 | `#35e0ff` / `#ff8a3c` / `#35e0ff` / `#88a6cc` | `R_y(azimuth + rim.az) · base` |
| 暖补 `warm`（`gallery-shaper-warm`） | `[-6, 3.2, 7]` | pointLight（dist 16） | 0° / 100% / 预设 | `#ffd9a0` / `#ffe2b8` / `#7fb6ff` / `#e6d2b5` | `R_y(azimuth + warm.az) · base` |
| 后轮廓 `back`（`gallery-shaper-back`） | `[7, 3, -6]` | pointLight（dist 16） | 0° / 100% / 预设 | `#2f8fff` / `#b85a1e` / `#1a5cff` / `#3a4656` | `R_y(azimuth + back.az) · base` |

| 参数 | 范围 / 步长 | 默认 | 语义 | 快捷键（作用于当前造型灯） |
| --- | --- | --- | --- | --- |
| 当前造型灯 | 轮廓 → 暖补 → 后轮廓（循环） | 轮廓 | 下方 3 行控件 / 键盘 / 深链 `?shaper=` 都指向它 | `K` 循环 |
| ✧ 造型方位 az | (−180°, 180°]，步长 15°（回绕，−180 归一为 +180） | 0°（跟随方位环） | 与方位环叠加：世界方位 = azimuth + az | `N` −15° / `M` +15° |
| ✧ 造型强度 power | 0–200%，步长 10%（钳制） | 100% | 实际强度 = 预设强度 × power / 100（保留 3 位小数；studio rim 110% → 1.265；golden warm 200% → 32） | `U` −10% / `I` +10% |
| ✧ 造型色温 temp | 预设 或 2500–10000K，步长 500K | 预设（0） | 0 = 预设原色；> 0 用开尔文色覆盖该灯颜色 | `T` −500K（更暖）/ `Y` +500K（更冷）；点数值复位 |

| 色温 | 换算 hex | 观感 | 从「预设」出发的按键路径 |
| --- | --- | --- | --- |
| 2500K（下限） | `#ff9f46` | 烛光暖橙 | 预设 → `T`（3000K）→ `T`（2500K） |
| 3000K | `#ffb16e` | 钨丝暖黄 | 预设 → `T` |
| 3500K | `#ffc18d` | 暖白偏黄 | 3000K → `Y` |
| 4500K | `#ffdabb` | 暖白 | 6500K → `T`×4 |
| 6500K | `#fffefa` | 标准日光白 | 预设 → `Y` |
| 7500K | `#e6ebff` | 冷白 | 6500K → `Y`×2 |
| 10000K（上限） | `#cadaff` | 冷蓝 | 7500K → `Y`×5 |

- **`src/three/gallery-lights.ts`**：新增 `GalleryShaperId = 'rim' | 'warm' | 'back'`、`GALLERY_SHAPER_ORDER`、`GALLERY_SHAPER_META`（名称 轮廓 / 暖补 / 后轮廓，英文 RIM / WARM / BACK，每盏的 `base` 灯位与 `kind`）、`isGalleryShaperId()`、`nextGalleryShaper()`；`GalleryShaperTweak { az, power, temp }`、`GalleryShaperTweaks = Record<GalleryShaperId, GalleryShaperTweak>`、`defaultGalleryShaperTweak()`（0 / 100 / 0）、`defaultGalleryShapers()`（每次返回新对象）。常量 `GALLERY_SHAPER_AZ_DEFAULT = 0`（STEP 15）、`GALLERY_SHAPER_POWER_DEFAULT = 100`（MIN 0 / MAX 200 / STEP 10）、`GALLERY_SHAPER_TEMP_DEFAULT = 0`（MIN 2500 / MAX 10000 / STEP 500 / FIRST_UP 6500 / FIRST_DOWN 3000）。函数：`stepShaperAz`（复用 `normalizeLightAz`，±15° 回绕）、`normalizeShaperPower` / `stepShaperPower` / `formatShaperPower`（`100%`）、`normalizeShaperTemp`（≤ 0 或非有限 → 0；否则钳 [2500, 10000] 按 500 取整） / `stepShaperTemp`（预设起步 `+` → 6500K、`−` → 3000K；其余 ±500K 钳制） / `formatShaperTemp`（`预设` / `6500K` / `10000K`）、`kelvinToRgb` / `kelvinToHex`（Tanner Helland 近似，小写 6 位 hex，NaN 回退 6500K，钳 1000–40000K）、`shaperEffectiveColor`（temp > 0 → 色温 hex，否则预设色）、`shaperEffectiveIntensity`（预设强度 × power / 100，3 位小数）、`rotateLightAzPosition`（`R_y(deg)`，与 three `rotation.y` 同号）、`shaperLightPosition(shaper, az)`、`isDefaultShaperTweak()`、`patchGalleryShaper(tweaks, shaper, patch)`（不可变、入参归一化、其余两灯引用不变）、`formatShaperSummary`（`RIM 0° 100% #35e0ff` / `WARM -45° 120% 6500K`）。
- **`src/three/ModelGallery.tsx`**：模块级 `DEFAULT_GALLERY_SHAPERS`；`GalleryLightRig` 新增 `shapers` prop 与 `shaperAzCur` ref，rim / warm / back 的 target 色改用 `shaperEffectiveColor`，`useFrame` 用 `shaperEffectiveIntensity` 与 `shaperLightPosition(id, shaperAzCur[id])` 写 position（λ=8 阻尼、首帧 snap；0° 与原灯位逐位一致）；`ModelGallery` 新增 `shapers` prop 并透传。
- **`src/App.tsx`**：新增 `galleryShapers`（`defaultGalleryShapers()`）与 `galleryShaper`（默认 `'rim'`）状态；深链在既有 `useEffect` 末尾解析 `?shaper=`（非法回退 rim）/`?shaperAz=`/`?shaperPower=`/`?shaperTemp=`，任一存在则 `patchGalleryShaper` 写入当前灯；离馆不复位（与 keyAz / keyElev / exposure / fov 同口径）；透传 `ModelGallery` / `GalleryUI`。
- **`src/ui/GalleryUI.tsx`**：灯光面板在景深行之后新增 4 行：「✧ 造型灯」3 个 chip（`gallery-shaper-rim/warm/back`，选中 `holo-btn-gold` + `data-active` + `aria-pressed`）、「✧ 造型方位」`gallery-shaper-az-dec / value / inc`（显示 `formatLightAz`，点数值复位 0°）、「✧ 造型强度」`gallery-shaper-power-dec / value / inc`（点数值复位 100%）、「✧ 造型色温」`gallery-shaper-temp-dec / value / inc`（点数值复位「预设」）；键盘 `K` 切灯、`N M` 方位、`U I` 强度、`T Y` 色温（宽景 / 特写 / 拍照态均生效）；探针 `window.__galleryShaper` / `window.__galleryShapers`（卸载清除）；水印预览与 `exportPhoto` 烧录在 `· DOF …` 之后追加 ` · ${formatShaperSummary(...)}`（既有顺序不变，兼容 AH–AP 回归子串）；提示语更新：特写顶栏补 `· C V DOF · K SHAPE N M / U I / T Y`，窄铭牌补 `C V 景深 · K 造型 · N M 造型方位 · U I 强度 · T Y 色温`，拍照控制条补 `K 造型 · N M / U I / T Y`；宽景顶栏保持单行不变。
- **单测**：`src/ui/__tests__/galleryLights.test.ts` 追加 11 条（40 → **51 通过**）——元数据 / 灯位 / 循环；默认参数与 `isDefaultShaperTweak`；`stepShaperAz` 回绕；power 归一 / 步进 / 格式化；temp 归一 / 步进 / 格式化（预设 → `Y` 6500K、预设 → `T` 3000K、2500 再 − 仍 2500）；`kelvinToRgb/Hex` 11 个锚点 + 单调性 + 越界钳制；`shaperEffectiveColor` 4 预设 × 3 灯（预设色 / 6500K 覆盖）；`shaperEffectiveIntensity`（110% → 1.265，golden warm 200% → 32）；`rotateLightAzPosition` / `shaperLightPosition`（90° / 180° / −90° 解析值：rim 90° → `[-6, 4.5, 8]`、back −90° → `[6, 3, 7]`）；`patchGalleryShaper` 不可变 + 其余两灯引用不变；`formatShaperSummary` 5 例（含 `0°` 不带加号）。全套 `npm run test` 27 文件 **321 通过**。
- **无头验收（`.tmp/gallery-shaper-aq.mjs`，15/15 PASS，0 error；`screenshots/aq-shaper/report.json`）**：全景默认：面板 1600×900 `{top 104, h 288, w 329}`（AP 时 184 高 / 327 宽，+104 / +2），4 行控件齐全、chip 默认 rim；4 盏灯回归：rim `[-8,4.5,-6]`/1.15/`#35e0ff`、warm `[-6,3.2,7]`/8/`#ffd9a0`、back `[7,3,-6]`/9/`#2f8fff`、key `[7.496,13.005,8.996]`/2.3/`#fff2dd` → chip / 键盘 `K` 切换（rim→warm→back→rim）→ rim 方位 `+`×2 → `+30°`，`gal-rim = R_y(30°)·[-8,4.5,-6] = [-9.928,4.5,-1.196]`，其余灯不动 → rim 强度 `+`×2 → 120%，`gal-rim` ≈ 1.38（1.15×1.2）；back 强度 `+`×5 → 150%，`gal-back` ≈ 13.5（9×1.5），warm 仍 8 → warm 色温：`+` → 6500K `#fffefa`、`+`×2 → 7500K `#e6ebff`、`−`×3 → 4500K `#ffdabb`、点数值复位 → 预设 `#ffd9a0` → 键盘 rim：`N`×3 → −15°（`[-6.174,4.5,-7.866]`），`U`×2 → 100%（≈1.156），`I` → 110%（≈1.262），`T` → 3000K `#ffb16e`，`T`×2 → 2500K 钳制 `#ff9f46`，`Y`×2 → 3500K `#ffc18d` → 单灯复位：rim 回 `{0,100,0}` / `[-8,4.5,-6]` / 1.15 / `#35e0ff`，back 仍 150%（≈13.5）→ 深链特写 `?view=gallery&asset=he3-cryo-tank&closeup=1&light=noir&lightAz=30&shaper=warm&shaperAz=-45&shaperPower=120&shaperTemp=6500&capture=1&nolock=1`：shaper=warm、面板显示 `-45° / 120% / 6500K`，`gal-warm = R_y(30−45°)·[-6,3.2,7] = [-7.607,3.2,5.209]`、强度 ≈ 4.2（noir 3.5×1.2）、色 `#fffefa`，rim `[-9.928,4.5,-1.196]` 色仍 `#35e0ff`，特写展品投影居中 → `P` 拍照：水印 `… · DOF 0.0 · WARM -45° 120% 6500K`；拍照态 `K` → back、`Y` → back 6500K，水印 `· BACK 0° 100% 6500K` 且不含 WARM；导出 `earthgame-gallery-he3-cryo-tank-noir-azp30.png` 1600×681、**772,189 B**（Pillow 平均亮度 31.34）= `__galleryPhotoLast`；`ESC` 只退拍照（closeup=true / photo=false / shaper=back / warm 保持 {-45,120,6500} / back.temp=6500）→ 深链归一 / 容错：`?shaper=warm&shaperAz=200&shaperPower=999&shaperTemp=99999` → warm `{-160, 200, 10000}`、显示 `-160° / 200% / 10000K`、`gal-warm = [3.244,3.2,-8.63]` / ≈ 16（8×2）/ `#cadaff`；`?shaper=nope&shaperAz=abc&shaperPower=&shaperTemp=xyz` → 回退 rim 全默认 → 离馆清理：`?view=gallery&shaper=back&shaperAz=45&shaperPower=150&shaperTemp=5000` 点「✦ NASA 资产」切走（view=nasa）后 `__galleryShaper` / `__galleryShapers` 为 `undefined`、`__r3camera.fov = 50`。
- **截图（`screenshots/aq-shaper/`，1600×900 JPEG q86；导出 PNG 同目录，平均亮度 Pillow）**：`00-wide-default.jpg`（全景默认 · rim 选中，25.06）、`01-wide-rim-az30.jpg`（rim 方位 +30°，23.60）、`02-wide-rim120-back150.jpg`（rim 120% · back 150%，23.86）、`03-wide-warm-6500k.jpg`（暖补 6500K，24.02）、`04-closeup-noir-warm-azm15-6500k.jpg`（特写 · 冷峻 · 暖补 −45° 120% 6500K，29.05）、`05-photo-shaper-warm.jpg`（拍照 2.35:1 · 水印带 `DOF 0.0 · WARM -45° 120% 6500K`，24.43）、`export-he3-cryo-tank-noir-warm.png`（1600×681 导出成片，31.34）。
- **回归 / 门禁**：`npm run build` 0 错；`npm run lint` 0 error（80 warning 既有）；`npm run test` **27 文件 321 通过**；`npm run check:gallery-player` **12/12 PASS**；`check-luna-exhibits.mjs` **5/5 PASS**；`capture.mjs gallery` ok / errors=0 / warnings=0 → `visual:baseline` 重写 16 张 → `visual:diff` **16/16 通过**；阶段 AH 16/16、AI 13/13、AJ 11/11、AK 11/11、AL 10/10、AM 11/11、AN 10/10、AO 11/11、AP 14/14 全部 PASS（整条门禁链首跑一次通过，无慢帧抖动重跑；AP 脚本的面板高断言已同步为 288）。
- **范围**：改动 `src/three/gallery-lights.ts`、`src/three/ModelGallery.tsx`、`src/App.tsx`、`src/ui/GalleryUI.tsx`、`src/ui/__tests__/galleryLights.test.ts`、`scripts/visual/baseline-hashes.json`、`docs/showcase/README.md`、`docs/REFACTOR-STATUS.md`；未改 GLB / 贴图 / 月面实景 / 游戏逻辑 / 依赖。
- **复现**：`node .tmp/gallery-shaper-aq.mjs`（15 项 + 6 张截图 + 导出 PNG）→ `node .tmp/gallery-dof-ap.mjs`（AP 14 项，面板高断言已同步 288）→ `node .tmp/gallery-fov-ao.mjs; node .tmp/gallery-key-az-an.mjs`（AO 11 / AN 10 项）→ `node .tmp/gallery-exposure-am.mjs; node .tmp/gallery-key-elev-al.mjs`（AM 11 / AL 10 项）→ `node .tmp/gallery-light-ah.mjs; node .tmp/gallery-light-ai.mjs`（AH 16 / AI 13 项）→ `node .tmp/gallery-photo-aj.mjs; node .tmp/gallery-photo-ak.mjs`（AJ / AK 各 11 项）→ `node scripts/visual/capture.mjs gallery; npm run visual:baseline; npm run visual:diff` → `npm run check:gallery-player; node scripts/visual/check-luna-exhibits.mjs`。

## 建模展示馆 · 阶段 AR：其余 3 盏造型灯单灯仰角偏移（−15°…+50°，步长 5°，等半径球面）（2026-12-19）

> 触发：阶段 AQ 交付后用户「继续」。补齐阶段 AQ「剩余差距」中的布光项：3 盏造型灯（**轮廓 rim** / **暖补 warm** / **后轮廓 back**）在既有单灯方位（AQ）/ 强度倍率（AQ）/ 色温（AQ）之上，每盏再可独立调节**仰角偏移（俯仰）**——相对阶段 AH 原灯位仰角的偏移量，范围 −15°…+50°、步长 5°，默认 0° = 原灯位（`elev` 归一为 0 时直接走 AQ 的 `rotateLightAzPosition(base, az)`，与 AQ / AH 逐位一致）。抬升 / 压低走**等半径球面**：灯到场地中心距离 R 不变，`θ = clamp(原灯位仰角 + 偏移, 5°, 80°)`，`hr = R·cosθ`、`y = R·sinθ`、水平按 `hr / hr0` 缩放，最后叠方位（单灯 az + 方位环 azimuth）。面板新增第 5 个造型行「✧ 造型仰角」（`−` / 值 / `＋`，点数值复位 0°，title 显示当前灯原灯位仰角），键盘 `Q` 压低 −5° / `E` 抬高 +5°（作用于当前选中灯，宽景 / 特写 / 拍照态均生效），深链 `?shaperElev=15`；拍照水印仅当偏移 ≠ 0 时在造型摘要末尾追加 ` E+15°` / ` E-15°`（0° 不追加，AQ 水印与全部 AQ 回归子串不变）。不改 GLB / 贴图 / 月面实景 / 游戏逻辑 / 依赖。

| 造型灯 | 阶段 AH 原灯位 | 原灯位仰角 | 偏移范围 / 步长 | 实际仰角范围（钳 5°–80°） | R（等半径） |
| --- | --- | --- | --- | --- | --- |
| 轮廓 `rim` | `[-8, 4.5, -6]` | 24.2277° | −15°…+50° / 5° | 9.2°…74.2°（+50° 未到顶） | 10.966 |
| 暖补 `warm` | `[-6, 3.2, 7]` | 19.1413° | −15°…+50° / 5° | 5.0°（地板，−15° 触及）…69.1° | 9.759 |
| 后轮廓 `back` | `[7, 3, -6]` | 18.0247° | −15°…+50° / 5° | 5.0°（地板，−15° 触及）…68.0° | 9.695 |

| 偏移 | rim 实际仰角 / 本地灯位 | warm 实际仰角 / 本地灯位 | back 实际仰角 / 本地灯位 |
| --- | --- | --- | --- |
| −15° | 9.2° → `[-8.66, 1.753, -6.495]` | 4.1° → 钳 5.0° → `[-6.327, 0.851, 7.381]` | 3.0° → 钳 5.0° → `[7.333, 0.845, -6.286]` |
| 0°（默认） | 24.2° → `[-8, 4.5, -6]` | 19.1° → `[-6, 3.2, 7]` | 18.0° → `[7, 3, -6]` |
| +5° | 29.2° | 24.1° | 23.0° → `[6.776, 3.788, -5.808]` |
| +10° | 34.2° → `[-7.256, 6.164, -5.442]` | 29.1° → `[-5.549, 4.746, 6.474]` | 28.0° |
| +15° | 39.2° → `[-6.798, 6.931, -5.099]` | 34.1° | 33.0° |
| +50° | 74.2° → `[-2.389, 10.552, -1.791]` | 69.1° | 68.0° → `[2.758, 8.989, -2.364]` |
| 方位 + 仰角合成 | az +30° & elev +15° → `[-8.437, 6.931, -1.016]` | 方位环 30° + 单灯 −45° + elev +15° → `[-6.668, 5.471, 4.565]` | az +45° & elev +50° → `[0.279, 8.989, -3.621]` |

| 键位 / 入口 | 语义 | 说明 |
| --- | --- | --- |
| 面板「✧ 造型仰角」 | `gallery-shaper-elev-dec`（−5°）/ `gallery-shaper-elev-value`（显示 `0°` / `+15°` / `-15°`，点数值复位 0°）/ `gallery-shaper-elev-inc`（＋5°）+ hint `−15°–+50°` | 位于「✧ 造型方位」之后、「✧ 造型强度」之前；面板 1600×900 `{top 104, h 312, w 329}`（AQ 288 高，+24） |
| 键盘 `Q` / `E` | `Q` 压低 −5° / `E` 抬高 +5°（钳 [−15, 50]） | 作用于当前选中造型灯；经 `handleShaperKey` 宽景 / 特写 / 拍照态均生效 |
| 深链 `?shaperElev=` | 有限数 → `normalizeShaperElev`；空串 / 非数忽略；999 → +50°、−999 → −15° | 与 `?shaper=` / `?shaperAz=` / `?shaperPower=` / `?shaperTemp=` 同块解析 |
| 水印 / 探针 | 仅 `elev ≠ 0` 时造型摘要末尾追加 ` E${formatShaperElev(elev)}`（`WARM -45° 120% 6500K E+15°`）；`__galleryShapers[id].elev` | `elev = 0` 时水印与 AQ 完全一致 |

- **`src/three/gallery-lights.ts`**：`GalleryShaperTweak` 增加 `elev: number`（接口字段顺序 `{ az, elev, power, temp }`）；常量 `GALLERY_SHAPER_ELEV_DEFAULT = 0`、`_MIN = -15`、`_MAX = 50`、`_STEP = 5`、`GALLERY_SHAPER_ABS_ELEV_MIN = 5`、`GALLERY_SHAPER_ABS_ELEV_MAX = 80`；函数 `normalizeShaperElev` / `stepShaperElev` / `formatShaperElev` / `shaperBaseElevation` / `shaperAbsoluteElevation` / `shaperLightPosition(shaper, az, elev = 0)`（3 参默认 0，两参调用逐位不变）；`defaultGalleryShaperTweak` / `isDefaultShaperTweak` / `patchGalleryShaper` / `formatShaperSummary` 同步 `elev`。
- **`src/three/ModelGallery.tsx`**：`GalleryLightRig` 新增 `shaperElevCur` ref（`{ rim: 0, warm: 0, back: 0 }`），`useFrame` 对 `shapers[id].elev` 做 λ=8 阻尼（首帧 snap），`shaperLightPosition(id, shaperAzCur.current[id], shaperElevCur.current[id])`。
- **`src/App.tsx`**：import `normalizeShaperElev`；深链 `{ const patch … }` 块新增 `?shaperElev=`（`Number.isFinite` 才写入 `patch.elev`）；`galleryShapers` 状态形状自动含 `elev`（`defaultGalleryShapers()`）。
- **`src/ui/GalleryUI.tsx`**：imports 增加 `GALLERY_SHAPER_ELEV_DEFAULT / _MAX / _MIN`、`formatShaperElev`、`shaperBaseElevation`、`stepShaperElev`；`handleShaperKey` 在 `N / M` 分支之后新增 `Q / E`（`stepShaperElev(cur.elev, k === 'e' ? 1 : -1)`）；灯光面板新增「✧ 造型仰角」行（`gallery-shaper-elev-dec / value / inc`，值按钮 title 含 `shaperBaseElevation(shaper).toFixed(1)`，点击复位 `GALLERY_SHAPER_ELEV_DEFAULT`）；提示语更新：拍照控制条 `… · K 造型 · N M / Q E / U I / T Y`，特写顶栏 `… · K SHAPE N M / Q E / U I / T Y · L LIGHT …`，特写窄铭牌补 `Q E 造型仰角`；探针不变。
- **单测**：`src/ui/__tests__/galleryLights.test.ts` 追加 `describe('galleryLights 造型灯仰角偏移（阶段 AR）')` 9 条（51 → **60 通过**）——常量；`normalizeShaperElev`（NaN / ±Inf → 0、钳 [−15, 50]、1 位小数）；`stepShaperElev`；`formatShaperElev`；`shaperBaseElevation`（24.2277 / 19.1413 / 18.0247）；`shaperAbsoluteElevation` 钳制（rim 0 → 24.2 / +30 → 54.2 / +50 → 74.2 / −15 → 9.2；warm −15 → 5、−10 → 9.1、+50 → 69.1；back −15 → 5、+50 → 68）；位置解析值；等半径不变量（R 恒定）与单调；方位 + 仰角正交合成；AQ 段字面量补 `elev: 0` 并新增 `elev` 归一 / isDefault / patch / 摘要 3 例。全套 `npm run test` 27 文件 **330 通过**。
- **无头验收（`.tmp/gallery-shaper-elev-ar.mjs`，15/15 PASS，0 error；`screenshots/ar-shaper-elev/report.json`）**：全景默认面板 5 个造型行 / 15 控件齐全，探针三灯 `{az:0, elev:0, power:100, temp:0}`、显示 `0°`；4 盏灯回归与 AQ 逐项一致；rim 仰角 `＋`×3 → `+15°`（`gal-rim = [-6.798, 6.931, -5.099]`，warm / back / key 不动）；`＋`×10 → 钳 `+50°`（`[-2.389, 10.552, -1.791]`、`|gal-rim| = 10.966` 等半径）；`−`×20 → 钳 `−15°`（`[-8.66, 1.753, -6.495]`）→ 点数值复位 `0°` / `[-8,4.5,-6]`；单灯独立：chip warm `＋`×2 → `+10°`（`[-5.549, 4.746, 6.474]`）、chip back `−`×3 → `−15°`（实际 5.0° 地板，`[7.333, 0.845, -6.286]`），warm 保持 `+10°`；键盘（rim）`E`×2 → `+10°`（`[-7.256, 6.164, -5.442]`）、`Q`×5 → `−15°` 钳制，再 `Q` 仍 −15°，复位 `0°`；正交合成 rim az `+30°` & elev `+15°` → `[-8.437, 6.931, -1.016]`；深链特写（he3-cryo-tank · noir · lightAz 30 · warm az −45 / elev 15 / 120% / 6500K）：`gal-warm = [-6.668, 5.471, 4.565]`、强度 ≈ 4.2、`#fffefa`，rim `[-9.928,4.5,-1.196]`、back `[3.062,3,-8.696]`（仅跟方位环），特写居中，顶栏 / 铭牌含 `Q E`；拍照：水印 `… · DOF 0.0 · WARM -45° 120% 6500K E+15°`、控制条提示含 `Q E`，拍照态 `K` → back、`E` → elev +5°、`Y` → 6500K，水印 `· BACK 0° 100% 6500K E+5°` 且不含 WARM，`gal-back = R_y(30°)·shaperPos(back,5,0) = [2.964, 3.788, -8.418]`，色 `#fffefa`；导出 `earthgame-gallery-he3-cryo-tank-noir-azp30.png` 1600×681、**756,644 B**（Pillow 平均亮度 31.16）= `__galleryPhotoLast`；`ESC` 只退拍照（closeup=true / photo=false / shaper=back / back `{elev:5, temp:6500}` / warm `{-45,15,120,6500}` 保持）；深链归一 `?shaper=back&shaperElev=999&shaperAz=45&shaperPower=150&shaperTemp=5000` → back `{45, 50, 150, 5000}`、显示 `+50°`、`gal-back = [0.279, 8.989, -3.621]`、强度 13.5，`?shaper=warm&shaperElev=-999` → warm elev −15、显示 `-15°`、`gal-warm = [-6.327, 0.851, 7.381]`；容错 `?shaper=nope&shaperElev=abc` → 回退 rim 全默认；离馆清理 `?shaper=back&shaperElev=20` 点「✦ NASA 资产」→ view=nasa、探针 `undefined`、`__r3camera.fov = 50`。
- **截图（`screenshots/ar-shaper-elev/`，1600×900 JPEG q86；导出 PNG 同目录，平均亮度 Pillow）**：`00-wide-default.jpg`（全景默认 · 5 个造型行，25.08）、`01-wide-rim-elev15.jpg`（rim 仰角 +15°，25.22）、`02-wide-rim-elev50.jpg`（rim 仰角 +50° 上限，24.72）、`03-wide-warm-elev10-back-elevm15.jpg`（暖补 +10° · 后轮廓 −15°，25.96）、`04-closeup-noir-warm-azm15-elev15-6500k.jpg`（特写 · 冷峻 · 暖补 方位 −45° 仰角 +15° 120% 6500K，29.03）、`05-photo-shaper-warm-elev15.jpg`（拍照 2.35:1 · 水印带 `… WARM -45° 120% 6500K E+15°`，24.64）、`export-he3-cryo-tank-noir-azp30.png`（1600×681 导出成片，31.16）。
- **回归 / 门禁**：`npm run build` 0 错；`npm run lint` 0 error（80 warning 既有）；`npm run test` **27 文件 330 通过**；`npm run check:gallery-player` **12/12 PASS**；`check-luna-exhibits.mjs` **5/5 PASS**；`capture.mjs gallery` ok / errors=0 / warnings=0 → `visual:baseline` 重写 16 张 → `visual:diff` **16/16 通过**；阶段 AH 16/16、AI 13/13、AJ 11/11、AK 11/11、AL 10/10、AM 11/11、AN 10/10、AO 11/11、AP 14/14、AQ 15/15 全部 PASS（AP 脚本的面板高断言已同步为 312）。
- **范围**：改动 `src/three/gallery-lights.ts`、`src/three/ModelGallery.tsx`、`src/App.tsx`、`src/ui/GalleryUI.tsx`、`src/ui/__tests__/galleryLights.test.ts`、`scripts/visual/baseline-hashes.json`、`docs/showcase/README.md`、`docs/REFACTOR-STATUS.md`；未改 GLB / 贴图 / 月面实景 / 游戏逻辑 / 依赖。
- **复现**：`node .tmp/gallery-shaper-elev-ar.mjs`（AR 15 项 + 6 张截图 + 导出 PNG）→ `node .tmp/gallery-shaper-aq.mjs`（AQ 15 项）→ `node .tmp/gallery-dof-ap.mjs`（AP 14 项，面板高断言已同步 312）→ `node .tmp/gallery-fov-ao.mjs; node .tmp/gallery-key-az-an.mjs`（AO 11 / AN 10 项）→ `node .tmp/gallery-exposure-am.mjs; node .tmp/gallery-key-elev-al.mjs`（AM 11 / AL 10 项）→ `node .tmp/gallery-light-ah.mjs; node .tmp/gallery-light-ai.mjs`（AH 16 / AI 13 项）→ `node .tmp/gallery-photo-aj.mjs; node .tmp/gallery-photo-ak.mjs`（AJ / AK 各 11 项）→ `node scripts/visual/capture.mjs gallery; npm run visual:baseline; npm run visual:diff` → `npm run check:gallery-player; node scripts/visual/check-luna-exhibits.mjs`。

## 建模展示馆 · 阶段 AS：其余 3 盏造型灯单灯灯位距离倍率（50%…150%，步长 10%）（2026-12-20）

> 触发：阶段 AR 交付后用户「继续」。补齐阶段 AR「剩余差距」中的布光项：3 盏造型灯（**轮廓 rim** / **暖补 warm** / **后轮廓 back**）在既有单灯方位（AQ）/ 强度倍率（AQ）/ 色温（AQ）/ 仰角偏移（AR）之上，每盏再可独立调节**灯位距离倍率（%）**——`100%` = 阶段 AH 原灯位半径 R₀（与 AQ / AR 逐位一致），范围 50%…150%、步长 10%。灯位沿当前方向（由当前仰角 / 方位决定）收近 / 推远：`R = R₀ × dist/100`，`hr = R·cosθ`、`y = R·sinθ`、水平按 `hr / hr0` 缩放，最后叠方位（单灯 az + 方位环 azimuth）。`elev = 0` 时 θ 用未舍入的原灯位仰角 → `base × dist/100` 严格等比；`elev ≠ 0` 时沿用 AR 的 `clamp(θ₀ + 偏移, 5°, 80°)` 1 位小数实际仰角 → 方向不变、只改远近（`|p| = R₀ × dist/100` 恒等）。上限取 150%：warm / back 为 `distance = 16` 点光，150% 半径（14.639 m / 14.543 m）仍 < 16 m 不会被距离截止衰减到 0；rim 为平行光，沿同一射线移动方向不变。面板新增第 6 个造型行「✧ 造型距离」（`−` / 值 / `＋`，点数值复位 100%），键盘 `S` 推近 −10% / `D` 推远 +10%，深链 `?shaperDist=60`；拍照水印仅当 dist ≠ 100% 时在造型摘要末尾（` E±°` 之后）追加 ` D60%`（100% 不追加，AQ / AR 水印与全部历史回归子串不变）。不改 GLB / 贴图 / 月面实景 / 游戏逻辑 / 依赖。

| 造型灯 | 阶段 AH 原灯位 | R₀（100%） | 50% 半径 → 本地灯位（elev 0） | 100%（默认） | 150% 半径 → 本地灯位（elev 0） |
| --- | --- | --- | --- | --- | --- |
| 轮廓 `rim` | `[-8, 4.5, -6]` | 10.966 | 5.483 → `[-4, 2.25, -3]` | `[-8, 4.5, -6]` | 16.449 → `[-12, 6.75, -9]` |
| 暖补 `warm` | `[-6, 3.2, 7]` | 9.759 | 4.88 → `[-3, 1.6, 3.5]` | `[-6, 3.2, 7]` | 14.639 → `[-9, 4.8, 10.5]` |
| 后轮廓 `back` | `[7, 3, -6]` | 9.695 | 4.848 → `[3.5, 1.5, -3]` | `[7, 3, -6]` | 14.543 → `[10.5, 4.5, -9]` |

| 合成（距离 × 仰角 × 方位） | 本地灯位解析值 |
| --- | --- |
| rim dist 150% & elev +15° | `[-10.198, 10.396, -7.648]`（半径 16.449） |
| rim az +30° & elev +15° & dist 150% | `[-12.655, 10.396, -1.525]`（半径 16.449） |
| warm dist 50% & elev −15°（地板 5°） | `[-3.163, 0.425, 3.691]`（半径 4.88） |
| back az +45° & elev +50° & dist 150% | `[0.418, 13.484, -5.432]`（半径 14.543） |
| 方位环 30° + 单灯 −45° + elev +15° + dist 60%（warm） | `[-4.001, 3.283, 2.739]`（半径 5.855） |
| warm az −15° & elev −15° & dist 50% | `[-4.011, 0.425, 2.746]` |
| 方位环 30° 时 rim / back（dist 100%） | rim `[-9.928, 4.5, -1.196]` / back `[3.062, 3, -8.696]` |

| 键位 / 入口 | 语义 | 说明 |
| --- | --- | --- |
| 面板「✧ 造型距离」 | `gallery-shaper-dist-dec`（−10%）/ `gallery-shaper-dist-value`（显示 `100%` / `60%` / `150%`，点数值复位 100%）/ `gallery-shaper-dist-inc`（＋10%）+ hint `50–150%` | 位于「✧ 造型仰角」之后、「✧ 造型强度」之前；面板 1600×900 `{top 104, h 336, w 329}`（AR 312 高，+24） |
| 键盘 `S` / `D` | `S` 推近 −10% / `D` 推远 +10%（钳 [50, 150]） | 作用于当前选中造型灯；经 `handleShaperKey` 宽景 / 特写 / 拍照态均生效 |
| 深链 `?shaperDist=` | 有限数 → `normalizeShaperDist`；空串 / 非数忽略；999 → 150%、−999 → 50% | 与 `?shaper=` / `?shaperAz=` / `?shaperElev=` / `?shaperPower=` / `?shaperTemp=` 同块解析 |
| 水印 / 探针 | 仅 `dist ≠ 100` 时造型摘要末尾追加 ` D${formatShaperDist(dist)}`（`WARM -45° 120% 6500K E+15° D60%`）；`__galleryShapers[id].dist` | `dist = 100` 时水印与 AQ / AR 完全一致 |

- **`src/three/gallery-lights.ts`**：`GalleryShaperTweak` 增加 `dist: number`（接口字段顺序 `{ az, elev, dist, power, temp }`）；常量 `GALLERY_SHAPER_DIST_DEFAULT = 100`、`GALLERY_SHAPER_DIST_MIN = 50`、`GALLERY_SHAPER_DIST_MAX = 150`、`GALLERY_SHAPER_DIST_STEP = 10`。函数：`normalizeShaperDist(pct)`（非有限 → 100，钳 [50, 150]，按 10 取整）、`stepShaperDist(cur, dir)`（±10 钳制）、`formatShaperDist(pct)`（`100%` / `50%` / `150%`）、`shaperRadius(shaper, distPct = 100)`（`round3(R₀ × dist/100)`：rim 10.966 / warm 9.759 / back 9.695；50% → 5.483 / 4.88 / 4.848；150% → 16.449 / 14.639 / 14.543）、`shaperLightPosition(shaper, azOffsetDeg, elevOffsetDeg = 0, distPct = 100)`（`elev === 0 && dist === 100` 直接 `rotateLightAzPosition(base, az)`，与 AQ 两参调用逐位一致；`elev === 0` 用未舍入 `shaperBaseElevation` 保证 `base × dist/100` 严格等比；`elev ≠ 0` 用 `shaperAbsoluteElevation`，`dist = 100` 与 AR 逐位一致）；`isDefaultShaperTweak` 增加 `dist === 100`；`patchGalleryShaper` 增加 `dist` 通道；`formatShaperSummary` 仅当 `dist !== 100` 时在 ` E±°` 之后追加 ` D${formatShaperDist(dist)}`。
- **`src/three/ModelGallery.tsx`**：`GalleryLightRig` 新增 `shaperDistCur` ref（`{ rim: 100, warm: 100, back: 100 }`）；`useFrame` 造型灯循环里 `shaperDistCur[id]` 向 `shapers[id].dist` 做 λ=8 阻尼（首帧 snap），`shaperLightPosition(id, shaperAzCur[id], shaperElevCur[id], shaperDistCur[id])` 写灯位。
- **`src/App.tsx`**：import `normalizeShaperDist`；深链 `{ const patch … }` 块在 `?shaperElev=` 之后新增 `?shaperDist=`（有限数 → `normalizeShaperDist` 写入 `patch.dist`；空串 / 非数忽略）；`galleryShapers` 状态形状自动含 `dist`（`defaultGalleryShapers()`）。
- **`src/ui/GalleryUI.tsx`**：imports 增加 `GALLERY_SHAPER_DIST_DEFAULT / _MAX / _MIN`、`formatShaperDist`、`shaperRadius`、`stepShaperDist`；`handleShaperKey` 在 `Q / E` 分支之后新增 `S / D`（`stepShaperDist(cur.dist, k === 'd' ? 1 : -1)`）；灯光面板在「✧ 造型仰角」之后、「✧ 造型强度」之前新增「✧ 造型距离」行（`gallery-shaper-dist-dec / value / inc`，值按钮 title 含 `shaperRadius(shaper).toFixed(2)` m，点击复位 `GALLERY_SHAPER_DIST_DEFAULT`）；提示语更新：拍照控制条 `… · K 造型 · N M / Q E / S D / U I / T Y`、特写顶栏 `… · K SHAPE N M / Q E / S D / U I / T Y · L LIGHT …`、窄铭牌补 `S D 造型距离`、宽景提示补 `S D 造型距离`；探针 `__galleryShaper` / `__galleryShapers` 不变（shapers 对象自动含 `dist`）。
- **单测**：`src/ui/__tests__/galleryLights.test.ts` 追加 `describe('galleryLights 造型灯灯位距离倍率（阶段 AS）')` 8 条（60 → **68 通过**）——常量 [50, 150, 10] 默认 100；`normalizeShaperDist`（NaN / ±Inf → 100、钳 [50, 150]、124 → 120 / 125 → 130）；`stepShaperDist`（±10 钳制、NaN 起点按 100）；`formatShaperDist`；`shaperRadius`（三灯 R₀ 与 50% / 150%）；`shaperLightPosition` 距离解析值（rim / warm / back × 50% / 150%，第 4 参默认 100 等价 AR / AQ 调用，999 / −999 / NaN 归一）；距离 × 仰角 × 方位三参合成解析值；不变量（`|p| = R₀ × dist/100`、单位方向向量不随距离变化、`elev = 0` 时逐分量严格等比）。AQ / AR 段字面量补 `dist: 100`。全套 `npm run test` 27 文件 **338 通过**。
- **无头验收（`.tmp/gallery-shaper-dist-as.mjs`，15/15 PASS，0 error；`screenshots/as-shaper-dist/report.json`）**：全景默认面板 6 个造型行 / 18 控件齐全，面板 `{top 104, h 336, w 329}`（AR 时 312 高，+24），探针三灯 `{az:0, elev:0, dist:100, power:100, temp:0}`、显示 `100%`；4 盏灯回归与 AQ / AR 逐项一致；rim 距离 `−`×5 → 钳 `50%`（`gal-rim = [-4, 2.25, -3]`、`|gal-rim| = 5.483` 严格等比 ×0.5，warm / back / key 不动）；`＋`×10 → 钳 `150%`（`[-12, 6.75, -9]`、`|gal-rim| = 16.449`）；点数值复位 → `100%` / `[-8,4.5,-6]`；单灯独立：chip warm `−`×5 → `50%`（`gal-warm = [-3, 1.6, 3.5]`）、chip back `＋`×5 → `150%`（`gal-back = [10.5, 4.5, -9]`，warm 仍 `50%`）；键盘（rim）：`D`×2 → `120%`（`[-9.6, 5.4, -7.2]`）、`S`×7 → `50%` 钳制（`[-4, 2.25, -3]`），点数值复位 → `100%`；三参正交合成：rim az `＋`×2 → `+30°`、elev `＋`×3 → `+15°`、dist `＋`×5 → `150%` → `gal-rim = [-12.655, 10.396, -1.525]`（`|gal-rim| = 16.449`），三个值按钮复位回原灯位；深链特写 `?view=gallery&asset=he3-cryo-tank&closeup=1&light=noir&lightAz=30&shaper=warm&shaperAz=-45&shaperElev=15&shaperDist=60&shaperPower=120&shaperTemp=6500&capture=1&nolock=1`：warm `{-45, 15, 60, 120, 6500}`、显示 `-45° / +15° / 60% / 120% / 6500K`、`gal-warm = R_y(30−45°)·shaperPos(warm,15,60) = [-4.001, 3.283, 2.739]`（`|gal-warm| = 5.855`）、强度 ≈ 4.2、色 `#fffefa`，rim `[-9.928,4.5,-1.196]`、back `[3.062,3,-8.696]`，特写居中，顶栏 / 铭牌含 `S D`；`P` 拍照：水印 `… · DOF 0.0 · WARM -45° 120% 6500K E+15° D60%`，拍照态 `K` → back、`D` → dist 110%、`E` → elev +5°、`Y` → 6500K → 水印 `· BACK 0° 100% 6500K E+5° D110%` 且不含 WARM，`gal-back = R_y(30°)·shaperPos(back,5,0,110) = [3.261, 4.167, -9.259]`，色 `#fffefa`，导出 `earthgame-gallery-he3-cryo-tank-noir-azp30.png` 1600×681、**758,643 B**（Pillow 平均亮度 30.67）= `__galleryPhotoLast`；`ESC` 只退拍照（closeup=true / photo=false / shaper=back / back `{elev:5, dist:110, temp:6500}` / warm `{-45,15,60,120,6500}` 保持）；深链归一：`?shaper=back&shaperDist=999&shaperElev=50&shaperAz=45&shaperPower=150&shaperTemp=5000` → back `{45, 50, 150, 150, 5000}`、显示 `150%`、`gal-back = [0.418, 13.484, -5.432]`（`|gal-back| = 14.543`）、强度 13.5；`?shaper=warm&shaperDist=-999&shaperElev=-15&shaperAz=-15` → warm `{-15, -15, 50, 100, 0}`、显示 `50%`、`gal-warm = [-4.011, 0.425, 2.746]`，rim / back 回原灯位；容错 `?shaper=nope&shaperDist=abc&shaperElev=abc` → 回退 rim 全默认（dist 100 / 显示 100%）；离馆清理：`?view=gallery&shaper=back&shaperDist=130`（显示 `130%`）点「✦ NASA 资产」切走（view=nasa）后 `__galleryShaper` / `__galleryShapers` 为 `undefined`、`__r3camera.fov = 50`。
- **截图（`screenshots/as-shaper-dist/`，1600×900 JPEG q86；导出 PNG 同目录，平均亮度 Pillow）**：`00-wide-default.jpg`（全景默认 · 6 个造型行，25.19）、`01-wide-rim-dist50.jpg`（rim 距离 50% 收近，25.27）、`02-wide-rim-dist150.jpg`（rim 距离 150% 推远，25.03）、`03-wide-warm-dist50-back-dist150.jpg`（暖补 50% 收近 · 后轮廓 150% 推远，25.38）、`04-closeup-noir-warm-azm15-elev15-dist60-6500k.jpg`（特写 · 冷峻 · 暖补 方位 −45° 仰角 +15° 距离 60% 120% 6500K，29.34）、`05-photo-shaper-warm-elev15-dist60.jpg`（拍照 2.35:1 · 水印带 `… WARM -45° 120% 6500K E+15° D60%`，23.76）、`export-he3-cryo-tank-noir-azp30.png`（1600×681 导出成片，758,643 B，30.67）。
- **回归 / 门禁**：`npm run build` 0 错；`npm run lint` 0 error（80 warning 既有）；`npm run test` **27 文件 338 通过**；`npm run check:gallery-player` **12/12 PASS**；`check-luna-exhibits.mjs` **5/5 PASS**；`capture.mjs gallery` ok / errors=0 / warnings=0 → `visual:baseline` 重写 16 张 → `visual:diff` **16/16 通过**；阶段 AH 16/16、AI 13/13、AJ 11/11、AK 11/11、AL 10/10、AM 11/11、AN 10/10、AO 11/11、AP 14/14、AQ 15/15、AR 15/15、AS 15/15 全部 PASS（AP 脚本的面板高断言已同步为 336）。
- **范围**：改动 `src/three/gallery-lights.ts`、`src/three/ModelGallery.tsx`、`src/App.tsx`、`src/ui/GalleryUI.tsx`、`src/ui/__tests__/galleryLights.test.ts`、`scripts/visual/baseline-hashes.json`、`docs/showcase/README.md`、`docs/REFACTOR-STATUS.md`；未改 GLB / 贴图 / 月面实景 / 游戏逻辑 / 依赖。
- **复现**：`node .tmp/gallery-shaper-dist-as.mjs`（AS 15 项 + 6 张截图 + 导出 PNG）→ `node .tmp/gallery-shaper-elev-ar.mjs`（AR 15 项）→ `node .tmp/gallery-shaper-aq.mjs`（AQ 15 项）→ `node .tmp/gallery-dof-ap.mjs`（AP 14 项，面板高断言已同步 336）→ `node .tmp/gallery-fov-ao.mjs; node .tmp/gallery-key-az-an.mjs`（AO 11 / AN 10 项）→ `node .tmp/gallery-exposure-am.mjs; node .tmp/gallery-key-elev-al.mjs`（AM 11 / AL 10 项）→ `node .tmp/gallery-light-ah.mjs; node .tmp/gallery-light-ai.mjs`（AH 16 / AI 13 项）→ `node .tmp/gallery-photo-aj.mjs; node .tmp/gallery-photo-ak.mjs`（AJ / AK 各 11 项）→ `node scripts/visual/capture.mjs gallery; npm run visual:baseline; npm run visual:diff` → `npm run check:gallery-player; node scripts/visual/check-luna-exhibits.mjs`。

## 建模展示馆 · 阶段 AT：全局白平衡 · 6 盏灯整体色温偏移（2500K–10000K，步长 500K）（2026-12-20）

> 触发：阶段 AS 交付后用户「继续」。补齐阶段 AS「剩余差距」里的相机参数项（「白平衡等其余相机参数控制」）：新增**全局白平衡**——等效相机的白平衡推拉，对**全部 6 盏灯**（`ambient` / `key` / `rim` / `top` / `warm` / `back`）施加同一色温偏移：`6500K` = 中性（不改色，与阶段 AS 及之前逐位一致）；往低 K 拉（更暖，红 ↑ 蓝 ↓，像钨丝灯 / 日落），往高 K 推（更冷，蓝 ↑ 红 ↓，像阴天 / 冷调夜景）。范围 **2500K–10000K**、步长 **500K**。与单灯「造型色温」（阶段 AQ，只覆盖选中的那 1 盏造型灯）不同：白平衡是整幅画面的统一色偏，乘在**最终灯色**上（`rim` / `warm` / `back` 先经 `shaperEffectiveColor` 取造型色温或预设色，再经 `applyWhiteBalance` 染色）。色偏模型：Tanner Helland 色温 RGB（未取整浮点）→ 与 6500K 参考白逐通道相除 → 按 Rec.709 亮度归一（`0.2126 R + 0.7152 G + 0.0722 B = 1`），**只改冷暖、不总体提亮 / 压暗**（全景截图平均亮度 2500K 25.63 / 6500K 25.63，R/B 通道比 0.750 / 0.674）。面板新增「◑ 白平衡」行（`−` / 值 / `＋`，点数值复位 6500K，右侧档位标签 中性 / 偏暖 / 偏冷），键盘 `R` 更暖 −500K / `B` 更冷 +500K（宽景 / 特写 / 拍照态均生效），深链 `?wb=4500`；拍照水印第二行末尾仅当白平衡 ≠ 6500K 时追加 ` · WB 4500K`（6500K 不追加，阶段 AS 及之前水印与全部历史回归子串不变）。不改 GLB / 贴图 / 月面实景 / 游戏逻辑 / 依赖。

| 白平衡 | 色偏增益 tint（R, G, B） | 档位 | studio 预设 6 灯染色（ambient / key / rim / top / warm / back） |
| --- | --- | --- | --- |
| 2500K（下限） | `[1.4695, 0.9198, 0.4118]` | 偏暖 | `#eab660` / `#ffdf5b` / `#4ece69` / `#4ece69` / `#ffc842` / `#458469` |
| 3000K | `[1.3458, 0.9384, 0.5916]` | 偏暖 | rim `#35e0ff` → `#47d297`；warm `#ffd9a0` → `#ffcc5f` |
| 4500K | `[1.1377, 0.9739, 0.8528]` | 偏暖 | rim `#35e0ff` → `#3cdad9`；warm `#ffd9a0` → `#ffd388`；warm 6500K 色温 `#fffefa` → `#fff7d5` |
| 5000K | `[1.0943, 0.9819, 0.9013]` | 偏暖 | `#aec2d1` / `#ffeec7` / `#3adce6` / `#3adce6` / `#ffd590` / `#338ce6` |
| 6500K（默认） | `[1, 1, 1]` | 中性 | `#9fc6e8` / `#fff2dd` / `#35e0ff` / `#35e0ff` / `#ffd9a0` / `#2f8fff`（= 预设原色） |
| 7500K | `[0.9732, 0.9978, 1.1011]` | 偏冷 | `#9bc6ff` / `#f8f1f3` / `#34e0ff` / `#34e0ff` / `#f8d9b0` / `#2e8fff` |
| 8000K | `[0.9588, 0.9994, 1.1271]` | 偏冷 | `#98c6ff` / `#f4f2f9` / `#33e0ff` / `#33e0ff` / `#f4d9b4` / `#2d8fff` |
| 10000K（上限） | `[0.9245, 1.0031, 1.192]` | 偏冷 | `#93c7ff` / `#ecf3ff` / `#31e1ff` / `#31e1ff` / `#ecdabf` / `#2b8fff` |

| 深链 / 组合 | 解析值 |
| --- | --- |
| noir 预设 + 4500K（无造型覆盖） | ambient `#7c8b9a` / key `#ece2d9` / rim `#3cdad9` / top `#358bd9` / warm `#90b1d9` / back `#1e5ad9` |
| noir 4500K + `shaper=warm&shaperTemp=6500&shaperPower=120` | warm 先被造型色温覆盖为 `#fffefa`，再白平衡 → `#fff7d5`（强度倍率 120% → 4.2） |
| noir 4000K（拍照态 `R`） | warm `#fff5c6` / rim `#3fd8ca` |
| 6500K 色温 `#fffefa` 染色 | 4000K → `#fff5c6`；4500K → `#fff7d5` |

| 键位 / 入口 | 语义 | 说明 |
| --- | --- | --- |
| 面板「◑ 白平衡」 | `gallery-wb-dec`（−500K 更暖）/ `gallery-wb-value`（显示 `6500K` / `4500K`，点数值复位 6500K）/ `gallery-wb-inc`（＋500K 更冷）+ `gallery-wb-label`（`中性` / `偏暖` / `偏冷`） | 位于「◎ 曝光补偿」之后、「◎ 镜头视场」之前；面板 1600×900 `{top 104, h 360, w 329}`（AS 时 336 高，+24） |
| 键盘 `R` / `B` | `R` 更暖 −500K / `B` 更冷 +500K（钳 [2500, 10000]） | 经 `handleWbKey`：宽景 / 特写 / 拍照态均生效（拍照态在 `handleShaperKey` 之后处理） |
| 深链 `?wb=` | 有限数 → `normalizeGalleryWb`；空串 / 非数忽略；99999 → 10000K、100 → 2500K、abc → 6500K | 与 `?light=` / `?exposure=` 等同块解析 |
| 水印 / 探针 | 仅 `wb ≠ 6500` 时水印第二行末尾追加 ` · WB ${formatGalleryWb(wb)}`（`… · WARM 0° 120% 6500K · WB 4500K`）；`window.__galleryWb` | 6500K 时水印与 AS 完全一致 |

- **`src/three/gallery-lights.ts`**：末尾追加「阶段 AT」段——常量 `GALLERY_WB_DEFAULT = 6500`、`GALLERY_WB_MIN = 2500`、`GALLERY_WB_MAX = 10000`、`GALLERY_WB_STEP = 500`。函数：`normalizeGalleryWb(kelvin)`（非有限 → 6500，钳 [2500, 10000] 后按 500 取整再钳）、`stepGalleryWb(cur, dir)`（±500 钳制）、`formatGalleryWb(kelvin)`（`6500K`）、`wbToneLabel(kelvin)`（中性 / 偏暖 / 偏冷）、`kelvinToRgbFloat(kelvin)`（Tanner Helland 浮点、不取整不钳 255）、`whiteBalanceTint(kelvin)`（`kelvinToRgbFloat(k) / kelvinToRgbFloat(6500)` 逐通道比 → Rec.709 亮度归一，4 位小数；6500K → `[1, 1, 1]`）、`applyWhiteBalance(hex, kelvin)`（6500K / 非法 hex 原样返回；逐通道 × tint 四舍五入 + 钳 0–255 → 小写 hex）、`formatWbTag(kelvin)`（6500K → `''`，否则 ` · WB 4500K`）。
- **`src/three/ModelGallery.tsx`**：`GalleryLightRig` 新增 `wb = GALLERY_WB_DEFAULT` prop；`target` useMemo 里 6 盏灯颜色全部经 `applyWhiteBalance(...)`（`ambient / key / top` 直接用预设色；`rim / warm / back` 用 `shaperEffectiveColor(preset, id, shapers[id].temp)`），deps 加 `wb`；沿用既有 `light.color.lerp(target, k)` 平滑（`k = 1 − e^(−6·Δt)`、首帧 snap）→ 切换白平衡时 6 灯颜色平滑过渡。`ModelGallery` 组件新增 `wb` prop 透传 `<GalleryLightRig … wb={wb} />`。
- **`src/App.tsx`**：import `GALLERY_WB_DEFAULT`、`normalizeGalleryWb`；state `galleryWb`（默认 `GALLERY_WB_DEFAULT`）；深链 `?wb=` 解析（有限数 → `normalizeGalleryWb`；空串 / 非数忽略）；`<ModelGallery … wb={galleryWb} />`、`<GalleryUI … wb={galleryWb} onWb={setGalleryWb} />`。
- **`src/ui/GalleryUI.tsx`**：imports 增加 `GALLERY_WB_DEFAULT / _MAX / _MIN`、`formatGalleryWb`、`formatWbTag`、`stepGalleryWb`、`wbToneLabel`；props 增加 `wb / onWb`；`watermarkLine2` 末尾追加 `${formatWbTag(wb)}`；探针 `__galleryWb`（依赖数组含 `wb`）；`handleWbKey(key)`（`r` → `stepGalleryWb(wb, -1)`、`b` → `stepGalleryWb(wb, 1)`）接入拍照态与常规态两处键盘处理；灯光面板在「◎ 曝光补偿」行与「◎ 镜头视场」行之间插入「◑ 白平衡」行；提示语 4 处：拍照控制条 `… - = 曝光 · R B 白平衡 · Z X 视场 …`、特写顶栏 `… - = EV · R B WB · Z X FOV …`、宽景顶栏 `… , . ELEV · R B WB · P PHOTO`、窄铭牌 `… - = 曝光 · R B 白平衡 · Z X 视场 …`。
- **单测**：`src/ui/__tests__/galleryLights.test.ts` 追加 `describe('galleryLights 全局白平衡（阶段 AT）')` 9 条（68 → **77 通过**）——常量；`normalizeGalleryWb`；`stepGalleryWb`；`formatGalleryWb` + `wbToneLabel`；`kelvinToRgbFloat`（6500K ≈ `[255, 254.1101, 250.0419]`，取整后等于 `kelvinToRgb`）；`whiteBalanceTint` 解析值 + Rec.709 亮度 = 1；冷暖单调（R 随 K 降、B 随 K 升）；`applyWhiteBalance`（6500K 恒等、非法 hex、大写转小写、studio 6 灯 × 4500 / 3000 / 10000 / 8000 / 2500、越界归一）；`formatWbTag`。全套 `npm run test` 27 文件 **347 通过**。
- **无头验收（`.tmp/gallery-wb-at.mjs`，14/14 PASS，0 error；`screenshots/at-white-balance/report.json`）**：全景默认（面板 `{top 104, h 360, w 329}`，白平衡行 4 个控件齐全，显示 `6500K` / `中性`，探针 `__galleryWb = 6500`，6 灯 = 预设原色，强度与灯位与 AS 回归一致）→ 点 `−`×3 → 5000K / 偏暖，6 灯 = k5000 解析色（ambient `#aec2d1` / key `#ffeec7` / rim `#3adce6` / top `#3adce6` / warm `#ffd590` / back `#338ce6`），强度（key 2.3 / rim 1.15）与灯位（rim `[-8,4.5,-6]`）不变 → 点 `＋`×6 → 8000K / 偏冷，6 灯 = k8000 解析色 → 键盘 `R`×3 → 6500K 复原（6 灯回预设原色、显示 6500K / 中性），`B`×2 → 7500K / 偏冷（6 灯 = k7500 解析色），点值按钮复位 → 6500K / rim `#35e0ff` → 上限钳制 `＋`×8 → 10000K（再 ＋ 仍 10000K；显示 `10000K` / `偏冷`；6 灯 = k10000 解析色）→ 下限钳制 `−`×20 → 2500K（再 − 仍 2500K；显示 `2500K` / `偏暖`；6 灯 = k2500 解析色）→ 点值复位 → 6500K / 6 灯回预设原色 → 深链特写 `?view=gallery&asset=he3-cryo-tank&closeup=1&light=noir&lightAz=30&wb=4500&shaper=warm&shaperTemp=6500&shaperPower=120&capture=1&nolock=1`：`wb = 4500` / 显示 `4500K` / `偏暖`；warm = 色温 6500K `#fffefa` 再白平衡 → `#fff7d5`、强度 4.2；rim `#3cdad9` / back `#1e5ad9` / ambient `#7c8b9a` / key `#ece2d9` / top `#358bd9`；`gal-warm = R_y(30°)·[-6,3.2,7] = [-1.696, 3.2, 9.062]`（±0.3）；特写居中，顶栏提示含 `R B WB`、铭牌含 `R B 白平衡` → `P` 拍照：水印含 `· WARM 0° 120% 6500K · WB 4500K`、控制条提示含 `R B 白平衡`；拍照态 `R` → 4000K（warm `#fff5c6` / rim `#3fd8ca`、水印 `· WB 4000K`），`B` → 4500K 复原（warm `#fff7d5`），导出 `earthgame-gallery-he3-cryo-tank-noir-azp30.png` 1600×681、**736,463 B**（> 100 KB）= `__galleryPhotoLast` → `ESC` 只退拍照（closeup=true / photo=false / wb=4500 / 显示 4500K / warm 仍 `#fff7d5` / back 仍 `#1e5ad9`）→ 深链归一：`?wb=99999` → 10000K / 偏冷 / 6 灯 = k10000 解析色；`?wb=100` → 2500K / 偏暖 / 6 灯 = k2500 解析色 → 深链容错：`?wb=abc` → 回退 6500K 中性（6 灯回预设原色）→ 离馆清理：`?view=gallery&wb=4500` 点「✦ NASA 资产」切走（view=nasa）后 `__galleryWb` 为 `undefined`、相机 FOV 保持 50°（±0.2）。
- **截图（`screenshots/at-white-balance/`，1600×900 JPEG q86；导出 PNG 同目录；平均亮度 / R/B 通道比 Pillow）**：`00-wide-default.jpg`（全景默认 · 6500K 中性，220,334 B，25.63，R/B 0.674）、`01-wide-wb5000-warm.jpg`（5000K 偏暖，221,202 B，25.57，0.693）、`02-wide-wb8000-cool.jpg`（8000K 偏冷，222,155 B，25.75，0.668）、`03-wide-wb2500-max-warm.jpg`（2500K 下限 · 强暖，221,638 B，25.63，0.750）、`04-closeup-noir-wb4500.jpg`（特写 · 冷峻 · 暖补 6500K · 白平衡 4500K，208,097 B，29.92，0.660）、`05-photo-noir-wb4500.jpg`（拍照 2.35:1 · 水印带 `… 6500K · WB 4500K`，131,460 B，24.31，0.710）、`export-he3-cryo-tank-noir-azp30.png`（1600×681 导出成片，736,463 B，30.50，0.696）。
- **回归 / 门禁**：`npm run build` 0 错（`tsc -b && vite build`）；`npm run lint` 0 error（80 warning 既有）；`npm run test` **27 文件 347 通过**；`npm run check:gallery-player` **12/12 PASS**；`check-luna-exhibits.mjs` **5/5 PASS**；`capture.mjs gallery` ok / errors=0 / warnings=0 → `visual:baseline` 重写 16 张（gallery 基线随面板新增白平衡行刷新：dHash `9393134bd4307030` → `1393534bd4307030`、luma 24.33 → 24.93、saturation 38.63 → 39.11）→ `visual:diff` **16/16 通过**；阶段 AH 16/16、AI 13/13、AJ 11/11、AK 11/11、AL 10/10、AM 11/11、AN 10/10、AO 11/11、AP 14/14、AQ 15/15、AR 15/15、AS 15/15、AT 14/14 全部 PASS（AP 脚本的面板高断言已同步为 360、AS 脚本上限放宽到 380；AT 无头首跑 12/14 的两处 FAIL 经核对均为脚本断言问题、非功能缺陷：拍照态灯光面板不渲染、`wbText` 为 null 已改断言 `=== null`，点值复位后 6 灯颜色逐字节收敛由 300 ms 固定等待改为 1200 ms；修正后第 3、4 次运行均 **14/14 PASS**，含门禁链内一次）。
- **范围**：改动 `src/three/gallery-lights.ts`、`src/three/ModelGallery.tsx`、`src/App.tsx`、`src/ui/GalleryUI.tsx`、`src/ui/__tests__/galleryLights.test.ts`、`scripts/visual/baseline-hashes.json`、`docs/showcase/README.md`、`docs/REFACTOR-STATUS.md`；未改 GLB / 贴图 / 月面实景 / 游戏逻辑 / 依赖。
- **复现命令**：

```powershell
node .tmp/gallery-wb-at.mjs                                   # 14 项无头验收 + 6 张截图 + 导出 PNG（约 3–4 分钟：SwiftShader 慢帧）
node .tmp/gallery-shaper-dist-as.mjs                          # 阶段 AS 回归（15 项）
node .tmp/gallery-shaper-elev-ar.mjs                          # 阶段 AR 回归（15 项）
node .tmp/gallery-shaper-aq.mjs                               # 阶段 AQ 回归（15 项）
node .tmp/gallery-dof-ap.mjs                                  # 阶段 AP 回归（14 项；面板高断言已同步为 360）
node .tmp/gallery-fov-ao.mjs; node .tmp/gallery-key-az-an.mjs # 阶段 AO / AN 回归（11 / 10 项）
node .tmp/gallery-exposure-am.mjs; node .tmp/gallery-key-elev-al.mjs  # 阶段 AM / AL 回归（11 / 10 项）
node .tmp/gallery-light-ah.mjs; node .tmp/gallery-light-ai.mjs       # 阶段 AH / AI 回归（16 / 13 项）
node .tmp/gallery-photo-aj.mjs; node .tmp/gallery-photo-ak.mjs       # 阶段 AJ / AK 回归（各 11 项）
node scripts/visual/capture.mjs gallery; npm run visual:baseline; npm run visual:diff
npm run check:gallery-player; node scripts/visual/check-luna-exhibits.mjs
```

## 建模展示馆 · 阶段 AU：展品聚光 · 选中展品专属顶光光锥 + 近距暖白点光（0%–200%，步长 10%）（2026-12-20）

> 触发：阶段 AT 交付后用户「继续」。补齐阶段 AT「剩余差距」里的「无展品级独立布光」：给**当前选中展品**加一组专属聚光——顶光**光锥**（复用 `LightCone`，本地 `[0, 8.6, 0]`、高 8.0、底半径 2.05，颜色取展品主题色 `asset.color`）+ 近距**暖白点光** `gal-accent`（本地 `[0, 6.4, 0.8]`、`distance 9.5`、`decay 2`、色 `#fff3da`），挂在展品本地坐标系内随选中展品移动，场景同一时刻只有 1 个 `gal-accent`。阶段 AU 把两者统一为一个**聚光强度倍率 %**：范围 **0%–200%**、步长 **10%**、默认 **100%**（= 阶段 AT 原强度逐位一致）——`0%` 关（点光强度 0、光锥不可见，仅剩 6 盏全局灯），`50%` 弱 → `100%` 标准 → `150%–200%` 强；聚光无阻尼、点按即时生效。点光强度 = `18 × pct/100`、光锥不透明度基准 = `0.15 × pct/100`；点光颜色同样经全局白平衡 `applyWhiteBalance('#fff3da', wb)` 染色（成为白平衡作用下的**第 7 盏灯**）。面板新增「✦ 展品聚光」行（`−` / 值 / `＋`，点数值复位 100%，右侧档位标签 关 / 弱 / 标准 / 强），键盘 `H` 减弱 −10% / `J` 增强 +10%（宽景 / 特写 / 拍照态均生效），深链 `?accent=150`；拍照水印第二行末尾仅当聚光 ≠ 100% 时追加 ` · ACCENT 150%`（100% 不追加，阶段 AT 及之前水印与全部历史回归子串不变）。不改 GLB / 贴图 / 月面实景 / 游戏逻辑 / 依赖。

| 聚光倍率 | 点光强度 `gal-accent`（= 18 × pct/100） | 光锥不透明度基准（= 0.15 × pct/100） | 档位 |
| --- | --- | --- | --- |
| 0%（下限） | 0（关） | 0（不可见） | 关 |
| 10% | 1.8 | 0.015 | 弱 |
| 20% | 3.6 | 0.03 | 弱 |
| 30% | 5.4 | 0.045 | 弱 |
| 40% | 7.2 | 0.06 | 弱 |
| 50% | 9 | 0.075 | 弱 |
| 60% | 10.8 | 0.09 | 弱 |
| 70% | 12.6 | 0.105 | 标准 |
| 80% | 14.4 | 0.12 | 标准 |
| 90% | 16.2 | 0.135 | 标准 |
| **100%（默认）** | **18** | **0.15** | **标准** |
| 110% | 19.8 | 0.165 | 标准 |
| 120% | 21.6 | 0.18 | 标准 |
| 130% | 23.4 | 0.195 | 标准 |
| 140% | 25.2 | 0.21 | 标准 |
| 150% | 27 | 0.225 | 强 |
| 160% | 28.8 | 0.24 | 强 |
| 170% | 30.6 | 0.255 | 强 |
| 180% | 32.4 | 0.27 | 强 |
| 190% | 34.2 | 0.285 | 强 |
| 200%（上限） | 36 | 0.3 | 强 |

> 光锥面不透明度实测带 `LightCone` 的呼吸调制（约为传入基准的 0.76–1.0 倍，100% 默认首帧实测 0.147、200% 实测 0.2319–0.2925、0% 实测 0）；无头验收以 `[0.76, 1.0] × 基准` 区间与 `opacity ≤ 0.0001` 判关。

| 选中展品（id） | 光锥色（= 展品主题色 `asset.color`） | 点光 `gal-accent` 本地坐标 | 100% 基准强度 / 光锥不透明度 |
| --- | --- | --- | --- |
| 对接环组件 `docking-collar` | `#7fe9ff` | `[0, 6.4, 0.8]`（世界 `[0, 6.4, 6.3]`，环形半径 5.5） | 18 / 0.15 |
| 主引擎喷口 `engine-nozzle` | `#ffb36b` | 随展品绕 Y 步进 −72°（世界 ≈ `[−0.761, 6.4, 5.747]`） | 18 / 0.15 |
| 氦-3 低温储罐 `he3-cryo-tank` | `#8fe3ff` | 世界 ≈ `[−0.470, 6.4, 4.853]` | 18 / 0.15 |
| 月面居住舱 `habitat-module` | `#ff8a70` | 随展品绕 Y 步进 | 18 / 0.15 |
| 导航信标塔 `nav-beacon` | `#ffb04a` | 随展品绕 Y 步进 | 18 / 0.15 |

| 全局白平衡 | `gal-accent` 染色（`#fff3da` 基线） |
| --- | --- |
| 2500K（下限） | `#ffe05a` |
| 3000K | `#ffe481` |
| 4000K | `#ffeaac` |
| 4500K | `#ffedba` |
| 5000K | `#ffefc4` |
| **6500K（默认）** | **`#fff3da`**（恒等） |
| 7500K | `#f8f2f0` |
| 8000K | `#f4f3f6` |
| 10000K（上限） | `#ecf4ff` |

| 键位 / 入口 | 语义 | 说明 |
| --- | --- | --- |
| 面板「✦ 展品聚光」 | `gallery-accent-dec`（−10%）/ `gallery-accent-value`（显示 `100%` / `150%` / `0%`，点数值复位 100%）/ `gallery-accent-inc`（＋10%）+ `gallery-accent-label`（`关` / `弱` / `标准` / `强`） | 位于「◐ 景深虚化」之后、「✧ 造型灯」chips 之前；面板 1600×900 `{top 104, h 384, w 329}`（AT 时 360 高，+24） |
| 键盘 `H` / `J` | `H` 减弱 −10% / `J` 增强 +10%（钳 [0, 200]） | 经 `handleAccentKey`：宽景 / 特写 / 拍照态均生效（在 `handleWbKey` 之后处理） |
| 深链 `?accent=` | 有限数 → `normalizeAccentPower`（取整到 10 并钳 [0, 200]）；空串 / 非数忽略（非数 → 100）；999 → 200%、−5 → 0%、abc → 100% | 与 `?wb=` 同块解析 |
| 水印 / 探针 | 仅 `accent ≠ 100` 时水印第二行末尾追加 ` · ACCENT ${n}%`（`… · WB 4500K · ACCENT 150%`）；`window.__galleryAccent` | 100% 时水印与 AT 完全一致 |

- **`src/three/gallery-lights.ts`**：末尾追加「阶段 AU」段——常量 `GALLERY_ACCENT_DEFAULT = 100`、`GALLERY_ACCENT_MIN = 0`、`GALLERY_ACCENT_MAX = 200`、`GALLERY_ACCENT_STEP = 10`、`GALLERY_ACCENT_POINT_BASE = 18`、`GALLERY_ACCENT_CONE_BASE = 0.15`。函数：`normalizeAccentPower(pct)`（非有限 → 100，钳 [0, 200] 后按 10 取整再钳）、`stepAccentPower(cur, dir)`（±10 钳制）、`formatAccentPower(pct)`（`100%`）、`accentPowerLabel(pct)`（0 关 / 10–60 弱 / 70–140 标准 / 150–200 强）、`accentPointIntensity(pct)`（3 位小数：0 / 9 / 18 / 19.8 / 27 / 36）、`accentConeIntensity(pct)`（4 位小数：0 / 0.075 / 0.15 / 0.165 / 0.225 / 0.3）、`formatAccentTag(pct)`（100 → `''`，否则 ` · ACCENT 150%`）。
- **`src/three/ModelGallery.tsx`**：新增组件 `ExhibitAccent({ power, wb, color })` → `<LightCone position={[0, 8.6, 0]} height={8.0} radius={2.05} color={color} intensity={accentConeIntensity(power)} />` + `<pointLight name="gal-accent" position={[0, 6.4, 0.8]} intensity={accentPointIntensity(power)} distance={9.5} decay={2} color={applyWhiteBalance('#fff3da', wb)} />`；`Exhibit` 新增 `accentPower = GALLERY_ACCENT_DEFAULT` / `accentWb = GALLERY_WB_DEFAULT` props，选中块为 `{selected && <ExhibitAccent power={accentPower} wb={accentWb} color={asset.color} />}`；`ModelGallery` 新增 `accent = GALLERY_ACCENT_DEFAULT` prop 并传 `<Exhibit … accentPower={accent} accentWb={wb} />`。白平衡现在同时作用于第 7 盏灯 `gal-accent`。
- **`src/App.tsx`**：import `GALLERY_ACCENT_DEFAULT`、`normalizeAccentPower`；state `galleryAccent`（默认 `GALLERY_ACCENT_DEFAULT`）；深链 `?accent=` 解析（`trim() !== '' && Number.isFinite` → `normalizeAccentPower`，放在 `?wb=` 解析之后）；`<ModelGallery … accent={galleryAccent} />`、`<GalleryUI … accent={galleryAccent} onAccent={setGalleryAccent} />`。
- **`src/ui/GalleryUI.tsx`**：imports 增加 `GALLERY_ACCENT_DEFAULT / _MAX / _MIN`、`accentPowerLabel`、`formatAccentPower`、`formatAccentTag`、`stepAccentPower`；props 增加 `accent / onAccent`；`watermarkLine2` 末尾追加 `${formatWbTag(wb)}${formatAccentTag(accent)}`；探针 `__galleryAccent`（依赖数组含 `accent`）；`handleAccentKey(key)`（`h` → `stepAccentPower(accent, -1)`、`j` → `stepAccentPower(accent, 1)`）接入拍照态与常规态两处键盘处理；灯光面板在「◐ 景深虚化」行之后、「✧ 造型灯」chips 之前插入「✦ 展品聚光」行；提示语 4 处：拍照控制条 `… C V 景深 · H J 聚光 · K 造型 · N M / Q E / S D / U I / T Y`、特写顶栏 `… C V DOF · H J ACCENT · K SHAPE N M / …`、宽景顶栏 `… R B WB · H J ACCENT · P PHOTO`、窄铭牌 `… C V 景深 · H J 聚光 · K 造型 · …`。
- **单测**：`src/ui/__tests__/galleryLights.test.ts` 追加 `describe('galleryLights 展品聚光（阶段 AU）')` 6 条（77 → **83 通过**）——常量；`normalizeAccentPower`（非有限 / 越界 / 取整）；`stepAccentPower`（±10 与两端钳制）；`formatAccentPower` + `accentPowerLabel`（0/50/100/150/200）；`accentPointIntensity` + `accentConeIntensity`（0/50/100/110/150/200 → 0·9·18·19.8·27·36 与 0·0.075·0.15·0.165·0.225·0.3）；`formatAccentTag`（100 空串、150 → ` · ACCENT 150%`、0 → ` · ACCENT 0%`）；`applyWhiteBalance('#fff3da', …)`（6500 恒等 / 4500 `#ffedba` / 2500 `#ffe05a` / 4000 `#ffeaac` / 10000 `#ecf4ff`）。全套 `npm run test` 27 文件 **353 通过**。
- **无头验收（`.tmp/gallery-accent-au.mjs`，14/14 PASS，0 error；`screenshots/au-accent/report.json`）**：全景默认（面板 `{top 104, h 384, w 329}`，聚光行 4 个控件齐全，显示 `100%` / `标准`，探针 `__galleryAccent = 100`；`gal-accent` 唯一 PointLight @ `[0, 6.4, 6.3]`、i=18、`#fff3da`、distance 9.5 / decay 2；docking-collar 顶光光锥色 `#7fe9ff`、半径 2.05 / 高 8；6 盏全局灯 = studio 原色且强度 / 灯位与 AT 回归一致）→ 点 `−`×5 → 50% / 弱，i=9、色仍 `#fff3da`、位置不变，光锥 ∈ [0.76, 1.0]×0.075 → 键盘 `J`×10 → 150% / 强（i=27、光锥 ∈ [0.76, 1.0]×0.225），再 `H`×3 → 120% / 标准（i=21.6、光锥 ∈ [0.76, 1.0]×0.18）→ 点值复位 → 100% / 标准（i=18、光锥 ∈ [0.76, 1.0]×0.15）→ 上限钳制 `＋`×10 → 200%（再 ＋×2 仍 200%；显示 200% / 强；i=36、色 `#fff3da`；光锥 ∈ [0.76, 1.0]×0.3）→ 下限钳制 `−`×20 → 0%（再 −×2 仍 0%；显示 0% / 关；i=0、色仍 `#fff3da`、位置不变；光锥 opacity=0），点值复位 → 100% / i=18 → 切换展品（`→` / ArrowRight）→ accent 保持 150%，`gal-accent` 跟随新展品 engine-nozzle（世界 ≈ `[−0.761, 6.4, 5.747]`，±0.12；i=27、色 `#fff3da`），新展品顶光光锥色 `#ffb36b`，旧展品 docking-collar 不再有光锥、场景仍只有 1 个 `gal-accent` → 深链特写 `?view=gallery&asset=he3-cryo-tank&closeup=1&light=noir&lightAz=30&wb=4500&shaper=warm&shaperTemp=6500&shaperPower=120&accent=150&capture=1&nolock=1`：`accent = 150` / 显示 `150%` / `强`；`gal-accent` i=27、色 = `#fff3da` 经 4500K 白平衡 → `#ffedba`、位置 ≈ `[−0.470, 6.4, 4.853]`（±0.1）；光锥色 `#8fe3ff`；`gal-warm` 仍 `#fff7d5`；特写居中，顶栏提示含 `H J ACCENT`、铭牌含 `H J 聚光` → `P` 拍照：水印含 `· WARM 0° 120% 6500K · WB 4500K · ACCENT 150%`、控制条提示含 `H J 聚光` 与 `N M / Q E / S D / U I / T Y`；拍照态 `H` → 140%（i=25.2、水印 `· ACCENT 140%`、面板不渲染 accentText=null），`J` → 150% 复原（i=27、水印 `· ACCENT 150%`），导出 `earthgame-gallery-he3-cryo-tank-noir-azp30.png` 1600×681、**753,028 B**（> 100 KB）= `__galleryPhotoLast` → `ESC` 只退拍照（closeup=true / photo=false / accent=150 / 显示 150% / `gal-accent` i=27 仍 `#ffedba`、光锥仍 ∈ [0.76, 1.0]×0.225）→ 深链归一：`?accent=999` → 200% / 强 / i=36 / 光锥 ∈ [0.76, 1.0]×0.3；`?accent=-5` → 0% / 关 / i=0 / 光锥 opacity=0 → 深链容错：`?accent=abc` → 回退 100% / 标准 / i=18 / 光锥 ∈ [0.76, 1.0]×0.15 → 离馆清理：gallery（accent=150）点「✦ NASA 资产」切走后 `__galleryAccent` 为 `undefined`、相机 FOV 保持 50°（±0.2）、场景无 `gal-accent` 残留。
- **截图（`screenshots/au-accent/`，1600×900 JPEG q86；导出 PNG 同目录；平均亮度 / R/B 通道比 Pillow）**：`00-wide-default.jpg`（全景默认 · 100% 标准 · 对接环组件，223,554 B，luma 26.03，R/B 0.667）、`01-wide-accent50.jpg`（50% 弱，223,660 B，25.07，0.699）、`02-wide-accent200.jpg`（200% 上限 · 强，225,905 B，27.63，0.633）、`03-wide-accent0.jpg`（0% 关 · 仅 6 盏全局灯，222,572 B，24.33，0.728）、`04-closeup-noir-wb4500-accent150.jpg`（特写巡检 · 冷峻 · 暖补 6500K 120% · 白平衡 4500K · 聚光 150%，211,304 B，32.33，0.639）、`05-photo-noir-accent150.jpg`（拍照 2.35:1 · 水印带 `… WB 4500K · ACCENT 150%`，132,761 B，25.70，0.697）、`export-he3-cryo-tank-noir-azp30.png`（1600×681 导出成片，753,028 B，32.74，0.677）。
- **回归 / 门禁**：`npm run build` 0 错（`tsc -b && vite build`）；`npm run lint` 0 error（80 warning 既有）；`npm run test` **27 文件 353 通过**；`npm run check:gallery-player` **12/12 PASS**；`check-luna-exhibits.mjs` **5/5 PASS**；`capture.mjs gallery` ok / errors=0 / warnings=0 → `visual:baseline` 重写 16 张（gallery 基线随面板新增展品聚光行刷新：dHash `1393534bd4307030` → `1393134bd4307030`、luma 24.93 → 25.03、contrast 29.8 → 29.78、saturation 39.11 → 39.3）→ `visual:diff` **16/16 通过**；阶段 AH 16/16、AI 13/13、AJ 11/11、AK 11/11、AL 10/10、AM 11/11、AN 10/10、AO 11/11、AP 14/14、AQ 15/15、AR 15/15、AS 15/15、AT 14/14、AU 14/14 全部 PASS（AP 脚本的面板高断言已同步为 384、AQ 放宽到 404、AR 384、AS 394、AT 398；AU 无头首跑 13/14、次跑 12/14 的两处 FAIL 经核对均为脚本等待 / 容差问题、非功能缺陷：无头 SwiftShader 帧率低导致环形组阻尼收敛慢，已改 `waitAccentPos` 轮询 + 容差 0.12；切走 NASA 视图后旧展示馆子树约 2 s 才从场景移除，已改轮询等待 `gal-accent` 清零；修正后第 3 轮与门禁链内一次均 **14/14 PASS**）。22 步门禁链（`.tmp/run-au-gates.ps1`，03:03:45 → 03:46:25 约 43 分钟）全部 exit=0。
- **范围**：改动 `src/three/gallery-lights.ts`、`src/three/ModelGallery.tsx`、`src/App.tsx`、`src/ui/GalleryUI.tsx`、`src/ui/__tests__/galleryLights.test.ts`、`scripts/visual/baseline-hashes.json`、`docs/showcase/README.md`、`docs/REFACTOR-STATUS.md`；未改 GLB / 贴图 / 月面实景 / 游戏逻辑 / 依赖。
- **复现命令**：

```powershell
node .tmp/gallery-accent-au.mjs                               # 14 项无头验收 + 6 张截图 + 导出 PNG（约 4 分钟：SwiftShader 慢帧）
node .tmp/gallery-wb-at.mjs                                   # 阶段 AT 回归（14 项；面板高断言已同步为 <= 398）
node .tmp/gallery-shaper-dist-as.mjs                          # 阶段 AS 回归（15 项；面板高断言已同步为 <= 394）
node .tmp/gallery-shaper-elev-ar.mjs                          # 阶段 AR 回归（15 项；面板高断言已同步为 <= 384）
node .tmp/gallery-shaper-aq.mjs                               # 阶段 AQ 回归（15 项；面板高断言已同步为 <= 404）
node .tmp/gallery-dof-ap.mjs                                  # 阶段 AP 回归（14 项；面板高断言已同步为 === 384）
node .tmp/gallery-fov-ao.mjs; node .tmp/gallery-key-az-an.mjs # 阶段 AO / AN 回归（11 / 10 项）
node .tmp/gallery-exposure-am.mjs; node .tmp/gallery-key-elev-al.mjs  # 阶段 AM / AL 回归（11 / 10 项）
node .tmp/gallery-light-ah.mjs; node .tmp/gallery-light-ai.mjs       # 阶段 AH / AI 回归（16 / 13 项）
node .tmp/gallery-photo-aj.mjs; node .tmp/gallery-photo-ak.mjs       # 阶段 AJ / AK 回归（各 11 项）
node scripts/visual/capture.mjs gallery; npm run visual:baseline; npm run visual:diff
npm run check:gallery-player; node scripts/visual/check-luna-exhibits.mjs
```

## 建模展示馆 · 阶段 AV：展品聚光 · 独立色温（0=预设 或 2500–10000K 步长 500K）+ 独立方位（±180° 步长 15°）（2026-12-20）

> 触发：阶段 AU 交付后用户「继续」。补齐阶段 AU「剩余差距」里的「无展品级独立色温 / 独立方位」：在阶段 AU 的**聚光强度倍率**（0%–200% 步长 10%）之上，给选中展品的近距聚光点光 `gal-accent` 再加两项**独立、无阻尼、即时生效**的控制——**聚光色温**（`0` = 预设暖白 `#fff3da`，与阶段 AU 逐位一致；`> 0` 取 2500–10000K 步长 500K，从预设首跳更冷 6500K / 更暖 3000K）与**聚光方位**（点光绕展品本地 Y 轴旋转，`0°` = 阶段 AU 灯位 `[0, 6.4, 0.8]`，±180° 步长 15° 回绕，轨道半径恒 0.8 m、高度恒 6.4 m）。点光最终色 = `applyWhiteBalance(temp > 0 ? kelvinToHex(temp) : '#fff3da', wb)`（先色温再全局白平衡；仍是白平衡作用下的第 7 盏灯）；**顶光光锥 `LightCone` 仍取展品主题色 `asset.color`、仍在轴心竖直向下**，不随色温 / 方位变化。面板在「✦ 展品聚光」行之后新增「✦ 聚光色温」「✦ 聚光方位」两行，键盘新增 Shift 组合 `⇧R` / `⇧B`（色温）与 `⇧H` / `⇧J`（方位），深链 `?accentTemp=` `?accentAz=`；拍照水印由单项 ` · ACCENT 150%` 升级为 `formatAccentSummary(pct, az, temp)`（三项全默认仍为空串，单开强度时与阶段 AU 逐字一致）。不改 GLB / 贴图 / 月面实景 / 游戏逻辑 / 依赖。

| 聚光色温 | `kelvinToHex` 原色 | 再叠 4500K 白平衡（示例） | 显示 |
| --- | --- | --- | --- |
| **0（默认）** | **`#fff3da`**（预设暖白，不换算色温） | `#ffedba`（= 阶段 AU，逐位一致） | `预设` |
| 2500K（下限） | `#ff9f46` | `#ff9b3c` | `2500K` |
| 3000K（预设 → 更暖首跳） | `#ffb16e` | `#ffac5e` | `3000K` |
| 3500K | `#ffc18d` | `#ffbc78` | `3500K` |
| 4000K | `#ffcea6` | `#ffc98e` | `4000K` |
| 4500K | `#ffdabb` | `#ffd49f` | `4500K` |
| 5000K | `#ffe4ce` | `#ffdeb0` | `5000K` |
| 5500K | `#ffedde` | `#ffe7bd` | `5500K` |
| 6000K | `#fff6ed` | `#fff0ca` | `6000K` |
| 6500K（预设 → 更冷首跳） | `#fffefa` | `#fff7d5` | `6500K` |
| 7000K | `#f3f2ff` | `#ffecd9` | `7000K` |
| 7500K | `#e6ebff` | `#ffe5d9` | `7500K` |
| 8000K | `#dde6ff` | `#fbe0d9` | `8000K` |
| 8500K | `#d7e2ff` | `#f5dcd9` | `8500K` |
| 9000K | `#d2dfff` | `#efd9d9` | `9000K` |
| 9500K | `#cddcff` | `#e9d6d9` | `9500K` |
| 10000K（上限） | `#cadaff` | `#e6d4d9` | `10000K` |

| 聚光方位（步长 15°，±180° 回绕） | 点光本地坐标 `[x, 6.4, z]`（= `[0.8·sin az, 6.4, 0.8·cos az]`） | 世界坐标（选中 `docking-collar` 时 = 本地 + `[0, 0, 5.5]`） |
| --- | --- | --- |
| **0°（默认 = 阶段 AU 灯位）** | **`[0, 6.4, 0.8]`** | **`[0, 6.4, 6.3]`** |
| ±15° | `[±0.2071, 6.4, 0.7727]` | `[±0.2071, 6.4, 6.2727]` |
| ±30° | `[±0.4, 6.4, 0.6928]` | `[±0.4, 6.4, 6.1928]` |
| ±45° | `[±0.5657, 6.4, 0.5657]` | `[±0.5657, 6.4, 6.0657]` |
| ±60° | `[±0.6928, 6.4, 0.4]` | `[±0.6928, 6.4, 5.9]` |
| ±75° | `[±0.7727, 6.4, 0.2071]` | `[±0.7727, 6.4, 5.7071]` |
| ±90° | `[±0.8, 6.4, 0]` | `[±0.8, 6.4, 5.5]` |
| ±105° | `[±0.7727, 6.4, -0.2071]` | `[±0.7727, 6.4, 5.2929]` |
| ±120° | `[±0.6928, 6.4, -0.4]` | `[±0.6928, 6.4, 5.1]` |
| ±135° | `[±0.5657, 6.4, -0.5657]` | `[±0.5657, 6.4, 4.9343]` |
| ±150° | `[±0.4, 6.4, -0.6928]` | `[±0.4, 6.4, 4.8072]` |
| ±165° | `[±0.2071, 6.4, -0.7727]` | `[±0.2071, 6.4, 4.7273]` |
| 180°（±180 同一位置；−180 归一为 +180） | `[0, 6.4, -0.8]` | `[0, 6.4, 4.7]` |

> `+15°` 为顺时针（与方位环 / 造型方位同向）：`x = 0.8·sin(az)` 在 `+az` 时为正；位置保留 4 位小数、`-0` 归一为 `+0`。`az = 0°` 与阶段 AU 灯位 `[0, 6.4, 0.8]` 逐位一致。选中第 `idx` 件展品时，展示环把展品本地系绕 Y 旋转 `θ = −idx·72°`，故世界方位角 = `az − idx·72°`（例：`he3-cryo-tank` idx 2、`accentAz = 45°` → 世界角 `−99°` → `[-0.790, 6.4, 5.375]`）。

| 键位 / 入口 | 语义 | 说明 |
| --- | --- | --- |
| 面板「✦ 聚光色温」 | `gallery-accent-temp-dec`（−500K 更暖）/ `gallery-accent-temp-value`（显示 `预设` / `6500K`，点数值复位 0）/ `gallery-accent-temp-inc`（+500K 更冷）+ 右侧 `2500–10000K` | 位于「✦ 展品聚光」之后、「✦ 聚光方位」之前；值按钮 `w-[64px]`；从预设首次 − 跳 3000K、首次 ＋ 跳 6500K（与造型灯色温同口径） |
| 面板「✦ 聚光方位」 | `gallery-accent-az-dec`（−15° 逆时针）/ `gallery-accent-az-value`（显示 `0°` / `+30°` / `-45°`，点数值复位 0）/ `gallery-accent-az-inc`（+15° 顺时针）+ 右侧 `±180°` | 值按钮 `w-[58px]`；面板 1600×900 `{top 104, h 432, w 329}`（阶段 AU 384 → AV 432，+2 行 × 24；宽 329 不变） |
| 键盘 `⇧R` / `⇧B`（大写字母） | 聚光色温 −500K 更暖 / +500K 更冷（钳 [2500, 10000]） | `handleAccentKey` 的大写分支；宽景 / 特写 / 拍照态均生效；**必须排在 `handleShaperKey` / `handleWbKey` 之前**（后两者 `toLowerCase()` 会把 `⇧R` / `⇧B` 截走当全局白平衡） |
| 键盘 `⇧H` / `⇧J`（大写字母） | 聚光方位 −15° 逆时针 / +15° 顺时针（±180° 回绕：180 +15 → −165） | 同上；不影响强度与白平衡 |
| 键盘 `h` / `j`（小写，不变） | 聚光强度 −10% / +10%（0–200%） | 阶段 AU 语义原样保留 |
| 深链 `?accentTemp=` | 有限数 → `normalizeAccentTemp`（≤ 0 / 非有限 → 0；否则钳 [2500, 10000] 按 500 取整）；`99999` → 10000K、`-5` → 预设、`abc` 忽略 | 紧接 `?accent=` 解析之后 |
| 深链 `?accentAz=` | 有限数 → `normalizeAccentAz`（= `normalizeLightAz`，归一到 (−180, 180]）；`195` → −165°、`-180` → +180、`abc` 忽略 | 同上 |
| 水印 | `formatAccentSummary(pct, az, temp)`：三项全默认（100% / 0° / 预设）→ `''`；否则 ` · ACCENT ${p}%`，色温非预设再追加 ` ${k}K`，方位非 0° 再追加 ` AZ${formatLightAz(a)}` | 顺序 强度 → 色温 → 方位；单开强度 ` · ACCENT 150%` 与阶段 AU `formatAccentTag` 逐字一致；例 ` · ACCENT 150% 5000K AZ+45°`、` · ACCENT 100% 4500K`、` · ACCENT 100% AZ+30°` |
| 探针 | `__galleryAccent`（number，原）、`__galleryAccentTemp`（number）、`__galleryAccentAz`（number） | 离馆 cleanup 一并 `delete` |
| 提示语 4 处 | 拍照控制条 `… C V 景深 · H J 聚光 · ⇧H ⇧J 方位 · ⇧R ⇧B 色温 · K 造型 · N M / Q E / S D / U I / T Y`；特写顶栏 `… C V DOF · H J ACCENT · ⇧H ⇧J AZ · ⇧R ⇧B TEMP · K SHAPE N M / Q E / S D / U I / T Y · L LIGHT · P PHOTO · F / ESC EXIT`；宽景顶栏 `… R B WB · H J ACCENT · ⇧H ⇧J AZ · ⇧R ⇧B TEMP · P PHOTO`；窄铭牌 `… C V 景深 · H J 聚光 · ⇧H ⇧J 方位 · ⇧R ⇧B 色温 · K 造型 · N M 造型方位 · …` | 旧子串 `/H J ACCENT/`、`/H J 聚光/`、`/N M \/ Q E \/ S D \/ U I \/ T Y/` 全部保留 |

- **`src/three/gallery-lights.ts`**：末尾追加「阶段 AV」段——常量 `GALLERY_ACCENT_TEMP_DEFAULT = 0`、`_MIN = 2500`、`_MAX = 10000`、`_STEP = 500`、`_FIRST_UP = 6500`、`_FIRST_DOWN = 3000`、`GALLERY_ACCENT_AZ_DEFAULT = 0`、`_AZ_STEP = 15`、`GALLERY_ACCENT_BASE_COLOR = '#fff3da'`、`GALLERY_ACCENT_ORBIT_RADIUS = 0.8`、`GALLERY_ACCENT_HEIGHT = 6.4`。函数：`normalizeAccentTemp(k)`（非有限或 ≤ 0 → 0；否则钳 [2500, 10000] 按 500 取整）、`stepAccentTemp(cur, dir)`（±500K；预设下 dir > 0 → 6500 / dir < 0 → 3000）、`formatAccentTemp(k)`（0 → `预设`，否则 `6500K`）、`normalizeAccentAz(deg)`（= `normalizeLightAz`）、`stepAccentAz(cur, dir)`（±15° 回绕）、`formatAccentAz(deg)`（= `formatLightAz`）、`accentAzimuthPosition(az)`（`R_y(az)·[0, 0, 0.8]` → `[0.8·sin, 6.4, 0.8·cos]`，4 位小数、`-0` → `0`）、`accentEffectiveColor(temp, wb)`（`applyWhiteBalance(temp > 0 ? kelvinToHex(temp) : '#fff3da', wb)`）、`formatAccentSummary(pct, az, temp)`（三项全默认空串；强度 → 色温 → 方位）。`formatAccentTag(pct)` 保留不动（阶段 AU 单测继续覆盖）。
- **`src/three/ModelGallery.tsx`**：`ExhibitAccent({ power, wb, color, temp, az })` → 点光 `position={accentAzimuthPosition(az)}`、`color={accentEffectiveColor(temp, wb)}`（强度仍 `accentPointIntensity(power)`、`distance 9.5`、`decay 2`）；`LightCone` 行不变（轴心 `[0, 8.6, 0]`、高 8.0、底半径 2.05、色 = `asset.color`、强度 `accentConeIntensity(power)`）。`Exhibit` 新增 `accentTemp = GALLERY_ACCENT_TEMP_DEFAULT` / `accentAz = GALLERY_ACCENT_AZ_DEFAULT` props → `<ExhibitAccent power={accentPower} wb={accentWb} temp={accentTemp} az={accentAz} color={asset.color} />`；`ModelGallery` 新增 `accentTemp` / `accentAz` props 并透传。
- **`src/App.tsx`**：import `GALLERY_ACCENT_AZ_DEFAULT`、`GALLERY_ACCENT_TEMP_DEFAULT`、`normalizeAccentAz`、`normalizeAccentTemp`；state `galleryAccentTemp`（默认 `GALLERY_ACCENT_TEMP_DEFAULT`）、`galleryAccentAz`（默认 `GALLERY_ACCENT_AZ_DEFAULT`）；深链 `?accentTemp=` / `?accentAz=` 解析（`trim() !== '' && Number.isFinite` → 归一，放在 `?accent=` 之后）；`<ModelGallery … accentTemp={galleryAccentTemp} accentAz={galleryAccentAz} />`、`<GalleryUI … accentTemp={galleryAccentTemp} onAccentTemp={setGalleryAccentTemp} accentAz={galleryAccentAz} onAccentAz={setGalleryAccentAz} />`。
- **`src/ui/GalleryUI.tsx`**：imports 增加 `GALLERY_ACCENT_AZ_DEFAULT`、`GALLERY_ACCENT_TEMP_DEFAULT / _MAX / _MIN`、`formatAccentAz`、`formatAccentSummary`、`formatAccentTemp`、`stepAccentAz`、`stepAccentTemp`（移除不再使用的 `formatAccentTag`）；props 增加 `accentTemp / onAccentTemp / accentAz / onAccentAz`；`watermarkLine2` 末尾 `${formatWbTag(wb)}${formatAccentTag(accent)}` → `${formatWbTag(wb)}${formatAccentSummary(accent, accentAz, accentTemp)}`；探针新增 `__galleryAccentTemp` / `__galleryAccentAz`（写入 + cleanup + 依赖数组）；`handleAccentKey(key)` 改为大写分支 `'H'/'J'` → `onAccentAz(stepAccentAz(accentAz, ±1))`、`'R'/'B'` → `onAccentTemp(stepAccentTemp(accentTemp, B ? +1 : −1))`、小写 `'h'/'j'` → 原强度；拍照态与常规态两处键盘处理均把 `handleAccentKey` 提到 `handleShaperKey` / `handleWbKey` 之前；灯光面板在「✦ 展品聚光」行后插入「✦ 聚光色温」「✦ 聚光方位」两行（共 6 个新 testid）；提示语 4 处追加 `⇧H ⇧J 方位/⇧H ⇧J AZ` 与 `⇧R ⇧B 色温/⇧R ⇧B TEMP`。
- **单测**：`src/ui/__tests__/galleryLights.test.ts` 追加 `describe('galleryLights 展品聚光 · 独立色温 + 独立方位（阶段 AV）')` 8 条（83 → **91 通过**）——常量口径；`normalizeAccentTemp`（≤ 0 / 非有限 / 越界 / 取整）；`stepAccentTemp`（首跳、步进、两端钳制、NaN、步数守恒）；`formatAccentTemp`；`normalizeAccentAz` + `stepAccentAz` + `formatAccentAz`（回绕、24 步归零、带符号显示）；`accentAzimuthPosition`（0° / ±15° / ±30° / 45° / 90° / 180° / ±90° / 360° / 195°；`-0` 归一 `+0`；全周 24 档水平半径恒 0.8、高恒 6.4）；`accentEffectiveColor`（temp 0 与阶段 AU 逐位一致；2500–10000K 全 16 档与 `kelvinToHex` 对拍；色温 × 白平衡叠加：6500×4500 `#fff7d5`、5000×4500 `#ffdeb0`、4000×4500 `#ffc98e`）；`formatAccentSummary`（默认空串、单项、组合顺序、单开强度与 `formatAccentTag` 逐字一致）。全套 `npm run test` 27 文件 **361 通过**。
- **无头验收（`.tmp/gallery-accent-av.mjs`，13/13 PASS，0 error；`screenshots/av-accent/report.json`）**：全景默认（面板 `{top 104, h 432, w 329}`，两行新控件 6 个 testid 齐全，显示 `预设` / `0°`，探针 `__galleryAccent = 100` / `__galleryAccentTemp = 0` / `__galleryAccentAz = 0`；`gal-accent` 唯一 PointLight @ `[0, 6.4, 6.3]`、i=18、`#fff3da`、distance 9.5 / decay 2；docking-collar 顶光光锥 ∈ [0.76, 1.0]×0.15、色 `#7fe9ff`、轴心 `[0, 4.6, 5.5]`（LightCone mesh 位于 `8.6 − 8/2`）；6 盏全局灯 = studio 原色且强度 / 灯位与阶段 AT 回归一致）→ **色温按钮与钳制**：`＋` → 6500K / `#fffefa`，值复位 → 预设 `#fff3da`，`−` → 3000K / `#ffb16e`，`−`×6 → 2500K / `#ff9f46`（再 −×2 仍 2500K），值复位 → 预设，`＋`×8 → 10000K / `#cadaff`（再 ＋×2 仍 10000K），值复位 → 预设；全程强度 18、灯位 `[0, 6.4, 6.3]`、光锥 `#7fe9ff` ∈ [0.76, 1.0]×0.15 且轴心不变 → **色温键盘 `⇧B` / `⇧R`**：预设 `⇧B` → 6500K，`⇧B` → 7000K / `#f3f2ff`，`⇧R` → 6500K，`⇧R` → 6000K / `#fff6ed`，预设下 `⇧R` → 3000K / `#ffb16e`；全程 `__galleryWb = 6500`、6 盏灯仍 studio 原色（`⇧B` 未被全局白平衡截走）、强度 100% / 方位 0° 不变 → **方位按钮与回绕**：`＋` → +15°（`[0.207, 6.4, 6.273]`），`＋`×5 → +90°（`[0.8, 6.4, 5.5]`），`＋`×6 → +180°（`[0, 6.4, 4.7]`），再 `＋` → −165° 回绕（`[-0.207, 6.4, 4.727]`），值复位 → 0°（`[0, 6.4, 6.3]`）；光锥色 / 不透明度 / 轴心不变 → **方位键盘 `⇧J` / `⇧H`**：0 → +15° → +30°（`[0.4, 6.4, 6.193]`）→ +15° → 0° → −15°（`[-0.207, 6.4, 6.273]`），强度仍 100% / i=18、色温预设、白平衡 6500K，值复位 → 0° → **组合**（150% + 4500K + +30°）：显示 `150%` / `4500K` / `+30°`，`gal-accent` i=27、`#ffdabb`、`[0.4, 6.4, 6.193]`；光锥 ∈ [0.76, 1.0]×0.225、`#7fe9ff`、轴心不变 → **深链特写** `?view=gallery&asset=he3-cryo-tank&closeup=1&light=noir&lightAz=30&wb=4500&shaper=warm&shaperTemp=6500&shaperPower=120&accent=150&accentTemp=5000&accentAz=45&capture=1&nolock=1`：`150%` / `5000K` / `+45°`（探针 150 / 5000 / 45），`gal-accent` i=27、色 = 5000K 色温 `#ffe4ce` 再叠 4500K 白平衡 → `#ffdeb0`、世界 ≈ `[-0.790, 6.4, 5.375]`；光锥 `#8fe3ff` ∈ [0.76, 1.0]×0.225 在轴心；`gal-warm` 仍 `#fff7d5`（AT 回归）；特写居中，顶栏含 `⇧H ⇧J AZ` / `⇧R ⇧B TEMP`、铭牌含 `⇧H ⇧J 方位` / `⇧R ⇧B 色温` / `N M 造型方位` / `S D 造型距离` → **拍照模式**：水印含 `· WARM 0° 120% 6500K · WB 4500K · ACCENT 150% 5000K AZ+45°`，控制条提示含 `H J 聚光 · ⇧H ⇧J 方位 · ⇧R ⇧B 色温` 与 `N M / Q E / S D / U I / T Y`；拍照态 `⇧B` → 5500K（`#ffe7bd`、水印 `ACCENT 150% 5500K AZ+45°`），`⇧J` → +60°（水印 `ACCENT 150% 5500K AZ+60°`、世界 `[-0.796, 6.4, 5.584]`），`⇧R` → 5000K，`⇧H` → +45°（#ffdeb0、水印 `ACCENT 150% 5000K AZ+45°`），`j` → 160%（i=28.8、水印 `ACCENT 160% 5000K AZ+45°`），`h` → 150%（i=27）；拍照态面板不渲染（`accentText` / `tempText` / `azText` = null）→ **拍照导出** `earthgame-gallery-he3-cryo-tank-noir-azp30.png` 1600×681、**748,760 B**（> 100 KB）= `__galleryPhotoLast` → `ESC` 只退拍照（closeup=true / photo=false / 150% / 5000K / +45°，`gal-accent` i=27 仍 `#ffdeb0`、光锥 ∈ [0.76, 1.0]×0.225）→ **深链归一与容错**：`?accentTemp=99999&accentAz=195` → 10000K / `#cadaff` / −165°（`[-0.207, 6.4, 4.727]`，显示 `10000K` / `-165°`）；`?accentTemp=-5&accentAz=abc` → 预设 `#fff3da` / 0°；`?accentTemp=abc&accentAz=abc` → 预设 / 0° → **离馆清理**：gallery（`accentTemp=4500&accentAz=30`：4500K / `#ffdabb` / `[0.4, 6.4, 6.193]`）点「✦ NASA 资产」切走后 `__galleryAccentTemp` / `__galleryAccentAz` 探针为 `undefined`、相机 FOV 保持 50°（±0.2）、场景无 `gal-accent` 残留 → 控制台 0 error。
- **截图（`screenshots/av-accent/`，1600×900 JPEG q86；导出 PNG 同目录；平均亮度 / R/B 通道比 Pillow）**：`00-wide-default.jpg`（全景默认 · 100% / 预设 / 0° · 对接环组件，228,600 B，luma 25.68，R/B 0.680）、`01-wide-temp6500.jpg`（聚光色温 6500K · 中性白 `#fffefa`，228,870 B，26.00，0.671）、`02-wide-accent150-temp4500-az30.jpg`（组合 150% + 4500K + 方位 +30°，231,324 B，27.51，0.638）、`03-closeup-noir-wb4500-accent150-temp5000-az45.jpg`（特写巡检 · 冷峻 · 暖补 6500K 120% · 白平衡 4500K · 聚光 150% 5000K AZ+45°，217,836 B，32.36，0.639）、`04-photo-noir-accent150-temp5500-az60.jpg`（拍照 2.35:1 · 水印带 `… WB 4500K · ACCENT 150% 5500K AZ+60°`，134,677 B，26.62，0.678）、`export-he3-cryo-tank-noir-t5000-azp45.png`（1600×681 导出成片，748,760 B，31.94，0.687）。
- **回归 / 门禁**：`npm run build` 0 错（`tsc -b && vite build`）；`npm run lint` 0 error（80 warning 既有）；`npm run test` **27 文件 361 通过**；`npm run check:gallery-player` **12/12 PASS**；`check-luna-exhibits.mjs` **5/5 PASS**；`capture.mjs gallery` ok / errors=0 / warnings=0 → `visual:baseline` 重写 16 张（gallery 基线随面板新增聚光色温 / 聚光方位两行刷新：dHash `1393134bd4307030` → `1693134bd4307030`、luma 25.03 → 25.08、contrast 29.78 → 29.74、saturation 39.3 → 39.33）→ `visual:diff` **16/16 通过**；阶段 AH 16/16、AI 13/13、AJ 11/11、AK 11/11、AL 10/10、AM 11/11、AN 10/10、AO 11/11、AP 14/14、AQ 15/15、AR 15/15、AS 15/15、AT 14/14、AU 14/14、AV 13/13 全部 PASS（AP 脚本的面板高断言已同步为 432、AQ 放宽到 452、AR 432、AS 442、AT 446；AU 脚本同步为 432；AV 自测 13/13 一次通过，仅首跑时发现无头脚本把顶光光锥 mesh 世界高度误写为 8.6（实为 `8.6 − 8/2 = 4.6`）导致 3 项轴心断言 FAIL，修正锚点后重跑 13/13 + 门禁链内一次 13/13 PASS）。23 步门禁链（`.tmp/run-av-gates.ps1`，04:00:41 → 04:45:18 约 45 分钟）全部 exit=0。
- **范围**：改动 `src/three/gallery-lights.ts`、`src/three/ModelGallery.tsx`、`src/App.tsx`、`src/ui/GalleryUI.tsx`、`src/ui/__tests__/galleryLights.test.ts`、`scripts/visual/baseline-hashes.json`、`docs/showcase/README.md`、`docs/REFACTOR-STATUS.md`（另同步 `.tmp/` 历史无头脚本的面板高断言：AP `=== 432`、AQ `<= 452`、AR `<= 432`、AS `<= 442`、AT `<= 446`、AU `=== 432`）；未改 GLB / 贴图 / 月面实景 / 游戏逻辑 / 依赖。
- **复现命令**：

```powershell
node .tmp/gallery-accent-av.mjs                               # 13 项无头验收 + 5 张截图 + 导出 PNG（约 6 分钟：SwiftShader 慢帧）
node .tmp/gallery-accent-au.mjs                               # 阶段 AU 回归（14 项；面板高断言已同步为 === 432）
node .tmp/gallery-wb-at.mjs                                   # 阶段 AT 回归（14 项；面板高断言已同步为 <= 446）
node .tmp/gallery-shaper-dist-as.mjs                          # 阶段 AS 回归（15 项；面板高断言已同步为 <= 442）
node .tmp/gallery-shaper-elev-ar.mjs                          # 阶段 AR 回归（15 项；面板高断言已同步为 <= 432）
node .tmp/gallery-shaper-aq.mjs                               # 阶段 AQ 回归（15 项；面板高断言已同步为 <= 452）
node .tmp/gallery-dof-ap.mjs                                  # 阶段 AP 回归（14 项；面板高断言已同步为 === 432）
node .tmp/gallery-fov-ao.mjs; node .tmp/gallery-key-az-an.mjs # 阶段 AO / AN 回归（11 / 10 项）
node .tmp/gallery-exposure-am.mjs; node .tmp/gallery-key-elev-al.mjs  # 阶段 AM / AL 回归（11 / 10 项）
node .tmp/gallery-light-ah.mjs; node .tmp/gallery-light-ai.mjs       # 阶段 AH / AI 回归（16 / 13 项）
node .tmp/gallery-photo-aj.mjs; node .tmp/gallery-photo-ak.mjs       # 阶段 AJ / AK 回归（各 11 项）
node scripts/visual/capture.mjs gallery; npm run visual:baseline; npm run visual:diff
npm run check:gallery-player; node scripts/visual/check-luna-exhibits.mjs
```

## 建模展示馆 · 阶段 AW：主光阴影柔化（0–800% → PCF radius 0–8）+ 接触硬化（gal-top Cube 接触阴影 0–100%）（2026-12-20）

> 触发：阶段 AV 交付后用户「继续」。补齐阶段 AV「剩余差距」里的「无阴影软硬度控制（软阴影 / 接触硬化）」：在阶段 AV 的 6 盏全局灯 + 展品聚光之上，给展示馆主光 `gal-key` 的 PCF 阴影加**柔化倍率**，并把 6 盏全局灯里的顶部点光 `gal-top`（`[0, 8.5, 0]`）当作**第二投影源**做「接触硬化」近似（软阴影 + 贴地硬接触暗部）。两项都是**独立、无阻尼、即时生效**的控制，默认值 = 阶段 AV 阴影状态（逐位一致，不重编译材质 / 不重建 shadow map）：
>
> - **阴影柔化 `soft`（%，0–800 步长 25，默认 100）**：主光 `gal-key.shadow.radius = 1.00 × soft / 100`（0 → 0.00 硬边；100 → 1.00 = three 默认；400 → 4.00；800 → 8.00）。`Canvas shadows="percentage"` → `THREE.PCFShadowMap`，r186 的 PCF 用 5-tap Vogel 盘、半径 = `shadowRadius × texelSize.x`（2048² 覆盖 ±9 m → 1 texel ≈ 8.8 mm，800% ≈ ±7 cm 半影）；`WebGLLights` 每帧读 `shadow.radius` → uniform，只写属性即生效。
> - **接触硬化 `contact`（%，0–100 步长 10，默认 0 = 关）**：`contact > 0` 时 `gal-top.castShadow = true`（Cube 阴影 **1024²**、PCF `radius 2`、`near 0.5 / far 22 / bias −0.002 / normalBias 0.03`），阴影浓度 `gal-top.shadow.intensity = contact / 100`（three `getPointShadow` 末尾 `mix(1.0, shadow, shadowIntensity)`）。顶光自上方投影 → 展品把手 / 支腿 / 底座贴地处出现清晰的接触暗部（近接触处硬），与主光柔化后的软阴影叠加即「软阴影 + 接触硬化」。`contact = 0` 时 `castShadow = false` → 不分配 Cube 阴影、材质不编译点光阴影分支（阶段 AV 默认像素结果逐位一致）。
>
> 不新增第 8 盏灯、不改 `shadowMap.type`、不加全局着色器补丁（拒绝 drei `SoftShadows` / PCSS：编译期常量 + 全场景重编译，SwiftShader 下过慢且会破坏 6 灯回归）；不改任何灯的颜色 / 强度 / 灯位，不改 GLB / 贴图 / 月面实景 / 游戏逻辑 / 依赖。

| 阴影柔化（步长 25%） | `gal-key.shadow.radius` | 面板 label | 观感 |
| --- | --- | --- | --- |
| **0%（下限）** | **0.00** | `硬边` | 单 texel 硬切阴影（无半影） |
| 25% | 0.25 | `偏硬` | 轻微半影 |
| 50% | 0.50 | `偏硬` | 半影 ≈ ±4 mm |
| 75% | 0.75 | `偏硬` | 半影 ≈ ±7 mm |
| **100%（默认 = 阶段 AV）** | **1.00**（= three 默认） | `默认` | 半影 ≈ ±9 mm（1 texel） |
| 125% | 1.25 | `柔和` | 半影 ≈ ±11 mm |
| 200% | 2.00 | `柔和` | 半影 ≈ ±18 mm |
| 400% | 4.00 | `柔和` | 半影 ≈ ±35 mm |
| 800%（上限） | 8.00 | `柔和` | 半影 ≈ ±70 mm（展品自阴影明显发虚） |

| 接触硬化（步长 10%） | `gal-top.castShadow` | `gal-top.shadow.intensity` | 面板 label |
| --- | --- | --- | --- |
| **0%（默认 = 阶段 AV）** | **`false`**（不分配 Cube 阴影） | **0.00** | `关` |
| 10% | `true`（Cube 1024² · radius 2 · near 0.5 / far 22 / bias −0.002 / normalBias 0.03） | 0.10 | `轻` |
| 20% / 30% / 40% | `true` | 0.20 / 0.30 / 0.40 | `轻` |
| 50% / 60% / 70% / 80% | `true` | 0.50 / 0.60 / 0.70 / 0.80 | `中` |
| 90% / 100%（上限） | `true` | 0.90 / 1.00 | `强` |

| 键位 / 入口 | 语义 | 说明 |
| --- | --- | --- |
| 面板「✦ 阴影柔化」 | `gallery-shadow-soft-dec`（−25% 更硬）/ `gallery-shadow-soft-value`（显示 `100%`，点数值复位 100）/ `gallery-shadow-soft-inc`（+25% 更柔）+ 右侧 `gallery-shadow-soft-label`（`硬边` / `偏硬` / `默认` / `柔和`）与范围 `0–800%` | 位于「✦ 聚光方位」之后、「✦ 接触硬化」之前；值按钮 `w-[58px]`；面板 1600×900 `{top 104, h 480, w 329}`（阶段 AV 432 → AW 480，+2 行 × 24；宽 329 不变） |
| 面板「✦ 接触硬化」 | `gallery-shadow-contact-dec`（−10% 更淡）/ `gallery-shadow-contact-value`（显示 `0%`，点数值复位 0）/ `gallery-shadow-contact-inc`（+10% 更浓）+ 右侧 `gallery-shadow-contact-label`（`关` / `轻` / `中` / `强`）与范围 `0–100%` | 值按钮 `w-[58px]` |
| 键盘 `a` / `o`（小写字母） | 阴影柔化 −25% 更硬 / +25% 更柔（0–800 钳制） | `handleShadowKey` 的小写分支；宽景 / 特写 / 拍照态均生效 |
| 键盘 `⇧A` / `⇧O`（大写字母） | 接触硬化 −10% 更淡 / +10% 更浓（0–100 钳制，0 → `castShadow = false`） | `handleShadowKey` 的大写分支；排在 `handleAccentKey` 之后、`handleShaperKey` 之前（大写 `A` / `O` 不与 ⇧R⇧B / ⇧H⇧J / ⇧Q⇧E 冲突） |
| 深链 `?shadowSoft=` | 有限数 → `normalizeShadowSoft`（钳 [0, 800] 按 25 取整）；`99999` → 800、`-50` → 0、`113` → 125、`abc` 忽略 → 默认 100 | 紧接 `?accentAz=` 解析之后 |
| 深链 `?shadowContact=` | 有限数 → `normalizeShadowContact`（钳 [0, 100] 按 10 取整）；`999` → 100、`-5` → 0、`45` → 50、`abc` 忽略 → 默认 0 | 同上 |
| 水印 | `formatShadowSummary(soft, contact)`：两项全默认（100% / 0%）→ `''`；否则柔化非 100% 追加 ` · SHADOW <pct>%`，接触非 0% 追加 ` · CONTACT <pct>%` | 顺序 柔化 → 接触；接在阶段 AV `formatAccentSummary` 之后，例 ` · SHADOW 400%`、` · CONTACT 60%`、` · SHADOW 750% · CONTACT 90%`；全默认时与阶段 AV 水印逐字一致 |
| 探针 | `__galleryShadowSoft`（number）、`__galleryShadowContact`（number） | 离馆 cleanup 一并 `delete` |
| 提示语 4 处 | 拍照控制条 `… ⇧R ⇧B 色温 · A O 柔化 · ⇧A ⇧O 接触 · K 造型 · N M / Q E / S D / U I / T Y`；特写顶栏 `… ⇧R ⇧B TEMP · A O SHADOW · ⇧A ⇧O CONTACT · K SHAPE N M / Q E / S D / U I / T Y · L LIGHT · P PHOTO · F / ESC EXIT`；宽景顶栏 `… ⇧R ⇧B TEMP · A O SHADOW · ⇧A ⇧O CONTACT · P PHOTO`；窄铭牌 `… ⇧R ⇧B 色温 · A O 柔化 · ⇧A ⇧O 接触 · K 造型 · N M 造型方位 · …` | 旧子串 `/H J ACCENT/`、`/⇧H ⇧J AZ/`、`/⇧R ⇧B TEMP/`、`/H J 聚光/`、`/⇧H ⇧J 方位/`、`/⇧R ⇧B 色温/`、`/N M \/ Q E \/ S D \/ U I \/ T Y/`、`/N M 造型方位/`、`/S D 造型距离/` 全部保留 |

- **`src/three/gallery-lights.ts`**：末尾追加「阶段 AW」段——常量 `GALLERY_SHADOW_SOFT_DEFAULT = 100`、`_MIN = 0`、`_MAX = 800`、`_STEP = 25`、`GALLERY_SHADOW_RADIUS_BASE = 1`、`GALLERY_CONTACT_DEFAULT = 0`、`_MIN = 0`、`_MAX = 100`、`_STEP = 10`、`GALLERY_CONTACT_SHADOW_RADIUS = 2`、`GALLERY_CONTACT_SHADOW_MAPSIZE = 1024`。函数：`normalizeShadowSoft(pct)`（非有限 → 100；钳 [0, 800] 按 25 取整）、`stepShadowSoft(cur, dir)`（±25，两端钳制）、`formatShadowSoft(pct)`（`100%`）、`shadowSoftLabel(pct)`（0 `硬边` / 25–75 `偏硬` / 100 `默认` / ≥125 `柔和`）、`galleryShadowRadius(pct)`（`round(1 × soft / 100, 2)` → 0 → 0.00、25 → 0.25、100 → 1.00、400 → 4.00、800 → 8.00）、`normalizeShadowContact(pct)`（非有限 → 0；钳 [0, 100] 按 10 取整）、`stepShadowContact(cur, dir)`（±10，两端钳制）、`formatShadowContact(pct)`（`0%`）、`shadowContactLabel(pct)`（0 `关` / ≤40 `轻` / ≤80 `中` / ≥90 `强`）、`shadowContactIntensity(pct)`（`round(pct / 100, 2)`）、`formatShadowSummary(soft, contact)`（两项全默认空串；柔化 → 接触）。
- **`src/three/ModelGallery.tsx`**：`GalleryLightRig` 新增 props `shadowSoft = GALLERY_SHADOW_SOFT_DEFAULT` / `shadowContact = GALLERY_CONTACT_DEFAULT`；`useFrame` 末尾（fov 块之后）追加 `key.current.shadow.radius = galleryShadowRadius(shadowSoft)` 与 `top.current.shadow.intensity = shadowContactIntensity(shadowContact)`；`gal-top` JSX 新增 `castShadow={normalizeShadowContact(shadowContact) > 0}`、`shadow-mapSize-width/height={GALLERY_CONTACT_SHADOW_MAPSIZE}`、`shadow-camera-near={0.5}`、`shadow-camera-far={22}`、`shadow-radius={GALLERY_CONTACT_SHADOW_RADIUS}`、`shadow-bias={-0.002}`、`shadow-normalBias={0.03}`；`ModelGallery` 新增 `shadowSoft` / `shadowContact` props 并透传。
- **`src/App.tsx`**：import `GALLERY_CONTACT_DEFAULT`、`GALLERY_SHADOW_SOFT_DEFAULT`、`normalizeShadowContact`、`normalizeShadowSoft`；state `galleryShadowSoft`（默认 100）、`galleryShadowContact`（默认 0）；深链 `?shadowSoft=` / `?shadowContact=` 解析（`trim() !== '' && Number.isFinite` → 归一，放在 `?accentAz=` 之后）；`<ModelGallery … shadowSoft={galleryShadowSoft} shadowContact={galleryShadowContact} />`、`<GalleryUI … shadowSoft={galleryShadowSoft} onShadowSoft={setGalleryShadowSoft} shadowContact={galleryShadowContact} onShadowContact={setGalleryShadowContact} />`。
- **`src/ui/GalleryUI.tsx`**：imports 增加 `GALLERY_CONTACT_DEFAULT / _MAX / _MIN`、`GALLERY_SHADOW_SOFT_DEFAULT / _MAX / _MIN`、`formatShadowContact`、`formatShadowSoft`、`formatShadowSummary`、`shadowContactLabel`、`shadowSoftLabel`、`stepShadowContact`、`stepShadowSoft`；props 增加 4 项；`watermarkLine2` 末尾追加 `${formatShadowSummary(shadowSoft, shadowContact)}`；探针新增 `__galleryShadowSoft` / `__galleryShadowContact`（写入 + cleanup + 依赖数组）；新增 `handleShadowKey(key)`（`'A'/'O'` 大写 → 接触 ∓10%；`'a'/'o'` 小写 → 柔化 ∓25%），拍照态与常规态两处键盘处理都在 `handleAccentKey` 之后、`handleShaperKey` 之前调用；灯光面板在「✦ 聚光方位」行后插入「✦ 阴影柔化」「✦ 接触硬化」两行（8 个新 testid）；提示语 4 处追加 `A O 柔化 · ⇧A ⇧O 接触` / `A O SHADOW · ⇧A ⇧O CONTACT`。
- **单测**：`src/ui/__tests__/galleryLights.test.ts` 追加 `describe('galleryLights 主光阴影 · 柔化（软阴影）+ 接触硬化（阶段 AW）')` 8 条（91 → **99 通过**）——常量口径；`normalizeShadowSoft`（默认 / 非有限 / 越界钳制 / 25 取整）；`stepShadowSoft`（±25、两端钳制、NaN、往返）；`formatShadowSoft` + `shadowSoftLabel`（0/25/50/75/100/125/400/800）；`galleryShadowRadius`（0 → 0、25 → 0.25、100 → 1、400 → 4、800 → 8、越界 / 非有限归一）；`normalizeShadowContact` + `stepShadowContact`；`formatShadowContact` + `shadowContactLabel` + `shadowContactIntensity`（0 → 0、10 → 0.1、45 → 0.5、100 → 1）；`formatShadowSummary`（全默认空串、仅柔化、仅接触、组合顺序、× 水印与前两项拼接）。全套 `npm run test` 27 文件 **369 通过**。
- **无头验收（`.tmp/gallery-shadow-aw.mjs`，13/13 PASS，0 error；`screenshots/aw-shadow/report.json`）**：全景默认（面板 `{top 104, h 480, w 329}`，两行新控件 8 个 testid 齐全，显示 `100%` `默认` / `0%` `关`，探针 `__galleryShadowSoft = 100` / `__galleryShadowContact = 0`；`gal-key` 阴影 `castShadow=true / radius=1 / intensity=1 / mapSize 2048² / 有 map`；`gal-top` 阴影 `castShadow=false / radius=2 / intensity=0 / mapSize 1024² / 无 map（未分配）/ near 0.5 / far 22 / bias −0.002 / normalBias 0.03`；6 盏全局灯 = studio 原色 + 强度 + 灯位回归；白平衡 6500K / 聚光 100% / i=18 `#fff3da` / 光锥 ∈ [0.76, 1.0]×0.15 回归）→ **柔化按钮与钳制**：`＋` → 125% / `1.25`，`＋`×3 → 200% / `2.00`，值复位 → 100% / `默认` / `1.00`，`−` → 75% / `偏硬` / `0.75`，`−`×3 → 0% / `硬边` / `0.00`（再 − 仍 0），值复位 → 100%，`＋`×28 → 800% / `柔和` / `8.00`（再 ＋×2 仍 800，`01-wide-soft800.jpg`），值复位 → 100%；全程接触 0%（`castShadow=false / intensity=0`）、`gal-key.shadow.intensity` 仍 1 → **柔化键盘 `a` / `o`**：`o` → 125% / `1.25`，`o` → 150% / `1.50`，`a` → 125%，`a` → 100% / `1.00`，`a` → 75% / `偏硬` / `0.75`，`a` → 50% / `0.50`，值复位 → 100%；全程 `wb=6500`、`accent=100`、6 盏灯 studio 原色、接触 0% → **接触按钮与钳制**：`＋` → 10% / `轻` / `castShadow=true` / Cube map 已分配 / `0.1` / `radius 2`，`＋`×4 → 50% / `中` / `0.5`，`＋`×5 → 100% / `强` / `1.0`（再 ＋ 仍 100，`02-wide-contact100.jpg`），`−` → 90% / `强` / `0.9`，值复位 → 0% / `关` / `castShadow=false` / `0`（再 − 仍 0）；全程柔化 100% / `gal-key.radius=1` → **接触键盘 `⇧A` / `⇧O`**：`⇧O` → 10% / `0.1`，`⇧O` → 20% / `0.2`，`⇧A` → 10% / `0.1`，`⇧A` → 0% / `castShadow=false` / `0`，再 `⇧A` 仍 0% → **组合**（柔化 400% + 接触 60%）：显示 `400%` `柔和` / `60%` `中`，探针 400 / 60；`gal-key` radius `4.00`（intensity 1）；`gal-top` `castShadow=true / intensity=0.6 / radius=2 / 1024²`；复位 → 100% / 0%（`radius 1` / `castShadow false` / `intensity 0`）→ **深链特写** `?view=gallery&asset=he3-cryo-tank&closeup=1&light=noir&lightAz=30&wb=4500&shaper=warm&shaperTemp=6500&shaperPower=120&accent=150&accentTemp=5000&accentAz=45&shadowSoft=800&shadowContact=100&capture=1&nolock=1`：`800%` / `100%`，`gal-key` radius `8.00`，`gal-top` `castShadow=true / intensity=1`，`gal-accent` i=27 / `#ffdeb0` / `[-0.790, 6.4, 5.375]`、光锥 `#8fe3ff` ∈ [0.76, 1.0]×0.225、特写居中；顶栏含 `A O SHADOW` / `⇧A ⇧O CONTACT`、铭牌含 `A O 柔化` / `⇧A ⇧O 接触` → **拍照模式**：水印含 `· ACCENT 150% 5000K AZ+45° · SHADOW 800% · CONTACT 100%`，控制条提示含 `A O 柔化 · ⇧A ⇧O 接触`；`a` → 775%（`7.75`、`SHADOW 775%`）→ `a` → 750%（`7.50`、`SHADOW 750% · CONTACT 100%`）；`⇧A` → 90%（`0.9`、`CONTACT 90%`）→ `⇧A` → 80%（`0.8`、`CONTACT 80%`）→ `⇧O` → 90%；`o` → 775% → `a` → 750%（`04-photo-noir-soft750-contact90.jpg`）；拍照态面板不渲染（`softText` / `contactText` = null）→ **拍照导出** `earthgame-gallery-he3-cryo-tank-noir-azp30.png` 1600×681、**760,635 B**（> 100 KB）= `__galleryPhotoLast`（水印含 `SHADOW 750%` `CONTACT 90%`）→ `ESC` 只退拍照（closeup=true / photo=false / 750% `柔和` / 90% `强`；`gal-key.radius=7.5`；`gal-top intensity=0.9 castShadow=true`；`gal-accent` 150% / 5000K / +45° 仍 `#ffdeb0` / i=27）→ **深链归一与容错**：`?shadowSoft=99999&shadowContact=999` → 800% 柔和 / 100% 强（radius 8 / intensity 1 / castShadow true / Cube map 1024²）；`?shadowSoft=-50&shadowContact=-5` → 0% 硬边 / 0% 关（radius 0 / castShadow false）；`?shadowSoft=abc&shadowContact=abc` → 100% 默认 / 0% 关（radius 1 / castShadow false）；`?shadowSoft=113&shadowContact=45` → 125% 柔和 / 50% 中（radius 1.25 / intensity 0.5）；面板高均 480 → **离馆清理**：gallery（`shadowSoft=400&shadowContact=60`）点「✦ NASA 资产」切走后 `__galleryShadowSoft` / `__galleryShadowContact` 探针为 `undefined`、相机 FOV 保持 50°（±0.2）、场景无 `gal-key` / `gal-top` 残留 → 控制台 0 error。
- **截图（`screenshots/aw-shadow/`，1600×900 JPEG q86；导出 PNG 同目录；平均亮度 / 对比度 / R/B 通道比 Pillow）**：`00-wide-default.jpg`（全景默认 · 柔化 100% 默认 / 接触 0% 关，234,319 B，luma 26.31，std 38.55，R/B 0.666）、`01-wide-soft800.jpg`（全景 · 柔化 800% / `radius 8.00`，235,726 B，26.47，38.61，0.665）、`02-wide-contact100.jpg`（全景 · 接触硬化 100% / `intensity 1.0`，235,426 B，26.39，38.56，0.666）、`03-closeup-noir-soft800-contact100.jpg`（特写巡检 · 冷峻 · 主光仰角 48° · 白平衡 4500K · 聚光 150% 5000K AZ+45° · 柔化 800% · 接触 100%，224,038 B，32.59，46.09，0.641）、`04-photo-noir-soft750-contact90.jpg`（拍照 2.35:1 · 水印带 `… WB 4500K · ACCENT 150% 5000K AZ+45° · SHADOW 750% · CONTACT 90%`，138,121 B，26.61，44.49，0.680）、`export-he3-cryo-tank-noir-soft750-contact90.png`（1600×681 导出成片，760,635 B，31.94，48.41，0.687）。
- **已知视觉局限**：展厅地板 `#070d15` 极暗、全景机位下地板阴影差异微弱（全关阴影 vs 默认的像素差在动画噪声量级），差异主要在**特写视角**可见（展品自阴影 / 把手臂 / 支腿 / 底座的接触暗部）；接触阴影的观感强度随灯光预设中 `gal-top` 的强度变化（影棚 30 / 暖金 20 / 冷峻 42 / 月面 8）；`contact` 跨 0 切换会触发一次材质重编译（点光阴影数量进入程序缓存键），SwiftShader 无头下约 3–6 s，真机 GPU 为毫秒级；`shadow.radius` / `shadow.intensity` 只写 uniform，无重编译、无阻尼即时生效。
- **回归 / 门禁**：`npm run build` 0 错（`tsc -b && vite build`）；`npm run lint` 0 error（80 warning 既有）；`npx vitest run` **27 文件 369 通过**（galleryLights 91 → 99，新增 8 条 AW）；`npm run check:gallery-player` **12/12 PASS**；`check-luna-exhibits.mjs` **5/5 PASS**；`capture.mjs gallery` ok / errors=0 / warnings=0 → `visual:baseline` 重写 16 张（gallery 基线随面板新增阴影柔化 / 接触硬化两行刷新：dHash `1693134bd4307030` → `9693134bd4707030`、luma 25.08 → 25.05、contrast 29.74 → 29.77、saturation 39.33 → 39.29）→ `visual:diff` **16/16 通过**；阶段 AH 16/16、AI 13/13、AJ 11/11、AK 11/11、AL 10/10、AM 11/11、AN 10/10、AO 11/11、AP 14/14、AQ 15/15、AR 15/15、AS 15/15、AT 14/14、AU 14/14、AV 13/13、AW 13/13 全部 PASS（AP / AU / AV 脚本的面板高断言已同步为 480、AQ 放宽到 500、AR 480、AS 490、AT 494；AW 自测两次：首跑 10/13 —— 3 项 FAIL 均为脚本自身口径问题（柔化键盘 a→125% 步未等 `gal-key.shadow.radius` 帧同步、组合 / 离馆两项误用「接触 = 0」断言、离馆清理未等新场景替换 `__r3scene`），修正后重跑 13/13 + 门禁链内一次 13/13 PASS）。24 步门禁链（`.tmp/run-aw-gates.ps1`，05:21:16 → 06:12:12 约 51 分钟）全部 exit=0。
- **范围**：改动 `src/three/gallery-lights.ts`、`src/three/ModelGallery.tsx`、`src/App.tsx`、`src/ui/GalleryUI.tsx`、`src/ui/__tests__/galleryLights.test.ts`、`scripts/visual/baseline-hashes.json`、`docs/showcase/README.md`、`docs/REFACTOR-STATUS.md`（另同步 `.tmp/` 历史无头脚本的面板高断言：AP `=== 480`、AQ `<= 500`、AR `<= 480`、AS `<= 490`、AT `<= 494`、AU `=== 480`、AV `=== 480`）；未改 GLB / 贴图 / 月面实景 / 游戏逻辑 / 依赖。
- **复现命令**：

```powershell
node .tmp/gallery-shadow-aw.mjs                              # 13 项无头验收 + 5 张截图 + 导出 PNG（约 7 分钟：SwiftShader 慢帧 + contact 首次重编译）
node .tmp/gallery-accent-av.mjs                              # 阶段 AV 回归（13 项；面板高断言已同步为 === 480）
node .tmp/gallery-accent-au.mjs                              # 阶段 AU 回归（14 项；面板高断言已同步为 === 480）
node .tmp/gallery-wb-at.mjs                                  # 阶段 AT 回归（14 项；面板高断言已同步为 <= 494）
node .tmp/gallery-shaper-dist-as.mjs                         # 阶段 AS 回归（15 项；面板高断言已同步为 <= 490）
node .tmp/gallery-shaper-elev-ar.mjs                         # 阶段 AR 回归（15 项；面板高断言已同步为 <= 480）
node .tmp/gallery-shaper-aq.mjs                              # 阶段 AQ 回归（15 项；面板高断言已同步为 <= 500）
node .tmp/gallery-dof-ap.mjs                                 # 阶段 AP 回归（14 项；面板高断言已同步为 === 480）
node .tmp/gallery-fov-ao.mjs; node .tmp/gallery-key-az-an.mjs # 阶段 AO / AN 回归（11 / 10 项）
node .tmp/gallery-exposure-am.mjs; node .tmp/gallery-key-elev-al.mjs  # 阶段 AM / AL 回归（11 / 10 项）
node .tmp/gallery-light-ah.mjs; node .tmp/gallery-light-ai.mjs       # 阶段 AH / AI 回归（16 / 13 项）
node .tmp/gallery-photo-aj.mjs; node .tmp/gallery-photo-ak.mjs       # 阶段 AJ / AK 回归（各 11 项）
node scripts/visual/capture.mjs gallery; npm run visual:baseline; npm run visual:diff
npm run check:gallery-player; node scripts/visual/check-luna-exhibits.mjs
```

## 建模展示馆 · 阶段 AX：拍照超采样导出（像素倍率 1× / 2×，2× 临时像素比 ×2 重算整条后期管线，成片宽高各 ×2）（2026-12-20）

> 触发：阶段 AW 交付后用户「继续」。补齐阶段 AW「剩余差距」里的「导出仍为画布分辨率单张 PNG（无 4K 超采样）」：在阶段 AJ–AW 的拍照系统（多画幅 / 三分线 / 水印 / 曝光 / FOV / 景深 / 灯效水印）之上，新增**导出像素倍率 1× / 2×**（拍照底栏「⬆ 超采样」按钮、快捷键 `4`、深链 `?photoScale=`）。默认 1× = 画布像素直接按画幅裁剪（与阶段 AW 逐像素一致）；2× = 点「导出 PNG」的瞬间把 WebGL 渲染器像素比临时 ×2，等下一帧渲染完成（`gl.info.render.frame` 前进）再抓帧裁剪，成片宽高各 ×2（= 4 倍像素采样），随后立刻恢复原像素比。2× 时 `@react-three/postprocessing` 的 EffectComposer 会按新像素比 `composer.setSize` 重分配全部 pass——N8AO 环境光遮蔽 / Bloom 辉光 / 景深 DoF / 色调映射与抗锯齿一起在 2 倍分辨率上重算，不是把 1× 成片插值放大。
>
> - **像素倍率 `scale`**：`GalleryPhotoScale = 1 | 2`，`GALLERY_PHOTO_SCALE_ORDER = [1, 2]`、`GALLERY_PHOTO_SCALE_LABELS = { 1: '1×', 2: '2×' }`、`GALLERY_PHOTO_SCALE_DEFAULT = 1`。
> - **导出时序（`GalleryUI.exportPhoto`）**：`photoExporting` 防重入 → 取 `window.__r3gl`（`getPixelRatio / setPixelRatio / info.render.frame`）→ 1× 或缺探针时直接 `draw(1)`；2× 时记 `prev = getPixelRatio()` / `startFrame = info.render.frame`，`setPixelRatio(prev × 2)` → rAF 轮询等 `info.render.frame > startFrame`（上限 900 帧兜底）→ `try { draw(2) } finally { setPixelRatio(prev); setPhotoExporting(false) }`。导出期间按钮 `disabled` + `data-exporting="true"` + 文案 `⏳ 2× 渲染中…`，防止连点叠加像素比。像素比只影响抓帧那一帧的渲染缓冲，预览画布与面板尺寸不变（导出后实测像素比恢复 1 / 画布回 1600×900）。
> - **水印 / 文件名**：`formatPhotoScaleTag(scale)` → 2× 时水印第二行末尾追加 ` · SS 2×`（接在阶段 AW `formatShadowSummary` 之后；1× 为空串，与阶段 AW 水印逐字一致）；`photoFileName(assetId, lightId, lightAz, aspect, scale)` 2× 时在画幅后缀之后追加 `-2x`（`2.35:1` 无后缀 → `…-azp30-2x.png`；`wide` → `…-azp30-wide-2x.png`；`square` → `…-az0-square-2x.png`），1× 文件名与阶段 AK–AW 完全一致。
> - **成片尺寸 `photoOutputSize(canvasW, canvasH, aspect, scale)`**：先 `round(canvasW × scale)` / `round(canvasH × scale)` 再走 `photoCropRect` 居中裁剪（像素取整）。1600×900 画布：2.35:1 → 1× `1600×681` / 2× `3200×1362`；16:9 → `1600×900` / `3200×1800`；1:1 → `900×900` / `1800×1800`；800×450 画布 2× → `1600×681`（与 1600×900 画布 1× 同尺寸）。
> - 不新增灯、不改灯 / 材质 / GLB / 贴图 / 月面实景 / 游戏逻辑 / 依赖；非拍照态 UI 与画面零变化（视觉基线 gallery 不变）。

| 像素倍率 | 按钮（`gallery-photo-scale`） | 导出按钮文案 | 成片尺寸（1600×900 画布 · 2.35:1） | 文件名后缀 | 水印末尾 |
| --- | --- | --- | --- | --- | --- |
| **1×（默认 = 阶段 AW）** | `⬆ 超采样 1×`（`data-active=false`、`aria-pressed=false`、无 gold） | `⬇ 导出 PNG · 2.35:1` | `1600×681` | 无 | 无 `SS` |
| **2×（超采样）** | `⬆ 超采样 2×`（`holo-btn-gold`、`data-active=true`、`aria-pressed=true`） | `⬇ 导出 PNG · 2.35:1 · 2×`（导出中 `⏳ 2× 渲染中…`） | `3200×1362` | `-2x` | ` · SS 2×` |

| 画幅（2× 态） | 导出按钮文案（1600 视口画幅高 = 全画面高 / 遮幅） | 2× 成片尺寸（1600×900 画布） |
| --- | --- | --- |
| `1` cinema 2.35:1 | `⬇ 导出 PNG · 2.35:1 · 2×` · 上下遮幅 110 / 109 | `3200×1362` |
| `2` wide 16:9 | `⬇ 导出 PNG · 16:9 · 2×` · 遮幅 0 / 0 | `3200×1800` |
| `3` square 1:1 | `⬇ 导出 PNG · 1:1 · 2×` · 左右遮幅 350 / 350 | `1800×1800` |

| 键位 / 入口 | 语义 | 说明 |
| --- | --- | --- |
| 拍照底栏按钮 `gallery-photo-scale` | `⬆ 超采样 1×` ↔ `⬆ 超采样 2×`（2× 时 gold 高亮 + `data-active` / `aria-pressed`） | 位于画幅按钮组（1/2/3）与「构图线」之间；仅拍照态渲染（非拍照态 / 常规馆内不渲染 → 回归断言 `null`） |
| 键盘 `4`（拍照态） | 切换像素倍率 1× ↔ 2× | 排在 1/2/3 画幅分支之后（1/2/3 改为显式 `return`）；不劫持 `- =` 曝光、`Z X` 视场、`C V` 景深、`R B` / `⇧R ⇧B` 白平衡 / 色温、`H J` / `⇧H ⇧J` 聚光、`A O` / `⇧A ⇧O` 阴影柔化 / 接触、`K` 造型灯等既有键 |
| 深链 `?photoScale=` | 非空且 `Number` 有限 → `normalizePhotoScale`（四舍五入后钳到 `[1, 2]`）：`999` → 2、`0` → 1、`1.5` → 2、`113` → 2；`abc` / 空串忽略 → 1× | 紧接 `?photoAspect=` 分支之后解析；离开 gallery 的 cleanup effect 里复位为 `GALLERY_PHOTO_SCALE_DEFAULT`（1×）；与 `?photo=1` 可组合（`&photo=1&photoScale=2` 进馆即 2× 态） |
| 拍照底栏提示语 | `G 构图线 · W 水印 · 1/2/3 画幅 · 4 超采样 · - = 曝光 · R B 白平衡 · Z X 视场 · C V 景深 · H J 聚光 · ⇧H ⇧J 方位 · ⇧R ⇧B 色温 · A O 柔化 · ⇧A ⇧O 接触 · K 造型 · N M / Q E / S D / U I / T Y` | 新增 `4 超采样`；历史子串 `/A O 柔化 · ⇧A ⇧O 接触/`、`/H J 聚光 · ⇧H ⇧J 方位 · ⇧R ⇧B 色温/`、`/N M \/ Q E \/ S D \/ U I \/ T Y/` 全部保留（`innerText` 仍是全文，脚本正则兼容） |
| 探针 | `__galleryPhotoScale`（number）、`__galleryPhotoLast.scale`（1 \| 2） | `__galleryPhotoScale` 进馆即写（默认 1 / 深链值），离馆 cleanup `delete`；`__galleryPhotoLast` 在 `toBlob` 回调落盘时带 `scale` |
| 底栏布局修复 | 外层 `px-3`；panel `holo-panel holo-panel-gold flex max-w-full min-w-0 items-center gap-2 px-3 py-2`；标签 / 全部 8 个按钮 `shrink-0`；提示 span `hidden xl:block min-w-0 flex-1 truncate text-right text-xs text-ink-faint tracking-wider`（`title` 仍挂全文） | 修复阶段 AW 8 按钮底栏在 1600 视口下超宽左右溢出（把「✕ 退出拍照」挤出视口）：修复后 panel `left 12 / right 1588 / width 1576`，8 个按钮 rect 全在 `[0, 1600]` 内（`export` 1324–1451、`exit` 1459–1575，底栏顶 849 底 879）；提示语在 1600 视口截断显示（`clientWidth 693 < scrollWidth 1038`），`xl` 以上才显示 |

- **`src/ui/galleryPhoto.ts`**：末尾追加「阶段 AX」段——`GalleryPhotoScale`、`GALLERY_PHOTO_SCALE_ORDER`、`GALLERY_PHOTO_SCALE_LABELS`、`GALLERY_PHOTO_SCALE_DEFAULT`、`isGalleryPhotoScale(v)`（`v === 1 || v === 2`）、`normalizePhotoScale(v)`（number 或非空数字字符串；非有限 / 空 → 1；`Math.min(2, Math.max(1, Math.round(n))) === 2 ? 2 : 1`）、`nextGalleryPhotoScale(scale)`（1 ↔ 2）、`PhotoOutputSize`、`photoOutputSize(canvasW, canvasH, aspect = GALLERY_PHOTO_ASPECT, scale = 1)`、`formatPhotoScaleTag(scale)`（2× → `' · SS 2×'`，1× → `''`）；`photoFileName` 增加第 5 参 `scale: GalleryPhotoScale = 1`。
- **`src/App.tsx`**：import `GALLERY_PHOTO_SCALE_DEFAULT`、`normalizePhotoScale`、`type GalleryPhotoScale`；state `galleryPhotoScale`（默认 `GALLERY_PHOTO_SCALE_DEFAULT`）；深链 `?photoScale=` 解析（`trim() !== '' && Number.isFinite` → `setGalleryPhotoScale(normalizePhotoScale(n))`，位于 `?photoAspect=` 块之后）；离开 gallery 的 useEffect 追加 `setGalleryPhotoScale(GALLERY_PHOTO_SCALE_DEFAULT)`；`<GalleryUI … photoScale={galleryPhotoScale} onPhotoScale={setGalleryPhotoScale} />`。
- **`src/ui/GalleryUI.tsx`**：imports 增加 `GALLERY_PHOTO_SCALE_LABELS`、`formatPhotoScaleTag`、`nextGalleryPhotoScale`、`normalizePhotoScale`、`type GalleryPhotoScale`；props 增加 `photoScale` / `onPhotoScale`（在 `onPhotoAspect` 之后）；state `photoExporting`；`watermarkLine2` 末尾追加 `${formatPhotoScaleTag(photoScale)}`；`exportPhoto` 重写为 `if (photoExporting) return` + 内部 `draw(usedScale)`（成片按 `photoOutputSize(cw, ch, aspectRatio, usedScale)`、水印字号 / 边距按 `photoWatermarkLayout(w, h)` 以 2× 尺寸重新栅格化、`photoFileName(..., usedScale)`、`__galleryPhotoLast` 带 `scale: usedScale`）+ 2× 像素比切换 / 等帧 / `finally` 恢复；探针 effect 新增 `__galleryPhotoScale`（写入 + cleanup + deps 加 `photoScale`），`__galleryPhotoLast` 类型加 `scale`；`handlePhotoKey` 新增 `4` 分支并在 1/2/3 后加 `return`，keydown effect deps 加 `photoScale, onPhotoScale`；拍照底栏加 `gallery-photo-scale` 按钮、导出按钮加 `disabled={photoExporting}` / `data-exporting` / 2× 文案与 title。
- **单测**：`src/ui/__tests__/galleryPhoto.test.ts` 追加 `describe('gallery 拍照模式：超采样导出（阶段 AX）')` 8 条（16 → **24 通过**）——倍率表（顺序 / 标签 / 默认）；`isGalleryPhotoScale` 仅接受 1 / 2；`normalizePhotoScale`（非数字 / 空串 / 非有限 → 1，越界四舍五入后钳 [1, 2]）；`nextGalleryPhotoScale`（1 → 2 → 1，非法输入按 1 处理后 → 2）；`photoOutputSize` 1× 与 `photoCropRect` 一致 / 2× 宽高各 ×2（1600×900 → 3200×1362 / 3200×1800 / 1800×1800）；800×450 画布 2× = 1600×681 + 非法倍率按 1 兜底；`photoFileName` 2× 追加 `-2x`、1× 与旧文件名一致；`formatPhotoScaleTag`（1× 空串 / 2× ` · SS 2×` / 非法按 1 空串）。全套 `npm run test` 27 文件 **377 通过**（galleryPhoto 16 → 24，新增 8 条 AX）。
- **无头验收（`.tmp/gallery-photo-ax.mjs`，12/12 PASS，0 error；`screenshots/ax-supersample/report.json`）**：全景默认（非拍照）：面板回归 `{top 104, h 480, w 329}`、探针 `__galleryPhotoScale = 1`、8 个拍照底栏控件全部不渲染（`null`）、6 盏灯 studio 原色 + 强度 + 灯位回归 → **拍照默认 1×**（按 `p`）：`photo=true`、aspect `cinema`、倍率按钮 `⬆ 超采样 1×` / `data-active=false` / 无 gold / `aria-pressed=false`、导出按钮 `⬇ 导出 PNG · 2.35:1`、`data-exporting=false`、水印含 `MOVE MOUNTAIN · BLENDER ATELIER` 且无 `SS 2×`、提示含 `1/2/3 画幅 · 4 超采样`（1600 视口截断显示）、8 按钮全在视口内（cinema 182–235 / wide 243–287 / square 295–333 / scale 341–427 / grid 435–508 / watermark 516–591 / export 1324–1451 / exit 1459–1575，顶 849 底 879）、像素比 1 / 画布 1600×900、遮幅 110 / 109 → **按钮切 2×**：点 `gallery-photo-scale` → 探针 2、`⬆ 超采样 2×` gold + `data-active=true` + `aria-pressed=true`、导出 `⬇ 导出 PNG · 2.35:1 · 2×`、水印以 ` · SS 2×` 结尾（且只出现一次）、像素比仍 1 / 画布仍 1600×900（切倍率不动预览缓冲）；再点 → 1×（水印无 SS、导出无 `· 2×`、按钮复原）；再点 → 2× → **快捷键 `4`**：`4` → 1×（探针 1、`⬆ 超采样 1×`、无 gold、导出 `⬇ 导出 PNG · 2.35:1`、水印无 SS）；`4` → 2×（探针 2、`⬆ 超采样 2×`、gold、导出 `· 2×`、水印 ` · SS 2×`）；全程 aspect 仍 `cinema`、`photo=true`、`closeup=false`、FOV `50`、EV `0` 未被劫持 → **画幅组合（2× 态）**：`2` → wide（导出 `⬇ 导出 PNG · 16:9 · 2×`、遮幅 0/0/0/0、水印 SS 2×）；`3` → square（`⬇ 导出 PNG · 1:1 · 2×`、左右遮幅 350/350、上下 0、水印 SS 2×）；`1` → cinema（`⬇ 导出 PNG · 2.35:1 · 2×`、上下 110/109、水印 SS 2×）→ **2× 超采样导出（cinema · 对接环组件 · 影棚预设）**：`earthgame-gallery-docking-collar-studio-az0-2x.png` **IHDR 3200×1362**、**1,658,461 B**（> 1 MB；同状态 1× 为 577,619 B → 约 2.87×）、耗时 9.0 s（SwiftShader）、`__galleryPhotoLast = { name, w: 3200, h: 1362, bytes: 1,658,461, aspect: 'cinema', watermark: true, scale: 2 }`；导出后像素比恢复 1、画布回 1600×900、`data-exporting=false`、`disabled=false`、导出按钮文案 `⬇ 导出 PNG · 2.35:1 · 2×` → **1× 导出对照**：`4` → 1× 后导出 `earthgame-gallery-docking-collar-studio-az0.png` **IHDR 1600×681**（无 `-2x`）、577,619 B、耗时 5.0 s、`last.scale = 1`（证明 2× 导出后像素比已恢复，否则 1× 会得到 3200×1362）→ **深链特写组合** `?view=gallery&asset=he3-cryo-tank&closeup=1&light=noir&lightAz=30&wb=4500&shaper=warm&shaperTemp=6500&shaperPower=120&accent=150&accentTemp=5000&accentAz=45&shadowSoft=800&shadowContact=100&photo=1&photoScale=2&capture=1&nolock=1`：倍率 2×（按钮 gold、导出 `⬇ 导出 PNG · 2.35:1 · 2×`）；水印以 `· ACCENT 150% 5000K AZ+45° · SHADOW 800% · CONTACT 100% · SS 2×` 结尾；`__galleryWb=4500`、`accent=150` / `accentTemp=5000` / `accentAz=45`、`shadowSoft=800` / `shadowContact=100`；`gal-accent` 回归（`#ffdeb0` / i=27 / 世界 `[-0.790, 6.4, 5.375]` = `accentWorld(2, 45)` / owner `he3-cryo-tank` / 唯一）；光锥 `#8fe3ff` opacity 0.183 ∈ [0.76, 1.0]×0.225、锚定展品顶部；特写居中（距展品 5.519 m、投影 `(800, 450)`）；2× 导出 `earthgame-gallery-he3-cryo-tank-noir-azp30-2x.png` **IHDR 3200×1362**、**2,321,365 B**、耗时 8.0 s、`last.scale = 2`、像素比恢复 1 / 画布 1600×900 → **wide 画幅 2× 导出**：按 `2` → 遮幅 0/0、导出 `⬇ 导出 PNG · 16:9 · 2×`，`earthgame-gallery-he3-cryo-tank-noir-azp30-wide-2x.png` **IHDR 3200×1800**、**2,499,803 B**、耗时 9.5 s、`last = { w: 3200, h: 1800, aspect: 'wide', scale: 2 }` → **深链归一与容错**：`?photo=1&photoScale=999` → 2×（按钮 2× gold、导出 `· 2×`、水印 SS 2×）；`?photoScale=0` → 1×；`?photoScale=abc` → 1×；`?photoScale=1.5` → 2×（四舍五入）→ **离馆清理**：`?view=gallery&photoScale=2&photo=1`（探针 2）→ `ESC` 只退拍照（`photo=false`、倍率仍 2×、倍率按钮不渲染）→ 点「✦ NASA 资产」切走后 `__galleryPhotoScale` / `__galleryPhoto` 探针 `undefined`、无 `gallery-photo-scale`、场景无 `gal-key` / `gal-top` / `gallery-exhibit-docking-collar` 残留、相机 FOV 保持 50°（±0.2）、像素比 1 → 控制台 0 error。
- **截图与成片（`screenshots/ax-supersample/`，截图 1600×900 JPEG q86；成片 PNG；平均亮度 / 对比度 / R/B 通道比 Pillow）**：`00-photo-bar-1x.jpg`（拍照默认 1× · 2.35:1 · 底栏 8 按钮全部可见，121,402 B）、`01-photo-bar-2x.jpg`（切 2× · 按钮 gold · 导出 `· 2.35:1 · 2×` · 水印 ` · SS 2×`，123,436 B）、`02-photo-closeup-noir-2x.jpg`（深链特写 · 冷峻 · 白平衡 4500K · 聚光 150% 5000K AZ+45° · 柔化 800% · 接触 100% · 拍照 2× 态，139,184 B）、`export-docking-collar-studio-cinema-1x.png`（1× 成片 1600×681，577,619 B，luma 23.34，contrast 38.02，R/B 0.761）、`export-docking-collar-studio-cinema-2x.png`（2× 成片 3200×1362，1,658,461 B，luma 23.17，contrast 37.57，R/B 0.746——与 1× 同取景同色调）、`export-he3-cryo-tank-noir-cinema-2x.png`（特写 2× 成片 3200×1362，2,321,365 B，luma 30.65，contrast 47.92，R/B 0.681）、`export-he3-cryo-tank-noir-wide-2x.png`（16:9 2× 成片 3200×1800，2,499,803 B，luma 26.56，contrast 45.14，R/B 0.628）、`03-compare-1x-vs-2x.jpg`（同一取景区域并排：左 = 1× PNG 最近邻 ×2 显示，右 = 2× 超采样原生像素；199,687 B）、`report.json`（12 项检查明细 + 快照）、`shot-stats.json`（成片统计）。
- **已知视觉局限**：2× 只放大渲染器像素比（等效 4 倍像素采样），未提供 4× / 8×、连拍、透明底（alpha）或分通道输出；导出那一帧整条后期管线（N8AO / Bloom / 景深 / 色调映射）按 2× 分辨率重算，SwiftShader 无头下 2× 导出耗时 8.0–9.5 s（同状态 1× 约 5.0 s），真机 GPU 为百毫秒级；2× 导出时 `setPixelRatio(prev × 2)` 生效的那一帧只存在于抓帧期间，紧接着的 rAF 恢复原像素比，交互式预览分辨率不变；`toBlob` 在浏览器 `download` 事件之后异步落盘 `__galleryPhotoLast`（脚本需等探针再断言）；`photoExporting` 期间导出按钮禁用防重入，若 rAF 900 帧内渲染帧未前进（标签页不可见等）会在兜底后恢复像素比并照常导出。
- **回归 / 门禁**：`npm run build` 0 错（`tsc -b && vite build`）；`npm run lint` 0 error（80 warning 既有）；`npx vitest run` **27 文件 377 通过**（galleryPhoto 16 → 24，新增 8 条 AX）；`npm run check:gallery-player` **12/12 PASS**；`check-luna-exhibits.mjs` **5/5 PASS**；`capture.mjs gallery` ok / errors=0 / warnings=0 → `visual:baseline` 重写 16 张（非拍照态未改 UI：gallery dHash 仍 `9693134bd4707030`，仅统计微抖动 luma 25.05 → 24.98 / contrast 29.77 → 29.78 / saturation 39.29 → 39.26，`baseline-hashes.json` 已还原 HEAD 不入 AX 提交）→ `visual:diff` **16/16 通过**；阶段 AH 16/16、AI 13/13、AJ 11/11、AK 11/11、AL 10/10、AM 11/11、AN 10/10、AO 11/11、AP 14/14、AQ 15/15、AR 15/15、AS 15/15、AT 14/14、AU 14/14、AV 13/13、AW 13/13、AX **12/12** 全部 PASS。25 步门禁链（`.tmp/run-ax-gates.ps1`，06:30:54 → 07:24:02 约 53 分钟）全部 exit=0；AX 无头脚本在门禁链内一次通过（前 7 项已验证探针一致：2× 导出 3200×1362 / 1× 1600×681 与字节级 IHDR 校验）。
- **范围**：改动 `src/ui/galleryPhoto.ts`、`src/ui/GalleryUI.tsx`、`src/App.tsx`、`src/ui/__tests__/galleryPhoto.test.ts`、`docs/showcase/README.md`、`docs/REFACTOR-STATUS.md`；未改 `src/three/*` / GLB / 贴图 / 月面实景 / 游戏逻辑 / 依赖；非拍照态画面与面板无变化（视觉基线 gallery 不随 AX 改动）。工作树另有一处与本阶段无关的既有未提交改动 `src/ui/GalleryFilmPlayer.tsx`（`text-[Npx]` → `text-xs`），不纳入 AX 提交。
- **复现命令**：

```powershell
node .tmp/gallery-photo-ax.mjs                               # 12 项无头验收 + 3 张截图 + 4 个导出 PNG（约 8 分钟：SwiftShader 慢帧 + 3 次 2× 导出）
node .tmp/gallery-shadow-aw.mjs                              # 阶段 AW 回归（13 项）
node .tmp/gallery-accent-av.mjs                              # 阶段 AV 回归（13 项）
node .tmp/gallery-accent-au.mjs                              # 阶段 AU 回归（14 项）
node .tmp/gallery-wb-at.mjs                                  # 阶段 AT 回归（14 项）
node .tmp/gallery-shaper-dist-as.mjs                         # 阶段 AS 回归（15 项）
node .tmp/gallery-shaper-elev-ar.mjs                         # 阶段 AR 回归（15 项）
node .tmp/gallery-shaper-aq.mjs                              # 阶段 AQ 回归（15 项）
node .tmp/gallery-dof-ap.mjs                                 # 阶段 AP 回归（14 项）
node .tmp/gallery-fov-ao.mjs; node .tmp/gallery-key-az-an.mjs # 阶段 AO / AN 回归（11 / 10 项）
node .tmp/gallery-exposure-am.mjs; node .tmp/gallery-key-elev-al.mjs  # 阶段 AM / AL 回归（11 / 10 项）
node .tmp/gallery-light-ah.mjs; node .tmp/gallery-light-ai.mjs       # 阶段 AH / AI 回归（16 / 13 项）
node .tmp/gallery-photo-aj.mjs; node .tmp/gallery-photo-ak.mjs       # 阶段 AJ / AK 回归（各 11 项）
node scripts/visual/capture.mjs gallery; npm run visual:baseline; npm run visual:diff
npm run check:gallery-player; node scripts/visual/check-luna-exhibits.mjs
```

## 建模展示馆 · 阶段 AY：拍照导出文件格式三选一（PNG 无损 / JPG 92% / WebP 92%，toBlob MIME + 质量，快捷键 5，深链 ?photoFormat=）（2026-12-20）

> 触发：阶段 AX 交付后用户「继续」。补齐阶段 AX「剩余差距」里的「仍为单张 PNG」：在阶段 AJ–AX 的拍照系统（多画幅 / 三分线 / 水印 / 曝光 / FOV / 景深 / 灯效水印 / 1×·2× 超采样）之上，新增**导出文件格式三选一**——PNG（无损，默认）/ JPG（有损，质量 0.92）/ WebP（有损，质量 0.92）。切换入口：拍照底栏「◫ 格式」按钮、快捷键 `5`、深链 `?photoFormat=`。默认 PNG 与阶段 AX 完全同路径（`toBlob('image/png')`，不传质量、扩展名 `.png`、水印 / 文案 / 文件名逐字一致）；选 JPG / WebP 时 `toBlob` 改传 `image/jpeg` / `image/webp` + 质量 `0.92`，扩展名改 `.jpg` / `.webp`，水印末尾追加 ` · JPG` / ` · WebP`，导出按钮文案改为 `⬇ 导出 JPG · …` / `⬇ 导出 WebP · …`。三者与 2× 超采样正交：2× + JPG / WebP 同样在一次 2× 重渲染后按所选 MIME 编码（如 `…-2x.jpg`、`…-wide-2x.webp`），成片宽高各 ×2。
>
> - **格式表（`src/ui/galleryPhoto.ts` 阶段 AY 段）**：`GalleryPhotoFormat = 'png' | 'jpeg' | 'webp'`；`GALLERY_PHOTO_FORMAT_ORDER = ['png', 'jpeg', 'webp']`；`GALLERY_PHOTO_FORMAT_LABELS = { png: 'PNG', jpeg: 'JPG', webp: 'WebP' }`；`GALLERY_PHOTO_FORMAT_EXTS = { png: 'png', jpeg: 'jpg', webp: 'webp' }`；`GALLERY_PHOTO_FORMAT_MIMES = { png: 'image/png', jpeg: 'image/jpeg', webp: 'image/webp' }`；`GALLERY_PHOTO_FORMAT_QUALITY = { png: undefined, jpeg: 0.92, webp: 0.92 }`（PNG 无损 → `toBlob` 第 3 参传 `undefined`）；`GALLERY_PHOTO_FORMAT_DEFAULT = 'png'`。
> - **归一与循环**：`normalizePhotoFormat(v)` —— 非字符串 → `'png'`；trim + 小写；`'jpg'` / `'jpeg'` → `'jpeg'`；`'webp'` → `'webp'`；`'png'` → `'png'`；其他（含 `'xyz'` / 空串）→ `'png'`。`isGalleryPhotoFormat(v)` 仅接受三值；`nextGalleryPhotoFormat(cur)` 按 `ORDER` 循环 png → jpeg → webp → png（非法值按 png 处理后 → jpeg）；`photoFormatMime(fmt)` / `photoFormatExt(fmt)` / `photoFormatQuality(fmt)` 内部先归一（非法按 png）；`formatPhotoFormatTag(fmt)` → png `''`、jpeg `' · JPG'`、webp `' · WebP'`（非法按 png 返回空串）。
> - **导出（`GalleryUI.exportPhoto`）**：`const fmt = normalizePhotoFormat(photoFormat)`；文件名 `photoFileName(assetId, lightId, lightAz, aspect, scale, fmt)` 扩展名改走 `photoFormatExt(fmt)`；`out.toBlob(cb, photoFormatMime(fmt), photoFormatQuality(fmt))`；`__galleryPhotoLast` 追加 `format: fmt` 与 `mime: photoFormatMime(fmt)`（`w / h` 仍为裁剪后成片尺寸）。2× 超采样时序（`setPixelRatio(prev × 2)` → 等 `gl.info.render.frame` 前进 → `draw(2)` 抓帧裁剪 → `finally` 恢复像素比）与阶段 AX 逐行一致，仅编码参数随格式变化。
> - **水印 / 文件名**：`watermarkLine2` 末尾在 `${formatPhotoScaleTag(photoScale)}` 之后再追加 `${formatPhotoFormatTag(photoFormat)}`：1× PNG → 无后缀（= 阶段 AX）；2× PNG → ` · SS 2×`；1× JPG → ` · JPG`；2× WebP → ` · SS 2× · WebP`。文件名：1× PNG `earthgame-gallery-<资产>-<灯预设>-az<±n>.png`；1× JPG `…-az0.jpg`；1× WebP `…-az0.webp`；2× JPG `…-az0-2x.jpg`；wide 2× WebP `…-az0-wide-2x.webp`；特写 noir 2× WebP `…-azp30-2x.webp`。
> - **UI**：拍照底栏新增按钮 `gallery-photo-format`（文案 `◫ 格式 PNG` / `◫ 格式 JPG` / `◫ 格式 WebP`），插在 `gallery-photo-scale` 之后、`gallery-photo-grid-toggle` 之前，`shrink-0`，仅拍照态渲染；非 PNG 时 `data-active="true"`、`aria-pressed="true"`、`holo-btn-gold text-gold-2`，PNG 时三者复位（`false` / 无 gold）。导出按钮文案 `⬇ 导出 ${GALLERY_PHOTO_FORMAT_LABELS[fmt]} · ${画幅}${photoScale === 2 ? ' · 2×' : ''}`（PNG 默认与阶段 AX 逐字一致）；导出按钮 `title` 同步写所选格式（2× 时「…以 2× 超采样（宽高各 ×2）重新渲染一帧后导出为 JPG（不含任何 HUD / 遮幅 / 构图线），下载到本机」）。底栏提示语与 `title` 在 `4 超采样` 之后插入 ` · 5 格式`。
> - 不新增灯、不改灯 / 材质 / GLB / 贴图 / 月面实景 / 游戏逻辑 / 依赖；非拍照态 UI 与画面零变化（视觉基线 gallery 不变）。

| 导出格式 | 格式按钮（`gallery-photo-format`） | 导出按钮文案（2.35:1 · 1×） | `toBlob` MIME · 质量 | 扩展名 | 水印末尾 | 1× 成片（1600×900 画布） | 实测体积（cinema · 对接环 · studio） |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **PNG（默认 = 阶段 AX）** | `◫ 格式 PNG`（`data-active=false`、`aria-pressed=false`、无 gold） | `⬇ 导出 PNG · 2.35:1` | `image/png` · 无损 | `.png` | 无 | `1600×681`（RGBA） | **579,418 B**（基准 100%） |
| **JPG** | `◫ 格式 JPG`（gold + `data-active=true` + `aria-pressed=true`） | `⬇ 导出 JPG · 2.35:1` | `image/jpeg` · `0.92` | `.jpg` | ` · JPG` | `1600×681`（RGB） | **115,360 B**（占 PNG 19.91%） |
| **WebP** | `◫ 格式 WebP`（gold + `data-active=true` + `aria-pressed=true`） | `⬇ 导出 WebP · 2.35:1` | `image/webp` · `0.92` | `.webp` | ` · WebP` | `1600×681`（RGB） | **76,168 B**（占 PNG 13.15%） |

| 格式 × 画幅 × 倍率组合 | 导出按钮文案 | 水印末尾 | 成片文件名 |
| --- | --- | --- | --- |
| PNG · 1× · cinema | `⬇ 导出 PNG · 2.35:1` | 无后缀（= 阶段 AX） | `earthgame-gallery-docking-collar-studio-az0.png` |
| JPG · 1× · cinema | `⬇ 导出 JPG · 2.35:1` | ` · JPG` | `earthgame-gallery-docking-collar-studio-az0.jpg` |
| WebP · 1× · cinema | `⬇ 导出 WebP · 2.35:1` | ` · WebP` | `earthgame-gallery-docking-collar-studio-az0.webp` |
| JPG · 2× · cinema | `⬇ 导出 JPG · 2.35:1 · 2×` | ` · SS 2× · JPG` | `earthgame-gallery-docking-collar-studio-az0-2x.jpg` |
| WebP · 2× · wide | `⬇ 导出 WebP · 16:9 · 2×` | ` · SS 2× · WebP` | `earthgame-gallery-docking-collar-studio-az0-wide-2x.webp` |
| WebP · 2× · cinema（特写 noir） | `⬇ 导出 WebP · 2.35:1 · 2×` | `· ACCENT 150% 5000K AZ+45° · SHADOW 800% · CONTACT 100% · SS 2× · WebP` | `earthgame-gallery-he3-cryo-tank-noir-azp30-2x.webp` |

| 键位 / 入口 | 语义 | 说明 |
| --- | --- | --- |
| 拍照底栏按钮 `gallery-photo-format` | 循环 PNG → JPG → WebP → PNG（非 PNG 时 gold 高亮 + `data-active` / `aria-pressed`） | 位于「⬆ 超采样」与「▦ 三分线」之间；仅拍照态渲染（非拍照态 / 常规馆内不渲染 → 回归断言 `null`）；9 个底栏按钮 rect 全在 `[0, 1600]` 内（cinema 182–235 / wide 243–287 / square 295–333 / scale 341–427 / format 435–521 / grid 529–603 / watermark 611–685 / export 1324–1451 / exit 1459–1575，顶 849 底 879） |
| 键盘 `5`（拍照态） | 循环切换导出格式 PNG → JPG → WebP → PNG | 排在 `4`（超采样倍率）分支之后、`- =`（曝光）等既有键之前；不劫持 `- =` 曝光、`Z X` 视场、`C V` 景深、`R B` / `⇧R ⇧B` 白平衡 / 色温、`H J` / `⇧H ⇧J` 聚光、`A O` / `⇧A ⇧O` 阴影柔化 / 接触、`K` 造型灯等既有键 |
| 深链 `?photoFormat=` | 非空（trim 后非空）→ `normalizePhotoFormat(v)`：`jpg` / `jpeg` / `JPG` / `JPEG` → `jpeg`；`webp` / `WebP` → `webp`；`png` / `xyz` / 其他 → `png`；空串忽略 → 默认 PNG | 紧接 `?photoScale=` 分支之后解析；离开 gallery 的 cleanup effect 里复位为 `GALLERY_PHOTO_FORMAT_DEFAULT`（PNG）；与 `?photo=1&photoScale=2` 可组合（`&photo=1&photoScale=2&photoFormat=webp` 进馆即 WebP · 2× 态） |
| 拍照底栏提示语 | `G 构图线 · W 水印 · 1/2/3 画幅 · 4 超采样 · 5 格式 · - = 曝光 · R B 白平衡 · Z X 视场 · C V 景深 · H J 聚光 · ⇧H ⇧J 方位 · ⇧R ⇧B 色温 · A O 柔化 · ⇧A ⇧O 接触 · K 造型 · N M / Q E / S D / U I / T Y` | 新增 `5 格式`（正文与 `title` 两处同步）；历史子串 `/1\/2\/3 画幅 · 4 超采样/`、`/A O 柔化 · ⇧A ⇧O 接触/`、`/H J 聚光 · ⇧H ⇧J 方位 · ⇧R ⇧B 色温/`、`/N M \/ Q E \/ S D \/ U I \/ T Y/` 全部保留（1600 视口 `xl` 以上显示但 `truncate` 截断：`scrollWidth > clientWidth`） |
| 探针 | `__galleryPhotoFormat`（`'png' \| 'jpeg' \| 'webp'`）、`__galleryPhotoLast.format`、`__galleryPhotoLast.mime` | `__galleryPhotoFormat` 进馆即写（默认 `'png'` / 深链归一值），离馆 cleanup `delete`；`__galleryPhotoLast` 在 `toBlob` 回调落盘时带 `format` 与 `mime`（连同既有 `name / w / h / bytes / aspect / watermark / scale`） |

- **`src/ui/galleryPhoto.ts`**：末尾追加「阶段 AY」段——`GalleryPhotoFormat`、`GALLERY_PHOTO_FORMAT_ORDER / _LABELS / _EXTS / _MIMES / _QUALITY / _DEFAULT`、`isGalleryPhotoFormat(v)`、`normalizePhotoFormat(v)`、`nextGalleryPhotoFormat(cur)`、`photoFormatMime(fmt)`、`photoFormatExt(fmt)`、`photoFormatQuality(fmt)`、`formatPhotoFormatTag(fmt)`；`photoFileName` 增加第 6 参 `format: GalleryPhotoFormat = 'png'`（扩展名由硬编码 `png` 改为 `photoFormatExt(format)`，缺省 `'png'` 时与阶段 AK–AX 文件名逐字一致）。
- **`src/App.tsx`**：import `GALLERY_PHOTO_FORMAT_DEFAULT`、`normalizePhotoFormat`、`type GalleryPhotoFormat`；state `galleryPhotoFormat`（默认 `GALLERY_PHOTO_FORMAT_DEFAULT`，位于 `galleryPhotoScale` 之后）；深链 `?photoFormat=` 解析（`trim() !== ''` → `setGalleryPhotoFormat(normalizePhotoFormat(v))`，位于 `?photoScale=` 块之后，非法值也走归一回 `'png'`）；离开 gallery 的 useEffect 追加 `setGalleryPhotoFormat(GALLERY_PHOTO_FORMAT_DEFAULT)`；`<GalleryUI … photoFormat={galleryPhotoFormat} onPhotoFormat={setGalleryPhotoFormat} />`（在 `onPhotoScale` 之后）。
- **`src/ui/GalleryUI.tsx`**：imports 增加 `GALLERY_PHOTO_FORMAT_LABELS`、`formatPhotoFormatTag`、`nextGalleryPhotoFormat`、`normalizePhotoFormat`、`photoFormatMime`、`photoFormatQuality`、`type GalleryPhotoFormat`；props 增加 `photoFormat` / `onPhotoFormat`（在 `onPhotoScale` 之后）；`watermarkLine2` 末尾追加 `${formatPhotoFormatTag(photoFormat)}`；`exportPhoto` 取 `fmt = normalizePhotoFormat(photoFormat)`，`photoFileName(..., usedScale, fmt)`、`out.toBlob(cb, photoFormatMime(fmt), photoFormatQuality(fmt))`、`__galleryPhotoLast` 带 `format: fmt` / `mime: photoFormatMime(fmt)`；探针 effect 新增 `__galleryPhotoFormat`（写入 + cleanup `delete` + deps 加 `photoFormat`），`__galleryPhotoLast` 类型加 `format` / `mime`；拍照态 `handleKey` 新增 `5` 分支（`onPhotoFormat(nextGalleryPhotoFormat(photoFormat))`），主 keydown effect deps 加 `photoFormat, onPhotoFormat`；拍照底栏加 `gallery-photo-format` 按钮；导出按钮文案 / `title` 改用 `GALLERY_PHOTO_FORMAT_LABELS[photoFormat]`；提示语 `title` 与正文两处插入 ` · 5 格式`。
- **单测**：`src/ui/__tests__/galleryPhoto.test.ts` 追加 `describe('gallery 拍照模式：导出文件格式（阶段 AY）')` 8 条（24 → **32 通过**）——格式表（顺序 / 标签 / 扩展名 / MIME / 质量 / 默认）；`isGalleryPhotoFormat` 仅接受 `png / jpeg / webp`；`normalizePhotoFormat`（`jpg` / `JPEG` / ` WebP ` / `png` / `xyz` / 非字符串）；`nextGalleryPhotoFormat`（png → jpeg → webp → png，非法按 png → jpeg）；`photoFormatMime / Ext / Quality`（含非法按 png 兜底）；`photoFileName` 第 6 参扩展名（`.png` / `.jpg` / `.webp` × 1× / 2× / wide / square）；`formatPhotoFormatTag`（png 空串 / jpeg ` · JPG` / webp ` · WebP` / 非法空串）；水印标签组合（2× JPG、1× WebP、2× WebP、1× PNG）。全套 `npm run test` 27 文件 **385 通过**（galleryPhoto 24 → 32，新增 8 条 AY）。
- **无头验收（`.tmp/gallery-format-ay.mjs`，14/14 PASS，0 error；`screenshots/ay-format/report.json`）**：全景默认（非拍照）：面板回归 `{top 104, h 480, w 329}`、探针 `__galleryPhotoFormat = 'png'`、9 个拍照底栏控件全部不渲染（`null`）、6 盏灯 studio 原色 + 强度 + 灯位回归 → **拍照默认 PNG**（按 `p`）：`photo=true`、aspect `cinema`、格式探针 `png`、格式按钮 `◫ 格式 PNG` / `data-active=false` / 无 gold / `aria-pressed=false`、倍率 `⬆ 超采样 1×`、导出 `⬇ 导出 PNG · 2.35:1`、`data-exporting=false`、导出 title 含 `PNG` 且无 `2×`、水印含 `MOVE MOUNTAIN · BLENDER ATELIER` 且无 `JPG` / `WebP` / `SS 2×`、提示含 `1/2/3 画幅 · 4 超采样 · 5 格式`（title 同）且 1600 视口截断显示（`hintTrunc=true`）、9 按钮全在视口内（见上表）、像素比 1 / 画布 1600×900、遮幅 110 / 109 → **按钮循环 PNG → JPG → WebP → PNG**：点 `gallery-photo-format` → 探针 `jpeg`、`◫ 格式 JPG` gold + `data-active=true` + `aria-pressed=true`、导出 `⬇ 导出 JPG · 2.35:1`、title 含 `JPG`、水印以 ` · JPG` 结尾；再点 → `webp` / `◫ 格式 WebP` gold / `⬇ 导出 WebP · 2.35:1` / title 含 `WebP` / 水印以 ` · WebP` 结尾；再点 → `png` 全部复原（无 gold、导出 PNG、水印无 `JPG` / `WebP`）；全程像素比 1 / 画布 1600×900 → **快捷键 `5`**：`5` → JPG（探针 `jpeg`、gold、导出 `⬇ 导出 JPG · 2.35:1`、水印 ` · JPG`）；`5` → WebP（` · WebP`）；`5` → PNG（复原）；全程 aspect `cinema`、scale 1、`photo=true`、`closeup=false`、FOV `50`、EV `0` 未被劫持 → **PNG 1× 导出**：`earthgame-gallery-docking-collar-studio-az0.png` **PNG 魔数 · IHDR 1600×681**、**579,418 B**、耗时 5.2 s（SwiftShader）、`__galleryPhotoLast = { name, w: 1600, h: 681, bytes: 579,418, aspect: 'cinema', watermark: true, scale: 1, format: 'png', mime: 'image/png' }`；导出后像素比 1 / 画布 1600×900 / `data-exporting=false` / 文案复位 → **JPG 1× 导出**：`earthgame-gallery-docking-collar-studio-az0.jpg` **JPEG 魔数 FF D8 FF**、**115,360 B**（< 同画幅 PNG 的 19.91%）、耗时 5.6 s、`last = { w: 1600, h: 681, scale: 1, format: 'jpeg', mime: 'image/jpeg', aspect: 'cinema' }`；文案复位 `⬇ 导出 JPG · 2.35:1` → **WebP 1× 导出**：`earthgame-gallery-docking-collar-studio-az0.webp` **RIFF/WEBP 魔数**、**76,168 B**（占 PNG 13.15%）、耗时 4.5 s、`last = { w: 1600, h: 681, scale: 1, format: 'webp', mime: 'image/webp', aspect: 'cinema' }`；文案复位 `⬇ 导出 WebP · 2.35:1` → **2× + JPG**：`4` → 2×、`5` → JPG 后倍率按钮 2× gold + 格式按钮 JPG gold、导出 `⬇ 导出 JPG · 2.35:1 · 2×`、title 含 `2×` 与 `JPG`、水印以 ` · SS 2× · JPG` 结尾；导出 `earthgame-gallery-docking-collar-studio-az0-2x.jpg` **JPEG 魔数 FF D8 FF**、**308,010 B**、耗时 14.3 s、`last = { w: 3200, h: 1362, scale: 2, format: 'jpeg', mime: 'image/jpeg', aspect: 'cinema' }`；导出后像素比恢复 1 / 画布 1600×900 → **wide + 2× + WebP**：`5` → WebP、`2` → 16:9 全幅（遮幅 0/0、导出 `⬇ 导出 WebP · 16:9 · 2×`、水印 ` · SS 2× · WebP`）；导出 `earthgame-gallery-docking-collar-studio-az0-wide-2x.webp` **RIFF/WEBP**、**219,100 B**、耗时 6.7 s、`last = { w: 3200, h: 1800, aspect: 'wide', scale: 2, format: 'webp', mime: 'image/webp' }`；像素比 1 / 画布 1600×900 → **深链特写组合** `?view=gallery&asset=he3-cryo-tank&closeup=1&light=noir&lightAz=30&wb=4500&shaper=warm&shaperTemp=6500&shaperPower=120&accent=150&accentTemp=5000&accentAz=45&shadowSoft=800&shadowContact=100&photo=1&photoScale=2&photoFormat=webp&capture=1&nolock=1`：格式 WebP gold + 倍率 2× gold、导出 `⬇ 导出 WebP · 2.35:1 · 2×`；水印以 `· ACCENT 150% 5000K AZ+45° · SHADOW 800% · CONTACT 100% · SS 2× · WebP` 结尾；`__galleryWb=4500`、`accent=150` / `accentTemp=5000` / `accentAz=45`、`shadowSoft=800` / `shadowContact=100`；`gal-accent` 回归（`#ffdeb0` / i=27 / 世界 `[-0.790, 6.4, 5.375]` = `accentWorld(2, 45)` / owner `he3-cryo-tank` / 唯一）；光锥 `#8fe3ff` opacity 0.1998 ∈ [0.76, 1.0]×0.225、锚定展品顶部 `(0, 4.6, 5.5)`；特写居中（距展品 5.519 m、投影 `(800, 450)`）；导出 `earthgame-gallery-he3-cryo-tank-noir-azp30-2x.webp` **RIFF/WEBP**、**219,990 B**、耗时 7.4 s、`last = { w: 3200, h: 1362, scale: 2, format: 'webp', mime: 'image/webp', aspect: 'cinema' }` → **深链归一与容错**：`?photoFormat=jpg` → `jpeg`（按钮 JPG gold、导出 `⬇ 导出 JPG · 2.35:1`、水印 ` · JPG`）；`?photoFormat=JPEG` → `jpeg`；`?photoFormat=xyz` → `png`（复原，导出 PNG、无水印后缀）；`?photoFormat=webp` → `webp` → **离馆清理**：`?view=gallery&photo=1&photoScale=2&photoFormat=webp`（探针 `webp` / 2）→ `ESC` 只退拍照（`photo=false`、倍率仍 2×、格式仍 `webp`、按钮不渲染）→ 点「✦ NASA 资产」切走后 `__galleryPhotoFormat` / `__galleryPhotoScale` / `__galleryPhoto` 探针 `undefined`、无 `gallery-photo-format` / `gallery-photo-scale`、场景无 `gal-key` / `gal-top` / `gallery-exhibit-docking-collar` 残留、相机 FOV 保持 50°（±0.2）、像素比 1 → **Pillow 复核 6 个导出成片**（`.tmp/ay-verify-images.py`）：`cinema.png` = PNG 1600×681 RGBA / 579,418 B；`cinema.jpg` = JPEG 1600×681 RGB / 115,360 B；`cinema.webp` = WEBP 1600×681 RGB / 76,168 B；`cinema-2x.jpg` = JPEG 3200×1362 RGB / 308,010 B；`wide-2x.webp` = WEBP 3200×1800 RGB / 219,100 B；`he3-cryo-tank-noir-cinema-2x.webp` = WEBP 3200×1362 RGB / 219,990 B → 控制台 0 error。
- **截图与成片（`screenshots/ay-format/`，截图 1600×900 JPEG q86；成片 PNG / JPG / WebP；平均亮度 / 对比度 / R/B 通道比 / 拉普拉斯清晰度 Pillow）**：`00-photo-bar-png.jpg`（拍照默认 PNG · 2.35:1 · 底栏 9 按钮（含「◫ 格式 PNG」）全部可见，121,540 B）、`01-photo-bar-jpg.jpg`（点格式按钮切到 JPG · 格式按钮 gold · 导出 `⬇ 导出 JPG · 2.35:1` · 水印 ` · JPG`，122,993 B）、`02-photo-closeup-noir-webp.jpg`（深链特写 · 冷峻 · 白平衡 4500K · 聚光 150% 5000K AZ+45° · 柔化 800% · 接触 100% · 拍照 2× + WebP 态，139,861 B）、`export-docking-collar-studio-cinema.png`（PNG 1× 成片 1600×681，579,418 B）、`export-docking-collar-studio-cinema.jpg`（JPG 1× 成片 1600×681，115,360 B）、`export-docking-collar-studio-cinema.webp`（WebP 1× 成片 1600×681，76,168 B）、`export-docking-collar-studio-cinema-2x.jpg`（JPG 2× 成片 3200×1362，308,010 B）、`export-docking-collar-studio-wide-2x.webp`（WebP 16:9 2× 成片 3200×1800，219,100 B）、`export-he3-cryo-tank-noir-cinema-2x.webp`（特写 WebP 2× 成片 3200×1362，219,990 B）、`03-format-size-compare.jpg`（同一取景三格式并排 PNG / JPG / WebP + 文件体积条，179,709 B）、`report.json`（14 项检查明细 + 快照 + Pillow 复核）、`shot-stats.json`（成片统计）。
- **已知视觉局限**：JPG / WebP 质量固定 0.92（不提供可调质量滑块 / 无损 WebP）；导出仍为单张（无连拍、无 4× / 8× 倍率、无透明底 alpha 输出、无 HEIC / AVIF）；JPG / WebP 没有 alpha 通道（成片为 RGB；PNG 为 RGBA，画布 alpha 全不透明）；三张同画幅 1× 成片拍摄于不同时刻（选中展品持续自转），字节数可直接比较，逐像素 PSNR 不具可比性故未计算；SwiftShader 无头下同画幅 1× 导出 PNG 5.2 s / JPG 5.6 s / WebP 4.5 s、2× 导出 6.7–14.3 s，真机 GPU 为百毫秒级；`toBlob` 在浏览器 `download` 事件之后异步落盘 `__galleryPhotoLast`（脚本需等探针再断言）；`photoExporting` 期间导出按钮禁用防重入（与阶段 AX 相同）。
- **回归 / 门禁**：`npm run build` 0 错（`tsc -b && vite build`）；`npm run lint` 0 error（80 warning 既有）；`npx vitest run` **27 文件 385 通过**（galleryPhoto 24 → 32，新增 8 条 AY）；`npm run check:gallery-player` **12/12 PASS**；`check-luna-exhibits.mjs` **5/5 PASS**；`capture.mjs gallery` ok / errors=0 / warnings=0 → `visual:baseline` 重写 16 张（非拍照态未改 UI：gallery dHash 仍 `9693134bd4707030`，仅统计微抖动 luma 25.05 → 25.32 / contrast 29.77 → 29.85 / saturation 39.29 → 39.33，`baseline-hashes.json` 已还原 HEAD 不入 AY 提交）→ `visual:diff` **16/16 通过**；阶段 AH 16/16、AI 13/13、AJ 11/11、AK 11/11、AL 10/10、AM 11/11、AN 10/10、AO 11/11、AP 14/14、AQ 15/15、AR 15/15、AS 15/15、AT 14/14、AU 14/14、AV 13/13、AW 13/13、AX 12/12、AY **14/14** 全部 PASS。26 步门禁链（`.tmp/run-ay-gates.ps1`，07:38:18 → 08:33:28 约 55 分钟）全部 exit=0；AY 无头脚本在门禁链内一次通过（14 项含 Pillow 复核 6 个导出成片的真实格式与像素尺寸：PNG 1600×681 / JPEG 1600×681 / WEBP 1600×681 / JPEG 3200×1362 / WEBP 3200×1800 / WEBP 3200×1362）。
- **范围**：改动 `src/ui/galleryPhoto.ts`、`src/ui/GalleryUI.tsx`、`src/App.tsx`、`src/ui/__tests__/galleryPhoto.test.ts`、`docs/showcase/README.md`、`docs/REFACTOR-STATUS.md`；未改 `src/three/*` / GLB / 贴图 / 月面实景 / 游戏逻辑 / 依赖；非拍照态画面与面板无变化（视觉基线 gallery 不随 AY 改动）。工作树另有一处与本阶段无关的既有未提交改动 `src/ui/GalleryFilmPlayer.tsx`（`text-[Npx]` → `text-xs`），不纳入 AY 提交。
- **复现命令**：

```powershell
node .tmp/gallery-format-ay.mjs                              # 14 项无头验收 + 3 张截图 + 6 个导出成片 + Pillow 复核（约 4 分钟；依赖 .tmp/ay-verify-images.py）
python .tmp/ay-compare.py                                    # 三格式并排体积对比图 03-format-size-compare.jpg + shot-stats.json
node .tmp/gallery-photo-ax.mjs                               # 阶段 AX 回归（12 项）
node .tmp/gallery-shadow-aw.mjs                              # 阶段 AW 回归（13 项）
node .tmp/gallery-accent-av.mjs                              # 阶段 AV 回归（13 项）
node .tmp/gallery-accent-au.mjs                              # 阶段 AU 回归（14 项）
node .tmp/gallery-wb-at.mjs                                  # 阶段 AT 回归（14 项）
node .tmp/gallery-shaper-dist-as.mjs                         # 阶段 AS 回归（15 项）
node .tmp/gallery-shaper-elev-ar.mjs                         # 阶段 AR 回归（15 项）
node .tmp/gallery-shaper-aq.mjs                              # 阶段 AQ 回归（15 项）
node .tmp/gallery-dof-ap.mjs                                 # 阶段 AP 回归（14 项）
node .tmp/gallery-fov-ao.mjs; node .tmp/gallery-key-az-an.mjs # 阶段 AO / AN 回归（11 / 10 项）
node .tmp/gallery-exposure-am.mjs; node .tmp/gallery-key-elev-al.mjs  # 阶段 AM / AL 回归（11 / 10 项）
node .tmp/gallery-light-ah.mjs; node .tmp/gallery-light-ai.mjs       # 阶段 AH / AI 回归（16 / 13 项）
node .tmp/gallery-photo-aj.mjs; node .tmp/gallery-photo-ak.mjs       # 阶段 AJ / AK 回归（各 11 项）
node scripts/visual/capture.mjs gallery; npm run visual:baseline; npm run visual:diff
npm run check:gallery-player; node scripts/visual/check-luna-exhibits.mjs
```

## 月面基地 · 阶段 AZ：总平面重规划「一核 · 一环 · 四向管廊 · 七区 + 两预留」（2026-12-20）

**一句话结论**：把月面基地从「四区货架排布 + 散件随手摆」重排为一份读得懂、走得通、算得清的总平面——场坪中心 (0,-6) 不动，r=40 环道（南侧绕开 SDF 作业坑）+ 4 根十字干管 + 3 条居住区连廊 + 8 根灯柱 + 7 个功能区 + 2 个预留带；所有坐标收口到 `src/three/lunaBaseLayout.ts` 单一真相源，`validateLayout` 0 告警，单测 20 条 / 全仓 405 条通过，视觉基线 luna 重建后 16/16 通过。规划全文见 `docs/月面基地总平面规划-v1.md`。

| 入口 / 改动 | 语义 | 说明 |
| --- | --- | --- |
| `docs/月面基地总平面规划-v1.md`（新） | 规划文档：§1 现状 12 条不合理点 / §2 六条规划原则 / §3 总图数据（§3.1 核心 · §3.2 七区+三预留 · §3.3 19 件资产 at · §3.4 散件/展品/采矿/前哨 · §3.5 管廊 · §3.6 连廊 · §3.7 引导信标 · §3.8 小地图色板）/ §4 验收判据 / §5 实施清单 | 本阶段唯一「为什么这样排」的说明 |
| `src/three/lunaBaseLayout.ts`（重写） | 总平面单一真相源：`LUNA_ZONES`（10 项：comms / launch / habitat / archive / industry / dig / apron / mining / perimeter / env）、`LUNA_TERRAIN_HALF = 110`、`LUNA_HUB`（center (0,-6) · padR 27.5 · bermR 35 · ringR 40 · ringHalf 3 · clearR 46）、`LUNA_RING_DETOUR`（x=22 · z=67 · corner=6）、`LUNA_RING_LANES = [38.5, 41.5]`、`LUNA_PIPES`（P1-N / P2-E / P3-SE / P4-W）、`LUNA_LANDMARKS`、`LUNA_MINING`、`LUNA_OUTPOSTS`（3 座）、`LUNA_EXHIBIT_SPOTS`（5 件） | `BASE_ASSETS` 19 件全部手排 `at`（`packZone` 仅作缺 at 兜底）；`filmScale` 的 isSkyline 加入 comms（深空天线不缩） |
| 同上（纯函数） | `distToHub(x,z)`、`rectDistToPoint(rect,x,z)`、`lunaRingPath(radius)`（闭环折线；半径 < dx+0.5 钳制；aW → 2π+aE 经东竖段→SE 圆角→南横段→SW 圆角→西竖段）、`lunaRingCenterline(maxSeg=4)`（`Math.ceil` 加密）、`lunaPipePiers()`、`lunaLooseBoxes()`、`validateLayout()`（新增 out-of-terrain / hub-clearance / dig-blocked 三类告警）、`validateLandmarks()`、`publishLayoutDebug()`（`window.__lunaLayout`） | 所有坐标均可被单测与无头探针复算 |
| `src/three/__tests__/lunaBaseLayout.test.ts`（新） | 20 条：分区（收在 ±110 / 互不重叠 / 不压内建区 / 作业区=SDF 真实边界 / 档案馆包住高模档案馆）· 19 件摆位与校验（全手排 at 且 0 告警 / 区内 / 不越地形 / 不压作业坑 / 两两不重叠 / filmScale 口径 / validateLayout 能抓三类反例）· 环道三条轨迹（闭环含绕行段 / 小半径钳制 / 38.5·41.5·40 不压坑不进场坪不穿区不贴资产 / 中心线相邻点 ≤ 4m）· 管廊/连廊/灯柱/警示环 · 展品/采矿/前哨/绕行参数自洽 | `npx vitest run` **28 文件 405 通过**（新增 1 文件 20 条） |
| `src/three/lunaRibbon.ts`（新） | 贴地断面带工具：`densifyPolyline`、`laneWearShade`、`buildRibbonGeometry(points, heightAt, { halfWidth, offset?, yOffset, closed?, maxSeg=2, cols?, wear? })`（绕序 (a,b,d,a,d,c2)、法线 +Y；wear 时 cols ≥ 6 用顶点色画双车道轮迹） | 环道 / 运矿公路共用 |
| `src/three/LunaRingRoad.tsx`（新） | 一环路面：`CENTERLINE = lunaRingCenterline(2)`；路面 ribbon（halfWidth 3 · yOffset 0.075 · wear · polygonOffset -2）+ 内外路缘亮线（offset ±(3−0.3) · halfWidth 0.09 · yOffset 0.105 · `brightColor('#ffb44a',1.15)` · opacity 0.5）+ 中央虚线（4.4m 间距 · 2.0 长 · 0.22 宽 · `atan2(dx,dz)` 对齐 · y+0.11）；group `luna-ring-road`，全部 `raycast={() => null}` | 只读 `lunaBaseLayout`，不持有坐标常量 |
| `src/three/TransportVehicle.tsx` | 新增 `path?: [number,number][]`、`pathSpeed = 3.6`；`useMemo` 弧长表按弧长匀速取段插值；车头朝向 `heading = Math.atan2(-dz, dx)`（圆环模式也改为朝行驶方向）；轮速 `spin = -(travel)/WHEEL_R` | 月面环道上 4 辆车（内道 38.5 ×2 · 外道 41.5 ×2，phase 0 / π / π/2 / 3π/2，3.6 / 4.2 m/s） |
| `src/three/LunaScene.tsx` | 模块级 `RING_LANE_INNER = lunaRingPath(38.5)`、`RING_LANE_OUTER = lunaRingPath(41.5)`；Suspense 内挂 `<LunaRingRoad />` 与 4 辆 `TransportVehicle path=…` | 环道与车流同源 |
| `src/three/LunaMiningDistrict.tsx` | RIGS / PROCESSORS / CARRIER_PATH / ROAD_LINE 全部改读 `LUNA_MINING`；`HaulRoad` 改 ribbon（halfWidth 2.6 · yOffset 0.07 · wear · open）+ 虚线每 2.2m 一条（0.9 长 · 0.22 宽）；删除 `mergedRods` | 矿场整体收回 mining 区（x 46..104 / z 54..104），不再越出 ±110 |
| `src/three/LunaBaseExternal.tsx` | 三簇聚落 → `LUNA_OUTPOSTS.map`（FarCull center=o.at · name `luna-${o.id}`）；连廊统一 r=0.85 / `#7fe9ff` 且端点读 `LUNA_LANDMARKS.corridors`；管线按 `LUNA_PIPES` 每 4m 分段贴地（y = heightAt + 0.35）；支撑墩用 `lunaPipePiers()`（y = heightAt + 0.3 · s [0.45,0.6,0.45]）；GlowRing 包进 `<group position={[0,0,-6]}>`；灯柱 8 根读 `LUNA_LANDMARKS.lightPoles`（前 4 根带 `light`） | 管线不再穿储罐 / 冶炼塔；警示环比场坪中心对齐 |
| `src/three/LunaGalleryExhibits.tsx` | 5 件展品 position / padRadius 读 `LUNA_EXHIBIT_SPOTS`：nav-beacon [30,78] r2.3 · docking-collar [-29.5,95] r3.3（整备区）· engine-nozzle [50,-13.5] r3.7 · he3-cryo-tank [50,-23] r3.1（工业区）· habitat-module [27,-78] r6.0（居住区）；label 追加「· 地勤整备区 / 工业加工区 / 生活居住区」 | nav-beacon 不再落在 digSite 可挖体内 |
| `src/three/LunaScatter.tsx` | 删除按整区清空的 `CLEAR_ZONES`；改 `useMemo` 生成 clearRects（`layoutLunaBase()` placed rect + `lunaLooseBoxes()` 外扩 1.5）+ `distToHub < clearR + 2` 净距圈 + 绕行走廊 `|x| ≤ dx+ringHalf+1 && z ∈ [30, zDet+ringHalf+1]`；保留 dig / spawn / rocket / 内建区 `|x|<30 && |z+6|<24` / OUTER 106² | 散件自动避让所有手排资产与环道；实测 scatter 210 件（尝试 857 · slope 48 · distance 56 · excluded 543 · 3.6ms） |
| `src/three/lunaBaseProps.tsx` · `src/three/luna/ModuleProxy.tsx` | `LunaModulesCluster` 与 `ModuleProxy` 的 y 改 `playerGroundLuna`（外圈地形用内圈 `heightAt` 会悬空）；G9 机甲 / 维修臂 rotY 由 `LUNA_LANDMARKS` 推算（机甲朝 rocket · 臂朝 g9MechWalker） | 修掉「三簇聚落在细地形外悬空」 |
| `src/three/MissionGuideMarker.tsx` | GUIDE_SPOTS 重排：能源区以 (-12,20) 为基准（zone `'环道西南'`）· 工业区 (30,13) · 居住区 (-2,-27) · 巨构区 (16,38)（zone `'地勤整备区'`）· 极区冰钻 (22,39) 不变 | 信标不再落进资产占位 |
| `src/ui/interactCatalog.ts` | G9 / G10 / 六足 / 重型运输车 / 发动机管道组件 / 太空电梯轿厢的 category / description 改为新分区名（地勤整备区 · 工业加工区西南 等） | E 键交互目录文案同步 |
| `src/ui/LunaMinimap.tsx` | `ZONE_STYLE` 扩到 8 项（测控区 / 发射区 / 居住区 / 工业区 / 作业坑 / 整备区 / 采矿区；archive label 置空，让「◈ 高模档案馆」按钮自带文字不叠字）；分区标签缩为 `left-0.5 top-0.5 text-[9px] tracking-[0.04em]`、去 translate 居中；地标图标 10px / 标签 9px、archive `◈` 11px；SVG 叠一环路径 `RING_SVG_PATH`（viewBox 400 → 非缩放描边 gold 0.55 · 1.2px） | 修掉小地图分区名与地标文字重叠 + 补画环道 |
| `scripts/visual/check-luna-exhibits.mjs` | EXPECTED 增 `away`（nav [40,96] / collar [-12,96] / nozzle [44,-6] / tank [44,-34] / habitat [2,-60]）；VIEWS 改：01 stand [23.5,72.5]→look [30,78] pitch .12 · 02 stand [-19.5,88]→look [-29.5,95] .04 · 03 stand [58.5,-9.5]→look [50,-13.5] .08 · 04 stand [57.5,-17]→look [50,-23] .06 · 05 stand [16,-70]→look [27,-78] .16 | 5 件展品机位跟随新展位 |
| `scripts/visual/baseline-hashes.json` | 仅 `luna` 一条更新：dhash `11ba9ad8ebcd4cf8` → `113890d8d8c9703c`，luma 45.44 → 28.64 / contrast 39.64 → 31.34 / saturation 40.49 → 49.81（gallery 的统计抖动已还原 HEAD，不入本次提交） | 布局大改，luna 基线必须重建 |
| DEV 探针 | `window.__lunaLayout = { placed, warnings, zones, landmarks, hub, pipes, piers, ringPath }`（`publishLayoutDebug()` 写入）；`__lunaScatter` 仍可用 | `piers` 实测 10 枚：`[0,-62.75] [0,-56.1] [0,-36.15] [31.35,-6] [27,61.63] [27,55.25] [27,48.88] [27,42.5] [27,36.13] [-35.33,-6]` |

**改造前后（12 条问题 → 处置）**

| # | 改造前 | 改造后 |
| --- | --- | --- |
| 1 | 采矿区 x≤129 越出细地形 ±110 | 收回 `mining` 区 x 46..104 / z 54..104，公路 x=64 南北向（bay [64,92] → mid [64,78] → storage [64,64]），4 台 rig + 2 台 processors 全在区内 |
| 2 | 三簇聚落 (-130,40)/(-120,80)/(110,-160) 不在任何区且在细地形外悬空 | `LUNA_OUTPOSTS`：nw [-134,-66] / ne [132,-134] / se [136,76]（perimeter 带内），y 全改 `playerGroundLuna` 贴地 |
| 3 | 两只 70m 天线 (-125,-40)/(-40,-152) 在 ±110 外 | 迁入 `comms` 区：com-dish-a [-75,-73] 58×58 · com-dish-b [-75,4] 54×54，filmScale 不缩 |
| 4 | 主东西向管线 z=-42 从 x=-52 拉到 110，横穿储罐群脚下与冶炼塔 | 改为「四向干管沿十字轴」：P1-N 北向 / P2-E 东向 / P3-SE 东南向 / P4-W 西向；支撑墩 `lunaPipePiers()` 避开 berm/环道/资产 |
| 5 | VAB 在工业区东北 (82,48)、发射区在西南 → 总装→发射动线不存在 | VAB [-88,60] 迁入 `launch` 区，与土星五号 [-94,90] / 平台 [-79,91] / 航天飞机 [-54,57] / 龙门架 [-54,87.5] 同区同轴 |
| 6 | 四区矩形互相重叠 / 越界 | `LUNA_ZONES` 重划为 10 项互不重叠矩形（见 §3.2），单测断言「互不重叠、不压内建区、收在 ±110」 |
| 7 | 三条连廊挤在 z=-42，第 4 条终点无建筑 | 3 条连廊只留居住区内（[-21,-76.4]→[-21,-68.6] · [9,-70.4]→[12,-68.6] · [18,-88.4]→[18,-68.6]），端点贴舱体 |
| 8 | 引导信标 2 处落在资产占位内 | GUIDE_SPOTS 重排到空地：(-12,20) / (30,13) / (-2,-27) / (16,38) / (22,39) |
| 9 | 运输车环 r34/38 绕 (0,0)，且穿过 SDF 可挖块 | r=40 / 车道 38.5·41.5，圆心 (0,-6)，南侧绕行 x=±22 · z=67（圆角 6），4 辆车沿弧长匀速 |
| 10 | 警示光环圆心 (0,0) 与场坪中心错位 6m | `GlowRing` 包 `<group position={[0,0,-6]}>`，半径 35.5 与 `hub-clearance` 校验一致 |
| 11 | nav-beacon 展品 (13.5,22.5) 落在 digSite 内 | 5 件展品迁到 `LUNA_EXHIBIT_SPOTS`（整备区 2 / 工业区 2 / 居住区 1） |
| 12 | 缺能源 / 采矿 / 整备 / 测控分区语义；小地图只画 3 区 | `LUNA_ZONES` 7 功能区 + 2 预留；小地图 8 项色块 + 环道 SVG + 标签重排 |

**验收（全部通过）**

| 门禁 | 结果 |
| --- | --- |
| `npm run build` | 通过（`tsc -b && vite build`，0 报错） |
| `npm run lint` | 0 error（80 warning 既有） |
| `npx vitest run` | **28 文件 405 通过**（`lunaBaseLayout.test.ts` 20 条新） |
| `node scripts/visual/check-luna-exhibits.mjs` | **5/5 ALL PASS**，控制台 0 error；5 件展品 onReady（网格 20 / 25 / 19 / 18 / 24）· 圆形碰撞中心 blocked / 显式空地 free 全 1/0 |
| `node scripts/visual/capture.mjs luna` | ok · shots=1 · errors=0 · warnings=0（61.3s）→ `screenshots/visual/luna.jpg` |
| `npm run visual:baseline` → `npm run visual:diff` | 基线重写 16 张 → **16/16 通过**，失败 0（luna dhash 0 / L+0.0% C+0.0% S+0.0%） |
| `.tmp/az-after.mjs`（after 俯瞰 + 探针） | `layout warnings 0` · `placed 19` · `scatter { total: 210, attempted: 857, rejectedSlope: 48, rejectedDistance: 56, rejectedExcluded: 543, ms: 3.6 }` · `errors 0` |

**截图（1600×900 JPEG）**

| 目录 | 文件 | 说明 |
| --- | --- | --- |
| `screenshots/az-before/`（10） | `00-top.jpg` · `00-top-annotated.jpg` · `01-oblique-south.jpg` · `02-oblique-north.jpg` · `03-oblique-east.jpg` · `04-oblique-west.jpg` · `05-low-habitat.jpg` · `06-low-industry.jpg` · `07-low-mining.jpg` · `layout.json` | 改造前留档（含标注图） |
| `screenshots/az-after/`（10） | `00-top.jpg` · `01-oblique-south.jpg` · `02-oblique-north.jpg` · `03-oblique-east.jpg` · `04-oblique-west.jpg` · `05-low-apron.jpg` · `06-low-habitat.jpg` · `07-low-industry.jpg` · `08-low-mining.jpg` · `layout.json` | 改造后俯瞰四方 + 整备 / 居住 / 工业 / 采矿低机位 |
| `screenshots/luna-exhibits/`（7） | `00-spawn.jpg` · `01-nav-beacon.jpg` · `02-docking-collar.jpg` · `03-engine-nozzle.jpg` · `04-he3-cryo-tank.jpg` · `05-habitat-module.jpg` · `report.json` | 展品验收（含含 HUD 的出生点截图，可裁小地图复核） |

**范围 / 已知局限**

- 改动：`docs/月面基地总平面规划-v1.md`（新）、`src/three/lunaBaseLayout.ts`、`src/three/lunaRibbon.ts`（新）、`src/three/LunaRingRoad.tsx`（新）、`src/three/__tests__/lunaBaseLayout.test.ts`（新）、`src/three/LunaBaseExternal.tsx`、`src/three/LunaGalleryExhibits.tsx`、`src/three/LunaMiningDistrict.tsx`、`src/three/LunaScatter.tsx`、`src/three/LunaScene.tsx`、`src/three/MissionGuideMarker.tsx`、`src/three/TransportVehicle.tsx`、`src/three/luna/ModuleProxy.tsx`、`src/three/lunaBaseProps.tsx`、`src/ui/LunaMinimap.tsx`、`src/ui/interactCatalog.ts`、`scripts/visual/check-luna-exhibits.mjs`、`scripts/visual/baseline-hashes.json`、`docs/REFACTOR-STATUS.md`。
- 未改：游戏逻辑 / GLB / 贴图 / 建筑数值 `src/game/constants.ts` / 建造与挖掘逻辑 / 展示馆（gallery）。
- 已知局限：环道南侧绕行段与整备区北缘（z=64）相邻，车辆与整备区展品最近约 4m（单测按「不进整备区矩形」口径放行）；高模档案馆地标文字仍略宽于盒宽（9px 字号可读性优先）；散件总数为确定性 210 件（未随区扩大而增配）；小地图 400m 视野内中心 34m 地标簇仍较密（5 个地标做了 17×11 的标签避让）。
- 工作树另有一处与本阶段无关的既有未提交改动 `src/ui/GalleryFilmPlayer.tsx`（`text-[Npx]` → `text-xs`），不纳入 AZ 提交。
- **复现命令**：

```powershell
npm run build; npm run lint; npx vitest run
node scripts/visual/check-luna-exhibits.mjs
node scripts/visual/capture.mjs luna; npm run visual:baseline; npm run visual:diff
node .tmp/az-after.mjs          # after 俯瞰 9 张 + layout.json + 探针（warnings 0 / placed 19 / scatter 210 / errors 0）
```

---

## 月面基地 · 阶段 BA：玩家视角试玩（第一人称 WALK + HUD）· 问题修复与视觉基线稳定化（2026-12-20）

**起因**：用户要求「进行测试 从玩家角度考虑体验和视觉效果」。用无头 Edge（Playwright · SwiftShader）真实点击「开始远征」进入月面，`enterWalk()` 切第一人称后按 16 个机位实拍（1600×900 JPEG，保留 HUD），并对 6 个资产做碰撞 / 贴地探针；随后按「玩家可见问题优先」修复并回归。

**试玩基线（BA-1）**：脚本 `.tmp/az-playtest.mjs` → `screenshots/az-playtest/` 17 张（`00-first-walk` … `16-dig-site-edge`）+ `report.json`，`errors 0`。修复前整套截图留档 `screenshots/az-ba-before/`。
- 出生点 `pos [4.5,1.208,17.8]` · `cameraMode WALK` · `playerMode true`；HUD 正常：顶部「行走 WALK」chip · 中下操作提示条 · 左下 SHIP BEARING 面板（`24.4m 右侧 · 登月火箭`）· 右下「返回俯瞰 · V」；小地图默认关闭（Tab 开）。
- 碰撞探针：`dishA / smelterA / miningStorage / vab / saturnV / corridor` 全部 `registry:true`（大资产与连廊有圆形碰撞）；`rocket:true`（登月火箭专用碰撞）；`ringRoad / digSite` 为 `false`（环道 / 作业坑可自由行走，符合预期）。
- 贴地探针 `h == top`：ringSouth 0.31 · ringEast −0.16 · detour −0.55 · apron 0.40 · habitat −0.35。
- 正向镜头：`04-ring-detour-corner`（环道绕行弯：路缘黄线 + 白虚线 + 电梯轿厢 / 灯柱 / 机甲 / 重型车 + 带墩管廊）、`05-ring-east-lane`、`00-first-walk`、`15-edge-approach`、`11-industry-wide`、`02-spawn-look-west`（两只 70m 碟形天线仰视）。
- 注：FPS 读数（0.9–1.2）是 SwiftShader 软件渲染数值，只作相对参考，不代表真机性能。

**问题 → 修复（BA-2）**

| # | 玩家可见问题（试玩截图） | 根因 | 修复 |
| --- | --- | --- | --- |
| 1 | **引导光柱像实心米色方尖碑**：`03-ring-south-west` 里占屏约 1/3 并挡视野，`15-edge-approach` 远处也是不透明硬边柱 | `MissionGuideMarker` 圆柱 `meshBasicMaterial` + `AdditiveBlending` 0.25 + `DoubleSide`：前后两层在屏幕上线性叠加成均匀实体，筒口又硬切 | 改成 fresnel 软边 `ShaderMaterial`（`COLUMN_VERT` / `COLUMN_FRAG`）：`rim = (1 − |N·V|)^2.2` 让正对镜头的面近透明、只见轮廓亮边；垂直包络底部 12% 淡入、42% 之后淡出到顶 → 上端自然消散；呼吸闪烁改由 uniform `uOpacity`（0.9 × 曲线）驱动；`useMemo` 建一次材质 + 卸载 `dispose()`；分段 32、仍 `depthWrite:false` / `AdditiveBlending` | 
| 2 | **展品验收 / 展示机位 05 被连廊挡住前景约 40%**（`screenshots/luna-exhibits/05-habitat-module.jpg` 与 `10-habitat-exhibit.jpg` 均为连廊黑盒） | `check-luna-exhibits.mjs` VIEW 05 `stand [16,-70] → look [27,-78]` 正好贴在居住区连廊 #3（x=18, z −88.4…−68.6）西侧 2m | 机位改东南侧 `stand [33.5,-70.5] → look [27,-78], pitch 0.05`（站在居住区与档案馆之间的空地，朝西南看展台正面受光面）；`EXPECTED` 与其余 4 个机位不动；重拍后红色居住舱 + 3 个舷窗 + 基座 + 展台环完整入画 |
| 3 | **低太阳角下朝北的面几乎全黑**：`07-apron-machines`（机甲 / 机械臂剪影）、`08-apron-collar`、`09-habitat-look`（基地站圆柱）、`10-habitat-exhibit`、`12-mining-haul`、`14-launch-zone`（VAB / 土星五号 / 龙门架暗红糊） | `LunaScene` SunRig 月昼 `fill 0.13` / `hemi 0.21` 偏弱，`LunaBaseExternal` 北侧补光 `dirB 0.2` 偏弱 | 月昼 `fill 0.13 → 0.19`、`hemi 0.21 → 0.24`（月夜分支仍 0.04 / 0.045）；`LunaBaseExternal dirB 0.2 → 0.26`；只抬背光面，太阳主光强度公式不动；重拍后 `14` 的 USA 旗标 / VAB 板缝 / 龙门架、`09` 的基地站圆筒与红色居住舱、`10` 的居住舱玻璃反光皆可读 |
| 4 | **运矿卡车是纯白盒子**（`12-mining-haul` 中在轮斗挖掘机 / 储运站旁像占位白模） | `src/three/models/MiningHauler.tsx` 原只有底盘 + 驾驶室 + 6 轮 + 3 个灯 + 天线 | 重写为带工业细节的 ~70 mesh 低面数模型：双色涂装（浅灰 `#c6ccd3` + 深色腰带 `#8e969f`）、侧腰警示带 ×2、侧窗 + 后倾风挡 + 雨眉、风挡后视镜 ×2、防滚架（4 立柱 + 2 纵梁 + 3 横梁）、车顶工作灯条 + 琥珀信标、前大灯带灯罩 ×2、尾灯 ×2 + 橙色前后保险杠、排气管 ×2、侧梯 3 级、前轮挡泥板、**敞口矿斗**（左右外张挡板 + 前挡板 + 后闸板 + 3 条加强筋）、6 只轮毂盖；材质 `roughness/metalness` 仍无贴图；`rolling / rollSpeed / 局部 +Z 车头 / 矿块挂点 (0, 2.35, −1.55)` 全部不变 |
| 5 | （试玩顺带发现）`visual:diff` 的 `luna` 预设**随进入时刻漂移**：同一份代码连拍两次 luma 差 **+12.7%**、dHash 5 → 误报 `CHANGED` | `capture.mjs` 的 `luna` 预设只是 `sleep(20_000)` 后拍照，月相 / 太阳方位 / 事件面板随真实耗时变化 | `luna` 预设像 `earth` 一样把变量钉死：`setSpeed(0)` 停表 + `phases.luna = 0.5` + 等 3.5s 让太阳方位 / 补光 / 阴影缓存跟随；只改截图脚本，不改游戏；连拍两次 dHash 0、luma −1.0% / contrast −0.0% / saturation +1.3% → `OK` |

**验收（全部通过 · 修复后重跑）**

| 门禁 | 结果 |
| --- | --- |
| `npm run build` | 通过（`tsc -b && vite build`，0 报错） |
| `npm run lint` | 0 error（80 warning 既有，与 BA 无关） |
| `npx vitest run` | **28 文件 405 通过**（无新增 / 删除单测） |
| `node .tmp/az-playtest.mjs`（重拍 17 张） | `shots 17 errors 0` · 出生点 / 碰撞 / 贴地 / HUD 探针与 BA-1 一致（ShaderMaterial 无编译报错） |
| `node scripts/visual/check-luna-exhibits.mjs` | **5/5 ALL PASS**（5 件展品 onReady · 材质名 · 钩子 · 圆形碰撞 blocked/free 全 1/0 · 0 error）；新的 05 机位无遮挡 |
| `node scripts/visual/capture.mjs luna` ×2 | 两次均 `ok · shots=1 · errors=0 · warnings=0`（68s） |
| `npm run visual:baseline` → `npm run visual:diff` | 基线 16 张 → **16/16 通过**，失败 0（luna dhash 0 / L+0.0% / C+0.0% / S+0.0%；gallery 统计抖动已还原 HEAD，不入本次提交） |
| `npm run check:gallery-player` | **12/12 ALL PASS** · 0 error（未动展示馆，回归通过） |

**截图（1600×900 JPEG）**

| 目录 | 文件 | 说明 |
| --- | --- | --- |
| `screenshots/az-ba-before/`（17+1） | `00-first-walk.jpg` … `16-dig-site-edge.jpg` · `report.json` | BA-1 试玩修复前留档（实心光柱 / 05 机位 / 暗背光 / 白盒矿车） |
| `screenshots/az-playtest/`（17+1） | 同上文件名的修复后重拍 | 光柱 fresnel 软边（03 / 15）、背光抬亮（07 / 09 / 10 / 14）、新矿车（12） |
| `screenshots/luna-exhibits/`（7） | `00-spawn.jpg` … `05-habitat-module.jpg` · `report.json` | 05 机位改东南侧后的展品验收重拍 |
| `screenshots/visual/luna.jpg` | — | 钉死 `phases.luna = 0.5` 后的月夜 50% 基线（蓝调泛光灯 + 地平红辉光） |

**范围 / 已知局限**

- 改动：`src/three/MissionGuideMarker.tsx`（fresnel 光柱 shader）、`src/three/LunaScene.tsx`（月昼 fill / hemi）、`src/three/LunaBaseExternal.tsx`（dirB）、`src/three/models/MiningHauler.tsx`（外观重写）、`scripts/visual/check-luna-exhibits.mjs`（VIEW 05）、`scripts/visual/capture.mjs`（luna 预设定相）、`scripts/visual/baseline-hashes.json`（仅 luna 一条：dhash `113890d8d8c9703c → 917093d9d8c94c38`，luma 28.64 → 31.28 / contrast 31.34 → 30.89 / saturation 49.81 → 46.73；月夜 50% 新基线）、`docs/REFACTOR-STATUS.md`。
- 未改：游戏逻辑 / 常量 / 建造与挖掘 / GLB / 贴图 / 展示馆（gallery）。
- 已知局限（试玩记录，未处理）：
  - `07-apron-machines` 机甲 / 维修臂在背光下仍偏暗（剪影可读，正面细节不足）；
  - `09-habitat-look` 画面中央的黑色尖锥是 P1-N 管线（`[0,-69.4]→[0,-29.5]`，r 0.2，无碰撞可穿过），属机位正好站在管线上方的巧合；
  - `12-mining-haul` 天空的斜向硬边暗 / 红分界（sky dome / 地平辉光带）与 `02 / 03` 远处 NW 前哨在远距逆光下泛白，均为远景表现，未改；
  - 「行走模式」常驻提示条（中下）可点击关闭，未判定为缺陷；
  - 矿运卡车仍是纯代码几何（无贴图），细节密度低于 GLB 展品一个量级（受「每帧 6 辆车同屏」预算限制）；
  - `visual:diff` 的 `gallery` 条目每次 `--update` 仍会有 ±0.3 的统计抖动，提交前需还原 HEAD 值（既有约定）。
- 工作树另有一处与本阶段无关的既有未提交改动 `src/ui/GalleryFilmPlayer.tsx`，不纳入 BA 提交。
- **复现命令**：

```powershell
npm run build; npm run lint; npx vitest run
node .tmp/az-playtest.mjs                       # 17 张 WALK+HUD 截图 + report.json
node scripts/visual/check-luna-exhibits.mjs
node scripts/visual/capture.mjs luna; npm run visual:baseline; npm run visual:diff
npm run check:gallery-player
```

---

## 坐火箭过场 · 阶段 BB：登舰 → 切入座舱 → 交会过场「卡顿 + 构图 + HUD 穿帮」修复（2026-12-20）

**起因**：用户反馈「生成的坐火箭等动态画面真实一点连贯一点」。用 GPU 无头 Edge（Playwright · RTX 5060 · ANGLE D3D11）实拍整段过场（`.tmp/bb-rocket.mjs`，每 ~50ms 截一张 + 逐帧记录 `t / dt / ft / gs / progs / calls`），先取修复前基线 `screenshots/bb-rocket-before/`（334 张 + trace），再用灯表 / 材质集合探针逐段定位根因。

**修复前基线（BB-1）**：`BOARDING 0.14 → FLIGHT 1.77 → COCKPIT 12.26 → APPROACH 24.24`；期间 >0.5s 的定格 **8 次**，最长 1.5–5.4s：
- 登舰瞬间 `+84` 个着色器程序现编（0.8–1.77s 定格）；
- 升空后 `+2`（1.3s + 1.28s）、分离后 `+1`（0.5s + 2.0s）；
- 切入座舱 `+21` 个程序（4.6–5.4s 冻结，恰是「座舱移交」段）；
- 进交会 `+7` 个程序（~1s）。

**根因链（全部用探针证实）**

| # | 根因 | 证据 |
| --- | --- | --- |
| 1 | **预热编错变体**：`warmPrograms` 直接 `gl.compileAsync(scene, camera)`，此时 `getRenderTarget() === null` → 编出 `srgb + ACES` 的直出变体；主画面走 PostFX 的 HalfFloat 线性 RT → 运行期查的是 `srgb-linear + NoToneMapping` 变体 → 预热全部白编 | 登舰瞬间 `keySnaps` 里 85 个新 key 全带 `srgb,ACES` 后缀 |
| 2 | **灯数抖动 → cacheKey 全部失配**：three 的 program cacheKey 含 `numDirLights / numPointLights / numHemiLights…`。`EventFX` 的日冕 dir 灯 / 流星雨 point 灯随事件条件挂载（有效灯 4↔5 dir）；`ApproachTarget` 的 2 盏 key/rim + 港区 point 灯挂在 `approachStation` 组内，随 `visible` 显隐（进 COCKPIT 时 4→6 dir、22→23 pt）；进 APPROACH 时 `LunaScene.cloak` 把 surface/far/fx 三个组 `visible=false`，基地补光与事件灯整体被摘出灯表（4 dir / 11 pt） | trace 中 `4,22,…` 与 `5,22,…` 并存；`bb-lights3.mjs` 记录灯变化的祖先链 |
| 3 | **长冻结后阻尼追不上**：`RocketSequence` 各段 `k = 1-exp(-rate·dt)`，`dt` 被冻结拉长到 1–5s 后 `k→1` 直接瞬移（镜头跳切而非平滑追上） | trace 中定格帧前后相机位姿跳变 |
| 4 | **座舱移交 1.25s 飞入白墙**：`LunarRocket` 二级蒙皮要等 `camera.position.length()<1.2` 才隐藏，座舱相机从 `seat+(1.8,0.9,2.2)` 飞入的这段里相机还在二级舱体内部，满屏白墙 | `bb-rocket-before/036-19.0s-ROCKET_COCKPIT.jpg` 一类帧 |
| 5 | **回拉宽景构图失衡**：机位取「发射台 + 二级」角平分线，结果二级只剩 ~50px 贴在画面顶端并压住标题 | before 分离后帧 |
| 6 | **HUD 穿帮**：`CameraModeLayer` 在过场全程仍挂着 WALK 准星、`行走 WALK` 徽标、WASD 提示条、「返回俯瞰」按钮 | before 各帧 |

**修复（BB-2）**

| # | 修复 | 文件 |
| --- | --- | --- |
| 1 | `warmPrograms` 改为先 `setRenderTarget(16×16 HalfFloat RT, depthBuffer:false)` 再 `compileAsync`，finally 还原 `prevTarget`（不再无条件 `setRenderTarget(null)`）；导出签名不变 | `src/three/warmPrograms.ts` |
| 2 | 新增 `hoistLunaCloakLights(root)`：把三个 cloak 组里「当前真正可见（祖先链无 visible=false）」的灯 `keep.attach(light)` 搬进常驻组 `luna-keep-lights`（世界变换不变、refs 仍有效、幂等）；`LunaScene` 三个 cloak group 加 `name` 并插入常驻组 | `src/three/lunaLightKeep.ts`（新）、`src/three/LunaScene.tsx` |
| 3 | `EventFX` 新增常驻 `EventLights`（日冕 dir 灯 + 流星 point 灯，带阻尼衰减），删除原 SolarStormFX / MeteorRainFX 内部的灯元素 | `src/three/EventFX.tsx` |
| 4 | `ApproachTarget` 新增常驻 `approach-light-rig`（key / rim / port 三灯），每帧 `syncRig()` 复制站体变换与强度，`!visible` 时 `muteRig()` 把强度清零；删除站体组与港区结构内的原 3+1 盏灯 | `src/three/rocket/ApproachTarget.tsx` |
| 5 | `LunarRocket`：二级蒙皮隐藏条件改为 `coasting` 即隐藏（不再等相机飞近）；货舱组 `visible = cargoVisible && !coasting` | `src/three/LunarRocket.tsx` |
| 6 | `RocketSequence`：新增 `stall = delta > 0.45`，`kOf(rate) = stall ? 1 : min(0.9, 1-exp(-rate·dt))` 统一四处 lerp / slerp 系数，`setFov` 在 stall 时直接赋目标值；升空段 lookY 改为 `aPad·0.25 + aShip·0.75`、FOV `min(86, max(58, spread+16))`；**回拉段重做为跟踪机位**：`since = ft-(SEP_CLEAR+0.35)`、`D = 30+min(8, since·2.2)`、位 `stage2+(0.70D, −0.34D, 0.70D)`、目标 `stage2+UP·2.6`、`kOf(4.6)`、`setFov(44,3)` | `src/three/RocketSequence.tsx` |
| 7 | `CameraModeLayer`：订阅 `gameState`，在 `ROCKET_BOARDING / FLIGHT / COCKPIT / APPROACH / DOCKING / SCENE_TRANSITION` 一律 `return null` | `src/ui/CameraModeLayer.tsx` |
| 8 | `LaunchPrewarm`：新增「月面 WALK 就绪后」预热门（800 / 2400 / 5200 / 9000 / 13500 ms 各跑一遍 `hoist → warmPrograms → hoist`），登舰 120ms 补编前也先 hoist | `src/three/LaunchPrewarm.tsx` |

**验收（全部通过 · 修复后重跑）**

| 门禁 | 结果 |
| --- | --- |
| `npm run build` | 通过（`tsc -b && vite build`，`✓ built in 7.01s`，0 TS 报错） |
| `npm run lint` | 0 error（80 warning 均为既有） |
| `npx vitest run` | **28 文件 405 通过**（无新增 / 删除单测） |
| `node .tmp/bb-rocket.mjs screenshots/bb-rocket-final`（GPU 无头实拍 349 张 + trace 3450 帧） | **errors 0 · fps 69.3**；状态时间 `BOARDING 0.15 → FLIGHT 1.77 → COCKPIT 12.26 → APPROACH 24.24`；程序总数 `200 → 197 → 200`；**>0.5s 定格全部消除**——全部 >0.12s 的停顿只剩 `0.15 (0.14s)`、`1.77 (0.14s)`、`5.27 (0.20s)`、`6.78 (1.17s, ft 3.98, +1 程序)`、`7.91 (1.13s, ft 5.15, +1 程序)`、`12.26 (0.12s)`。登舰 / 切入座舱 / 交会三段 **0 个新程序** |
| 灯表探针 `node .tmp/bb-lights3.mjs` | 全程有效灯恒为 `7,24,1,2,1,0`（dir / pt / spot / hemi / …）无跳变 |
| 材质探针 `node .tmp/bb-phys.mjs` | 行走 / 飞行两时刻 `MeshPhysicalMaterial` 共 109 个且集合完全相同（无运行期首次实例化） |

**截图（1600×900 JPEG）**

| 目录 | 文件 | 说明 |
| --- | --- | --- |
| `screenshots/bb-rocket-before/`（334 + report） | — | BB-1 修复前基线（逐帧轨迹 + 根因用图） |
| `screenshots/bb-rocket-final/`（349 + report） | — | BB-2 最终版全流程实拍 |
| `bb-rocket-final/020-3.1s-ROCKET_FLIGHT.jpg` | — | 升空段：整箭完整入画（鼻尖在标题下方）、发射台在底、尾焰与基地同框 |
| `bb-rocket-final/040-4.7s-ROCKET_FLIGHT.jpg` | — | ALT 49m 升空：火箭居中、太阳风暴红调、尾焰下喷 |
| `bb-rocket-final/050-7.9s-ROCKET_FLIGHT.jpg` | — | 分离后跟拍：一级（露截断环）在下、二级在上，双段同框 |
| `bb-rocket-final/070-10.2s-ROCKET_FLIGHT.jpg` | — | 回拉跟踪机位：二级居中（y≈300–490）、整流罩清楚、真空尾焰在下、不压标题 |
| `bb-rocket-final/180-18.3s-ROCKET_COCKPIT.jpg` | — | 座舱落座后：舷窗内空间站居中、FLIGHT DATA / VEHICLE 面板正常，无 WALK HUD |
| `bb-rocket-final/270-24.5s-ROCKET_APPROACH.jpg` | — | 交会开始：地球弧线 + 站体 + RANGE / RATE / ETA 面板（场景切换淡入白闪） |
| `bb-rocket-after/143-12.4s-ROCKET_COCKPIT.jpg` · `146-12.6s` | — | 座舱移交途中：白闪 + 敞开的座舱剖视，不再满屏白墙 |

**范围 / 已知局限**

- 改动：`src/three/warmPrograms.ts`、`src/three/lunaLightKeep.ts`（新）、`src/three/LunaScene.tsx`、`src/three/EventFX.tsx`、`src/three/rocket/ApproachTarget.tsx`、`src/three/LunarRocket.tsx`、`src/three/RocketSequence.tsx`、`src/ui/CameraModeLayer.tsx`、`src/three/LaunchPrewarm.tsx`、`docs/REFACTOR-STATUS.md`。
- 未改：游戏逻辑 / 常量 / 建造与挖掘 / GLB / 展示馆（gallery）/ 交会对接逻辑 / 视觉基线文件。
- 已知局限（未处理，记录在案）：
  - **dev 态残留 2 次 ~1.1s 的单程序编译**：ft≈3.98 / 5.15（侧面跟拍开始）首次渲染一个月面基地物理材质变体（`MeshPhysicalMaterial` + 第 7 个 dir 变体），已加 9s / 13.5s 两遍预热仍未能命中；capture 跑该 key 的 point=25、trace-only 跑为 24，原因未确认。**生产构建（无 React StrictMode / 无 HMR 重复挂载）下程序变体路径更短，预期显著变轻，但未单独实测**；不阻塞主流程（每次 ~1.1s，镜头有 `stall` 直赋兜底不会跳切）。
  - 升空段仍为**纯垂直上升**，未加「俯仰程序（pitch-over）」——改动会牵动整箭 rig 旋转与座舱 / 交会姿态耦合，风险高，列为后置项。
  - 交会起始 12 km 站体占满舷窗属设计口径（`approach.ts` 注释 §201），非缺陷。
  - 工作树另有一处与本阶段无关的既有未提交改动 `src/ui/GalleryFilmPlayer.tsx`，不纳入本次提交。
- **复现命令**：

```powershell
npm run build; npm run lint; npx vitest run
node .tmp/bb-rocket.mjs screenshots/bb-rocket-final   # 349 张 + trace；--trace-only 只录轨迹不截图
node .tmp/bb-lights3.mjs                               # 灯表变化探针（期望恒 7,24,1,2,1,0）
node .tmp/bb-phys.mjs                                  # 材质集合探针（期望 109 个且相同）
```

---

## 坐火箭过场 · 阶段 BC：残留 2 次 ~1.1s 编译卡顿根除（VAB 脏导出透射剥离 + 透射 BackSide 变体预热）（2026-12-20）

**起因**：BB 复测只剩 2 次 ~1.1s 单程序编译卡顿（`t≈5.61 dt 1.167s` 与 `t≈6.78 dt 1.135s`，均在 ROCKET_FLIGHT 段，程序 198→199→200）。本轮用「运行时程序反查 + three r186 源码 + GLB 资产」三方互证定位到发射区 **VAB（垂直总装厂房）** 的脏导出透射材质，并根除。

**根因链（探针 + 源码 + 资产互证）**

| # | 发现 | 证据 |
| --- | --- | --- |
| 1 | 两次卡顿新增的程序 key 均为 `physical,STANDARD,…,c5-film-desat-0.720`；布尔掩码 `mask1=8388688`（position+normalMapTangentSpace+envMap）、`mask2=8557571 (0x29403)`＝fog+useFog+shadow+**flipSided(12)+transmission(15)**+opaque；而预热编出的常驻变体 `mask2=8522755 (0x20C03)` 是 **doubleSided(11)**、无 transmission 位 | `screenshots/bb-rocket-final/report.json` keySnaps；`node_modules/three/build/three.module.js` `getProgramCacheKeyBooleans` |
| 2 | 运行时反查 `gl.properties.get(mat).programs.has(key)` 的 OWNER：全部指向 **VAB**（`Vehicle_Assembly_Building_(VAB)_1…8`，`launch-vab`，world `[-88,12.5,60]`，材质 `m0…m7`） | `.tmp/bc-probe.mjs` → `.tmp/bc-probe.out.txt` |
| 3 | 资产证据：`public/models/nasa-hires/vab.glb`（draco，5.2MB，6458 tris）**全部在用材质（8 个 m0…m7）** 都带 `KHR_materials_transmission transmissionFactor=1` + `KHR_materials_specular specularFactor=0` + `ior=1`、`doubleSided=true`、`alphaMode=OPAQUE` → GLTFLoader 生成 `MeshPhysicalMaterial{transmission:1, side:DoubleSide}`。探针扫全场景 `transmission>0` 材质 = 8 个，全部是 VAB，其它资产 0 | `.tmp/bc-vab-glb.cjs` / `bc-vab-glb2.cjs`；`.tmp/bc-vab.mjs` 修复前输出 `transmission>0 materials: 8`（全是 VAB） |
| 4 | three r186 `renderTransmissionPass`：视锥内只要有 `material.transmission>0` 的物体，主渲染前先把全场景 opaque 渲进一张 MSAA HalfFloat RT + mipmap；随后（无 `WEBGL_multisampled_render_to_texture` 扩展时）对 `side===DoubleSide` 的透射材质 **临时 `side=BackSide; needsUpdate=true` 再画一遍**。`compileAsync/compile` 只按 traverse 当前材质状态编译，**永远编不到这个 flipSided 变体** → 飞行 ~6s VAB 第一次进视锥时现编：无 map 一族（m1/m2/m4/m5/m6）1 个程序 ≈1.1s，有 map 一族（m0/m3）再 1 个 ≈1.1s | `build/three.module.js`：`HAS_TRANSMISSION = material.transmission > 0`（getParameters）、`renderTransmissionPass` 的 `material.side = BackSide; material.needsUpdate = true` 循环 |
| 5 | 连带代价：VAB 在视锥内时每帧多渲一遍全场景进 HalfFloat RT + mipmap 更新；flip 循环每帧把 8 个材质 `needsUpdate` 两次（runtime 探针：注视 VAB 3 秒后材质版本 `v=8 → 260`） | `.tmp/bc-vab-state.mjs` 输出（tx=1 时 `v=260`，归零 tx 后稳定不再涨） |

**修复（BC-2）**

| # | 修复 | 文件 |
| --- | --- | --- |
| 1 | 新增 `stripExportTransmissionDirt(root)`：只匹配「破导出签名」`isMeshPhysicalMaterial && transmission>=1 && ior===1 && specularIntensity===0` → `transmission=0; needsUpdate=true`；真玻璃（ior≈1.5、有镜面）不受影响。`BaseModel.onFull / onLod` 第一道工序调用（在 `applyLunarRegolithDust` 之前 → clone 继承 transmission=0） | `src/three/lunaBaseMaterials.tsx`、`src/three/lunaBaseLod.tsx` |
| 2 | `warmPrograms` 通用兜底：首遍 `compileAsync` 后收集场景里 `transmission>0 && side===DoubleSide` 的物理材质，临时 `side=BackSide; needsUpdate=true` 再编一遍，`finally` 还原 `DoubleSide`（以后 gallery 等场景若出现真玻璃，同样不再现编卡顿） | `src/three/warmPrograms.ts` |
| 3 | 单测 `stripExportTransmissionDirt.test.ts`（4 条）：剥离签名 + version 递增、真玻璃不动、仅满足其一/标准材质不动、材质数组 + 嵌套组 | `src/three/__tests__/stripExportTransmissionDirt.test.ts`（新） |

**外观对比（同机位 1600×900）**：`screenshots/bc-vab-before-vab-front.jpg` / `bc-vab-after-vab-front.jpg`（及 `-vab-wide`）。NASA 标、国旗、风化流痕、掉漆团块、尘罩全部保留；运行时同机位「tx=1 vs tx=0」逐像素差仅 ~3%（`bc-vab-tx1-*` vs `bc-vab-tx0-*`，`bc-vab-before-after-crop.png` 局部并排）——透射本就只采到自身背面（flip 进 RT 的 BackSide），剥离后回到正常前向着色，观感一致。

**验收（全部通过 · 修复后重跑）**

| 门禁 | 结果 |
| --- | --- |
| `npm run build` | 通过（`tsc -b && vite build`，`✓ built in 11.21s`，0 TS 报错） |
| `npx eslint src` | 0 error（80 warning 既有） |
| `npx vitest run` | **29 文件 409 通过**（新增 `stripExportTransmissionDirt.test.ts` 4 条） |
| `node .tmp/bb-rocket.mjs bc-rocket-final`（GPU 无头实拍 506 张 + trace 5070 帧） | **errors 0 · fps 84.3**（BB 69.3）；程序总数 `199 → 196 → 197`（仅 t=1.756 后处理切换 gone 3、t=1.791 new 1，dt 0.143s）；**>0.25s 帧间隔 0 次**（BB 为 2 次：`t=5.608 dt 1.167s 198→199`、`t=6.775 dt 1.135s 199→200`）；全程无新增 physical 程序 |
| `node .tmp/bc-vab.mjs bc-vab-after` | `transmission>0 materials: 0`（修复前 8） |
| 视觉基线 `node scripts/visual/capture.mjs luna` + `node scripts/visual/diff.mjs` | 其余 15 预设全 OK；`luna` CHANGED（dist 18）**属既有漂移**：stash 掉 BC 改动后同命令仍 CHANGED（dist 19，L+7.7% / C-4.1% / S+10.7%）；BC 前后 luna 截图仅差 **1.09% 像素 / dHash 1 bit**（`eccc6c2ca48c88e1` vs `eccc6c2ca48c89e1`，见 `screenshots/bc-luna-prebc.jpg` / `bc-luna-after.jpg`）；`baseline-hashes.json` 未改 |

**截图（1600×900 JPEG）**

| 文件 | 说明 |
| --- | --- |
| `screenshots/bc-vab-before-vab-front.jpg` · `bc-vab-after-vab-front.jpg` | VAB 同机位：修复前（透射）/ 修复后（剥离）——NASA 墙 + 掉漆块观感一致 |
| `screenshots/bc-vab-before-vab-wide.jpg` · `bc-vab-after-vab-wide.jpg` | 广角机位：航天飞机 + 测控天线 + VAB |
| `screenshots/bc-vab-before-after-crop.png` | NASA 墙局部并排（左=修复前 / 右=修复后） |
| `screenshots/bc-vab-vis-close.jpg` · `bc-vab-hid-close.jpg` | 隐藏 VAB 网格前后（确认 NASA 墙与掉漆块同属 VAB 模型） |
| `screenshots/bc-rocket-final/`（506 + report.json） | BC-2 最终全流程实拍（对应 BB 的 349 张 + trace） |

**范围 / 已知局限**

- 改动：`src/three/lunaBaseMaterials.tsx`（+`stripExportTransmissionDirt`）、`src/three/lunaBaseLod.tsx`（onFull/onLod 首行调用）、`src/three/warmPrograms.ts`（透射 BackSide 预热兜底）、`src/three/__tests__/stripExportTransmissionDirt.test.ts`（新）、`docs/REFACTOR-STATUS.md`。
- 未改：游戏逻辑 / 常量 / GLB / 其它资产（无其它 transmission>0 材质）/ gallery / 视觉基线文件。
- 已知局限 / 备注：
  - `visual:diff` 的 `luna` 预设为**既有漂移**（pre-BC 同样 CHANGED），本阶段未动基线；同机位 BC 前后仅 1.09% 像素差、dHash 1 bit。
  - 运行时实测 `tx=1` 与 `tx=0` 的 rAF 帧时均 ~8.3–8.4ms（120Hz vsync 顶满，测不出差异）；剥离透射省下的「每帧整场景重渲 + mipmap」在 GPU 侧，未单独量化。
  - 工作树另有一处与本阶段无关的既有未提交改动 `src/ui/GalleryFilmPlayer.tsx`，不纳入本次提交。
- **复现命令**：

```powershell
npm run build; npx eslint src; npx vitest run
node .tmp/bb-rocket.mjs bc-rocket-final          # 506 张 + trace；期望 gaps>0.25s = 0
node .tmp/bc-vab.mjs bc-vab-after                # 期望 transmission>0 materials: 0
node scripts/visual/capture.mjs luna; node scripts/visual/diff.mjs
```

---

## 坐火箭过场 · 阶段 BD：升空段俯仰程序（重力转弯 pitch-over）+ 跟拍机位随箭体系（2026-12-20）

**起因**：BB/BC 后飞行段仍为「纯垂直上升 + ±1° 微振」。真实运载火箭升空后进入**重力转弯（pitch-over / 程序转弯）**：箭体逐步倾倒、推力分量把航迹推向远方——这是「升空读感假」的最后一处硬伤（BC 文档后置项）。

**设计（冻结口径）**

| 项 | 取值 | 理由 |
| --- | --- | --- |
| 俯仰窗口 | `PITCH_START=1.5s` → `PITCH_END=7.2s`（升空后计时，`liftTime` 序列） | 起于离台腾空、止于二级点火后，与 SEP_PREP(3.8)/SEP_FIRE(5.8)/SEP_IGNITE(6.3)/SEP_CLEAR(7.6) 咬合 |
| 最大俯仰 | `PITCH_MAX=50°`，`θ(t)=50°·smoothstep(u)` | 月面无大气、真空入轨走更陡的转弯；缓入缓出无急转 |
| 下程方向 | `PITCH_DIR=[0,-1]`（世界 −Z） | 宽景机位在台位 +X/+Z 外侧 → 屏幕右=(+X,−Z)：箭体向右前方倾倒渐远；座舱舷窗朝 −Z，绕世界 −X 轴俯仰**无滚转**（月平线保持水平） |
| 俯仰轴 | `PITCH_AXIS=UP×PITCH_DIR=[-1,0,0]` | Rodrigues 验证：把 +Y 倒向 −Z |
| 下程位移 | `downrangeAt(t)=∫ riseSpeedAt·sinθ dt`（0.01s 中点梯形表，t≥PITCH_END 解析续算） | 位移是俯仰角对速度的真实积分，不是另编曲线；MECO 封顶后与竖直位移一起冻结（滑行段不进动） |

**实现**

| # | 改动 | 文件 |
| --- | --- | --- |
| 1 | 新增纯函数模块：`PITCH_START / PITCH_END / PITCH_MAX / PITCH_DIR / PITCH_AXIS / pitchAt / riseSpeedAt / downrangeAt / DOWNRANGE_AT_PITCH_END`（仅 import `rocketLiftAt`，无 DOM/three） | `src/three/rocket/pitchOver.ts`（新） |
| 2 | 单测 13 条：边界（t≤START 0°、t≥END 50°）、单调、缓入缓出（smoothstep 对称）、关键时间点（3.8→17.9° dr 1.04；5.8→42.4° dr 7.56；7.2→50° dr 16.48；10.5→dr 46.66）、Rodrigues 轴向（+Y→−Z 方向）、无滚转（四元数绕 X 轴）、riseSpeedAt 数值导 = lift、downrange 单调与量级、连续性（无跳变）、MECO 冻结 | `src/three/__tests__/pitchOver.test.ts`（新） |
| 3 | `LunarRocket`：模块级 `PITCH_AXIS_V/UP_Y/qPitch/qRoll/qWobble/wobbleEuler`；`useFrame` 内 `pitch=pitchAt(lt)`、`dr=downrangeAt(lt)`（仅序列态）；`rig.position = (bx+DIR.x·dr, by+0.1+lift, bz+DIR.z·dr)`；姿态改为四元数合成 `qPitch·qRoll·qWobble`（替换原 `rotation.x/y/z` 赋值；非序列态为单位四元数，箭体复位立在台上）；`__flight` 增 `pitch / downrange` | `src/three/LunarRocket.tsx` |
| 4 | `RocketSequence`：① 宽景瞄准点随下程混合（`aim=bx+(stage2.x−bx)·0.75`，无位移时与原逻辑逐像素一致）；③④ 两段瞄准「上抬方向」改用箭体世界纵轴 `tmpAxis=UP.applyQuaternion(bodyQuat)`；④ 回拉跟拍机位偏移 `(0.70,−0.34,0.70)·D` **乘箭体四元数**再落到世界系 → 恒 ⟂ 箭轴、沿轴分量仍 −0.34D，与 BB 竖直态同构 | `src/three/RocketSequence.tsx` |
| 5 | 探针 `__flight` 采集字段补 `pitch / downrange` | `.tmp/bb-rocket.mjs`（未跟踪） |

**第 1 轮实拍（`bd-rocket-1`）发现 → 第 2 轮调参**：宽景/侧位/追拍/座舱/交会全部成立（宽景逐帧右倾 15–18°、侧位 27→42°、座舱 50° 后舷窗外变成俯瞰月面基地且地平线水平、交会段与 BC 逐像素同款）。**唯一问题在 ④ 回拉跟拍**：旧偏移在世界系里与倾斜箭轴只差 43°，透视把二级压小（屏幕投影长度仅余竖直态的 ~69%，大半画面空黑天）。→ 偏移乘箭体四元数（第 4 项）。

**验收（全部通过 · 第 2 轮实拍后）**

| 门禁 | 结果 |
| --- | --- |
| `npm run build` | 通过（`tsc -b && vite build`，`✓ built in 11.06s`，0 TS 报错） |
| `npx eslint src` | 0 error（80 warning 既有） |
| `npx vitest run` | **30 文件 422 通过**（新增 `pitchOver.test.ts` 13 条） |
| `node .tmp/bb-rocket.mjs bd-rocket-2`（GPU 无头实拍 548 张 + trace 5272 帧） | **errors 0 · fps 114.5**；**>0.25s 帧间隔 0 次**（max dt 0.233s，为截图瞬间停顿）；程序总数 `199 → 196 → 197` 仅 t=1.84 后处理切换（同 BC）；keySnaps 3，**新增 physical key 0** |
| `node .tmp/bd-analyze.mjs bd-rocket-2`（轨迹采样） | pitch：ft 2.51→4.1°、3.5→14.2°、4.5→27.0°、5.0→33.4°、5.82→42.4°、6.5→47.9°、7.0→49.8°、7.5→50°；dr：0.068 → 2.48 → 6.10 → 11.64 → 18.74 → 46.66（ft 10.5）；**cut 后 pitch 恒 50.00 / dr 恒 46.753**（冻结） |
| ④ 段目视（`bd-rocket-2` 146–210） | 箭体全段大幅清晰、居中偏右、沿倾角爬升；发射区碟形天线群 + 月面在画面下沿后退；机位交接（③→④）为阻尼甩镜无跳切 |

**截图（1600×900 JPEG）**

| 文件 | 说明 |
| --- | --- |
| `screenshots/bd-rocket-2/`（548 + report.json） | 第 2 轮最终全流程实拍（对应 `bd-rocket-1` 第 1 轮 + `bc-rocket-final` BC 基线） |
| `screenshots/bd-rocket-2/*-ROCKET_FLIGHT.jpg`（④ 段 148–210） | 回拉跟拍：倾斜 50° 的二级 + 真空羽流 + 碟形天线群后退 |
| `screenshots/bd-rocket-2/*-ROCKET_COCKPIT.jpg`（213–） | 座舱段：舷窗外自上俯瞰月面基地（起居舱/储罐/发射台/道路可辨），站环横跨地平线 |
| `screenshots/bd-rocket-2/*-ROCKET_APPROACH.jpg` | 交会段：与 BC 同款构图（地球弧线 + 站环居中） |
| `screenshots/bd-rocket-1/`（604 + report.json） | 第 1 轮（④ 机位问题对照） |
| `.tmp/bd2-follow-sheet.jpg` · `.tmp/bd1-follow-sheet.jpg` | ④ 段 16 帧拼图（第 2 轮 / 第 1 轮） |

**范围 / 已知局限**

- 改动：`src/three/rocket/pitchOver.ts`（新）、`src/three/__tests__/pitchOver.test.ts`（新）、`src/three/LunarRocket.tsx`、`src/three/RocketSequence.tsx`、`docs/REFACTOR-STATUS.md`。
- 未改：游戏逻辑 `src/game/`、常量、时间轴 `rocketTimeline.ts`、`separation.ts`、GLB/贴图、视觉基线、gallery。
- 已知局限 / 备注：
  - 座舱段（COCKPIT）因俯仰 50° 由「看星空 + 站环居中」变为「俯瞰月面基地、站环横跨地平线」——是俯仰程序的几何必然（座舱相机挂在二级上）；若想回到 BC 构图，可调 `PITCH_MAX`（如 35°）或 `PITCH_START/END`，`pitchOver.test.ts` 的 13 条会随之需改期望值。
  - 俯仰与下程位移在 MECO（`liftTime` 封顶）与一切位移一起冻结；cut 之后（COCKPIT/APPROACH）纯属构图快照，无物理时间（与 BC 同口径）。
  - 交会段起始 12km 站体占满舷窗为既有设计口径，未改。
  - 工作树另有一处与本阶段无关的既有未提交改动 `src/ui/GalleryFilmPlayer.tsx`，不纳入本次提交。
- **复现命令**：

```powershell
npm run build; npx eslint src; npx vitest run
node .tmp/bb-rocket.mjs bd-rocket-2      # 548 张 + trace；期望 gaps>0.25s = 0、errors []
node .tmp/bd-analyze.mjs bd-rocket-2     # pitch 曲线 / post-cut 冻结
```

---

## 坐火箭过场 · 阶段 BE：到站尾段卡顿根除（站内着色器预热门户 + 交会段直出画布回退收口）（2026-12-20）

**起因**：BB/BC/BD 把「登舰 → 升空 → 座舱 → 交会」四段磨平后，把实拍探针一路延长到「交会 → 对接（DOCKING）→ 白幕（SCENE_TRANSITION）→ 站内抵达（FPS_ACTIVE / view=station）」，发现尾段还有两处同步编译卡顿（BE-1 实拍 `screenshots/be-rocket-1/`）：

- **到站 `view=station` 首帧**：`<StationInterior/>` 首次入画同步新建 ~39 个 program（站内自己的灯表 1 dir + 47 pt、雾、PMREM、一整套自写 `onBeforeCompile` 缝线材质，与月面场景 cacheKey 全不重叠）；DEV 下 `checkShaderErrors=true` 让每个 program 在 `getProgramInfoLog` 上同步等驱动链接 → **单帧 16.9–19.7 s**（白幕「SCENE TRANSFER」冻住；`getProgramInfoLog` >40ms 共 28 次、合计 16.6 s）。
- **交会段切入（ROCKET_APPROACH）**：**单帧 1.7–2.0 s**，之后才恢复流畅。

### 定位链（探针均在 `.tmp/`，未跟踪）

| 探针 | 结论 |
| --- | --- |
| `be-phase-lights.mjs` | COCKPIT 末与 APPROACH 的宿主可见灯表逐项一致（amb 1 / hemi 2 / dir 7 / pt 24 / spot 1）→ 排除「灯数抖动全量重编」 |
| `be-approach-owner.mjs` | 卡顿 owner = `approachStation/approach-station-v3/navigator-station-v3`（Box/Cylinder/Torus/Cone 四个 `MeshStandardMaterial`，各 ~465–675 ms）+ `approachStation/ark-upgrade`；program cacheKey 尾段是 **`srgb` + ACES**（`0,7,25,1,0,2`）——直出画布的变体，而不是 composer 线性 RT 的 `srgb-linear` |
| `be-render-calls.mjs` | 交会切入后 ~2.5 s 内共 **34–36 帧**是 R3F 自动 `gl.render(scene, camera)` 直出画布（`getRenderTarget()===null`，调用栈 `update ← loop`，即 `priority===0`、`<EffectComposer>` 当时不在位）→ 这些帧把交会站体材质按 srgb+ACES 同步重编，composer 回来后线性变体还要再编一次 |
| 代码核对 | 门户 `StationPrewarm` 恰在 APPROACH 切入同帧挂载：子树里 `useGLTF('/models/SM_StationInterior.glb')`（`LunarRocket` 原先到 APPROACH 才 `preload`）与 `WindowEarth` 的 3 张地球贴图（`useTexture`，所在位置没有独立 Suspense）未命中缓存 → **Suspend 冒泡到 Canvas 级 Suspense → 整棵 Canvas 子树（含 PostFX 的 EffectComposer）被卸掉** → 主场景退回直出渲染；贴图/GLB 到位后整树重挂、composer 重建，再以线性变体现编一次 |

### 设计 / 实现（BE-2）

| # | 改动 | 文件 |
| --- | --- | --- |
| 1 | **站内着色器预热门户**：`StationPrewarm` 在 APPROACH 切入 ~20 s 富余窗口里，用 R3F `createPortal` 把 `StationVisuals`（从 `StationInterior.tsx` 抽出的纯视觉层：灯/雾/星/环境/模型/全部装饰）挂进一个**游离 THREE.Scene**（不进宿主场景图 → 47 盏点光不混进月面灯表），用同一 `WebGLRenderer` 调 `warmPrograms()`（compileAsync → 16×16 HalfFloat RT，cacheKey 与 composer 运行期一致）。快照（可见网格数 + 灯表）静默 ≥900 ms 才开编；灯表变了自动按新快照补编一轮；门户挂到 `FPS_ACTIVE`（`rocketRoute` 清空）才卸载。探针 `__stationPrewarm / __stationPrewarmScene / __stationPrewarmHist` | `src/three/StationPrewarm.tsx`（新）、`src/three/StationInterior.tsx`（导出 `StationVisuals`，默认导出改为「视觉层 + 逻辑层」） |
| 2 | **站内 PMREM 环境单例**：`ensureStationEnv(gl)`（键 `station-env-v2`，首烘探针 `__stationEnvMs`）；`StationEnvMap({ scene })` 显式传目标场景（门户里 `useThree().scene` 是宿主 scene，不能往那上面写 environment）；`StationPrewarm` 与实景共用同一张 env → envMap 参数一致 | `src/three/stationInteriorCore.tsx` |
| 3 | **预热期关同步错误检查**：`warmPrograms(gl, scope, camera, root?, opts?: { skipShaderErrorCheck })` —— 预热期临时 `gl.debug.checkShaderErrors = false`（编译与 cacheKey 不变），结束后在 `finally` 还原 | `src/three/warmPrograms.ts` |
| 4 | **换景白幕编译窗口**：`<CompileWindow active={gameState==='SCENE_TRANSITION'}/>` 在白幕期同样关掉 `checkShaderErrors`（抹平坐火箭首入画的箭体外壳/基地近景 LOD 等残余 9 个 program） | `src/three/boot/CompileWindow.tsx`（新）、`src/three/SceneCanvas.tsx` |
| 5 | **门户接线**：`prewarmStation = rocketRoute==='luna-station' && gs∈{APPROACH, DOCKING, SCENE_TRANSITION}` → 挂 `<StationPrewarm/>`；`PlayerBody` 导出 3 个服装配色，门户里放 3 个同规格替身（`WarmPlayerBody`：胶囊/盒几何 + 同参数材质）编到站后的宇航服 program | `src/three/SceneCanvas.tsx`、`src/three/PlayerBody.tsx` |
| 6 | **§BE-2 收口 ① Suspense 隔离**：portal 内部包 `<Suspense fallback={null}>` —— 门户子树挂起只吞门户内容，不再冒泡卸掉 Canvas 子树 / PostFX | `src/three/StationPrewarm.tsx` |
| 7 | **§BE-2 收口 ② 预取提前**：站内 5 个 GLB（主模型 + barrel_03/container_blue/power_box_01/worker）与舷窗地球 3 张贴图（`earth-day-frozen-4k.jpg` / `earth-clouds-4k-hi.jpg` / `earth-clouds-alpha-2k.png`）的 `preload` 从 APPROACH 提前到 **ROCKET_COCKPIT**（12 s 富余窗口）；交会切入时门户首帧即完整挂载（756 mesh / 47 灯），不挂起 | `src/three/LunarRocket.tsx` |
| 8 | **§BE-2 收口 ③ 宿主场景补编**：`runWarm` 首轮门户编译后对宿主场景整场 `warmPrograms` 一次（`hostWarmed` 只跑一轮，探针 `hostMs`）—— 交会站体在座舱段不在视锥里、从未在 composer 线性路径下编过，按 APPROACH 灯表 + envMap 口径补进池里 → 交会首帧零现编 | `src/three/StationPrewarm.tsx` |
| 9 | 官方验收脚本：GPU 无头，先月面停留 12 s 再登舰，测到站段最长帧间隔 / 到站新 key / 预热灯表对账 | `scripts/visual/check-station-prewarm.mjs`（新） |

### 验收（全部通过）

| 门禁 | 结果 |
| --- | --- |
| `npm run build` | 通过（`tsc -b && vite build`，0 TS 报错） |
| `npx eslint src` | 0 error（80 warning 既有） |
| `npx vitest run` | 30 文件 **422 通过**（本阶段无逻辑/纯函数改动，未新增单测） |
| `node scripts/visual/check-station-prewarm.mjs --out=screenshots/be-rocket-2-check` | `verdict.ok=true`：`maxStall 0.39 s`（SCENE_TRANSITION 揭幕段）、`addedCount 0`（到站新增 cacheKey **0** = 站内材质全部命中预热池）、`reachedStation true`、`errors 0`；预热 1 轮 756 mesh、灯表 `dir1 pt47 hemi1 amb1` 与实景逐项一致；`bakeMs 9`（env 已由门户先烘） |
| `node .tmp/be-stall.mjs`（全流程无截帧，`be-stall9.log`） | 8143 帧 · errors 0；**>0.25 s 帧间隔仅 3 次**：`24.43 → 0.325 s`（交会切入：门户挂载提交）、`26.31 → 0.467 s`（门户 compileAsync 的同步段）、`44.64 → 0.254 s`（换景揭幕）；到站 FPS_ACTIVE `0.188 s`；其余 ≤0.2 s。`getProgramInfoLog` >40 ms 全程仅 **3 次**（登舰补编 113 ms + 到站 40 ms + texSubImage2D 71 ms） |
| 修复前对比（`be-stall7.log`） | 交会切入单帧 **1.758 s**；`getProgramInfoLog` 4 次 347–437 ms（合计 ~1.9 s）；BE-1 基线 39 个 program / 单帧 **16.9–19.7 s** |
| `node .tmp/be-render-calls.mjs`（`be-render-calls2.log`） | 观测窗口内**直出画布（rt=null 透视）渲染 0 帧**（修复前 34–36 帧）→ composer 全程在位；交会段 0 新增 program 现编 |
| `node .tmp/be-rocket.mjs be-rocket-2`（GPU 无头实拍 648 张 + trace 7604 帧） | **errors 0 · fps 82.3**（截图节流口径）；**>0.25 s 帧间隔 0 次**；program 总数 `140 → 183`（交会切入 +1.2 s 门户一次编齐 43 个）→ 到站回落 `121` → `FPS_ACTIVE` +3（到站服装）；`ROUTE luna-station` 全段（BOARDING/FLIGHT/COCKPIT/APPROACH/DOCKING/SCENE_TRANSITION/FPS_ACTIVE） |

### 截图（1600×900 JPEG）

| 文件 | 说明 |
| --- | --- |
| `screenshots/be-rocket-2/`（648 + report.json） | 本轮最终全流程实拍（交会 354–618、对接 620–892、白幕 894–912、到站 913–917） |
| `screenshots/be-rocket-2-check/`（7 + report.json） | 官方验收脚本（`check-station-prewarm.mjs`）的判定与 7 张阶段截图 |
| `screenshots/be-rocket-1/`（BE-1 基线实拍） | 对照用：该轮 19s 卡顿来自基线代码 |
| `.tmp/be-stall7.log` / `.tmp/be-stall9.log` | 修复前 / 后全流程帧间隔与 GL 耗时分桶 |
| `.tmp/be-approach-owner.log` · `.tmp/be-phase-lights.log` · `.tmp/be-render-calls2.log` | 定位链原始输出 |

### 范围 / 已知局限

- 改动：`src/three/StationPrewarm.tsx`（新）、`src/three/boot/CompileWindow.tsx`（新）、`src/three/LunarRocket.tsx`、`src/three/SceneCanvas.tsx`、`src/three/StationInterior.tsx`、`src/three/stationInteriorCore.tsx`、`src/three/PlayerBody.tsx`、`src/three/warmPrograms.ts`、`scripts/visual/check-station-prewarm.mjs`（新）、`docs/REFACTOR-STATUS.md`。
- 未改：游戏逻辑 `src/game/`、常量、时间轴 `rocketTimeline.ts`、`pitchOver.ts`、GLB/贴图、视觉基线、gallery。
- 已知局限 / 备注：
  - 残留 3 处 0.25–0.47 s 单帧：① 交会切入的门户挂载提交（0.33 s，正好落在切镜帧）；② 门户 `compileAsync` 的同步段（0.47 s，切入后 ~1.5 s，43 个 program 的 material 准备 + 程序创建）；③ 换景揭幕（0.25–0.39 s）。都是 JS/提交一次性开销，不是驱动同步等待；再压需要把 43 个 program 的 compile 拆帧（three 的 `compile()` 不支持分批，子集编译又会重复计灯），未做。
  - 到站 `FPS_ACTIVE` 仍 +3 个 program（~40 ms，门户里的 PlayerBody 替身未完全命中实景灯表维度），未再追。
  - `checkShaderErrors` 的抹平只在 DEV 有意义（生产构建默认 false）；预热在两种构建下都省去首次现编。
  - §BE-3 偶发：`be-rocket-8` 一轮出现门户晚挂（资源未命中 → 子树 Suspense 挂起）导致整轮预热落空、到站又现编 18.9 s；`StationPrewarm` 已改为**常驻轮询到 45 s 看门上限**（快照一变就在下一轮补编，已缓存的 key 直接命中），复跑 `be-rocket-7/9/final` 均 `maxStall 0.28–0.30 s`、`addedCount 0`。
  - 单次运行存在环境噪声（`be-stall8.log` 一轮在对接段多出 0.3–0.9 s 散点帧，同代码 `be-stall9.log` 不含），验收以多次运行与官方脚本为准。
  - 工作树另有一处与本阶段无关的既有未提交改动 `src/ui/GalleryFilmPlayer.tsx`，不纳入本次提交。
- **复现命令**：

```powershell
npm run build; npx eslint src; npx vitest run
node scripts/visual/check-station-prewarm.mjs --out=screenshots/be-rocket-2-check   # verdict.ok / addedCount 0
node .tmp/be-stall.mjs > .tmp/be-stall9.log        # >0.25s 仅 3 次（0.33 / 0.47 / 0.25）、getProgramInfoLog 3 次
node .tmp/be-render-calls.mjs                      # 直出画布 0 帧
node .tmp/be-rocket.mjs be-rocket-2                # 648 张 + trace；gaps>0.25s = 0、errors []
```

---

## 坐火箭过场 · 阶段 BF：对接段侧位运镜重排 + RCS 微调姿（2026-12-20）

**起因**：BE 收尾后复核实拍 `screenshots/be-rocket-2` 的对接段（620–892）与 `DockingCamera` / `ApproachTarget` / `approach.ts` 源码，发现对接 7 秒（ROCKET_DOCKING）的两个观感问题：

1. **侧位段「近乎静帧」**：`DockingCamera` 把机位挂在 `mid`（船与港面中点）上 —— `approach.range` 收拢时 `mid` 每帧后退，机位跟着退，闭合位移被完全抵消。把 `approach.ts` 的 range 曲线代进旧公式量化：p=0.30→1.0 期间相机→飞船距离 18.28→19.17（反远 5.8%）、相机→港面 24.16→22.17（只近 8%），视线落点始终「船占 65%」→ 侧位 5 秒构图几乎不变（BE 实拍 700→890 同构图）。
2. **刚性锁死**：站体挂在二级组下（`ApproachTarget` 是 `stage2` 的子节点），飞船与港面之间没有任何相对微动 —— 真实对接的 RCS 微调姿缺位。

### 设计 / 实现

| # | 改动 | 文件 |
|---|---|---|
| 1 | 侧位机位改为锚在**船体系**（`shipPos` + side / lift / along 三偏移），四个量都随 `approach.progress` 的 smoothstep 插值（与 HUD 的 HARD MATE 同一条 p）：SIDE 16→12.4、LIFT 8→6.2、ALONG −2.9→−1.4（ALONG 即旧版 `L/2 − BACK` 的 p=0 值）、视线权重（船→港面）0.35→0.60（`aim = lerp(shipPos, dockFace, aimT)`）。起拍值 = 旧版 p=0 构图（切入首帧与 BB/BD 验收画面一致）；`mid` 向量随之删除 | `src/three/DockingCamera.tsx` |
| 2 | 新增纯函数模块 `dockingSway(p, t, out?)`：双频正弦叠加的微扰动（dx ≤0.145 / dy ≤0.117 单位，rx ≤0.00135 / ry ≤0.00155 / rz ≤0.0036 rad），包络 `smoothstep(p;0,0.14) × (1 − smoothstep(p;0.82,1))`，两端严格 +0（p=0 不跳变、p=1 接触帧对齐）；`SWAY_IN=0.14`、`SWAY_OUT_START=0.82`、`makeDockingSway()` 供每帧复用 | `src/three/rocket/dockingSway.ts`（新） |
| 3 | `ApproachTarget.useFrame`：站体摆位 + lookAt 之后、`syncRig()` 之前，`approach.mode ∈ {docking, docked}` 时把扰动叠到站体组：`g.position += right·dx + up·dy`、`g.quaternion *= Euler(rx, ry, rz)`。站体是二级组子节点（与船刚性），相对运动只能反向叠到港面上 —— 相对位移等价于「船在微调姿态」；纯加性小扰动，不碰 approach 状态 / 可见性 / 灯表 | `src/three/rocket/ApproachTarget.tsx` |
| 4 | 单测 8 条：两端严格归零、越界/NaN 安全、渐入段单调、p≥0.995 已收敛、全段上界、中段非退化、输出容器复用、常量自洽 | `src/three/__tests__/dockingSway.test.ts`（新） |

### 量化（旧 → 新；世界单位；p = 对接进度 = `approach.progress`）

| p | 旧·相机→船 | 旧·相机→港面 | 新·相机→船 | 新·相机→港面 |
|---|---|---|---|---|
| 0.00 | 18.12 | 24.75 | 18.12 | 24.75 |
| 0.30 | 18.28 | 24.16 | 17.21 | 22.72 |
| 0.50 | 18.55 | 23.41 | 16.02 | 20.11 |
| 0.70 | 18.88 | 22.69 | 14.83 | 17.61 |
| 0.90 | 19.13 | 22.24 | 14.05 | 16.04 |
| 1.00 | 19.17 | 22.17 | 13.93 | 15.81 |

旧：侧位段船距反增 5.8%、港面距只缩 8%（构图冻结）；新：船 ×1.38（19.17→13.93）、港面 ×1.56（24.75→15.81），且视线落点随 p 由船滑向港面。

### 验收（实拍 + 探针 `.tmp/bf-dock.mjs` + 全流程 `.tmp/be-stall.mjs`）

| 项 | 结果 |
|---|---|
| 实拍 `screenshots/bf-dock-4/`（106 张 + `report.json`） | 对接段逐帧无缺帧、`errors 0`；p=0.99 时船头红色对接探针完整入画（尖端全帧坐标 ≈(865,135)，距上边缘 135 px），港面爪盘在画面中央偏下（约 (830,530)）；p=1 进 `SCENE TRANSITION` 白幕（`zz-transition.jpg`） |
| 机位速度剖面（rAF trace，1639 样本，0.004 s 采样） | 出舱摆位 2.5→23 u/s → 1.9 s 处平滑收到 0.9 u/s；侧位段稳态推近 0.91→1.05 u/s（t+2.0→4.5 s）→ 接触前缓停 0.54→0.06 u/s；全程无跳变 |
| 微调姿（`report.json` 站体组局部四元数 1639 样本） | 实测最大相对转角 0.232°（p=0.68），与设计包络（rz ≤0.206° + rx/ry ≤0.077°）吻合；两端回零 |
| 调参轨迹 | `bf-dock-1`（落点 12.4/6.2/−1.4）入围；`bf-dock-2`（11.4/5.9/−0.8）船头上探贴到 HUD 字幕，否决；`bf-dock-3`（11.8/6.05/−1.1）居中；最终回到 `bf-dock-4` = `bf-dock-1` 参数（`bf-dock-4/report.json` 为最终记录） |
| 全流程回归 `.tmp/be-stall.mjs` ×2（`bf-stall.log` 8978 帧 / `bf-stall2.json` 8829 帧） | 两次均 `arrived true`、`errors 0`；对接段 1647 / 1643 帧 max dt **0.104 / 0.117 s**（无 >0.15 s 帧）；`SCENE_TRANSITION` 0.26–0.28 s；`ROCKET_APPROACH` 切入帧 0.65–0.68 s（BE-9 同位置 0.33 s —— BF 代码在 APPROACH 段不执行（sway 只进 docking/docked，侧位机位只在 DOCKING），差异不来自本阶段；两次运行同时带着工作树里他人未提交的 `StationPrewarm.tsx` 改动，疑与其「预热轮询常驻」或环境噪声有关，未下结论） |
| 门禁 | `npm run build` ✓（19.05 s）；`npx eslint src` 0 error / 80 warning（与基线同）；`npx vitest run` 31 文件 430 通过（+8） |

### 截图 / 数据

| 路径 | 内容 |
|---|---|
| `screenshots/bf-dock-4/`（106 张 + report.json） | 最终参数对接段逐帧：`000` 白幕切入 → `007`–`021` 出舱摆位 → `028`–`098` 侧位推近（船 / 港面持续放大）→ `104`–`105` p≈0.99 接触前 → `zz-transition.jpg` 白幕 |
| `screenshots/bf-dock-1/` `bf-dock-2/` `bf-dock-3/` | 落点三档调参对照 |
| `.tmp/bf-dock.mjs` · `.tmp/bf-stall.log` · `.tmp/bf-stall2.log` · `.tmp/bf-stall2.json` · `.tmp/bf-sheet-4.jpg` | 探针脚本、全流程帧间隔日志、拼图 |

### 范围 / 已知局限

- 改动：`src/three/DockingCamera.tsx`、`src/three/rocket/ApproachTarget.tsx`、`src/three/rocket/dockingSway.ts`（新）、`src/three/__tests__/dockingSway.test.ts`（新）、`docs/REFACTOR-STATUS.md`。
- 未改：`approach.ts` 状态机 / 时长 / 距离曲线、升空俯仰程序、GLB / 贴图、HUD、gallery。
- 已知局限：
  - 对接几何仍沿用既有设计：接近轴 = 座椅前向（`COCKPIT_LOOK`），箭体长轴与之垂直 —— 侧位机位里飞船是「侧身贴近」港面的。改成鼻锥对港面同轴需要重排座舱朝向 / 舷窗 / 交会 HUD 整条链（BB/BD 已验收的座舱段构图会全变），本阶段未动。
  - 交会切入 / 门户 compile / 白幕的 0.25–0.68 s 单帧不在本阶段范围（见 §BE 节）。
  - 工作树里另有非本阶段的他人未提交改动：`src/three/StationPrewarm.tsx`（§BE-3 常驻轮询）、`docs/REFACTOR-STATUS.md` 对应追加、`scripts/visual/check-station-prewarm.mjs` 被删、`src/ui/GalleryFilmPlayer.tsx` —— 均未纳入本次提交、未回滚。
- **复现命令**：

```powershell
npm run build; npx eslint src; npx vitest run
node .tmp/bf-dock.mjs bf-dock-4              # 106 帧 + report.json（trace 含站体组局部四元数探针）
node .tmp/be-stall.mjs > .tmp/bf-stall.log   # arrived true / errors 0 / 对接段 max dt 0.104 s
```
---

## 坐火箭过场 · 阶段 BG：交会对准机动（偏轴滑入 + 微抖动）+ 对接港补光收口（2026-12-20）

**起因**：BF 收尾后复核实拍 `screenshots/be-rocket-2` 的座舱尾段（163–353）与交会段（354–618）拼图，确认 APPROACH（约 12 s）有两个观感问题：

1. **同心圆 dolly zoom**：`ApproachTarget` 把站体摆在座椅前向直线上（`g.position = seat + fwd·dist`），364→618 全程站心固定在舷窗正中，只有半径在放大 —— 像对着图纸做缩放，没有「飞船在向站靠拢」的视差与动势。
2. **末段舱门盘洗白**：交会末段（~470 m→105 m）港面补光 `PORT_LIGHT = 14`（点光离门盘仅 1.8 单位）把白色装甲门盘照成一片平白：`be-rocket-2/618` 门盘中心 r=28px 区域亮度均值 231.6 / 标准差 2.2（p5 229.3 / p90 232 / max 235.3），舱门刻度与青蓝目标灯环完全读不出。
3. 已记录但本阶段不动的遗留：COCKPIT 段站体半埋月平线、`ALT 720 m` 冻结、对接几何「侧身贴港」、交会切入 / 门户 compile / 白幕的 0.25–0.68 s 单帧、交会起始 12 km 张角 48°（§201 设计口径）。

### 设计 / 实现

| # | 改动 | 文件 |
|---|---|---|
| 1 | 新增纯函数 `approachAlign(range, t, out?)`：输出相对座椅前向的角偏移 `yaw = yawMain + hunt`、`pitch = pitchMain + hunt`（正 yaw 偏右、正 pitch 偏上）。**对准主偏移**（对数距离衰减）：`u = clamp(ln(max(range,100)/100)/ln(120),0,1)`、`m = u²`，`yawMain = 8°·m`、`pitchMain = 4.5°·m` → 12 km 起满幅 8°/4.5°，1 km 处约 1.85°/1.04°，500 m 内 <1°，100 m 归零。**末段微抖动**（手操 RCS 的极限环感）：包络 `env = smoothstep((range−100)/420, 0, 1)`（`HUNT_FADE = 420 m`），双轴不同周期正弦 —— yaw ±0.8°（周期 3.1 s、相位 0.7）、pitch ±0.6°（周期 2.3 s、相位 2.1）；`range ≤ 100` 直接输出 +0（含 −0 检查）。常量：`ALIGN_YAW_START 8°`、`ALIGN_PITCH_START 4.5°`、`ALIGN_POWER 2`、`HUNT_YAW 0.8°`、`HUNT_PITCH 0.6°`、`HUNT_FADE 420`、`HUNT_PERIOD_YAW 3.1`、`HUNT_PERIOD_PITCH 2.3`、`HUNT_PHASE_YAW 0.7`、`HUNT_PHASE_PITCH 2.1`；`makeApproachAlign()` 供每帧复用 | `src/three/rocket/approachAlign.ts`（新） |
| 2 | `ApproachTarget.useFrame` 接线：在 `g.position = seat + fwd·dist + right·lateral` 之后、`lookAt(seatPos, g.position, up)` 之前，`approach.mode ∈ {closing, transfer}` 时调 `approachAlign(approach.range, approach.t, align)`，非零则 `g.position += right·tan(yaw)·dist + up·tan(pitch)·dist` → 站体（与港面 / 机位）整体在舷窗里相对准星滑动；`lookAt` 仍盯座椅 → 偏移角就是站心在视野里的角偏移，与 `range` 一一对应。`docking` / `docked` 不叠加（对接段姿态与 BF 版逐帧一致）。DEV 探针新增 `window.__approachAlign = {yaw,pitch,yawMain,pitchMain}`（仅 closing/transfer，否则 null）与 `window.__approachT` | `src/three/rocket/ApproachTarget.tsx` |
| 3 | 港面补光 `PORT_LIGHT` 14 → 4（位置 / 距离 / 衰减不动，`syncRig()` 每帧写入）。实测：门盘中心 r=28px 均值 231.6 → 227.3、标准差 2.2 → 11.4 —— 整体亮度只降 4 级（`toneMappingExposure 1.18` + 主光 / 环境光是底色），真正变化是把「平白」变成「有结构」：舱门刻度、T 形筋、青蓝目标灯环、4 瓣 / 导引灯都读得出来。注释按实测改写（旧注释「辐亮度 >4 被 ACES 拉成纯白」不准确：实测旧图并未到 255 饱和，是 232 左右的平涂） | `src/three/rocket/ApproachTarget.tsx` |
| 4 | 单测 10 条：range≤100 归零（含 −0）· 起始主偏移 = 设定角且超起始距离夹住 · 主偏移随距离单调递减且 500 m 内 <1° · 100–180 m 偏移 <0.004 rad · NaN 安全 · 全段上界 · range=320 m 两轴有漂移且 yawMain<1° · 满幅区幅值达设计值 · 输出容器复用 · 常量自洽 | `src/three/__tests__/approachAlign.test.ts`（新） |

### 量化（旧 → 新；角偏移 = 站心相对座椅前向，单位：度）

| range | 旧·总偏移 | 新·主偏移 yaw/pitch | 新·微抖动包络 | 新·总偏移上限（主偏移 + hunt 幅值） |
|---|---|---|---|---|
| 12000 m | 0 / 0 | 8.00 / 4.50 | — | 8.57 / 5.01（实测首帧） |
| 8000 m | 0 / 0 | 6.70 / 3.77 | — | 7.50 / 4.37 |
| 4000 m | 0 / 0 | 4.75 / 2.67 | — | 5.55 / 3.27 |
| 2000 m | 0 / 0 | 3.13 / 1.76 | 1 满幅 | 3.93 / 2.36 |
| 1000 m | 0 / 0 | 1.85 / 1.04 | 1 满幅 | 2.65 / 1.64 |
| 600 m | 0 / 0 | 1.12 / 0.63 | 1.00 | 1.92 / 1.23 |
| 400 m | 0 / 0 | 0.67 / 0.38 | 0.77 | 1.29 / 0.84 |
| 300 m | 0 / 0 | 0.42 / 0.24 | 0.46 | 0.79 / 0.52 |
| 200 m | 0 / 0 | 0.17 / 0.09 | 0.15 | 0.29 / 0.18 |
| 150 m | 0 / 0 | 0.057 / 0.032 | 0.04 | 0.087 / 0.05 |
| 100 m | 0 / 0 | 0 / 0 | 0 | 0（严格归零） |

舷窗机位 fov 66° 竖（≈693 px/rad、12.1 px/°）：8° ≈ 97 px、2.2° ≈ 27 px、0.7° ≈ 8 px —— 10 km 外站心偏右上约 100 px，1.7 km 处收到 27 px，最后 4 秒只剩 ±8 px 的轻微漂移。

### 验收（实拍 + 探针 `.tmp/bg-approach.mjs` + 全流程 `.tmp/be-stall.mjs`）

| 项 | 结果 |
|---|---|
| 实拍 `screenshots/bg-approach-1/`（43 张 + `report.json`） | 座舱尾 4 张（`ck-00..03`）+ 交会 34 张（`ap-000..033`，wall 24.36–35.85 s）+ 对接 5 张（`dk-00..04`，p 6 / 14 / 22 / 30 / 37）；trace 8154 帧、`errors 0` |
| 交会段帧间隔（trace） | max dt 0.279 s；>0.2 s 仅 2 处：24.36 s 0.274（COCKPIT→APPROACH 切镜）、25.86 s 0.279（range 8411 门户 compile 同步段，与 BE-9 同位置）；**无新增卡顿** |
| 对准机动（实拍采样，总偏移 yaw/pitch） | ap-001（9946 m）7.95° / 3.59° → ap-003（8411）6.50° / 3.70° → ap-005（3662）5.30° / 2.28° → ap-007（2758）3.80° / 2.75° → ap-011（1696）2.21° / 1.00° → ap-015（1032）2.70° / 1.64°（hunt 正峰）→ ap-019（627）0.70° / 0.10° → ap-022（427）0.26° / 0.63° → ap-024（329）0.69° / 0.58°（极限环）→ ap-028（200）0.21° / 0.02° → ap-033（106）0.00° / 0.00° |
| 端界 | 全程 max 主偏移 8.00° / 4.50°、max 总偏移 8.57° / 5.01°；最后一个 APPROACH 帧（range 100.2）`al = [0,0,0,0]`；ROCKET_DOCKING 612 帧全部无对齐叠加（`__approachAlign = null`）→ 对接段几何与 BF 版逐帧一致 |
| 构图 | `.tmp/bg-sheet-1.jpg`（ap-000..033 16 帧 4 列）：白幕 → 站体偏右上完整入画（右缘接近舷窗边未裁）→ 随距离向准星滑入 → 末段居中微漂；ap-007 站体右偏约 46 px，外环辐射条与地球弧形成透视，不再是同心圆 |
| 对接港曝光（`python .tmp/bg-exposure.py`） | 门盘中心 r=28px：旧 `be-rocket-2/618` 均值 231.6 / std 2.2（p5 229.3 / p90 232 / max 235.3）→ 新 `bg-approach-1/ap-033` 227.3 / 11.4（p5 195.3 / p90 233 / max 242）；r=40：231.5 / 2.7 → 228.4 / 8.8。并排对照 `.tmp/bg-port-compare.png`、2× 裁剪 `.tmp/bg-crop-new-033.png`：青蓝目标灯环、舱门刻度、T 形筋读出；对接段侧位机位港面细节同步变清楚（bg-approach-1/dk-02）且无过曝 |
| 全流程回归 `.tmp/be-stall.mjs`（`.tmp/bg-stall.log` / `bg-stall.json`） | `arrived true`、9603 帧、`errors 0`；>0.2 s 仅 2 处：24.39 s 0.292（切镜）、27.97 s 0.275（门户 compile）—— 与 BF 基线（`bf-stall2.log`：0.679 切镜 / 0.258 换景）同位置且更小；STALL WINDOW 292 ms、events>40ms 0 |
| 门禁 | `npm run build` ✓（6.76 s）；`npx eslint src` 0 error / 80 warning（与基线同）；`npx vitest run` 32 文件 440 通过（+10） |

### 截图 / 数据

| 路径 | 内容 |
|---|---|
| `screenshots/bg-approach-1/`（43 张 + report.json） | 最终参数实拍：`ck-00..03` 座舱尾段 → `ap-000` 白幕切入 → `ap-001` 偏轴首帧（10.0 km）→ … → `ap-033`（106 m，门盘细节）→ `dk-00..04` 对接前 5 帧 |
| `screenshots/be-rocket-2/618`、`420` | 旧版对照（同心居中 / 平白门盘） |
| `.tmp/bg-approach.mjs` · `.tmp/bg-sim.mjs` · `.tmp/bg-sheet-1.jpg` · `.tmp/bg-sheet-cockpit.jpg` · `.tmp/bg-exposure.py` · `.tmp/bg-port-compare.png` · `.tmp/bg-crop-new-033.png` · `.tmp/bg-stall.log` · `.tmp/bg-stall.json` | 探针脚本、离线仿真、拼图与对照裁剪、帧间隔日志 |

### 范围 / 已知局限

- 改动：`src/three/rocket/approachAlign.ts`（新）、`src/three/__tests__/approachAlign.test.ts`（新）、`src/three/rocket/ApproachTarget.tsx`、`docs/REFACTOR-STATUS.md`。
- 未改：`approach.ts` 状态机 / 时长 / 距离曲线（`APPROACH_START 12000`、`APPROACH_GAIN 0.32`、`APPROACH_SPEED_MAX 2500`、`DOCK_RANGE 100`、`DOCKING_DURATION 7.0` 全部不动 → HUD 读数与「距离=读数」口径不变）、GLB / 贴图、HUD、gallery、对接段 `DockingCamera` / `dockingSway`。
- 已知局限：
  - 门盘整体亮度仍偏高（均值 227）：底色来自 `toneMappingExposure 1.18` + keyLight / 环境光，补光只占一部分；本阶段只收到「结构读得出来」为止，未动全局曝光（会影响全场景）。
  - 偏移角在 1.4 km→1.0 km 一段因 hunt 正峰总偏移出现小幅回升（2.21°→2.74°），随后递减到 0 —— 设计如此（极限环），如觉得像「飘走」可把 `HUNT_YAW` 降到 0.6° 或把 `HUNT_FADE` 收到 320，未再调。
  - COCKPIT 段站体半埋月平线 / `ALT 720 m` 冻结、对接几何「侧身贴港」、交会切入 / 门户 compile（0.27–0.28 s）/ 白幕 / 到站 +3 program 的残留单帧：仍为既有议题，本阶段未动。
  - 交会起始 12 km 张角 48° 属 §201 设计口径（文档已注「非缺陷」）。
  - 实拍期间游戏事件 toast「⚠ 太阳能舱阵列」挂在画面上缘（事件系统随机弹出，与 BG 无关）。
  - 工作树里另有非本阶段的他人未提交改动：`src/three/StationPrewarm.tsx`（§BE-3 常驻轮询）、`docs/REFACTOR-STATUS.md` 对应一行、`src/ui/GalleryFilmPlayer.tsx` —— 均未纳入本次提交、未回滚。
- **复现命令**：

```powershell
npm run build; npx eslint src; npx vitest run
node .tmp/bg-approach.mjs bg-approach-1              # 43 张 + report.json（trace 含 __approachAlign / 站体局部位置）
python .tmp\bg-exposure.py screenshots\be-rocket-2\618-*.jpg screenshots\bg-approach-1\ap-033-*.jpg
node .tmp/be-stall.mjs > .tmp/bg-stall.log           # arrived true / errors 0 / >0.2s 仅切镜与门户 compile
```
---

## 坐火箭过场 · 阶段 BH：座舱滑行弹道（ALT 爬升 / VEL 回落）+ 外圈月面远地形重做（2026-12-20）

**起因**：BG 收尾后复核 COCKPIT 段（ROCKET_COCKPIT，12 s 停留）实拍，确认两个观感问题：

1. **窗外"悬停"**：MECO 后箭体位移被 `liftTime()` 钉死在关机时刻（BG 之前就这样，只是当时没人盯着 HUD 看）——月面在窗外一动不动（只剩 2.9°/s 缓滚），而 HUD 的 VEL 还写着 142→133 m/s、ALT 恒 721 m。「速度不为零、高度不动」读起来像悬停。
2. **外圈远地形不像月面**：细地形盘（220 单位见方）之外是一片方形 `LunaFarTerrain` —— 平面无贴图、网格太粗（每格 30+ 单位）、顶点色按 sRGB 当线性用导致过暗，与细地形之间有一圈 z-fight 斑点，天际线呈折线黑山。座舱段 80% 的窗外画面都是它（远景、地平线、俯视），几乎把细地形盘上辛苦做的月面细节全抵消。
3. 已记录但本阶段不动的遗留：到站白幕单帧（偶发大停顿见下）、APPROACH 起段门户 compile 的 2–4 次 0.27–0.50 s 单帧、交会起始 12 km 张角 48°（§201 设计口径）。

### 设计 / 实现

| # | 改动 | 文件 |
|---|---|---|
| 1 | 新增纯函数模块 `coast.ts`：`LUNAR_G = 1.62` m/s²、`LUNAR_G_UNITS = 0.162` 单位/s²（1 单位 = 10 m）；唯一可变累积器 `coastClock { cut, t }` + `resetCoast()` + `advanceCoast(cut, dt)`（cut 变化自动归零、dt ≤ 0 不计）；`coastAt(cut, dt)` → `{ dt, lift, downrange, altitude, speed }`：`v0 = riseSpeedAt(cut)`（MECO 瞬间竖直速度）、`lift = v0·Δ − ½·g·Δ²`、`speed = max(0, v0 − g·Δ)`、`altitude = (rocketLiftAt(cut) + lift)·10`、`downrange = sin(PITCH_MAX)·lift`（与动力段 `downrangeAt` 同斜率 → 位置连续、无折角）。cut = null 返回全零 | `src/three/rocket/coast.ts`（新） |
| 2 | 接线：`LunarRocket` 的 `inSequence` 纳入 `EVA_WALK`；`gs === 'ROCKET_COCKPIT' && cut ≠ null` 时 `advanceCoast(cut, min(delta, 0.25))`，`cut === null` 时 `resetCoast()`；`lift = rocketLiftAt(lt) + coast.lift`、`dr = downrangeAt(lt) + coast.downrange`；`qRoll` 在 EVA_WALK 期间保持当前滚转（出舱箭体不跳回 0°）；DEV 探针 `__flight.coast`（= coastClock.t） | `src/three/LunarRocket.tsx` |
| 3 | 遥测同源：`CockpitView` COCKPIT 段 `coastAt(launchClock.cut, coastClock.t)` → `altitude / speed`（删掉旧的假速度公式 `1.4·max(0,lt−1.25)+1.3` 及 0.6 %/s 衰减，旧 ALT 读的是冻结的 `rocketLiftAt(lt)`）；APPROACH / DOCKING 段改读地球轨道标称值 `ORBIT_ALT_KM = 412.5` / `ORBIT_VEL_KMS = 7.66`（与站内遥测屏 `ALT 412.5 km / VEL 7.66 km/s` 同口径） | `src/three/CockpitView.tsx` · `src/three/rocket/cockpit.ts` |
| 4 | HUD：APPROACH/DOCKING 分支的 ALT 行改 `(t.altitude/1000).toFixed(1)` + `km`；COCKPIT 分支仍 m（带千分位，如 `1,088 m`） | `src/ui/CockpitHud.tsx` |
| 5 | 站体预热（COCKPIT 段）：`visible` 纳入 `ROCKET_COCKPIT` —— 站心在座椅前下方 1420 单位、比外圈月面低 1.2 km，整环埋在月面以下，画面里看不到；留它可见是让 195 张贴图 / 着色器在 12 s 滑行里先上传编译完，不再全压到 APPROACH 首帧。新增 `lit = APPROACH ‖ DOCKING`：`syncRig()` 后 `if (!lit) muteRig()` —— 否则站体两盏平行光全局提亮外圈月面把它冲成灰白（bh-probe-11 实测） | `src/three/rocket/ApproachTarget.tsx` |
| 6 | `lunarMicroMaps()` 增加 `normalMap`（`lunar_micro_normal.jpg`），外圈远地形与细地形共用同一套 micro 贴图周期 | `src/three/rocket/rocketTextures.ts` |
| 7 | `LunaFarTerrain.tsx` 整文件重写：方形边界 → **圆形远缘过渡环**（内边 r(θ) = HALF/max(|cosθ|,|sinθ|) 贴细地形方边、内圈压低 0.3 沉入细地形下无 z-fight；`HALF = TERRAIN_SIZE/2 − 0.5`、`OUTER = 2400`、`RINGS = 88`、`SEGS = 192`）· `playerGroundLuna(x,z)` 高度 + 几何陨石坑场（三层：420/120/46 个坑，半径 8–30 / 18–46 / 26–114 单位，`craterAt` 碗 + 坑沿 `h += −d·bowl + 0.34d·rim`，沿 `shade` 0.78–1.16）· 顶点色为围绕 1.0 的亮度调制 `k = clamp(1.02 + (lum−0.36)·0.85, 0.92, 1.22) · cShade`（修旧版 sRGB 当线性过暗 + 无坑明暗）· **细节法线图** `makeCraterNormalTexture()`：512² canvas、`DETAIL_TILE_UNITS = 384`、96 个坑（R 12–86 px）3×3 环绕绘制可平铺、中心差分算切线法线 strength 1.05、RepeatWrapping + NoColorSpace、`repeat = 2200/384`；材质 `normalMap = craterNormal ?? micro.normalMap`、`normalScale 0.9`、`vertexColors`；`UV_HALF = 1100` → `lunarMicroMaps(160)`（13.75 单位/铺，与细地形 220/16 同周期）+ `roughnessMap` | `src/three/LunaFarTerrain.tsx`（重写） |
| 8 | 单测 11 条：cut=null 全零 · MECO 瞬间（Δ=0）lift=0 且 altitude=rocketLiftAt(cut)·10 · Δ=12 s 读数（alt 720→2315 m、speed 143→123 m/s）· 速度 = v0 − g·Δ（世界单位口径）· 远点（v→0）后 lift 转负回落、speed 夹 0 · downrange 与 lift 同斜率 sin(PITCH_MAX) · 单调性（Δ<Δ远点前 lift 增）· advanceCoast：cut 变归零 / dt≤0 不加 / cut null 复位 · resetCoast · 常量自洽（LUNAR_G_UNITS = LUNAR_G/UNIT_METERS） | `src/three/__tests__/coast.test.ts`（新） |

### 量化（旧 → 新）

| 项 | 旧（BG） | 新（BH） |
|---|---|---|
| COCKPIT 段 ALT | 恒 721 m（冻结） | 按滑行秒数递进：Δ=12 s → 2,315 m；bh-verify 实拍（中途 F 出舱 1.4 s 冻结、回舱后 hold 重计 → 滑行累计 16.95 s）：`hold 2.67: 1,094 m`、`hold 12: 2,905 m` |
| COCKPIT 段 VEL | 142 → 133 → 缓慢衰减的假读数 | 143 → 123 m/s（Δ=12 s；月 g = 1.62 m/s² 减速），Δ=16.95 s → 115 m/s |
| COCKPIT 段窗外位移 | 0（仅 2.9°/s 缓滚） | Δ=12 s：竖直 +159.5 单位（1,595 m）、下程 +159.5·sin50° ≈ +122 单位；实拍 bh-probe-12 hold 1.2→11.3 s alt 891 → 2,228 m、cam y 112.86 → 246.54 |
| 外圈远地形 | 方形平板、无贴图、粗网格、sRGB 当线性过暗、与细地形 z-fight | 圆形过渡环 + 3 层几何坑 + 384 单位平铺细节法线图 + 亮度调制顶点色；接缝亮度 far 70,80,89 vs tile 63,72,81（bh-probe-7）→ 提亮后与细地形相接（bh-probe-10/12） |
| APPROACH HUD ALT | 2,905 m（沿用月面高度） | 412.5 km（地球轨道标称，与站内遥测屏同口径） |

### 外圈远地形实拍迭代（A/B 对照，`screenshots/bh-probe-1…12`）

| 探针 | 结果 |
|---|---|
| bh-probe-1（基线） | 站环半埋月平线、橙天、远地形一片黑 —— 复现问题 |
| bh-probe-2 | 只修绕序 → 深棕平涂 + 折线黑山 + 接缝锯齿斑块 |
| bh-far-1（诊断） | `a-far-red.jpg`（材质置红 → 整片深色区=外圈，细地形边缘红斑=z-fight 重叠带）；`b-nofog.jpg`（关雾后外圈近黑 → 问题在反照率/受光而非雾） |
| bh-probe-3 | 重写为灰贴图外圈：色调对上但平坦无细节 |
| bh-probe-4 | 随机事件污染截图 → probe 补 `eventsEnabled:false` + 清事件（之后干净） |
| bh-probe-5/6 | 加坑但可见楔形区几乎无坑（node 验算可见区仅 2 个近场坑、max\|h\| 3.35） |
| bh-probe-7 | 420/120/46 三层坑 + micro normalMap → 柔和明暗但无清晰环形山 |
| bh-probe-8 | 加 canvas 细节法线图 → 环形山清晰，但整体偏暗（far 29–64 vs tile 58–112） |
| bh-probe-9 | 提亮基准 1.02、strength 1.05 → 亮度对上，但 256 单位平铺可见重复（两个同形暗斑） |
| bh-probe-10 | `DETAIL_TILE_UNITS` 256 → 384、中景坑 150 → 120 → 单屏无重复 |
| bh-probe-11 | 站体 COCKPIT 预热可见 + 灯亮 → 外圈被两盏平行光冲白 → 加 `lit` 仅 APPROACH/DOCKING 开灯 |
| bh-probe-12（最终） | 环形山月面观感正常、无站环穿帮；遥测 hold 1.2→11.3 s：alt 891 → 2,228 m、vel 141 → 124 m/s、cam `[8.03,112.86,−78.9] → [8.07,246.54,−181.34]`、el −64.56° → −56.59°；COCKPIT → APPROACH ≈ 24.5 s；errors 0 |

### 验收（实拍 + 探针 `.tmp/bh-verify.mjs` → `screenshots/bh-verify-1/` + 全流程 `.tmp/be-stall.mjs`）

| 项 | 结果 |
|---|---|
| COCKPIT HUD（`s2-cockpit-hud.jpg`） | `FLIGHT DATA  ALT 1,088 m  VEL 138 m/s  THR 0%  FUEL 60%`（hold 2.67，`__cockpit.altitude 1094`）✓ 千分位 + m |
| F 出舱 EVA_WALK（`s3-eva-walk.jpg`） | 入舱态 hold 4.95：lift 140.690 / dr 99.342 / coast 4.950；1.4 s 后逐项完全相同（位姿冻结 ✓）；再按 F 回舱 → hold 0.6、coast 5.550、lift 148.674（从原处续上、无跳变 ✓） |
| APPROACH HUD（`s4-approach-hud.jpg`） | `RANGE 5.78 km  RATE −2235.0 m/s  ETA 00:02.5  ALT 412.5 km`；`__cockpit.altitude 412500 / speed 7660` ✓ |
| 到站（`s5-station-arrived.jpg`） | SCENE_TRANSITION → FPS_ACTIVE（station）间隔 2.35 s，无长停顿；站内场景正常、errors 0 |
| 月面步行外圈回归（`s1-surface-far.jpg`） | 基地旁望向远缘：地平线连续、无接缝斑点；远地形与细地形亮度相接 |
| 全流程回归 3 次（`.tmp/bh-stall.log` / `bh-stall2.log` / `bh-stall3.log`） | ① `arrived true` 9,325 帧 / errors 0；APPROACH 前 3 s 4 次单帧 0.28–0.46 s；SCENE_TRANSITION 0.267 s。② `arrived true` 9,108 帧 / errors 0；APPROACH 2 次 0.34 / 0.50 s；**SCENE_TRANSITION 一次 18.66 s（见局限）**。③ `arrived true` 9,554 帧 / errors 0；APPROACH 3 次 0.28–0.48 s；无 SCENE_TRANSITION 卡顿。④ `bh-verify-1`：errors 0、全流程 56 s、无 >0.5 s 单帧 |
| 门禁 | `npm run build` ✓（12.77 s）；`npx eslint src` 0 error / 80 warning（与基线同）；`npx vitest run` 33 文件 451 通过（+11，`coast.test.ts`） |

### 截图 / 数据

| 路径 | 内容 |
|---|---|
| `screenshots/bh-verify-1/`（5 张 + report.json） | `s1-surface-far`（步行远缘）· `s2-cockpit-hud`（COCKPIT HUD 1,088 m）· `s3-eva-walk`（出舱位姿冻结）· `s4-approach-hud`（ALT 412.5 km）· `s5-station-arrived`（到站站内） |
| `screenshots/bh-probe-12/`（6 张 + report.json） | **最终外圈观感版**：`ck-0-13.34s-hold1.2.jpg` … `ck-5-23.41s-hold11.3.jpg` |
| `screenshots/bh-probe-1…11/` · `bh-far-1/` · `bh-layers-1/` | 迭代对照（基线 / 置红诊断 / 关雾 / 灰贴图 / 加坑 / 法线图 / 提亮 / 平铺重复 / 灯冲白） |
| `.tmp/bh-probe.mjs` · `.tmp/bh-verify.mjs` · `.tmp/be-stall.mjs` · `.tmp/bh-stall*.log` · `.tmp/bh-verify.log` | 探针脚本与日志 |

### 范围 / 已知局限

- 改动：`src/three/rocket/coast.ts`（新）、`src/three/__tests__/coast.test.ts`（新）、`src/three/LunaFarTerrain.tsx`、`src/three/rocket/rocketTextures.ts`、`src/three/LunarRocket.tsx`、`src/three/CockpitView.tsx`、`src/three/rocket/cockpit.ts`、`src/three/rocket/ApproachTarget.tsx`、`src/ui/CockpitHud.tsx`、`docs/REFACTOR-STATUS.md`。
- 未改：`rocket/approach.ts` 状态机与时长曲线、对接段 `DockingCamera` / `dockingSway`、HUD 其它行、GLB / NASA 贴图、站内场景、gallery。
- 已知局限：
  - **到站白幕偶发大停顿（既有议题，非 BH 引入）**：3 次全流程回归中 1 次复现 —— `bh-stall2.log`：SCENE_TRANSITION 首帧 18.66 s，`progs 180 → 219`（+39 个站内 program），`getProgramParameter` 每次 ~0.7 s 同步等链接；`__stationPrewarm` 显示门户预热已完成（756 mesh / dir1 pt47 hemi1 amb1 / rounds 1 / hostMs 12）、hist0 与 histLast 灯表一致。即「预热门户与站内实景的 cacheKey 偶发失配」，BE-3 文档已记过同款偶发 18.9 s；另两次回归（bh-stall、bh-stall3）与 bh-verify-1 均未复现。`StationPrewarm.tsx` 为他人未提交改动区，本阶段未动。
  - APPROACH 起段（切镜后 1–4 s）仍有 2–4 次 0.27–0.50 s 单帧（门户 compile + `texSubImage2D` 67–75 ms），与 BG 基线（2 次 0.28–0.29 s）同量级，本阶段未调。
  - F 出舱再回舱后 `CockpitView.enter()` 会把 hold 重置为 0（座舱停留重新计 12 s）；属既有 `enter()` 行为，本阶段只保证位姿/滑行时钟不跳变。
  - `EVA_WALK` 期间屏幕 HUD 走的是步行 HUD（`行走 WALK` + WASD 提示），非座舱 HUD。
  - 外圈细节法线图为 384 单位平铺：单屏（座舱 fov 66°、高度 0.7–2.9 km）无可见重复，贴地静止近距离盯视仍有极限情况下的平铺风险。
  - 实拍期间随机事件 toast「⚠ 太阳能舱阵列」/红色暗角会挂在画面上缘（事件系统随机弹出，与 BH 无关）。
  - 工作树里另有非本阶段的他人未提交改动：`src/three/StationPrewarm.tsx`、`docs/REFACTOR-STATUS.md` 对应一行、`src/ui/GalleryFilmPlayer.tsx` —— 均未纳入本次提交、未回滚。
- **复现命令**：

```powershell
npm run build; npx eslint src; npx vitest run
node .tmp/bh-probe.mjs bh-probe-12          # COCKPIT 6 张 + report.json
node .tmp/bh-verify.mjs                     # 5 张 + HUD/EVA/APPROACH/到站 校验（report.json）
node .tmp/be-stall.mjs > .tmp/bh-stall3.log # 全流程回归：arrived true / errors 0
```
---

## 坐火箭过场 · 阶段 BI：过场期间事件 HUD / 染色叠加屏蔽 + EVA 专属提示（2026-12-20）

**起因**：BH 实拍验收截图（`screenshots/bh-verify-1/s2/s3/s4`）里，座舱与出舱画面被「经营 HUD」污染：

1. **设施告警条压在座舱 T+ 计时上**：`App.tsx` 行走态的 `<FacilityAlerts compact />` 容器没有 `data-walk-hide` 也不判过场态 —— `s2-cockpit-hud` / `s4-approach-hud` 顶部的「⚠ 太阳能舱阵列」就是它。
2. **EVA 出舱整屏红晕**：`DangerVignette.evaluate` 只排除了 `ROCKET_COCKPIT / ROCKET_APPROACH / ROCKET_DOCKING` 三态，`EVA_WALK`（及登舰 / 飞行 / 换景）仍按月面危险语义亮红色四角（`s3-eva-walk`）。
3. **EVA 套着步行 HUD**：`CameraModeLayer` 的过场退场名单没有 `EVA_WALK` —— 徽标写「行走 WALK」、提示条写「空格跳跃 · C 蹲下 · V / ESC 返回」、右下角还挂着「返回俯瞰 · V」；且 V / ESC 此时仍会调 `exitWalk()`，把 `cameraMode` 切去 ORBIT/TRANSITION，与独占相机的 `EvaView`（`inputOwner='eva'`）抢所有权。
4. **EventFX 在过场里照常演出**：`LunaScene` 的 `fxCloak` 只在 APPROACH/DOCKING 遮挡，COCKPIT / FLIGHT / EVA 期间太阳风暴的橙红方向光（强度 1.5）与日冕红染仍会映到舷窗外景；`EventStrip` / `EventTutorial` / `WalkTutorial` 也没有过场判断。
5. 同时记下未决遗留：到站白幕偶发 18.66 s 单帧（BH 已记；本轮 6 次诊断探针 `.tmp/bh2-probe-1…6.log` 全部未复现，仍为开放议题）。

### 设计 / 实现

| # | 改动 | 文件 |
|---|---|---|
| 1 | 新增纯函数 `inRocketSequence(gs)`：`ROCKET_BOARDING / ROCKET_FLIGHT / ROCKET_COCKPIT / EVA_WALK / ROCKET_APPROACH / ROCKET_DOCKING / SCENE_TRANSITION` 7 态为 true；`CINEMATIC` 不在此列（仍走通用演出逻辑）。各 UI / 特效统一调它，不再各写一份状态名单 | `src/game/viewMachine.ts` |
| 2 | 单测 2 条：穷举 `GameFlowState` 全部 12 个枚举值（7 true / 5 false）· `CINEMATIC` 为 false | `src/game/__tests__/viewMachine.test.ts` |
| 3 | `EventStrip`：selector 增加 `gameState`，`inRocketSequence` 时返回 null（电影镜头期间不叠经营预警条；回到月面状态未变会自动重新出现） | `src/ui/EventStrip.tsx` |
| 4 | `DangerVignette.evaluate`：原三态排除改为 `if (inRocketSequence(s.gameState)) return OFF` —— 覆盖登舰 / 飞行 / 座舱 / EVA / 交会 / 对接 / 换景 | `src/ui/fx/DangerVignette.tsx` |
| 5 | `EventFX`：订阅 `gameState`，过场中 `solar / meteor / quake` 强度在源头清零（EventLights 仍在灯表里、只强度归零 → 不触发灯数变化重编）；过场结束自动恢复 | `src/three/EventFX.tsx` |
| 6 | `EventTutorial`：过场中不触发弹出（`fired` 不置位、`gameState` 变化重跑 effect → 回到月面才弹）；已弹出时过场中也隐藏 | `src/ui/EventTutorial.tsx` |
| 7 | `App.tsx` 行走态 `<FacilityAlerts compact />` 容器：加 `!inRocketSequence(gameState)` 条件（即实拍里压住 T+ 计时的「⚠ 太阳能舱阵列」） | `src/App.tsx` |
| 8 | `WalkTutorial`：过场中不显示、也不消耗 8 s 自动收起计时（回到月面再教学） | `src/ui/WalkTutorial.tsx` |
| 9 | `CameraModeLayer`：退场判定改用 `inRocketSequence`，`EVA_WALK` 例外保留准星与提示；EVA 徽标改「舱外行走 EVA」、隐藏「返回俯瞰 · V」按钮；EVA 期间 V / ESC 不再调 `toggleCameraMode` / `exitWalk`（只让浏览器释放指针锁） | `src/ui/CameraModeLayer.tsx` |
| 10 | `WalkReticle` → `InteractPrompt` 增 `evaView`：EVA 提示条改「WASD 平移 · 空格上升 · Shift 下降 · F 回舱」（降级态追加「点击画面锁定鼠标视角」），与 `EvaView` 实际键位（WASD / Space / Shift / F）一致 | `src/ui/WalkReticle.tsx` · `src/ui/InteractPrompt.tsx` |

### 验收（实拍探针 `.tmp/bi-probe.mjs` → `screenshots/bi-verify-1/`，1 次通过）

探针流程：月面步行正对照（注入 预警×2 + 激活事件×1 + 设施受损）→ 清空 → 登舰 → **在 COCKPIT / EVA / APPROACH 全程保持注入状态**逐段采样 ⇒ 断言过场中全部让位。

| 采样点 | 结果 |
|---|---|
| `p0-surface-control`（正对照，FPS_ACTIVE WALK） | `facAlerts=1` · `vignetteOn=true` · `fxKinds=["Group","Group"]`（太阳风暴 + 陨石雨演出组已挂）· `walkTutorial=1` · `eventTutorial=1` · `stripWarnText=true` —— 注入生效 ✓ |
| `s1-cockpit-injected`（ROCKET_COCKPIT，注入仍在：`nWarn=2 nActive=1 fac0Damaged=true`） | `facAlerts=0` · `vignetteOn=false` · `stripWarnText=false` · `fxKinds=[]` · `eventTutorial=0` · `walkTutorial=0` ✓ |
| `s2-cockpit-hud`（`s2-cockpit-hud.jpg`） | 座舱 HUD 干净：`FLIGHT DATA ALT 1,137 m VEL 138 m/s THR 0% FUEL 60%` / `VEHICLE S-II 滑行·MECO`；顶部只有 `COCKPIT · CONTROL TRANSFERRED` 与 T+ 计时，无告警条、无红晕 ✓ |
| `s3-eva-enter / s3-eva-walk`（`s3-eva-walk.jpg`） | 徽标「舱外行走 EVA」· 提示条「WASD 平移 · 空格上升 · Shift 下降 · F 回舱」· `toggleBtn=0`（无「返回俯瞰」）· `vignetteOn=false` · `facAlerts=0` · `fxKinds=[]` ✓ |
| `s3-eva-after-V`（EVA 中按 V） | `gs=EVA_WALK` 且 `cam=WALK` 不变（V 不再触发相机切换）✓ |
| `s3-eva-return` | 回舱 `ROCKET_COCKPIT`：`badge=""` · `hint=""` · `toggleBtn=0`，恢复纯过场画面 ✓ |
| `s4-approach`（`s4-approach.jpg`） | `RANGE 3.23 km RATE −1368.3 m/s ALT 412.5 km`；无红晕、无告警条、`fxKinds=[]` ✓ |
| `s5-station-arrived`（`s5-station-arrived.jpg`） | 到站 `FPS_ACTIVE / view=station`：徽标回「行走 WALK」、`toggleBtn=1`、提示条回步行键位 —— 站内正常步行 HUD 恢复 ✓ |
| 全流程 | `arrived true` · `errors 0` · 单次 ~70 s |
| 门禁 | `npm run build` ✓（6.66 s）；`npx eslint src` 0 error / 80 warning（与基线同）；`npx vitest run` 33 文件 453 通过（+2，`viewMachine.test.ts` 由 46 → 48） |

### 截图 / 数据

| 路径 | 内容 |
|---|---|
| `screenshots/bi-verify-1/`（6 张 + report.json） | `p0-surface-warn`（月面正对照：红天 + 红晕 + 告警）· `s1-cockpit-warn-suppressed`（注入下座舱仍干净）· `s2-cockpit-hud`（COCKPIT HUD）· `s3-eva-walk`（舱外行走 EVA + EVA 键位提示、无红晕）· `s4-approach`（交会段干净）· `s5-station-arrived`（到站恢复步行 HUD） |
| `.tmp/bi-probe.mjs` · `.tmp/bi-probe-1.log` · `screenshots/bi-verify-1/report.json` | 探针脚本 / 日志 / 逐采样点 DOM + store 快照 |
| `.tmp/bh2-probe.mjs` · `.tmp/bh2-probe-1…6.log` | 到站卡顿诊断探针（BH 遗留议题，6 次全 clean、未复现） |

### 范围 / 已知局限

- 改动：`src/game/viewMachine.ts`、`src/game/__tests__/viewMachine.test.ts`、`src/ui/EventStrip.tsx`、`src/ui/fx/DangerVignette.tsx`、`src/three/EventFX.tsx`、`src/ui/EventTutorial.tsx`、`src/App.tsx`、`src/ui/WalkTutorial.tsx`、`src/ui/CameraModeLayer.tsx`、`src/ui/WalkReticle.tsx`、`src/ui/InteractPrompt.tsx`、`docs/REFACTOR-STATUS.md`。
- 未改：到站卡顿相关（`StationPrewarm.tsx` / `warmPrograms.ts` / `StationInterior.tsx`）、`EvaView` / `CockpitView` 相机逻辑、火箭弹道与机位、站内场景、gallery。
- 已知局限：
  - **到站白幕偶发 18.66 s 单帧（开放议题，非 BI 引入）**：BH 时 9 次全流程出现 1 次；本轮 6 次诊断探针（`.tmp/bh2-probe-1…6.log`）全部未复现（每次仅 `NEW 7` = PostFX pass 正常重编；`histSigs` 全程单一、门户无 remount；BIG 仅 APPROACH 段 0.41–0.72 s 单帧）。静态推理指向 `StationPrewarm` 门户与站内实景某一 program 的 cacheKey 偶发失配（ShaderMaterial stage id 随 `WebGLShaderCache.remove` 变化等假设），尚未证实，需更高复现率或线上埋点再定位。
  - APPROACH 起段仍有 2–4 次 0.27–0.50 s 单帧（门户 compile + `texSubImage2D`），与 BG/BH 基线同量级，本阶段未调。
  - EVA 回舱后 `CockpitView.enter()` 会把 hold 重置为 0（座舱停留重新计 12 s），既有 `enter()` 行为未改。
  - 过场中隐藏的 `EventStrip` / `WalkTutorial` 等回到月面后自动恢复；过场期间发生的「设施受损 / 预警」不会丢，但玩家是在回到月面后才看到（属预期）。
  - `p0-surface-cleared` 采样时 `DangerVignette` 仍为 `is-on` —— 是月面「电力赤字 / 过热」中危 1.2 s 防抖在 store 高频更新下被不断顺延（既有行为，非本阶段引入；过场中已被源头截断）。
  - 工作树里另有非本阶段的他人未提交改动：`src/three/StationPrewarm.tsx`、`docs/REFACTOR-STATUS.md` §BE-3 对应一行、`src/ui/GalleryFilmPlayer.tsx` —— 均未纳入本次提交、未回滚。
- **复现命令**：

```powershell
npm run build; npx eslint src; npx vitest run
node .tmp/bi-probe.mjs    # 6 张 + report.json：正对照 / 座舱注入 / EVA / 交会 / 到站
```
---

## 坐火箭过场 · 阶段 BJ：EVA 出舱往返连续性（回舱延续停留计时与视线，不重计 12 s）（2026-12-20）

**起因**：BI 收尾后复查 BH 已记的局限「F 出舱再回舱后 `CockpitView.enter()` 把 hold 重置为 0」：玩家在座舱段按 F 出舱看一圈（1–2 s）再按 F 回舱，座舱停留被重新计满 12 s —— 观感上「回舱 = 滑行时间倒带」，`bh-verify` 实测回舱后 hold 0.6、`coast 5.55` 而 `hold` 回到 0，整段 COCKPIT 墙面时长从 12 s 变成 ~25.7 s。视线也被掰回正前方（`yaw / pitch = 0`），玩家出舱前转头看的地球/月面方向丢失。

**设计**：只有「`EVA_WALK → ROCKET_COCKPIT`」（F 出舱后 F 回舱）算「延续」：出舱只是出去转一圈，回来仍坐在同一段滑行里 —— 保留 `hold / yaw / pitch`，只重做 1.25 s 落座过渡（`blend` 0→1）；其余入口路径（`ROCKET_FLIGHT` 移交 / `APPROACH` 段 / 新一轮发射）一律从零开始，与旧行为一致。判定抽成纯函数 `cockpitEnterResumes(gs, prevGs)`，由 `CockpitView` 记录上一帧 `gameState` 调用。

### 设计 / 实现

| # | 改动 | 文件 |
|---|---|---|
| 1 | 新增纯函数 `cockpitEnterResumes(gs, prevGs)`：仅 `gs === 'ROCKET_COCKPIT' && prevGs === 'EVA_WALK'` 返回 true | `src/three/rocket/cockpit.ts` |
| 2 | 单测 6 条：仅 EVA→COCKPIT 延续 · 首次移交（FLIGHT / BOARDING / SCENE_TRANSITION / null）不延续 · 非座舱目标态（APPROACH / EVA / FPS_ACTIVE / DOCKING / 空串）不延续 · `COCKPIT_HOLD === 12`（延续不改上限）· `cockpitOwnsState` 回归（COCKPIT/APPROACH true、含 EVA_WALK/DOCKING/FLIGHT 的 7 态 false） | `src/three/__tests__/cockpit.test.ts`（新） |
| 3 | `CockpitView`：新增 `prevGs` ref（每帧末尾记录 `gameState`）；`enter(resume = false)` 仅 `!resume` 时归零 `hold / yaw / pitch`（`blend = 0` 与 `ending = false` 照旧 → 落座过渡照做）；`useFrame` 调 `enter(cockpitEnterResumes(gs, prevGs.current))` | `src/three/CockpitView.tsx` |

### 验收（实拍探针 `.tmp/bj-probe.mjs` → `screenshots/bj-verify-1/`，1 次通过）

流程：进入 COCKPIT 后 `hold ≈ 1.1` 用 `__cockpitLook(0.6, 0.1)` 设定视线 → `hold ≥ 4.8` 记录 P2 → 按 F 出舱 → 1.2 s → 按 F 回舱 → 采样 → 继续自动交会 → 到站。

| 采样点 | 实测（`__cockpit` / `__flight` / `__game`） |
|---|---|
| `p1-look-set`（wall 13.58） | `hold 1.49 · yaw 0.60 · pitch 0.10 · blend 1 · ALT 930 m · VEL 140 m/s` |
| `p2-before-eva`（wall 16.89） | `hold 4.80 · yaw 0.60 · pitch 0.10 · lift 138.668 · coast 4.80 · ALT 1,386 m · VEL 135` |
| `p3-eva-enter`（wall 17.49） | `EVA_WALK` · `hold 4.81`（冻结）· `lift 138.724 · coast 4.81` |
| `p3-eva-walk`（1.2 s 后，wall 18.70） | 逐项与出舱瞬间相同（座舱计时 / 滑行时钟 / 视线全部冻结）✓ |
| `p4-after-return-350ms`（wall 19.14，`s2-cockpit-returned.jpg`） | `ROCKET_COCKPIT` · **`hold 5.24`（= 4.81 + 回舱后 ~0.43 s 实际增量，不是 ~0.35 的重置值）** · `yaw 0.60 · pitch 0.10` 保持 · **`blend 0.347`**（落座过渡重走）· `ALT 1,445 m`（滑行续上） |
| `p5-after-return-1.35s`（wall 20.18，`s3-cockpit-resumed.jpg`） | `hold 6.28` 继续递增 · `blend 1` · `yaw 0.60` · `ALT 1,584 m · VEL 132` |
| `p6-approach`（wall 27.97，`s4-approach.jpg`） | `hold 12.0`（到上限自动进交会，未多停）· `ALT 412.5 km · VEL 7.66 km/s` |
| `p7-arrived`（`s5-station-arrived.jpg`） | `FPS_ACTIVE / view=station` · `arrived true` · `errors 0` |
| COCKPIT 段墙面时长 | **14.01 s**（= 12 s 停留 + 1.7 s EVA 暂停 + 落座/时钟开销）；旧行为 ≈ 12 + 1.7 + 12 ≈ 25.7 s → 省 ~11.7 s |
| 门禁 | `npm run build` ✓；`npx eslint src` 0 error / 80 warning（与基线同）；`npx vitest run` 34 文件 459 通过（+1 文件 +6 条） |

### 截图 / 数据

| 路径 | 内容 |
|---|---|
| `screenshots/bj-verify-1/`（5 张 + report.json） | `s1-cockpit-look`（设定侧视 0.6 rad）· `s2-cockpit-returned`（回舱 350 ms：落座过渡中、T+ 计时与告警窗口 T-6.8s 连续）· `s3-cockpit-resumed`（回舱 1.35 s：落座完成、视线仍在原方向、T-5.8s）· `s4-approach`（交会）· `s5-station-arrived`（到站） |
| `.tmp/bj-probe.mjs` · `.tmp/bj-probe-1.log` · `screenshots/bj-verify-1/report.json` | 探针脚本 / 日志 / 采样快照（`summary.resumeHoldDelta 0.44 · yawBefore/After 0.6 · blendAfter 0.347 · cockpitSpan 14.01`） |

### 范围 / 已知局限

- 改动：`src/three/rocket/cockpit.ts`、`src/three/CockpitView.tsx`、`src/three/__tests__/cockpit.test.ts`（新）、`docs/REFACTOR-STATUS.md`。
- 未改：`EvaView`（出舱点 / 推力 / 软约束）、火箭弹道 `coast.ts`、座舱 HUD、`ApproachTarget`、站内场景。
- 已知局限：
  - 从 `ROCKET_APPROACH` 按 F 出舱再回舱（`EvaView` 回舱一律写 `ROCKET_COCKPIT`）时，因 `hold` 已到 12 会被判定延续 → 回舱后下一帧立即再次 `endCockpit()` 进交会（旧行为是回舱后重等 12 s 再进交会）。属既有状态机口径（EVA 只应在 COCKPIT 段用），本阶段未改 `EvaView`。
  - 回舱落座过渡仍为 1.25 s（与首次移交同口径）；回舱相机从 EVA 位（舱外）收回到座椅，`blend 0.347` 那帧截图可见仍在收拢途中（`s2-cockpit-returned.jpg`）。
  - 到站白幕偶发 18.66 s 单帧（BH 开放议题）本阶段 1 次全流程未复现；本轮未改预热相关代码。
  - 工作树里另有非本阶段的他人未提交改动：`src/three/StationPrewarm.tsx`、`docs/REFACTOR-STATUS.md` §BE-3 对应一行、`src/ui/GalleryFilmPlayer.tsx` —— 均未纳入本次提交、未回滚。
- **复现命令**：

```powershell
npm run build; npx eslint src; npx vitest run
node .tmp/bj-probe.mjs    # 5 张 + report.json：视线设定 / EVA 往返延续 / 交会 / 到站
```
---

## 坐火箭过场 · 阶段 BK：EVA 状态口径收口（交会段 F 不再出舱 · 回舱兜底回交会段 · 新飞行复位交会状态机）（2026-12-20）

**起因**：BJ 收尾记录的局限「从 `ROCKET_APPROACH` 按 F 出舱再回舱，`EvaView` 回舱一律写 `ROCKET_COCKPIT`」——`hold` 已到 12 会被判定延续 → 回舱后下一帧立即再次 `endCockpit()` → `startApproach()` **把交会进度重置回 12 km**。继续排查这一分支时发现，交会段的 `EVA_WALK` 本身就会把多个系统置成错误状态：`ApproachTarget` 的 `visible` 不含 `EVA_WALK`（站体整组隐藏）、`LunaScene` 的月面遮罩 `cloaked` 只认 APPROACH/DOCKING（月面与基地重新出现）、`StationPrewarm` 的 `prewarmStation` 只认 APPROACH/DOCKING/SCENE_TRANSITION（到站预热被卸载）、`stepApproach` 冻结在半途（见 `screenshots/bk-verify-1/s4-eva-injected.jpg`：交会中注入 EVA 时站体消失、月面重现）。

**设计**：
1. **收紧出舱入口**：`evaCanExitCabin(gs)` —— 只有座舱停留段 `ROCKET_COCKPIT` 允许按 F 出舱；交会段 `ROCKET_APPROACH` 的 F 不再响应（上表四处错误状态全部不再可达）。出舱窗口 = 12 s 座舱停留（E/Enter 可提前进交会）。
2. **回舱目标态按交会状态机判定**：`evaReturnState(approachStarted)` —— `approach.mode !== 'idle'` 回 `ROCKET_APPROACH`，否则回 `ROCKET_COCKPIT`（正常 F 往返永远走后者）。即使经调试钩子 `__evaDebug.enter()` 在交会中处于 `EVA_WALK`，按 F 也回交会段并续接收拢，不再重置。
3. **回舱延续口径补齐**：`cockpitEnterResumes` 改为 `cockpitOwnsState(gs) && prevGs === 'EVA_WALK'` —— `EVA_WALK → ROCKET_APPROACH` 也延续（交会段与座舱段共用同一台座舱相机，回来保留落座过渡、不碰 `hold`）。
4. **新一趟飞行复位交会状态机**：新增 `resetApproach()`（`mode='idle'`、`range=APPROACH_START` 等），`RocketSequence` 在 `ROCKET_BOARDING` 起点调用 —— 上一趟对接完成后 `mode` 停在 `'docked'`，不复位的话下一趟座舱段就会读到残留的「交会已启动」，`evaReturnState` 会误判。

### 设计 / 实现

| # | 改动 | 文件 |
|---|---|---|
| 1 | 新增 `evaCanExitCabin(gs)`（仅 `ROCKET_COCKPIT` → true）与 `evaReturnState(approachStarted)`（true → `ROCKET_APPROACH`，false → `ROCKET_COCKPIT`） | `src/three/rocket/cockpit.ts` |
| 2 | `cockpitEnterResumes(gs, prevGs)` 改为 `cockpitOwnsState(gs) && prevGs === 'EVA_WALK'`（`EVA_WALK → ROCKET_APPROACH` 也延续） | `src/three/rocket/cockpit.ts` |
| 3 | 新增 `resetApproach()`：交会状态机复位到初始态（`idle` / 12 km / progress 0 …） | `src/three/rocket/approach.ts` |
| 4 | `RocketSequence` 在 `ROCKET_BOARDING` 起点（`phase 0 → 1`）调用 `resetApproach()` | `src/three/RocketSequence.tsx` |
| 5 | `EvaView` F 键处理：出舱只认 `evaCanExitCabin(gs)`（删除 `ROCKET_APPROACH` 出舱分支与来源 ref）；回舱写 `evaReturnState(approach.mode !== 'idle')` | `src/three/EvaView.tsx` |
| 6 | 单测：`cockpit.test.ts` 6 → 11 条（+`evaCanExitCabin` 7 态穷举 · `evaReturnState` 两分支 · 正常往返闭环 · 兜底往返闭环 · `EVA_WALK → ROCKET_APPROACH` 延续）；新增 `approach.test.ts` 2 条（复位后 `idle` 且 `stepApproach` 冻结 · 模拟 `docked` 后复位） | `src/three/__tests__/cockpit.test.ts`、`src/three/__tests__/approach.test.ts`（新） |

### 验收（实拍探针 `.tmp/bk-probe.mjs` → `screenshots/bk-verify-1/`，1 次通过）

流程：正常登舰 → COCKPIT `hold ≈ 1.0` 按 F 出舱 / 0.45 s 后按 F 回舱 → 自动进 APPROACH → 记 range → 0.7 s 后按 F（应被拦）→ 再等 0.6 s → 调试注入 `__evaDebug.enter()` → 0.52 s → 按 F 回舱 → 继续自动交会到站。

| 采样点 | 实测（`__game` / `__cockpit` / `__approach`） |
|---|---|
| `p1-cockpit-entry`（wall 12.19） | `ROCKET_COCKPIT` · **`amode 'idle'`**（新飞行复位生效，无上一趟残留）· `hold 0.10 · blend 0.078` |
| `p2-before-eva` → `p3-eva-enter` | `hold 1.08` → 按 F → `EVA_WALK`，`hold 1.08` 冻结 |
| `p4-back-in-cockpit`（wall 14.21，`s2-cockpit-returned.jpg`） | `ROCKET_COCKPIT` · **`hold 1.53`**（= 1.08 + 回舱后 ~0.45 s，续接未归零）· `blend 0.353`（落座过渡重走） |
| `a1-approach-start`（wall 24.98） | `ROCKET_APPROACH` · `amode 'closing'` · `range 11990`（`__approach 11365`） |
| `a2-approach-700ms`（wall 25.69） | `range 9578`（收拢中） |
| `a3-after-F-in-approach`（wall 26.17，`s3-approach-f-blocked.jpg`） | 按 F 后**仍 `ROCKET_APPROACH`** · `range 8672`（交会未被 EVA 打断或冻结） |
| `a4-approach-continues`（wall 29.38） | `range 2699` 继续收拢 |
| `a5-eva-injected-in-approach`（wall 29.86，`s4-eva-injected.jpg`） | `__evaDebug.enter()` → `EVA_WALK` · `range 2693`；0.52 s 后 `a6` 仍 `2693`（冻结） |
| `a7-return-to-approach`（wall 31.05，`s5-approach-resumed.jpg`） | 按 F → **`ROCKET_APPROACH`** · `range 2077`（从冻结值续接，**不是**重置回 ~12000）· `blend 0.484`（落座过渡重走） |
| `a8-approach-continues-again`（wall 31.75） | `range 1545` 继续收拢 |
| `p9-arrived`（wall 49.07，`s6-station-arrived.jpg`） | `FPS_ACTIVE / view=station` · `apMode 'docked' · apRange 20` · `arrived true` · **`errors 0`** |
| COCKPIT 段墙面时长 | 12.78 s（12 s 停留 + ~0.35 s EVA 往返 + 落座开销） |
| 门禁 | `npm run build` ✓（9.99 s）；`npx eslint src` 0 error / 80 warning（与基线同）；`npx vitest run` 35 文件 466 通过（+1 文件 +7 条） |

### 截图 / 数据

| 路径 | 内容 |
|---|---|
| `screenshots/bk-verify-1/`（6 张 + report.json） | `s1-eva-from-cockpit`（座舱段 F 出舱）· `s2-cockpit-returned`（回舱落座过渡中，hold 续接）· `s3-approach-f-blocked`（交会段按 F 无效：HUD 正常 `RANGE 4.86 km`，交会继续）· `s4-eva-injected`（交会中注入 EVA：站体消失/月面重现 —— 正是收紧 F 出舱的原因）· `s5-approach-resumed`（回交会段 `RANGE 2.07 km` 续接）· `s6-station-arrived`（到站） |
| `.tmp/bk-probe.mjs` · `.tmp/bk-probe-1.log` · `screenshots/bk-verify-1/report.json` | 探针脚本 / 日志 / 采样快照（`summary`: `cockpitEntryAmode 'idle' · evaHoldBefore 1.08 → evaHoldAfter 1.53 · evaBackGs 'ROCKET_COCKPIT' · fInApproachGs 'ROCKET_APPROACH' · frozenRange [2693, 2693] · returnedGs 'ROCKET_APPROACH' · returnedRange [2077, 1545] · resetToStart false · cockpitSpan 12.78`） |

### 范围 / 已知局限

- 改动：`src/three/rocket/cockpit.ts`、`src/three/rocket/approach.ts`、`src/three/RocketSequence.tsx`、`src/three/EvaView.tsx`、`src/three/__tests__/cockpit.test.ts`、`src/three/__tests__/approach.test.ts`（新）、`docs/REFACTOR-STATUS.md`。
- 行为变化（玩家可见）：F 出舱只在座舱停留段（12 s 窗口，或按 E 提前结束之前）可用；进入交会段后 F 不再响应。座舱 HUD 未加「F 出舱」提示（既有口径，本阶段未改 HUD）。
- 未改：`ApproachTarget`（`visible` / `lit` / `stepApproach`）、`LunaScene` 遮罩口径、`StationPrewarm` 门控、座舱相机与落座时长、EVA 出舱点/推力/软约束。
- 已知局限：
  - 调试钩子 `__evaDebug.enter()` 仍可在交会段强制置 `EVA_WALK`（DEV 专用，玩家不可达）；此时站体隐藏/月面重现/预热卸载（`s4-eva-injected.jpg`），但按 F 回舱已兜底回 `ROCKET_APPROACH` 并续接收拢（`a7`）。
  - 到站白幕偶发 18.66 s 单帧（BH 开放议题）本次全流程未复现；未改预热相关代码。
  - 工作树里另有非本阶段的他人未提交改动：`src/three/StationPrewarm.tsx`、`docs/REFACTOR-STATUS.md` 末尾 §BE-3 对应行、`src/ui/GalleryFilmPlayer.tsx` —— 均未纳入本次提交、未回滚。
- **复现命令**：

```powershell
npm run build; npx eslint src; npx vitest run
node .tmp/bk-probe.mjs    # 6 张 + report.json：座舱段 F 往返 / 交会段 F 被拦 / 注入 EVA 回舱兜底 / 到站
```
---

## 坐火箭过场 · 阶段 BL：座舱段键位提示条（F 出舱行走 · E 跳过等待 · 直接交会）+ 进入座舱首帧遥测同步（2026-12-20）

**起因**：BK 收紧出舱口径后遗留「座舱 HUD 未加『F 出舱』提示」；同时「E 提前结束座舱停留、直接进交会」也一直没有键位提示 —— 玩家在 12 s 座舱停留里既不知道能出舱，也不知道能跳过等待。实现提示条时又发现：`CockpitHud` 用 `useEffect` + 100 ms 轮询取遥测，进入 `ROCKET_COCKPIT` 的首帧读到的还是上一段（`ROCKET_FLIGHT`）的陈旧快照 `blending=false` → 按 `blending` 控制显隐的提示条会在落座前闪一下再消失。

**设计**：
1. **纯函数 `cockpitKeyHints(gs, blending, evaEnabled)`**（`src/three/rocket/cockpit.ts`）：仅 `ROCKET_COCKPIT` 且落座完成（`!blending`）返回键位数组 —— `ENABLE_EVA` 为真时 `[F 出舱行走, E 跳过等待 · 直接交会]`，否则只剩 `E`；交会 / 对接 / 其余状态返回空数组（那几段底部已有 RENDEZVOUS CONTROL / AUTOPILOT 状态条且无键位可操作）。
2. **HUD 第三行键位条**（`src/ui/CockpitHud.tsx`）：底部状态条内加 `data-testid="cockpit-key-hints"`，键帽 + 说明，颜色复用既有设计令牌（`accent-2` / `ink-dim` / `border-accent-2/45`），不写裸 hex。
3. **首帧遥测同步**（`src/ui/CockpitHud.tsx`）：轮询 effect 改用 `useLayoutEffect`，`live` 变 true 时先立即 `setT / setA` 采样一次再起 100 ms 定时器 —— 进入座舱的第一帧就用 3D 侧刚写入的 `cockpitTelemetry`（`blending=true`）渲染，提示条不在落座过渡中闪现。

### 设计 / 实现

| # | 改动 | 文件 |
|---|---|---|
| 1 | 新增 `CockpitKeyHint` 类型与纯函数 `cockpitKeyHints(gs, blending, evaEnabled)`（判定口径见上） | `src/three/rocket/cockpit.ts` |
| 2 | `CockpitHud`：`useEffect` → `useLayoutEffect` + 立即采样；底部状态条内渲染 `cockpit-key-hints`（仅 `keyHints.length > 0` 时出现，`key={k.key}`）；`ENABLE_EVA` 从 `EvaView` 导入作开关口径 | `src/ui/CockpitHud.tsx` |
| 3 | 单测 +4 条（`cockpit.test.ts` 11 → 15）：COCKPIT 落座完成两条键位 · 落座过渡中为空 · 交会/对接/其余 7 态为空 · `evaEnabled=false` 只剩 E | `src/three/__tests__/cockpit.test.ts` |

### 验收（实拍探针 `.tmp/bl-probe.mjs` → `screenshots/bl-verify-1/`，1 次通过；首轮曾测出落座前闪现 → 修 `useLayoutEffect` 后复测通过）

流程：登舰 → 进 `ROCKET_COCKPIT` 采样 → 落座完成（`blend=1`）截图并读键位条 DOM → 按 `E` → 采样状态与提示条 → 交会 → 对接 → 到站。

| 采样点 | 实测（`__game` / `__cockpit` / DOM） |
|---|---|
| `p0-cockpit-entry`（wall 12.20） | `ROCKET_COCKPIT` · `hold 0.10 · blend 0.082` · **`hints null`（落座过渡中不闪提示条；修前此帧为 2 行文案）** |
| `p1-key-hints-visible`（wall 13.46，`s1-cockpit-key-hints.jpg`） | `blend 1` · `hold 1.37` · `hints "F 出舱行走 E 跳过等待 · 直接交会"` · `hintRows 2`（与底部 `INTERACTION REQUIRED / 点击画面接管视线 · 自动交会` 同框） |
| `p2-after-E-skip`（wall 14.13，`s2-approach-after-skip.jpg`） | 按 `E` 后 320 ms：**`ROCKET_APPROACH`** · `amode 'closing'` · `hold 1.43`（跳过剩余 ~10.6 s 停留）· **`hints null`** |
| `p3-approach`（wall 15.51，`s3-approach.jpg`） | 交会段 `hints null`（提示条不出现） |
| `p4-arrived`（wall 37.01，`s4-station-arrived.jpg`） | `FPS_ACTIVE / view=station` · `arrived true` · **`errors 0`** |
| 门禁 | `npm run build` ✓；`npx eslint src` 0 error / 80 warning（与基线同）；`npx vitest run` 35 文件 470 通过（+4 条） |

### 截图 / 数据

| 路径 | 内容 |
|---|---|
| `screenshots/bl-verify-1/`（4 张 + report.json） | `s1-cockpit-key-hints`（座舱段落座后：底部状态条三行 = 状态 / 操作提示 / **F 出舱行走 · E 跳过等待 · 直接交会**；T+ 00:11.8、ALT 906 m、VEL 140 m/s、交会窗口 T-10.7s）· `s2-approach-after-skip`（按 E 后切入交会）· `s3-approach`（交会段无键位条）· `s4-station-arrived`（到站） |
| `.tmp/bl-probe.mjs` · `.tmp/bl-probe-2.log` · `screenshots/bl-verify-1/report.json` | 探针脚本 / 通过轮日志 / 采样快照（`summary`: `hintsAtEntry null · hintsDuringBlend null · hintsWhenVisible "F 出舱行走 E 跳过等待 · 直接交会" · hintRows 2 · skippedAtHold 1.37 · gsAfterE 'ROCKET_APPROACH' · hintsAfterE null · hintsInApproach null · arrived true`；首轮 `.tmp/bl-probe-1.log` 记录了落座前闪现的问题帧） |

### 范围 / 已知局限

- 改动：`src/three/rocket/cockpit.ts`、`src/ui/CockpitHud.tsx`、`src/three/__tests__/cockpit.test.ts`、`docs/REFACTOR-STATUS.md`。
- 未改：`CockpitView`（E/Enter 键逻辑与 12 s 停留）、`EvaView`（出舱点/推力/软约束）、`ApproachTarget`、`StationPrewarm`、座舱相机与落座时长。
- 已知局限：
  - 键位条只在 `ROCKET_COCKPIT` 且 `blending=false` 时显示；落座过渡 1.25 s 内不显示键位（与「落座中 · 座舱系统自检」一致）。
  - 指针锁定（`POINTER LOCKED`）与键位条互相独立：未锁定时仍显示 `CLICK TO TAKE CONTROL` 呼吸提示。
  - 冒烟探针未验证真实鼠标点击（无头环境指针锁不可用），`E` 跳过走键盘事件已验证。
  - 到站白幕偶发 18.66 s 单帧（BH 开放议题）本次全流程未复现；未改预热相关代码。
  - 工作树里另有非本阶段的他人未提交改动：`src/three/StationPrewarm.tsx`、`docs/REFACTOR-STATUS.md` 末尾 §BE-3 对应行、`src/ui/GalleryFilmPlayer.tsx` —— 均未纳入本次提交、未回滚。
- **复现命令**：

```powershell
npm run build; npx eslint src; npx vitest run
node .tmp/bl-probe.mjs    # 4 张 + report.json：落座后键位条 / 按 E 跳过等待 / 交会无键位条 / 到站
```
---

## 坐火箭过场 · 阶段 BM：过场期暂停 WALK 交互探测（消除交会段 0.25 s 级长任务）+ 交互根收集单趟化（2026-12-20）

**起因**：BL 之后对坐火箭全流程做连拍扫拍（`.tmp/bb-rocket.mjs bm-sweep-1`，619 张，errors 0）+ CDP 采样剖析（`.tmp/bm-stall2.mjs`）+ 宿主场景节点计数（`.tmp/bm-src.mjs`），定位到交会段残留卡顿里一个**确定可复现**的来源：`WalkInteractProbe` 在火箭过场期间仍在每 120 ms 空转。
- 修前 `.tmp/be-stall.mjs`（全流程 9689 帧）：>0.25 s 卡顿 2 次 —— APPROACH 切入首帧 0.283 s、交会中段 **0.604 s**；>80 ms 共 16 次（APPROACH 段占 9 次）。
- CDP Profiler（200 µs 采样）：t≈26.06 s 单帧 0.246 s 长任务全部落在 `getObjectByProperty ← getObjectByName ← collectRoots@WalkInteractProbe.tsx:39 ← useFrame`（self 158 ms）。
- 根因：火箭过场里 `cameraMode` 仍是 `WALK`（相机已交给过场导演），而 `WalkInteractProbe` 只认 `cameraMode !== 'WALK'` → 每 120 ms 对宿主场景（约 1830 节点）做 1 次全量 `traverse` + 4 次 `scene.getObjectByName()` + 射线求交 + 发布交互 / 位姿总线；而交互提示本就被 `inRocketSequence`（§BI）统一屏蔽，纯空转。
- 另一个 0.404 s 帧（t≈28.26 s）同样取自剖析：归因到 `WebGLRenderer.render → updateMatrixWorld` 的 native 阻塞，同窗 27.09 s 还有 `bindVertexArray` 533 ms 阻塞；宿主场景节点数全程 1828–1830 未变（排除"大子树入图"）→ 判定为 `StationPrewarm` 预热窗口（`__stationPrewarm` 实测 25.51 → 29.44 s / 25.65 → 28.90 s）内 43 个站内 program 驱动编译造成的 GPU 进程回压，属驱动侧、run-to-run 波动 0.13–0.60 s；`StationPrewarm.tsx` 是他人未提交改动，本阶段不动，记为已知残留。

**设计**：
1. **纯函数 `walkProbeActive(cameraMode, gs)`**（`src/game/viewMachine.ts`，紧跟 `inRocketSequence`）：`cameraMode === 'WALK' && !inRocketSequence(gs)` —— 过场 7 态（含 `EVA_WALK` / `SCENE_TRANSITION`）一律暂停。
2. **`WalkInteractProbe` 守卫**：`useFrame` 开头 `if (!walkProbeActive(...))` 沿用原有「清交互 + 清位姿」分支直接 return（不累加节流计时）；回到月面 / 站内 WALK 自动恢复。EVA 段有自己的键位提示（§BI），不依赖 `walkInteractBus` / `walkPoseBus`。
3. **`collectRoots` 单趟化**：原「1 次全量 traverse 收 `interactLabel` 根 + 对 4 个白名单名各一次 `scene.getObjectByName()`」合并为同一趟 traverse（按深度优先序取首个同名节点，与 `getObjectByName` 语义一致；`roots.includes` 的 O(n²) 判定改 `Set`）。正常 WALK 期也省掉 4 遍全树扫描。

### 设计 / 实现

| # | 改动 | 文件 |
|---|---|---|
| 1 | 新增纯函数 `walkProbeActive(cameraMode, gs)`（`cameraMode === 'WALK' && !inRocketSequence(gs)`） | `src/game/viewMachine.ts` |
| 2 | `WalkInteractProbe`：`useFrame` 守卫改 `walkProbeActive(s.cameraMode, s.gameState)`；`collectRoots` 合并为单趟 traverse（`byName` 首见即录 + `Set` 去重） | `src/three/WalkInteractProbe.tsx` |
| 3 | 单测 +3 条（`viewMachine.test.ts` 48 → 51）：WALK + 非过场 4 态为 true · WALK + 过场 7 态为 false · 非 WALK（ORBIT / TRANSITION）为 false | `src/game/__tests__/viewMachine.test.ts` |

### 验收（实拍探针 `.tmp/bm-probe.mjs` → `screenshots/bm-verify-1/`，1 次通过；回归 `.tmp/bm-walk-hit.mjs`）

流程：WALK 基线 2.5 s → 启程（登舰 → 飞行 → 座舱 → 交会 → 对接 → 换景 → 到站）分状态统计宿主 `scene.traverse` 调用率 + longtask → 到站后再采 2.5 s。

| 采样点 | 实测 |
|---|---|
| `p1-walk-baseline` | WALK 正常期 `scene.traverse` 409.31 次/s（含其它系统调用方）· 可交互根 17 个（`interactLabel` 14 + 白名单 `luna-base-external` / `rl1_hull` / `facility-damaged-fx`）→ 探测在工作 |
| `p2-sequence-windows` | 过场各态 traverse 调用率：BOARDING 408.79/s（该段其它系统仍在扫）→ **FLIGHT 0.38/s · COCKPIT 0/s · APPROACH 0.17/s · DOCKING 0/s** → SCENE_TRANSITION 2.88/s（修前过场每段恒定 ~8.3/s = 1 次 / 120 ms） |
| `p3-approach-longtasks` | APPROACH 段 ≥100 ms longtask 仅 1 条：rel 26.81 s / 536 ms（预热波驱动回压，对应 `bindVertexArray` 阻塞）；**无 `collectRoots` 长任务** |
| `p4-station-resume`（`s3-station-walk.jpg`） | 到站 `FPS_ACTIVE / view=station` 后 traverse 恢复 **415.22 次/s** · roots 4 · `arrived true` · **errors 0**；画面 STATION BEARING / STATION RESEARCH 正常（位姿总线随探测恢复） |
| 帧间隔（`.tmp/be-stall.mjs`） | 修前：APPROACH 段 >80 ms 9 次、最大 **0.604 s**（预热波）+ 切入首帧 0.283 s → 修后 run3：>80 ms 8 次、最大 0.317 s（切入首帧）、交会中段最大 0.171 s；run4：>0.25 s 仅切入首帧 0.433 s + 预热波 0.267 / 0.325 s（驱动回压波动），0.604 s 级长帧未复现 |
| 回归（`.tmp/bm-walk-hit.mjs`，`s4-walk-interact-hit.jpg`） | 站到六足货运底盘 2.2 m 正对：`__walkInteract {label:"六足货运底盘", distance:2.147}` · roots 16 · hits 10；画面提示「E 六足货运底盘（按 E 交互 · 查看设施档案）· 2.1m」正常 |
| 门禁 | `npm run build` ✓；`npx eslint src` 0 error / 80 warning（与基线同）；`npx vitest run` 35 文件 **473 通过**（+3 条） |

### 截图 / 数据

| 路径 | 内容 |
|---|---|
| `screenshots/bm-verify-1/`（4 张 + report.json + walk-hit.json） | `s1-walk-baseline`（月面 WALK 基线构图）· `s2-approach-warm`（交会段：站环占满舷窗 + 地球弧，RANGE 9.31 km / ETA 00:03.7 / 交会模式 CLOSING）· `s3-station-walk`（到站站内：A1/A2 闸门 + STATION BEARING 15.4 m / 17.1 m + STATION RESEARCH 提示）· `s4-walk-interact-hit`（月面 WALK：准星命中六足货运底盘 2.1 m 交互提示） |
| `.tmp/bm-probe.mjs` · `.tmp/bm-probe-1.log` · `screenshots/bm-verify-1/report.json` | 过场暂停 / 到站恢复探针、日志、采样快照（`summary`: `walkRate 409.31 · sequenceRates [BOARDING:408.79/s, FLIGHT:0.38/s, COCKPIT:0/s, APPROACH:0.17/s, DOCKING:0/s, SCENE_TRANSITION:2.88/s] · approachLongtasks100 [{rel 26.81, dur 536}] · stationResumeRate 415.22 · arrived true`） |
| `.tmp/bm-stall2.mjs` · `analyze-stack.mjs` · `bm-src.mjs` | 修前取证：CDP 剖析（26.06 s 长任务全在 `collectRoots`；28.26 s `updateMatrixWorld` native 阻塞 406 ms；27.09 s `bindVertexArray` 533 ms）· 宿主节点数 1828–1830 恒定（排除子树入图）· 预热窗 `pw` 25.5–29.4 s |
| `.tmp/bm-stall-1/3/4.log` · `.tmp/be-stall.json` | 修前 / 修后两轮 `be-stall` 日志与帧轨迹 |
| `.tmp/bm-walk-hit.mjs` · `.tmp/bm-walk-hit-3.log` · `screenshots/bm-verify-1/walk-hit.json` | WALK 交互命中回归（`hit {label:"六足货运底盘", distance:2.147, roots:16, hits:10}`） |

### 范围 / 已知局限

- 改动：`src/game/viewMachine.ts`、`src/three/WalkInteractProbe.tsx`、`src/game/__tests__/viewMachine.test.ts`、`docs/REFACTOR-STATUS.md`。
- 未改：`StationPrewarm.tsx`、`warmPrograms.ts`、`ApproachTarget`、`Cockpit*`、`EvaView`、`FirstPersonController`、`Footprints`。
- 已知残留（均为 `StationPrewarm` / 换景正忙的窗口，本阶段不碰他人未提交文件）：
  - APPROACH 切入首帧 0.32–0.43 s：`StationPrewarm` 门户挂载 756 mesh 的 React 提交（DEV 下 `jsxDEV` 占一部分）。
  - 预热波（rel 25.5–29.4 s）0.1–0.33 s 散点单帧（run-to-run 0.13–0.60 s）：43 个站内 program 驱动编译造成的 GPU 进程回压（`bindVertexArray` / `updateMatrixWorld` 处 native 阻塞），非 JS。
  - 换景揭幕 0.24–0.26 s：`texSubImage2D` 贴图上传 153 ms（§BE-3 同源，已由他人 `StationPrewarm` 改动单独立项）。
- 取舍说明：`EVA_WALK` 同属 `inRocketSequence`，过场期暂停探测后 EVA 阶段不再往 `walkInteractBus` / `walkPoseBus` 写值（总线为 null）；EVA 键位提示走 `EvaView` 自有 UI（§BI），不读这两条总线；到站 / 回月面 WALK 自动恢复已在探针里验到（415 次/s、roots 4）。
- 工作树里另有非本阶段的他人未提交改动：`src/three/StationPrewarm.tsx`、`src/ui/GalleryFilmPlayer.tsx`、`docs/REFACTOR-STATUS.md` 中 §BE-3 一行 —— 均未纳入本次提交、未回滚。
- **复现命令**：

```powershell
npm run build; npx eslint src; npx vitest run
node .tmp/bm-probe.mjs        # 4 张 + report.json：WALK 基线 / 过场暂停 / 交会 / 到站恢复
node .tmp/bm-walk-hit.mjs     # 1 张 + walk-hit.json：月面 WALK 交互命中回归
node .tmp/be-stall.mjs        # 全流程帧间隔（修前 .tmp/bm-stall-1.log；修后 bm-stall-3/4.log）
```
---

## 坐火箭过场 · 阶段 BN：座舱窗外月面细节重做（LunaFarTerrain 细节图 + 反照率层 + 几何加密）（2026-12-20）

**起因**：BM 之后翻看 `bm-sweep-1` 连拍里 COCKPIT 的 3 帧（`380-17.0s` / `491-21.0s` / `550-23.0s`，ALT 1,402–2,181 m）：12 s 滑行段整扇舷窗外的月面都是**大块柔焦灰斑**——环形山只剩模糊明暗，无坑缘锐度、无细小坑、无溅射纹、无颗粒，观感像失焦贴图。读 `LunaFarTerrain.tsx` 定位到三处硬伤：
- §BH 细节法线是 512² CanvasTexture：96 个坑、半径 9–73 单位、深度只有 (0.16–0.24)R、坑缘高斯 σ=0.27R → 最大斜率 ≈0.1（≈6°）；39° 太阳角下 N·L 变化 <10%，屏幕上看不出来（读代码计算确认，BN 实拍对照验证）；
- 外圈几何 88 环 × 192 段、幂 1.9 → 110–400 单位环带顶点间距 5–12 单位，半径 8–38 单位的顶点坑（碗 + 缘）只由 2–4 个顶点撑着 → 只剩顶点色插值出来的软斑；
- 材质只有单张 micro 母壤图（13.75 单位/铺，在 300–800 单位视距下早已 mip 成均值）→ 没有任何中高频细节。

**设计**：
1. **细节图重做为 1024² RGBA `DataTexture`**（384 单位一铺 → 0.375 单位/px，`LinearMipmapLinear` + `RepeatWrapping` + `anisotropy 16`，不走 canvas 避免 alpha 预乘毁掉法线通道）：
   - **RGB = 切线空间法线**：80 个主坑（半径 2–45 单位，D=(0.20–0.32)R，碗 `(1−u²)²` + 尖缘 smoothstep 宽 0.32R 高 0.30D + 半径 >22 单位的大坑加中央峰）+ 420 个小坑（半径 0.75–3.55 单位）+ 64/256 格周期 value-noise 两级起伏 + 月壤颗粒白噪；中心差分环绕取样（可平铺），斜率增益 `DETAIL_SLOPE_GAIN=1.15`，再乘 `normalScale 1.25` → 有效 ≈1.44×（碗壁 ~22°、坑缘 ~20°，阳光下的明暗朝向真正立得住）。
   - **A = 反照率 / 遮蔽**（0.5 中性，片元里 ×2 还原 1.0）：坑内压暗 −0.17、坑缘溅射物提亮 +0.24（小坑新鲜度 0.45–0.8 随机参差，避免几百个同亮度白圈糊成"气泡膜"）；半径 >24 单位的新鲜大坑画 5–8 条辐射亮纹（沿中线步进 + 抛物线截面光栅化，amp 0.11–0.22）；叠低频月壤斑驳 ±0.05 与颗粒白噪；**全图减去均值** → mip 平均恰为中性 1.0，远看不偏色。
2. **材质接线**：`onBeforeCompile` 在 `#include <map_fragment>` 之后注入 `diffuseColor.rgb *= texture2D( normalMap, vNormalMapUv ).a * 2.0;`（`#if defined(USE_NORMALMAP_TANGENTSPACE)` 守卫）——复用 three 已绑定的 normalMap 采样器与 `vNormalMapUv`，不新增 uniform / 纹理单元；带 `customProgramCacheKey={() => 'luna-far-crater-detail-v1'}`（同 `LunaTerrain` 的约定）。
3. **环带几何加密**：88 环 × 192 段（幂 1.9）→ **112 环 × 224 段（幂 2.4）**（顶点 17,088 → 25,312），110–400 单位环带径向密度约 1.7×，中坑（8–38 单位）不再只靠 2–4 个顶点；外缘环距 46–48 单位与旧版持平。
4. **顶点色坑影略加强**：碗 −0.11→−0.13、缘 +0.085→+0.10（限幅 0.78–1.16 → 0.76–1.18），与贴图细节叠成多尺度层次。
5. 接缝 / 贴地口径不变：内圈仍 `heightAt − 0.3` 沉到细地形下（无裂缝、无 z-fight）；坑场仍在 r ≥ 120 外渐入（不碰 EVA 活动半径）；`playerGroundLuna` 仍是行走贴地真值；`micro.map` / `micro.roughnessMap`（13.75 单位/铺）原样保留，跨接缝颗粒尺度一致。
6. DEV 探针：`__lunaFarDetail = { buildMs, size, tileUnits }`（`import.meta.env.DEV` 才挂）。

### 设计 / 实现

| # | 改动 | 文件 |
|---|---|---|
| 1 | 细节图 `makeCraterDetailTexture()`：1024² RGBA DataTexture（法线 + alpha 反照率/遮蔽 + 辐射亮纹，可平铺、去均值），替代旧 512² CanvasTexture `makeCraterNormalTexture()` | `src/three/LunaFarTerrain.tsx` |
| 2 | 材质：`normalMap={detail}`、`normalScale 1.25`、`onBeforeCompile` 注入 alpha 反照率调制 + `customProgramCacheKey` | `src/three/LunaFarTerrain.tsx` |
| 3 | 几何：`RINGS 88→112`、`SEGS 192→224`、环半径幂 `1.9→2.4`；顶点色坑影系数 −0.13 / +0.10，限幅 0.76–1.18 | `src/three/LunaFarTerrain.tsx` |
| 4 | DEV 钩子 `__lunaFarDetail`（构建耗时 / 尺寸 / 铺距） | `src/three/LunaFarTerrain.tsx` |

### 验收（实拍探针 `.tmp/bn-probe.mjs` → `screenshots/bn-verify-1/`，run2 为交付轮；日志 `.tmp/bn-probe-1.log` / `.tmp/bn-probe-2.log`）

| 采样点 | 实测 |
|---|---|
| `p0-detail-info` | `{ size:1024, tileUnits:384, buildMs:181.9 }`（run1 215.6 → 调参后 run2 181.9 ms，一次性挂载构建） |
| `s1-cockpit-early`（hold 1.33 / ALT 907 m） | 窗外：细地形（基地 + 发射台）在前景，外圈环形山已出可读坑缘/坑底；接缝线与 §BH 时期旧帧（`bm-sweep-1/307-14.0s`）位置一致（细/外圈两套贴图系统的既有边界） |
| `s2-cockpit-hold4`（hold 4.11 / ALT 1,292 m） | 旧帧 `491-21.0s` 同区位的"柔焦灰斑"→ **清晰环形山**：坑缘亮环、碗内暗影、大小坑叠压、小坑参差亮度、辐射亮纹可辨 |
| `s3-cockpit-hold8`（hold 8.00 / ALT 1,808 m） | 与旧帧 `491-21.0s`（ALT 1,928 m）同尺度对照：坑缘/碗壁明暗朝向明确，中等坑（8–38 单位）轮廓不再糊化，月壤有斑驳颗粒 |
| `s4-cockpit-hold11`（hold 11.01 / ALT 2,192 m） | 12 s 滑行末段仍保持细节（贴图 384 单位一铺、0.375 单位/px，未见明显重复纹样） |
| `s0-ground-far-view`（贴地 95,0 朝外远眺）回归 | 外圈远景/天际线无异常亮环、无过曝；近场贴地与 EVA 半径（r<120 坑场不渐入）不受影响 |
| `p5-arrived` | 交会 → 对接 → 换景 → 到站：`FPS_ACTIVE / view=station` · `arrived true` · **errors 0**（无 shader 编译报错） |
| 帧间隔（同探针 rAF gap） | 9,246 帧：p50 4.2 ms · p95 8.4 ms · >80 ms 19 次（**COCKPIT 12 s 窗前停顿段 0 次**；集中在 FLIGHT 2 次 137/125 ms、APPROACH 切入 295.8 ms + 预热波 0.08–0.17 s 散点、到站 254.3 ms — 均为 §BM 已记录的既有残留）；>250 ms 仅 2 次（24.39 s 295.8 ms · 44.33 s 254.3 ms） |
| 门禁 | `npm run build` ✓（5.79 s）；`npx eslint src` **0 error / 80 warning**（与 BM 基线同）；`npx vitest run` 35 文件 **473 通过** |

### 截图 / 数据

| 路径 | 内容 |
|---|---|
| `screenshots/bn-verify-1/s1-cockpit-early.jpg` | COCKPIT hold 1.33（T+00:11.8 · ALT 907 m · VEL 140）：窗前月面 + 下方基地细地形 |
| `screenshots/bn-verify-1/s2-cockpit-hold4.jpg` | COCKPIT hold 4.11（T+00:14.6 · ALT 1,293 m · VEL 136）：清晰环形山群 + 小坑 + 辐射纹 |
| `screenshots/bn-verify-1/s3-cockpit-hold8.jpg` | COCKPIT hold 8.00（T+00:18.4 · ALT 1,798 m · VEL 130）：中段（对照旧帧 `491-21.0s`） |
| `screenshots/bn-verify-1/s4-cockpit-hold11.jpg` | COCKPIT hold 11.01（T+00:21.5 · ALT 2,192 m · VEL 125）：末段（交会窗口 T-1.0 s） |
| `screenshots/bn-verify-1/s0-ground-far-view.jpg` · `s0b-ground-far-view.jpg` | 贴地远眺回归对照（WALK · 外圈远景/天际线） |
| `screenshots/bn-verify-1/s5-station-arrived.jpg` · `report.json` | 到站画面 + 探针原始数据（checks / gaps / timeline / errors） |
| `.tmp/bn-probe.mjs` · `.tmp/bn-probe-1.log` · `.tmp/bn-probe-2.log` | 验收探针（细节信息 → 贴地远景 → COCKPIT 四帧 → 到站 → 帧间隔统计）与两轮日志 |

### 范围 / 已知局限

- 改动：`src/three/LunaFarTerrain.tsx`、`docs/REFACTOR-STATUS.md`。
- 未改：`LunaTerrain.tsx`（细地形）、`terrainMath.ts`、`lunarMicroMaps` / `lunarGroundMaps` 贴图套件、`LunaScene.tsx`、`CockpitView` / `CockpitHud`、`StationPrewarm.tsx`（他人未提交）、`GalleryFilmPlayer.tsx`（他人未提交）。
- 已知局限：
  - **细地形 / 外圈边界线**（r ≈ 110 的方形边界，COCKPIT 前 2–3 s 基地仍在窗内时可见）：细地形是 220×220 平面 + 车辙宏图（无环形山细节贴图），外圈现在是环形山细节贴图 —— 两边贴图体系不同，边界线在 BN 前（`bm-sweep-1/307-14.0s`）就存在，本阶段未动（要抹平需给细地形另做一套匹配的环形山细节层，属细地形改版）。
  - 细节图 384 单位一铺、1024²：极端贴近地面（EVA 半径以外）时可辨铺距重复；贴地视角下 1.5° 掠射 + mip 平均为中性，探针 `s0-ground-far-view` 未见异常。
  - 构建耗时 `buildMs ≈ 182–216 ms`（一次性 `useMemo`，在月球场景首次挂载时同步执行，页面加载阶段）。
  - 细节图为固定画法（无三平面 / 无世界空间变化），`LunaFarTerrain` 绕 y 旋转或换太阳方位时法线/遮蔽方向不会跟着转（当前场景两者都固定）。
  - 残留卡顿：APPROACH 切入首帧 0.30 s、预热波 0.08–0.17 s 散点、到站/换景 0.25 s —— 均为 §BM 已归因的 `StationPrewarm` 窗口，非本阶段引入。
- 工作树里另有非本阶段的他人未提交改动：`src/three/StationPrewarm.tsx`、`src/ui/GalleryFilmPlayer.tsx`、`docs/REFACTOR-STATUS.md` 中 §BE-3 一行 —— 均未纳入本次提交、未回滚。
- **复现命令**：

```powershell
npm run build; npx eslint src; npx vitest run
node .tmp/bn-probe.mjs        # 6 张截图 + report.json：贴地远景 / COCKPIT 四帧 / 到站 / 帧间隔
```
---

## 坐火箭过场 · 阶段 BO：过场中按 V / ESC 不再泄漏月面 HUD（状态机守卫 + 键位屏蔽 + 小地图 / 电台字幕条件渲染）（2026-12-20）

**起因**：BO 座舱环视踏勘（`screenshots/bo-verify-1/` 7 个角度）发现座舱画面左下角叠着「LUNA BASE MAP · TAB」小地图面板与一条被裁切的电台字幕气泡（`d1-chen`「月壤打印站的第一炉合金出炉时……声音是对的。」）。读 `CameraModeLayer` / `viewMachine` / `App` 后定位到两条路径：

- **真实玩家路径（V / ESC）**：月面 WALK 登舰后，过场 7 态（`ROCKET_BOARDING` → `ROCKET_FLIGHT` → `ROCKET_COCKPIT` → `ROCKET_APPROACH` → `ROCKET_DOCKING` → `SCENE_TRANSITION`，含 `EVA_WALK`）里 `cameraMode` 仍是登舰前的 `WALK`，月面 HUD 只靠 `body.walk-mode [data-walk-hide]{display:none !important}` 隐藏。`CameraModeLayer` 的 ESC 捕获监听 / V 键监听只排除了 `EVA_WALK` → 玩家在过场里按 V 或 ESC 会调 `exitWalk()` → `exitWalkPatch` 只看 `cameraMode === 'WALK'` → 返回 `TRANSITION(→ORBIT)` → body 类被摘掉，小地图 / 电台字幕条等 `data-walk-hide` HUD 立刻叠回座舱画面；600 ms 后 `finishCameraTransition` 落位 `ORBIT` 并打开 `orbitControlsEnabled=true`（与过场导演机位抢口径；到站后靠 `exitSeat` 才自愈回 WALK）。
- **非 WALK 入场**（`startRocket` 时 `cameraMode` 为 `ORBIT`，BO 踏勘探针直接调用的路径）：body 从未挂 `walk-mode`，同样泄漏；且 `App.tsx` 的 `<LunaMinimap>` / `<RadioPanel>` 没有像 §BI 的 `FacilityAlerts` 那样按 `inRocketSequence` 条件渲染，只靠 body 类隐藏。

**实证（修复前 `.tmp/bo-hud-probe.mjs` → `screenshots/bo-hud-1/`）**：`1a-walk-ready` cam=WALK · body=`walk-mode body-walk-mode` · minimap=hidden → `startRocket('luna-station')` → `1b` COCKPIT 同上 → **按 V** → `1c`（+350 ms）cam=`TRANSITION`(→ORBIT) · body=`""` · minimap=`shown(16,454 300×334)` · radio=`block`；`1d`（+1450 ms）cam=`ORBIT` · orbitControlsEnabled=`true`；`1e` 到站 cam 自愈回 `WALK`。截图 `screenshots/bo-hud-1/1c-cockpit-after-v-350ms.jpg`：小地图 + 电台气泡叠在座舱画面上。

**设计**：
1. **纯函数守卫（`viewMachine`）**：`enterWalkPatch` / `exitWalkPatch` 对 `inRocketSequence(gameState)`（7 态）一律返回 `null` —— 过场期间镜头归导演，ORBIT↔WALK 切换整体拒绝；`VIEW_TRANSITION_TABLE` 说明同步。过场外的 WALK 退出 / ORBIT 进入不受影响。
2. **键位屏蔽（`CameraModeLayer`）**：ESC 捕获监听与 V 键监听的例外由 `EVA_WALK` 扩为 `inRocketSequence(gameState)` → 过场中 V / ESC 不再调 `exitWalk`（ESC 交还浏览器释放指针锁；V 不再 preventDefault 也无副作用）。正常月面 / 站内 WALK 的 V 与 ESC 原样保留。
3. **HUD 隐藏口径补全（`CameraModeLayer` body 类）**：`walk-mode` / `body-walk-mode` 挂载条件由 `mode === 'WALK'` 扩成 `mode === 'WALK' || (inRocketSequence(gameState) && gameState !== 'EVA_WALK')` —— 即使入场时 cameraMode 不是 WALK，过场期间 `data-walk-hide` HUD（小地图、电台字幕、PlayerHUD、CenterHud…）也保持隐藏，与正常 WALK 登舰同一口径；EVA 维持原判据。
4. **条件渲染兜底（`App.tsx`）**：月面 `<LunaMinimap>` 与 `<RadioPanel>` 增加 `!inRocketSequence(gameState)`，与 §BI 的 `FacilityAlerts` 同一写法；过场期间小地图不挂载（其 Tab 键监听随卸载一起停用）。
5. **单测**：`viewMachine.test.ts` 新增 §BO 17 条（7 态 × enter / exit 拒绝 + 过场外正常 + `transitionView` 派发同样受守卫），51 → 68 条。

### 设计 / 实现

| # | 改动 | 文件 |
|---|---|---|
| 1 | `enterWalkPatch` / `exitWalkPatch` 增加 `inRocketSequence` 守卫；`VIEW_TRANSITION_TABLE` 文本同步 | `src/game/viewMachine.ts` |
| 2 | body `walk-mode` 挂载条件补 `seqCinematic`（过场非 EVA 也隐藏）；ESC 捕获监听 / V 键监听例外扩为 `inRocketSequence` | `src/ui/CameraModeLayer.tsx` |
| 3 | `<LunaMinimap>`（月面）与 `<RadioPanel>` 条件渲染加 `!inRocketSequence(gameState)` | `src/App.tsx` |
| 4 | §BO 单测 17 条（`viewMachine.test.ts` 51 → 68） | `src/game/__tests__/viewMachine.test.ts` |

### 验收（实拍探针 `.tmp/bo-verify.mjs` → `screenshots/bo-verify-2/`，日志 `.tmp/bo-verify.log`）

| 采样点 | 实测 |
|---|---|
| `a0-walk-ready` | 月面 WALK 就绪：cam=WALK · body=`walk-mode body-walk-mode` · minimap=hidden · radio=none（正常基线） |
| `a0b-v-to-orbit` / `a0c-v-back-walk` | **回归**：过场外按 V 正常 WALK → ORBIT → WALK（body 类随模式摘挂、ORBIT 下 minimap 显示 = 原有行为） |
| `a1-boarding-after-v` | `ROCKET_BOARDING` 中按 V（+350 ms）：gs 仍 BOARDING · cam=**WALK** · body 仍 `walk-mode body-walk-mode` · minimap=**absent** · radio=none |
| `a2-flight-after-esc` | `ROCKET_FLIGHT` 中按 ESC（+350 ms）：gs 仍 FLIGHT（未暂停、未退出）· cam=**WALK** · minimap=absent · radio=none |
| `a3-cockpit-before-keys` / `a4-cockpit-after-v` / `a5-cockpit-after-esc` / `a6-cockpit-later` | COCKPIT：按 V、按 ESC 前后 + 900 ms 全程 gs=COCKPIT · owner=`cockpit` · cam=**WALK** · minimap=absent · radio=none · `__cockpit.hold` 1.92 → 2.40 → 2.87 → 3.83 连续推进（过场未被打断） |
| `a7-station-arrived` | 交会 → 对接 → 换景 → 到站：`FPS_ACTIVE / view=station` · cam=WALK · `arrived true` |
| `b0-orbit-ready` → `b1-orbit-entry-cockpit` | **非 WALK 入场**：ORBIT 下直接 `startRocket('luna-station')` → COCKPIT：body=**`walk-mode body-walk-mode`**（新口径生效）· minimap=absent · radio=none |
| `b2-orbit-entry-after-v` / `b3-orbit-entry-after-esc` | 同场景按 V / ESC：cam 保持 ORBIT 不变 · minimap=absent |
| 场景 B 到站 | `arrived true`；两场景 **errors 0** |
| 门禁 | `npm run build` ✓（13.65 s）；`npx eslint`（改动 4 文件）**0 error**（仅 `CameraModeLayer.tsx` 既有 `react-refresh/only-export-components` 1 warning）；`npx vitest run` 39 文件 **517 通过**（上游新增 5 个测试文件后新基线） |

### 截图 / 数据

| 路径 | 内容 |
|---|---|
| `screenshots/bo-verify-2/a4-cockpit-after-v.jpg` | 修复后：COCKPIT 按 V 之后 —— 画面只剩座舱遥测，无小地图 / 电台字幕 |
| `screenshots/bo-verify-2/a5-cockpit-after-esc.jpg` | 修复后：COCKPIT 按 ESC 之后 —— 同上，过场未被打断 |
| `screenshots/bo-verify-2/a3-cockpit-before-keys.jpg` · `a6-cockpit-later.jpg` · `a7-station-arrived.jpg` | COCKPIT 按 V/ESC 前、+900 ms 后、到站画面 |
| `screenshots/bo-verify-2/b1-orbit-entry-cockpit.jpg` · `b2-orbit-entry-after-v.jpg` | 非 WALK 入场（ORBIT 直接登舰）的 COCKPIT 与按 V 之后：同样无 HUD 泄漏 |
| `screenshots/bo-verify-2/report.json` · `.tmp/bo-verify.mjs` · `.tmp/bo-verify.log` | 探针原始数据、探针脚本与日志 |
| `screenshots/bo-hud-1/1c-cockpit-after-v-350ms.jpg` · `report.json` · `.tmp/bo-hud-probe.mjs` | 修复前对照：V 后小地图 `shown(16,454 300×334)` + 电台字幕 `block` 叠在座舱上 |
| `screenshots/bo-verify-1/` | BO 座舱环视踏勘 7 角度（a0–a6）与 report.json（发现源） |

### 范围 / 已知局限

- 改动：`src/game/viewMachine.ts`、`src/ui/CameraModeLayer.tsx`、`src/App.tsx`、`src/game/__tests__/viewMachine.test.ts`、`docs/REFACTOR-STATUS.md`。
- 未改：`CockpitView` / `cockpit.ts` / `RocketSequence` 过场导演逻辑、`LunaMinimap.tsx` 本体、`RadioPanel.tsx` 本体、`PlayerController.tsx`；他人未提交文件 `src/three/StationPrewarm.tsx`、`src/ui/GalleryFilmPlayer.tsx`、`docs/REFACTOR-STATUS.md` §BE-3 一行与 `scripts/visual/shot-station-exterior.mjs`（均未纳入提交、未回滚）。
- 本次推送同时把本地历史里上游两提交（`03b5677` 战役可通关性修复、`cbef9f8` 新手引导对齐实测）带到远端（远端 tree 由 BN → 本地 HEAD tree 完整对齐）；其内容未改。
- 已知局限：
  - 过场中 ESC 不再有任何页面内动作（只让浏览器释放指针锁）—— 符合「过场不可打断」口径；若后续要支持跳过过场，应走上层显式入口而不是 `exitWalk`。
  - 非 WALK 入场（ORBIT 直接 `startRocket`）是防御路径（正常玩家从 WALK 登舰）；该路径下到站后的相机模式仍取决于各自流程既有的 `exitSeat` / `enterWalk` 逻辑，本阶段未动。
  - 过场中 body 的 `walk-mode` 类现在由 `mode` 或 `gameState` 任一驱动，过场 7 态每次切换都会重跑一次 class toggle（纯 DOM 操作，无渲染开销）。
- **复现命令**：

```powershell
npm run build; npx eslint src; npx vitest run
node .tmp/bo-verify.mjs        # 场景 A（WALK 登舰 + V/ESC 回归）+ 场景 B（ORBIT 入场）+ report.json
node .tmp/bo-hud-probe.mjs     # 修复前对照（V 后 HUD 泄漏）
```
---

## 坐火箭过场 · 阶段 BP：座舱环视内景质感升级（舱壁程序化蒙皮 + 四组侧壁设备 + 自发光回弹）（2026-12-20）

**起因**：BO 环视踏勘（`screenshots/bo-verify-1/a1-left-max.jpg`、`a2-right-max.jpg`、`a6-up.jpg`）发现座舱左右环视（`COCKPIT_YAW_LIMIT = ±1.85 rad ≈ ±106°`）时舱壁近乎纯色暗板——除正中一根加强筋外整面 `#1a2733` 深蓝，仰视时上半屏遮光檐底面是一大块近黑平板，可读性与层次都不符合"真实感"主线。读 `CockpitCabin.tsx`（全 312 行）与 `CockpitView.tsx` 后确认：舱体全程序化几何，只有舱壁圆柱 + 8 根加强筋 + 后隔框 + 仪表台 + 座椅 + 两盏点光；没有侧壁纹理，也没有任何侧壁设备。

**设计约束**：
- **不新增任何点光**——全场灯光数量变化会牵动所有材质的着色器程序变体（§BC 刚把编译卡顿清干净），亮度用低强度自发光模拟"舱内灯光在漆面上的漫反射回弹"。
- 只改 `src/three/rocket/CockpitCabin.tsx` 一个文件；所有新增网格 `raycast={() => null}`，不进入 WALK 交互探测的射线求交；统一挂在舱体局部坐标系（`WallFrame` 以方位角建组：组内 +Z = 径向外朝壁、+X = 面向壁时向右），与舷窗立柱 / 加强筋用同一套 `x=R·sinθ, z=R·cosθ` 参数化。
- 可见扇区核算：相机 yaw=+ψ 时视向方位 = 180°+ψ；左看最大（+1.85）覆盖 θ 237°–335°（肋 252/288/324），右看最大（−1.85）覆盖 θ 25°–123°（肋 36/72/108）。故侧壁设备布在 ±46°（扶手）/ ±62°（氧气瓶）/ ±90°（设备板，正好占住左右两肋间正中）/ ±120°（盘管），全部落在环视可达扇区内。

### 设计 / 实现

| # | 改动 | 细节 |
|---|---|---|
| 1 | 舱壁蒙皮贴图 `makeCabinWallTexture()` | 1024×416 CanvasTexture（周向 3.97 m / 纵向 1.6 m ≈ 258 px/m 等比，SRGB、ClampToEdge、anisotropy 8）：竖向渐变底 `#37414c→#414d5a→#343e48→#2b333b`；低频漆面斑驳 110 处 + 拉丝细纹 240 条；与 8 根加强筋**同角度**的竖向分缝（暗缝 + 亮边 + 两侧各 1 列铆钉）；上下水平腰带（yPA 0.13H / 0.86H 双线 + 铆钉列）；模板喷字 `S-II CABIN` / `SEC-04 · PL 2.4`（±54° 顶部）、`O2 SUPPLY`（±120° 顶部）、`FR-09/FR-12`（±70°）；±120° 下方琥珀斜纹警示条；**喷字按 x 镜像绘制**（BackSide 圆柱从舱内看 u 方向与画布相反，不镜像全是反字——首轮实拍踩到并修正） |
| 2 | 舱壁材质 | `map={wallTex}` + color 白 + metalness 0.12 / roughness 0.86 + `emissive="#26333f"` 0.55；纹理在 unmount 时与霜贴图一并 dispose |
| 3 | 自发光回弹抬暗部（不加灯） | 加强筋 `emissive #1c2731 × 0.5`；地板 `emissive #0f161d × 0.6`；天花板抬色 `#1f2831` + `emissive #1a2430 × 0.75`；遮光檐由 `DARK` 改为 `#232c35` + 自发光，并在底面加 3 道纵向细加强条（仰视不再是纯黑板） |
| 4 | 侧壁设备 ×4 组（左右镜像，共 8 组） | `GrabRail` ±46°：竖向圆杆 0.6 m + 上下径向支座；`O2Bottle` ±62°：暗绿瓶身 `#3e5c4d` + 金属瓶肩/阀杆 + 哑光黄铜手轮（圆盘）+ 两道跨到壁面的抱箍 + **与瓶身同轴的弧面标签**（薄圆柱弧段，避免平面牌在曲面上悬空）+ 绿色条带；`SideEquipment` ±90°：背板 0.42×0.5 + 仪表面 0.36×0.42 + 左上青色副屏 + 四颗状态灯（绿/琥珀/青/绿）+ 上下标签条 + 4×3 拨动开关阵列 + 右上圆形表盘与指针 + 右下 3×3 按键区（琥珀执行键）+ 右缘拉手条；`HoseCoil` ±120°：挂板 + 两圈软管 torus + 金属喷嘴头 |
| 5 | 首轮实拍后修三处 | ① 喷字镜像（见 #1）；② 氧气瓶阀手轮原为横向小盒，在点光下读成"两片发亮黄旗"→ 改哑光黄铜圆盘；③ 天花板略提亮 |

### 验收（实拍探针 `.tmp/bp-probe.mjs` → `screenshots/bp-verify-1/`，日志 `.tmp/bp-probe.log`）

| 采样点 | 实测 |
|---|---|
| `f0-flight-exterior` | FLIGHT 段（LIFTOFF T+2.7s · ALT 35 m）外观回归帧：箭体 / 发射塔 / 基地与 BP 前一致（舱体在壳内，不影响外观） |
| `c0-forward` | COCKPIT blend=1 · hold 2.21 · yaw 0 / pitch 0：正前视野原样（窗外月面 + 基地、霜贴、遮光檐、仪表台读数条） |
| `c1-left-max` / `c2-right-max` | yaw ±1.85：左/右看最大 —— 氧气瓶（含黄铜手轮）、侧壁设备板（副屏/状态灯/开关/表盘/按键）、盘管、扶手全部入画；舱壁分缝、铆钉列、`SEC-04 · PL 2.4` 喷字正向可读 |
| `c3-left-mid` / `c4-right-mid` | yaw ±1.15：设备板 + 盘管 + 警示条 + 舷窗立柱与窗外月面同框，层次清晰 |
| `c5-left-up` | yaw 1.15 / pitch 0.8：`S-II CABIN`、`O2 SUPPLY` 喷字正向；舱壁腰带、铆钉、天花板明暗过渡可见 |
| `c6-down` | pitch −0.95：仪表台四条发光读数条（青/绿/青/琥珀）+ 窗外月面与基地（无过曝、无回归） |
| `c7-up` | pitch 0.85：遮光檐底面（抬色 + 3 道细筋）+ 天花板不再是一整块死黑，两侧壁分缝/铆钉可读 |
| `c8-station-arrived` | 交会 → 对接 → 换景 → 到站：`arrived true` |
| 全程 | `hold` 2.21 → 5.56 连续推进（8 角度拍完未超时）；**errors 0**（无 pageerror / 控制台报错） |
| 门禁 | `npm run build` ✓（✓ built in 5.80 s，TS 0 报错）；`npx eslint src` **0 error / 80 warning**（与 BO 基线一致，改动文件 0 warning）；`npx vitest run` 39 文件 **517 通过** |

### 截图 / 数据

| 路径 | 内容 |
|---|---|
| `screenshots/bp-verify-1/c1-left-max.jpg` · `c2-right-max.jpg` | 环视左右最大角：氧气瓶 / 设备板 / 盘管 / 扶手（对照 `bo-verify-1/a1-left-max.jpg`、`a2-right-max.jpg` 的暗蓝平板） |
| `screenshots/bp-verify-1/c3-left-mid.jpg` · `c4-right-mid.jpg` | 侧向中角：设备板 + 盘管 + 警示条 + 舷窗同框 |
| `screenshots/bp-verify-1/c5-left-up.jpg` · `c7-up.jpg` | 仰视：喷字正向、遮光檐抬色加筋、天花板提亮 |
| `screenshots/bp-verify-1/c6-down.jpg` · `c0-forward.jpg` | 俯视仪表台 / 正前视野回归 |
| `screenshots/bp-verify-1/f0-flight-exterior.jpg` · `c8-station-arrived.jpg` | FLIGHT 外观回归 / 到站画面 |
| `screenshots/bp-verify-1/report.json` · `.tmp/bp-probe.mjs` · `.tmp/bp-probe.log` | 探针原始数据、脚本与日志 |
| `screenshots/bo-verify-1/a1-left-max.jpg` · `a2-right-max.jpg` · `a6-up.jpg` | 改前对照（BO 踏勘） |

### 范围 / 已知局限

- 改动：`src/three/rocket/CockpitCabin.tsx`、`docs/REFACTOR-STATUS.md`（仅追加 §BP）。
- 未改：`CockpitView.tsx`、`cockpit.ts`、`CockpitHud`、`LunarRocket.tsx`、`LunaRocket.tsx`、灯光数量、任何 DOM / HUD 组件；他人未提交文件 `src/three/StationPrewarm.tsx`、`src/ui/GalleryFilmPlayer.tsx`、`docs/REFACTOR-STATUS.md` §BE-3 一行、`scripts/visual/shot-station-exterior.mjs`（均未纳入提交、未回滚）。
- 已知局限：
  - 舱壁贴图只做 baseColor（无 normal / roughness 贴图）——在现有两盏点光 + 自发光口径下已够读，进一步加 PBR 贴图需同步评估显存与首帧上传耗时。
  - 侧壁设备为静态陈设（无动画 / 无交互）：WALK 交互探针不与之求交（全部 `raycast={() => null}`）。
  - `c7-up` 正上方天花板仍是较大面积的低对比暗面（只靠自发光与顶灯照亮渐变），属真实座舱顶面观感，未再加顶面桁条以免增加 draw call。
- **复现命令**：

```powershell
npm run build; npx eslint src; npx vitest run
node .tmp/bp-probe.mjs        # 8 角度环视 + FLIGHT 外观回归 + 到站 → screenshots/bp-verify-1/report.json
```
---

## 坐火箭过场 · 阶段 BQ：FLIGHT 段两处 110–125 ms 长帧根因修复（动态 backdrop-filter → WebGL FlightHazeEffect）（2026-12-20）

**起因**：BP 完成后复测 `startRocket('luna-station')` 全流程逐帧 rAF 轨迹（`.tmp/bq-stall.mjs`、`.tmp/bq-stall2.mjs`、`.tmp/bq-lod.mjs`、`.tmp/bq-warm.mjs`，多轮稳定复现）：FLIGHT 段有两处 108–146 ms 长帧——ft≈3.55（lift 6.7，宽景转侧位镜头前）与 ft≈4.24（lift 10.2，侧位镜头初段），而正常 FLIGHT 帧为 4–8 ms。

**取证过程（全部只读 + `.tmp` 探针）**：

| 实验 | 结果 | 排除 / 结论 |
|---|---|---|
| CDP Profiler 200 µs 采样（`.tmp/bq-analyze.mjs` 离线对齐） | 两窗口 JS 自耗时几乎全是 `(idle)`（114 / 112 ms），渲染自身仅 7–8 ms | 不是 JS 计算；主线程在等帧 |
| 逐帧 GL 钩子（`.tmp/bq-stall2.mjs`）：新 program / generateMipmap / bufferData | 第一处：`newP []`、`mips 0`、`bufBytes 21200`（同正常帧）；第二处：`newP [75,76]`、`mips 2` | 两处机制不同，第一处无任何 WebGL 资源新建 |
| 扫 GLB 内嵌图尺寸（`.tmp/bq-scan-glb.mjs`） | 1768×1768 唯一来源 = `nasa-hires/vab.glb`（LOD 全量 `launch-vab`） | 一度怀疑 VAB 首次入视锥贴图上传 |
| LOD 状态逐帧 diff（`.tmp/bq-lod.mjs`） | ft 3.43–4.24 无任何 LOD 翻转 | 不是 LOD 切换 |
| **贴图预上传对照（`.tmp/bq-warm.mjs`）**：启程前对场景全部 241 张贴图 `initTexture`（255 ms）| 两处长帧**原样保留**（121 / 108 ms），tex 计数全程 257 不动 | **推翻「贴图首次上传 / shader 现编」假设**（第二处的 newP/mips 是同一窗口的伴生现象而非主因） |
| **CSS 叠层对照（`.tmp/bq-haze.mjs`）**：① `[data-testid="launch-haze"]{display:none}` 整层隐藏；② 仅 `backdrop-filter:none` | ① 两处长帧**全部消失**（只剩 BOARDING 首帧 104、FLIGHT 首帧 83、COCKPIT 移交 83 这三个既有项）；② 同样消失 | **根因锁定：`LaunchHaze.tsx` 里每 100ms 随 lift 改 `backdrop-filter: blur(Xpx) saturate(0.9)` 半径**——合成器（GPU 进程）在 blur 起变（lift>6 → blur 0.00→0.06px，ft≈3.55）与跨档（blur 0.06→0.39px，ft≈4.24）时重做整屏遮罩模糊，主线程等帧 110–125 ms |
| 去掉 backdrop-filter 后的残余（noflow 对照 & 首轮修复验收） | lift 越过 4 时多出一次 46–50 ms 长帧（ft≈2.98） | 冷雾 div 首次从 `opacity 0 → 非 0`，一次性光栅化整屏 `radial-gradient` |

**修复**：把 LaunchHaze 的「外围模糊 + 轻去饱和 + 径向冷雾」整体搬进 WebGL，合在月面 PostFX 现有 `EffectComposer` 的 EffectPass 里（不新增 pass / 渲染目标，管线组合恒定；uniform 逐帧命令式写入，不重建管线、不创建 DOM 层、不改 React 状态）。

### 改动

| # | 文件 | 内容 |
|---|---|---|
| 1 | `src/three/effects/FlightHazeEffect.ts`（新） | `postprocessing` `Effect` 子类，`mainImage`：椭圆径向距离（中心 (0.5, 0.42 距顶)、farthest-corner 半径 0.7657，与旧 CSS 同口径）→ ① 遮罩 `0–30% 透明 / 58% 0.55 / 84% 1.0` 线性分段；② 外围 12 抽头黄金角圆盘模糊（900p 设计像素，亮部权重 1+luma 防暗部月壤拉灰）；③ 按遮罩向亮度回落 10%（等价 `saturate(0.9)`）；④ 冷雾三段色标 `34% 透明 → 66% rgba(126,174,205,0.16) → 100% rgba(174,214,236,0.38)` × 0.55 × uVeil（sRGB→线性），`uAmount<0.002 && uVeil<0.002` 时零采样原样透传 |
| 2 | `src/three/rocket/flightHaze.ts`（新） | 纯函数 `flightHazeAt(lift) → { blur, veil }`：blur = `min(5.5, max(0,(lift−6)/60)×5.5)`、veil = `min(1, max(0,(lift−4)/60))`（旧 CSS 公式原样迁移）；非法输入按 0 |
| 3 | `src/three/PostFX.tsx` | 新增 `flightHaze` 实例（`<primitive object={flightHaze} />` 挂在 luna 分支 `filmGrade` 之前，与其它 Effect 合并进同一 EffectPass）；`useFrame` 顶部按 `gameState ∈ {BOARDING, FLIGHT} && planet==='luna' && rocketStartedAt` → `rocketLiftAt(ft)` → `flightHazeAt` 写 `uAmount/uBlur/uVeil/uResolution`；非过场清零。全天候挂载（不随 lowPerf 增删），避免管线重建 |
| 4 | `src/ui/fx/LaunchHaze.tsx` | 删除 backdrop-filter 层、径向 mask 层、冷雾 div 与 100ms `setBeat` 定时器；只保留 ROCKET_COCKPIT 移交那一次 0.42s 白闪（opacity 过渡，合成器零成本属性） |
| 5 | `src/index.css` | 删除已无引用的 `.launch-haze-mask` 规则，留一行指路注释 |
| 6 | `src/three/__tests__/flightHaze.test.ts`（新） | 6 条单测：起变门槛（lift 4 / 6）、BQ 两处时点（6.7 / 10.2）取值、满档钳制（66+ → 5.5 / 1）、线性斜率、0..80 单调、非法输入 |

### 验收（实拍探针 `.tmp/bq-verify.mjs` → `screenshots/bq-verify-1/`，日志 `.tmp/bq-verify2.log`）

| 项 | 修复前（多轮基线） | 修复后 |
|---|---|---|
| ft≈3.55 长帧（宽景→侧位） | **121 ms**（108–146 ms 区间） | **消失**（该帧 4–8 ms） |
| ft≈4.24 长帧（侧位初段） | **108–117 ms** | **消失**（该帧 4–8 ms） |
| ft≈2.98（去掉 backdrop-filter 后新暴露的冷雾首帧） | 46–50 ms（首轮修复验收时发现） | **消失**（冷雾进 shader 后无 DOM 光栅化） |
| FLIGHT 段帧耗时（2271 帧） | — | 中位 4.0 ms / p95 8.0 ms / p99 8.0 ms；最大 92 ms 仅 FLIGHT 首帧（ft 0.10，既有项） |
| 其余 BIG 帧 | BOARDING 首帧 104–121 ms、FLIGHT 首帧 79–92 ms、COCKPIT 移交 83–113 ms | 同为既有项，本阶段未触碰（见局限） |
| 控制台 | — | pageerror / console error **0** |
| 门禁 | build ✓ · eslint 0 error / 80 warning · vitest 39 文件 517 通过（BP 基线） | `npm run build` ✓ · `npx eslint src` **0 error / 80 warning**（改动文件 0） · `npx vitest run` **40 文件 523 通过**（+`flightHaze.test.ts` 6 条） |

### 截图 / 数据

| 路径 | 内容 |
|---|---|
| `screenshots/bq-verify-1/f1-ft2.6-clear.jpg` | FLIGHT T+2.7s · ALT 34 m（lift<4，无雾无模糊）：与 BP 的 `bp-verify-1/f0-flight-exterior.jpg`（T+2.5s · ALT 28 m）同机位同色调，无回归 |
| `screenshots/bq-verify-1/f2-ft4.5-haze.jpg` | T+4.6s · STAGE SEP：箭体/发射台/尾部火焰清晰，四周开始轻微化开 |
| `screenshots/bq-verify-1/f3-ft6.2-haze.jpg` | T+6.3s · ORBITAL ASCENT：分离段，主体锐利、下缘渐隐 |
| `screenshots/bq-verify-1/f4-ft8.0-haze.jpg` | T+8.1s · ALT 418 m：外围明显虚化（左下残骸/右缘基地）+ 冷青雾，中心火箭与尾焰保持清晰 |
| `screenshots/bq-verify-1/f5-cockpit.jpg` | COCKPIT 移交后画面（白闪盖住切换帧，交接正常） |
| `screenshots/bq-verify-1/report.json` · `.tmp/bq-verify.mjs` · `.tmp/bq-verify2.log` | 逐帧 trace、探针脚本与日志 |
| `.tmp/bq-stall.mjs` / `.tmp/bq-analyze.mjs` / `.tmp/bq-stall2.mjs` / `.tmp/bq-scan-glb.mjs` / `.tmp/bq-lod.mjs` / `.tmp/bq-warm.mjs` / `.tmp/bq-haze.mjs` 及对应 `.log`/`.json` | BQ-1 取证链（stall 轨迹 + CDP profile、GL 钩子、GLB 尺寸扫描、LOD diff、贴图预上传对照、LaunchHaze 对照） |

### 范围 / 已知局限

- 改动：`src/three/effects/FlightHazeEffect.ts`（新）、`src/three/rocket/flightHaze.ts`（新）、`src/three/__tests__/flightHaze.test.ts`（新）、`src/three/PostFX.tsx`、`src/ui/fx/LaunchHaze.tsx`、`src/index.css`、`docs/REFACTOR-STATUS.md`（仅追加 §BQ）。
- 未改：`RocketSequence.tsx`、`LunarRocket.tsx`、`LunaRocket.tsx`、`LaunchPlume.tsx`、灯光数量、任何其它 HUD / DOM 组件；他人未提交文件 `src/three/StationPrewarm.tsx`、`src/ui/GalleryFilmPlayer.tsx`、`docs/REFACTOR-STATUS.md` 既有行、`scripts/visual/shot-station-exterior.mjs`（均未纳入提交、未回滚）。
- 已知局限：
  - FLIGHT 首帧（ft≈0.08–0.10，79–92 ms）与 COCKPIT 移交帧（ft≈10.6，83–113 ms）、BOARDING 首帧（104–121 ms）是既有项，本阶段未处理。
  - 冷雾在线性 HDR 空间向雾色混合（旧 CSS 在 sRGB 合成空间），实拍 `f2–f4` 与修复前观感一致；未做逐像素 diff（旧 DOM 层已移除）。
  - `FlightHazeEffect` 挂进 luna 面板的 EffectPass 后，EffectPass 合并的 shader 变长（多 12 次纹理采样，仅在 uAmount/uVeil 生效分支内）；实测 FLIGHT 帧中位 4.0 ms 与改前一致。
- **复现命令**：

```powershell
npm run build; npx eslint src; npx vitest run
node .tmp/bq-verify.mjs        # FLIGHT 逐帧 trace + 4 个时刻截图 + COCKPIT → screenshots/bq-verify-1/report.json
```
---

## 坐火箭过场 · 阶段 BR：三处交接长帧（BOARDING 首帧 / FLIGHT 首帧 / COCKPIT 移交帧）根因定位 + 生产口径核对 + React 订阅解耦（2026-12-20）

**起因**：BQ 修复 FLIGHT 段两处 110–125 ms 长帧后，收尾复测里剩下三处既有长帧：BOARDING 首帧 104–121 ms、FLIGHT 首帧 79–96 ms、COCKPIT 移交帧 83–113 ms。本阶段先做生产构建口径核对，再决定是否动代码。

**取证过程（全部只读 + `.tmp` 探针，未改任何 BR 代码前先测）**：

| 实验 | 结果 | 结论 |
|---|---|---|
| dev 逐帧 trace + CDP 200 µs profile（`.tmp/br-stall.mjs` → `.tmp/br-analyze.log` / `.tmp/br-gap.mjs` / `.tmp/br-owner.mjs` / `.tmp/br-chain.mjs`） | 三处交接帧窗内 `exports.jsxDEV` self 47–56 ms，R3F React 重渲染 inclusive 70–93 ms；BOARDING 首帧里 `LunaScene` 整棵月面树逐个重渲染（ModelWrapper / LunarRocket / Exhibit / TransportVehicle / LunaBaseExternal / PostFX…）；COCKPIT 移交帧另有 `CockpitHud` self 16.8 ms | dev 下三处长帧主体是 **React 开发构建重渲染开销**（状态切换触发订阅 `gameState` 的组件重渲染） |
| **生产构建对照（`npm run build` + `vite preview --port 5191`，`.tmp/br-prod.mjs`）** 同一 boot 流程（`__game` / `__walkTeleport` / `__playerSetView` / `__playerTeleport` / `__r3gl` 在生产包均可用），逐帧记录 t/dt/gs/progs/tex/geo/calls/tris | 全程 2703 帧、errors 0、**没有任何 >30 ms 的帧**：BOARDING 中位 8.0 / p95 17 / p99 25 / **max 25 ms**；FLIGHT 中位 4.0 / p95 8 / p99 8 / **max 17 ms**；COCKPIT 中位 4.0 / p95 8 / p99 17 / **max 21 ms** | **玩家可见的生产包里三处 100 ms 级交接长帧并不存在**——它们是 dev-only React 开销；生产 BOARDING 段持续 12–25 ms 的帧来自第一人称机位近景渲染负载（~1160 draw calls / 2.23 M tris，随镜头外撤递减），不是交接卡顿 |
| 解耦后再看 dev 归因（`.tmp/br-stall-after*.json`） | 第一轮（`LunaScene` 去订阅 + `memo`）：BOARDING 121→79、FLIGHT 96→58、COCKPIT 104→83；第二轮（`LunarRocket` 去 `gameState/playerPrompt` 订阅）：FLIGHT→25、COCKPIT→29、BOARDING 仍 79（`open` 翻转）；第三轮（`LunarRocket` 去 `rocketRoute/rocketCargo` 订阅、`Plumes` 小组件独立订阅）：BOARDING 交接帧降到 54–75 ms，归因为「货舱材质预热 `warmPrograms→compileAsync` 12 ms（刻意预热，原先也在同一窗口里）+ 残留 React 提交 + 单帧 GPU 抖动」 | 可消除的 React 重渲染已全部拆掉；剩余为 dev 开发态噪音与刻意预热 |

**修复（3 个文件，全部是「把订阅从大组件挪到叶子/改为 useFrame 读 store」，行为逐字等价）**：

| # | 文件 | 内容 |
|---|---|---|
| 1 | `src/three/LunaScene.tsx` | 删掉 `gameState` / `buildDefId` 两个订阅（`select` 为稳定 action 保留）；新增模块级小组件 `BuildGrid`（布尔选择器 `s.gameState === 'FPS_BUILD' && !!s.buildDefId`，原先条件渲染的 `<Grid>` 原样搬入）；`<LunaTerrain>` 不再传 `buildMode`；导出改为 `export default memo(LunaScene)`——无 props，App / SceneCanvas 因 `gameState` 重渲染时整棵月面树 bail out，树内自己订阅的叶子（SunRig / QuakeGroup / BuildGrid 等）照常各自响应 |
| 2 | `src/three/LunaTerrain.tsx` | 去掉 `buildMode` prop，组件内 `useGame((s) => s.gameState === 'FPS_BUILD' && !!s.buildDefId)` 自订阅（只在布尔翻转时重渲染）；地形自发光 `0.35 / 0.1` 逻辑不变 |
| 3 | `src/three/LunarRocket.tsx` | 去掉 `gameState` / `playerPrompt` / `rocketRoute` / `rocketCargo` 四个订阅：① 舱门廊桥的 `open`（`gs === 'FPS_ACTIVE' && !!st.playerPrompt`）改在 `useFrame` 里读 `useGame.getState()`，`RocketBody` 去掉 `open` prop（它只用于 `doorLight` 初始色，颜色本就每帧由 `useFrame` 写入）；② 换景预取的 `gameState` 判断改用同一帧已读到的 `gs`；③ 货舱可见性与 §255 货舱材质预热（原 `useEffect` + `setTimeout 30ms`）改在 `useFrame` 内触发（`cargoWarmTries < 120` 帧上限≈原 40×50 ms）；④ 尾焰暖/冷色拆成模块级 `Plumes` 小组件自己订阅 `isReturnRoute(s.rocketRoute)`，`startRocket` 落库 `rocketRoute/rocketCargo` 时只重渲染这两条尾焰 |

### 验收

**dev 口径**（`node .tmp/br-stall.mjs`，同一探针，多轮）：

| 项 | 修复前 | 修复后（多轮范围） |
|---|---|---|
| BOARDING 交接长帧（rAF） | 121 ms | **54–75 ms**（另 `startRocket` 同步调用帧 267–354 ms 为探针在 evaluate 里同步启程所致，非 rAF 帧，前后一致） |
| FLIGHT 首帧 | 96 ms | **21–42 ms** |
| COCKPIT 移交帧 | 104 ms | **25–46 ms** |
| FLIGHT 段整体 | 中位 4.0 / p95 8 / p99 8（max 96 首帧） | 中位 4.0 / p95 8 / p99 8；`br-verify` 轮 2227 帧 max 33 ms、>40 ms 帧 0 |

**全流程回归探针**（`.tmp/br-verify.mjs` → `screenshots/br-verify-1/`，日志 `.tmp/br-verify.log`）：cockpit true、errors 0；>40 ms 只剩两帧：52–54 ms（BOARDING t≈0.05，货舱预热+提交）与 42 ms（COCKPIT 移交）；截图 f1–f5 与 BQ 交付同机位同观感（无回归）。

**生产口径**（`npm run build` + `vite preview :5191`，`.tmp/br-prod.mjs`，2 轮）：

| 状态 | 修复前（BQ 构建） | 修复后（2 轮） |
|---|---|---|
| ROCKET_BOARDING | 中位 8.0 / p95 17 / p99 25 / max 25 ms | 中位 8.0 / p95 13–21 / p99 21–33 / max 33–38 ms（无 >40 ms 帧） |
| ROCKET_FLIGHT | 中位 4.0 / p95 8 / p99 8 / max 17 ms | 中位 4.0 / p95 8 / p99 8 / max 13–29 ms |
| ROCKET_COCKPIT | 中位 4.0 / p95 8 / p99 17 / max 21 ms | 中位 4.0 / p95 4–8 / p99 13–17 / max 25–33 ms |
| errors | 0 | 0 |

**建造态功能回归**（`.tmp/br-buildmode.mjs` → `screenshots/br-verify-1/`）：真实键盘按 `B` 进出建造态 **8/8 PASS**——初始 FPS_ACTIVE 且地形自发光 0.1；按 B → FPS_BUILD + `buildDefId='luna_solar'` + 自发光 0.35 + mesh 数 1377→1378（Grid 挂载，`gridLike` 0→1）；再按 B → FPS_ACTIVE + 自发光回落 0.1 + mesh 数回落 1377（Grid 卸载）；页面 0 报错。

**门禁**：`npm run build` ✓（6.3 s） · `npx eslint src` **0 error / 80 warning**（基线不变） · `npx vitest run` **40 文件 523 通过**。

### 截图 / 数据

| 路径 | 内容 |
|---|---|
| `screenshots/br-verify-1/b0-walk-active.jpg` · `b1-build-grid.jpg` · `b2-build-exit.jpg` · `buildmode-report.json` | 按 B 进/出建造态：b1 可见地面青色建造网格 + 地形提亮 |
| `screenshots/br-verify-1/f1–f5` · `report.json` | 修复后全流程回归（与 `bq-verify-1` 同机位）：ft 2.6 / 4.5 / 6.2 / 8.0 与 COCKPIT 移交后 |
| `.tmp/br-stall.mjs` / `.tmp/br-stall-{before,after,after2,after3,after4}.json` / `.tmp/br-gap.mjs` / `.tmp/br-owner.mjs` / `.tmp/br-chain.mjs` / `.tmp/br-analyze.mjs` | dev 取证：逐帧轨迹 + CDP profile 对齐、gap 热点、按组件归因、调用栈链 |
| `.tmp/br-prod.mjs` / `.tmp/br-prod-{before,after,final,final2}.json` / `.tmp/br-prod-*.log` | 生产构建口径逐帧 trace（无 >30 ms 帧） |
| `.tmp/br-verify.mjs` / `.tmp/br-verify.log` / `.tmp/br-buildmode.mjs` / `.tmp/br-buildmode.log` | 回归探针脚本与日志 |

### 范围 / 已知局限

- 改动：`src/three/LunaScene.tsx`、`src/three/LunaTerrain.tsx`、`src/three/LunarRocket.tsx`、`docs/REFACTOR-STATUS.md`（仅追加 §BR）。
- 未改：`RocketSequence.tsx`、`CockpitHud.tsx`、`App.tsx`、`SceneCanvas.tsx`、`PostFX.tsx`、任何灯光数量/材质/数值；他人未提交文件 `src/three/StationPrewarm.tsx`、`src/ui/GalleryFilmPlayer.tsx`、`docs/REFACTOR-STATUS.md` 既有行、`scripts/visual/shot-station-exterior.mjs`（均未纳入提交、未回滚）。
- 已知局限：
  - 剩余交接帧（dev 54–75 ms / 生产 25–38 ms 单帧）来自 `App` 自身订阅 `gameState` 的整页 UI 重渲染 +（BOARDING 首帧）刻意的货舱着色器预热 `compileAsync`；生产实测 ≤0.04 s、无感知，本阶段不再拆 `App`。
  - 生产 BOARDING 段持续 12–25 ms 的帧是第一人称近景渲染负载（~2.23 M tris / 1160 calls，随镜头外撤递减），属既有画面复杂度，不是本阶段目标。
  - 生产 trace 的程序数（203–218）与单帧最大值在不同构建/轮次间有 ±10 ms 抖动，属无头环境噪声；结论以「无 >40 ms 帧、p99 ≤ 33 ms」为准。
- **复现命令**：

```powershell
npm run build; npx eslint src; npx vitest run
node .tmp/br-verify.mjs      # dev 5190：全流程回归 + 截图 → screenshots/br-verify-1/
node .tmp/br-buildmode.mjs   # dev 5190：按 B 进出建造态 8 项断言
npx vite preview --port 5191 --strictPort   # 另开终端
node .tmp/br-prod.mjs        # 生产包逐帧 trace → .tmp/br-prod.json
```
---

## 第一人称近景渲染负载 · 阶段 BS：高模档案馆低模代理重制（7 座 73 万面 → 15.6 万面）（2026-12-21）

**起因**：BR 生产口径核对时发现 BOARDING 段持续 12–25 ms 的帧来自第一人称登舰点近景（~1160 draw calls / 2.23 M tris）。本阶段对这份渲染负载做归因（BS-1），修掉最大热点（BS-2），复测 + 门禁 + 文档（BS-3）。

**BS-1 归因（生产构建 :5191，`.tmp/bs-breakdown.mjs` → `.tmp/bs-breakdown-before.json` / `.tmp/bs-who.mjs`）**：

| 项 | 数值 |
|---|---|
| 机位 | 登舰点 `(4.5,17.8)` 朝火箭，fov 70，dpr 1，1600×900 |
| `gl.info.render` | calls **1161** / triangles **2,234,968** |
| 帧耗时（rAF，120 帧） | 中位 8.3 / p95 12.5 / max 12.6 ms（headless rAF 120 Hz 封顶） |
| 可见静态几何 | 1,458,769 tris / 1125 mesh / shadowTris **1,005,461** |
| 最大热点 | `luna-surface-cloak > … > luna-archive-far > luna-high-archive > uhires-archive-u01..u07` 7 座「远景低模代理」合计 **730,067 tris**，全部 `castShadow=true` → 主 pass + 阴影 pass 约 **146 万三角形（渲染量 ~65%）** |
| 次级项 | `build-ground-luna` 96,800 tris · `earth-sky` 53,024 · `luna-far-cloak` 50,176 · `hexapod-cargo` 46,248 · `launch-shuttle` 45,144 · `luna-mining-district` 12,592 tris / **119 mesh（119 draw calls）** |

- **根因**：旧低模是 `simplify ratio 0.07` 的产物（每座 3.4–13.9 万面），但低模只在远距离出现——档案馆 ≥26 m（`HIGH_DIST=26`）、建筑级 LOD ≥34–36 m、极地前哨 ≥34 m——画面上只有约 100–300 px 高；旧脚本还调 `normals()`（逐面法线 + unweld，顶点数 ×3）。原生成脚本 `scripts/build-user-hires-lod.mjs` 已不在仓库。
- 7 座展台在登舰点距相机 90–120 m，全部处于 low 分支 → 无论远近，玩家站在基地里几乎一直在画 73 万面 + 同样多的阴影面。

**BS-2 修复**：

| # | 文件 | 内容 |
|---|---|---|
| 1 | `scripts/build-user-hires-lod.mjs`（新增，归还丢失的生成脚本） | 读高模 → 清 NORMAL/TEXCOORD/顶点色与旧贴图材质 → `dedup → weld(0) → simplify(ratio 0.015, error 0.01)`（meshoptimizer）→ 40° 折痕角法线（`three` `toCreasedNormals`）→ 再 `weld` 重建索引（否则 Draco 跳过非索引 primitive，文件反而 1.5 MB）→ `prune` → KHR_draco 写出。材质沿用现有低模的纯色参数（base `[0.48,0.51,0.54]` 等，metal 0.18 / rough 0.78，无贴图无 UV）。CLI：`--ratio --error --flat --only --out --suffix --crease`，可复现/可回退旧口径（`--ratio=0.07 --flat` + 旧 `normals()` 口径为逐面法线）。 |
| 2 | `public/models/user-hires-lod/u01..u07.glb` | 7 座全部重制：合计 **730,067 → 156,314 tris（−78.6%）**、3.24 → **0.92 MB**（详见下表）。三处消费者无需改代码：档案馆（≥26 m）、`UserHiresBuilding`（≥34–36 m）、极地前哨 `PolarOutpost`（≥34 m）都自动吃到新代理。 |
| 3 | `docs/高模接入-20261127.md` · `docs/models-manifest-20261212.csv` | 远景代理段落改为新管线/新参数；manifest 7 行大小与时间戳同步。 |

| 资产 | 高模 tris | 旧低模 tris / 大小 | 新低模 tris / 大小 | 占比 |
|---|---|---|---|---|
| u01 | 1,490,168 | 104,274 / 489 KB | **22,352 / 119 KB** | 1.50% |
| u02 | 1,497,096 | 104,816 / 417 KB | **22,460 / 120 KB** | 1.50% |
| u03 | 1,493,784 | 104,562 / 476 KB | **22,380 / 132 KB** | 1.50% |
| u04 | 1,499,456 | 104,946 / 467 KB | **22,484 / 124 KB** | 1.50% |
| u05 | 492,884 | 34,487 / 175 KB | **7,382 / 56 KB** | 1.50% |
| u06 | 1,976,816 | 138,198 / 637 KB | **29,504 / 187 KB** | 1.49% |
| u07 | 1,988,503 | 138,784 / 661 KB | **29,752 / 203 KB** | 1.50% |
| 合计 | — | 730,067 / 3.24 MB | **156,314 / 0.92 MB** | −78.6% |

### 验收

**渲染负载（生产构建 :5191，同一探针 before/after 背靠背）**：

| 指标 | 修复前 | 修复后 | 变化 |
|---|---|---|---|
| `gl.info.render.triangles`（登舰点视角，`.tmp/bs-frames.mjs`） | 2,237,352 | **1,089,846** | **−51.3%** |
| 可见静态几何 tris（`.tmp/bs-breakdown.mjs`） | 1,458,769 | **885,240** | −39.3% |
| shadowTris | 1,005,461 | **431,852** | −57.1% |
| draw calls | 1182 | 1182 | 持平（只减面，不增批次） |
| 7 座代理（按命名祖先 `node_0`+`mesh_0` 聚合） | 730,067 | 156,314 | −78.6% |

**帧耗时（诚实记录）**：`.tmp/bs-frames.mjs` 在 DPR 1（1600×900）与 DPR 1.5（2400×1350，DSF=2 被截到 1.5）下 before/after 均为 rAF 120 Hz 封顶（中位 8.3 / p95 12.5 / p99 12.6 ms，max 16–21 ms），此机 RTX 5060 上两种构型都跑满刷新率，**帧率看不到差别**；收益是 GPU 顶点/阴影工作量减半（低端 GPU、4K、更多高模同屏时留出的余量）。`EXT_disjoint_timer_query_webgl2` 在该 ANGLE 后端返回的 GPU 耗时 <0.7 ms 且噪声大，未用作口径。

**LOD 切换功能（dev :5190，`.tmp/bs-high-switch.mjs` → `.tmp/bs-high-switch.log`）**：

| 站位 | `__highArchive.activeIds` | u01 展台几何 | 结论 |
|---|---|---|---|
| 距 u01 30 m（>26 m） | `[]` | 22,352 tris（新低模，无贴图，castShadow） | 低模分支加载新代理 ✓ |
| 距 u01 18 m（≤26 m） | `["u01","u02"]` | 1,490,168 tris（高模，带贴图） | 切高模 ✓ |
| 回到 30 m | `[]` | 22,352 tris | 回低模 ✓ |

页面错误 0、失败请求 0。

**观感对照（`.tmp/bs-archive-shot.mjs`，`screenshots/bs-verify-1/`）**：

- `before-v5-30m-u01.jpg` ↔ `cand-r015-v5-30m-u01.jpg`（30 m、恰在 26 m 切换线外侧看 u01 低模，屏幕上模型约 110–200 px 高）：轮廓、天线碟、筒仓顶、卧罐全部保留；筒仓穹顶在 before 更圆润、候选略平一点点，明暗层次一致。
- `before-v1-stand-124m.jpg` ↔ 修复后 `after-stand-walk.jpg`（登舰点远景，7 座代理在 90–120 m 外为小剪影）：肉眼无差别。
- `before-v7-polar-40m.jpg` ↔ `cand-r015-v7-polar-40m.jpg`（基地步道 40 m 外，极地前哨阵列方向）：无差别。
- `before-v4-20m-high.jpg` / `before-v6-18m-u01.jpg`：高模分支不受影响。

**门禁**：`npm run build` ✓（6.2 s，dist 同步新资产） · `npx eslint src` **0 error / 80 warning**（基线不变） · `npx vitest run` **40 文件 523 通过**。

### 数据 / 脚本

| 路径 | 内容 |
|---|---|
| `scripts/build-user-hires-lod.mjs` | 低模代理重建脚本（可复现；默认 ratio 0.015 / error 0.01 / crease 40°） |
| `.tmp/bs-lod-orig/u01..u07.glb` | 旧低模备份（before 对照，不入库） |
| `.tmp/bs-inspect.mjs` | 读 glb 打印材质/扩展/三角面（新旧文件核对） |
| `.tmp/bs-breakdown.mjs` · `.tmp/bs-breakdown-{before,after}.json` · `.tmp/bs-who.mjs` | 生产口径渲染负载归因（before/after） |
| `.tmp/bs-frames.mjs` · `.tmp/bs-frames-{1,2}-{before,after}.json` | DPR 1 / 1.5 下 rAF 帧间隔 before/after 对照 |
| `.tmp/bs-archive-shot.mjs` · `.tmp/bs-high-switch.mjs` · `.tmp/bs-high-switch.log` | 档案馆/极地观感截图脚本 + dev LOD 切换探针与日志 |
| `screenshots/bs-verify-1/` | `before-*` / `after-stand-walk.jpg` / `cand-r015-*` 截图 |

### 范围 / 已知局限

- 仅改远景低模代理资产（+ 重建脚本与两处文档）；未改任何 `src/` 代码、未动高模、未改 `HIGH_DIST/HIGH_MAX` 等 LOD 阈值。
- 低模阴影仍 `castShadow=true`（`enhanceModelMaterials` 统一设置）；减面后阴影面从 100.5 万降到 43.2 万，已足够，未再为低模单独关阴影。
- 次级热点未处理，留作后续候选：`build-ground-luna` 地形 96.8k tris、`earth-sky` 53k、`luna-far-cloak` 50k、`hexapod-cargo` 46.2k（2×1.6 m 小道具）、`launch-shuttle` 45.1k、`luna-mining-district` 119 mesh / 119 draw calls（合并静态几何可减批次）。
- 帧率在此机被 120 Hz rAF 封顶，性能收益体现为 GPU 工作量而非帧耗时；如需可见的帧耗时差，需在更弱 GPU 或更高分辨率（>2400×1350）下对比。
---

## 第一人称近景渲染负载 · 阶段 BT：运矿车 / 物资堆场按材质合并（draw calls 1183 → 1089）（2026-12-21）

**起因**：BS 把 7 座高模代理的低模从 73 万面降到 15.6 万面后，登舰点第一人称视角的可见面数已腰斩（2.23 M → 1.09 M tris），但 draw calls 仍停在 ~1180。本阶段对「面数不多、批次很多」的小件组做归因（BT-1），把两个纯代码原生组件按材质桶合并（BT-2），复测 + 门禁 + 文档（BT-3）。

**BT-1 归因（dev :5190，`.tmp/bt-survey.mjs` → `.tmp/bt-survey.json`；`.tmp/bt-who840.mjs`）**：

| 对象 | mesh 数 | 三角形 | 材质数 | 结论 |
|---|---|---|---|---|
| `mining-hauler` ×2（`src/three/models/MiningHauler.tsx`） | **128**（每台 64） | 2,756（每台 1,378） | **128**（每台 64 个不同材质 uuid） | 每个 JSX 小件自带内联 `<meshStandardMaterial>`，各自建一份材质 → 每个小件一次 draw call。两辆车 128 次批次只为 2,756 个三角形 |
| `luna-cargo-depot`（`src/three/rocket/LunaCargoDepot.tsx`） | **55** | 4,460 | 10（已共享 `mats` 对象） | 材质已复用，但几何仍是 55 个独立 `<mesh>` → 55 次 draw call |
| `(scene-root)` 271-mesh 无名组（`Group#840`，位于 `(8,-0.38,9.5)`） | 271 | 82,556 | — | 即登月火箭 `LunarRocket` 箭体（舱门 / 起落架 / 尾焰 / 灯光动画多）→ 不动 |
| `luna-launch-pad` | 82（其中 8 夹钳×3 + 5 摆臂×4 为点火时序动画件） | 3,358 | — | 发射台，动态件占大头 → 本次不动 |
| `luna-mining-district` 直接子级 | 117（含运矿车 2×64；另有 Models 的挖掘机/钻机/储运站 99 mesh） | 12,592 | — | 来自 `lunarBaseModels.tsx` 的模型有动画 → 本次不动 |

**BT-2 修复**（只改两个组件，语义 / 动画 / props / 根节点名 / 资源订阅全部保持原样）：

| # | 文件 | 内容 |
|---|---|---|
| 1 | `src/three/models/MiningHauler.tsx` | 静态件（底盘大梁、保险杠、驾驶室、防滚架 12 件、灯罩 / 后视镜 / 排气管 / 侧梯 / 天线、矿斗底座与四面挡板 / 加强筋、6 个轮毂盖）改为模块级共享几何：按 8 个材质桶（dark / steel / orange / armor / armorDark / glass / tail 尾灯 / warm 灯芯）用 `mergeGeometries` 各并成 1 个 `BufferGeometry`，同屏两辆车共用同一份（`mergeBucket` 合并后 dispose 零件几何）。动态件保留独立 mesh：6 只轮（`useFrame` 自转，共用 1 个 `wheelGeo` + 1 个 `wheelMat`，卸载 dispose）、琥珀信标（emissive 呼吸）。每台 **64 → 15 mesh / 10 材质**；两辆 **128 → 30** 次 draw call。合并辅助（`place/box/cyl`）与 `greebleCore.tsx` 的 `mergedBoxes` 同口径：先旋转后平移，逐件位置 / 尺寸 / 旋转与原 JSX 一一对应。 |
| 2 | `src/three/rocket/LunaCargoDepot.tsx` | 沿用原 `mats` 对象（8 个命名材质 + 平台 / 地面光环 2 个内联材质 = 10 个，卸载 dispose 不变）。静止件按材质合并：`collar`（汇流总管、三罐三脚支腿 ×9、连通支管、泄压阀、下钢箍、导引灯柱钢框）、`tank`（3 只罐筒）、`tankCap`（上下封头 ×6，`sphere` 先 `scale` 再平移）、`glow`（上液位环 ×3 + 导引灯带）、`dark`（视窗暗框 ×3）。仍随数值变化的件保持独立 mesh：3 根液位柱（随 `he3Fill` 改位置 / 纵向缩放，共用单位几何）、合金锭堆（底部托盘 + 捆扎钢带 → `collarTier`，锭块 → `ingot`，按 `alloyTier` 1–3 档 `useMemo` 缓存合并几何）、组件箱（`compVisible`，箱体 / 护角框 / 橙色受载条各 1 mesh，局部旋转按 `rotY` 烘焙进顶点）。**55 → 15 mesh**（全显示时）。 |

**验收**

**① 组件级（dev :5190，`.tmp/bt-shots.mjs`，`TAG=after` → `.tmp/bt-shots-after.log`）**：

| 指标 | before | after | 变化 |
|---|---|---|---|
| `mining-hauler` mesh（2 辆） | 128 | **30** | −98（每台 64 → 15） |
| `mining-hauler` 三角形 | 2,756 | 2,756 | 逐件等价（0 差） |
| `luna-cargo-depot` mesh | 55 | **15** | −40（静态 9 桶 + 液位柱 3 + 锭堆 2 + 箱 3 件，可见档位随库存） |
| `luna-cargo-depot` 三角形 | 4,460 | 4,460 | 逐件等价（0 差） |
| `gl.info.render.calls`（登舰点） | 1161 | **1089** | −72（dev；含阴影 pass 与视锥剔除） |
| `gl.info.memory.geometries` | 1102 | **964** | −138 |
| `gl.info.programs` | 139 | 139 | 无新着色器变体 |
| 页面错误 | 0 | 0 | — |

**② 生产口径（生产构建 :5191，`.tmp/bt-breakdown.mjs`，同机位背靠背）**：

| 指标 | 修复前（BS 后） | 修复后 | 变化 |
|---|---|---|---|
| `gl.info.render.calls` | 1183 | **1089** | **−94（−7.9%）** |
| `gl.info.render.triangles` | 1,089,990 | 1,090,338 | +348（+0.03%，噪声级） |
| 可见 mesh 总数 | 1127 | **987** | −140 |
| 可见静态几何 tris | 885,240 | 885,016 | −224 |
| shadowTris | 431,852 | 434,584 | +2,732（+0.6%） |
| `gl.info.memory.geometries` / `textures` | 750 / 173 | **684** / 173 | −66 / 0 |
| 帧耗时（rAF 120 帧） | 中位 8.3 / p95 12.5 / max 12.6 ms | 中位 8.3 / p95 8.4 / max 16.7 ms | 两者都被 120 Hz 封顶，**看不出差别**；收益是批次与材质 / 几何对象数 |
| 页面错误 | 0 | 0 | — |

> 为什么省下的批次少于「128+55→30+15」：原实现 183 个小 mesh 各有自己的包围球，在登舰点视角和阴影相机里会被视锥剔除掉一部分（BT-1 里实测 `mining-hauler` 可见 128 mesh 但阴影 pass 只画了 960 / 2,756 tris 的投影者）；合并后每个材质桶一个整包包围球，参与剔除的粒度变粗，阴影三角形因此 +2,732（+0.6%），吃掉了约 1/3 的批次收益。净结果仍是 **−94 draw calls / −7.9%**、可见 mesh 数 −12.4%、几何对象 −66。这里不再拆得更细（如按前后半车分 2 组）——那会换回更多 draw call，得不偿失。

**③ 观感对照（`screenshots/bt-verify-1/`，dev 同机位 before/after）**：

- `before-hauler.jpg` ↔ `after-hauler.jpg`：同一辆行驶中的运矿车侧后近景，矿斗挡板、橙条、轮拱、后闸板加强筋一致（车在沿 `CARRIER_PATH` 移动，机位随快照时刻略有漂移属正常）。
- `after-hauler-front.jpg` / `after-hauler-rear.jpg`（`.tmp/bt-hauler-wide.mjs` 车头 / 车尾 3/4 远景）：驾驶室、防滚架 + 顶灯条、前大灯灯芯（亮）、后视镜、天线、保险杠橙条、六轮与轮毂盖、矿斗与矿块全部在位，与 before 结构一致。
- `before-depot.jpg` ↔ `after-depot.jpg`：三只金色氦-3 罐（封头 / 发光液位环 / 液位柱 / 视窗框）、汇流总管与支管、八角平台与地面光环、合金锭堆（托盘 + 捆扎带）、组件箱（护角 + 橙条）、导引灯柱全部在位；`after-depot-rear.jpg` 从背面确认总管与各罐支管连接正常。

**材质口径的细微归一（如实记录）**：原来同色小件各自带略不同的 roughness / metalness，合并后每桶取中值——DARK 0.55/0.6、STEEL 0.5/0.65、ORANGE 0.55/0.3、ARMOR 0.72/0.28（矿斗底座原 0.8 → 0.72）、ARMOR_DARK 0.72/0.3、玻璃 opacity 0.55（侧窗）/0.65（风挡）→ 0.60、灯芯 emissiveIntensity 0.8（顶灯条）/0.9（大灯）→ 0.85；`collar` 合并桶的 castShadow 覆盖到原不投影的细管 / 箍 / 阀（小额阴影，已在上面 shadowTris 里计入）。玻璃桶不投影，并留在 `chassis` 组内随悬挂颠簸同起落（与 before 一致）。

**门禁**：`npm run build` ✓（5.1 s） · `npx eslint src` **0 error / 80 warning**（基线不变） · `npx vitest run` **40 文件 523 通过**。

### 数据 / 脚本

| 路径 | 内容 |
|---|---|
| `.tmp/bt-survey.mjs` → `.tmp/bt-survey.json` / `.tmp/bt-survey.log` | dev 场景按命名祖先 / 直接子级统计 mesh、三角形、材质 uuid 数 |
| `.tmp/bt-who840.mjs` | 定位 271-mesh 无名组（确认 = 登月火箭箭体） |
| `.tmp/bt-shots.mjs` → `.tmp/bt-shots-{before,after}.log` · `screenshots/bt-verify-1/` | dev 同机位 before/after 截图 + 组件级 mesh / draw call 计数 |
| `.tmp/bt-hauler-wide.mjs` → `screenshots/bt-verify-1/after-hauler-{front,rear}.jpg` | 运矿车车头 / 车尾 3/4 远景（合并后全身核对） |
| `.tmp/bt-breakdown.mjs` · `.tmp/bt-breakdown-{before,after}.json` · `.tmp/bt-breakdown-after.log` | 生产口径渲染负载归因（before = BS 后的 `bs-breakdown-after.json` 副本） |

### 范围 / 已知局限

- 仅改 `MiningHauler.tsx` 与 `LunaCargoDepot.tsx` 两个文件；未动火箭箭体（271 mesh）、发射台（82 mesh，动态夹钳 / 摆臂为主）、`lunarBaseModels.tsx` 的矿机 / 储运站模型（有动画）。
- 合并后按材质桶整包绘制，失去「小件级视锥剔除」，阴影面 +0.6%；换来的批次 −94 / −7.9% 与几何对象 −66。
- 材质参数按桶归一了略不同的 roughness / metalness / opacity / emissiveIntensity（见上），肉眼对照无可见差异。
- 帧率在 RTX 5060 上仍被 120 Hz rAF 封顶，看不到帧耗时差；收益体现为 draw call、可见 mesh 数与 WebGL 几何对象数。
- 后续候选：`luna-mining-district` 的 4 台矿机 / 2 座钻机 / 储运站等 Models 组（99 mesh，若做静态 / 动态拆分可按桶合并）；`luna-launch-pad` 8 夹钳 ×3 + 5 摆臂 ×4 可把每组内静态子件合并；`build-ground-luna` 地形 96.8k tris、`luna-surface-cloak` 939 mesh / 1.03 M tris（远景低模群，可做远处合并）。
---

## 第一人称近景渲染负载 · 阶段 BU：静态 GLB / 原生小件按材质分桶合并（draw calls 1089 → 871，−20.0%）（2026-12-21）

**起因**：BT 把运矿车与物资堆场合并后，登舰点第一人称视角的 draw calls 从 1183 降到 1089，但批次仍偏高。BU-1 踏勘显示：剩下的批次大头不是三角形多，而是「材质已复用、几何却仍是几十个独立 `<mesh>`」的静态 GLB 与纯代码原生小件——最典型的是月面展示馆 5 件展品（106 mesh，全部静态、仅 15 个材质）与 G9 维修臂（44 mesh，仅 9 个材质）。本阶段新增通用「静态 Mesh 按材质分桶合并」工具并接入这些热点（BU-2），复测 + 门禁 + 文档（BU-3）。

**BU-1 归因（dev :5190，`.tmp/bu-survey.mjs` / `bu-survey2.mjs` / `bu-frustum.mjs` / `bu-exhibits.mjs`，均在 BT 后、calls 1089 口径下）**：

| 对象 | mesh / 材质 | 三角形 | 结论 |
|---|---|---|---|
| `luna-gallery-exhibits`（`src/three/LunaGalleryExhibits.tsx`） | **121** mesh / 30 材质 | 47,572 | 5 件 GLB 共 **106 mesh**：`__lunaExhibits.meshes` = 20 / 25 / 19 / 18 / 24，0 skinned / 0 morph / 0 多材质 / 全 indexed / 属性签名完全一致（`color:4, position:3, normal:3, uv:2`），每件仅 2–4 个材质（15 个）；另 15 mesh 为 5 座展台（圆台 + 环带 + 环缝）。登舰点视锥内 70 mesh（其中 64 castShadow） |
| `g9-robot-arm`（`src/three/lunaBaseProps.tsx`） | **44** mesh / 9 材质 | 5,352 | Poly Pizza 静态 GLB：`mat19×9 + mat17×17 + mat20×8 + mat5×2 + mat13×4` 共 40 件集中在 5 个材质桶，另 4 件独立 → 44 → 9 |
| `my-scifi-heavy-rover`（同上） | 5 mesh / 1 材质 | 7,346 | `Atlas` 材质 5 件 → 1 |
| `g9-mech-walker` 13/13 · `g10-hover-fighter` 4/4 · `command-pod` 1 · `pipes-a` 2/2 · `pipes-b` 1 | — | — | 每件材质互不相同，无桶可合（挂 `mergeStatic` 后原样返回） |
| `module-proxy` ×3（`src/three/luna/ModuleProxy.tsx`） | **30** mesh / 30 材质 | 396 | 每座 9 块 box 各自内联 `<meshStandardMaterial>` + 1 圆盘 = 10 mesh，三座 30 mesh 只为 396 个三角形 |
| `uhires-archive-u01..u07` 编号灯（`src/three/LunaHighArchive.tsx`） | u07 **11** mesh / 11 材质（含 7 颗灯），7 座共 28 颗灯 | — | 每座 `(index+1)` 颗小方块各自内联 `meshBasicMaterial`（同色同参数）→ 可并为 1 |
| `luna-pad-deflector`（`src/three/models/LunaPadDeflector.tsx`） | **11** mesh / 11 材质 | 158 | 纯静态纯代码原生：楔 1 + 水冷筋 3 + 槽壁 2 + 橙边 4 + 槽底面 1 |
| `luna-pad-umbilicals`（`src/three/models/LunaPadUmbilicals.tsx`） | **16** mesh / 16 材质 | 732 | 纯静态：3 组面板 ×（面板 / 色标条 / 快脱接头 / 线束 / 指示灯）+ 主干线槽 |
| `hold-clamp-0..7`（`src/three/LunarRocket.tsx`） | 每只 3 mesh（8 只 24） | 36 / 只 | 底座 + 夹持颚同为 `surface('steelMid')` 且各带内联材质 → 可并为 1 几何 |
| `swing-arm-0..4` | 每臂 4 mesh / 4 材质 | 68 / 臂 | 3 件各是不同表面（steelDark / steelMid 0.48 / steelLight）+ 受载灯 → 无桶可合，不动 |

**BU-2 改动**：

| # | 文件 | 内容 |
|---|---|---|
| 1 | **新增** `src/three/mergeStaticByMaterial.ts` | 纯 three.js 工具（不 import React / DOM）：`mergeStaticByMaterial(root, opts?) → { before, after, removed, merged, skipped }`。分桶 key = 材质 uuid + 顶点属性签名（属性名 / itemSize / normalized + indexed 标志）。流程：`root.updateMatrixWorld(true)` → `rel = invRoot × mesh.matrixWorld` → `geometry.clone().applyMatrix4(rel)` → `clearGroups` → `mergeGeometries(list, false)` → 新 `Mesh(mergedGeo, 材质)` 挂到 root（几何已在 root 局部坐标），源 mesh 从各自父节点移除。跳过：SkinnedMesh / InstancedMesh / morph / 多材质数组 / drawRange 非全量 / 插值属性 / 负行列式（镜像件会翻绕序）/ `userData.noMerge` / 不可见 / renderOrder≠0；**单成员桶保留原 mesh**；`mergeGeometries` 失败回退原样。合并 mesh 以材质名命名（无名用 `'merged-static'`，刻意不引入发光类词汇，避免影响 `applyLunarRegolithDust` 的 skip 正则）；`castShadow` / `receiveShadow` 取各成员 OR；只 dispose 中间克隆，gltf 缓存的原始几何不动 |
| 2 | `src/three/ModelWrapper.tsx` | 新增可选 prop `mergeStatic?: boolean`（默认 false）。在归一化 + `variant==='lod'` 关阴影之后、`onReady` 之前调用（必须在 onReady 之前：月壤尘化 / 材质改写按 mesh 遍历）；`prepared` useMemo 依赖加 `mergeStatic` |
| 3 | `src/three/LunaGalleryExhibits.tsx` | 5 件展品 `<ModelWrapper … mergeStatic>` → GLB 内 **106 → 15 mesh**（beacon 20→3 / collar 25→2 / nozzle 19→3 / tank 18→3 / hab 24→4，各 = 其材质数）；展台 15 mesh 不动。合并后的 mesh 名 = 材质名，`onReady` 照常生效：`G_BeaconLamp` 命中脉冲（`lampMat`）、`M_HabGlass` 命中玻璃自发光、`envMapIntensity 2.2` / `metalness ≤ 0.8` / `applyLunarRegolithDust` 均按材质对象改写，与合并前一致 |
| 4 | `src/three/lunaBaseProps.tsx` | `MyScifiAssets` 4 件 + `G9G10Assets` 3 件加 `mergeStatic`：rover-hi **5 → 1**（`Atlas×5`）；g9-robot-arm **44 → 9**（`mat19×9 / mat17×17 / mat20×8 / mat5×2 / mat13×4` + 4 件独立）；command-pod / pipes-a / pipes-b / g9-mech-walker / g10-hover-fighter 无桶、保持原样。`onReady={onG9G10Ready}`（去饱和 + emissive 收敛）只遍历材质，合并后不变 |
| 5 | `src/three/luna/ModuleProxy.tsx` | 9 块 box → `mergedBoxes` 产物，模块级缓存（`getProxyBoxGeo`，确定性伪随机与原逐块落点 / 尺寸逐一相同）；材质改为模块级共享（`PROXY_MAT` / `PAD_MAT`）；每座 **10 → 2 mesh**（3 座 30 → 6、材质 30 → 2）。导出 `moduleProxyMaterial` 保留 |
| 6 | `src/three/LunaHighArchive.tsx` `Exhibit` | `(index+1)` 颗台座编号灯 → `mergedBoxes` 1 mesh（`numberGeo`，`useMemo([index])`）→ 7 座展台编号灯 **28 → 7 mesh**（u07 11 → 5） |
| 7 | `src/three/models/LunaPadDeflector.tsx` | 几何模块级缓存（`getGeos`）：中央楔 1 · 水冷筋 ×3→1（`mergedRods`）· 两侧槽壁 ×2→1（`mergedBoxes`）· 橙警示边 ×4→1（`mergedBoxes`）· 槽底烧蚀面 1 → **11 → 5 mesh**，位置 / 尺寸 / 旋转与原 JSX 一一对应 |
| 8 | `src/three/models/LunaPadUmbilicals.tsx` | 几何模块级缓存：面板本体 ×3→1 · 快脱接头 ×3→1 · 线束 ×3→1（`TorusGeometry` rotateZ(-0.35) + translate 后 `mergeGeometries`）· 指示灯 ×3→1 · 主干线槽 1 · 三色色标条 3（自发光色各不相同，保留独立 mesh，仍挂在原 `umbilical-<label>` 组下）→ **16 → 8 mesh** |
| 9 | `src/three/LunarRocket.tsx` | `hold-clamp-0..7`：底座 + 夹持颚（同 `surface('steelMid')`）→ 模块级 `getHoldClampGeo()` 1 mesh → 每只 **3 → 2 mesh**（8 只 24 → 16），夹钳释放动画 / `clampLights` 反射不变 |
| 10 | **新增** `src/three/__tests__/mergeStaticByMaterial.test.ts` | 4 例：① 同材质嵌套件合并后几何在 root 局部（含父 group 位移烘焙）、世界包围盒不变、索引数 72、`castShadow` 取 OR；② 不同材质 / 不同属性签名（uv2）/ 单成员不合并；③ 多材质数组 / InstancedMesh / 负缩放 / 不可见 被跳过；④ 带 `isSkinnedMesh` 的网格不参与 |

**验收**

**① 组件级（dev :5190，`.tmp/bu-shots.mjs`，`TAG=before|after` → `.tmp/bu-shots-{before,after}.log`，同一登舰点机位）**：

| 指标 | before | after | 变化 |
|---|---|---|---|
| `gl.info.render.calls`（登舰点） | 1103 | **885** | **−218（−19.8%）** |
| `gl.info.render.triangles` | 1,092,546 | 1,092,546 | 0（逐件等价） |
| `gl.info.programs` | 140 | 139 | −1 |
| `gl.info.memory.geometries` | 1007 | **815** | −192 |
| 场景内 mesh 总数（含未可见） | 1238 | **1041** | −197 |
| 场景内材质 uuid 总数 | 937 | **866** | −71 |
| `luna-gallery-exhibits` | 121 mesh | **30** | −91（GLB 106→15，展台 15 不变） |
| `exhibit-*` 各件 mesh | 20 / 25 / 19 / 18 / 24 | **3 / 2 / 3 / 3 / 4** | 106 → 15 |
| `g9-robot-arm` | 44 mesh / 9 材质 | **9** / 9 | −35 |
| `my-scifi-heavy-rover` | 5 | **1** | −4 |
| `module-proxy`（3 座） | 30 mesh / 30 材质 | **6** / 2 | −24 / −28 |
| `uhires-archive-u07` | 11 | **5** | −6（7 颗编号灯 → 1） |
| `luna-pad-deflector` | 11 | **5** | −6 |
| `luna-pad-umbilicals` | 16 | **8** | −8 |
| `hold-clamp-0`（单只） | 3 | **2** | −1（×8 = −8） |
| `swing-arm-0`（单臂） | 4 | 4 | 0（无桶） |
| 页面错误 | 0 | 0 | — |

**② 生产口径（生产构建 :5191，`.tmp/bt-breakdown.mjs`，`OUT=bu-breakdown-after.json` → `.tmp/bu-breakdown-after.json` / `.tmp/bu-breakdown-after.log`；before = `.tmp/bt-breakdown-after.json`，即 BT 后基线，同机位同等待时长）**：

| 指标 | BU 前（BT 后） | BU 后 | 变化 |
|---|---|---|---|
| `gl.info.render.calls` | 1089 | **871** | **−218（−20.0%）** |
| `gl.info.render.triangles` | 1,090,338 | 1,090,338 | 0 |
| 可见 mesh 总数 | 987 | **790** | −197 |
| 可见静态几何 tris | 885,016 | 885,016 | 0 |
| shadowTris | 434,584 | 434,584 | 0（合并的桶在登舰点视角下本就整体在阴影相机内） |
| `gl.info.memory.geometries` / `textures` | 684 / 173 | **535** / 173 | −149 / 0 |
| 页面错误 | 0 | 0 | — |

> BS → BT → BU 三段累计（生产口径，登舰点）：calls 1183 → 1089 → **871（−26.4%）**，可见 mesh 1127 → 987 → **790（−29.9%）**，`render.triangles` 2,237,352 → 1,090,338 → 1,090,338（−51.3%，BS 低模代理贡献），内存几何对象 750 → 684 → **535**。帧耗时在 RTX 5060 上仍被 120 Hz rAF 封顶，不据此报收益。

**③ 观感对照（`screenshots/bu-verify-1/`，dev 同机位 10 组 before/after：`ex-beacon / ex-collar / ex-nozzle / ex-tank / ex-hab / pad-front / pad-side / archive / g9 / stand`）**：

- `.tmp/bu-diff.mjs`（sharp 逐像素）：8 组差异 < 0.3%（JPEG 噪声级，肉眼一致）——`ex-hab` 0.06%、`ex-nozzle`/`ex-tank` 0.08%、`ex-collar` 0.13%、`pad-front` 0.15%、`stand` 0.16%、`pad-side` 0.20%、`g9` 0.23%（维修臂合并后剪影 / 涂装 / 去饱和一致）。
- `ex-beacon` 2.84%（大差异像素 0.27%）：信标灯芯呼吸脉冲 + 点光相位差，外加远处行驶中的运矿车位移——属场景动态，非合并差异。
- `archive` 2.72%（大差异像素 1.75%）：左下展品在 before 拍到低模回退、after 拍到已加载完成的高模（`HighArchiveModel` 异步加载时刻差），与本次改动无关。
- `scripts/visual/check-luna-exhibits.mjs`：**5/5 PASS**（0 error；5 件展品 onReady、网格 / 材质名齐全、圆形碰撞 blocked 1 / away 0、传送探针可用）——`__lunaExhibits.meshes` 现为 3 / 2 / 3 / 3 / 4，材质名集合不变。

**门禁**：`npm run build` ✓（6.39 s）· `npx eslint src` **0 error / 80 warning**（基线不变）· `npx vitest run` **41 文件 527 通过**（523 + 新增 4 例）。

### 数据 / 脚本

| 路径 | 内容 |
|---|---|
| `.tmp/bu-survey.mjs` · `bu-survey2.mjs` · `bu-frustum.mjs` · `bu-exhibits.mjs`（→ 同名 `.json` / `.log`） | BU-1 归因：命名子树统计 / 按命名祖先 top 桶 / 登舰点视锥球测试分桶 / 展品静态性与属性签名核验 |
| `.tmp/bu-shots.mjs` → `.tmp/bu-shots-{before,after}.log` · `screenshots/bu-verify-1/` | dev 同机位 10 组 before/after 截图 + 分组 mesh / 材质 / draw call 计数 |
| `.tmp/bu-diff.mjs` | before/after 截图逐像素差异（sharp，阈值 >24 / >120） |
| `.tmp/bu-glb-count.mjs` → `.tmp/bu-glb-count.log` | 各带 `mergeStatic` 的 GLB 子树合并后 mesh 清单（`×N` = 桶成员数） |
| `.tmp/bt-breakdown.mjs`（`BASE=5191 OUT=bu-breakdown-after.json`）→ `.tmp/bu-breakdown-after.json` / `.log` | 生产口径渲染负载归因（基线 `.tmp/bt-breakdown-after.json`） |

### 范围 / 已知局限

- `ModelWrapper mergeStatic` 默认关闭，只给 12 处静态 GLB 调用点开启（展示馆 5 展品 + MyScifi 4 + G9/G10 3）。**不碰**：`BaseModel` 的 22 件外部模型（LOD 双版本 `syncMaterials` 按材质名对齐、`applyIndustrialSmelterDetail` 按 mesh 名查调色板，且多数材质数≈mesh 数）；`worker.glb`（SkinnedMesh）；箭体 271 mesh（`RocketBody`）；`lunarBaseModels.tsx` 的矿机 / 钻机 / 储运站（有建好 / 生长状态与斗轮 `useFrame`）。
- 合并后每个材质桶是一个整包，失去小件级视锥剔除；本次合并的多为中近景小件，实测 prod `triangles` 与 `shadowTris` 均为 0 变化。
- `__lunaExhibits.meshes` 仅 DEV 调试钩子，数值由 20/25/19/18/24 → 3/2/3/3/4；`scripts/visual/check-luna-exhibits.mjs` 只断言 `> 0` 与材质名齐全，仍 PASS；`docs/showcase/README.md` 与本文档更早章节里的历史网格数描述未改（属当时记录）。
- 帧率在 RTX 5060 仍被 120 Hz rAF 封顶，收益体现为 draw call、可见 mesh 数与 WebGL 几何对象数。
- 后续候选：`luna-mining-district` 的 Models 组（矿机 ×4 / 钻机 ×2 / 储运站：静态外壳与动态件拆分后按桶合并）；`luna-base-external/direct` 47 mesh（未细分）；`swing-arm` 5 臂的 3 个静态件可共享材质实例（不改 draw call）；箭体 271 mesh 多为不同材质，收益未知。
---

## 登舰点渲染热点收尾 · 阶段 BV：座舱内景按状态隐藏 + 连廊 / 灯柱 / 矿机 / 钻机 / 储运站 / 闸门 / 导引灯分桶合并（生产 calls 871 → 700，−19.6%）（2026-12-21）

**起因**：BU 把静态 GLB 按材质分桶后，登舰点第一人称视角仍有 871 次 draw call。BV-1 踏勘（生产口径 `.tmp/bu-breakdown-after.json` 与 dev 子树统计 `.tmp/bv-survey*.json`）显示剩下的批次大头是「纯代码原生模型」与「座舱内景」：`CockpitCabin` 的 135 个内联材质小件在月面 / 登舰 / 火箭等**所有状态**每帧都在画（只是被箭体外壳挡住），`luna-mining-district` 118 mesh、`luna-base-external` 里的 3 条连廊（各 4 mesh）与 8 根灯柱（各 4 mesh）、`pad-guide-lights`（8 个光斑各自独立材质）、`uhires-archive-gate`（6 mesh）。本阶段逐项做「静态件按材质 / 分桶合并 + 动态件保留」与「不可见状态不画」（BV-2），再复测、门禁、文档（BV-3）。

**BV-1 归因（BU 后基线，生产 `calls 871` / 可见 mesh 790）**：

| 对象 | mesh / 材质 | 结论 |
|---|---|---|
| `CockpitCabin`（`src/three/rocket/CockpitCabin.tsx`） | **135** mesh / 133 内联材质（`(scene-root)` 4,182 tris） | 座舱内景：左右镜像 33+33、加强筋 8×2 等；全部 `raycast={() => null}`、全部不投影；组件内有 2 盏 pointLight。**仅在 `ROCKET_COCKPIT / ROCKET_APPROACH` 可见**，其余状态被箭体外壳完全遮住却每帧绘制 |
| `luna-mining-district`（`src/three/models/lunarBaseModels.tsx` · `earthIndustryCivic.tsx`） | **118** mesh / 12,448 tris | 矿机 `He3Excavator` 完工 **28** mesh / 28 材质、闲置 9；`IceDrill` 完工 16 / 闲置 7；`StorageDepot` 完工 **31** mesh / 31 材质；`RegolithPrinter` 12；运矿车 ×3 各 15（BT 已合并，不动） |
| `luna-base-external` 中的连廊 / 灯柱（`src/three/lunaBaseProps.tsx`） | 连廊 3×4 = 12；灯柱 8×4 = 32 | 连廊 = 管 + 环箍 + 舷窗发光条；灯柱 = 杆 + 悬臂 + 灯头 + 柱顶航灯，每根都是 4 个内联材质 mesh |
| `pad-guide-lights`（`src/three/LunaLandingPad.tsx`） | 9 mesh / 9 材质 | 8 个导引光斑各 1 个独立 `meshBasicMaterial` + 1 个环 |
| `uhires-archive-gate`（`src/three/LunaHighArchive.tsx`） | 6 mesh / 6 材质 | 两立柱 + 横梁 + 3 条发光条各自内联材质 |

**BV-2 改动**：

| # | 文件 | 内容 |
|---|---|---|
| 1 | `src/three/rocket/CockpitCabin.tsx` | 新增 `body` ref 包住全部内景几何（初始 `visible={false}`）；组件内 `useFrame` 读 `useGame.getState().gameState`（不订阅 store、切换帧不重渲染），仅 `ROCKET_COCKPIT / ROCKET_APPROACH` 时 `node.visible = true`。**两盏 pointLight 留在外层常驻**（three 的灯光收集走 `traverseVisible`，灯数变化会触发全场材质重编译——§257 教训）。单独启用时 dev 登舰点 calls 885 → **729**（−156，−135 可见 mesh），COCKPIT 时内景照常恢复 |
| 2 | `src/three/lunaBaseProps.tsx` | 删除旧 `Corridor` / `LightPole`，新增 `corridorParts(from,to,radius)` + `Corridors`（3 条连廊 → 管 `#5a6a78` / 环箍 `#39454f` / 舷窗发光条 additive 共 **3 mesh**，世界变换烘焙进几何）与 `LightPoles`（8 根灯柱 → 杆 + 灯头 + 柱顶航灯 **3 mesh**；灯头 / 航灯亮度随时间与月夜系数 `lunaNightFactor` 脉动；前 4 根各挂 1 盏 pointLight `#ffd9a0`，强度 `0 → night*10` 缓动，距离 30） |
| 3 | `src/three/LunaBaseExternal.tsx` | 改为 `<Corridors list={LUNA_LANDMARKS.corridors} radius={0.85} windowColor="#7fe9ff" />` 与 `<LightPoles poles={LUNA_LANDMARKS.lightPoles} lit={4} />`，re-export 同步 |
| 4 | `src/three/LunaHighArchive.tsx` | `ArchiveGate`：两根立柱 + 横梁 → `mergedBoxes` 1 mesh（castShadow）；2 竖 + 1 横发光条 → `mergedBoxes` 1 mesh → **6 → 2 mesh** |
| 5 | `src/three/LunaLandingPad.tsx` | `PadGuideLights`：8 个 `PlaneGeometry(4.6,4.6)` 逐个 `rotateX(-π/2) + translate(贴地高度 + GUIDE_Y)` 后 `mergeGeometries` 为 1 个几何 / 1 个材质 → **9 → 2 mesh** |
| 6 | `src/three/models/greebleArmor.tsx` | 把 `ArmorSkin` 的 useMemo 体抽出为纯函数 `armorSkinParts(opts) → { armor, warn, glow }` 并导出 `ArmorSkinOpts`；`ArmorSkin` 行为不变（内部改为调用它）——供储运站跨罐合并装甲桶复用 |
| 7 | `src/three/models/Greebles.tsx` | 再导出 `armorSkinParts` 与 `ArmorSkinOpts` 类型 |
| 8 | `src/three/models/earthIndustryCivic.tsx` | `StorageDepot` 重写：模块级 `getDepotGeos(done)` + `depotPlace / depotBucket`；底座滑橇 / 支架 / 端盖 → `steelDark` 桶，3 罐体 → `tanks` 桶，管线 → `pipes` 桶，3×`armorSkinParts`（seed `600 + i*83`）装甲板 / 警示板 / 发光板跨罐合并，环带 + 顶部警示块 → `warnRings` 桶，灯带 → `lampStrips` 桶；保留 3 只 `BlinkDot`。完工 **31 → 约 12 mesh**，未完工 12 → 3 |
| 9 | `src/three/models/lunarBaseModels.tsx` | `He3Excavator` 重写：模块级 `EXCAVATOR_WHEEL`（轮环 torus / 橙警示环 / 12 齿 + 6 辐 `mergedBoxes` / 轮毂）+ `getExcavatorGeos(done)` 桶：`armor` 机身、`seam` 环缝、`warn` 机身警示条 + 座舱帽、`windowWarm` 3 窗、`windowCool` 2 窗、`crawler` 履带箱 ×2 + 完工时 8 钢轮；**保留 `<group ref={wheelRef}>` 与 `useFrame`（完工后斗轮自转 0.55 rad/s）**，`TrussBeam / 皮带 / 驾驶舱 / AntennaMast / BlinkDot` 原样；完工 **28 → 17 mesh**，闲置 9 → 8。`IceDrill` 重写：模块级 `DRILL_ICE_SPHERE`（冰晶球）+ `getDrillGeos(done)` 桶：`base` 底座、`steel` 3 脚 + 井架横撑、`column` 钻柱、`rings` 3 节环、`warnBar`、`pipe` 两段折线管、`wellhead` 井口环；完工 **16 → 9 mesh**，闲置 7 → 5。静态件 `raycast={() => null}` |

**验收**

**① 同机位截图 + 场景计数（生产口径对照：`.tmp/bv-shots.mjs`，`TAG=before BASE=:5191`（BU 生产 dist）→ `TAG=after-prod BASE=:5191`（BV 生产 dist）；dev 复跑 `TAG=after` 交叉核对）**

| 机位 | `render.calls` before → after | 可见 mesh before → after |
|---|---|---|
| **stand 登舰点**（[4.5,17.8]→[8,9.5]） | **872 → 679（−193，−22.1%）** | 791 → **566**（−225） |
| padfront 发射台正面 | 823 → 658（−165，−20.0%） | 790 → 565 |
| pole 灯柱近景 | 535 → 485（−50） | 788 → 563 |
| corridor 连廊 | 411 → 400（−11） | 789 → 564 |
| storage 储运站 | 419 → 380（−39） | 760 → 539 |
| excavator 矿机 | 384 → 357（−27） | 761 → 540 |
| gate 档案馆闸门 | 342 → 334（−8） | 787 → 562 |
| printer 打印机位 | 283 → 280（−3） | 760 → 539 |
| drill 钻机 | 227 → 225（−2） | 760 → 539 |

| 命名子树（探针统计，不做视锥剔除） | before | after |
|---|---|---|
| `luna-mining-district` | 149 mesh / 139 材质 | **106 mesh / 96 材质**（−43 / −43） |
| `uhires-archive-gate` | 6 mesh / 6 材质 | **2 mesh / 2 材质** |
| `pad-guide-lights` | 9 mesh / 9 材质 | **2 mesh / 2 材质** |
| `luna-corridors` | （旧 `Corridor` ×3 = 12 mesh） | **3 mesh / 3 材质** |
| `luna-light-poles` | （旧 `LightPole` ×8 = 32 mesh） | **3 mesh / 3 材质**（+4 盏 pointLight） |

> dev 复跑（`:5190`，`TAG=after`）：stand calls 678 / visibleMeshes 565 / triangles 1,087,426，与生产 679 / 566 一致。矿机 / 钻机 / 储运站等机位 calls 降幅小于登舰点，是因为中景机位下这些模型大多在阴影视锥里只投 1 次、本体多数被视锥剔除；收益集中在「全基地都在画」的常驻件（座舱、连廊、灯柱、导引灯）。

**② 生产口径（`BASE=:5191 OUT=bv-breakdown-after.json node .tmp/bt-breakdown.mjs` → `.tmp/bv-breakdown-after.json` / `.log`；before = BU 基线 `.tmp/bu-breakdown-after.json`，同机位同等待时长，120 帧）**：

| 指标 | BU 后（before） | BV 后 | 变化 |
|---|---|---|---|
| `gl.info.render.calls` | 871 | **700** | **−171（−19.6%）** |
| `gl.info.render.triangles` | 1,090,338 | 1,089,954 | −384（−0.04%） |
| 可见 mesh 总数 | 790 | **567** | −223（−28.2%） |
| 可见静态几何 tris | 885,016 | 881,170 | −3,846（−0.4%，窗带 / 环缝等小件改合并后的盒数差） |
| shadowTris | 434,584 | 434,728 | +144（+0.03%，合并桶的阴影包围体略大） |
| `gl.info.memory.geometries` / `textures` | 535 / 173 | **377** / 171 | −158 / −2 |
| 页面错误 | 0 | 0 | — |

> BS → BT → BU → BV 四段累计（生产口径，登舰点）：calls 1183 → 1089 → 871 → **700（−40.8%）**，可见 mesh 1127 → 987 → 790 → **567（−49.7%）**，`render.triangles` 2,237,352 → 1,090,338 → 1,090,338 → 1,089,954，内存几何对象 750 → 684 → 535 → **377**。帧耗时在 RTX 5060 上仍被 120 Hz rAF 封顶，不据此报收益。

**③ 观感对照（`screenshots/bv-verify-1/`，9 组机位：`stand / excavator / storage / printer / drill / corridor / pole / gate / padfront`；`before-*` = BU 生产 dist，`after-prod-*` = BV 生产 dist，`after-*` = dev）**：

- `.tmp/bv-diff-prod.mjs`（生产 to 生产，sharp 逐像素）：`drill` 0.03%、`gate` 0.07%、`pole` 0.09%、`printer` 0.09%、`stand` 0.94%（大差异 0.50%）、`storage` 1.64%、`corridor` 3.28%（大差异 0.00%）、`excavator` 4.80%（大差异 0.38%）、`padfront` 6.73%（大差异 0.11%）。
- 大差异像素来自场景动态而非合并差异：矿机斗轮 `useFrame` 持续自转（0.55 rad/s），两张截图间隔约 20 s、相位不同；导引灯 / 灯柱 / 航灯呼吸脉动；`stand` 远景里自转中的第二台矿机。逐张目视：登舰点双图一致，连廊 / 灯柱 / 矿机 / 储运站 / 闸门几何、涂装、发光条位置与 before 一致，无缺件、无错位。
- `scripts/visual/check-luna-exhibits.mjs`：**5/5 PASS**（0 error；展品 onReady、网格 / 材质名、碰撞 blocked 1 / away 0、传送探针）。

**门禁**：`npm run build` ✓（5.74 s）· `npx eslint src` **0 error / 78 warning**（基线 80，−2 来自删掉未用 import）· `npx vitest run` **41 文件 527 通过** · `check-luna-exhibits.mjs` **5/5 PASS**。

### 数据 / 脚本

| 路径 | 内容 |
|---|---|
| `.tmp/bv-survey.mjs` · `bv-survey2.mjs`（→ 同名 `.json` / `.log`） | BV-1 归因：登舰点按命名祖先分桶 / 采矿场各 Rig、储运站、钻机、打印机逐实例 mesh 与材质计数 |
| `.tmp/bv-probe.mjs` → `.tmp/bv-probe.log` | dev 探针：登舰点 calls / tris / visibleMeshes，并依次切 `ROCKET_COCKPIT → ROCKET_APPROACH → ROCKET_DOCKING → FPS_ACTIVE` 验证座舱内景显隐与 program 数稳定（139 / 137，0 error） |
| `.tmp/bv-shots.mjs`（`TAG=before|after|after-prod`，`BASE` 可指 :5191）→ `.tmp/bv-shots-{before,after,after-prod}.log/.json` · `screenshots/bv-verify-1/` | 9 机位截图 + calls / triangles / visibleMeshes / 命名子树计数 |
| `.tmp/bv-diff.mjs` · `.tmp/bv-diff-prod.mjs` | before / after 截图逐像素差异（sharp，阈值 >24 / >120） |
| `.tmp/bt-breakdown.mjs`（`BASE=:5191 OUT=bv-breakdown-after.json`）→ `.tmp/bv-breakdown-after.json` / `.log` | 生产口径渲染负载归因（before = `.tmp/bu-breakdown-after.json`） |

### 范围 / 已知局限

- **未做**：`RegolithPrinter`（仅 1 实例，预计 −1~2 mesh）、`MiningHauler` 6 只轮子（可 InstancedMesh）、`luna-surface-cloak` 46 mesh（已细分：`LunaScatter` / `LunaTerrain` / `FacilityMarkers` 等，属地形类）、`luna-cargo-depot` 15、`player-body` 10——留作后续候选。
- 重写后的矿机 / 钻机 / 储运站静态件加 `raycast={() => null}`（与 BU 的 GLB 合并件一致）；`check-luna-exhibits.mjs` 的碰撞走独立圆形碰撞注册，不受影响；若后续有 e2e 依赖射线命中这些模型需复核。
- 外观三处极小统一：矿机座舱帽警示条 opacity 0.45 → 0.5、储运站顶部警示块 0.55 → 0.6、闸门横发光条 0.7 → 0.75（合并后同桶取统一值；逐像素对照未见可见差异）。
- 旧导出 `Corridor` / `LightPole` 已从 `lunaBaseProps.tsx`、`LunaBaseExternal.tsx` 移除（全仓 grep 无其他引用）。
- `gate` 机位 `render.triangles` 在 before / after 间差 2M+，原因是高模展品异步加载完成时刻不同（dev 复跑时 after 侧反而更小），属加载时机差，不作为对照指标；生产 to 生产的 `bt-breakdown` 口径（同等待时长）`triangles` 仅差 −384。
- 帧率在 RTX 5060 仍被 120 Hz rAF 封顶，收益体现为 draw call、可见 mesh 数与 WebGL 几何对象数。
- 后续候选：`luna-surface-cloak` 中 `LunaScatter` 之外的常驻小件；`luna-cargo-depot` 15 mesh；`player-body` 10 mesh；`MiningHauler` 轮组实例化；箭体 271 mesh 多为不同材质，收益未知。
---

## 登舰点渲染热点续 · 阶段 BW：展品圆台 / 档案馆展台 / 宇航服 / 运矿车轮组 / 物资堆场液位柱 / 环道亮线 / 低温排气口合并与实例化（生产 calls 679 → 581，−14.4%）（2026-12-21）

**起因**：BV 把座舱内景改为按状态隐藏、连廊 / 灯柱 / 矿机 / 钻机 / 储运站 / 闸门 / 导引灯分桶合并后，登舰点第一人称仍有 679 次 draw call。BW-1 踏勘（生产归因 `.tmp/bv-breakdown-after.json` + dev 子树统计 `.tmp/bw-survey.log` / `.tmp/bw-cloak.log`）显示剩余热点集中在「每实例各自 3~15 个内联材质小件」的常驻件：档案馆展台 7 座各 4 mesh（底座 + 发光环 + 编号灯 + 闪烁信标 = 28）、展示馆展品圆台 5 座各 3 mesh（台体 + 外环 + 内环 = 15）、第一人称宇航服身体 10 mesh、两台运矿车各 6 只独立轮子（30 mesh）、物资堆场 3 根液位柱各 1 mesh、环道 2 条边线各自 1 mesh、发射台 2 个低温排气口各 2 mesh。本阶段逐项做「静态件按材质 / 分桶合并、同类件 InstancedMesh、动态件保留」」（BW-2），再复测、门禁、文档（BW-3）。

**BW-1 归因（BV 后基线，生产 `calls 679` / 可见 mesh 566 / 几何对象 370）**：

| 对象 | mesh / 材质 | 结论 |
|---|---|---|
| `luna-high-archive`（`src/three/LunaHighArchive.tsx`） | **38** mesh / 38 材质 | 7 座展台每座 4 mesh：`CylinderGeometry` 底座 24 段（castShadow）、`RingGeometry` 发光环（additive 0.62）、编号方灯（`index+1` 个 `0.12×0.12×0.03` 小方块，additive 0.9）、`BlinkDot` 闪烁信标（8 材质的共享组件但每实例 1 mesh）|
| `luna-gallery-exhibits`（`src/three/LunaGalleryExhibits.tsx`） | **30** mesh / 30 材质 | 5 座 `ExhibitPad` 每座 3 mesh：台体 40 段圆柱（castShadow）+ 主题色外环（`brightColor(accent, 0.72)` additive 0.42）+ 暗色内环；5 件展品 GLB 合计 15 mesh 另计 |
| `player-body`（`src/three/PlayerBody.tsx`） | **10** mesh / 10 材质 | 骨盆 + 双臂 + 双腿（4 capsule）+ 双肩 + 双靴（4 capsule/box）各 1 mesh / 1 内联材质 + 胸前发光条 1 |
| `mining-hauler`（`src/three/models/MiningHauler.tsx`，2 辆） | **30** mesh / 20 材质 | 单车 8 静态合并件 + **6 只独立轮子**（同一 `CylinderGeometry` + 同一胎材质，每帧各自改 `rotation`） |
| `luna-cargo-depot`（`src/three/rocket/LunaCargoDepot.tsx`） | **15** mesh / 10 材质 | 3 根 He3 液位柱各 1 个 `BoxGeometry` mesh，共用发光材质，随 `he3Fill` 等比缩放 |
| `luna-ring-road`（`src/three/LunaRingRoad.tsx`） | **4** mesh / 4 材质 | 路面 / 标线外，内、外两条边线各 1 个 ribbon mesh（同 `buildRibbonGeometry`、同发光琥珀材质） |
| `launch-cryo-vent`（`src/three/rocket/LaunchCryoVent.tsx`） | **4** mesh / 4 材质 | 2 个根部排气口各 1 `<group>`（钢座圆柱 + 冷光口沿圆柱） |

**BW-2 改动**：

| # | 文件 | 内容 |
|---|---|---|
| 1 | `src/three/LunaHighArchive.tsx` | 新增模块级缓存 `getPlinthGeos()`：把 7 座展台烘焙到档案馆局部坐标（`y = walkGroundLuna(x, z)`）——底座 7 个 `CylinderGeometry(PLINTH_R*0.94, PLINTH_R, PLINTH_H, 24)` 平移 `(x, y+PLINTH_H/2, z)` 合成 1 桶；发光环 7 个 `RingGeometry(PLINTH_R*0.82, PLINTH_R*0.98, 48).rotateX(-π/2)` 平移 `y+PLINTH_H+0.012` 合成 1 桶；编号灯 `i+1` 个 `BoxGeometry(0.12,0.12,0.03)` 平移 `(x-1.2+i*0.34, y+PLINTH_H*0.55, z+PLINTH_R*0.9)` 合成 1 桶；闪烁信标 7 个 `SphereGeometry(0.07,8,8)` 平移 `(x, y+PLINTH_H+0.35, z+PLINTH_R*0.9)` 合成 1 桶。新增 `ArchivePlinths` 组件（`<group name="uhires-archive-plinths">` 4 个 mesh：底座 castShadow/receiveShadow、发光环 additive、编号灯 additive、信标；信标材质以 ref + `useFrame` 复刻 `BlinkDot` 的 `opacity = 0.25 + 0.75*(0.5+0.5·sin(t·2.4))`）。`Exhibit` 精简为只保留定位 `<group>` + 高 / 低模（去掉 `index` prop）；默认导出改为 `<group name="luna-high-archive"><ArchiveFloor/><ArchiveGate/><ArchivePlinths/>…</group>`。**38 → 14 mesh**（floor 1 + gate 2 + plinths 4 + 7 件展品各 1）|
| 2 | `src/three/LunaGalleryExhibits.tsx` | 删除 `ExhibitPad`，新增模块级缓存 `getPadGeos()`：5 座台体 `CylinderGeometry(r, r*1.06, pad.height, 40, 1)` 平移 `(x, pad.top - pad.height/2, z)` 合成 1 桶（castShadow + receiveShadow）；内环 5 个 `RingGeometry(r*0.34, r*0.37, 40).rotateX(-π/2)` 平移 `pad.top+0.012` 合成 1 桶；外环 5 个 `RingGeometry(max(r*0.72, r-0.52), r-0.12, 64).rotateX(-π/2)` 平移 `pad.top+0.014` 各 1 mesh（主题色不同，颜色为 `brightColor(spec.accent, 0.72)` 的 `THREE.Color`）。新增 `ExhibitPads` 组件（`<group name="exhibit-pads">` base + 5 条外环 + seam = **7 mesh**）。`GalleryExhibit` 去掉 `<ExhibitPad>`，仍保留 `measurePad`（pointLight 与 `ModelWrapper` 的 `yOverride` 继续用 `pad.top`）。`luna-gallery-exhibits` **30 → 22 mesh**（exhibit-pads 7 + 展品 GLB 15）|
| 3 | `src/three/PlayerBody.tsx` | 新增 `capsule(radius, length, capSeg, radialSeg, p, rz)` / `box(s, p)` / `mergeBucket` / 模块缓存 `getBodyGeos()`：suit 桶 = 骨盆 `capsule(0.19,0.42,6,12,[0,0.92,0])` + 双臂 `capsule(0.062,0.42,4,8,[±0.25,0.9,0], ∓0.08)` + 双腿 `capsule(0.082,0.5,4,8,[±0.105,0.42,0])`；dark 桶 = 双肩 `capsule(0.075,0.16,4,8,[±0.19,1.14,0], ∓0.35)` + 双靴 `box([0.16,0.16,0.28],[±0.105,0.08,-0.03])`；accent = 胸前条 `box([0.22,0.045,0.02],[0,1.03,-0.185])`。组件内 3 个 mesh：suit（castShadow，`SUIT` roughness 0.73 / metalness 0.15）、dark（castShadow，`SUIT_DARK` 0.85 / 0.075）、accent（不投影，`ACCENT` emissive 0.25 / roughness 0.5）。**10 → 3 mesh**（材质数值取原各部中值统一，见局限）|
| 4 | `src/three/models/MiningHauler.tsx` | 六轮改 `<instancedMesh ref={wheelRef} args={[wheelGeo, wheelMat, 6]} castShadow raycast={noRay} />`：`WHEEL_X = [-1.18, 1.18]`、`WHEEL_Y = 0.75`、`WHEEL_Z` 三排；`writeWheels = useCallback(...)` 遍历 `row / side` 写 `dummy.position / rotation(a, 0, π/2) / updateMatrix → setMatrixAt(row*2+side)`（与原 `Euler(angle, 0, π/2, 'XYZ')` 等价），`instanceMatrix.needsUpdate = true`；`useLayoutEffect([writeWheels])` 挂载即写初始矩阵并 `computeBoundingSphere()`（实例分散在 ±1.18 / 三排 ±1.65，不预先算会被首帧按单位几何半径误剔除）；`useFrame` 在 `rolling` 时累加 `wheelAngle` 并 `writeWheels()`。车轮几何 / 胎材质与生命周期 dispose 原样。单车 **15 → 10 mesh**，两辆 **30 → 20 mesh** |
| 5 | `src/three/rocket/LunaCargoDepot.tsx` | `getDepotGeos().liquid` 由单个 `BoxGeometry(0.05, 0.6, 0.012)` 改为 `mergeBucket(TANK_X.map(x => new THREE.BoxGeometry(0.05, 0.6, 0.012).translate(x, 0, 0)))`；JSX 三根液位柱合成 1 个 `<mesh geometry={geos.liquid} material={mats.glow} position={[0, TANK_ORIGIN[1]+0.28+0.3*he3Fill, TANK_ORIGIN[2]+0.268]} scale={[1, Math.max(0.06, he3Fill), 1]} raycast={noRay} />`（缩放仍随 `he3Fill`，三柱同步不变形）。**15 → 13 mesh**（液位柱 3 → 1）|
| 6 | `src/three/LunaRingRoad.tsx` | `edgeIn` / `edgeOut` 两个 `useMemo` 合并为 `edge`：两条 `buildRibbonGeometry(CENTERLINE, heightAt, { halfWidth: 0.09, offset: ±(HALF-0.3), yOffset: 0.105, closed: true, maxSeg: 2 })` 经 `mergeGeometries([a, b], false)` 合成 1 个几何（成功后 dispose 原件，失败回退 `a`）；材质不变（`brightColor('#ffb44a', 1.15)` opacity 0.5 depthWrite false polygonOffset −4）。**4 → 3 mesh** |
| 7 | `src/three/rocket/LaunchCryoVent.tsx` | 新增模块级缓存 `getVentGeos()`：对 `VENTS.slice(0, 2)`（`ry = −0.8 / 0.6`）——钢座 `CylinderGeometry(0.06, 0.08, 0.28, 8).rotateY(ry).translate(x, y, z)` 合成 `body`；冷光口沿 `CylinderGeometry(0.052, 0.052, 0.03, 8).translate(0, 0.16, 0).rotateY(ry).translate(x, y, z)` 合成 `cap`（等价于原 `<group position={p} rotation={[0, ry, 0]}>` 加子件位移）。JSX 换成 2 个 mesh（`#3c4b55` m0.7 / r0.38 标准材质；`#9edcff` 0.55 basic toneMapped false）。**4 → 2 mesh** |

> 合并前先用 `.tmp/bw-geo-test.mjs` 逐一验证各桶几何的 index / 属性签名一致（Capsule+Box、Cylinder+Ring+Box+Sphere、Cylinder×2、Cylinder+Ring×2 均可 `mergeGeometries`）；`npx tsc -b` 曾报 `LunaGalleryExhibits.tsx` 一条 `Color` 不能赋给 `string`，已把 `rings[].color` 定为 `THREE.Color`、key 改索引；`MiningHauler` 的 `writeWheels` 改 `useCallback` 后 eslint 回到 0 error / 78 warning（基线持平）。

**验收**

**① 同机位截图 + 场景计数（生产口径对照：`.tmp/bw-shots.mjs`，`TAG=before BASE=:5191`（BV 生产 dist）→ `TAG=after-prod BASE=:5191`（BW 生产 dist）；dev 复跑 `TAG=after` 交叉核对）**

| 机位 | `render.calls` before → after | 可见 mesh before → after | 几何对象 before → after |
|---|---|---|---|
| **stand 登舰点**（[4.5,17.8]→[8,9.5]） | **679 → 581（−98，−14.4%）** | 566 → **512**（−54） | 370 → **330**（−40） |
| padfront 发射台正面 | 662 → 564（−98，−14.8%） | 566 → 512 | 370 → 330 |
| legs 低头看自身（宇航服） | 352 → 329（−23） | 565 → 511 | 371 → 331 |
| ex-beacon 导航信标展品 | 410 → 379（−31） | 542 → 512 | 421 → 401 |
| ex-hab 居住舱展品 | 283 → 256（−27） | 563 → 509 | 441 → 414 |
| ex-tank 储罐展品 | 435 → 391（−44） | 564 → 510 | 510 → 477 |
| gate 档案馆闸门 | 334 → 258（−76，−22.8%） | 562 → 508 | 529 → 481 |
| plinth 档案馆展台近景 | 308 → 250（−58，−18.8%） | 563 → 509 | 529 → 481 |
| ring 环道 / 基地远景 | 493 → 400（−93，−18.9%） | 564 → 510 | 530 → 482 |
| hauler 运矿车动态机位（跟随最靠前的一台） | 816 → 763（−53） | 539 → 509 | 565 → 538 |

| 命名子树（生产 dist 探针统计，不做视锥剔除） | before | after | 说明 |
|---|---|---|---|
| `luna-high-archive` | 38 mesh / 38 材质 / 159,546 tris | **14 mesh / 14 材质 / 159,546 tris** | 展台 28 → 4，三角面数完全相同 |
| └ `uhires-archive-plinths` | （旧 7 座展台 ×4 = 28 mesh） | **4 mesh / 4 材质 / 2,464 tris** | 2,464 = 旧 7 座底座 + 环 + 编号灯 + 信标三角数之和（逐类核算一致） |
| └ `uhires-archive-u01 / u04 / u07` | 各 5 mesh（展台 4 + 展品 1），22,668 / 22,836 / 30,140 tris | **各 1 mesh**，22,352 / 22,484 / 29,752 tris | 差值 316 / 352 / 388 = 各座展台的 底座 96 + 发光环 96 + 编号灯 n×12（n=1/4/7）+ 信标 112 tris 之和；展品本体三角数不变 |
| `luna-gallery-exhibits` | 30 mesh / 30 材质 / 47,572 tris | **22 mesh / 22 材质 / 47,572 tris** | 三角面数完全相同 |
| └ `exhibit-pads` | （旧 5 座 `ExhibitPad` ×3 = 15 mesh） | **7 mesh / 7 材质 / 1,840 tris** | 原 15 → 7 |
| `mining-hauler`（2 辆） | 30 mesh / 20 材质 / 2,756 tris，投影件 22 | **20 mesh / 20 材质 / 2,756 tris**，投影件 12 | 每辆 6 轮 → 1 InstancedMesh（实例 6） |
| `player-body` | 10 mesh / 10 材质 / 1,212 tris | **3 mesh / 3 材质 / 1,212 tris** | 三角面数完全相同 |
| `luna-cargo-depot` | 15 mesh / 10 材质 / 4,460 tris | **13 mesh / 10 材质 / 4,460 tris** | 液位柱 3 → 1 |
| `luna-ring-road` | 4 mesh / 4 材质 / 3,664 tris | **3 mesh / 3 材质 / 3,664 tris** | 三角面数完全相同 |
| `launch-cryo-vent` | 4 mesh / 4 材质 / 128 tris | **2 mesh / 2 材质 / 128 tris** | 三角面数完全相同 |
| `luna-mining-district` | 106 mesh / 96 材质 / 15,348 tris | **96 mesh / 96 材质 / 15,348 tris** | −10 来自两台运矿车轮组实例化 |

> dev 复跑（`:5190`，`TAG=after`）：stand calls 580 / visibleMeshes 511 / geometries 332 / 页面 0 error，与生产 581 / 512 / 330 一致；`.tmp/bw-probe.mjs`（dev → 最终生产两轮）显示 `exhibit-pads` 7 mesh、`uhires-archive-plinths` 4 mesh、`mining-hauler` 20 mesh（inst 2）、`player-body` 3 mesh、`luna-ring-road` 3 mesh、`launch-cryo-vent` 2 mesh、`luna-cargo-depot` 13 mesh；`window.__lunaExhibits` 5 件展品全部 onReady（nav-beacon 3 / docking-collar 2 / engine-nozzle 3 / he3-cryo-tank 3 / habitat-module 4）。

**② 观感对照（`screenshots/bw-verify-1/`，10 组机位：`stand / padfront / legs / ex-beacon / ex-hab / ex-tank / gate / plinth / ring / hauler`；`before-*` = BV 生产 dist，`after-prod-*` = BW 生产 dist，`after-*` = dev）**：

- `.tmp/bw-diff-prod.mjs`（生产 to 生产，sharp 逐像素，阈值 >24 / >120）：`legs` 0.00%、`ex-hab` 0.02%、`padfront` 0.04%、`ex-tank` 0.05%、`gate` 0.05%、`plinth` 0.05%、`ring` 0.05%、`stand` 0.14%、`ex-beacon` 0.54%（大差异 0.18%）、`hauler` 6.39%（大差异 1.98%）。
- 大差异来源均为场景动态 / 机位差而非合并差异：`ex-beacon` 为信标闪烁相位（`sin(t·2.4)`，before 与 after 两轮相隔约 20 分钟，截图时刻相位不同）；`hauler` 机位是「跟随最靠前一台运矿车」动态定位，两张截图车轮自转相位与相机相对位置略有差异（车体世界坐标 64,79.4 vs 64,79.2），其余场景整体差 ~1~2 px 造成边缘像素差。逐张目视：展台底座 / 发光环 / 编号灯 / 信标位置与 before 一致；展品圆台台体、主题色外环、暗色内环一致；低头可见自身宇航服（深色靴子 + 躯干轮廓 + 投影）；运矿车六轮仍是六只独立可见轮子、位置正确、按行排列；环道内 / 外琥珀亮线连续无断口；低温排气口钢座与冷光口沿仍在。
- `scripts/visual/check-luna-exhibits.mjs`：**5/5 PASS**（0 error；展品 onReady、网格 / 材质名齐全、碰撞 blocked 1 / away 0、传送探针）。

**门禁**：`npm run build` ✓（9.79 s 首次 / 4.6 s 复建）· `npx eslint src` **0 error / 78 warning**（与基线持平）· `npx vitest run` **41 文件 527 通过** · `check-luna-exhibits.mjs` **5/5 PASS** · `npx tsc -b` 0 报错。

> BS → BT → BU → BV → BW 五段累计（生产口径，登舰点）：calls 1183 → 1089 → 871 → 700 → **581（−50.9%）**，可见 mesh 1127 → 987 → 790 → 567 → **512（−54.6%）**，几何对象 750 → 684 → 535 → 377 → **330**，`render.triangles` 2,237,352 → 1,090,338（BU）→ 1,089,954（BV）→ 1,088,530（BW）（基本持平，合并未增减面数）。帧耗时在 RTX 5060 上仍被 120 Hz rAF 封顶，不据此报收益。

### 数据 / 脚本

| 路径 | 内容 |
|---|---|
| `.tmp/bw-survey.mjs` → `.tmp/bw-survey.json/.log`；`.tmp/bw-print.mjs`；`.tmp/bw-cloak.mjs` → `.tmp/bw-cloak.json/.log` | BW-1 踏勘：BV 后命名子树 mesh / 材质计数、`luna-surface-cloak` 46 个未命名 mesh 归类（4 辆 `TransportVehicle` ×11 + `Footprints` + `PadBerm`）|
| `.tmp/bw-geo-test.mjs` | 合并可行性预检：各桶 `BufferGeometry` 的 index / 属性签名比对 |
| `.tmp/bw-probe.mjs`（`BASE` 可指 :5190 / :5191）→ `.tmp/bw-probe.json` / `.log` | 登舰点分组 mesh / 材质计数 + calls / tris / geometries / textures + 页面错误 |
| `.tmp/bw-shots.mjs`（`TAG=before|after|after-prod`，`BASE` 可指 :5191）→ `.tmp/bw-shots-{before,after,after-prod}.log/.json` · `screenshots/bw-verify-1/` | 10 机位截图 + calls / triangles / visibleMeshes / geometries + 命名子树计数 |
| `.tmp/bw-diff-prod.mjs` | before / after-prod 截图逐像素差异（sharp，阈值 >24 / >120）|

### 范围 / 已知局限

- **未做**：`TransportVehicle`（4 辆 × 10 mesh：每辆 5 个静态件 + 3 个 InstancedMesh 轮组 + 头尾灯 + 车顶航灯，cloak 内合计 44 mesh）、`swing-arm-0..4`（20 mesh，各自材质 + 摆臂动画）、`hold-clamp-0..7`（16 mesh，夹钳动画）、`RegolithPrinter`——留作后续候选。
- `PlayerBody` 3 桶材质做了数值统一：原各部各自内联材质（roughness ≈ 0.70~0.78 / metalness ≈ 0.1~0.2）合并后 suit 取 0.73 / 0.15，dark 取 0.85 / 0.075，accent emissive 0.25 / roughness 0.5；`legs` 机位逐像素差 0.00% 未见可见差异。
- 合并后 `exhibit-pads` / `uhires-archive-plinths` / `launch-cryo-vent` / `luna-ring-road` 的边线几何均加 `raycast={() => null}`（与 BU/BV 合并件一致）；`check-luna-exhibits.mjs` 的展品碰撞走独立圆形碰撞注册，不受影响；`uhires-archive-u0X` 组只剩展品本体 mesh，`__highArchive` 钩子只读坐标不受影响。
- `LunaHighArchive` 闪烁信标由共享 `BlinkDot` 改为 `ArchivePlinths` 内 1 个 Instanced 合并 mesh + 材质 ref `useFrame` 复刻同一脉动公式（7 座同相，与原先各 `BlinkDot` 同 `speed 2.4` 同相一致）。
- `MiningHauler` 轮组 InstancedMesh 依赖 `useLayoutEffect` 写初始矩阵 + 手动 `computeBoundingSphere()`；如后续改车轮位置常量需同步 `WHEEL_X / WHEEL_Y / WHEEL_Z`。
- `gate` / `plinth` 机位 `render.triangles` 在 4.3M 级（高模展品 `u04` 约 1.5M tris，异步加载），前后差 ~2–3k 来自加载时刻差，不作为对照指标。
- 帧率在 RTX 5060 仍被 120 Hz rAF 封顶，收益体现为 draw call、可见 mesh 数与 WebGL 几何对象数。
- 后续候选：`TransportVehicle` 4 辆（车灯可并入静态件按材质合并，预计 −4~8 mesh / 辆）；`swing-arm` / `hold-clamp`（动画件，需逐件评估）；高模展品（进入档案馆后 `render.triangles` 4.3M，可按距离做自适应降级，收益在 GPU 侧）。
---

## 登舰点渲染热点续 · 阶段 BX：运输车队 / 勤务塔摆臂 / 台沿夹钳实例化（生产 calls 581 → 538，−7.4%）（2026-12-21）

**起因**：BW 把展台 / 展品圆台 / 宇航服 / 运矿车轮组 / 物资堆场液位柱 / 环道亮线 / 低温排气口合并与实例化后，登舰点第一人称仍有 581 次 draw call。BX-1 踏勘（dev `.tmp/bx-survey.mjs` / `.tmp/bx-deep.mjs`，`screenshots` 前基线生产 581）显示剩余「多实例同母版」热点集中在三组：4 辆 `TransportVehicle` 各自 11 mesh / 10 材质（静态 5 桶 + 头灯 + 尾灯 + 车顶航灯 + 3 个轮组 InstancedMesh，合计 44 mesh）、`swing-arm-0..4` 每根 4 mesh（臂杆 + 管线 + 端块 + 受载灯，合计 20 mesh）、`hold-clamp-0..7` 每只 2 mesh（实体 + 状态灯，合计 16 mesh）。三者都是「同一几何母版 × 多实例、各自内联材质」，正适合 InstancedMesh（属性动画按实例矩阵写入）。BX-2 改动 3 个源文件，BX-3 复测、门禁、文档。

**BX-1 归因（BW 后基线，生产 `calls 581` / 可见 mesh 512 / 几何对象 330 / 可见材质 478）**：

| 对象 | 改前 mesh / 材质 | 结论 |
|---|---|---|
| `TransportVehicle` ×4（`src/three/TransportVehicle.tsx`，挂在 `luna-surface-cloak` 裸名下） | **44** mesh / 40 材质（含 12 个轮组 InstancedMesh） | 每辆车单独建 5 个静态材质桶（dark / steel / warn / snow / glass）+ 头灯 + 尾灯 + 车顶航灯 + 胎 / 毂 / 轮芯 3 个 InstancedMesh（各 8 实例）+ 1 个 `DustTrail` Points（26 粒）|
| `swing-arm-0..4`（`src/three/LunarRocket.tsx`） | **20** mesh / 20 材质 | 每根 4 mesh：臂杆 box `[1.6,0.09,0.14]`、管线 cylinder、端块 box 0.12³、受载灯 box `[0.09,0.06,0.08]`（opacity `0.8(1−k)`）；动画 `rotation.y = −1.16k`（按根错峰 0.04 s）|
| `hold-clamp-0..7`（`src/three/LunarRocket.tsx`） | **16** mesh / 16 材质 | 每只 2 mesh：合并实体 `getHoldClampGeo()`（24 tris，steelMid）+ 状态灯 box `[0.06,0.045,0.06]`（暖橙 `#ffb066` ↔ 青绿 `#7cffb2`，opacity `clampHeld ? 0.9 : 0.75(1−clampK)+0.08`）；动画 y / ry / scale.y |
| 材质实例冗余（`.tmp/bx-survey.log`） | `MeshStandardMaterial|46545f` 21 实例、`2e3a44` 20、`MeshBasicMaterial|ffb066` 15、`ff6a1a` 13 | 主要来自 4 辆车与摆臂 / 夹钳的内联材质，实例化后同步消除 |

**BX-2 改动**：

| # | 文件 | 内容 |
|---|---|---|
| 1 | `src/three/TransportVehicle.tsx` | 整体重写为车队组件 `TransportFleet`（具名导出）+ 兼容单实例默认导出 `TransportVehicle(props)`（`useMemo(() => [props]) → <TransportFleet/>`）；导出 `TransportVehicleProps` / `TransportFleetProps`。`TransportFleet` 逐车解析配置 `{ track, path, pathSpeed 3.6, radius 4, speed 0.3, scale 0.6, phase 0, color '#ffd9a0' }` + `buildTrack(path)` 弧长表，按原算法在 `writeFleet(elapsed, dt)`（`useCallback`）里算 x / z / heading / travel 与 `heightAt` 贴地：`car` Object3D → `bases[i]` 与 7 个静态桶 `setMatrixAt(i, car.matrix)`；8 轮 `wheel` Object3D → `mat.multiplyMatrices(car.matrix, wheel.matrix)` → tire / rim / hub `setMatrixAt(i*8+w)`（3 个 InstancedMesh count `n*8`，`castShadow`）。JSX：`<group name="transport-fleet">` 下 10 个 `instancedMesh`（dark / steel / warn / snow / glass / head / tail 7 个 count `n` + tire / rim / hub 3 个 count `n*8`，全部 `frustumCulled={false}`、`raycast={() => null}`；dark、steel `castShadow receiveShadow`；head 材质白底 + `setColorAt(i, cfg[i].color)` 实例色；tail 基色 `#ff3b30`，车顶航灯并入 tail 桶）。扬尘由 4 个 `DustTrail` 合并为 1 个 `<points name="transport-dust">`（自建 `dustGeo` DynamicDrawUsage + `PointsMaterial` `#cfd2d4` size 0.26 / opacity 0.22×0.9 / depthWrite false / sizeAttenuation；`DUST_COUNT 26` ×车数 = 104 粒，锚点 `[-1.72,0.22,0]`、漂移 x −k·1.6、y 抖动 `0.06·sin(t·2+i)`、年龄 `(t+i·0.13)%2.2` 原公式；`useEffect` 清理 dispose）。`useLayoutEffect([writeFleet, cfg, tmp])` 首帧写矩阵 + 实例色；`useFrame((s, dt) => writeFleet(s.clock.elapsedTime, dt))` |
| 2 | `src/three/LunaScene.tsx` | import 改 `import { TransportFleet, type TransportVehicleProps } from './TransportVehicle'`；新增模块常量 `RING_FLEET: TransportVehicleProps[]`（`RING_LANE_INNER` ×2 `pathSpeed 3.6` phase `0 / π`；`RING_LANE_OUTER` ×2 `pathSpeed 4.2` phase `π/2 / 3π/2`）；原 4 个 `<TransportVehicle>` 换成 1 行 `<TransportFleet vehicles={RING_FLEET} />` |
| 3 | `src/three/LunarRocket.tsx` | 模块级常量 `SWING_ARM_Y=[1.1,2.5,3.9,5.2,6.4]`、`SWING_ARM_COUNT=5`、`CLAMP_COUNT=8`、`CLAMP_RADIUS=2.35`、`SWING_BAR_GEO / SWING_PIPE_GEO / SWING_BLOCK_GEO / CLAMP_LIGHT_GEO`、`ARM_BAR_LOCAL / ARM_PIPE_LOCAL / ARM_BLOCK_LOCAL / CLAMP_LIGHT_LOCAL`、`CLAMP_ANGLES`、`CLAMP_LIT_WARM='#ffb066'`、`CLAMP_LIT_COOL='#7cffb2'`。新增 `writePadRig(lt, inSequence)`（`useCallback`）：摆臂逐根 `k = smoothstep(lt, 0.5+i·0.04, 1.12+i·0.04)` → `obj.position (0, y−3.4, 0)` / `rotation.y = −1.16k` → `mat.multiplyMatrices(obj.matrix, ARM_*_LOCAL)` 写 3 个 InstancedMesh（`swing-arm-bars / pipes / blocks`，材质 steelDark / steelMid r0.48 / steelLight）+ 灯组 `swing-arm-light-i` `rotation.y` + 灯材质 `opacity = 0.8(1−k)`；夹钳 `clampK = smoothstep(lt, 1.02, 1.24)` / `clampHeld = !inSequence || lt < 1.12` → `obj` T/R/S（y `0.2−0.07k`、ry `−a+0.55k`、sy `1−0.38k`）→ `hold-clamp-bodies` 用 `obj.matrix`、`hold-clamp-lights` 用 `obj.matrix × CLAMP_LIGHT_LOCAL`；`clampLightMat.opacity` 每帧；实例色仅在 `clampHeld` 翻转时 `setColorAt` 全部 8 个 + `instanceColor.needsUpdate = true`。`useLayoutEffect([writePadRig])` 写初始姿态（`writePadRig(0, false)` + 暖橙实例色）；useFrame 中原来两段循环替换为一行 `writePadRig(lt, inSequence)`（`clampFlash` 逻辑保留）。JSX：8 只夹钳 group → 2 个 `instancedMesh`（`hold-clamp-bodies` 用 `getHoldClampGeo()` + `surface('steelMid')`；`hold-clamp-lights` 用 `CLAMP_LIGHT_GEO` + `meshBasicMaterial color="#ffffff" transparent opacity={0.9} toneMapped={false}`）；5 根摆臂 → 3 个 `instancedMesh` + 5 个灯组（各保留 1 个材质 ref） |

> 动画件仍是每帧 JS 写实例矩阵（与 BW 运矿车轮组同一手法）；three r186 下 `instancedMesh args={[geo, undefined, count]}` + 子材质 JSX 可行，未被 R3F 重建。

**验收**

**① 同机位截图 + 场景计数（生产口径对照：`.tmp/bx-shots.mjs`，`TAG=before BASE=:5191`（BW 生产 dist）→ `TAG=after-prod BASE=:5191`（BX 生产 dist）；dev 复跑 `TAG=after` 交叉核对）**

| 机位 | `render.calls` before → after | 可见 mesh | 可见材质 | 几何对象 | triangles |
|---|---|---|---|---|---|
| **stand 登舰点** | **581 → 538（−43，−7.4%）** | 512 → **452**（−60） | 478 → **418**（−60） | 330 → **308**（−22） | 1,088,530 → 1,094,722 |
| padfront 发射台正面 | 564 → 521（−43） | 512 → 452 | 478 → 418 | 330 → 308 | 1,067,189 → 1,073,381 |
| padclose 发射台近景 | 541 → 508（−33） | 511 → 451 | 477 → 417 | 330 → 308 | 1,083,260 → 1,089,616 |
| ring 环道 / 基地远景 | 415 → 405（−10） | 509 → 449 | 475 → 415 | 393 → 371 | 1,113,936 → 1,120,128 |
| truck 运输车动态机位 | 313 → 303（−10） | 509 → 449 | 475 → 415 | 400 → 376 | 712,059 → 718,251 |

| 命名子树（dev 探针统计，不做视锥剔除） | before | after | 说明 |
|---|---|---|---|
| `luna-surface-cloak` | 404 mesh / 383 材质 / 726,380 tris / inst 20 | **370 mesh / 349 材质 / 726,380 tris / inst 18** | −34 mesh = 4 辆车 44 → 10；三角数完全相同 |
| └ `transport-fleet` | （旧 4 辆 `TransportVehicle` ×11 = 44 mesh） | **10 mesh / 10 材质 / 10 实例 / 8,256 tris**（= 4 × 2,064，与改前逐车合计一致） | 每车 7 静态桶 + 3 轮组桶；`transport-dust` 为 1 个 Points（104 粒，不计三角形） |
| `luna-launch-pad` | 56 mesh / 56 材质 / 3,102 tris / inst 0 | **30 mesh / 30 材质 / 3,102 tris / inst 5** | 摆臂 20 → 3 inst + 5 灯组；夹钳 16 → 2 inst |
| └ `swing-arm-bars / pipes / blocks` + 5 灯 | （旧 `swing-arm-0..4` 各 4 mesh，合计 340 tris） | **各 1 mesh（60 / 160 / 60 tris）+ `swing-arm-light-0..4` 各 1 mesh（5×12 = 60）** | 合计 340 tris 与改前一致 |
| └ `hold-clamp-bodies / lights` | （旧 `hold-clamp-0..7` 各 2 mesh，合计 288 tris） | **各 1 mesh（192 / 96 tris）** | 合计 288 tris 与改前一致 |

> 车队健全性（`.tmp/bx-probe.mjs`，dev，0 error）：`transport-fleet` 10 mesh / 10 mats / 10 inst；dark 桶 4 个实例位置 `[[16.06,−0.93,−40.96],[−18.18,0.24,66.54],[30.21,−0.6,34.3],[−40.25,−0.74,−15.78]]` 均在 r≈40 环道上且全部 finite；头灯实例色 `[1,0.694,0.352]`（= #ffd9a0 线性）；尾灯 `#ff3b30`；扬尘 104 粒 finite、opacity 0.198；`hold-clamp-bodies` count 8、`hold-clamp-lights` count 8 / 基色 ffffff / opacity 0.9 / 实例色 `[1,0.434,0.133]`（暖橙线性）/ 实例 0 平移 `(2.04, 0.32, 0)`（= 2.35−0.31, 0.2+0.12）。

**② 发射序列数值轨迹（`.tmp/bx-launch.mjs` → `.tmp/bx-launch.json/.log`，dev，0 error；`window.__game.getState().startRocket('luna-station')`）**：

| 序列时间 lt | bars 实例 `rotation.y`（5 根） | clamp0 `y / ry / sy` | 夹钳灯 `opacity / instanceColor(线性)` |
|---|---|---|---|
| 静态（0） | `0, 0, 0, 0, 0` | `0.2 / 0 / 1` | `0.9 / [1, 0.434, 0.133]`（暖橙） |
| 0.39 | `0, 0, 0, 0, 0` | `0.2 / 0 / 1` | `0.9 / 暖橙` |
| 0.57 | `−0.04, −0.01, 0, 0, 0` | `0.2 / 0 / 1` | `0.9 / 暖橙` |
| 0.66 | `−0.20, −0.12, −0.06, −0.02, 0` | `0.2 / 0 / 1` | `0.9 / 暖橙` |
| 0.76 | `−0.44, −0.33, −0.23, −0.15, −0.08` | `0.2 / 0 / 1` | `0.9 / 暖橙` |
| 0.95 | `−0.95, −0.85, −0.75, −0.64, −0.52` | `0.2 / 0 / 1` | `0.9 / 暖橙` |
| 1.09 | `−1.15, −1.12, −1.06, −0.99, −0.90` | `0.183 / 0.132 / 0.909` | `0.9 / 暖橙` |
| 1.28 起 | `−1.16, −1.16, −1.16, −1.16, −1.16` | `0.13 / 0.55 / 0.62` | `0.08 / [0.202, 1, 0.445]`（= #7cffb2 线性） |

> 静态夹钳 8 只落在 r 2.35 圆周、`ry = −a`（`0, −0.785, −1.571, −2.356, −3.142, 2.356, 1.571, 0.785`）、`sy = 1`；静态摆臂位于 `[−0.85, y−3.4, 0]`（y = −2.3 / −0.9 / 0.5 / 1.8 / 3.0）`ry = 0`。逐项与改前公式（错峰 0.04 s、`−1.16k`、`0.2−0.07k / −a+0.55k / 1−0.38k`、`0.75(1−clampK)+0.08`）一致。截图 `screenshots/bx-verify-1/after-arms.jpg`（塔架侧视：摆臂、塔顶暖灯、台沿夹钳环）、`seq-arms-mid.jpg`（T+0.9s HOLD-DOWN，火箭点火）、`seq-released.jpg`（T+1.5s LIFTOFF ALT 4m）目视正常。

**③ 观感对照（`screenshots/bx-verify-1/`：`{before,after-prod,after}-{stand,padfront,padclose,ring,truck}.jpg` 15 张 + 上列序列 3 张；`before-*` = BW 生产 dist，`after-prod-*` = BX 生产 dist，`after-*` = dev）**：

- `.tmp/bx-diff-prod.mjs`（生产 to 生产，sharp 逐像素，阈值 >24 / >120）：`padfront` 4.01% / 0.00%、`ring` 0.44% / 0.26%、`stand` 0.47% / 0.03%、`padclose` 13.64% / 0.01%、`truck` 33.63% / 6.01%（动态机位，车位置时刻不同）。
- `padclose` 的 >24 差异经复核为**全局红色辉光（场景日光 / 红雾叠加层）随时间脉动**造成：三通道均值 before R 61.33 / G 52.63 / B 57.42 → after R 68.87 / G 52.76 / B 57.19（只有 R 通道整体偏移约 +7.5，G/B 持平；`padfront` R −5.7、`stand` R −3.5，偏移方向随时间而变），大差异（>120）像素仅 0.01% 且集中在右上单个格（红色航标 / 辉光处）；逐张目视 `before-padclose` 与 `after-prod-padclose`：箭体、登舰平台、夹钳灯（左下暗色圆柱 + 暖黄圆灯）、导引环、物资堆场完全一致。
- `truck` 动态机位：`after-prod-truck` 与 `before-truck` 目视一致——运输车六轮（Instanced）、亮起头灯、红色尾灯 / 车顶航灯、尾部扬尘团均正常；`ring` 0.26% 大差异为信号灯闪烁相位。

**门禁**：`npm run build` ✓（`tsc -b && vite build` 0 报错）· `npx eslint src` **0 error / 78 warning**（与基线持平）· `npx vitest run` **41 文件 527 通过** · `node scripts\visual\check-luna-exhibits.mjs` **5/5 PASS**（0 error）· 改动三文件 `npx eslint` 0 warning。

> BS → BT → BU → BV → BW → BX 六段累计（生产口径，登舰点）：calls 1183 → 1089 → 871 → 700 → 581 → **538（−54.5%）**，可见 mesh 1127 → 987 → 790 → 567 → 512 → **452（−59.9%）**，可见材质 478 → **418**，几何对象 750 → 684 → 535 → 377 → 330 → **308**。帧耗时在 RTX 5060 上仍被 120 Hz rAF 封顶，不据此报收益。

### 数据 / 脚本

| 路径 | 内容 |
|---|---|
| `.tmp/bx-survey.mjs` → `.tmp/bx-survey.json/.log`；`.tmp/bx-deep.mjs` → `.tmp/bx-deep.json/.log` | BX-1 踏勘：BW 后命名家族（同名聚合）mesh / 材质计数、材质实例冗余、`TransportVehicle` / `swing-arm-*` / `hold-clamp-*` 逐实例展开 |
| `.tmp/bx-probe.mjs` → `.tmp/bx-probe.json/.log` | dev 探针：calls / tris / geometries / textures / visibleMeshes / visibleMaterials / 页面错误 + `transport-fleet` / 夹钳 / 摆臂实例矩阵、实例色、扬尘粒子 finite 检查 |
| `.tmp/bx-shots.mjs`（`TAG=before|after|after-prod`，`BASE` 可指 :5191）→ `.tmp/bx-shots-{before,after,after-prod}.log/.json` · `screenshots/bx-verify-1/` | 5 机位截图 + calls / triangles / visibleMeshes / visibleMaterials / geometries + 命名子树计数 |
| `.tmp/bx-diff-prod.mjs` | before / after-prod 截图逐像素差异（sharp，阈值 >24 / >120）|
| `.tmp/bx-launch.mjs` → `.tmp/bx-launch.json/.log` | 发射序列数值轨迹：静态姿态 + `startRocket('luna-station')` 后逐时刻 bars / clamp0 / 夹钳灯读数 + `after-arms / seq-arms-mid / seq-released` 截图 |

### 范围 / 已知局限

- **材质统一**：车顶航灯（原 `#ff4a3a`）并入尾灯桶，基色统一为 `#ff3b30`（4 辆车的实例色同色，目视无差）；`TransportVehicle` 默认导出改为「单实例 `TransportFleet` 包装」，目前仓库内无其他调用方。
- **实例色**：头灯与夹钳灯改为白底材质 + `setColorAt` 实例色（three 实例色乘材质基色）；夹钳灯在 `clampHeld` 翻转时才写 8 个实例色（暖橙 ↔ 青绿 #7cffb2），透明度每帧直接写共享材质（8 只同步释放，与改前同相）。
- **视锥剔除**：`transport-fleet` 全部 10 个 InstancedMesh `frustumCulled={false}`（实例沿 r≈40 环道分布全基地，整体包围球恒在视野附近，避免逐车剔除重建）；`padclose` 机位 triangles 比其他机位多 164 来自改前个别车辆小件被视锥剔除、改后恒绘制，可忽略。
- **保留未实例化**：5 个 `swing-arm-light-i` 仍为独立 group + 独立材质 ref（各根错峰透明度不同，共享材质做不到逐实例透明度）；`swing-arm-*` / `hold-clamp-*` 旧节点名改为 `swing-arm-bars / pipes / blocks`、`swing-arm-light-i`、`hold-clamp-bodies / lights`（`git grep` 已确认无脚本 / e2e 依赖旧名）。
- **未归因**：`render.triangles` 所有机位相对 BW 生产 +6,192（+0.57%，padclose +6,356），本轮触及的三个子树逐项核算三角数完全相同（fleet 8,256 = 4 × 2,064；摆臂 340；夹钳 288），推测为阴影贴图遍数 / 投影件口径差，未深追，不影响功能与观感。
- **未做**：`luna-cargo-depot`（13 mesh）、`luna-mining-district`（96 mesh / 96 材质，跨材质不可并）、`SM_HabitatModule_*`（GLB，6 材质 × 4 节点 = 24 mesh）、`module-proxy` 6、`luna-pad-deflector` 5（同色 #222b33 两件可并）、`luna-pad-umbilicals` 5、高模展品 4.3M tris 按距离降级——留作后续候选。
---

## 月面基地外围渲染热点续 · 阶段 BY：运矿车队实例化 / 档案馆远景代理合并 / 展品圆台外环顶点色合并（生产 calls：登舰点 538 → 523，采集区机位 −13~−15）（2026-12-21）

**起因**：BX 把运输车队 / 摆臂 / 夹钳实例化后，登舰点第一人称仍有 538 次 draw call。BY-1 踏勘（dev `.tmp/by-survey.mjs` / `.tmp/by-frustum.mjs`，451 个可见 mesh / 417 材质 / 537 calls）把剩余「多实例同母版 / 同材质多 mesh」热点按命名祖先排序，锁定三组自包含、低风险目标：① 采矿区两辆 `MiningHauler` 各自 10 mesh + 10 材质 + 独立 `DustTrail`（合计 20 mesh / 20 材质 / 12 投影件 + 2 Points），且 `LUNA_MINING.carrierPath` 只有 4 个点（缺末段回程，车每圈瞬移 14 m、载矿奇偶段错位）；② 远景低模代理 `ArchiveProxy` 每次渲染 `new MeshStandardMaterial`，7 座馆体 = 14 mesh + 地面圆 = 15 mesh / 14 份几何；③ 展品圆台组 `exhibit-pads` 5 条主题色外环各 1 mesh（7 mesh / 7 材质，其实只差一个颜色）。`SM_HabitatModule` 三克隆、`module-proxy`、`luna-cargo-depot` 等与 LOD / FarCull 强耦合或已合并到位，本轮不动。BY-2 改动 5 个源文件 + 1 个测试，BY-3 复测、门禁、文档。

**BY-1 归因（BX 后基线，生产 `stand calls 538` / 可见 mesh 452 / 可见材质 418 / 几何对象 308 / 投影件 204）**：

| 对象 | 改前 mesh / 材质 | 结论 |
|---|---|---|
| `mining-hauler` ×2 + `carrier-dust` ×2（`src/three/LunaMiningDistrict.tsx` 的 `CarrierRig` 渲染 `MiningHauler`） | **20** mesh / 20 材质 / 12 投影件 + 2 Points（各 26 粒） | 每车：9 个静态材质桶（dark 348 / steel 424 / orange 48 / armor 36 / armorDark 60 / tail 24 / warm 36 / beacon 40 / glass 26 tris，合计 1,042）+ 轮组 InstancedMesh ×6（336）+ 矿斗（144）+ `DustTrail`；车辆之间只差整车变换与矿斗载 / 空 |
| `archive-proxy`（`src/three/luna/ArchiveProxy.tsx`，`LunaBaseExternal` FarCull 远景代理） | **15** mesh / 2 材质 / 14 份 Cylinder·Sphere 几何 / 1,830 tris | 7 座馆体（圆柱 + 半球穹顶）× 逐座 JSX + 地面参考圆；材质在组件体内 `new`，每次渲染新建 |
| `exhibit-pads`（`src/three/LunaGalleryExhibits.tsx` 的 `ExhibitPads`） | **7** mesh / 7 材质 / 1,840 tris | base 800 + seam 400 + 5 条 Rings（各 128 tris，颜色 = `brightColor(accent, 0.72)`，加色混合 / 透明 0.42） |
| `carrierPath`（`src/three/lunaBaseLayout.ts` L429） | 4 点 `[[64,92],[64,78],[64,64],[64,78]]` | 注释写「装矿点 → 中继 → 储运站 → 中继 → 回装矿点」但缺第 5 点：第 3 段（mid→mid）零长度，wrap 时从 z=78 瞬移到 z=92；且 `si % 2 === 0` 载矿把「储运站→中继」也算成去程 |

**BY-2 改动**：

| # | 文件 | 内容 |
|---|---|---|
| 1 | `src/three/models/MiningHauler.tsx` | 新增具名导出 `HaulerFleet({ path, count, speed, loadScale, rolling, rollSpeed })` 与 `MAX_HAULERS = 3`（默认导出 `MiningHauler` 单车组件保留不动，作兼容入口；`getHaulerGeos()` 8 个静态桶几何与单车共用）。模块常量：`FLEET_WHEEL_GEO`（Cylinder 0.75/0.75/0.42/14）、`FLEET_BEACON_GEO`（Cylinder 0.1/0.1/0.12/10 **已烘焙底盘偏移 y 2.26 / z 1.24**）、`FLEET_ORE_GEO`（Dodecahedron 0.95,1）、`DUST_BASE`（26 粒 `rnd(i,k)` 公式，锚点 `[0,0.4,-5.2]`）。`writeFleet(elapsed, dt)`：逐车 `t = (elapsed·speed + i/count) % 1` → 段内线性插值 → `walkGroundLuna` 贴地 → `heading = atan2(dx, dz)` → 逐帧 `rot += wrap(heading − rot)·0.15`（`rots` ref 初值 0，与原 `CarrierRig` 一致）→ `car` 整车矩阵存入 `bases[i]`；静态 9 桶（8 桶 + 信标）用底盘颠簸矩阵 `T(x, y + 0.06 + 0.012·sin(t·2.1), z)·Ry(rot)`；矿斗 = `bases[i] · T(0, 2.35, −1.55) · S(载矿 ? loadScale : 0.0001)`，**载矿判定 `si·2 < segCount`（前半圈去程载矿）**；六轮 = `bases[i] · T(WHEEL_X, 0.75, WHEEL_Z[row]) · Euler(a, 0, π/2)`（`a += rollSpeed·dt`）；每帧写 `count = n`（桶 / 矿斗 / 信标）、`count = n·6`（轮）、`beaconMat.emissiveIntensity = 0.4 + 0.3·sin(t·3.2)`；扬尘 `dustT += dt`，`n×26` 粒世界坐标 = 整车矩阵 ×（`DUST_BASE` + 漂移 `(0, 0.06·sin(2t+i), −k·1.6)`），`setDrawRange(0, n·26)`，`PointsMaterial` `#cfd2d4` size 0.26 / opacity 0.198 / depthWrite false。**视锥剔除**：`loopSphere`（路径包围盒中心 + max 半径 + 9 m 余量）挂到 11 个实例网格的 `boundingSphere` 与 `dustGeo.boundingSphere`（three 的 `Frustum.intersectsObject` 对 `InstancedMesh` 只在 `boundingSphere === null` 时算一次，实例每帧移动会过期；不写 `frustumCulled={false}`——首版实测那样会让矿区在镜头背后时也照发 12 次 draw call，archivefar +8）。JSX：`<group name="mining-hauler">` 下 11 个 `instancedMesh`（`args={[geo, undefined, MAX_HAULERS]}` + 子材质 JSX；dark / steel / orange / armor / armorDark / wheel / ore `castShadow`）+ 1 个 `<points name="carrier-dust">` |
| 2 | `src/three/LunaMiningDistrict.tsx` | 删除 `CarrierRig` 与对应 import（`useRef` / `useFrame` / `THREE` / `DustTrail` / 默认 `MiningHauler`）；`luna-cargo-depot` 等其余组件不动。JSX：`<HaulerFleet path={CARRIER_PATH} count={carriers} speed={carrierSpeed} loadScale={carrierLoad} rolling rollSpeed={2.2} />` |
| 3 | `src/three/lunaBaseLayout.ts` | `LUNA_MINING.carrierPath` 补回末段：`[[64,92],[64,78],[64,64],[64,78],[64,92]]`（闭合 4 段 56 m；每圈不再瞬移） |
| 4 | `src/three/luna/ArchiveProxy.tsx` | 重写：模块常量 `PROXY_MAT`（唯一材质，修掉每次渲染 `new`）+ `getProxyGeos()` 模块缓存（7 圆柱合并 1 几何、7 半球合并 1 几何）；JSX 3 mesh（`geos.cyl` / `geos.dome` 共用 `PROXY_MAT`，`receiveShadow`；地面参考圆保留 1 mesh） |
| 5 | `src/three/LunaGalleryExhibits.tsx` | `getPadGeos()`：5 条外环逐环写入 `color` 顶点属性（`brightColor(accent, 0.72)` 的线性 r/g/b）后 `mergeBucket` 成 1 个几何；`PadGeos.rings` 改为单几何；`ExhibitPads` 外环改为 1 个 `<mesh>` + `meshBasicMaterial color="#ffffff" vertexColors transparent opacity 0.42 side DoubleSide depthWrite={false} blending AdditiveBlending toneMapped={false}`（与逐环 `color` 加色等价）→ `exhibit-pads` 7 → 3 mesh |
| 6 | `src/three/__tests__/lunaBaseLayout.test.ts` | 采矿区用例追加环路闭合断言：5 点、首尾重合、段数为偶数（4）、相邻点距离 > 1 m（防再退回瞬移路径） |

**验收**

**① 同机位截图 + 场景计数（生产口径对照：`.tmp/by-shots.mjs`，`TAG=before BASE=:5191`（BX 生产 dist，用 `git stash push -- <BY 的 6 个文件>` 后重建）→ `TAG=after-prod BASE=:5191`（BY 生产 dist）；dev 复跑 `TAG=after` 交叉核对：全部静态机位数值与 after-prod 逐项相同、0 error）**

| 机位 | `render.calls` before → after | 可见 mesh | 可见材质 | 投影件 | 几何对象 | triangles |
|---|---|---|---|---|---|---|
| **stand 登舰点** | **538 → 523（−15，−2.8%）** | 452 → **437**（−15） | 418 → **403**（−15） | 204 → **197**（−7） | 308 → **304** | 1,094,722 → 1,095,746 |
| padfront 发射台正面 | 521 → 506（−15） | 452 → 437 | 418 → 403 | 205 → 198 | 308 → 304 | 1,073,381 → 1,074,405 |
| padclose 发射台近景 | 508 → 494（−14） | 451 → 437 | 417 → 403 | 210 → 204 | 308 → 304 | 1,089,616 → 1,090,784 |
| ring 环道 / 基地远景 | 405 → 391（−14） | 449 → 435 | 415 → 401 | 205 → 199 | 371 → 367 | 1,120,128 → 1,121,296 |
| archivefar 档案馆方向远眺 | 334 → 328（−6） | 449 → 435 | 415 → 401 | 182 → 176 | 372 → 368 | 1,000,458 → 1,002,650 |
| haulroad 采矿区公路口 | 325 → 312（−13） | 450 → 423（−27） | 405 → 390 | 161 → 154 | 417 → 411 | 472,325 → 475,053 |
| haulspot 运矿公路蹲守机位 | 333 → 320（−13） | 449 → 423（−26） | 404 → 390 | 159 → 153 | 430 → 424 | 469,530 → 472,378 |
| hauler 运矿车近景（固定机位等车驶到 z≈78） | 334 → 320（−14） | 450 → 423（−27） | 405 → 390 | 160 → 153 | 435 → 429 | 469,794 → 472,378 |
| truck 运输车动态机位 | 310 → 301（−9） | 449 → 435 | 415 → 401 | 187 → 181 | 435 → 429 | 733,093 → 724,245 |

> 动态机位（truck / hauler / haulspot / haulroad）的车位置随拍摄时刻略有不同（hauler：before 车在 z=79.6、after z=79.8，均 ry=3.14；truck：z −43.2 vs −43.3），calls 为近似对照。`render.programs` 各机位 208 → 218（+10，一次性编译缓存：实例化投影件带来的深度 / 距离材质 program 变体 + 顶点色加色材质，未逐项归因；非每帧成本）。

| 命名子树（同一次渲染统计，不做视锥剔除） | before | after | 说明 |
|---|---|---|---|
| `mining-hauler` | 2 节点 / **20 mesh / 20 材质 / 12 投影件** / 2 个轮组 InstancedMesh（各 6） / 2,756 tris（两车矿斗恰好皆空载） | **1 节点 / 11 mesh（全部 InstancedMesh）/ 12 材质 / 7 投影件** / 3,044 tris（= 2 ×（1,042 桶 + 336 轮 + 144 矿斗）；空载矿斗缩放 0.0001 仍计入，+288） | 桶三角数逐项一致：dark 348 / steel 424 / orange 48 / armor 36 / armorDark 60 / tail 24 / warm 36 / beacon 40 / glass 26 = 1,042 |
| `carrier-dust` | 2 节点 / 2 Points / 26 + 26 粒 / 2 材质 | **1 节点 / 1 Points / 52 粒（drawRange [0,52]）/ 1 材质**（opacity 0.198） | 粒子基准分布、漂移、寿命 2.2 s 公式不变 |
| └ `luna-mining-district` | 76 mesh / 12,592 tris / 2 投影件 | **74 mesh / 12,304 tris / 0 投影件** | 2 个矿斗 mesh 移入车队子树（其余矿区组件未动） |
| `archive-proxy`（haulroad / haulspot / hauler 机位） | 15 mesh / 2 材质 / 14 几何 / 1,830 tris | **3 mesh / 2 材质 / 2 几何 / 1,830 tris** | 圆柱 7 → 1、穹顶 7 → 1、地面圆 1；三角数完全相同 |
| `exhibit-pads` | 7 mesh / 7 材质 / 1,840 tris / 1 投影件 | **3 mesh / 3 材质 / 1,840 tris / 1 投影件** | base 800 + seam 400 + rings 640（5 × 128）；顶点色 + `vertexColors` 加色材质 1 |

**② 车队健全性（`.tmp/by-probe-fleet.mjs` → `.tmp/by-probe-fleet.json/.log`，dev，0 error）**：

- 结构：`mining-hauler` 下 11 个 InstancedMesh（9 桶 count=2、轮组 count=12、矿斗 count=2：`#6e5940`）+ `carrier-dust` Points（52 粒，drawRange [0,52]，opacity 0.198）；`exhibit-pads` 3 mesh（`#565b5f` 800、`#ffffff` vertexColors=true blending=2 640、`#2a2e31` 400）。材质数 12。
- 轨迹（36 次采样 × ~250 ms）：两车 z 在 64…92 间往返连续；0 号车 `z: 90.2 → 91.3 → 91.7 → 90.7 → … → 64.3 → 65.3 → …`，在装矿点（≈92）与储运站（≈64）两端以 0.15/帧 平滑转向（ry 0 ↔ 3.14 约 2~3 个采样完成），**wrap 处无瞬移**；1 号车同曲线反相（相位差半圈）。
- 节奏：环路 56 m、`speed = 0.05·throughput`（默认 0.05 圈/秒 → 20 s/圈，均速 2.8 m/s；改前 3 段 42 m + 每圈 14 m 瞬移，同为 20 s/圈）。

**③ 观感对照（`screenshots/by-verify-1/`：`{before,after-prod,after}-{stand,padfront,padclose,ring,archivefar,haulroad,haulspot,hauler,truck}.jpg` 共 27 张；`before-*` = BX 生产 dist，`after-prod-*` = BY 生产 dist，`after-*` = dev）**：

- `.tmp/by-diff-prod.mjs`（生产 to 生产，sharp 逐像素，阈值 >24 / >120）：
  - 静态远景：`stand` 0.35% / 0.02%、`ring` 0.43% / 0.26%、`padfront` 3.87% / 0.01%、`padclose` 13.18% / 0.01%、`archivefar` 9.01% / 0.00%。
  - >24 差异复核为**全局红色辉光随时间脉动**（与 BX 记录同一现象）：三通道均值 `padclose` R 68.9 vs 61.4（G 52.8 vs 52.7、B 57.2 vs 57.5 持平）、`archivefar` R 52.3 vs 58.8（G/B 持平）、`padfront` R 46.4 vs 52.1、`stand` R 46.1 vs 49.8；大差异（>120）均 ≤ 0.26%。
  - 动态机位：`hauler` 10.38% / 6.26%、`haulspot` 13.87% / 8.78%、`haulroad` 16.94% / 3.87%、`truck` 46.16% / 11.66%——运矿车 / 运输车 / 扬尘粒子相位随拍摄时刻不同（hauler 车沿路偏差 0.2 m、truck 0.7 m），非结构差异。
  - 目视：`before-hauler` vs `after-prod-hauler`——同一辆运矿车在运矿公路上（矿斗载矿、防滚架、前风挡、六轮、尾部扬尘团），位置 / 朝向一致；`after-prod-haulspot` 同时可见两辆车（左：满载矿斗 + 扬尘尾迹；右：回程空载）；`before-haulroad` vs `after-prod-haulroad` 储运站穹顶、展品环、矿车一致；`ring` / `archivefar` 与改前目视无差。

**门禁**：`npm run build` ✓（`tsc -b && vite build` 0 报错）· `npx eslint src` **0 error / 78 warning**（与基线持平）· `npx vitest run` **41 文件 527 通过**（含新增环路闭合断言）· `node scripts\visual\check-luna-exhibits.mjs` **5/5 PASS**（0 error）· dev / 生产截图脚本 0 error。

> BS → BT → BU → BV → BW → BX → BY 七段累计（生产口径，登舰点）：calls 1183 → 1089 → 871 → 700 → 581 → 538 → **523（−55.8%）**，可见 mesh 1127 → 987 → 790 → 567 → 512 → 452 → **437（−61.2%）**，可见材质 478 → 418 → **403**，几何对象 750 → … → 308 → **304**。帧耗时在 RTX 5060 上仍被 120 Hz rAF 封顶，不据此报收益。

### 数据 / 脚本

| 路径 | 内容 |
|---|---|
| `.tmp/by-survey.mjs` → `.tmp/by-survey.json/.log`；`.tmp/by-frustum.mjs` → `.tmp/by-frustum.json/.log` | BY-1 踏勘：登舰点 451 个可见 mesh 按命名祖先 / 材质签名归类、真实视锥内 mesh 计数 |
| `.tmp/by-shots.mjs`（`TAG=before|after|after-prod`，`BASE` 可指 :5191）→ `.tmp/by-shots-{before,after,after-prod}.log/.json` · `screenshots/by-verify-1/` | 9 机位截图（含 haulspot / hauler 固定蹲守机位）+ calls / triangles / visibleMeshes / visibleMaterials / shadowCasters / geometries / programs + 全部命名家族计数 + 命名子树（`mining-hauler` / `carrier-dust` / `archive-proxy` / `exhibit-pads` 等） |
| `.tmp/by-diff-prod.mjs` → `.tmp/by-diff-prod.log` | before / after-prod 截图逐像素差异 + 各通道均值（sharp，阈值 >24 / >120） |
| `.tmp/by-probe-fleet.mjs` → `.tmp/by-probe-fleet.json/.log` | dev 探针：车队实例结构（count / 三角数 / 材质 / drawRange）、36 次轨迹采样（z / ry）、`exhibit-pads` 3 mesh 属性、页面错误 |
| `.tmp/by-calls-stability.mjs` → `.tmp/by-calls-stability-after.log` | 逐帧采样 `render.calls / triangles`（45 帧）：BY 生产同机位完全稳定（stand 537、ring 405、archivefar 342 为加包络球前版本）；用于确认单次快照口径可靠 |

### 范围 / 已知局限

- **运矿车行为变化（有意）**：环路补回末段后每圈 56 m（原 42 m + 14 m 瞬移），同为 0.05 圈/秒（20 s/圈），直线速度 2.1 → 2.8 m/s；载矿由 `si % 2 === 0` 改为前半圈（去程）载矿——与注释「去程载矿、回程空载」一致；空载矿斗用缩放 0.0001 隐藏（仍提交 144 tris/车，不写 0 以免法线退化）。
- **视锥剔除**：`HaulerFleet` 以「环路包络球」（半径 = 路径半长 + 9 m）作为 11 个实例网格与扬尘几何的包围球；整队在球与视锥相交时全量绘制（保守），不会出现个别车被错剔。首版用 `frustumCulled={false}` 时 archivefar / truck 反向 +8 / +12 calls，已废弃。
- **`ArchiveProxy`**：`PROXY_MAT` 为模块级共享材质（原 15 mesh 共用 1 个渲染期新建材质 → 现 2 mesh 共用 1 个模块材质 + 地面圆自带材质，共 2 材质）；`center` prop 仅影响地面参考圆（合并几何按默认 `LAYOUT` 烘焙，与改前一致）。
- **未动 / 后续候选**：`SM_HabitatModule_*`（GLB 六克隆，受 LOD 变体 / 材质覆写 `applyFilmDesaturation` / `applyHabitatInteriorGlow` / `applyLunarRegolithDust` / 逐实例 castShadow 耦合，潜在 −18 主调用 / −12 投影调用）、`SM_SolarBlanket_*`、`luna-cargo-depot` collar ×3（可再 −2）、`luna-pad-deflector` 同色两件、`module-proxy`（仅 2 只在视锥内）、高模展品 4.3M tris 按距离降级；`transport-fleet` 仍为 `frustumCulled={false}`（BX 遗留，环道 r≈40 包围球基本恒在视野附近）。
- **未提交内容**：工作树保留他人 4 项未提交改动（`docs/REFACTOR-STATUS.md` 中 2 行、`src/three/StationPrewarm.tsx`、`src/ui/GalleryFilmPlayer.tsx`、`scripts/visual/shot-station-exterior.mjs`），本轮提交只含 BY 的 6 个源文件与文档节。
---

## 月面基地外围渲染热点续 · 阶段 BZ：完工挖掘机实例化（2 台 × 18 mesh → 1 组 18 个 InstancedMesh）+ 打印机摆臂合并（三台同框全景 calls 354 → 329；解锁第三台后 366 → 318）（2026-12-21）

**起因**：BY 把运矿车队实例化后，dev 踏勘（`.tmp/bz-survey.mjs` → `.tmp/bz-survey.json`，登舰点视角 437 个可见 mesh / 403 材质 / 523 calls）显示最大未优化家族是 `luna-mining-district`：**74 mesh / 74 材质 / 12,304 tris**，拆解为 HaulRoad 2 + 3 台 `He3Excavator`（2 台完工各 18 mesh / 2,652 tris / 18 个独立材质实例，第 3 台 idle 8 mesh）+ `IceDrill` idle 5 + `StorageDepot` 11 + `RegolithPrinter` 12。其中两台北侧挖掘机是同母版、同材质、仅位姿 / 缩放 / 动画相位不同的重复个体，天然适合实例化；`RegolithPrinter` 的主臂 / 前臂 / 关节 3 个 mesh 同属 `steelMat`，可并成 1 个。`SM_HabitatModule_*`（GLB 克隆，受 LOD / 材质覆写 / 逐实例投影耦合）、`module-proxy`、`luna-cargo-depot`（13 mesh 已近最优）本轮不动。

**BZ-1 归因（BY 后基线）**：

| 对象 | 改前 mesh / 材质 | 结论 |
|---|---|---|
| 完工 `He3Excavator` ×2（`Rig` done 态；`lunaBaseLayout.RIGS`：`[54,80]` rotY 0.3 s1.6、`[76,82]` rotY −0.5 s1.5；解锁 `luna_auto_drone` 后第 3 台 `[96,82]` rotY 0.9 s1.7） | **36** mesh / 36 材质 / 5,304 tris（每台 17 mesh + `BlinkDot`） | 每台 18 个同构桶：静态 armor 12 / seam 12 / warn 24 / window-warm 36 / window-cool 24 / crawler 344 / truss 216 / belt 12 / cockpit 12 / mast 24 / dish 24（合计 740）+ 斗轮 4 桶 steel 864 / warn 448 / teeth 216 / hub 48（合计 1,576）+ 三只航点灯各 112（336）= **2,652 tris**；每个桶在 JSX 里各自 `useMemo` 建材质，2 台即 36 个重复材质实例 |
| `RegolithPrinter` 摆臂（`lunarBaseModels.tsx`） | 3 mesh / 1 材质（`steelMat()` 共享） | 主臂 Box(1.3,.13,.22) + 前臂 Box(.85,.11,.2) + 关节 Sphere(.11) |
| `mining-hauler` / `IceDrill` / `StorageDepot` / `module-proxy` / `luna-cargo-depot` | 11 / 5 / 11 / 6 / 13 mesh | 已实例化或单台小件，合桶收益小，不动 |

**BZ-2 改动（4 个源文件）**：

| # | 文件 | 内容 |
|---|---|---|
| 1 | `src/three/models/lunarBaseModels.tsx` | ① 顶部 import 增 `useLayoutEffect, useMemo, useRef`（react）、`SEAM_COLOR`（Greebles）、`weatheredProps`（`./WeatheredTextures`）、`walkGroundLuna`（`../terrainMath`）。② `He3Excavator` 后新增 `ExcavatorFleet` 段：导出 `ExcavatorRigSpec = { pos:[number,number]; rotY:number; s:number }`；模块级懒缓存（函数**不导出**以免 react-refresh 警告）`getExcavatorFleetGeos()` 返回 18 个几何：复用 `getExcavatorGeos(true)` 的 armor / seam / warn / windowWarm / windowCool / crawler 与 `EXCAVATOR_WHEEL` 的 torus / warnRing / teeth / hub，其余按完工态 JSX 公式烘焙——truss = `mergedBoxes`（2.6 / 0.2 / 0.16 / 5 段）`.rotateZ(-0.4).translate(0.55,2.6,0)`，belt = Box(2.5,.03,.3).translate(0,.12,0).rotateZ(-0.4).translate(.55,2.6,0)，cockpit = Box(.7,.5,.8).translate(-.55,1.35,0)，mast = Cylinder(.018,.03,.6,6).translate(-.55,1.66,-.25)，dish = 天线碟公式（a=0.6, y=0.27）`.translate(-.55,1.96,-.25)`，dot-red = Sphere(.038,8,8) 同 mast 顶端，dot-orange = Sphere(.045,8,8).translate(-.95,1.72,.35)，dot-green = 单位球 Sphere(1,8,8)。③ `getExcavatorFleetMats(accent)`（Map 缓存，**不导出**）：armor `#b8bec6` + emissive `accent` × `0.4×0.38=0.152` r.58 m.42 envMapIntensity .72 + `weatheredProps(1,0.6)`；seam `SEAM_COLOR` r.85 m.35；warn `#ff6a1a` emissive `#ff5a10` .5 r.5 m.35；window-warm / cool 为 Basic `GLASS_WARM` / `#bfefff` T.9；crawler `surface('steelDark')` + `weatheredProps(1,0.5)`；truss `surface('steelMid',{color:'#39454f'})`；belt `#243243` m.5 r.7 emissive `#ffb066` .25；cockpit `#35455a` m.6 r.4 emissive `#bfefff` .6；mast `surface('metal',{color:'#8fa0b4'})`；dish `surface('metal')`；wheel-steel `surface('steelMid')`；wheel-warn = warn@0.45；wheel-teeth `surface('steelDark')`；wheel-hub `steelDark` + `weatheredProps(1,0.5)`；三只航点灯 `MeshBasicMaterial`（`#ff3b30` / `#ff6a1a` / `#39ff9e`，transparent opacity .9，AdditiveBlending，depthWrite false）。④ 组件 `ExcavatorFleet({ rigs, accent = '#ff8a3c', rolling = true })`：`n = min(MAX_EXCAVATORS=4, rigs.length)`；`useLayoutEffect` 逐台算 base = `compose(pos.x, walkGroundLuna(x,z), pos.z, Euler(0,rotY,0), s)`、wheelBase = base × T(1.1,1.4,0)、绿灯矩阵 = `T(x, y+4.4·s², z)·S(0.12·s²)`（即 `BlinkDot` 的 4.4/0.12 公式），对 18 桶写矩阵并 `instanceMatrix.needsUpdate = true` + `computeBoundingSphere()`；`useFrame` 累减 `angle -= dt·0.55` 写 4 个斗轮桶矩阵（wheelBase × Rz(angle)），三只灯 opacity = `0.25 + 0.75·(0.5 + 0.5·sin(t·speed))`（红 2.6 / 橙 2.0 / 绿 3.2）；`n===0` 返回 null；JSX `<group name="excavator-fleet">` 内 18 个 `<instancedMesh args={[geos[id], mat, n]} userData={{ bucket: id }} raycast={() => null}>`（**不设 name**，家族统计归到 `excavator-fleet`）。⑤ `RegolithPrinter`：新增模块级 `getPrinterArmsGeo()`（主臂 Box(1.3,.13,.22).rotateZ(-.5).translate(.45,1,0) + 前臂 Box(.85,.11,.2).rotateZ(.85).translate(1.2,1.6,0) + 关节 Sphere(.11,10,10).translate(.95,1.32,0) `mergeGeometries`），原 3 个臂 / 关节 mesh 替换为单个 `<mesh>`（`raycast={() => null}`）。⑥ 文件头注释加 §BZ 说明 |
| 2 | `src/three/models/lunarModels.tsx` | 再导出表加 `ExcavatorFleet` |
| 3 | `src/three/models/Models.tsx` | 导出表加 `ExcavatorFleet` |
| 4 | `src/three/LunaMiningDistrict.tsx` | import 加 `ExcavatorFleet`；新增 `activeExcavators = useMemo(() => RIGS.filter((r, i) => r.kind === 'excavator' && i < rigsActive), [rigsActive])`；`RIGS.map` 中完工挖掘机（`done && kind === 'excavator'`）`return null`（idle 第 3 台仍走原 `Rig`），随后渲染 `<ExcavatorFleet rigs={activeExcavators} accent="#ff8a3c" />` |

**验收**

**① 11 机位截图 + 场景计数（生产口径对照：`.tmp/bz-shots.mjs`，`TAG=before BASE=:5191`（BY 生产 dist，用 `git stash push -- <BZ 的 4 个文件>` 后重建）→ `TAG=after-prod BASE=:5191`（BZ 生产 dist）；dev 复跑 `TAG=after` 交叉核对：全部静态机位 calls / tris / mesh / 材质逐项相同、0 error）**

| 机位 | `render.calls` before → after | 可见 mesh | 可见材质 | 投影件 | 几何对象 |
|---|---|---|---|---|---|
| stand 登舰点 | 523 → 523 | 437 → **417**（−20） | 403 → **383**（−20） | 197 → 197 | 304 → 304 |
| padfront 发射台正面 | 506 → 506 | 437 → 417 | 403 → 383 | 198 → 198 | 304 → 304 |
| padclose 发射台近景 | 494 → 494 | 437 → 417 | 403 → 383 | 204 → 204 | 304 → 304 |
| ring 环道 / 基地远景 | 391 → 391 | 435 → 415 | 401 → 381 | 199 → 199 | 367 → 367 |
| archivefar 档案馆方向远眺 | 328 → 328 | 435 → 415 | 401 → 381 | 176 → 176 | 368 → 368 |
| haulroad 采矿区公路口 | 312 → **297（−15）** | 423 → 403 | 390 → 370 | 154 → 154 | 411 → 408 |
| haulspot 运矿公路蹲守机位 | 320 → **317（−3）** | 423 → 403 | 390 → 370 | 153 → 153 | 424 → 419 |
| excavator 挖掘机近景 | **329 → 308（−21，−6.4%）** | 423 → 403 | 390 → 370 | 170 → 170 | 428 → 419 |
| excavator2 第二台挖掘机机位 | 283 → 283 | 423 → 403 | 390 → 370 | 145 → 145 | 428 → 419 |
| hauler 运矿车近景 | 320 → **317（−3）** | 423 → 403 | 390 → 370 | 153 → 153 | 433 → 424 |
| truck 运输车动态机位 | 339 → 341（动态，不可比） | 435 → 415 | 401 → 381 | 184 → 184 | 433 → 424 |

> 前 5 个机位（stand / padfront / padclose / ring / archivefar）矿区整块在视锥之外，calls 不随实例化变化（与 BY 时同一观察）；可见 mesh / 材质为全场景 visible 链统计，故仍各 −20。dev `after` 的 `programs` 155、生产 `after-prod` 236，生产 `before` 230 → **+6**（全景单次加载 217 → 221，+4）：一次性实例化 shader 变体编译，未逐项归因（非每帧成本）。`triangles` 动态机位随运矿车 / 运输车位置相位略有出入（haulroad 475,053 → 475,773、excavator 491,338 → 491,562、haulspot 472,378 → 474,562）。

**② 三台同框全景（新增机位，`.tmp/bz-overview.mjs`：站 `[72,50]` 看向 `[76,84]` pitch 0.07，三台挖掘机 + 储运站 + 运矿车同框；生产 before vs after-prod）**

| 状态 | calls | 可见 mesh | 可见材质 | triangles | `render.programs` |
|---|---|---|---|---|---|
| n=2（基准，2 台完工） | 354 → **329（−25，−7.1%）** | 434 → **414（−20）** | 402 → **382（−20）** | 643,638 → **643,638（逐项相同）** | 217 → 221（+4） |
| n=3（解锁 `luna_auto_drone`） | 366 → **318（−48，−13.1%）** | 444 → **406（−38）** | 412 → **374（−38）** | 647,342 → **647,342（逐项相同）** | 217 → 221（+4） |

> `luna-mining-district` 子树 mesh：n=2 85 → 65（−20）；n=3 95 → 57（−38：第 3 台 idle 8 mesh 退出、fleet count 2 → 3）。两个状态下三角数完全相等，说明绘制几何与改前逐三角一致。

**③ 命名家族计数（`.tmp/bz-survey-after.mjs` → `.tmp/bz-survey-after.json`，dev 登舰点全场景可见清单）**

| 家族 | before | after | 说明 |
|---|---|---|---|
| `luna-mining-district`（直属） | 74 mesh / 74 材质 / 12,304 tris | **36 mesh / 36 材质 / 7,000 tris** | −5,304 tris = 两台完工挖掘机全部迁出；余 2 road + 8 idle exc + 5 drill + 11 storage + 10 printer |
| `excavator-fleet`（新增） | — | **18 mesh（全部 InstancedMesh，count=2）/ 18 材质 / 5,304 tris** | 逐桶三角数 = 单台 ×2：armor 24 / seam 24 / warn 48 / window-warm 72 / window-cool 48 / crawler 688 / truss 432 / belt 24 / cockpit 24 / mast 48 / dish 48 / wheel-steel 1,728 / wheel-warn 896 / wheel-teeth 432 / wheel-hub 96 / 三只灯各 224 |
| `mining-hauler` | 11 / 11 / 3,044 | 11 / 11 / 3,044 | 不变 |

> 逐桶材质签名与改前一致：armor `#b8bec6` r.58 m.42 e `ff8a3c` .152 带贴图；seam `#161e26` r.85 m.35；warn `#ff6a1a` r.50 m.50 e .35；crawler `#2e3a44` r.50 m.78 带贴图；truss `#39454f`；belt `#243243`；cockpit `#35455a`；mast `#8fa0b4`；wheel-steel `#46545f` r.42 m.80；wheel-warn `#ff6a1a` @.45；wheel-teeth `#2e3a44`；wheel-hub `#2e3a44` 带贴图；三灯 `#ff3b30` / `#ff6a1a` / `#39ff9e`。全场景：可见 mesh 437 → 417、可见材质 403 → 383、geo 304 不变、tex 175 不变。

**④ 健全性探针（`.tmp/bz-probe-fleet.mjs` → `.tmp/bz-probe-fleet.json`，dev，0 error）**

- 结构：`excavator-fleet` 18 个 InstancedMesh（18 桶 count=2，实例化网格用 `userData.bucket` 标识）；`luna-mining-district` 下子组 mesh 数 `[2,1,1,18,11]`（road×2 / idle exc / drill / fleet 18 / hauler 11 等，合计 65）。
- 位姿：pos `[54,−0.21,80]` / `[76,0.29,82]`，rot `0.3 / −0.5`，scale `1.6 / 1.5`（与 `RIGS` 及 `walkGroundLuna` 贴地一致）；绿灯世界 y `11.05 / 10.19` = y + 4.4·s²，scale `0.3072 / 0.27` = 0.12·s²；triTotal 5,304 = 2 × 2,652；包围球半径 11.2 ~ 13.5。
- 动画：斗轮角 p0→p1 `1.1424 → 0.7481`（Δ −0.3943 ≈ −0.55 × 0.717 s），p2→p3 `0.0767 → −0.2579`（Δ −0.3346）；三灯 opacity 在 0.25–1 波动（实测 red 0.962 / orange 1 / green 0.852）。
- 第三台：解锁 `luna_auto_drone` 后 rigsActive=3 → fleet count=3，新增 `[96,−0.06,82]` rot 0.9 scale 1.7，绿灯 y 12.66 = 4.4 × 1.7²、scale 0.3468，tri 7,956；`luna-mining-district` 子树 mesh 65 → 57；excavator 机位 calls 308 → 297。

**⑤ 观感对照（`screenshots/bz-verify-1/` 共 37 张：`{before,after-prod,after}-{stand,padfront,padclose,ring,archivefar,haulroad,haulspot,excavator,excavator2,truck,hauler}.jpg` + `{before,after-prod}-{overview,overview-3rig}.jpg`）**

- `.tmp/bz-diff-prod.mjs`（生产 to 生产，sharp 逐像素，阈值 >24 / >120）：stand 0.38% / 0.03%、padfront 0.04% / 0.00%、padclose 0.08% / 0.01%、ring 0.44% / 0.26%、archivefar 0.03% / 0.00%、excavator 0.60% / 0.27%、excavator2 0.31% / 0.09%；haulroad 4.53%、haulspot 6.97%、hauler 5.13%、truck 20.42%（运矿车 / 运输车 / 扬尘粒子相位不同，同 BY 口径）。全景：overview 0.42% / 0.10%（R 均值 44.5 vs 47.5，全局红色辉光脉动）、overview-3rig 4.63% / 0.15%（运矿车位置相位 + 辉光）。
- 挖掘机近景差异像素集中在 bbox x[600–900] y[300–500]（斗轮区域），来源 = 斗轮轮齿旋转相位 + 航灯呼吸透明度相位（两次运行截图时刻不同）。裁切对照 `.tmp/bz-{before,after-prod}-excavator-crop.jpg`、`.tmp/bz-{before,after-prod}-excavator2-crop.jpg` 及 4 张 overview 已人工目检：挖掘机外观一致（斗轮橙环 / 轮齿 / 座舱 / 皮带 / 桁架 / 橙红绿三灯位），解锁第三台后三台同框位置一致（最左绿灯 before (431,289) vs after-prod (431,290) px）。

**门禁**：`npm run build` ✓（`tsc -b && vite build` 0 报错）· `npx eslint src` **0 error / 78 warning**（与基线持平；4 个改动文件 0 error，`lunarModels.tsx` 1 条既有未用 disable warning）· `npx vitest run` **41 文件 527 通过** · `node scripts\visual\check-luna-exhibits.mjs` **5/5 PASS**（0 error）· dev / 生产截图、全景脚本、探针 0 error。

> BS → … → BY → BZ 累计（生产口径，登舰点）：calls 1183 → … → 538 → 523 → 523（stand 机位矿区在视锥外故持平），可见 mesh 1127 → … → 452 → 437 → **417（−63.0%）**，可见材质 478 → … → 418 → 403 → **383**。矿区视角：excavator 近景 329 → 308（−6.4%）、haulroad 312 → 297；三台同框全景 354 → 329（n=2）/ 366 → 318（n=3，−13.1%）。帧耗时在 RTX 5060 上仍被 120 Hz rAF 封顶，不据此报收益。

### 数据 / 脚本

| 路径 | 内容 |
|---|---|
| `.tmp/bz-survey.mjs` → `.tmp/bz-survey.json`；`.tmp/bz-survey-after.mjs` → `.tmp/bz-survey-after.json` | BZ-1 踏勘（BY 态）与 BZ-2 后复测：登舰点全场景可见 mesh 清单 + 按命名家族归因 |
| `.tmp/bz-shots.mjs`（`TAG=before\|after\|after-prod`，`BASE` 可指 :5191）→ `.tmp/bz-shots-{before,after,after-prod}.log/.json` · `screenshots/bz-verify-1/` | 11 机位截图 + calls / triangles / visibleMeshes / visibleMaterials / shadowCasters / geometries / programs + 命名子树与 fleet 字段 |
| `.tmp/bz-overview.mjs`（`TAG=before\|after-prod`）→ `.tmp/bz-overview-{before,after-prod}.json` · `screenshots/bz-verify-1/{before,after-prod}-overview*.jpg` | 三台同框全景机位：n=2 与 n=3（解锁 `luna_auto_drone`）两态计数与截图 |
| `.tmp/bz-probe-fleet.mjs` → `.tmp/bz-probe-fleet.json` | dev 探针：fleet 18 桶结构 / 实例位姿 / 斗轮角两次采样 / 三灯 opacity 波动 / 解锁第三台后变化 |
| `.tmp/bz-diff-prod.mjs` | before / after-prod 11 机位逐像素差异（sharp，阈值 >24 / >120）；overview 两张同法另算 |

### 范围 / 已知局限

- **包围球合并**：fleet 18 个实例网格共享按「在作业挖掘机」合并的包围球（半径 11.2~13.5 m）；只看到一台的机位（如 excavator2）另一台也会随之绘制（triangles +2,652 ≈ +0.5%，calls 持平 283），单台实例的剔除粒度换取了 draw call 从 18 台份降到 1 台份，净收益明确。
- **`programs` +6 / +4**：实例化材质（`InstancedMesh` 的 shader 变体）一次性编译，未逐项归因；非每帧成本。
- **投影**：`He3Excavator` 与 `ExcavatorFleet` 均未设 `castShadow`（改前改后一致），投影件计数不变。
- **未动 / 后续候选**：`SM_HabitatModule_*`（GLB 克隆，受 LOD 变体 / 材质覆写 / 逐实例 castShadow 耦合，潜在 −18 主调用 / −12 投影调用）、`luna-cargo-depot`（13 mesh 已近最优，余 collar ×3 可再 −2）、`module-proxy`（仅 2 只在视锥内）、`IceDrill` / `StorageDepot`（单台小件，合桶收益小）、高模展品 4.3M tris 按距离降级；`transport-fleet` 仍为 `frustumCulled={false}`（BX 遗留）。
- **未提交内容**：工作树保留他人 4 项未提交改动（`docs/REFACTOR-STATUS.md` 中 2 行、`src/three/StationPrewarm.tsx`、`src/ui/GalleryFilmPlayer.tsx`、`scripts/visual/shot-station-exterior.mjs`），本轮提交只含 BZ 的 4 个源文件与文档节。
---

## 空间站内景渲染热点 · 阶段 CA：匿名零件按材质合并（空间站到达厅 calls 937 → 572（−38.9%）、环廊中庭机位 620~703 → 338~416（−38.6%~−44.5%）；全场景可见 mesh 753 → 472，材质 / 几何 737 → 456，3D 视口画面逐像素几乎无差）（2026-12-21）

**起因**：BZ 把月面外围热点（挖掘机 / 运输队）压下去之后，空间站内景成为全游戏最大的单帧渲染热点：BZ 后 dev 到站 baseline 中庭正对核心机位 937 calls / 753 可见 mesh / 737 个独立材质（几乎 1 mesh = 1 材质 = 1 几何，draw call 率 1.24×），另有 50 盏点光。CA-1 用 `.tmp/ca-anon-pos.mjs`（匿名 mesh 按世界坐标 / gtype / 材质 / 颜色聚类，`.tmp/ca-anon-pos.json` 263 行 / 66 组）把当时 263 个无名 mesh 全部归因到 5 个文件的 6 段代码；本轮把它们按「同材质同参数的静态小件并 1 个合并几何」处理，不动任何灯、碰撞、交互门与动态件。

**CA-1 归因（改前：753 可见 mesh 中 263 个匿名）**：

| 来源 | 改前 mesh / 材质 | 结论 |
|---|---|---|
| `StationInteriorFX.tsx` · `CoreHoloHalo` | 66 mesh / 66 材质 / 66 几何（+2 动 opacity 圆柱） | 56 只细刻度 Box `#ff9a5a` T.45 + 8 只主刻度 Box `#ffd0a8` T.9（r 3.455 环绕）+ 上下描边环 Torus ×2 `#ffc79a` T.65 → **3 个合并 mesh**（major / minor / trim），动 opacity 的底带圆柱与 `station-atrium-halo` 环（useFrame 改 ref 材质）原样保留 |
| `StationInteriorFX.tsx` · `HolographicConsole` | 22 mesh / 22 材质（其中 12 只吊装投影器 + 3 只轨道环） | 6 灯座 Cylinder → 1、6 光锥 Cone → 1、3 轨道环（两圈弱环同参数）→ 2（dim 合并 / bright 单圈）→ 共 **22 → 12**（吊装环 / 全息地球双面片 / 扫描环 / 基座环不动） |
| `StationInteriorFX.tsx` · `RingGuide` | 26 mesh（24 引导点 Box + 2 导视光环 Torus） | 24 点 → 1（`station-ring-guide-dots`）、两环 → 1（`station-ring-guide-rings`）；扶手管 / 桥架管保留 |
| `StationInteriorFX.tsx` · `TelemetryScreens` | 3 屏框 Plane / 3 独立材质 | 3 屏框 → 1（`station-telemetry-frames`，按各屏 ry 旋转 + 平移烘焙）；扫亮带 / 屏幕贴图 / 点光保留 |
| `stationInteriorDressing.tsx` · `AtriumRailing` | 52 mesh / 52 材质 | 玻璃圆柱 1 + 栏杆 51 件（3 道环绕 Torus + 24 立柱 + 24 分格肋）→ 玻璃原样 + **`station-atrium-rail` 1 个合并几何**（Torus 环 rotateX(−π/2) 平移 + 立柱 / 分格肋 Box 用 `Matrix4.makeRotationY(-a).setPosition` 烘焙）→ **52 → 2** |
| `stationInteriorDressing.tsx` · `AtriumCoreDressing` | 90 mesh / 90 材质 / 90 几何 / 9 张屏贴图 | 舱板（两色）/ 竖肋 / 缝 / 屏框 / 橙条 / 数据脊（金属盖 ×2 + 深色轨 + 横挺）/ 发光条（3 斜条 + 2 竖条，顶点色 × Additive × op .8 等价替换 color×opacity）分组各并 1；8 块屏贴图改 **4×2 图集**（1280×960 `makeAtriumPanelAtlas()`，逐格 `drawAtriumPanel()`，屏面 UV 逐格重写 + 2 px 防渗色内缩）→ **90 → 14**（含 `station-atrium-core-glass` / 数据脊 Plane / `station-atrium-crown` 保留） |
| `stationInteriorAirlock.tsx` · `StationWindowBand` | 27 mesh（24 窗梃 + 2 窗框 Torus + 1 玻璃） | 24 窗梃 → `station-window-band-mullions`、2 窗框 → `station-window-band-frames`，玻璃原样 → **27 → 3** |
| `StationInterior.tsx` · `StationVisuals` | 29 个匿名 RBox + 11 只立柱胶囊灯 = 40 mesh / 40 材质 | 电梯门套 ×3 → `station-lift-frame`；呼梯灯条 ×2 + 月港青灯条 ×2 → `station-teal-markers`；月港闸墙分格缝 ×4 → `station-luna-seams`；百叶 ×10 → `station-luna-louvers`；加强肋 ×2 → `station-luna-ribs`；检修盖板 ×2 → `station-luna-hatches`；月港门套 ×3 → `station-luna-door-frame`；立柱灯 ×11 → `station-column-fixtures` → **40 → 8**（新增 `StationDoorDressing` / `StationColumnFixtures`；门口暖白点光、灯表与顺序、`InteractionDoor`、主墙板 / 踢脚 / 顶收边原样） |

**CA-2 改动（5 个源文件，全部 R3F 声明式合并几何，不动灯 / 碰撞 / 交互 / 动态件）**：

| # | 文件 | 内容 |
|---|---|---|
| 1 | `src/three/station/StationAstroneerKit.tsx` | 新增导出 `mergedRBoxes(specs)`（复刻 RBox：`RoundedBoxGeometry(w,h,d,2,max(.002,min(rad,minSide·.45)))`，可选 Euler 旋转 + 平移后 `mergeGeometries` 一次合并），供站内多组圆角盒装饰件复用；带单行 eslint 豁免，使全仓 warning 保持 78 条不增 |
| 2 | `src/three/stationInteriorDressing.tsx` | 顶部 import `mergeGeometries`；新增模块级常量 `RAIL_*`、`PANEL_W/H`、`ATLAS_COLS/ROWS`、`ATRIUM_METAL/DARK`、`SCREEN_ANGLES`、`SPINE_A`、`mergeAndDispose()`、`paintFlat()`；`buildAtriumRailGeo()`；`drawAtriumPanel()`（从旧 `makeAtriumPanelTexture` 拆出）+ `makeAtriumPanelAtlas()`；`buildAtriumPanels(even)` / `buildAtriumRibs()` / `buildAtriumSeams()` / `buildAtriumScreens()` / `buildAtriumSpine()`；`AtriumRailing` 改为 2 mesh、`AtriumCoreDressing` 改为 14 mesh（useMemo 构建 + `useDisposeOnUnmount` 释放 11 个几何 + effect 释放 atlas / spineTex） |
| 3 | `src/three/StationInteriorFX.tsx` | 新增 `mergeGeometries` import + 模块级 `mergeAndDispose()`；`HolographicConsole.consoleGeos`（lamps / cones / orbitDim / orbitBright，`useDisposeOnUnmount` 释放）；`CoreHoloHalo.haloGeos`（`buildTicks(true/false)` 按 `i%8===0` 分主 / 细刻度 + trim 两环）；`RingGuide.guideGeos`（dots / rings）；`TelemetryScreens.frameGeo`（3 屏框按 `makeRotationY(s.ry).setPosition(s.x,1.45,s.z)` 合并 + `useDisposeOnUnmount`）；JSX 新增名 `station-atrium-halo-ticks-major/minor`、`station-atrium-halo-trim`、`station-ring-guide-rings/dots`、`station-telemetry-frames` |
| 4 | `src/three/stationInteriorAirlock.tsx` | 新增 `mergeGeometries` import；模块级 `WINDOW_BAND_H = 1.12 / WINDOW_BAND_Y = 0.96`、`buildWindowBandFrames()`、`buildWindowBandMullions()`；`StationWindowBand` 用两个 useMemo + `useDisposeOnUnmount`，JSX 改为玻璃 + `station-window-band-frames` + `station-window-band-mullions` |
| 5 | `src/three/StationInterior.tsx` | 新增 import `mergeGeometries`、`mergedRBoxes`、`useDisposeOnUnmount`；模块级 `LIFT_FRAME_MAT` / `TEAL_MARKER_MAT` / `COLUMN_LAMP_MAT` / `RBoxSpec` 与 8 个 builder（`buildLiftFrame` / `buildTealMarkers` / `buildLunaSeams` / `buildLunaLouvers` / `buildLunaRibs` / `buildLunaHatches` / `buildLunaDoorJamb` / `buildColumnFixtures`）；新增组件 `StationDoorDressing`（7 mesh，站内绝对坐标）与 `StationColumnFixtures`（1 mesh）；`StationVisuals` 内立柱 `STATION_COLUMNS.map` 改为只返回 `<pointLight>` 并紧跟 `<StationColumnFixtures />`，电梯门套 / 呼梯灯条 / 月港闸墙 6 组 RBox 统一替换为 `<StationDoorDressing />` |

**验收**

**① 11 机位截图 + 渲染计数（同一机位同口径：`.tmp/ca-shots.mjs`，dev :5190 `before`（改前跑两次，逐项完全一致）→ `after`（改后）；生产 `npm run build` 后对 :5191 跑 `after-prod`：calls / tris / mesh / mats / geos / lights 与 dev `after` **逐项相同**、0 error）**

| 机位 | `render.calls` before → after | 变化 | triangles before → after | 说明 |
|---|---|---|---|---|
| spawn 到站厅默认 | 937 → **572** | **−365（−38.9%）** | 298,653 → 299,261（+0.2%） | 全游戏空间站最重机位 |
| atrium-0 中庭 0° | 652 → **378** | **−274（−42.0%）** | 219,613 → 222,301（+1.2%） | |
| atrium-spine 中庭正对数据脊 | 620 → **345** | **−275（−44.4%）** | 237,571 → 240,079（+1.1%） | |
| atrium-60 中庭 60° | 609 → **338** | **−271（−44.5%）** | 228,607 → 232,781（+1.8%） | |
| atrium-120 中庭 120° | 703 → **408** | **−295（−42.0%）** | 250,329 → 252,765（+1.0%） | |
| atrium-180 中庭 180° | 678 → **416** | **−262（−38.6%）** | 236,294 → 239,136（+1.2%） | |
| ring-luna 环廊（观测舱方向） | 191 → **168** | −23（−12.0%） | 166,254 → 169,910（+2.2%） | |
| ring-window 环廊（MOSS 舱方向） | 129 → **128** | −1 | 164,895 → 170,911（+3.7%） | |
| hall-lift 电梯厅 | 129 → **126** | −3 | 117,226 → 117,826（+0.5%） | |
| hall-airlock 气闸厅 | 915 → **550** | **−365（−39.9%）** | 268,133 → 268,741（+0.2%） | |
| ring-90 环廊 90°（遥测屏） | 175 → 175 | 0 | 154,361 → 160,379（+3.9%） | 该机位视锥内合并件少 |

> 全场景（views 无关，独立于相机）：可见 **mesh 753 → 472（−281）**、可见 **材质 737 → 456（−281）**、**几何 737 → 456**、**lights 50 不变**（未动任何灯）、`geoMem` 936 → 659、`texMem` 246 → 239（dev；生产 234）；`render.programs` dev 127 → 131（+4：新增 1 个 vertexColors Basic 加色变体 + 合并材质组合触发的 shader 变体，未逐项归因；非每帧成本）。`triangles` 普遍 +0.2%~+3.9%：合并后的几何不再按「件」被视锥剔除，同一批小件整体进入 draw（多画的是本来就在附近的刻度和栏杆弧段，实测绝对增幅 ≤ 6.0k tris），换取 draw call −40% 上下，净收益明确。
>
> 对照 CA-1 预期：预计合并节省 −281 mesh（栏杆 50 + 中庭核心 76 + 全息台 10 + 光环刻度 63 + 导视环 24 + 遥测屏框 2 + 窗带 24 + 门区 / 立柱灯 32），实测 **−281，逐件吻合**。

**② before / after 逐机位像素差（`.tmp/ca-diff.mjs before after` → `screenshots/ca-verify-1/diff-before-vs-after.json`；无头浏览器 canvas 解码 800×450（原图 1600×900 等比）、掩蔽右下 / 底部 HUD 提示区，阈值按 RGB 通道最大差 >8 / >24）**

| 机位 | 平均通道差 | 最大单像素差 | >8 像素占比 | >24 像素占比 |
|---|---|---|---|---|
| spawn | 0.63 | 82 | 0.11% | 0.04% |
| atrium-0 | 0.26 | 73 | 0.35% | 0.11% |
| atrium-spine | 0.24 | 163 | 0.39% | 0.14% |
| atrium-60 | 0.36 | 98 | 0.17% | 0.06% |
| atrium-120 | 0.50 | 134 | 0.30% | 0.09% |
| atrium-180 | 0.45 | 159 | 0.14% | 0.04% |
| ring-luna | 0.38 | 72 | 0.05% | 0.01% |
| ring-window | 0.47 | 218 | 0.64% | 0.04% |
| hall-lift | 0.25 | 77 | 0.05% | 0.01% |
| hall-airlock | 0.66 | 24 | 0.03% | 0% |
| ring-90 | 0.23 | 118 | 0.04% | 0.02% |

> 全部 11 机位平均通道差 ≤ 0.66、>8 像素 ≤ 0.64%（约合 1600×900 下 4,600 像素以内，且多数集中在动画件上）：差异来自两次运行截图时刻不同的**动态元素**——`CoreHoloHalo` 环 / 底带的脉冲 opacity、`TelemetryScreens` 扫亮带高度与透明度、`EmergencyBeacons` 六灯呼吸相位、全息地球 / 云层慢转、`station-dust-motes` 尘埃与 `station-light-shafts` 漂移。静态几何 / 材质 / 贴图（图集 UV、顶点色发光条、栏杆弧段、舱板与肋、窗梃、门套与百叶）无可见差异。

**③ 命名家族计数（`.tmp/ca-station-survey.mjs` → `.tmp/ca-station-survey.json`（before，753 行 / 匿名 263）vs `.tmp/ca-station-survey-after.mjs` → `.tmp/ca-station-survey-after.json`（after，472 行 / 匿名 103））**

| 家族 | before | after | 说明 |
|---|---|---|---|
| `station-atrium-railing` 子树 | 52 mesh | **2** | `station-atrium-glass` + `station-atrium-rail` |
| `station-atrium-core-dressing` 子树 | 90 mesh | **14** | panels-a/b、ribs、seams、screen-frames、screens（图集）、screen-bars、spine 6 件（caps/dark/core-glass/glow/数据脊 Plane/cross）、crown |
| `CoreHoloHalo`（刻度 / 描边） | 66 匿名 mesh | **3**（ticks-major / ticks-minor / trim） | + 动 opacity 底带与 `station-atrium-halo` 环 2 件保留 = 5 |
| `HolographicConsole` 整组 | 22 mesh | **12** | 投影器 12 → 2（lamps / cones），轨道环 3 → 2，吊装环 / 地球双面片 / 扫描环 / 基座环 / 光柱保留 |
| `RingGuide` | 26 匿名 mesh | **2**（rings / dots） | 扶手管、桥架管 2 mesh 保留 |
| `TelemetryScreens` 屏框 | 3 匿名 mesh | **1**（`station-telemetry-frames`） | 扫亮带 / 屏面 / 点光保留 |
| `StationWindowBand` | 27 匿名 mesh | **3**（玻璃 + frames + mullions） | |
| `StationDoorDressing`（门区 7 组） | 29 匿名 RBox | **7**（lift-frame / teal-markers / luna-seams / luna-louvers / luna-ribs / luna-hatches / luna-door-frame） | |
| `StationColumnFixtures` | 11 只 `station-column-fixture-{i}` | **1**（`station-column-fixtures`） | 灯表 / 顺序 / 强度不变 |
| 匿名 `(anon)` 合计 | 263 | **103** | 剩余为 13 只 Plane Basic 贴图面板（EMU 陈列面 / 站牌等）、`#c6ccd3`/`#263847` Box 各 6、RBox `#c6ccd3` 5 / `#98a1a9` 4、气闸区零件等 |

**④ 观感对照（`screenshots/ca-verify-1/`：`{before,after,after-prod}-{spawn,atrium-0,atrium-spine,atrium-60,atrium-120,atrium-180,ring-luna,ring-window,hall-lift,hall-airlock,ring-90}.jpg` 共 33 张 + 3 份 stats json + `diff-before-vs-after.json`）**

- 人工目检 6 组：`spawn`（到站厅气闸双门 A1/A2、领航员号站牌、地面青橙导光带、左侧立柱暖光）、`atrium-60` / `atrium-120`（中庭内筒：栏杆弧段与立柱 / 分格肋、核心深色柱与青环、橙色信息带、顶部悬吊板与银灰柱帽）、`atrium-0` / `atrium-spine`（内筒舱板 / 竖肋 / 缝、栏杆护栏）、`ring-window`（MOSS 舱橙红发光条、舱壁、外窗与地球）、`ring-luna`（观测舱穹顶、ZARYA 灯箱、立柱与环廊）、`hall-lift`（电梯门套、门外框、呼梯青色灯条、EARTH 电梯牌）——before / after 视觉一致，无错位、无缺失件、无材质变色；`station-atrium-screens` 图集未出现串格或错位。

**门禁**：`npm run build` ✓（`tsc -b && vite build` 0 报错）· `npx eslint src` **0 error / 78 warning**（与 BZ 基线持平；5 个改动文件 0 error，`mergedRBoxes` 单行豁免避免新增 react-refresh 告警）· `npx vitest run` **41 文件 527 通过** · `node scripts\visual\check-luna-exhibits.mjs` **5/5 PASS**（0 error）· dev / 生产截图、survey、diff 脚本 **0 error**。本阶段为纯 3D 几何合并、未改 CSS / React 交互 / 游戏逻辑，AGENTS.md 的「地月切换 / 建造放置 / 时间倍速 / 资源结算」核心路径在 BZ 已验证、本轮未重测。

> BS → … → BZ → CA（空间站内景，dev 同口径）：到站厅默认机位 calls 937 → **572（−38.9%）**，中庭五机位 609~703 → **338~416（−38.6%~−44.5%）**，气闸厅 915 → 550；全场景可见 mesh 753 → **472**、材质 737 → **456**、几何 737 → **456**。帧耗时在 RTX 5060 上仍被 120 Hz rAF 封顶，不据此报收益。

### 数据 / 脚本

| 路径 | 内容 |
|---|---|
| `.tmp/ca-anon-pos.mjs` → `.tmp/ca-anon-pos.json` | CA-1 匿名 mesh 归因：按世界坐标 / gtype / 材质 / 颜色聚类 263 条匿名 mesh（66 组） |
| `.tmp/ca-station-survey.mjs` → `.tmp/ca-station-survey.json`；`.tmp/ca-station-survey-after.mjs` → `.tmp/ca-station-survey-after.json` | CA-1 改前 / CA-2 改后逐 mesh 盘点（命名家族 / 材质复用 / 几何复用 / 全场景计数） |
| `.tmp/ca-shots.mjs`（`node .tmp/ca-shots.mjs before\|after\|after-prod [--base=http://127.0.0.1:5191]`）→ `screenshots/ca-verify-1/{before,after,after-prod}-stats.json` | 11 机位截图 + `render.calls` / triangles / 可见 mesh / 材质 / 几何 / lights / programs / geoMem / texMem |
| `.tmp/ca-diff.mjs`（`node .tmp/ca-diff.mjs before after`）→ `screenshots/ca-verify-1/diff-before-vs-after.json` | before / after 11 机位逐像素差（无头 Edge canvas 解码；掩蔽 HUD 区；mean / max / >8 / >24） |

### 范围 / 已知局限

- **三角数小幅上升（+0.2%~+3.9%）**：合并几何的整体包围球大于逐件，视锥剔除粒度变粗（例如光环刻度整圈 64 只不再只画朝向镜头的一半）；实测绝对量 ≤ +6.0k tris / 机位（~299k 基数），换 calls −38.9%~−44.5%。
- **`programs` +4（dev 127 → 131）**：合并发光条引入 `vertexColors` 的 Basic 加色材质变体、合并后材质 flags 组合变化，一次性 shader 编译，未逐项归因；非每帧成本。生产 `after-prod` programs 199 与 dev 不可横向比较（打包差异），仅作记录。
- **保留未并**：`EmergencyBeacons` 6 球（各自 useFrame 逐帧改 opacity、相位不同）、`station-window-earth` / `station-window-clouds`、`station-atrium-halo` 环与底带（动 opacity）、`station-light-shafts` 10 只各自 ShaderMaterial 的 SoftLightShaft（合并需改写 ShaderMaterial 为逐顶点透明度属性，风险中等，本轮不做）、遥测屏扫亮带与屏面（动件 / 贴图各异）、气闸区 BufferGeometry 件。
- **未动 / 后续候选**：空间站仍 50 盏点光（灯 shader 编译 + 每灯逐像素开销高，但减灯会改视觉，需另行确认口径）；剩余 103 匿名 mesh（13 只 Plane Basic 贴图面板、`#c6ccd3`/`#263847` Box 各 6 等，单个合桶收益 ≤ 12 call，可作 CA-4）；`earth-settled` 视图 526 calls vs 264 mesh 的 2 倍调用率（疑似双通道渲染）未调查；`station-light-shafts` 10 → 1。
- **未提交内容**：工作树保留他人 4 项未提交改动（`docs/REFACTOR-STATUS.md` 中 2 行、`src/three/StationPrewarm.tsx`、`src/ui/GalleryFilmPlayer.tsx`、`scripts/visual/shot-station-exterior.mjs`），本轮提交只含 CA 的 5 个源文件与文档节（文档用 `git show HEAD:` 版本追加 §CA 写成 blob 进 index，不带入他人工作树改动）。
---

## 地球视图卫星 GLB 合并 + 空间站光柱单材质 · 阶段 CB：地球视图 calls 524 → 426（−18.7%）、卫星网格 157 → 59、空间站到站厅 572 → 558（2026-12-21）

**起因**：CA 把空间站匿名装饰件压掉 281 个 mesh 后，CB-1 跨上下文重新踏勘（`.tmp/cb-survey.mjs` → `.tmp/cb-survey.json`）发现下一个热点是**地球视图的 12 颗卫星 GLB**：`earth-settled` 共 264 行可见 mesh，其中 `earth-sat-0..11` 占 **157 个 mesh（59.5%）**、137 个独立材质——每颗卫星是 1 个 GLB 按导出子网格原样挂进来（朱诺号 `sat-10` 单颗 41 mesh / 184k tris，TDRS `sat-5/6/7` 各 13 mesh），且全部是 `MeshStandard/Physical`、无蒙皮无形变。另查明地球视图 calls 526 ≈ 2×264 是 PostFX 的 N8AO 深度 / 法线预通道把每个不透明 mesh 再画一遍，不是多通道 bug。空间站剩余 472 行里，`station-light-shafts` 组为 9 根各自 `new ShaderMaterial` 的锥形体积光 + 1 只 emitter ring（10 mesh / 10 材质 / 10 份同构 shader），是站内仅存的可合并动态件。

**CB-1 归因（地球视图 264 行）**：

| 来源 | 改前 mesh / 材质 | 结论 |
|---|---|---|
| `earth-sat-0..11`（卫星 GLB 12 颗） | 157 mesh / 137 材质 | sat-10 41、sat-3 16、sat-9 15、sat-4 14、sat-5/6/7 各 13、sat-8/11 各 10、sat-0 6、sat-1 5、sat-2 1；材质全 Standard/Physical、emissive 黑、无蒙皮；sat-0/1/4/8/9/11 带各自独立 map（逐件 uuid 不同，无法跨件合并贴图）；sat-3/5/6/7/10 无贴图、仅颜色与少数 roughness 档不同 → 按「材质签名分桶 + 顶点色」合并 |
| 卫星信标 / 光晕 | 24 只 SphereBasic（12 `#ffd9a0` 静态 + 12 `#ffb545` 逐帧改 opacity） | 保持原样（逐帧动 opacity） |
| 其余匿名 89 | 16 Cylinder `#c9e2f0` Standard + 16 Ring `#80c8ff` + 12 Cylinder `#80c8ff` + 12 Cylinder `#dff2ff` + 4 Cylinder `#bfefff` 等 | 本轮不动（未定位来源，列为后续候选） |
| 空间站 `station-light-shafts`（`StationInteriorFX.tsx`） | 10 mesh / 10 ShaderMaterial（9 根 `ConeGeometry(r,h,24,1,true)` 光柱 + 1 只 ring emitter） | 9 根光柱烘焙为 1 个合并几何（逐顶点 `aOpacity` 承接原 uniform `uOpacity`）+ 1 个 ShaderMaterial；emitter ring 保留 → **10 → 2** |

**CB-2 改动（2 个源文件，纯 3D 合批，不动灯 / 碰撞 / 交互 / 动态逻辑）**：

| # | 文件 | 内容 |
|---|---|---|
| 1 | `src/three/earth/EarthSatellites.tsx` | 新增 `mergeGeometries` import；模块级 `satNum` / `satColor` / `satMaterialSignature`（`SAT_TEX_KEYS` 23 项 uuid + `SAT_NUM_KEYS` 24 项数值 toFixed(3) + `SAT_COLOR_KEYS`（emissive / specularColor / attenuationColor / sheenColor，**`color` 不入签名**）+ `SAT_VEC2_KEYS`）与 `satGeometrySignature`（属性名排序 + `idx\|nidx`）；`buildMergedSatellite(scene)`：`updateMatrixWorld(true)` → 收集可见、非数组材质、非 SkinnedMesh、无 morphAttributes 的 mesh → 沿用旧 `Box3.setFromObject` 口径求包围盒 size/center → 按「材质签名‖几何签名」分桶 → 每桶 `clone().applyMatrix4(matrixWorld)` 后 `mergeGeometries(geos,false)`；**单件直接挂原几何**；**多件同色复用首材质，异色则 `first.clone()` 置 `color='#ffffff'` + `vertexColors=true` 并逐件写线性 RGB `color` 属性**；合并失败兜底逐件挂；模块级 `satMergedCache` 按 GLB url 缓存（TDRS 三颗共用一份；合并成功后中间克隆几何即时 dispose；与旧 `scene.clone()` 共享几何的常驻口径一致）。`Satellite` 组件改为 `merged = useMemo(getMergedSatellite(url, scene))`，`scale = sizeM*0.004/max(size)`、`center = merged.center*scale`，JSX 外层组保留 `ref` / `lookAt`，内层组 `scale` + `position=[-cx,0,-cz]` 复刻旧 `cloned` 的 scale/position，逐 part 挂 `<mesh raycast={RAYCAST_OFF}>` |
| 2 | `src/three/StationInteriorFX.tsx` | 删 `SoftLightShaft` 组件；新增 `type ShaftSpec` + `buildShaftGeometry(shafts)`（每根 `ConeGeometry` `translate(x, 2.27-h/2, z)` 后写 `aOpacity` 顶点属性 → `mergeGeometries` → 释放中间几何）；`StationLightShafts` 改为 `specs = useMemo(...)`（9 根光柱参数 + emitter 引用）、`geo = useMemo(buildShaftGeometry)`、单个 `ShaderMaterial`（vertex 增 `attribute float aOpacity; varying float vO`，fragment `texA * soft * vO`，其余 `AdditiveBlending / depthWrite false / DoubleSide / toneMapped false` 原样）→ JSX `<mesh geometry={geo} material={material} />` + emitter ring 原样，组名 `station-light-shafts` 不变 |

> 过程中发现并修正一处自造回退：初版把 `color` 写进了 `SAT_COLOR_KEYS`，导致「异色同参」被强行拆桶（sat-10 只并到 24、TDRS 13 件完全没并）；把 `color` 移出签名后，异色件才走顶点色合并路径（sat-10 41 → 1、sat-5/6/7 各 13 → 3）。

**验收**

**① 渲染计数（同一机位同口径：`.tmp/cb-shots.mjs`，dev :5190 `before` → `after`；生产 `npm run build` 后对 :5191 跑 `after-prod`；0 error）**

| 机位 | `render.calls` before → after | 变化 | triangles before → after | mesh before → after | mats before → after |
|---|---|---|---|---|---|
| earth-default（地球视图，两次采样逐项相同） | 524 → **426** | **−98（−18.7%）** | 557,540 → 557,540（±0） | 261 → **163**（卫星 157 → **59**） | 223 → **156** |
| station-spawn 到站厅 | 572 → **558** | −14（−2.4%） | 299,261 → 299,309（+48） | 472 → **464** | 456 → **448** |
| station-atrium60 中庭 60° | 338 → **332** | −6（−1.8%） | 232,781 → 233,021（+240） | 472 → 464 | 456 → 448 |
| station-ring90 环廊 90° | 175 → 175 | 0 | 160,379 → 160,763（+384） | 472 → 464 | 456 → 448 |

> 地球视图（差值与卫星 mesh 减少量严格 1:1）：可见 mesh −98、卫星 mesh −98、材质 −67、几何 −78、`geoMem` 230 → **152**（−78）、`texMem` 125 不变、lights 3 / points 4 不变；`render.programs` dev 38 → **41（+3）**：合并出的 `vertexColors` Standard / Physical 材质各自新增一份 shader 变体（一次性编译，非每帧成本，未逐项归因）。N8AO 预通道使 calls 降幅 = −98 mesh × 2 通道。
>
> 空间站：可见 mesh 472 → **464（−8）**＝9 根光柱 → 1 个合并几何（emitter ring 保留，`station-light-shafts` 组内实测 2 mesh：合并 shader 432 tris + ring 48 tris，属性 `position/normal/uv/aOpacity`）；材质 / 几何 456 → **448**、`geoMem` 416 → **409**、`texMem` 108 不变、lights 50 不变、`programs` 86 不变。`triangles` +48 / +240 / +384 = 原先被视锥剔除的 1 / 5 / 8 根光柱随合并几何整体进入 draw（每根 48 tris，属于透明加色低权重光柱），换取 call 与 shader 份数下降。
>
> 生产 `after-prod`：`earth-default` / `earth-default-2` / `station-atrium60` / `station-ring90` 的 calls / tris / mesh / mats / geos / lights / programs / geoMem / texMem 与 dev `after` **逐项相同**（426/426/332/175、earth programs 41、station programs 106、0 error）。`station-spawn` 生产快照为 calls 543 / tris 273,817 / programs 74 / geoMem 397 / texMem 98，低于 dev 的同机位——mesh / mats / geos 与 dev 完全一致（464 / 448 / 448），差值来自生产代码分包冷加载下到站 18 s 快照时部分延迟资源尚未就绪（1.4 s 后拍的 atrium60 即与 dev 逐项一致），非本轮回归。

**② 卫星几何等价性（`.tmp/cb-sat-eq.mjs before|after` → `.tmp/cb-sat-eq-before/after.json`；与在轨相位无关的局部空间不变量：各 `earth-sat-i` 子树的 mesh 数 / 材质数 / 三角数 / 顶点数 / 局部包围盒 / 颜色表）**

| 卫星 | mesh before → after | mats before → after | tris / verts / 包围盒 |
|---|---|---|---|
| sat-0（物理材质，带独立贴图） | 6 → 6 | 6 → 6 | 6,642 / 7,565 / = |
| sat-1 | 5 → 5 | 5 → 5 | 7,672 / 23,016 / = |
| sat-2 | 1 → 1 | 1 → 1 | 5,836 / 3,112 / = |
| sat-3（无贴图，Standard×12 + Physical×4） | 16 → **3** | 16 → **3** | 25,292 / 15,027 / = |
| sat-4（逐件独立贴图 ×13） | 14 → 14 | 14 → 14 | 97,795 / 124,297 / = |
| sat-5 / 6 / 7（TDRS，无贴图） | 各 13 → **3** | 各 13 → **3** | 各 2,964 / 2,003 / = |
| sat-8（双组同图） | 10 → **9** | 9 → 9 | 17,124 / 24,332 / = |
| sat-9 | 15 → **5** | 7 → **5** | 39,257 / 39,233 / = |
| sat-10（朱诺号，无贴图 41 件） | 41 → **1** | 41 → **1** | 184,407 / 553,221 / = |
| sat-11 | 10 → **6** | 7 → **5** | 32,096 / 20,776 / = |
| **合计** | **157 → 59（−98）** | 145 → 58 | 12 颗 tris / verts / 包围盒逐项相等 |

> 顶点色还原校验（`.tmp/cb-sat-colors.mjs`：读合并网格 `color` 属性线性值转 sRGB hex，对照 before 探针各卫星颜色表）：sat-3 8/8、sat-5/6/7 各 12/12、sat-10 24/24 逐色吻合，无多出颜色（`BAD 0`）；sat-9 合并件 4 色 + 保留原材质 1 色 = 原 5 色。`Satellite` 外包盒（旧 `Box3.setFromObject` 口径）与缩放系数因 mesh 合并后整体包围盒仍在原局部 scale + position 下挂载而保持一致。
>
> 其它探针：`.tmp/cb-sat-eq.mjs after` 0 error；`.tmp/cb-shaft-probe.mjs` 确认 `station-light-shafts` 组 2 mesh、无 console 报错/警告（仅一条既有 `THREE.Clock` 弃用提示，与本轮无关）。

**③ 空间站三机位像素差（`.tmp/cb-diff.mjs before after` → `screenshots/cb-verify-1/diff-before-vs-after.json`，无头 Edge canvas 解码 800×450，RGB 通道最大差）**

| 机位 | 平均通道差 | 最大单像素差 | >8 像素占比 |
|---|---|---|---|
| station-spawn | 0.478 | 211 | 0.38% |
| station-atrium60 | 0.280 | 74 | 0.06% |
| station-ring90 | 0.337 | 62 | 0.03% |

> 三级都 ≤ CA 同口径量级（CA 平均 ≤ 0.66、>8 ≤ 0.64%）：差异来自动态件（尘埃漂移、尘埃 / 光环脉冲、遥测扫亮带、应急灯呼吸）与原本被视锥剔除、合并后进入视野的少数光柱；地球视图卫星位置随真实时钟在轨漂移，无法逐像素比对，以 ② 的结构等价性与顶点色校验为准。

**④ 观感对照（`screenshots/cb-verify-1/`：`{before,after,after-prod}-{earth-default,earth-default-2,station-spawn,station-atrium60,station-ring90}.jpg` 共 15 张 + 3 份 stats json + `diff-before-vs-after.json`）**

- 人工目检：`earth-default` 地球 / 大气辉光 / 晨昏线 / 卫星信标点列与星际背景无变化；`station-spawn`（到站厅气闸双门 A1/A2、领航员号站牌、青橙地面导光带、顶灯光柱体积光）、`station-atrium60` 与 `station-ring90` 的环廊 / 中庭 / 光柱与 before 一致，无缺件、无错位、无材质变色。

**门禁**：`npm run build` ✓（`tsc -b && vite build` 0 报错）· `npx eslint src` **0 error / 78 warning**（与 CA 基线持平；改动文件 0 error，`EarthSatellites.tsx` 仅余既有 `SATELLITE_FLEET` 导出的 react-refresh 告警）· `npx vitest run` **41 文件 527 通过** · `node scripts\visual\check-luna-exhibits.mjs` **5/5 PASS**（0 error）· dev / 生产截图、卫星等价探针、像素差脚本 **0 error**。本阶段为纯 3D 几何合批，未改 CSS / React 交互 / 游戏逻辑，AGENTS.md 的「地月切换 / 建造放置 / 时间倍速 / 资源结算」核心路径在 BZ 已验证、本轮未重测。

> 累计：BS → … → CA → CB（dev 同口径）：空间站到站厅 calls 937 → 572 → **558**；地球视图 calls 524 → **426（−18.7%）**、可见 mesh 261 → **163**、卫星 mesh 157 → **59**。帧耗时在 RTX 5060 上仍被 120 Hz rAF 封顶，不据此报收益。

### 数据 / 脚本

| 路径 | 内容 |
|---|---|
| `.tmp/cb-survey.mjs` → `.tmp/cb-survey.json` | CB-1 跨上下文快照（luna-stand / luna-archive-high / luna-mining-overview / earth-settled / station 的 calls、rows、lights、programs 与命名家族 Top） |
| `.tmp/cb-probe-sat.mjs` / `.tmp/cb-probe-sat2.mjs` → `.tmp/cb-probe-sat(.2).json` | 12 颗卫星逐 mesh 材质探针（matType / color / metal / rough / map uuid / transparent / opacity / side / tris；第二份补 mapUuid / normalMap / roughnessMap / Physical 专有 / groups / 属性名） |
| `.tmp/cb-sat-eq.mjs`（`node .tmp/cb-sat-eq.mjs before\|after`）→ `.tmp/cb-sat-eq-{before,after}.json` | 卫星几何等价性探针（各星 mesh / mats / tris / verts / 局部包围盒 / 颜色表） |
| `.tmp/cb-sat-colors.mjs` | 合并网格顶点色 ↔ before 材质颜色表逐色校验（`BAD 0`） |
| `.tmp/cb-merge-warn.mjs` / `.tmp/cb-shaft-probe.mjs` | 地球视图 console 警告/错误监听；`station-light-shafts` 组内结构探针 |
| `.tmp/cb-shots.mjs`（`node .tmp/cb-shots.mjs before\|after\|after-prod [--base=http://127.0.0.1:5191]`）→ `screenshots/cb-verify-1/{before,after,after-prod}-stats.json` | 5 机位截图 + 渲染计数 |
| `.tmp/cb-diff.mjs`（`node .tmp/cb-diff.mjs before after`）→ `screenshots/cb-verify-1/diff-before-vs-after.json` | 空间站三机位逐像素差 |

### 范围 / 已知局限

- **未合并的 59 个卫星 mesh**：sat-0（6）/ sat-1（5）/ sat-2（1）/ sat-4（14）/ sat-8（9）/ sat-9（5）/ sat-11（6）等要么带逐件独立贴图（map / normalMap / roughnessMap uuid 各不相同，合批需重排图集），要么是单件大网格；进一步压缩需要做贴图图集，收益与风险不对称，本轮不做。
- **`programs` +3（地球视图 38 → 41）**：合并引入 `vertexColors` 的 Standard / Physical shader 变体各一份，一次性编译成本、非每帧；未逐项归因。
- **视锥剔除粒度变粗**：合并几何整体包围球更大，空间站光柱 +48 ~ +384 tris / 机位（每根 48 tris 的透明加色锥体），地球卫星总三角数不变（12 颗 GLB 全在视野内、原本就全画）。
- **仍待处理的热点（候选）**：地球视图匿名 89 行（24 只卫星信标 SphereBasic 动 opacity、16 Cylinder `#c9e2f0` Standard、16 Ring `#80c8ff`、12+12+4 Cylinder 装饰件，来源未定位）；空间站 50 盏点光；空间站命名家族 `station-control`(42) / `station-berth`(34) / `medcargo`(31) / `station-quarters`(22) / `ark-upgrade`(12) / `station-galley`(11) / `station-exercise`(9) 与剩余 103 匿名 mesh；`luna-stand` 中 `SM_HabitatModule_*`（GLB 克隆，与 LOD / 材质覆写耦合）。
- **未提交内容**：工作树保留他人 4 项未提交改动（`docs/REFACTOR-STATUS.md` 中 2 行、`src/three/StationPrewarm.tsx`、`src/ui/GalleryFilmPlayer.tsx`、`scripts/visual/shot-station-exterior.mjs`），本轮提交只含 CB 的 2 个源文件与文档节（文档用 `git show HEAD:` 版本追加 §CB 写成 blob 进 index，不带入他人工作树改动）。
---

## 空间站舱段装饰合批 · 阶段 CC：到站厅 calls 558 → 495（−11.3%）、可见 mesh 464 → 401（−63），舱室内机位 −2%~−19%（2026-12-21）

**起因**：CB 把地球卫星与空间站光柱合完后，基线为地球视图 calls 426 / mesh 163、空间站到站厅 calls 558 / mesh 464 / mats 448 / geos 448 / lights 50 / programs 86。CC-1 重新踏勘（`node .tmp/cc-survey.mjs` → `.tmp/cc-survey-before.json`，逐 mesh 带世界坐标 / 材质参数 / 命名链）确认空间站 464 行中**命名家族基本 1:1 未合并**——CA 合的是匿名装饰件，舱段房间（控制舱 / 泊位舱 / 医疗货舱 / 餐饮角 / 储物柜 / 气闸门）里的重复件（控制台 ×4、铺位 ×2、桌椅腿、柜门…）仍是逐件 mesh 逐件材质。地球视图的 `DistantEngine` / `DistantSteering` 静态底座合并需要跨 `SurfacePlaced` 烘焙世界矩阵，风险不对称，本轮不做。

**CC-1 归因（空间站 464 行，命名家族 Top）**：

| 来源 | 改前 mesh | 可并部分 | 结论 |
|---|---|---|---|
| `StationCabins`（控制舱 120° + 泊位舱 240°） | 76（控制 42 / 泊位 34） | 控制舱：舱壳 5 → 1（×2 舱）、天花灯板 2 → 1、控制台 4 组 × 5 = 20 → 5、全息台 3 环 → 1；泊位舱：舱壳 5 → 1、天花灯板 2 → 1、铺位 12 桶件 → 6、橙箱 2 → 1 | 按材质桶合并（`mergedRBoxes` / `mergedPlanes`）→ **76 → 42（−34）**，tris 20,732 不变 |
| `MedicalCargoBay`（102.3°） | 38（含 GuidePath 1） | 诊断舱 / 器械柜 / 货箱 / 检修臂 4 个子组件内逐件 RBox / Cylinder / Sphere 全量按材质签名分桶 → 11 合并几何 + 12 单位件（11 mesh + GuidePath） | 整文件重写为 `buildMergedParts()` → **38 → 23（−15）**，tris 10,302 不变 |
| `StationQuarters` DiningNook（75°） | 16 | 暖白桌面 + 两座面 3 → 1、灰色桌脚 ×2 + 凳腿 ×2 4 → 1、橙饰条 ×2 2 → 1 | `mergedRBoxes` → **−6**（SleepBay 无重复件，不动） |
| `StationOutfitting`（galley / exercise） | 20 | 跑台双导轨 2 → 1；galley 桌腿 4 → 1、两杯 2 → 1 | `mergedRBoxes` / `mergeGeometries` → **−4** |
| `stationInteriorDressing` HallDressing（到站厅储物柜） | 6 | 柜门 ×2 → 1、橙把手 ×2 → 1 | `mergedRBoxes` → **6 → 4（−2）**，tris 1,502 不变 |
| `AirlockBulkhead`（气闸舱壁） | 7 | 左右两片收起门板（同尺寸同材质）2 → 1 | `mergeGeometries` → **7 → 6（−1）**，tris 1,180 不变 |
| `DistantEngine` / `DistantSteering`（地球视图） | — | 静态底座 | **本轮不做**（需跨 `SurfacePlaced` 烘焙世界矩阵，见局限） |

**CC-2 改动（6 个源文件，纯 3D 合批；不动灯 / 碰撞 / 交互 / 玩法逻辑）**：

| # | 文件 | 内容 |
|---|---|---|
| 1 | `src/three/station/StationCabins.tsx` | 新增本地 `mergedPlanes(specs)`（PlaneGeometry → Euler 旋转 → 平移 → `mergeGeometries` → dispose 子几何）与模块级 `CONTROL_CONSOLES` / `BERTH_BUNKS` / `BERTH_CRATES`（从 `STATION_CABIN_PROPS` filter 提出）。`CabinShell` 远端墙 + 双侧墙 + 内侧 bulkhead ×2（HULL 暖白 rad 0.04）5 → 1 `hullGeo`（两舱 −8）。`ControlCabinDressing` / `BerthCabinDressing` 两块天花灯板 `#fff1d6` 各 2 → 1（−2）。`ControlCabin`：控制台 4 组整体按材质分桶——bodies 白 RBox / housings `#18242c` / accents `resin(ACCENT,0.9)` 走 `mergedRBoxes`，screens 0.26×0.17 rot[0,−π/2,−0.28] 与 plates 0.12×0.07 rot[0,−π/2,0] 走 `mergedPlanes`（坐标 `lx = p.u − def.r0`、x 偏移 −0.15 / −0.18、y 0.28 / 0.12）→ 组 `station-control-consoles` 5 mesh（20 → 5，−15；碰撞 id 仍由 CabinMount 自 `STATION_CABIN_PROPS` 注册，不受影响）；全息台 3 道同参 torus（ry 0 / π/2 / π/4，Euler(π/2,ry,0)）→ 1 `holoRingGeo`（−2）。`BerthCabin`：铺位 6 材质桶（hull 白 / pillow teal metal.1 rough.85 / blanket `#778b97` / fold teal metal.05 / strap `resin(ACCENT,0.5)` / board softGrey）各 2 → 1 → 组 `station-berth-bunks`（12 → 6，−6）；橙箱 ×2 → 1 `crateGeo` → 组 `station-berth-crates`（−1，raycast 关） |
| 2 | `src/three/station/MedicalCargoBay.tsx` | 整文件重写（保留原文件头注释并追加阶段 CC 说明）：38 → **23 mesh（−15）**。移除 `MedPod` / `MedCabinet` / `CargoCrates` / `ServiceArm` 子组件，`buildMergedParts()` 返回 11 个按材质分桶的合并几何（全部换算到 `station-medcargo` 局部坐标；`ARM = {x:−0.4, y:FLOOR_TOP+1.44, z:−1.24}`，`A(x,y,z)` 换算；本地 `rboxGeo` / `cylGeo` / `sphereGeo` / `mergeParts`（索引几何先 `toNonIndexed`，RoundedBoxGeometry 本身非索引））：`orangeTrim` / `greyMetal45` / `tealGlow`（resin teal 1.1）/ `greyDefault` / `whiteDefault` / `tealCross`（resin 1.25）/ `drawers` `#d9dee3` / `handles` softGrey metal.5 / `crateOrange` / `bolts`（warmWhite metal.5）/ `joints`（softGrey metal.4）。单位件仍 JSX：背板、观察窗、状态条 resin 1.2、白箱、灰箱、肘环 torus、腕环 torus、镜头 resin 1.7、线缆、铭牌背 / 面、`GuidePath`；碰撞注册与两盏 pointLight 原值保留 |
| 3 | `src/three/station/StationQuarters.tsx` | DiningNook：`geos = useMemo`（warm 桌面 + 两座面 3 → 1，用默认 `frosted(warmWhite)`，原 seat 显式 roughness 0.6 与默认一致；grey 桌脚 ×2 + 凳腿 ×2 4 → 1；strips 橙饰条 ×2 2 → 1），命名 `station-dining-warm/grey/strips` → 16 → 10 mesh（−6） |
| 4 | `src/three/StationOutfitting.tsx` | `ExerciseNook` 跑台双导轨 → `station-exercise-rails`（−1）；`GalleyNook` 桌腿 4 → 1 `station-galley-legs`、两杯 Cylinder → 1 `station-galley-cups`（−2） |
| 5 | `src/three/stationInteriorDressing.tsx` | `HallDressing`：`lockerGeos`（柜门 ×2 `#d3d8dd` rough .5 rad .008 → `station-hall-locker-doors`；橙把手 ×2 metal .2 rough .5 rad .005 → `station-hall-locker-handles`，raycast 关）（−2） |
| 6 | `src/three/station/AirlockBulkhead.tsx` | 重写：两片收起门板 BoxGeometry(0.03, HATCH_R×1.7, hz×0.62) z = ±hz×0.62 → `doorGeo` 1 mesh `airlock-bulkhead-doors`（保留 castShadow，−1），加 `useMemo` / `useDisposeOnUnmount` |

**验收**

**① 渲染计数（同一机位同口径：`.tmp/cc-shots.mjs`，dev :5190 `before` → `after`；`npm run build` 后对生产预览 :5191 跑 `after-prod`；三次均 0 error）**

| 机位 | `render.calls` before → after | 变化 | triangles before → after | mesh before → after |
|---|---|---|---|---|
| earth-default / -2（地球视图，两次采样逐项相同） | 426 → 426 | 0（本轮未改地球） | 557,540 → 557,540 | 163 → 163 |
| station-spawn 到站厅 | 558 → **495** | **−63（−11.3%）** | 299,309 → 299,309（±0） | 464 → **401** |
| station-atrium60 中庭 60° | 332 → **319** | −13（−3.9%） | 233,021 → 233,021（±0） | 464 → 401 |
| station-ring90 环廊 90° | 175 → **149** | −26（−14.9%） | 160,763 → 163,475（+1.7%） | 464 → 401 |
| cabin-control 控制舱室内 | 128 → **106** | −22（−17.2%） | 143,665 → 144,265（+0.4%） | 464 → 401 |
| cabin-berth 泊位舱室内 | 387 → **372** | −15（−3.9%） | 240,400 → 241,312（+0.4%） | 464 → 401 |
| dining75 餐饮休息区 | 126 → **119** | −7（−5.6%） | 147,621 → 148,521（+0.6%） | 464 → 401 |
| sleep285 休眠舱区 | 130 → 130 | 0（该区未改） | 174,315 → 174,315 | 464 → 401 |
| medcargo102 医疗·货舱 | 191 → **154** | −37（−19.4%） | 162,375 → 163,875（+0.9%） | 464 → 401 |
| exercise325 锻炼角 | 131 → **130** | −1 | 202,280 → 202,280（±0） | 464 → 401 |
| hall-locker 到站厅储物柜 | 84 → **82** | −2（−2.4%） | 89,071 → 89,071（±0） | 464 → 401 |

> 空间站全场景：可见 mesh **464 → 401（−63）**、材质 **448 → 385（−63）**、几何 **448 → 385（−63）**、`geoMem` 409 → **348**、lights 50 不变、points 4 不变、`programs` 86 不变（站在已预热区）/ 92 不变（走到泊位舱后，before 与 after 同趋势 +6）、`texMem` 108 / 130 不变。calls 降幅随视锥可见的合并件数量而定：medcargo102（−37，舱内 4 个子组件全在视野）、cabin-control（−22 = 控制舱全部合并件都在框内：舱壳 −4、灯板 −1、控制台 −15、全息台 −2）、station-spawn（−63 恰等于全场景 mesh 减少量，即到站厅首屏能看到所有合并对象各 1 次）。
>
> `triangles` 在 ring90 / cabin-control / cabin-berth / dining75 / medcargo102 出现 +600 ~ +2,712：**全场景几何三角总数不变（探针合计 464 行总 tris 差 = 0）**，增量来自视锥剔除粒度变粗——合并桶的包围球覆盖整组，部分在框内的桶现在整桶绘制；`station-spawn` / `atrium60` / `sleep285` / `exercise325` / `hall-locker` 五机位 ±0。
>
> 生产 `after-prod`（dist 重建后对 :5191）：`earth-default` ×2 全项与 dev 相同（426 / 557,540 / 163 / 41 programs）；`station-atrium60` / `station-ring90` / `cabin-control` / `cabin-berth` / `dining75` / `sleep285` / `medcargo102` / `hall-locker` 的 calls / tris / mesh / mats / geos 与 dev `after` **逐项相同**（319 / 149 / 106 / 372 / 119 / 130 / 154 / 82；mesh 401、mats 385、geos 385、lights 50）。`station-spawn`（480 / 273,817 tris / programs 74）与 `exercise325`（115 / 188,135 tris）的 calls / tris 低于 dev 同机位（mesh / mats / geos 完全一致），与 CB 记录的生产冷加载快照滞后同类（CB 时 prod spawn 同为 273,817 tris），非本轮回归。

**② 家族等价性（`.tmp/cc-survey.mjs` 重跑 → `.tmp/cc-survey-after.json` 对照 `.tmp/cc-survey-before.json`，按顶层命名家族汇总 464 → 401 行）**

| 家族 | before mesh / tris | after mesh / tris | 说明 |
|---|---|---|---|
| station-control-shell / station-berth-shell | 各 9 / 2,402 | 各 5 / 2,402 | 5 → 1 舱壳，tris 相等（rad 0.04 同口径） |
| station-control-dressing / station-berth-dressing | 5 / 2,876、5 / 3,456 | 4 / 2,876、4 / 3,456 | 灯板 2 → 1 |
| station-control-holo | 6 / 1,168 | 4 / 1,168 | 3 torus → 1，余 3 为发光球 / 底座等 |
| station-control-console-0..3（4 组 × 5） | 20 / 3,616 | — | 并入 `station-control-consoles` 5 / 3,616 |
| station-berth-bunk-0/1（各 6） | 12 / 3,600 | — | 并入 `station-berth-bunks` 6 / 3,600 |
| station-berth-crate-0/1 | 2 / 600 | — | 并入 `station-berth-crates` 1 / 600 |
| medcargo-pod / cabinet / crates / arm + station-medcargo（+ 不变 medcargo-guide） | 38 / 10,302 | 23 / 10,302（11 合并桶 + 11 单位件 + GuidePath） | 每桶 tris 等于逐件之和（例：drawers 3 × 300 = 900、teal-cross 2 × 300 = 600） |
| station-quarters-dining | 16 / 3,376 | 10 / 3,376（7 + warm/grey/strips） | 3 + 4 + 2 分桶 |
| station-galley | 11 / 2,230 | 7 / 2,230（5 + legs/cups） | 80 = 2 × 40 tris 圆柱 |
| station-exercise | 9 / 1,548 | 8 / 1,548（7 + rails） | 双导轨 2 × 300 |
| station-hall-locker | 6 / 1,502 | 4 / 1,502（2 + doors/handles） | 2 × 300 各一桶 |
| airlock-bulkhead | 7 / 1,180 | 6 / 1,180（5 + doors 24） | 两片 12 tris 薄板 |
| **合计** | **464 行** | **401 行（−63）** | **总 tris 差 = 0；地球视图 163 行不变** |

**③ 空间站十机位像素差（`node .tmp/cc-diff.mjs before after` → `screenshots/cc-verify-1/diff-before-vs-after.json`，无头 Edge canvas 解码 800×450，RGB 通道最大差）**

| 机位 | 平均通道差 | 最大单像素差 | >8 像素占比 |
|---|---|---|---|
| station-spawn | 0.294 | 11 | 0.01% |
| station-atrium60 | 0.243 | 41 | 0.02% |
| station-ring90 | 0.240 | 60 | 0.01% |
| cabin-control | 0.198 | 12 | 0.00% |
| cabin-berth | 0.249 | 16 | 0.04% |
| dining75 | 0.302 | 69 | 0.11% |
| sleep285 | 0.427 | 66 | 0.13% |
| medcargo102 | 0.317 | 53 | 0.01% |
| exercise325 | 0.125 | 72 | 0.01% |
| hall-locker | 0.206 | 10 | 0.00% |

> 十机位平均差 ≤ 0.43 / 255、>8 像素 ≤ 0.13%，与 CB 同量级（平均 0.28–0.48、>8 ≤ 0.38%）：差异来源是站内动态件（尘埃漂移、呼吸灯 / 遥测流光、Worker 姿态帧）与最小数像素的深度精度抖动；无整块区域差异（否则会反映到 >8 占比）。地球视图本轮未改（行数 / 计数逐项相同），未做地球像素比对。

**④ 观感对照（`screenshots/cc-verify-1/`：`{before,after,after-prod}-<id>.jpg` × 12 机位（earth-default、earth-default-2 + 10 个站内机位）共 36 张 + `{before,after,after-prod}-stats.json` + `diff-before-vs-after.json`）**

- 人工目检 `after-cabin-control`（4 台控制台屏幕 / 橙色按键块、全息台 3 环、主屏 ARC CONTROL、舱壳）、`after-cabin-berth`（双层铺位 2 张、橙绑带、青枕头 / 折叠被、货箱）、`after-medcargo102`（诊断舱 + 十字标、器械柜三抽屉、橙 / 白货箱、检修臂双环）、`after-hall-locker`（储物柜双门 + 橙把手）与 before 一致：无缺件、无错位、无材质色差。

**门禁**：`npm run build` ✓（`tsc -b && vite build`，19 s，0 报错）· `npx eslint src` **0 error / 78 warning**（与 CA / CB 基线持平）· `npx vitest run` **41 文件 527 通过** · `node scripts\visual\check-luna-exhibits.mjs` **5/5 PASS**（0 error）· dev / 生产截图、家族探针、像素差脚本 **0 error**。本阶段为纯 3D 几何合批，未改 CSS / React 交互 / 游戏逻辑，AGENTS.md 的「地月切换 / 建造放置 / 时间倍速 / 资源结算」核心路径在 BZ 已验证、本轮未重测。

> 累计（dev 同口径）：空间站到站厅 calls 937（BZ 后）→ 572（CA）→ 558（CB）→ **495（CC）**（较 BZ 后 −47.2%）；空间站可见 mesh 753 → 472 → 464 → **401**；地球视图 calls 524 → 426、mesh 261 → 163（CC 未变）。帧耗时在 RTX 5060 上仍被 120 Hz rAF 封顶，不据此报收益。

### 数据 / 脚本

| 路径 | 内容 |
|---|---|
| `.tmp/cc-survey.mjs` → `.tmp/cc-survey-before.json` / `.tmp/cc-survey-after.json` | CC-1 / CC-2 跨上下文快照（earth / station 逐 mesh 世界坐标、材质参数、命名链、famTop） |
| `.tmp/cc-shots.mjs`（`node .tmp/cc-shots.mjs before\|after\|after-prod [--base=http://127.0.0.1:5191]`） | 12 机位截图 + 渲染计数 → `screenshots/cc-verify-1/` |
| `.tmp/cc-diff.mjs`（`node .tmp/cc-diff.mjs before after`）→ `screenshots/cc-verify-1/diff-before-vs-after.json` | 站内 10 机位逐像素差 |
| `.tmp/cc-peek.mjs` / `.tmp/cc-probe-galley.mjs` | 机位调试探针（试拍在 `screenshots/cc-verify-1/peek/`，非验收产物） |

### 范围 / 已知局限

- **未做：地球视图 `DistantEngine` / `DistantSteering` 静态底座合并**——它们在 12 个 `SurfacePlaced` 组内各自带映射旋转，跨组烘焙世界矩阵再合桶需要改动挂载口径，收益（估计十余 mesh）与风险不对称，留待以后。
- **视锥剔除粒度变粗**：部分机位 tris +600 ~ +2,712（≤ +1.7%）；全场景三角总数不变；换到的是每机位 calls −1 ~ −63 与几何 / 材质各 −63 份。
- **既有视觉问题（非本轮引入、未修）**：`station-galley` 就餐角（`[1.3, 0, wz−0.19]`，wz = hallWallZ(1.3) ≈ 1.22）几乎被到站厅「蜂腰」墙 / 扶手遮挡，只剩水壶圆柱露出——探机位时发现，属布局问题，与本轮合批无关。
- **仍待处理的热点（候选）**：空间站剩余 401 mesh 中 103 匿名件（`station-wall-kit` 4、`station-atrium-core-dressing` 4…）、`ark-upgrade` 12、`station-astro-capsule-pod` 6、50 盏点光；地球视图匿名 89 行（24 只卫星信标 SphereBasic、16 Cylinder `#c9e2f0`、16 Ring `#80c8ff` 等，来源未定位）。
- **未提交内容**：工作树保留他人未提交改动（`docs/REFACTOR-STATUS.md` 2 行、`src/three/StationPrewarm.tsx`、`src/ui/GalleryFilmPlayer.tsx`、`scripts/visual/shot-station-exterior.mjs`），本轮提交只含 CC 的 6 个源文件与文档节（文档用 `git show HEAD:` 版本追加 §CC 写成 blob 进 index，不带入他人工作树改动）。
---

## 空间站门类合批 · 阶段 CD：到站厅 calls 495 → 481、可见 mesh 401 → 385（−16），气闸门 / 门套 / 地月舱门框按材质合并（2026-12-21）

**起因**：CC 之后空间站到站厅基线 calls 495 / 可见 mesh 401 / 材质 385 / 几何 385 / lights 50，剩余 401 行中 103 个匿名 mesh。CD-1 用 `.tmp/cd-probe.mjs`（→ `.tmp/cd-probe.json`，238 个匿名 mesh 按「最近命名祖先」归属）逐个归类：约 27 个带唯一贴图的 Plane（标牌 / 屏幕，不同 map 不宜合）、12 个 `Worker_*` 角色骨架、6 个逐帧改 opacity 的 `EmergencyBeacons` 透明球、若干单件。**可无损合并的是三类「门」组件**——气闸门（`AirlockDoor` 两叶 + 门框）、气闸门洞（`AirlockGate` 侧墙 / 立柱 / 警示条 / 厅侧门套）、地月舱门（`InteractionDoor` 门框）——它们把同材质同参数的成对/成组零件逐件挂 mesh，属于 CC 之前遗留的未合批命名件。

**CD-1 归因（空间站 401 行，仅列可并项）**：

| 来源 | 改前 mesh | 可并部分 | 结论 |
|---|---|---|---|
| `AirlockDoor`（气闸门，站内 1 组） | 27（每叶 10×2 + 门框 3 + 门楣黄黑条 / 状态底槽 / 状态带 / 状态灯 4） | 每叶：观察窗正/背 2 → 1（同 `windowTex` / Basic）、橙黑警示贴正/背 2 → 1（同 `hazardTex` / Standard）；门框：橙磨砂两立柱 + 顶梁 3 → 1 | `mergeGeometries` + `mergedBoxes` → **27 → 21（−6）**；铰链 group 与 ref、状态带 / 状态灯 / `window.__airlock` 探针不动 |
| `AirlockGate`（门洞腔体 + 厅侧门套，不含内嵌 AirlockDoor） | 22（侧墙 2 + 橙立柱 2 + 地面警示条 2 + 门楣 1 + 厅侧门套 3 + 铭牌 / 站牌 / 横幅 3 + 管线 2 + 阀门 5 + 警示 / 标识 2） | 暖白圆角：侧墙 ×2 + 门楣 3 → 1；橙立柱 ×2 → 1；地面警示条 ×2 → 1（平面烘焙 `rotateX(−π/2)` + 平移）；灰钢厅侧门套：立柱 ×2 + 顶横梁 3 → 1 | `mergedRBoxes` / `mergeGeometries` → **22 → 16（−6）**；`station-link-pipes` / `station-caution-sign` / `station-ueg-mark` / `station-airlock-valve` / 站牌 / 阀门 group 全保留（e2e 名称不变） |
| `InteractionDoor`（地月舱门 ×2：`station-earth` / `station-luna`） | 每门 7（暗通道 1 + 门叶 2 + 门框 3 + 窗 1 + 灯 1 …不含 pad） | 门框：`#263847` metal .8 rough .36 两立柱 + 门楣 3 → 1 | `mergedBoxes` → 每门 **−2**（站内两门 **−4**）；左右门叶 ref 驱动平移不动 |
| `StationInteriorFX.EmergencyBeacons`（应急信标 ×6） | 6 | 透明球各自独立材质、逐帧按相位 `i*1.05` 改 opacity | **不可并**（逐件动画），保留 |
| `StationAstroneerKit.CapsulePod`（胶囊舱 ×2 实例） | 6 | 跨挂载点（休眠区 / 锻炼区）合并需烘焙世界矩阵 | **本轮不做**（收益 3 mesh，与风险不对称） |
| `ark-upgrade`（方舟化加装，站内舷窗外） | 12（其余已 InstancedMesh） | 已基本实例化 | **本轮不做** |

**CD-2 改动（3 个源文件，纯 3D 合批；不动灯 / 碰撞 / 交互 / 玩法逻辑）**：

| # | 文件 | 内容 |
|---|---|---|
| 1 | `src/three/AirlockDoor.tsx` | `Leaf` 新增 `decalGeos = useMemo`：`planePair(w,h,y,zOff)` 生成正反两面 `PlaneGeometry`（背面 `rotateY(π)`）→ 烘焙到铰链局部坐标 → `mergeGeometries` → dispose 子几何；`window`（0.172×0.12 @ y 0.605, z ±(frontZ+0.0105)，`meshBasicMaterial map={windowTex}`）2 → 1、`hazard`（leafW−0.23 × 0.06 @ y 0.3, z ±(frontZ+0.009)，`meshStandardMaterial map={hazardTex}` rough .72 metal .12）2 → 1（每叶 −2，共 −4）。组件顶层新增 `frameGeo`（`mergedBoxes`：立柱 `±width*0.54`、顶梁 `height*1.04`，`frosted(orange,{metalness:.25,roughness:.5})`）3 → 1（−2）。`useDisposeOnUnmount` 覆盖新增 3 个几何 |
| 2 | `src/three/stationInteriorAirlock.tsx` | `AirlockGate` 新增 `gateGeos = useMemo`（依赖 `[JAMB_W, JAMB_Z, topY]`）：`walls`（侧墙 ×2 rad .03 + 门楣 rad .03 → `mergedRBoxes`，`frosted(warmWhite)`）3 → 1（−2）；`trims`（橙立柱 ×2 rad .04 → `frosted(orange)`）2 → 1（−1）；`hazards`（警示条 0.36×0.1 `rotateX(−π/2)` + `translate(WALL_X, 0.216, ±0.86)` → `mergeGeometries`，`meshBasicMaterial color=orange toneMapped=false`）2 → 1（−1）；`hallFrame`（厅侧门套立柱 ×2 + 顶横梁 → `frosted(softGrey)`）3 → 1（−2）。import 加 `mergedRBoxes`、去未再使用的 `RBox`；`useDisposeOnUnmount(gateGeos.*)` |
| 3 | `src/three/InteractionDoor.tsx` | import `useMemo` / `mergedBoxes` / `useDisposeOnUnmount`；新增 `frameGeo = useMemo(..., [width, height])`：两立柱 `±width*0.54`（width·0.085 × height·1.08 × width·0.13）+ 门楣 `height*1.02`（width·1.15 × height·0.09 × width·0.13）→ 1 mesh（`#263847` metal .8 rough .36），3 → 1（每门 −2） |

**验收**

**① 渲染计数（同一机位同口径：`.tmp/cd-shots.mjs`，仅站内 10 机位，dev :5190 `before` → `after`；`before2` 为同代码复拍对照；`npm run build` 后对生产预览 :5191 跑 `after-prod`；四次均 0 error）**

| 机位 | `render.calls` before → after | 变化 | triangles before → after | mesh before → after |
|---|---|---|---|---|
| station-spawn 到站厅 | 495 → **481** | **−14（−2.8%）** | 299,309 → 299,309（±0） | 401 → **385** |
| station-atrium60 中庭 60° | 319 → **317** | −2 | 233,021 → 233,021（±0） | 401 → 385 |
| station-ring90 环廊 90° | 149 → 149 | 0 | 163,475 → 163,475 | 401 → 385 |
| cabin-control 控制舱室内 | 106 → 106 | 0 | 144,265 → 144,265 | 401 → 385 |
| cabin-berth 泊位舱室内 | 372 → **358** | −14（−3.8%） | 241,312 → 241,312（±0） | 401 → 385 |
| dining75 餐饮休息区 | 134 → 136 | 0¹ | 163,434 → 165,642¹ | 401 → 385 |
| sleep285 休眠舱区 | 130 → 130 | 0 | 174,315 → 174,315 | 401 → 385 |
| medcargo102 医疗·货舱 | 154 → 154 | 0 | 163,875 → 163,875 | 401 → 385 |
| exercise325 锻炼角 | 116 → **114** | −2 | 186,699 → 186,695 | 401 → 385 |
| hall-locker 到站厅储物柜 | 82 → 82 | 0² | 89,071 → 89,695² | 401 → 385 |

> ¹ `dining75` 首拍 `before` 为 134 / 163,434，同代码复拍 `before2` 即为 136 / 165,642（与 `after` 逐项相同），属运行间波动（与 `texMem` 238/239 同类），本轮未改该视角内任何对象。
> ² `hall-locker` +624 tris 来自视锥剔除粒度变粗（`InteractionDoor` 门框合并后包围盒覆盖两立柱 + 门楣，贴近画面右缘部分入框）；calls 不变。
>
> 空间站全场景：可见 mesh **401 → 385（−16）**、材质 **385 → 369（−16）**、几何 **385 → 369（−16）**、`geoMem` 591 → **577**、lights 50 不变、points 4 不变、`programs` 131（站厅）/ 137（走到泊位舱后）不变、`texMem` 239 / 261 不变。`station-spawn` 与 `cabin-berth` 的 calls 降幅恰为 −14（到站厅首屏与泊位舱视角可见的合并调减全部生效）；`station-atrium60` / `exercise325` −2，其余机位气闸门 / 舱门不在框内。
>
> 生产 `after-prod`（dist 重建后对 :5191）：`station-spawn` **481** calls / 299,309 tris / 385 mesh / 369 mats / 369 geos / lights 50；`atrium60` 317、`ring90` 149、`cabin-control` 106、`cabin-berth` 358、`sleep285` 130、`medcargo102` 154、`hall-locker` 82 与 dev `after` **逐项相同**（`dining75` 135 / 164,106、`exercise325` 116 / 186,699 为生产冷加载快照波动，mesh / mats / geos 一致）。

**② 几何等价性**

- 全场景三角总数在 `station-spawn` 前后**逐位相等（299,309 = 299,309）**，view 探针下 401 → 385 行、总 tris 差 = 0（`before2` / `after` 的 `station-spawn` / `atrium60` / `ring90` / `cabin-control` / `cabin-berth` / `sleep285` / `medcargo102` 七机位全部 ±0）。
- 改动均为同参数几何的烘焙合并：`BoxGeometry` 12 tris × 3 = 36、`RoundedBoxGeometry(...,2,rad)` 300 tris × 3 = 900（`walls` / `hallFrame`）、× 2 = 600（`trims`）、`PlaneGeometry` 2 tris × 2 = 4（`hazards` / `window` / `hazard`），合批前后每桶 tris 等于逐件之和。

**③ 像素差与噪声底线（`.tmp/cd-diff.mjs` → `screenshots/cd-verify-1/diff-*.json`，无头 Edge canvas 解码 800×450，RGB 通道最大差）**

| 机位 | 噪声底线 `before` vs `before2`（同代码两次运行） 平均 / >8 占比 | 改后 `before2` vs `after` 平均 / >8 占比 |
|---|---|---|
| station-spawn | 0.961 / 0.54% | 0.708 / 0.35% |
| station-atrium60 | 0.420 / 0.24% | 0.356 / 0.09% |
| station-ring90 | 0.313 / 0.04% | 0.268 / 0.05% |
| cabin-control | 0.193 / 0.00% | 0.191 / 0.00% |
| cabin-berth | 0.173 / 0.01% | 0.168 / 0.00% |
| dining75 | 0.623 / 0.80% | 0.697 / 0.75% |
| sleep285 | 2.210 / 5.35% | 1.602 / 2.42% |
| medcargo102 | 0.307 / 0.06% | 0.313 / 0.04% |
| exercise325 | 0.133 / 0.01% | 0.141 / 0.01% |
| hall-locker | 0.329 / 0.05% | 0.290 / 0.09% |

> 本阶段两次截图之间的站内动态件（尘埃光点、全息地球 / 遥测屏流光、地面光斑、Worker 姿态帧）相位不同，像素差不再像 CC 那样接近 0，因此**以同代码复拍做噪声底线**：`before2` vs `after` 十机位平均差与 >8 占比全部 ≤ 噪声底线（`before` vs `before2`）同量级或更低。`.tmp/cd-heat.mjs` 生成的热区图（`heat-*.png`）显示 >8 像素只落在漂浮光点、全息屏 / 遥测屏、地面光斑上，**门扇 / 门框 / 门套几何区域无差异**；`before` vs `after` 的首轮差值（如 spawn 1.207 / 1.28%）同样由这些动态件造成。

**④ 门类专项实拍（`.tmp/cd-door-check.mjs` → `screenshots/cd-verify-1/doors/`，6 张，0 error）**

- `gate-closed-hall`（气闸门关，厅侧正面，同 `after-station-spawn` 放大目检：橙磨砂门框两立柱 + 顶梁、每叶观察窗 / 橙黑警示贴 / 门号牌 A1·A2 / 铰链轴、门楣状态带均完整）、`gate-open-hall`（门开 1.4 s 后：右叶向后摆出，**门叶背面**的观察窗与橙黑警示贴正常显示且内亮、左叶贴向门洞侧壁，门框仍为整框无缺段）；`__airlock` 探针：关 `{progress:0,target:0,passable:false,open:false}` → 开 `{progress:1,target:1,passable:true,open:true}`。
- `luna-door-closed` / `luna-door-open`：月港穿梭机门关（灰钢门框两立柱 + 门楣完整包住门叶）→ 开（两叶左右滑开，框体无异位），`doors['station-luna']=true`；`earth-door-open`：地球电梯门开，门框完整。`gate-open-corridor` 机位贴墙过近仅作记录。

**门禁**：`npm run build` ✓（`tsc -b && vite build`，0 报错）· `npx eslint src` **0 error / 78 warning**（与 CC 基线持平）· `npx vitest run` **41 文件 527 通过** · dev :5190 与生产预览 :5191 实拍 **0 error**。本阶段为纯 3D 几何合批，未改 CSS / React 交互 / 游戏逻辑，AGENTS.md 的「地月切换 / 建造放置 / 时间倍速 / 资源结算」核心路径在 BZ 已验证、本轮未重测。

> 累计（dev 同口径）：空间站到站厅 calls 937（BZ 后）→ 572（CA）→ 558（CB）→ 495（CC）→ **481（CD）**（较 BZ 后 −48.7%）；可见 mesh 753 → 472 → 464 → 401 → **385**；材质 / 几何 448 → 385 → 369。帧耗时在 RTX 5060 上仍被 120 Hz rAF 封顶，不据此报收益。

### 数据 / 脚本

| 路径 | 内容 |
|---|---|
| `.tmp/cd-probe.mjs` → `.tmp/cd-probe.json` | 空间站匿名 mesh 归属探针（238 行，按最近命名祖先聚合） |
| `.tmp/cd-shots.mjs`（`node .tmp/cd-shots.mjs before\|before2\|after\|after-prod [--base=http://127.0.0.1:5191]`） | 站内 10 机位截图 + 渲染计数 → `screenshots/cd-verify-1/` |
| `.tmp/cd-diff.mjs`（`node .tmp/cd-diff.mjs before before2` / `before2 after`） | 逐像素差 → `screenshots/cd-verify-1/diff-before-vs-before2.json`、`diff-before2-vs-after.json`（另有 `diff-before-vs-after.json`） |
| `.tmp/cd-heat.mjs` | >8 像素差热区图 + 8×10 网格聚类 → `screenshots/cd-verify-1/heat-*.png` |
| `.tmp/cd-door-check.mjs` | 气闸门 / 月港门 / 电梯门 开合专项实拍 → `screenshots/cd-verify-1/doors/` |

### 范围 / 已知局限

- **未做（他人并行会话正在做地球侧）**：`DistantEngine` / `DistantSteering` 静态底座与常亮光环合并（`src/three/DistantModels.tsx`、`src/three/EarthScene.tsx`、新增 `src/three/distantModelMerge.ts` 注释标为「阶段 CD」）属工作树里他人未提交改动，**未纳入本阶段提交、未改动、未验收**；本阶段只覆盖空间站侧（气闸门 / 气闸门洞 / 地月舱门框）。
- **仍保留（不宜或暂不合并）**：`EmergencyBeacons` 6 个透明球（逐帧独立 opacity）、`CapsulePod` 两处实例跨挂载点（−3 mesh 量级、需烘焙世界矩阵）、`ark-upgrade` 12 行（已大量 InstancedMesh）、约 27 个带唯一贴图的 Plane（不同 map 无法同材质合并）、`Worker_*` 12 行角色骨架、50 盏点光。
- **视锥剔除粒度**：`hall-locker` +624 tris（≤ +0.7%）、全场景三角总数不变；换到的是可见 mesh / 材质 / 几何各 −16 与到站厅首屏 calls −14。
- **既有视觉问题（非本轮引入、未修）**：`station-galley` 就餐角被到站厅「蜂腰」墙遮挡（见 CC 记录）；`gate-open-corridor` 机位在廊侧过近。
- **未提交内容**：工作树保留他人未提交改动（`docs/REFACTOR-STATUS.md` 2 行、`src/three/StationPrewarm.tsx`、`src/ui/GalleryFilmPlayer.tsx`、`src/three/DistantModels.tsx`、`src/three/EarthScene.tsx`、`src/three/distantModelMerge.ts`、`scripts/visual/shot-station-exterior.mjs`），本轮提交只含 CD 的 3 个源文件与文档节（文档用 `git show HEAD:` 版本追加 §CD 写成 blob 进 index，不带入他人工作树改动）。
---

## 主视图抗锯齿 · 阶段 CE：月面 / 地球轨道 / 极地三条后期管线补 SMAA 形态学抗锯齿（2026-12-21）

**起因**：用户提出「画面质量还能升级」。CD 之后渲染计数已大幅收敛，本轮转向观感层面。踏勘 `src/three/PostFX.tsx` 的 7 条视图分支发现一处硬缺口：展示馆 / NASA / 空间站 / 港区四条分支用 `<EffectComposer multisampling={4}>`（离屏 MSAA 4×），而**月面（game·luna）、地球轨道（game·earth）、极地（polar）三条分支是 `multisampling={0}`**——`EffectComposer` 走自己的离屏 render target，`gl={{ antialias: true }}` 只作用于默认帧缓冲，对 composer 无效；且这三条管线里没有任何 AA 后效。结果：火箭 / 塔架 / 天线细杆 / 缆线 / 月面车 / 舱体斜边 / 地球轮廓 / 轨道线全部是逐像素阶梯，镜头轨道旋转与飞行段还会出现细杆「爬行」。这属于「观感上最常被一眼看出」的那类差距，且不需要重做任何几何 / 贴图。

**CE-1 归因（PostFX.tsx 7 条分支抗锯齿现状）**：

| 分支 | multisampling | 既有边缘处理 | 结论 |
|---|---|---|---|
| showroom（L277）/ nasa（L296） | 4× | MSAA | 不动 |
| gallery（L313） | 4× | MSAA | 不动 |
| station（L373） | 4× | MSAA | 不动 |
| port（港区，L370） | 4× | MSAA | 不动 |
| **polar（极地前哨全景）** | **0** | **无** | 补 SMAA |
| **game·luna（月面）** | **0** | **无** | 补 SMAA |
| **game·earth（地球轨道）** | **0** | **无** | 补 SMAA |
| SolarSystemScene（星图独立 Canvas，`src/three/solar/SolarSystemScene.tsx` L563） | 0 | 无 | **本轮不做**（独立画布、另一套入口） |

**CE-2 改动（1 个源文件 `src/three/PostFX.tsx`，+8 / −1 行）**：

| # | 内容 |
|---|---|
| 1 | import 追加 `SMAA`（`@react-three/postprocessing` v3.2.2 自带导出，`SMAAEffect` 形态学抗锯齿：边缘检测 → 权重 → 混合三小 pass，预设默认 MEDIUM、`EdgeDetectionMode.COLOR`） |
| 2 | 新增门控 `const smaaOn = !lowPerf && fxQuality !== 'low'`——与 AO / 色差 / 扫描线 / 噪点这些「纯氛围 pass」不同，AA 是基础画质：**过场（`flightCloak`）期间仍保留**（飞行段亮色箭体贴黑天，正是阶梯最显眼的时段）；只在用户选低画质档或帧率滑窗降档（`lowPerf`）时关闭 |
| 3 | polar / game·luna / game·earth 三条 composer 在 `<ToneMapping mode={ToneMappingMode.ACES_FILMIC} />` **之后**（JSX 顺序末尾）各加 `{smaaOn && <SMAA />}` |

> 为何放在 ToneMapping 之后：SMAA 的边缘检测与混合基于感知亮度对比，在已做 ACES 色调映射的显示参考空间里阈值（默认 0.1 左右）才有正确含义；放线性 HDR 空间会把高光滚降区当噪声抹平。
>
> 合批说明（读 `@react-three/postprocessing` 的 `buildPasses` 与 postprocessing `EffectPass.updateMaterial` 源码）：`mergeMode="auto"` 下「卷积效应（CONVOLUTION）遇前序卷积 / 前序带 mainUv 效应则另起一个 EffectPass」。三条分支里 `ChromaticAberration`（卷积）存在时 SMAA 自动落到独立 EffectPass（自身三小 pass）；`flightCloak` 期 CA 让位后 SMAA 会并入 ToneMapping 所在 pass，EffectPass 在「同 pass 至多 1 个卷积效应 + 若干非卷积效应」下合法（与 CA 既有同 pass 用法同规则）。dev / 生产实拍与低画质档切换均 0 error。飞行过场保留 SMAA 这一路径**未单独实拍**，按上述源码规则推得，后续过场回归时顺带确认。

**验收**

**① 渲染计数（同一机位同口径：`.tmp/ce-shots.mjs`，luna-default / earth-default / polar-default 三机位 PNG 1600×900；dev :5190 `before` → 改码 → `after`；`before2` 为临时把 `smaaOn` 置 false 的同代码复拍；`after2` 为恢复后的复拍；`npm run build` 后生产预览 :5191 `after-prod`；五轮均 0 error）**

| 机位 | `render.calls` before → after | triangles before → after | programs | texMem | geoMem |
|---|---|---|---|---|---|
| luna-default 月面宏观 | 512 → **515**（+3） | 1,090,465 → 1,090,468（+3） | 124 → 127（+3） | 175 → 179（+4） | 300（±0） |
| earth-default 地球轨道 | 400 → **403**（+3） | 557,540 → 557,543（+3） | 41 → 44（+3） | 125 → 129（+4） | 135（±0） |
| polar-default 极地前哨 | 425 → **428**（+3） | 283,233 → 283,236（+3） | 35 → 38（+3） | 74 → 78（+4） | 231（±0） |

> `before2` 三机位计数与 `before` 逐项相同（512/400/425），`after2` 与 `after` 逐项相同（515/403/428）；生产 `after-prod` 与 dev `after` 逐项相同（515/403/428，tris / programs / geoMem / texMem 全同；luna 的 `texMem` 生产冷加载读 175 vs dev 179，属冷加载快照口径）。`+3` calls / `+3` tris 为 SMAA 的三次全屏三角形（边缘检测、权重、混合），`+4` textures 为搜索表 / 面积表两张 LUT + 两张中间 RT（edges / weights）。

**② 低画质档门控（`.tmp/ce-gate.mjs`，dev :5190，`__game.setState({ fxQuality })` 切换）**

| 视图 | high | low | 切回 high | 说明 |
|---|---|---|---|---|
| luna | 515 calls / 126 programs | 446 / 121 | 515 / 126 | low 档 SMAA + N8AO + CA + Scanline + Noise 一并让位（−69） |
| earth | 403 / 44 | 240 / 39 | 403 / 44 | 同上（−163，含 AO / 色差 / 扫描线 / 噪点） |

> 切换来回后计数逐项复原，全程 0 error → `smaaOn` 与 `lowPerfEff` 的重挂载 / 卸载路径正常（EffectComposer 重建 pass 不报错）。

**③ 边缘柔和度指标（`.tmp/ce-edge.mjs` → `screenshots/ce-verify-1/edge-metrics.json`，1600×900 原图，逐像素 luma 相邻差；steep = |ΔL|≥64 的硬阶梯采样数，soft = 8≤|ΔL|<64 的过渡采样数；横向 + 纵向相邻对合计）**

| 机位 | 对照轮次 | meanLuma | steep（硬阶梯） | soft（过渡） | soft / steep | 梯度能量均值 |
|---|---|---|---|---|---|---|
| polar-default | before → after | 90.217 → 90.423 | 56,860 → **47,347（−16.7%）** | 110,303 → **142,137（+28.9%）** | 1.94 → **3.00** | 292.26 → 250.20（−14.4%） |
| polar-default | before2 → after2（复拍） | 90.216 → 90.421 | 56,855 → **47,338（−16.8%）** | 110,358 → **142,265（+28.9%）** | 1.94 → **3.01** | 292.27 → 250.19 |
| luna-default | before → after（同相位对） | 46.444 → 46.351 | 36,393 → **32,306（−11.2%）** | 195,921 → **209,750（+7.1%）** | 5.38 → **6.49** | 207.96 → 188.28（−9.5%） |
| luna-default | before2 → after2（复拍） | 46.258 → 45.142 | 36,530 → **33,811（−7.4%）** | 196,167 → **209,933（+7.0%）** | 5.37 → **6.21** | 209.99 → 199.41 |
| earth-default | before2 → after2（同亮度对） | 25.644 → 25.653 | 19,021 → **17,862（−6.1%）** | 103,842 → **107,672（+3.7%）** | 5.46 → **6.03** | 144.26 → 138.65（−3.9%） |
| earth-default | after → after2（同代码复拍） | 25.648 → 25.653 | 17,791 → 17,862 | 107,230 → 107,672 | 6.027 → **6.028** | 138.33 → 138.65 |

> 口径说明（如实记录运行间波动，均非本轮引入）：
> - **polar**：两次复拍几乎逐像素一致（`before` vs `before2` 平均差 0.021 / >8 占比 0.054%；`after` vs `after2` 0.031 / 0.059%；`before` vs `after` 0.53 / 1.51%），指标最干净：硬阶梯 −16.7%，过渡采样 +29%，亮度不变。
> - **luna**：`before2` / `after2` 两轮中 `after2` 边框多出一圈 HUD 红色警戒描边（`.tmp/ce-loc.mjs` 8×5 网格显示 >8 差异只落在首末行 / 首末列），使整帧平均差失真（6.37 / 33%）；同相位的 `before` vs `after` 为 0.54 / 0.86%，`before` vs `before2`（同为无 SMAA 的两次运行）为 1.58 / 0.72%。边缘指标不受细描边影响，两对复拍一致：steep −11.2% / −7.4%，soft/steep 5.38→6.49、5.37→6.21，meanLuma 基本不变。
> - **earth**：地球视图两次冷加载之间本身存在亮度差异（`before` 21.86 vs `before2` 25.64，两次均无 SMAA，属地球场景自身随时间 / 轨道相位变化，未查不改）；同亮度对 `before2` → `after2`：meanLuma 25.644 → 25.653（**+0.009，无曝光漂移**），逐像素差 0.61 / 1.53% 与 `after` vs `after2`（0.60 / 1.53%）同量级；soft/steep 两次 before 为 4.59 / 5.46，两次 after 均为 **6.028**，steep −6.1%。
> - 整体：**亮度 / 曝光不变（ΔmeanLuma ≤ 0.2）**，变化集中在边缘（逐像素差 >8 的像素只占 0.9–1.5%，正好对应硬边邻域）；没有任何整屏模糊 / 偏色 / 过曝迹象。

**④ 局部对照裁片（`.tmp/ce-crop.mjs` 自动选各视图梯度最密的 480×300 窗口 → 最近邻放大 2× 成 960×600；`.tmp/ce-crop-stat.mjs` 统计）**

| 视图 | 裁片原点（1600×900） | 裁片文件 | steep before → after | soft / steep |
|---|---|---|---|---|
| polar | x 960, y 310 | `crop-polar-before.png` / `crop-polar-after.png` | 24,696 → **11,160（−54.8%）** | 2.50 → **8.23** |
| luna | x 650, y 330 | `crop-luna-before.png` / `crop-luna-after.png` | 17,370 → **12,922（−25.6%）** | 5.57 → **8.56** |
| earth | x 530, y 250 | `crop-earth-before.png` / `crop-earth-after.png` | 2,238 → **1,170（−47.7%）** | 42.88 → **83.98** |

> 裁片放大 2× 后阶梯在放大图里呈 2 像素台阶，故 steep 绝对数比原图统计更敏感；三张裁片可直观看到塔架 / 箭体 / 地球轮廓的锯齿被抹成过渡色阶。

**门禁**：`npm run build` ✓（`tsc -b && vite build`，0 报错）· `npx eslint src` **0 error / 78 warning**（与 CD 基线持平；`PostFX.tsx` 单文件 0 问题）· `npx vitest run` **41 文件 527 通过** · dev :5190 与生产预览 :5191 实拍 **0 error**。本阶段只改后期管线，未动几何 / 贴图 / 灯光 / 碰撞 / 玩法 / 交互；AGENTS.md 的「地月切换 / 建造放置 / 时间倍速 / 资源结算」核心路径本轮未重测（地月切换在实拍 `setPlanet('earth')` 中已覆盖）。

### 数据 / 脚本

| 路径 | 内容 |
|---|---|
| `.tmp/ce-shots.mjs`（`node .tmp/ce-shots.mjs before\|before2\|after\|after2\|after-prod [--base=http://127.0.0.1:5191]`） | luna / earth / polar 三机位 PNG 1600×900 + 渲染计数 → `screenshots/ce-verify-1/<tag>-<id>.png` + `<tag>-stats.json` |
| `.tmp/ce-edge.mjs` | 四轮 × 三机位 luma / 梯度直方图 / soft·steep / 逐像素差 → `screenshots/ce-verify-1/edge-metrics.json` |
| `.tmp/ce-loc.mjs`（`before2-luna-default.png after2-luna-default.png [margin]`） | 差异网格定位（确认 luna 复拍差异只在边框 HUD 描边） |
| `.tmp/ce-crop.mjs` / `.tmp/ce-crop-stat.mjs` | 高梯度窗口自动裁片 + 裁片边缘指标 → `screenshots/ce-verify-1/crop-{polar,luna,earth}-{before,after}.png` |
| `.tmp/ce-gate.mjs` | 低画质档门控切换验证（high → low → high） |

### 范围 / 已知局限

- **成本**：每帧 +3 次全屏 pass（+3 calls / +3 tris / +4 textures / +3 programs），只在 `fxQuality !== 'low' && !lowPerf` 时生效；低画质档与掉帧滑窗降级自动关闭。RTX 5060 上 rAF 仍被封顶，不据此报帧率收益 / 损失。
- **观感备注（无头截图对比口径）**：本轮图像 Read 工具在会话中持续返回 `RESOURCE_UPLOAD_UNKNOWN_ERROR`，验收以数值指标（梯度直方图 / soft·steep / 裁片统计 / 计数探针）为准，并生成 960×600 裁片供人工目检。
- **未纳入**：`src/three/solar/SolarSystemScene.tsx` 星图独立 Canvas 的 `multisampling={0}` composer（独立入口、非主视图）；展示馆 / NASA / 空间站 / 港区已有 4× MSAA 不动。
- **顺带观察（未改）**：地球视图冷加载间存在亮度波动（before 21.86 / before2 25.64）；月面视图部分轮次边框出现 HUD 红色警戒描边（脉冲态）；两者均与本阶段无关、未追查。
- **未提交内容**：工作树保留他人未提交改动（`docs/REFACTOR-STATUS.md` 2 行、`src/three/StationPrewarm.tsx`、`src/ui/GalleryFilmPlayer.tsx`、`src/three/DistantModels.tsx`、`src/three/EarthScene.tsx`、`src/three/distantModelMerge.ts`、`scripts/visual/shot-station-exterior.mjs`），本轮提交只含 `src/three/PostFX.tsx` 与文档节（文档用 `git show HEAD:` 版本追加 §CE 写成 blob 进 index，不带入他人工作树改动）。
---

## 高画质档 1.25× 超采样 · 阶段 CF：月面 / 地球轨道 / 极地三条宏观管线加 SSAA（dpr = min(devicePixelRatio×1.25, 2)，1706×1067 CSS@1.5× 屏 2559×1600 → 3198×2000）（2026-12-21）

**起因**：CE 之后三条 `multisampling={0}` 管线已有 SMAA，但采样数仍是 1×：在用户真机口径（显示器 2560×1600 @150% → CSS 1706×1067、dpr 1.5；`dpr` 上限 1.5 恰好等于原生像素，无任何超采样余量）下，地面纹理 / 舱体铭牌文字 / 地球云层等细节都是 1 采样点每原生像素，细杆与远景在移动时仍有轻微闪烁。其余四条视图（站内 / 展示馆 / NASA / 港区）走 4× MSAA 且站内 2560×1600 实测只有 ~50fps，不适合整体抬 dpr。因此本轮只给**高画质档 + 三条宏观管线**加 1.25× 线性超采样（SSAA，填充率 +56%），用 R3F 的 `dpr` 直接传数值实现（读 R3F 语义：数组形态只会把 `devicePixelRatio` 夹到 `[min,max]`，不会乘系数 → 必须算成数值）。

**CF-1 真机口径踏勘（`.tmp/cf-fps.mjs`，headless Edge + ANGLE D3D11，实测 GPU = NVIDIA GeForce RTX 5060 Laptop GPU；context 1706×1067 CSS @ deviceScaleFactor 1.5 → 画布设备像素 2559×1600）**

| 视图 | 原生 buf | calls | fps（avg） | p50 / p95 ms | 结论 |
|---|---|---|---|---|---|
| luna-default 月面宏观 | 2559×1600 | 513 | 87.1–96.7 | 12.5 / 16.7 | 受 rAF / CPU 限，加超采样后 fps 不降 |
| luna-walk（`enterWalk()`，WALK） | 2559×1600 | 515 | 128.9 | 8.3 / 12.5 | 有充足余量 |
| earth-default 地球轨道 | 2559×1600 | 403 | 176.8–235 | 4.2 / 8.4 | 余量最大 |
| polar-default 极地前哨 | 2559×1600 | 426 | 222.6 | 4.2 / 8.3 | GPU 受限但余量大 |
| station-spawn 站内（对照） | 2559×1600 | 473 | **51.5** | 20.8 / 20.9 | 已贴近 45fps 低性能让位线 → **不纳入超采样** |

**CF-2 改动（`src/three/SceneCanvas.tsx` 1 个源文件，+13 / −1 行）**

| # | 内容 |
|---|---|
| 1 | `ssaaView = view === 'polar' \|\| (view === 'game' && (planet === 'luna' \|\| planet === 'earth'))` |
| 2 | `ssaaDpr = fxQuality === 'high' && ssaaView ? Math.min((window.devicePixelRatio \|\| 1) * 1.25, 2) : 0` |
| 3 | `const dpr: number \| [number, number] = flightCloak ? [1, 1] : ssaaDpr > 0 ? ssaaDpr : dprBase` |

> 分档口径：仅 `fxQuality === 'high'` 生效；`medium`（[1,1.25]）、`low`（[0.75,1]）、`auto` 的 dpr 逻辑一字未动；`flightCloak`（升空 / 座舱 / 交会 / 对接 / 换景）仍优先压到 `[1,1]`。`dpr = min(devicePixelRatio × 1.25, 2)`：用户真机 dpr 1.5 → **1.875**（画布 1706×1.875=3198 × 1067×1.875≈2000）；dpr 1.0 屏 → 1.25（1600×900 CSS → 2000×1125 后备）；dpr 2.0 屏（4K@200%）→ 2.0（= 原生，不叠加也不回退）。

**验收**

**① 画布后备分辨率 / 渲染计数 / 档位切换（`.tmp/cf-shots.mjs`，真机口径 1706×1067 CSS @ dsf 1.5，截图设备像素 2559×1601；dev :5190 `before` → 改码 → `after`；`npm run build` 后生产预览 :5191 `after-prod`；三轮均 0 error）**

| 机位 | 画布后备 before → after | `render.calls` | triangles | programs | geoMem | texMem |
|---|---|---|---|---|---|---|
| luna-default | 2559×1600 → **3198×2000** | 513 → 513 | 1,090,282 → 1,090,282 | 126 → 126 | 300 → 300 | 176 → 176 |
| earth-default | 2559×1600 → **3198×2000** | 403 → 403 | 557,543 → 557,543 | 44 → 44 | 135 → 135 | 129 → 129 |
| polar-default | 2559×1600 → **3198×2000** | 426 → 426 | 283,236 → 283,236 | 38 → 38 | 230 → 230 | 78 → 78 |
| station-spawn（对照，站内） | 2559×1600 → 2559×1600（不变） | 473 → 473 | 271,875 → 271,875 | 96 → 96 | 358 → 358 | 146 → 146 |
| polar → `fxQuality='low'` | 1706×1067 → **1706×1067**（不变） | 267 | 277,793 | 33 | 230 | 59 |
| polar → `fxQuality='medium'` | 2132×1333 → **2132×1333**（不变） | 426 | 283,236 | 38 | 230 | 78 |
| polar → 切回 `high` | → **3198×2000** | 426 | 283,236 | 38 | 230 | 78 |

> draw calls / triangles / programs / 内存计数逐项不变（dpr 只改后备缓冲尺寸）；生产 `after-prod` 与 dev `after` 逐项相同（luna 513 / earth 403 / polar 426 / station 473；luna `programs` 234 为生产冷加载口径、`texMem` 172 vs dev 176 同类快照差）。

**② fps 复测（同机位同口径，改后：dev `after` / 生产 `after-prod` / `.tmp/cf-fps.mjs`）**

| 视图 | before fps | after fps（dev / prod） | after p50 / p95 ms | 判定 |
|---|---|---|---|---|
| luna-default | 87.1–96.7 | **95.3 / 84.7** | 12.5 / 16.7 | 未降（rAF / CPU 受限） |
| luna-walk | 128.9 | **76.5**（cf-fps） | 12.5 / 16.7 | −41%，仍远高于 55 |
| earth-default | 176.8–235 | **200.7 / 190.9** | 4.2 / 8.4 | 未降（噪声内） |
| polar-default | 222.6 | **126.7 / 148.1** | 8.3 / 12.5 | −33%~−43%，仍 > 120 |
| station-spawn | 51.5 | **46.5 / 53.3** | 20.8 / 20.9 | 未动该视图（波动） |

> 四个超采样视图改后全部 ≥ 76fps（p95 ≤ 16.7ms），都高于自动档回升线 55 与低性能让位线 45 → 不会触发 `lowPerf` / `autoLevel` 降档。站内 46–53fps 是改前既有水平（本轮未动其 dpr）。

**③ 画质指标（`.tmp/cf-quality.mjs` → `screenshots/cf-verify-1/cf-metrics.json`；`.tmp/cf-thresh.mjs`；`.tmp/cf-cells.mjs`；before / after 截图同为 2559×1601 设备像素——超采样在画布内部完成，最终由浏览器下采样回原生像素）**

全帧直方图被两件事稀释、不能直接当画质指标：① DOM HUD（左 / 右面板、顶栏、底部提示条，不在 WebGL 画布内）逐像素 diff = 0.0，却贡献大量文字硬台阶；② 运行间动态件（月面 Worker / 尘埃、地球云层相位）在部分格子带来 ±20~70% 的 steep 波动。因此改看「自动选梯度最密的 480×300 窗口 → 最近邻放大 2× 裁片」与「240×200 分格」：

| 裁片（960×600） | steep（≥64） | ≥96 | ≥128 | soft / steep | 高频细节 hfEnergy |
|---|---|---|---|---|---|
| polar-default（原点 1694,518） | 5,188 → **3,592（−30.8%）** | 636 → **334（−47.5%）** | 34 → 24 | 16.96 → **24.94** | 22.47 → **26.55（+18.2%）** |
| luna-default（原点 1346,614） | 10,688 → 10,340（−3.3%） | 3,286 → **2,766（−15.8%）** | 568 → **362（−36.3%）** | 10.35 → **11.04** | 38.69 → **41.24（+6.6%）** |
| earth-default（原点 1046,422） | 504 → **416（−17.5%）** | 132 → **52（−60.6%）** | 0 → 0 | 232.6 → **302.8** | 39.13 → 38.43（−1.8%） |

- 分格（`.tmp/cf-cells.mjs`，steep≥100 的格子）：极地 / 月面右侧结构中景的连续格子硬台阶大幅下降——polar (1920,400) 141→68（−51.8%）、(1680,400) 839→531（−36.7%）、(1680,600) 1278→865（−32.3%）、(1440,600) 758→557（−26.5%）、(1920,600) 588→443（−24.7%）、(2160,600) 472→376（−20.3%）；luna 最密的 (1680,600) 1549→1108（−28.5%）、(1200,400) 884→757（−14.4%）；earth (1440,400) 119→35（−70.6%）、(720,600) 246→187（−24.0%）。DOM HUD 所在格子 diff=0.0（如 polar (0,0)/(240,0)/(0,200)/(240,200)/(0,400)/(240,400)/(0,600)/(240,600)，完全不变）。
- 低对比平滑格（steep<30）的 hfEnergy：luna 6.09→4.67（−23.3%）、earth 6.73→5.96（−11.4%）、polar 2.61→1.94（−25.8%）——这是 FilmGrade 静态胶片颗粒在 1.25× 下采样里被均化（颗粒更细更柔），不是纹理细节损失；同时看硬边区域 hfEnergy 在 polar / luna 反而 +18% / +6.6%（更多微细节被解析出来）。
- 全帧均值亮度：luna 46.95 → 46.60、earth 26.68 → 26.72、polar 92.45 → 92.38（≤ −0.35，无曝光漂移）；全帧逐像素差 mean 1.4–3.5 / >8 占比 2.8–7.2%，与「整幅画面经 1.25→1.0 下采样后所有边缘亚像素重采样」的预期一致。

**门禁**：`npm run build` ✓（`tsc -b && vite build`，0 报错）· `npx eslint src` **0 error / 78 warning**（与 CE 基线持平；`SceneCanvas.tsx` 单文件 0 问题）· `npx vitest run` **41 文件 527 通过** · dev :5190 与生产预览 :5191 真机口径实拍 **0 error**。本轮只改 `SceneCanvas` 的 `dpr` 计算，未动几何 / 贴图 / 灯光 / 后期 / 玩法 / 交互；AGENTS.md 的核心路径（地月切换 `setPlanet('earth')`、站内切换 `setView('station')`、画质档切换）本轮实拍覆盖。

### 数据 / 脚本

| 路径 | 内容 |
|---|---|
| `.tmp/cf-fps.mjs`（`node .tmp/cf-fps.mjs luna\|luna-walk\|earth\|polar\|station`） | 真机口径 rAF 帧间隔 + 画布后备尺寸探针（GPU 名 / css / buf / dpr / fps / p50 / p95） |
| `.tmp/cf-shots.mjs`（`node .tmp/cf-shots.mjs before\|after\|after-prod [--base=http://127.0.0.1:5191]`） | 真机口径（1706×1067 @ dsf 1.5）luna / earth / polar / station 四机位 PNG 2559×1601 + 计数 + fps + 档位切换（low / medium / high 回切）→ `screenshots/cf-verify-1/<tag>-*.png` + `<tag>-stats.json` |
| `.tmp/cf-quality.mjs` | 全帧阶梯 / 细节指标 + 逐像素差 + 自动选窗 480×300 裁片 → `screenshots/cf-verify-1/cf-metrics.json`、`crop-{luna,earth,polar}-default-{before,after}.png` |
| `.tmp/cf-regions.mjs` · `.tmp/cf-cells.mjs` | 240×200 分格（边沿密集 / 平滑格）统计与逐格 steep 变化表 |
| `.tmp/cf-thresh.mjs` | 高阈值梯度计数（≥48/64/96/128/160/200/240） |

### 范围 / 已知局限

- **未纳入**：站内 / 展示馆 / NASA / 港区（4× MSAA 四视图，且站内 2560×1600 实测 46–53fps 已贴近降级线）；`flightCloak` 五态仍强制 `[1,1]`；`medium` / `low` / `auto` 档 dpr 逻辑未动。CE 记录里提到的 `src/three/solar/SolarSystemScene.tsx` 经核实自 §213 起为**孤儿代码**（`App.tsx` 已删 `SolarSystemExperience` 懒加载与 `view==='solar'` 分支，入口不存在、无可视输出），本轮不向其投入。
- **代价**：三条宏观视图填充率 +56%（1.25²）；实测 polar 223→127~148fps、luna-walk 129→77fps（仍 ≥76fps，远离 45/55 阈值）；luna 宏观与 earth 的 fps 在噪声内未降（rAF / CPU 受限）。极低端 GPU 在 `high` 档下若掉到 45fps 以下，既有 `lowPerf` 机制会让 AO / 色差 / 扫描线 / 噪点 / SMAA 让位——本轮未改该逻辑。
- **dpr 封顶**：`min(devicePixelRatio×1.25, 2)` → dpr 2.0 及以上屏幕（4K@200%）得到 2.0（原生、不叠加超采样）；dpr∈[1,1.6] 的屏幕按 1.25× 超采样；`devicePixelRatio` 为 1 的 1080p 100% 屏也会得到 1.25（高画质档）。
- **观感口径**：图像 Read 工具在本会话仍持续 `RESOURCE_UPLOAD_UNKNOWN_ERROR`，验收以画布尺寸 / 计数 / fps / 裁片与分格数值指标为准；6 张 960×600 裁片随交付供人工目检。
- **顺带观察（未改）**：地球视图冷加载间亮度随昼夜相位波动（本两轮 26.68 / 26.72 恰好接近）；月面部分轮次边框出现 HUD 红色警戒描边（脉冲态）；均与 CF 无关。
- **未提交内容**：工作树保留他人未提交改动（`docs/REFACTOR-STATUS.md` 2 行、`src/three/StationPrewarm.tsx`、`src/ui/GalleryFilmPlayer.tsx`、`src/three/DistantModels.tsx`、`src/three/EarthScene.tsx`、`src/three/distantModelMerge.ts`、`scripts/visual/shot-station-exterior.mjs`），本轮提交只含 `src/three/SceneCanvas.tsx` 与文档节（文档用 `git show HEAD:` 版本追加 §CF 写成 blob 进 index，不带入他人工作树改动）。
---

## 全链路端到端测试 · 阶段 CG：玩家视角跑通「标题 → 远征 → 建造 → 地月切换 → 登舰去程 → 到站结算 → 站内行走 → 返航 → 次视图 → 暂停/存档/继续」，修复 2 处真实缺陷（站内月港舱门返航统一走真实火箭链 / 地球太阳 DOM 光斑去 React 根）（2026-12-21）

**起因**：CF 之后各阶段验收都是「单点探针」（某一视图 / 某一段过场），没有一条从玩家视角贯穿整局主循环的端到端用例。本轮写一条真机口径（1706×1067 CSS @ dsf 1.5，headless Edge + ANGLE D3D11，dev :5190 `?nolock=1&tools=1`）的全链路脚本，用真实键鼠（点按钮 / 按 B / 合成 mousemove 转视角 / 左键放置 / 按 E 开门登舰 / 按 V 切行走 / Esc 暂停 / 点保存 / 刷新后继续存档）跑通全流程并暴露缺陷。

**CG-1 全链路脚本 `.tmp/cg-fullchain.mjs`（47 条断言 + 23 张分段截图 → `screenshots/cg-fullchain/dev-*.png` + `dev-report.json`）**

| 阶段 | 覆盖内容 | 关键断言（dev 复测） |
|---|---|---|
| P1 标题屏 | 标题就绪 / 极地前哨往返 | bootMs 11.1s、三存档槽与 3 个次视图入口可见；极地 buf 3198×2000 calls 426 tris 283k fps 153.1；返回标题正常 |
| P2 开始远征 | 点「开始远征」→ 月面 FPS_ACTIVE 初始态 | day 5.75 / facilities 4 / speed 1 / playerMode true / alloy 260·components 60·credits 950·crew 6·he3 18.43；buf 3198×2000 calls 513 tris 1,090,282 fps 90.5 |
| P3 倍速/资源 | 4× / 0× / 1× 时间档（第一人称下 BottomBar 倍速按钮不渲染，用 store `setSpeed` 等价驱动） | 4×：day +4.5、he3 22.31→39.77；0×：day 停在 11.75；1×：day 恢复增长（11.75→12.5） |
| P4 建造放置 | 按 B → FPS_BUILD → 合成 mousemove 俯视出合法 ghost → 左键放置 → 工人 tick | ghost `luna_solar (4,5) valid`；facilities 4→5、queue 0→1、credits 950→900（成本 50）、log0「开工：太阳能毯阵列（已加入建造队列）」；worker tick 后 queue 空、phase 0→1 |
| P5 地月切换 | 顶栏「地球」→「月球」 | earth buf 3198×2000 calls 403 tris 557,543 fps 203.5；回月面 calls 519 fps 52.2、playerMode 保持 true |
| P6 火箭去程 | WALK 传送到登月火箭 → E 开门 → 再 E 登舰 → 全过场（BOARDING/FLIGHT/COCKPIT/APPROACH/DOCKING/换景）→ 到站 | 成本 部件 −20 合金 −40、货舱 he3 10t（扣减 10）；过场 7 态顺序逐项命中；交会 range 10750→100（amode 仅 closing，34 采样，flightMs 1611 / cockpitMs 6562）；`__cockpit` blend=1 / worldDelta=0 / altitude 946 / speed 140 / owner=cockpit / topbar 隐藏 / 提示条 DOM 为空 / hold 1.6s；到站结算 log0「空间站卸货：氦-3 10t → 拨款 +150，科技点 +2」credits 1050、travelCount 1；站内 buf 2559×1600 calls 434 tris 246,491 fps 46.5 |
| P7 站内行走 + 返航 | 到站即 WALK → 按住 W 位移 → 传送到月港舱门 → E 开门 → 再 E 返航 → 返航过场 → 月球卸货结算 | 位移 1.13m（walk calls 376 fps 46.3）；W4 月港舱门 x −13.9 prompt「[E] 开启月球飞船舱门」→ W5「[E] 登船 · 前往月球基地」；costAlloy −56（受科技倍率 ceil）+ 装货 合金 120 / 组件 12 → 合计扣 alloy 176 / components 40（dropAlloy 176 / dropComp 40）、log0「发射成本：部件 −28，合金 −56；货舱合金 120t / 组件 12」；返航顺序 4 态 `[BOARDING, FLIGHT, SCENE_TRANSITION, FPS_ACTIVE]`；卸货 拨款 +1104、科技点 +2、credits 2154、travelCount 2、log0「月球卸货：合金 120t / 组件 12 → 拨款 +1104，科技点 +2」；回月面 buf 3198×2000 calls 517 tris 1,092,534 fps 86.6 |
| P8 顶栏次视图 | 模型 / NASA / 建模 / 港区 → 返回地球轨道 → 切回月球 | showroom calls 623 tris 4,454,340 fps 106.4；gallery calls 270 fps 195.5；port WALK calls 459 tris 96,775 fps 236；返回后 earth ORBIT → luna game |
| P9 暂停/存档/继续 | Esc → PAUSED → 点保存 → 刷新 → 继续存档 → （离线报告若弹出则确认） | 按钮变「已保存」、localStorage 存档 2203 字节；重载后「继续存档」可点；恢复后 day 14→15.25（离线推进）、facilities 5 / travelCount 2 / techPoints 4 / credits 2154 / luna game / FPS_ACTIVE 一致 |
| E0 控制台 | 全程 console error（白名单仅 favicon 404 与 nolock 的 PointerLockControls 提示） | **count = 0** |

**CG-2 第一轮运行暴露的问题（W6 处 abort：32 项中 2 FAIL + 1 ABORT；修后第二轮 46/47 仅余 E0）**

| # | 现象 | 定性 |
|---|---|---|
| 1 | **P7 返航第二次 E 后未进入 ROCKET_BOARDING**（`waitFor timeout: return BOARDING`，脚本 abort，P8/P9 未跑到） | **真实缺陷**：`firstPersonInteract.ts` 里月港舱门 `station-luna` 仍走旧 `startTravel('station-luna')`（`PlayerTravel.StationToLuna` 4.5s 纯运镜）—— 不扣返航成本、不装货、不走到站卸货结算、不统计 travelCount、没有火箭过场；与站内「返回月球基地」按钮（`StationUI → startRocket('station-luna')`）和 `SceneTransitionOverlay` 已写好的返航暖橙字幕口径不一致（T2-29 只修了月面登舰方向） |
| 2 | R6 `cockpit-instruments` FAIL（`locked:false`） | 脚本断言误报：`locked` = `pointerLockElement === canvas`，`?nolock=1` 模拟环境下恒为 false；改为断言真实不变量（blend=1 / worldDelta=0 / gs=ROCKET_COCKPIT / owner=cockpit / topbar 隐藏 / 提示条 DOM 空 / altitude>0） |
| 3 | R7 `approach-auto-dock` FAIL（amodes 仅 `closing`，无 `transfer`） | 脚本断言误报：`approach.ts` 的 `ENABLE_TRANSFER=false` 一行回滚开关按设计跳过 transfer 段，直接 closing；改为断言包含 closing 且无 abort |
| 4 | 第二轮复测（修 1 后）46/47：唯一失败是 **E0 console 1 error** —— `Attempted to synchronously unmount a root while React was already rendering…` | **真实缺陷（dev 控制台报错）**：定位脚本 `.tmp/cg-locate-warn.mjs`（分步报错计数）锁定在「港区 → 返回地球轨道」一步；`.tmp/cg-warn-stack.mjs` 压测 3 轮抓到调用栈＝ `@react-three/drei` 的 `Html` 清理函数同步调用 react-dom `root.unmount()` → 来自 `EarthSun.tsx` 的 `<Html center>` DOM 日冕光斑（全仓仅此一处 `Html` 在 live 代码里）。drei Html 在内部 `createRoot(el)`，地球场景卸载 / `target` 变化重跑 effect 时在 React 19 提交阶段同步 unmount → 间歇报错（3 轮压测第 2/3 轮命中） |

**CG-3 修复（2 个源文件）**

| 文件 | 改动 | 说明 |
|---|---|---|
| `src/three/firstPersonInteract.ts`（+8/−8） | `luna-station` 与 `station-luna` 合并为同一分支：都调 `state.startRocket(spec.action)`，被拒时保留指针锁 + 2.5s 可见提示，接受后先切状态再 `exitPointerLock()` | 站内月港舱门按 E 返航现在走真实火箭链：`ROCKET_BOARDING → FLIGHT（shuttle 运镜）→ SCENE_TRANSITION → FPS_ACTIVE`，扣返航成本（部件 28 / 合金 56，受科技倍率 ceil）、装货、到站按 `commitArrival('station-luna')` 卸货结算并 travelCount+1。旧 `StationToLuna` 保留导出但玩家路径不再触达（旧 `travel==='station-luna'` 分支成为死路径，不删文件） |
| `src/three/earth/EarthSun.tsx`（+68/−17） | 删除 drei `<Html center>`，新增 `SunCoronaDom`：原生 DOM 节点（同 `data-testid="earth-sun-disc"`、同 120px 径向渐变 / blur / box-shadow，z-index 15）挂到 `gl.domElement.parentNode`，`useFrame` 里按 `SUN_POSITION.project(camera)` → CSS 像素 → `translate3d` 复刻 drei 的非 transform 定位算法；退出时 `el.remove()` | 不建 react-dom 根 → 从机制上消除该报错（不再依赖时机）；顺带少一层 React 根与逐帧 React 渲染。默认地球轨道机位下日面投影在画布外（rect x≈-370 / y≈-439），与改前 drei Html 同位置，默认画面不变 |

**CG-4 复测（第三轮全链路，dev :5190）**

- `SUMMARY tag=dev total=47 failed=0 errors=0 aborted=false duration=291.5s`
- 返航实测：`W6 return-launch-cost-cargo` 货舱 `{alloy:120, components:12}`、alloy −176 / components −40、log0「发射成本：部件 −28，合金 −56；货舱合金 120t / 组件 12」；`W7` 顺序 `[ROCKET_BOARDING, ROCKET_FLIGHT, SCENE_TRANSITION, FPS_ACTIVE]`；`W8` credits 2154、拨款项 +1104 / 科技点 +2 与预期差 0、travelCount 2、log0「月球卸货：合金 120t / 组件 12 → 拨款 +1104，科技点 +2」；回月面 buf 3198×2000 calls 517 fps 86.6。
- 修复验证：`.tmp/cg-warn-stack.mjs` port↔earth 往返 3 轮 `captured=0`（改前命中 2/3 轮）；`.tmp/cg-earth-sun.mjs` 地球轨道视图 `sunDisc` DOM 存在（display block / transform translate3d / z 15）、buf 3198×2000 calls 403 tris 557543 fps 191.4、errors 0 → `screenshots/cg-verify/earth-after-sun-dom.png`。
- 过场逐态耗时（出程采样）：BOARDING 1.6s / FLIGHT 10.4s（218fps，p95 4.3ms，最大帧 546ms=分段编译帧）/ COCKPIT 3.6s（脚本按 E 跳过等待；116.9fps）/ APPROACH 12.2s（173fps，p95 12.4ms）/ DOCKING 7.4s（216fps）/ SCENE_TRANSITION 含空间站场景加载白幕门控（单帧 18.1s 白屏等待，属站内首次加载既有口径）；返程 BOARDING→FLIGHT 6.9s（117.7fps）→ SCENE_TRANSITION 含月面重载 6.5s 单帧 → FPS_ACTIVE。

**门禁**：`npm run build` ✓（`tsc -b && vite build`，0 报错）· `npx eslint src` **0 error / 78 warning**（与 CF 基线持平）· `npx vitest run` **41 文件 527 通过** · 全链路 dev 实拍 **47/47、0 console error**。AGENTS.md 完成定义自测核心路径（地月切换、建造放置、时间倍速、资源结算）均被 P3/P4/P5/P6/P7 覆盖。

### 数据 / 脚本

| 路径 | 内容 |
|---|---|
| `.tmp/cg-fullchain.mjs`（`--base=` / `--tag=`） | 全链路端到端（P1–P9，47 断言，23 截图 → `screenshots/cg-fullchain/<tag>-*.png` + `<tag>-report.json`） |
| `.tmp/cg-locate-warn.mjs` | 分步报错定位脚本（标题→极地→远征→地月→次视图→港区往返→暂停→刷新继续），定位 React unmount 警告发生在「港区→返回地球轨道」 |
| `.tmp/cg-warn-stack.mjs` | 港区↔地球轨道 3 轮压测 + `console.error` 栈捕获（改前 2/3 轮命中、栈指向 drei Html → react-dom `root.unmount`；改后 3/3 轮 0） |
| `.tmp/cg-earth-sun.mjs` | 地球轨道视图太阳 DOM 光斑存在性 / 计数 / fps / 截图 → `screenshots/cg-verify/earth-after-sun-dom.png` |
| `.tmp/cg-explore.mjs` / `cg-explore3.mjs` / `cg-explore4.mjs` | 踏勘脚本（开局 / 倍速 / 合成 mousemove 出 ghost / 放建筑 / WALK 登舰提示路径验证） |

### 范围 / 已知局限

- **随机事件被关闭**：全链路在开局后 `setState({ eventsEnabled:false, activeEvents:[], eventWarnings:[] })` 并隐藏事件引导浮层，保证可重复；事件系统本身不在本轮范围。停转两难、章节里程碑、结局面板、太空电梯乘梯（地球轨道按钮）等未纳入本轮断言。
- **`?nolock=1` 模拟**：headless 下指针锁为内存态模拟（`document.pointerLockElement === canvas` 由 polyfill 提供语义、`locked` 探针恒 false）；真实指针锁行为未在本轮验证。
- **返航运镜为 shuttle 样式**：站内返航沿用 `RocketSequence style="shuttle"`（BOARDING 1.5s + FLIGHT 9s + 换景），不是月面去程的「升空→座舱→交会→对接」；返航成本与卸货结算已与去程对称。
- **旧代码残留（未删）**：`PlayerTravel.StationToLuna` 与 `StationInterior` 的 `travel==='station-luna'` 分支已无玩家入口（`startTravel('station-luna')` 不再被调用），按「不删用户未要求改动的文件」保留。
- **`SCENE_TRANSITION` 长白幕**：到站 / 回月面的白幕门控等目标场景首帧（站内 ~18s、月面 ~6.5s 的单帧长停顿为既有加载口径，本轮未改加载策略）。
- **图像工具**：本会话图像 Read 仍不可用，验收以数值断言 + 23 张分段截图交付人工目检。
- **未提交内容**：工作树保留他人未提交改动（`docs/REFACTOR-STATUS.md` 2 行、`src/three/DistantModels.tsx`、`src/three/EarthScene.tsx`、`src/three/StationPrewarm.tsx`、`src/ui/GalleryFilmPlayer.tsx`、`src/three/distantModelMerge.ts`、`scripts/visual/shot-station-exterior.mjs`）；本轮提交只含 `src/three/firstPersonInteract.ts`、`src/three/earth/EarthSun.tsx` 与文档节（文档用 `git show HEAD:` 版本追加 §CG 写成 blob 进 index，不带入他人工作树改动）。
---

## 换景白幕长等待治理 · 阶段 CH：到站白幕 20.8s → 2.5s、返航月面重载 9.6s → 1.8s（相机灯表确定性对齐 + 预热头灯替身 / 月面程序保活 + 贴图缓存 + 就绪门控）（2026-12-21）

**起因**：CG 全链路（`dev-report.json`）里两段过场白幕明显过长：去程到站 `SCENE_TRANSITION` durMs **20776 / maxGap 18146ms / fps 15**；返航回月面 `SCENE_TRANSITION` durMs **9635 / maxGap 6508.5ms / fps 9.4**。两段都是整屏白幕，玩家读作「死机」。本轮用同一口径的专项探针（headless Edge + ANGLE D3D11，dev :5190）把两段的构成逐项拆开并修复，最后用全链路 47 条断言回归。

**CH-1 定位**

| 段 | 直接原因（实测证据） | 构成 |
|---|---|---|
| 到站白幕 ~18s | **灯表差一盏 → 预热 key 全部 miss**：`StationPrewarm` 预热场景灯表 `dir1 pt47 hemi1 amb1 spot0`（50 盏）；实际到站时 `FirstPersonController` 挂在 camera 下的常驻头灯 SpotLight（intensity 0，只有 camera 在 scene 图里才计入灯表）让到站灯表变成 `…spot1`（51 盏）→ 预热好的 key 全部对不上，到站新增 48 个 program（41 个带 `1,47,1`）→ DEV 下 `checkShaderErrors=true` 逐 program `getProgramInfoLog` 同步等链接 ≈14.5s | `.tmp/ch-warm-diff.mjs` 可见 `WARM keys 202 lights spot0`；`ch-arrive-probe` 修复前 `SCENE_TRANSITION 43554 → view 44207 → FPS_ACTIVE 45908` 中的大段 gap 14504ms |
| 同上（非确定性） | **「到站时 camera 挂在哪」本身非确定**：`--earth=0` 基线两次跑，一次 camera 在游离 Group 下（`camInScene=false`，灯表 50，快），一次在 scene 根（`camInScene=true`，灯表 51，慢）——两条流程都可能落入任一状态，必须双向对齐 | `ch-warm-diff` 的 `__probeLights`：`camChain / camInScene / spots / table` |
| 返航月面重载 6.4s | ① 换景时 LunaScene 整棵重挂（React 挂载 + 新材质实例）② CPU 程序化贴图整块重算 ~1.1s（`makeCraterDetailTexture` 503ms、`makePadMaps` 165ms、`hv` 174ms…）③ 首帧 `getProgram` / `getProgramParameter(ACTIVE_UNIFORMS)` 阻塞 ~0.6s ④ 去站时 R3F 卸载把月面材质的 program 引用计数清 0 → `programsMap` 删除 → 回来 40–55 个 program 重新 link；旧的「900ms 固定后 `releaseArrival`」在链接未完成时就结束白幕并恢复 `checkShaderErrors=true`，dev 下 `getProgramInfoLog` 同步等链接 3.27s 直接暴露成冻结帧 | `.tmp/ch-return-probe.mjs --tag=before`：`t=10948 SCENE_TRANSITION → 11915 view:game → 17354 FPS_ACTIVE`；长帧 `13729.6 dt=1841.6ms`（CPU profile：React useMemo 1.115s + render 630ms）、`14771.3 dt=666.6ms`、`17326.2 dt=3633.2ms`（`getProgramInfoLog` 3272ms）；program 数 127→175→196 |

**CH-2 修复（7 个源文件 + 1 个新文件）**

| 文件 | 改动 | 说明 |
|---|---|---|
| `src/three/stationInteriorArrival.tsx`（+13） | `StationArrivalGate` 新增 `scene` + `useLayoutEffect(() => { if (camera.parent !== scene) scene.attach(camera) }, [camera, scene])`（在既有 `arrivalPending` effect 之前） | 到站相机在校验/落位前统一归位到 scene 根（attach 保留世界位姿不跳变）→ 到站灯表恒定 51 盏（含头灯 spot1），不再受上一段流程影响 |
| `src/three/StationPrewarm.tsx`（含他人未提交的常驻轮询改动一并入库，见「未提交内容」） | 新增 `WarmHeadlamp`（同规格替身 spotLight：#d8ecff / 0 / dist 30 / π4.4 / penumbra .75 / decay .9 / castShadow false），挂进 `createPortal(<Suspense>…<WarmHeadlamp/></Suspense>, tmp)`；头注释补 §CH ④ | 让预热 key 的灯段 = `dir1 pt47 hemi1 amb1 spot1`，与到站实景逐项一致 |
| `src/three/programKeepAlive.ts`（新） | `protectMaterialPrograms(root)`：遍历 root 子树把所有材质登记进模块级 `Set`，并把 `material.dispose` 置为空函数（拦截 three 的 `onMaterialDispose` → 不触发 `releaseProgram`）；`keptMaterialCount()` 取证用 | 只保 program（GPU 大头几何/贴图仍由 R3F 正常 dispose）；按材质对象去重、每 cacheKey 只留一份，来回飞不按趟数累积 |
| `src/three/LunaScene.tsx`（+54） | ① 新增 `LunaReadyProbe`：挂载后「≥3 帧 且 帧间隔 < 100ms」→ 置 `window.__lunaSceneReady` 并调 `protectMaterialPrograms`，之后每 90 帧补扫、最多 6 次（覆盖 Deferred / 延迟挂载件，封顶防建造反复拆除的新材质被无限保活）；卸载清零 ② 全部子节点包进 `<group ref={lunaRoot} name="luna-root">`（identity 变换，仅作遍历锚点） | 返航重挂时新材质的 cacheKey 命中保活的 `programsMap`（uniforms 也缓存过 → 不再调 `getProgramParameter`）→ 零 link |
| `src/three/PlayerController.tsx`（+34） | `arrivalPending` effect：抵达月面（`planet==='luna'`）时改为轮询 `__lunaSceneReady`（80ms 间隔，12s 保护）再 `releaseArrival`；非月面沿用 900ms 定时 | 让白幕脉冲 + `<CompileWindow/>`（关同步错误检查）覆盖整个月面重载窗口；探针异常时仍有旧行为兜底 |
| `src/three/LunaFarTerrain.tsx`（+16） | `makeCraterDetailTexture` 拆出 `buildCraterDetailData()`，1024² 细节图像素块进模块级 `detailDataCache`，第二次起只新建 `DataTexture` 包装（首帧上传） | 去掉返航重算 0.5s |
| `src/three/LunaLandingPad.tsx`（+34） | `makePadMaps` 拆出 `buildPadCanvases()`，4 张 1024² 画布（含 4.2 万颗颗粒 + Sobel 法线）进模块级 `padCanvasCache`；每次挂载只 `toTexture` 新建 CanvasTexture | 去掉返航重算 ~0.34s（makePadMaps 165 + hv 174ms） |

**CH-3 复测（dev :5190，全部同一口径探针）**

| 项 | 修复前 | 修复后 | 数据 |
|---|---|---|---|
| 到站（带地球往返流程）`ch-arrive-probe --earth=1` | 白幕 16.7s / maxGap 14504ms | **2.35s / maxGap 208.3ms**（`SCENE_TRANSITION 43554 → view:station 44207 → stationSceneReady 44738 → FPS_ACTIVE 45908`） | `.tmp/ch-arrive-after.log` |
| 到站（基线流程）`ch-arrive-probe` | 15–18s | **2.1s / maxGap 208.4ms**（`43001 → 43656 → 44144 → 45141`） | `.tmp/ch-arrive-after-base.log` |
| 到站灯表对拍 `ch-warm-diff.mjs` | WARM `spot0` / 到站 `spot1`，ADDED 48 | WARM = 到站 = `dir1 pt47 hemi1 amb1 spot1`；WARM keys 188 / progs 188、ARRIVED keys 186 / progs 186，**ADDED AT ARRIVAL 7 / GONE 9**，errors 0 | `.tmp/ch-warm-diff-final.log` |
| 返航月面重载 `ch-return-probe --tag=before` → `--tag=keep2` | 白幕 **6.41s**（`10948 → 11915 → 17354`），长帧 270.9 / 1779.2 / 3633.2ms | **2.07s**（`10885 → 11584 → lunaReady 12768 → FPS_ACTIVE 12956`），唯一 >150ms 帧 **845.8ms**（React 挂载），到站后 134 帧最大帧间隔 **21ms**；`__lunaProgramKeep = 783`；残余 GL `getProgramParameter` 376+434+115ms（保活覆盖外的少量 program） | `.tmp/ch-return-before.log/.json`、`.tmp/ch-return-keep2.log/.json`（另 `keep1` 1.955s / `after2` 仅门控 7.76s 的中间对照） |

**CH-4 全链路回归（`node .tmp/cg-fullchain.mjs --tag=ch2`，47 断言，23 截图 → `screenshots/cg-fullchain/ch2-*.png` + `ch2-report.json`）**

| 指标 | CG 基线（`dev-report.json`） | CH 复测（`ch2-report.json`） |
|---|---|---|
| SUMMARY | `total=47 failed=0 errors=0 aborted=false duration=291.5s` | `total=47 failed=0 errors=0 aborted=false duration=247.1s` |
| 去程到站 `SCENE_TRANSITION` | durMs 20776 · frames 307 · fps 15 · p95 12.6 · **maxGap 18146ms** | durMs **2474** · frames 331 · **fps 146.3** · p95 12.5 · **maxGap 262.5ms** |
| 返航回月面 `SCENE_TRANSITION` | durMs 9635 · frames 90 · fps 9.4 · p95 16.7 · **maxGap 6508.5ms** | durMs **1837** · frames 228 · **fps 137.5** · p95 12.5 · **maxGap 120.8ms** |
| 返航 `ROCKET_FLIGHT` | durMs 6940 · fps 117.7 | durMs 8934 · fps 127.4（脚本按帧采样，FLIGHT 时长本身就是过场时长） |
| 去程其余段 | BOARDING 1628 / FLIGHT 10427 / COCKPIT 3552 / APPROACH 12168 / DOCKING 7395 | 1639 / 10405 / 3155 / 12124 / 7653（持平） |
| 月面起始渲染 | calls 513 · tris 1,090,282 · fps 90.5 | calls 513 · tris 1,090,282 · fps 85.4（程序保活后 programs 146，无回退） |
| 控制台 | count 0 | **count 0** |

**门禁**：`npm run build` ✓（11.29s，0 报错）· `npx eslint src` **0 error / 78 warning**（与 CG 基线持平）· `npx vitest run` **41 文件 527 通过** · 全链路 dev 实拍 **47/47、0 console error**。AGENTS.md 完成定义自测核心路径（地月切换、建造放置、时间倍速、资源结算）均被 P3–P7 覆盖。

### 数据 / 脚本

| 路径 | 内容 |
|---|---|
| `.tmp/ch-arrive-probe.mjs` / `ch-warm-diff.mjs` | 到站探针 / 灯表对拍（warm vs 实景 lights·keys·progs·ADDED/GONE；`--earth=0` 基线流程，`__probeLights` 相机链路口径） |
| `.tmp/ch-return-probe.mjs`（`--tag=` / `--earth=0` / `--delayrelease=`） | 返航重挂载取证探针：事件时间线 + rAF gap + WebGL 调用分桶 + 长帧 CPU profile；`--delayrelease` 为实验用（延迟 `releaseArrival` 对照） |
| `.tmp/ch-warm-diff-after.log` / `-final.log`、`ch-arrive-after*.log`、`ch-return-before.*`、`ch-return-keep1.*`、`ch-return-keep2.*`、`ch-return-delay8.*` | 修复前/后各轮日志与 json |
| `screenshots/cg-fullchain/ch2-*.png` / `ch2-report.json` | 本轮全链路 23 张分段截图 + 报告 |
| `src/three/programKeepAlive.ts` | 月面着色器程序保活（新文件） |

### 范围 / 已知局限

- **残余小项**：返航白幕 2.07s 中 ~0.85s 是 LunaScene 的 React 挂载（含 3 次 Deferred 批次之外的首帧合成），其余为白幕脉冲过渡；到站 2.1–2.35s 含 900ms 安全点等待 + 站内首帧。两者都已从「十几秒冻结」压到「一次呼吸」，未继续拆。
- **保活边界**：`programKeepAlive` 只登记 `luna-root` 子树在就绪后 ~540 帧内出现的材质（本次 783 个材质对象）；之后再新建的材质（如玩家后续反复建造/拆除的动态建筑、事件特效）不保活，避免无限持有。几何 / 贴图仍正常 dispose，不进保活表。
- **`StationPrewarm.tsx` 含他人未提交改动**：工作树里该文件原本带一份未提交的「常驻轮询 / WATCHDOG_MS=45_000」改动（非本轮）；本轮 §CH 的 `WarmHeadlamp` 与头注释 ④ 叠加在其上，提交时一并入库，文档节与汇报已注明。
- **未提交内容（保持原样，未 stage）**：`docs/REFACTOR-STATUS.md` 工作树 2 行（他人）、`src/three/DistantModels.tsx`、`src/three/EarthScene.tsx`、`src/ui/GalleryFilmPlayer.tsx`、未跟踪 `src/three/distantModelMerge.ts`、`scripts/visual/shot-station-exterior.mjs`。提交里 `docs/REFACTOR-STATUS.md` 用 `git show HEAD:` 版本追加 §CH 写成 blob 进 index，不带入他人工作树改动；提交后回填工作树仍保留他人 2 行。
- **图像工具**：本会话图像 Read 仍不可用，验收以数值断言 + 23 张分段截图交付人工目检。
---

## 升空过场残余长帧收尾 · 阶段 CI：交会段抖动 2.1–2.4s → 342ms（预热门户着色器「摊平预热」+ 每对象暖机 RT 重设）（2026-12-21）

**起因**：CG 全链路（`dev-report.json` / `ch2-report.json`）里升空过场四段 `maxGap` 仍然扎眼：`FLIGHT 537.5 / COCKPIT 941.7 / APPROACH 958.4 / DOCKING 900`ms。本轮先用**无截图的干净探针**（`.tmp/ci-approach-probe.mjs`，gap 阈值 250ms、CDP CPU profile 500µs 对齐 rAF 帧间隙）排除测试脚本自身的截图停顿，再把交会段残余卡顿的根因逐项拆开并修复，最后全链路 47 条断言回归。

**CI-1 取证**

| 项 | 结论（实测证据） |
|---|---|
| 全链路 900ms 级 maxGap 多为假阳性 | `cg-fullchain` 在相段内调用 `page.screenshot()`（`awaitTrip` 的 flight 3.2s / cockpit blend / approach closing≤1500 / docking+2.3s 四处）→ 截图像素回读本身就吃 500–900ms；同口径无截图探针下：FLIGHT 25ms / COCKPIT 0 gaps>50ms / DOCKING 0 gaps>50ms |
| 真正残余卡顿只在 APPROACH | 干净探针三次跑数（`ci-approach-before/-trace/-traceu.json`，同一 gs 边界口径）：**APPROACH jank 2382 / 2370 / 2095ms，gaps>50ms 共 15 / 5 / 14 个，单帧最大 462 / 1217 / 467ms**；其余段 jank：BOARDING 104–137 / FLIGHT 25–300 / COCKPIT 271–354（含下一行的入口帧）/ DOCKING 13–17 / SCENE_TRANSITION 437–646（§CH 后正常水位的 3 个 200ms 级白幕帧）/ FPS_ACTIVE 306–523 |
| 根因 ①（主因）：预热门户 45 个新 program 一次性并发 link | `StationPrewarm` 在 25.44s（`t0`）调整场 `gl.compileAsync(tmp)`：JS 侧 60–65ms 建 45 个新 program（`info.programs` 155→199/205），之后 GPU 进程在 **25.5→29.3s 的 3.85s 里持续被编译队列占满** → 帧被 GPU 反压拖住：`getProgramParameter` 全量计时只有 ~28ms、gap 内 JS 线程 `(idle)` 243–449ms、实际 JS 38–53ms（CI-1 profile：26.1s 383ms、27.7–28.1s 467/579ms、偶发 1217ms 含 React dev `addValueToProperties` 等） |
| 根因 ②：预热门户 React 挂载帧 | React/R3F 把 719 节点 `<StationVisuals/>` commit 进游离 scene：`fillText` 系列程序化贴图（makeSignTexture / makeHoloTexture / makeHallBannerTexture / makeAtriumPanelAtlas / makeTelemetryTexture…）、`RoundedBoxGeometry`（getUv / toNonIndexed / convertBufferAttribute）、`Box3.setFromObject`（expandByObject / computeBoundingBox）→ 2 帧 129–283ms |
| 根因 ③：APPROACH 入口帧（灯表切换） | COCKPIT→APPROACH 首帧 279–354ms：`ApproachTarget` 的 `lit` 翻转 → 宿主灯表 dir+2 / point+1 + spot1 头灯 + 5 个新 program + 全材质 light uniform 刷新（`setProgram` / `refreshUniformsCommon` / `markUniformsLightsNeedsUpdate`）；该帧被 `ApproachFlash` 全白幕（opaque 80ms + 900ms 淡出）完全盖住 |

**CI-2 修复（2 个源文件）**

| 文件 | 改动 | 说明 |
|---|---|---|
| `src/three/warmPrograms.ts`（+111/−3） | 新增 `WarmProgramsOptions`；`warmPrograms(gl, scope, camera, root?, opts)` 支持 `paced: { gapMs }` / `onProgress` / `shouldStop`：`collectMaterialJobs(scope)` 收集「材质 → 首个使用它的可渲染对象」，逐对象**同步** `gl.compile(obj, camera, scene)`，用 `gl.info.programs.length` 判断是否新建了 program，**每新建一个就让出 `gapMs`**（`setTimeout` 宏任务，帧照画）；连续 32 个命中缓存的材质让出一次宏任务；透射 DoubleSide 的 §BC BackSide 补编同样走摊平。非 paced 调用方（LaunchPrewarm / LunarRocket）路径不变 | 控 GPU 进程里同时在编的 program 数（worker 池 ~8 线程 → 45 个并发 = 3.4s 打满；实测 150ms 间隔下交会段 26–31s 零 gaps>50ms）。**不查 `isReady()`、不等就绪**：门户在到站前从不渲染，program 只要在到站前建好并在后台编完即可 |
| 同上（踩坑 ②） | `compileOnePaced` 每个对象 compile 前都 `gl.setRenderTarget(getWarmTarget(gl))` | **首版失败根因**：摊平循环 `await` 让出期间宿主渲染循环照常跑帧，把 currentRenderTarget 改回 composer RT / null → 之后 compile 出「srgb + ACES」直出变体（cacheKey 与主画面线性变体不重叠）：实测多建 121 个废 program（`info.programs` 42s 时 276 vs 基线 200）、到站仍缺 35 个线性变体 → 复现 §CH 修掉的 **15.5s 白幕冻结**。每对象重设暖机 HalfFloat RT 后（§BB 同口径）完全恢复 |
| `src/three/StationPrewarm.tsx`（+21/−3） | portal 预热改 `{ skipShaderErrorCheck: true, paced: { gapMs: 150 }, shouldStop: () => !alive, onProgress }`（`PREWARM_GAP_MS = 150`）；hostScene 补编同样走摊平 `paced: { gapMs: 120 }`；`PrewarmProbe` 新增 `jobs`（材质任务数，376） | 实测 portal：25.44 → 31.19s（5.76s）建 44 个新 program（155→199），`hostMs` 159ms（4 个站体材质）；到站前 ~12s 全部编完，白幕→FPS_ACTIVE 仍 2.35s（§CH 水位持平） |

**CI-2 迭代记录（中间失败两版，最终未入库）**

| 版本 | 做法 | 结果 |
|---|---|---|
| 首版（`--tag=after`） | 逐材质 `await gl.compileAsync(对象)`（等 `program.isReady()`） | 每次 `gl.getProgramParameter(COMPLETION_STATUS_KHR)` 同步阻塞 **~650–830ms** 直到该 program link 完成 → 45 个串行 37.7s，预热拖到到站之后 → 白幕 17.6s 冻结 + 44 个 srgb 废 program |
| 二版（`--tag=after2`） | 改为摊平（不查 isReady），但只在 `warmPrograms` 入口 setRenderTarget 一次 | RT 被帧循环改回 → 121 个 srgb 废 program + 到站缺 35 个线性变体 → 白幕 15.5s；`hostMs` 虚高 8273ms |
| 终版（`--tag=after3`） | 摊平 + **每对象重设暖机 RT** | 见下表 |

**CI-3 复测（dev :5190，headless Edge + ANGLE D3D11，全部 `ci-approach-probe.mjs` 同口径；jank = Σ max(0, dt−16.7ms)）**

| 段（gs 边界） | 修复前 3 跑（before / trace / traceu） | 修复后（after3） | 说明 |
|---|---|---|---|
| ROCKET_BOARDING | 125 / 104 / 125ms（max 83） | 137ms（max 95.7） | 持平（运行间波动） |
| ROCKET_FLIGHT | 300 / 117 / 25ms（max 41.7–150） | **25ms（max 41.6，0 gaps>50）** | 持平最好水位 |
| ROCKET_COCKPIT | 350 / 354 / 292ms（max 296–354，1 gap） | 271ms（max **279.2**，1 gap） | 唯一 gap = COCKPIT→APPROACH 入口帧（gs 时间戳落在 COCKPIT 相内），见下行 |
| ROCKET_APPROACH | **2382 / 2370 / 2095ms，gaps>50 15 / 5 / 14 个，max 462 / 1217 / 467** | **342ms，2 个 gap：133ms（24.48s）+ 225ms（24.71s），max 224.9** | 26.1s / 27.7–28.1s 的 383 / 467 / 579 / 1217ms GPU 反压长帧**全部消失**；残余 2 个 gap 是预热门户 React 挂载帧（落在 900ms 白闪淡出期，白幕 ≥50% 不透明时被部分遮住） |
| ROCKET_DOCKING | 17 / 17 / 17ms（0 gaps>50） | **13ms（max 29.2，0 gaps>50）** | 持平 |
| SCENE_TRANSITION | 437 / 646 / 604ms（3 gaps，200ms 级白幕帧） | **546ms（3 gaps：213 / 125 / 217）** | §CH 水位持平；白幕→FPS_ACTIVE **2.35s**（before 2.37–2.40s） |
| FPS_ACTIVE（到站后 1.5s） | 523 / 356 / 339ms（max 41.7，0 gaps>50） | 306ms（max 37.5，0 gaps>50） | 持平 |
| program 数 / 预热窗 | 155→200/205；t0→t1 3.69–3.88s，hostMs 6–9ms | 154→199（±2 = 门户卸载释放）于 31.0s 稳定；t0→t1 **5.76s**，hostMs 159ms；`jobs` 376 | 预热窗口内 25.4→31.1s 单帧最长 **41.6ms**（无 >50ms gap） |

**CI-4 全链路回归（`node .tmp/cg-fullchain.mjs --tag=ci1`，47 断言，23 截图 → `screenshots/cg-fullchain/ci1-*.png` + `ci1-report.json`）**

| 指标 | CH 复测（`ch2-report.json`） | CI 复测（`ci1-report.json`） |
|---|---|---|
| SUMMARY | `total=47 failed=0 errors=0 aborted=false duration=247.1s` | `total=47 failed=0 errors=0 aborted=false duration=241.4s` |
| 去程到站 `SCENE_TRANSITION` | durMs 2474 · fps 146.3 · maxGap 262.5ms | durMs **2238** · fps 147.9 · maxGap **241.6ms** |
| 返航回月面 `SCENE_TRANSITION` | durMs 1837 · fps 137.5 · maxGap 120.8ms | durMs **1805** · fps 124.8 · maxGap 212.5ms |
| 去程 `ROCKET_APPROACH`（含脚本截图） | p95 8.4 · maxGap 958.4（脚本 shot） | **p95 4.3** · maxGap 925（脚本 shot：`approach closing≤1500` 处 `page.screenshot`，非引擎卡顿） |
| 其余升空段（含脚本截图） | BOARDING 1639 / FLIGHT 10405 / COCKPIT 3155 / DOCKING 7653 | 1630 / 10440 / 3279 / 7700（持平；maxGap 均来自脚本 shot） |
| 站内到站渲染（A3） | calls 434 · tris 246,491 · programs 195 · fps 48 | calls 434 · tris 246,491 · programs 209 · fps 48.2 |
| 月面返航渲染（W9） | calls 517 · tris 1,092,534 · programs 176 · fps 97.6 | calls 517 · tris 1,092,534 · programs 190 · fps 92.5 |
| 交会自动对接（R7） | dockSeen · firstRange 10750 → lastRange 100 · flightMs 1629 / cockpitMs 6593 | dockSeen · firstRange 10750 → lastRange 100 · flightMs 1619 / cockpitMs 6571 |
| 控制台 | count 0 | **count 0** |

**门禁**：`npm run build` ✓（12.13s，0 报错）· `npx eslint src` **0 error / 78 warning**（与 CH 基线持平）· `npx vitest run` **41 文件 527 通过** · 全链路 dev 实拍 **47/47、0 console error**。

### 数据 / 脚本

| 路径 | 内容 |
|---|---|
| `.tmp/ci-approach-probe.mjs` | 干净探针（改自 `ch-arrive-probe`）：gap 阈值 250ms / big gap 450ms、events 时间线、GL 调用 ≥1.5ms 分桶、CDP CPU profile，输出 `ci-approach-<tag>.json` |
| `.tmp/ci-prof.mjs` / `ci-stacks.mjs` / `ci-chain.mjs` / `ci-hist.mjs` | profile↔rAF 对齐（`<tag>` 对应 `ci-approach-<tag>.json`）、时间窗调用栈聚合、函数名溯源、时间桶直方图 |
| `.tmp/ci-trace-probe.mjs` | 插桩 `gl.compile` 计时 / `createProgram` 时间戳 / `getProgramParameter` 全量计时（已排除其自身插桩开销） |
| `.tmp/ci-approach-before.{log,json}`、`ci-approach-trace{,u}.{log,json}`、`ci-approach-after{,2,3}.{log,json}`、`ci-prof-*.txt` | 修复前 3 跑 / 两版失败中间态 / 终版 after3 的日志与 json |
| `screenshots/cg-fullchain/ci1-*.png` / `ci1-report.json` / `.tmp/cg-fullchain-ci1.log` | 本轮全链路 23 张分段截图 + 报告 |
| `.tmp/ci-record.md` | 本节原文 |

### 范围 / 已知局限

- **残余 ①（被白闪遮住）**：COCKPIT→APPROACH 入口帧 279ms（`ApproachFlash` 全白幕 opaque 80ms + 900ms 淡出 → 该帧为纯白）；本轮未改灯表切换路径（会把舱内光照带偏，风险大于收益），保留为残余并记录。
- **残余 ②（落在白闪淡出期）**：预热门户 React 挂载 2 帧 133 + 225ms（`StationVisuals` 首次 commit：程序化贴图 `fillText` / `RoundedBoxGeometry` / `Box3.setFromObject`）。已尝试改为更早挂载（座舱段）的方案未采纳：`useGLTF.preload` 的站内 GLB 预取在座舱切入同一帧才启动，门户子树挂起时机不可控，挂载帧可能落到黑闪（`LaunchHaze` 420ms）之外；且该挂载在到站白幕内还会再发生一次（真实站内挂载），本轮不动站内组件。
- **摊平模式是否等就绪**：`paced` 不查 `isReady()`（逐材质查会同步阻塞 ~700ms/次，见迭代记录）；依赖「到站距预热完成还有 ~12s」的既有窗口约定（`WATCHDOG_MS=45_000` 不变）。若未来把预热提前到更靠近到站的时刻，需要重新评估后台链接是否完成。
- **`StationPrewarm.tsx` 含他人未提交改动**：工作树里该文件原本带一份未提交的「常驻轮询 / WATCHDOG_MS=45_000」改动（§CH 已一并入库）；本轮 §CI 的 `paced` 接线叠加在其上。
- **未提交内容（保持原样，未 stage）**：`docs/REFACTOR-STATUS.md` 工作树 2 行（他人）、`src/three/DistantModels.tsx`、`src/three/EarthScene.tsx`、`src/ui/GalleryFilmPlayer.tsx`、未跟踪 `src/three/distantModelMerge.ts`、`scripts/visual/shot-station-exterior.mjs`。
- **图像工具**：本会话图像 Read 仍不可用，验收以数值断言 + 23 张分段截图交付人工目检。
---

## 玩法链路补齐 · 阶段 CJ：5 条玩法主链路端到端取证 + 3 个真实缺陷修复（全链路二期）（2026-12-21）

**起因**：CG 全链路 47 条断言走的是「开局即 `eventsEnabled:false`、隐藏事件引导浮层」的直通路径；**随机事件、两难选择（`ChoicePanel`）、停转窗口 / 坏结局（`BadEndScene`）、新家园结局（`EndingPanel`）、太空电梯乘梯（`ElevatorRideButton`）** 这 5 条玩法主链路在浏览器里从未被玩家视角验证过（只有 `src/game/__tests__` 纯函数单测）。本轮新增玩法链路端到端脚本，真机跑通 5 条链路，修掉实测确认的真实缺陷，并把脚本沉淀为仓库内可重复执行的验收工具。

**CJ-1 取证**（`.tmp/cj-probe.mjs --tag=before` → `.tmp/cj-probe-before.{log,json}`、`screenshots/cj-verify-1/before-*.png`；**28 项断言 24 PASS / 4 FAIL / 0 console error**）

| 链路 | 结论 | 实测证据（headless Edge + ANGLE D3D11，1706×1067 @ dsf 1.5，dev :5190） |
|---|---|---|
| P0 / A 随机事件 | 链路完好（A1–A8 全 PASS） | 开局 `mode=campaign, eventsEnabled=true, nextEventDay=8, cam=ORBIT, playerMode=true`；day 8.13 出现预警 `⚠ 预警：月震 将在 0.8 天后抵达 — 建「减震基座」…`；`[data-testid="event-tutorial"]` 440×168 可见，点击后 count=0 且 `localStorage['eg-event-tutorial-v1']='1'`；预警条可见；时间线 8.13d warn=[moonquake] → 9.13d active=[moonquake] → 10.13d 平息（`月震 已平息`） |
| B 两难选择 | 链路完好（B1–B5 全 PASS） | CH.5 两步补齐 → `cinematic.kind='stop'`、chapter 6、stoppedRotation=true、queue 空、无 badEnding；ESC 跳过 stop 后 `gs=FPS_ACTIVE`；`[data-testid="choice-panel"]` 可见（`CRISIS DECISION · 停转窗口` / 保地下城 / 保发动机）；点 `choice-save-city` → `milestones.choice='save-city'`、面板消失、radio=陈屿「保地下城。阵列冷却降载…」；再调 `makeChoice('save-engines')` 仍为 `save-city`（永久） |
| D 新家园结局 | **缺陷 D-1**（D2/D3 FAIL） | 注入 CH.10 完成态 → day 11.13 `arrived=true`、`cinematic.kind='arrival'`；ESC 跳过后 `cinematic=null, arrived=true`，但 `[data-testid="ending-panel"]` **不出现**。根因：`src/App.tsx` `{planet === 'luna' && <EndingPanel />}` —— CH.10 在比邻星殖民地完成时 `planet==='earth'`，结算面板永不渲染（`EndingPanel` 自身只依赖 `arrived && !cinematic && cinematicQueue.length===0`，无任何星球依赖） |
| C 坏结局 + 回到停转前 | **缺陷 C-1**（C6/C7 FAIL） | CH.5 无方舟 → 停转 → `badEnding=true, cinematic='stop', queue=['badEnd']` → 跳过 stop 后 `[data-testid="bad-ending"]` 可见（`MISSION FAILED · 停转窗口 方舟未能开工`，终局锁定：ESC / 点背景不关闭，speed=0）；点「↺ 回到停转前」→ `retryPreStop()` 返回 true、瞬间恢复 day 41.5 / ch5，但**同一 tick 内又推进到 ch6 / stopped=true / bad=true / cinematic='stop'**（timeline：41.5d ch5 → 41.63d ch6）→ 死循环。`.tmp/cj-dbg.mjs` 读 `earthgame-save-v2-prestop` 定位根因：5s 自动存档（`setInterval(save, 5000)`）在 `save()` 里把检查点持续刷新，最后一份变成 `done:['c5-steering','c5-thrust']`、下一 tick 即完成 CH.5 的临停状态（修复前读数 `prestop #3: done=2 项, speed=4`） |
| E 太空电梯乘梯 | 链路完好（E1–E3 全 PASS） | 地球轨道 + 完工 `earth_elevator` → 按钮「▲RIDE THE ELEVATOR 乘坐太空电梯 · 直达同步轨道」225×54 可见；点击 → `elevatorRide=true`、HUD `ORBITAL ELEVATOR / CLIMBER TELEMETRY`、高度读数 13,210km、`inputOwner=cinematic`；点「跳过」（`.tmp/cj-dbg-e.mjs` 用 `elementFromPoint` 证实按钮真实可点，探针首跑用子串 locator 命中了隐藏按钮，非缺陷）→ `view='station', elevatorRide=false, gs=FPS_ACTIVE, playerMode=true` |

**CJ-2 修复（3 个真实缺陷，6 个源文件 + 1 个新验收脚本）**

| 缺陷 | 文件 | 改动 | 说明 |
|---|---|---|---|
| D-1 结算面板被星球门控 | `src/App.tsx` | `{planet === 'luna' && <EndingPanel />}` → `<EndingPanel />` | 无条件挂载；`EndingPanel` 内部已有 `cinematic` 清空后才弹的门控 |
| C-1 停转前检查点被 5s 自动存档持续刷新 | `src/persistence/repository.ts` | `SaveRepository` 新增 `hasPrestop()`（`STORAGE_KEYS.prestop` 非空，try/catch） | 供 `save()` 判断「本条时间线是否已锚定」 |
| 同上 | `src/store/slices/saveSlice.ts` | `save()`：prestop 写入条件追加 `&& !saveRepo.hasPrestop()`；`continueGame()`：读到 `base.chapter < 5` 的档时 `saveRepo.clearPrestop()` | 检查点**锚在 CH.5 入口（一次战役只写一次）**，恢复后整章 CH.5 窗口重新给回玩家；回到更早时间线的旧检查点作废，下次 CH.4→5 重新锚定 |
| 同上 | `src/store/slices/worldSlice.ts` | `advance()`：闭包标志 `enteredCh5` 捕获 `mode==='campaign' && chapter 4→5` 跨越，`set` 之后立即 `get().save()` | 跨越的同一 tick 就落检查点，不依赖 5s 定时恰好落在 CH.5 开头；每 tick 仅一次廉价比对 |
| B-1 两难选择牺牲反应被压力线同 tick 顶掉（复测暴露） | `src/ui/RadioBridge.tsx` | 回响首拍（`choice && echoUntil===0`）提到压力分支之前，`holdUntil = Date.now() + ROTATE_MS(9s)` 期间不切压力线 | 旧逻辑把回响排在压力分支之后：只要场上有损毁/断供设施，`makeChoice` 写入的 `choiceRadio` 会在同一轮 store 订阅里被 `p-damage-chen`（「有设施烧毁了…」）顶掉 → 玩家选完永远看不到后果回响（after 轮实测 B4 FAIL 复现） |
| 单测 | `src/persistence/__tests__/persistence.test.ts` | 检查点用例补 `hasPrestop()` false → true → false 断言 | — |
| 验收脚本入库 | `scripts/visual/check-gameplay-chains.mjs`（新增） | 由 `.tmp/cj-probe.mjs` 转换：30 条断言 + 关键帧截图 + `<tag>-report.json`；dev server 未启动自动拉起；退出码 0=全过 | 与 `scripts/visual/check-station-prewarm.mjs` 同款约定 |

**CJ-3 复测（`.tmp/cj-probe.mjs --tag=after` / `--tag=after2`，同口径）**

| 断言 | 修复前（before） | after（修复后首跑） | after2（终版） |
|---|---|---|---|
| SUMMARY | total=28 failed=4 errors=0 | total=30 failed=3 errors=0 | **total=30 failed=0 errors=0** |
| A1–A8 随机事件 | 全 PASS（moonquake 预警→生效→平息） | 全 PASS（本轮随机到 solar_storm，同样 warn→active→cleared） | 全 PASS |
| B1–B3 / B5 | 全 PASS | 全 PASS | 全 PASS |
| B4 choice-applied | PASS | **FAIL**：radio 已变成陈屿「有设施烧毁了…」（B-1） | **PASS**：radio=陈屿「保地下城。阵列冷却降载…」、`radioDom=true` |
| D2 ending-panel-visible | FAIL（vis=false） | FAIL（vis=false；定位为 dev server 仍发旧 `App.tsx`：HMR 后 `/src/App.tsx` 里仍是 `planet === "luna" && jsxDEV(EndingPanel)`，touch 触发重转后消失） | **PASS**：文案含 `新家园纪元` / `远征天数 T+12d` / `继续经营` |
| D3 ending-continue | FAIL | FAIL | **PASS**：click=pw、面板收起、arrived 保留、day 12.13→15.13 |
| C1 prestop-anchored-at-ch5-entry | （旧探针为「手动 save 写检查点」C1 PASS） | **PASS**：CH.4→5 跨越 tick 自动锚定 `day 41.5 / ch5 / done=[c4-dome,c4-elevator] / steer=1 / ark=false` | PASS（savedAt 一致） |
| C2b checkpoint-not-overwritten | —（修复前 prestop 被覆盖为 done 含 c5 两项） | **PASS**：坏结局后 prestop 的 savedAt / day / done 与锚点完全一致 | PASS |
| C6 retry-prestop-restores | FAIL（41.63d 即 ch6 stopped=true bad=true） | **PASS**：ch5、stopped=false、bad=false、speed=1、gs=FPS_ACTIVE、view=game、badGone、steer=['cj-steer-1']、无 c5 完成项 | PASS |
| C7 restored-timeline-stable | FAIL（day 停在 41.63d） | **PASS**（恢复后 2.5s 内不再停转） | **PASS**：day 42.25→44、ch5、stopped=false、bad=false、cine=null |
| E1–E3 太空电梯 | 全 PASS（E3 skipVia=eval） | 全 PASS | **PASS**（E3 skipVia=pw，精确匹配 `/^跳过$/`） |

**CJ-4 全链路回归 + 门禁**

| 项 | CH/CI 基线 | CJ 复测 |
|---|---|---|
| 原全链路 `node .tmp/cg-fullchain.mjs --tag=cj1`（47 断言 / 25 截图 → `screenshots/cg-fullchain/cj1-*`） | ci1：`total=47 failed=0 errors=0 duration=241.4s` | **`total=47 failed=0 errors=0 aborted=false duration=232.2s`**（47/47 PASS） |
| 去程到站 `SCENE_TRANSITION` | 2237.5ms（ci1） | **2321.4ms** |
| 返航回月面 `SCENE_TRANSITION` | 1805.4ms（ci1） | **2200.0ms** |
| 站内到站渲染（A3） | calls 434 · tris 246,491 · programs 209 · fps 48.2 | calls 434 · tris 246,491 · programs 186 · fps 46.3 |
| 月面返航渲染（W9） | calls 517 · tris 1,092,534 · programs 190 · fps 92.5 | calls 517 · tris 1,092,534 · programs 188 · fps 84.2 |
| 交会自动对接（R7） | dockSeen · firstRange 10750 → lastRange 100 · flightMs 1619 / cockpitMs 6571 | dockSeen · firstRange 10750 → lastRange 100 · flightMs 1611 / cockpitMs 6776 |
| 控制台 | count 0 | **count 0** |
| `npm run build` | ✓ 0 报错 | ✓ 0 报错（exit 0） |
| `npx eslint src` | 0 error / 78 warning | **0 error / 78 warning** |
| `npx vitest run` | 41 文件 527 通过 | **41 文件 527 通过**（含新增 `hasPrestop` 断言） |
| `node scripts/visual/check-gameplay-chains.mjs --tag=cj1`（入库脚本实跑） | — | **`total=30 failed=0 errors=0 aborted=false`**（30/30 PASS，exit 0；11 张截图 + `cj1-report.json`） |

### 数据 / 脚本

| 路径 | 内容 |
|---|---|
| `scripts/visual/check-gameplay-chains.mjs`（入库） | 5 条玩法主链路端到端验收脚本（30 断言，`--tag=` / `--base=`，输出 `screenshots/cj-verify-1/<tag>-*.png` 与 `<tag>-report.json`） |
| `.tmp/cj-probe.mjs` | 本轮探针原型（before / after / after2 三轮共用） |
| `.tmp/cj-probe-{before,after,after2}.{log,json}` | 三轮日志与逐项断言 / 时间线 / 原始采样 |
| `.tmp/cj-dbg.mjs` / `cj-dbg-e.mjs` / `cj-dbg-d.mjs` | 根因 C（prestop #1/#2/#3 内容对照）、E 跳过按钮命中验证、D 面板缺失调试 |
| `.tmp/cj-gameplay-cj1.log`、`screenshots/cj-verify-1/cj1-*.png` / `cj1-report.json` | 入库脚本实跑日志 / 截图 / 报告 |
| `screenshots/cj-verify-1/{before,after2}-*.png` | 修复前 / 终版关键帧截图 |
| `.tmp/cg-fullchain-cj1.log`、`screenshots/cg-fullchain/cj1-*` | 本轮全链路回归日志 / 截图 / 报告 |
| `.tmp/cj-record.md` | 本节原文 |

### 范围 / 已知局限

- **「返回标题 · 读取存档」在坏结局后仍见坏结局屏**：5s 自动存档槽已是停转 / 坏结局状态（设计口径：终局锁定，读更早的手动存档槽即可）。本轮不改。
- **老存档（§CJ 之前已进入 CH.5 的档）**：首次自动存档按「首份即锚点」写入，锚点内容为当时状态（尽力而为，不追溯 CH.5 入口）。
- **CH.5 入口即完成**：若玩家进入 CH.5 时已提前满足两步（3 座转向机 + 推力 ≥ 2），入口即完成章节属正常规则。
- **检查点随更早读档作废**：`continueGame` 读到 `chapter < 5` 的档会 `clearPrestop()`，下次 CH.4→5 重新锚定；已锚定后不再被任何后续存档覆盖（含手动存档）。
- **RadioBridge 首拍保留 9s 是真实时间**（与轮播间隔 `ROTATE_MS` 同口径）；§CJ 前已做选择的旧档读入后会按首拍再播一次选择反应（无副作用）。
- **未提交内容（保持原样，未 stage）**：`docs/REFACTOR-STATUS.md` 工作树 2 行（他人）、`src/three/DistantModels.tsx`、`src/three/EarthScene.tsx`、`src/ui/GalleryFilmPlayer.tsx`、未跟踪 `src/three/distantModelMerge.ts`、`scripts/visual/shot-station-exterior.mjs`。
---

## 返航过场对称化 · 阶段 CK：站内月港返航升级为「登舰 → 升空 → 座舱 → 交会 → 对接 → 换景」完整座舱演出（2026-12-22）

**起因**：月面 → 空间站去程自 CG / BH–BL 阶段起已是完整 7 态过场（`ROCKET_BOARDING → ROCKET_FLIGHT → ROCKET_COCKPIT → ROCKET_APPROACH → ROCKET_DOCKING → SCENE_TRANSITION → FPS_ACTIVE`）；而站内月港返航（`station-luna`）仍是旧 shuttle 运镜——`BOARDING → FLIGHT(9s) → SCENE_TRANSITION`，只有 9 秒站外伴飞 + 白幕，与去程观感完全不对称。本阶段把返航升级为与去程同构的座舱内演出。

**CK-1 改动**

| 文件 | 改动 | 说明 |
|---|---|---|
| `src/three/rocket/returnDescent.ts`（新增） | 返航纯数值口径（无 DOM / React / three） | `RETURN_STAGE_POS [0,440,0]`（返航座舱舞台挂点，远离站体）、`RETURN_MOON_R 900`、`RETURN_SIGHT`、`RETURN_HANDOFF_OFFSET`；座舱滑行段 32 km → 12 km、1780 → 2500 m/s（`returnCruiseAt`，与 `COCKPIT_HOLD = 12 s` 对齐，末值无缝接进近段）；`returnFuelAt`（着陆≈4%）、`returnVisualDistance`（真实距离 → 舞台压缩映射）、`returnZonePos`（着陆区始终落在视线基准方向）、`returnDockingAt`（DOCKING 7 s 舱外机位：高度 / 节流 / 月尘 / 机位 / 焦段）、`returnStageEnabled / returnStageVisible` |
| `src/three/rocket/returnStageBind.ts`（新增） | 舞台节点绑定（visuals ↔ controller） | `returnStageNodes` 句柄 + 订阅 + `getReturnStageCabin()`（controller 拿到座椅节点 `CockpitMount` 供 `CockpitView.enter()` 的 `seat.attach(camera)`） |
| `src/three/rocket/ReturnStage.tsx`（新增） | `ReturnStageVisuals`（月面球 + 着陆区 + 着陆器 + 羽流 / 月尘 + 舱外机位）+ `ReturnStageController`（推进 APPROACH / DOCKING 舞台姿态；`docked` 后置 `SCENE_TRANSITION`；DEV 写 `__returnCockpit{active,gs,route,mode,range,progress,stageBound,stageVisible,landerY,cam}`） | 挂在 `StationVisuals`（`live={!envScene}`）与 `StationInterior` |
| `src/three/RocketSequence.tsx` | 新增 `handoffToReturnCockpit()`：FLIGHT 结束且 `rocketRoute === 'station-luna'` 时不直切白幕，而是把相机放到返航座椅前上方 `RETURN_HANDOFF_OFFSET`、朝向 = 座椅朝向，并置 `ROCKET_COCKPIT`（下一帧 `CockpitView.enter()` 保持世界变换，不跳帧）；其余 shuttle 路线保持 `FLIGHT → 白幕` 直切 | 去程（luna-station）逻辑零改动 |
| `src/three/CockpitView.tsx`、`src/three/rocket/cockpit.ts`、`src/three/rocket/CockpitCabin.tsx`、`src/three/__tests__/cockpit.test.ts` | 座舱 / 交会状态机与仪表复用：返航座舱 12 s → E 键可跳过 → `ROCKET_APPROACH` → 自动对接 → `ROCKET_DOCKING` → 白幕；`cockpitReady` / `cockpitEnterResumes` / `cockpitOwnsState` 等口径沿用 | 单测 +15 |
| `src/ui/CockpitHud.tsx` | 返航座舱 HUD：`COCKPIT / APPROACH / DOCKING` 三态出高度 / 速度 / 距离 / 推进剂 / 键位提示，其余站内状态返回 `null` | 与月面去程共用同一块仪表 |
| `src/three/StationInterior.tsx`、`src/App.tsx`（3 行） | 站内视图挂载 `ReturnStageVisuals` / `ReturnStageController` 与 `<CockpitHud />` | — |
| `src/three/__tests__/returnDescent.test.ts`（新增） | 16 条单测：滑行读数单调 + 衔接、推进剂、距离压缩映射、`returnZonePos`、`returnDockingAt` 姿态、`returnStageEnabled / Visible` | — |

**CK-2 验收**（`.tmp/ck-probe.mjs --tag=ck` → `.tmp/ck-probe.log`、`.tmp/ck-probe-ck.json`、`screenshots/ck-verify/ck-01…13-*.png`；headless Edge + ANGLE D3D11，1706×1067 @ dsf 1.5）

| 项 | 实测 |
|---|---|
| 去程零回归 | `outbound arrived 45.9s`（月面 → 空间站） |
| 返航状态链 | `ROCKET_BOARDING@0.1 → ROCKET_FLIGHT@1.6 → ROCKET_COCKPIT@10.6 → ROCKET_APPROACH@23.8 → ROCKET_DOCKING@37.8 → SCENE_TRANSITION@45.9 → FPS_ACTIVE@48.8` |
| 全程 | total **51.9 s**，frames 8320，maxGap 908 ms，gaps>120 ms 17（集中在换景白幕 / 到站场景装配帧，与 CI 同量级），**errors 0** |
| 取证点（13） | flight / cockpit（blend≥0.98）/ cockpit-look（`__cockpitLook` 偏左上看月面）/ approach early-mid-near-window（range ≤ 9000 / 2500 / 400 / 110）/ docking early-mid-late（progress ≥ 0.18 / 0.55 / 0.86）/ transition / luna-arrived；`flags` 12/12 全中 |
| 单测 | `returnDescent.test.ts` 16 + `cockpit.test.ts` 17 = **33 passed** |
| 门禁 | `npx tsc -b` 0 error |

---

## 站内视觉缺陷修复 + 点光评估 · 阶段 CL：站厅装具按实景墙重锚（galley 重建；机柜 / 扶手 / 线缆 / 座椅归位）+ 49 盏点光帧耗时评估（2026-12-22）

**踏勘（射线实测，结论写进 `StationOutfitting.tsx` 文件头注释）**

- 到站厅主厅 x ≥ 1.80 两侧是 **|z| = 1.92 的白甲直墙**；地板面 `FLOOR_TOP = 0.15`；气闸前室 x 0.58..1.28、|z| ≤ 0.85；x ≈ 1.54 有一道横断隔墙（x 1.54..1.80，discard 门洞 |z| < 0.86、y 0.06..2.05，GLB 在 shader 里 discard → 普通 raycast 看不到，会被误判成墙）。
- `hallWallZ` 的「蜂腰」（1.18~1.39）只是**行走域收口**（`src/game/__tests__/credibility.test.ts:123` 断言 `stationAllows(2.6, 1.3, true) === false` 锁定），**不是几何墙**；旧装具按蜂腰贴装 → 悬在厅中 / 埋进地板。
- 旧 `GalleyNook` group 在 y=0（桌顶 0.124 < 地板 0.15）且 x=1.3、z≈1.03 正处在 1.54 隔墙 / 门洞交界 → 整组被墙挡住，**玩家不可见**。
- 环廊地板射线同为 0.15 FloorPlate（机柜 y=0.17 半埋，一并修）。

**CL-1 改动**

| 文件 | 改动 | 说明 |
|---|---|---|
| `src/three/StationOutfitting.tsx` | 新增实景常量 `HALL_WALL_Z = 1.92`、`HALL_FLOOR = 0.15`、`HALL_WALL_MOUNT = HALL_WALL_Z - 0.05`、`HALL_RACKS_NZ`（8 段）/ `HALL_RACKS_PZ`（2 段）；`RACK_SLOTS` 厅内按实墙（+Z 侧 rotY π / −Z 侧 rotY 0）；`RAIL_SLOTS` 类型加 `y?`，厅内 5 根 ×2 侧 `x = 1.88 + i·0.26`、`z = ±1.87`、`y = 0.62`（`IvaRails` 用 `s.y ?? 0.16`）；`RackWalls` / `StowageBags` 的 y 抬到 `HALL_FLOOR + …`；`CableRuns` 厅内 `x ∈ {1.9, 2.25, 2.6, 2.95}`、`y 1.72 / 1.76`、`z = ±1.87`；**`GalleyNook` 全量重写**（`GALLEY_X = 2.02`、`y = HALL_FLOOR`、`z = HALL_WALL_Z − 0.02`、局部 +Z 朝厅内 rotY=π：铰链横梁 / 桌面 0.34×0.02×0.24 / 4 腿 / 保温壶 / 2 杯 / 桌下青箱+橙箱 / 铭牌 / 暖光细条 resin honey / 小点光 0.4 / 1.8） | 删除 `hallWallZ as sharedHallWallZ` 导入与本地 wrapper（留注释说明历史误用） |
| `src/three/stationInteriorDressing.tsx` | 座椅 `bench(2.63, 1.09, 0.3, 1)` → `bench(2.63, 1.81, 0.3, 1)` | 靠实墙（1.92） |
| `src/game/stationLayout.ts` | `STATION_HALL_FURNITURE` 第一条 `{x0:2.46,x1:2.80,z0:1.00,z1:1.20}` → `{x0:2.46,x1:2.80,z0:1.70,z1:1.92}` | 视觉 / 碰撞同步 |
| 小调整 | `GALLEY_X 2.06 → 2.02`；储物箱 `[-0.27, y, 0.075]` → `[-0.05, y, 0.13]`（移到桌下） | 避开 +Z 侧 x=2.36 机柜（2.25..2.47） |

**CL-2 验收（语义栅格）**（`.tmp/cl-scene-map.mjs`：96×34 栅格、prep 还原 raycast 并跳过光柱 / 尘埃 / 中庭玻璃；before `.tmp/cl-scene-map-before.log` → after `.tmp/cl-scene-map-after.log`）

| 机位（after） | 合计格数 3264 | galley 命中 `G` |
|---|---|---|
| hall-entry (1.86, 0) | W:2013 F:832 H:179 .:98 R:45 b:35 G:34 L:24 w:4 | 34（before 旧机位 2） |
| hall-mid (2.36, −0.45) | W:1949 F:1043 H:134 .:61 R:30 b:24 G:21 w:2 | 21（before 1） |
| front-far (2.06, −0.55) | W:2045 F:906 H:153 .:58 R:35 b:21 L:19 G:18 o:7 w:2 | 18（before 8） |
| front-close (2.06, 0.72) | W:1741 F:806 H:327 R:129 b:116 G:104 L:41 | 104（before 63） |
| wide (2.9, −0.3) | W:1779 F:1138 H:176 .:56 R:44 b:34 G:21 L:15 w:1 | 21（before 5） |

（GALLEY_X 2.06 → 2.02 / 储物箱移到桌下后的最终复测 .tmp/cl-scene-map-final.log：G = 39 / 19 / 24 / 103 / 22，galley 在 5 个机位仍全部可见。）

（注：before 的 5 个机位是旧布局视角，与 after 机位不同，只作「旧装具确实不可见」的佐证，不作同机位前后对比。）

- Z 轴扫描（after）：x=2.3 low+Z → 1.78 `galley`；x=2.7 low+Z → 1.76 `hall-bench`；x=1.9 low−Z → −1.85 `stowage`；x=2.9 low+Z → 1.83 `rack-wall`。
- Y 轴扫描：6 个采样点地板全部 `0.15 FloorPlate`（机柜 / 装具的 y 基准统一）。
- 截图：`screenshots/cl-verify/after-{hall-entry,hall-mid,front-far,front-close,side-left}.jpg`（1600×900；`before-*.jpg` 为旧视角对照）。

**CL-3 点光评估**（`.tmp/cl-lights.mjs` → `.tmp/cl-lights.{log,json}`）

- 站内可见点光 **49 盏**（anon 28、station-ring-fill-light 6、station-moss-bay 4、station-medcargo 2、station-control-cabin 2、station-hall-warm / station-emergency-spill / station-observatory / station-sleep-pod / station-galley-warm / station-control-holo / station-berth-cabin 各 1；另有 Ambient / Hemisphere / Directional / Spot 各 1）。
- 固定机位 (1.86, 0) 看向 (2.06, 1.78) 的 rAF 帧耗时（headless Edge，1706×1067 @ dsf 1.5）：

| 工况 | 帧数 | avg | med | p95 | max |
|---|---|---|---|---|---|
| 全灯（49 盏点光） | 955 | 4.17 ms | 4.2 | 4.7 | 6.3 |
| 临时摘掉全部 49 盏点光 | 955 | 4.17 ms | 4.2 | 4.6 | 5.8 |
| 还原后复测 | 693 | 4.29 ms | 4.2 | 6.2 | 8.8 |

→ **无差异**：点光不是该机位的帧耗时热点，本阶段不动灯。`errors 0`。

---

## 工程收口 · 阶段 CM：死文件 / 死分支清理 + vite 手动分包死名 + eslint 78 warning 清零 + e2e 用例清单入库（2026-12-22）

**CM-1 死文件删除**（`git grep` 全仓 + 工作树 Grep 双查零引用；`git rm`，共 **−4284 行**）

| 文件 | 行数 | 复核 |
|---|---|---|
| `src/three/ElevatorComplex.tsx` | 1452 | 仅注释 / vite 正则提及 |
| `src/three/ElevatorPort.tsx` | 1026 | 同上 |
| `src/three/materials/stationTextures.ts` | 1220 | 同上 |
| `src/three/LunaRocket.tsx` | 421 | 同上 |
| `src/three/rocket/FreighterEscort.tsx` | 165 | 同上 |

- 保留：`src/three/ElevatorRideVisuals.tsx` 被 `EarthScene.tsx:21` 引用，**不可删**。

**CM-2 死分支**

| 文件 | 改动 |
|---|---|
| `src/three/PlayerTravel.tsx` | 删除 `StationToLuna()` 整个导出及注释块（−41 行；`LUNA_ROCKET_POS` 仍被 `LunaToStation` 使用） |
| `src/three/StationInterior.tsx` | import 去掉 `StationToLuna`；删除 `{travel === 'station-luna' && <StationToLuna />}` 与旧注释（返航自 CK 起走真正座舱舞台 `ReturnStage`），保留 `{travel === 'station-earth' && <StationToEarthLaunch />}` |

**CM-3 vite 手动分包死名**：`vite.config.ts` `manualChunks` —— `scene-luna` 正则去掉 `|LunarRocket`；`scene-earth` 正则去掉 `ElevatorComplex|ElevatorPort|ElevatorArk`。

**CM-4 eslint 78 warning → 0**（基线 `npx eslint src -f json`：**0 error / 78 warning**）

| 类别 | 条数 | 处置 | 涉及 |
|---|---|---|---|
| `Unused eslint-disable directive`（ruleId=null） | 17 | 直接删除失效指令 | 16 个文件第 1 行已无告警的 `react-refresh` 文件级 disable + `src/ui/station/TechTreePanel.tsx:255` 失效的 `exhaustive-deps` 行级 disable |
| `react-refresh/only-export-components` | 38 | 按仓库既有约定（「组件 + 常量 / 工具同文件导出」的 3D 零件模块不是 HMR 边界），在 19 个文件首行补 `/* eslint-disable react-refresh/only-export-components -- 3D 零件/工具模块：组件与常量函数同文件导出，非 HMR 边界 */` | DigDust / EarthSky / ElevatorRideVisuals / EvaView / FacilityMarkers / HiresExtras / LunaLandingPad / ModelWrapper / MoonFlight / RocketSequence / earth.EarthSatellites / earth.EarthSun / earth.SitePad / luna.ModuleProxy / models.WorkshopArks / models.arkGlb / port.StaticMerge / station.StationAstroneerKit / ui.CameraModeLayer |
| `react-hooks/exhaustive-deps` | 23 | **全部零行为变化修法**（见下） | 11 个文件 |

`exhaustive-deps` 的 23 条拆解：

- **复杂依赖表达式 → 提取标量变量**：`EarthPortIsland.tsx`（`origin[0]/[2]` → `originX/originZ`）、`luna/DustTrail.tsx`（`anchor` → `ax/ay/az`）、`luna/FarCull.tsx`（`center` → `cx/cz`）、`station/StationAstroneerKit.tsx`（`size` → `sx/sy/sz`）
- **组件内纯常量 → 提到模块级**：`models/earthIndustryLogistics.tsx` `ARC`、`portUegBuildings.tsx` `COMMAND_GLASS_ROWS`、`stationInteriorAirlock.tsx` `LINK_PIPES`
- **cleanup 里读 `ref.current` → 局部别名 `keysNow`**（`keys` 为 `useRef(new Set())` 恒定对象）：`FirstPersonController.tsx`、`PlayerController.tsx`
- **故意保留的依赖 → 行级 disable + 理由**：`luna/FarCull.tsx`（`far` 只是防重复 setState 的读值，进依赖会把刚置 true 的状态立刻重置回 false）、`MissionGuideMarker.tsx`（`missions` 只作重算触发器，memo 体内经 `missionView(useGame.getState())` 读当前任务）、`ui/StartScreen.tsx`（`saveRev` 是故意的重算触发器：递增即重读 localStorage 存档元信息）

结果：`npx eslint src` **0 error / 0 warning**；`npx tsc -b` **0 error**。

**CM-5 e2e 用例清单（仓库内可重复执行；统一口径：dev server `http://127.0.0.1:5190`、headless 系统 Edge、无头截图）**

| 脚本 | 命令 | 断言数 | 覆盖 |
|---|---|---|---|
| `e2e/smoke.spec.ts` | `npm run test:e2e`（playwright test，`playwright.config.ts`：msedge / 1600×900 @ dsf 2 / 单 worker / `webServer: npm run dev` reuseExistingServer / trace retain-on-failure） | 1 | 启动页 → 开始远征 → canvas 可见 → 控制台 0 error |
| `scripts/visual/check-fullchain.mjs`（**本阶段入库**，原 `.tmp/cg-fullchain.mjs`） | `node scripts/visual/check-fullchain.mjs --tag=<tag>`（~272 s） | **47** | 标题屏 / 极地前哨 → 开始远征 → 建造放置（FPS_BUILD）→ 工人建造 tick → 地月切换 → 走到火箭 E 开门 / 登舰 → 去程 7 态全过场 → 到站结算 → 站内行走 / 月港舱门 → **返航 7 态（CK）** → 卸货结算 → 顶栏次视图（模型 / NASA / 建模 / 港区）→ 返回 → ESC 暂停 → 保存 → 刷新 → 继续存档 → 控制台 0 error。产物：`screenshots/cg-fullchain/<tag>-*.png`（21 张）+ `<tag>-report.json` |
| `scripts/visual/check-gameplay-chains.mjs` | `node scripts/visual/check-gameplay-chains.mjs --tag=<tag>`（~5 min；dev server 未启动会自动拉起） | **30** | 随机事件：预警 → 首次引导浮层 → 生效 → 平息（A1–A8）；两难选择：停转 stop 过场 → ChoicePanel → 永久后果 → 电台回响（B1–B5）；坏结局 + 回到停转前检查点（C0–C7）；新家园结局 EndingPanel（D1–D3）；太空电梯乘梯（E1–E3）。产物：`screenshots/cj-verify-1/<tag>-*.png` + `<tag>-report.json` |
| `scripts/visual/check-station-prewarm.mjs` | `node scripts/visual/check-station-prewarm.mjs` | 判据 2 条（`maxStall < 1.0 s`、`newProgs ≤ 4`） | 月面 → 空间站到站白幕的着色器编译停顿（阶段 BE/CH） |
| `scripts/visual/check-gallery-player.mjs` | `npm run check:gallery-player` | 多条（见脚本头） | 建模展示馆 · 场景短片放映厅：片目轨 / 章节跳转 / 展品角标 |
| `scripts/visual/check-luna-exhibits.mjs` | `node scripts/visual/check-luna-exhibits.mjs` | 5 件展品 + 5 机位 | 月面基地展示馆展品入世（PBR 材质挂载 / 圆形碰撞 / 近景机位） |
| `scripts/visual/capture.mjs` + `diff.mjs` + `baseline-hashes.json` | `npm run capture` / `npm run visual:diff` / `npm run visual:baseline` | 11 个预设 | 视觉基线抓帧（title / luna / earth / ignition / elevator / elevator-base / port / frozen-city / frozen-street / station / polar）+ dHash 汉明距离 ≤ 8/64 与亮度 / 对比度 / 饱和度容差门禁 |
| `npx vitest run` | 单测 | **46 文件 / 582 用例** | `src/**/__tests__` 纯函数 + 组件单测（含 CK `returnDescent` 16 条） |

（`scripts/visual/shot-station-exterior.mjs` 为本次会话之外并行工作的未提交脚本，不在本阶段入库范围，此处只登记名目。）

**CM-6 统一回归**（同一工作树：CK + CL + CM 改动）

| 门禁 | 结果 |
|---|---|
| `npx tsc -b` | 0 error |
| `npm run build`（`tsc -b && vite build`） | ✓ built in 17.44 s |
| `npx eslint src` | **0 error / 0 warning**（78 → 0） |
| `npx vitest run` | **46 文件 / 582 用例 全过**（8.93 s） |
| `node scripts/visual/check-gameplay-chains.mjs --tag=cm` | **total=30 failed=0 errors=0 aborted=false** |
| `node .tmp/cg-fullchain.mjs --tag=cm`（47 断言） | total=47 failed=1 errors=0 duration=272.5 s —— 唯一失败 `P5-2 luna-back`：`fps 7.7`（avg 130 ms）但 `p50 12.5 ms / p95 16.7 ms / calls 519 / tris 1,091,490` 与历史 5 次通过运行逐项一致 → 采样窗（75 帧 ≈ 1 s）内混入一次 ~10 s 级停顿。定位复现（`.tmp/cm-p5-repro.mjs`：切回月面后 6.5 s 起采 75 帧，2 轮 × 2 次）：luna#1 `fps 123.3 / 49.1`（max 41.7 / 121 ms），3 s 后的 luna#2 `fps 89.7 / 89.2`（max 16.6 ms）→ 切回月面后头几秒仍有一次瞬态负载，但未复现 10 s 级停顿（属采样窗口撞上环境瞬时停顿的偶发） |
| `node .tmp/cg-fullchain.mjs --tag=cm2`（复跑） | **total=47 failed=0 errors=0 aborted=false duration=272.7 s**（P5-2 luna-back PASS：fps 94 / p50 12.4 ms / p95 12.6 ms / calls 519 / tris 1,091,490）—— **47/47 全绿** |
| `npx playwright test`（`e2e/smoke.spec.ts`） | **1 passed (43.0 s)**：启动页进入远征且控制台无报错 |
