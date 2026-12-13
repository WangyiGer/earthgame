# 丢失源文件清单（E 盘坏块，无法读取）

共 30 个，全部位于 `src/three` 及其子目录。逐个文件单独读取均失败（不是挂起，是数据块本身损坏，
cmd copy 与 180 秒长超时重试都返回 exit=1、0 字节）。

| # | 文件 | 作用 |
|---|---|---|
| 1 | `src/three/ModelShowroom.tsx` | 3D 模型展示间主场景 |
| 2 | `src/three/ModelWrapper.tsx` | 模型加载包装（GLB 缓存/降级） |
| 3 | `src/three/MoonFlight.tsx` | 月面飞行/掠过镜头 |
| 4 | `src/three/NasaModel.tsx` | NASA 官方模型渲染 |
| 5 | `src/three/NasaShowroom.tsx` | NASA 展示间 |
| 6 | `src/three/PadBerm.tsx` | 着陆坪挡土/护堤 |
| 7 | `src/three/PlayerBody.tsx` | 第一人称身体/手脚 |
| 8 | `src/three/PlayerController.tsx` | **第一人称控制器（核心）** |
| 9 | `src/three/PlayerTravel.tsx` | 地月/站内行走进出 |
| 10 | `src/three/PortArk.tsx` | 港区方舟船体 |
| 11 | `src/three/PortEnvironment.tsx` | 港区环境 |
| 12 | `src/three/luna/ArchiveProxy.tsx` | 月面档案代理 |
| 13 | `src/three/luna/DustTrail.tsx` | 月尘尾迹 |
| 14 | `src/three/luna/FarCull.tsx` | 远距剔除 |
| 15 | `src/three/luna/IdleDeferred.tsx` | 空闲延迟加载 |
| 16 | `src/three/luna/ModuleProxy.tsx` | 模块代理 |
| 17 | `src/three/luna/lunaFlags.ts` | 月面开关位 |
| 18 | `src/three/luna/lunaPhaseLight.ts` | **月相光照（M3 之后调过）** |
| 19 | `src/three/studio/IceField.tsx` | 冰原背景 |
| 20 | `src/three/studio/LightCone.tsx` | 光锥 |
| 21 | `src/three/studio/StudioBackdrop.tsx` | 影棚背景 |
| 22 | `src/three/studio/StudioEnvironment.tsx` | 影棚环境光 |
| 23 | `src/three/studio/StudioLights.tsx` | 影棚灯组 |
| 24 | `src/three/studio/StudioStage.tsx` | 影棚舞台 |
| 25 | `src/three/studio/TechAura.tsx` | 科技光晕 |
| 26 | `src/three/studio/materialFixes.ts` | 材质修正 |
| 27 | `src/three/studio/studioTextures.ts` | 影棚贴图 |
| 28 | `src/three/studio/viewMetrics.ts` | 视角度量 |
| 29 | `src/three/terrainMath.ts` | 地形数学 |
| 30 | `src/three/terrainScatter.ts` | 地形散布 |

## 可恢复来源评估

- GitHub `WangyiGer/earthgame`：**仓库里只有 README.md**，没有源码，无法恢复。
- `earthgame-旧版备份-20261024`：该路径下没有这些文件。
- `代码全文.txt`（2026-11-04 快照）：可能含早期版本，但比丢失版本老约一个月。
- `dist` 构建产物：只有压缩后的 bundle，不能还原为可维护源码。

结论：这 30 个文件需要重写（或从更早的备份里恢复旧版再补回一个月内的改动）。

## 2026-12-12 更新：从旧快照恢复

在 `C:\Users\WYG\DoubaoWork\earthgame-backup-20261212\代码全文.txt` 找到 **2026-11-04 的源码全文快照**（269 文件 / 39,727 行），
用 `scripts/parse-code-dump.mjs` 解析还原出 135 个源码文件到
`C:\Users\WYG\DoubaoWork\earthgame-recovery\restore-1104c\src`。

- 已把其中 **17 个原先缺失** 的文件补进 `src`（PlayerController、terrainMath、ModelShowroom、NasaShowroom、
  studio/* 大部分、terrainScatter 等）。
- `tsc -b` 现在可以正常跑（C 盘健康），错误从 91 行降到 70 行。
- 该快照比丢失版本早约一个月，**不含 2026-11 之后新增的模块**，仍需重写：

```
luna/lunaPhaseLight  luna/FarCull  luna/IdleDeferred  luna/ArchiveProxy  luna/ModuleProxy  luna/lunaFlags  luna/DustTrail
ModelWrapper  PortArk  PortEnvironment  portReady  portLaunchBus（lib）
digTerrain  digSite  DigDust  DigTool  DestructibleChunk  Footprints
FacilityAlerts（ui）  warmPrograms  PortBearingHUD  PortLaunchControl  MovieArks  FrontierArks
station/AirlockBulkhead  station/StationEnv  station/StationHall*  station/StationWallKit
models/MiningHauler  models/MassDriverTrack  models/LunaPadDeflector  models/LunaPadUmbilicals
models/NavigatorStationModel  models/EarthClusters  port/StaticMerge  LunaEnv  LunaFarTerrain  accent
```

恢复顺序建议：先写纯函数/小工具（lunaFlags、terrainMath 补导出、accent、StaticMerge），
再写 ModelWrapper（被 20+ 处引用），最后写场景组件。
