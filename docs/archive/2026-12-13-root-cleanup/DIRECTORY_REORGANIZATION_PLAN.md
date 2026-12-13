# 目录结构重组计划

## 现状分析

### 当前问题
1. `src/three/` 根目录下有 60+ 文件，缺乏领域划分
2. `src/three/models/` 巨大 (Models.tsx 128KB, Greebles.tsx 51KB)
3. `src/three/rocket/`、`src/three/earth/`、`src/three/models/` 职责重叠
5. `src/three/studio/` 与 `src/studio/` 职责重叠
6. `src/ui/` 根目录 30+ 文件，缺乏分类
7. `src/three/rocket/` 17 个文件，可归类

### 重组原则
1. **领域驱动设计** - 按业务领域而非技术类型组织
2. **单一职责** - 每个目录职责单一
3. **共享最小化** - 共享代码下沉到 `shared/` 或 `core/`
4. **渐进式重构** - 分步骤迁移，每步验证构建

## 目标结构规划

```
src/
├── app/                          # 应用入口
│   ├── App.tsx
│   ├── main.tsx
│   ├── index.css
│   └── vite-env.d.ts
│
├── core/                         # 核心系统层
│   ├── audio/                    # 音频系统
│   ├── config/                   # 常量配置
│   ├── events/                   # 事件系统
│   ├── store/                    # 状态管理
│   └── utils/                    # 核心工具
│
├── game/                         # 游戏逻辑层 (纯逻辑，无 Three.js)
│   ├── constants.ts              # 游戏常量
│   ├── types.ts                  # 类型定义
│   ├── engine/                   # 游戏引擎核心
│   │   ├── engine.ts             # 主 tick 循环
│   │   ├── tick.ts               # 单步推进
│   │   ├── offline.ts            # 离线收益
│   │   └── shipping.ts           # 地月物流
│   ├── logic/                    # 业务逻辑
│   │   ├── economy/              # 经济系统
│   │   ├── build/                # 建造系统
│   │   ├── tech/                 # 科技树
│   │   ├── missions/             # 任务系统
│   │   └── events/               # 事件系统
│   ├── physics/                  # 物理/碰撞
│   │   ├── collision.ts
│   │   └── collisionRegistry.ts
│   ├── types.ts                  # 类型定义
│   └── constants.ts              # 游戏常量
│
├── scene/                        # 场景层 (Three.js 场景组合)
│   ├── lunar/                    # 月球场景
│   │   ├── LunaScene.tsx
│   │   ├── LunaTerrain.tsx
│   │   ├── LunaBaseExternal.tsx
│   │   ├── LunaScatter.tsx
│   │   └── LunaLandingPad.tsx
│   ├── earth/                    # 地球场景
│   │   ├── EarthScene.tsx
│   │   ├── EarthFacilities.tsx
│   │   ├── EarthPortIsland.tsx
│   │   └── EarthSky.tsx
│   ├── station/                  # 空间站场景
│   │   ├── StationInterior.tsx
│   │   ├── StationInteriorFX.tsx
│   │   └── StationArrivalBlend.tsx
│   ├── rocket/                   # 火箭场景
│   │   ├── RocketSequence.tsx
│   │   ├── approach.ts
│   │   ├── DockingCamera.tsx
│   │   └── rocket/               # 火箭子场景
│   │       ├── CockpitView.tsx
│   │       ├── CockpitCabin.tsx
│   │       ├── LaunchPlume.tsx
│   │       └── SeparationFX.tsx
│   ├── elevator/                 # 太空电梯场景
│   │   ├── ElevatorComplex.tsx
│   │   ├── ElevatorPort.tsx
│   │   ├── ElevatorRide.tsx
│   │   ├── ElevatorRideVisuals.tsx
│   │   └── ElevatorRideClock.ts
│   └── shared/                   # 共享场景组件
│       ├── SunRig.tsx
│       ├── Atmosphere.tsx
│       ├── Stars.tsx
│       ├── EarthSky.tsx
│       ├── SunRig.tsx
│       └── Scanline.tsx
│
├── entities/                     # 实体/模型层 (可复用的模型组件)
│   ├── buildings/                # 建筑模型
│   │   ├── factories/            # 工厂类
│   │   │   ├── SmelterArk.tsx
│   │   │   ├── FactoryArk.tsx
│   │   │   ├── ExcavatorArk.tsx
│   │   │   ├── ShipyardArk.tsx
│   │   │   ├── LunaEngineArk.tsx
│   │   │   └── FusionArk.tsx
│   │   ├── habitats/             # 居住类
│   │   │   ├── HabitatArk.tsx
│   │   │   ├── DomeArk.tsx
│   │   │   └── UndercityArk.tsx
│   │   ├── mega/                 # 巨构
│   │   │   ├── EngineArk.tsx
│   │   │   ├── EngineBaseKitbash.tsx
│   │   │   ├── SteeringArk.tsx
│   │   │   ├── ElevatorArk.tsx
│   │   │   ├── OrbitalRingArk.tsx
│   │   │   └── NavigatorArk.tsx
│   │   ├── power/                # 能源类
│   │   │   ├── SolarArk.tsx
│   │   │   ├── FusionArk.tsx
│   │   │   ├── BatteryArk.tsx
│   │   │   ├── CoolingArk.tsx
│   │   │   └── RadiatorBank.tsx
│   │   ├── resource/             # 资源类
│   │   │   ├── MassDriverArk.tsx
│   │   │   ├── ExcavatorArk.tsx
│   │   │   ├── DrillArk.tsx
│   │   │   ├── BatteryArk.tsx
│   │   │   ├── StorageArk.tsx
│   │   │   └── ShieldArk.tsx
│   │   ├── earth/                # 地球建筑
│   │   │   ├── SmelterArk.tsx
│   │   │   ├── FactoryArk.tsx
│   │   │   ├── CoolingArk.tsx
│   │   │   ├── OrbitalRingArk.tsx
│   │   │   ├── SteeringArk.tsx
│   │   │   └── UndercityArk.tsx
│   │   └── index.ts
│   ├── rocket/                   # 火箭模型
│   │   ├── LunarRocket.tsx
│   │   ├── EngineArk.tsx
│   │   ├── CockpitCabin.tsx
│   │   ├── CockpitView.tsx
│   │   ├── LaunchPlume.tsx
│   │   ├── SeparationFX.tsx
│   │   ├── RocketTimeline.ts
│   │   ├── rocketMaterials.ts
│   │   ├── rocketTextures.ts
│   │   └── flameTexture.ts
│   ├── station/                  # 空间站模型
│   │   ├── StationInterior.tsx
│   │   ├── AirlockDoor.tsx
│   │   ├── InteractionDoor.tsx
│   │   └── StationInteriorFX.tsx
│   ├── lunar/                    # 月面模型
│   │   ├── LunaBaseExternal.tsx
│   │   ├── LunaLandingPad.tsx
│   │   └── LunaScatter.tsx
│   ├── earth/                    # 地球模型
│   │   ├── EarthFacilities.tsx
│   │   ├── EarthPortIsland.tsx
│   │   ├── EarthPortLayout.tsx
│   │   └── PadBerm.tsx
│   ├── station/                  # 空间站模型
│   │   ├── StationInterior.tsx
│   │   ├── AirlockDoor.tsx
│   │   ├── InteractionDoor.tsx
│   │   └── StationInteriorFX.tsx
│   ├── effects/                  # 特效模型
│   │   ├── plumes/
│   │   │   ├── LaunchPlume.tsx
│   │   │   ├── VacuumPlume.tsx
│   │   │   └── plumePalette.ts
│   │   ├── explosions/
│   │   │   └── SeparationFX.tsx
│   │   ├── plumes/
│   │   │   └── plumePalette.ts
│   │   └── rocket/
│   │       ├── rocketMaterials.ts
│   │       ├── rocketTextures.ts
│   │       └── flameTexture.ts
│   ├── greebles/                 # 细节零件库 (原 Greebles.tsx)
│   │   ├── Greebles.tsx
│   │   ├── GreeblesUtils.tsx
│   │   ├── BoxSpec.ts
│   │   ├── SeamBand.tsx
│   │   ├── WindowBand.tsx
│   │   ├── WindowRow.tsx
│   │   ├── TrussBeam.tsx
│   │   ├── LatticeTower.tsx
│   │   ├── AntennaMast.tsx
│   │   ├── BlinkDot.tsx
│   │   ├── GlowRing.tsx
│   │   ├── CityLights.tsx
│   │   ├── PipeRun.tsx
│   │   ├── Catwalk.tsx
│   │   ├── RadiatorBank.tsx
│   │   ├── PlumeColumn.tsx
│   │   ├── RisingSparks.tsx
│   │   ├── SteamPlume.tsx
│   │   ├── CoilGate.tsx
│   │   ├── TokamakCage.tsx
│   │   ├── ArmorSkin.tsx
│   │   ├── RivetBand.tsx
│   │   ├── mergedBoxes.ts
│   │   ├── mergedRods.ts
│   │   ├── brightColor.ts
│   │   └── SurfaceTextures.ts
│   ├── props/                    # 道具/装饰
│   │   ├── PortProps.tsx
│   │   ├── WeaponModel.tsx
│   │   └── ModelWrapper.tsx
│   ├── lunar/                    # 月面模型
│   │   ├── LunaBaseExternal.tsx
│   │   ├── LunaLandingPad.tsx
│   │   └── LunaScatter.tsx
│   ├── earth/                    # 地球模型
│   │   ├── EarthFacilities.tsx
│   │   ├── EarthPortIsland.tsx
│   │   ├── EarthPortLayout.tsx
│   │   └── PadBerm.tsx
│   ├── effects/                  # 特效模型
│   │   ├── plumes/
│   │   ├── explosions/
│   │   └── rocket/
│   └── index.ts
│
├── scene/                        # 场景层 (组合 entities 为完整场景)
│   ├── lunar/                    # 月球场景
│   │   ├── LunaScene.tsx
│   │   ├── LunaTerrain.tsx
│   │   ├── LunaBaseExternal.tsx
│   │   ├── LunaScatter.tsx
│   │   └── LunaLandingPad.tsx
│   ├── earth/                    # 地球场景
│   │   ├── EarthScene.tsx
│   │   ├── EarthFacilities.tsx
│   │   ├── EarthPortIsland.tsx
│   │   └── EarthSky.tsx
│   ├── station/                  # 空间站场景
│   │   ├── StationInterior.tsx
│   │   ├── StationInteriorFX.tsx
│   │   └── StationArrivalBlend.tsx
│   ├── rocket/                   # 火箭场景
│   │   ├── RocketSequence.tsx
│   │   ├── approach.ts
│   │   ├── DockingCamera.tsx
│   │   └── rocket/               # 火箭子场景
│   │       ├── CockpitView.tsx
│   │       ├── CockpitCabin.tsx
│   │       ├── LaunchPlume.tsx
│   │       └── SeparationFX.tsx
│   ├── elevator/                 # 太空电梯场景
│   │   ├── ElevatorComplex.tsx
│   │   ├── ElevatorPort.tsx
│   │   ├── ElevatorRide.tsx
│   │   ├── ElevatorRideVisuals.tsx
│   │   └── ElevatorRideClock.ts
│   └── shared/                   # 共享场景组件
│       ├── SunRig.tsx
│       ├── Atmosphere.tsx
│       ├── Stars.tsx
│       ├── EarthSky.tsx
│       └── Scanline.tsx
│
├── ui/                           # UI 组件层
│   ├── components/               # 通用组件
│   │   ├── buttons/
│   │   ├── panels/
│   │   └── forms/
│   ├── hud/                      # HUD 组件
│   │   ├── TopBar.tsx
│   │   ├── CenterHud.tsx
│   │   ├── PlayerHUD.tsx
│   │   ├── CockpitHud.tsx
│   │   └── ShipBearingHUD.tsx
│   ├── panels/                   # 面板组件
│   │   ├── BuildMenu.tsx
│   │   ├── FacilityPanel.tsx
│   │   ├── ObjectivePanel.tsx
│   │   ├── BuildQueuePanel.tsx
│   │   └── BottomBar.tsx
│   ├── panels/                   # 面板组件
│   │   ├── BuildMenu.tsx
│   │   ├── FacilityPanel.tsx
│   │   ├── ObjectivePanel.tsx
│   │   ├── BuildQueuePanel.tsx
│   │   └── BottomBar.tsx
│   ├── overlays/                 # 覆盖层/弹窗
│   │   ├── CinematicOverlay.tsx
│   │   ├── OfflineReportOverlay.tsx
│   │   ├── StartScreen.tsx
│   │   ├── PauseOverlay.tsx
│   │   └── SceneTransitionOverlay.tsx
│   ├── station/                  # 空间站专用 UI
│   │   ├── StationUI.tsx
│   │   ├── TechTreePanel.tsx
│   │   └── StationResumeHint.tsx
│   ├── fx/                       # UI 特效
│   │   ├── AnimatedNumber.tsx
│   │   ├── DangerVignette.tsx
│   │   ├── ModeFadeOverlay.tsx
│   │   └── ResourceFloaters.tsx
│   ├── hud/                      # HUD 组件
│   │   ├── TopBar.tsx
│   │   ├── CenterHud.tsx
│   │   ├── PlayerHUD.tsx
│   │   ├── CockpitHud.tsx
│   │   └── ShipBearingHUD.tsx
│   ├── overlays/                 # 覆盖层/弹窗
│   │   ├── CinematicOverlay.tsx
│   │   ├── OfflineReportOverlay.tsx
│   │   ├── StartScreen.tsx
│   │   ├── PauseOverlay.tsx
│   │   └── SceneTransitionOverlay.tsx
│   ├── fx/                       # UI 特效
│   │   ├── AnimatedNumber.tsx
│   │   ├── DangerVignette.tsx
│   │   ├── ModeFadeOverlay.tsx
│   │   └── ResourceFloaters.tsx
│   ├── station/                  # 空间站专用 UI
│   │   ├── StationUI.tsx
│   │   ├── TechTreePanel.tsx
│   │   └── StationResumeHint.tsx
│   ├── styles/                   # 样式
│   │   ├── index.css
│   │   └── tailwind.css
│   └── index.ts
│
├── systems/                      # 系统级模块
│   ├── audio/                    # 音频系统
│   │   ├── sound.ts
│   │   ├── samples.ts
│   │   ├── SoundBridge.tsx
│   │   └── SpatialAudioBus.ts
│   ├── camera/                   # 相机系统
│   │   ├── CameraModeController.tsx
│   │   ├── walkTransition.ts
│   │   ├── groundHeight.ts
│   │   └── walkPoseBus.ts
│   ├── input/                    # 输入系统
│   │   ├── pointerLockNoLock.ts
│   │   ├── walkInteractBus.ts
│   │   └── walkPoseBus.ts
│   └── tauri/                    # Tauri 集成
│       ├── tauriModelRoute.ts
│       └── ...
│
├── utils/                        # 通用工具
│   ├── math/
│   │   ├── terrainMath.ts
│   │   ├── earthMath.ts
│   │   └── walkNav.ts
│   ├── geometry/
│   ├── audio/
│   └── ...
│
├── assets/                       # 静态资源配置
│   ├── audio/
│   ├── models/
│   └── textures/
│
├── scripts/                      # 构建/测试脚本
│   ├── build-base-lod.mjs
│   ├── build-tauri.sh
│   ├── slim-dist.mjs
│   └── ...
│
├── public/                       # 静态资源
│   ├── models/
│   ├── textures/
│   └── audio/
│
├── scripts/                      # 构建/测试脚本
├── src-tauri/                    # Tauri 配置
├── index.html
├── package.json
├── tsconfig.json
├── vite.config.ts
└── tsconfig.node.json
```

