# Poly Haven CC0 建模素材（ph-industrial/）

> **阶段 CS-A 说明（2026-12-24）**：下表 13 个原始 `.gltf` 目录经全库引用审计（含 `optUrl` 拼接、`.gltf` URI 传递闭包与脚本清单）确认零引用，已作为死资产隔离移出 `public/`（Git 删除），13 个目录合计 95 个文件（13 `.gltf` + 13 `.bin` + 69 `.jpg`，净字节以 `MANIFEST.json` 汇总为准；连同 9 个 `.glb` 共 22 项 / 104 文件 / 203,273,032 B = 193.86 MiB）；本地备份与一键还原脚本见仓库外 `D:\WangyiGer\asset-backup-cs\restore.ps1`。本 `CREDITS.md` 保留作来源与许可溯源。

> 下载时间：2026-11-06 ｜ 来源：polyhaven.com ｜ 许可：**CC0 1.0 Universal**（公共领域，可商用、可修改、免署名）
> 本文件为自愿登记，非许可要求。

## 素材清单（13 件）

| 本地目录 | 类别 | 项目可用位置 |
|---|---|---|
| `moon_rock_01/` | 月面岩石 | LunaScatter 月面散布（替换程序几何） |
| `moon_rock_02/` | 月面岩石 | 同上 |
| `moon_rock_03/` | 月面岩石 | 同上 |
| `moon_rock_04/` | 月面岩石 | 同上 |
| `moon_rock_05/` | 月面岩石 | 同上 |
| `moon_rock_06/` | 月面岩石 | 同上 |
| `moon_rock_07/` | 月面岩石 | 同上 |
| `vintage_spacecraft_instrument/` | 苏联航天仪表（西里尔标签） | 舱内控制台 / 站内装饰 |
| `modular_factory_facade/` | 工厂立面（模块化） | 地下城/地表城市背景 |
| `modular_urban_apartments_facade/` | 城市公寓立面（模块化） | 同上 |
| `modular_industrial_pipes_01/` | 工业管道（模块化） | 发动机底座周边散布 |
| `modular_electricity_poles/` | 电力铁塔（模块化） | 地表基础设施 |
| `modular_chainlink_fence/` | 铁丝网围栏（模块化） | 基地周边/隔离区 |

## 文件格式说明

Poly Haven 提供 `.gltf`（多文件）格式：
- `*.gltf`：场景描述 JSON
- `*.bin`：几何二进制
- `textures/*.jpg`：1k 分辨率贴图（diffuse / normal_gl / arm）

`src/` 引用时用相对路径 `useGLTF('/models/ph-industrial/{name}/{name}_1k.gltf')`，
GLTFLoader 自动解析 `.gltf` 内的相对路径引用 `.bin` 和贴图。

## 获取方式

```bash
# API 列表
curl https://api.polyhaven.com/assets?t=models
# 单模型文件清单
curl https://api.polyhaven.com/files/{name}
# 下载（需 User-Agent）
curl -A "Mozilla/5.0" https://dl.polyhaven.org/file/ph-assets/Models/gltf/1k/{name}/{name}_1k.gltf
```

## 阶段 CS-A 完整隔离明细与还原验证（2026-12-24）

- **22 项（104 个文件，合计 203,273,032 B = 193.86 MiB）**：
  1. 9 个 `.glb`（124.30 MiB）：`ext-environment/Valley.glb`、`opt/ext-environment/Valley.glb`、`opt-lod/ext-environment/Valley.glb`、`ext-environment/Death_Valley_-_Terrain.glb`、`opt/ext-environment/Death_Valley_-_Terrain.glb`、`opt-lod/ext-environment/Death_Valley_-_Terrain.glb`、`SM_IndustrialBaseHigh.glb`、`SM_ApproachStation.glb`、`SM_SpaceElevator_trimesh_v1.glb`；
  2. 本目录上述 13 个 `.gltf` 子目录（13 个 `.gltf` + 13 个 `.bin` + 69 张 `.jpg` = 95 个文件）。
- **还原脚本沙盒实测**：在仓库 `.tmp` 沙盒副本上运行 `restore.ps1` 后，104 个文件全部落回原相对路径（203,273,032 B），与 Git HEAD 对应文件的 `git hash-object`（blob SHA）逐一比对 **0 差异（104/104 逐字节一致）**。真实备份目录 `D:\WangyiGer\asset-backup-cs\` 保留完整 104 个资产文件。
- **GLB 数口径更正**：`public/models` 的 GLB 真实数量由 HEAD 的 **250 个**降为 **241 个**（减少 9 个，总文件 355 → 251；旧版 README 曾把目录总体积约 0.96 GiB 对应的总量误写成「350 个 GLB」，本次一并更正说明）。
