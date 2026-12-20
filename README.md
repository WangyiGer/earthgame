# 移山计划 · 地月方舟

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](./LICENSE)
[![React 19](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Vite](https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white)](https://vite.dev/)
[![Tauri 2](https://img.shields.io/badge/Tauri-2-24C8DB?logo=tauri&logoColor=white)](https://tauri.app/)

一款以「地月工业链 + 行星发动机」为题材的 3D 建造经营叙事游戏（Web / Tauri 桌面端）。玩家从月面基地起步，建立地月物流、点燃行星发动机、让地球停转、最终驾方舟启航。

> 定位说明：本项目当前为**可交互技术原型 / 垂直切片打磨阶段**，不宣称 3A 成品。
> 制作批判与优化路线见 `docs/06-AAA级制作批判报告-2026-11-18.md` 与 `PROGRESS.md`。

## 技术栈

- Vite + React 19 + TypeScript
- 3D：Three.js + @react-three/fiber + @react-three/drei（声明式 R3F，大量同类对象用 Points/InstancedMesh）
- 样式：Tailwind CSS v4；动效：framer-motion；状态：zustand
- 游戏逻辑：`src/game/` 纯函数（不 import DOM/React/three），唯一事实源 `src/store/useStore.ts`
- 桌面化：Tauri（`src-tauri/`）

## 环境要求

- Node.js 20.19+ 与 npm 10+
- 可选：Rust 工具链 + Tauri 2 CLI（仅打包桌面端时需要）

## 快速开始

```bash
npm install
npm run dev        # http://localhost:5190（strictPort）
npm run build      # tsc -b && vite build
npm test           # vitest 核心纯函数单测
```

> 仓库已内置 `public/models` 全部 350 个 GLB（约 0.96 GB），clone 后不需要再单独下载模型；
> 完整仓库约 1.1 GB，首次 clone / 首次 `npm install` 会稍慢。GitHub `main` 即完整可启动版本。

开发工具（模型展示间 / NASA 馆 / 无限资源）默认**不**出现在正式 HUD，
仅 `?tools=1`（或 dev 构建）启用，见 `src/lib/devTools.ts`。

桌面版：Tauri 2 打包，`?view=port` 港区与月面/空间站同在主流程内；
模型单一真源为 `public/models`（350 文件 / 0.97 GB），dev 与 build 都读这里。
安装包与打包参数见 [`README-desktop.md`](./README-desktop.md)。

## 操作说明

| 输入 | 作用 |
| --- | --- |
| 鼠标拖拽 / 滚轮 | 轨道视角旋转 / 缩放 |
| 点击地面 | 建造模式下放置选中设施 |
| 右键 / ESC | 取消建造模式 |
| 点击设施 | 打开设施面板（升级/紧急维修/计划维修/拆除/聚焦） |
| WASD / 鼠标 | 第一人称行走 / 视角（WALK 模式） |
| E | 交互（登舰 / 气闸 / 电梯） |
| M | 月面小地图开关（第一人称） |
| 空格 / 1 / 2 / 4 | 时间暂停 / 1× / 2× / 4× |
| 顶栏「⚓ 港区」或 `?view=port` | 进入地球港区独立视图（轨道观察） |
| 港区 E | 发射工位 10 m 内启动/中止 20 秒发射时序；升降椭旁返回轨道 |

玩法要点：
- **空间博弈**：光伏贴工业、打印贴矿有邻接加成；工业远距电源输电效率衰减，可建变电站延伸；月尘区/陨石坑禁建。
- **失败压力**：断供→降效→停摆→损毁（维修变必需，计划维修便宜但占工期/施工队，紧急维修即时但昂贵）；月尘沉积需吹扫；士气影响产能，可加班/撤离/牺牲取舍；停转窗口方舟未完工→坏结局（可读档）。
- **叙事**：三角色电台（林晩/陈屿/苏茉）每章多句轮播；两难选择有永久后果与回响。

## 目录结构

```text
src/
  game/      纯函数逻辑：engine/objectives/events/constants/stationLayout/physics…
  store/     zustand 唯一事实源 useStore.ts
  three/     R3F 场景：月面/地球/空间站/火箭/展示间 + models/ 资产包装
  ui/        Tailwind HUD 与面板
  audio/     WebAudio 音效/环境声/总线（ui/world/alert/ambience + ducking）
public/
  textures/  贴图（NASA / three.js 官方科学素材优先）
  models/    GLB 资产
  audio/     CC0 音效（见 LICENSE-CC0.txt）
scripts/     Playwright e2e / 回归矩阵 regression.mjs / 截图留档
docs/        GDD / 玩法设计 / 评审与验收
```

## 测试与验收

- 单测：`npm test`（vitest，`src/**/*.test.ts`，核心纯函数门禁）
- e2e / 回归：`node scripts/regression.mjs [case…]`（串行 Playwright，系统 Edge）
- 截图留档：`screenshots/`；进度与验收：`PROGRESS.md`

## 工程门禁（现状）

- TypeScript `strict: true` 全量开启，0 错、0 `any`、0 `@ts-ignore`。
- ESLint 0 错（经典 hooks 门禁）+ Prettier 配置；`npm run lint` / `npm run ci`。
- 单测 150 条，`src/game/` 行覆盖 ≥80%（`npm run test:coverage`）。
- CI：`.github/workflows/ci.yml`（typecheck + lint + 单测覆盖 + build）。
- 回归矩阵 40+ 套 e2e（`node scripts/regression.mjs`）；性能基线 `perf-baseline.json`。

## 已完成里程碑（路线图 M0–M6）

- M0 基线封存（性能基线/存档夹具/视觉锚点/文档归档）。
- M1 失败状态：断供链/月尘/士气/坏结局 + 三级预警 + 存档迁移 + 计划/紧急双维修；§286 起坏结局为**驻留终局屏**，带 CH.5 停转前检查点重试。
- M2 空间约束：禁建区硬约束 + 簇加成 + 变电站可投资。
- M3 美术统一：材质库 + 月壤碎屑(InstancedMesh) + 火箭姿态灯。
- M4 资产/性能：opt 模型已 meshopt 压缩；LOD/Instancing 在位；复测无退化。
- M5 叙事：8–10 章计划 + 台词≥60（每章每角色≥2）+ 压力/回响第二拍。
- M6 封版验收：全量回归 + 性能复测 + README 操作说明。

## 已知限制

- 美术仍含程序化成分，角色动画管线待补；音频以合成 + CC0 采样为主。
- 资产已 meshopt 压缩，KTX2 贴图转码与流式加载为后续优化方向。
- 当前版本仍在持续迭代，部分系统与关卡仍在打磨。

## 贡献

欢迎通过 Issue 反馈问题或提交 Pull Request 改进玩法、性能与美术。提交前请先运行 `npm run ci` 与相关回归，并在 PR 中说明改动范围与验证结果。

## 许可与第三方资产

- 本项目代码基于 [MIT License](./LICENSE) 开源，Copyright (c) 2026 WangyiGer。
- 第三方音效为 CC0（`public/audio/LICENSE-CC0.txt`）；NASA 素材为公有领域；完整第三方素材与工具清单见 [`CREDITS.md`](./CREDITS.md)。
- 《流浪地球》相关叙事母题为同人致敬；如计划商业发行，请自行完成 IP 授权或原创化改造。