## 迁移步骤 (分阶段执行)

### Phase 1: 基础架构 (Week 1)
- [ ] 创建新目录结构
- [ ] 移动 `core/`、`game/`、`utils/` 层
- [ ] 更新 `tsconfig.json` paths
- [ ] 验证构建通过

### Phase 2: 场景层重组 (Week 1-2)
- [ ] 创建 `scene/` 目录结构
- [ ] 迁移 `src/three/LunaScene.tsx` → `scene/lunar/`
- [ ] 迁移 `src/three/EarthScene.tsx` → `scene/earth/`
- [ ] 迁移 `src/three/StationInterior.tsx` → `scene/station/`
- [ ] 迁移 `src/three/rocket/*` → `scene/rocket/`
- [ ] 迁移 `src/three/Elevator*` → `scene/elevator/`
- [ ] 迁移共享组件到 `scene/shared/`

### Phase 3: 实体层重组 (Week 2)
- [ ] 创建 `entities/` 目录结构
- [ ] 拆分 `Models.tsx` (128KB) → `entities/buildings/`, `entities/rocket/`, 等
- [ ] 拆分 `Greebles.tsx` (51KB) → `entities/greebles/`
- [ ] 迁移 `src/three/models/*` → `entities/`
- [ ] 迁移 `src/three/rocket/*` → `entities/rocket/`
- [ ] 迁移 `src/three/earth/*` → `entities/earth/`
- [ ] 迁移 `src/three/models/*` → `entities/`

