# Poly Haven CC0 建模素材（ph-industrial/）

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