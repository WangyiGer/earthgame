# 移山计划 · 地月方舟 — 0.1.0 发布说明

> 发布日期：2026-12-23 ｜ 平台：Windows 10/11 x64（Tauri 2 + WebView2）
> 状态：可玩封版版本。本文记录当前交付物、复现命令与验收证据；历史构建记录见 `PROGRESS.md` §313–§317。
> **2026-12-24 阶段 CR 增量说明**：便携程序与已安装 `earthgame.exe` 已重打升级（新增 AppData 文件存档与异步读档收口，见下表与 §317）；`release/EarthGame_0.1.0_x64-setup.exe` 暂为 CQ 构建副本（旧档仍走 WebView `localStorage`，功能完整可玩），将在下一轮优化收口统一重打 NSIS 并同步 `SHA256SUMS.txt`。

## 一、交付物

| 项 | 路径 | 大小 | SHA-256 |
| --- | --- | ---: | --- |
| NSIS 安装包（当前为 CQ 构建） | `release/EarthGame_0.1.0_x64-setup.exe` | 787,449,281 B（750.97 MiB） | `480c9031cea36f6ee8e3b8b67ae1180f5a866cd45e2f732075e3c0b7f702406f` |
| 便携程序（CR 构建） | `D:\earthgame-cargo-target\release\earthgame.exe` | 790,784,512 B | `39d11b7ee30d249bef770df1293c25b6b73eb550e05634404e066229ff2464d7` |
| 已安装程序（CR 构建） | `%LOCALAPPDATA%\EarthGame\earthgame.exe` | 790,784,512 B | 与便携程序一致（已实测 sha256 相同） |
| 校验和 | `release/SHA256SUMS.txt` | — | — |

`release/` 为本机稳定交付目录，已被 `.gitignore` 排除，不进入版本库；安装包可从该目录直接分发。桌面快捷方式「移山计划 · 地月方舟」指向已安装程序。

## 二、安装与运行

1. 双击 `release/EarthGame_0.1.0_x64-setup.exe`，按当前用户安装，无需管理员权限。
2. 从开始菜单或桌面快捷方式启动。
3. 首次启动需要系统已安装 **Microsoft Edge WebView2 Runtime**；Windows 11 通常已内置。
4. 游戏资源全部内嵌，安装后可离线运行，无服务端依赖。

## 三、可玩范围

- **10 章战役**：月面第一束光 → 地月工业链 → 发动机点火 → 地球停转 → 方舟启航 → 新家园。
- **建造经营**：7 类资源、多阶段施工、升级/拆除、维修、邻接/电网/物流/科技。
- **失败与终局**：断供阶梯、月尘、士气、坏结局、停转前检查点重试、新家园结局。
- **地月交通**：月面火箭、空间站卸货/返航、太空电梯、20 秒港区发射时序。
- **场景**：月面基地、地球轨道、1:1 港区、空间站室内、极地前哨、模型/NASA/建模展示馆。
- **辅助系统**：自动存档、schema v3 迁移、损坏存档隔离、离线结算、导入导出。

## 四、本次验收证据

| 检查 | 结果 |
| --- | --- |
| `npm run build` | 通过，Vite 生产构建 7.96 s |
| `npm run lint` | 通过，0 error / 0 warning |
| `npm test` | 47 个文件 / 590 条用例全部通过 |
| `npm run test:e2e` | 1/1 通过，控制台 0 报错 |
| `node scripts/visual/check-fullchain.mjs` | 47/47 通过，覆盖建造、倍速、地月切换、往返、存档 |
| `node scripts/visual/check-gameplay-chains.mjs` | 30/30 通过，覆盖事件、两难、坏结局、新家园、电梯 |
| `npm run test:prod` | 标题屏 → 开始远征 → 月面场景通过，控制台 0 报错 |
| 桌面产物校验 | exe、NSIS、已安装副本 SHA-256 一致 |

截图与 JSON 报告分别写入 `screenshots/cg-fullchain/`、`screenshots/cj-verify-1/`、`screenshots/release-verify/`。

## 五、构建复现

前端要求 Node 22；桌面打包需要 VS Build Tools 与 `stable-x86_64-pc-windows-msvc`。

```powershell
cd D:\WangyiGer\EarthGame
npm ci
npm run ci
npm run build

cmd /c 'call C:\VSBuild\VC\Auxiliary\Build\vcvars64.bat >nul && set RUSTUP_TOOLCHAIN=stable-x86_64-pc-windows-msvc&& set CARGO_TARGET_DIR=D:\earthgame-cargo-target&& set CARGO_BUILD_JOBS=1&& npx tauri build --bundles nsis'
```

产物：

- `D:\earthgame-cargo-target\release\earthgame.exe`
- `D:\earthgame-cargo-target\release\bundle\nsis\EarthGame_0.1.0_x64-setup.exe`

复验命令：

```powershell
npm run test:e2e
npm run dev
# 另一个终端：
node scripts/visual/check-fullchain.mjs
node scripts/visual/check-gameplay-chains.mjs
npm run test:prod
```

## 六、Web 部署

`npm run build` 生成 `dist/`，Vite 已使用相对基路径 `base: './'`，可直接部署到静态站点根目录或子目录。部署时需保留：

- `dist/models/`、`dist/textures/`、`dist/audio/`、`dist/draco/`、`dist/wasm/` 全部资源；
- 服务器为 `.wasm`、`.glb`、`.ktx2` 等静态资源提供正确 MIME 类型；
- 当前全量资源约 1.03 GB，CDN/对象存储需配置长期缓存与断点续传。

## 七、已知限制

1. 已实际启动桌面 exe 并确认进程存活、窗口标题正确；尚未进行真人完整试玩与逐项手感验收。
2. 桌面存档仍位于 WebView2 localStorage，尚未接入独立文件落盘。
3. 港区步速、眼高、跳跃已按 1:1 米制统一并无头实测，但仍需真人手感微调。
4. 美术仍含程序化成分，角色动画管线待补；音频以合成 + CC0 采样为主。
5. 本作为个人同人作品，不商业发行；若未来商业化，需另行完成 IP 授权或原创化改造。
