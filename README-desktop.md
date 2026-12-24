# EarthGame 桌面版与工作区（D:\WangyiGer\EarthGame）

本仓库当前唯一工作区为 **`D:\WangyiGer\EarthGame`**，与 GitHub `WangyiGer/earthgame` 的 `main` 同步。
工程沿革：`E:\earthgame`（硬件级坏块）→ `C:\earthgame-app`（2026-12-13 健康盘重建）→ `K:\earthgame`（2026-12-15 迁移）→ `D:\WangyiGer\EarthGame`（2026-12-16 起唯一工作区，K 盘已从本机移除）。

## 当前状态（2026-12-24 阶段 DA，D 盘实测）

| 项 | 状态 |
|---|---|
| 分支 / 提交 | `main` 最新阶段 DA 封版提交（含 §321 CU、§322 CV、§323 CW、§324 CX、§325 CY、§326 CZ 与 §327 DA 耗料发电原子结算、受损节点一致性及维修/拆除资金链路加固；GitHub API 同步后的提交 SHA 见仓库提交历史，工作树与 GitHub 内容一致） |
| 源码 | `src/` 530 个 ts/tsx，`tsc -b` 0 报错（strict） |
| 单元测试 | `vitest run`：78 个测试文件 / **792 条用例全通过**；Rust 存储单测 5/5 |
| 静态检查 | `eslint src`：**0 error / 0 warning** |
| 覆盖率 | `vitest run --coverage`（`src/game/` 口径）：语句 94.25% / 分支 86.45% / 函数 98.08% / 行 97.00% |
| 工程门禁 | `tsc -b` + `eslint src`（0 warning）+ `vitest run`（792/792）与 `npm run test:settings`（29/29）、`npm run test:ct`（16/16）、`npm run test:cu`（13/13）、`npm run test:cv`（17/17）、`npm run test:cw`（18/18）、`npm run test:cx`（15/15）、`npm run test:cy`（16/16）、`npm run test:cz`（15/15）、`npm run test:da`（22/22）、`npm run test:offline`（7/7）、`npm run test:prod` 全部通过 |
| 前端产物 | `dist/` 由 `vite build` 重建（约 0.84 GiB / 861.10 MiB，377 文件；代码构建约 3 s + 资产复制） |
| 模型资产 | `public/models/` **241 个 GLB**（789.9 MiB ≈ 0.77 GiB；含 `CREDITS.md` 等共 251 文件 / 793.2 MiB），**唯一真源**，已随源码入库 |
| 地形 WASM | `public/wasm/terrain_core.wasm` 34,151 B，`npm run build:terrain` 可复现（sha256 前 12 位 `960d41599a68`） |
| 桌面壳 | Tauri 2，1600×900 深色窗口（最小 1280×720），窗口在 `src-tauri/src/main.rs` 用 `WebviewWindowBuilder` 创建；自定义 `invoke_handler` 注册 `load_storage_item` / `save_storage_item` / `remove_storage_item` / `get_storage_root` 四个存档文件命令（实现在 `src-tauri/src/storage_store.rs`） |
| 桌面入口 | `%USERPROFILE%\Desktop\移山计划·地月方舟.lnk` → `%LOCALAPPDATA%\EarthGame\earthgame.exe`（2026-12-24 阶段 DA 重打并覆盖安装目录，`673,589,248 B` ≈ `642.38 MiB`，sha256 `4c824e48143e654e9d1938306fbd4d0d09f72b351927b90b2a33281e26f44580`，含 §CK–CM、§314–§318 CS、§319 CT、§321 CU、§322 CV、§323 CW、§324 CX、§325 CY、§326 CZ 与 §327 DA 全部优化）；NSIS 安装包 `release\EarthGame_0.1.0_x64-setup.exe` 已同步为 DA 构建（`670,750,495 B` ≈ `639.68 MiB`，sha256 `c1e26b3a5bd5cc54100e3456633b5a1b1d8147567d34068640520b934dec5782`；另有仓库便携副本 `release\earthgame.exe`，校验和见 `release\SHA256SUMS.txt`） |

