# EarthGame 桌面版工作区（C:\earthgame-app）

E 盘（`E:\earthgame`）出现硬件级坏块，原工程 `src/three` 下有一批源文件无法读取。
本工作区是在健康盘 C: 上重建的可运行副本，现在已能开发、构建、打包，署名为 **WangyiGer**。

## 当前状态（2026-12-13 收口）

| 项 | 状态 |
|---|---|
| 源码 | `src/` 343 个 ts/tsx，丢失模块已全部补齐，`tsc -b` 0 报错 |
| 单元测试 | `vitest run`：19 个测试文件 / 154 条用例全部通过 |
| 静态检查 | `eslint src`：0 error / 77 warning（多数是 fast-refresh 规则，历史存量） |
| 覆盖率 | `vitest run --coverage`：总语句 80.16%、行 83.1% |
| 前端产物 | `dist/` 已清理；需要时 `npm run build` 重建（约 1.01 GB / 459 文件） |
| 模型资产 | `public/models/` 350 个文件 / 0.96 GB，**这是唯一真源**，已随源码入库 |
| 桌面壳 | Tauri 2，1600×900 深色窗口，NSIS 当前用户安装 |
| 安装包 | 已清理，不保留；需要时按下方命令重打（约 10 分钟，产物约 735 MiB） |
| 主程序 | `%LOCALAPPDATA%\EarthGame\earthgame.exe` 774,002,176 B（约 738.1 MiB），内嵌修复版前端与全部模型 |
| 模型加载 | `/models/...` 直接由 `tauri://localhost` 的 `frontendDist` 内嵌资源提供；旧 `asset.localhost` 重定向已废弃 |
| 构建缓存 | `src-tauri\target/` 已清理（原 4.86 GB，可重建） |
| 桌面入口 | `%USERPROFILE%\Desktop\移山计划·地月方舟.lnk` → 已安装的 `earthgame.exe` |

## 目录

```
C:\earthgame-app\
├─ public\
│  ├─ models\            350 个 GLB（0.96 GB，唯一真源，dev 与 build 都读这里）
│  ├─ textures\ audio\ draco\ wasm\
├─ src\                  343 个 ts/tsx（React 19 + R3F + Three.js）
├─ src-tauri\            Tauri 2 桌面壳（frontendDist = ../dist）
├─ dist\                 构建产物（当前已清理，`npm run build` 重建，不入库）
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
| 构建目录 | 默认 `C:\earthgame-app\src-tauri\target`（未设置 `CARGO_TARGET_DIR`） |
| 并发 | `CARGO_BUILD_JOBS=1`（≥2 会 `rustc-LLVM out of memory`） |
| release | 依赖 `lto=false, codegen-units=16, opt-level=2`；`earthgame` 壳 crate 覆盖 `opt-level=0, codegen-units=1` |
| 产物 | `src-tauri\target\release\bundle\nsis\EarthGame_0.1.0_x64-setup.exe` |
| 耗时 | 主 crate 约 4m43s + NSIS 压缩约 5 分钟 |

踩坑：

1. 链接期 `STATUS_STACK_BUFFER_OVERRUN (0xc0000409)` 是偶发，同配置重试一次即可。
2. makensis 压缩约 5 分钟，期间不要重复启动打包。
3. `Get-ChildItem src-tauri\target -Recurse` 会扫数万文件、拖慢工具调用，只查具体产物路径。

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

## 桌面模型加载（2026-12-13 修复）

安装版曾把 `/models/` 重定向到 `asset.localhost` 的外置目录，但安装目录没有
`models/`，`tauri.conf.json` 也没有配置 `assetProtocol`，导致
`SM_SolarBlanket.glb` 等全部模型请求 `ERR_CONNECTION_REFUSED`。现在直接由
`tauri://localhost` 提供 `frontendDist` 内嵌模型，不再需要外置目录。
旧模块 `src/lib/tauriModelRoute.ts` 已废弃，禁止再从 `main.tsx` 导入。

## 已知限制

1. 桌面旧 `启动移山计划·地月方舟.bat`、旧安装包与 `earthgame-recovery` 归档均已删除；桌面只保留 `移山计划·地月方舟.lnk`，指向已安装的 `earthgame.exe`。
2. 清理后 C 盘可用约 15 GB；`dist` 按需重建约 1.01 GB，模型入库后 `.git` 约 0.69 GB。
3. 单材质图集模型（`SM_NavigatorStationHigh`、`SM_IndustrialBaseHigh`）未被任何源码引用，按 dead asset 处理，未重绘。
4. 港区步速 4.2 m/s、眼高 1.65 m 为初值，未真人调手感。
5. Gitee 仓库体积 1.15 GB，超过 1 GB 配额；只推了 `snapshot-20261213` 分支，`master` 旧历史未合并，后续推送前需先 GC。

