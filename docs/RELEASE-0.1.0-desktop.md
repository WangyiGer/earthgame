# 移山计划 · 地月方舟 — 0.1.0 发布说明

> 发布日期：2026-12-23（最新封版增量：2026-12-24 阶段 CS）｜ 平台：Windows 10/11 x64（Tauri 2 + WebView2）
> 状态：可玩封版版本。本文记录当前交付物、复现命令与验收证据；历史构建记录见 `PROGRESS.md` §313–§318。
> **2026-12-24 阶段 CR 增量说明**：便携程序与已安装 `earthgame.exe` 已完成 AppData 文件存档与异步读档收口（见 `PROGRESS.md` §317）；CR 时 NSIS 暂未同步重打，该缺口已在阶段 CS 收口闭环。
> **2026-12-24 阶段 CS 增量说明（详见 `PROGRESS.md` §318）**：① **NSIS 安装包、便携 exe 与已安装目录 exe 均已重打为 CS 构建并同步替换**，全量包含桌面文件存档与 CS-A/B/C 优化；② **CS-A 死资产可逆瘦身**：22 项经全库闭包复核零引用的资产（9 个 `.glb` + 13 个 `.gltf` 模型包，共 104 个文件 / 193.86 MiB）移入仓库外备份 `D:\WangyiGer\asset-backup-cs\`（附 `MANIFEST.json` 与一键还原 `restore.ps1`，已在沙盒实测 104 个文件还原后与 Git HEAD blob 哈希 104/104 完全一致）；保留运行时守卫探测目标 `SM_StationInterior.glb`；③ **CS-B 设置/暂停/ESC 状态机与 HUD 收口**：ESC 分层为「关弹窗 → 取消建造/选中 → 暂停」，针对 Chromium 释放指针锁后约 1.25s 安全冷却期拒绝 `requestPointerLock` 的根因，恢复游戏统一走用户点击手势（`pauseResume.ts`）；设置面板独立 `settingsOpen` 与科技树解耦；主音量、静音、画质档、标签开关持久化到 localStorage（不进 Tauri 文件存档迁移），新开局保留画质档；修复 `continueGame` 在有离线报告时误开 `systemOpen` 的状态缺陷；④ **CS-C 测试补测与视觉打磨**：新增 6 个单测文件（共 56 文件 / 629 用例）与正式门禁 `npm run test:settings`（29 项断言），并逐张人眼复查修掉小地图标签压字/图标偏移、宏观横幅压章节任务卡、科技树孤字换行与站内弹窗背景 HUD 透叠、港区南侧雪床遮挡跑道标线等视觉瑕疵。

## 一、交付物

| 项 | 路径 | 大小 | SHA-256 |
| --- | --- | ---: | --- |
| NSIS 安装包（CS 封版构建） | `release\EarthGame_0.1.0_x64-setup.exe`（构建缓存原产物 `D:\earthgame-cargo-target\release\bundle\nsis\EarthGame_0.1.0_x64-setup.exe`） | `669,931,516 B`（638.90 MiB） | `96ccd56285119826b447b70a5e0d380691a8cf2236c0a3b26c64ddf25ec8ac77` |
| 便携程序（CS 封版构建） | `D:\earthgame-cargo-target\release\earthgame.exe`（另存仓库交付副本 `release\earthgame.exe`） | `673,573,376 B`（642.37 MiB） | `3bce59eb181b2da2701e77c08746b6f0ab30e5a9420bed5320409c95d68e1b52` |
| 已安装程序（CS 封版构建） | `%LOCALAPPDATA%\EarthGame\earthgame.exe`（桌面快捷方式 `移山计划·地月方舟.lnk` 直接指向它） | `673,573,376 B`（642.37 MiB） | 与便携程序逐字节一致（三处 SHA256 实测全等） |
| 校验和 | `release/SHA256SUMS.txt` | — | 标准 `sha256sum` 格式两行（同时收录 NSIS 与 `earthgame.exe`） |

`release/` 为本机稳定交付目录，已被 `.gitignore` 排除，不进入版本库；安装包可从该目录直接分发（分发时附上 `release/SHA256SUMS.txt`，可用 `sha256sum -c SHA256SUMS.txt` 核对）。桌面快捷方式「移山计划·地月方舟」已指向上述已安装的新版程序，覆盖后无需重装即可从桌面图标启动新版。

> 哈希说明：Tauri 在调用 `makensis` 前会对 `earthgame.exe` 临时写入 NSIS bundle-type 标记、打包结束后恢复还原，因此最终便携 exe 哈希以 `tauri build` 退出码为 0 后恢复态文件（上表 `3bce59eb…`）为准，已安装副本与其同源一致。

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
- **辅助系统**：自动存档、schema v3 迁移、损坏存档隔离、离线结算、导入导出；桌面端 AppData 独立文件存档（Tauri 命令 + 原子写盘，localStorage 仅作迁移来源与回退）；设置项（主音量/静音/画质/标签）持久化记忆。

## 四、本次验收证据

| 检查 | 结果 |
| --- | --- |
| `npm run ci`（tsc + eslint + coverage + vite build） | 通过 exit 0：TypeScript strict 0 错、ESLint **0 error / 0 warning**、`vite build` 产出 **377 文件 / 861.07 MiB** |
| `npm test`（vitest） | **56 个文件 / 629 条用例全部通过**（含 CS 新增 6 个测试文件 / 39 条用例；恢复后源码再次复跑 629/629 全绿）；`src/game` 覆盖率：语句 **94.25%** / 分支 **86.45%** / 函数 **98.08%** / 行 **97.00%** |
| `npm run test:settings`（CS 新增正式门禁） | **29/29 断言通过**（0 控制台错误、0 HTTP≥400）：右上设置入口、暂停菜单进设置、ESC 分层关闭与回暂停、ESC 后立即按 ESC 不误恢复指针锁、音量/静音/标签/画质持久化并刷新保持、小地图 6 分区图标全保留且文字×图标与文字×文字零重叠、科技树中文单行且弹窗打开时背景 HUD 隐藏、宏观横幅移至底部不压章节任务卡、港区/空间站/展示馆/极冠多视图扫描 |
| `npm run test:e2e`（Playwright + 系统 Edge） | 1/1 通过（57.1s），控制台 0 报错，测试后 5190 端口自动清理为 0 |
| `node scripts/visual/check-fullchain.mjs` | **47/47 通过**（CS 实测 268.2s，0 报错；覆盖建造、倍速、地月切换、往返、存档；K4 续玩恢复实测 `systemOpen:false`） |
| `node scripts/visual/check-gameplay-chains.mjs` | **30/30 通过**（CS 实测 160s，0 报错；覆盖事件、两难、停转、坏结局/读档回滚、新家园、电梯） |
| `npm run test:prod`（最终 CS `dist`） | `ok: true`，标题屏 → 开始远征 → 月面场景通过（实测 fps 91，控制台 0 报错；已修复按钮 span 选择器与 preview 端口残留清理） |
| 桌面文件存档链路（Rust 单测 + CS 客户端回归） | `rustc --test src-tauri/src/storage_store.rs` **3/3 通过**（原子读写/覆盖/删除、路径遍历 hex 隔离、非法键/超限拒绝）；客户端对 CS `dist` 实测写入 `<AppData>/saves` 文件并续玩恢复 day=33，`ok: true` |
| 地形 WASM 与 Rust 离线编译 | `npm run build:terrain -- --check` 通过（sha256 前缀 `960d41599a68`）；`cargo check --offline` exit 0 |
| CS-A 一键还原脚本 `restore.ps1` 沙盒验证 | 在 `.tmp` 沙盒副本实跑还原出 **104 文件 / 203,273,032 B**，与 Git HEAD 对应文件 blob SHA 逐一比对 **104/104 完全一致**（真实备份未改动） |
| 桌面二进制内嵌资源核验与包体核验 | 已安装 `earthgame.exe` 二进制字节扫描：4 个存档命令与保留模型/贴图全部存在，9 个抽样隔离资产标识全部 0 命中；NSIS 669,931,516 B（较旧 CQ 版 **-112.07 MiB**）、便携 exe 673,573,376 B（较 CR 版 **-111.77 MiB**）；便携源、仓库 `release/earthgame.exe`、已安装副本三处 SHA-256 全等，桌面快捷方式 TargetPath 核对一致 |
| 源码 ↔ `dist` ↔ 便携 exe ↔ NSIS 字节同源证明 | 对当前源码用 `vite build` 输出到独立目录比对封版 `dist`：**19 个构建产物（JS/CSS）文件名与 SHA256 及 `index.html` SHA256 100% 一致**；桌面打包前未再改动前端代码，四者同源 |

CS 新增验收实拍与 JSON 报告写入 `screenshots/cs-optimize/`（含 `cs-report.json`）与 `screenshots/release-verify/`；全链路/玩法链截图写入各自脚本输出目录（`screenshots/` 为本地留档目录，不入库）。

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
npm run test:settings
```