### Phase 4: UI 层重组 (Week 3)
- [ ] 创建 `ui/components/`, `ui/hud/`, `ui/panels/`, `ui/overlays/`, `ui/fx/`, `ui/station/`
- [ ] 迁移 `src/ui/*` 到对应目录
- [ ] 更新所有 import 路径

### Phase 5: 系统层与工具层 (Week 3-4)
- [ ] 迁移 `src/three/camera/*` → `systems/camera/`
- [ ] 迁移 `src/audio/*` → `systems/audio/`
- [ ] 迁移 `src/three/camera/*` → `systems/camera/`
- [ ] 整理 `src/lib/` → `core/utils/` 或 `utils/`

### Phase 6: 清理与验证 (Week 4)
- [ ] 删除空目录 (`src/three/`, `src/studio/`)
- [ ] 运行 `npx tsc -b` 检查类型
- [ ] 运行 `npm run build` 验证构建
- [ ] 运行 `node scripts/e2e-loop.mjs` 核心回归测试
- [ ] 运行完整 E2E 测试套件
- [ ] 更新 `tsconfig.json` paths
- [ ] 清理临时文件

## 风险控制

1. **每步提交** - 每个 Phase 完成后 git commit
2. **每步验证** - `npx tsc -b && npm run build` 后再继续
3. **E2E 回归** - 每 Phase 后跑 `node scripts/e2e-loop.mjs`
3. **回滚点** - 每 Phase 结束打 tag

## 预计收益

| 指标 | 现状 | 目标 |
|------|------|------|
| 单文件最大行数 | Models.tsx 3255 行 | < 500 行/文件 |
| 目录文件数 | three/ 60+ | < 15/目录 |
| 平均 import 深度 | 4-5 层 | 2-3 层 |
| 修改影响范围 | 全局 | 局部模块 |
| 新人上手时间 | 2 周 | 3 天 |

---

## 执行状态跟踪

- [ ] Phase 1: 基础架构
- [ ] Phase 2: 场景层重组
- [ ] Phase 3: 实体层重组
- [ ] Phase 4: UI 层重组
- [ ] Phase 5: 系统层与工具层
- [ ] Phase 6: 清理与验证