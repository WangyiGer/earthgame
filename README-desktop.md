# EarthGame 桌面版工作区（C:\earthgame-app）

E 盘（`E:\earthgame`）出现硬件级坏块，原工程 `src/three` 下有一批源文件无法读取。
本工作区是在健康盘 C: 上重建的可运行副本，现在已能开发、构建、打包，署名为 **WangyiGer**。

## 当前状态（2026-12-12 夜）

| 项 | 状态 |
|---|---|
| 源码 | `src/` 343 个 ts/tsx，丢失模块已全部补齐，`tsc -b` 0 报错 |
| 单元测试 | `vitest run`：19 个测试文件 / 154 条用例全部通过 |
| 静态检查 | `eslint src`：0 error / 77 warning（多数是 fast-refresh 规则，历史存量） |
| 覆盖率 | `vitest run --coverage`：总语句 80.16%、行 83.1% |
| 前端产物 | `dist/` 1.01 GB / 459 个文件，production 构建通过 |
| 模型资产 | `public/models/` 350 个文件 / 0.96 GB，**这是唯一真源**（少一个未被代码引用的 `iss-station.glb.bak` 备份） |
| 桌面壳 | Tauri 2，1600×900 深色窗口，NSIS 当前用户安装 |
| 安装包 | `EarthGame_0.1.0_x64-setup.exe` 734.61 MiB，2026-12-13 13:24 重打；sha256 `17D9F792…426FD5F6`；已静默安装到当前用户 |
| 主程序 | `%LOCALAPPDATA%\EarthGame\earthgame.exe` 774,003,200 B（约 738.1 MiB），内嵌 12-13 最新前端与全部模型 |

## 目录

```
C:\earthgame-app\
├─ public\
│  ├─ models\            350 个 GLB（0.96 GB，唯一真源，dev 与 build 都读这里）
│  ├─ textures\ audio\ draco\ wasm\
├─ src\                  343 个 ts/tsx（React 19 + R3F + Three.js）
├─ src-tauri\            Tauri 2 桌面壳（frontendDist = ../dist）
├─ dist\                 构建产物（勿手工改，重建会覆盖）
├─ scripts\              构建 / 无头验收脚本
└─ docs\                 架构说明与发布说明
```

## 资产规则（重要）

1. **只改 `public/models`**。`dist/models` 是 `vite build` 的复制产物，改了下次构建就没了。
2. 构建会自动把 `public/models` 全量复制进 `dist/models`，不再需要手工 `Move-Item dist\models .models-store` 那一套。
3. `vite dev`（5190）直接由 Vite 服务 `public/models`，开发模式已能加载 GLB。
4. 模型材质改动（本轮 50 个 GLB 的重铸 + 脏污烘焙）已随迁移落在 `public/models`，不会再因重建 dist 丢失。
5. 资产盘点见 `docs/models-manifest-20261212.csv`（350 行：相对路径 / 字节数 / 修改时间，已按当前实际模型重建）。

## 开发与构建

```powershell
# 开发（5190）
& 'D:\develop\Node.js\node.exe' node_modules\vite\bin\vite.js --port 5190 --strictPort

# 类型检查
& 'D:\develop\Node.js\node.exe' node_modules\typescript\bin\tsc -b --pretty false

# 单元测试
& 'D:\develop\Node.js\node.exe' node_modules\vitest\vitest.mjs run
# 内存紧张时（曾出现 worker OOM）改单 worker：
# & 'D:\develop\Node.js\node.exe' node_modules\vitest\vitest.mjs run --maxWorkers=1

# 前端生产构建（自动带上 public/models）
& 'D:\develop\Node.js\node.exe' node_modules\vite\bin\vite.js build

# 预览 production dist（5191）
& 'D:\develop\Node.js\node.exe' node_modules\vite\bin\vite.js preview --port 5191 --strictPort
```

## 打包（Tauri 2 / NSIS）

不要走 `npx.cmd`：PowerShell 会把它的 stderr 当成 `NativeCommandError` 提前中止脚本，
派生的 cargo 变成孤儿继续跑，看起来像卡死。直接调 JS 入口：

```powershell
& 'D:\develop\Node.js\node.exe' 'C:\earthgame-app\node_modules\@tauri-apps\cli\tauri.js' build --bundles nsis
```

| 项 | 值 |
|---|---|
| 工具链 | `RUSTUP_TOOLCHAIN=stable-x86_64-pc-windows-msvc` |
| 构建目录 | `CARGO_TARGET_DIR=E:\egt2` |
| 并发 | `CARGO_BUILD_JOBS=1`（≥2 会 `rustc-LLVM out of memory`） |
| release | `lto=false, codegen-units=16, opt-level=2`（开 lto 会栈溢出） |
| 产物 | `E:\egt2\release\bundle\nsis\EarthGame_0.1.0_x64-setup.exe` |

踩坑：

1. 链接期 `STATUS_STACK_BUFFER_OVERRUN (0xc0000409)` 是偶发，同配置重试一次即可。
2. makensis 压缩约 15 分钟，期间不要重复启动打包。
3. `Get-ChildItem E:\egt2 -Recurse` 会扫几十万文件卡死工具调用，只查具体产物路径。

## 港区（`?view=port`）

- 顶栏「⚓ 港区」或 URL `?view=port` 进入轨道观察视图。
- 「🚶 步行进入港区」切第一人称（WASD + 鼠标，Esc 释放指针）。
- 走到发射工位 10 m 内按 **E** 启动 20 秒发射时序（摆臂撤收 → 点火 → 离台 → 升空），再按 E 中止。
- 升降梯 4 m 内按 E 退回轨道视图。
- 北侧三座巨构基座（能源 / 冷却 / 控制）7 m 内按 **E** 安装；三件齐活后中央主梁点亮，左下施工面板显示 `count/3` 与 ONLINE/STANDBY。
- 施工状态存 `localStorage`（`earthgame.portConstruction.v1`），刷新后恢复；面板底部「重置施工」可清空。自由网格/资源消耗/建造队列尚未接。

## 关于“浏览器限制”的实话

Tauri 在 Windows 上跑的是系统 WebView2，渲染内核仍是 Chromium，帧率不会因为“变成 App”翻倍。
真正拿到的是：

1. 不受浏览器标签页后台节流、扩展、缓存策略影响；
2. `additional_browser_args` 关掉 occluded 窗口降频、开 GPU 光栅与 zero-copy；
3. 资源从 `tauri://` 本地协议直读，无 HTTP 层与跨域限制；
4. 可离线分发、独立全屏窗口，后续能接本地存档与系统能力。

要再往上提性能，得动渲染本身（LOD、实例化、后期降级、贴图压缩），那是另一条线。

## 已知限制

1. 桌面旧 `启动移山计划·地月方舟.bat` 是 2026-10 的 E 盘开发启动器，已移到 `earthgame-recovery\legacy-launcher\`；桌面现为 `移山计划·地月方舟.lnk`，指向已安装的 `earthgame.exe`。
2. C 盘剩余空间约 15 GB；全量 `dist` 约 1.01 GB。
3. 单材质图集模型（`SM_NavigatorStationHigh`、`SM_IndustrialBaseHigh`）未被任何源码引用，按 dead asset 处理，未重绘。
4. 港区步速 4.2 m/s、眼高 1.65 m 为初值，未真人调手感。
5. Gitee 仓库体积 1.15 GB，超过 1 GB 配额；只推了 `snapshot-20261213` 分支，`master` 旧历史未合并，后续推送前需先 GC。