## 六、Web 部署

`npm run build` 生成 `dist/`，Vite 已使用相对基路径 `base: './'`，可直接部署到静态站点根目录或子目录。部署时需保留：

- `dist/models/`、`dist/textures/`、`dist/audio/`、`dist/draco/`、`dist/wasm/` 全部资源；
- 服务器为 `.wasm`、`.glb`、`.ktx2` 等静态资源提供正确 MIME 类型；
- 当前 CS 前端产物为 **861.07 MiB（约 0.84 GiB，377 文件）**，CDN/对象存储需配置长期缓存与断点续传。

## 七、已知限制

1. 按项目屏幕红线（禁止自动弹窗抢占桌面），CS 版桌面 exe 与 NSIS 未自动弹 GUI 或执行静默安装；已通过字节级内嵌核验、源码↔`dist` 哈希同源证明与浏览器生产包全套无头验收。玩家可直接双击桌面快捷方式（已指向新版）或运行 `release\EarthGame_0.1.0_x64-setup.exe` 安装并真人试玩。
2. 桌面端存档已落盘到 `%APPDATA%\com.wangyiger.earthgame\saves\`（首次启动从 WebView2 localStorage 补入缺失旧档并保留原副本；命令不可用时自动回退 localStorage）；音频音量、静音、画质与标签偏好仍存于 localStorage，不随 `.txt` 存档槽导出。
3. 港区步速、眼高、跳跃已按 1:1 米制统一并无头实测，但仍需真人手感微调。
4. 美术仍含程序化成分，角色动画管线待补；音频以合成 + CC0 采样为主。
5. 本作为个人同人作品，不商业发行；若未来商业化，需另行完成 IP 授权或原创化改造。