## 目录

```
D:\WangyiGer\EarthGame\
├─ public\
│  ├─ models\            241 个 GLB（789.9 MiB / 约 0.77 GiB，唯一真源，dev 与 build 都读这里）
│  └─ textures\ audio\ draco\ wasm\
├─ src\
│  ├─ game\              纯函数玩法内核（不 import DOM / React / three），单测覆盖对象
│  ├─ store\             zustand 单一状态源
│  ├─ three\             R3F 场景与模型装配（月面 / 地球 / 港区 / 空间站 / 方舟）
│  └─ ui\                HUD、建造菜单、标题屏（含 ASSET UPLINK 加载层）
├─ src-tauri\            Tauri 2 桌面壳（frontendDist = ../dist）
├─ crates\terrain-core\  SDF 可挖掘地形（Rust → wasm32，裸 C ABI，无 wasm-bindgen）
├─ scripts\              构建脚本（build-terrain-wasm.mjs 等）
├─ e2e\                  Playwright 探针
├─ docs\                 策划 / 方案 / 验收 / 架构（ARCHITECTURE-20261212.md）
└─ dist\                 vite 构建产物（不入库，按需重建）
```

## 开发命令

```powershell
cd D:\WangyiGer\EarthGame
npm install          # 首次或依赖变更后
npm run dev          # http://localhost:5190（strictPort）
npm run build        # tsc -b && vite build
npm test             # vitest 纯函数单测
npm run ci           # 门禁：tsc + eslint + 覆盖率
npm run build:terrain            # 重建地形 wasm 并写入 public/wasm
npm run build:terrain -- --check # 只校验产物是否为最新
npm run test:prod                # 生产包标题屏 → 开始远征冒烟（自动启动/关闭 preview）
npm run test:settings            # 设置/暂停/ESC/HUD/多视图无头交互验收（29 项断言）
npm run test:ct                  # 阶段 CT 专项无头门禁（真暂停/隐藏节能/分组音量灵敏度/多槽存档，16 项断言）
npm run test:cu                  # 阶段 CU 存档安全专项门禁（防回冲/覆盖确认撤销/跨槽载入/清洗，13 项断言）
npm run test:cv                  # 阶段 CV 跨会话状态一致性与检查点重试门禁（17 项断言）
npm run test:cw                  # 阶段 CW 离线事件纯净性/覆盖自救/坏结局恢复门禁（18 项断言）
npm run test:offline             # 零外网拦截 + 本地 Draco WASM 真实解码门禁（7 项断言）
npm run test:da                  # 阶段 DA 耗料发电原子结算/受损一致性/维修拆除资金链路门禁（22 项断言）
```

Node 侧要求 Node 22（本机实测 v22.23.2 / npm 10.9.8）。

## 资产规则（重要）

1. **只改 `public/models`**。`dist/models` 是 `vite build` 的复制产物，改了下次构建就没了。
2. 构建会自动把 `public/models` 全量复制进 `dist/models`。
3. 历史资产盘点快照 `docs/models-manifest-20261212.csv`（2026-12-12 口径，350 行）仅作历史对照；阶段 CS-A 已将 22 项经全库闭包复核为 0 引用的资产（9 个 GLB + `ph-industrial/` 13 个子目录，合计 193.86 MiB）可逆隔离移出仓库，当前 `public/models` 为 241 个 GLB。隔离清单与说明见 `public/models/ph-industrial/CREDITS.md`（本机备份目录保留 `MANIFEST.json` 与一键 `restore.ps1`）。
4. `three-stdlib` 是直接依赖（`src/three/PlayerController.tsx` 等直接 import）；它缺 `index.d.ts` 会导致 `tsc` 报 TS7016，重装依赖时别删。

## 打包（Tauri 2）

**2026-12-16 实测可用路径 = MSVC 工具链**（K 盘移除后默认的 GNU 工具链缺 `dlltool.exe`）。在 cmd 里先加载 VS 环境再构建：

```powershell
cd D:\WangyiGer\EarthGame
cmd /c 'call C:\VSBuild\VC\Auxiliary\Build\vcvars64.bat >nul && set RUSTUP_TOOLCHAIN=stable-x86_64-pc-windows-msvc&& set CARGO_TARGET_DIR=D:\earthgame-cargo-target&& set CARGO_BUILD_JOBS=2&& npx tauri build --no-bundle'
# 只要 exe，不要 NSIS 安装包；需要安装包时把 --no-bundle 换成 --bundles nsis
```

| 项 | 值 |
|---|---|
| Rust 工具链 | 默认 `stable-x86_64-pc-windows-gnu`，另装有 `stable-x86_64-pc-windows-msvc`（打包用这个） |
| MSVC 组件 | `C:\VSBuild`（VS Build Tools，含 `link.exe` 与 `vcvars64.bat`） |
| MinGW 组件 | **当前缺失**：原先依赖 `K:\earthgame\_toolchain\mingw64\bin`（dlltool.exe 等），随 K 盘移除已不可用 |
| 产物 | `%CARGO_TARGET_DIR%\release\earthgame.exe`（内嵌 `dist` 全部前端与模型，CW 版 `673,589,248 B` / `642.38` MiB）；NSIS 安装包 CW 版 `669,952,879 B` / `638.92` MiB |
| 实测耗时 | 冷编译 6 分 45 秒（`CARGO_BUILD_JOBS=2`，MSVC） |
| 安装目录 | `%LOCALAPPDATA%\EarthGame\`（NSIS `installMode: currentUser`） |
| 替换方式 | 产物直接覆盖 `%LOCALAPPDATA%\EarthGame\earthgame.exe`，快捷方式无需改动 |

踩坑记录：

1. 复用旧 target 目录时曾报 `os error 3 / os error 433（指定不存在的设备）`，是陈旧指纹与失效路径导致，**换干净的 `CARGO_TARGET_DIR` 即可**，不是磁盘故障。
2. 报 `error calling dlltool.exe: program not found` 说明默认 GNU 工具链缺 MinGW 的 `bin`——改用上面的 MSVC 路径，或重装 MinGW-w64 并把 `bin` 前置到 PATH。
3. `CARGO_BUILD_JOBS` 不宜太大，内存紧张时降为 1（历史出现过 `rustc-LLVM out of memory`）。
4. 链接期 `STATUS_STACK_BUFFER_OVERRUN (0xc0000409)` 属偶发，同配置重试一次即可。
5. `Get-ChildItem` 递归扫 target 目录会扫数万文件、拖慢命令，只查具体产物路径。

## 港区（`?view=port`）

- 顶栏「⚓ 港区」或 URL `?view=port` 进入轨道观察视图。
- 「🚶 步行进入港区」切第一人称（WASD + 鼠标，Esc 释放指针）。
- 走到发射工位 10 m 内按 **E** 启动 20 秒发射时序（摆臂撤收 → 点火 → 离台 → 升空），再按 E 中止。
- 升降梯 4 m 内按 E 退回轨道视图。
- 北侧三座巨构基座（能源 / 冷却 / 控制）7 m 内按 **E** 安装；三件齐活后中央主梁点亮，左下施工面板显示 `count/3` 与 ONLINE/STANDBY。
- 施工状态存 `localStorage`（`earthgame.portConstruction.v1`），刷新后恢复；面板底部「重置施工」可清空。

## 关于“浏览器限制”的实话

Tauri 在 Windows 上跑的是系统 WebView2，渲染内核仍是 Chromium，帧率不会因为“变成 App”翻倍。
真正拿到的是：

1. 不受浏览器标签页后台节流、扩展、缓存策略影响；
2. `additional_browser_args` 关掉 occluded 窗口降频、开 GPU 光栅与 zero-copy；
3. 资源从 `tauri://` 本地协议直读，无 HTTP 层与跨域限制；
4. 可离线分发、独立全屏窗口，游戏进度存档直接落盘到 AppData 文件（不依赖 WebView localStorage 生命周期）。

要再往上提性能，得动渲染本身（LOD、实例化、后期降级、贴图压缩），那是另一条线。

## 桌面模型加载

安装版曾把 `/models/` 重定向到 `asset.localhost` 的外置目录，但安装目录没有
`models/`，`tauri.conf.json` 也没有配置 `assetProtocol`，导致
`SM_SolarBlanket.glb` 等全部模型请求 `ERR_CONNECTION_REFUSED`。现在直接由
`tauri://localhost` 提供 `frontendDist` 内嵌模型，不再需要外置目录。
旧模块 `src/lib/tauriModelRoute.ts` 已废弃，禁止再从 `main.tsx` 导入。

## 桌面存档落盘（阶段 CR）

- 桌面端（`window.__TAURI_INTERNALS__` 存在）存档写入 `%APPDATA%\com.wangyiger.earthgame\saves\` 下 `<key 的 UTF-8 hex>.txt`；写入走「临时文件 + `rename` 原子替换」，单值上限 10 MiB。
- 首次启动把 `DESKTOP_MIGRATION_KEYS`（0–3 号槽、`.bak`、legacy v1、停转前检查点）从 WebView `localStorage` 补入文件仓库；**只补缺失键，绝不覆盖桌面已有存档**，原 `localStorage` 副本保留不删。
- 若 Rust 命令不可用或迁移抛错，自动回退继续使用 WebView `localStorage`，不丢档、不阻塞开局。
- 删除存档请使用游戏内删档/重置操作（作用于当前生效的文件仓库）；手动删 `saves/` 目录会触发下次启动从保留的 `localStorage` 旧副本重新补入。
- 浏览器 / Web 版仍使用 `localStorage`，且 `save()` 的 `localStorage.setItem` 保持同步执行（不引入异步竞态）。

## 已知限制

1. 桌面只保留 `移山计划·地月方舟.lnk`，不再有 `.bat` 假封装；NSIS 安装包与已安装 exe 已在阶段 CT 收口重打（含 CR 文件存档、CS 与 CT 全部优化，见上表）。
2. `dist` 约 861.09 MiB（0.84 GiB），不入库；`.git` 仍含历史版本模型对象，clone 需留足空间。
3. 单材质图集模型 `SM_NavigatorStationHigh` 未被源码引用；`SM_IndustrialBaseHigh` 同样 0 引用且已在阶段 CS-A 随其他 0 引用资产一并移出仓库（未删除用户数据，保留完整还原脚本与备份清单）。
4. 港区 1:1 手感已按布局单一真源统一并实测（§314）：步速 4.2 m/s（引用 `earthPortLayout.PORT_WALK_SPEED`）、眼高 1.65 m、起跳初速 2.8 m/s（解析顶点 0.46 m）；实测为无头口径（4.24 / 7.56 m/s、眼高 1.65、顶点 +0.39 m），仍未经真人逐项微调。
5. Playwright 探针（`e2e/`）需要 `npx playwright install chromium` 才能跑；CI 不依赖它。
6. Gitee 仓库体积 1.15 GB，超过 1 GB 配额，仅推过快照分支；日常同步走 GitHub。
7. （§315 已闭环）站内准星面板两处小瑕已修：英文副标题统一 ≤16 字符单行不截断（`ATRIUM HOLO CORE` / `DECK HOLOTABLE` / `SHUTTLE HATCH` / `LAUNCH VEHICLE`）；面板可见时常驻 WASD 键位提示淡出，有 `[E]` 标签的交互提示下移到面板底边之下（实测重叠面积 0、准星移开自动复位）。